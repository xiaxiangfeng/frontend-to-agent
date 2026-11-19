# 告别「刀耕火种」，Vercel 开源的 eve 是 Agent 开发里的 Ant Design Pro

**eve 是 Vercel 开源的 TypeScript 框架，让会调用业务 API 的开发者更容易做出第一个 Agent。** 你把查询、发送消息等业务动作定义成工具。模型根据用户的问题请求使用工具，eve 负责执行、把结果交回模型，并记住任务走到了哪一步。 [eve 1.0 发布说明](https://vercel.com/blog/eve-is-now-generally-available)

用 Vue 写订单页面时，你更新订单状态，Vue 把变化显示在页面上。eve 也让开发者能从业务功能入手，把反复调用模型和工具的代码交给框架。它像 Ant Design Pro 的地方在于，初始化后你已经有一个能运行、能改源码的应用。 [Vue 简介](https://cn.vuejs.org/guide/introduction) · [eve 快速开始](https://eve.dev/docs/getting-started)

## 第一个 Agent 怎么做？

假设公司已经有订单查询接口，现在希望客服也能在对话里查单。用 `npx eve@latest init my-agent` 创建项目并接好模型，把现有查询函数注册成只读工具，写清它接收订单号、返回发货状态。接下来就能在终端问「订单 A102 发货了吗？」 [自定义工具](https://eve.dev/docs/tools)

模型收到问题和工具说明，可以返回一项请求「查询订单 A102」。eve 检查参数，再运行你的函数。函数根据客服的权限查询订单系统，假设返回「已发货，运单号 5678」，eve 就把结果送回模型，模型据此答复客服。直接对接模型 API 时，这段从接收请求、执行函数到再次调用模型的程序，需要团队自己维护。

## 从自己能用，到交给同事用，还省了什么？

**能在发送前等人确认。** 客服接着说「把物流信息发给客户，我先看一眼」。如果「发消息」工具设为需要审批，模型请求发送时，eve 会暂停任务。客服核对收件人和草稿、点下批准，工具才执行。配好持久化存储，服务重启也能恢复进度。能向谁发送、谁有权批准，由你的业务系统决定。 [人工审批](https://eve.dev/docs/human-in-the-loop) · [任务恢复](https://eve.dev/docs/concepts/execution-model-and-durability)

**能验证它确实查了订单。** 准备一笔发货状态已知的测试订单，用 eve 的评测同时检查查询记录和最终答复。订单号要正确，查询要成功，回答要和工具返回的状态一致。即使模型碰巧猜中了「已发货」，漏掉查询也过不了测试。 [行为评测](https://eve.dev/docs/evals/assertions)

## 什么时候值得选 eve？

**从零做这个 TypeScript 客服 Agent，我会优先选 eve。** 即使公司已有客服系统，也可以把「查订单」「查物流」接成工具，让模型按问题选择。发送消息时，工具可以继续走现有的审批和任务队列。在终端试通的这套能力，接到网页或 Slack 还能沿用。 [接入现有服务](https://eve.dev/docs/connections) · [eve 的渠道](https://eve.dev/docs/channels)

如果规定「仓库和客服都核对通过才能发」，我也会先用 eve。把核对写成一个工作流工具，模型可以请求启动它。工具同时发起两项核对，两边都通过才发送，哪一边有异议就交回哪一边补查。放行条件写在业务代码里。 [eve 的工作流工具](https://eve.dev/docs/tools/workflows)

如果客服后端用 Python，团队希望 Agent 逻辑也在原进程里运行，嵌入 LangChain 的 Python 库就能直接复用现有查询函数。如果团队要用一张状态图维护流程，逐个审查每一步可以走向哪里、退回后从哪里继续，我会选 LangGraph。 [LangChain 的 Python 用法](https://docs.langchain.com/oss/python/langchain/quickstart) · [LangGraph 的状态图](https://docs.langchain.com/oss/javascript/langgraph/graph-api)
