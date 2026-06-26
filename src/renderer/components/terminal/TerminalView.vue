/**
 * 终端视图组件
 * 使用 xterm.js 渲染终端
 */

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue';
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
  if (!session) return;

  // 如果会话还没有 PTY，创建一个
  if (!session.ptyId) {
    const cols = terminal.cols;
    const rows = terminal.rows;
    await terminalStore.attachPty(props.sessionId, cols, rows);
  }

  // 监听 PTY 数据
  const unsubscribeData = window.electronAPI.pty.onData((sessionId, data) => {
    if (sessionId === props.sessionId && terminal) {
      terminal.write(data);
    }
  });

  // 监听 PTY 退出
  const unsubscribeExit = window.electronAPI.pty.onExit((sessionId, exitCode) => {
    if (sessionId === props.sessionId && terminal) {
      terminal.write(`\r\n[进程退出，代码: ${exitCode}]\r\n`);
    }
  });

  // 监听用户输入
  terminal.onData((data) => {
    if (session.ptyId) {
      window.electronAPI.pty.write(session.ptyId, data);
    }
  });

  // 监听键盘事件
  terminal.attachCustomKeyEventHandler((event) => {
    // Ctrl+R 触发历史搜索
    if (event.ctrlKey && event.key === 'r' && event.type === 'keydown') {
      showHistorySearch();
      return false;
    }

    // 先交给 useTerminal 处理
    const handled = handleKeydown(event);
    if (handled) {
      return false; // 阻止事件传播
    }
    return true; // 允许事件传播
  });

  // 监听终端大小变化
  terminal.onResize(({ cols, rows }) => {
    if (session.ptyId) {
      window.electronAPI.pty.resize(session.ptyId, { cols, rows });
    }
  });

  // 监听窗口大小变化
  const resizeObserver = new ResizeObserver(() => {
    if (fitAddon) {
      fitAddon.fit();
    }
  });
  resizeObserver.observe(terminalRef.value);

  // 清理函数
  onBeforeUnmount(() => {
    unsubscribeData();
    unsubscribeExit();
    resizeObserver.disconnect();
    terminal?.dispose();
    terminal = null;
    fitAddon = null;
    searchAddon = null;
  });

  // 聚焦终端
  terminal.focus();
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
