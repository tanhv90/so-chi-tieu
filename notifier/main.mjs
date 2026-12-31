// Mỗi phút hỏi app có lời nhắc nào tới hạn, rồi gửi tới các máy đã bật nhắc.
import fs from 'node:fs'
import http from 'node:http'
import { encrypt, hostOk, makeKeys, publicKey, sign } from './webpush.mjs'

const APP = process.env.APP_URL || 'http://app:3000', FILE = process.env.KEY_FILE || '/keys/vapid.json'
if (!fs.existsSync(FILE)) fs.writeFileSync(FILE, JSON.stringify(makeKeys()), { mode: 0o600 })
const jwk = JSON.parse(fs.readFileSync(FILE)), pub = publicKey(jwk)

/** Dùng node:http vì `fetch` không cho đặt Host, mà app chỉ nhận lệnh nội bộ khi Host là localhost. */
const app = (path, body) => new Promise((ok, no) => {
  const r = http.request(APP + path, { method: body ? 'POST' : 'GET', headers: { Host: 'localhost', ...(body && { 'Content-Type': 'application/json' }) }, timeout: 20000 }, res => {
    const parts = []
    res.on('data', x => parts.push(x)).on('error', no).on('end', () => {
      const text = Buffer.concat(parts).toString()
      if (res.statusCode === 200) ok(JSON.parse(text)); else no(new Error(`${path}: ${res.statusCode} ${text}`))
    })
  })
  r.on('error', no).on('timeout', () => r.destroy(new Error('app không trả lời')))
  r.end(body && JSON.stringify(body))
})
/** Trả về 'ok', 'gone' (máy đã tắt nhắc hoặc gỡ app) hoặc 'later' (thử lại phút sau). */
async function send(mail, item) {
  if (!hostOk(mail.endpoint)) return 'gone'
  const r = await fetch(mail.endpoint, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000), body: encrypt(JSON.stringify(item), mail.p256dh, mail.auth),
    headers: { 'Content-Type': 'application/octet-stream', 'Content-Encoding': 'aes128gcm', TTL: '86400', Urgency: 'high', Authorization: sign(mail.endpoint, jwk) },
  })
  if (r.ok) return 'ok'
  console.error(`dịch vụ thông báo trả ${r.status}`)
  return r.status === 404 || r.status === 410 ? 'gone' : 'later'
}
async function tick() {
  const now = new Date(), today = now.toLocaleDateString('en-CA'), hour = now.getHours()
  const box = await app(`/api/push/due?today=${today}`)
  if (box.key !== pub) await app('/api/push/key', { key: 'vapid', value: pub })
  for (const mail of box.mails) {
    // Ban đêm không làm phiền; riêng thông báo thử thì gửi ngay.
    const items = mail.items.filter(x => x.key === 'test' || (hour >= 8 && hour < 21)), keys = []
    let gone = false
    for (const item of items) {
      const r = await send(mail, item).catch(e => (console.error(`chưa gửi được: ${e.message}`), 'later'))
      if (r === 'gone') { gone = true; break }
      if (r === 'ok') keys.push(item.key)
    }
    if (gone || keys.length) await app('/api/push/sent', { id: mail.id, keys, gone })
    if (keys.length) console.log(`đã gửi ${keys.length} lời nhắc`)
  }
}
process.on('SIGTERM', () => process.exit(0))
for (;;) {
  await tick().catch(e => console.error(e.message))
  await new Promise(ok => setTimeout(ok, 60000))
}
