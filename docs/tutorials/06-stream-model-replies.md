# 管理上下文窗口、成本与模型错误

## 本章目标

第 5 章为「项目 A 和 B 分别支持导入哪些文件？」组装了两条消息。本章把这两条消息交给流式适配器，让终端一段段显示回复。程序会检查回复有没有完整结束，并在发送前限制输入大小、为回复设定输出上限。

## 完成后的可见结果

在包含本章代码的分支运行 `pnpm research:answer`。默认是离线练习，使用第 5 章的两份示例 README 段落和固定的模拟响应，费用为 ¥0。程序会逐行打印下面三个事件。

```jsonl
{"type":"delta","text":"项目 A 支持 Markdown 和 PDF（a-readme / 文档导入）。"}
{"type":"delta","text":"项目 B 支持 Markdown 和纯文本（b-readme / 添加资料）。"}
{"type":"complete","finishReason":"stop","usage":{"inputTokens":420,"outputTokens":60,"totalTokens":480}}
```

这是同一次请求的回复。两条 `delta` 分别带来项目 A 和项目 B 的文字，前端可以把 `text` 依次追加到同一条回答。最后的 `complete` 表示回答已经收完，`usage` 记录本次输入和输出用量。这次的 420 和 60 都是模拟数字。

```sh
pnpm research:answer --scenario interrupted
```

这次只收到 A 的文字，连接就关闭了。程序输出 `interrupted`，调用方可以把已收到的文字标为未完成。

```jsonl
{"type":"delta","text":"项目 A 支持 Markdown 和 PDF（a-readme / 文档导入）。"}
{"type":"error","code":"interrupted","message":"连接已断开，未收到 [DONE]。"}
```

## 前置条件

- 使用 Node.js 24 和 pnpm 11。了解上一章如何把问题、资料和笔记放进 `messages`。 [第 5 章](./05-build-context.md)
- 默认练习使用本地模拟的流。在线练习复用第 2 章的百炼配置。 [第 2 章](./02-call-qwen-with-typescript.md)

## 起始代码检查点

从本章起点建立练习分支，先确认上一章能打印筛选后的消息。

```sh
git switch -c learn/chapter-06 chapter-06-start
pnpm install --frozen-lockfile
pnpm research:context --messages
pnpm test
```

取出流式适配的用例，看看第 5 章的模型客户端还缺什么。

```sh
git restore --source=chapter-06-end --worktree -- packages/model-runtime/test/qwen-stream.test.ts
pnpm exec vitest run packages/model-runtime/test/qwen-stream.test.ts
```

测试会报告 `createQwenModel(...).stream is not a function`。已有的 `complete` 要等整个回复返回，本章增加 `stream` 来逐段读取。

## 实现步骤

### 1. 按事件读取流式回复

