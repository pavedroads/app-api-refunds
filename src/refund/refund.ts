// What a refund is, and how others see it.
import { randomInt } from 'node:crypto'

export type Refund = {
  refund: string; payment: string; business: string; amount: number; currency: string; reason: string
  state: 'asked' | 'sent' | 'done' | 'failed'    // sent: the card processor has it. done and failed are for good
  message: string | null                         // for a person: why it failed
  at: Date
  ended: Date | null
}

/** Sixteen letters and digits that nobody can guess. */
export function newName(): string {
  const signs = 'abcdefghijklmnopqrstuvwxyz0123456789'
  return `ref_${Array.from({ length: 16 }, () => signs[randomInt(signs.length)]).join('')}`
}

/** 1250 pence are £12.50. For sentences only: programs give each other whole pence. */
export const inWords = (pence: number, currency: string): string =>
  new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(pence / 100)

/** 2026-12-25T03:10:00Z, as all our apps write a time. */
export const time = (at: Date): string => `${at.toISOString().slice(0, 19)}Z`

/** For a call that reads it. */
export const shown = ({ refund, payment, business, amount, currency, reason, state, message, at }: Refund) =>
  ({ refund, payment, business, amount, currency, reason, state, message: message ?? undefined, at: time(at) })

/** For the topic refund-asked. The reason stays here: nobody needs it there. */
export const messageAbout = ({ refund, payment, business, amount, currency, at }: Refund) =>
  ({ refund, payment, business, amount, currency, at: time(at) })
