/**
 * 插件上下文工厂
 * 创建插件运行所需的上下文对象
 */

import { EventEmitter as NodeEventEmitter } from 'events';
import {
  PluginManifest,
  PluginContext,
  CommandRegistry,
  CompletionRegistry,
  ConfigurationManager,
  StorageManager,
  Logger,
  Disposable,
  CommandHandler,
  CompletionProvider,
} from '../types';

/**
 * 创建插件上下文
 */
export function createPluginContext(manifest: PluginManifest): PluginContext {
  return {
    commands: new CommandRegistryImpl(manifest.name),
    completion: new CompletionRegistryImpl(manifest.name),
    events: new EventEmitterImpl(),
    config: new ConfigurationManagerImpl(manifest.name),
    storage: new StorageManagerImpl(manifest.name),
    logger: new LoggerImpl(manifest.name),
  };
}

/**
 * 命令注册实现
 */
class CommandRegistryImpl implements CommandRegistry, Disposable {
  private commands: Map<string, CommandHandler> = new Map();
  private pluginName: string;

  constructor(pluginName: string) {
    this.pluginName = pluginName;
  }

  register(command: string, handler: CommandHandler): Disposable {
    const fullCommand = `${this.pluginName}.${command}`;
    this.commands.set(fullCommand, handler);

    return {
      dispose: () => {
        this.commands.delete(fullCommand);
      },
    };
  }

  async execute(command: string, ...args: unknown[]): Promise<unknown> {
    const handler = this.commands.get(command);
    if (!handler) {
      throw new Error(`Command ${command} not found`);
    }
    return handler(...args);
  }

  getAll(): Map<string, CommandHandler> {
    return new Map(this.commands);
  }

  dispose(): void {
    this.commands.clear();
  }
}

/**
 * 补全注册实现
 */
class CompletionRegistryImpl implements CompletionRegistry, Disposable {
  private providers: Map<string, CompletionProvider> = new Map();
  private pluginName: string;

  constructor(pluginName: string) {
    this.pluginName = pluginName;
  }

  registerProvider(provider: CompletionProvider): Disposable {
    const key = `${this.pluginName}.${provider.name}`;
    this.providers.set(key, provider);

    return {
      dispose: () => {
        this.providers.delete(key);
      },
    };
  }

  getProviders(): Map<string, CompletionProvider> {
    return new Map(this.providers);
  }

  dispose(): void {
    this.providers.clear();
  }
}

/**
 * 事件发射器实现
 */
class EventEmitterImpl implements Disposable {
  private emitter: NodeEventEmitter = new NodeEventEmitter();
  private disposables: Disposable[] = [];

  on(event: string, listener: (...args: unknown[]) => void): Disposable {
    this.emitter.on(event, listener);

    const disposable: Disposable = {
      dispose: () => {
        this.emitter.off(event, listener);
      },
    };

    this.disposables.push(disposable);
    return disposable;
  }

  once(event: string, listener: (...args: unknown[]) => void): Disposable {
    this.emitter.once(event, listener);

    const disposable: Disposable = {
      dispose: () => {
        this.emitter.off(event, listener);
      },
    };

    this.disposables.push(disposable);
    return disposable;
  }

  emit(event: string, ...args: unknown[]): void {
    this.emitter.emit(event, ...args);
  }

  dispose(): void {
    for (const disposable of this.disposables) {
      disposable.dispose();
    }
    this.disposables = [];
    this.emitter.removeAllListeners();
  }
}

/**
 * 配置管理实现
 */
class ConfigurationManagerImpl implements ConfigurationManager {
  private config: Map<string, unknown> = new Map();
  private pluginName: string;
  private changeListeners: Map<string, Set<(value: unknown) => void>> = new Map();

  constructor(pluginName: string) {
    this.pluginName = pluginName;
    this.loadConfig();
  }

  private loadConfig(): void {
    // TODO: 从文件加载配置
  }

  private saveConfig(): void {
    // TODO: 保存配置到文件
  }

  get<T>(key: string): T | undefined {
    return this.config.get(key) as T | undefined;
  }

  set(key: string, value: unknown): void {
    this.config.set(key, value);
    this.saveConfig();

    // 通知监听器
    const listeners = this.changeListeners.get(key);
    if (listeners) {
      for (const listener of listeners) {
        listener(value);
      }
    }
  }

  onDidChange(key: string, listener: (value: unknown) => void): Disposable {
    if (!this.changeListeners.has(key)) {
      this.changeListeners.set(key, new Set());
    }

    this.changeListeners.get(key)!.add(listener);

    return {
      dispose: () => {
        this.changeListeners.get(key)?.delete(listener);
      },
    };
  }
}

/**
 * 存储管理实现
 */
class StorageManagerImpl implements StorageManager {
  private storage: Map<string, unknown> = new Map();
  private pluginName: string;

  constructor(pluginName: string) {
    this.pluginName = pluginName;
    this.loadStorage();
  }

  private loadStorage(): void {
    // TODO: 从文件加载存储
  }

  private saveStorage(): void {
    // TODO: 保存存储到文件
  }

  get<T>(key: string): T | undefined {
    return this.storage.get(key) as T | undefined;
  }

  set(key: string, value: unknown): void {
    this.storage.set(key, value);
    this.saveStorage();
  }

  delete(key: string): void {
    this.storage.delete(key);
    this.saveStorage();
  }

  keys(): string[] {
    return Array.from(this.storage.keys());
  }
}

/**
 * 日志实现
 */
class LoggerImpl implements Logger {
  private pluginName: string;

  constructor(pluginName: string) {
    this.pluginName = pluginName;
  }

  debug(message: string, ...args: unknown[]): void {
    console.debug(`[${this.pluginName}] ${message}`, ...args);
  }

  info(message: string, ...args: unknown[]): void {
    console.info(`[${this.pluginName}] ${message}`, ...args);
  }

  warn(message: string, ...args: unknown[]): void {
    console.warn(`[${this.pluginName}] ${message}`, ...args);
  }

  error(message: string, ...args: unknown[]): void {
    console.error(`[${this.pluginName}] ${message}`, ...args);
  }
}
