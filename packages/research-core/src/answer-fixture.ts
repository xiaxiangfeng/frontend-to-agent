export const answerScenarios = ['complete', 'failed', 'interrupted', 'retry', 'output-limit'] as const

function event (payload: object) {
  return `data: ${JSON.stringify(payload)}\n\n`
}

export function createAnswerTransport (scenario: typeof answerScenarios[number]): typeof fetch {
  let attempts = 0
  return async () => {
    attempts += 1
    if (scenario === 'failed') return new Response(null, { status: 401 })
    if (scenario === 'retry' && attempts === 1) return new Response(null, { status: 503 })

    const chunks = [event({ choices: [{ delta: { content: '项目 A 支持 Markdown 和 PDF（a-readme / 文档导入）。' } }] })]
    if (scenario !== 'interrupted') {
      if (scenario !== 'output-limit') {
        chunks.push(event({ choices: [{ delta: { content: '项目 B 支持 Markdown 和纯文本（b-readme / 添加资料）。' } }] }))
      }
      chunks.push(
        event({ choices: [{ delta: {}, finish_reason: scenario === 'output-limit' ? 'length' : 'stop' }] }),
        event({ choices: [], usage: { prompt_tokens: 420, completion_tokens: 60, total_tokens: 480 } }),
        'data: [DONE]\n\n'
      )
    }

    const encoder = new TextEncoder()
    const body = new ReadableStream<Uint8Array>({
      pull (controller) {
        const chunk = chunks.shift()
        if (chunk === undefined) controller.close()
        else controller.enqueue(encoder.encode(chunk))
      }
    })
    return new Response(body, { headers: { 'content-type': 'text/event-stream' } })
  }
}
