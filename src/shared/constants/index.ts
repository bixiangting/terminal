/**
 * 共享常量定义
 */

const nodeProcess = typeof process !== 'undefined' ? process : undefined;

// IPC 通道名称
export const IPC_CHANNELS = {
  // PTY 相关
  PTY_CREATE: 'pty:create',
  PTY_DATA: 'pty:data',
  PTY_WRITE: 'pty:write',
  PTY_RESIZE: 'pty:resize',
  PTY_EXIT: 'pty:exit',
  PTY_KILL: 'pty:kill',

  // 会话相关
  SESSION_CREATE: 'session:create',
  SESSION_CLOSE: 'session:close',
  SESSION_LIST: 'session:list',

  // 窗口操作
  WINDOW_MINIMIZE: 'window:minimize',
  WINDOW_MAXIMIZE: 'window:maximize',
  WINDOW_CLOSE: 'window:close',

  // 配置相关
  CONFIG_GET: 'config:get',
  CONFIG_SET: 'config:set',
  CONFIG_RESET: 'config:reset',

  // 补全相关
  COMPLETION_GET: 'completion:get',
  COMPLETION_RESOLVE: 'completion:resolve',

  // 历史记录相关
  HISTORY_RECORD: 'history:record',
  HISTORY_SEARCH: 'history:search',
  HISTORY_RECENT: 'history:recent',
  HISTORY_CLEAR: 'history:clear',
  HISTORY_DELETE: 'history:delete',
} as const;

// 默认配置
export const DEFAULT_CONFIG = {
  general: {
    defaultShell: nodeProcess?.env?.SHELL || '/bin/zsh',
    shellArgs: ['-l'],
    startupCommand: '',
    confirmOnClose: true,
    copyOnSelect: false,
  },
  appearance: {
    theme: 'dark' as const,
    fontFamily: 'JetBrains Mono, Fira Code, SF Mono, Menlo, Monaco, monospace',
    fontSize: 14,
    fontWeight: 'normal',
    lineHeight: 1.2,
    cursorStyle: 'block' as const,
    cursorBlink: true,
    backgroundOpacity: 1.0,
    padding: 12,
  },
  colors: {
    background: '#1e1e2e',
    foreground: '#cdd6f4',
    cursor: '#f5e0dc',
    selection: '#585b70',
    black: '#45475a',
    red: '#f38ba8',
    green: '#a6e3a1',
    yellow: '#f9e2af',
    blue: '#89b4fa',
    magenta: '#f5c2e7',
    cyan: '#94e2d5',
    white: '#bac2de',
  },
  keybindings: {
    completion: {
      trigger: 'Ctrl+Space',
      accept: 'Tab',
      dismiss: 'Escape',
      next: 'ArrowDown',
      previous: 'ArrowUp',
    },
    history: {
      search: 'Ctrl+R',
      previous: 'ArrowUp',
      next: 'ArrowDown',
    },
    general: {
      newTab: 'Ctrl+T',
      closeTab: 'Ctrl+W',
      nextTab: 'Ctrl+Tab',
      previousTab: 'Ctrl+Shift+Tab',
      clear: 'Ctrl+L',
      copy: 'Ctrl+Shift+C',
      paste: 'Ctrl+Shift+V',
    },
  },
} as const;

// 补全相关常量
export const COMPLETION = {
  TRIGGER_LENGTH: 1,
  MAX_SUGGESTIONS: 10,
  CACHE_SIZE: 1000,
  PROVIDER_TIMEOUT: 200, // ms
  DEBOUNCE_DELAY: 50, // ms
} as const;

// 历史记录相关常量
export const HISTORY = {
  MAX_SIZE: 10000,
  EXCLUDED_PREFIXES: ['clear', 'exit', 'reset'],
  SENSITIVE_PATTERNS: [
    /password/i,
    /secret/i,
    /token/i,
    /api[_-]?key/i,
    /credential/i,
  ],
} as const;

// 应用元数据
export const APP_META = {
  NAME: 'Terminal',
  VERSION: '0.1.0',
  DESCRIPTION: '智能命令行终端',
  AUTHOR: 'Terminal Team',
  HOMEPAGE: 'https://github.com/terminal/terminal',
} as const;

// 平台相关常量（兼容浏览器环境，process 只在 Node/Electron 中存在）
const platform = nodeProcess?.platform || '';
export const PLATFORM = {
  IS_MAC: platform === 'darwin',
  IS_WINDOWS: platform === 'win32',
  IS_LINUX: platform === 'linux',
} as const;

// Shell 路径
export const SHELL_PATHS = {
  darwin: {
    zsh: '/bin/zsh',
    bash: '/bin/bash',
    fish: '/opt/homebrew/bin/fish',
  },
  win32: {
    powershell: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
    cmd: 'C:\\Windows\\System32\\cmd.exe',
  },
  linux: {
    bash: '/bin/bash',
    zsh: '/usr/bin/zsh',
    fish: '/usr/bin/fish',
  },
} as const;
