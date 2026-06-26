/**
 * 命令解析器单元测试
 */

import { describe, it, expect } from 'vitest';
import { CommandParser, TokenType } from '../../../../src/main/core/completion/command-parser';

describe('CommandParser', () => {
  const parser = new CommandParser();

  describe('parse', () => {
    it('should parse simple command', () => {
      const result = parser.parse('git status');
      expect(result.command).toBe('git');
      expect(result.subcommand).toBe('status');
      expect(result.args).toEqual([]);
    });

    it('should parse command with options', () => {
      const result = parser.parse('git commit -m "test message"');
      expect(result.command).toBe('git');
      expect(result.subcommand).toBe('commit');
      expect(result.options).toHaveLength(1);
      expect(result.options[0].name).toBe('-m');
      expect(result.options[0].value).toBe('test message');
    });

    it('should parse command with long options', () => {
      const result = parser.parse('npm install --save-dev');
      expect(result.command).toBe('npm');
      expect(result.subcommand).toBe('install');
      expect(result.options).toHaveLength(1);
      expect(result.options[0].name).toBe('--save-dev');
      expect(result.options[0].isLong).toBe(true);
    });

    it('should parse command with arguments', () => {
      const result = parser.parse('cat file1.txt file2.txt');
      expect(result.command).toBe('cat');
      expect(result.args).toEqual(['file1.txt', 'file2.txt']);
    });

    it('should parse command with pipe', () => {
      const result = parser.parse('ls -la | grep test');
      expect(result.command).toBe('ls');
      expect(result.options).toHaveLength(1);
      expect(result.options[0].name).toBe('-la');
    });

    it('should handle empty input', () => {
      const result = parser.parse('');
      expect(result.command).toBe('');
      expect(result.isComplete).toBe(false);
    });

    it('should handle cursor position', () => {
      const result = parser.parse('git che', 7);
      expect(result.currentToken).toBe('che');
      expect(result.currentTokenType).toBe(TokenType.SUBCOMMAND);
    });
  });

  describe('getCompletionStartPosition', () => {
    it('should return correct start position', () => {
      const position = parser.getCompletionStartPosition('git status', 4);
      expect(position).toBe(4);
    });

    it('should return correct start position for partial input', () => {
      const position = parser.getCompletionStartPosition('git che', 7);
      expect(position).toBe(4);
    });
  });

  describe('isAtCommand', () => {
    it('should detect command position', () => {
      expect(parser.isAtCommand('', 0)).toBe(true);
      expect(parser.isAtCommand('g', 1)).toBe(true);
    });

    it('should not detect command position after command', () => {
      expect(parser.isAtCommand('git ', 4)).toBe(false);
    });
  });

  describe('isAtSubcommand', () => {
    it('should detect subcommand position', () => {
      expect(parser.isAtSubcommand('git ', 4)).toBe(true);
      expect(parser.isAtSubcommand('git che', 7)).toBe(true);
    });

    it('should not detect subcommand position after subcommand', () => {
      expect(parser.isAtSubcommand('git status ', 11)).toBe(false);
    });
  });
});
