/**
 * Electron 主进程入口
 */

import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { join } from 'path';
import { PtySession } from './core/pty/pty-session';
import { SessionManager } from './core/pty/session-manager';
import { ConfigManager } from './core/config/config-manager';
import { CompletionEngine } from './core/completion/completion-engine';
import { PluginManager } from './plugins/plugin-manager';
import { HistoryManager } from './core/history/history-manager';
import { ShellHookManager } from './core/shell/shell-hook';
import { URLSchemeManager } from './core/url-scheme';
import { PerformanceMonitor } from './core/performance';
import { IPC_CHANNELS } from '../shared/constants';
import type { PtyOptions, PtyResizeOptions } from '../shared/types';

// 单例管理器
let mainWindow: BrowserWindow | null = null;
let sessionManager: SessionManager | null = null;
let configManager: ConfigManager | null = null;
let completionEngine: CompletionEngine | null = null;
let pluginManager: PluginManager | null = null;
let historyManager: HistoryManager | null = null;
let shellHookManager: ShellHookManager | null = null;
let urlSchemeManager: URLSchemeManager | null = null;
let performanceMonitor: PerformanceMonitor | null = null;

/**
 * 创建主窗口
 */
function createMainWindow(): BrowserWindow {
  const config = configManager?.getConfig();

  const window = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    title: 'Terminal',
    titleBarStyle: 'hiddenInset',
    backgroundColor: config?.colors.background || '#1e1e2e',
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false, // 需要 node-pty
    },
    show: false,
  });

  // 开发环境加载 Vite 开发服务器
  if (process.env.NODE_ENV === 'development') {
    window.loadURL('http://localhost:5173');
    window.webContents.openDevTools();
  } else {
    window.loadFile(join(__dirname, '../renderer/index.html'));
  }

  // 窗口准备好后显示
  window.once('ready-to-show', () => {
    window.show();
    window.focus();
  });

  // 处理外部链接
  window.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  return window;
}

/**
 * 注册 IPC 处理器
 */
function registerIpcHandlers(): void {
  // 创建会话
  ipcMain.handle(IPC_CHANNELS.SESSION_CREATE, async (_event, options: PtyOptions) => {
    if (!sessionManager) throw new Error('SessionManager not initialized');
    return sessionManager.createSession(options);
  });

  // 关闭会话
  ipcMain.handle(IPC_CHANNELS.SESSION_CLOSE, async (_event, sessionId: string) => {
    if (!sessionManager) throw new Error('SessionManager not initialized');
    sessionManager.closeSession(sessionId);
  });

  // 获取会话列表
  ipcMain.handle(IPC_CHANNELS.SESSION_LIST, async () => {
    if (!sessionManager) throw new Error('SessionManager not initialized');
    return sessionManager.getSessions();
  });

  // 写入 PTY 数据
  ipcMain.handle(
    IPC_CHANNELS.PTY_WRITE,
    async (_event, sessionId: string, data: string) => {
      if (!sessionManager) throw new Error('SessionManager not initialized');
      sessionManager.writeToSession(sessionId, data);
    },
  );

  // 调整 PTY 大小
  ipcMain.handle(
    IPC_CHANNELS.PTY_RESIZE,
    async (_event, sessionId: string, options: PtyResizeOptions) => {
      if (!sessionManager) throw new Error('SessionManager not initialized');
      sessionManager.resizeSession(sessionId, options.cols, options.rows);
    },
  );

  // 获取配置
  ipcMain.handle(IPC_CHANNELS.CONFIG_GET, async (_event, key?: string) => {
    if (!configManager) throw new Error('ConfigManager not initialized');
    if (key) return configManager.get(key);
    return configManager.getConfig();
  });

  // 设置配置
  ipcMain.handle(
    IPC_CHANNELS.CONFIG_SET,
    async (_event, key: string, value: unknown) => {
      if (!configManager) throw new Error('ConfigManager not initialized');
      configManager.set(key, value);
    },
  );

  // 重置配置
  ipcMain.handle(IPC_CHANNELS.CONFIG_RESET, async () => {
    if (!configManager) throw new Error('ConfigManager not initialized');
    configManager.reset();
  });

  // 获取补全建议
  ipcMain.handle(
    IPC_CHANNELS.COMPLETION_GET,
    async (_event, input: string, cursorPosition: number, cwd: string, shell: string) => {
      if (!completionEngine) throw new Error('CompletionEngine not initialized');
      return completionEngine.getCompletions(input, cursorPosition, cwd, shell);
    },
  );

  // 窗口操作
  ipcMain.on(IPC_CHANNELS.WINDOW_MINIMIZE, () => mainWindow?.minimize());
  ipcMain.on(IPC_CHANNELS.WINDOW_MAXIMIZE, () => {
    if (mainWindow?.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow?.maximize();
    }
  });
  ipcMain.on(IPC_CHANNELS.WINDOW_CLOSE, () => mainWindow?.close());
}

