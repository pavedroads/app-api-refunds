// The component `api`: merchant-app asks for refunds and reads them, and the card processor tells how they went.
import { answerOnce } from './platform/keys.ts'
import { Refused } from './platform/callers.ts'
import { PARTNERS, serve, type Route } from './platform/serve.ts'
import { setting } from './platform/settings.ts'
import { askIn, mayBeGivenBack } from './refund/ask.ts'
import { isSigned } from './refund/card-processor.ts'
import { answerBefore } from './refund/known.ts'
import { paymentOf } from './refund/payments.ts'
import { shown } from './refund/refund.ts'
import { end, newestOf, refundOf, writeDown } from './refund/store.ts'

const WINDOW_DAYS = Number(setting('REFUND_WINDOW_DAYS'))

const forApps: Record<string, Route> = {
  'POST /refunds': { action: 'ask', answer: async call => {
    const before = await answerBefore(call)
    if (before) return before
    const ask = askIn(call.body)
    const payment = await paymentOf(ask.payment)
    mayBeGivenBack(payment, WINDOW_DAYS, new Date())
    return answerOnce(call, async query => {
      const { refund, state } = await writeDown(query, ask, payment)
      return { status: 202, body: { refund, state } }
    })
  } },
  'GET /refunds/:refund': { action: 'read', answer: async ({ path }) => ({ body: shown(await refundOf(path.refund)) }) },
  'GET /refunds': { action: 'read', answer: async ({ query }) => {
    const business = query.get('business')
    if (!business) throw new Refused(400, 'Say whose refunds you want: ?business=biz_…')
    return { body: { refunds: (await newestOf(business, query.get('before'))).map(shown) } }
  } }
}

const forPartners: Record<string, Route> = {
  'POST /callbacks/card-processor': { action: 'reply', answer: async ({ raw, headers, body }) => {
    if (!isSigned(raw, headers['partner-signature'], new Date())) throw new Refused(401, 'This is not signed by the card processor, or it is older than five minutes.')
    if (body.state === 'paid') await end(body.reference, 'done')
    else if (body.state === 'failed') await end(body.reference, 'failed', 'The bank of this card did not take the money. Please ask the customer how else they want it back.')
    else throw new Refused(422, 'state is paid or failed.')
    return { body: { reference: body.reference } }
  } }
}

export const start = async () => {
  await serve(forApps)
  await serve(forPartners, PARTNERS)
}
