// Who presses again gets the answer of the first time, before we ask anybody else. So it works while payments is down.
import { createHash } from 'node:crypto'
import { query } from '../platform/database.ts'
import type { Answer, Call } from '../platform/serve.ts'

export async function answerBefore({ caller, headers, raw }: Call): Promise<Answer | undefined> {
  // `query` gives its connection back by itself, whatever happens. A connection taken by hand was not, and after three such presses nobody could ask any more.
  const [before] = await query('select digest, body from answers where key = $1', [`${caller} ${headers['idempotency-key']}`])
  if (before?.digest === createHash('sha256').update(raw).digest('hex')) return { body: before.body }
}
