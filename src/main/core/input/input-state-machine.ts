/**
 * 输入状态机
 * 判断当前终端输入状态：普通输入态、补全态、交互式程序态
 *
 * 设计原则：
 * - 透明优先：任何智能能力都不能破坏原生终端输入输出行为
 * - 智能能力可降级：解析失败时回退为普通终端
 * - 保守识别：不确定时默认为交互式程序态，不拦截输入
 */

import { EventEmitter } from 'events';

/**
 * 输入状态枚举
 */
export enum InputState {
  /** 普通输入态：用户在 Shell 提示符下输入命令 */
  NORMAL = 'normal',

  /** 补全态：补全面板已打开 */
  COMPLETION = 'completion',

  /** 交互式程序态：vim、less、top 等交互式程序 */
  INTERACTIVE = 'interactive',

  /** 未知状态：无法判断时的降级状态 */
  UNKNOWN = 'unknown',
}

/**
 * 终端模式枚举
 */
export enum TerminalMode {
  /** 应用模式：交互式程序进入的模式 */
  APPLICATION = 'application',

  /** 普通模式：Shell 命令行模式 */
  NORMAL = 'normal',
}

/**
 * 输入状态上下文
 */
export interface InputContext {
  /** 当前状态 */
  state: InputState;

  /** 终端模式 */
  mode: TerminalMode;

  /** 当前命令行缓冲区 */
  buffer: string;

  /** 光标位置 */
  cursorPosition: number;

  /** 是否在行首 */
  isAtLineStart: boolean;

  /** 是否有未完成的命令（多行输入） */
  hasUnfinishedCommand: boolean;

  /** 最后一次按键时间 */
  lastKeystrokeTime: number;

  /** 是否收到 ANSI 序列 */
  hasAnsiSequence: boolean;
}

/**
 * ANSI 序列模式
 */
