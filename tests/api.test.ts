import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test, type TestContext } from 'node:test'
import pg from 'pg'
import { newName, time } from '../src/refund/refund.ts'
import { sealOf } from '../src/refund/card-processor.ts'
import { startDatabase } from './database.ts'
import { CALLER_KEYS, passOf } from './passes.ts'
import { play } from './play.ts'
import { start } from './start.ts'

const KEY = 'a key made up for this test'
const DB_URL = process.env.DB_URL ?? await startDatabase({ after })
const payments = await play({ after }, 'payments')
const api = await start({ after } as TestContext, 'api', { DB_URL, CALLER_KEYS, PAYMENTS_URL: payments.url, REFUND_WINDOW_DAYS: '120', CARD_PROCESSOR_KEY: KEY, CALLBACK_PORT: '0' })
const database = new pg.Pool({ connectionString: DB_URL, max: 1 })
after(() => database.end())

/** A payment that the app payments knows, three days old if the test does not say otherwise. */
function paid(amount: number, more: { state?: string; days?: number } = {}): string {
  const payment = newName().replace('ref', 'pay'), at = time(new Date(Date.now() - (more.days ?? 3) * 24 * 60 * 60 * 1000))
  payments.lines.unshift({ method: 'GET', path: `/payments/${payment}`, answer: { status: 200, body: {
    payment, business: 'biz_cornercafe000001', amount, currency: 'GBP', state: more.state ?? 'taken', at, givenBack: 0, charge: 'ch_coffeeandcake0001'
  } } })
  return payment
}

async function call(what: string, { body, key = randomUUID(), as = 'merchant-app' }: { body?: object; key?: string; as?: string } = {}) {
  const [method, path] = what.split(' ')
  const answer = await fetch(api.address + path, { method, body: JSON.stringify(body), headers: { authorization: passOf(as), 'idempotency-key': key } })
  return { status: answer.status, body: await answer.json() as any }
}
const ask = (payment: string, amount: number, key?: string) => call('POST /refunds', { body: { payment, amount, reason: 'cold coffee' }, key })
const waiting = async (refund: string) => (await database.query("select key from outbox where message->>'refund' = $1 order by id", [refund])).rows.map(row => row.key)

/** What the card processor says later, with its signature. */
async function reply(refund: string, state: string, { key = KEY, secondsAgo = 0 } = {}) {
  const body = JSON.stringify({ reference: refund, state }), seconds = Math.floor(Date.now() / 1000) - secondsAgo
  const { port } = api.lines.filter(line => line.event === 'ready')[1]
  const answer = await fetch(`http://127.0.0.1:${port}/callbacks/card-processor`, { method: 'POST', body, headers: { 'partner-signature': `t=${seconds},v1=${sealOf(seconds, body, key)}` } })
  return { status: answer.status, body: await answer.json() as any }
}

test('Somebody wants five pounds back', async () => {
  const { status, body } = await ask(paid(1250), 500)
  assert.equal(status, 202)
  assert.match(body.refund, /^ref_[a-z0-9]{16}$/)
  assert.equal(body.state, 'asked')
})

test('Three people press at the same moment', async () => {
  const payment = paid(1000)
  const answers = await Promise.all([ask(payment, 500), ask(payment, 500), ask(payment, 500)])
  assert.deepEqual(answers.map(answer => answer.status).sort(), [202, 202, 422])
  assert.equal(answers.find(answer => answer.status === 422)!.body.message, 'All of this payment was given back already.')
})

test('More than is left', async () => {
  const payment = paid(1250)
  await ask(payment, 400)
  assert.deepEqual(await ask(payment, 1000), { status: 422, body: { message: 'Only £8.50 of this payment is left to give back.', page: 'https://github.com/pavedroads/product-api-refunds#readme' } })
  assert.equal((await ask(payment, 850)).status, 202)
})

test('The bank had said no', async () => {
  const declined = await ask(paid(1250, { state: 'declined' }), 500), notYet = await ask(paid(1250, { state: 'asked' }), 500)
  assert.deepEqual([declined.status, declined.body.message], [422, 'This payment did not go through, so there is nothing to give back.'])
  assert.deepEqual([notYet.status, notYet.body.message], [409, 'We do not know yet whether this payment worked. Please try again in a minute.'])
})

test('Nobody knows this payment', async () => {
  const { status, body } = await ask('pay_nobodyknowsthis1', 500)
  assert.deepEqual([status, body.message], [404, 'We know no payment with this number.'])
})

test('A customer comes back after a hundred days', async () => {
  assert.equal((await ask(paid(1250, { days: 100 }), 500)).status, 202)
})

test('A customer comes back after a hundred and thirty days', async () => {
  const { status, body } = await ask(paid(1250, { days: 130 }), 500)
  assert.equal(status, 422)
  assert.match(body.message, /^This payment could be given back until \d{1,2} [A-Z][a-z]+ \d{4}\. It is too late now\.$/)
})

