/**
 * 历史搜索面板组件
 * Ctrl+R 触发的历史命令搜索
 */

<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';

/**
 * 历史记录条目
 */
interface HistoryEntry {
  command: string;
  directory?: string;
  createdAt: Date;
}

const props = defineProps<{
  visible: boolean;
}>();

const emit = defineEmits<{
  (e: 'select', command: string): void;
  (e: 'dismiss'): void;
}>();

// 状态
const searchQuery = ref('');
const selectedIndex = ref(0);
const results = ref<HistoryEntry[]>([]);
const isLoading = ref(false);
const inputRef = ref<HTMLInputElement | null>(null);

// 计算属性
const hasResults = computed(() => results.value.length > 0);
const selectedResult = computed(() => results.value[selectedIndex.value]);

// 格式化时间
const formatTime = (date: Date): string => {
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  if (hours < 24) return `${hours} 小时前`;
  if (days < 7) return `${days} 天前`;

  return date.toLocaleDateString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
  });
};

// 搜索历史
const searchHistory = async () => {
  if (!searchQuery.value.trim()) {
    results.value = [];
    return;
  }

  isLoading.value = true;

  try {
    // TODO: 调用主进程的 history:search API
    // 临时使用模拟数据
    results.value = [
      { command: 'git status', directory: '/Users/dev/project', createdAt: new Date(Date.now() - 3600000) },
      { command: 'git commit -m "update"', directory: '/Users/dev/project', createdAt: new Date(Date.now() - 7200000) },
      { command: 'npm run build', directory: '/Users/dev/app', createdAt: new Date(Date.now() - 86400000) },
    ].filter((item) =>
      item.command.toLowerCase().includes(searchQuery.value.toLowerCase()),
    );
  } catch (error) {
    console.error('Failed to search history:', error);
    results.value = [];
  } finally {
    isLoading.value = false;
  }
};

// 防抖搜索
let searchTimeout: ReturnType<typeof setTimeout> | null = null;
const debouncedSearch = () => {
  if (searchTimeout) {
    clearTimeout(searchTimeout);
  }
  searchTimeout = setTimeout(searchHistory, 150);
};

// 监听搜索输入变化
watch(searchQuery, () => {
  selectedIndex.value = 0;
  debouncedSearch();
});

// 监听显示状态
watch(
  () => props.visible,
  (visible) => {
    if (visible) {
      searchQuery.value = '';
      results.value = [];
      selectedIndex.value = 0;
      // 聚焦输入框
      setTimeout(() => {
        inputRef.value?.focus();
      }, 50);
    }
  },
);

// 键盘事件处理
const handleKeydown = (event: KeyboardEvent) => {
  switch (event.key) {
    case 'ArrowUp':
      event.preventDefault();
      selectedIndex.value = Math.max(0, selectedIndex.value - 1);
      scrollToSelected();
      break;

    case 'ArrowDown':
      event.preventDefault();
      selectedIndex.value = Math.min(results.value.length - 1, selectedIndex.value + 1);
      scrollToSelected();
      break;

    case 'Enter':
      event.preventDefault();
      if (selectedResult.value) {
        emit('select', selectedResult.value.command);
      }
      break;

    case 'Escape':
      event.preventDefault();
      emit('dismiss');
      break;

    case 'r':
      if (event.ctrlKey) {
        event.preventDefault();
        // Ctrl+R 继续搜索下一个
        if (results.value.length > 0) {
          selectedIndex.value = Math.min(results.value.length - 1, selectedIndex.value + 1);
        }
      }
      break;
  }
};

// 滚动到选中项
const scrollToSelected = () => {
  const list = document.querySelector('.history-search-list');
  const selectedElement = list?.querySelector('.history-item.selected');
  if (selectedElement) {
    selectedElement.scrollIntoView({ block: 'nearest' });
  }
};

