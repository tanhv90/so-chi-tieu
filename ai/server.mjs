// Nhận câu nói đã thành chữ hoặc ảnh hoá đơn, chuyển khoản, nhờ Claude tách thành từng khoản rồi trả về cho người dùng duyệt. Không ghi gì vào sổ.
import fs from 'node:fs'
import http from 'node:http'
import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { Answer, Ask, AskPhoto, PHOTO, PhotoAnswer, SYSTEM, clean, prompt } from './extract.mjs'

const KEY = process.env.KEY_FILE || '/keys/claude.key', MODEL = process.env.MODEL || 'claude-haiku-5-5', DAILY = Number(process.env.DAILY || 300)
const members = (process.env.MEMBERS || '').split(',').map(x => x.split('=')[0].trim().toLowerCase()).filter(Boolean)
class Bad extends Error { constructor(status, code, message) { super(message); Object.assign(this, { status, code }) } }

/** Đọc lại mỗi lần, để dán hay đổi khoá xong là dùng được ngay. */
const key = () => { try { return fs.readFileSync(KEY, 'utf8').trim() } catch { return '' } }

/** Cùng quy tắc với `identify` trong src/access.blood: Tailscale gắn tên, cổng chỉ mở trên máy này. */
function allowed(req) {
  const login = req.headers['tailscale-user-login']
  if (login) return members.includes(login.toLowerCase())
  const host = (req.headers.host || '').split(':')[0]
  return !req.headers['x-forwarded-for'] && (host === 'localhost' || host === '127.0.0.1')
}

async function body(req, shape, most) {
  if (!(req.headers['content-type'] || '').startsWith('application/json')) throw new Bad(415, 'bad_type', 'Cần Content-Type: application/json')
  const parts = []
  let size = 0
  for await (const x of req) { if ((size += x.length) > most) throw new Bad(413, 'too_big', 'Nội dung quá dài'); parts.push(x) }
  let raw
  try { raw = JSON.parse(Buffer.concat(parts)) } catch { throw new Bad(400, 'bad_input', 'Dữ liệu gửi lên không hợp lệ') }
  const got = shape.safeParse(raw)
  if (got.success) return got.data
  const e = got.error.issues[0]
  throw new Bad(400, 'bad_input', ['text', 'image'].includes(e.path[0]) ? e.message : 'Dữ liệu gửi lên không hợp lệ')
}

/** Chặn số lần gọi mỗi ngày, để một lỗi lặp vô tận không đốt hết tiền trong tài khoản. */
let day = '', used = 0
function spend() {
  const now = new Date().toISOString().slice(0, 10)
  if (now !== day) { day = now; used = 0 }
  if (++used > DAILY) throw new Bad(429, 'daily_limit', 'Hôm nay đã dùng hết lượt nhập bằng AI')
}

async function split(ask) {
  const apiKey = key()
  if (!apiKey) throw new Bad(409, 'no_key', 'Máy chủ chưa có khoá Claude')
  spend()
  // App chờ tối đa 20 giây, nên cả lần thử lại cũng phải xong trước đó.
  const claude = new Anthropic({ apiKey, timeout: 9000, maxRetries: 1 })
  const t = Date.now(), photo = !!ask.image
  // Ảnh đứng trước chữ thì Claude đọc tốt hơn.
  const content = photo ? [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: ask.image } }, { type: 'text', text: prompt(ask) }] : prompt(ask)
  try {
    const r = await claude.messages.parse({
      model: MODEL, max_tokens: 8000, system: photo ? PHOTO : SYSTEM, messages: [{ role: 'user', content }],
      // Việc này không cần suy nghĩ trước; để mặc định thì Haiku tự bật, vừa chậm vừa tốn hơn.
      thinking: { type: 'disabled' },
      output_config: { effort: 'low', format: zodOutputFormat(photo ? PhotoAnswer : Answer) },
    })
    // Chỉ ghi số liệu, không ghi nội dung câu nói hay ảnh.
    console.log(`${photo ? 'ảnh' : 'câu'}: ${r.stop_reason}, ${Date.now() - t} ms, vào ${r.usage.input_tokens}, ra ${r.usage.output_tokens}`)
    if (r.stop_reason !== 'end_turn' || !r.parsed_output) throw new Bad(422, 'no_answer', photo ? 'Chưa đọc được ảnh này, hãy chụp gần và rõ hơn' : 'Chưa tách được câu này, hãy thử nói lại hoặc nói ngắn hơn')
    return clean(r.parsed_output, ask)
  } catch (e) {
    if (e instanceof Bad) throw e
    console.error(`Claude: ${e.status || ''} ${e.name}`)
    if (e instanceof Anthropic.AuthenticationError) throw new Bad(409, 'bad_key', 'Claude không nhận khoá này, hãy kiểm tra lại khoá trên máy tính')
    if (e instanceof Anthropic.PermissionDeniedError) throw new Bad(409, 'bad_key', 'Khoá Claude này không được dùng model đang chọn')
    if (e instanceof Anthropic.RateLimitError) throw new Bad(429, 'busy', 'Claude đang giới hạn số lần gọi, chờ một phút rồi thử lại')
    if (e instanceof Anthropic.BadRequestError && /credit balance/i.test(e.message)) throw new Bad(409, 'no_credit', 'Tài khoản Claude API đã hết tiền')
    if (e instanceof Anthropic.APIConnectionError) throw new Bad(500, 'unreachable', 'Máy tính chưa gọi được Claude, hãy thử lại')
    throw new Bad(500, 'claude_error', 'Claude đang gặp lỗi, hãy thử lại')
  }
}

const server = http.createServer(async (req, res) => {
  const send = (status, x) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(x)) }
  try {
    if (!allowed(req)) throw new Bad(403, 'not_member', 'Tài khoản này chưa được thêm vào sổ')
    if (req.method === 'GET' && req.url === '/ai/ready') return send(200, { ready: !!key() })
    if (req.method === 'POST' && req.url === '/ai/split') return send(200, await split(await body(req, Ask, 200_000)))
    if (req.method === 'POST' && req.url === '/ai/photo') return send(200, await split(await body(req, AskPhoto, 4_200_000)))
    throw new Bad(404, 'not_found', 'Không tìm thấy')
  } catch (e) {
    if (!(e instanceof Bad)) console.error(e)
    send(e.status || 500, { error: e.code || 'error', message: e instanceof Bad ? e.message : 'Máy chủ gặp lỗi, hãy thử lại' })
  }
})
server.listen(Number(process.env.PORT || 3000), () => console.log(`Tách khoản bằng ${MODEL}, ${key() ? 'đã có khoá' : 'chưa có khoá'}`))
process.on('SIGTERM', () => process.exit(0))
