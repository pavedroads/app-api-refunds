import assert from 'node:assert/strict'
import { after, beforeEach, test } from 'node:test'
import { NoAnswer } from '../src/platform/calls.ts'
import type { Payment } from '../src/refund/payments.ts'
import { newName } from '../src/refund/refund.ts'
import { startDatabase } from './database.ts'
import { play } from './play.ts'

const payments = await play({ after }, 'payments'), ledger = await play({ after }, 'ledger'), cards = await play({ after }, 'card-processor')
process.env.DB_URL ??= await startDatabase({ after })
Object.assign(process.env, { PAYMENTS_URL: payments.url, LEDGER_URL: ledger.url, CARD_PROCESSOR_URL: cards.url, CARD_PROCESSOR_KEY: 'a key made up for this test' })
const { closeDatabase, makeTables, query, together } = await import('../src/platform/database.ts')
const { askAgain, take } = await import('../src/sender.ts')
const { end, refundOf, writeDown } = await import('../src/refund/store.ts')
await makeTables()
after(closeDatabase)
beforeEach(() => { for (const { asked } of [payments, ledger, cards]) asked.length = 0 })

/** Somebody asked for five pounds, and nobody has sent them yet. */
async function asked(): Promise<string> {
  const payment = { payment: newName().replace('ref', 'pay'), business: 'biz_cornercafe000001', amount: 1250, currency: 'GBP' } as Payment
  const { refund } = await together(query => writeDown(query, { payment: payment.payment, amount: 500, reason: 'cold coffee' }, payment))
  return refund
}
const stateOf = async (refund: string) => (await refundOf(refund)).state
const entries = () => ledger.asked.map(({ key, body }) => [key, body.entry, ...body.lines.map((line: any) => `${line.account} ${line.amount}`)])

test('Five pounds go back', async () => {
  const refund = await asked()
  await take({ refund })
  assert.deepEqual(cards.asked, [{
    what: 'POST /refunds', key: refund, secret: 'Bearer a key made up for this test',
    body: { amount: 500, currency: 'GBP', token: 'ch_coffeeandcake0001', reference: refund }
  }])
  assert.deepEqual(entries(), [[`refund:${refund}`, `refund:${refund}`, 'bank -500', 'biz_cornercafe000001 500']])
  assert.equal(await stateOf(refund), 'sent')
})

test('The same refund, twice', async () => {
  const refund = await asked()
  await take({ refund })
  await take({ refund })
  assert.equal(cards.asked.length, 1)
  assert.deepEqual(ledger.asked[1], ledger.asked[0])
})

test('A refund that failed', async () => {
  const refund = await asked()
  await take({ refund })
  await end(refund, 'failed', 'The bank of this card did not take the money.')
  ledger.asked.length = 0
  await take({ refund })
  assert.deepEqual(entries().map(([, ...entry]) => entry), [
    [`refund:${refund}`, 'bank -500', 'biz_cornercafe000001 500'],
    [`refund-failed:${refund}`, 'bank 500', 'biz_cornercafe000001 -500']
  ])
  assert.equal(await stateOf(refund), 'failed')
})

test('The card processor is down', async () => {
  const refund = await asked(), [{ answer }] = cards.lines
  answer.status = 503
  await assert.rejects(take({ refund }), NoAnswer)
  assert.equal(await stateOf(refund), 'asked')
  assert.equal(ledger.asked.length, 0)
  answer.status = 202
  await take({ refund })
  assert.deepEqual(cards.asked.map(call => call.key), [refund, refund])
  assert.equal(await stateOf(refund), 'sent')
})

test('The reply is quicker than we are', async () => {
  const refund = await asked(), [{ answer }] = ledger.lines
  answer.status = 503
  await assert.rejects(take({ refund }), NoAnswer)
  await end(refund, 'done')
  answer.status = 201
  await take({ refund })
  assert.equal(cards.asked.length, 1)
  assert.equal(ledger.asked.length, 2)
  assert.equal(await stateOf(refund), 'done')
})

test('A door is closed for a while', async () => {
  // `work` of the platform holds the message after a NoAnswer without a mistake, however long it takes. Everything else is put aside after five times.
  const refund = await asked(), waits = (error: unknown) => error instanceof NoAnswer && !error.mistake
  for (const [app, good] of [[payments, 200], [cards, 202], [ledger, 201]] as const) {
    const say = (status: number) => { for (const { answer } of app.lines) answer.status = status }
    for (const no of app === payments ? [401, 403, 429] : [401, 403, 404, 429]) {
      say(no)
      await assert.rejects(take({ refund }), waits, `${no}`)
      assert.equal(await stateOf(refund), 'asked')
    }
    say(400)          // this one is about the refund, so it must not hold up the others
    await assert.rejects(take({ refund }), error => !(error instanceof NoAnswer))
    say(good)
  }
  await take({ refund })
  assert.equal(await stateOf(refund), 'sent')
  assert.equal(ledger.asked.at(-1)!.body.entry, `refund:${refund}`)
})

test('Nobody heard how it ended', async () => {
  const refund = await asked(), young = await asked()
  await take({ refund })
  await take({ refund: young })
  await query("update refunds set at = at - interval '11 minutes' where refund = $1", [refund])
  cards.asked.length = 0
  await askAgain()
  assert.deepEqual(cards.asked.map(({ what, key }) => [what, key]), [['POST /refunds', refund]], 'with the same key, so no money moves twice')
  await query("update refunds set at = at - interval '11 minutes' where refund = $1", [young])
  for (const no of [409, 500]) {
    cards.asked.length = 1
    for (const { answer } of cards.lines) answer.status = no
    await askAgain()
    assert.equal(cards.asked.length, 3, `${no} to one does not hold up the other`)
  }
  for (const { answer } of cards.lines) answer.status = 202
  await end(young, 'done')
  cards.asked.length = 1
  await end(refund, 'done')
  await askAgain()
  assert.equal(cards.asked.length, 1)
})
