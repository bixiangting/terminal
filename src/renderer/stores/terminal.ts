/**
 * 终端状态管理
 */

import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { generateId } from '../../shared/utils';

interface TerminalSession {
  id: string;
  name: string;
  shell: string;
  cwd: string;
  ptyId: string | null;
  isActive: boolean;
  createdAt: number;
}

export const useTerminalStore = defineStore('terminal', () => {
  // 状态
  const sessions = ref<TerminalSession[]>([]);
  const activeSessionId = ref<string | null>(null);

  // 计算属性
  const activeSession = computed(() =>
    sessions.value.find((s) => s.id === activeSessionId.value),
  );

  const sessionCount = computed(() => sessions.value.length);

  /**
   * 获取会话
   */
  function getSession(id: string): TerminalSession | undefined {
    return sessions.value.find((s) => s.id === id);
  }

  /**
   * 创建新会话
   */
  async function createSession(shell?: string): Promise<string> {
    const id = generateId();
    const sessionCount = sessions.value.length;

    const session: TerminalSession = {
      id,
      name: `终端 ${sessionCount + 1}`,
      shell: shell || 'default',
      cwd: '/',
      ptyId: null,
      isActive: false,
      createdAt: Date.now(),
    };

    sessions.value.push(session);
    activeSessionId.value = id;

    return id;
  }

  /**
   * 关闭会话
   */
  async function closeSession(id: string): Promise<void> {
    const index = sessions.value.findIndex((s) => s.id === id);
    if (index === -1) return;

    const session = sessions.value[index];

    // 关闭 PTY 会话
    if (session.ptyId) {
      try {
        await window.electronAPI.pty.close(session.ptyId);
      } catch (error) {
        console.error('Failed to close PTY session:', error);
      }
    }

    // 移除会话
    sessions.value.splice(index, 1);

    // 如果关闭的是当前活跃会话，切换到其他会话
    if (activeSessionId.value === id) {
      if (sessions.value.length > 0) {
        const newIndex = Math.min(index, sessions.value.length - 1);
        activeSessionId.value = sessions.value[newIndex].id;
      } else {
        activeSessionId.value = null;
      }
    }
  }

  /**
   * 设置活跃会话
   */
  function setActiveSession(id: string): void {
    const session = sessions.value.find((s) => s.id === id);
    if (session) {
      activeSessionId.value = id;
    }
  }

  /**
   * 关联 PTY 会话
   */
  async function attachPty(sessionId: string, cols: number, rows: number): Promise<void> {
    const session = sessions.value.find((s) => s.id === sessionId);
    if (!session) return;

    try {
      const result = await window.electronAPI.pty.create({
        shell: session.shell === 'default' ? undefined : session.shell,
        cols,
        rows,
      });

      session.ptyId = result.id;
      session.shell = result.shell;
      session.cwd = result.cwd;
    } catch (error) {
      console.error('Failed to create PTY session:', error);
      throw error;
    }
  }

  /**
   * 更新会话当前工作目录
   */
  function updateSessionCwd(id: string, cwd: string): void {
    const session = sessions.value.find((s) => s.id === id);
    if (session) {
      session.cwd = cwd;
    }
  }

  /**
   * 关闭所有会话
   */
  async function closeAllSessions(): Promise<void> {
    for (const session of sessions.value) {
      if (session.ptyId) {
        try {
          await window.electronAPI.pty.close(session.ptyId);
        } catch (error) {
          console.error('Failed to close PTY session:', error);
        }
      }
    }
    sessions.value = [];
    activeSessionId.value = null;
  }

  return {
    sessions,
    activeSessionId,
    activeSession,
    sessionCount,
    getSession,
    createSession,
    closeSession,
    setActiveSession,
    attachPty,
    updateSessionCwd,
    closeAllSessions,
  };
});
