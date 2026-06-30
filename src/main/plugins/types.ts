/**
 * 插件系统类型定义
 */

/**
 * 插件清单
 */
export interface PluginManifest {
  /** 插件名称 */
  name: string;

  /** 显示名称 */
  displayName?: string;

  /** 插件版本 */
  version: string;

  /** 插件描述 */
  description: string;

  /** 插件作者 */
  author: string;

  /** 入口文件 */
  main: string;

  /** 激活事件 */
  activationEvents?: string[];

  /** 贡献内容 */
  contributes?: {
    commands?: PluginCommand[];
    completions?: PluginCompletion[];
    themes?: PluginTheme[];
  };

  /** 所需权限 */
  permissions?: PluginPermission[];

  /** 依赖 */
  dependencies?: Record<string, string>;
}

/**
 * 插件命令定义
 */
export interface PluginCommand {
  /** 命令 ID */
  command: string;

  /** 命令标题 */
  title: string;

  /** 命令分类 */
  category?: string;
}

/**
 * 插件补全定义
 */
export interface PluginCompletion {
  /** 命令名 */
  command: string;

  /** 补全规则文件 */
  file: string;
}

/**
 * 插件主题定义
 */
export interface PluginTheme {
  /** 主题名称 */
  name: string;

  /** 主题文件 */
  file: string;
}

/**
 * 插件权限类型
 */
export type PluginPermission =
  | 'filesystem.read'
  | 'filesystem.write'
  | 'network'
  | 'shell'
  | 'environment'
  | 'terminal.rawAccess';

/**
 * 插件状态
 */
export enum PluginStatus {
  /** 已发现 */
  DISCOVERED = 'discovered',

  /** 已加载 */
  LOADED = 'loaded',

  /** 已激活 */
  ACTIVE = 'active',

  /** 已禁用 */
  DISABLED = 'disabled',

  /** 错误 */
  ERROR = 'error',
}

/**
 * 插件实例
 */
export interface PluginInstance {
  /** 插件清单 */
  manifest: PluginManifest;

  /** 插件入口模块 */
  module: PluginModule;

  /** 插件上下文 */
  context: PluginContext;

  /** 插件状态 */
  status: PluginStatus;

  /** 插件目录 */
  directory: string;

  /** 错误信息 */
  error?: Error;
}

/**
 * 插件模块接口
 */
export interface PluginModule {
  /** 激活插件 */
  activate(context: PluginContext): Promise<void>;

  /** 停用插件（可选） */
  deactivate?(): Promise<void>;
}

/**
 * 插件上下文
 */
export interface PluginContext {
  /** 命令注册 */
  commands: CommandRegistry;

  /** 补全注册 */
  completion: CompletionRegistry;

  /** 事件系统 */
  events: EventEmitter;

  /** 配置管理 */
  config: ConfigurationManager;

  /** 存储 */
  storage: StorageManager;

  /** 日志 */
  logger: Logger;
}

/**
 * 命令注册接口
 */
export interface CommandRegistry {
  /** 注册命令 */
  register(command: string, handler: CommandHandler): Disposable;

  /** 执行命令 */
  execute(command: string, ...args: unknown[]): Promise<unknown>;

  /** 获取所有命令 */
  getAll(): Map<string, CommandHandler>;

  /** 清理所有注册 */
  dispose(): void;
}

/**
 * 命令处理器
 */
export type CommandHandler = (...args: unknown[]) => Promise<unknown> | unknown;

/**
 * 补全注册接口
 */
export interface CompletionRegistry {
  /** 注册补全提供者 */
  registerProvider(provider: CompletionProvider): Disposable;

  /** 清理所有注册 */
  dispose(): void;
}

/**
 * 补全提供者
 */
export interface CompletionProvider {
  /** 提供者名称 */
  name: string;

  /** 是否支持 */
  supports(input: string, cwd: string): boolean;

  /** 获取补全项 */
  provide(input: string, cwd: string): Promise<CompletionItem[]>;
}

/**
 * 补全项
 */
export interface CompletionItem {
  /** 标签 */
  label: string;

  /** 类型 */
  kind: string;

  /** 详情 */
  detail?: string;

  /** 文档 */
  documentation?: string;

  /** 插入文本 */
  insertText?: string;
}

/**
 * 事件发射器接口
 */
export interface EventEmitter {
  /** 监听事件 */
  on(event: string, listener: (...args: unknown[]) => void): Disposable;

  /** 监听一次事件 */
  once(event: string, listener: (...args: unknown[]) => void): Disposable;

  /** 触发事件 */
  emit(event: string, ...args: unknown[]): void;

  /** 移除所有监听 */
  dispose(): void;
}

/**
 * 配置管理接口
 */
export interface ConfigurationManager {
  /** 获取配置 */
  get<T>(key: string): T | undefined;

  /** 设置配置 */
  set(key: string, value: unknown): void;

  /** 监听配置变化 */
  onDidChange(key: string, listener: (value: unknown) => void): Disposable;
}

/**
 * 存储管理接口
 */
export interface StorageManager {
  /** 获取存储值 */
  get<T>(key: string): T | undefined;

  /** 设置存储值 */
  set(key: string, value: unknown): void;

  /** 删除存储值 */
  delete(key: string): void;

  /** 获取所有键 */
  keys(): string[];
}

/**
 * 日志接口
 */
export interface Logger {
  debug(message: string, ...args: unknown[]): void;
  info(message: string, ...args: unknown[]): void;
  warn(message: string, ...args: unknown[]): void;
  error(message: string, ...args: unknown[]): void;
}

/**
 * 可清理资源
 */
export interface Disposable {
  dispose(): void;
}
