# Terminal

Terminal 是一个基于 Electron、Vue 3 和 xterm.js 的桌面终端原型。当前版本重点验证真实 PTY 终端、多标签、上下文补全、历史搜索、插件加载和本地配置能力。

> 项目仍处于早期开发阶段。文档按当前代码可用能力编写，设计方案和需求文档中的部分功能仍是后续规划。

## 当前能力

- 真实 Shell 会话：通过 `node-pty` 启动系统 shell，并由 xterm.js 渲染终端。
- 多标签：支持新建、切换、关闭多个终端会话。
- 智能补全：支持命令、路径、Git、npm/yarn/pnpm scripts、Make target、Docker 子命令补全。
- 历史搜索：本地 SQLite 记录命令，`Ctrl+R` 打开搜索面板。
- Shell Hook：可安装初始化脚本，同步当前目录、命令开始/结束、退出码和耗时。
- 插件系统：启动时扫描插件目录，加载插件命令和补全 Provider，并带权限确认。
- 配置管理：配置保存在 `~/.terminal/config.json`，支持默认主题、字体、快捷键等配置项。
- URL Scheme：注册 `terminal://` 协议并把解析后的 URL 发送给渲染进程。

## 技术栈

| 模块 | 技术 |
| --- | --- |
| 桌面壳 | Electron 28 |
| UI | Vue 3, Pinia |
| 终端 | xterm.js, node-pty |
| 主进程 | TypeScript, Zod |
| 存储 | better-sqlite3, JSON 配置 |
| 构建 | Vite, electron-builder |
| 测试 | Vitest, Playwright |

## 快速开始

### 环境要求

- Node.js >= 18
- npm >= 9
- macOS/Linux/Windows 中可用的系统 shell

### 安装依赖

```bash
npm install
```

### 开发运行

开发模式需要两个终端窗口。

先启动 Vite：

```bash
npm run dev
```

另一个窗口启动 Electron：

```bash
npm run dev:electron
```

### 构建

```bash
npm run build
```

打包安装包：

```bash
npm run package
```

## 常用脚本

| 命令 | 说明 |
| --- | --- |
| `npm run build` | 构建主进程和渲染进程 |
| `npm run build:main` | 只编译 Electron 主进程 |
| `npm run build:renderer` | 只构建 Vue 渲染进程 |
| `npm run test:unit` | 运行单元测试 |
| `npm run test:e2e` | 运行 Playwright E2E |
| `npm run lint` | ESLint 检查 |
| `npm run typecheck` | Vue/TypeScript 类型检查 |

## 项目结构

```text
src/
├── main/
│   ├── core/
│   │   ├── completion/     # 命令解析、上下文检测、补全引擎
│   │   ├── config/         # JSON 配置管理
│   │   ├── history/        # SQLite 命令历史
│   │   ├── pty/            # PTY 会话封装和会话管理
│   │   ├── shell/          # Shell Hook 安装脚本
│   │   ├── performance.ts  # 性能指标
│   │   └── url-scheme.ts   # terminal:// 协议处理
│   ├── plugins/            # 插件加载、权限、插件 API、示例插件
│   ├── index.ts            # Electron 应用入口和 IPC
│   └── preload.ts          # 安全暴露给渲染进程的 API
├── renderer/
│   ├── components/         # 标题栏、标签栏、终端、补全和历史搜索 UI
│   ├── composables/        # 终端和补全组合逻辑
│   ├── stores/             # Pinia 终端会话状态
│   └── styles/             # 全局样式
└── shared/
    ├── constants/          # IPC、默认配置、历史/补全常量
    ├── types/              # 共享类型
    └── utils/              # 通用工具
```

## 本地数据

应用默认使用 `~/.terminal/` 保存本地数据：

| 路径 | 说明 |
| --- | --- |
| `~/.terminal/config.json` | 用户配置 |
| `~/.terminal/history.db` | 命令历史数据库 |
| `~/.terminal/shell/init.sh` | Shell Hook 初始化脚本 |
| `~/.terminal/plugins/` | 用户插件目录 |
| `~/.terminal/permission-grants.json` | 插件权限授权记录 |
| `~/.terminal/audit-log.json` | 插件权限审计日志 |

## 文档

- [用户使用手册](docs/用户使用手册.md)
- [插件开发指南](docs/插件开发指南.md)
- [文档索引](docs/README.md)
- [需求文档](docs/智能终端应用需求文档.md)
- [设计方案与实施计划](docs/智能终端应用设计方案与实施计划.md)
- [代码 Review 记录](docs/code-review.md)

## 已知限制

- `typecheck` 可能受当前 `vue-tsc` 与新版 TypeScript/Node 组合影响，需要依赖版本对齐后再作为稳定门禁。
- Shell Hook 需要用户主动安装或手动 source，对未安装 Hook 的会话只能使用启发式历史记录。
- 插件配置和存储 API 当前以内存实现为主，持久化能力仍需完善。
- URL Scheme 已在主进程注册和分发，渲染进程业务处理仍需继续补齐。

## License

MIT
