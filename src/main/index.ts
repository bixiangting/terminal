/**
 * Electron 主进程入口
 */

import { app, BrowserWindow, ipcMain, shell } from 'electron';
import type { IpcMainEvent, IpcMainInvokeEvent } from 'electron';
import { join } from 'path';
import { z } from 'zod';
import { SessionManager } from './core/pty/session-manager';
import { ConfigManager } from './core/config/config-manager';
import { CompletionEngine } from './core/completion/completion-engine';
import { PluginManager } from './plugins/plugin-manager';
import { HistoryManager } from './core/history/history-manager';
import { ShellHookManager } from './core/shell/shell-hook';
import { URLSchemeManager } from './core/url-scheme';
import { PerformanceMonitor } from './core/performance';
import { IPC_CHANNELS } from '../shared/constants';
import { isUnsafeObjectKey } from '../shared/utils';
import type { PtyOptions, PtyResizeOptions } from '../shared/types';

const SessionIdSchema = z.string().min(1).max(256);
const PtyCreateSchema = z.object({
  shell: z.string().min(1).max(4096).optional(),
  args: z.array(z.string().max(4096)).max(128).optional(),
  cwd: z.string().min(1).max(4096).optional(),
  env: z.record(z.string().max(256), z.string().max(32768)).optional(),
  cols: z.number().int().min(1).max(2000).optional(),
  rows: z.number().int().min(1).max(1000).optional(),
}).strict();
const PtyWriteDataSchema = z.string().min(1);
const PtyResizeSchema = z.object({
  cols: z.number().int().min(1).max(2000),
  rows: z.number().int().min(1).max(1000),
});
const ConfigKeySchema = z.string().min(1).max(256).refine(
  (key) => key.split('.').every((part) => part.length > 0 && !isUnsafeObjectKey(part)),
  'Invalid config key',
);
const PluginCommandSchema = z.string().min(1).max(256);
const HistoryRecordSchema = z.object({
  command: z.string().min(1).max(10_000),
  directory: z.string().min(1).max(4096).default(process.env.HOME || '/'),
  exitCode: z.number().int().optional(),
  durationMs: z.number().int().nonnegative().optional(),
  shellType: z.string().min(1).max(128).default(process.env.SHELL || 'shell'),
  sessionId: z.string().min(1).max(256).default('manual'),
}).strict();
const HistorySearchSchema = z.object({
  query: z.string().max(1024).default(''),
  limit: z.number().int().min(1).max(100).default(20),
  directory: z.string().max(4096).optional(),
  shellType: z.string().max(128).optional(),
  orderBy: z.enum(['recent', 'frequent']).default('recent'),
}).strict();
const HistoryRecentSchema = z.object({
  limit: z.number().int().min(1).max(100).default(20),
}).strict();
const HistoryDeleteSchema = z.object({
  id: z.number().int().positive().optional(),
  command: z.string().min(1).max(10_000).optional(),
}).strict().refine((value) => value.id !== undefined || value.command !== undefined, {
  message: 'Either id or command is required',
});

class Application {
  private mainWindow: BrowserWindow | null = null;
  private sessionManager!: SessionManager;
  private configManager!: ConfigManager;
  private completionEngine!: CompletionEngine;
  private pluginManager!: PluginManager;
  private historyManager!: HistoryManager;
  private shellHookManager!: ShellHookManager;
  private urlSchemeManager!: URLSchemeManager;
  private performanceMonitor!: PerformanceMonitor;

  async initialize(): Promise<void> {
    this.performanceMonitor = new PerformanceMonitor();
    this.configManager = new ConfigManager();
    this.historyManager = new HistoryManager();
    this.shellHookManager = new ShellHookManager();

    this.urlSchemeManager = new URLSchemeManager();
    this.urlSchemeManager.register();

    this.sessionManager = new SessionManager();
    this.completionEngine = new CompletionEngine();
    this.pluginManager = new PluginManager(this.completionEngine, () => this.mainWindow);

    this.setupSessionEvents();
    this.registerIpcHandlers();
    this.registerHistoryIpcHandlers();
    this.registerPluginIpcHandlers();

    this.setMainWindow(this.createMainWindow());
    await this.loadPlugins();
    this.performanceMonitor.recordStartup();
  }

