// What the ledger has to know about a refund. The lines of an entry add up to nought.
import { call } from '../platform/calls.ts'
import { mustLetUsIn } from './door.ts'
import { time, type Refund } from './refund.ts'

type Entry = { entry: string; at: string; lines: { account: string; amount: number }[] }

/** The money leaves the bank, and we owe the business that much less. */
const givenBack = ({ refund, business, amount, at }: Refund): Entry =>
  ({ entry: `refund:${refund}`, at: time(at), lines: [{ account: 'bank', amount: -amount }, { account: business, amount }] })

/** The money did not arrive. An entry is never taken away, so a second one turns the lines round. */
const cameBack = ({ refund, business, amount, at, ended }: Refund): Entry =>
  ({ entry: `refund-failed:${refund}`, at: time(ended ?? at), lines: [{ account: 'bank', amount }, { account: business, amount: -amount }] })

/** Every entry that has to be there by now. The same refund always gives the same ones. */
export const entriesOf = (refund: Refund): Entry[] => refund.state === 'failed' ? [givenBack(refund), cameBack(refund)] : [givenBack(refund)]

/** The ledger takes each entry once by its name, so writing one again is harmless. */
export async function writeEntry(entry: Entry): Promise<void> {
  const { status } = await call('ledger', 'POST /entries', { body: entry, key: entry.entry })
  mustLetUsIn('ledger', status)
  if (status !== 200 && status !== 201) throw new Error(`ledger says ${status}`)
}
