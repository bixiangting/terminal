/**
 * Electron Preload 脚本
 * 为渲染进程提供安全的 API 访问
 *
 * 注意：sandbox 模式下 preload 不能 require 本地模块，
 * 所有依赖必须内联或通过 contextBridge/exposeInMainWorld 提供
 */

import { contextBridge, ipcRenderer } from 'electron';

// IPC 通道名称（内联自 shared/constants，避免跨模块 require）
const IPC_CHANNELS = {
  PTY_CREATE: 'pty:create',
  PTY_DATA: 'pty:data',
  PTY_WRITE: 'pty:write',
  PTY_RESIZE: 'pty:resize',
  PTY_EXIT: 'pty:exit',
  PTY_KILL: 'pty:kill',
  SESSION_CREATE: 'session:create',
  SESSION_CLOSE: 'session:close',
  SESSION_LIST: 'session:list',
  WINDOW_MINIMIZE: 'window:minimize',
  WINDOW_MAXIMIZE: 'window:maximize',
  WINDOW_CLOSE: 'window:close',
  CONFIG_GET: 'config:get',
  CONFIG_SET: 'config:set',
  CONFIG_RESET: 'config:reset',
  COMPLETION_GET: 'completion:get',
  COMPLETION_RESOLVE: 'completion:resolve',
  HISTORY_RECORD: 'history:record',
  HISTORY_SEARCH: 'history:search',
  HISTORY_RECENT: 'history:recent',
  HISTORY_CLEAR: 'history:clear',
  HISTORY_DELETE: 'history:delete',
} as const;

/**
 * 暴露给渲染进程的 API
 */
const electronAPI = {
  // PTY 相关
  pty: {
    create: (options: { shell?: string; args?: string[]; cwd?: string; env?: Record<string, string>; cols?: number; rows?: number }): Promise<{ id: string; shell: string; cwd: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.SESSION_CREATE, options),

    write: (sessionId: string, data: string): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PTY_WRITE, sessionId, data),

    resize: (sessionId: string, options: { cols: number; rows: number }): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PTY_RESIZE, sessionId, options),

    close: (sessionId: string): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.SESSION_CLOSE, sessionId),

    list: (): Promise<Array<{ id: string; shell: string; cwd: string; isAlive: boolean }>> =>
      ipcRenderer.invoke(IPC_CHANNELS.SESSION_LIST),

    onData: (callback: (sessionId: string, data: string) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, data: { sessionId: string; data: string }) => {
        callback(data.sessionId, data.data);
      };
      ipcRenderer.on(IPC_CHANNELS.PTY_DATA, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.PTY_DATA, handler);
    },

    onExit: (callback: (sessionId: string, exitCode: number, signal: number) => void) => {
      const handler = (
        _event: Electron.IpcRendererEvent,
        data: { sessionId: string; exitCode: number; signal: number },
      ) => {
        callback(data.sessionId, data.exitCode, data.signal);
      };
      ipcRenderer.on(IPC_CHANNELS.PTY_EXIT, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.PTY_EXIT, handler);
    },
  },

  // 窗口操作
  window: {
    minimize: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_MINIMIZE),
    maximize: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_MAXIMIZE),
    close: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_CLOSE),
  },

  // 配置相关
  config: {
    get: (key?: string) => ipcRenderer.invoke(IPC_CHANNELS.CONFIG_GET, key),
    set: (key: string, value: unknown) =>
      ipcRenderer.invoke(IPC_CHANNELS.CONFIG_SET, key, value),
    reset: () => ipcRenderer.invoke(IPC_CHANNELS.CONFIG_RESET),
  },

  // 补全相关
  completion: {
    get: (input: string, cursorPosition: number, cwd: string, shell: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.COMPLETION_GET, input, cursorPosition, cwd, shell),
  },

  // 历史记录相关
  history: {
    record: (entry: {
      command: string;
      directory?: string;
      exitCode?: number;
      durationMs?: number;
      shellType?: string;
      sessionId?: string;
    }): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.HISTORY_RECORD, entry),

    search: (options: {
      query?: string;
      limit?: number;
      directory?: string;
      shellType?: string;
      orderBy?: 'recent' | 'frequent';
    }): Promise<Array<{
      id: number;
      command: string;
      commandMasked?: string;
      directory: string;
      exitCode?: number;
      durationMs?: number;
      shellType: string;
      sessionId: string;
      createdAt: string;
    }>> => ipcRenderer.invoke(IPC_CHANNELS.HISTORY_SEARCH, options),

    recent: (limit?: number) =>
      ipcRenderer.invoke(IPC_CHANNELS.HISTORY_RECENT, { limit }),

    delete: (options: { id?: number; command?: string }): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.HISTORY_DELETE, options),

    clear: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.HISTORY_CLEAR),
  },

  // 插件相关
  plugin: {
    list: () => ipcRenderer.invoke('plugin:list'),
    activate: (pluginId: string) => ipcRenderer.invoke('plugin:activate', pluginId),
    deactivate: (pluginId: string) => ipcRenderer.invoke('plugin:deactivate', pluginId),
    executeCommand: (command: string, ...args: unknown[]) =>
      ipcRenderer.invoke('plugin:executeCommand', command, ...args),
  },

  // Shell Hook 相关
  shellHook: {
    install: () => ipcRenderer.invoke('shell-hook:install'),
    uninstall: () => ipcRenderer.invoke('shell-hook:uninstall'),
    status: () => ipcRenderer.invoke('shell-hook:status'),
  },

  // 性能监控相关
  performance: {
    getMetrics: () => ipcRenderer.invoke('performance:metrics'),
    getSuggestions: () => ipcRenderer.invoke('performance:suggestions'),
  },

  // 平台信息
  platform: {
    isMac: process.platform === 'darwin',
    isWindows: process.platform === 'win32',
    isLinux: process.platform === 'linux',
  },
};

// 暴露 API 到渲染进程
contextBridge.exposeInMainWorld('electronAPI', electronAPI);

// 类型声明
export type ElectronAPI = typeof electronAPI;