  getMainWindow(): BrowserWindow | null {
    return this.mainWindow;
  }

  createWindowIfNeeded(): void {
    if (BrowserWindow.getAllWindows().length === 0) {
      this.setMainWindow(this.createMainWindow());
    }
  }

  focusWindow(): void {
    if (this.mainWindow) {
      if (this.mainWindow.isMinimized()) this.mainWindow.restore();
      this.mainWindow.focus();
    }
  }

  handleSecondInstance(commandLine: string[]): void {
    this.urlSchemeManager.handleSecondInstance(commandLine);
    this.focusWindow();
  }

  shutdown(): void {
    this.sessionManager?.closeAll();
  }

  private createMainWindow(): BrowserWindow {
    const config = this.configManager.getConfig();

    const window = new BrowserWindow({
      width: 1200,
      height: 800,
      minWidth: 800,
      minHeight: 600,
      title: 'Terminal',
      titleBarStyle: 'hiddenInset',
      backgroundColor: config.colors.background || '#1e1e2e',
      webPreferences: {
        preload: join(__dirname, 'preload.js'),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: false,
        // sandbox 保持 false：
        // 1. preload 脚本 require 本地模块（如 shared/constants），
        //    Electron sandbox 模式下 preload 只能 require('electron')
        // 2. loadFile 使用 file:// 协议，sandbox 下 Chromium
        //    禁止 file:// 加载 <script type="module">（Vite 产物）
        // 3. contextIsolation + nodeIntegration: false 已提供足够隔离
      },
      show: false,
    });

    if (process.env.NODE_ENV === 'development') {
      window.loadURL('http://localhost:5173');
      window.webContents.openDevTools();
    } else {
      window.loadFile(join(__dirname, '../../renderer/index.html'));
    }

    window.once('ready-to-show', () => {
      window.show();
      window.focus();
    });

    window.webContents.setWindowOpenHandler(({ url }) => {
      shell.openExternal(url);
      return { action: 'deny' };
    });

    return window;
  }

  private setMainWindow(window: BrowserWindow): void {
    this.mainWindow = window;
    this.urlSchemeManager.setMainWindow(window);

    window.on('closed', () => {
      if (this.mainWindow === window) {
        this.mainWindow = null;
        this.urlSchemeManager.setMainWindow(null);
      }
    });
  }

  private assertTrustedSender(event: IpcMainInvokeEvent | IpcMainEvent): void {
    const url = event.senderFrame?.url || event.sender.getURL();
    const isDevRenderer =
      process.env.NODE_ENV === 'development' && url.startsWith('http://localhost:5173/');
    const isFileRenderer = url.startsWith('file://') && url.endsWith('/renderer/index.html');

    if (!isDevRenderer && !isFileRenderer) {
      throw new Error(`Rejected IPC from untrusted sender: ${url}`);
    }
  }

  private validateConfigValue(value: unknown): void {
    let serialized: string | undefined;
    try {
      serialized = JSON.stringify(value);
    } catch {
      throw new Error('Config value must be JSON serializable');
    }

    if (serialized && serialized.length > 100_000) {
      throw new Error('Config value is too large');
    }
  }

  private async loadPlugins(): Promise<void> {
    try {
      await this.pluginManager.loadAllPlugins();
      const plugins = this.pluginManager.getLoadedPlugins();
      for (const plugin of plugins) {
        await this.pluginManager.activatePlugin(plugin.id);
      }
      console.log(`Loaded ${plugins.length} plugins`);
    } catch (error) {
      console.error('Failed to load plugins:', error);
    }
  }

  private setupSessionEvents(): void {
    this.sessionManager.on('data', (sessionId: string, data: string) => {
      this.mainWindow?.webContents.send(IPC_CHANNELS.PTY_DATA, { sessionId, data });
    });

    this.sessionManager.on('exit', (sessionId: string, exitCode: number, signal: number) => {
      this.mainWindow?.webContents.send(IPC_CHANNELS.PTY_EXIT, { sessionId, exitCode, signal });
    });

    this.sessionManager.on('error', (_sessionId: string, error: Error) => {
      console.error('Session error:', error.message);
    });
  }

