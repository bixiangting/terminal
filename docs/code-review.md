# Code Review: 智能终端应用

**审查日期**: 2026-06-26
**分支**: master (commit 257c31c)

---

## 架构总览

项目结构清晰，分为 `main`（Electron 主进程）、`renderer`（Vue 3 渲染进程）、`shared`（共享模块）三层。核心模块包括 PTY 会话管理、补全引擎、历史记录、插件系统、Shell Hook 等。整体设计思路合理，但存在若干需要修复的问题。

---

## P0 - 必须修复的 Bug

### 1. `history-manager.ts:154` — 函数签名错误，运行时必崩

```typescript
// 错误
query(options: HistoryQueryOptions = HistoryQueryOptions): HistoryEntry[] {

// 修复
query(options: HistoryQueryOptions = {}): HistoryEntry[] {
```

默认值是类型名 `HistoryQueryOptions`（一个 undefined 的 class），应该是 `{}`。

### 2. `completion-engine.ts:484` — 缺少 `dirname` 导入，路径补全必崩

```typescript
const parentDir = dirname(dir); // dirname 未从 'path' 导入
```

文件顶部只导入了 `readdirSync, statSync`，没有导入 `dirname`。虽然文件末尾 674 行有一个自定义 `dirname` 函数，但它不处理 Windows 路径。建议直接从 `path` 模块导入。

### 3. `history-manager.ts:182-185` — `orderBy` 参数无效

```typescript
if (orderBy === 'recent') {
  sql += ' ORDER BY created_at DESC';
} else {
  sql += ' ORDER BY created_at DESC'; // 两个分支完全一样
}
```

`'frequent'` 分支应该按使用频率排序（JOIN `command_stats` 表），当前逻辑使得该参数形同虚设。

### 4. `shell-hook.ts:42-43` — 环境变量名拼写错误

```bash
export TERMianl_VERSION="0.1.0"
export TERMianl_SESSION_ID=...
```

应该是 `TERMINAL_VERSION`、`TERMINAL_SESSION_ID`。后面 93 行引用的 `TERMIANL_VERSION` 也拼错了（大小写不一致），会导致 `terminal version` 命令输出空值。

---

## P1 - 安全问题

### 5. `main/index.ts:48` — 不必要地禁用了沙箱

```typescript
sandbox: false, // 需要 node-pty
```

`node-pty` 运行在主进程，渲染进程通过 IPC 通信，不需要禁用沙箱。应改为 `sandbox: true`。

### 6. `permission-manager.ts:233` — 权限请求永远通过

```typescript
// TODO: 显示权限请求对话框
const granted = true; // 所有插件权限自动授予
```

这意味着任何插件都可以获得 `filesystem.write`、`shell`、`network` 等敏感权限，权限系统形同虚设。应至少在加载插件时弹出 Electron `dialog.showMessageBox` 确认。

### 7. IPC 通道未做输入校验

`registerIpcHandlers` 中的 `ipcMain.handle` 没有验证 `sessionId`、`data` 等参数的类型和合法性。恶意渲染进程可以传入任意值。建议用 zod（已在依赖中）做 schema 校验。

---

## P2 - 代码质量问题

### 8. 重复的类型定义

`PluginManifest`、`CompletionItem`、`PluginPermission` 等类型在 `src/shared/types/index.ts` 和 `src/main/plugins/types.ts` 中各定义了一份，字段不完全一致。应统一到一处。

### 9. `plugin-manager.ts:77` — require 与 import 混用

```typescript
const { mkdirSync } = require('fs'); // 文件顶部已用 import 引入 fs
```

应直接使用顶部已导入的 `existsSync`，补充导入 `mkdirSync`。

### 10. `shared/utils/index.ts` — 自实现 path 工具函数

`basename`、`dirname`、`joinPath` 等函数自行实现，不支持 Windows 反斜杠路径。应直接使用 Node.js `path` 模块，或在标注仅支持 POSIX 的情况下加注释说明。

### 11. `generateId()` 碰撞风险

```typescript
export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2);
}
```

高频调用时 `Date.now()` 相同导致碰撞。项目已依赖 `nanoid`，应直接使用。

### 12. 主进程初始化散落为 8 个模块级单例

`main/index.ts` 中 `mainWindow`、`sessionManager`、`configManager` 等 8 个变量用 `let ... null` 管理，生命周期不清晰。建议封装为一个 `Application` 类统一管理初始化和销毁。

### 13. `context-detector.ts:371` — `execCommand` 同步阻塞主进程

`execSync` 在主进程中同步执行 `git` 命令，超时 5 秒。当补全请求频繁时会阻塞事件循环。应改用 `exec` + Promise，或限制调用频率。

---

## P3 - 小问题

- `package.json:5` — `"author": "Termianl Team"` 拼写错误，应为 `Terminal Team`
- `vite.config.ts`、`tsconfig.json` 等配置文件未 review，建议后续补充 `electron-vite` 的正确配置
- 测试文件存在但覆盖面较薄，建议补充补全引擎、命令解析器、历史管理器的单元测试

---

## 汇总

| 级别 | 数量 | 关键项 |
|------|------|--------|
| P0 Bug | 4 | history query 签名错误、dirname 缺失导入、orderBy 无效、env 拼写错误 |
| P1 安全 | 3 | 沙箱禁用、权限自动授予、IPC 无校验 |
| P2 质量 | 6 | 类型重复、require/import 混用、自实现 path、ID 碰撞等 |
| P3 小问题 | 3 | 拼写错误、配置、测试覆盖 |

**建议优先级**: 先修复 P0 的 4 个 bug（都是运行时必现问题），然后处理 P1 的安全项。