test('Somebody presses the button twice', async () => {
  const payment = paid(1250), key = randomUUID()
  const [one, two] = await Promise.all([ask(payment, 1250, key), ask(payment, 1250, key)]), later = await ask(payment, 1250, key)
  assert.deepEqual([one.status, two.status].sort(), [200, 202])
  assert.deepEqual([two.body, later.body], [one.body, one.body])
})

test('One key for two refunds', async () => {
  const payment = paid(1250), key = randomUUID()
  await ask(payment, 500, key)
  const { status, body } = await ask(payment, 600, key)
  assert.deepEqual([status, /used before, with something else/.test(body.message)], [409, true])
})

test('The topic is down', async () => {
  const { body: { refund } } = await ask(paid(1250), 500)
  assert.deepEqual(await waiting(refund), [refund])
})

test('payments is down', async () => {
  const payment = paid(1250), [line] = payments.lines, key = randomUUID(), good = line.answer.status
  line.answer.status = 503
  assert.equal((await ask(payment, 500, key)).status, 503)          // whoever called knows that asking again helps
  line.answer.status = good
  assert.equal((await ask(payment, 500, key)).status, 202)
})

test('payouts wants to read', async () => {
  const { status, body } = await call('GET /refunds?business=biz_cornercafe000001', { as: 'payouts' })
  assert.equal(status, 403)
  assert.match(body.message, /under api: openTo: \{payouts: \[read\]\}/)
})

test('A café looks at its refunds', async () => {
  const payment = paid(1250)
  const { body: { refund: first } } = await ask(payment, 300), { body: { refund: second } } = await ask(payment, 200)
  const { status, body: { refunds } } = await call('GET /refunds?business=biz_cornercafe000001')
  assert.equal(status, 200)
  assert.deepEqual(refunds.slice(0, 2).map((one: any) => one.refund), [second, first])
  assert.deepEqual(refunds[1], (await call(`GET /refunds/${first}`)).body)
  assert.deepEqual({ ...refunds[1], at: 'now' }, { refund: first, payment, business: 'biz_cornercafe000001', amount: 300, currency: 'GBP', reason: 'cold coffee', state: 'asked', at: 'now' })
  assert.match(refunds[1].at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/)
  assert.equal((await call(`GET /refunds?business=biz_cornercafe000001&before=${second}`)).body.refunds[0].refund, first)
  assert.deepEqual((await call('GET /refunds?business=biz_nobodywasherexx1')).body, { refunds: [] })
})

test('The money arrived', async () => {
  const { body: { refund } } = await ask(paid(1250), 500)
  assert.equal((await reply(refund, 'paid')).status, 200)
  assert.equal((await call(`GET /refunds/${refund}`)).body.state, 'done')
})

test('The bank did not take the money', async () => {
  const payment = paid(513), { body: { refund } } = await ask(payment, 513)
  await reply(refund, 'failed')
  const { body } = await call(`GET /refunds/${refund}`)
  assert.deepEqual([body.state, body.message], ['failed', 'The bank of this card did not take the money. Please ask the customer how else they want it back.'])
  assert.deepEqual(await waiting(refund), [refund, `${refund}:failed`])
  assert.equal((await ask(payment, 513)).status, 202)
})

test('Somebody else says that the money arrived', async () => {
  const { body: { refund } } = await ask(paid(1250), 500)
  assert.equal((await reply(refund, 'paid', { key: 'a guess' })).status, 401)
  assert.equal((await reply(refund, 'paid', { secondsAgo: 301 })).status, 401)
  assert.equal((await call(`GET /refunds/${refund}`)).body.state, 'asked')
})

test('The same reply twice', async () => {
  const { body: { refund } } = await ask(paid(1250), 500)
  await reply(refund, 'failed')
  assert.equal((await reply(refund, 'failed')).status, 200)
  assert.deepEqual(await waiting(refund), [refund, `${refund}:failed`])
  const { status, body } = await reply(refund, 'paid')
  assert.deepEqual([status, body.message], [409, `${refund} has ended as failed already.`])
})

test('Somebody presses again while payments is down', async () => {
  const payment = paid(1250), [line] = payments.lines, key = randomUUID(), { body } = await ask(payment, 500, key)
  line.answer.status = 503
  assert.deepEqual(await ask(payment, 500, key), { status: 200, body })
})

test('Somebody presses ten times', async () => {
  const payment = paid(1250), key = randomUUID(), { body } = await ask(payment, 500, key)
  for (let press = 2; press <= 10; press++) assert.deepEqual(await ask(payment, 500, key), { status: 200, body }, `press ${press}`)
  assert.equal((await ask(paid(1250), 500)).status, 202)
})