  private registerIpcHandlers(): void {
    ipcMain.handle(IPC_CHANNELS.SESSION_CREATE, async (event, options: unknown = {}) => {
      this.assertTrustedSender(event);
      return this.sessionManager.createSession(PtyCreateSchema.parse(options) as PtyOptions);
    });

    ipcMain.handle(IPC_CHANNELS.SESSION_CLOSE, async (event, sessionId: string) => {
      this.assertTrustedSender(event);
      SessionIdSchema.parse(sessionId);
      this.sessionManager.closeSession(sessionId);
    });

    ipcMain.handle(IPC_CHANNELS.SESSION_LIST, async (event) => {
      this.assertTrustedSender(event);
      return this.sessionManager.getSessions();
    });

    ipcMain.handle(
      IPC_CHANNELS.PTY_WRITE,
      async (event, sessionId: string, data: string) => {
        this.assertTrustedSender(event);
        SessionIdSchema.parse(sessionId);
        PtyWriteDataSchema.parse(data);
        this.sessionManager.writeToSession(sessionId, data);
      },
    );

    ipcMain.handle(
      IPC_CHANNELS.PTY_RESIZE,
      async (event, sessionId: string, options: PtyResizeOptions) => {
        this.assertTrustedSender(event);
        SessionIdSchema.parse(sessionId);
        PtyResizeSchema.parse(options);
        this.sessionManager.resizeSession(sessionId, options.cols, options.rows);
      },
    );

    ipcMain.handle(IPC_CHANNELS.CONFIG_GET, async (event, key?: string) => {
      this.assertTrustedSender(event);
      if (key) return this.configManager.get(ConfigKeySchema.parse(key));
      return this.configManager.getConfig();
    });

    ipcMain.handle(
      IPC_CHANNELS.CONFIG_SET,
      async (event, key: string, value: unknown) => {
        this.assertTrustedSender(event);
        this.validateConfigValue(value);
        this.configManager.set(ConfigKeySchema.parse(key), value);
      },
    );

    ipcMain.handle(IPC_CHANNELS.CONFIG_RESET, async (event) => {
      this.assertTrustedSender(event);
      this.configManager.reset();
    });

    ipcMain.handle(
      IPC_CHANNELS.COMPLETION_GET,
      async (event, input: string, cursorPosition: number, cwd: string, shell: string) => {
        this.assertTrustedSender(event);
        z.string().parse(cwd);
        z.string().parse(shell);
        z.number().int().min(0).parse(cursorPosition);
        return this.completionEngine.getCompletions(input, cursorPosition, cwd, shell);
      },
    );

    ipcMain.on(IPC_CHANNELS.WINDOW_MINIMIZE, (event) => {
      this.assertTrustedSender(event);
      this.mainWindow?.minimize();
    });
    ipcMain.on(IPC_CHANNELS.WINDOW_MAXIMIZE, (event) => {
      this.assertTrustedSender(event);
      if (this.mainWindow?.isMaximized()) {
        this.mainWindow.unmaximize();
      } else {
        this.mainWindow?.maximize();
      }
    });
    ipcMain.on(IPC_CHANNELS.WINDOW_CLOSE, (event) => {
      this.assertTrustedSender(event);
      this.mainWindow?.close();
    });
  }

