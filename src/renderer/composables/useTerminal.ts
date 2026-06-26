/**
 * 终端组合式函数
 * 提供终端相关的状态和方法
 */

import { ref, onMounted, onBeforeUnmount } from 'vue';
import { useTerminalStore } from '../stores/terminal';
import { useCompletion } from './useCompletion';

/**
 * 终端组合式函数
 */
export function useTerminal(sessionId: string) {
  const terminalStore = useTerminalStore();
  const completion = useCompletion();

  // 状态
  const isReady = ref(false);
  const cwd = ref('/');
  const shell = ref('bash');

  /**
   * 初始化终端
   */
  const initialize = async () => {
    const session = terminalStore.getSession(sessionId);
    if (session) {
      shell.value = session.shell;
    }

    // 获取当前目录
    // 注意：实际应该通过 Shell Hook 获取
    cwd.value = process.env.HOME || '/';

    completion.updateContext(cwd.value, shell.value);
    isReady.value = true;
  };

  /**
   * 处理用户输入
   */
  const handleInput = (data: string) => {
    // 更新补全输入
    // 注意：这里需要从终端获取实际的输入缓冲区
    // 简化实现：假设每个字符都更新
    completion.updateInput(data, data.length);
  };

  /**
   * 处理键盘事件
   */
  const handleKeydown = (event: KeyboardEvent): boolean => {
    // Tab 键处理
    if (event.key === 'Tab') {
      if (completion.isVisible.value) {
        // 接受补全
        const insertText = completion.acceptSelected();
        if (insertText) {
          // 发送补全文本到 PTY
          const session = terminalStore.getSession(sessionId);
          if (session?.ptyId) {
            window.electronAPI.pty.write(session.ptyId, insertText);
          }
          event.preventDefault();
          return true;
        }
      }
      // 否则透传 Tab
      return false;
    }

    // Escape 键处理
    if (event.key === 'Escape') {
      if (completion.isVisible.value) {
        completion.hideCompletion();
        event.preventDefault();
        return true;
      }
      return false;
    }

    // 上下箭头处理（补全面板打开时）
    if (completion.isVisible.value) {
      if (event.key === 'ArrowUp') {
        completion.selectPrevious();
        event.preventDefault();
        return true;
      }
      if (event.key === 'ArrowDown') {
        completion.selectNext();
        event.preventDefault();
        return true;
      }
    }

    // Ctrl+Space 触发补全
    if (event.ctrlKey && event.code === 'Space') {
      completion.requestCompletion();
      event.preventDefault();
      return true;
    }

    return false;
  };

  /**
   * 清空终端
   */
  const clear = () => {
    const session = terminalStore.getSession(sessionId);
    if (session?.ptyId) {
      // 发送 Ctrl+L 清屏
      window.electronAPI.pty.write(session.ptyId, '\x0c');
    }
  };

  // 生命周期
  onMounted(() => {
    initialize();
  });

  onBeforeUnmount(() => {
    completion.hideCompletion();
  });

  return {
    // 状态
    isReady,
    cwd,
    shell,
    completion,

    // 方法
    handleInput,
    handleKeydown,
    clear,
  };
}
