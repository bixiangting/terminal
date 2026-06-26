/**
 * 共享类型定义
 */

// PTY 相关类型
export interface PtyOptions {
  shell: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
  cols?: number;
  rows?: number;
}

export interface PtyResizeOptions {
  cols: number;
  rows: number;
}

// 会话相关类型
export interface SessionInfo {
  id: string;
  name: string;
  shell: string;
  cwd: string;
  createdAt: number;
  isActive: boolean;
}

// 配置相关类型
export interface AppConfig {
  general: {
    defaultShell: string;
    shellArgs: string[];
    startupCommand: string;
    confirmOnClose: boolean;
    copyOnSelect: boolean;
  };
  appearance: {
    theme: 'dark' | 'light' | 'system';
    fontFamily: string;
    fontSize: number;
    fontWeight: string;
    lineHeight: number;
    cursorStyle: 'block' | 'underline' | 'bar';
    cursorBlink: boolean;
    backgroundOpacity: number;
    padding: number;
  };
  colors: {
    background: string;
    foreground: string;
    cursor: string;
    selection: string;
    black: string;
    red: string;
    green: string;
    yellow: string;
    blue: string;
    magenta: string;
    cyan: string;
    white: string;
  };
  keybindings: {
    completion: {
      trigger: string;
      accept: string;
      dismiss: string;
      next: string;
      previous: string;
    };
    history: {
      search: string;
      previous: string;
      next: string;
    };
    general: {
      newTab: string;
      closeTab: string;
      nextTab: string;
      previousTab: string;
      clear: string;
      copy: string;
      paste: string;
    };
  };
}

// IPC 消息类型
export interface IPCMessage {
  type: string;
  payload?: unknown;
  requestId?: string;
}

// PTY 数据消息
export interface PtyDataMessage extends IPCMessage {
  type: 'pty:data';
  payload: {
    sessionId: string;
    data: string;
  };
}

// PTY 退出消息
export interface PtyExitMessage extends IPCMessage {
  type: 'pty:exit';
  payload: {
    sessionId: string;
    exitCode: number;
    signal: number;
  };
}

// 创建会话消息
export interface CreateSessionMessage extends IPCMessage {
  type: 'session:create';
  payload: PtyOptions;
}

// 关闭会话消息
export interface CloseSessionMessage extends IPCMessage {
  type: 'session:close';
  payload: {
    sessionId: string;
  };
}

// 写入 PTY 消息
export interface WritePtyMessage extends IPCMessage {
  type: 'pty:write';
  payload: {
    sessionId: string;
    data: string;
  };
}

// 调整大小消息
export interface ResizePtyMessage extends IPCMessage {
  type: 'pty:resize';
  payload: {
    sessionId: string;
    cols: number;
    rows: number;
  };
}

// 窗口操作消息
export interface WindowMinimizeMessage extends IPCMessage {
  type: 'window:minimize';
}

export interface WindowMaximizeMessage extends IPCMessage {
  type: 'window:maximize';
}

export interface WindowCloseMessage extends IPCMessage {
  type: 'window:close';
}

// 补全相关类型
export interface CompletionItem {
  label: string;
  kind: CompletionItemKind;
  detail?: string;
  documentation?: string;
  insertText?: string;
  sortText?: string;
  filterText?: string;
  icon?: string;
}

export enum CompletionItemKind {
  Command = 'command',
  Option = 'option',
  Argument = 'argument',
  File = 'file',
  Directory = 'directory',
  History = 'history',
  Plugin = 'plugin',
}

export interface CompletionContext {
  input: string;
  cursorPosition: number;
  command: string;
  subcommand?: string;
  cwd: string;
  shell: string;
}

// 插件相关类型
export interface PluginManifest {
  name: string;
  version: string;
  description: string;
  author: string;
  main: string;
  activationEvents?: string[];
  contributes?: {
    commands?: PluginCommand[];
    completions?: PluginCompletion[];
    themes?: PluginTheme[];
  };
  permissions?: PluginPermission[];
}

export interface PluginCommand {
  command: string;
  title: string;
  category?: string;
}

export interface PluginCompletion {
  command: string;
  file: string;
}

export interface PluginTheme {
  name: string;
  file: string;
}

export type PluginPermission =
  | 'filesystem.read'
  | 'filesystem.write'
  | 'network'
  | 'shell'
  | 'environment'
  | 'terminal.rawAccess';
