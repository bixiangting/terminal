/**
 * 插件管理器
 * 负责插件发现、加载、激活、禁用、卸载
 */

import { EventEmitter } from 'events';
import { app, BrowserWindow } from 'electron';
import { join, dirname } from 'path';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'fs';
import {
  PluginManifest,
  PluginInstance,
  PluginModule,
  PluginContext,
  PluginStatus,
  Disposable,
} from './types';
import { PermissionManager } from './permissions/permission-manager';
import { createPluginContext } from './api/plugin-context';
import type { CompletionEngine } from '../core/completion/completion-engine';
import type { CommandHandler } from './types';

/**
 * 插件管理器事件
 */
interface PluginManagerEvents {
  'plugin:loaded': (name: string) => void;
  'plugin:activated': (name: string) => void;
  'plugin:deactivated': (name: string) => void;
  'plugin:error': (name: string, error: Error) => void;
  'plugin:unloaded': (name: string) => void;
}

/**
 * 插件管理器类
 */
export class PluginManager extends EventEmitter {
  private plugins: Map<string, PluginInstance> = new Map();
  private pluginDirs: string[];
  private permissionManager: PermissionManager;
  private completionEngine: CompletionEngine | null;
  private isInitialized: boolean = false;

  constructor(
    completionEngine?: CompletionEngine,
    getParentWindow?: () => BrowserWindow | null,
  ) {
    super();
    this.permissionManager = new PermissionManager(getParentWindow);
    this.completionEngine = completionEngine || null;

    // 设置插件目录
    this.pluginDirs = [
      join(app.getPath('home'), '.terminal', 'plugins'),
      join(app.getPath('userData'), 'plugins'),
      // 内置示例插件目录
      join(__dirname, 'examples'),
    ];
  }

  /**
   * 初始化插件系统
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    // 确保插件目录存在
    this.ensurePluginDirs();

    // 扫描并加载插件
    await this.scanAndLoadPlugins();

    this.isInitialized = true;
  }

  /**
   * 确保插件目录存在
   */
  private ensurePluginDirs(): void {
    for (const dir of this.pluginDirs) {
      if (!existsSync(dir)) {
        try {
          mkdirSync(dir, { recursive: true });
        } catch {
          // 在 asar 打包环境下 mkdir 会失败（只读），忽略即可
        }
      }
    }
  }

  /**
   * 扫描并加载插件
   */
  private async scanAndLoadPlugins(): Promise<void> {
    for (const dir of this.pluginDirs) {
      if (!existsSync(dir)) continue;

      const entries = readdirSync(dir);
      for (const entry of entries) {
        const pluginDir = join(dir, entry);
        const manifestPath = join(pluginDir, 'plugin.json');

        if (existsSync(manifestPath)) {
          try {
            await this.loadPlugin(pluginDir);
          } catch (error) {
            console.error(`Failed to load plugin from ${pluginDir}:`, error);
          }
        }
      }
    }
  }

  /**
   * 加载插件
   */
  async loadPlugin(pluginDir: string): Promise<PluginInstance> {
    const manifestPath = join(pluginDir, 'plugin.json');
    const manifestContent = readFileSync(manifestPath, 'utf-8');
    const manifest: PluginManifest = JSON.parse(manifestContent);

    // 验证清单
    this.validateManifest(manifest);

    // 检查是否已加载
    if (this.plugins.has(manifest.name)) {
      throw new Error(`Plugin ${manifest.name} is already loaded`);
    }

    // 检查权限
    if (manifest.permissions) {
      const granted = await this.permissionManager.checkPermissions(
        manifest.name,
        manifest.permissions,
      );
      if (!granted) {
        throw new Error(`Permissions not granted for plugin ${manifest.name}`);
      }
    }

    // 加载插件模块
    const mainPath = join(pluginDir, manifest.main);
    if (!existsSync(mainPath)) {
      throw new Error(`Plugin main file not found: ${mainPath}`);
    }

    let module: PluginModule;
    try {
      module = await import(mainPath);
    } catch (error) {
      throw new Error(`Failed to import plugin module: ${error}`);
    }

    // 创建插件上下文
    const context = createPluginContext(manifest);

    // 创建插件实例
    const instance: PluginInstance = {
      manifest,
      module,
      context,
      status: PluginStatus.LOADED,
      directory: pluginDir,
    };

    this.plugins.set(manifest.name, instance);
    this.emit('plugin:loaded', manifest.name);

    return instance;
  }

  /**
   * 激活插件
   */
  async activatePlugin(name: string): Promise<void> {
    const instance = this.plugins.get(name);
    if (!instance) {
      throw new Error(`Plugin ${name} not found`);
    }

    if (instance.status === PluginStatus.ACTIVE) {
      return; // 已经激活
    }

    try {
      await instance.module.activate(instance.context);
      instance.status = PluginStatus.ACTIVE;
      this.emit('plugin:activated', name);
    } catch (error) {
      instance.status = PluginStatus.ERROR;
      instance.error = error as Error;
      this.emit('plugin:error', name, error as Error);
      throw error;
    }
  }

