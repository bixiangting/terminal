/**
 * URL Scheme 处理模块
 * 处理 terminal:// 协议的 URL
 */

import { app, BrowserWindow } from 'electron';

/**
 * URL Scheme 类型
 */
export type URLSchemeAction = 'open' | 'run' | 'new-tab' | 'settings';

/**
 * 解析后的 URL 信息
 */
export interface ParsedURL {
  action: URLSchemeAction;
  params: Record<string, string>;
}

/**
 * URL Scheme 管理器
 */
export class URLSchemeManager {
  private mainWindow: BrowserWindow | null = null;
  private pendingURL: string | null = null;

  /**
   * 设置主窗口引用
   */
  setMainWindow(window: BrowserWindow): void {
    this.mainWindow = window;

    // 处理挂起的 URL
    if (this.pendingURL) {
      this.handleURL(this.pendingURL);
      this.pendingURL = null;
    }
  }

  /**
   * 注册 URL Scheme
   */
  register(): void {
    // macOS: 注册为默认协议客户端
    if (process.platform === 'darwin') {
      app.setAsDefaultProtocolClient('terminal');
    }

    // 处理 macOS open-url 事件
    app.on('open-url', (event, url) => {
      event.preventDefault();
      this.handleURL(url);
    });

    // Windows/Linux: 从命令行参数获取 URL
    const gotTheLock = app.requestSingleInstanceLock();
    if (gotTheLock) {
      app.on('second-instance', (_event, commandLine) => {
        // 从命令行参数中提取 URL
        const url = commandLine.find((arg) => arg.startsWith('terminal://'));
        if (url) {
          this.handleURL(url);
        }

        // 聚焦到主窗口
        if (this.mainWindow) {
          if (this.mainWindow.isMinimized()) this.mainWindow.restore();
          this.mainWindow.focus();
        }
      });
    }
  }

  /**
   * 处理 URL
   */
  handleURL(url: string): void {
    const parsed = this.parseURL(url);
    if (!parsed) {
      console.error('Invalid URL:', url);
      return;
    }

    // 如果窗口未准备好，暂存 URL
    if (!this.mainWindow) {
      this.pendingURL = url;
      return;
    }

    // 聚焦窗口
    if (this.mainWindow.isMinimized()) this.mainWindow.restore();
    this.mainWindow.focus();

    // 发送到渲染进程
    this.mainWindow.webContents.send('url-scheme:handle', parsed);
  }

  /**
   * 解析 URL
   */
  private parseURL(url: string): ParsedURL | null {
    try {
      // terminal://action?param=value
      const urlObj = new URL(url);

      if (urlObj.protocol !== 'terminal:') {
        return null;
      }

      const action = urlObj.hostname as URLSchemeAction;
      const params: Record<string, string> = {};

      urlObj.searchParams.forEach((value, key) => {
        params[key] = value;
      });

      return { action, params };
    } catch {
      return null;
    }
  }

  /**
   * 生成 URL
   */
  static createURL(action: URLSchemeAction, params?: Record<string, string>): string {
    const url = new URL(`terminal://${action}`);
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        url.searchParams.set(key, value);
      });
    }
    return url.toString();
  }
}
