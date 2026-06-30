/**
 * 配置管理器
 * 管理应用配置的读取、写入和持久化
 */

import { app } from 'electron';
import { join } from 'path';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import type { AppConfig } from '../../../shared/types';
import { DEFAULT_CONFIG } from '../../../shared/constants';
import { deepMerge, isUnsafeObjectKey, safeJsonParse } from '../../../shared/utils';

/**
 * 配置管理器类
 * 负责应用配置的持久化和管理
 */
export class ConfigManager {
  private config: AppConfig;
  private configPath: string;
  private configDir: string;

  constructor() {
    // 确定配置目录
    this.configDir = join(app.getPath('home'), '.terminal');
    this.configPath = join(this.configDir, 'config.json');

    // 确保配置目录存在
    this.ensureConfigDir();

    // 加载配置
    this.config = this.loadConfig();
  }

  /**
   * 确保配置目录存在
   */
  private ensureConfigDir(): void {
    if (!existsSync(this.configDir)) {
      mkdirSync(this.configDir, { recursive: true });
    }
  }

  /**
   * 加载配置文件
   */
  private loadConfig(): AppConfig {
    try {
      if (existsSync(this.configPath)) {
        const content = readFileSync(this.configPath, 'utf-8');
        const savedConfig = safeJsonParse<Partial<AppConfig>>(content, {});
        return deepMerge(DEFAULT_CONFIG as unknown as Record<string, unknown>, savedConfig as Record<string, unknown>) as unknown as AppConfig;
      }
    } catch (error) {
      console.error('Failed to load config:', error);
    }
    return { ...DEFAULT_CONFIG } as unknown as AppConfig;
  }

  /**
   * 保存配置到文件
   */
  private saveConfig(): void {
    try {
      writeFileSync(this.configPath, JSON.stringify(this.config, null, 2), 'utf-8');
    } catch (error) {
      console.error('Failed to save config:', error);
    }
  }

  /**
   * 获取完整配置
   */
  getConfig(): AppConfig {
    return { ...this.config };
  }

  /**
   * 获取指定配置项
   */
  get<T = unknown>(key: string): T | undefined {
    const keys = key.split('.');
    let value: unknown = this.config;

    for (const k of keys) {
      if (value && typeof value === 'object' && k in value) {
        value = (value as unknown as Record<string, unknown>)[k];
      } else {
        return undefined;
      }
    }

    return value as T;
  }

  /**
   * 设置配置项
   */
  set(key: string, value: unknown): void {
    const keys = key.split('.');
    if (keys.some(isUnsafeObjectKey)) {
      throw new Error(`Invalid config key: ${key}`);
    }

    let current: Record<string, unknown> = this.config as unknown as Record<string, unknown>;

    for (let i = 0; i < keys.length - 1; i++) {
      const k = keys[i];
      if (!(k in current) || typeof current[k] !== 'object') {
        current[k] = {};
      }
      current = current[k] as Record<string, unknown>;
    }

    current[keys[keys.length - 1]] = value;
    this.saveConfig();
  }

  /**
   * 重置配置为默认值
   */
  reset(): void {
    this.config = { ...DEFAULT_CONFIG } as unknown as AppConfig;
    this.saveConfig();
  }

  /**
   * 获取配置目录路径
   */
  getConfigDir(): string {
    return this.configDir;
  }

  /**
   * 获取配置文件路径
   */
  getConfigPath(): string {
    return this.configPath;
  }
}
