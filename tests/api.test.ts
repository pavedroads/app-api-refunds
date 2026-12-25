import assert from 'node:assert/strict'
import { test } from 'node:test'
import { app } from '../src/platform/app.ts'
import { start } from './start.ts'

test('Somebody asks what it is', async t => {
  const { address } = await start(t, 'api')
  const answer = await fetch(`${address}/`)
  assert.equal(answer.status, 200)
  assert.deepEqual(await answer.json(), { name: 'refunds', purpose: app.purpose })
})
