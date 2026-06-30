/**
 * 历史记录管理器
 * 使用 SQLite 存储命令历史，支持记录、查询、脱敏、排除
 *
 * 设计原则：
 * - 默认只存本地，不上传
 * - 敏感命令脱敏或排除
 * - 支持快速查询和模糊搜索
 */

import Database from 'better-sqlite3';
import { app } from 'electron';
import { join } from 'path';
import { existsSync, mkdirSync, statSync } from 'fs';
import { HISTORY } from '../../../shared/constants';

/**
 * 历史记录条目
 */
export interface HistoryEntry {
  id: number;
  command: string;
  commandMasked?: string;
  directory: string;
  exitCode?: number;
  durationMs?: number;
  shellType: string;
  sessionId: string;
  createdAt: Date;
}

/**
 * 命令统计
 */
export interface CommandStats {
  commandKey: string;
  useCount: number;
  lastUsedAt: Date;
  successCount: number;
  failureCount: number;
}

/**
 * 历史查询选项
 */
export interface HistoryQueryOptions {
  query?: string;
  directory?: string;
  shellType?: string;
  limit?: number;
  offset?: number;
  orderBy?: 'recent' | 'frequent';
}

/**
 * 历史记录管理器类
 */
export class HistoryManager {
  private db: Database.Database;
  private dbPath: string;

  constructor() {
    const dbDir = join(app.getPath('home'), '.terminal');
    if (!existsSync(dbDir)) {
      mkdirSync(dbDir, { recursive: true });
    }

    this.dbPath = join(dbDir, 'history.db');
    this.db = new Database(this.dbPath);

    // 启用 WAL 模式以提高性能
    this.db.pragma('journal_mode = WAL');

    this.initializeDatabase();
  }

