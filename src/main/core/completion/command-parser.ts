/**
 * 命令解析器
 * 解析当前 command segment，为补全系统提供基础
 *
 * 注意：此解析器仅用于补全建议，不参与命令执行
 * 命令的实际语法解析由用户 Shell 负责
 */

/**
 * 解析后的命令
 */
export interface ParsedCommand {
  /** 原始输入 */
  raw: string;

  /** 主命令 */
  command: string;

  /** 子命令 */
  subcommand?: string;

  /** 参数列表 */
  args: string[];

  /** 选项列表 */
  options: ParsedOption[];

  /** 当前正在输入的 token */
  currentToken: string;

  /** 当前 token 的类型 */
  currentTokenType: TokenType;

  /** 光标位置 */
  cursorPosition: number;

  /** 命令是否完整 */
  isComplete: boolean;
}

/**
 * 解析后的选项
 */
export interface ParsedOption {
  /** 选项名 */
  name: string;

  /** 选项值 */
  value?: string;

  /** 是否为长选项 (--xxx) */
  isLong: boolean;
}

/**
 * Token 类型
 */
export enum TokenType {
  COMMAND = 'command',
  SUBCOMMAND = 'subcommand',
  ARGUMENT = 'argument',
  OPTION = 'option',
  OPTION_VALUE = 'option_value',
  PIPE = 'pipe',
  REDIRECT = 'redirect',
  SPACE = 'space',
  UNKNOWN = 'unknown',
}

/**
 * 词法 Token
 */
interface Token {
  type: TokenType;
  value: string;
  start: number;
  end: number;
}

/**
 * 命令解析器类
 */
export class CommandParser {
  /**
   * 解析命令行输入
   */
  parse(input: string, cursorPosition?: number): ParsedCommand {
    const pos = cursorPosition ?? input.length;
    const tokens = this.tokenize(input);
    const currentToken = this.getCurrentToken(tokens, pos);

    return {
      raw: input,
      command: this.extractCommand(tokens),
      subcommand: this.extractSubcommand(tokens),
      args: this.extractArgs(tokens),
      options: this.extractOptions(tokens),
      currentToken: currentToken.value,
      currentTokenType: currentToken.type,
      cursorPosition: pos,
      isComplete: this.isCommandComplete(tokens),
    };
  }

