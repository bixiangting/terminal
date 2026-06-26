/**
 * 性能优化模块
 * 提供性能监控和优化工具
 */

import { app } from 'electron';

/**
 * 性能指标
 */
export interface PerformanceMetrics {
  /** 启动时间 (ms) */
  startupTime: number;
  /** 内存使用 (bytes) */
  memoryUsage: NodeJS.MemoryUsage;
  /** CPU 使用率 */
  cpuUsage: NodeJS.CpuUsage;
  /** 窗口加载时间 (ms) */
  windowLoadTime?: number;
  /** PTY 创建时间 (ms) */
  ptyCreateTime?: number;
}

/**
 * 性能监控器
 */
export class PerformanceMonitor {
  private startTime: number;
  private metrics: Partial<PerformanceMetrics> = {};

  constructor() {
    this.startTime = Date.now();
    this.metrics.startupTime = 0;
  }

  /**
   * 记录启动完成
   */
  recordStartup(): void {
    this.metrics.startupTime = Date.now() - this.startTime;
    this.metrics.memoryUsage = process.memoryUsage();
    this.metrics.cpuUsage = process.cpuUsage();
  }

  /**
   * 记录窗口加载完成
   */
  recordWindowLoad(): void {
    this.metrics.windowLoadTime = Date.now() - this.startTime;
  }

  /**
   * 记录 PTY 创建
   */
  recordPtyCreate(startTime: number): void {
    this.metrics.ptyCreateTime = Date.now() - startTime;
  }

  /**
   * 获取性能指标
   */
  getMetrics(): PerformanceMetrics {
    return {
      startupTime: this.metrics.startupTime || 0,
      memoryUsage: process.memoryUsage(),
      cpuUsage: process.cpuUsage(),
      windowLoadTime: this.metrics.windowLoadTime,
      ptyCreateTime: this.metrics.ptyCreateTime,
    };
  }

  /**
   * 检查是否需要优化
   */
  checkOptimizationNeeded(): string[] {
    const suggestions: string[] = [];
    const metrics = this.getMetrics();

    // 检查启动时间
    if (metrics.startupTime > 3000) {
      suggestions.push('启动时间超过 3 秒，建议优化启动流程');
    }

    // 检查内存使用
    const heapUsed = metrics.memoryUsage.heapUsed;
    if (heapUsed > 100 * 1024 * 1024) {
      // 100MB
      suggestions.push('内存使用超过 100MB，建议检查内存泄漏');
    }

    // 检查窗口加载时间
    if (metrics.windowLoadTime && metrics.windowLoadTime > 2000) {
      suggestions.push('窗口加载时间超过 2 秒，建议优化渲染进程');
    }

    return suggestions;
  }

  /**
   * 强制垃圾回收（仅开发环境）
   */
  forceGC(): void {
    if (global.gc) {
      global.gc();
    }
  }
}

/**
 * 内存优化器
 */
export class MemoryOptimizer {
  private interval: NodeJS.Timeout | null = null;

  /**
   * 启动定期内存检查
   */
  startMonitoring(intervalMs: number = 60000): void {
    this.interval = setInterval(() => {
      this.checkAndOptimize();
    }, intervalMs);
  }

  /**
   * 停止监控
   */
  stopMonitoring(): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  /**
   * 检查并优化内存
   */
  private checkAndOptimize(): void {
    const memoryUsage = process.memoryUsage();
    const heapUsedMB = memoryUsage.heapUsed / 1024 / 1024;

    // 如果堆使用超过 150MB，尝试优化
    if (heapUsedMB > 150) {
      console.warn(`High memory usage: ${heapUsedMB.toFixed(2)} MB`);

      // 尝试垃圾回收
      if (global.gc) {
        global.gc();
      }
    }
  }
}

/**
 * 启动优化器
 */
export class StartupOptimizer {
  /**
   * 预加载关键模块
   */
  static preloadModules(): void {
    // 预加载常用模块
    require('path');
    require('fs');
    require('os');
  }

  /**
   * 延迟加载非关键模块
   */
  static async lazyLoadModule(modulePath: string): Promise<unknown> {
    return new Promise((resolve, reject) => {
      setImmediate(() => {
        try {
          const module = require(modulePath);
          resolve(module);
        } catch (error) {
          reject(error);
        }
      });
    });
  }

  /**
   * 优化 Electron 启动
   */
  static optimizeElectron(): void {
    // 禁用硬件加速（可选，某些情况下可以提高启动速度）
    // app.disableHardwareAcceleration();

    // 设置命令行开关
    app.commandLine.appendSwitch('disable-renderer-backgrounding');
    app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
  }
}