  /**
   * 初始化数据库表
   */
  private initializeDatabase(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS command_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        command TEXT NOT NULL,
        command_masked TEXT,
        directory TEXT,
        exit_code INTEGER,
        duration_ms INTEGER,
        shell_type TEXT,
        session_id TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS command_stats (
        command_key TEXT PRIMARY KEY,
        use_count INTEGER DEFAULT 0,
        last_used_at DATETIME,
        success_count INTEGER DEFAULT 0,
        failure_count INTEGER DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS idx_history_command ON command_history(command);
      CREATE INDEX IF NOT EXISTS idx_history_created ON command_history(created_at);
      CREATE INDEX IF NOT EXISTS idx_history_directory ON command_history(directory);
      CREATE INDEX IF NOT EXISTS idx_history_session ON command_history(session_id);
    `);
  }

  /**
   * 记录命令历史
   */
  record(entry: {
    command: string;
    directory: string;
    exitCode?: number;
    durationMs?: number;
    shellType: string;
    sessionId: string;
  }): void {
    // 检查是否应该排除
    if (this.shouldExclude(entry.command)) {
      return;
    }

    // 脱敏处理
    const maskedCommand = this.maskSensitive(entry.command);

    // 插入历史记录
    const insertHistory = this.db.prepare(`
      INSERT INTO command_history (command, command_masked, directory, exit_code, duration_ms, shell_type, session_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    insertHistory.run(
      entry.command,
      maskedCommand,
      entry.directory,
      entry.exitCode ?? null,
      entry.durationMs ?? null,
      entry.shellType,
      entry.sessionId,
    );

    // 更新统计
    this.updateStats(entry.command, entry.exitCode);

    // 清理旧记录（保持最大数量）
    this.cleanupOldRecords();
  }

  /**
   * 查询历史记录
   */
  query(options: HistoryQueryOptions = {}): HistoryEntry[] {
    const {
      query,
      directory,
      shellType,
      limit = 50,
      offset = 0,
      orderBy = 'recent',
    } = options;

    const filters: string[] = [];
    const params: unknown[] = [];

    if (query) {
      filters.push('(command LIKE ? OR command_masked LIKE ?)');
      params.push(`%${query}%`, `%${query}%`);
    }

    if (directory) {
      filters.push('directory = ?');
      params.push(directory);
    }

    if (shellType) {
      filters.push('shell_type = ?');
      params.push(shellType);
    }

    const whereClause = filters.length > 0 ? ` WHERE ${filters.join(' AND ')}` : '';
    let sql: string;

    if (orderBy === 'frequent') {
      const aliasedWhereClause =
        filters.length > 0
          ? ` WHERE ${filters.map((filter) => filter.replace(/\b(command|command_masked|directory|shell_type)\b/g, 'h.$1')).join(' AND ')}`
          : '';

      sql = `SELECT h.* FROM command_history h
        LEFT JOIN command_stats s ON s.command_key = SUBSTR(h.command, 1, INSTR(h.command || ' ', ' ') - 1)
        ${aliasedWhereClause}
        ORDER BY s.use_count DESC NULLS LAST, h.created_at DESC`;
    } else {
      sql = `SELECT * FROM command_history${whereClause} ORDER BY created_at DESC`;
    }

    sql += ' LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const rows = this.db.prepare(sql).all(...params) as Array<{
      id: number;
      command: string;
      command_masked: string | null;
      directory: string;
      exit_code: number | null;
      duration_ms: number | null;
      shell_type: string;
      session_id: string;
      created_at: string;
    }>;

    return rows.map((row) => ({
      id: row.id,
      command: row.command,
      commandMasked: row.command_masked ?? undefined,
      directory: row.directory,
      exitCode: row.exit_code ?? undefined,
      durationMs: row.duration_ms ?? undefined,
      shellType: row.shell_type,
      sessionId: row.session_id,
      createdAt: new Date(row.created_at),
    }));
  }

  /**
   * 搜索历史命令（模糊匹配）
   */
  search(query: string, limit: number = 20): HistoryEntry[] {
    const sql = `
      SELECT DISTINCT command, MAX(created_at) as last_used, COUNT(*) as use_count
      FROM command_history
      WHERE command LIKE ? OR command_masked LIKE ?
      GROUP BY command
      ORDER BY last_used DESC
      LIMIT ?
    `;

    const rows = this.db.prepare(sql).all(`%${query}%`, `%${query}%`, limit) as Array<{
      command: string;
      last_used: string;
      use_count: number;
    }>;

    return rows.map((row) => ({
      id: 0,
      command: row.command,
      directory: '',
      shellType: '',
      sessionId: '',
      createdAt: new Date(row.last_used),
    }));
  }

  /**
   * 获取命令统计
   */
  getStats(command: string): CommandStats | undefined {
    const row = this.db
      .prepare('SELECT * FROM command_stats WHERE command_key = ?')
      .get(command) as
      | {
          command_key: string;
          use_count: number;
          last_used_at: string;
          success_count: number;
          failure_count: number;
        }
      | undefined;

    if (!row) return undefined;

    return {
      commandKey: row.command_key,
      useCount: row.use_count,
      lastUsedAt: new Date(row.last_used_at),
      successCount: row.success_count,
      failureCount: row.failure_count,
    };
  }

  /**
   * 获取最近使用的命令
   */
  getRecentCommands(limit: number = 10): string[] {
    const sql = `
      SELECT command, MAX(created_at) as last_used
      FROM command_history
      GROUP BY command
      ORDER BY last_used DESC
      LIMIT ?
    `;

    const rows = this.db.prepare(sql).all(limit) as Array<{ command: string }>;
    return rows.map((row) => row.command);
  }

  /**
   * 获取常用命令
   */
  getFrequentCommands(limit: number = 10): string[] {
    const sql = `
      SELECT command_key, use_count
      FROM command_stats
      ORDER BY use_count DESC
      LIMIT ?
    `;

    const rows = this.db.prepare(sql).all(limit) as Array<{ command_key: string }>;
    return rows.map((row) => row.command_key);
  }

  /**
   * 获取指定目录的常用命令
   */
  getCommandsForDirectory(directory: string, limit: number = 10): string[] {
    const sql = `
      SELECT command, COUNT(*) as use_count
      FROM command_history
      WHERE directory = ?
      GROUP BY command
      ORDER BY use_count DESC
      LIMIT ?
    `;

    const rows = this.db.prepare(sql).all(directory, limit) as Array<{ command: string }>;
    return rows.map((row) => row.command);
  }

  /**
   * 更新命令统计
   */
  private updateStats(command: string, exitCode?: number): void {
    const commandKey = this.extractCommandKey(command);
    const isSuccess = exitCode === undefined || exitCode === 0;

    const upsert = this.db.prepare(`
      INSERT INTO command_stats (command_key, use_count, last_used_at, success_count, failure_count)
      VALUES (?, 1, CURRENT_TIMESTAMP, ?, ?)
      ON CONFLICT(command_key) DO UPDATE SET
        use_count = use_count + 1,
        last_used_at = CURRENT_TIMESTAMP,
        success_count = success_count + ?,
        failure_count = failure_count + ?
    `);

    upsert.run(
      commandKey,
      isSuccess ? 1 : 0,
      isSuccess ? 0 : 1,
      isSuccess ? 1 : 0,
      isSuccess ? 0 : 1,
    );
  }

  /**
   * 提取命令关键字（第一个单词）
   */
  private extractCommandKey(command: string): string {
    const parts = command.trim().split(/\s+/);
    return parts[0] || command;
  }

  /**
   * 判断是否应该排除
   */
  private shouldExclude(command: string): boolean {
    const trimmed = command.trim();

    // 检查排除前缀
    for (const prefix of HISTORY.EXCLUDED_PREFIXES) {
      if (trimmed === prefix || trimmed.startsWith(prefix + ' ')) {
        return true;
      }
    }

    // 检查空命令
    if (!trimmed) {
      return true;
    }

    return false;
  }

  /**
   * 脱敏处理
   */
  private maskSensitive(command: string): string {
    let masked = command;

    // 检查敏感模式
    for (const pattern of HISTORY.SENSITIVE_PATTERNS) {
      if (pattern.test(command)) {
        // 将命令中的敏感部分替换为 ***
        masked = command.replace(/(\s+)([^\s]+)$/g, '$1***');
        break;
      }
    }

    return masked;
  }

  /**
   * 清理旧记录
   */
  private cleanupOldRecords(): void {
    const count = this.db.prepare('SELECT COUNT(*) as count FROM command_history').get() as {
      count: number;
    };

    if (count.count > HISTORY.MAX_SIZE) {
      const deleteCount = count.count - HISTORY.MAX_SIZE;
      this.db.prepare(`
        DELETE FROM command_history
        WHERE id IN (
          SELECT id FROM command_history
          ORDER BY created_at ASC
          LIMIT ?
        )
      `).run(deleteCount);
    }
  }

  /**
   * 清空历史记录
   */
  clearAll(): void {
    this.db.exec('DELETE FROM command_history');
    this.db.exec('DELETE FROM command_stats');
  }

  /**
   * 删除指定记录
   */
  deleteById(id: number): void {
    this.db.prepare('DELETE FROM command_history WHERE id = ?').run(id);
  }

  /**
   * 删除指定命令的所有记录
   */
  deleteByCommand(command: string): void {
    this.db.prepare('DELETE FROM command_history WHERE command = ?').run(command);
    this.db.prepare('DELETE FROM command_stats WHERE command_key = ?').run(
      this.extractCommandKey(command),
    );
  }

  /**
   * 获取记录总数
   */
  getCount(): number {
    const row = this.db.prepare('SELECT COUNT(*) as count FROM command_history').get() as {
      count: number;
    };
    return row.count;
  }

  /**
   * 获取数据库大小（字节）
   */
  getDatabaseSize(): number {
    try {
      const stats = statSync(this.dbPath);
      return stats.size;
    } catch {
      return 0;
    }
  }

  /**
   * 关闭数据库连接
   */
  close(): void {
    this.db.close();
  }
}
