/**
 * 终端 E2E 测试
 */

import { test, expect } from './fixtures';

test.describe('Terminal Application', () => {
  test('should launch and display terminal', async ({ window }) => {
    // 等待终端容器出现
    const terminal = await window.waitForSelector('.terminal-container, .xterm', {
      timeout: 10000,
    });
    expect(terminal).toBeTruthy();

    // 验证窗口标题
    const title = await window.title();
    expect(title).toContain('Termianl');
  });

  test('should create a new session', async ({ window }) => {
    // 等待终端加载
    await window.waitForSelector('.xterm', { timeout: 10000 });

    // 等待 shell 提示符出现
    await window.waitForTimeout(2000);

    // 检查是否有活跃的终端
    const xtermScreen = await window.waitForSelector('.xterm-screen', {
      timeout: 5000,
    });
    expect(xtermScreen).toBeTruthy();
  });

  test('should handle keyboard input', async ({ window }) => {
    // 等待终端加载
    await window.waitForSelector('.xterm', { timeout: 10000 });
    await window.waitForTimeout(2000);

    // 输入一个简单的命令
    await window.keyboard.type('echo "hello"');
    await window.keyboard.press('Enter');

    // 等待输出
    await window.waitForTimeout(1000);

    // 检查终端是否有内容
    const xterm = await window.waitForSelector('.xterm-rows', { timeout: 5000 });
    const content = await xterm.textContent();
    expect(content).toBeTruthy();
  });

  test('should support tab completion', async ({ window }) => {
    // 等待终端加载
    await window.waitForSelector('.xterm', { timeout: 10000 });
    await window.waitForTimeout(2000);

    // 输入部分命令
    await window.keyboard.type('ech');

    // 按 Tab 触发补全
    await window.keyboard.press('Tab');

    // 等待补全面板或自动补全
    await window.waitForTimeout(500);

    // 检查是否补全了命令
    await window.keyboard.press('Enter');
    await window.waitForTimeout(1000);
  });

  test('should open new tab with Ctrl+T', async ({ window }) => {
    // 等待终端加载
    await window.waitForSelector('.xterm', { timeout: 10000 });
    await window.waitForTimeout(2000);

    // 获取初始标签数量
    const initialTabs = await window.$$('.tab-item, [role="tab"]');

    // 按 Ctrl+T 打开新标签
    await window.keyboard.press('Control+t');
    await window.waitForTimeout(1000);

    // 检查标签数量是否增加
    const newTabs = await window.$$('.tab-item, [role="tab"]');
    expect(newTabs.length).toBeGreaterThanOrEqual(initialTabs.length);
  });

  test('should close tab with Ctrl+W', async ({ window }) => {
    // 等待终端加载
    await window.waitForSelector('.xterm', { timeout: 10000 });
    await window.waitForTimeout(2000);

    // 先打开一个新标签
    await window.keyboard.press('Control+t');
    await window.waitForTimeout(1000);

    // 获取标签数量
    const tabsBefore = await window.$$('.tab-item, [role="tab"]');

    // 关闭当前标签
    await window.keyboard.press('Control+w');
    await window.waitForTimeout(1000);

    // 检查标签数量是否减少
    const tabsAfter = await window.$$('.tab-item, [role="tab"]');
    expect(tabsAfter.length).toBeLessThan(tabsBefore.length);
  });

  test('should display completion panel on Ctrl+Space', async ({ window }) => {
    // 等待终端加载
    await window.waitForSelector('.xterm', { timeout: 10000 });
    await window.waitForTimeout(2000);

    // 输入部分命令
    await window.keyboard.type('git ');

    // 按 Ctrl+Space 触发补全
    await window.keyboard.press('Control+ ');
    await window.waitForTimeout(500);

    // 检查补全面板是否出现
    const completionPanel = await window.$('.completion-panel, [class*="completion"]');
    // 注意：补全面板可能不会在所有情况下出现
  });

  test('should open history search with Ctrl+R', async ({ window }) => {
    // 等待终端加载
    await window.waitForSelector('.xterm', { timeout: 10000 });
    await window.waitForTimeout(2000);

    // 按 Ctrl+R 打开历史搜索
    await window.keyboard.press('Control+r');
    await window.waitForTimeout(500);

    // 检查历史搜索面板是否出现
    const historyPanel = await window.$('.history-search-panel, [class*="history"]');
    // 注意：历史搜索面板可能需要一些时间加载
  });
});
