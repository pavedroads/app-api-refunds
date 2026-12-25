// Plays the cluster, which gives each app a pass for the apps that it calls.
import { generateKeyPairSync, sign } from 'node:crypto'

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const part = (says: object) => Buffer.from(JSON.stringify(says)).toString('base64url')

export const CALLER_KEYS = JSON.stringify({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'test' }] })

export function passOf(app: string): string {
  const cell = { namespace: `dp-pavedroads-${app}-staging-0a1b2c3d`, serviceaccount: { name: `${app}.web` } }
  const said = `${part({ alg: 'RS256', kid: 'test' })}.${part({ aud: ['refunds'], exp: Math.floor(Date.now() / 1000) + 3600, 'kubernetes.io': cell })}`
  return `Bearer ${said}.${sign('RSA-SHA256', Buffer.from(said), privateKey).toString('base64url')}`
}
