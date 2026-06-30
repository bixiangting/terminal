/**
 * 终端视图组件
 * 使用 xterm.js 渲染终端
 */

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { SearchAddon } from '@xterm/addon-search';
import '@xterm/xterm/css/xterm.css';
import { useTerminalStore } from '../../stores/terminal';
import { useTerminal } from '../../composables/useTerminal';
import CompletionPanel from '../completion/CompletionPanel.vue';
import HistorySearchPanel from '../completion/HistorySearchPanel.vue';

const props = defineProps<{
  sessionId: string;
}>();

const terminalRef = ref<HTMLDivElement | null>(null);
const terminalStore = useTerminalStore();

// 历史搜索状态
const isHistorySearchVisible = ref(false);

// 使用终端组合式函数
const {
  isReady,
  completion,
  handleKeydown,
} = useTerminal(props.sessionId);

let terminal: Terminal | null = null;
let fitAddon: FitAddon | null = null;
let searchAddon: SearchAddon | null = null;
let cleanupTerminal: (() => void) | null = null;
let inputBuffer = '';
let fallbackHistoryTimer: ReturnType<typeof setTimeout> | null = null;
let currentCommand: {
  command: string;
  startedAt: number;
  directory: string;
  shellType: string;
  sessionId: string;
} | null = null;

const terminalHookPattern = /\x1b]1337;TerminalHook=([^;\x07]+)((?:;[^\x07]*)?)\x07/g;

const parseHookParams = (eventName: string, paramsText: string): Record<string, string> => {
  if (eventName === 'command_start' && paramsText.startsWith(';cmd=')) {
    return { cmd: paramsText.slice(';cmd='.length) };
  }

  if (eventName === 'cwd' && paramsText.startsWith(';path=')) {
    return { path: paramsText.slice(';path='.length) };
  }

  if (eventName === 'command_end' && paramsText.startsWith(';exit_code=')) {
    return { exit_code: paramsText.slice(';exit_code='.length) };
  }

  const params: Record<string, string> = {};
  const separatorIndex = paramsText.indexOf('=');
  if (separatorIndex === -1) return params;

  const key = paramsText.slice(1, separatorIndex);
  const value = paramsText.slice(separatorIndex + 1);
  if (key) {
    params[key] = value;
  }

  return params;
};

const handleTerminalHook = (eventName: string, params: Record<string, string>): void => {
  const session = terminalStore.getSession(props.sessionId);
  if (!session?.ptyId) return;

  if (eventName === 'cwd' && params.path) {
    terminalStore.updateSessionCwd(props.sessionId, params.path);
    completion.updateContext(params.path, session.shell);
    return;
  }

  if (eventName === 'command_start' && params.cmd) {
    if (fallbackHistoryTimer) {
      clearTimeout(fallbackHistoryTimer);
      fallbackHistoryTimer = null;
    }

    currentCommand = {
      command: params.cmd.trim(),
      startedAt: Date.now(),
      directory: session.cwd || '/',
      shellType: session.shell,
      sessionId: session.ptyId,
    };
    return;
  }

  if (eventName === 'command_end' && currentCommand) {
    const exitCode = Number.parseInt(params.exit_code || '', 10);
    const command = currentCommand.command;
    const historyEntry = {
      command,
      directory: session.cwd || currentCommand.directory,
      shellType: currentCommand.shellType,
      sessionId: currentCommand.sessionId,
      durationMs: Date.now() - currentCommand.startedAt,
      ...(Number.isNaN(exitCode) ? {} : { exitCode }),
    };
    currentCommand = null;

    if (command) {
      window.electronAPI.history.record(historyEntry).catch((error) => {
        console.error('Failed to record history:', error);
      });
    }
  }
};

const consumeTerminalHooks = (data: string): string => data.replace(
  terminalHookPattern,
  (_match, eventName: string, paramsText: string) => {
    handleTerminalHook(eventName, parseHookParams(eventName, paramsText));
    return '';
  },
);

// 终端主题
const terminalTheme = {
  background: '#1e1e2e',
  foreground: '#cdd6f4',
  cursor: '#f5e0dc',
  cursorAccent: '#1e1e2e',
  selectionBackground: '#585b70',
  selectionForeground: '#cdd6f4',
  black: '#45475a',
  red: '#f38ba8',
  green: '#a6e3a1',
  yellow: '#f9e2af',
  blue: '#89b4fa',
  magenta: '#f5c2e7',
  cyan: '#94e2d5',
  white: '#bac2de',
  brightBlack: '#585b70',
  brightRed: '#f38ba8',
  brightGreen: '#a6e3a1',
  brightYellow: '#f9e2af',
  brightBlue: '#89b4fa',
  brightMagenta: '#f5c2e7',
  brightCyan: '#94e2d5',
  brightWhite: '#a6adc8',
};

