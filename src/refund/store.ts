// The tables of refunds. What belongs together is written together.
import { Refused } from '../platform/callers.ts'
import { query, together, type Query } from '../platform/database.ts'
import { sendLater } from '../platform/outbox.ts'
import { mustBeLeft, type Ask } from './ask.ts'
import type { Payment } from './payments.ts'
import { messageAbout, newName, type Refund } from './refund.ts'

/** Writes a refund down, and with it the message for `sender`. */
export async function writeDown(query: Query, ask: Ask, payment: Payment): Promise<Refund> {
  await query('insert into payments (payment, paid) values ($1, $2) on conflict do nothing', [payment.payment, payment.amount])
  // Whoever asks for the same payment at this moment waits here until we are done.
  const [{ paid, given_back }] = await query('select paid, given_back from payments where payment = $1 for update', [payment.payment])
  mustBeLeft(ask.amount, paid - given_back, payment.currency)
  await query('update payments set given_back = given_back + $2 where payment = $1', [payment.payment, ask.amount])
  const [refund] = await query(
    'insert into refunds (refund, payment, business, amount, currency, reason) values ($1, $2, $3, $4, $5, $6) returning *',
    [newName(), payment.payment, payment.business, ask.amount, payment.currency, ask.reason]) as Refund[]
  await sendLater(query, 'refund-asked', refund.refund, messageAbout(refund))
  return refund
}

export async function refundOf(name: string): Promise<Refund> {
  const [refund] = await query('select * from refunds where refund = $1', [name]) as Refund[]
  if (!refund) throw new Refused(404, 'We know no refund with this number.')
  return refund
}

/** The newest 50 of a business. For the next 50 send the last refund of these as `before`. */
export const newestOf = (business: string, before: string | null) => query(`
  select * from refunds
  where business = $1 and ($2::text is null or (at, refund) < (select at, refund from refunds where refund = $2))
  order by at desc, refund desc limit 50`, [business, before]) as Promise<Refund[]>

/** The card processor has it. Its reply may have been quicker than we are, and then the end stays the end. */
export const markSent = (name: string) => query("update refunds set state = 'sent' where refund = $1 and state = 'asked'", [name])

/** Refunds that the card processor has for ten minutes, and nobody told us how they ended. */
export const withoutEnd = () => query("select * from refunds where state = 'sent' and at < now() - interval '10 minutes' order by at limit 100") as Promise<Refund[]>

/** How it ended. The same end twice changes nothing. */
export const end = (name: string, state: 'done' | 'failed', message: string | null = null): Promise<void> => together(async query => {
  const [before] = await query('select * from refunds where refund = $1 for update', [name]) as Refund[]
  if (!before) throw new Refused(404, 'We know no refund with this number.')
  if (before.state === state) return
  if (before.ended) throw new Refused(409, `${name} has ended as ${before.state} already.`)
  await query('update refunds set state = $2, message = $3, ended = now() where refund = $1', [name, state, message])
  if (state === 'done') return
  await query('update payments set given_back = given_back - $2 where payment = $1', [before.payment, before.amount])
  // Only `sender` may write into the ledger. The same message once more tells it to look at this refund again.
  await sendLater(query, 'refund-asked', `${name}:failed`, messageAbout(before))
})