  /**
   * 词法分析
   */
  private tokenize(input: string): Token[] {
    const tokens: Token[] = [];
    let i = 0;

    while (i < input.length) {
      // 跳过空白
      if (/\s/.test(input[i])) {
        const start = i;
        while (i < input.length && /\s/.test(input[i])) i++;
        tokens.push({
          type: TokenType.SPACE,
          value: input.slice(start, i),
          start,
          end: i,
        });
        continue;
      }

      // 管道
      if (input[i] === '|') {
        tokens.push({
          type: TokenType.PIPE,
          value: '|',
          start: i,
          end: i + 1,
        });
        i++;
        continue;
      }

      // 重定向
      if (input[i] === '>' || input[i] === '<') {
        const start = i;
        if (input[i + 1] === '>') i++;
        tokens.push({
          type: TokenType.REDIRECT,
          value: input.slice(start, i + 1),
          start,
          end: i + 1,
        });
        i++;
        continue;
      }

      // 引号字符串
      if (input[i] === '"' || input[i] === "'") {
        const quote = input[i];
        const start = i;
        i++;
        while (i < input.length && input[i] !== quote) {
          if (input[i] === '\\') i++; // 跳过转义
          i++;
        }
        if (i < input.length) i++; // 跳过结束引号
        tokens.push({
          type: TokenType.ARGUMENT,
          value: input.slice(start + 1, i - 1),
          start,
          end: i,
        });
        continue;
      }

      // 普通 token
      const start = i;
      while (i < input.length && !/[\s|><"']/.test(input[i])) {
        if (input[i] === '\\') i++; // 跳过转义
        i++;
      }
      const value = input.slice(start, i);
      const type = this.classifyToken(value, tokens);
      tokens.push({ type, value, start, end: i });
    }

    return tokens;
  }

  /**
   * 分类 token 类型
   */
  private classifyToken(value: string, previousTokens: Token[]): TokenType {
    // 管道后的第一个 token 是命令
    const lastNonSpace = this.getLastNonSpaceToken(previousTokens);
    if (!lastNonSpace || lastNonSpace.type === TokenType.PIPE) {
      return TokenType.COMMAND;
    }

    // 长选项 (--xxx)
    if (value.startsWith('--')) {
      return TokenType.OPTION;
    }

    // 短选项 (-x)
    if (value.startsWith('-') && value.length > 1) {
      return TokenType.OPTION;
    }

    // 第一个非选项 token 是子命令
    if (lastNonSpace.type === TokenType.COMMAND) {
      return TokenType.SUBCOMMAND;
    }

    // 前一个 token 是选项，当前 token 可能是选项值
    if (lastNonSpace.type === TokenType.OPTION) {
      return TokenType.OPTION_VALUE;
    }

    // 其他情况是参数
    return TokenType.ARGUMENT;
  }

  /**
   * 获取最后一个非空白 token
   */
  private getLastNonSpaceToken(tokens: Token[]): Token | undefined {
    for (let i = tokens.length - 1; i >= 0; i--) {
      if (tokens[i].type !== TokenType.SPACE) {
        return tokens[i];
      }
    }
    return undefined;
  }

  /**
   * 获取当前光标所在的 token
   */
  private getCurrentToken(tokens: Token[], position: number): Token {
    for (const token of tokens) {
      if (token.start <= position && position <= token.end) {
        return token;
      }
    }

    // 如果在最后，返回最后一个 token 或空
    if (tokens.length > 0) {
      const lastToken = tokens[tokens.length - 1];
      if (position > lastToken.end) {
        return {
          type: TokenType.SPACE,
          value: '',
          start: position,
          end: position,
        };
      }
    }

    return {
      type: TokenType.UNKNOWN,
      value: '',
      start: position,
      end: position,
    };
  }

  /**
   * 提取主命令
   */
  private extractCommand(tokens: Token[]): string {
    for (const token of tokens) {
      if (token.type === TokenType.COMMAND) {
        return token.value;
      }
    }
    return '';
  }

  /**
   * 提取子命令
   */
  private extractSubcommand(tokens: Token[]): string | undefined {
    for (const token of tokens) {
      if (token.type === TokenType.SUBCOMMAND) {
        return token.value;
      }
    }
    return undefined;
  }

  /**
   * 提取参数
   */
  private extractArgs(tokens: Token[]): string[] {
    return tokens
      .filter((t) => t.type === TokenType.ARGUMENT || t.type === TokenType.OPTION_VALUE)
      .map((t) => t.value);
  }

  /**
   * 提取选项
   */
  private extractOptions(tokens: Token[]): ParsedOption[] {
    const options: ParsedOption[] = [];

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (token.type === TokenType.OPTION) {
        const option: ParsedOption = {
          name: token.value,
          isLong: token.value.startsWith('--'),
        };

        // 检查下一个 token 是否是选项值
        const nextToken = tokens[i + 1];
        if (nextToken && nextToken.type === TokenType.OPTION_VALUE) {
          option.value = nextToken.value;
          i++; // 跳过值
        }

        options.push(option);
      }
    }

    return options;
  }

  /**
   * 判断命令是否完整
   */
  private isCommandComplete(tokens: Token[]): boolean {
    if (tokens.length === 0) return false;

    // 检查是否有未闭合的引号
    let inQuote = false;
    let quoteChar = '';

    for (const token of tokens) {
      if (token.type === TokenType.ARGUMENT) {
        const value = token.value;
        for (const char of value) {
          if (!inQuote && (char === '"' || char === "'")) {
            inQuote = true;
            quoteChar = char;
          } else if (inQuote && char === quoteChar) {
            inQuote = false;
          }
        }
      }
    }

    if (inQuote) return false;

    // 检查最后一个 token 是否是空格
    const lastToken = tokens[tokens.length - 1];
    return lastToken.type === TokenType.SPACE;
  }

  /**
   * 获取当前 token 的补全起始位置
   */
  getCompletionStartPosition(input: string, cursorPosition: number): number {
    const tokens = this.tokenize(input);
    const currentToken = this.getCurrentToken(tokens, cursorPosition);
    return currentToken.start;
  }

  /**
   * 判断是否在选项值位置
   */
  isAtOptionValue(input: string, cursorPosition: number): boolean {
    const parsed = this.parse(input, cursorPosition);
    return parsed.currentTokenType === TokenType.OPTION_VALUE;
  }

  /**
   * 判断是否在命令位置
   */
  isAtCommand(input: string, cursorPosition: number): boolean {
    const parsed = this.parse(input, cursorPosition);
    return parsed.currentTokenType === TokenType.COMMAND;
  }

  /**
   * 判断是否在子命令位置
   */
  isAtSubcommand(input: string, cursorPosition: number): boolean {
    const parsed = this.parse(input, cursorPosition);
    return parsed.currentTokenType === TokenType.SUBCOMMAND;
  }
}
