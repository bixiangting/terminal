/**
 * 终端容器组件
 * 管理多个终端视图的显示
 */

<script setup lang="ts">
import { useTerminalStore } from '../stores/terminal';
import TerminalView from './terminal/TerminalView.vue';

const terminalStore = useTerminalStore();
</script>

<template>
  <div class="terminal-container">
    <div
      v-for="session in terminalStore.sessions"
      :key="session.id"
      class="terminal-wrapper"
      :class="{ active: session.id === terminalStore.activeSessionId }"
    >
      <TerminalView :session-id="session.id" />
    </div>

    <!-- 空状态 -->
    <div v-if="terminalStore.sessions.length === 0" class="terminal-empty">
      <div class="terminal-empty__content">
        <span class="terminal-empty__icon">⌨️</span>
        <h2 class="terminal-empty__title">Termianl</h2>
        <p class="terminal-empty__subtitle">智能命令行终端</p>
        <button class="terminal-empty__button" @click="terminalStore.createSession()">
          新建终端
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.terminal-container {
  flex: 1;
  position: relative;
  overflow: hidden;
}

.terminal-wrapper {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: none;
}

.terminal-wrapper.active {
  display: block;
}

.terminal-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  background-color: var(--color-bg);
}

.terminal-empty__content {
  text-align: center;
}

.terminal-empty__icon {
  font-size: 64px;
  display: block;
  margin-bottom: var(--spacing-xl);
}

.terminal-empty__title {
  font-size: var(--font-size-xl);
  font-weight: 600;
  color: var(--color-fg);
  margin-bottom: var(--spacing-sm);
}

.terminal-empty__subtitle {
  font-size: var(--font-size-base);
  color: var(--color-white);
  margin-bottom: var(--spacing-xl);
}

.terminal-empty__button {
  padding: var(--spacing-sm) var(--spacing-xl);
  border: none;
  border-radius: var(--radius-md);
  background-color: var(--color-blue);
  color: white;
  font-size: var(--font-size-base);
  font-weight: 500;
  cursor: pointer;
  transition: background-color var(--transition-fast);
}

.terminal-empty__button:hover {
  background-color: #74a8f7;
}
</style>
