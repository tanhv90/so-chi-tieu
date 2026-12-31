// Web Push không cần thư viện ngoài: mã hoá nội dung theo RFC 8291 và ký VAPID theo RFC 8292.
import crypto from 'node:crypto'

const b64 = b => Buffer.from(b).toString('base64url')
const raw = s => Buffer.from(s, 'base64url')
const hkdf = (salt, key, info, n) => Buffer.from(crypto.hkdfSync('sha256', key, salt, info, n))

/** Cặp khoá ký của máy này. Khoá công khai được gửi cho trình duyệt khi bật nhắc. */
export function makeKeys() {
  const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' })
  return privateKey.export({ format: 'jwk' })
}
export const publicKey = jwk => b64(Buffer.concat([Buffer.from([4]), raw(jwk.x), raw(jwk.y)]))

/** Mã hoá để chỉ trình duyệt đã đăng ký đọc được; dịch vụ chuyển tiếp chỉ thấy độ dài. */
export function encrypt(text, p256dh, auth, { salt = crypto.randomBytes(16), secret } = {}) {
  const me = crypto.createECDH('prime256v1')
  secret ? me.setPrivateKey(secret) : me.generateKeys()
  const mine = me.getPublicKey(), theirs = raw(p256dh)
  const ikm = hkdf(raw(auth), me.computeSecret(theirs), Buffer.concat([Buffer.from('WebPush: info\0'), theirs, mine]), 32)
  const key = hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16)
  const nonce = hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12)
  const c = crypto.createCipheriv('aes-128-gcm', key, nonce)
  const body = Buffer.concat([c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()])
  const size = Buffer.alloc(4); size.writeUInt32BE(4096)
  return Buffer.concat([salt, size, Buffer.from([mine.length]), mine, body])
}

/** `sub` là địa chỉ liên hệ chung chung, cố ý không chứa thông tin của người dùng. */
export function sign(endpoint, jwk, now = Date.now()) {
  const head = b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))
  const body = b64(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: 'mailto:admin@example.com' }))
  const sig = crypto.sign('sha256', Buffer.from(`${head}.${body}`), { key: crypto.createPrivateKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' })
  return `vapid t=${head}.${body}.${b64(sig)}, k=${publicKey(jwk)}`
}

/** Cùng danh sách với `push_host_ok` trong src/reminders.blood. */
export function hostOk(endpoint) {
  const u = new URL(endpoint)
  return u.protocol === 'https:' && !u.port && !u.username && HOSTS.some(h => u.hostname === h || (h.startsWith('.') && u.hostname.endsWith(h)))
}
const HOSTS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com', '.notify.windows.com']