// 高亮匹配文本
const highlightMatch = (text: string): string => {
  if (!searchQuery.value) return text;

  const regex = new RegExp(`(${searchQuery.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
  return text.replace(regex, '<mark>$1</mark>');
};

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown);
  if (searchTimeout) {
    clearTimeout(searchTimeout);
  }
});
</script>

<template>
  <Transition name="history-search">
    <div v-if="visible" class="history-search-overlay">
      <div class="history-search-panel">
        <div class="history-search-header">
          <div class="history-search-icon">🕐</div>
          <div class="history-search-title">历史命令搜索</div>
          <div class="history-search-hint">
            <kbd>Ctrl+R</kbd> 继续搜索
            <kbd>Enter</kbd> 执行
            <kbd>Esc</kbd> 取消
          </div>
        </div>

        <div class="history-search-input-wrapper">
          <input
            ref="inputRef"
            v-model="searchQuery"
            type="text"
            class="history-search-input"
            placeholder="搜索历史命令..."
            autofocus
          />
          <div v-if="isLoading" class="history-search-spinner" />
        </div>

        <div class="history-search-list">
          <div v-if="!hasResults && searchQuery" class="history-search-empty">
            未找到匹配的命令
          </div>

          <div
            v-for="(item, index) in results"
            :key="index"
            class="history-item"
            :class="{ selected: index === selectedIndex }"
            @click="emit('select', item.command)"
            @mouseenter="selectedIndex = index"
          >
            <div class="history-item-command" v-html="highlightMatch(item.command)" />
            <div class="history-item-meta">
              <span v-if="item.directory" class="history-item-directory">
                {{ item.directory }}
              </span>
              <span class="history-item-time">
                {{ formatTime(item.createdAt) }}
              </span>
            </div>
          </div>
        </div>

        <div v-if="hasResults" class="history-search-footer">
          {{ results.length }} 条历史记录
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.history-search-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 15vh;
  z-index: 2000;
}

.history-search-panel {
  width: 600px;
  max-width: 90vw;
  max-height: 60vh;
  background-color: #1e1e2e;
  border: 1px solid #45475a;
  border-radius: 12px;
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.5);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.history-search-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 20px;
  background-color: #181825;
  border-bottom: 1px solid #45475a;
}

.history-search-icon {
  font-size: 24px;
}

.history-search-title {
  flex: 1;
  font-size: 16px;
  font-weight: 600;
  color: #cdd6f4;
}

.history-search-hint {
  font-size: 12px;
  color: #585b70;
}

.history-search-hint kbd {
  display: inline-block;
  padding: 2px 6px;
  margin: 0 4px;
  background-color: #313244;
  border-radius: 4px;
  font-size: 11px;
  font-family: 'JetBrains Mono', monospace;
}

.history-search-input-wrapper {
  position: relative;
  padding: 16px 20px;
  border-bottom: 1px solid #45475a;
}

.history-search-input {
  width: 100%;
  padding: 12px 16px;
  background-color: #313244;
  border: 1px solid #45475a;
  border-radius: 8px;
  color: #cdd6f4;
  font-size: 14px;
  font-family: 'JetBrains Mono', monospace;
  outline: none;
  transition: border-color 0.2s;
}

.history-search-input:focus {
  border-color: #89b4fa;
}

.history-search-input::placeholder {
  color: #585b70;
}

.history-search-spinner {
  position: absolute;
  right: 36px;
  top: 50%;
  transform: translateY(-50%);
  width: 16px;
  height: 16px;
  border: 2px solid #45475a;
  border-top-color: #89b4fa;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: translateY(-50%) rotate(360deg);
  }
}

.history-search-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
}

.history-search-empty {
  padding: 32px;
  text-align: center;
  color: #585b70;
  font-size: 14px;
}

.history-item {
  padding: 12px 16px;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 0.1s;
}

.history-item:hover,
.history-item.selected {
  background-color: #313244;
}

.history-item-command {
  font-size: 14px;
  font-family: 'JetBrains Mono', monospace;
  color: #cdd6f4;
  margin-bottom: 4px;
}

.history-item-command :deep(mark) {
  background-color: rgba(137, 180, 250, 0.3);
  color: #89b4fa;
  border-radius: 2px;
  padding: 0 2px;
}

.history-item-meta {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: #585b70;
}

.history-item-directory {
  max-width: 70%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.history-search-footer {
  padding: 12px 20px;
  background-color: #181825;
  border-top: 1px solid #45475a;
  font-size: 12px;
  color: #585b70;
  text-align: center;
}

/* 过渡动画 */
.history-search-enter-active,
.history-search-leave-active {
  transition: opacity 0.2s;
}

.history-search-enter-active .history-search-panel,
.history-search-leave-active .history-search-panel {
  transition: transform 0.2s, opacity 0.2s;
}

.history-search-enter-from,
.history-search-leave-to {
  opacity: 0;
}

.history-search-enter-from .history-search-panel,
.history-search-leave-to .history-search-panel {
  transform: translateY(-20px);
  opacity: 0;
}

/* 滚动条 */
.history-search-list::-webkit-scrollbar {
  width: 6px;
}

.history-search-list::-webkit-scrollbar-track {
  background: transparent;
}

.history-search-list::-webkit-scrollbar-thumb {
  background-color: #45475a;
  border-radius: 3px;
}
</style>
