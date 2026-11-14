import { existsSync } from 'node:fs'
import { loadEnvFile } from 'node:process'
import { parseArgs } from 'node:util'
import { createQwenModel, qwenOptionsFromEnvironment } from '@agent-book/model-runtime'
import { answerScenarios, createAnswerTransport } from './answer-fixture.ts'
import { buildContext } from './context-builder.ts'
import { contextItems, contextQuestions, contextSystemPrompt } from './context-fixture.ts'
import { reviewRequest } from './review-fixture.ts'

try {
  const { values } = parseArgs({
    options: {
      live: { type: 'boolean' },
      scenario: { type: 'string' },
      'max-input-bytes': { type: 'string', default: '1300' },
      'max-output-tokens': { type: 'string', default: '256' }
    }
  })
  if (values.live && values.scenario !== undefined) throw new Error('--scenario 仅用于离线练习。')
  const scenario = answerScenarios.find(name => name === (values.scenario ?? 'complete'))
  if (!scenario) throw new Error(`--scenario 可选 ${answerScenarios.join('、')}。`)

  const { messages } = buildContext({
    ...contextQuestions[0],
    goal: reviewRequest.goal,
    systemPrompt: contextSystemPrompt,
    items: contextItems,
    maxInputBytes: Number(values['max-input-bytes'])
  })
  const maxOutputTokens = Number(values['max-output-tokens'])
  if (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1) throw new Error('输出预算应为正整数 Token 数。')

  if (values.live && existsSync('.env')) loadEnvFile()
  const model = values.live
    ? createQwenModel(qwenOptionsFromEnvironment(process.env))
    : createQwenModel({
      baseUrl: 'https://fixture.invalid/compatible-mode/v1',
      apiKey: 'fixture-key',
      model: 'fixture-model'
    }, createAnswerTransport(scenario))

  for await (const event of model.stream(messages, { maxOutputTokens })) {
    console.log(JSON.stringify(event))
    if (event.type === 'error') process.exitCode = 1
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
