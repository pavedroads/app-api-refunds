// Who presses again gets the answer of the first time, before we ask anybody else. So it works while payments is down.
import { createHash } from 'node:crypto'
import pg from 'pg'
import type { Answer, Call } from '../platform/serve.ts'
import { setting } from '../platform/settings.ts'

// Three connections of their own: somebody who has waited once should not stand in line again behind the lists.
const connections = new pg.Pool({ connectionString: setting('DB_URL'), max: 3, connectionTimeoutMillis: 5000 })
connections.on('connect', connection => connection.on('error', () => {}))
connections.on('error', () => {})

export async function answerBefore({ caller, headers, raw }: Call): Promise<Answer | undefined> {
  const connection = await connections.connect()
  const { rows: [before] } = await connection.query('select digest, body from answers where key = $1', [`${caller} ${headers['idempotency-key']}`])
  if (before?.digest === createHash('sha256').update(raw).digest('hex')) return { body: before.body }
  connection.release()
}
