import { setTimeout as delay } from 'node:timers/promises'
import { readEventData } from './sse.ts'

export const packageName = '@agent-book/model-runtime' as const

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface TokenUsage {
  inputTokens: number
  outputTokens: number
  totalTokens: number
}

export interface ModelReply {
  text: string
  elapsedMs: number
  usage: TokenUsage | null
  finishReason: string | null
}

export interface ChatCompletionOptions {
  responseFormat?: 'json'
  maxOutputTokens?: number
}

export interface ChatModel {
  complete (messages: readonly ChatMessage[], options?: ChatCompletionOptions): Promise<ModelReply>
}

interface ModelStreamError {
  type: 'error'
  code: 'http' | 'network' | 'timeout' | 'provider' | 'protocol' | 'interrupted' | 'output-limit'
  message: string
  status?: number
  usage?: TokenUsage
}

export type ModelStreamEvent =
  | { type: 'delta', text: string }
  | { type: 'complete', finishReason: 'stop', usage: TokenUsage | null }
  | ModelStreamError

export interface StreamingChatModel extends ChatModel {
  stream (messages: readonly ChatMessage[], options?: Pick<ChatCompletionOptions, 'maxOutputTokens'>): AsyncGenerator<ModelStreamEvent>
}

export interface QwenModelOptions {
  baseUrl: string
  apiKey: string
  model: string
}

export function qwenOptionsFromEnvironment (env: NodeJS.ProcessEnv): QwenModelOptions {
  const apiKey = env.DASHSCOPE_API_KEY?.trim()
  const baseUrl = env.DASHSCOPE_BASE_URL?.trim()
  const model = env.QWEN_MODEL?.trim()
  if (!apiKey || !baseUrl || !model) {
    throw new Error('请设置 DASHSCOPE_API_KEY、DASHSCOPE_BASE_URL 和 QWEN_MODEL。')
  }
  return { apiKey, baseUrl, model }
}

function asRecord (value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' ? value as Record<string, unknown> : null
}