  /**
   * 停用插件
   */
  async deactivatePlugin(name: string): Promise<void> {
    const instance = this.plugins.get(name);
    if (!instance) {
      throw new Error(`Plugin ${name} not found`);
    }

    if (instance.status !== PluginStatus.ACTIVE) {
      return; // 未激活
    }

    try {
      if (instance.module.deactivate) {
        await instance.module.deactivate();
      }
      instance.status = PluginStatus.DISABLED;
      this.emit('plugin:deactivated', name);
    } catch (error) {
      this.emit('plugin:error', name, error as Error);
      throw error;
    }
  }

  /**
   * 卸载插件
   */
  async unloadPlugin(name: string): Promise<void> {
    const instance = this.plugins.get(name);
    if (!instance) {
      throw new Error(`Plugin ${name} not found`);
    }

    // 先停用
    if (instance.status === PluginStatus.ACTIVE) {
      await this.deactivatePlugin(name);
    }

    // 清理资源
    instance.context.commands.dispose();
    instance.context.completion.dispose();
    instance.context.events.dispose();

    this.plugins.delete(name);
    this.emit('plugin:unloaded', name);
  }

  /**
   * 禁用插件
   */
  disablePlugin(name: string): void {
    const instance = this.plugins.get(name);
    if (!instance) {
      throw new Error(`Plugin ${name} not found`);
    }

    instance.status = PluginStatus.DISABLED;
  }

  /**
   * 启用插件
   */
  enablePlugin(name: string): void {
    const instance = this.plugins.get(name);
    if (!instance) {
      throw new Error(`Plugin ${name} not found`);
    }

    if (instance.status === PluginStatus.DISABLED) {
      instance.status = PluginStatus.LOADED;
    }
  }

  /**
   * 获取插件列表
   */
  getPlugins(): PluginInstance[] {
    return Array.from(this.plugins.values());
  }

  /**
   * 获取指定插件
   */
  getPlugin(name: string): PluginInstance | undefined {
    return this.plugins.get(name);
  }

  /**
   * 获取活跃插件
   */
  getActivePlugins(): PluginInstance[] {
    return Array.from(this.plugins.values()).filter(
      (p) => p.status === PluginStatus.ACTIVE,
    );
  }

  /**
   * 检查插件是否已加载
   */
  hasPlugin(name: string): boolean {
    return this.plugins.has(name);
  }

  /**
   * 验证清单
   */
  private validateManifest(manifest: PluginManifest): void {
    if (!manifest.name) {
      throw new Error('Plugin manifest missing "name" field');
    }
    if (!manifest.version) {
      throw new Error('Plugin manifest missing "version" field');
    }
    if (!manifest.main) {
      throw new Error('Plugin manifest missing "main" field');
    }
  }

  /**
   * 重新加载插件
   */
  async reloadPlugin(name: string): Promise<void> {
    const instance = this.plugins.get(name);
    if (!instance) {
      throw new Error(`Plugin ${name} not found`);
    }

    const directory = instance.directory;
    await this.unloadPlugin(name);
    await this.loadPlugin(directory);
  }

  /**
   * 获取权限管理器
   */
  getPermissionManager(): PermissionManager {
    return this.permissionManager;
  }

  /**
   * 加载所有插件
   */
  async loadAllPlugins(): Promise<void> {
    // 确保插件目录存在
    this.ensurePluginDirs();

    // 扫描并加载插件
    for (const dir of this.pluginDirs) {
      if (!existsSync(dir)) continue;

      try {
        const entries = readdirSync(dir);
        for (const entry of entries) {
          const pluginDir = join(dir, entry);
          const manifestPath = join(pluginDir, 'plugin.json');

          if (existsSync(manifestPath) && statSync(pluginDir).isDirectory()) {
            try {
              await this.loadPlugin(pluginDir);
            } catch (error) {
              console.error(`Failed to load plugin from ${pluginDir}:`, error);
            }
          }
        }
      } catch (error) {
        console.error(`Failed to scan plugin directory ${dir}:`, error);
      }
    }

    this.isInitialized = true;
  }

  /**
   * 获取已加载插件列表
   */
  getLoadedPlugins(): Array<{ id: string; name: string; version: string; status: PluginStatus }> {
    return Array.from(this.plugins.values()).map((instance) => ({
      id: instance.manifest.name,
      name: instance.manifest.displayName || instance.manifest.name,
      version: instance.manifest.version,
      status: instance.status,
    }));
  }

  /**
   * 获取所有插件注册的命令
   */
  getAllCommands(): Map<string, CommandHandler> {
    const commands = new Map<string, CommandHandler>();
    for (const instance of this.plugins.values()) {
      if (instance.status === PluginStatus.ACTIVE) {
        const pluginCommands = instance.context.commands.getAll();
        for (const [name, handler] of pluginCommands) {
          commands.set(name, handler);
        }
      }
    }
    return commands;
  }

  /**
   * 清理所有插件
   */
  async dispose(): Promise<void> {
    for (const [name] of this.plugins) {
      try {
        await this.unloadPlugin(name);
      } catch (error) {
        console.error(`Failed to unload plugin ${name}:`, error);
      }
    }
    this.plugins.clear();
    this.removeAllListeners();
  }
}