调用百炼兼容 Chat 接口时，应用传入 `messages`，设置 `stream: true`，并用 `stream_options.include_usage` 请求用量。接口通过 SSE（Server-Sent Events）在同一个 HTTP 响应里陆续发送文字和状态。下表用离线数据模拟千问的原始响应。终端里的 `type: "delta"` 和 `type: "complete"` 都是 Node 程序根据这些数据发出的应用事件。 [百炼兼容 Chat 接口](https://help.aliyun.com/zh/model-studio/qwen-api-via-openai-chat-completions)

| 千问接口格式的原始数据（离线模拟） | Node 读到后怎么处理 |
| --- | --- |
| 第一条的 `choices[0].delta.content` 是「项目 A 支持 Markdown 和 PDF（a-readme / 文档导入）。」 | 发出 `type: "delta"`，把 A 的这段文字放进 `text`。 |
| 第二条的 `choices[0].delta.content` 是「项目 B 支持 Markdown 和纯文本（b-readme / 添加资料）。」 | 再发出一条 `type: "delta"`，把 B 的这段文字放进 `text`。 |
| `choices[0].finish_reason` 是 `stop` | 记下正常结束原因，继续读取。 |
| `usage` 包含输入、输出和总 Token 数 | 转成 `inputTokens`、`outputTokens` 和 `totalTokens`，留到结束时一起发出。 |
| `data: [DONE]` | 确认前面收到过正文和 `stop`，发出 `type: "complete"`，附上 `finishReason` 和 `usage`。若没有可用的用量，`usage` 为 `null`。 |

`readEventData` 把网络收到的字节解成文本，按空行分隔事件，再把每个事件的 `data:` 内容交给适配器解析。一个中文字符或一个事件可能被分在多次读取里，所以程序会保留还没读完的内容。 [SSE 格式](https://html.spec.whatwg.org/multipage/server-sent-events.html#event-stream-interpretation)

<details>
<summary>展开离线练习的流式响应</summary>

```text
data: {"choices":[{"delta":{"content":"项目 A 支持 Markdown 和 PDF（a-readme / 文档导入）。"}}]}

data: {"choices":[{"delta":{"content":"项目 B 支持 Markdown 和纯文本（b-readme / 添加资料）。"}}]}

data: {"choices":[{"delta":{},"finish_reason":"stop"}]}

data: {"choices":[],"usage":{"prompt_tokens":420,"completion_tokens":60,"total_tokens":480}}

data: [DONE]
```

</details>

#### 只收到 A 的文字就断开

在 `--scenario interrupted` 练习里，模拟服务发完 A 的那条数据就关闭响应。Node 照常发出 A 的 `delta`。它用 `receivedDone` 记录是否已经读到 `[DONE]`，初始值是 `false`，读到结束标记才改成 `true`。

流结束时，`receivedDone` 仍是 `false`，所以 Node 发出 `type: "error"`，错误码是 `interrupted`。收到 `stop` 后、收到 `[DONE]` 前断开也会走到这一步。前端可以保留已经显示的 A 段文字，把整条回答标为未完成。

```sh
git restore --source=chapter-06-end --worktree -- packages/model-runtime/src/index.ts packages/model-runtime/src/sse.ts apps/api/tsconfig.json packages/persistence/tsconfig.json
pnpm exec vitest run packages/model-runtime/test
```

开发时 Node 直接读 `./sse.ts`。模型包用 `rewriteRelativeImportExtensions` 把构建后的导入改成 `./sse.js`。API 和持久化包做类型检查时也会读到模型包源码，因此它们的 Node 端配置同样启用这个选项。

### 2. 在合适的时候重试

模拟接口第一次返回 HTTP `503` 时，程序等 200 毫秒再试一次。第二次成功，终端正常收到两段文字和一个 `complete`。这条规则也适用于 HTTP `502` 和 `504`。如果第二次仍失败，就返回 `error`。

| 遇到的情况 | 本章怎么处理 |
| --- | --- |
| 请求开头收到 `502`、`503` 或 `504` | 等 200 毫秒，最多重试一次。 |
| 收到 `401` | 报告状态码，检查密钥和业务空间配置。 |
| 收到 `429` | 报告状态码，调用方可以根据限流原因安排下一次请求。 |
| 单次请求超过 30 秒 | 返回 `timeout`。 |
| 已经收到 A 的文字，连接提前关闭 | 返回 `interrupted`，保留已显示的那段文字。 |

重试是重新发起一次生成。回复开始后，程序结束当前流，由调用方决定是否另起一条回复。这样读者能看清哪段文字来源于哪次请求。 [百炼错误码](https://help.aliyun.com/zh/model-studio/error-code-start)

### 3. 发请求前控制输入和输出

对 A、B 的问题，先用第 5 章的 `buildContext` 选出两份导入段落和相关笔记。默认预算下，两条消息共占 1182 字节，程序把它们传给 `model.stream`。如果输入预算改成 300 字节，必需资料放不下，程序会在发请求前报错。

模型的上下文窗口用 Token 计量，输入和给回复预留的空间都要算进去。比如窗口有 8000 Token，预计输入 7500 Token，再给回复留 1000 Token，就需要缩短输入或降低输出预算。实际限制以所选模型的输入、输出和窗口规格为准。 [千问模型规格示例](https://help.aliyun.com/zh/model-studio/qwen3-8-flash)

本章用 `--max-input-bytes` 复用第 5 章的字节预算。默认是 1300 字节，计算的是序列化后两条消息的大小。给模型的 `max_completion_tokens` 则来自 `--max-output-tokens`，默认 256 Token。如果千问以 `finish_reason: length` 结束，程序在读到结束标记后报告 `output-limit`。实际输入和输出 Token 数从响应的 `usage` 读取。 [百炼兼容 Chat 接口](https://help.aliyun.com/zh/model-studio/qwen-api-via-openai-chat-completions)

恢复 CLI 和练习数据，再运行三种情况对照。

```sh
git restore --source=chapter-06-end --worktree -- packages/research-core/src/context-cli.ts packages/research-core/src/context-fixture.ts packages/research-core/src/answer-cli.ts packages/research-core/src/answer-fixture.ts packages/research-core/test/answer-cli.test.ts package.json tests/repository/workspace.test.mjs
pnpm research:answer
pnpm research:answer --scenario retry
pnpm research:answer --scenario output-limit
```

`output-limit` 场景由模拟服务返回 `length`，用来练习处理截断。在线请求会把你设置的输出 Token 上限传给千问。

### 可选的千问练习

填好第 2 章的 `.env` 配置后，可以把同样的消息发给千问。

```sh
pnpm research:answer --live --max-output-tokens 256
```

通过 `usage` 做简单的费用估算。输入和输出 Token 分别乘以每百万 Token 的对应单价，相加后除以 100 万。例如单价为 ¥1 和 ¥3，用量为 420 和 60，估算约 ¥0.0006。这里的单价和用量都是算例。在线价格和计费以所用模型、地域和账单为准，重试也可能增加用量。 [百炼价格表](https://help.aliyun.com/zh/model-studio/model-pricing)

## 每一步的验证方式

| 要验证什么 | 怎么运行 | 观察结果 |
| --- | --- | --- |
| 正常完成 | `pnpm research:answer` | 两条 `delta`，最后一条是 `complete`。 |
| 请求失败 | `pnpm research:answer --scenario failed` | 一条 HTTP `401` 的 `error`，命令退出码为 `1`。 |
| 中途断开 | `pnpm research:answer --scenario interrupted` | A 的 `delta` 后出现 `interrupted`，命令退出码为 `1`。 |
| 临时故障恢复 | `pnpm research:answer --scenario retry` | 第一次模拟返回 `503`，第二次正常完成。测试会核对两次请求。 |
| 回复被截断 | `pnpm research:answer --scenario output-limit` | 最后一条事件是 `output-limit`。 |
| 必需资料放不下 | `pnpm research:answer --max-input-bytes 300` | 在请求前报告预算不足。 |

## 常见错误

执行 `pnpm research:answer --max-input-bytes 300` 时，第一题所需的两条消息至少占 873 字节。

```text
必需上下文超出输入预算（需要 873 字节，上限 300 字节）。
```

可以恢复到默认的 1300 字节，再用 `pnpm research:context --messages` 看看这个问题一定要带哪些段落。

## 最终验收

取出本章教程和站点入口，运行验收命令。

```sh
git restore --source=chapter-06-end --worktree -- docs/tutorials/06-stream-model-replies.md docs/tutorials/README.md docs/.vitepress/config.mts README.md ROADMAP.md
pnpm chapter:check -- 06
pnpm lint
pnpm typecheck
pnpm docs:check
pnpm docs:build
pnpm build
```

核对正常、失败和断流各只有一个结束状态。再确认第 5 章的命令仍能打印原来的上下文对照。第 7 章会用这套模型适配的思路接收模型提出的工具调用，由应用校验参数并执行。

## 延伸练习

用一个变量拼接收到的 `delta.text`。只有收到 `complete` 时才把拼好的文字作为最终答案。用 `complete` 和 `interrupted` 两种练习检查状态是否正确。

## 相关解释与参考

- [第 5 章如何选择并组装模型输入](./05-build-context.md)
- [百炼兼容 Chat 接口](https://help.aliyun.com/zh/model-studio/qwen-api-via-openai-chat-completions)
- [章节与代码检查点](../reference/chapter-map.md)
