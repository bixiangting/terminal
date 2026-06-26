/**
 * Electron Preload 脚本
 * 为渲染进程提供安全的 API 访问
 */

import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../shared/constants';
import type { PtyOptions, PtyResizeOptions } from '../shared/types';

/**
 * 暴露给渲染进程的 API
 */
const electronAPI = {
  // PTY 相关
  pty: {
    /**
     * 创建 PTY 会话
     */
    create: (options: PtyOptions): Promise<{ id: string; shell: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.SESSION_CREATE, options),

    /**
     * 写入数据到 PTY
     */
    write: (sessionId: string, data: string): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PTY_WRITE, sessionId, data),

    /**
     * 调整 PTY 大小
     */
    resize: (sessionId: string, options: PtyResizeOptions): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.PTY_RESIZE, sessionId, options),

    /**
     * 关闭 PTY 会话
     */
    close: (sessionId: string): Promise<void> =>
      ipcRenderer.invoke(IPC_CHANNELS.SESSION_CLOSE, sessionId),

    /**
     * 获取会话列表
     */
    list: (): Promise<Array<{ id: string; shell: string; cwd: string; isAlive: boolean }>> =>
      ipcRenderer.invoke(IPC_CHANNELS.SESSION_LIST),

    /**
     * 监听 PTY 数据
     */
    onData: (callback: (sessionId: string, data: string) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, data: { sessionId: string; data: string }) => {
        callback(data.sessionId, data.data);
      };
      ipcRenderer.on(IPC_CHANNELS.PTY_DATA, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.PTY_DATA, handler);
    },

    /**
     * 监听 PTY 退出
     */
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
    /**
     * 获取配置
     */
    get: (key?: string) => ipcRenderer.invoke(IPC_CHANNELS.CONFIG_GET, key),

    /**
     * 设置配置
     */
    set: (key: string, value: unknown) =>
      ipcRenderer.invoke(IPC_CHANNELS.CONFIG_SET, key, value),

    /**
     * 重置配置
     */
    reset: () => ipcRenderer.invoke(IPC_CHANNELS.CONFIG_RESET),
  },

  // 补全相关
  completion: {
    /**
     * 获取补全建议
     */
    get: (input: string, cursorPosition: number, cwd: string, shell: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.COMPLETION_GET, input, cursorPosition, cwd, shell),
  },

  // 插件相关
  plugin: {
    /**
     * 获取已加载插件列表
     */
    list: () => ipcRenderer.invoke('plugin:list'),

    /**
     * 激活插件
     */
    activate: (pluginId: string) => ipcRenderer.invoke('plugin:activate', pluginId),

    /**
     * 停用插件
     */
    deactivate: (pluginId: string) => ipcRenderer.invoke('plugin:deactivate', pluginId),

    /**
     * 执行插件命令
     */
    executeCommand: (command: string, ...args: unknown[]) =>
      ipcRenderer.invoke('plugin:executeCommand', command, ...args),
  },

  // Shell Hook 相关
  shellHook: {
    /**
     * 安装 Shell Hook
     */
    install: () => ipcRenderer.invoke('shell-hook:install'),

    /**
     * 卸载 Shell Hook
     */
    uninstall: () => ipcRenderer.invoke('shell-hook:uninstall'),

    /**
     * 获取 Shell Hook 状态
     */
    status: () => ipcRenderer.invoke('shell-hook:status'),
  },

  // 性能监控相关
  performance: {
    /**
     * 获取性能指标
     */
    getMetrics: () => ipcRenderer.invoke('performance:metrics'),

    /**
     * 获取优化建议
     */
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
