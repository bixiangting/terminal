/**
 * Playwright 全局设置
 */

import { FullConfig } from 'playwright/test';
import { execSync } from 'child_process';
import path from 'path';

async function globalSetup(config: FullConfig) {
  console.log('Building application for E2E tests...');

  // 构建主进程和渲染进程，确保 E2E 测到当前源码。
  try {
    execSync('npm run build', {
      cwd: path.resolve(__dirname, '../..'),
      stdio: 'inherit',
    });
  } catch (error) {
    console.error('Failed to build main process:', error);
    throw error;
  }

  console.log('Build completed. Starting E2E tests...');
}

export default globalSetup;
