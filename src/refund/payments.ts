// What the app payments knows about one payment.
import { call } from '../platform/calls.ts'
import { Refused } from '../platform/callers.ts'
import { mustLetUsIn } from './door.ts'

export type Payment = {
  payment: string; business: string; amount: number; currency: string
  state: 'asked' | 'taken' | 'declined'          // asked: the card processor has not told payments yet
  at: string
  charge: string | null                          // the card processor's own number for it
}

export async function paymentOf(name: string): Promise<Payment> {
  const { status, body } = await call('payments', `GET /payments/${name}`)
  if (status === 404) throw new Refused(404, 'We know no payment with this number.')
  mustLetUsIn('payments', status)
  if (status !== 200) throw new Error(`payments says ${status}`)
  return body
}
