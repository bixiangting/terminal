/**
 * 补全引擎
 * 聚合静态规则、动态 Provider、路径和历史候选
 *
 * 设计原则：
 * - Provider 超过 200ms 自动丢弃本次结果
 * - 补全面板可先展示快速结果，再增量追加慢结果
 * - 缓存常用查询结果
 */

import { EventEmitter } from 'events';
import { CommandParser, ParsedCommand } from './command-parser';
import { ContextDetector, CompletionContext, ProjectType } from './context-detector';
import { calculateSimilarity, fuzzyMatch } from '../../../shared/utils';
import { COMPLETION } from '../../../shared/constants';

/**
 * 补全项类型
 */
export enum CompletionKind {
  COMMAND = 'command',
  SUBCOMMAND = 'subcommand',
  OPTION = 'option',
  OPTION_VALUE = 'option_value',
  ARGUMENT = 'argument',
  FILE = 'file',
  DIRECTORY = 'directory',
  HISTORY = 'history',
  SCRIPT = 'script',
  BRANCH = 'branch',
  REMOTE = 'remote',
  CONTAINER = 'container',
  IMAGE = 'image',
}

/**
 * 补全项
 */
export interface CompletionItem {
  /** 显示标签 */
  label: string;

  /** 补全类型 */
  kind: CompletionKind;

  /** 详细描述 */
  detail?: string;

  /** 文档说明 */
  documentation?: string;

  /** 插入文本 */
  insertText?: string;

  /** 排序文本 */
  sortText?: string;

  /** 过滤文本 */
  filterText?: string;

  /** 图标 */
  icon?: string;

  /** 数据来源 */
  source: string;

  /** 相关度分数 (0-1) */
  score: number;
}

/**
 * 补全结果
 */
export interface CompletionResult {
  /** 补全项列表 */
  items: CompletionItem[];

  /** 是否有更多结果 */
  hasMore: boolean;

  /** 补全起始位置 */
  startPosition: number;

  /** 查询耗时 */
  duration: number;
}

/**
 * 补全 Provider 接口
 */
export interface CompletionProvider {
  /** Provider 名称 */
  name: string;

  /** 是否支持当前上下文 */
  supports(context: CompletionContext, parsed: ParsedCommand): boolean;

  /** 获取补全项 */
  provide(context: CompletionContext, parsed: ParsedCommand): Promise<CompletionItem[]>;

  /** 优先级 (越高越优先) */
  priority: number;
}

/**
 * LRU 缓存
 */
class LRUCache<K, V> {
  private cache: Map<K, V> = new Map();
  private readonly maxSize: number;

  constructor(maxSize: number) {
    this.maxSize = maxSize;
  }

  get(key: K): V | undefined {
    const value = this.cache.get(key);
    if (value !== undefined) {
      // 移到最后（最近使用）
      this.cache.delete(key);
      this.cache.set(key, value);
    }
    return value;
  }

  set(key: K, value: V): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.maxSize) {
      // 删除最久未使用的
      const firstKey = this.cache.keys().next().value;
      if (firstKey !== undefined) {
        this.cache.delete(firstKey);
      }
    }
    this.cache.set(key, value);
  }

  clear(): void {
    this.cache.clear();
  }
}

/**
 * 补全引擎类
 */
export class CompletionEngine extends EventEmitter {
  private parser: CommandParser;
  private contextDetector: ContextDetector;
  private providers: CompletionProvider[] = [];
  private cache: LRUCache<string, CompletionResult>;

  constructor() {
    super();
    this.parser = new CommandParser();
    this.contextDetector = new ContextDetector();
    this.cache = new LRUCache(COMPLETION.CACHE_SIZE);

    // 注册内置 Provider
    this.registerBuiltinProviders();
  }