/**
 * 处理补全选择
 */
const handleCompletionSelect = (item: { label: string; insertText?: string }) => {
  const insertText = item.insertText || item.label;
  const session = terminalStore.getSession(props.sessionId);

  if (session?.ptyId && terminal) {
    // 发送补全文本到 PTY
    window.electronAPI.pty.write(session.ptyId, insertText);
  }

  completion.hideCompletion();
};

/**
 * 处理补全关闭
 */
const handleCompletionDismiss = () => {
  completion.hideCompletion();
  terminal?.focus();
};

/**
 * 显示历史搜索
 */
const showHistorySearch = () => {
  isHistorySearchVisible.value = true;
};

/**
 * 处理历史搜索选择
 */
const handleHistorySelect = (command: string) => {
  const session = terminalStore.getSession(props.sessionId);
  if (session?.ptyId) {
    // 发送选中的命令到 PTY
    window.electronAPI.pty.write(session.ptyId, command + '\r');
  }
  isHistorySearchVisible.value = false;
  terminal?.focus();
};

/**
 * 处理历史搜索关闭
 */
const handleHistoryDismiss = () => {
  isHistorySearchVisible.value = false;
  terminal?.focus();
};

/**
 * 初始化终端
 */
const initTerminal = async () => {
  if (!terminalRef.value) return;

  // 创建终端实例
  terminal = new Terminal({
    fontFamily: 'JetBrains Mono, Fira Code, SF Mono, Menlo, Monaco, monospace',
    fontSize: 14,
    fontWeight: 'normal',
    fontWeightBold: 'bold',
    lineHeight: 1.2,
    letterSpacing: 0,
    cursorStyle: 'block',
    cursorBlink: true,
    theme: terminalTheme,
    allowTransparency: true,
    scrollback: 10000,
    tabStopWidth: 4,
  });

  // 加载插件
  fitAddon = new FitAddon();
  searchAddon = new SearchAddon();
  const webLinksAddon = new WebLinksAddon();

  terminal.loadAddon(fitAddon);
  terminal.loadAddon(searchAddon);
  terminal.loadAddon(webLinksAddon);

  // 挂载到 DOM
  terminal.open(terminalRef.value);

  // 调整大小
  fitAddon.fit();

  // 获取或创建 PTY 会话
  const session = terminalStore.getSession(props.sessionId);
  if (!session) {
    terminal.writeln('\x1b[31m[错误: 找不到会话]\x1b[0m');
    return;
  }

  terminal.writeln('\x1b[1;36m  Terminal v0.1.0\x1b[0m');
  terminal.write('\x1b[33m  正在连接...\x1b[0m');

  // 如果会话还没有 PTY，创建一个
  if (!session.ptyId) {
    try {
      const cols = terminal.cols;
      const rows = terminal.rows;
      await terminalStore.attachPty(props.sessionId, cols, rows);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      terminal.writeln(`\r\n\x1b[31m[终端启动失败: ${msg}]\x1b[0m\r\n`);
      setTimeout(() => terminal?.focus(), 100);
      return;
    }
  }

  const getPtyId = () => terminalStore.getSession(props.sessionId)?.ptyId;

  const attachedSession = terminalStore.getSession(props.sessionId);
  if (attachedSession) {
    completion.updateContext(attachedSession.cwd || '/', attachedSession.shell);
  }

  // 监听 PTY 数据
  let firstDataReceived = false;
  const unsubscribeData = window.electronAPI.pty.onData((sid, data) => {
    if (sid === getPtyId() && terminal) {
      const displayData = consumeTerminalHooks(data);
      if (!firstDataReceived) {
        firstDataReceived = true;
        terminal.writeln('\x1b[1;32m✓ 终端已连接\x1b[0m');
      }
      if (displayData) {
        terminal.write(displayData);
      }
    }
  });

  // 监听 PTY 退出
  const unsubscribeExit = window.electronAPI.pty.onExit((sid, exitCode) => {
    if (sid === getPtyId() && terminal) {
      terminal.write(`\r\n\x1b[33m[进程退出，代码: ${exitCode}]\x1b[0m\r\n`);
    }
  });

  // 监听用户输入
  terminal.onData((data) => {
    const s = terminalStore.getSession(props.sessionId);
    if (s?.ptyId) {
      window.electronAPI.pty.write(s.ptyId, data);
    }

    if (data === '\r') {
      const command = inputBuffer.trim();
      inputBuffer = '';
      if (command && s?.ptyId) {
        if (fallbackHistoryTimer) {
          clearTimeout(fallbackHistoryTimer);
        }

        fallbackHistoryTimer = setTimeout(() => {
          fallbackHistoryTimer = null;
          if (currentCommand) return;

          const latestSession = terminalStore.getSession(props.sessionId);
          if (!latestSession?.ptyId) return;

          window.electronAPI.history.record({
            command,
            directory: latestSession.cwd || '/',
            shellType: latestSession.shell,
            sessionId: latestSession.ptyId,
          }).catch((error) => {
            console.error('Failed to record history:', error);
          });
        }, 300);
      }
      return;
    }

    if (data === '\u007f') {
      inputBuffer = inputBuffer.slice(0, -1);
      return;
    }

    if (data === '\u0003' || data === '\u0004' || data === '\u001b') {
      inputBuffer = '';
      return;
    }

    if (data.length === 1 && data >= ' ') {
      inputBuffer += data;
    }
  });

  // 监听键盘事件
  terminal.attachCustomKeyEventHandler((event) => {
    if (event.ctrlKey && event.key === 'r' && event.type === 'keydown') {
      showHistorySearch();
      return false;
    }
    const handled = handleKeydown(event);
    if (handled) return false;
    return true;
  });

  // 监听终端大小变化
  terminal.onResize(({ cols, rows }) => {
    const s = terminalStore.getSession(props.sessionId);
    if (s?.ptyId) {
      window.electronAPI.pty.resize(s.ptyId, { cols, rows });
    }
  });

  // 监听窗口大小变化
  const resizeObserver = new ResizeObserver(() => {
    fitAddon?.fit();
  });
  resizeObserver.observe(terminalRef.value);

  cleanupTerminal = () => {
    if (fallbackHistoryTimer) {
      clearTimeout(fallbackHistoryTimer);
      fallbackHistoryTimer = null;
    }
    currentCommand = null;
    unsubscribeData();
    unsubscribeExit();
    resizeObserver.disconnect();
    terminal?.dispose();
    terminal = null;
    fitAddon = null;
    searchAddon = null;
    cleanupTerminal = null;
  };

  // 聚焦终端（延迟确保 DOM 就绪）
  setTimeout(() => terminal?.focus(), 100);
};

