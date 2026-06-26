/**
 * 应用根组件
 */

<script setup lang="ts">
import { onMounted } from 'vue';
import TitleBar from './components/TitleBar.vue';
import TabBar from './components/TabBar.vue';
import TerminalContainer from './components/TerminalContainer.vue';
import { useTerminalStore } from './stores/terminal';

const terminalStore = useTerminalStore();

onMounted(async () => {
  // 初始化时创建默认终端会话
  await terminalStore.createSession();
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
