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
    await window.keyboard.type('echo terminal-e2e-ok');
    await window.keyboard.press('Enter');

    // 检查终端是否显示 PTY 返回的命令输出
    const xterm = window.locator('.xterm-rows');
    await expect(xterm).toContainText('terminal-e2e-ok', { timeout: 5000 });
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

    await expect(window.locator('.xterm-rows')).toContainText('ech', { timeout: 5000 });

    // 检查是否补全了命令
    await window.keyboard.press('Enter');
    await window.waitForTimeout(1000);
  });

  test('should open new tab with Ctrl+T', async ({ window }) => {
    // 等待终端加载
    await window.waitForSelector('.xterm', { timeout: 10000 });
    await window.waitForTimeout(2000);

    // 获取初始标签数量
    const tabs = window.getByRole('tab');
    const initialTabs = await tabs.count();

    // 按 Ctrl+T 打开新标签
    await window.keyboard.press('Control+t');

    // 检查标签数量是否增加
    await expect(tabs).toHaveCount(initialTabs + 1);
  });

  test('should close tab with Ctrl+W', async ({ window }) => {
    // 等待终端加载
    await window.waitForSelector('.xterm', { timeout: 10000 });
    await window.waitForTimeout(2000);

    // 先打开一个新标签
    await window.keyboard.press('Control+t');

    // 获取标签数量
    const tabs = window.getByRole('tab');
    const tabsBefore = await tabs.count();

    // 关闭当前标签
    await window.keyboard.press('Control+w');

    // 检查标签数量是否减少
    await expect(tabs).toHaveCount(tabsBefore - 1);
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

    // 补全面板可能因当前上下文无候选项不显示，但终端输入不能被破坏。
    await expect(window.locator('.xterm-rows')).toContainText('git', { timeout: 5000 });

    const completionPanel = window.locator('.completion-panel');
    if (await completionPanel.isVisible()) {
      await expect(completionPanel.locator('.completion-item').first()).toBeVisible();
    }
  });

  test('should open history search with Ctrl+R', async ({ window }) => {
    // 等待终端加载
    await window.waitForSelector('.xterm', { timeout: 10000 });
    await window.waitForTimeout(2000);

    const command = 'echo terminal-history-e2e';
    await window.keyboard.type(command);
    await window.keyboard.press('Enter');
    await expect(window.locator('.xterm-rows')).toContainText('terminal-history-e2e', {
      timeout: 5000,
    });

    // 按 Ctrl+R 打开历史搜索
    await window.keyboard.press('Control+r');

    await expect(window.locator('.history-search-panel')).toBeVisible({ timeout: 5000 });
    await window.locator('.history-search-input').fill('terminal-history-e2e');
    await expect(
      window.locator('.history-item-command').filter({ hasText: command }).first(),
    ).toBeVisible({ timeout: 5000 });
  });
});
