import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

const cli = fileURLToPath(new URL('../src/answer-cli.ts', import.meta.url))

function runAnswer (...args: string[]) {
  return spawnSync(process.execPath, ['--conditions=development', cli, ...args], { encoding: 'utf8' })
}

test('streams an offline answer to the import question and finishes with usage', () => {
  const result = runAnswer()

  expect(result.stderr).toBe('')
  expect(result.status).toBe(0)
  const [first, second, last] = result.stdout.trim().split('\n').map(line => JSON.parse(line))
  expect(first).toMatchObject({ type: 'delta', text: expect.stringContaining('a-readme') })
  expect(second).toMatchObject({ type: 'delta', text: expect.stringContaining('b-readme') })
  expect(last).toMatchObject({ type: 'complete', usage: { inputTokens: 420, outputTokens: 60, totalTokens: 480 } })
  expect(result.stdout.trim().split('\n')).toHaveLength(3)
})

test('reports an interrupted answer as a failed command after the partial text', () => {
  const result = runAnswer('--scenario', 'interrupted')

  expect(result.status).toBe(1)
  const events = result.stdout.trim().split('\n').map(line => JSON.parse(line))
  expect(events.map(event => event.type)).toEqual(['delta', 'error'])
  expect(events.at(-1)).toMatchObject({ code: 'interrupted' })
})

test('rejects a context that exceeds the input budget before streaming', () => {
  const result = runAnswer('--max-input-bytes', '300')

  expect(result.status).toBe(1)
  expect(result.stdout).toBe('')
  expect(result.stderr).toContain('必需上下文超出输入预算')
})