/**
 * 注册插件相关的 IPC 处理器
 */
function registerPluginIpcHandlers(): void {
  // 获取已加载插件列表
  ipcMain.handle('plugin:list', async () => {
    if (!pluginManager) throw new Error('PluginManager not initialized');
    return pluginManager.getLoadedPlugins();
  });

  // 激活插件
  ipcMain.handle('plugin:activate', async (_event, pluginId: string) => {
    if (!pluginManager) throw new Error('PluginManager not initialized');
    return pluginManager.activatePlugin(pluginId);
  });

  // 停用插件
  ipcMain.handle('plugin:deactivate', async (_event, pluginId: string) => {
    if (!pluginManager) throw new Error('PluginManager not initialized');
    return pluginManager.deactivatePlugin(pluginId);
  });

  // 执行插件命令
  ipcMain.handle('plugin:executeCommand', async (_event, command: string, ...args: unknown[]) => {
    if (!pluginManager) throw new Error('PluginManager not initialized');
    const allCommands = pluginManager.getAllCommands();
    const handler = allCommands.get(command);
    if (!handler) throw new Error(`Command not found: ${command}`);
    return handler(...args);
  });

  // Shell Hook 安装
  ipcMain.handle('shell-hook:install', async () => {
    if (!shellHookManager) throw new Error('ShellHookManager not initialized');
    shellHookManager.install();
    return { success: true, scriptPath: shellHookManager.getInitScriptPath() };
  });

  // Shell Hook 卸载
  ipcMain.handle('shell-hook:uninstall', async () => {
    if (!shellHookManager) throw new Error('ShellHookManager not initialized');
    shellHookManager.uninstall();
    return { success: true };
  });

  // 获取 Shell Hook 状态
  ipcMain.handle('shell-hook:status', async () => {
    if (!shellHookManager) throw new Error('ShellHookManager not initialized');
    return {
      installed: true,
      scriptPath: shellHookManager.getInitScriptPath(),
      hookDir: shellHookManager.getHookDir(),
    };
  });

  // 获取性能指标
  ipcMain.handle('performance:metrics', async () => {
    if (!performanceMonitor) throw new Error('PerformanceMonitor not initialized');
    return performanceMonitor.getMetrics();
  });

  // 获取优化建议
  ipcMain.handle('performance:suggestions', async () => {
    if (!performanceMonitor) throw new Error('PerformanceMonitor not initialized');
    return performanceMonitor.checkOptimizationNeeded();
  });
}

/**
 * 应用初始化
 */
async function initialize(): Promise<void> {
  // 初始化性能监控器
  performanceMonitor = new PerformanceMonitor();

  // 初始化配置管理器
  configManager = new ConfigManager();

  // 初始化历史记录管理器
  historyManager = new HistoryManager();

  // 初始化 Shell Hook 管理器
  shellHookManager = new ShellHookManager();

  // 初始化 URL Scheme 管理器
  urlSchemeManager = new URLSchemeManager();
  urlSchemeManager.register();

  // 初始化会话管理器
  sessionManager = new SessionManager();

  // 初始化补全引擎
  completionEngine = new CompletionEngine();

  // 初始化插件管理器
  pluginManager = new PluginManager(completionEngine);

  // 加载并激活插件
  try {
    await pluginManager.loadAllPlugins();
    const plugins = pluginManager.getLoadedPlugins();
    for (const plugin of plugins) {
      await pluginManager.activatePlugin(plugin.id);
    }
    console.log(`Loaded ${plugins.length} plugins`);
  } catch (error) {
    console.error('Failed to load plugins:', error);
  }

  // 监听会话事件并转发到渲染进程
  sessionManager.on('data', (sessionId: string, data: string) => {
    mainWindow?.webContents.send(IPC_CHANNELS.PTY_DATA, { sessionId, data });
  });

  sessionManager.on('exit', (sessionId: string, exitCode: number, signal: number) => {
    mainWindow?.webContents.send(IPC_CHANNELS.PTY_EXIT, { sessionId, exitCode, signal });
  });

  // 注册 IPC 处理器
  registerIpcHandlers();
  registerPluginIpcHandlers();

  // 创建主窗口
  mainWindow = createMainWindow();

  // 设置 URL Scheme 管理器的窗口引用
  urlSchemeManager?.setMainWindow(mainWindow);

  // 记录启动完成
  performanceMonitor?.recordStartup();

  // 窗口关闭事件
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

/**
 * 应用生命周期
 */

// 单实例锁
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(initialize);

  app.on('window-all-closed', () => {
    // 关闭所有 PTY 会话
    sessionManager?.closeAll();
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createMainWindow();
    }
  });

  app.on('before-quit', () => {
    // 关闭所有 PTY 会话
    sessionManager?.closeAll();
  });
}
