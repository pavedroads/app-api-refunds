// Plays an app or a partner that refunds calls, from the same file as `pave app run`: tests/stand-ins/<name>.json
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { json } from 'node:stream/consumers'

type Line = { method: string; path: string; answer: { status: number; body?: unknown } }
type Asked = { what: string; key?: string; secret?: string; body: any }

/** `lines` can be changed during a test, and the first one that fits wins. `asked` is every call that came. */
export async function play(t: { after: (work: () => void) => void }, name: string) {
  const lines: Line[] = JSON.parse(readFileSync(`tests/stand-ins/${name}.json`, 'utf8')), asked: Asked[] = []
  const server = createServer(async (request, reply) => {
    const body = request.method === 'POST' ? await json(request) : undefined
    asked.push({ what: `${request.method} ${request.url}`, key: request.headers['idempotency-key'] as string, secret: request.headers.authorization, body })
    const { answer } = lines.find(({ method, path }) => method === request.method && new RegExp(`^${path.replace(/\{\w+\}/g, '[^/]+')}$`).test(request.url!))!
    reply.writeHead(answer.status, { 'content-type': 'application/json' }).end(JSON.stringify(answer.body))
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.close(); server.closeAllConnections() })
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, lines, asked }
}
