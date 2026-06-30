/**
 * 上下文检测器
 * 检测 cwd、项目类型、可用命令、Git 状态
 */

import { existsSync, readFileSync, readdirSync } from 'fs';
import { join, basename } from 'path';
import { exec } from 'child_process';

/**
 * 项目类型枚举
 */
export enum ProjectType {
  GIT = 'git',
  NODE = 'node',
  PYTHON = 'python',
  DOCKER = 'docker',
  RUST = 'rust',
  GO = 'go',
  JAVA = 'java',
  MAKE = 'make',
  UNKNOWN = 'unknown',
}

/**
 * Git 状态信息
 */
export interface GitStatus {
  /** 当前分支 */
  branch: string;

  /** 是否有未提交的更改 */
  hasChanges: boolean;

  /** 是否在 rebase 状态 */
  isRebasing: boolean;

  /** 是否在合并状态 */
  isMerging: boolean;

  /** 远程仓库列表 */
  remotes: string[];

  /** 最近的分支列表 */
  recentBranches: string[];
}

/**
 * 项目信息
 */
export interface ProjectInfo {
  /** 项目类型 */
  type: ProjectType;

  /** 项目根目录 */
  root: string;

  /** 项目名称 */
  name: string;

  /** package.json 中的 scripts */
  scripts?: Record<string, string>;

  /** 可用的 Makefile targets */
  makeTargets?: string[];

  /** Docker Compose 服务列表 */
  dockerServices?: string[];
}

/**
 * 上下文信息
 */
export interface CompletionContext {
  /** 当前工作目录 */
  cwd: string;

  /** 项目信息 */
  project?: ProjectInfo;

  /** Git 状态 */
  git?: GitStatus;

  /** 可用的命令列表 */
  availableCommands: string[];

  /** Shell 类型 */
  shell: string;

  /** 环境变量 */
  env: Record<string, string>;
}

/**
 * 上下文检测器类
 */
export class ContextDetector {
  private commandCache: Map<string, string[]> = new Map();
  private projectCache: Map<string, ProjectInfo> = new Map();
  private lastCacheUpdate: number = 0;
  private readonly CACHE_TTL = 60000; // 1 分钟

  /**
   * 检测完整上下文
   */
  async detect(cwd: string, shell: string): Promise<CompletionContext> {
    const [project, git, commands] = await Promise.all([
      this.detectProject(cwd),
      this.detectGitStatus(cwd),
      this.getAvailableCommands(),
    ]);

    return {
      cwd,
      project,
      git,
      availableCommands: commands,
      shell,
      env: this.getRelevantEnv(),
    };
  }

  /**
   * 检测项目类型
   */
  async detectProject(cwd: string): Promise<ProjectInfo | undefined> {
    // 检查缓存
    const cached = this.projectCache.get(cwd);
    if (cached && Date.now() - this.lastCacheUpdate < this.CACHE_TTL) {
      return cached;
    }

    const project = this.scanProject(cwd);
    if (project) {
      this.projectCache.set(cwd, project);
      this.lastCacheUpdate = Date.now();
    }

    return project;
  }

  /**
   * 扫描项目目录
   */
  private scanProject(cwd: string): ProjectInfo | undefined {
    // Git 项目
    if (existsSync(join(cwd, '.git'))) {
      const project: ProjectInfo = {
        type: ProjectType.GIT,
        root: cwd,
        name: basename(cwd),
      };

      // 同时检查其他项目类型
      if (existsSync(join(cwd, 'package.json'))) {
        project.type = ProjectType.NODE;
        project.scripts = this.readPackageJsonScripts(cwd);
      } else if (existsSync(join(cwd, 'requirements.txt')) || existsSync(join(cwd, 'setup.py'))) {
        project.type = ProjectType.PYTHON;
      } else if (existsSync(join(cwd, 'Cargo.toml'))) {
        project.type = ProjectType.RUST;
      } else if (existsSync(join(cwd, 'go.mod'))) {
        project.type = ProjectType.GO;
      } else if (existsSync(join(cwd, 'pom.xml')) || existsSync(join(cwd, 'build.gradle'))) {
        project.type = ProjectType.JAVA;
      }

      return project;
    }

    // 非 Git 项目
    if (existsSync(join(cwd, 'package.json'))) {
      return {
        type: ProjectType.NODE,
        root: cwd,
        name: basename(cwd),
        scripts: this.readPackageJsonScripts(cwd),
      };
    }

    if (existsSync(join(cwd, 'Dockerfile')) || existsSync(join(cwd, 'docker-compose.yml'))) {
      return {
        type: ProjectType.DOCKER,
        root: cwd,
        name: basename(cwd),
        dockerServices: this.readDockerComposeServices(cwd),
      };
    }

    if (existsSync(join(cwd, 'Makefile'))) {
      return {
        type: ProjectType.MAKE,
        root: cwd,
        name: basename(cwd),
        makeTargets: this.readMakefileTargets(cwd),
      };
    }

    return undefined;
  }

  /**
   * 读取 package.json scripts
   */
  private readPackageJsonScripts(cwd: string): Record<string, string> {
    try {
      const packageJsonPath = join(cwd, 'package.json');
      const content = readFileSync(packageJsonPath, 'utf-8');
      const packageJson = JSON.parse(content);
      return packageJson.scripts || {};
    } catch {
      return {};
    }
  }

