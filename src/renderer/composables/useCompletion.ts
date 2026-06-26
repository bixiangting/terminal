/**
 * 补全组合式函数
 * 提供补全相关的状态和方法
 */

import { ref, computed, watch, onBeforeUnmount } from 'vue';
import { debounce } from '../../shared/utils';
import { COMPLETION } from '../../shared/constants';

/**
 * 补全项
 */
interface CompletionItem {
  label: string;
  kind: string;
  detail?: string;
  documentation?: string;
  insertText?: string;
  source: string;
  score: number;
}

/**
 * 补全结果
 */
interface CompletionResult {
  items: CompletionItem[];
  hasMore: boolean;
  startPosition: number;
  duration: number;
}

/**
 * 补全组合式函数
 */
export function useCompletion() {
  // 状态
  const items = ref<CompletionItem[]>([]);
  const isVisible = ref(false);
  const isLoading = ref(false);
  const selectedIndex = ref(0);
  const startPosition = ref(0);
  const position = ref({ x: 0, y: 0 });

  // 当前输入
  const currentInput = ref('');
  const cursorPosition = ref(0);
  const cwd = ref('/');
  const shell = ref('bash');

  // 计算属性
  const selectedItem = computed(() => items.value[selectedIndex.value]);
  const hasItems = computed(() => items.value.length > 0);

  /**
   * 请求补全
   */
  const requestCompletion = debounce(async () => {
    if (!currentInput.value) {
      hideCompletion();
      return;
    }

    isLoading.value = true;

    try {
      const result: CompletionResult = await window.electronAPI.completion.get(
        currentInput.value,
        cursorPosition.value,
        cwd.value,
        shell.value,
      );

      items.value = result.items;
      startPosition.value = result.startPosition;

      if (result.items.length > 0) {
        showCompletion();
      } else {
        hideCompletion();
      }
    } catch (error) {
      console.error('Failed to get completions:', error);
      hideCompletion();
    } finally {
      isLoading.value = false;
    }
  }, COMPLETION.DEBOUNCE_DELAY);

  /**
   * 显示补全面板
   */
  const showCompletion = () => {
    isVisible.value = true;
    selectedIndex.value = 0;
  };

  /**
   * 隐藏补全面板
   */
  const hideCompletion = () => {
    isVisible.value = false;
    items.value = [];
    selectedIndex.value = 0;
  };

  /**
   * 选择下一项
   */
  const selectNext = () => {
    if (items.value.length === 0) return;
    selectedIndex.value = (selectedIndex.value + 1) % items.value.length;
  };

  /**
   * 选择上一项
   */
  const selectPrevious = () => {
    if (items.value.length === 0) return;
    selectedIndex.value = (selectedIndex.value - 1 + items.value.length) % items.value.length;
  };

  /**
   * 接受选中的补全项
   */
  const acceptSelected = (): string | null => {
    const item = selectedItem.value;
    if (!item) return null;

    const insertText = item.insertText || item.label;
    hideCompletion();
    return insertText;
  };

  /**
   * 更新输入
   */
  const updateInput = (input: string, position: number) => {
    currentInput.value = input;
    cursorPosition.value = position;
    requestCompletion();
  };

  /**
   * 更新上下文
   */
  const updateContext = (newCwd: string, newShell: string) => {
    cwd.value = newCwd;
    shell.value = newShell;
  };

  /**
   * 更新面板位置
   */
  const updatePosition = (x: number, y: number) => {
    position.value = { x, y };
  };

  // 清理
  onBeforeUnmount(() => {
    hideCompletion();
  });

  return {
    // 状态
    items,
    isVisible,
    isLoading,
    selectedIndex,
    startPosition,
    position,
    selectedItem,
    hasItems,

    // 方法
    requestCompletion,
    showCompletion,
    hideCompletion,
    selectNext,
    selectPrevious,
    acceptSelected,
    updateInput,
    updateContext,
    updatePosition,
  };
}
