/**
 * PTY 会话模块
 * 负责启动和管理伪终端会话
 */

import * as pty from 'node-pty';
import { EventEmitter } from 'events';
import type { PtyOptions, PtyResizeOptions } from '../../../shared/types';
import { PLATFORM, SHELL_PATHS } from '../../../shared/constants';

export interface PtySessionEvents {
  data: (data: string) => void;
  exit: (exitCode: number, signal: number) => void;
  error: (error: Error) => void;
}

/**
 * PTY 会话类
 * 封装 node-pty，提供终端会话管理能力
 */
export class PtySession extends EventEmitter {
  private ptyProcess: pty.IPty | null = null;
  private _id: string;
  private _shell: string;
  private _cwd: string;
  private _isAlive: boolean = false;

  constructor(id: string, options: PtyOptions) {
    super();
    this._id = id;
    this._shell = options.shell || this.getDefaultShell();
    this._cwd = options.cwd || process.env.HOME || '/';
  }

  /**
   * 获取会话 ID
   */
  get id(): string {
    return this._id;
  }

  /**
   * 获取 Shell 路径
   */
  get shell(): string {
    return this._shell;
  }

  /**
   * 获取当前工作目录
   */
  get cwd(): string {
    return this._cwd;
  }

  /**
   * 获取会话是否存活
   */
  get isAlive(): boolean {
    return this._isAlive;
  }

  /**
   * 获取默认 Shell
   */
  private getDefaultShell(): string {
    if (PLATFORM.IS_MAC) return SHELL_PATHS.darwin.zsh;
    if (PLATFORM.IS_WINDOWS) return SHELL_PATHS.win32.powershell;
    return SHELL_PATHS.linux.bash;
  }

  /**
   * 启动 PTY 进程
   */
  spawn(options?: { cols?: number; rows?: number }): void {
    if (this.ptyProcess) {
      this.kill();
    }

    // 过滤掉 process.env 中的 undefined 值
    const env: Record<string, string> = {};
    for (const key of Object.keys(process.env)) {
      const val = process.env[key];
      if (val !== undefined && val !== null) {
        env[key] = val;
      }
    }
    env['TERM'] = 'xterm-256color';
    env['TERM_PROGRAM'] = 'terminal';
    env['TERM_PROGRAM_VERSION'] = '0.1.0';

    try {
      this.ptyProcess = pty.spawn(this._shell, [], {
        name: 'xterm-256color',
        cols: options?.cols || 80,
        rows: options?.rows || 24,
        cwd: this._cwd,
        env,
      });

      this._isAlive = true;

      // 监听数据输出
      this.ptyProcess.onData((data: string) => {
        this.emit('data', data);
      });

      // 监听进程退出
      this.ptyProcess.onExit(({ exitCode, signal }) => {
        this._isAlive = false;
        this.emit('exit', exitCode, signal);
      });

      // 监听 PTY 错误（防止 unhandled error）
      (this.ptyProcess as unknown as EventEmitter).on('error', (err: Error) => {
        this.emit('error', err);
      });
    } catch (error) {
      this._isAlive = false;
      this.emit('error', error as Error);
      throw error;
    }
  }

  /**
   * 写入数据到 PTY
   */
  write(data: string): void {
    if (!this.ptyProcess || !this._isAlive) {
      throw new Error(`PTY session ${this._id} is not alive`);
    }
    this.ptyProcess.write(data);
  }

  /**
   * 调整 PTY 大小
   */
  resize(cols: number, rows: number): void {
    if (!this.ptyProcess || !this._isAlive) {
      throw new Error(`PTY session ${this._id} is not alive`);
    }
    this.ptyProcess.resize(cols, rows);
  }

  /**
   * 杀死 PTY 进程
   */
  kill(signal?: string): void {
    if (this.ptyProcess && this._isAlive) {
      this.ptyProcess.kill(signal);
      this._isAlive = false;
    }
  }

  /**
   * 清理资源
   */
  dispose(): void {
    this.kill();
    this.ptyProcess = null;
    this.removeAllListeners();
  }
}
