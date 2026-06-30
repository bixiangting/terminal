/**
 * 应用根组件
 */

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import TitleBar from './components/TitleBar.vue';
import TabBar from './components/TabBar.vue';
import TerminalContainer from './components/TerminalContainer.vue';
import { useTerminalStore } from './stores/terminal';

const terminalStore = useTerminalStore();
const keybindings = ref({
  newTab: 'Ctrl+T',
  closeTab: 'Ctrl+W',
});

const normalizeShortcutToken = (token: string): string => {
  const normalized = token.trim().toLowerCase();
  const aliases: Record<string, string> = {
    cmd: 'meta',
    command: 'meta',
    control: 'ctrl',
    option: 'alt',
    esc: 'escape',
    return: 'enter',
    spacebar: 'space',
    ' ': 'space',
    plus: '+',
  };

  return aliases[normalized] || normalized;
};

const splitShortcut = (shortcut: string): string[] => {
  const compact = shortcut.trim();
  const parts = compact.match(/(?:\+\+|[^+])+/g) || [];
  return parts.map((part) => normalizeShortcutToken(part === '++' ? '+' : part));
};

const getEventKey = (event: KeyboardEvent): string => {
  if (event.code === 'Space' || event.key === ' ') return 'space';
  if (event.key === '+') return '+';
  return normalizeShortcutToken(event.key);
};

const eventMatchesShortcut = (event: KeyboardEvent, shortcut: string): boolean => {
  const parts = splitShortcut(shortcut);
  if (parts.length === 0) return false;

  const key = parts[parts.length - 1];
  const wantsCtrl = parts.includes('ctrl') || parts.includes('control');
  const wantsMeta = parts.includes('meta') || parts.includes('cmd') || parts.includes('command');
  const wantsAlt = parts.includes('alt') || parts.includes('option');
  const wantsShift = parts.includes('shift');

  return (
    event.ctrlKey === wantsCtrl &&
    event.metaKey === wantsMeta &&
    event.altKey === wantsAlt &&
    event.shiftKey === wantsShift &&
    getEventKey(event) === key
  );
};

const handleGlobalKeydown = (event: KeyboardEvent) => {
  const target = event.target;
  const element = target instanceof Element ? target : null;
  const isEditableElement =
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    element?.getAttribute('contenteditable') === 'true';
  const isTerminalInput = Boolean(element?.closest('.xterm'));
  const isOverlayInput = Boolean(
    element?.closest('.completion-panel, .history-search-panel'),
  );
  if (isEditableElement && (!isTerminalInput || isOverlayInput)) return;

  const matchesNewTab = eventMatchesShortcut(event, keybindings.value.newTab);
  const matchesCloseTab = eventMatchesShortcut(event, keybindings.value.closeTab);

  if (!matchesNewTab && !matchesCloseTab) return;

  if (matchesNewTab) {
    event.preventDefault();
    event.stopPropagation();
    terminalStore.createSession();
    return;
  }

  if (matchesCloseTab && terminalStore.activeSessionId) {
    event.preventDefault();
    event.stopPropagation();
    terminalStore.closeSession(terminalStore.activeSessionId);
  }
};

onMounted(async () => {
  const configuredKeybindings = await window.electronAPI.config.get('keybindings.general');
  if (configuredKeybindings && typeof configuredKeybindings === 'object') {
    const general = configuredKeybindings as Partial<typeof keybindings.value>;
    keybindings.value = {
      newTab: general.newTab || keybindings.value.newTab,
      closeTab: general.closeTab || keybindings.value.closeTab,
    };
  }

  // 初始化时创建默认终端会话
  await terminalStore.createSession();
  window.addEventListener('keydown', handleGlobalKeydown, true);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeydown, true);
});
</script>

<template>
  <div class="app">
    <TitleBar />
    <TabBar />
    <TerminalContainer />
  </div>
</template>

<style scoped>
.app {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  background-color: var(--color-bg);
}
</style>