const ANSI_PATTERNS = {
  // 光标移动
  CURSOR_UP: /\x1b\[(\d*)A/,
  CURSOR_DOWN: /\x1b\[(\d*)B/,
  CURSOR_FORWARD: /\x1b\[(\d*)C/,
  CURSOR_BACK: /\x1b\[(\d*)D/,

  // 光标定位
  CURSOR_POSITION: /\x1b\[(\d*);(\d*)H/,
  CURSOR_HOME: /\x1b\[H/,

  // 擦除
  ERASE_DISPLAY: /\x1b\[(\d*)J/,
  ERASE_LINE: /\x1b\[(\d*)K/,

  // 滚动
  SCROLL_UP: /\x1b\[(\d*)S/,
  SCROLL_DOWN: /\x1b\[(\d*)T/,

  // 模式设置
  SET_MODE: /\x1b\[=(\d*)h/,
  RESET_MODE: /\x1b\[=(\d*)l/,

  // 应用模式
  APPLICATION_KEYPAD: /\x1b=/,
  NORMAL_KEYPAD: /\x1b>/,

  // 私有模式
  PRIVATE_MODE_SET: /\x1b\[\?(\d*)h/,
  PRIVATE_MODE_RESET: /\x1b\[\?(\d*)l/,

  // 综合匹配
  ANY: /\x1b\[[0-9;]*[a-zA-Z]/,
} as const;

/**
 * 应用模式指示器
 * 这些序列表示终端进入了应用模式（通常是交互式程序）
 */
const APPLICATION_MODE_INDICATORS = [
  /\x1b\[\?1h/,     // 应用光标键模式
  /\x1b\=/,         // 应用键盘模式
  /\x1b\[\?47h/,    // 备用屏幕缓冲区
  /\x1b\[\?1049h/,  // 备用屏幕缓冲区（现代）
  /\x1b\[\?25l/,    // 隐藏光标
  /\x1b\[\?7l/,     // 禁用自动换行
] as const;

/**
 * 输入状态机类
 */
export class InputStateMachine extends EventEmitter {
  private context: InputContext;
  private escapeSequenceBuffer: string = '';
  private isProcessingEscape: boolean = false;

  constructor() {
    super();
    this.context = this.createInitialContext();
  }

  /**
   * 创建初始上下文
   */
  private createInitialContext(): InputContext {
    return {
      state: InputState.NORMAL,
      mode: TerminalMode.NORMAL,
      buffer: '',
      cursorPosition: 0,
      isAtLineStart: true,
      hasUnfinishedCommand: false,
      lastKeystrokeTime: Date.now(),
      hasAnsiSequence: false,
    };
  }

  /**
   * 获取当前状态
   */
  getState(): InputState {
    return this.context.state;
  }

  /**
   * 获取当前上下文
   */
  getContext(): InputContext {
    return { ...this.context };
  }

  /**
   * 处理终端输出数据
   * 用于检测终端模式变化（应用模式 vs 普通模式）
   */
  processOutput(data: string): void {
    // 检测应用模式指示器
    for (const pattern of APPLICATION_MODE_INDICATORS) {
      if (pattern.test(data)) {
        this.setMode(TerminalMode.APPLICATION);
        this.setState(InputState.INTERACTIVE);
        return;
      }
    }

    // 检测回到普通模式
    if (/\x1b\[\?1l/.test(data) || /\x1b>/.test(data)) {
      this.setMode(TerminalMode.NORMAL);
      this.setState(InputState.NORMAL);
    }
  }

  /**
   * 处理用户输入
   */
  processInput(data: string): InputState {
    this.context.lastKeystrokeTime = Date.now();

    // 处理转义序列
    if (this.isProcessingEscape) {
      this.escapeSequenceBuffer += data;
      if (this.isEscapeSequenceComplete(this.escapeSequenceBuffer)) {
        this.processEscapeSequence(this.escapeSequenceBuffer);
        this.escapeSequenceBuffer = '';
        this.isProcessingEscape = false;
      }
      return this.context.state;
    }

    // 检测转义序列开始
    if (data === '\x1b') {
      this.isProcessingEscape = true;
      this.escapeSequenceBuffer = data;
      this.context.hasAnsiSequence = true;
      return this.context.state;
    }

    // 如果是交互式程序态，不处理输入
    if (this.context.state === InputState.INTERACTIVE) {
      return this.context.state;
    }

    // 处理普通输入
    this.processNormalInput(data);

    return this.context.state;
  }

  /**
   * 处理普通输入
   */
  private processNormalInput(data: string): void {
    switch (data) {
      case '\r': // 回车
      case '\n': // 换行
        this.handleSubmit();
        break;

      case '\x03': // Ctrl+C
        this.handleCtrlC();
        break;

      case '\x04': // Ctrl+D
        this.handleCtrlD();
        break;

      case '\x7f': // Backspace
      case '\b':   // 退格
        this.handleBackspace();
        break;

      case '\t': // Tab
        this.handleTab();
        break;

      default:
        // 普通字符
        if (data >= ' ') {
          this.handleCharacter(data);
        }
        break;
    }
  }

  /**
   * 处理回车提交
   */
  private handleSubmit(): void {
    this.context.buffer = '';
    this.context.cursorPosition = 0;
    this.context.isAtLineStart = true;
    this.context.hasUnfinishedCommand = false;

    if (this.context.state === InputState.COMPLETION) {
      this.setState(InputState.NORMAL);
    }
  }

  /**
   * 处理 Ctrl+C
   */
  private handleCtrlC(): void {
    this.context.buffer = '';
    this.context.cursorPosition = 0;
    this.context.isAtLineStart = true;
    this.context.hasUnfinishedCommand = false;

    if (this.context.state === InputState.COMPLETION) {
      this.setState(InputState.NORMAL);
    }
  }

  /**
   * 处理 Ctrl+D
   */
  private handleCtrlD(): void {
    // Ctrl+D 在行首通常是 EOF
    if (this.context.isAtLineStart) {
      // 可能是退出 Shell
    }
  }

  /**
   * 处理退格
   */
  private handleBackspace(): void {
    if (this.context.cursorPosition > 0) {
      this.context.buffer =
        this.context.buffer.slice(0, this.context.cursorPosition - 1) +
        this.context.buffer.slice(this.context.cursorPosition);
      this.context.cursorPosition--;
    }
    this.context.isAtLineStart = this.context.cursorPosition === 0;
  }

  /**
   * 处理 Tab
   */
  private handleTab(): void {
    if (this.context.state === InputState.NORMAL) {
      // 触发补全
      this.setState(InputState.COMPLETION);
      this.emit('completion:trigger', {
        buffer: this.context.buffer,
        cursorPosition: this.context.cursorPosition,
      });
    } else if (this.context.state === InputState.COMPLETION) {
      // 接受补全
      this.emit('completion:accept');
    }
  }

  /**
   * 处理普通字符
   */
  private handleCharacter(char: string): void {
    this.context.buffer =
      this.context.buffer.slice(0, this.context.cursorPosition) +
      char +
      this.context.buffer.slice(this.context.cursorPosition);
    this.context.cursorPosition++;
    this.context.isAtLineStart = false;

    // 如果在补全态，触发补全更新
    if (this.context.state === InputState.COMPLETION) {
      this.emit('completion:update', {
        buffer: this.context.buffer,
        cursorPosition: this.context.cursorPosition,
      });
    }
  }

  /**
   * 处理转义序列
   */
  private processEscapeSequence(sequence: string): void {
    // 光标移动
    if (ANSI_PATTERNS.CURSOR_BACK.test(sequence)) {
      const match = sequence.match(ANSI_PATTERNS.CURSOR_BACK);
      const count = parseInt(match?.[1] || '1');
      this.context.cursorPosition = Math.max(0, this.context.cursorPosition - count);
    } else if (ANSI_PATTERNS.CURSOR_FORWARD.test(sequence)) {
      const match = sequence.match(ANSI_PATTERNS.CURSOR_FORWARD);
      const count = parseInt(match?.[1] || '1');
      this.context.cursorPosition = Math.min(
        this.context.buffer.length,
        this.context.cursorPosition + count,
      );
    }
  }

  /**
   * 检查转义序列是否完整
   */
  private isEscapeSequenceComplete(sequence: string): boolean {
    // 基本检查：转义序列通常以字母结尾
    if (sequence.length < 2) return false;

    const lastChar = sequence[sequence.length - 1];
    if (/[a-zA-Z~]/.test(lastChar)) return true;

    // 超时检查：如果序列太长，认为已结束
    if (sequence.length > 20) return true;

    return false;
  }

  /**
   * 设置状态
   */
  private setState(state: InputState): void {
    const previousState = this.context.state;
    if (previousState !== state) {
      this.context.state = state;
      this.emit('stateChange', { from: previousState, to: state });
    }
  }

  /**
   * 设置终端模式
   */
  private setMode(mode: TerminalMode): void {
    const previousMode = this.context.mode;
    if (previousMode !== mode) {
      this.context.mode = mode;
      this.emit('modeChange', { from: previousMode, to: mode });
    }
  }

  /**
   * 强制设置状态
   * 用于外部干预（如补全面板关闭）
   */
  forceState(state: InputState): void {
    this.setState(state);
  }

  /**
   * 重置状态机
   */
  reset(): void {
    this.context = this.createInitialContext();
    this.escapeSequenceBuffer = '';
    this.isProcessingEscape = false;
  }

  /**
   * 更新缓冲区
   * 用于从外部同步缓冲区状态（如通过 Shell Hook）
   */
  updateBuffer(buffer: string, cursorPosition?: number): void {
    this.context.buffer = buffer;
    if (cursorPosition !== undefined) {
      this.context.cursorPosition = cursorPosition;
    }
    this.context.isAtLineStart = this.context.cursorPosition === 0;
  }
}
