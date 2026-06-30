/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<object, object, unknown>;
  export default component;
}

interface ElectronAPI {
  pty: {
    create: (options: {
      shell: string;
      args?: string[];
      cwd?: string;
      env?: Record<string, string>;
      cols?: number;
      rows?: number;
    }) => Promise<{ id: string; shell: string; cwd: string }>;
    write: (sessionId: string, data: string) => Promise<void>;
    resize: (sessionId: string, options: { cols: number; rows: number }) => Promise<void>;
    close: (sessionId: string) => Promise<void>;
    list: () => Promise<Array<{ id: string; shell: string; cwd: string; isAlive: boolean }>>;
    onData: (callback: (sessionId: string, data: string) => void) => () => void;
    onExit: (callback: (sessionId: string, exitCode: number, signal: number) => void) => () => void;
  };
  window: {
    minimize: () => void;
    maximize: () => void;
    close: () => void;
  };
  config: {
    get: (key?: string) => Promise<unknown>;
    set: (key: string, value: unknown) => Promise<void>;
    reset: () => Promise<void>;
  };
  completion: {
    get: (
      input: string,
      cursorPosition: number,
      cwd: string,
      shell: string,
    ) => Promise<{
      items: Array<{
        label: string;
        kind: string;
        detail?: string;
        documentation?: string;
        insertText?: string;
        source: string;
        score: number;
      }>;
      hasMore: boolean;
      startPosition: number;
      duration: number;
    }>;
  };
  history: {
    record: (entry: {
      command: string;
      directory?: string;
      exitCode?: number;
      durationMs?: number;
      shellType?: string;
      sessionId?: string;
    }) => Promise<void>;
    search: (options: {
      query?: string;
      limit?: number;
      directory?: string;
      shellType?: string;
      orderBy?: 'recent' | 'frequent';
    }) => Promise<Array<{
      id: number;
      command: string;
      commandMasked?: string;
      directory: string;
      exitCode?: number;
      durationMs?: number;
      shellType: string;
      sessionId: string;
      createdAt: string;
    }>>;
    recent: (limit?: number) => Promise<Array<{
      id: number;
      command: string;
      commandMasked?: string;
      directory: string;
      exitCode?: number;
      durationMs?: number;
      shellType: string;
      sessionId: string;
      createdAt: string;
    }>>;
    delete: (options: { id?: number; command?: string }) => Promise<void>;
    clear: () => Promise<void>;
  };
  platform: {
    isMac: boolean;
    isWindows: boolean;
    isLinux: boolean;
  };
}

interface Window {
  electronAPI: ElectronAPI;
}
