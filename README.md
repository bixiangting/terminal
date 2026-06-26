# Terminal - 智能命令行终端

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue.svg)](https://www.typescriptlang.org/)
[![Electron](https://img.shields.io/badge/Electron-28-brightgreen.svg)](https://www.electronjs.org/)
[![Vue](https://img.shields.io/badge/Vue-3.4-brightgreen.svg)](https://vuejs.org/)

**Terminal** 是一个智能命令行终端应用，旨在为开发者提供更高效、更智能的终端体验。

## 核心特性

- **完整终端能力**：基于 PTY 的真实 Shell 代理，完全兼容 bash/zsh/fish
- **智能命令补全**：实时命令提示、Tab 补全、上下文感知
- **历史命令搜索**：智能历史记录，支持模糊搜索和快捷访问
- **插件系统**：可扩展的插件架构，支持自定义补全规则
- **跨平台支持**：支持 macOS、Windows、Linux

## 技术栈

| 层级 | 技术 |
|------|------|
| 主语言 | TypeScript |
| 桌面框架 | Electron |
| 前端框架 | Vue 3 |
| 构建工具 | Vite |
| 终端渲染 | xterm.js |
| PTY | node-pty |
| 状态管理 | Pinia |
| 数据库 | SQLite |

## 项目结构

```
terminal/
├── .github/                    # GitHub 配置
├── build/                      # 构建资源
├── docs/                       # 项目文档
├── resources/                  # 应用资源
├── src/
│   ├── main/                   # Electron 主进程
│   │   ├── core/               # 核心模块
│   │   │   ├── completion/     # 补全引擎
│   │   │   │   ├── command-parser.ts    # 命令解析器
│   │   │   │   ├── completion-engine.ts # 补全引擎核心
│   │   │   │   ├── context-detector.ts  # 上下文检测器
│   │   │   │   └── index.ts             # 模块导出
│   │   │   ├── config/         # 配置管理
│   │   │   │   └── config-manager.ts
│   │   │   ├── input/          # 输入处理
│   │   │   │   └── input-state-machine.ts # 输入状态机
│   │   │   ├── pty/            # PTY 会话管理
│   │   │   │   ├── pty-session.ts       # PTY 会话封装
│   │   │   │   └── session-manager.ts   # 会话管理器
│   │   │   └── shell/          # Shell 相关
│   │   │       └── shell-hook.ts        # Shell Hook 注入
│   │   ├── plugins/            # 插件系统
│   │   ├── utils/              # 工具函数
│   │   │   └── logger.ts               # 日志工具
│   │   ├── index.ts            # 主进程入口
│   │   └── preload.ts          # Preload 脚本
│   ├── renderer/               # 渲染进程 (Vue 3)
│   │   ├── components/         # Vue 组件
│   │   │   ├── terminal/       # 终端组件
│   │   │   │   └── TerminalView.vue     # xterm.js 终端视图
│   │   │   ├── completion/     # 补全面板
│   │   │   │   └── CompletionPanel.vue  # 补全建议面板
│   │   │   ├── tabs/           # 标签页
│   │   │   └── settings/       # 设置
│   │   ├── composables/        # 组合式函数
│   │   │   ├── useCompletion.ts         # 补全逻辑
│   │   │   └── useTerminal.ts           # 终端逻辑
│   │   ├── stores/             # Pinia 状态
│   │   │   └── terminal.ts              # 终端状态管理
│   │   ├── styles/             # 样式文件
│   │   │   └── global.css               # 全局样式
│   │   ├── assets/             # 静态资源
│   │   ├── App.vue             # 根组件
│   │   ├── env.d.ts            # 类型声明
│   │   ├── index.html          # HTML 入口
│   │   └── main.ts             # 渲染进程入口
│   └── shared/                 # 共享模块
│       ├── types/              # 类型定义
│       │   └── index.ts                 # 共享类型
│       ├── constants/          # 常量定义
│       │   └── index.ts                 # 共享常量
│       └── utils/              # 工具函数
│           └── index.ts                 # 共享工具
├── tests/                      # 测试文件
│   ├── unit/                   # 单元测试
│   │   ├── shared/                     # 共享模块测试
│   │   │   └── utils.test.ts
│   │   └── main/                       # 主进程测试
│   │       └── completion/
│   │           └── command-parser.test.ts
│   ├── integration/            # 集成测试
│   └── e2e/                    # E2E 测试
├── .editorconfig               # 编辑器配置
├── .eslintrc.cjs               # ESLint 配置
├── .gitignore                  # Git 忽略规则
├── .prettierrc.json            # Prettier 配置
├── electron-builder.config.ts  # Electron Builder 配置
├── package.json                # 包配置
├── tsconfig.json               # TypeScript 配置
├── tsconfig.main.json          # 主进程 TS 配置
├── tsconfig.node.json          # Node TS 配置
├── vite.config.ts              # Vite 配置
└── vitest.config.ts            # Vitest 配置
```

## 快速开始

### 环境要求

- Node.js >= 18.0.0
- npm >= 9.0.0

### 安装依赖

```bash
npm install
```

### 开发模式

```bash
# 启动 Vite 开发服务器
npm run dev

# 启动 Electron（需要先启动 Vite）
npm run dev:electron
```

### 构建

```bash
# 构建主进程和渲染进程
npm run build

# 打包为可执行文件
npm run package
```

### 测试

```bash
# 运行单元测试
npm run test:unit

# 运行 E2E 测试
npm run test:e2e

# 生成测试覆盖率报告
npm run test:coverage
```

### 代码规范

```bash
# 检查代码规范
npm run lint

# 自动修复
npm run lint:fix

# 格式化代码
npm run format

# 类型检查
npm run typecheck
```

## 开发计划

### M0: 技术 PoC（2周）
- [x] 项目工程结构搭建
- [x] Electron + Vue 3 + TypeScript 集成
- [x] PTY 会话管理
- [x] xterm.js 终端渲染
- [x] 输入状态机实现
- [x] 命令解析器实现
- [x] 上下文检测器实现
- [x] 补全引擎核心实现
- [x] 补全面板 UI 组件
- [ ] 交互式程序验证（vim、less、top）
- [ ] 控制序列测试（Ctrl+C、Ctrl+D、Ctrl+Z）
- [ ] 中文输入法测试

### M1: 终端基础（4周）
- [x] 多标签页支持
- [x] 主题和字体配置（基础）
- [x] Shell Hook 集成
- [x] 配置管理系统
- [ ] 完整的主题系统
- [ ] 键位绑定配置

### M2: 补全系统（3周）
- [x] 命令补全引擎
- [x] 路径补全
- [x] Git/Docker/npm 补全规则
- [x] 补全面板 UI
- [ ] 补全缓存优化
- [ ] 自定义补全规则

### M3: 智能联想（3周）
- [ ] SQLite 历史记录
- [ ] 智能排序算法
- [ ] 上下文感知
- [ ] Ctrl+R 历史搜索

### M4: 插件系统（3周）
- [ ] 插件架构
- [ ] 插件 API
- [ ] 权限管理
- [ ] 示例插件

### M5: 集成发布（2周）
- [ ] macOS 打包
- [ ] 自动更新
- [ ] Finder 集成
- [ ] URL Scheme

### M6: 稳定化（2周）
- [ ] E2E 测试
- [ ] 性能优化
- [ ] 兼容性测试
- [ ] 文档完善

## 贡献指南

欢迎贡献代码、报告问题或提出建议！

1. Fork 本仓库
2. 创建特性分支 (`git checkout -b feature/amazing-feature`)
3. 提交更改 (`git commit -m 'Add amazing feature'`)
4. 推送到分支 (`git push origin feature/amazing-feature`)
5. 创建 Pull Request

## 许可证

本项目采用 MIT 许可证 - 详见 [LICENSE](LICENSE) 文件

## 联系方式

- 项目主页：[GitHub](https://github.com/terminal/terminal)
- 问题反馈：[Issues](https://github.com/terminal/terminal/issues)
