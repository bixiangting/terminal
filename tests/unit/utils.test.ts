/**
 * 工具函数单元测试
 */

import { describe, it, expect } from 'vitest';
import {
  generateId,
  debounce,
  throttle,
  deepClone,
  deepMerge,
  calculateSimilarity,
  fuzzyMatch,
  formatFileSize,
  formatDuration,
} from '../../src/shared/utils';

describe('Utils', () => {
  describe('generateId', () => {
    it('should generate a unique ID', () => {
      const id1 = generateId();
      const id2 = generateId();
      expect(id1).not.toBe(id2);
      expect(typeof id1).toBe('string');
      expect(id1.length).toBeGreaterThan(0);
    });
  });

  describe('debounce', () => {
    it('should debounce function calls', async () => {
      let callCount = 0;
      const fn = () => {
        callCount++;
      };
      const debouncedFn = debounce(fn, 100);

      debouncedFn();
      debouncedFn();
      debouncedFn();

      expect(callCount).toBe(0);

      await new Promise((resolve) => setTimeout(resolve, 150));
      expect(callCount).toBe(1);
    });
  });

  describe('throttle', () => {
    it('should throttle function calls', () => {
      let callCount = 0;
      const fn = () => {
        callCount++;
      };
      const throttledFn = throttle(fn, 100);

      throttledFn();
      throttledFn();
      throttledFn();

      expect(callCount).toBe(1);
    });
  });

  describe('deepClone', () => {
    it('should deep clone objects', () => {
      const obj = {
        a: 1,
        b: {
          c: 2,
          d: [3, 4, { e: 5 }],
        },
      };

      const cloned = deepClone(obj);
      expect(cloned).toEqual(obj);
      expect(cloned).not.toBe(obj);
      expect(cloned.b).not.toBe(obj.b);
      expect(cloned.b.d).not.toBe(obj.b.d);
    });
  });

  describe('deepMerge', () => {
    it('should deep merge objects', () => {
      const target = {
        a: 1,
        b: {
          c: 2,
          d: 3,
        },
      };

      const source = {
        b: {
          d: 4,
          e: 5,
        },
        f: 6,
      };

      const result = deepMerge(target, source);
      expect(result).toEqual({
        a: 1,
        b: {
          c: 2,
          d: 4,
          e: 5,
        },
        f: 6,
      });
    });
  });

  describe('calculateSimilarity', () => {
    it('should calculate string similarity', () => {
      expect(calculateSimilarity('hello', 'hello')).toBe(1);
      expect(calculateSimilarity('hello', 'helo')).toBeGreaterThan(0.5);
      expect(calculateSimilarity('hello', 'world')).toBeLessThan(0.5);
    });
  });

  describe('fuzzyMatch', () => {
    it('should perform fuzzy matching', () => {
      expect(fuzzyMatch('git', 'git status')).toBe(true);
      expect(fuzzyMatch('gs', 'git status')).toBe(true);
      expect(fuzzyMatch('xyz', 'git status')).toBe(false);
    });
  });

  describe('formatFileSize', () => {
    it('should format file sizes', () => {
      expect(formatFileSize(0)).toBe('0 B');
      expect(formatFileSize(1024)).toBe('1 KB');
      expect(formatFileSize(1048576)).toBe('1 MB');
      expect(formatFileSize(1073741824)).toBe('1 GB');
    });
  });

  describe('formatDuration', () => {
    it('should format durations', () => {
      expect(formatDuration(0)).toBe('0s');
      expect(formatDuration(1000)).toBe('1s');
      expect(formatDuration(60000)).toBe('1m 0s');
      expect(formatDuration(3600000)).toBe('1h 0m 0s');
    });
  });
});
