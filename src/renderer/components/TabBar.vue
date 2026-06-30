/**
 * 标签栏组件
 */

<script setup lang="ts">
import { useTerminalStore } from '../stores/terminal';

const terminalStore = useTerminalStore();

const handleNewTab = async () => {
  await terminalStore.createSession();
};

const handleSelectTab = (id: string) => {
  terminalStore.setActiveSession(id);
};

const handleCloseTab = async (id: string, event: Event) => {
  event.stopPropagation();
  await terminalStore.closeSession(id);
};
</script>

<template>
  <div class="tab-bar">
    <div class="tab-bar__tabs" role="tablist">
      <div
        v-for="session in terminalStore.sessions"
        :key="session.id"
        class="tab"
        :class="{ active: session.id === terminalStore.activeSessionId }"
        role="tab"
        :aria-selected="session.id === terminalStore.activeSessionId"
        tabindex="0"
        @click="handleSelectTab(session.id)"
        @keydown.enter="handleSelectTab(session.id)"
        @keydown.space.prevent="handleSelectTab(session.id)"
      >
        <span class="tab__icon">⌨️</span>
        <span class="tab__title">{{ session.name }}</span>
        <button class="tab__close" @click="handleCloseTab(session.id, $event)">×</button>
      </div>
    </div>

    <button class="tab-bar__new" @click="handleNewTab" title="新建标签页 (Ctrl+T)">
      <svg width="14" height="14" viewBox="0 0 14 14">
        <path d="M7 1V13M1 7H13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
.tab-bar {
  display: flex;
  align-items: center;
  height: 36px;
  padding: 0 var(--spacing-sm);
  background-color: rgba(30, 30, 46, 0.6);
  border-bottom: 1px solid rgba(88, 91, 112, 0.2);
}

.tab-bar__tabs {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: 1;
  overflow-x: auto;
  scrollbar-width: none;
}

.tab-bar__tabs::-webkit-scrollbar {
  display: none;
}

.tab {
  display: flex;
  align-items: center;
  gap: var(--spacing-xs);
  height: 28px;
  padding: 0 var(--spacing-sm);
  border-radius: var(--radius-sm);
  background-color: transparent;
  color: var(--color-white);
  cursor: pointer;
  transition: background-color var(--transition-fast);
  white-space: nowrap;
  min-width: 0;
}

.tab:hover {
  background-color: rgba(88, 91, 112, 0.3);
}

.tab.active {
  background-color: rgba(88, 91, 112, 0.5);
}

.tab__icon {
  font-size: var(--font-size-sm);
  flex-shrink: 0;
}

.tab__title {
  font-size: var(--font-size-sm);
  overflow: hidden;
  text-overflow: ellipsis;
}

.tab__close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border: none;
  border-radius: var(--radius-sm);
  background-color: transparent;
  color: var(--color-white);
  font-size: 14px;
  cursor: pointer;
  opacity: 0;
  transition: all var(--transition-fast);
  flex-shrink: 0;
}

.tab:hover .tab__close {
  opacity: 0.7;
}

.tab__close:hover {
  opacity: 1;
  background-color: rgba(243, 139, 168, 0.3);
}

.tab-bar__new {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: var(--radius-sm);
  background-color: transparent;
  color: var(--color-white);
  cursor: pointer;
  transition: background-color var(--transition-fast);
  flex-shrink: 0;
}

.tab-bar__new:hover {
  background-color: rgba(88, 91, 112, 0.3);
}
</style>
