/**
 * 日志工具
 */

import { app } from 'electron';
import { join } from 'path';
import { existsSync, mkdirSync, appendFileSync } from 'fs';

export enum LogLevel {
  DEBUG = 'DEBUG',
  INFO = 'INFO',
  WARN = 'WARN',
  ERROR = 'ERROR',
}

class Logger {
  private logDir: string;
  private logFile: string;

  constructor() {
    this.logDir = join(app.getPath('userData'), 'logs');
    this.logFile = join(this.logDir, 'main.log');

    // 确保日志目录存在
    if (!existsSync(this.logDir)) {
      mkdirSync(this.logDir, { recursive: true });
    }
  }

  private formatMessage(level: LogLevel, message: string, ...args: unknown[]): string {
    const timestamp = new Date().toISOString();
    const formattedArgs = args.length > 0 ? ' ' + args.map(String).join(' ') : '';
    return `[${timestamp}] [${level}] ${message}${formattedArgs}\n`;
  }

  private writeLog(level: LogLevel, message: string, ...args: unknown[]): void {
    const formatted = this.formatMessage(level, message, ...args);

    // 输出到控制台
    switch (level) {
      case LogLevel.DEBUG:
        console.debug(formatted.trim());
        break;
      case LogLevel.INFO:
        console.info(formatted.trim());
        break;
      case LogLevel.WARN:
        console.warn(formatted.trim());
        break;
      case LogLevel.ERROR:
        console.error(formatted.trim());
        break;
    }

    // 写入文件
    try {
      appendFileSync(this.logFile, formatted);
    } catch {
      // 忽略写入错误
    }
  }

  debug(message: string, ...args: unknown[]): void {
    this.writeLog(LogLevel.DEBUG, message, ...args);
  }

  info(message: string, ...args: unknown[]): void {
    this.writeLog(LogLevel.INFO, message, ...args);
  }

  warn(message: string, ...args: unknown[]): void {
    this.writeLog(LogLevel.WARN, message, ...args);
  }

  error(message: string, ...args: unknown[]): void {
    this.writeLog(LogLevel.ERROR, message, ...args);
  }

  getLogPath(): string {
    return this.logFile;
  }
}

export const logger = new Logger();
