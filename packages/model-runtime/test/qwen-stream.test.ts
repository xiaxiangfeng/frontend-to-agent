import { expect, test, vi } from 'vitest'
import { createQwenModel, type ChatMessage } from '../src/index.ts'

const options = {
  baseUrl: 'https://example.cn-beijing.maas.aliyuncs.com/compatible-mode/v1',
  apiKey: 'test-key',
  model: 'qwen3.8-flash'
}
const messages: ChatMessage[] = [{ role: 'user', content: '项目 A 支持哪些文件？' }]
const delta = 'data: {"choices":[{"delta":{"content":"项目 A 支持 PDF。"}}]}\r\n\r\n'
const stop = 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n'
const usage = 'data: {"choices":[],\n' +
  'data: "usage":{"prompt_tokens":30,"completion_tokens":8,"total_tokens":38}}\n\n'
const done = 'data: [DONE]\n\n'

function response (body: BodyInit) {
  return new Response(body, { headers: { 'content-type': 'text/event-stream' } })
}

test('emits text and one completion with usage even when SSE and Chinese characters span chunks', async () => {
  const bytes = new TextEncoder().encode(': keepalive\r\n\r\n' + delta + stop + usage + done + done)
  const body = new ReadableStream<Uint8Array>({
    start (controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
      controller.close()
    }
  })
  const transport = vi.fn<typeof fetch>().mockResolvedValue(response(body))

  const events = await Array.fromAsync(createQwenModel(options, transport).stream(messages, { maxOutputTokens: 128 }))

  expect(JSON.parse(String(transport.mock.calls[0]?.[1]?.body))).toMatchObject({
    messages,
    stream: true,
    stream_options: { include_usage: true },
    enable_thinking: false,
    max_completion_tokens: 128
  })
  expect(events).toEqual([
    { type: 'delta', text: '项目 A 支持 PDF。' },
    { type: 'complete', finishReason: 'stop', usage: { inputTokens: 30, outputTokens: 8, totalTokens: 38 } }
  ])
})

test('marks EOF without DONE as interrupted even when a finish reason already arrived', async () => {
  const transport = vi.fn<typeof fetch>().mockResolvedValue(response(delta + stop))

  const events = await Array.fromAsync(createQwenModel(options, transport).stream(messages))

  expect(events.map(event => event.type)).toEqual(['delta', 'error'])
  expect(events.at(-1)).toMatchObject({ code: 'interrupted' })
  expect(transport).toHaveBeenCalledTimes(1)
})

test('retries a temporary HTTP failure once before any text is emitted', async () => {
  const transport = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(response(delta + stop + done))

  const events = await Array.fromAsync(createQwenModel(options, transport).stream(messages))

  expect(transport).toHaveBeenCalledTimes(2)
  expect(events.map(event => event.type)).toEqual(['delta', 'complete'])
  expect(events.at(-1)).toMatchObject({ usage: null })
})

test.each([401, 429, 503])('ends with one error after HTTP %d according to the retry policy', async (status) => {
  const transport = vi.fn<typeof fetch>().mockImplementation(async () => new Response('private data', { status }))

  const events = await Array.fromAsync(createQwenModel(options, transport).stream(messages))

  expect(transport).toHaveBeenCalledTimes(status === 503 ? 2 : 1)
  expect(events).toEqual([{ type: 'error', code: 'http', status, message: `百炼请求失败（HTTP ${status}）。` }])
})

test.each([
  ['provider', 'data: {"error":{"message":"private data"}}\n\n' + done, 'provider'],
  ['output limit', stop.replace('"stop"', '"length"') + done, 'output-limit'],
  ['malformed JSON', 'data: bad json\n\n' + done, 'protocol']
])('marks %s after partial text as an error without retrying', async (_case, ending, code) => {
  const transport = vi.fn<typeof fetch>().mockResolvedValue(response(delta + ending))

  const events = await Array.fromAsync(createQwenModel(options, transport).stream(messages))

  expect(transport).toHaveBeenCalledTimes(1)
  expect(events.map(event => event.type)).toEqual(['delta', 'error'])
  expect(events.at(-1)).toMatchObject({ code })
  expect(JSON.stringify(events)).not.toContain('private data')
})

test('stops reading the provider when the caller stops consuming the stream', async () => {
  const cancel = vi.fn()
  const body = new ReadableStream<Uint8Array>({
    start (controller) { controller.enqueue(new TextEncoder().encode(delta)) },
    cancel
  })
  const stream = createQwenModel(options, async () => response(body)).stream(messages)

  expect(await stream.next()).toMatchObject({ value: { type: 'delta' }, done: false })
  await stream.return(undefined)

  expect(cancel).toHaveBeenCalledTimes(1)
  expect(body.locked).toBe(false)
})
