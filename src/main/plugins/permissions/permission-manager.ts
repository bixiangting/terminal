/**
 * 权限管理器
 * 负责插件权限声明、授权、审计
 */

import { app, BrowserWindow, dialog } from 'electron';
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
  private getParentWindow?: () => BrowserWindow | null;
  private permissionLabels: Record<PluginPermission, string> = {
    'filesystem.read': '读取文件系统',
    'filesystem.write': '写入文件系统',
    'network': '网络访问',
    'shell': '执行 Shell 命令',
    'environment': '读取环境变量',
    'terminal.rawAccess': '直接访问终端',
  };

  private permissionRisk: Record<PluginPermission, '高' | '中' | '低'> = {
    'filesystem.read': '中',
    'filesystem.write': '高',
    'network': '中',
    'shell': '高',
    'environment': '中',
    'terminal.rawAccess': '高',
  };

  private highRiskPermissions: PluginPermission[] = [
    'filesystem.write',
    'shell',
    'terminal.rawAccess',
  ];

  constructor(getParentWindow?: () => BrowserWindow | null) {
    this.getParentWindow = getParentWindow;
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
    const pendingPermissions: PluginPermission[] = [];

    for (const permission of permissions) {
      const status = this.getPermissionStatus(pluginName, permission);

      if (status === PermissionStatus.DENIED) {
        this.addAuditEntry(pluginName, 'check', permission, 'Permission denied', false);
        return false;
      }

      if (status === PermissionStatus.PENDING) {
        pendingPermissions.push(permission);
      }
    }

    if (pendingPermissions.length > 0) {
      const granted = await this.requestPermissions(pluginName, pendingPermissions);
      if (!granted) {
        for (const permission of pendingPermissions) {
          this.addAuditEntry(pluginName, 'check', permission, 'User denied', false);
        }
        return false;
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
   * 批量请求权限
   */
  private async requestPermissions(
    pluginName: string,
    permissions: PluginPermission[],
  ): Promise<boolean> {
    const sortedPermissions = [...permissions].sort((left, right) => {
      const rank = { '高': 0, '中': 1, '低': 2 };
      return rank[this.permissionRisk[left] || '中'] - rank[this.permissionRisk[right] || '中'];
    });

    const details = sortedPermissions
      .map((permission) => {
        const risk = this.permissionRisk[permission] || '中';
        const label = this.permissionLabels[permission] || permission;
        return `[${risk}风险] ${label} (${permission})`;
      })
      .join('\n');

    const requestedHighRiskPermissions = sortedPermissions.filter((permission) =>
      this.highRiskPermissions.includes(permission),
    );
    const hasHighRisk = requestedHighRiskPermissions.length > 0;
    const highRiskDetail = hasHighRisk
      ? `\n\n高风险权限需要二次确认；拒绝后本次插件加载会中止。\n高风险项: ${requestedHighRiskPermissions.join(', ')}`
      : '';

    const options: Electron.MessageBoxOptions = {
      type: hasHighRisk ? 'warning' : 'question',
      title: '插件权限请求',
      message: `插件 "${pluginName}" 请求 ${permissions.length} 项权限`,
      detail: `${details}\n\n仅授予你信任的插件。高风险权限可能读取/修改文件、执行命令或直接访问终端输入输出。${highRiskDetail}`,
      buttons: ['授予', '拒绝'],
      defaultId: 1,
      cancelId: 1,
    };

    const parentWindow = this.getParentWindow?.();
    const result = parentWindow
      ? await dialog.showMessageBox(parentWindow, options)
      : await dialog.showMessageBox(options);

    let granted = result.response === 0;

    if (granted && hasHighRisk) {
      const confirmOptions: Electron.MessageBoxOptions = {
        type: 'warning',
        title: '确认高风险权限',
        message: `确认授予 "${pluginName}" 高风险权限？`,
        detail: `该插件将获得以下高风险能力:\n${requestedHighRiskPermissions
          .map((permission) => `- ${this.permissionLabels[permission] || permission}`)
          .join('\n')}\n\n只在插件来源可信且你理解影响时继续。`,
        buttons: ['确认授予', '取消'],
        defaultId: 1,
        cancelId: 1,
      };

      const confirmResult = parentWindow
        ? await dialog.showMessageBox(parentWindow, confirmOptions)
        : await dialog.showMessageBox(confirmOptions);
      granted = confirmResult.response === 0;
    }

    for (const permission of sortedPermissions) {
      this.grantPermission(pluginName, permission, granted);
      this.addAuditEntry(
        pluginName,
        'request',
        permission,
        granted ? 'User granted' : 'User denied',
        granted,
      );
    }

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
