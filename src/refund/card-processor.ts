// The card processor sends the money, and tells us later how it went.
import { createHmac, timingSafeEqual } from 'node:crypto'
import { call } from '../platform/calls.ts'
import { setting } from '../platform/settings.ts'
import { mustLetUsIn } from './door.ts'
import type { Refund } from './refund.ts'

const FIVE_MINUTES = 5 * 60

/** The name of the refund is the key, so asking again after a crash sends nothing twice. */
export async function askForMoney({ refund, amount, currency }: Refund, charge: string | null): Promise<void> {
  const { status } = await call('card-processor', 'POST /refunds', {
    body: { amount, currency, token: charge, reference: refund }, key: refund, secret: setting('CARD_PROCESSOR_KEY'), within: 5000
  })
  mustLetUsIn('card-processor', status)
  if (status >= 300) throw new Error(`card-processor says ${status}`)
}

/** Its reply has the header Partner-Signature: t=<seconds>,v1=<HMAC-SHA-256 of "<t>.<body>" with our key, in hex>. It counts for five minutes. */
export function isSigned(body: Buffer, header: unknown, now: Date, key = setting('CARD_PROCESSOR_KEY')): boolean {
  const [, seconds, seal] = /^t=(\d{1,12}),v1=([0-9a-f]{64})$/.exec(String(header)) ?? []
  if (!seconds || Math.abs(now.getTime() / 1000 - Number(seconds)) > FIVE_MINUTES) return false
  return timingSafeEqual(Buffer.from(seal), Buffer.from(sealOf(seconds, body, key)))
}

export const sealOf = (seconds: number | string, body: Buffer | string, key: string): string =>
  createHmac('sha256', key).update(`${seconds}.`).update(body).digest('hex')