  /**
   * 注册内置 Provider
   */
  private registerBuiltinProviders(): void {
    // 命令 Provider
    this.registerProvider({
      name: 'commands',
      priority: 100,
      supports: (context, parsed) => {
        return parsed.currentTokenType === 'command' || parsed.command === '';
      },
      provide: async (context, parsed) => {
        return this.getCommandCompletions(context, parsed.currentToken);
      },
    });

    // 路径 Provider
    this.registerProvider({
      name: 'paths',
      priority: 90,
      supports: (context, parsed) => {
        return (
          parsed.currentTokenType === 'argument' &&
          (parsed.currentToken.startsWith('./') ||
            parsed.currentToken.startsWith('../') ||
            parsed.currentToken.startsWith('/') ||
            parsed.currentToken.startsWith('~'))
        );
      },
      provide: async (context, parsed) => {
        return this.getPathCompletions(context.cwd, parsed.currentToken);
      },
    });

    // Git Provider
    this.registerProvider({
      name: 'git',
      priority: 80,
      supports: (context, parsed) => {
        return parsed.command === 'git' && context.git !== undefined;
      },
      provide: async (context, parsed) => {
        return this.getGitCompletions(context, parsed);
      },
    });

    // npm Provider
    this.registerProvider({
      name: 'npm',
      priority: 80,
      supports: (context, parsed) => {
        return (
          (parsed.command === 'npm' || parsed.command === 'yarn' || parsed.command === 'pnpm') &&
          parsed.subcommand === 'run' &&
          context.project?.type === ProjectType.NODE
        );
      },
      provide: async (context) => {
        return this.getNpmScriptCompletions(context);
      },
    });

    // Make Provider
    this.registerProvider({
      name: 'make',
      priority: 80,
      supports: (context, parsed) => {
        return parsed.command === 'make' && context.project?.makeTargets !== undefined;
      },
      provide: async (context) => {
        return this.getMakeTargetCompletions(context);
      },
    });

    // Docker Provider
    this.registerProvider({
      name: 'docker',
      priority: 80,
      supports: (context, parsed) => {
        return parsed.command === 'docker' || parsed.command === 'docker-compose';
      },
      provide: async (context, parsed) => {
        return this.getDockerCompletions(context, parsed);
      },
    });
  }

  /**
   * 注册 Provider
   */
  registerProvider(provider: CompletionProvider): void {
    this.providers.push(provider);
    this.providers.sort((a, b) => b.priority - a.priority);
  }

  /**
   * 移除 Provider
   */
  unregisterProvider(name: string): void {
    this.providers = this.providers.filter((p) => p.name !== name);
  }

  /**
   * 获取补全建议
   */
  async getCompletions(
    input: string,
    cursorPosition: number,
    cwd: string,
    shell: string,
  ): Promise<CompletionResult> {
    const startTime = Date.now();

    // 检查缓存
    const cacheKey = `${input}:${cursorPosition}:${cwd}`;
    const cached = this.cache.get(cacheKey);
    if (cached) {
      return cached;
    }

    // 解析命令
    const parsed = this.parser.parse(input, cursorPosition);

    // 检测上下文
    const context = await this.contextDetector.detect(cwd, shell);

    // 收集所有 Provider 的结果
    const allItems: CompletionItem[] = [];
    const providerPromises: Promise<void>[] = [];

    for (const provider of this.providers) {
      if (provider.supports(context, parsed)) {
        const promise = this.collectProviderResults(
          provider,
          context,
          parsed,
          allItems,
        );
        providerPromises.push(promise);
      }
    }

    // 等待所有 Provider 完成（带超时）
    await Promise.allSettled(providerPromises);

    // 排序和去重
    const sortedItems = this.rankAndDeduplicate(allItems, parsed.currentToken);

    // 限制结果数量
    const limitedItems = sortedItems.slice(0, COMPLETION.MAX_SUGGESTIONS);

    const result: CompletionResult = {
      items: limitedItems,
      hasMore: sortedItems.length > COMPLETION.MAX_SUGGESTIONS,
      startPosition: this.parser.getCompletionStartPosition(input, cursorPosition),
      duration: Date.now() - startTime,
    };

    // 缓存结果
    this.cache.set(cacheKey, result);

    return result;
  }

  /**
   * 收集 Provider 结果（带超时）
   */
  private async collectProviderResults(
    provider: CompletionProvider,
    context: CompletionContext,
    parsed: ParsedCommand,
    allItems: CompletionItem[],
  ): Promise<void> {
    try {
      const items = await Promise.race([
        provider.provide(context, parsed),
        this.timeout(COMPLETION.PROVIDER_TIMEOUT),
      ]);

      if (Array.isArray(items)) {
        allItems.push(...items);
      }
    } catch (error) {
      // Provider 超时或出错，记录但不阻断
      console.warn(`Completion provider ${provider.name} failed:`, error);
    }
  }