function isTokenCount (value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function readUsage (value: unknown): TokenUsage | null {
  const usage = asRecord(value)
  const inputTokens = usage?.prompt_tokens
  const outputTokens = usage?.completion_tokens
  const totalTokens = usage?.total_tokens
  if (!isTokenCount(inputTokens) || !isTokenCount(outputTokens) || !isTokenCount(totalTokens)) return null
  return { inputTokens, outputTokens, totalTokens }
}

function streamError (code: ModelStreamError['code'], message: string): ModelStreamError {
  return { type: 'error', code, message }
}

function readEventObject (data: string): Record<string, unknown> | null {
  try {
    return asRecord(JSON.parse(data))
  } catch {
    return null
  }
}

async function * readQwenStream (body: ReadableStream<Uint8Array>, signal: AbortSignal): AsyncGenerator<ModelStreamEvent> {
  let usage: TokenUsage | null = null
  let finishReason: string | null = null
  let receivedText = false
  let receivedDone = false
  let failure: ModelStreamError | undefined

  try {
    for await (const data of readEventData(body)) {
      if (data === '[DONE]') {
        receivedDone = true
        break
      }
      const payload = readEventObject(data)
      if (payload?.error != null) {
        failure = streamError('provider', '百炼返回流式错误。')
        break
      }
      if (!Array.isArray(payload?.choices)) {
        failure = streamError('protocol', '百炼返回的流式事件格式无效。')
        break
      }

      usage = readUsage(payload.usage) ?? usage
      const choice = asRecord(payload.choices[0])
      if (typeof choice?.finish_reason === 'string') finishReason = choice.finish_reason
      const text = asRecord(choice?.delta)?.content
      if (typeof text === 'string' && text !== '') {
        receivedText = true
        yield { type: 'delta', text }
      }
    }
  } catch {
    if (signal.aborted) failure = streamError('timeout', '百炼请求超过 30 秒。')
  }

  if (!failure && !receivedDone) failure = streamError('interrupted', '连接已断开，未收到 [DONE]。')
  if (!failure && finishReason === 'length') failure = streamError('output-limit', '回复达到输出 Token 上限。')
  if (!failure && (finishReason !== 'stop' || !receivedText)) {
    failure = streamError('protocol', '百炼流式回复缺少正常结束原因或正文。')
  }

  if (failure) {
    yield usage ? { ...failure, usage } : failure
  } else {
    yield { type: 'complete', finishReason: 'stop', usage }
  }
}

export function createQwenModel (options: QwenModelOptions, transport: typeof fetch = fetch): StreamingChatModel {
  const endpoint = URL.parse(options.baseUrl)
  const path = endpoint?.pathname.replace(/\/+$/, '')
  if (!endpoint || endpoint.protocol !== 'https:' || path !== '/compatible-mode/v1' ||
    endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
    throw new Error('DASHSCOPE_BASE_URL 应为以 /compatible-mode/v1 结尾的 HTTPS 基础地址。')
  }
  endpoint.pathname = path + '/chat/completions'
  const url = endpoint

  function requestCompletion (
    messages: readonly ChatMessage[],
    completion: ChatCompletionOptions | undefined,
    signal: AbortSignal,
    stream: boolean
  ) {
    return transport(url, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${options.apiKey}`,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        model: options.model,
        messages,
        stream,
        stream_options: stream ? { include_usage: true } : undefined,
        enable_thinking: false,
        max_completion_tokens: completion?.maxOutputTokens ?? 256,
        response_format: completion?.responseFormat === 'json' ? { type: 'json_object' } : undefined
      }),
      signal,
      redirect: 'error'
    })
  }

  return {
    async complete (messages, completion) {
      const startedAt = performance.now()
      const signal = AbortSignal.timeout(30_000)
      const response = await requestCompletion(messages, completion, signal, false).catch(() => {
        if (signal.aborted) throw new Error('百炼请求超过 30 秒。')
        throw new Error('无法连接百炼接口，请检查网络和调用地址。')
      })

      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined)
        throw new Error(`百炼请求失败（HTTP ${response.status}）。`)
      }

      const payload: unknown = await response.json().catch(() => {
        if (signal.aborted) throw new Error('百炼请求超过 30 秒。')
        throw new Error('百炼返回的内容无法解析成 JSON。')
      })
      const result = asRecord(payload)
      const choices = result?.choices
      const choice = Array.isArray(choices) ? asRecord(choices[0]) : null
      const text = asRecord(choice?.message)?.content
      if (typeof text !== 'string' || text.trim() === '') {
        throw new Error('百炼响应缺少可用的文本回复。')
      }

      const finishReason = choice?.finish_reason
      return {
        text,
        elapsedMs: Math.round(performance.now() - startedAt),
        usage: readUsage(result?.usage),
        finishReason: typeof finishReason === 'string' ? finishReason : null
      }
    },
    async * stream (messages, completion) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const signal = AbortSignal.timeout(30_000)
        let response: Response
        try {
          response = await requestCompletion(messages, completion, signal, true)
        } catch {
          yield signal.aborted
            ? streamError('timeout', '百炼请求超过 30 秒。')
            : streamError('network', '无法连接百炼接口，请检查网络和调用地址。')
          return
        }

        if (!response.ok) {
          await response.body?.cancel().catch(() => undefined)
          if (attempt === 0 && [502, 503, 504].includes(response.status)) {
            await delay(200)
            continue
          }
          yield { ...streamError('http', `百炼请求失败（HTTP ${response.status}）。`), status: response.status }
          return
        }

        const contentType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()
        if (!response.body || contentType !== 'text/event-stream') {
          await response.body?.cancel().catch(() => undefined)
          yield streamError('protocol', '百炼响应缺少 SSE 数据流。')
          return
        }
        yield * readQwenStream(response.body, signal)
        return
      }
    }
  }
}
