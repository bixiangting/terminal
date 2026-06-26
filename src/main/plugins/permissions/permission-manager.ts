/**
 * 权限管理器
 * 负责插件权限声明、授权、审计
 */

import { app } from 'electron';
import { join } from 'path';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import { PluginPermission } from '../types';

/**
 * 权限授权状态
 */
export enum PermissionStatus {
  /** 未授权 */
  DENIED = 'denied',

  /** 已授权 */
  GRANTED = 'granted',

  /** 需要确认 */
  PENDING = 'pending',
}

/**
 * 权限授权记录
 */
export interface PermissionGrant {
  /** 插件名称 */
  pluginName: string;

  /** 权限类型 */
  permission: PluginPermission;

  /** 授权状态 */
  status: PermissionStatus;

  /** 授权时间 */
  grantedAt?: Date;

  /** 过期时间 */
  expiresAt?: Date;
}

/**
 * 审计日志条目
 */
export interface AuditLogEntry {
  /** 时间戳 */
  timestamp: Date;

  /** 插件名称 */
  pluginName: string;

  /** 操作 */
  action: string;

  /** 权限 */
  permission?: PluginPermission;

  /** 详情 */
  detail?: string;

  /** 是否允许 */
  allowed: boolean;
}

/**
 * 权限管理器类
 */
export class PermissionManager {
  private grants: Map<string, Map<PluginPermission, PermissionGrant>> = new Map();
  private auditLog: AuditLogEntry[] = [];
  private configDir: string;
  private grantsPath: string;
  private auditPath: string;