  private registerPluginIpcHandlers(): void {
    ipcMain.handle('plugin:list', async (event) => {
      this.assertTrustedSender(event);
      return this.pluginManager.getLoadedPlugins();
    });

    ipcMain.handle('plugin:activate', async (event, pluginId: string) => {
      this.assertTrustedSender(event);
      SessionIdSchema.parse(pluginId);
      return this.pluginManager.activatePlugin(pluginId);
    });

    ipcMain.handle('plugin:deactivate', async (event, pluginId: string) => {
      this.assertTrustedSender(event);
      SessionIdSchema.parse(pluginId);
      return this.pluginManager.deactivatePlugin(pluginId);
    });

    ipcMain.handle('plugin:executeCommand', async (event, command: string, ...args: unknown[]) => {
      this.assertTrustedSender(event);
      PluginCommandSchema.parse(command);
      const allCommands = this.pluginManager.getAllCommands();
      const handler = allCommands.get(command);
      if (!handler) throw new Error(`Command not found: ${command}`);
      return handler(...args);
    });

    ipcMain.handle('shell-hook:install', async (event) => {
      this.assertTrustedSender(event);
      this.shellHookManager.install();
      return { success: true, scriptPath: this.shellHookManager.getInitScriptPath() };
    });

    ipcMain.handle('shell-hook:uninstall', async (event) => {
      this.assertTrustedSender(event);
      this.shellHookManager.uninstall();
      return { success: true };
    });

    ipcMain.handle('shell-hook:status', async (event) => {
      this.assertTrustedSender(event);
      return {
        installed: true,
        scriptPath: this.shellHookManager.getInitScriptPath(),
        hookDir: this.shellHookManager.getHookDir(),
      };
    });

    ipcMain.handle('performance:metrics', async (event) => {
      this.assertTrustedSender(event);
      return this.performanceMonitor.getMetrics();
    });

    ipcMain.handle('performance:suggestions', async (event) => {
      this.assertTrustedSender(event);
      return this.performanceMonitor.checkOptimizationNeeded();
    });
  }

  private serializeHistoryEntry(entry: ReturnType<HistoryManager['query']>[number]) {
    return {
      ...entry,
      createdAt: entry.createdAt.toISOString(),
    };
  }

  private registerHistoryIpcHandlers(): void {
    ipcMain.handle(IPC_CHANNELS.HISTORY_RECORD, async (event, entry: unknown) => {
      this.assertTrustedSender(event);
      this.historyManager.record(HistoryRecordSchema.parse(entry));
    });

    ipcMain.handle(IPC_CHANNELS.HISTORY_SEARCH, async (event, options: unknown = {}) => {
      this.assertTrustedSender(event);
      const parsed = HistorySearchSchema.parse(options);
      const entries = parsed.query.trim()
        ? this.historyManager.search(parsed.query.trim(), parsed.limit)
        : this.historyManager.query({
            limit: parsed.limit,
            directory: parsed.directory,
            shellType: parsed.shellType,
            orderBy: parsed.orderBy,
          });

      return entries.map((entry) => this.serializeHistoryEntry(entry));
    });

    ipcMain.handle(IPC_CHANNELS.HISTORY_RECENT, async (event, options: unknown = {}) => {
      this.assertTrustedSender(event);
      const { limit } = HistoryRecentSchema.parse(options);
      return this.historyManager
        .query({ limit, orderBy: 'recent' })
        .map((entry) => this.serializeHistoryEntry(entry));
    });

    ipcMain.handle(IPC_CHANNELS.HISTORY_CLEAR, async (event) => {
      this.assertTrustedSender(event);
      this.historyManager.clearAll();
    });

    ipcMain.handle(IPC_CHANNELS.HISTORY_DELETE, async (event, options: unknown) => {
      this.assertTrustedSender(event);
      const parsed = HistoryDeleteSchema.parse(options);
      if (parsed.id !== undefined) {
        this.historyManager.deleteById(parsed.id);
      } else if (parsed.command) {
        this.historyManager.deleteByCommand(parsed.command);
      }
    });
  }
}

/**
 * 应用生命周期
 */
const isTest = process.env.NODE_ENV === 'test';
const gotTheLock = isTest || app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.exit(0);
} else {
  const application = new Application();

  app.on('second-instance', (_event, commandLine) => {
    application.handleSecondInstance(commandLine);
  });

  app.whenReady().then(() => application.initialize());

  app.on('window-all-closed', () => {
    application.shutdown();
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('activate', () => {
    application.createWindowIfNeeded();
  });

  app.on('before-quit', () => {
    application.shutdown();
  });
}
