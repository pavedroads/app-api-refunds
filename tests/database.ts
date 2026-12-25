// A small PostgreSQL inside the test: process.env.DB_URL = await startDatabase(t)
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'

export async function startDatabase(t: { after: (work: () => Promise<void>) => void }): Promise<string> {
  const db = await PGlite.create()
  letNobodyInterrupt(db)
  const server = new PGLiteSocketServer({ db, port: 0, maxConnections: 20 })
  await server.start()
  t.after(async () => { await server.stop(); await db.close() })
  return `postgresql://app:none@${server.getServerConn()}/postgres`
}

/**
 * All connections share one session here, and a question with values comes in five messages. If somebody else begins a
 * transaction between them, the question is forgotten. So the line waits until a question is complete, as it does for a transaction.
 */
function letNobodyInterrupt(db: PGlite): void {
  const send = db.execProtocolRawStream.bind(db), isInTransaction = db.isInTransaction.bind(db)
  let isHalfSaid = false
  db.execProtocolRawStream = (message, options) => {
    isHalfSaid = 'PBDECH'.includes(String.fromCharCode(message[0]))       // after Parse, Bind, Describe, Execute, Close and Flush more is to come
    return send(message, options)
  }
  db.isInTransaction = () => isHalfSaid || isInTransaction()
}
