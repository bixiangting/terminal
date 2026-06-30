/**
 * 会话管理器
 * 管理多个 PTY 会话的生命周期
 */

import { EventEmitter } from 'events';
import { PtySession } from './pty-session';
import type { PtyOptions } from '../../../shared/types';
import { generateId } from '../../../shared/utils';

/**
 * 会话管理器事件
 */
interface SessionManagerEvents {
  data: (sessionId: string, data: string) => void;
  exit: (sessionId: string, exitCode: number, signal: number) => void;
  error: (sessionId: string, error: Error) => void;
  created: (sessionId: string) => void;
  closed: (sessionId: string) => void;
}

/**
 * 会话管理器类
 * 负责创建、销毁和管理多个 PTY 会话
 */
export class SessionManager extends EventEmitter {
  private sessions: Map<string, PtySession> = new Map();

  constructor() {
    super();
  }

  /**
   * 创建新会话
   */
  createSession(options: PtyOptions): { id: string; shell: string; cwd: string } {
    const id = generateId();
    const session = new PtySession(id, options);

    // 监听会话事件
    session.on('data', (data: string) => {
      this.emit('data', id, data);
    });

    session.on('exit', (exitCode: number, signal: number) => {
      this.emit('exit', id, exitCode, signal);
      this.sessions.delete(id);
      this.emit('closed', id);
    });

    session.on('error', (error: Error) => {
      this.emit('error', id, error);
    });

    // 启动 PTY 进程
    session.spawn({
      cols: options.cols,
      rows: options.rows,
    });

    this.sessions.set(id, session);
    this.emit('created', id);

    return {
      id,
      shell: session.shell,
      cwd: session.cwd,
    };
  }

  /**
   * 关闭会话
   */
  closeSession(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.dispose();
      this.sessions.delete(sessionId);
      this.emit('closed', sessionId);
    }
  }

  /**
   * 关闭所有会话
   */
  closeAll(): void {
    for (const [id, session] of this.sessions) {
      session.dispose();
      this.emit('closed', id);
    }
    this.sessions.clear();
  }

  /**
   * 写入数据到指定会话
   */
  writeToSession(sessionId: string, data: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }
    session.write(data);
  }

  /**
   * 调整指定会话大小
   */
  resizeSession(sessionId: string, cols: number, rows: number): void {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }
    session.resize(cols, rows);
  }

  /**
   * 获取会话列表
   */
  getSessions(): Array<{ id: string; shell: string; cwd: string; isAlive: boolean }> {
    return Array.from(this.sessions.entries()).map(([id, session]) => ({
      id,
      shell: session.shell,
      cwd: session.cwd,
      isAlive: session.isAlive,
    }));
  }

  /**
   * 获取指定会话
   */
  getSession(sessionId: string): PtySession | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * 获取会话数量
   */
  get sessionCount(): number {
    return this.sessions.size;
  }

  /**
   * 检查会话是否存在
   */
  hasSession(sessionId: string): boolean {
    return this.sessions.has(sessionId);
  }
}
