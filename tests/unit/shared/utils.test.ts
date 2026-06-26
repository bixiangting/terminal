/**
 * 共享工具函数单元测试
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
  basename,
  dirname,
  isAbsolute,
  joinPath,
  expandHome,
  formatFileSize,
  formatDuration,
  safeJsonParse,
} from '../../../src/shared/utils';

describe('generateId', () => {
  it('should generate a unique id', () => {
    const id1 = generateId();
    const id2 = generateId();
    expect(id1).not.toBe(id2);
  });

  it('should return a string', () => {
    const id = generateId();
    expect(typeof id).toBe('string');
    expect(id.length).toBeGreaterThan(0);
  });
});

describe('debounce', () => {
  it('should delay function execution', async () => {
    let count = 0;
    const fn = debounce(() => count++, 100);

    fn();
    fn();
    fn();

    expect(count).toBe(0);

    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(count).toBe(1);
  });
});

describe('throttle', () => {
  it('should limit function execution', async () => {
    let count = 0;
    const fn = throttle(() => count++, 100);

    fn();
    fn();
    fn();

    expect(count).toBe(1);

    await new Promise((resolve) => setTimeout(resolve, 150));
    fn();
    expect(count).toBe(2);
  });
});

describe('deepClone', () => {
  it('should clone primitive values', () => {
    expect(deepClone(42)).toBe(42);
    expect(deepClone('hello')).toBe('hello');
    expect(deepClone(null)).toBe(null);
  });

  it('should clone objects', () => {
    const obj = { a: 1, b: { c: 2 } };
    const cloned = deepClone(obj);
    expect(cloned).toEqual(obj);
    expect(cloned).not.toBe(obj);
    expect(cloned.b).not.toBe(obj.b);
  });

  it('should clone arrays', () => {
    const arr = [1, [2, 3], { a: 4 }];
    const cloned = deepClone(arr);
    expect(cloned).toEqual(arr);
    expect(cloned).not.toBe(arr);
  });

  it('should clone dates', () => {
    const date = new Date();
    const cloned = deepClone(date);
    expect(cloned).toEqual(date);
    expect(cloned).not.toBe(date);
  });
});

describe('deepMerge', () => {
  it('should merge objects deeply', () => {
    const target = { a: 1, b: { c: 2, d: 3 } };
    const source = { b: { c: 4, e: 5 }, f: 6 };
    const result = deepMerge(target, source);

    expect(result).toEqual({
      a: 1,
      b: { c: 4, d: 3, e: 5 },
      f: 6,
    });
  });
});

describe('calculateSimilarity', () => {
  it('should return 1 for identical strings', () => {
    expect(calculateSimilarity('hello', 'hello')).toBe(1);
  });

  it('should return 0 for completely different strings', () => {
    expect(calculateSimilarity('abc', 'xyz')).toBe(0);
  });

  it('should calculate similarity correctly', () => {
    const similarity = calculateSimilarity('kitten', 'sitting');
    expect(similarity).toBeGreaterThan(0);
    expect(similarity).toBeLessThan(1);
  });
});

describe('fuzzyMatch', () => {
  it('should match prefix', () => {
    expect(fuzzyMatch('git', 'git status')).toBe(true);
  });

  it('should match subsequence', () => {
    expect(fuzzyMatch('gs', 'git status')).toBe(true);
  });

  it('should not match wrong order', () => {
    expect(fuzzyMatch('sg', 'git status')).toBe(false);
  });

  it('should be case insensitive', () => {
    expect(fuzzyMatch('GIT', 'git status')).toBe(true);
  });
});

describe('basename', () => {
  it('should extract filename', () => {
    expect(basename('/path/to/file.txt')).toBe('file.txt');
  });

  it('should handle trailing slash', () => {
    expect(basename('/path/to/dir/')).toBe('');
  });
});

describe('dirname', () => {
  it('should extract directory', () => {
    expect(dirname('/path/to/file.txt')).toBe('/path/to');
  });

  it('should handle root path', () => {
    expect(dirname('/file.txt')).toBe('');
  });
});

describe('isAbsolute', () => {
  it('should detect absolute paths', () => {
    expect(isAbsolute('/path/to/file')).toBe(true);
  });

  it('should detect relative paths', () => {
    expect(isAbsolute('./file')).toBe(false);
    expect(isAbsolute('file')).toBe(false);
  });
});

describe('joinPath', () => {
  it('should join paths', () => {
    expect(joinPath('/path', 'to', 'file')).toBe('/path/to/file');
  });

  it('should handle trailing slashes', () => {
    expect(joinPath('/path/', '/to/', '/file')).toBe('/path/to/file');
  });
});

describe('expandHome', () => {
  it('should expand tilde', () => {
    expect(expandHome('~/file', '/home/user')).toBe('/home/user/file');
  });

  it('should not expand non-tilde paths', () => {
    expect(expandHome('/path/file', '/home/user')).toBe('/path/file');
  });
});

describe('formatFileSize', () => {
  it('should format bytes', () => {
    expect(formatFileSize(100)).toBe('100.0 B');
  });

  it('should format kilobytes', () => {
    expect(formatFileSize(1024)).toBe('1.0 KB');
  });

  it('should format megabytes', () => {
    expect(formatFileSize(1024 * 1024)).toBe('1.0 MB');
  });
});

describe('formatDuration', () => {
  it('should format milliseconds', () => {
    expect(formatDuration(500)).toBe('500ms');
  });

  it('should format seconds', () => {
    expect(formatDuration(1500)).toBe('1.5s');
  });

  it('should format minutes', () => {
    expect(formatDuration(125000)).toBe('2m 5s');
  });
});

describe('safeJsonParse', () => {
  it('should parse valid JSON', () => {
    expect(safeJsonParse('{"a": 1}', {})).toEqual({ a: 1 });
  });

  it('should return fallback for invalid JSON', () => {
    expect(safeJsonParse('invalid', { default: true })).toEqual({ default: true });
  });
});
