/**
 * E2E 测试固件
 */

import { test as base, expect } from 'playwright/test';
import { ElectronApplication, Page, _electron as electron } from 'playwright';
import path from 'path';

/**
 * 自定义测试固件
 */
type TestFixtures = {
  electronApp: ElectronApplication;
  window: Page;
};

/**
 * 扩展基础测试
 */
export const test = base.extend<TestFixtures>({
  electronApp: async ({}, use) => {
    // 启动 Electron 应用
    const app = await electron.launch({
      args: [path.join(__dirname, '../../dist/main/main/index.js')],
      env: {
        ...process.env,
        NODE_ENV: 'test',
      },
    });

    await use(app);

    // 测试结束后关闭应用
    await app.close();
  },

  window: async ({ electronApp }, use) => {
    // 等待第一个窗口打开
    const window = await electronApp.firstWindow();
    await window.waitForLoadState('domcontentloaded');
    await use(window);
  },
});

export { expect };
