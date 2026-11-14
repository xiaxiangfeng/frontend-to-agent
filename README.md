# 前端转 Agent：从 Vue 开发者到 Agent 工程师

面向前端开发者的中文 Agent 工程实战教程。使用 TypeScript、Vue 3 与 Fastify，边学习 Agent 核心能力，边完成一个可验证的 AI 技术研究助手。

> **持续更新中**。已完成工程基线、本地教程站和前六章。可以调用千问、保存多轮会话、生成评审计划、按问题选择资料，并接收流式回复。

## 适合谁

- 熟悉 JavaScript、TypeScript、Vue、组件、HTTP 请求和 `package.json` 的前端开发者。
- 想从“会调用大模型 API”走向“能交付 Agent 系统”的工程师。
- 希望理解原生 Agent Loop 后，再学习 LangGraph 等框架的读者。

## 你会学到什么

本项目按依赖关系覆盖：

```text
模型调用 → Prompt / Context → Tool Calling → MCP
        → RAG / Memory → Workflow / Agent Loop
        → Checkpoint / Human-in-the-loop
        → Trace / Evaluation / 安全 / 成本 / 部署
```

我们不会把 Agent 简化成聊天框。教程会持续补齐状态、停止条件、工具权限、失败恢复、人工审批、可观测性和评测。

## 当前进度

- [x] pnpm monorepo、TypeScript、ESLint、Vitest 工程基线
- [x] Vue 3 工作台与 Fastify 健康检查
- [x] 第 1 章：从前端应用走向 Agent 应用
- [x] VitePress 2 本地教程站
- [x] 第 2 章：用 TypeScript 调用千问 API
- [x] 第 3 章：保存会话，让 A 和 B 各自续聊
- [x] 第 4 章：设计可维护的 System Prompt
- [x] 第 5 章：组织、选择和压缩上下文
- [x] 第 6 章：管理上下文窗口、成本与模型错误
- [ ] Function Calling、工具治理与 MCP
- [ ] RAG、知识库与 Memory
- [ ] Workflow、Checkpoint 与 Human-in-the-loop
- [ ] Vue 研究助手产品与 LangGraph 重构
- [ ] Evaluation、安全、成本和部署

完整阶段安排见 [ROADMAP.md](./ROADMAP.md)。

## 技术栈

- Node.js 24、TypeScript 5.9、pnpm 11
- Vue 3、Vite 8
- Fastify
- Vitest、ESLint
- VitePress 2

具体版本见 [已验证版本](./docs/reference/versions.md)。

## 三分钟启动

安装依赖：

```text
pnpm install --frozen-lockfile
```

同时启动 Vue 与 Fastify：

```text
pnpm dev
```

- Vue：`http://localhost:5173`
- Fastify：`http://127.0.0.1:3000`
- 健康检查：`http://127.0.0.1:3000/health/live`

单独启动某个应用：

```text
pnpm dev:web
pnpm dev:api
```

启动教程站：

```text
pnpm docs:dev
```

访问 `http://127.0.0.1:5174`。更多说明见 [本地启动指南](./docs/how-to/run-project-locally.md)。

## 从哪里开始

1. 阅读 [第 1 章：从前端应用走向 Agent 应用](./docs/tutorials/01-from-frontend-to-agent.md)。
2. 使用 `chapter-02-start` 的 pnpm 11 工程基线创建练习分支，按第 1 章验证应用。
3. 使用 `pnpm chapter:check -- 01` 验收章节结构与项目门禁。
4. 继续阅读 [第 2 章](./docs/tutorials/02-call-qwen-with-typescript.md)，运行 `pnpm model:ask --compare` 观察历史消息如何进入下一次调用。
5. 跟着 [第 3 章](./docs/tutorials/03-persist-conversations.md) 启动会话 API，验证用户隔离和重启续聊。
6. 运行 `pnpm research:plan`，生成包含来源和完成条件的开源项目评审计划。 [第 4 章](./docs/tutorials/04-maintainable-system-prompt.md)
7. 运行 `pnpm research:context`，对照同一个评审问题的全量输入和按需输入。 [第 5 章](./docs/tutorials/05-build-context.md)
8. 运行 `pnpm research:answer`，观察逐段返回的回复和结束状态。 [第 6 章](./docs/tutorials/06-stream-model-replies.md)
9. 遇到概念问题时查阅 [原理解释](./docs/explanations/README.md) 和 [参考资料](./docs/reference/README.md)。

## 仓库结构

```text
apps/
  web/                 Vue 工作台
  api/                 Fastify HTTP 边界
packages/
  research-core/       Agent 领域模型与稳定接口
  model-runtime/       模型适配层
  tool-runtime/        工具与 MCP
  knowledge-base/      RAG 与知识库
  persistence/         状态、记忆与检查点
  agent-langgraph/     后期 LangGraph 适配
  evals/               离线评测与回归
docs/                  教程、指南、解释和参考资料
```

## API Key 与费用

前 6 章的默认练习无需 API Key，费用为 ¥0。第 2 章通过 `pnpm model:ask --live "你的问题"` 调用千问。第 3 章通过 `CHAT_MODEL_MODE=qwen` 开启会话 API 的在线模式。第 4 章通过 `pnpm research:plan --live` 生成在线计划。第 6 章通过 `pnpm research:answer --live` 查看流式回复。

- 不要提交 `.env`、API Key、访问令牌或私有文档。
- 默认测试使用 fixture，不应产生模型费用。
- 每个需要在线模型的章节都会说明环境变量、调用方式和估算成本。

## 参与贡献

提交前请阅读 [CONTRIBUTING.md](./CONTRIBUTING.md)，并运行：

```text
pnpm lint
pnpm typecheck
pnpm test
pnpm docs:check
pnpm docs:build
pnpm build
```

## 许可证

- 源代码和文档中的代码示例采用 [MIT License](./LICENSE)。
- 教程正文、解释文字、图表和其他非代码内容采用 [CC BY-NC-SA 4.0](./LICENSE-DOCS.md)，要求署名、禁止商业使用，并以相同方式共享演绎内容。

未经版权人另行书面授权，不得把教程内容包装为付费课程、付费专栏或商业出版物。