  /**
   * 超时 Promise
   */
  private timeout(ms: number): Promise<never> {
    return new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Timeout')), ms);
    });
  }

  /**
   * 排序和去重
   */
  private rankAndDeduplicate(items: CompletionItem[], query: string): CompletionItem[] {
    // 去重
    const seen = new Set<string>();
    const uniqueItems = items.filter((item) => {
      const key = item.label;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    // 计算分数
    const scoredItems = uniqueItems.map((item) => ({
      ...item,
      score: this.calculateScore(item, query),
    }));

    // 排序
    return scoredItems.sort((a, b) => {
      // 先按分数降序
      if (Math.abs(a.score - b.score) > 0.01) {
        return b.score - a.score;
      }
      // 分数相同时按类型优先级
      const kindPriority: Record<string, number> = {
        [CompletionKind.COMMAND]: 10,
        [CompletionKind.SUBCOMMAND]: 9,
        [CompletionKind.SCRIPT]: 8,
        [CompletionKind.BRANCH]: 7,
        [CompletionKind.OPTION]: 6,
        [CompletionKind.FILE]: 5,
        [CompletionKind.DIRECTORY]: 4,
        [CompletionKind.HISTORY]: 3,
        [CompletionKind.ARGUMENT]: 2,
      };
      return (kindPriority[b.kind] || 0) - (kindPriority[a.kind] || 0);
    });
  }

  /**
   * 计算相关度分数
   */
  private calculateScore(item: CompletionItem, query: string): number {
    if (!query) return item.score || 0.5;

    const label = item.filterText || item.label;
    let score = 0;

    // 前缀匹配
    if (label.toLowerCase().startsWith(query.toLowerCase())) {
      score += 0.8;
    }
    // 模糊匹配
    else if (fuzzyMatch(query, label)) {
      score += 0.5;
    }
    // 相似度
    else {
      score += calculateSimilarity(query, label) * 0.3;
    }

    // 合并 Provider 分数
    score = score * 0.7 + (item.score || 0.5) * 0.3;

    return Math.min(1, Math.max(0, score));
  }

  /**
   * 获取命令补全
   */
  private async getCommandCompletions(
    context: CompletionContext,
    query: string,
  ): Promise<CompletionItem[]> {
    const items: CompletionItem[] = [];
    const queryLower = query.toLowerCase();

    // 过滤匹配的命令
    for (const cmd of context.availableCommands) {
      if (cmd.toLowerCase().startsWith(queryLower) || fuzzyMatch(query, cmd)) {
        items.push({
          label: cmd,
          kind: CompletionKind.COMMAND,
          source: 'commands',
          score: 0.5,
        });
      }
    }

    return items;
  }

  /**
   * 获取路径补全
   */
  private async getPathCompletions(
    cwd: string,
    query: string,
  ): Promise<CompletionItem[]> {
    const items: CompletionItem[] = [];

    try {
      const { readdirSync, statSync } = await import('fs');
      const { resolve, join, basename } = await import('path');

      // 解析路径
      let dir: string;
      let prefix: string;

      if (query.startsWith('~')) {
        const home = process.env.HOME || '';
        dir = resolve(home, query.slice(1));
        prefix = query.slice(1);
      } else if (query.startsWith('/')) {
        dir = resolve(query);
        prefix = query;
      } else {
        dir = resolve(cwd, query);
        prefix = query;
      }

      // 获取目录内容
      const parentDir = dirname(dir);
      const files = readdirSync(parentDir);

      for (const file of files) {
        // 跳过隐藏文件（除非明确输入 .）
        if (file.startsWith('.') && !basename(query).startsWith('.')) {
          continue;
        }

        const fullPath = join(parentDir, file);
        try {
          const stat = statSync(fullPath);
          const isDir = stat.isDirectory();

          items.push({
            label: file,
            kind: isDir ? CompletionKind.DIRECTORY : CompletionKind.FILE,
            detail: isDir ? '目录' : '文件',
            insertText: isDir ? `${file}/` : file,
            source: 'paths',
            score: 0.5,
          });
        } catch {
          // 忽略无法访问的文件
        }
      }
    } catch {
      // 路径解析失败
    }

    return items;
  }

  /**
   * 获取 Git 补全
   */
  private async getGitCompletions(
    context: CompletionContext,
    parsed: ParsedCommand,
  ): Promise<CompletionItem[]> {
    const items: CompletionItem[] = [];
    const git = context.git!;

    // Git 子命令
    if (parsed.currentTokenType === 'subcommand' || !parsed.subcommand) {
      const subcommands = [
        'add', 'bisect', 'branch', 'checkout', 'clone', 'commit',
        'diff', 'fetch', 'grep', 'init', 'log', 'merge', 'mv',
        'pull', 'push', 'rebase', 'reset', 'restore', 'rm', 'show',
        'stash', 'status', 'switch', 'tag',
      ];

      for (const cmd of subcommands) {
        if (cmd.startsWith(parsed.currentToken)) {
          items.push({
            label: cmd,
            kind: CompletionKind.SUBCOMMAND,
            source: 'git',
            score: 0.7,
          });
        }
      }
    }

    // Git 分支补全
    if (
      parsed.subcommand &&
      ['checkout', 'switch', 'merge', 'rebase', 'push'].includes(parsed.subcommand)
    ) {
      for (const branch of git.recentBranches) {
        if (branch.startsWith(parsed.currentToken)) {
          items.push({
            label: branch,
            kind: CompletionKind.BRANCH,
            detail: '分支',
            source: 'git',
            score: 0.6,
          });
        }
      }
    }

    // Git 远程仓库补全
    if (parsed.subcommand === 'push' || parsed.subcommand === 'pull') {
      for (const remote of git.remotes) {
        if (remote.startsWith(parsed.currentToken)) {
          items.push({
            label: remote,
            kind: CompletionKind.REMOTE,
            detail: '远程仓库',
            source: 'git',
            score: 0.6,
          });
        }
      }
    }

    return items;
  }

  /**
   * 获取 npm scripts 补全
   */
  private async getNpmScriptCompletions(context: CompletionContext): Promise<CompletionItem[]> {
    const items: CompletionItem[] = [];
    const scripts = context.project?.scripts;

    if (scripts) {
      for (const [name, command] of Object.entries(scripts)) {
        items.push({
          label: name,
          kind: CompletionKind.SCRIPT,
          detail: command,
          documentation: `npm run ${name}`,
          source: 'npm',
          score: 0.7,
        });
      }
    }

    return items;
  }

  /**
   * 获取 Make targets 补全
   */
  private async getMakeTargetCompletions(context: CompletionContext): Promise<CompletionItem[]> {
    const items: CompletionItem[] = [];
    const targets = context.project?.makeTargets;

    if (targets) {
      for (const target of targets) {
        items.push({
          label: target,
          kind: CompletionKind.SCRIPT,
          detail: 'Makefile target',
          source: 'make',
          score: 0.7,
        });
      }
    }

    return items;
  }

  /**
   * 获取 Docker 补全
   */
  private async getDockerCompletions(
    context: CompletionContext,
    parsed: ParsedCommand,
  ): Promise<CompletionItem[]> {
    const items: CompletionItem[] = [];

    // Docker 子命令
    if (parsed.currentTokenType === 'subcommand' || !parsed.subcommand) {
      const subcommands = [
        'build', 'commit', 'cp', 'create', 'diff', 'events',
        'exec', 'export', 'history', 'images', 'import', 'info',
        'inspect', 'kill', 'load', 'login', 'logout', 'logs',
        'pause', 'port', 'ps', 'pull', 'push', 'rename', 'restart',
        'rm', 'rmi', 'run', 'save', 'search', 'start', 'stop',
        'tag', 'top', 'unpause', 'update', 'version', 'wait',
      ];

      for (const cmd of subcommands) {
        if (cmd.startsWith(parsed.currentToken)) {
          items.push({
            label: cmd,
            kind: CompletionKind.SUBCOMMAND,
            source: 'docker',
            score: 0.7,
          });
        }
      }
    }

    return items;
  }

  /**
   * 清除缓存
   */
  clearCache(): void {
    this.cache.clear();
    this.contextDetector.clearCache();
  }
}

// 辅助函数
function dirname(path: string): string {
  const parts = path.split('/');
  parts.pop();
  return parts.join('/') || '/';
}
