/**
 * Shell Hook 模块
 * 负责注入 Shell 初始化脚本，同步 cwd、exitCode 等信息
 */

import { app } from 'electron';
import { join } from 'path';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import { PLATFORM } from '../../../shared/constants';

/**
 * Shell Hook 管理器
 */
export class ShellHookManager {
  private hookDir: string;
  private initScriptPath: string;

  constructor() {
    this.hookDir = join(app.getPath('home'), '.terminal', 'shell');
    this.initScriptPath = join(this.hookDir, 'init.sh');
  }

  /**
   * 确保 hook 目录存在
   */
  private ensureHookDir(): void {
    if (!existsSync(this.hookDir)) {
      mkdirSync(this.hookDir, { recursive: true });
    }
  }

  /**
   * 生成 Shell 初始化脚本
   */
  generateInitScript(): string {
    return `#!/bin/bash
# Terminal Shell 初始化脚本
# 此脚本由 Terminal 自动生成，请勿手动编辑

# 设置 Terminal 环境变量
export TERMianl_VERSION="0.1.0"
export TERMianl_SESSION_ID="\${TERMianl_SESSION_ID:-$(date +%s)}"
export TERMianl_INTEGRATED="true"

# Shell Hook 函数
__terminal_preexec() {
  local cmd="$1"
  # 发送命令开始事件
  echo -e "\\033]1337;TerminalHook=command_start;cmd=\${cmd}\\007"
}

__terminal_precmd() {
  local exit_code=$?
  # 发送命令结束事件
  echo -e "\\033]1337;TerminalHook=command_end;exit_code=\${exit_code}\\007"
  # 发送当前目录
  echo -e "\\033]1337;TerminalHook=cwd;path=\$(pwd)\\007"
}

# 注册 Zsh Hook
if [ -n "$ZSH_VERSION" ]; then
  autoload -Uz add-zsh-hook
  add-zsh-hook preexec __terminal_preexec 2>/dev/null
  add-zsh-hook precmd __terminal_precmd 2>/dev/null
fi

# 注册 Bash Hook
if [ -n "$BASH_VERSION" ]; then
  trap '__terminal_preexec "$BASH_COMMAND"' DEBUG 2>/dev/null
  PROMPT_COMMAND="__terminal_precmd" 2>/dev/null
fi

# Terminal 命令
terminal() {
  case "$1" in
    "version")
      echo "Terminal v$TERMianl_VERSION"
      ;;
    "session")
      echo "Session ID: $TERMianl_SESSION_ID"
      ;;
    "help")
      echo "Terminal - 智能命令行终端"
      echo ""
      echo "用法: terminal [命令]"
      echo ""
      echo "命令:"
      echo "  version    显示版本信息"
      echo "  session    显示会话 ID"
      echo "  help       显示帮助信息"
      ;;
    *)
      echo "Terminal v$TERMIANL_VERSION"
      echo "输入 'terminal help' 查看帮助"
      ;;
  esac
}

echo "Terminal Shell Hook 已加载"
`;
  }

  /**
   * 安装 Shell Hook
   */
  install(): void {
    this.ensureHookDir();

    // 写入初始化脚本
    writeFileSync(this.initScriptPath, this.generateInitScript(), { mode: 0o755 });

    // 获取用户的 shell 配置文件
    const shellConfig = this.getShellConfig();

    if (shellConfig) {
      this.injectToShellConfig(shellConfig);
    }
  }

  /**
   * 获取 Shell 配置文件路径
   */
  private getShellConfig(): string | null {
    const home = app.getPath('home');

    if (PLATFORM.IS_MAC || PLATFORM.IS_LINUX) {
      // 优先使用 zsh（macOS 默认）
      const zshrc = join(home, '.zshrc');
      if (existsSync(zshrc)) return zshrc;

      // 其次 bash
      const bashrc = join(home, '.bashrc');
      if (existsSync(bashrc)) return bashrc;

      const bashProfile = join(home, '.bash_profile');
      if (existsSync(bashProfile)) return bashProfile;
    }

    return null;
  }

  /**
   * 注入到 Shell 配置文件
   */
  private injectToShellConfig(configPath: string): void {
    const marker = '# Terminal Shell Hook';
    const sourceLine = `[ -f "${this.initScriptPath}" ] && source "${this.initScriptPath}"`;

    try {
      const content = readFileSync(configPath, 'utf-8');

      // 检查是否已经注入
      if (content.includes(marker)) {
        return;
      }

      // 追加注入
      const injection = `\n${marker}\n${sourceLine}\n`;
      writeFileSync(configPath, content + injection, { flag: 'a' });
    } catch (error) {
      console.error('Failed to inject shell hook:', error);
    }
  }

  /**
   * 卸载 Shell Hook
   */
  uninstall(): void {
    const shellConfig = this.getShellConfig();
    if (shellConfig) {
      this.removeFromShellConfig(shellConfig);
    }
  }

  /**
   * 从 Shell 配置文件移除
   */
  private removeFromShellConfig(configPath: string): void {
    const marker = '# Terminal Shell Hook';

    try {
      const content = readFileSync(configPath, 'utf-8');
      const lines = content.split('\n');
      const filteredLines = lines.filter(
        (line) => !line.includes(marker) && !line.includes(this.initScriptPath),
      );
      writeFileSync(configPath, filteredLines.join('\n'));
    } catch (error) {
      console.error('Failed to remove shell hook:', error);
    }
  }

  /**
   * 获取 Hook 目录路径
   */
  getHookDir(): string {
    return this.hookDir;
  }

  /**
   * 获取初始化脚本路径
   */
  getInitScriptPath(): string {
    return this.initScriptPath;
  }
}
