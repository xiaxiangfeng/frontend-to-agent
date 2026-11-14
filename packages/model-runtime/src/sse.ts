export async function * readEventData (body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  const data: string[] = []
  let pending = ''
  let afterCarriageReturn = false

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) return
      let text = decoder.decode(value, { stream: true })
      if (!text) continue
      if (afterCarriageReturn && text.startsWith('\n')) text = text.slice(1)
      afterCarriageReturn = text.endsWith('\r')

      const lines = (pending + text).split(/\r\n|\r|\n/)
      pending = lines.pop() ?? ''
      for (const line of lines) {
        if (line === '') {
          if (data.length > 0) {
            const event = data.join('\n')
            data.length = 0
            yield event
          }
        } else if (line === 'data' || line.startsWith('data:')) {
          const value = line.slice(5)
          data.push(value.startsWith(' ') ? value.slice(1) : value)
        }
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}
