/**
 * 标题栏组件
 */

<script setup lang="ts">
const isMac = window.electronAPI?.platform?.isMac ?? true;

const handleMinimize = () => {
  window.electronAPI.window.minimize();
};

const handleMaximize = () => {
  window.electronAPI.window.maximize();
};

const handleClose = () => {
  window.electronAPI.window.close();
};
</script>

<template>
  <div class="title-bar drag-region" :class="{ 'is-mac': isMac }">
    <div class="title-bar__content">
      <div class="title-bar__title">
        <span class="title-bar__icon">⌨️</span>
        <span class="title-bar__text">Termianl</span>
      </div>
    </div>

    <!-- Windows 风格的窗口控制按钮 -->
    <div v-if="!isMac" class="title-bar__controls no-drag">
      <button class="control-btn minimize" @click="handleMinimize">
        <svg width="12" height="12" viewBox="0 0 12 12">
          <rect x="1" y="5" width="10" height="2" fill="currentColor" />
        </svg>
      </button>
      <button class="control-btn maximize" @click="handleMaximize">
        <svg width="12" height="12" viewBox="0 0 12 12">
          <rect x="1" y="1" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1" />
        </svg>
      </button>
      <button class="control-btn close" @click="handleClose">
        <svg width="12" height="12" viewBox="0 0 12 12">
          <path d="M1 1L11 11M1 11L11 1" stroke="currentColor" stroke-width="1.5" />
        </svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
.title-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 36px;
  padding: 0 var(--spacing-md);
  background-color: rgba(30, 30, 46, 0.8);
  border-bottom: 1px solid rgba(88, 91, 112, 0.3);
  -webkit-app-region: drag;
}

.title-bar.is-mac {
  padding-left: 78px;
}

.title-bar__content {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
}

.title-bar__title {
  display: flex;
  align-items: center;
  gap: var(--spacing-xs);
}

.title-bar__icon {
  font-size: var(--font-size-lg);
}

.title-bar__text {
  font-size: var(--font-size-sm);
  font-weight: 500;
  color: var(--color-white);
}

.title-bar__controls {
  display: flex;
  align-items: center;
  gap: var(--spacing-xs);
}

.control-btn {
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
}

.control-btn:hover {
  background-color: rgba(88, 91, 112, 0.5);
}

.control-btn.close:hover {
  background-color: var(--color-red);
  color: white;
}
</style>