  /**
   * 读取 Makefile targets
   */
  private readMakefileTargets(cwd: string): string[] {
    try {
      const makefilePath = join(cwd, 'Makefile');
      const content = readFileSync(makefilePath, 'utf-8');
      const targets: string[] = [];

      // 匹配 target 定义
      const targetRegex = /^([a-zA-Z0-9_-]+)\s*:/gm;
      let match;
      while ((match = targetRegex.exec(content)) !== null) {
        const target = match[1];
        // 排除特殊 targets
        if (!target.startsWith('.') && target !== 'PHONY') {
          targets.push(target);
        }
      }

      return [...new Set(targets)];
    } catch {
      return [];
    }
  }

  /**
   * 读取 Docker Compose 服务
   */
  private readDockerComposeServices(cwd: string): string[] {
    try {
      const composePath = join(cwd, 'docker-compose.yml');
      const content = readFileSync(composePath, 'utf-8');
      const services: string[] = [];

      // 简单的 services 解析
      const servicesMatch = content.match(/services:\s*\n([\s\S]*?)(?=\n\w|\n*$)/);
      if (servicesMatch) {
        const servicesSection = servicesMatch[1];
        const serviceRegex = /^\s{2}([a-zA-Z0-9_-]+):/gm;
        let match;
        while ((match = serviceRegex.exec(servicesSection)) !== null) {
          services.push(match[1]);
        }
      }

      return services;
    } catch {
      return [];
    }
  }

  /**
   * 检测 Git 状态
   */
  async detectGitStatus(cwd: string): Promise<GitStatus | undefined> {
    if (!existsSync(join(cwd, '.git'))) {
      return undefined;
    }

    try {
      const [
        branchOutput,
        statusOutput,
        remotesOutput,
        branchesOutput,
      ] = await Promise.all([
        this.execCommand('git branch --show-current', cwd),
        this.execCommand('git status --porcelain', cwd),
        this.execCommand('git remote', cwd),
        this.execCommand(
          'git branch --sort=-committerdate --format="%(refname:short)" -10',
          cwd,
        ),
      ]);

      const branch = branchOutput || 'main';
      const hasChanges = (statusOutput?.length ?? 0) > 0;
      const isRebasing = existsSync(join(cwd, '.git', 'rebase-merge')) ||
                         existsSync(join(cwd, '.git', 'rebase-apply'));
      const isMerging = existsSync(join(cwd, '.git', 'MERGE_HEAD'));

      const remotes = remotesOutput ? remotesOutput.split('\n').filter(Boolean) : [];

      const recentBranches = branchesOutput
        ? branchesOutput.split('\n').filter(Boolean)
        : [];

      return {
        branch,
        hasChanges,
        isRebasing,
        isMerging,
        remotes,
        recentBranches,
      };
    } catch {
      return undefined;
    }
  }

  /**
   * 获取可用命令列表
   */
  async getAvailableCommands(): Promise<string[]> {
    const cached = this.commandCache.get('commands');
    if (cached && Date.now() - this.lastCacheUpdate < this.CACHE_TTL) {
      return cached;
    }

    try {
      const pathDirs = (process.env.PATH || '').split(':');
      const commands = new Set<string>();

      for (const dir of pathDirs) {
        try {
          const files = readdirSync(dir);
          for (const file of files) {
            commands.add(file);
          }
        } catch {
          // 忽略无法读取的目录
        }
      }

      const commandList = Array.from(commands);
      this.commandCache.set('commands', commandList);
      return commandList;
    } catch {
      return [];
    }
  }

  /**
   * 获取相关环境变量
   */
  private getRelevantEnv(): Record<string, string> {
    const relevantKeys = [
      'HOME',
      'USER',
      'SHELL',
      'TERM',
      'LANG',
      'LC_ALL',
      'PATH',
      'NODE_ENV',
      'PYTHON_PATH',
      'GOPATH',
      'CARGO_HOME',
    ];

    const env: Record<string, string> = {};
    for (const key of relevantKeys) {
      const value = process.env[key];
      if (value) {
        env[key] = value;
      }
    }

    return env;
  }

  /**
   * 执行命令
   */
  private execCommand(command: string, cwd: string): Promise<string | undefined> {
    return new Promise((resolve) => {
      exec(command, {
        cwd,
        timeout: 5000,
        encoding: 'utf-8',
      }, (error, stdout) => {
        if (error) {
          resolve(undefined);
        } else {
          resolve(stdout.trim());
        }
      });
    });
  }

  /**
   * 清除缓存
   */
  clearCache(): void {
    this.commandCache.clear();
    this.projectCache.clear();
    this.lastCacheUpdate = 0;
  }

  /**
   * 检测是否为特定项目类型
   */
  isProjectType(cwd: string, type: ProjectType): boolean {
    switch (type) {
      case ProjectType.GIT:
        return existsSync(join(cwd, '.git'));
      case ProjectType.NODE:
        return existsSync(join(cwd, 'package.json'));
      case ProjectType.PYTHON:
        return (
          existsSync(join(cwd, 'requirements.txt')) ||
          existsSync(join(cwd, 'setup.py')) ||
          existsSync(join(cwd, 'pyproject.toml'))
        );
      case ProjectType.DOCKER:
        return (
          existsSync(join(cwd, 'Dockerfile')) ||
          existsSync(join(cwd, 'docker-compose.yml'))
        );
      case ProjectType.RUST:
        return existsSync(join(cwd, 'Cargo.toml'));
      case ProjectType.GO:
        return existsSync(join(cwd, 'go.mod'));
      case ProjectType.MAKE:
        return existsSync(join(cwd, 'Makefile'));
      default:
        return false;
    }
  }
}
