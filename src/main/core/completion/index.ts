/**
 * 补全模块导出
 */

export { CompletionEngine } from './completion-engine';
export type { CompletionItem, CompletionResult, CompletionProvider } from './completion-engine';
export { CompletionKind } from './completion-engine';

export { CommandParser } from './command-parser';
export type { ParsedCommand, ParsedOption } from './command-parser';
export { TokenType } from './command-parser';

export { ContextDetector } from './context-detector';
export type { CompletionContext, ProjectInfo, GitStatus } from './context-detector';
export { ProjectType } from './context-detector';
