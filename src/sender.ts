// The component `sender`: it gives the money back for each refund that somebody asked for, and writes that into the ledger.
import { NoAnswer } from './platform/calls.ts'
import { printError } from './platform/lines.ts'
import { beforeStop } from './platform/stop.ts'
import { work } from './platform/topic.ts'
import { askForMoney } from './refund/card-processor.ts'
import { entriesOf, writeEntry } from './refund/ledger.ts'
import { paymentOf } from './refund/payments.ts'
import { markSent, refundOf, withoutEnd } from './refund/store.ts'

const TEN_MINUTES = 10 * 60_000

/** The message says which refund to look at. What is still to be done stands in the database, so the same message twice does no harm. */
export async function take({ refund: name }: { refund: string }): Promise<void> {
  const refund = await refundOf(name)
  if (refund.state === 'asked') await askForMoney(refund, (await paymentOf(refund.payment)).charge)
  for (const entry of entriesOf(refund)) await writeEntry(entry)
  await markSent(name)
}

/**
 * The card processor tries for five minutes to tell us how a refund ended, and perhaps nobody heard it.
 * When we ask again with the same key, it moves no money and tells us once more.
 */
export async function askAgain(): Promise<void> {
  for (const refund of await withoutEnd()) {
    try {
      await askForMoney(refund, (await paymentOf(refund.payment)).charge)
    } catch (error) {
      if (error instanceof NoAnswer && !error.mistake) throw error          // nobody is there right now, so the others would ask for nothing
      printError('could not ask again how a refund ended', error, { refund: refund.refund, level: 'warning' })
    }
  }
}

export const start = () => {
  const look = () => askAgain().catch(error => printError('could not ask again how refunds ended', error, { level: 'warning' }))
  void look()
  const clock = setInterval(look, TEN_MINUTES)
  beforeStop(async () => clearInterval(clock))
  return work('refund-asked', take)
}
