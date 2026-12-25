// What somebody may ask for, and when the answer is no. People in a café read these sentences, so they say what to do now.
import { Refused } from '../platform/callers.ts'
import type { Payment } from './payments.ts'
import { inWords } from './refund.ts'
import { isTooLate, lastDayInWords } from './window.ts'

export type Ask = { payment: string; amount: number; reason: string }

export function askIn(body: any): Ask {
  const { payment, amount, reason = '' } = body ?? {}
  const wrong = !/^pay_[a-z0-9]{16}$/.test(payment) ? 'payment is the number of a payment: pay_ and 16 letters or digits.'
    : !Number.isInteger(amount) || amount < 1 ? 'amount is a whole number of pence, 1 or more.'
    : typeof reason !== 'string' || reason.length > 200 ? 'reason is a short text, up to 200 letters.'
    : undefined
  if (wrong) throw new Refused(400, `Nothing was given back. ${wrong}`)
  return { payment, amount, reason }
}

/** `days` is the setting REFUND_WINDOW_DAYS. */
export function mayBeGivenBack({ state, at }: Payment, days: number, now: Date): void {
  if (state === 'asked') throw new Refused(409, 'We do not know yet whether this payment worked. Please try again in a minute.')
  if (state === 'declined') throw new Refused(422, 'This payment did not go through, so there is nothing to give back.')
  const paidAt = new Date(at)
  if (isTooLate(paidAt, days, now)) throw new Refused(422, `This payment could be given back until ${lastDayInWords(paidAt, days)}. It is too late now.`)
}

export function mustBeLeft(amount: number, left: number, currency: string): void {
  if (left === 0) throw new Refused(422, 'All of this payment was given back already.')
  if (amount > left) throw new Refused(422, `Only ${inWords(left, currency)} of this payment is left to give back.`)
}