/**
 * 搜索文本
 */
const search = (text: string) => {
  if (searchAddon) {
    searchAddon.findNext(text);
  }
};

/**
 * 清空终端
 */
const clear = () => {
  if (terminal) {
    terminal.clear();
  }
};

// 暴露方法给父组件
defineExpose({
  search,
  clear,
  focus: () => terminal?.focus(),
});

onMounted(() => {
  initTerminal();
});

onBeforeUnmount(() => {
  cleanupTerminal?.();
});

watch(
  () => terminalStore.activeSessionId,
  (activeSessionId) => {
    if (activeSessionId === props.sessionId) {
      setTimeout(() => {
        fitAddon?.fit();
        terminal?.focus();
      }, 0);
    }
  },
);
</script>

<template>
  <div class="terminal-wrapper">
    <div ref="terminalRef" class="terminal-view" />

    <!-- 补全面板 -->
    <CompletionPanel
      :items="completion.items.value"
      :position="completion.position.value"
      :visible="completion.isVisible.value"
      @select="handleCompletionSelect"
      @dismiss="handleCompletionDismiss"
    />

    <!-- 历史搜索面板 -->
    <HistorySearchPanel
      :visible="isHistorySearchVisible"
      @select="handleHistorySelect"
      @dismiss="handleHistoryDismiss"
    />
  </div>
</template>

<style scoped>
.terminal-wrapper {
  position: relative;
  width: 100%;
  height: 100%;
}

.terminal-view {
  width: 100%;
  height: 100%;
  padding: var(--spacing-md);
  background-color: var(--color-bg);
}

:deep(.xterm) {
  height: 100%;
}

:deep(.xterm-viewport) {
  overflow-y: auto !important;
}
</style>
