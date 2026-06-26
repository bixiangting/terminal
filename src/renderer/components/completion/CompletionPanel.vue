/**
 * 补全面板组件
 * 显示命令补全建议
 */

<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';

/**
 * 补全项
 */
interface CompletionItem {
  label: string;
  kind: string;
  detail?: string;
  documentation?: string;
  icon?: string;
}

const props = defineProps<{
  items: CompletionItem[];
  position: { x: number; y: number };
  visible: boolean;
}>();

const emit = defineEmits<{
  (e: 'select', item: CompletionItem): void;
  (e: 'dismiss'): void;
}>();

const selectedIndex = ref(0);
const panelRef = ref<HTMLDivElement | null>(null);

// 选中的项
const selectedItem = computed(() => props.items[selectedIndex.value]);

// 获取图标
const getIcon = (kind: string): string => {
  const icons: Record<string, string> = {
    command: '⌘',
    subcommand: '▸',
    option: '-',
    option_value: '=',
    argument: '▪',
    file: '📄',
    directory: '📁',
    history: '🕐',
    script: '▶',
    branch: '🔀',
    remote: '☁️',
    container: '🐳',
    image: '💿',
  };
  return icons[kind] || '•';
};

// 监听 items 变化，重置选中索引
watch(
  () => props.items,
  () => {
    selectedIndex.value = 0;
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
      selectedIndex.value = Math.min(props.items.length - 1, selectedIndex.value + 1);
      scrollToSelected();
      break;

    case 'Enter':
    case 'Tab':
      event.preventDefault();
      if (selectedItem.value) {
        emit('select', selectedItem.value);
      }
      break;

    case 'Escape':
      event.preventDefault();
      emit('dismiss');
      break;
  }
};

// 滚动到选中项
const scrollToSelected = () => {
  if (!panelRef.value) return;
  const selectedElement = panelRef.value.querySelector('.completion-item.selected');
  if (selectedElement) {
    selectedElement.scrollIntoView({ block: 'nearest' });
  }
};

// 点击选择
const handleItemClick = (item: CompletionItem) => {
  emit('select', item);
};

// 鼠标悬停
const handleItemHover = (index: number) => {
  selectedIndex.value = index;
};

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <Transition name="completion">
    <div
      v-if="visible && items.length > 0"
      ref="panelRef"
      class="completion-panel"
      :style="{
        left: `${position.x}px`,
        top: `${position.y}px`,
      }"
    >
      <div class="completion-header">
        <span class="completion-title">补全建议</span>
        <span class="completion-count">{{ items.length }} 项</span>
      </div>

      <div class="completion-list">
        <div
          v-for="(item, index) in items"
          :key="item.label"
          class="completion-item"
          :class="{ selected: index === selectedIndex }"
          @click="handleItemClick(item)"
          @mouseenter="handleItemHover(index)"
        >
          <span class="completion-icon">{{ getIcon(item.kind) }}</span>
          <span class="completion-label">{{ item.label }}</span>
          <span v-if="item.detail" class="completion-detail">{{ item.detail }}</span>
        </div>
      </div>

      <div v-if="selectedItem?.documentation" class="completion-docs">
        {{ selectedItem.documentation }}
      </div>

      <div class="completion-footer">
        <span class="completion-hint">
          <kbd>↑↓</kbd> 选择
          <kbd>Tab</kbd> 接受
          <kbd>Esc</kbd> 关闭
        </span>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.completion-panel {
  position: absolute;
  z-index: 1000;
  min-width: 300px;
  max-width: 500px;
  max-height: 300px;
  background-color: #1e1e2e;
  border: 1px solid #45475a;
  border-radius: 8px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.completion-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 12px;
  background-color: #181825;
  border-bottom: 1px solid #45475a;
}

.completion-title {
  font-size: 12px;
  color: #bac2de;
}

.completion-count {
  font-size: 11px;
  color: #585b70;
}

.completion-list {
  overflow-y: auto;
  padding: 4px;
}

.completion-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 4px;
  cursor: pointer;
  transition: background-color 0.1s;
}

.completion-item:hover,
.completion-item.selected {
  background-color: #313244;
}

.completion-icon {
  width: 16px;
  text-align: center;
  font-size: 12px;
  color: #89b4fa;
}

.completion-label {
  flex: 1;
  font-size: 13px;
  color: #cdd6f4;
  font-family: 'JetBrains Mono', monospace;
}

.completion-detail {
  font-size: 11px;
  color: #585b70;
}

.completion-docs {
  padding: 8px 12px;
  background-color: #181825;
  border-top: 1px solid #45475a;
  font-size: 12px;
  color: #a6adc8;
  max-height: 60px;
  overflow-y: auto;
}

.completion-footer {
  padding: 6px 12px;
  background-color: #181825;
  border-top: 1px solid #45475a;
}

.completion-hint {
  font-size: 11px;
  color: #585b70;
}

.completion-hint kbd {
  display: inline-block;
  padding: 1px 4px;
  margin: 0 2px;
  background-color: #313244;
  border-radius: 3px;
  font-size: 10px;
  font-family: 'JetBrains Mono', monospace;
}

/* 过渡动画 */
.completion-enter-active,
.completion-leave-active {
  transition: opacity 0.15s, transform 0.15s;
}

.completion-enter-from,
.completion-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

/* 滚动条 */
.completion-list::-webkit-scrollbar {
  width: 6px;
}

.completion-list::-webkit-scrollbar-track {
  background: transparent;
}

.completion-list::-webkit-scrollbar-thumb {
  background-color: #45475a;
  border-radius: 3px;
}
</style>
