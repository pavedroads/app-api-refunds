// The component `sender`: it gives the money back for each refund that somebody asked for, and writes that into the ledger.
import { work } from './platform/topic.ts'
import { askForMoney } from './refund/card-processor.ts'
import { entriesOf, writeEntry } from './refund/ledger.ts'
import { paymentOf } from './refund/payments.ts'
import { markSent, refundOf } from './refund/store.ts'

/** The message says which refund to look at. What is still to be done stands in the database, so the same message twice does no harm. */
export async function take({ refund: name }: { refund: string }): Promise<void> {
  const refund = await refundOf(name)
  if (refund.state === 'asked') await askForMoney(refund, (await paymentOf(refund.payment)).charge)
  for (const entry of entriesOf(refund)) await writeEntry(entry)
  await markSent(name)
}

export const start = () => work('refund-asked', take)