  constructor() {
    this.configDir = join(app.getPath('home'), '.terminal');
    this.grantsPath = join(this.configDir, 'permission-grants.json');
    this.auditPath = join(this.configDir, 'audit-log.json');

    this.ensureConfigDir();
    this.loadGrants();
    this.loadAuditLog();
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
   * 加载权限授权记录
   */
  private loadGrants(): void {
    try {
      if (existsSync(this.grantsPath)) {
        const content = readFileSync(this.grantsPath, 'utf-8');
        const data = JSON.parse(content);

        for (const [pluginName, permissions] of Object.entries(data)) {
          const permMap = new Map<PluginPermission, PermissionGrant>();
          for (const [perm, grant] of Object.entries(permissions as Record<string, PermissionGrant>)) {
            permMap.set(perm as PluginPermission, {
              ...grant,
              grantedAt: grant.grantedAt ? new Date(grant.grantedAt) : undefined,
              expiresAt: grant.expiresAt ? new Date(grant.expiresAt) : undefined,
            });
          }
          this.grants.set(pluginName, permMap);
        }
      }
    } catch (error) {
      console.error('Failed to load permission grants:', error);
    }
  }

  /**
   * 保存权限授权记录
   */
  private saveGrants(): void {
    try {
      const data: Record<string, Record<string, PermissionGrant>> = {};

      for (const [pluginName, permissions] of this.grants) {
        data[pluginName] = {};
        for (const [perm, grant] of permissions) {
          data[pluginName][perm] = grant;
        }
      }

      writeFileSync(this.grantsPath, JSON.stringify(data, null, 2));
    } catch (error) {
      console.error('Failed to save permission grants:', error);
    }
  }

  /**
   * 加载审计日志
   */
  private loadAuditLog(): void {
    try {
      if (existsSync(this.auditPath)) {
        const content = readFileSync(this.auditPath, 'utf-8');
        const data = JSON.parse(content);
        this.auditLog = data.map((entry: AuditLogEntry) => ({
          ...entry,
          timestamp: new Date(entry.timestamp),
        }));
      }
    } catch (error) {
      console.error('Failed to load audit log:', error);
    }
  }

  /**
   * 保存审计日志
   */
  private saveAuditLog(): void {
    try {
      // 只保留最近 1000 条
      const recentLogs = this.auditLog.slice(-1000);
      writeFileSync(this.auditPath, JSON.stringify(recentLogs, null, 2));
    } catch (error) {
      console.error('Failed to save audit log:', error);
    }
  }

  /**
   * 检查权限
   */
  async checkPermissions(
    pluginName: string,
    permissions: PluginPermission[],
  ): Promise<boolean> {
    for (const permission of permissions) {
      const status = this.getPermissionStatus(pluginName, permission);

      if (status === PermissionStatus.DENIED) {
        this.addAuditEntry(pluginName, 'check', permission, 'Permission denied', false);
        return false;
      }

      if (status === PermissionStatus.PENDING) {
        // 需要用户确认
        const granted = await this.requestPermission(pluginName, permission);
        if (!granted) {
          this.addAuditEntry(pluginName, 'check', permission, 'User denied', false);
          return false;
        }
      }
    }

    return true;
  }

  /**
   * 获取权限状态
   */
  getPermissionStatus(pluginName: string, permission: PluginPermission): PermissionStatus {
    const pluginGrants = this.grants.get(pluginName);
    if (!pluginGrants) {
      return PermissionStatus.PENDING;
    }

    const grant = pluginGrants.get(permission);
    if (!grant) {
      return PermissionStatus.PENDING;
    }

    // 检查是否过期
    if (grant.expiresAt && grant.expiresAt < new Date()) {
      return PermissionStatus.PENDING;
    }

    return grant.status;
  }

  /**
   * 请求权限
   */
  private async requestPermission(
    pluginName: string,
    permission: PluginPermission,
  ): Promise<boolean> {
    // TODO: 显示权限请求对话框
    // 目前默认授予
    const granted = true;

    this.grantPermission(pluginName, permission, granted);
    this.addAuditEntry(
      pluginName,
      'request',
      permission,
      granted ? 'User granted' : 'User denied',
      granted,
    );

    return granted;
  }

  /**
   * 授权权限
   */
  grantPermission(pluginName: string, permission: PluginPermission, granted: boolean): void {
    if (!this.grants.has(pluginName)) {
      this.grants.set(pluginName, new Map());
    }

    const pluginGrants = this.grants.get(pluginName)!;
    pluginGrants.set(permission, {
      pluginName,
      permission,
      status: granted ? PermissionStatus.GRANTED : PermissionStatus.DENIED,
      grantedAt: granted ? new Date() : undefined,
    });

    this.saveGrants();
  }

  /**
   * 撤销权限
   */
  revokePermission(pluginName: string, permission: PluginPermission): void {
    const pluginGrants = this.grants.get(pluginName);
    if (pluginGrants) {
      pluginGrants.delete(permission);
      this.saveGrants();
    }
  }

  /**
   * 撤销插件所有权限
   */
  revokeAllPermissions(pluginName: string): void {
    this.grants.delete(pluginName);
    this.saveGrants();
  }

  /**
   * 添加审计日志
   */
  private addAuditEntry(
    pluginName: string,
    action: string,
    permission: PluginPermission | undefined,
    detail: string,
    allowed: boolean,
  ): void {
    const entry: AuditLogEntry = {
      timestamp: new Date(),
      pluginName,
      action,
      permission,
      detail,
      allowed,
    };

    this.auditLog.push(entry);
    this.saveAuditLog();
  }

  /**
   * 记录 API 调用
   */
  logApiCall(pluginName: string, api: string, allowed: boolean): void {
    this.addAuditEntry(pluginName, 'api_call', undefined, `API: ${api}`, allowed);
  }

  /**
   * 记录 Shell 命令执行
   */
  logShellCommand(pluginName: string, command: string, allowed: boolean): void {
    this.addAuditEntry(pluginName, 'shell_command', 'shell', `Command: ${command}`, allowed);
  }

  /**
   * 获取审计日志
   */
  getAuditLog(pluginName?: string): AuditLogEntry[] {
    if (pluginName) {
      return this.auditLog.filter((entry) => entry.pluginName === pluginName);
    }
    return [...this.auditLog];
  }

  /**
   * 清空审计日志
   */
  clearAuditLog(): void {
    this.auditLog = [];
    this.saveAuditLog();
  }

  /**
   * 获取插件权限列表
   */
  getPluginPermissions(pluginName: string): PermissionGrant[] {
    const pluginGrants = this.grants.get(pluginName);
    if (!pluginGrants) return [];

    return Array.from(pluginGrants.values());
  }

  /**
   * 检查是否有指定权限
   */
  hasPermission(pluginName: string, permission: PluginPermission): boolean {
    return this.getPermissionStatus(pluginName, permission) === PermissionStatus.GRANTED;
  }
}
