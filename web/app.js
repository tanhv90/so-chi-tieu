'use strict'
/* Giao diện của Sổ chi tiêu. Mọi con số tổng hợp do lõi Blood tính, trên máy chủ hoặc ngay trong máy; ở đây chỉ hiển thị. */

// ---------- Tiện ích ----------
const $ = (s, el = document) => el.querySelector(s)
class Raw { constructor(s) { this.s = s } toString() { return this.s } }
const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const put = v => v instanceof Raw ? v.s : Array.isArray(v) ? v.map(put).join('') : v == null || v === false ? '' : esc(v)
/** Chuỗi HTML tự thoát ký tự; chỉ giá trị tạo bởi chính `h` mới được chèn nguyên. */
const h = (parts, ...vals) => new Raw(parts.reduce((out, p, i) => out + put(vals[i - 1]) + p))
const icon = name => h`<svg class="i" aria-hidden="true"><use href="/icons.svg#${name}"/></svg>`
/** Logo ngân hàng: biểu tượng ví có dạng `bank-vcb`. Máy không có bộ logo thì hiện hình ngân hàng chung. */
const LOGOS = new Map(BANK_LOGOS.map(([code, , , , src]) => [`bank-${code}`, src]))
const isBank = name => /^bank-/.test(name)
const mark = name => LOGOS.has(name) ? h`<img src="${LOGOS.get(name)}" alt="">` : icon(isBank(name) ? 'landmark' : name)
const dot = (o, cls = '') => h`<span class="dot ${cls}" style="background:${/^#[0-9a-f]{6}$/i.test(o.color) ? o.color : '#6d7785'}">${mark(o.icon)}</span>`

const nf = new Intl.NumberFormat('vi-VN')
const num = n => nf.format(n)
/** Số tiền lưu bằng số nguyên của đơn vị nhỏ nhất; `scale` là số đơn vị nhỏ trong một đơn vị lớn, `lot` là số đơn vị lớn mà
 *  giá tính cho. Ngoại tệ lấy từ `CURRENCIES` trong `currencies.js`, sinh ra từ `src/currencies.blood` lúc dựng ảnh. */
const UNITS = {
  VND: { scale: 1, dec: 0, lot: 1, sign: '₫', name: 'Việt Nam đồng' },
  SJC: { scale: 1000, dec: 3, lot: 1, sign: 'chỉ', name: 'Vàng miếng SJC' }, NHAN: { scale: 1000, dec: 3, lot: 1, sign: 'chỉ', name: 'Vàng nhẫn trơn' },
  ...Object.fromEntries(CURRENCIES.trim().split('\n').map(x => x.split('|')).map(([code, dec, lot, name]) => [code, { scale: 10 ** dec, dec: Number(dec), lot: Number(lot), sign: code, name }])),
}
/** Giá tính cho bao nhiêu: "USD", "100 JPY", "chỉ". */
const lotOf = u => `${UNITS[u].lot > 1 ? `${num(UNITS[u].lot)} ` : ''}${UNITS[u].sign}`
const isGold = u => u === 'SJC' || u === 'NHAN'
const plain = (n, u = 'VND') => (n / UNITS[u].scale).toLocaleString('vi-VN', { maximumFractionDigits: UNITS[u].dec })
const money = (n, u = 'VND') => `${S.hide ? '••••••' : plain(n, u)} ${UNITS[u].sign}`
const signed = (n, u = 'VND') => S.hide ? '••••••' : `${n > 0 ? '+' : ''}${money(n, u)}`
const short = (n, u = 'VND') => {
  if (u !== 'VND') return plain(n, u)
  const a = Math.abs(n)
  const f = (d, u) => `${(n / d).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}${u}`
  return a >= 1e9 ? f(1e9, ' tỷ') : a >= 1e6 ? f(1e6, ' tr') : a >= 1e3 ? f(1e3, 'k') : String(n)
}
const digits = (s, neg) => {
  const n = Number(s.replace(/\D/g, '').slice(0, 14))
  return neg && s.trim().startsWith('-') ? -n : n
}

/** Một con số gõ trong ô tiền, tính theo đồng, đô, chỉ hay lượng. Ngoại tệ và vàng dùng dấu phẩy hoặc chấm cuối cùng làm dấu thập phân. */
function readNumber(text, u) {
  if (!UNITS[u].dec) return digits(text)
  const parts = text.replace(/[^\d.,]/g, '').split(/[.,]/)
  // Loại tiền có hai số lẻ mà sau dấu cuối là đúng ba chữ số thì dấu đó ngăn hàng nghìn: 1.500 tệ là một nghìn rưỡi.
  const last = parts.length > 1 && !(UNITS[u].dec === 2 && parts.at(-1).length === 3) ? parts.pop() : ''
  return Number(`${parts.join('') || 0}.${last || 0}`)
}
/** Tính ô nhập tiền, kể cả khi gõ cả phép tính như `50.000 + 30.000 × 2`: nhân chia trước, cộng trừ sau.
 *  Phép tính chưa gõ xong thì bỏ dấu cuối. Có `error` thì `n` là 0 và không lưu được. */
function calculate(i) {
  const u = i.dataset.unit || 'VND', neg = i.dataset.money === 'neg'
  const text = i.value.trim(), minus = neg && text.startsWith('-'), nums = [], ops = []
  for (const x of text.slice(minus ? 1 : 0).replace(/[*x]/gi, '×').replace(/\//g, '÷').replace(/-/g, '−').split(/([+−×÷])/)) {
    if (/\d/.test(x)) nums.push(x.replace(/[^\d.,]/g, ''))
    else if (/[+−×÷]/.test(x) && nums.length) ops[nums.length - 1] = x // gõ hai dấu liền nhau thì lấy dấu sau
  }
  let sum = 0, term = nums.length ? readNumber(nums[0], u) * (minus ? -1 : 1) : 0, error = ''
  nums.slice(1).forEach((x, k) => {
    const v = readNumber(x, u), op = ops[k]
    if (op === '×') term *= v
    else if (op === '÷') { if (v) term /= v; else error = 'Không chia được cho 0' }
    else { sum += term; term = op === '−' ? -v : v }
  })
  const n = Math.round((sum + term) * UNITS[u].scale * (isGold(u) && ui.tael ? 10 : 1)) || 0
  if (ops.length && !error) error = Math.abs(n) >= 1e14 ? 'Số quá lớn' : n < 0 && !neg ? 'Kết quả nhỏ hơn 0' : ''
  return { n: error ? 0 : n, nums, ops, minus, error, u }
}
const readMoney = i => calculate(i).n
const typed = (n, u) => !n ? '' : !UNITS[u].dec ? num(n) : String(n / UNITS[u].scale / (isGold(u) && ui.tael ? 10 : 1)).replace('.', ',')
const priceOf = u => S.prices.find(p => p.unit === u)?.price || 0
const worth = (n, u) => u === 'VND' ? n : Math.round(n * priceOf(u) / (UNITS[u].scale * UNITS[u].lot))
/** Dòng nhỏ dưới ô nhập ngoại tệ: đọc lại số vừa gõ và quy ra đồng, để thấy ngay nếu gõ nhầm dấu. */
const hint = (n, u) => u === 'VND' ? '' : `${plain(n, u)} ${UNITS[u].sign}${priceOf(u) ? `, khoảng ${num(worth(n, u))} ₫` : ', chưa có giá'}`

const pad = n => String(n).padStart(2, '0')
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
const plus = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d) }
const gap = (a, b) => Math.round((day(b) - day(a)) / 864e5)
const addMonths = (s, n) => { const d = day(s), e = new Date(d.getFullYear(), d.getMonth() + n + 1, 0); return iso(new Date(e.getFullYear(), e.getMonth(), Math.min(d.getDate(), e.getDate()))) }
/** Giống hệt `interest_of` ở server: gốc × lãi suất × số ngày ÷ 365, làm tròn. */
const interest = (principal, rate, days) => Number((BigInt(principal) * BigInt(rate * days) + 1825000n) / 3650000n)
const today = () => iso(new Date())
const WD = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy']
const dmy = s => s ? s.split('-').reverse().join('/') : ''
const nice = s => {
  const g = gap(today(), s)
  return g === 0 ? 'Hôm nay' : g === -1 ? 'Hôm qua' : g === 1 ? 'Ngày mai' : `${WD[day(s).getDay()]}, ${dmy(s)}`
}
/** Ngày đầy đủ cho ô chọn ngày: "Hôm nay, 31/12/2026". */
const longDay = s => { const n = nice(s); return n.includes('/') ? n : `${n}, ${dmy(s)}` }
const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')

const MODES = { week: 'Tuần', month: 'Tháng', quarter: 'Quý', year: 'Năm' }
/** Khoảng thời gian cách hiện tại `off` kỳ. */
function range(mode, off) {
  const n = new Date(), y = n.getFullYear(), m = n.getMonth()
  let a, b, label
  if (mode === 'week') {
    a = new Date(y, m, n.getDate() - (n.getDay() + 6) % 7 + off * 7)
    b = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 6)
    label = off === 0 ? 'Tuần này' : off === -1 ? 'Tuần trước' : `${a.getDate()}/${a.getMonth() + 1} – ${b.getDate()}/${b.getMonth() + 1}`
  } else if (mode === 'quarter') {
    a = new Date(y, m - m % 3 + off * 3, 1); b = new Date(a.getFullYear(), a.getMonth() + 3, 0)
    label = off === 0 ? 'Quý này' : `Quý ${a.getMonth() / 3 + 1}/${a.getFullYear()}`
  } else if (mode === 'year') {
    a = new Date(y + off, 0, 1); b = new Date(y + off, 11, 31)
    label = off === 0 ? 'Năm nay' : String(y + off)
  } else {
    a = new Date(y, m + off, 1); b = new Date(y, m + off + 1, 0)
    label = off === 0 ? 'Tháng này' : off === -1 ? 'Tháng trước' : `${pad(a.getMonth() + 1)}/${a.getFullYear()}`
  }
  return { from: iso(a), to: iso(b), label }
}

// ---------- Dữ liệu ----------
const S = { me: '', members: [], backup: {}, wallets: [], categories: [], budgets: [], events: [], schedules: [], debts: [], deposits: [], prices: [], plans: [], notices: [], set: {}, hide: false, day: '' }
const ui = { tab: 'home', wallet: 0, mode: 'month', off: 0, byCat: false, cal: false, trend: 'expense', top: 'month', budgetTab: '', done: false, tael: false, asset: 'cash' }
/** Cách xem tab Sổ giao dịch của riêng máy này, giữ qua lần mở sau. Không giữ `off`: mở app lên thì về kỳ hiện tại. */
const BOOK_VIEW = 'book_view'
try {
  const v = JSON.parse(localStorage[BOOK_VIEW] || '{}')
  Object.assign(ui, { wallet: Number(v.wallet) || 0, mode: Object.hasOwn(MODES, v.mode) ? v.mode : 'month', byCat: v.byCat === true, cal: v.cal === true })
} catch { localStorage.removeItem(BOOK_VIEW) }
const keepBookView = () => { try { localStorage[BOOK_VIEW] = JSON.stringify({ wallet: ui.wallet, mode: ui.mode, byCat: ui.byCat, cal: ui.cal }) } catch { /* máy hết chỗ thì chỉ mất phần nhớ */ } }

async function sync() {
  const t = today()
  const s = await api('/api/sync', 'POST', { today: t })
  Object.assign(S, s, { day: t, set: Object.fromEntries(s.settings.map(x => [x.key, x.value])) })
  S.hide = pref('hide') === '1'
  if (ui.wallet && !wal(ui.wallet)) ui.wallet = 0
}
const cat = id => S.categories.find(c => c.id === id) || { id: 0, name: 'Không rõ', icon: 'package', color: '#6d7785', flow: -1, kind: 'expense', special: '' }
const wal = id => S.wallets.find(w => w.id === id)
const special = key => S.categories.find(c => c.special === key)
const active = () => S.wallets.filter(w => !w.archived)
/** Lựa chọn riêng của máy này, không đồng bộ: `default_wallet`, `hide`, `overview`, `daily`.
 *  Bản app trước cất chúng trong sổ (`shared` là tên ở đó). Máy chưa chọn lại thì dùng tiếp giá trị cũ ấy; không còn nơi nào ghi vào đó nữa. */
const pref = (key, shared = key) => localStorage[key] ?? S.set[shared] ?? ''
const usualId = () => Number(pref('default_wallet', `default_wallet:${S.me}`))
/** Ví điền sẵn khi nhập: ví đang lọc ở tab Sổ, rồi tới ví mặc định, rồi ví tạo đầu tiên. Có `unit` thì chỉ lấy ví loại tiền đó. */
const usualWallet = unit => {
  const ok = active().filter(w => !unit || w.unit === unit), by = id => ok.find(w => w.id === id)
  return (ui.tab === 'book' && by(ui.wallet)) || by(usualId()) || ok[0]
}
const total = () => active().filter(w => w.include_total).reduce((n, w) => n + w.value, 0)
const unitOf = id => wal(id)?.unit || 'VND'
/** Dòng tiền có dấu, bằng đồng; `native` thì theo loại tiền của ví. */
const flow = (t, native) => cat(t.category_id).flow * (native ? t.amount : t.vnd)
const list = (from, to, w) => api(`/api/transactions?from=${from}&to=${to}&wallet=${w}`)
/** `brief` không có số dư đầu, số dư cuối; nhanh hơn nhiều khi sổ dài. */
const report = (from, to, w, brief) => api(`/api/report?from=${from}&to=${to}&wallet=${w}${brief ? '&brief=1' : ''}`)
/** Riêng các khoản của một mục. Xem `entries_of` trong `ledger.blood`. */
const listOf = (of, id = 0) => api(`/api/transactions?of=${of}&id=${id}`)
const everything = () => list('1971-01-01', '2199-12-31', -1)
const setting = (key, value) => api('/api/settings', 'POST', { key, value })
const nameOf = who => who === 'local' ? 'Máy chủ này' : who === 'auto' ? 'Tự động' : S.members.find(m => m.email === who)?.name || who
const when = (ms, now = new Date(ms)) => `${pad(now.getHours())}:${pad(now.getMinutes())}, ${dmy(iso(now))}`
/** Câu cảnh báo khi đã bật sao lưu mà quá 2 ngày chưa thành công. */
const backupLate = () => S.backup.on && Date.now() / 1000 - S.backup.at > 2 * 86400 && (S.backup.at ? `Chưa sao lưu được từ ${when(S.backup.at * 1000)}` : 'Chưa sao lưu được lần nào')
const dueBills = () => S.schedules.filter(s => s.kind === 'bill' && s.next_date && s.next_date <= plus(today(), 3))

// ---------- Sổ trong máy ----------
/* Khi trình duyệt cho phép, app đọc và ghi trên bản sổ nằm ngay trong máy, bằng chính lõi Blood của máy
 * chủ, rồi gửi từng thao tác đi. Không được thì gọi thẳng máy chủ như trước. */
/** `mark` cho biết `image` là đúng bản đang nằm trong kho; rỗng là không chắc, phải đọc lại. */
const local = { on: false, online: true, queue: [], meta: null, image: null, mark: '', error: '', at: 0, stale: false }
const canKeep = isSecureContext && 'locks' in navigator && 'indexedDB' in window && 'DecompressionStream' in window && 'serviceWorker' in navigator
const link = 'BroadcastChannel' in window ? new BroadcastChannel('ledger') : null
const markOf = m => m?.stamp ? `${m.stamp}/${m.last || 0}` : ''
let coreJob
const core = () => coreJob ||= (async () => {
  // Lõi được cất cả trong bộ nhớ đệm lẫn cạnh sổ. Bộ nhớ đệm mất mà không có mạng thì vẫn mở được sổ bằng bản cất cạnh sổ.
  const got = fetch('/core.wasm.gz', { signal: AbortSignal.timeout(120000) }).then(async res => {
    if (!res.ok) throw new Error(`Lỗi ${res.status}`)
    return new Uint8Array(await res.arrayBuffer())
  })
  const kept = () => Store.core().catch(() => null)
  const late = new Promise(ok => setTimeout(ok, 3000)).then(kept).then(k => k || got)
  const zip = await Promise.race([got, late]).catch(kept)
  const none = () => { throw new Error('Chưa tải được phần chạy ngoại tuyến') }
  if (!zip) none()
  const build = async zip => {
    const bytes = await new Response(new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    const mod = await WebAssembly.compile(bytes), x = await WebAssembly.instantiate(mod, { env: { core_out() {} } })
    return { zip, mod, schema: x.exports.core_schema(), api: x.exports.core_api() }
  }
  let c = await build(zip).catch(() => null)
  // Bản cất cạnh sổ có thể là của bản app trước, khi đó phải chờ đúng bản đi cùng app này.
  if (!c || c.api < 4) c = await build(await got.catch(none))
  if (c.api < 4) none()
  // Cất bản dự phòng sau khi app đã mở xong, để không làm chậm lúc mở.
  setTimeout(async () => { const k = await kept(); if (k?.length !== c.zip.length || k.some((v, i) => v !== c.zip[i])) await Store.save({ core: c.zip }).catch(e => console.warn(e)) }, 5000)
  return c
})().catch(e => { coreJob = null; throw e })

/** Dựng một phiên của lõi. Hết chỗ thường là do các phiên cũ chưa kịp dọn, nên chờ một chút rồi thử lại. */
async function session() {
  const { mod } = await core(), s = { out: {}, uses: 0 }
  for (let i = 0; ; i++) {
    try {
      const { exports } = await WebAssembly.instantiate(mod, { env: { core_out(kind, p, n) { s.out[kind] = new Uint8Array(s.ex.memory.buffer, p >>> 0, n >>> 0).slice() } } })
      s.ex = exports; s.ex.__wasm_call_ctors?.()
      return s
    } catch (e) {
      if (!(e instanceof RangeError)) throw e
      if (i === 4) throw new Error('Máy đang thiếu bộ nhớ, hãy đóng bớt ứng dụng rồi thử lại')
      await new Promise(ok => setTimeout(ok, 100 << i))
    }
  }
}
/** Gọi lõi với bản sổ `image`. Mọi lần gọi dùng chung một phiên, vì mỗi phiên chiếm vùng nhớ gấp vài lần bản sổ.
 *  Lõi không giữ gì giữa hai lần gọi; lần nào lỗi thì bỏ luôn phiên đó, nên không ảnh hưởng lần sau. */
let engine = null, idle
async function run(image, job) {
  const mine = engine ||= session(), drop = () => { if (engine === mine) engine = null }
  let s
  try { s = await mine } catch (e) { drop(); throw e }
  // Từ đây tới hết không có chỗ chờ nào, nên hai lần gọi không chen vào nhau.
  try { return compute(s, image, job) } catch (e) { drop(); throw e } finally {
    if (++s.uses >= 100 || s.ex.memory.buffer.byteLength > 64e6 + image.length * 6) drop()
    // Để yên một lúc thì trả vùng nhớ lại cho máy.
    clearTimeout(idle); idle = setTimeout(() => { engine = null }, 20000)
  }
}
function compute(s, image, job) {
  const out = s.out = {}, ex = s.ex
  const put = b => { const p = ex.blood_alloc(b.length || 1, 16) >>> 0; if (!p) throw new Error('Máy không đủ bộ nhớ'); new Uint8Array(ex.memory.buffer).set(b, p); return p }
  const ask = new TextEncoder().encode(JSON.stringify({ day: today(), now: Date.now(), who: local.meta?.me || '', members: local.meta?.members || [], device: local.meta?.device || '', ...job }))
  const a = put(image), b = put(ask)
  ex.core_run(a, image.length, b, ask.length)
  ex.blood_free(a, image.length || 1); ex.blood_free(b, ask.length)
  const text = k => new TextDecoder().decode(out[k])
  if (out[2]) throw new Error(text(2))
  if (out[3] || !out[0]) throw new Error(`Lỗi trong máy: ${out[3] ? text(3) : 'không có kết quả'}`)
  return { text: text(0), image: out[1] }
}
/** Các lần đọc gọi cùng lúc được gộp lại để chỉ mở sổ một lần. */
let batch = null
function read(path) {
  if (!batch) {
    const b = batch = { paths: [] }
    b.job = Promise.resolve().then(async () => {
      batch = null
      const ops = b.paths.map(path => ({ id: 0, method: 'GET', path, at: 0, day: today(), base: 0 }))
      if (ops.length === 1) return [[(await run(local.image, { mode: 'read', ops })).text]]
      return JSON.parse((await run(local.image, { mode: 'reads', ops })).text)
    })
  }
  const { paths, job } = batch, i = paths.includes(path) ? paths.indexOf(path) : paths.push(path) - 1
  return job.then(all => { const [text, error] = all[i]; if (error) throw new Error(error); return JSON.parse(text) })
}
/** Số nguyên trong khoảng 2^40..2^52: vừa là mã thao tác, vừa là hạt giống sinh mã cho các dòng mới. */
const newOp = () => { const [a, b] = crypto.getRandomValues(new Uint32Array(2)); return (a % 1048320 + 256) * 4294967296 + b }

const DIRECT = /^\/api\/(data|unlock|push|ops|pull|export|snapshot)/
async function api(path, method = 'GET', body) {
  if (turning && method !== 'GET') await turning
  if (!local.on || DIRECT.test(path)) {
    // Ghi thẳng vào máy chủ trong lúc đang tải sổ về máy: đánh dấu để `exchange` bỏ bản tải dở, vì bản đó có thể thiếu khoản này.
    const writes = method !== 'GET' && path !== '/api/sync'
    if (writes) { direct++; flying++ }
    try { return await Store.net(path, method, body) } finally { if (writes) flying-- }
  }
  if (path === '/api/sync') {
    const r = ready || await run(local.image, { mode: 'sync' })
    ready = null
    if (r.image) { local.image = r.image; local.mark = '' }
    return { ...JSON.parse(r.text), backup: local.meta.backup }
  }
  if (method === 'GET') return read(path)
  const text = await Store.lock('ledger', async () => {
    const cur = await Store.load('meta'), last = Math.max(Date.now(), (cur.meta.last || 0) + 1)
    const op = { id: newOp(), method, path, body: body ? JSON.stringify(body) : '', at: last, day: today(), base: cur.meta.rev }
    // Cửa sổ khác vừa ghi thì bản đang cầm đã cũ, phải đọc lại từ kho.
    const image = local.mark && local.mark === markOf(cur.meta) ? local.image : (await Store.load('image')).image
    const r = await run(image, { mode: 'write', ops: [op] })
    const meta = { ...cur.meta, last }
    await Store.save({ image: r.image, meta }, op)
    Object.assign(local, { image: r.image, meta, mark: markOf(meta), queue: [...cur.queue, op] })
    ready = null
    return r.text
  })
  link?.postMessage('changed')
  navigator.serviceWorker.ready.then(r => r.sync?.register('send')).catch(() => {})
  later()
  return JSON.parse(text)
}
/** Gửi sau khi trang vẽ xong, để bấm Lưu là thấy ngay. */
let laterTimer
const later = () => { clearTimeout(laterTimer); laterTimer = setTimeout(() => exchange().catch(e => console.warn(e.message)), 150) }

/** Ghép các trang máy chủ gửi về vào bản sổ đang có. Xem `pack_pages` ở server. */
function unpack(base, b) {
  const v = new DataView(b.buffer, b.byteOffset), n = v.getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n)))
  let at = 4 + n
  const size = v.getUint32(at, true), total = v.getUint32(at + 4, true), count = v.getUint32(at + 8, true)
  at += 12
  const image = new Uint8Array(size * total)
  if (base) image.set(base.subarray(0, Math.min(base.length, image.length)))
  for (let i = 0; i < count; i++, at += 4 + size) image.set(b.subarray(at + 4, at + 4 + size), v.getUint32(at, true) * size)
  return { head, image, count }
}

/** Một lượt đồng bộ: gửi hàng chờ, tải phần mới, rồi áp lại những gì vừa ghi thêm trong lúc chờ. */
/* `direct` đếm lần ghi thẳng vào máy chủ, `flying` là số lần còn dở, `turning` là lúc đang chuyển sang sổ trong máy (rất ngắn, không chờ mạng). */
/** Kết quả tính sẵn lúc mở sổ, dùng cho lần `sync` đầu tiên rồi bỏ. */
let ready = null
let swapping, again = false, direct = 0, flying = 0, turning = null
function exchange() {
  if (!canKeep || (!local.on && busy)) return Promise.resolve()
  if (swapping) { again = true; return swapping }
  swapping = (async () => {
    try {
      const { schema } = await core()
      const news = await Store.lock('sync', async () => {
        await Store.flush(schema)
        // Gửi xong là báo xong, không đợi tải phần mới về.
        local.queue = await Store.queue(); drawNet()
        const { base, meta, sent } = await Store.load('base', 'meta', 'sent')
        const seen = flying ? -1 : direct
        const pages = base && meta?.schema === schema ? await run(base, { mode: 'marks' }).then(r => r.text, () => '') : ''
        const got = unpack(pages && base, await Store.net('/api/pull', 'POST', { schema, today: today(), pages }, true))
        // `rev` tăng đúng bằng số khoản máy này đã gửi nghĩa là không ai khác ghi gì: số liệu đang hiện vẫn đúng.
        const mine = sent && sent.of === meta?.stamp ? sent : { n: 0 }
        const alone = !!meta?.stamp && !mine.bad && got.head.rev === meta.rev + mine.n
        if (pages && !got.count && got.image.length === base.length) {
          await Store.lock('ledger', async () => {
            local.meta = { ...(await Store.load('meta')).meta, ...got.head }
            await Store.save({ meta: local.meta, sent: null })
          })
          return alone ? '' : 'new'
        }
        return Store.lock('ledger', async () => {
          let turned
          if (!local.on) {
            if (seen !== direct || flying) { again = true; return '' }
            turning = new Promise(ok => { turned = ok })
          }
          try {
            const { queue, meta: now } = await Store.load('meta')
            const same = alone && local.on && !queue.length && local.mark !== '' && local.mark === markOf(now)
            const next = { ...got.head, device: now?.device || crypto.randomUUID(), last: now?.last || 0, stamp: crypto.randomUUID() }
            local.meta = next
            const image = queue.length ? (await run(got.image, { mode: 'merge', ops: queue })).image : got.image
            await Store.save({ base: got.image, image: queue.length ? image : null, meta: next, sent: null })
            Object.assign(local, { image, mark: markOf(next), on: true })
            ready = null
            return same ? 'same' : 'new'
          } finally { turning = null; turned?.() }
        })
      })
      Object.assign(local, { online: true, error: '', at: Date.now(), queue: await Store.queue() })
      if (news) link?.postMessage('changed')
      if (news === 'new') await refresh()
      else if (news) { S.backup = local.meta.backup; await Promise.all(stack.filter(p => !p.form).map(paint)) }
    } catch (e) {
      if (e.code === 'app_old') { local.stale = true; local.error = 'Đang tải bản mới của app'; await update() }
      else if (e.offline) local.online = false
      else if (e.name === 'AbortError') again = true // cửa sổ khác đã giành khoá, lát nữa làm lại
      else local.error = e.message
      local.queue = await Store.queue().catch(() => local.queue)
      if (!local.on) throw e
    } finally {
      swapping = null
      drawNet()
      if (again) { again = false; later() }
      retry()
    }
  })()
  return swapping
}
/** Chưa nối được hoặc còn khoản chờ thì tự thử lại, thưa dần: mạng có lại trước Tailscale vài giây là chuyện thường. */
let retryTimer, misses = 0
function retry() {
  clearTimeout(retryTimer)
  if (local.online && !local.queue.length) { misses = 0; return }
  retryTimer = setTimeout(quiet, [2000, 3000, 5000, 10000, 15000, 30000][Math.min(misses++, 5)])
}
/** Có dấu hiệu mạng vừa trở lại: bỏ lượt gửi đang kẹt ở kết nối cũ và thử lại ngay. */
const reconnect = () => { misses = 0; Store.halt(); if (swapping) again = true; else quiet() }
const update = async () => { await (await navigator.serviceWorker.getRegistration())?.update() }

/** Việc đang làm lúc mở app, để câu báo mở lâu nói được đang dừng ở đâu. */
const step = s => { window.bootStep = s }
/** Mở bằng bản sổ đã có trong máy. Trả về false nếu máy này chưa có, null nếu có mà lúc này chưa đọc được. */
async function openKept() {
  if (!canKeep) return false
  // Trong lúc đang mở, `exchange` có thể đã tải xong bản mới hơn, hoặc vừa có khoản ghi thẳng vào máy chủ: khi đó bỏ bản này.
  const opening = !local.on, late = () => opening && (local.on || turning || direct > 0), giveWay = async () => { ready = null; await turning; return local.on }
  try {
    const { base, image, meta, queue } = await Store.load()
    if (!base || !image || !meta) return false
    step('nạp phần tính toán')
    const { schema } = await core()
    if (late()) return giveWay()
    // App vừa được cập nhật: nâng bản sổ trong máy lên bằng cách áp lại hàng chờ, kể cả khi đang mất mạng.
    local.meta = meta
    const rebuild = async () => (await run(base, { mode: 'merge', ops: queue })).image
    let now = meta.schema === schema ? image : await rebuild()
    // Bản đang dùng không đọc được thì dựng lại từ bản đồng bộ gần nhất và các khoản còn chờ gửi.
    ready = await run(now, { mode: 'sync' }).catch(async () => {
      now = await rebuild()
      await Store.lock('ledger', () => Store.save({ image: now }))
      return null
    })
    if (late()) return giveWay()
    Object.assign(local, { image: now, mark: now === image ? markOf(meta) : '', queue, on: true })
    return true
  } catch (e) { console.error(e); return null }
}
/** Máy có sổ mà lúc mở chưa đọc được (thường do cửa sổ cũ còn giữ kho) thì thử lại tới khi được. Không có bước này, app phải hỏi
 *  máy chủ cho từng lần bấm, và mạng chập chờn một chút là bấm gì cũng như không. Lời hứa chỉ xong khi đã mở được. */
let reviving = false
const revive = () => new Promise(ok => {
  if (reviving) return
  reviving = true
  let n = 0
  const again = async () => {
    // Đã ghi thẳng vào máy chủ thì bản trong máy thiếu khoản đó, để `exchange` lo.
    if (!local.on && !direct && n++ < 60) {
      if (document.hidden || !await openKept()) return setTimeout(again, Math.min(1000 * n, 5000))
    }
    reviving = false
    if (local.on) ok()
  }
  setTimeout(again, 500)
})

const oldest = () => local.queue.length ? Date.now() - local.queue[0].at : 0
/** Dải trạng thái dưới cùng, chỉ hiện khi có việc đáng nói. */
function drawNet() {
  const n = local.queue.length, late = oldest() > 864e5, el = $('#net')
  const text = local.error || (late ? `${n} khoản chưa gửi từ ${nice(iso(new Date(local.queue[0].at))).toLowerCase()}, hãy mở app khi có mạng`
    : !local.online ? `${navigator.onLine ? 'Chưa nối được máy chủ' : 'Không có mạng'}, ${n ? `${n} khoản chờ gửi` : 'bạn vẫn ghi được'}` : n ? `Đang gửi ${n} khoản` : '')
  el.innerHTML = text ? h`${icon(local.online && !local.error ? 'cloud-upload' : 'wifi-off')}<span>${text}</span>` : ''
  el.hidden = !text
  el.classList.toggle('warn', !!local.error || late)
  document.documentElement.style.setProperty('--net', text ? '34px' : '0px')
}
/** Mô tả ngắn một thao tác trong hàng chờ, hoặc một khoản không ghi được. */
function opText(path, body, method = 'POST') {
  const b = body ? JSON.parse(body) : {}, where = path.split('?')[0].split('/')[2]
  const what = { transactions: b.category_id && cat(b.category_id).name, transfer: 'Chuyển tiền', adjust: 'Điều chỉnh số dư', wallets: `Ví ${b.name || ''}`, categories: `Nhóm ${b.name || ''}`, budgets: 'Ngân sách', events: `Sự kiện ${b.name || ''}`, schedules: 'Lịch định kỳ, hoá đơn', deposits: 'Sổ tiết kiệm', plans: 'Dự toán', 'plan-lines': `Dự toán: ${b.name || ''}`, settings: 'Cài đặt', rates: 'Giá', notices: 'Đã xem lời nhắn', history: 'Khôi phục bản cũ' }[where] || 'Thay đổi'
  const sum = where === 'transactions' && b.amount ? `, ${money(b.amount, unitOf(b.wallet_id))}` : where === 'transfer' ? `, ${money(b.amount, unitOf(b.from))}` : ''
  return `${method === 'DELETE' ? `Xoá ${what === 'Thay đổi' || !what ? 'giao dịch' : what.trim().toLowerCase()}` : what || 'Giao dịch'}${sum}${b.note ? `, ${b.note}` : ''}`
}
function netPage() {
  const page = {
    title: 'Đồng bộ',
    body: () => h`<div class="card pad"><p><b>${local.error || (!local.online ? navigator.onLine ? 'Chưa nối được máy chủ' : 'Không có mạng' : local.queue.length ? `Đang gửi ${local.queue.length} khoản` : local.on ? 'Mọi khoản đã gửi xong' : 'Đang tải sổ về máy này')}</b></p><p class="mute">${local.at ? `Lần gần nhất: ${when(local.at)}` : 'Chưa đồng bộ lần nào từ khi mở app'}</p><p class="mute" style="margin-top:8px">Máy này giữ một bản sổ riêng để ghi được cả khi mất mạng. Đồng bộ là gửi những gì bạn vừa ghi lên máy chủ và lấy về những gì máy khác đã ghi. App tự làm việc này, bạn không cần bấm gì.</p>${!local.online && navigator.onLine && h`<p class="mute" style="margin-top:8px">Điện thoại đang có mạng nhưng chưa tới được máy chủ. Hãy xem Tailscale đã bật chưa và máy tính có đang chạy không. App vẫn đang tự thử lại.</p>`}<button class="btn soft" data-a="now" style="margin-top:12px">Đồng bộ ngay</button></div>
      ${local.queue.length > 0 && h`<div class="cap"><h2>${local.queue.length} khoản chờ gửi</h2></div><div class="card">${local.queue.map(o => h`<div class="row"><span class="m"><p>${opText(o.path, o.body, o.method)}</p><p class="mute">${when(o.at)}</p></span></div>`)}</div>`}`,
    on: { now: async (_, b) => { b.disabled = true; await exchange(); if (!local.online) toast('Vẫn chưa nối được máy chủ', true); return paint(page) } },
  }
  return open(page)
}
/** Lời nhắn sau khi gộp hai máy, hiện ở Tổng quan cho tới khi từng người bấm Đã xem. */
const noticeCards = () => (S.notices || []).map(n => {
  const again = n.kind === 'rejected' && n.path === '/api/transactions' && n.body
  return h`<div class="card pad"><p>${n.kind === 'rejected' ? h`<b>Chưa ghi được: ${opText(n.path, n.body, n.body ? 'POST' : 'DELETE')}</b><br>${n.text}` : n.text}</p><p class="mute" style="margin-top:4px">${nameOf(n.who)}, ${when(n.at)}</p><div style="display:flex;gap:20px;margin-top:6px">${again && h`<button class="link" data-a="retry" data-v="${n.id}">Nhập lại</button>`}${n.kind === 'overpaid' && n.body && h`<button class="link" data-a="tx" data-v="${n.body}">Xem khoản nợ</button>`}<button class="link" data-a="seen" data-v="${n.id}">Đã xem</button></div></div>`
})
const noticeOn = {
  seen: id => commit(`/api/notices/${id}/seen`, 'POST', {}, '', 0),
  retry: id => {
    const b = JSON.parse(S.notices.find(n => n.id === Number(id)).body), ok = S.categories.some(c => c.id === b.category_id)
    return openForm({ ...b, id: 0, ref_id: 0, category_id: ok && !['repay', 'collect'].includes(cat(b.category_id).special) ? b.category_id : 0, wallet_id: wal(b.wallet_id) ? b.wallet_id : active()[0].id })
  },
}

// ---------- Khung trang ----------
/** Bố cục rộng cho máy tính và máy tính bảng, bật ở index.html. */
const pc = () => document.documentElement.classList.contains('pc')
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches
let toastTimer
function toast(msg, bad = false) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on'); t.classList.toggle('bad', bad)
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), bad ? 5000 : 2000)
}
const guard = async f => { try { await f() } catch (e) { console.warn(e); toast(e.message, true) } }
/** Thay cho phần không vẽ được, để không bao giờ còn lại màn hình trống. */
const broken = e => h`${empty('circle-alert', e.message)}<div style="padding:0 24px"><button class="btn" data-a="redraw">Thử lại</button></div>`

const stack = []
/**
 * Mở một trang phủ lên trên. `page` gồm: title, body(), và tuỳ chọn load(), foot(), side(),
 * on (hàm theo data-a), input (hàm theo name), after(el).
 */
function open(page) {
  page.el = document.createElement('section')
  page.el.className = page.wide ? 'page wide' : 'page'
  page.el.setAttribute('aria-label', page.title)
  stack.push(page)
  // Lịch sử còn thừa bước từ lần đóng trước thì dùng lại, không thêm.
  const at = below() + stack.length
  history[depth() >= at ? 'replaceState' : 'pushState']({ depth: at }, '')
  page.el.innerHTML = h`<header><button class="ic" data-a="back" aria-label="Đóng">${icon(page.close ? 'x' : 'chevron-left')}</button><h1>${page.title}</h1><span class="ic"></span></header><div class="body"></div>`
  $('#pages').append(page.el)
  bind(page.el, page)
  return paint(page)
}
let closing = null
const depth = () => history.state?.depth || 0
/** Đứng ở tab khác Tổng quan thì lịch sử có thêm một bước, để vuốt lùi về Tổng quan thay vì thoát app. */
const below = () => ui.tab === 'home' ? 0 : 1
/** Đóng `n` trang trên cùng, chờ trình duyệt lùi lịch sử xong. Số bước lùi tính từ lịch sử thật, nên lỡ lệch một lần thì lần sau tự khớp lại. */
const back = (n = 1) => new Promise(ok => {
  closeDate(); closePad()
  const left = Math.max(0, stack.length - n), steps = depth() - left - below()
  const done = closing = () => { clearTimeout(timer); closing = null; while (stack.length > left) stack.pop().el.remove(); ok() }
  // Trình duyệt không báo đã lùi thì tự đóng, kẻo app đứng chờ mãi.
  const timer = setTimeout(() => { if (closing === done) done() }, steps > 0 ? 1000 : 0)
  if (steps > 0) history.go(-steps)
})
addEventListener('popstate', () => {
  closeDate(); closePad()
  while (stack.length && stack.length + below() > depth()) stack.pop().el.remove()
  if (below() > depth()) { ui.tab = 'home'; guard(drawTab) }
  if ($('#sheet').open) $('#sheet').close()
  closing?.()
})

// Bản PC: bấm ra ngoài thì đóng ngăn bên phải, trừ khi đang nhập dở.
$('#pages').addEventListener('click', e => { if (e.target.id === 'pages' && !closing && stack.length && !stack.at(-1).form) back() })
document.addEventListener('keydown', e => {
  if (!pc() || closing || !stack.length || $('#sheet').open || e.isComposing) return
  if (e.key === 'Escape') calendar ? closeDate() : back()
  if (e.key === 'Enter' && e.target.matches('input:not([type=checkbox])')) $('footer [data-a=save]', stack.at(-1).el)?.click()
})

async function paint(page) {
  const turn = page.turn = (page.turn || 0) + 1
  const body = $('.body', page.el)
  let html
  try {
    if (page.load) await page.load()
    if (turn !== page.turn || !page.el.isConnected) return
    html = page.body()
  } catch (e) {
    console.warn(e)
    // Đang có nội dung thì giữ nguyên và chỉ báo lỗi.
    if (turn === page.turn && page.el.isConnected) { if (body.childElementCount) toast(e.message, true); else body.innerHTML = broken(e) }
    return
  }
  const y = body.scrollTop
  if (calendar && body.contains(calendar.box)) closeDate()
  if (keypad && body.contains(keypad.input)) closePad()
  body.innerHTML = html
  body.scrollTop = y
  $('header h1', page.el).textContent = page.title
  $('header', page.el).lastElementChild.outerHTML = page.side ? page.side() : h`<span class="ic"></span>`
  $('footer', page.el)?.remove()
  if (page.foot) body.insertAdjacentHTML('afterend', h`<footer>${page.foot()}</footer>`)
  page.after?.(page.el)
}

function bind(el, page) {
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-a]')
    // Đang đóng trang thì bỏ qua lần bấm thứ hai, kẻo đóng luôn trang bên dưới.
    if (!b || b.disabled || b.type === 'checkbox' || closing) return
    const { a, v } = b.dataset
    guard(async () => {
      if (page.on?.[a]) return page.on[a](v, b)
      if (common[a]) return common[a](v, b)
    })
  })
  const change = e => { const f = page.input?.[e.target.name]; if (f) guard(() => f(e.target)) }
  el.addEventListener('input', e => {
    const t = e.target
    if (t.dataset.money != null) {
      // Ô được viết lại có dấu ngăn hàng nghìn, nên giữ con trỏ theo phần chữ nằm sau nó.
      const tail = t.value.length - t.selectionEnd, equal = t.value.includes('='), { n, nums, ops, minus, error, u } = calculate(t)
      if (u !== 'VND') $('small.hint', t.parentNode).textContent = hint(n, u)
      if (ops.length) t.value = (minus ? '-' : '') + nums.map((x, k) => `${UNITS[u].dec ? x : num(digits(x))}${ops[k] ? ` ${ops[k]}` : ''}`).join(' ')
      else if (UNITS[u].dec) t.value = t.value.replace(/[^\d.,-]/g, '')
      else t.value = n ? num(n) : t.value.trim() === '-' && t.dataset.money === 'neg' ? '-' : t.value && /\d/.test(t.value) ? '0' : ''
      showSum(t, error || (nums.length > 1 ? `= ${plain(n, u)}` : ''), ops.length > 0)
      const at = Math.max(0, t.value.length - tail)
      if (document.activeElement === t) t.setSelectionRange(at, at)
      if (equal) settle(t)
      keypad?.draw()
    }
    change(e)
  })
  el.addEventListener('focusin', e => { if (e.target.dataset.money != null) openPad(e.target) })
  // Bấm nút trong ô tiền thì vẫn ở trong ô; rời hẳn ô thì phép tính gọn lại thành kết quả.
  el.addEventListener('mousedown', e => { if (e.target.closest('.f.amt button')) e.preventDefault() })
  el.addEventListener('focusout', e => {
    if (e.target.dataset.money == null) return
    if (!e.target.closest('.f').contains(e.relatedTarget)) settle(e.target)
    keypad?.leave()
  })
}
/** Kết quả tạm hiện cạnh nhãn của ô, để thấy trước khi bấm bằng. */
function showSum(i, text, on) {
  i.classList.toggle('sums', on)
  const label = $('small', i.parentNode)
  if (text) label.dataset.sum = text; else delete label.dataset.sum
}
function settle(i) {
  const { n, ops, error, u } = calculate(i)
  if (!ops.length || error) return
  i.value = typed(n, u); showSum(i, '', false)
}
/** Sửa chữ trong ô tiền rồi báo `input`, đi chung một đường với gõ bằng bàn phím thật. */
function typeIn(i, text, from = 0, to = i.value.length) {
  i.focus()
  i.setRangeText(text, from, to, 'end'); i.dispatchEvent(new Event('input', { bubbles: true }))
}

/** Bàn phím số tiền của app, thay bàn phím của máy vì ở đó không thêm được phép tính. Mỗi lúc chỉ một, nằm trên nút Lưu. */
let keypad = null
const closePad = () => keypad?.close()
function openPad(input) {
  if (keypad?.input === input) return keypad.stay()
  closePad()
  const el = document.createElement('div'), page = input.closest('.page')
  const key = (v, label = v, cls = '') => h`<button tabindex="-1" data-p="${v}" class="${cls}" aria-label="${label}">${v === 'del' ? icon('delete') : v}</button>`
  el.className = 'keypad'
  el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Bàn phím số tiền')
  el.innerHTML = h`${key('C', 'Xoá hết', 'op')}${key('÷', 'Chia', 'op')}${key('×', 'Nhân', 'op')}${key('del', 'Xoá một số', 'op')}
    ${key('7')}${key('8')}${key('9')}${key('−', 'Trừ', 'op')}${key('4')}${key('5')}${key('6')}${key('+', 'Cộng', 'op')}
    ${key('1')}${key('2')}${key('3')}<button tabindex="-1" data-p="done" class="done"></button>${key('0')}${key('000', 'Ba số không')}${UNITS[input.dataset.unit || 'VND'].dec ? key(',', 'Dấu phẩy') : key('00', 'Hai số không')}`
  const press = k => {
    const { value: v, selectionStart: a, selectionEnd: b } = input
    if (k === 'C') return typeIn(input, '')
    if (k === 'done') return calculate(input).ops.length ? finish() : input.blur()
    // Dấu ngăn hàng nghìn và khoảng trắng do app tự thêm, nên xoá thì xoá luôn tới con số hay phép tính đứng trước.
    if (k === 'del') return typeIn(input, '', a < b ? a : v.slice(0, a).search(input.dataset.unit ? /[\d.,+−×÷-][^\d.,+−×÷-]*$/ : /[\d+−×÷-][^\d+−×÷-]*$/), b)
    if (/^0+$/.test(k) && k.length > 1 && !/\d$/.test(v.slice(0, a))) return
    typeIn(input, k, a, b)
  }
  const finish = () => { const { error } = calculate(input); error ? toast(error, true) : settle(input); keypad.draw() }
  // Nhận ngay lúc chạm để gõ nhanh bằng hai ngón không sót số. Riêng phím đóng chờ nhấc tay, kẻo lần bấm rơi vào thứ nằm bên dưới.
  let touched = false
  el.addEventListener('pointerdown', e => { const k = e.target.closest('button')?.dataset.p; touched = !!k && k !== 'done' && !e.button; if (touched) press(k) })
  el.addEventListener('click', e => { const k = e.target.closest('button')?.dataset.p; if (k && !touched) press(k); touched = false })
  el.addEventListener('mousedown', e => e.preventDefault())
  // Nút lùi của Android cất bàn phím trước, không đóng cả biểu mẫu đang nhập dở.
  const watcher = !pc() && 'CloseWatcher' in window ? new CloseWatcher() : null
  let timer
  keypad = {
    input,
    draw() { const on = calculate(input).ops.length > 0, b = $('.done', el); b.textContent = on ? '=' : 'Xong'; b.setAttribute('aria-label', on ? 'Bằng' : 'Cất bàn phím') },
    stay() { clearTimeout(timer) },
    // Chờ lần bấm đang dở xong hẳn rồi mới cất, kẻo nội dung xê dịch ngay dưới ngón tay.
    leave() { clearTimeout(timer); timer = setTimeout(() => { if (document.activeElement !== input) this.close() }, 150) },
    close() { clearTimeout(timer); keypad = null; watcher?.destroy(); el.remove() },
  }
  const mine = keypad
  if (watcher) watcher.onclose = () => { if (keypad === mine) { closePad(); input.blur() } }
  keypad.draw()
  $(page ? '.body' : '#tab', page || document).after(el)
  input.closest('.f').scrollIntoView({ block: 'nearest' })
}
const common = {
  back: () => back(),
  date: (_, b) => openDate(b.closest('.date')),
  tx: id => openTx(Number(id)),
  wallets: () => walletList(),
  assets: () => assetsPage(),
  deposits: () => depositList(),
  deposit: id => depositPage(Number(id)),
  rates: () => ratesPage(),
  search: () => searchPage(),
  report: () => reportPage(),
  bills: () => scheduleList('bill'),
  bill: id => askSchedule(id),
  net: () => netPage(),
  neg: (_, b) => { const i = $('input', b.closest('.f')), n = -readMoney(i); typeIn(i, n ? typed(n, i.dataset.unit || 'VND') : '') },
  redraw: async () => { await sync(); await Promise.all([drawTab(), ...stack.map(paint)]) },
}

/** Vẽ lại tab hiện tại và mọi trang đang mở. */
async function refresh() {
  await sync()
  await Promise.all([drawTab(), ...stack.filter(p => !p.form).map(paint)])
}
/** Lưu, đóng trang biểu mẫu, rồi cập nhật phần bên dưới. Chặn bấm hai lần. */
let busy = false
async function commit(path, method, body, msg, close = 1) {
  if (busy) return toast('Đang lưu, chờ một chút')
  busy = true
  const b = $('footer [data-a=save]', stack.at(-1)?.el), label = b?.textContent
  // Lưu trên máy là xong ngay; chỉ khi phải chờ máy chủ mới đổi chữ trên nút.
  const slow = setTimeout(() => { if (b) b.textContent = 'Đang lưu…' }, 300)
  try {
    await api(path, method, body)
    if (close) await back(close)
    await refresh()
    if (msg) toast(msg)
  } finally { busy = false; clearTimeout(slow); if (b) b.textContent = label; if (!local.on) quiet() }
}

function sheet(content, on = {}) {
  const d = $('#sheet')
  d.innerHTML = content
  return new Promise(ok => {
    d.onclick = e => {
      const b = e.target.closest('[data-a]')
      if (b) { d.close(); on[b.dataset.a]?.(b.dataset.v); ok(b.dataset.a) }
      else if (e.target === d) { d.close(); ok('') }
    }
    d.oncancel = () => ok('')
    // Đang khoá thì chờ mở khoá, kẻo hộp này nằm đè lên màn khoá.
    if (Lock.locked) Lock.free().then(() => d.showModal()); else d.showModal()
  })
}
const ask = async (title, text, label) =>
  await sheet(h`<h2>${title}</h2><p class="mute">${text}</p><button class="btn" data-a="yes" style="background:#c62f36">${label}</button><button class="btn soft" data-a="no">Huỷ</button>`) === 'yes'
const menu = items => sheet(h`${items.map(([ic, label], i) => h`<button class="f" data-a="${i}">${icon(ic)}<span class="m">${label}</span></button>`)}`,
  Object.fromEntries(items.map((x, i) => [i, () => guard(x[2])])))

// ---------- Mảnh dùng chung ----------
const seg = (a, cur, opts) => h`<div class="seg">${Object.entries(opts).map(([k, v]) => h`<button data-a="${a}" data-v="${k}" aria-pressed="${k === cur}">${v}</button>`)}</div>`
const empty = (ic, text) => h`<div class="empty">${icon(ic)}<p>${text}</p></div>`
const tone = n => n < 0 ? 'red' : 'blue'

function txRow(t, showDate) {
  const c = cat(t.category_id), ev = S.events.find(e => e.id === t.event_id)
  const sub = [showDate && nice(t.date), t.note, t.person && `với ${t.person}`, ev && ev.name].filter(Boolean).join(' · ')
  return h`<button class="row ${t.exclude ? 'ghosted' : ''}" data-a="tx" data-v="${t.id}">${dot(c)}<span class="m"><p>${c.name}</p>${sub && h`<p class="mute">${sub}</p>`}</span><span class="e ${tone(c.flow)}">${money(t.amount, unitOf(t.wallet_id))}</span></button>`
}
function byDay(rows, ending, u) {
  const days = new Map()
  for (const t of rows) days.has(t.date) ? days.get(t.date).push(t) : days.set(t.date, [t])
  let run = ending
  return [...days].map(([d, ts]) => {
    const net = ts.reduce((n, t) => n + flow(t, u), 0), bal = run
    run -= net
    const g = gap(today(), d)
    return h`<div class="card" id="d${d}"><div class="day"><b>${day(d).getDate()}</b><div>${g === 0 ? 'Hôm nay' : g === -1 ? 'Hôm qua' : WD[day(d).getDay()]}<br><span class="mute">tháng ${day(d).getMonth() + 1}, ${day(d).getFullYear()}</span></div><div><strong>${signed(net, u)}</strong>${ending != null && pref('daily') === '1' && h`<br><span class="mute">Còn ${money(bal, u)}</span>`}</div></div>${ts.map(t => txRow(t))}</div>`
  })
}
const walletRow = (w, tail) => h`<button class="row" data-a="pick" data-v="${w.id}">${dot(w)}<span class="m"><p>${w.name}</p><p class="mute">${w.locked > 0 ? `Dùng được ${money(w.balance - w.locked, w.unit)}` : money(w.balance, w.unit)}</p></span>${tail}</button>`

/** Gộp tổng theo nhóm con vào nhóm cha. */
function roll(cats, kind) {
  const m = new Map()
  for (const x of cats) {
    const c = cat(x.category_id)
    if (c.kind !== kind) continue
    const id = c.parent_id || c.id, r = m.get(id) || { id, total: 0, count: 0 }
    r.total += x.total; r.count += x.count; m.set(id, r)
  }
  return [...m.values()].sort((a, b) => b.total - a.total)
}

// ---------- Biểu đồ ----------
function lineChart(cur, avg, len, color) {
  const W = 320, H = 130, top = Math.max(1, ...cur, ...avg)
  const x = i => len < 2 ? 0 : i / (len - 1) * (W - 44), y = v => H - 18 - v / top * (H - 34)
  const path = a => a.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')
  const last = cur.length - 1
  return h`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Luỹ kế tháng này so với trung bình 3 tháng trước">
    <path d="M0 ${y(0)}H${W - 44}M0 ${y(top)}H${W - 44}" stroke="var(--line)"/>
    <text x="${W}" y="${y(top) + 4}" text-anchor="end">${S.hide ? '••' : short(top)}</text><text x="${W}" y="${y(0) + 4}" text-anchor="end">0</text>
    <text x="0" y="${H - 2}">1</text><text x="${W - 44}" y="${H - 2}" text-anchor="end">${len}</text>
    <path d="${path(avg)}" fill="none" stroke="var(--mute)" stroke-width="2" stroke-dasharray="4 4"/>
    <path d="${path(cur)}L${x(last)} ${y(0)}L0 ${y(0)}Z" fill="${color}" opacity=".12"/>
    <path d="${path(cur)}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="${x(last)}" cy="${y(cur[last])}" r="4" fill="${color}"/></svg>`
}
function barChart(bars, u) {
  const W = 320, H = 150, top = Math.max(1, ...bars.flatMap(b => [b.income, b.expense]))
  const slot = W / bars.length, bw = Math.min(14, slot / 2 - 2), y = v => (H - 30) * v / top
  const every = Math.ceil(bars.length / 6)
  return h`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Thu và chi theo thời gian"><path d="M0 ${H - 18}H${W}" stroke="var(--line)"/><text x="0" y="9">${S.hide ? '••' : short(top, u)}</text>${bars.map((b, i) => {
    const m = slot * i + slot / 2
    return h`<rect x="${m - bw - 1}" y="${H - 18 - y(b.income)}" width="${bw}" height="${y(b.income)}" rx="2" fill="var(--blue)"/><rect x="${m + 1}" y="${H - 18 - y(b.expense)}" width="${bw}" height="${y(b.expense)}" rx="2" fill="var(--red)"/>${i % every === 0 && h`<text x="${m}" y="${H - 3}" text-anchor="middle">${b.label}</text>`}`
  })}</svg>`
}

// ---------- So với các kỳ trước ----------
const NOUN = { week: 'tuần', month: 'tháng', quarter: 'quý', year: 'năm' }
/** Báo cáo của một kỳ, kèm mức trung bình của 3 kỳ trước (theo năm thì 1 năm trước).
 *  Kỳ đang chạy dở chỉ so với cùng số ngày đầu của kỳ trước, kẻo giữa tháng lúc nào cũng thấy "ít hơn". */
async function versus(mode, off, wallet, brief) {
  const r = range(mode, off), t = today(), done = r.to <= t, days = gap(r.from, t)
  const prev = Array.from({ length: mode === 'year' ? 1 : 3 }, (_, i) => range(mode, off - 1 - i))
  const until = p => { const d = plus(p.from, days); return done || d > p.to ? p.to : d }
  const [rep, ...old] = await Promise.all([report(r.from, r.to, wallet, brief), ...prev.map(p => report(p.from, until(p), wallet, true))])
  // Kỳ trước khi bắt đầu dùng sổ thì không tính vào trung bình.
  while (old.length && !old.at(-1).days.length) old.pop()
  const n = old.length, avg = k => n ? Math.round(old.reduce((a, o) => a + o.flows[k], 0) / n) : 0
  return { r, rep, n, was: old.flatMap(o => o.categories.map(x => ({ ...x, total: x.total / n }))), income: avg('income'), expense: avg('expense'),
    base: n > 1 ? `trung bình ${n} ${NOUN[mode]} trước` : `${NOUN[mode]} trước`, note: done ? '' : ', tính đến cùng ngày' }
}
/** Ghép số kỳ này với mức các kỳ trước theo từng nhóm; nhóm kỳ này không có khoản nào vẫn hiện. */
function pairUp(now, was) {
  const m = new Map(now.map(x => [x.id, { ...x, was: 0 }]))
  for (const x of was) m.has(x.id) ? m.get(x.id).was = Math.round(x.total) : m.set(x.id, { id: x.id, total: 0, count: 0, was: Math.round(x.total) })
  return [...m.values()].sort((a, b) => b.total - a.total || b.was - a.was)
}
const nearly = (now, was) => Math.abs(now - was) <= was * .01
const shift = (now, was, u) => nearly(now, was) ? 'gần như không đổi' : `${now > was ? '▲ thêm' : '▼ bớt'} ${money(Math.abs(now - was), u)}`
/** Mỗi nhóm một thanh: độ dài là kỳ này, vạch đứng là mức các kỳ trước. */
function vsRows(rows, v, u, color, name = x => cat(x.id).name, tap = true) {
  const top = Math.max(1, ...rows.flatMap(x => [x.total, x.was])), sum = rows.reduce((n, x) => n + x.total, 0)
  const legend = v.n > 0 && h`<p class="mute"><i class="key" style="background:${color}"></i>${v.r.label} &nbsp; <i class="key tick"></i>${v.base[0].toUpperCase() + v.base.slice(1)}${v.note}</p>`
  return h`${legend}${rows.map(x => {
    const inner = h`${dot(cat(x.id))}<span class="m"><span class="vs"><span>${name(x)}</span><b>${money(x.total, u)}</b></span><span class="vb"><i style="width:${x.total / top * 100}%;background:${color}"></i>${v.n > 0 && x.was > 0 && h`<u style="left:${x.was / top * 100}%"></u>`}</span><span class="vs mute"><span>${v.n ? shift(x.total, x.was, u) : `${x.count} giao dịch`}</span><span>${sum > 0 && `${Math.round(x.total / sum * 100)}%`}</span></span></span>`
    return tap ? h`<button class="row" data-a="cat" data-v="${x.id}">${inner}</button>` : h`<div class="row">${inner}</div>`
  })}`
}

// ---------- Tab: Tổng quan ----------
const tabs = {}
tabs.home = {
  async load() {
    const now = range('month', 0), t = today()
    const prev = [-1, -2, -3].map(o => range('month', o))
    const [rep, week, ...old] = await Promise.all([report(now.from, t, 0, true), report(range('week', 0).from, t, 0, true), ...prev.map(p => report(p.from, p.to, 0, true)), api(`/api/transactions?to=${t}&limit=5`)])
    const recent = old.pop()
    this.d = { now, rep, week, old: old.map((r, i) => ({ r, from: prev[i].from })), recent }
  },
  body() {
    const { now, rep, week, old, recent } = this.d, k = ui.trend
    const len = gap(now.from, now.to) + 1, upto = gap(now.from, today()) + 1
    const cum = (r, from, n) => {
      const a = Array(n).fill(0)
      for (const d of r.days) a[Math.min(gap(from, d.date), n - 1)] += d[k]
      for (let i = 1; i < n; i++) a[i] += a[i - 1]
      return a
    }
    const cur = cum(rep, now.from, upto), olds = old.map(o => cum(o.r, o.from, len))
    const avg = Array.from({ length: len }, (_, i) => olds.reduce((n, a) => n + a[i], 0) / 3)
    const diff = avg[upto - 1] ? Math.round((cur[upto - 1] / avg[upto - 1] - 1) * 100) : null
    const src = ui.top === 'week' ? week : rep, top = roll(src.categories, 'expense').slice(0, 3)
    const bills = dueBills(), assets = assetGroups().list, held = k => assets.find(x => x.key === k).value
    return h`<div class="top"><div><p class="big">${money(total())}<button class="ic" style="display:inline-grid;vertical-align:middle" data-a="hide" aria-label="${S.hide ? 'Hiện' : 'Ẩn'} số tiền">${icon(S.hide ? 'eye-off' : 'eye')}</button></p>${held('save') > 0 && h`<p class="mute">Dùng được ${money(held('cash'))}<br>Đang gửi ${money(held('save'))}</p>`}<button class="link" data-a="assets" style="padding:0">Tổng tài sản, xem chi tiết</button></div>
      <button class="ic" data-a="search" aria-label="Tìm giao dịch">${icon('search')}</button><button class="ic" data-a="bills" aria-label="Hoá đơn sắp đến hạn">${icon('bell')}${bills.length > 0 && h`<b>${bills.length}</b>`}</button></div>
      ${backupLate() && h`<div class="card"><button class="f" data-a="settings">${icon('circle-alert')}<span class="m red">${backupLate()}<small>Bấm để xem chi tiết</small></span>${icon('chevron-right')}</button></div>`}
      ${noticeCards()}${dueCards()}${billCards()}${depositNews()}
      <div class="cols"><section><div class="cap"><h2>Ví của tôi</h2><button class="link" data-a="wallets">Xem tất cả</button></div>
      <div class="card">${active().slice(0, pc() ? 6 : 3).map(w => h`<button class="row" data-a="wallet" data-v="${w.id}">${dot(w)}<span class="m"><p>${w.name}</p>${savedNote(w)}</span>${walletMoney(w)}</button>`)}</div>
      </section><section><div class="cap"><h2>Báo cáo tháng này</h2><button class="link" data-a="report">Xem báo cáo</button></div>
      <div class="card pad"><div class="two"><button class="red" data-a="trend" data-v="expense" aria-pressed="${k === 'expense'}"><span class="mute">Tổng đã chi</span><strong>${money(rep.flows.expense)}</strong></button><button class="blue" data-a="trend" data-v="income" aria-pressed="${k === 'income'}"><span class="mute">Tổng thu</span><strong>${money(rep.flows.income)}</strong></button></div>
        <div style="padding-top:16px">${lineChart(cur, avg, len, k === 'expense' ? 'var(--red)' : 'var(--blue)')}</div>
        <p class="mute" style="margin-top:8px">${diff == null ? 'Nét đứt là trung bình 3 tháng trước, sẽ có khi đủ dữ liệu.' : diff === 0 ? 'Bằng mức trung bình 3 tháng trước.' : `${diff > 0 ? 'Cao' : 'Thấp'} hơn ${Math.abs(diff)}% so với trung bình 3 tháng trước (nét đứt).`}</p></div>
      </section><section><div class="cap"><h2>Chi nhiều nhất</h2></div>
      <div class="card">${seg('top', ui.top, { week: 'Tuần', month: 'Tháng' })}${top.length ? top.map(r => h`<button class="row" data-a="cat" data-v="${r.id}">${dot(cat(r.id))}<span class="m"><p>${cat(r.id).name}</p><p class="mute">${money(r.total)}</p></span><b class="red">${Math.round(r.total / src.flows.expense * 100)}%</b></button>`) : empty('chart-pie', 'Chưa có khoản chi nào trong thời gian này')}</div>
      </section><section><div class="cap"><h2>Giao dịch gần đây</h2><button class="link" data-a="go" data-v="book">Xem tất cả</button></div>
      <div class="card">${recent.length ? recent.map(t => txRow(t, true)) : empty('notebook-text', 'Bấm dấu + để ghi khoản đầu tiên')}</div></section></div>`
  },
  on: {
    ...noticeOn,
    hide: () => { localStorage.hide = S.hide ? '' : '1'; pushHide().catch(e => console.warn(e.message)); return refresh() },
    wallet: id => { ui.wallet = Number(id); ui.off = 0; return go('book') },
    trend: k => { ui.trend = k; return drawTab() },
    top: k => { ui.top = k; return drawTab() },
    go: t => go(t),
    settings: () => settingsPage(),
    cat: id => catPage(Number(id), ui.top, 0, 0),
  },
}

// ---------- Tab: Sổ giao dịch ----------
const FUTURE = 1
/** Số kỳ xem được, kể cả kỳ hiện tại. */
const bookSpan = () => ui.mode === 'year' ? 6 : 18
tabs.book = {
  async load() {
    const r = this.r = ui.off === FUTURE ? { from: plus(today(), 1), to: '2199-12-31', label: 'Tương lai' } : range(ui.mode, ui.off)
    // Hiệu ứng trượt không chạy khi màn hình tắt, nên chỉ chờ nó một lúc ngắn.
    // Số dư đầu, số dư cuối phải cộng cả sổ mới ra, nên chỉ hỏi khi Cài đặt bảo hiện.
    const plain = pref('overview') !== 'balance' && pref('daily') !== '1'
    const [rows, rep] = await Promise.all([list(r.from, r.to, ui.wallet), report(r.from, r.to, ui.wallet, plain), Promise.race([this.leaving, new Promise(ok => setTimeout(ok, 250))])])
    Object.assign(this, { rows, rep })
  },
  body() {
    const w = wal(ui.wallet), u = w?.unit, { rows, rep, r } = this, f = rep.flows
    const offs = [...Array(bookSpan()).keys()].map(i => -i).reverse()
    const month = ui.mode === 'month' && ui.off !== FUTURE
    const ahead = ui.off === FUTURE ? S.schedules.filter(s => s.next_date && (!ui.wallet || s.wallet_id === ui.wallet)) : []
    return h`<div class="head"><div class="top"><span class="ic"></span><div class="mid">${w?.locked > 0 ? h`<p class="mute">Dùng được</p><p class="big ${w.balance < w.locked ? 'red' : ''}">${money(w.balance - w.locked, u)}</p><p class="mute">Số dư ${money(w.balance, u)}</p>` : h`<p class="mute">Số dư</p><p class="big">${money(w ? w.balance : total(), u)}</p>`}</div><button class="ic" data-a="more" aria-label="Thêm lựa chọn">${icon('ellipsis-vertical')}</button></div>
      <div style="text-align:center;padding:0 16px 8px"><button class="pill" data-a="wallet">${w ? dot(w, 'sm') : icon('wallet')}${w ? w.name : 'Tổng các ví'}${icon('chevron-down')}</button></div>
      <div class="tabs">${offs.map(o => h`<button data-a="off" data-v="${o}" aria-pressed="${o === ui.off}">${range(ui.mode, o).label}</button>`)}<button data-a="off" data-v="1" aria-pressed="${ui.off === FUTURE}">Tương lai</button></div></div>
      ${w?.locked > 0 && savedCard(w)}
      <div class="split"><div><div class="sum">${pref('overview') === 'balance' ? h`<div><span class="mute">Số dư đầu</span><span>${money(rep.opening, u)}</span></div><div><span class="mute">Số dư cuối</span><span>${money(rep.ending, u)}</span></div>` : h`<div><span class="mute">Tiền vào</span><span class="blue">${money(f.inflow, u)}</span></div><div><span class="mute">Tiền ra</span><span class="red">${money(f.outflow, u)}</span></div>`}
        <div class="net">${signed(f.inflow - f.outflow, u)}</div>
        <div class="acts">${ui.off !== FUTURE && h`<button class="link" data-a="report">Xem báo cáo kỳ này</button>`}${month && !pc() && h`<button class="link" data-a="cal">${ui.cal ? 'Ẩn lịch' : 'Hiện lịch'}</button>`}</div></div>
      ${month && (ui.cal || pc()) && this.calendar()}</div><div class="txs">
      ${ahead.length > 0 && h`<div class="cap"><h2>Dự kiến từ lịch định kỳ và hoá đơn</h2></div><div class="card">${ahead.map(s => { const c = cat(s.category_id); return h`<button class="row ghosted" data-a="sched" data-v="${s.id}">${dot(c)}<span class="m"><p>${c.name}</p><p class="mute">${nice(s.next_date)}${s.note && ` · ${s.note}`}</p></span><span class="e ${tone(c.flow)}">${money(s.amount, unitOf(s.wallet_id))}</span></button>` })}</div>`}
      ${rows.length === 0 ? !ahead.length && empty('notebook-text', `Chưa có giao dịch nào trong ${r.label.toLowerCase()}`) : ui.byCat ? this.groups() : byDay(rows, rep.fx ? null : rep.ending, u)}</div></div>`
  },
  groups() {
    const m = new Map(), u = wal(ui.wallet)?.unit
    for (const t of this.rows) m.has(t.category_id) ? m.get(t.category_id).push(t) : m.set(t.category_id, [t])
    return [...m].map(([id, ts]) => [cat(id), ts, ts.reduce((n, t) => n + Math.abs(flow(t, u)), 0)]).sort((a, b) => b[2] - a[2]).map(([c, ts, sum]) =>
      h`<div class="card"><div class="day">${dot(c)}<div><strong style="font-size:16px">${c.name}</strong><br><span class="mute">${ts.length} giao dịch</span></div><div class="${tone(c.flow)}"><strong>${money(sum, u)}</strong></div></div>${ts.map(t => txRow(t, true))}</div>`)
  },
  calendar() {
    const u = wal(ui.wallet)?.unit, sum = {}, n = gap(this.r.from, this.r.to) + 1, lead = (day(this.r.from).getDay() + 6) % 7
    for (const t of this.rows) { const s = sum[t.date] ||= [0, 0]; s[flow(t, true) > 0 ? 0 : 1] += Math.abs(flow(t, u)) }
    return h`<div class="cal">${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(x => h`<span>${x}</span>`)}${Array(lead).fill(h`<i></i>`)}${[...Array(n).keys()].map(i => {
      const d = plus(this.r.from, i), s = sum[d]
      return h`<button data-a="jump" data-v="${d}" class="${d === today() ? 'now' : ''}" aria-label="${nice(d)}"><em>${i + 1}</em>${!S.hide && s && [s[0] > 0 && h`<span class="blue" style="padding:0">${short(s[0], u)}</span>`, s[1] > 0 && h`<span class="red" style="padding:0">${short(s[1], u)}</span>`]}</button>`
    })}</div>`
  },
  patch: true,
  after(el, patched) {
    keepBookView()
    const b = $('.tabs [aria-pressed=true]', el), box = $('.tabs', el)
    if (b) box.scrollTo({ left: b.offsetLeft - (box.clientWidth - b.offsetWidth) / 2, behavior: patched && !calm() ? 'smooth' : 'instant' })
  },
  /** Sang kỳ khác: chỉ danh sách giao dịch trượt đi rồi trượt vào, các phần khác đứng yên và đổi số tại chỗ. */
  async slide(to) {
    const way = Math.sign(to - ui.off)
    if (!way || calm()) { ui.off = to; return drawTab() }
    ui.off = to
    const gone = $('#tab .txs')?.animate({ transform: `translateX(${-way * 50}%)`, opacity: 0 }, { duration: 110, easing: 'ease-in', fill: 'forwards' })
    this.leaving = gone?.finished.catch(() => {})
    await drawTab()
    if (ui.off !== to) return // vuốt tiếp rồi, để lượt sau lo
    const txs = $('#tab .txs')
    txs?.getAnimations().forEach(x => x.cancel())
    txs?.animate([{ transform: `translateX(${way * 25}%)`, opacity: 0 }, {}], { duration: 190, easing: 'cubic-bezier(.2,.8,.3,1)' })
  },
  /** Vuốt ngang: `way` là 1 để sang kỳ sau, -1 để về kỳ trước. */
  swipe: {
    part: '.txs',
    can: way => ui.off + way <= FUTURE && ui.off + way > -bookSpan(),
    go: way => tabs.book.slide(ui.off + way),
  },
  on: {
    off: o => tabs.book.slide(Number(o)),
    cal: () => { ui.cal = !ui.cal; return drawTab() },
    jump: d => { const el = document.getElementById(`d${d}`); el ? el.scrollIntoView({ block: 'center', behavior: 'smooth' }) : openForm({ date: d }) },
    wallet: () => pickWallet(id => { ui.wallet = id; return drawTab() }, true),
    saved: id => walletPage(Number(id)),
    report: () => reportPage(ui.mode, ui.off, ui.wallet),
    sched: id => scheduleForm(S.schedules.find(s => s.id === Number(id))),
    newDeposit: id => depositForm({ wallet_id: Number(id) }),
    more: () => menu([
      ...(!ui.wallet || canSave(wal(ui.wallet)) ? [['piggy-bank', 'Mở sổ tiết kiệm', () => depositForm(ui.wallet ? { wallet_id: ui.wallet } : {})]] : []),
      ...(!ui.wallet && S.deposits.length ? [['landmark', 'Xem sổ tiết kiệm', depositList]] : []),
      ['calendar', 'Đổi khoảng thời gian', () => menu(Object.entries(MODES).map(([k, v]) => ['calendar-days', `Theo ${v.toLowerCase()}`, () => { ui.mode = k; ui.off = 0; return drawTab() }]))],
      [ui.byCat ? 'list' : 'layers', ui.byCat ? 'Xem theo ngày' : 'Xem theo nhóm', () => { ui.byCat = !ui.byCat; return drawTab() }],
      ['search', 'Tìm giao dịch', searchPage],
      ['arrow-left-right', 'Chuyển tiền giữa các ví', transferForm],
      ['scale', 'Điều chỉnh số dư', () => adjustForm(usualWallet().id)],
    ]),
  },
}

// ---------- Tab: Ngân sách ----------
const budgetTone = b => b.spent >= b.amount ? 'red' : b.spent >= b.amount * .75 ? 'amber' : ''
const spanName = b => b.period === 'custom' ? `${dmy(b.start_date).slice(0, 5)} – ${dmy(b.end_date).slice(0, 5)}` : range(b.period, 0).from === b.start_date ? range(b.period, 0).label : `${dmy(b.start_date)} – ${dmy(b.end_date)}`
const budgetName = b => b.category_id ? cat(b.category_id).name : 'Tất cả các nhóm chi'
const budgetDot = b => dot(b.category_id ? cat(b.category_id) : { icon: 'layers', color: '#1b8a3b' })
function budgetBar(b) {
  const pos = gap(b.start_date, today()) + .5, len = gap(b.start_date, b.end_date) + 1
  return h`<div class="bar"><i class="${budgetTone(b)}" style="width:${Math.min(100, b.spent / b.amount * 100)}%"></i>${pos >= 0 && pos <= len && h`<u style="left:${pos / len * 100}%" title="Hôm nay"></u>`}</div>`
}
const budgetRow = b => h`<button class="row" data-a="budget" data-v="${b.id}">${budgetDot(b)}<span class="m"><span style="display:flex;justify-content:space-between;gap:8px"><span>${budgetName(b)}</span><b>${money(b.amount)}</b></span>${budgetBar(b)}<span class="mute ${b.spent > b.amount ? 'red' : ''}" style="display:block;text-align:end">${b.spent > b.amount ? `Vượt ${money(b.spent - b.amount)}` : `Còn ${money(b.amount - b.spent)}`}</span></span></button>`

tabs.plan = {
  body() {
    const live = S.budgets.filter(b => ui.done ? b.end_date < today() : b.end_date >= today())
    const top = h`<div class="head"><div class="top"><div><p class="big" style="font-size:20px">${ui.done ? 'Ngân sách đã kết thúc' : 'Ngân sách đang chạy'}</p></div><button class="ic" data-a="more" aria-label="Thêm lựa chọn">${icon('ellipsis-vertical')}</button></div></div>`
    if (ui.done) return h`${top}<div style="height:12px"></div>${live.length ? h`<div class="card">${live.reverse().map(b => h`<p class="mute" style="padding-top:10px">${dmy(b.start_date)} – ${dmy(b.end_date)}</p>${budgetRow(b)}`)}</div>` : empty('piggy-bank', 'Chưa có ngân sách nào kết thúc')}`
    if (!live.length) return h`${top}${empty('piggy-bank', 'Đặt mức chi cho từng nhóm để biết mỗi ngày còn được tiêu bao nhiêu')}<div style="padding:0 24px"><button class="btn" data-a="new">Tạo ngân sách</button></div>`
    const groups = [...new Set(live.map(b => `${b.start_date}|${b.end_date}`))]
    const key = groups.includes(ui.budgetTab) ? ui.budgetTab : groups[0]
    const bs = live.filter(b => `${b.start_date}|${b.end_date}` === key)
    // Tổng: ưu tiên ngân sách "tất cả"; nếu không, nhóm con đã nằm trong nhóm cha thì không cộng lại.
    const all = bs.find(b => !b.category_id && !b.wallet_id)
    const count = all ? [all] : bs.filter(b => !(b.category_id && bs.some(p => p !== b && p.category_id === cat(b.category_id).parent_id && p.wallet_id === b.wallet_id)))
    const amount = count.reduce((n, b) => n + b.amount, 0), spent = count.reduce((n, b) => n + b.spent, 0)
    const left = amount - spent, p = Math.min(1, spent / amount), arc = Math.PI * 100
    const color = left <= 0 ? 'var(--red)' : p >= .75 ? 'var(--amber)' : 'var(--green)'
    return h`${top}${groups.length > 1 && h`<div class="tabs" style="background:var(--card)">${groups.map(g => h`<button data-a="tab" data-v="${g}" aria-pressed="${g === key}">${spanName(live.find(b => `${b.start_date}|${b.end_date}` === g))}</button>`)}</div>`}
      <div style="height:12px"></div>
      <div class="split"><div class="card gauge"><svg viewBox="0 0 220 116" aria-hidden="true"><path d="M10 110a100 100 0 0 1 200 0" fill="none" stroke="var(--line)" stroke-width="9" stroke-linecap="round"/>${p > 0 && h`<path d="M10 110a100 100 0 0 1 200 0" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${p * arc} 400"/>`}</svg>
        <div class="n"><p class="mute">${left >= 0 ? 'Bạn còn được chi' : 'Bạn đã chi vượt'}</p><p class="big" style="color:${left < 0 ? 'var(--red)' : 'var(--green-ink)'}">${money(Math.abs(left))}</p></div>
        <div class="stats"><div><strong>${S.hide ? '••' : short(amount)}</strong><span class="mute">Ngân sách</span></div><div><strong>${S.hide ? '••' : short(spent)}</strong><span class="mute">Đã chi</span></div><div><strong>${gap(today(), bs[0].end_date) + 1} ngày</strong><span class="mute">Còn lại</span></div></div>
        <button class="btn" data-a="new">Tạo ngân sách</button></div>
      <div class="card">${bs.map(budgetRow)}</div></div>`
  },
  on: {
    new: () => budgetForm(),
    tab: k => { ui.budgetTab = k; return drawTab() },
    budget: id => budgetPage(Number(id)),
    more: () => menu([
      ['plus', 'Tạo ngân sách', budgetForm],
      [ui.done ? 'piggy-bank' : 'archive', ui.done ? 'Ngân sách đang chạy' : 'Ngân sách đã kết thúc', () => { ui.done = !ui.done; return drawTab() }],
      ['calculator', 'Dự toán năm', bigPage],
    ]),
  },
}

// ---------- Tab: Tài khoản ----------
tabs.me = {
  body() {
    const ev = S.events.find(e => String(e.id) === S.set.travel)
    const item = (ic, label, a, v = '', note = '') => h`<button class="f" data-a="${a}" data-v="${v}">${icon(ic)}<span class="m">${label}${note && h`<small>${note}</small>`}</span>${icon('chevron-right')}</button>`
    const bills = dueBills().length
    return h`<div class="top"><div><p class="big">Tài khoản</p></div></div>
      <div class="cols"><div class="card">${item('wallet', 'Ví của tôi', 'wallets', '', `${active().length} ví`)}${item('coins', 'Tài sản', 'assets', '', 'Tiền mặt, ví, tiết kiệm, ngoại tệ, vàng trong một hình')}${item('piggy-bank', 'Sổ tiết kiệm', 'deposits', '', openDeposits().length ? `${openDeposits().length} sổ đang gửi` : '')}${item('trending-up', 'Tỷ giá và giá vàng', 'rates')}${item('folder-tree', 'Nhóm', 'cats')}</div>
      <div class="card">${item('receipt', 'Hoá đơn', 'bills', '', bills ? `${bills} hoá đơn đến hạn` : '')}${item('repeat', 'Giao dịch định kỳ', 'recurring')}${item('handshake', 'Sổ nợ', 'debts', '', dueSoon().length ? `${dueSoon().length} khoản tới hẹn` : '')}${item('calculator', 'Dự toán năm', 'plans', '', 'Khoản lớn của từng tháng, không đổi sổ thật')}</div>
      <div class="card">${item('party-popper', 'Sự kiện', 'events')}${item('plane', 'Chế độ du lịch', 'travel', '', ev ? `Đang bật cho ${ev.name}` : 'Đang tắt')}</div>
      <div class="card">${item('chart-column', 'Báo cáo', 'report')}<a class="f" href="/api/export.csv" download="so-chi-tieu.csv" style="color:inherit;text-decoration:none">${icon('file-down')}<span class="m">Xuất file CSV</span></a>${item('history', 'Lịch sử thay đổi', 'history')}${item('settings', 'Cài đặt', 'settings', '', backupLate() || '')}</div></div>`
  },
  on: {
    cats: () => categoryList(),
    recurring: () => scheduleList('recurring'),
    debts: () => debtList(),
    plans: () => bigPage(),
    events: () => eventList(),
    settings: () => settingsPage(),
    history: () => historyPage(),
    travel: async () => {
      if (S.set.travel) { await setting('travel', ''); await refresh(); return toast('Đã tắt chế độ du lịch') }
      return pickEvent(async id => { if (!id) return; await setting('travel', String(id)); await refresh(); toast('Giao dịch mới sẽ tự gắn vào sự kiện này') })
    },
  },
}

// ---------- Thêm / sửa giao dịch ----------
const signBtn = h`<button class="link" data-a="neg" aria-label="Đổi giữa số dương và số âm">±</button>`
const amountField = (n, label = 'Số tiền', opt = {}) => opt.unit && opt.unit !== 'VND' ? foreignField(n, label, opt) : h`<div class="f amt" style="--c:${opt.color || 'var(--ink)'}"><label><small>${label}</small><input name="${opt.name || 'amount'}" id="${opt.name || 'amount'}" type="text" inputmode="none" autocomplete="off" placeholder="0" data-money="${opt.neg ? 'neg' : ''}" value="${n ? num(n) : ''}"></label>${opt.neg && signBtn}<b class="mute">₫</b></div>`
const foreignField = (n, label, { unit: u, name = 'amount', neg, color = 'var(--ink)' }) => h`<div class="f amt" style="--c:${color}"><label><small>${label}</small><input name="${name}" id="${name}" type="text" inputmode="none" autocomplete="off" placeholder="0" data-unit="${u}" data-money="${neg ? 'neg' : ''}" value="${typed(n, u)}"><small class="hint">${hint(n, u)}</small></label>${neg && signBtn}${isGold(u) ? h`<button class="link" data-a="tael" aria-label="Đổi giữa chỉ và lượng">${ui.tael ? 'lượng' : 'chỉ'}</button>` : h`<b class="mute">${u}</b>`}</div>`
const pickField = (a, ic, label, value, none = '') => h`<button class="f" data-a="${a}">${ic instanceof Raw ? ic : icon(ic)}<span class="m"><small>${label}</small>${value ? value : h`<span class="none">${none}</span>`}</span>${icon('chevron-right')}</button>`
const textField = (ic, name, label, value, type = 'text', extra = '') => h`<div class="f">${icon(ic)}<label><small>${label}</small><input name="${name}" id="${name}" type="${type}" value="${value}" autocomplete="off" ${extra}></label></div>`
/** Ô ngày (`2026-12-31`) hay ô tháng (`2026-12`). Giá trị nằm ở ô ẩn, đổi thì ô ẩn báo `input` như mọi ô khác.
 *  Không dùng ô ngày của trình duyệt: nó viết ngày theo ngôn ngữ máy và mỗi nơi một kiểu lịch. */
const dateText = (v, kind) => !v ? h`<span class="none">${kind === 'month' ? 'Chọn tháng' : 'Chọn ngày'}</span>` : kind === 'month' ? monthText(v, true) : longDay(v)
const dateField = (ic, name, label, value, { kind = 'date', required = false, max = '' } = {}) => h`<div class="date" data-kind="${kind}" data-max="${max}" data-required="${required ? 1 : ''}"><button class="f" data-a="date" aria-expanded="false">${icon(ic)}<span class="m"><small>${label}</small><span>${dateText(value, kind)}</span></span>${icon('chevron-down')}</button><input type="hidden" name="${name}" id="${name}" value="${value}"></div>`
const monthField = (ic, name, label, value, opt) => dateField(ic, name, label, value, { ...opt, kind: 'month' })
const [MIN_YEAR, MAX_YEAR] = [1971, 2199]
/** Lịch đang mở, mỗi lúc chỉ một. Lịch bung ngay dưới ô: tháng, năm, ngày cùng một chỗ, bấm ngày là xong. */
let calendar = null
const closeDate = () => calendar?.close()
function openDate(box) {
  if (calendar?.box === box) return closeDate()
  closeDate()
  document.activeElement?.blur()
  const input = $('input', box), field = $('.f', box), { kind, max, required } = box.dataset, months = kind === 'month'
  let [y, m] = (input.value || max || today()).split('-').map(Number)
  const el = document.createElement('div'), limit = months ? max.slice(0, 7) : max, over = v => !!limit && v > limit.slice(0, v.length)
  const quick = [...(months ? [] : [[today(), 'Hôm nay'], [plus(today(), -1), 'Hôm qua']].filter(([d]) => !over(d))), ...(required ? [] : [['', 'Bỏ trống']])]
  el.className = 'picker'
  el.innerHTML = h`<div class="years">${quick.map(([v, label]) => h`<button class="pill" data-d="${v}">${label}</button>`)}<span></span><button class="ic" data-y="-1" aria-label="Năm trước">${icon('chevron-left')}</button><input inputmode="numeric" maxlength="4" autocomplete="off" aria-label="Năm" value="${y}"><button class="ic" data-y="1" aria-label="Năm sau">${icon('chevron-right')}</button></div><div class="grid"></div>`
  const draw = () => {
    const at = `${y}-${pad(m)}`, now = today()
    $('[data-y="-1"]', el).disabled = y <= MIN_YEAR
    $('[data-y="1"]', el).disabled = y >= MAX_YEAR || over(String(y + 1))
    const pick = months ? input.value : at
    const top = h`<div class="mon"><span>Tháng</span><div>${[...Array(12).keys()].map(i => { const v = `${y}-${pad(i + 1)}`; return h`<button data-m="${i + 1}" aria-label="Tháng ${i + 1}" aria-pressed="${v === pick}" class="${v === now.slice(0, 7) ? 'now' : ''}" ${over(v) ? 'disabled' : ''}>${i + 1}</button>` })}</div></div>`
    const count = new Date(y, m, 0).getDate(), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7
    $('.grid', el).innerHTML = h`${top}${!months && h`<div class="days">${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(x => h`<span>${x}</span>`)}${Array(lead).fill(h`<i></i>`)}${[...Array(count).keys()].map(i => { const v = `${at}-${pad(i + 1)}`; return h`<button data-d="${v}" aria-label="${longDay(v)}" aria-pressed="${v === input.value}" class="${v === now ? 'now' : ''}" ${over(v) ? 'disabled' : ''}>${i + 1}</button>` })}</div>`}`
  }
  const year = n => { y = Math.min(MAX_YEAR, Math.max(MIN_YEAR, n)); if (over(String(y))) y = Number(limit.slice(0, 4)); if (over(`${y}-${pad(m)}`)) m = Number(limit.slice(5, 7)) }
  const choose = v => {
    closeDate()
    field.focus({ preventScroll: true })
    if (v === input.value) return
    input.value = v
    $('.m span', field).innerHTML = put(dateText(v, kind))
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }
  el.onclick = e => {
    const b = e.target.closest('button')
    if (!b || b.disabled) return
    const { d, m: mon, y: step } = b.dataset
    if (d != null) return choose(d)
    if (step) { year(y + Number(step)); $('.years input', el).value = y; return draw() }
    if (months) return choose(`${y}-${pad(mon)}`)
    m = Number(mon); draw(); $(`[data-m="${m}"]`, el).focus({ preventScroll: true })
  }
  // Gõ thẳng năm cho ngày ở xa; đủ bốn số thì lịch đổi theo.
  const typing = $('.years input', el)
  typing.onfocus = () => typing.select()
  typing.oninput = e => { e.stopPropagation(); typing.value = typing.value.replace(/\D/g, ''); if (typing.value.length === 4) { year(Number(typing.value)); draw() } }
  typing.onchange = () => { typing.value = y }
  el.onkeydown = e => {
    if (e.key === 'Enter' && e.target === typing) { e.stopPropagation(); typing.blur() }
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], from = e.target.closest?.('.days button')?.dataset.d
    if (!step || !from) return
    e.preventDefault()
    const to = plus(from, step), [ty, tm] = to.split('-').map(Number)
    if (over(to) || ty < MIN_YEAR || ty > MAX_YEAR) return
    if (ty !== y || tm !== m) { y = ty; m = tm; typing.value = y; draw() }
    $(`.days [data-d="${to}"]`, el).focus()
  }
  // Nút lùi của Android đóng lịch trước, không đóng cả biểu mẫu đang nhập dở.
  const watcher = 'CloseWatcher' in window ? new CloseWatcher() : null
  calendar = { box, close() { calendar = null; watcher?.destroy(); el.remove(); field.setAttribute('aria-expanded', 'false') } }
  if (watcher) watcher.onclose = () => { if (calendar?.box === box) closeDate() }
  draw()
  box.append(el)
  field.setAttribute('aria-expanded', 'true')
  box.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}
const checkField = (name, label, on, note = '') => h`<div class="f"><label for="${name}">${label}${note && h`<small>${note}</small>`}</label><input type="checkbox" name="${name}" id="${name}" ${on ? 'checked' : ''}></div>`

/** Khung biểu mẫu: `m` là dữ liệu đang sửa, vẽ lại vẫn giữ giá trị đã gõ. */
function form(m, page) {
  page.form = true; page.close = true
  const again = page.again = () => paint(page)
  page.input = { ...Object.fromEntries(['amount', 'fee', 'opening', 'goal_amount', 'credit_limit', 'balance', 'received', 'opening_cost', 'principal', 'interest', 'price'].map(k => [k, i => { m[k] = readMoney(i); page.live?.(k) }])),
    ...Object.fromEntries(['name', 'note', 'person', 'phone', 'start', 'from_month', 'to_month', 'date', 'end_date', 'start_date', 'goal_date', 'until_date'].map(k => [k, i => { m[k] = i.value; page.live?.() }])),
    ...Object.fromEntries(['exclude', 'include_total', 'archived', 'repeats', 'finished'].map(k => [k, i => { m[k] = i.checked }])),
    ...Object.fromEntries(['every', 'max_count', 'due_day'].map(k => [k, i => { m[k] = Math.max(0, Math.floor(Number(i.value) || 0)) }])),
    ...Object.fromEntries(['period', 'freq', 'kind'].map(k => [k, i => { m[k] = i.value; again() }])), ...page.input }
  page.on = { tael: async (_, b) => { const { name } = $('input', b.closest('.f')); ui.tael = !ui.tael; await again(); $(`[name=${name}]`, page.el).focus() }, ...page.on }
  const { save } = page.on
  if (save) page.on.save = (...a) => {
    const bad = [...page.el.querySelectorAll('[data-money]')].map(i => calculate(i).error).find(Boolean)
    if (bad) throw Error(bad)
    return save.apply(page.on, a)
  }
  return open(page)
}
/** Đổi ví trong biểu mẫu: giữ con số người dùng đã gõ dù hai ví khác loại tiền. */
function moveTo(m, id) {
  const a = UNITS[unitOf(m.wallet_id)].scale, b = UNITS[unitOf(id)].scale
  m.wallet_id = id; m.amount = Math.round(m.amount / a * b)
}
const saveBtn = (label = 'Lưu') => h`<button class="btn" data-a="save">${label}</button>`

/** Có `done` thì không ghi vào sổ mà trả nội dung về cho trang gọi, dùng khi duyệt các khoản vừa nói. */
function openForm(init = {}, done) {
  if (!active().length) return toast('Hãy tạo ví trước')
  const m = { id: 0, wallet_id: usualWallet().id, category_id: 0, amount: 0, note: '', date: today(), person: '', phone: '', due: '', remind: 1, event_id: Number(S.set.travel) || 0, exclude: false, ref_id: 0, ...init }
  // Chỉ khoản chi mới nhập, để không tạo trùng lịch khi sửa.
  const canRepeat = () => !m.id && !done && !m.ref_id && (!m.category_id || cat(m.category_id).kind === 'expense')
  const page = {
    title: done ? 'Sửa khoản này' : m.id ? 'Sửa giao dịch' : 'Thêm giao dịch', more: !!(m.person || m.exclude || m.event_id),
    body() {
      const c = m.category_id ? cat(m.category_id) : null, w = wal(m.wallet_id), ev = S.events.find(e => e.id === m.event_id)
      const debt = c?.kind === 'debt'
      return h`<div class="card">${amountField(m.amount, 'Số tiền', { unit: w?.unit, color: c ? c.flow < 0 ? 'var(--red)' : 'var(--blue)' : '' })}
        ${m.ref_id ? h`<div class="f">${dot(c)}<span class="m"><small>Nhóm</small>${c.name}</span></div>` : pickField('cat', c ? dot(c) : 'circle-plus', 'Nhóm', c?.name, 'Chọn nhóm')}
        ${debt && h`${personField(['debt', 'repay'].includes(c.special) ? 'Người cho vay' : 'Người vay', m)}${textField('phone', 'phone', 'Số điện thoại (không bắt buộc)', m.phone, 'tel')}`}
        ${textField('message-square-text', 'note', 'Ghi chú', m.note)}${dateField('calendar', 'date', 'Ngày', m.date, { required: true })}${pickField('wallet', w ? dot(w) : 'wallet', 'Ví', w?.name, 'Chọn ví')}</div>
        ${canRepeat() && h`<div class="card">${checkField('repeats', 'Lặp lại hằng tháng', m.repeats, 'Tới ngày này tháng sau, app hiện lại để bạn chọn lưu hay bỏ qua')}</div>`}
        ${['debt', 'loan'].includes(c?.special) && h`<div class="card">${dateField('calendar-days', 'due', 'Hẹn trả ngày (không bắt buộc)', m.due)}${m.due && selectField('bell', 'remind', 'Nhắc', String(m.remind), REMIND)}</div>`}
        ${this.more ? h`<div class="card">${!debt && personField('Với ai', m, 'users')}${pickField('event', ev ? dot(ev) : 'party-popper', 'Sự kiện', ev?.name, 'Không có')}${checkField('exclude', 'Không tính vào báo cáo', m.exclude, 'Bỏ qua trong báo cáo và ngân sách')}</div>` : h`<div style="text-align:center"><button class="link" data-a="more">Thêm chi tiết</button></div>`}`
    },
    foot: () => saveBtn(done ? 'Xong' : 'Lưu'),
    after(el) { if (!this.seen && !m.id && !m.amount) $('#amount', el).focus(); this.seen = true },
    input: {
      due: i => { const had = !!m.due; m.due = i.value; if (had !== !!m.due) page.again() }, remind: i => { m.remind = Number(i.value) },
      // Gõ lại tên đã có thì điền luôn số của người đó.
      person: i => { m.person = i.value; const p = people().find(x => x.phone && fold(x.name) === fold(i.value.trim())), el = $('#phone', page.el); if (p && el && !m.phone) el.value = m.phone = p.phone },
    },
    on: {
      cat: () => pickCategory(id => { m.category_id = id; page.again() }),
      contact: async () => { await pickContact(m, cat(m.category_id)?.kind === 'debt'); page.again() },
      wallet: () => pickWallet(id => { moveTo(m, id); page.again() }),
      event: () => pickEvent(id => { m.event_id = id; page.again() }),
      more() { page.more = true; page.again() },
      async save() {
        const { repeats, ...t } = m
        if (done) { await back(); return done(t) }
        const again = repeats && canRepeat()
        if (busy || !again) return commit('/api/transactions', 'POST', t, m.id ? 'Đã sửa giao dịch' : 'Đã thêm giao dịch')
        await commit('/api/transactions', 'POST', t, '')
        // Đã có lịch y hệt thì thôi, kẻo tháng sau hiện hai lần.
        if (S.schedules.some(s => s.kind === 'bill' && s.next_date && s.category_id === t.category_id && s.amount === t.amount && s.wallet_id === t.wallet_id && fold(s.note) === fold(t.note))) return toast('Đã thêm giao dịch. Hoá đơn này đã có lịch lặp lại')
        await commit(`/api/schedules?today=${today()}`, 'POST', { id: 0, kind: 'bill', wallet_id: t.wallet_id, category_id: t.category_id, amount: t.amount, note: t.note, freq: 'month', every: 1, start_date: t.date, until_date: '', max_count: 0 }, 'Đã thêm, tháng sau app sẽ hiện lại', 0)
      },
    },
  }
  return form(m, page)
}

async function openTx(id) {
  let t, rows, log = []
  return open({
    title: 'Chi tiết giao dịch', close: true,
    async load() { [rows, log] = await Promise.all([listOf('tx', id), api(`/api/history?id=${id}`)]); t = rows.find(x => x.id === id) },
    side: () => t ? h`<button class="ic" data-a="edit" aria-label="Sửa">${icon('pencil')}</button>` : h`<span class="ic"></span>`,
    body() {
      if (!t) return empty('circle-alert', 'Giao dịch này đã được xoá')
      const c = cat(t.category_id), w = wal(t.wallet_id), u = unitOf(t.wallet_id), ev = S.events.find(e => e.id === t.event_id), debt = S.debts.find(d => d.id === t.id)
      const pays = rows.filter(x => x.ref_id === id), legs = t.group_id ? rows.filter(x => x.group_id === t.group_id && x.id !== id) : []
      return h`<div class="card pad"><div style="display:flex;gap:14px;align-items:center">${dot(c)}<div><p>${c.name}</p><p class="big ${tone(c.flow)}">${money(t.amount, u)}</p>${u !== 'VND' && h`<p class="mute">${t.vnd ? `Trị giá ${money(t.vnd)} vào ngày đó` : 'Chưa có giá để quy ra đồng'}</p>`}</div></div></div>
        <div class="card">${[['message-square-text', t.note], ['calendar', nice(t.date)], ['wallet', w?.name], ['user', t.person], ['phone', t.phone && phoneText(t.phone)], ['calendar-days', debt?.due && debt.paid < debt.amount && dueText(debt)[0]], ['party-popper', ev?.name], ['scale', swapRate(t, legs)], ['eye-off', t.exclude && 'Không tính vào báo cáo'], ['circle-user', t.author && `${nameOf(t.author)} ghi lúc ${when(t.created)}`]].filter(x => x[1]).map(([i, v]) => h`<div class="f">${icon(i)}<span class="m">${v}</span></div>`)}</div>
        ${debt && h`<div class="card pad"><div class="sum" style="padding:0;margin:0"><div><span class="mute">${debt.special === 'debt' ? 'Đã trả' : 'Đã thu'}</span><span>${money(debt.paid, u)}</span></div><div><span class="mute">Còn lại</span><b>${money(debt.amount - debt.paid, u)}</b></div></div><div class="bar"><i style="width:${debt.paid / debt.amount * 100}%"></i></div>${debt.paid < debt.amount && h`<button class="btn soft" data-a="pay" style="margin-top:12px">${debt.special === 'debt' ? 'Trả nợ' : 'Thu nợ'}</button>`}</div>`}
        ${pays.length + legs.length > 0 && h`<div class="cap"><h2>Giao dịch liên quan</h2></div><div class="card">${[...pays, ...legs].map(x => txRow(x, true))}</div>`}
        ${log.length > 0 && h`<div class="cap"><h2>Đã sửa ${log.length} lần</h2></div><div class="card">${log.map(changeRow)}</div>`}
        <div class="card pad">${!t.group_id && !t.ref_id && !t.deposit_id && h`<button class="btn soft" data-a="copy">Nhân bản</button>`}<button class="btn bad" data-a="del">Xoá giao dịch</button></div>`
    },
    on: {
      edit: () => t.group_id ? editTransfer(rows.filter(x => x.group_id === t.group_id)) : openForm({ ...t }),
      copy: () => openForm({ ...t, id: 0, date: today() }),
      pay: () => payDebt(S.debts.find(d => d.id === id)),
      version: v => restoreVersion(log.find(x => x.id === Number(v))),
      async del() {
        const text = t.group_id ? 'Cả hai đầu chuyển tiền và phí sẽ bị xoá.' : rows.some(x => x.ref_id === id) ? 'Các lần trả của khoản nợ này cũng bị xoá theo.' : 'Số dư ví và báo cáo sẽ được tính lại.'
        if (await ask('Xoá giao dịch này?', text, 'Xoá')) await commit(`/api/transactions/${id}`, 'DELETE', null, 'Đã xoá giao dịch')
      },
    },
  })
}
/** Một dòng lịch sử: ai làm, lúc nào, và giao dịch trước lúc đó ra sao. Bấm vào để lấy lại bản đó. */
function changeRow(x) {
  const o = JSON.parse(x.old), c = cat(o.category_id), did = { delete: 'xoá', late: 'sửa, nhưng bản kia được giữ' }[x.op] || 'sửa'
  return h`<button class="row" data-a="version" data-v="${x.id}">${dot(c)}<span class="m"><p>${nameOf(x.actor) || 'Không rõ'} ${did}</p><p class="mute">${when(x.at)}</p><p class="mute">${[{ delete: 'Đã xoá', late: 'Bản không được giữ' }[x.op] || 'Trước đó', c.name, dmy(o.date), wal(o.wallet_id)?.name, o.note].filter(Boolean).join(' · ')}</p></span><span class="e ${tone(c.flow)}">${money(o.amount, unitOf(o.wallet_id))}</span></button>`
}
async function restoreVersion(x) {
  const o = JSON.parse(x.old), gone = x.op === 'delete'
  const r = await sheet(h`<h2>${gone ? 'Khôi phục giao dịch đã xoá?' : 'Dùng lại bản này?'}</h2><p class="mute">${[cat(o.category_id).name, money(o.amount, unitOf(o.wallet_id)), dmy(o.date), o.note].filter(Boolean).join(', ')}. ${gone ? 'Giao dịch trở lại sổ, cùng các khoản đi kèm bị xoá cùng lúc.' : 'Bản đang có sẽ được cất vào lịch sử.'}</p><button class="btn" data-a="yes">${gone ? 'Khôi phục' : 'Dùng bản này'}</button><button class="btn soft" data-a="no">Huỷ</button>`)
  if (r === 'yes') await commit('/api/history/restore', 'POST', { row_id: x.row_id, at: x.at, op: x.op }, gone ? 'Đã khôi phục' : 'Đã dùng lại bản cũ', 0)
}
function historyPage() {
  let log = []
  return open({
    title: 'Lịch sử thay đổi',
    async load() { log = await api('/api/history') },
    body: () => log.length ? h`<p class="mute" style="padding:12px 16px">200 lần sửa và xoá giao dịch gần nhất. Bấm vào một dòng để lấy lại bản đó.</p><div class="card">${log.map(changeRow)}</div>` : empty('history', 'Chưa có giao dịch nào bị sửa hay xoá'),
    on: { version: v => restoreVersion(log.find(x => x.id === Number(v))) },
  })
}
const payDebt = d => openForm({ category_id: special(d.special === 'debt' ? 'repay' : 'collect').id, ref_id: d.id, amount: d.amount - d.paid, person: d.person, phone: d.phone, wallet_id: wal(d.wallet_id)?.archived ? active().find(w => w.unit === unitOf(d.wallet_id))?.id || d.wallet_id : d.wallet_id })

// ---------- Trang chọn ----------
function pickWallet(done, all) {
  return open({
    title: 'Chọn ví', close: true,
    body: () => h`${all && h`<div class="card"><button class="row" data-a="pick" data-v="0">${dot({ icon: 'wallet', color: '#1b8a3b' })}<span class="m"><p>Tổng các ví</p><p class="mute">${money(total())}</p></span></button></div>`}<div class="card">${active().map(w => walletRow(w))}</div>`,
    on: { pick: async id => { await back(); await done(Number(id)) } },
  })
}
function pickEvent(done) {
  return open({
    title: 'Chọn sự kiện', close: true,
    body: () => h`<div class="card"><button class="f" data-a="pick" data-v="0">${icon('x')}<span class="m">Không có sự kiện</span></button>${S.events.filter(e => !e.finished).map(e => h`<button class="row" data-a="pick" data-v="${e.id}">${dot(e)}<span class="m"><p>${e.name}</p></span></button>`)}</div><div style="padding:0 12px"><button class="btn soft" data-a="new">Tạo sự kiện mới</button></div>`,
    on: { pick: async id => { await back(); await done(Number(id)) }, new: () => eventForm() },
  })
}
function categoryTree(kind, q = '') {
  const ok = c => c.kind === kind && !['repay', 'collect', 'transfer_in', 'transfer_out'].includes(c.special)
  const hit = c => fold(c.name).includes(fold(q))
  return S.categories.filter(c => ok(c) && !c.parent_id).flatMap(p => {
    const kids = S.categories.filter(c => ok(c) && c.parent_id === p.id)
    const shown = hit(p) ? kids : kids.filter(hit)
    return hit(p) || shown.length ? [p, ...shown] : []
  })
}
const catRow = c => h`<button class="row ${c.parent_id ? 'kid' : ''}" data-a="pick" data-v="${c.id}">${dot(c, c.parent_id ? 'sm' : '')}<span class="m"><p>${c.name}</p></span></button>`
function pickCategory(done, opt = {}) {
  let kind = opt.kind || 'expense', q = ''
  const rows = () => { const r = categoryTree(kind, q).filter(c => c.id !== opt.not); return r.length ? h`<div class="card">${r.map(catRow)}</div>` : empty('search', 'Không có nhóm nào khớp') }
  const page = {
    title: opt.title || 'Chọn nhóm', close: true,
    body: () => h`${!opt.kind && h`<div class="card">${seg('kind', kind, { expense: 'Khoản chi', income: 'Khoản thu', debt: 'Vay/Nợ' })}</div>`}<div class="search">${icon('search')}<input name="q" id="q" value="${q}" placeholder="Tìm nhóm" aria-label="Tìm nhóm"></div>${opt.all && h`<div class="card"><button class="row" data-a="pick" data-v="0">${dot({ icon: 'layers', color: '#1b8a3b' })}<span class="m"><p>${opt.all}</p></span></button></div>`}<div id="hits">${rows()}</div>`,
    input: { q: i => { q = i.value; $('#hits', page.el).innerHTML = rows() } },
    on: { kind: k => { kind = k; paint(page) }, pick: async id => { await back(); await done(Number(id)) } },
  }
  return open(page)
}

// ---------- Chuyển tiền, điều chỉnh ----------
function editTransfer(legs) {
  const leg = key => legs.find(x => cat(x.category_id).special === key), out = leg('transfer_out')
  return transferForm({ id: out.group_id, from: out.wallet_id, to: leg('transfer_in').wallet_id, amount: out.amount, received: leg('transfer_in').amount, fee: leg('fee')?.amount || 0, note: out.note, date: out.date, exclude: out.exclude })
}
function transferForm(init, done) {
  if (!init && active().length < 2) return toast('Cần ít nhất hai ví để chuyển tiền')
  const from = usualWallet()?.id
  const m = init || { id: 0, from, to: active().find(w => w.id !== from).id, amount: 0, received: 0, fee: 0, note: '', date: today(), exclude: true }
  const ua = () => unitOf(m.from), ub = () => unitOf(m.to), swap = () => ua() !== ub()
  const rateText = () => swap() && m.amount && m.received ? `Tỷ giá lần này: ${rateOf(m.amount, ua(), m.received, ub())}` : 'Nhập đúng số thật đã trả và đã nhận, app tự tính tỷ giá.'
  const page = {
    title: m.id ? 'Sửa chuyển tiền' : 'Chuyển tiền',
    body: () => h`<div class="card">${amountField(m.amount, swap() ? 'Số tiền đi' : 'Số tiền', { unit: ua() })}${swap() && h`${amountField(m.received, 'Số nhận được', { name: 'received', unit: ub() })}<p class="mute" id="swap" style="padding:8px 0">${rateText()}</p>`}${pickField('from', dot(wal(m.from)), 'Từ ví', wal(m.from).name)}${pickField('to', dot(wal(m.to)), 'Đến ví', wal(m.to).name)}${dateField('calendar', 'date', 'Ngày', m.date, { required: true })}${textField('message-square-text', 'note', 'Ghi chú', m.note)}</div><div class="card">${!isGold(ua()) && amountField(m.fee, 'Phí chuyển (nếu có)', { name: 'fee', unit: ua() })}${checkField('exclude', 'Không tính vào báo cáo', m.exclude, 'Riêng phí luôn được tính là khoản chi')}</div>`,
    live() { const el = $('#swap', page.el); if (el) el.textContent = rateText() },
    foot: () => saveBtn(done ? 'Xong' : m.id ? 'Lưu' : 'Chuyển tiền'),
    on: {
      from: () => pickWallet(id => { if (unitOf(id) !== ua()) m.amount = m.fee = 0; m.from = id; page.again() }),
      to: () => pickWallet(id => { if (unitOf(id) !== ub()) m.received = 0; m.to = id; page.again() }),
      save: async () => done ? (await back(), done({ ...m })) : commit('/api/transfer', 'POST', m, m.id ? 'Đã sửa lần chuyển tiền' : 'Đã chuyển tiền'),
    },
  }
  return form(m, page)
}
function adjustForm(id) {
  const m = { wallet_id: id, balance: wal(id).balance }
  const page = {
    title: 'Điều chỉnh số dư',
    body: () => h`<div class="card">${pickField('wallet', dot(wal(m.wallet_id)), 'Ví', wal(m.wallet_id).name)}${amountField(m.balance, 'Số dư thực tế', { name: 'balance', neg: true, unit: unitOf(m.wallet_id) })}</div><p class="mute" style="padding:0 16px">App sẽ ghi một giao dịch bù phần chênh lệch, không tính vào báo cáo.</p>`,
    foot: () => saveBtn(),
    on: { wallet: () => pickWallet(i => { m.wallet_id = i; m.balance = wal(i).balance; page.again() }), save: () => commit('/api/adjust', 'POST', { ...m, today: today(), diff: m.balance - wal(m.wallet_id).balance }, 'Đã cập nhật số dư') },
  }
  return form(m, page)
}

// ---------- Ví ----------
function walletList() {
  const extra = w => w.kind === 'goal' ? h`<p class="mute">Đạt ${Math.max(0, Math.round(w.balance / w.goal_amount * 100))}% của ${money(w.goal_amount)}</p><div class="bar"><i style="width:${Math.max(0, Math.min(100, w.balance / w.goal_amount * 100))}%"></i></div>`
    : w.kind === 'credit' ? h`<p class="mute">Còn dùng được ${money(w.credit_limit + w.balance)}${w.due_day > 0 && `, trả trước ngày ${w.due_day}`}</p>` : w.unit !== 'VND' ? h`<p class="mute">${priceOf(w.unit) ? `Trị giá ${money(w.value)}` : 'Chưa có giá'}</p>` : ''
  const group = (label, ws) => ws.length > 0 && h`<div class="cap"><h2>${label}</h2></div><div class="card">${ws.map(w => h`<button class="row" data-a="edit" data-v="${w.id}">${dot(w)}<span class="m"><p>${w.name}</p>${extra(w)}${savedNote(w)}</span>${walletMoney(w)}</button>`)}</div>`
  return open({
    title: 'Ví của tôi',
    side: () => h`<button class="ic" data-a="new" aria-label="Thêm ví">${icon('plus')}</button>`,
    body: () => h`<div class="card pad"><p class="mute">Tổng số dư</p><p class="big">${money(total())}</p></div>${group('Tính vào tổng', active().filter(w => w.include_total))}${group('Không tính vào tổng', active().filter(w => !w.include_total))}${group('Đã lưu trữ', S.wallets.filter(w => w.archived))}<div class="card pad"><button class="btn soft" data-a="move">Chuyển tiền giữa các ví</button></div>`,
    on: { new: () => walletForm(), edit: id => walletPage(Number(id)), move: () => transferForm() },
  })
}
const COLORS = ['#2db84d', '#2a9d8f', '#1f9bb5', '#3f8fd6', '#4666c9', '#7a5bd0', '#d6478c', '#e04848', '#e8743b', '#d99a00', '#8d5a3b', '#5c7a99']
const WALLET_ICONS = 'wallet banknote credit-card landmark piggy-bank coins briefcase smartphone house car plane gift star umbrella heart graduation-cap store tree-pine'.split(' ')
const CAT_ICONS = 'utensils coffee beer pizza cake apple shopping-basket shopping-bag shirt sofa bus car bike train-front fuel wrench house building-2 zap droplet wifi smartphone receipt heart-pulse pill hospital dumbbell gamepad-2 clapperboard music headphones camera book graduation-cap school baby dog cat paw-print flower-2 plane tent mountain sun gift party-popper shield landmark banknote coins briefcase trophy percent tag laptop hammer scissors star package'.split(' ')
const look = (m, icons, more = '') => h`<div class="card"><p class="mute" style="padding-top:12px">Màu</p><div class="icons colors">${COLORS.map(c => h`<button data-a="color" data-v="${c}" style="--c:${c}" aria-label="Màu ${c}" aria-pressed="${c === m.color}">${c === m.color && icon('check')}</button>`)}</div><p class="mute">Biểu tượng</p><div class="icons" style="--c:${m.color}">${icons.map(i => h`<button data-a="icon" data-v="${i}" aria-label="${bankName(i) || i}" aria-pressed="${i === m.icon}">${mark(i)}</button>`)}</div>${more}</div>`
const lookOn = (m, page) => ({ color: c => { m.color = c; page().again() }, icon: i => { m.icon = i; page().again() } })
const selectField = (ic, name, label, cur, opts) => h`<div class="f">${icon(ic)}<label><small>${label}</small><select name="${name}" id="${name}">${Object.entries(opts).map(([k, v]) => h`<option value="${k}" ${k === cur ? 'selected' : ''}>${v}</option>`)}</select></label></div>`

const bankName = i => BANK_LOGOS.find(([code]) => `bank-${code}` === i)?.[1]
/** Ngân hàng được nhắc trong tên ví: "VCB lương", "Thẻ ACB". */
const banksIn = name => {
  const words = fold(name).split(/[^a-z0-9]+/).filter(Boolean)
  return BANK_LOGOS.filter(([code, , brand]) => [code, ...brand.split(' ')].some(k => k && words.some(w => k.length > 2 ? w.startsWith(k) : w === k))).map(([code]) => `bank-${code}`)
}
function pickBank(name, done) {
  let q = ''
  const near = new Set(banksIn(name)), codes = [...near, ...LOGOS.keys()].filter((x, i, xs) => xs.indexOf(x) === i)
  const card = xs => h`<div class="card">${xs.map(i => h`<button class="row" data-a="bank" data-v="${i}">${dot({ icon: i, color: '#ffffff' })}<span class="m"><p>${bankName(i)}</p></span></button>`)}</div>`
  const rows = () => {
    const f = fold(q.trim())
    if (!f) return near.size ? h`${card([...near])}<div class="cap"><h2>Tất cả</h2></div>${card(codes.filter(i => !near.has(i)))}` : card(codes)
    const hits = BANK_LOGOS.filter(([code, full, brand, other]) => fold(`${code} ${full} ${brand} ${other}`).includes(f)).map(([code]) => `bank-${code}`)
    return hits.length ? card(hits) : empty('search', 'Không có ngân hàng nào khớp')
  }
  const page = {
    title: 'Chọn logo', close: true,
    body: () => h`<div class="search">${icon('search')}<input name="q" id="q" value="${q}" placeholder="Tìm ngân hàng, ví điện tử" aria-label="Tìm ngân hàng, ví điện tử" autocomplete="off"></div><div id="hits">${rows()}</div>`,
    input: { q: i => { q = i.value; $('#hits', page.el).innerHTML = rows() } },
    on: { bank: async i => { await back(); await done(i) } },
  }
  return open(page)
}

function walletForm(w) {
  const m = { id: 0, name: '', icon: 'wallet', color: COLORS[0], kind: 'basic', opening: 0, include_total: true, archived: false, goal_amount: 0, goal_date: '', credit_limit: 0, due_day: 0, unit: 'VND', opening_cost: 0, ...w }
  const page = {
    title: m.id ? 'Sửa ví' : 'Thêm ví',
    body: () => h`<div class="card">${m.id ? '' : pickField('unit', 'coins', 'Loại tiền', unitName(m.unit))}${m.id || m.unit !== 'VND' ? '' : selectField('layers', 'kind', 'Loại ví', m.kind, { basic: 'Ví cơ bản', goal: 'Ví tiết kiệm', credit: 'Thẻ tín dụng' })}<div class="f">${dot(m)}<label><small>Tên ví</small><input name="name" id="name" value="${m.name}" autocomplete="off" placeholder="Ví dụ: Tiền mặt"></label></div>${amountField(m.opening, m.kind === 'credit' ? 'Dư nợ ban đầu (số âm nếu đang nợ)' : m.unit === 'VND' ? 'Số dư ban đầu' : 'Đang có sẵn', { name: 'opening', neg: m.unit === 'VND', unit: m.unit })}${m.unit !== 'VND' && amountField(m.opening_cost, `Đã mua hết bao nhiêu${priceOf(m.unit) ? ' (bỏ trống thì lấy giá hôm nay)' : ', tính bằng đồng'}`, { name: 'opening_cost' })}${m.unit !== 'VND' && !priceOf(m.unit) && h`<p class="mute" style="padding:8px 0 12px">App chưa có giá của loại tiền này. Lưu ví xong, bạn mở ví rồi nhập giá, khi đó ví mới được cộng vào tổng.</p>`}</div>
      ${m.kind === 'goal' && h`<div class="card">${amountField(m.goal_amount, 'Mục tiêu', { name: 'goal_amount' })}${dateField('calendar', 'goal_date', 'Ngày kết thúc (không bắt buộc)', m.goal_date)}</div>`}
      ${m.kind === 'credit' && h`<div class="card">${amountField(m.credit_limit, 'Hạn mức tín dụng', { name: 'credit_limit' })}${textField('calendar', 'due_day', 'Ngày phải trả hằng tháng (1–31), để được nhắc', m.due_day || '', 'number', '')}</div>`}
      <div class="card">${checkField('include_total', 'Tính vào tổng', m.include_total, 'Cộng ví này vào tổng số dư và báo cáo chung')}${m.id > 0 && checkField('archived', 'Lưu trữ ví', m.archived, 'Ẩn ví nhưng giữ lại giao dịch')}</div>${look(m, [...new Set([m.icon, ...banksIn(m.name)].filter(i => LOGOS.has(i))), ...WALLET_ICONS], LOGOS.size > 0 && h`<button class="btn soft" style="margin:0 0 14px" data-a="bank">Chọn logo ngân hàng, ví điện tử</button>`)}
      ${m.id > 0 && h`<div class="card pad"><button class="btn soft" data-a="adjust">Điều chỉnh số dư</button><button class="btn bad" data-a="del">Xoá ví</button></div>`}`,
    foot: () => saveBtn(),
    on: {
      unit: () => pickUnit(u => { if (u === m.unit) return; m.unit = u; m.kind = 'basic'; m.opening = m.opening_cost = 0; if (u !== 'VND' && m.icon === 'wallet') m.icon = 'coins'; return page.again() }),
      ...lookOn(m, () => page), bank: () => pickBank(m.name, i => { m.icon = i; return page.again() }), adjust: () => adjustForm(m.id),
      save: () => {
        if (m.id && m.archived && active().length === 1 && active()[0].id === m.id) throw new Error('Cần giữ ít nhất một ví đang dùng')
        return commit('/api/wallets', 'POST', { ...m, balance: 0 }, 'Đã lưu ví')
      },
      async del() {
        if (await ask(`Xoá ví ${m.name}?`, 'Mọi giao dịch, sổ tiết kiệm, ngân sách và lịch định kỳ của ví này sẽ bị xoá và không khôi phục được. Nếu chỉ muốn ẩn đi, hãy dùng Lưu trữ.', 'Xoá ví')) await commit(`/api/wallets/${m.id}`, 'DELETE', null, 'Đã xoá ví', 2)
      },
    },
  }
  return form(m, page)
}

// ---------- Trang ví, tài sản ----------
const facts = xs => h`<div class="sum" style="padding:0;margin:0">${xs.filter(Boolean).map(([k, v, cls = '']) => h`<div><span class="mute">${k}</span><b class="${cls}">${v}</b></div>`)}</div>`
const gain = n => [signed(n), n ? tone(n) : '']
/** Tỷ giá thật của một lần đổi, luôn đọc theo số đồng cho một đơn vị nếu có một đầu là đồng. */
function rateOf(a, ua, b, ub) {
  const x = a / UNITS[ua].scale, y = b / UNITS[ub].scale
  if (ua === 'VND') return `${num(Math.round(x / y * UNITS[ub].lot))} ₫/${lotOf(ub)}`
  if (ub === 'VND') return `${num(Math.round(y / x * UNITS[ua].lot))} ₫/${lotOf(ua)}`
  return `${num(UNITS[ua].lot)} ${UNITS[ua].sign} = ${(y / x * UNITS[ua].lot).toLocaleString('vi-VN', { maximumSignificantDigits: 5 })} ${UNITS[ub].sign}`
}
function swapRate(t, legs) {
  const all = [t, ...legs], a = all.find(x => cat(x.category_id).special === 'transfer_out'), b = all.find(x => cat(x.category_id).special === 'transfer_in')
  return a && b && unitOf(a.wallet_id) !== unitOf(b.wallet_id) && `Tỷ giá ${rateOf(a.amount, unitOf(a.wallet_id), b.amount, unitOf(b.wallet_id))}`
}
function walletPage(id) {
  let w
  return open({
    title: 'Ví',
    load() { w = wal(id); this.title = w?.name || 'Ví' },
    side: () => w ? h`<button class="ic" data-a="edit" aria-label="Sửa ví">${icon('pencil')}</button>` : h`<span class="ic"></span>`,
    body() {
      if (!w) return empty('wallet', 'Ví này đã được xoá')
      const u = w.unit, p = priceOf(u), ds = S.deposits.filter(d => d.wallet_id === id), live = ds.filter(d => !d.closed_date), old = ds.filter(d => d.closed_date), soon = nextDue(w)
      return h`<div class="card pad"><div style="display:flex;gap:14px;align-items:center">${dot(w)}<div><p class="mute">${w.locked > 0 ? 'Dùng được' : 'Số dư'}</p><p class="big ${w.balance < w.locked ? 'red' : ''}">${money(w.balance - w.locked, u)}</p></div></div>${w.locked > 0 && facts([['Đang gửi tiết kiệm', money(w.locked, u)], ['Số dư trong ví', money(w.balance, u)]])}</div>
        ${soon && h`<div class="cap"><h2>Sắp tới hạn</h2></div><div class="card pad"><p class="mute">${dueIn(soon.date)}</p><p class="big">${money(soon.back || soon.principal, u)}</p><p class="mute">${soon.names}: ${soon.closes ? 'tiền về ví, lúc đó dùng được' : soon.back ? 'chỉ tiền lãi về ví, tiền gốc gửi tiếp' : 'gửi tiếp cả gốc và lãi, chưa dùng được'}</p></div>`}
        ${u !== 'VND' && (p ? h`<div class="card pad">${facts([[`Giá mua vào ngày ${dmy(S.prices.find(x => x.unit === u).date)}`, `${num(p)} ₫/${lotOf(u)}`], ['Trị giá', money(w.value)], ['Tiền vốn', money(w.cost)], w.balance > 0 && ['Vốn trung bình', `${num(Math.round(w.cost / w.balance * UNITS[u].scale * UNITS[u].lot))} ₫/${lotOf(u)}`], ['Đang lời/lỗ (chưa bán)', ...gain(w.value - w.cost)], ['Đã lời/lỗ (đã bán, đã tiêu)', ...gain(w.realized)]])}</div>` : h`<div class="card"><button class="f" data-a="price">${icon('circle-alert')}<span class="m">Chưa có giá ${UNITS[u].name}<small>Bấm để nhập giá, khi đó ví mới được cộng vào tổng</small></span>${icon('chevron-right')}</button></div>`)}
        ${!isGold(u) && w.kind === 'basic' && h`<div class="cap"><h2>Sổ tiết kiệm</h2><button class="link" data-a="save">Mở sổ</button></div>${live.length ? h`<div class="card">${live.map(depositRow)}</div>` : h`<div class="card pad"><p class="mute">Chưa có sổ nào trong ví này.</p></div>`}${old.length > 0 && h`<div class="cap"><h2>Đã tất toán</h2></div><div class="card">${old.map(depositRow)}</div>`}`}
        <div class="card pad"><button class="btn soft" data-a="txs">Xem giao dịch</button><button class="btn soft" data-a="adjust">Điều chỉnh số dư</button></div>`
    },
    on: {
      edit: () => walletForm(w), adjust: () => adjustForm(id), price: () => rateForm({ unit: w.unit, date: today(), price: 0 }), save: () => depositForm({ wallet_id: id }),
      txs: async () => { await back(stack.length); ui.wallet = id; ui.off = 0; return go('book') },
    },
  })
}
/** Các loại tài sản theo thứ tự trên vòng tròn, bắt đầu từ đỉnh và đi theo chiều kim đồng hồ. Muốn đổi thứ tự thì đổi chỗ
 *  các dòng này. `add` là ví mẫu khi chưa có ví nào. Bốn màu đã kiểm là phân biệt được
 *  với người mù màu trên cả nền sáng lẫn nền tối; đổi màu thì kiểm lại. */
const ASSETS = [
  { key: 'cash', name: 'Tiền mặt và ví', color: '#0f7a38', add: {} },
  { key: 'save', name: 'Sổ tiết kiệm', color: '#3b8ee0' },
  { key: 'fx', name: 'Ngoại tệ', color: '#b0468a', add: { unit: 'USD', icon: 'banknote', color: '#b0468a' } },
  { key: 'gold', name: 'Vàng', color: '#c98a00', add: { unit: 'SJC', icon: 'coins', color: '#d99a00' } },
]
const assetOf = u => u === 'VND' ? 'cash' : isGold(u) ? 'gold' : 'fx'
/** Chia các ví tính vào Tổng theo loại tài sản. Tiền đang khoá trong sổ tiết kiệm chỉ tính vào loại tiết kiệm, thẻ tín dụng
 *  nằm ngoài vòng tròn, nên tổng các loại cộng với thẻ luôn bằng `total()`. */
function assetGroups() {
  const ws = active().filter(w => w.include_total), own = ws.filter(w => w.kind !== 'credit'), sum = (xs, f) => xs.reduce((n, x) => n + f(x), 0)
  const cards = ws.filter(w => w.kind === 'credit')
  const list = ASSETS.map(t => {
    if (t.key === 'save') return { ...t, wallets: [], deposits: openDeposits().filter(d => ws.some(w => w.id === d.wallet_id)), value: sum(ws, w => w.value - freeValue(w)) }
    const inside = own.filter(w => assetOf(w.unit) === t.key)
    return { ...t, wallets: inside, deposits: [], value: sum(inside, freeValue), blind: inside.some(w => !priceOf(w.unit) && w.unit !== 'VND') }
  })
  return { list, cards, owed: sum(cards, freeValue), all: sum(list, t => Math.max(0, t.value)) }
}
/** Trị giá phần dùng được của ví. Phần đang gửi là số còn lại, để hai phần cộng lại không lệch đồng nào do làm tròn. */
const freeValue = w => w.locked ? worth(w.balance - w.locked, w.unit) : w.value
const share = (v, all) => all > 0 && v > 0 ? v / all < .01 ? 'dưới 1%' : `${Math.round(v / all * 100)}%` : ''
/** Vòng tròn tỷ trọng. Loại chưa có tiền hoặc đang âm thì không có phần nào. Phần rất nhỏ vẫn vẽ đủ dày để nhìn thấy. */
function assetRing(list, all, cur) {
  const on = list.filter(x => x.value > 0), R = 48, C = 2 * Math.PI * R, gap = on.length > 1 ? 2.5 : 0, least = 3
  // Các phần nhỏ được nới lên mức tối thiểu, phần dôi ra lấy bớt từ các phần lớn theo tỷ lệ.
  const room = C - gap * on.length, small = on.filter(x => x.value / all * room < least), big = all - small.reduce((n, x) => n + x.value, 0)
  const point = d => `${(60 + R * Math.sin(d / R)).toFixed(2)} ${(60 - R * Math.cos(d / R)).toFixed(2)}`
  let at = gap / 2
  const arcs = on.map(x => {
    const len = small.includes(x) ? least : x.value / big * (room - least * small.length), from = at, mid = at + len / 2, to = at + len
    at = to + gap
    return h`<path data-a="asset" data-v="${x.key}" d="M${point(from)}A${R} ${R} 0 0 1 ${point(mid)}A${R} ${R} 0 0 1 ${point(to)}" stroke="${x.color}" stroke-width="${x.key === cur.key ? 22 : 16}"><title>${x.name}: ${money(x.value)}, ${share(x.value, all)}</title></path>`
  })
  return h`<svg viewBox="0 0 120 120" role="img" aria-label="Tỷ trọng tài sản: ${on.map(x => `${x.name} ${share(x.value, all)}`).join(', ') || 'chưa có gì'}">${on.length ? arcs : h`<circle cx="60" cy="60" r="${R}" stroke="var(--line)" stroke-width="16"/>`}<text x="60" y="60" text-anchor="middle" dominant-baseline="central">${share(cur.value, all).replace('dưới ', '<') || '0%'}</text></svg>`
}
function assetWallet(w) {
  const vnd = w.unit === 'VND', p = priceOf(w.unit), diff = w.value - w.cost
  const note = [!vnd && (p ? money(w.balance - w.locked, w.unit) : ''), w.locked > 0 && `Đang gửi ${money(w.locked, w.unit)}`].filter(Boolean).join(' · ')
  return h`<button class="row" data-a="wallet" data-v="${w.id}">${dot(w)}<span class="m"><p>${w.name}</p>${note && h`<p class="mute" style="white-space:normal">${note}</p>`}</span><span class="e">${vnd || p ? money(freeValue(w)) : money(w.balance, w.unit)}${!vnd && h`<br>${!p ? h`<span class="red">Chưa có giá</span>` : diff ? h`<span class="${tone(diff)}">${diff > 0 ? 'Lời' : 'Lỗ'} ${money(Math.abs(diff))}</span>` : ''}`}</span></button>`
}
function assetsPage() {
  const page = {
    title: 'Tài sản',
    side: () => h`<button class="ic" data-a="new" aria-label="Thêm ví">${icon('plus')}</button>`,
    body() {
      const { list, cards, owed, all } = assetGroups(), ws = active().filter(w => w.include_total), t = list.find(x => x.key === ui.asset) || list[0]
      const held = ws.filter(w => w.unit !== 'VND'), blind = held.filter(w => !priceOf(w.unit)), away = active().filter(w => !w.include_total)
      const soon = t.deposits.reduce((n, d) => n + worth(d.expect, unitOf(d.wallet_id)), 0)
      const none = !t.wallets.length && !t.deposits.length
      return h`<div class="card pad"><p class="mute">Tổng tài sản, quy ra đồng</p><p class="big">${money(total())}</p>${owed < 0 && h`<p class="mute">Đã trừ ${money(-owed)} đang nợ thẻ</p>`}${blind.length > 0 && h`<button class="link red" data-a="rates">Chưa tính ${blind.map(w => w.name).join(', ')} vì chưa có giá. Nhập giá</button>`}</div>
        <div class="card ring">${assetRing(list, all, t)}<div role="group" aria-label="Các loại tài sản">${list.map(x => h`<button data-a="asset" data-v="${x.key}" aria-pressed="${x.key === t.key}"><i style="background:${x.color}"></i><span class="m"><p>${x.name}</p><p class="mute">${x.wallets.length || x.deposits.length ? h`<b>${money(x.value)}</b>${share(x.value, all) && ` · ${share(x.value, all)}`}` : 'Chưa có'}</p>${x.blind && h`<p class="red">Có ví chưa có giá</p>`}</span></button>`)}</div></div>
        <div class="cap"><h2>${t.name}</h2>${t.key === 'save' ? h`<button class="link" data-a="save">Mở sổ</button>` : t.key === 'cash' ? h`<button class="link" data-a="move">Chuyển tiền</button>` : h`<button class="link" data-a="rates">Xem giá</button>`}</div>
        ${none ? h`<div class="card pad"><p class="mute">${t.key === 'save' ? 'Chưa có sổ tiết kiệm nào.' : t.key === 'cash' ? 'Chưa có ví tiền đồng nào.' : `Chưa có ví ${t.name.toLowerCase()} nào.`}</p>${t.key !== 'save' && h`<button class="btn soft" data-a="fill" style="margin-top:10px">Thêm ví ${t.key === 'cash' ? '' : t.name.toLowerCase()}</button>`}</div>`
          : h`<div class="card">${t.wallets.map(assetWallet)}${t.deposits.map(depositRow)}</div>`}
        ${soon > 0 && h`<div class="card pad">${facts([['Lãi tiết kiệm còn sẽ nhận', money(soon), 'blue']])}<p class="mute">Chưa cộng vào tổng. App ghi vào sổ khi tới ngày.</p></div>`}
        ${cards.length > 0 && h`<div class="cap"><h2>Thẻ tín dụng, ngoài vòng tròn</h2></div><div class="card">${cards.map(assetWallet)}</div>`}
        ${away.length > 0 && h`<div class="cap"><h2>Không tính vào tổng</h2></div><div class="card">${away.map(assetWallet)}</div>`}
        ${held.length > 0 && h`<div class="cap"><h2>Lời lỗ ngoại tệ và vàng</h2></div><div class="card pad">${facts([['Đang lời/lỗ (chưa bán)', ...gain(held.filter(w => priceOf(w.unit)).reduce((n, w) => n + w.value - w.cost, 0))], ['Đã lời/lỗ (đã bán, đã tiêu)', ...gain(held.reduce((n, w) => n + w.realized, 0))]])}</div>`}
        <div class="card pad"><button class="btn soft" data-a="rates">Tỷ giá và giá vàng</button></div>`
    },
    on: {
      wallet: id => walletPage(Number(id)), new: () => walletForm(), move: () => transferForm(), save: () => depositForm(),
      fill: () => walletForm(ASSETS.find(t => t.key === ui.asset)?.add || {}),
      asset: async k => { ui.asset = k; await paint(page); $(`.ring button[data-v="${k}"]`, page.el)?.focus({ preventScroll: true }) },
    },
  }
  return open(page)
}

// ---------- Tỷ giá ----------
const SOURCE = { manual: 'nhập tay', vcb: 'Vietcombank', pnj: 'PNJ' }
const unitName = u => u === 'VND' || isGold(u) ? UNITS[u].name : `${UNITS[u].name} (${u})`
const unitDot = u => dot({ icon: u === 'VND' ? 'banknote' : 'coins', color: isGold(u) ? '#d99a00' : u === 'VND' ? '#2db84d' : '#2a9d8f' })
function unitRow(u) {
  const p = S.prices.find(x => x.unit === u)
  return h`<button class="row" data-a="unit" data-v="${u}">${unitDot(u)}<span class="m"><p>${unitName(u)}</p>${u !== 'VND' && h`<p class="mute">${p ? `${dmy(p.date)}, ${SOURCE[p.source]}` : 'Chưa có giá, cần nhập tay'}</p>`}</span>${p && h`<span class="e">${num(p.price)} ₫<br><span class="mute">mỗi ${lotOf(u)}</span></span>`}</button>`
}
/** Chọn loại tiền: loại đang có ví và loại hay gặp ở trên, gõ tên, mã hoặc tên nước để tìm các loại còn lại. */
function pickUnit(done, { vnd = true } = {}) {
  let q = ''
  const all = Object.keys(UNITS).filter(u => vnd || u !== 'VND'), near = new Set([...active().map(w => w.unit), 'VND', 'SJC', 'NHAN', ...Object.keys(UNITS).filter(u => u !== 'VND' && !isGold(u)).slice(0, 10)])
  const card = us => h`<div class="card">${us.map(unitRow)}</div>`
  const rows = () => {
    const f = fold(q.trim())
    if (!f) return h`${card(all.filter(u => near.has(u)))}<div class="cap"><h2>Các loại khác</h2></div>${card(all.filter(u => !near.has(u)))}`
    const hits = all.filter(u => fold(`${u} ${UNITS[u].name}`).includes(f))
    return hits.length ? card(hits) : empty('search', 'Không có loại tiền nào khớp')
  }
  const page = {
    title: 'Chọn loại tiền', close: true,
    body: () => h`<div class="search">${icon('search')}<input name="q" id="q" value="${q}" placeholder="Tìm tên, mã hoặc nước" aria-label="Tìm loại tiền" autocomplete="off"></div><div id="hits">${rows()}</div>`,
    input: { q: i => { q = i.value; $('#hits', page.el).innerHTML = rows() } },
    on: { unit: async u => { await back(); await done(u) } },
  }
  return open(page)
}
function ratesPage() {
  const mine = () => new Set(['USD', 'EUR', 'SJC', 'NHAN', ...active().map(w => w.unit), ...S.prices.filter(p => p.source === 'manual').map(p => p.unit)].filter(u => u !== 'VND'))
  return open({
    title: 'Tỷ giá và giá vàng',
    body: () => h`<p class="mute" style="padding:12px 16px">Giá mua vào, tức số tiền bạn nhận được nếu bán. App lấy giá mỗi ngày và giữ lại để tính các báo cáo cũ. Loại tiền Vietcombank không niêm yết thì bạn nhập giá tay.</p><div class="card">${Object.keys(UNITS).filter(u => mine().has(u)).map(unitRow)}</div><div class="card pad"><button class="btn soft" data-a="other">Xem loại tiền khác</button></div>`,
    on: { unit: u => rateHistory(u), other: () => pickUnit(u => rateHistory(u), { vnd: false }) },
  })
}
function rateHistory(u) {
  let rows = []
  return open({
    title: unitName(u),
    side: () => h`<button class="ic" data-a="new" aria-label="Nhập giá">${icon('plus')}</button>`,
    async load() { rows = await api(`/api/rates?unit=${u}`) },
    body: () => rows.length ? h`<div class="card">${rows.map(r => h`<button class="row" data-a="edit" data-v="${r.date}"><span class="m"><p>${dmy(r.date)}</p><p class="mute">${SOURCE[r.source]}</p></span><span class="e">${num(r.price)} ₫</span></button>`)}</div>` : h`${empty('coins', 'Chưa có giá nào')}<div style="padding:0 24px"><button class="btn" data-a="new">Nhập giá</button></div>`,
    on: { new: () => rateForm({ unit: u, date: today(), price: 0 }), edit: d => rateForm({ ...rows.find(r => r.date === d), old: true }) },
  })
}
function rateForm(m) {
  const page = {
    title: `Giá ${isGold(m.unit) ? UNITS[m.unit].name.toLowerCase() : UNITS[m.unit].name}`,
    body: () => h`<div class="card">${amountField(m.price, `Giá mua vào của ${UNITS[m.unit].lot > 1 ? '' : '1 '}${lotOf(m.unit)}`, { name: 'price' })}${m.old ? h`<div class="f">${icon('calendar')}<span class="m"><small>Ngày</small>${dmy(m.date)}</span></div>` : dateField('calendar', 'date', 'Ngày', m.date, { required: true })}</div><p class="mute" style="padding:0 16px 12px">Các giao dịch từ ngày này tới lần có giá kế tiếp sẽ được quy đổi lại theo giá mới. Giá nhập tay không bị giá tự động ghi đè.</p>${m.old && h`<div class="card pad"><button class="btn bad" data-a="del">Xoá giá ngày này</button></div>`}`,
    foot: () => saveBtn(),
    on: {
      save: () => commit('/api/rates', 'POST', { unit: m.unit, date: m.date, price: m.price, source: 'manual' }, 'Đã lưu giá'),
      async del() { if (await ask('Xoá giá này?', 'Các giao dịch của ngày đó sẽ dùng giá gần nhất trước đó.', 'Xoá')) await commit(`/api/rates/${m.unit}/${m.date}`, 'DELETE', null, 'Đã xoá giá') },
    },
  }
  return form(m, page)
}

// ---------- Sổ tiết kiệm ----------
/** Ví mở được sổ tiết kiệm: ví cơ bản còn dùng, không phải vàng. */
const canSave = w => !!w && !w.archived && w.kind === 'basic' && !isGold(w.unit)
const openDeposits = () => S.deposits.filter(d => !d.closed_date)
const pct = r => `${(r / 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`
const PAYOUT = { end: 'Cuối kỳ', month: 'Hằng tháng', start: 'Trả trước' }
const ON_END = { close: 'Trả gốc và lãi về ví', all: 'Gửi tiếp cả gốc và lãi', principal: 'Gửi tiếp tiền gốc' }
const AT_END = { close: 'trả về ví', all: 'gửi tiếp cả gốc và lãi', principal: 'gửi tiếp tiền gốc' }
/** Số tiền về ví, dùng được ngay, vào đúng ngày đáo hạn. Cùng cách tính với `advance` trong `src/savings.blood`. */
function backAtEnd(d) {
  const renew = d.on_end !== 'close', end = d.end_date
  if (d.payout === 'start') return renew ? interest(d.principal, d.rate, gap(end, d.term_unit === 'month' ? addMonths(end, d.term) : plus(end, d.term))) : d.principal
  const got = d.payout === 'end' ? d.expect : interest(d.principal, d.rate, gap(addMonths(d.start_date, d.term - 1), end))
  return !renew ? d.principal + got : d.on_end === 'all' && d.payout === 'end' ? 0 : got
}
/** Lần đáo hạn gần nhất của một ví; các sổ đáo hạn cùng ngày được cộng lại. */
function nextDue(w) {
  const all = openDeposits().filter(d => d.wallet_id === w.id), date = all.map(d => d.end_date).sort()[0], ds = all.filter(d => d.end_date === date)
  const sum = f => ds.reduce((n, d) => n + f(d), 0)
  return ds.length > 0 && { date, count: all.length, back: sum(backAtEnd), principal: sum(d => d.principal), closes: ds.some(d => d.on_end === 'close'), names: ds.map(d => d.name).join(', ') }
}
const dueIn = date => `${dmy(date)}, ${gap(today(), date) > 0 ? `còn ${gap(today(), date)} ngày` : 'hôm nay'}`
const shortMoney = (n, u) => S.hide ? '••••••' : u === 'VND' ? short(n) : money(n, u)
/** Hai dòng nhỏ dưới tên ví có sổ tiết kiệm: đang gửi bao nhiêu, lần tới hạn gần nhất được bao nhiêu. */
function savedNote(w) {
  const x = w.locked > 0 && nextDue(w)
  return x && h`<p class="mute" style="white-space:normal">Đang gửi ${money(w.locked, w.unit)}</p><p class="mute" style="white-space:normal">${dmy(x.date)} ${x.back ? `${x.closes ? 'về' : 'lãi'} ${shortMoney(x.back, w.unit)}` : 'gửi tiếp'}</p>`
}
/** Số bên phải của một ví: có sổ tiết kiệm thì là tiền dùng được, không thì là số dư. */
const walletMoney = w => h`<span class="e">${w.locked > 0 ? h`<b class="${w.balance < w.locked ? 'red' : ''}">${money(w.balance - w.locked, w.unit)}</b><br><span class="mute">dùng được</span>` : money(w.balance, w.unit)}</span>`
function savedCard(w) {
  const x = nextDue(w)
  return x && h`<div class="card" style="margin-top:12px"><button class="f" data-a="saved" data-v="${w.id}">${icon('piggy-bank')}<span class="m">${x.count} sổ tiết kiệm, ${money(w.locked, w.unit)}<small>Tới hạn gần nhất ${dmy(x.date)}, ${x.back ? `${x.closes ? 'nhận về' : 'nhận lãi'} ${money(x.back, w.unit)}` : 'gửi tiếp cả gốc và lãi'}</small></span>${icon('chevron-right')}</button>${canSave(w) && h`<button class="f" data-a="newDeposit" data-v="${w.id}" style="color:var(--green-ink);font-weight:600">${icon('plus')}<span class="m">Mở sổ mới</span></button>`}</div>`
}
const termText = d => `${d.term} ${d.term_unit === 'month' ? 'tháng' : 'ngày'}`
const depositRow = d => h`<button class="row ${d.closed_date ? 'ghosted' : ''}" data-a="deposit" data-v="${d.id}">${dot({ icon: 'piggy-bank', color: '#3f8fd6' })}<span class="m"><p>${d.name}</p><p class="mute">${termText(d)}, ${pct(d.rate)}/năm</p><p class="mute" style="white-space:normal">${d.closed_date ? `Tất toán ${dmy(d.closed_date)}` : `${dmy(d.end_date)} ${AT_END[d.on_end]}`}</p></span><span class="e">${money(d.principal, unitOf(d.wallet_id))}<br><span class="blue">+${money(d.closed_date ? d.earned : d.expect, unitOf(d.wallet_id))}</span></span></button>`
/** Việc cần để ý ở Tổng quan: sổ sắp đáo hạn và sổ vừa tự gửi tiếp. */
function depositNews() {
  const news = openDeposits().filter(d => d.review || d.end_date <= plus(today(), 7))
  return news.length > 0 && h`<div class="card">${news.map(d => h`<button class="f" data-a="deposit" data-v="${d.id}">${icon('piggy-bank')}<span class="m">${d.name}<small>${d.review ? `Đã tự gửi tiếp với lãi suất cũ ${pct(d.rate)}, hãy kiểm tra lại` : `Đáo hạn ${nice(d.end_date).toLowerCase()}`}</small></span>${icon('chevron-right')}</button>`)}</div>`
}
function depositList() {
  return open({
    title: 'Sổ tiết kiệm',
    side: () => h`<button class="ic" data-a="new" aria-label="Mở sổ">${icon('plus')}</button>`,
    body() {
      const live = openDeposits(), old = S.deposits.filter(d => d.closed_date), sum = k => live.reduce((n, d) => n + worth(d[k], unitOf(d.wallet_id)), 0)
      if (!S.deposits.length) return h`${empty('piggy-bank', 'Nhập một lần số tiền, lãi suất và kỳ hạn, app tự tính lãi và ghi vào sổ khi đáo hạn')}<div style="padding:0 24px"><button class="btn" data-a="new">Mở sổ tiết kiệm</button></div>`
      return h`${live.length > 0 && h`<div class="card pad"><p class="mute">Đang gửi</p><p class="big">${money(sum('principal'))}</p>${facts([['Lãi còn sẽ nhận', money(sum('expect')), 'blue']])}</div><div class="card">${live.map(depositRow)}</div>`}${old.length > 0 && h`<div class="cap"><h2>Đã tất toán</h2></div><div class="card">${old.map(depositRow)}</div>`}`
    },
    on: { new: () => depositForm() },
  })
}
function depositPage(id) {
  let d, rows = []
  return open({
    title: 'Sổ tiết kiệm',
    async load() { d = S.deposits.find(x => x.id === id); this.title = d?.name || 'Sổ tiết kiệm'; rows = d ? await listOf('deposit', id) : [] },
    side: () => d && !d.closed_date ? h`<button class="ic" data-a="edit" aria-label="Sửa">${icon('pencil')}</button>` : h`<span class="ic"></span>`,
    body() {
      if (!d) return empty('piggy-bank', 'Sổ này đã được xoá')
      const u = unitOf(d.wallet_id), len = gap(d.start_date, d.end_date), gone = Math.max(0, Math.min(len, gap(d.start_date, today()))), live = !d.closed_date
      return h`${d.review && h`<div class="card pad"><p>Kỳ này được app tự mở với lãi suất cũ ${pct(d.rate)}. Ngân hàng có đổi lãi suất không?</p><button class="btn soft" data-a="edit" style="margin-top:10px">Kiểm tra và lưu lại</button></div>`}
        <div class="card pad"><p class="mute">Tiền gốc</p><p class="big">${money(d.principal, u)}</p>${live && h`<div class="bar"><i style="width:${gone / len * 100}%"></i></div><p class="mute">${gap(today(), d.end_date) > 0 ? `Còn ${gap(today(), d.end_date)} ngày` : 'Đáo hạn hôm nay'}</p>`}</div>
        <div class="card pad">${facts([['Ví', wal(d.wallet_id)?.name], ['Lãi suất', `${pct(d.rate)}/năm`], ['Lãi suất nếu rút sớm', `${pct(d.early_rate)}/năm`], ['Ngày gửi', dmy(d.start_date)], ['Kỳ hạn', termText(d)], [live ? 'Đáo hạn' : 'Tất toán', dmy(live ? d.end_date : d.closed_date)], ['Nhận lãi', PAYOUT[d.payout]], live && ['Khi đáo hạn', ON_END[d.on_end]], ['Lãi đã ghi vào sổ', money(d.earned, u)], live && ['Lãi còn sẽ nhận', money(d.expect, u), 'blue'], live && d.on_end === 'close' && ['Nhận về khi đáo hạn', money(backAtEnd(d), u)], d.note && ['Ghi chú', d.note]])}</div>
        ${rows.length > 0 && h`<div class="cap"><h2>Lãi đã ghi</h2></div><div class="card">${rows.map(t => txRow(t, true))}</div>`}
        <div class="card pad">${live && h`<button class="btn soft" data-a="out">Tất toán sớm hoặc rút một phần</button>`}<button class="btn bad" data-a="del">Xoá sổ nhập nhầm</button></div>`
    },
    on: {
      edit: () => depositForm({ ...d }), out: () => withdrawForm(d),
      async del() { if (await ask(`Xoá ${d.name}?`, rows.length ? 'Các khoản lãi app đã ghi cho sổ này cũng bị xoá. Nếu bạn đã rút tiền thật, hãy dùng Tất toán.' : 'Chỉ xoá khi nhập nhầm. Nếu bạn đã rút tiền thật, hãy dùng Tất toán.', 'Xoá')) await commit(`/api/deposits/${id}`, 'DELETE', null, 'Đã xoá sổ') },
    },
  })
}
const rateField = (name, label, v) => h`<div class="f">${icon('percent')}<label><small>${label}</small><input name="${name}" id="${name}" type="text" inputmode="decimal" autocomplete="off" placeholder="0" value="${v ? String(v / 100).replace('.', ',') : ''}"></label><b class="mute">%/năm</b></div>`
const readRate = i => Math.round(Number(i.value.replace(',', '.').replace(/[^\d.]/g, '')) * 100) || 0
function depositForm(init = {}) {
  const banks = active().filter(canSave)
  if (!banks.length) return toast('Hãy tạo ví ngân hàng trước')
  const m = { id: 0, wallet_id: (banks.find(w => w.icon === 'landmark' || isBank(w.icon)) || banks[0]).id, name: 'Sổ tiết kiệm', principal: 0, rate: 0, early_rate: 10, start_date: today(), term: 6, term_unit: 'month', payout: 'end', on_end: 'close', note: '', past: true, ...init }
  const was = init.id ? init.principal : 0
  /** Ngày gửi và kỳ hạn chỉ đổi được khi sổ chưa nhận lãi, vì lãi đã ghi tính theo kỳ cũ. */
  const loose = !m.id || !m.paid && !m.step && !m.earned
  const preview = () => {
    if (!m.principal || !m.rate || !m.term || !m.start_date) return 'Nhập số tiền, lãi suất và kỳ hạn để xem lãi dự kiến.'
    const end = m.term_unit === 'month' ? addMonths(m.start_date, m.term) : plus(m.start_date, m.term), u = unitOf(m.wallet_id)
    if (loose && end <= today()) return `Kỳ này đã đáo hạn ngày ${dmy(end)}. Hãy nhập kỳ đang gửi: ngày bắt đầu kỳ mới và số tiền gốc hiện tại.`
    return `Đáo hạn ${dmy(end)}, lãi cả kỳ khoảng ${plain(interest(m.principal, m.rate, gap(m.start_date, end)), u)} ${UNITS[u].sign}.`
  }
  const page = {
    title: m.id ? 'Sửa sổ tiết kiệm' : 'Mở sổ tiết kiệm',
    body() {
      const w = wal(m.wallet_id), past = loose && m.start_date < today() && m.payout !== 'end'
      return h`<div class="card">${amountField(m.principal, 'Tiền gửi', { name: 'principal', unit: w.unit })}${m.id ? '' : pickField('wallet', dot(w), `Lấy từ ví, dùng được ${money(w.balance - w.locked, w.unit)}`, w.name)}${textField('piggy-bank', 'name', 'Tên sổ', m.name)}</div>
        <div class="card">${rateField('rate', 'Lãi suất', m.rate)}${rateField('early_rate', 'Lãi suất nếu rút sớm', m.early_rate)}${loose && h`${dateField('calendar', 'start_date', 'Ngày gửi', m.start_date, { required: true, max: today() })}${textField('calendar-days', 'term', 'Kỳ hạn', m.term || '', 'number', 'min="1"')}${selectField('repeat', 'term_unit', 'Tính theo', m.term_unit, m.id && m.payout === 'month' ? { month: 'Tháng' } : { month: 'Tháng', day: 'Ngày' })}`}${!m.id && h`${selectField('banknote', 'payout', 'Nhận lãi', m.payout, m.term_unit === 'day' ? { end: PAYOUT.end, start: PAYOUT.start } : PAYOUT)}`}${selectField('rotate-ccw', 'on_end', 'Khi đáo hạn', m.on_end, m.payout === 'end' ? ON_END : { close: 'Trả gốc về ví', principal: ON_END.principal })}${textField('message-square-text', 'note', 'Ghi chú', m.note)}</div>
        ${past && h`<div class="card">${checkField('past', 'Lãi đã nhận trước hôm nay có sẵn trong số dư', m.past, 'Bật thì app không ghi lại các khoản lãi cũ')}</div>`}
        <p id="preview" style="padding:0 16px 12px">${preview()}</p>${!m.id && h`<p class="mute" style="padding:0 16px 12px">Tiền gửi vẫn nằm trong số dư ví và chuyển sang phần đang khoá. Nếu sổ có từ trước, số dư ví phải gồm cả khoản này.</p>`}${!loose && h`<p class="mute" style="padding:0 16px 12px">Sổ đã nhận lãi nên không đổi được tiền gốc, ngày gửi và kỳ hạn.</p>`}`
    },
    live() { const el = $('#preview', page.el); if (el) el.textContent = preview() },
    foot: () => saveBtn(m.id ? 'Lưu' : 'Mở sổ'),
    input: {
      rate: i => { m.rate = readRate(i); page.live() }, early_rate: i => { m.early_rate = readRate(i) },
      term: i => { m.term = Math.max(0, Math.floor(Number(i.value) || 0)); page.live() },
      term_unit: i => { m.term_unit = i.value; if (m.payout === 'month') m.payout = 'end'; page.again() },
      payout: i => { m.payout = i.value; if (m.payout !== 'end' && m.on_end === 'all') m.on_end = 'principal'; page.again() },
      on_end: i => { m.on_end = i.value }, past: i => { m.past = i.checked },
      start_date: i => { m.start_date = i.value; if (i.value) page.again() },
    },
    on: {
      wallet: () => pickWallet(id => { const w = wal(id); if (!canSave(w)) throw new Error('Chọn ví cơ bản bằng tiền đồng hoặc ngoại tệ'); if (w.unit !== unitOf(m.wallet_id)) m.principal = 0; m.wallet_id = id; page.again() }),
      save: () => {
        if (m.id && was !== m.principal && m.paid) throw new Error('Sổ đã nhận lãi nên không đổi được tiền gốc')
        return commit(`/api/deposits?today=${today()}&past=${m.past && m.start_date < today() ? 1 : 0}`, 'POST', m, m.id ? 'Đã lưu sổ' : 'Đã mở sổ tiết kiệm')
      },
    },
  }
  return form(m, page)
}
function withdrawForm(d) {
  const u = unitOf(d.wallet_id), m = { amount: d.principal, interest: 0, date: today() }
  const calc = () => { m.interest = m.date ? interest(Math.min(m.amount, d.principal), d.early_rate, Math.max(0, gap(d.start_date, m.date))) : 0 }
  calc()
  const share = () => d.principal ? Math.floor(d.paid * Math.min(m.amount, d.principal) / d.principal) : 0
  const text = () => {
    const net = m.interest - share(), full = m.amount >= d.principal
    return h`${facts([share() > 0 && ['Lãi đã nhận trước', money(share(), u)], [net < 0 ? 'Phải hoàn lại' : 'Lãi ghi vào sổ', money(Math.abs(net), u), net < 0 ? 'red' : 'blue'], [full ? 'Nhận về ví' : 'Rút về ví', money(m.amount + net, u)], !full && ['Còn gửi tiếp, giữ lãi cũ', money(d.principal - m.amount, u)]])}`
  }
  const page = {
    title: 'Rút tiết kiệm',
    body: () => h`<div class="card">${amountField(m.amount, `Rút bao nhiêu, tối đa ${money(d.principal, u)}`, { unit: u })}${dateField('calendar', 'date', 'Ngày rút', m.date, { required: true, max: today() })}${amountField(m.interest, `Lãi ngân hàng trả cho phần rút (${pct(d.early_rate)}/năm)`, { name: 'interest', unit: u })}</div><div class="card pad" id="result">${text()}</div><p class="mute" style="padding:0 16px">Lãi được tính theo lãi suất rút sớm. Nếu ngân hàng trả khác, hãy sửa lại cho đúng.</p>`,
    live(k) {
      if (k !== 'interest') { calc(); const i = $('[name=interest]', page.el); if (i) { i.value = typed(m.interest, u); const s = $('small.hint', i.parentNode); if (s) s.textContent = hint(m.interest, u) } }
      $('#result', page.el).innerHTML = text()
    },
    foot: () => saveBtn('Rút tiền'),
    on: { save: () => commit(`/api/deposits/${d.id}/withdraw`, 'POST', { ...m, today: today() }, m.amount === d.principal ? 'Đã tất toán' : 'Đã rút một phần') },
  }
  return form(m, page)
}

// ---------- Nhóm ----------
function categoryList() {
  let kind = 'expense'
  const page = {
    title: 'Nhóm',
    side: () => h`<button class="ic" data-a="new" aria-label="Thêm nhóm">${icon('plus')}</button>`,
    body: () => h`<div class="card">${seg('kind', kind, { expense: 'Khoản chi', income: 'Khoản thu', debt: 'Vay/Nợ' })}</div><div class="card">${categoryTree(kind).map(catRow)}</div>`,
    on: {
      kind: k => { kind = k; paint(page) }, new: () => categoryForm({ kind: kind === 'income' ? 'income' : 'expense' }),
      pick: id => { const c = cat(Number(id)); return c.special ? toast('Đây là nhóm mặc định, không sửa được') : categoryForm(c) },
    },
  }
  return open(page)
}
function categoryForm(c) {
  const m = { id: 0, name: '', icon: 'package', color: COLORS[8], parent_id: 0, ...c }
  const page = {
    title: m.id ? 'Sửa nhóm' : 'Thêm nhóm',
    body: () => h`<div class="card">${m.id ? '' : selectField('layers', 'kind', 'Loại nhóm', m.kind, { expense: 'Khoản chi', income: 'Khoản thu' })}<div class="f">${dot(m)}<label><small>Tên nhóm</small><input name="name" id="name" value="${m.name}" autocomplete="off"></label></div>${pickField('parent', 'folder-tree', 'Nhóm cha', m.parent_id ? cat(m.parent_id).name : '', 'Không có')}</div>${look(m, CAT_ICONS)}${m.id > 0 && h`<div class="card pad"><button class="btn soft" data-a="merge">Gộp sang nhóm khác</button><button class="btn bad" data-a="del">Xoá nhóm</button></div>`}`,
    foot: () => saveBtn(),
    input: { kind: i => { m.kind = i.value; m.parent_id = 0; page.again() } },
    on: {
      ...lookOn(m, () => page),
      parent: () => pickCategory(id => { const p = cat(id); m.parent_id = id ? p.parent_id || p.id : 0; page.again() }, { kind: m.kind, all: 'Không có nhóm cha', not: m.id, title: 'Chọn nhóm cha' }),
      save: () => commit('/api/categories', 'POST', m, 'Đã lưu nhóm'),
      merge: () => pickCategory(async id => { if (await ask(`Gộp ${m.name} vào ${cat(id).name}?`, 'Giao dịch được chuyển sang nhóm mới, ngân sách của nhóm cũ bị xoá.', 'Gộp')) await commit(`/api/categories/${m.id}?into=${id}`, 'DELETE', null, 'Đã gộp nhóm') }, { kind: m.kind, not: m.id, title: 'Gộp vào nhóm' }),
      async del() { if (await ask(`Xoá nhóm ${m.name}?`, 'Ngân sách của nhóm cũng bị xoá. Nhóm đang có giao dịch thì phải gộp sang nhóm khác.', 'Xoá')) await commit(`/api/categories/${m.id}`, 'DELETE', null, 'Đã xoá nhóm') },
    },
  }
  return form(m, page)
}

// ---------- Ngân sách ----------
function budgetForm(b) {
  const m = { id: 0, category_id: -1, wallet_id: 0, amount: 0, period: 'month', start_date: today(), end_date: plus(today(), 29), repeats: true, ...b }
  const page = {
    title: m.id ? 'Sửa ngân sách' : 'Thêm ngân sách',
    body() {
      const c = m.category_id > 0 ? cat(m.category_id) : null, w = wal(m.wallet_id)
      return h`<div class="card">${pickField('cat', c ? dot(c) : 'layers', 'Nhóm', c ? c.name : m.category_id === 0 ? 'Tất cả các nhóm chi' : '', 'Chọn nhóm')}${amountField(m.amount)}${selectField('calendar', 'period', 'Thời gian', m.period, { week: 'Tuần này', month: 'Tháng này', quarter: 'Quý này', year: 'Năm nay', custom: 'Tự chọn ngày' })}${m.period === 'custom' && h`${dateField('calendar-days', 'start_date', 'Từ ngày', m.start_date, { required: true })}${dateField('calendar-days', 'end_date', 'Đến ngày', m.end_date, { required: true })}`}${pickField('wallet', w ? dot(w) : 'wallet', 'Ví', w ? w.name : 'Mọi ví')}</div>${m.period !== 'custom' && h`<div class="card">${checkField('repeats', 'Lặp lại ngân sách', m.repeats, 'Tự mở lại khi sang kỳ mới')}</div>`}`
    },
    foot: () => saveBtn(),
    on: {
      cat: () => pickCategory(id => { m.category_id = id; page.again() }, { kind: 'expense', all: 'Tất cả các nhóm chi' }),
      wallet: () => pickWallet(id => { m.wallet_id = id; page.again() }, true),
      save: () => { if (m.category_id < 0) throw new Error('Chưa chọn nhóm'); return commit(`/api/budgets?today=${today()}`, 'POST', m, 'Đã lưu ngân sách') },
    },
  }
  return form(m, page)
}
function budgetPage(id) {
  let b, rep
  return open({
    title: 'Chi tiết ngân sách',
    async load() { b = S.budgets.find(x => x.id === id); if (b) rep = await list(b.start_date, b.end_date, b.wallet_id || -1) },
    side: () => b ? h`<button class="ic" data-a="edit" aria-label="Sửa">${icon('pencil')}</button>` : h`<span class="ic"></span>`,
    body() {
      if (!b) return empty('piggy-bank', 'Ngân sách này đã được xoá')
      const len = gap(b.start_date, b.end_date) + 1, passed = Math.max(0, Math.min(len, gap(b.start_date, today()) + 1)), rest = len - passed, left = b.amount - b.spent
      const daily = passed ? b.spent / passed : 0
      const rows = rep.filter(t => { const c = cat(t.category_id); return c.kind === 'expense' && !t.exclude && (b.wallet_id || wal(t.wallet_id)?.include_total) && (!b.category_id || c.id === b.category_id || c.parent_id === b.category_id) })
      const line = (k, v, cls = '') => h`<div><span class="mute">${k}</span><b class="${cls}">${v}</b></div>`
      return h`<div class="card pad"><div style="display:flex;gap:14px;align-items:center">${budgetDot(b)}<div><p>${budgetName(b)}</p><p class="big">${money(b.amount)}</p></div></div>${budgetBar(b)}<div class="sum" style="padding:0;margin:0">${line('Đã chi', money(b.spent))}${line(left < 0 ? 'Vượt' : 'Còn lại', money(Math.abs(left)), left < 0 ? 'red' : '')}${line('Thời gian', `${dmy(b.start_date)} – ${dmy(b.end_date)}`)}${line('Ví', b.wallet_id ? wal(b.wallet_id)?.name : 'Mọi ví')}${b.repeats && line('Lặp lại', 'Có')}</div></div>
        ${passed > 0 && rest > 0 && h`<div class="card pad"><div class="sum" style="padding:0;margin:0">${line('Thực tế mỗi ngày', money(Math.round(daily)))}${line('Nên chi mỗi ngày', money(Math.max(0, Math.round(left / rest))))}${line('Dự kiến cuối kỳ', money(Math.round(daily * len)), daily * len > b.amount ? 'red' : '')}</div></div>`}
        <div class="cap"><h2>Giao dịch trong ngân sách</h2></div>${rows.length ? h`<div class="card">${rows.map(t => txRow(t, true))}</div>` : empty('notebook-text', 'Chưa có khoản chi nào')}<div class="card pad"><button class="btn bad" data-a="del">Xoá ngân sách</button></div>`
    },
    on: { edit: () => budgetForm({ ...b }), async del() { if (await ask('Xoá ngân sách này?', 'Giao dịch vẫn được giữ nguyên.', 'Xoá')) await commit(`/api/budgets/${id}`, 'DELETE', null, 'Đã xoá ngân sách') } },
  })
}

// ---------- Hoá đơn và giao dịch định kỳ ----------
const FREQ = { day: 'ngày', week: 'tuần', month: 'tháng', year: 'năm' }
function scheduleList(kind) {
  const bill = kind === 'bill'
  const row = s => {
    const c = cat(s.category_id), g = s.next_date ? gap(today(), s.next_date) : null
    const when = g == null ? 'Đã kết thúc' : bill && g < 0 ? `Quá hạn ${-g} ngày` : bill && g === 0 ? 'Đến hạn hôm nay' : `Lần tới: ${nice(s.next_date)}`
    return h`<div class="row"><button class="row" style="border:0;padding:0" data-a="edit" data-v="${s.id}">${dot(c)}<span class="m"><p>${s.note || c.name}</p><p class="mute">${money(s.amount, unitOf(s.wallet_id))}, mỗi ${s.every > 1 ? `${s.every} ` : ''}${FREQ[s.freq]}</p><p class="mute ${bill && g != null && g <= 0 ? 'red' : ''}">${when}</p></span></button>${g != null && h`<button class="link" data-a="post" data-v="${s.id}" style="white-space:nowrap">${bill ? 'Chọn' : 'Ghi ngay'}</button>`}</div>`
  }
  return open({
    title: bill ? 'Hoá đơn' : 'Giao dịch định kỳ',
    side: () => h`<button class="ic" data-a="new" aria-label="Thêm">${icon('plus')}</button>`,
    body() {
      const all = S.schedules.filter(s => s.kind === kind)
      if (!all.length) return h`${empty(bill ? 'receipt' : 'repeat', bill ? 'Thêm YouTube, tiền điện, internet. Tới ngày app hiện lại để bạn chọn lưu hay bỏ qua' : 'Lương, tiền nhà, gói thuê bao sẽ tự ghi vào sổ khi đến ngày')}<div style="padding:0 24px"><button class="btn" data-a="new">${bill ? 'Thêm hoá đơn' : 'Thêm giao dịch định kỳ'}</button></div>`
      const due = bill ? all.filter(s => s.next_date && s.next_date <= plus(today(), 3)) : [], rest = all.filter(s => !due.includes(s))
      return h`${due.length > 0 && h`<div class="cap"><h2>Cần trả</h2></div><div class="card">${due.map(row)}</div>`}${rest.length > 0 && h`${due.length > 0 && h`<div class="cap"><h2>Sắp tới</h2></div>`}<div class="card">${rest.map(row)}</div>`}`
    },
    on: {
      new: () => scheduleForm({ kind }), edit: id => scheduleForm(S.schedules.find(s => s.id === Number(id))),
      post: id => askSchedule(id),
    },
  })
}
/** Hỏi lưu kỳ này vào sổ hay bỏ qua. Đóng lại mà không chọn thì hoá đơn vẫn nằm chờ. */
async function askSchedule(id) {
  const s = S.schedules.find(x => x.id === Number(id))
  if (!s?.next_date) return
  const bill = s.kind === 'bill', what = s.note || cat(s.category_id).name, body = { today: today(), due: s.next_date }
  const r = await sheet(h`<h2>${bill ? `Lưu ${what}?` : `Ghi ${what}`}</h2><p class="mute">Ghi ${money(s.amount, unitOf(s.wallet_id))} vào ví ${wal(s.wallet_id)?.name} với ngày hôm nay, rồi dời lịch sang kỳ sau.${bill && s.next_date !== today() && ` Kỳ này: ${nice(s.next_date)}.`}</p><button class="btn" data-a="yes">Lưu vào sổ</button>${bill && h`<button class="btn soft" data-a="skip">Bỏ qua kỳ này</button>`}<button class="btn soft" data-a="no">${bill ? 'Để sau' : 'Huỷ'}</button>`)
  if (r === 'yes') await commit(`/api/schedules/${s.id}/post`, 'POST', body, bill ? `Đã lưu ${what}` : 'Đã ghi vào sổ', 0)
  if (r === 'skip') await commit(`/api/schedules/${s.id}/skip`, 'POST', body, `Đã bỏ qua ${what} kỳ này`, 0)
}
/** Hoá đơn tới ngày, hiện ở Tổng quan để chọn lưu hay bỏ qua. */
const billCards = () => { const bs = S.schedules.filter(s => s.kind === 'bill' && s.next_date && s.next_date <= today()); return bs.length > 0 && h`<div class="card">${bs.map(s => { const g = gap(s.next_date, today()); return h`<button class="f" data-a="bill" data-v="${s.id}">${icon('receipt')}<span class="m">${s.note || cat(s.category_id).name} ${money(s.amount, unitOf(s.wallet_id))}<small class="${g ? 'red' : 'amber'}">${g ? `Quá hạn ${g} ngày` : 'Đến hạn hôm nay'}, bấm để lưu hoặc bỏ qua</small></span>${icon('chevron-right')}</button>` })}</div>` }
function scheduleForm(s) {
  const m = { id: 0, wallet_id: usualWallet().id, category_id: 0, amount: 0, note: '', freq: 'month', every: 1, start_date: today(), until_date: '', max_count: 0, ...s }
  const bill = m.kind === 'bill'
  const page = {
    title: `${m.id ? 'Sửa' : 'Thêm'} ${bill ? 'hoá đơn' : 'giao dịch định kỳ'}`,
    body() {
      const c = m.category_id ? cat(m.category_id) : null, w = wal(m.wallet_id)
      return h`<div class="card">${amountField(m.amount, 'Số tiền', { unit: w.unit })}${pickField('cat', c ? dot(c) : 'circle-plus', 'Nhóm', c?.name, 'Chọn nhóm')}${textField('message-square-text', 'note', 'Ghi chú', m.note)}${pickField('wallet', dot(w), 'Ví', w.name)}</div>
        <div class="card">${selectField('repeat', 'freq', 'Lặp theo', m.freq, { day: 'Ngày', week: 'Tuần', month: 'Tháng', year: 'Năm' })}${textField('rotate-ccw', 'every', `Cứ mỗi bao nhiêu ${FREQ[m.freq]}`, m.every, 'number')}${dateField('calendar', 'start_date', 'Tính từ ngày', m.start_date, { required: true })}${dateField('calendar-days', 'until_date', 'Lặp đến ngày (bỏ trống là mãi mãi)', m.until_date)}${textField('target', 'max_count', 'Số lần lặp (0 là không giới hạn)', m.max_count, 'number')}</div><p class="mute" style="padding:0 16px 12px">Lần đầu tiên rơi vào ${FREQ[m.freq]} kế tiếp sau ngày bắt đầu.</p>
        ${m.id > 0 && h`<div class="card pad"><button class="btn bad" data-a="del">Xoá lịch</button></div>`}`
    },
    foot: () => saveBtn(),
    on: {
      cat: () => pickCategory(id => { m.category_id = id; page.again() }, bill ? { kind: 'expense' } : {}),
      wallet: () => pickWallet(id => { moveTo(m, id); page.again() }),
      save: () => commit(`/api/schedules?today=${today()}`, 'POST', m, 'Đã lưu lịch'),
      async del() { if (await ask('Xoá lịch này?', 'Các giao dịch đã ghi vẫn được giữ.', 'Xoá')) await commit(`/api/schedules/${m.id}`, 'DELETE', null, 'Đã xoá lịch') },
    },
  }
  return form(m, page)
}

// ---------- Sổ nợ ----------
const REMIND = { 0: 'Đúng ngày hẹn', 1: 'Trước 1 ngày', 3: 'Trước 3 ngày', 7: 'Trước 1 tuần', 14: 'Trước 2 tuần', 30: 'Trước 1 tháng' }
const phoneText = p => /^0\d{9}$/.test(p) ? `${p.slice(0, 4)} ${p.slice(4, 7)} ${p.slice(7)}` : p
/** Hạn trả đọc cho người: chữ và màu. */
const dueText = d => { const g = gap(today(), d.due); return [g < 0 ? `Quá hẹn ${-g} ngày` : g === 0 ? 'Hẹn trả hôm nay' : `Hẹn trả ${dmy(d.due)}`, g <= 0 ? 'red' : g <= 7 ? 'amber' : 'mute'] }
/** Gom khoản nợ theo người. Cùng số điện thoại là một người dù ghi tên khác nhau; khoản không có số thì
 *  theo tên, và nhập vào người có số nếu tên đó chỉ thuộc về một số. */
function people() {
  const byName = new Map(), out = new Map()
  for (const d of S.debts) if (d.phone) { const n = fold(d.person); byName.set(n, (byName.get(n) || new Set()).add(d.phone)) }
  for (const d of S.debts) {
    const n = fold(d.person), one = byName.get(n)
    const key = d.phone || (n && one?.size === 1 ? [...one][0] : `name:${n}`)
    const p = out.get(key) || { key, name: '', phone: '', debts: [] }
    p.name ||= d.person; p.phone ||= d.phone
    p.debts.push(d); out.set(key, p)
  }
  for (const p of out.values()) {
    const left = side => p.debts.filter(d => d.special === side).reduce((n, d) => n + worth(d.amount - d.paid, unitOf(d.wallet_id)), 0)
    // Trả dư thì phần dư là người kia đang giữ tiền của mình, nên tính sang bên còn lại.
    const debt = left('debt'), loan = left('loan')
    p.owe = Math.max(debt, 0) + Math.max(-loan, 0); p.lent = Math.max(loan, 0) + Math.max(-debt, 0); p.name ||= p.phone ? phoneText(p.phone) : 'Không ghi tên'
    p.due = p.debts.filter(d => d.due && d.paid < d.amount).sort((a, b) => a.due < b.due ? -1 : 1)[0]
  }
  return [...out.values()].sort((a, b) => Math.abs(b.lent - b.owe) - Math.abs(a.lent - a.owe))
}
const dueSoon = () => S.debts.filter(d => d.due && d.paid < d.amount && d.due <= plus(today(), Math.max(d.remind, 1)))
const dueCards = () => { const ds = dueSoon(); return ds.length > 0 && h`<div class="card">${ds.map(d => { const [t, c] = dueText(d); return h`<button class="f" data-a="tx" data-v="${d.id}">${icon('handshake')}<span class="m">${d.special === 'loan' ? `${d.person || 'Một người'} nợ bạn` : `Bạn nợ ${d.person || 'một người'}`} ${money(d.amount - d.paid, unitOf(d.wallet_id))}<small class="${c}">${t}</small></span>${icon('chevron-right')}</button>` })}</div>` }
function debtList() {
  let side = 'loan'
  const page = {
    title: 'Sổ nợ',
    side: () => h`<button class="ic" data-a="new" aria-label="Thêm khoản nợ">${icon('plus')}</button>`,
    body() {
      const all = people(), open_ = all.filter(p => p.owe || p.lent), done = all.filter(p => !p.owe && !p.lent), sum = k => all.reduce((n, p) => n + p[k], 0)
      const row = p => { const net = p.lent - p.owe, due = p.due && dueText(p.due); return h`<button class="row" data-a="who" data-v="${p.key}">${dot({ icon: 'user', color: net < 0 ? '#c0504d' : '#3f8fd6' })}<span class="m"><p>${p.name}</p><p class="${due ? due[1] : 'mute'}" style="font-size:14px">${due ? due[0] : p.phone ? phoneText(p.phone) : `${p.debts.length} khoản`}</p></span><span class="e ${net ? tone(net) : 'mute'}">${money(Math.abs(net))}<br><span class="mute">${net > 0 ? 'nợ bạn' : net < 0 ? 'bạn nợ' : 'hết nợ'}</span></span></button>` }
      if (!all.length) return h`${empty('handshake', 'Ghi khoản cho vay hoặc đi vay, app tính phần còn lại và nhắc khi tới hẹn')}<div style="padding:0 24px"><button class="btn" data-a="new">Thêm khoản nợ</button></div>`
      return h`<div class="card pad">${facts([['Người khác nợ bạn', money(sum('lent')), 'blue'], ['Bạn nợ người khác', money(sum('owe')), 'red']])}</div>${open_.length > 0 && h`<div class="card">${open_.map(row)}</div>`}${done.length > 0 && h`<div class="cap"><h2>Đã xong</h2></div><div class="card ghosted">${done.map(row)}</div>`}`
    },
    on: {
      who: k => personPage(k),
      new: () => sheet(h`<h2>Khoản nợ mới</h2><button class="f" data-a="loan">${icon('handshake')}<span class="m">Tôi cho vay<small>Người khác sẽ trả lại tôi</small></span></button><button class="f" data-a="debt">${icon('hand-coins')}<span class="m">Tôi đi vay<small>Tôi sẽ trả lại người khác</small></span></button>`,
        { loan: () => guard(() => newDebt('loan')), debt: () => guard(() => newDebt('debt')) }),
    },
  }
  return open(page)
}
const newDebt = (kind, who = {}) => openForm({ category_id: special(kind).id, person: who.name && !who.key?.startsWith('name:') ? who.name : who.name === 'Không ghi tên' ? '' : who.name || '', phone: who.phone || '' })
function personPage(key) {
  let p, rows = []
  return open({
    title: 'Sổ nợ',
    async load() {
      p = people().find(x => x.key === key); this.title = p?.name || 'Sổ nợ'
      const ids = new Set(p?.debts.map(d => d.id))
      rows = p ? (await listOf('debt')).filter(t => ids.has(t.id) || ids.has(t.ref_id)) : []
    },
    body() {
      if (!p) return empty('handshake', 'Không còn khoản nợ nào với người này')
      const net = p.lent - p.owe, live = p.debts.filter(d => d.paid < d.amount)
      const row = d => { const u = unitOf(d.wallet_id), due = d.due && dueText(d); return h`<div class="row"><button class="row" style="border:0;padding:0" data-a="tx" data-v="${d.id}"><span class="m"><p>${d.special === 'loan' ? 'Còn phải thu' : 'Còn phải trả'} ${money(d.amount - d.paid, u)}</p><p class="mute">${d.special === 'loan' ? 'Cho vay' : 'Vay'} ${dmy(d.date)}${d.paid > 0 && `, đã trả ${money(d.paid, u)}`}${d.note && `, ${d.note}`}</p>${due && h`<p class="${due[1]}" style="font-size:14px">${due[0]}</p>`}${d.paid > 0 && h`<div class="bar"><i style="width:${Math.min(100, d.paid / d.amount * 100)}%"></i></div>`}</span></button><button class="link" data-a="pay" data-v="${d.id}" style="white-space:nowrap">${d.special === 'debt' ? 'Trả nợ' : 'Thu nợ'}</button></div>` }
      return h`<div class="card pad"><p class="mute">${net > 0 ? `${p.name} nợ bạn` : net < 0 ? `Bạn nợ ${p.name}` : 'Đã xong nợ'}</p><p class="big ${net ? tone(net) : ''}">${money(Math.abs(net))}</p>${p.owe > 0 && p.lent > 0 && facts([['Còn phải thu', money(p.lent), 'blue'], ['Còn phải trả', money(p.owe), 'red']])}${p.phone && h`<a class="btn soft" href="tel:${p.phone}" style="display:flex;align-items:center;justify-content:center;gap:8px;margin-top:12px;text-decoration:none">${icon('phone')}Gọi ${phoneText(p.phone)}</a>`}</div>
        ${live.length > 0 && h`<div class="cap"><h2>Chưa xong</h2></div><div class="card">${live.map(row)}</div>`}
        <div class="card pad"><button class="btn soft" data-a="lend">Cho vay thêm</button><button class="btn soft" data-a="borrow">Vay thêm</button></div>
        <div class="cap"><h2>Lịch sử vay trả</h2></div><div class="card">${rows.map(t => txRow(t, true))}</div>`
    },
    on: { pay: id => payDebt(S.debts.find(d => d.id === Number(id))), lend: () => newDebt('loan', p), borrow: () => newDebt('debt', p) },
  })
}

/** Ô người: gõ tay có gợi ý tên đã dùng, hoặc chọn thẳng từ danh bạ trên Chrome Android. */
const canPick = 'contacts' in navigator && 'ContactsManager' in window
const personField = (label, m, ic = 'user') => h`<div class="f">${icon(ic)}<label><small>${label}</small><input name="person" id="person" value="${m.person}" autocomplete="off" list="known"></label>${canPick && h`<button class="link" data-a="contact" style="white-space:nowrap">Danh bạ</button>`}<datalist id="known">${[...new Set(people().filter(p => !p.key.startsWith('name:') || p.name !== 'Không ghi tên').map(p => p.name))].map(n => h`<option value="${n}">`)}</datalist></div>`
/** Khoản vay nợ lấy cả số điện thoại để gộp người; khoản thường chỉ xin tên. */
async function pickContact(m, tel) {
  const [c] = await navigator.contacts.select(tel ? ['name', 'tel'] : ['name'])
  if (!c) return
  if (!tel) {
    const name = c.name?.find(n => n.trim())
    if (!name) return toast('Người này chưa có tên trong danh bạ')
    m.person = name.trim(); m.phone = ''
    return
  }
  const tels = [...new Map((c.tel || []).map(t => [t.replace(/\D/g, '').replace(/^84(?=\d{9})/, '0'), t])).values()]
  m.person = c.name?.[0] || ''
  m.phone = tels[0] || ''
  if (tels.length > 1) await menu(tels.map(t => ['phone', t, () => { m.phone = t }]))
}

// ---------- Dự toán năm ----------
const monthText = (s, full) => { const [y, m] = s.split('-'); return full ? `Tháng ${Number(m)}/${y}` : `T${Number(m)}/${y.slice(2)}` }
const addMonth = (s, n) => iso(new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1 + n, 1)).slice(0, 7)
/** Giống hệt `value_in` ở server: số tiền của một khoản dự kiến trong một tháng. */
function valueIn(l, month) {
  const own = l.cells.find(c => c.month === month)
  if (own) return own.amount
  const no = s => Number(s.slice(0, 4)) * 12 + Number(s.slice(5, 7)), gone = no(month) - no(l.from_month)
  if (gone < 0 || (l.to_month && month > l.to_month)) return 0
  return (l.every === 'month' || (l.every === 'quarter' && gone % 3 === 0) || (l.every === 'year' && gone % 12 === 0) || gone === 0) ? l.amount : 0
}
// ---------- Khoản lớn từng tháng ----------
// Mỗi khoản là một dòng dự toán: `once` là chỉ một tháng, `month` là lặp lại tới `to_month`. `cells` là số sửa riêng của một tháng.
// Tất cả nằm trong bản dự toán mang tên này. Hai máy cùng tạo khi mất mạng thì có hai bản, nên luôn đọc gộp.
const BIG = 'Khoản lớn từng tháng'
const bigPlans = () => S.plans.filter(p => p.name === BIG)
const monthNo = s => Number(s.slice(0, 4)) * 12 + Number(s.slice(5, 7)) - 1
const lasts = l => l.every === 'once' ? 1 : monthNo(l.to_month) - monthNo(l.from_month) + 1
function bigPage() {
  const now = today().slice(0, 7)
  let year = Number(now.slice(0, 4)) + (Number(now.slice(5)) >= 10 ? 1 : 0), lines = []
  const page = {
    title: 'Dự toán năm',
    async load() {
      // Mốc đầu của bản dự toán để ở năm 2000, nên máy chủ khỏi phải tính số thật để so sánh.
      const all = await Promise.all(bigPlans().map(p => api(`/api/plans/${p.id}?today=${today()}`)))
      lines = all.flatMap(f => f.rows.map(x => x.line)).sort((a, b) => b.flow - a.flow)
    },
    body() {
      const months = Array.from({ length: 12 }, (_, i) => `${year}-${pad(i + 1)}`)
      const sum = flow => months.reduce((n, m) => n + lines.reduce((k, l) => k + (l.flow === flow ? valueIn(l, m) : 0), 0), 0)
      const row = (l, m) => h`<button class="row" data-a="edit" data-v="${l.id} ${m}"><span class="m"><p>${l.name}</p>${l.every === 'month' && h`<p class="mute">Tháng ${monthNo(m) - monthNo(l.from_month) + 1} trong ${lasts(l)} tháng</p>`}</span><b class="e ${tone(l.flow)}">${signed(l.flow * valueIn(l, m))}</b></button>`
      return h`<div class="card"><div style="display:flex;align-items:center;justify-content:space-between"><button class="ic" data-a="year" data-v="-1" aria-label="Năm trước">${icon('chevron-left')}</button><b>Năm ${year}</b><button class="ic" data-a="year" data-v="1" aria-label="Năm sau">${icon('chevron-right')}</button></div>
          ${facts([['Thu đã ghi', money(sum(1)), 'blue'], ['Chi đã ghi', money(sum(-1)), 'red']])}<div style="height:12px"></div></div>
        ${months.map((m, i) => h`<div class="card" id="m${m}"><div class="cap in"><h2>Tháng ${i + 1}</h2><button class="link" data-a="add" data-v="${m}" aria-label="Thêm khoản vào tháng ${i + 1}">+ Thêm</button></div>${lines.filter(l => valueIn(l, m) > 0).map(l => row(l, m))}</div>`)}`
    },
    on: {
      year: v => { year += Number(v); return paint(page) },
      add: m => bigForm({ from_month: m }, m),
      edit: v => { const [id, m] = v.split(' '); return bigForm(lines.find(l => l.id === Number(id)), m) },
    },
  }
  return open(page)
}
/** Thêm hoặc sửa một khoản, mở từ tháng `month`. Khoản lặp lại thì chọn sửa riêng tháng đó hay sửa cả đợt. */
function bigForm(l, month) {
  const m = { id: 0, name: '', flow: 1, amount: 0, every: 'once', to_month: '', cells: [], ...l }
  const run = m.id > 0 && m.every === 'month', name = monthText(month, true).toLowerCase()
  let one = run, count = m.every === 'month' ? lasts(m) : 6, whole = m.amount
  if (one) m.amount = valueIn(m, month)
  const end = () => addMonth(m.from_month, count - 1)
  const span = () => m.from_month && count > 0 ? `Từ ${monthText(m.from_month, true).toLowerCase()} đến hết ${monthText(end(), true).toLowerCase()}, cộng ${num(m.amount * count)} ₫` : 'Nhập số tháng'
  const page = {
    title: m.id ? m.name : monthText(month, true),
    body: () => h`${run && h`<div class="card">${seg('one', one ? '1' : '', { 1: `Chỉ ${name}`, '': `Cả ${lasts(l)} tháng` })}</div>`}
      <div class="card">${!one && h`<div style="padding-top:6px">${seg('flow', String(m.flow), { 1: 'Thu', '-1': 'Chi' })}</div>${textField('message-square-text', 'name', 'Tên khoản', m.name, 'text', 'placeholder="Ví dụ: Lương"')}`}
        ${amountField(m.amount, one || m.every === 'once' ? 'Số tiền' : 'Số tiền mỗi tháng', { color: m.flow > 0 ? 'var(--blue)' : 'var(--red)' })}
        ${!one && h`${m.id > 0 && monthField('calendar', 'from_month', m.every === 'once' ? 'Tháng' : 'Bắt đầu từ tháng', m.from_month, { required: true })}<div style="border-top:1px solid var(--line);padding-top:4px">${seg('every', m.every, { once: 'Một lần', month: 'Lặp lại hằng tháng' })}</div>
        ${m.every === 'month' && h`<div class="f">${icon('repeat')}<label><small>Lặp trong bao nhiêu tháng</small><input name="count" id="count" type="text" inputmode="numeric" autocomplete="off" maxlength="3" value="${count || ''}"></label></div>${seg('count', String(count), { 3: '3 tháng', 6: '6 tháng', 12: '1 năm', 24: '2 năm' })}<p class="mute" id="span" style="padding-bottom:12px">${span()}</p>`}`}</div>
      ${one && h`<p class="mute" style="padding:0 16px 12px">Các tháng khác không đổi.</p>`}
      ${m.id > 0 && h`<div class="card pad"><button class="btn bad" data-a="del">${one ? `Bỏ khỏi ${name}` : run ? `Xoá cả ${lasts(l)} tháng` : 'Xoá khoản này'}</button></div>`}`,
    after(el) { if (!this.seen && !m.id) $('#name', el).focus(); this.seen = true },
    foot: () => saveBtn(),
    live: () => { const p = $('#span', page.el); if (p) p.textContent = span() },
    input: { count: i => { count = Math.min(120, digits(i.value)); i.value = count || ''; page.live() } },
    on: {
      one: v => { if (!!v === one) return; if (one) { one = false; m.amount = whole } else { whole = m.amount; one = true; m.amount = valueIn(l, month) } return page.again() },
      flow: v => { m.flow = Number(v); return page.again() },
      every: v => { m.every = v; return page.again() },
      count: v => { count = Number(v); return page.again() },
      async save() {
        if (one) return commit('/api/plan-lines', 'POST', withMonth(m.amount), `Đã sửa riêng ${name}`)
        if (!m.name.trim()) throw new Error('Nhập tên khoản')
        if (!m.amount) throw new Error('Nhập số tiền')
        if (!m.from_month) throw new Error('Chọn tháng')
        if (m.every === 'month' && !count) throw new Error('Nhập số tháng lặp lại')
        // Lặp đúng một tháng thì cũng là một lần.
        const again = m.every === 'month' && count > 1, to = again ? end() : ''
        if (page.saving) return
        page.saving = true
        try {
          m.plan_id ||= bigPlans()[0]?.id || (await api('/api/plans', 'POST', { id: 0, name: BIG, start: '2000-01', opening: 0 })).id
          await commit('/api/plan-lines', 'POST', { ...m, every: again ? 'month' : 'once', to_month: to, cells: again ? m.cells.filter(c => c.month >= m.from_month && c.month <= to) : [] }, 'Đã lưu')
        } finally { page.saving = false }
      },
      async del() {
        const left = Array.from({ length: lasts(l) }, (_, i) => addMonth(l.from_month, i)).some(x => x !== month && valueIn(l, x) > 0)
        if (one && left) return commit('/api/plan-lines', 'POST', withMonth(0), `Đã bỏ khỏi ${name}`)
        if (await ask(`Xoá ${l.name}?`, run ? `Xoá khỏi cả ${lasts(l)} tháng. Sổ thật không đổi.` : 'Sổ thật không đổi.', 'Xoá')) await commit(`/api/plan-lines/${m.id}`, 'DELETE', null, 'Đã xoá')
      },
    },
  }
  const withMonth = amount => ({ ...l, cells: [...l.cells.filter(c => c.month !== month), ...amount === l.amount ? [] : [{ month, amount }]] })
  return form(m, page)
}

// ---------- Nhắc hẹn trên điện thoại ----------
const canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const keyBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
const mySub = async () => canPush ? (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() : null
const subBody = s => { const j = s.toJSON(); return { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth } }
async function pushOn() {
  if (!S.set.vapid) throw new Error('Bộ gửi thông báo trên máy chủ chưa chạy')
  if (await Notification.requestPermission() !== 'granted') throw new Error('Bạn chưa cho phép thông báo. Mở cài đặt trang trong Chrome để bật lại')
  const reg = await navigator.serviceWorker.ready
  const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(S.set.vapid) }).catch(() => { throw new Error('Không đăng ký được thông báo, hãy thử lại khi có mạng') })
  await sendSub(s)
}
/** Thông báo soạn ở máy chủ, nên máy chủ cần biết máy này có đang ẩn số tiền không. `push_hidden` là điều đã báo lần trước. */
const sendSub = async s => { const hidden = S.hide ? '1' : '0'; await api('/api/push', 'POST', { ...subBody(s), hidden }); localStorage.push_hidden = hidden }
/** Đổi lúc mất mạng thì chưa báo được; có mạng lại hoặc mở app lần sau sẽ báo. */
async function pushHide() {
  if (localStorage.push_hidden === (S.hide ? '1' : '0')) return
  const s = await mySub()
  if (s) await sendSub(s)
}
/** Khoá trên máy chủ đổi (khôi phục sang máy khác) thì đăng ký lại, không cần người dùng làm gì. */
async function pushCheck() {
  const s = await mySub()
  if (!s || !S.set.vapid || Notification.permission !== 'granted') return
  const cur = new Uint8Array(s.options.applicationServerKey), want = keyBytes(S.set.vapid)
  if (cur.length === want.length && cur.every((x, i) => x === want[i])) return pushHide()
  await s.unsubscribe(); await pushOn()
}

// ---------- Sự kiện ----------
function eventList() {
  const row = e => h`<button class="row" data-a="event" data-v="${e.id}">${dot(e)}<span class="m"><p>${e.name}</p><p class="mute">${e.end_date ? `Đến ${dmy(e.end_date)}` : 'Không đặt ngày kết thúc'}</p></span><span class="e">${money(e.spent)}<br><span class="mute">đã chi</span></span></button>`
  return open({
    title: 'Sự kiện',
    side: () => h`<button class="ic" data-a="new" aria-label="Thêm sự kiện">${icon('plus')}</button>`,
    body() {
      const on = S.events.filter(e => !e.finished), off = S.events.filter(e => e.finished)
      return S.events.length ? h`${on.length > 0 && h`<div class="card">${on.map(row)}</div>`}${off.length > 0 && h`<div class="cap"><h2>Đã kết thúc</h2></div><div class="card">${off.map(row)}</div>`}` : h`${empty('party-popper', 'Gom chi tiêu của một chuyến đi, đám cưới hay dịp lễ vào một chỗ')}<div style="padding:0 24px"><button class="btn" data-a="new">Tạo sự kiện</button></div>`
    },
    on: { new: () => eventForm(), event: id => eventPage(Number(id)) },
  })
}
function eventPage(id) {
  let e, rows
  return open({
    title: 'Sự kiện',
    async load() { e = S.events.find(x => x.id === id); this.title = e?.name || 'Sự kiện'; rows = await listOf('event', id) },
    side: () => e ? h`<button class="ic" data-a="edit" aria-label="Sửa">${icon('pencil')}</button>` : h`<span class="ic"></span>`,
    body: () => !e ? empty('party-popper', 'Sự kiện này đã được xoá') : h`<div class="card pad"><div class="sum" style="padding:0;margin:0"><div><span class="mute">Tiền vào</span><span class="blue">${money(e.earned)}</span></div><div><span class="mute">Tiền ra</span><span class="red">${money(e.spent)}</span></div></div></div>${rows.length ? byDay(rows) : empty('notebook-text', 'Chọn sự kiện này khi thêm giao dịch để thấy ở đây')}`,
    on: { edit: () => eventForm(e) },
  })
}
function eventForm(e) {
  const m = { id: 0, name: '', icon: 'plane', color: COLORS[2], end_date: '', finished: false, ...e }
  const page = {
    title: m.id ? 'Sửa sự kiện' : 'Thêm sự kiện',
    body: () => h`<div class="card"><div class="f">${dot(m)}<label><small>Tên sự kiện</small><input name="name" id="name" value="${m.name}" autocomplete="off" placeholder="Ví dụ: Đi Đà Lạt"></label></div>${dateField('calendar', 'end_date', 'Ngày kết thúc (không bắt buộc)', m.end_date)}${m.id > 0 && checkField('finished', 'Đánh dấu đã kết thúc', m.finished)}</div>${look(m, CAT_ICONS)}${m.id > 0 && h`<div class="card pad"><button class="btn bad" data-a="del">Xoá sự kiện</button></div>`}`,
    foot: () => saveBtn(),
    on: {
      ...lookOn(m, () => page), save: () => commit('/api/events', 'POST', m, 'Đã lưu sự kiện'),
      async del() { if (await ask('Xoá sự kiện này?', 'Giao dịch vẫn được giữ, chỉ bỏ gắn sự kiện.', 'Xoá')) await commit(`/api/events/${m.id}`, 'DELETE', null, 'Đã xoá sự kiện') },
    },
  }
  return form(m, page)
}

// ---------- Báo cáo ----------
function reportPage(mode = 'month', off = 0, wallet = 0) {
  if (off > 0) off = 0
  let r, rep, v
  const u = () => wal(wallet)?.unit
  const bars = () => {
    const by = k => { const m = new Map(); for (const d of rep.days) { const x = m.get(k(d.date)) || { income: 0, expense: 0 }; x.income += d.income; x.expense += d.expense; m.set(k(d.date), x) } return m }
    const none = { income: 0, expense: 0 }
    if (mode === 'week') { const m = by(d => d); return [...Array(7).keys()].map(i => ({ label: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'][i], ...(m.get(plus(r.from, i)) || none) })) }
    if (mode === 'month') {
      const n = gap(r.from, r.to) + 1, m = by(d => Math.min(4, Math.floor(gap(r.from, d) / 7)))
      return [...Array(Math.ceil(n / 7)).keys()].map(i => ({ label: `${i * 7 + 1}–${Math.min(n, i * 7 + 7)}`, ...(m.get(i) || none) }))
    }
    const m = by(d => d.slice(0, 7)), a = day(r.from)
    return [...Array(mode === 'year' ? 12 : 3).keys()].map(i => { const d = new Date(a.getFullYear(), a.getMonth() + i, 1); return { label: `Th${d.getMonth() + 1}`, ...(m.get(iso(d).slice(0, 7)) || none) } })
  }
  const block = (title, kind, sum) => {
    const rows = pairUp(roll(rep.categories, kind), roll(v.was, kind))
    return h`<section><div class="cap"><h2>${title}</h2><b class="${kind === 'expense' ? 'red' : 'blue'}">${money(sum, u())}</b></div><div class="card pad">${rows.length ? vsRows(rows, v, u(), kind === 'expense' ? 'var(--red)' : 'var(--blue)') : h`<p class="mute">Chưa có dữ liệu</p>`}</div></section>`
  }
  /** Tổng chi so với các kỳ trước, và nhóm nào làm nó đổi nhiều nhất. */
  const headline = () => {
    const now = rep.flows.expense, was = v.expense, rows = pairUp(roll(rep.categories, 'expense'), roll(v.was, 'expense')).filter(x => !nearly(x.total, x.was))
    const up = rows.reduce((a, x) => x.total - x.was > (a ? a.total - a.was : 0) ? x : a, null), down = rows.reduce((a, x) => x.was - x.total > (a ? a.was - a.total : 0) ? x : a, null)
    const say = (x, word) => x && `${word} nhiều nhất: ${cat(x.id).name}, ${money(Math.abs(x.total - x.was), u())}.`
    const parts = (now > was ? [say(up, 'Tăng'), say(down, 'Giảm')] : [say(down, 'Giảm'), say(up, 'Tăng')]).filter(Boolean)
    return h`<div class="card pad"><p class="mute">${r.label} đã chi</p><p class="big">${money(now, u())}</p>${!v.n ? h`<p class="mute">Sẽ so được với các ${NOUN[mode]} trước khi sổ có đủ dữ liệu.</p>`
      : h`<p>${nearly(now, was) ? `Gần bằng ${v.base}` : h`${now > was ? '▲ Nhiều hơn' : '▼ Ít hơn'} ${v.base} <b>${money(Math.abs(now - was), u())}</b>${was > 0 && ` (${Math.round(Math.abs(now / was - 1) * 100)}%)`}`}${v.note}.</p>${parts.map(x => h`<p class="mute">${x}</p>`)}`}</div>`
  }
  const page = {
    title: 'Báo cáo', wide: true,
    async load() { v = await versus(mode, off, wallet); ({ r, rep } = v) },
    body() {
      const f = rep.flows, w = wal(wallet), goal = w?.kind === 'goal', line = (k, v, cls = '') => h`<div><span class="mute">${k}</span><span class="${cls}">${v}</span></div>`
      return h`<div style="text-align:center;padding-bottom:10px"><button class="pill" data-a="wallet">${w ? dot(w, 'sm') : icon('wallet')}${w ? w.name : 'Tổng các ví'}${icon('chevron-down')}</button></div>
        <div class="card">${seg('mode', mode, MODES)}<div style="display:flex;align-items:center;justify-content:space-between"><button class="ic" data-a="move" data-v="-1" aria-label="Kỳ trước">${icon('chevron-left')}</button><div style="text-align:center"><b>${r.label}</b><p class="mute">${dmy(r.from)} – ${dmy(r.to)}</p></div><button class="ic" data-a="move" data-v="1" aria-label="Kỳ sau" ${off >= 0 ? 'disabled style=opacity:.3' : ''}>${icon('chevron-right')}</button></div></div>
        <div class="cols">${goal && h`<div class="card pad"><div class="sum" style="padding:0;margin:0">${line('Mục tiêu', money(w.goal_amount))}${line('Đã tiết kiệm', money(w.balance))}${line('Còn thiếu', money(Math.max(0, w.goal_amount - w.balance)))}${w.goal_date && line('Kết thúc', dmy(w.goal_date))}</div><div class="bar"><i style="width:${Math.max(0, Math.min(100, w.balance / w.goal_amount * 100))}%"></i></div></div>`}
        ${w?.kind === 'credit' && h`<div class="card pad"><div class="sum" style="padding:0;margin:0">${line('Hạn mức', money(w.credit_limit))}${line('Còn dùng được', money(w.credit_limit + w.balance))}${w.due_day > 0 && line('Đến hạn', `ngày ${w.due_day} hằng tháng`)}</div></div>`}
        ${headline()}
        <div class="card pad"><div class="sum" style="padding:0;margin:0">${line('Số dư đầu', money(rep.opening, u()))}${line('Số dư cuối', money(rep.ending, u()))}${rep.fx !== 0 && line('Trong đó do giá vàng, tỷ giá', signed(rep.fx), tone(rep.fx))}</div></div>
        <section><div class="cap"><h2>Thu nhập ròng</h2><b class="${tone(f.income - f.expense)}">${signed(f.income - f.expense, u())}</b></div>
        <div class="card pad">${barChart(bars(), u())}<p class="mute" style="text-align:center;margin-top:6px"><span class="blue">■</span> Thu &nbsp; <span class="red">■</span> Chi</p></div></section>
        ${block('Khoản chi', 'expense', f.expense)}${block('Khoản thu', 'income', f.income)}
        <section><div class="cap"><h2>Ngoài báo cáo</h2></div><div class="card pad"><div class="sum" style="padding:0;margin:0">${line('Nợ', signed(f.debt, u()))}${line('Cho vay', signed(f.loan, u()))}${line('Khác', signed(f.other, u()))}</div></div></section></div>`
    },
    on: {
      mode: k => { mode = k; off = 0; return paint(page) }, move: d => { off += Number(d); return paint(page) },
      wallet: () => pickWallet(id => { wallet = id; return paint(page) }, true), cat: id => catPage(Number(id), mode, off, wallet),
    },
  }
  return open(page)
}
/** Một nhóm qua các tháng. Bấm vào một tháng thì phần bên dưới đổi theo tháng đó. */
function catPage(id, mode, off, wallet) {
  const u = wal(wallet)?.unit, mine = x => x === id || cat(x).parent_id === id, color = cat(id).flow > 0 ? 'var(--blue)' : 'var(--red)'
  const count = mode === 'year' ? 12 : 6, now = new Date()
  let rows, v, bars, all = false
  const monthOff = s => (Number(s.slice(0, 4)) - now.getFullYear()) * 12 + Number(s.slice(5, 7)) - 1 - now.getMonth()
  // Tháng cuối của biểu đồ là tháng chứa cuối kỳ đang xem, không quá tháng này.
  const end = Math.min(0, monthOff(range(mode, off).to))
  const page = {
    title: cat(id).name,
    async load() {
      const ms = Array.from({ length: count }, (_, i) => range('month', end - count + 1 + i))
      const [a, reps, list_] = await Promise.all([versus(mode, off, wallet, true), Promise.all(ms.map(m => report(m.from, m.to, wallet, true))), list(range(mode, off).from, range(mode, off).to, wallet)])
      v = a
      rows = list_.filter(t => !t.exclude && mine(t.category_id))
      bars = ms.map((m, i) => ({ from: m.from, to: m.to, used: reps[i].days.length > 0, sum: reps[i].categories.reduce((n, x) => n + (mine(x.category_id) ? x.total : 0), 0) }))
      while (bars.length > 1 && !bars[0].used) bars.shift()
    },
    body() {
      const top = Math.max(1, ...bars.map(b => b.sum)), full = bars.filter(b => b.to <= today()), few = bars.length <= 6
      const each = cs => cs.filter(x => mine(x.category_id)).reduce((m, x) => { const y = m.get(x.category_id) || { id: x.category_id, total: 0, count: 0 }; y.total += x.total; y.count += x.count; return m.set(y.id, y) }, new Map())
      const subs = pairUp([...each(v.rep.categories).values()], [...each(v.was).values()]), sum = subs.reduce((n, x) => n + x.total, 0)
      const shown = all ? rows : rows.slice(0, 60)
      return h`<div class="card pad">${full.length > 0 && h`<p class="mute">Trung bình mỗi tháng${full.length < bars.length && ', không tính tháng này'}</p><p class="big">${money(Math.round(full.reduce((n, b) => n + b.sum, 0) / full.length), u)}</p>`}
          <div class="months">${bars.map(b => { const on = mode === 'month' && b.from === v.r.from; return h`<button data-a="pick" data-v="${b.from}" aria-pressed="${on}" aria-label="${monthText(b.from.slice(0, 7), true)}, ${money(b.sum, u)}"><span>${(few || on) && (S.hide ? '••' : b.sum ? short(b.sum, u) : '0')}</span><i style="height:${b.sum / top * 110}px;background:${color}"></i><em>T${Number(b.from.slice(5, 7))}</em></button>` })}</div>
          <p class="mute">Bấm vào một tháng để xem tháng đó.</p></div>
        <div class="cap"><h2>${v.r.label}</h2><b style="color:${color}">${money(sum, u)}</b></div>
        ${subs.length > 0 && h`<div class="card pad">${vsRows(subs, v, u, color, x => x.id === id && subs.length > 1 ? `${cat(id).name}, không chia nhỏ` : cat(x.id).name, false)}</div>`}
        ${rows.length ? h`<div class="cap"><h2>${rows.length} giao dịch</h2></div>${byDay(shown, null, u)}${shown.length < rows.length && h`<div style="text-align:center"><button class="link" data-a="all">Xem tất cả</button></div>`}` : h`<p class="mute" style="padding:0 16px">Không có giao dịch nào.</p>`}`
    },
    on: { pick: s => { mode = 'month'; off = monthOff(s); all = false; return paint(page) }, all: () => { all = true; return paint(page) } },
  }
  return open(page)
}

// ---------- Tìm kiếm ----------
function searchPage() {
  let rows = [], q = '', wallet = 0, kind = '', min = 0, max = 0, more = false
  const hits = () => {
    const f = fold(q.trim())
    const plain = q.trim().replace(/[.\s₫]/g, ''), amount = /^\d+$/.test(plain) ? Number(plain) : 0
    if (!f && !wallet && !kind && !min && !max) return empty('search', 'Gõ tên nhóm, ghi chú, người, số tiền hoặc ngày')
    const out = rows.filter(t => {
      const c = cat(t.category_id), ev = S.events.find(e => e.id === t.event_id)
      return (!f || fold([c.name, t.note, t.person, ev?.name || '', dmy(t.date)].join(' ')).includes(f) || amount > 0 && t.amount === amount * UNITS[unitOf(t.wallet_id)].scale)
        && (!wallet || t.wallet_id === wallet) && (!kind || c.kind === kind) && t.vnd >= min && (!max || t.vnd <= max)
    })
    return out.length ? h`<div class="cap"><h2>${out.length} kết quả</h2></div><div class="card">${out.slice(0, 200).map(t => txRow(t, true))}</div>${out.length > 200 && h`<p class="mute" style="text-align:center">Đang hiện 200 kết quả mới nhất</p>`}` : empty('search', 'Không tìm thấy giao dịch nào')
  }
  const update = () => { $('#hits', page.el).innerHTML = hits() }
  const page = {
    title: 'Tìm giao dịch',
    side: () => h`<button class="ic" data-a="more" aria-label="Bộ lọc" aria-pressed="${more}">${icon('sliders-horizontal')}</button>`,
    async load() { rows = await everything() },
    body: () => h`<div class="search">${icon('search')}<input name="q" id="q" value="${q}" placeholder="Tìm giao dịch" aria-label="Tìm giao dịch"></div>${more && h`<div class="card">${selectField('wallet', 'fw', 'Ví', String(wallet), Object.fromEntries([['0', 'Mọi ví'], ...S.wallets.map(w => [String(w.id), w.name])]))}${selectField('layers', 'fk', 'Loại', kind, { '': 'Tất cả', expense: 'Khoản chi', income: 'Khoản thu', debt: 'Vay/Nợ' })}${amountField(min, 'Từ số tiền', { name: 'min' })}${amountField(max, 'Đến số tiền', { name: 'max' })}</div>`}<div id="hits">${hits()}</div>`,
    after(el) { if (!this.seen) $('#q', el).focus(); this.seen = true },
    input: {
      q: i => { q = i.value; update() }, fw: i => { wallet = Number(i.value); update() }, fk: i => { kind = i.value; update() },
      min: i => { min = readMoney(i); update() }, max: i => { max = readMoney(i); update() },
    },
    on: { more: () => { more = !more; return paint(page) } },
  }
  return open(page)
}

// ---------- Cài đặt ----------
function settingsPage() {
  let sub = null, version = ''
  const chosen = () => active().find(w => w.id === usualId()), usual = () => chosen() || active()[0]
  const pushText = () => !canPush ? 'Trình duyệt này không nhận được thông báo' : Notification.permission === 'denied' ? 'Đang bị chặn trong cài đặt trang của Chrome' : !S.set.vapid ? 'Bộ gửi thông báo trên máy chủ chưa chạy' : sub ? 'Đang bật. Từ 8 giờ đến 21 giờ, điện thoại báo khi có khoản tới hạn hoặc ngân sách sắp hết' : 'Bật để điện thoại báo khi nợ, hoá đơn, thẻ tín dụng, sổ tiết kiệm tới hạn hoặc ngân sách sắp hết, kể cả khi đóng app'
  const keepText = () => local.on ? local.queue.length ? `${local.queue.length} khoản chờ gửi` : local.at ? `Đã gửi hết, lúc ${when(local.at)}` : 'Ghi được cả khi mất mạng' : canKeep ? 'Đang tải sổ về máy để dùng khi mất mạng' : 'Trình duyệt này cần có mạng để dùng sổ'
  const page = {
    title: 'Cài đặt',
    async load() { sub = await mySub(); version = 'caches' in window ? (await caches.keys()).filter(k => k.startsWith('app-')).at(-1)?.slice(4, 10) || '' : '' },
    body: () => h`<div class="cap"><h2>Máy này</h2></div><div class="card"><button class="f" data-a="net">${icon(local.online ? 'cloud-upload' : 'wifi-off')}<span class="m">Đồng bộ<small>${keepText()}</small></span>${icon('chevron-right')}</button><div class="f">${icon('bell-ring')}<label for="push">Thông báo nhắc hẹn<small>${pushText()}</small></label><input type="checkbox" name="push" id="push" ${sub ? 'checked' : ''} ${canPush && S.set.vapid ? '' : 'disabled'}></div>${sub && h`<button class="f" data-a="try">${icon('bell')}<span class="m">Gửi thử một thông báo<small>Tới trong khoảng một phút; đóng app lại để thử</small></span></button>`}<button class="f" data-a="lock" ${Lock.can ? '' : 'disabled'}>${icon('lock')}<span class="m">Khoá app<small>${!Lock.can ? 'Trình duyệt này không đặt khoá được' : Lock.read() ? `Đang bật, mở bằng ${Lock.read().finger ? 'vân tay hoặc mã' : 'mã 4 số'}` : 'Đang tắt. Bật để phải nhập mã hoặc chạm vân tay mới xem được sổ'}</small></span>${icon('chevron-right')}</button></div>
      ${active().length > 0 && h`<div class="cap"><h2>Nhập giao dịch trên máy này</h2></div><div class="card"><button class="f" data-a="usual">${dot(usual())}<span class="m">Ví mặc định<small>${usual().name}${chosen() ? '' : ', vì là ví tạo đầu tiên'}. Tự điền khi thêm giao dịch, kể cả bằng giọng nói</small></span>${icon('chevron-right')}</button></div>`}
      <div class="cap"><h2>Hiển thị trên máy này</h2></div><div class="card">${selectField('moon', 'theme', 'Giao diện', localStorage.theme || '', { '': 'Theo thiết bị', light: 'Sáng', dark: 'Tối' })}${selectField('scale', 'overview', 'Tổng quan trong sổ', pref('overview'), { '': 'Tiền vào / tiền ra', balance: 'Số dư đầu / số dư cuối' })}${checkField('daily', 'Hiện số dư cuối mỗi ngày', pref('daily') === '1')}</div>
      <div class="cap"><h2>Người dùng</h2></div><div class="card">${S.members.map(m => h`<div class="f">${icon('user')}<span class="m">${m.name}${m.email === S.me && ' (bạn)'}<small>${m.email}</small></span></div>`)}${S.me === 'local' && h`<div class="f">${icon('laptop')}<span class="m">Đang mở trên máy chủ<small>${S.members.length ? 'Khoản ghi ở đây mang tên Máy chủ này' : 'Chưa thêm ai vào sổ, xem GUIDE.md'}</small></span></div>`}</div>
      <div class="cap"><h2>Sao lưu</h2></div><div class="card"><div class="f">${icon('cloud-upload')}<span class="m ${backupLate() && 'red'}">${!S.backup.on ? 'Chưa bật sao lưu tự động' : backupLate() || `Lần gần nhất: ${when(S.backup.at * 1000)}`}<small>${S.backup.error || (S.backup.on ? 'Mỗi đêm một bản, mã hoá trước khi gửi lên R2' : 'Cách bật có trong GUIDE.md')}</small></span></div><a class="f" href="/api/snapshot" download="so-chi-tieu-${today()}.db" style="color:inherit;text-decoration:none">${icon('file-down')}<span class="m">Tải cả sổ về máy<small>File không mã hoá, hãy cất nơi riêng tư</small></span></a></div>
      <div class="cap"><h2>Dữ liệu</h2></div><div class="card pad"><button class="btn bad" data-a="wipe">Xoá toàn bộ dữ liệu</button></div>${version && h`<p class="mute" style="text-align:center;padding:4px 16px 12px">Bản app ${version}</p>`}`,
    input: {
      push: async i => { i.disabled = true; try { if (i.checked) await pushOn(); else { await api('/api/push/drop', 'POST', { endpoint: sub.endpoint }); await sub.unsubscribe() } } finally { await paint(page) } },
      theme: i => { localStorage.theme = i.value; document.documentElement.dataset.theme = i.value },
      overview: i => { localStorage.overview = i.value; return refresh() },
      daily: i => { localStorage.daily = i.checked ? '1' : ''; return refresh() },
    },
    on: {
      usual: () => pickWallet(async id => { localStorage.default_wallet = id; await refresh(); toast(`Ví mặc định trên máy này: ${wal(id).name}`) }),
      lock: () => lockPage(),
      try: async () => { await api('/api/push/test', 'POST', { endpoint: sub.endpoint }); toast('Đã hẹn gửi, đóng app để thử') },
      async wipe() {
        const r = await sheet(h`<h2>Xoá toàn bộ dữ liệu?</h2><p class="mute">Sổ là của chung: ví, giao dịch, ngân sách, nhóm tự tạo và lịch sử của cả hai người đều mất. Hãy tải cả sổ về máy trước nếu cần giữ lại.</p><div class="f">${icon('shield')}<label><small>Khoá xoá, đặt ở WIPE_KEY trên máy chủ</small><input id="wipe-key" type="password" autocomplete="off"></label></div><button class="btn" data-a="yes" style="background:#c62f36">Xoá tất cả</button><button class="btn soft" data-a="no">Huỷ</button>`)
        const key = $('#wipe-key').value.trim()
        $('#sheet').innerHTML = ''
        if (r !== 'yes') return
        if (!key) throw new Error('Chưa nhập khoá xoá')
        await wipeAll(key)
      },
    },
  }
  return open(page)
}

/** Khoá app của riêng máy này. Phần khoá nằm ở lock.js. */
function lockPage() {
  let finger = false
  const again = () => Promise.all(stack.filter(p => !p.form).map(paint))
  const page = {
    title: 'Khoá app',
    async load() { finger = await Lock.canFinger() },
    body() {
      const l = Lock.read()
      return h`<div class="card"><div class="f">${icon('lock')}<label for="lock-on">Khoá app trên máy này<small>Mỗi máy đặt riêng, không ảnh hưởng máy khác</small></label><input type="checkbox" name="lock" id="lock-on" ${l ? 'checked' : ''}></div></div>
      ${l && h`<div class="cap"><h2>Cách mở</h2></div><div class="card"><div class="f">${icon('fingerprint')}<label for="finger">Mở bằng vân tay<small>${finger || l.finger ? 'Hoặc cách mở khoá khác của máy. Không nhận thì nhập mã' : 'Máy hoặc trình duyệt này không hỗ trợ'}</small></label><input type="checkbox" name="finger" id="finger" ${l.finger ? 'checked' : ''} ${finger || l.finger ? '' : 'disabled'}></div><button class="f" data-a="change">${icon('pencil')}<span class="m">Đổi mã<small>Mã 4 số</small></span>${icon('chevron-right')}</button></div>
      <div class="cap"><h2>Khi nào hỏi lại</h2></div><div class="card">${selectField('clock', 'wait', 'Rời app quá', String(l.wait), { 0: 'Hỏi ngay', 1: '1 phút', 5: '5 phút', 15: '15 phút' })}</div>`}
      <p class="mute" style="padding:2px 18px">${l && `Mở app lên là hỏi. App đang mở mà để yên ${Math.max(l.wait, 5)} phút cũng tự khoá. `}Khoá chỉ che sổ khi người khác cầm máy này, không mã hoá dữ liệu. Quên mã thì dùng vân tay, hoặc khoá đặt ở WIPE_KEY trên máy chủ. Khoản ghi khi mất mạng vẫn tự gửi, dù app đang khoá.</p>`
    },
    input: {
      lock: async i => { try { if (i.checked ? await Lock.turnOn() : await Lock.turnOff()) toast(Lock.read() ? 'Đã bật khoá app' : 'Đã tắt khoá app') } finally { await again() } },
      finger: async i => { i.disabled = true; try { if (i.checked) await Lock.addFinger(); else Lock.dropFinger() } finally { await again() } },
      wait: i => { Lock.setWait(Number(i.value)); return again() },
    },
    on: { change: async () => { if (await Lock.change()) toast('Đã đổi mã') } },
  }
  return open(page)
}

/** Xoá trắng cần có mạng: xoá ở máy chủ trước, rồi mới bỏ bản trong máy và tải lại bản mới. */
async function wipeAll(key) {
  await api('/api/data', 'DELETE', { key })
  clearTimeout(snapTimer); for (const k of ['snapshot', BOOK_VIEW, 'default_wallet']) localStorage.removeItem(k)
  if (local.on) { await Store.lock('sync', () => Store.lock('ledger', Store.wipe)); Object.assign(local, { on: false, image: null, queue: [] }) }
  ui.tab = 'home'; ui.wallet = 0
  await back(stack.length)
  await refresh(); toast('Đã xoá dữ liệu')
  startKeeping()
}

// ---------- Lần đầu mở app ----------
const hello = {
  m: { name: 'Tiền mặt', opening: 0 },
  body() { return h`<div class="hello"><img src="/logo.svg" alt=""><h1>Ghi lại từng khoản, biết tiền đi đâu</h1><p class="mute">Bắt đầu bằng chiếc ví bạn dùng nhiều nhất. Thêm ví khác lúc nào cũng được.</p><div class="card">${textField('wallet', 'name', 'Tên ví', this.m.name)}${amountField(this.m.opening, 'Đang có bao nhiêu', { name: 'opening' })}</div><button class="btn" data-a="start">Bắt đầu</button><button class="btn soft" data-a="demo">Xem thử với dữ liệu mẫu</button></div>` },
  input: { name: i => { hello.m.name = i.value }, opening: i => { hello.m.opening = readMoney(i) } },
  on: {
    start: () => commit('/api/wallets', 'POST', { ...hello.m, icon: 'wallet', color: COLORS[0] }, '', 0),
    async demo(_, b) {
      if (busy) return
      busy = true; b.disabled = true; b.textContent = 'Đang tạo dữ liệu mẫu…'
      try { await demo() } finally { busy = false; b.disabled = false; b.textContent = 'Xem thử với dữ liệu mẫu'; quiet() }
      await refresh(); toast('Dữ liệu mẫu. Xoá trong Cài đặt khi muốn dùng thật')
    },
  },
}
async function demo() {
  const t = today(), post = (p, b) => api(p, 'POST', b).then(r => r.id), c = n => S.categories.find(x => x.name === n).id
  const cash = await post('/api/wallets', { name: 'Tiền mặt', icon: 'wallet', color: '#e8743b', opening: 3000000 })
  const bank = await post('/api/wallets', { name: 'Tài khoản ngân hàng', icon: 'landmark', color: '#3f8fd6', opening: 12000000 })
  const card = await post('/api/wallets', { name: 'Thẻ tín dụng', icon: 'credit-card', color: '#7a5bd0', kind: 'credit', credit_limit: 30000000, due_day: 15 })
  const goal = await post('/api/wallets', { name: 'Quỹ mua xe', icon: 'piggy-bank', color: '#d99a00', kind: 'goal', goal_amount: 40000000, include_total: false })
  const trip = await post('/api/events', { name: 'Đi Đà Lạt', icon: 'plane', color: '#1f9bb5' })
  const add = (w, cat, amount, date, note = '', x = {}) => date <= t && post('/api/transactions', { wallet_id: w, category_id: c(cat), amount, date, note, ...x })
  for (const o of [-3, -2, -1, 0]) {
    const a = range('month', o).from, at = n => plus(a, n - 1), v = (n, s) => Math.round(n * (1 + ((o * 7 + s * 13) % 9 + 9) % 9 / 30) / 1000) * 1000
    await add(bank, 'Lương', 18500000, at(1), 'Lương tháng')
    await add(bank, 'Tiền nhà', 4500000, at(2), 'Tiền phòng')
    await add(bank, 'Internet', 220000, at(4))
    await add(bank, 'Điện', v(410000, 1), at(6))
    for (const d of [1, 5, 9, 13, 17, 21, 25, 28]) await add(cash, 'Đi chợ, siêu thị', v(260000, d), at(d))
    for (const d of [3, 7, 12, 16, 20, 24, 27]) await add(cash, 'Cà phê', v(45000, d), at(d))
    for (const d of [4, 11, 18, 26]) await add(card, 'Nhà hàng', v(320000, d), at(d), 'Ăn tối', { person: d === 11 ? 'Linh' : '' })
    for (const d of [5, 15, 25]) await add(cash, 'Xăng xe', 90000, at(d))
    await add(card, 'Quần áo', v(650000, 3), at(14))
    await add(card, 'Phim, nhạc', 180000, at(19))
    await add(bank, 'Thưởng', v(1500000, 5), at(22))
    if (at(3) <= t) await api('/api/transfer', 'POST', { from: bank, to: goal, amount: 3000000, note: 'Để dành', date: at(3) })
    await api('/api/transfer', 'POST', { from: bank, to: cash, amount: 3500000, note: 'Rút tiền mặt', date: at(1) })
    if (o < 0) await api('/api/transfer', 'POST', { from: bank, to: card, amount: 2000000, note: 'Trả thẻ', date: at(15) })
  }
  const p = range('month', -1).from
  await add(bank, 'Du lịch', 2400000, plus(p, 9), 'Khách sạn', { event_id: trip })
  await add(cash, 'Nhà hàng', 780000, plus(p, 10), 'Lẩu gà lá é', { event_id: trip, person: 'Linh' })
  const loan = await post('/api/transactions', { wallet_id: cash, category_id: special('loan').id, amount: 2000000, date: plus(t, -20), person: 'Minh', note: 'Sửa xe' })
  await post('/api/transactions', { wallet_id: cash, category_id: special('collect').id, amount: 500000, date: plus(t, -5), person: 'Minh', ref_id: loan })
  for (const [n, amount] of [['Ăn uống', 5000000], ['Mua sắm', 800000], ['Di chuyển', 600000]]) await post(`/api/budgets?today=${t}`, { category_id: c(n), amount, period: 'month', repeats: true })
  await post(`/api/schedules?today=${t}`, { kind: 'bill', wallet_id: bank, category_id: c('Nước'), amount: 120000, note: 'Tiền nước', freq: 'day', every: 30, start_date: plus(t, -29) })
  await post(`/api/schedules?today=${t}`, { kind: 'recurring', wallet_id: card, category_id: c('Phim, nhạc'), amount: 79000, note: 'Gói nghe nhạc', freq: 'month', start_date: t })
}

// ---------- Khởi động ----------
// Tên cũ của hai mục dưới đây. `hinh` có số tiền trong đó nên phải dọn, không để sót lại sau khi xoá dữ liệu.
for (const k of ['hinh', 'noi']) localStorage.removeItem(k)
const NAV = [['home', 'house', 'Tổng quan'], ['book', 'notebook-text', 'Sổ giao dịch'], ['', 'plus', 'Thêm giao dịch'], ['plan', 'chart-pie', 'Ngân sách'], ['me', 'circle-user', 'Tài khoản']]
let shown
/** Cất hình của Tổng quan để lần mở sau thấy ngay trong lúc nạp sổ. index.html vẽ lại nó, chưa bấm được cho tới khi sổ mở xong. */
let snapTimer
const snap = () => { clearTimeout(snapTimer); snapTimer = setTimeout(() => {
  if (ui.tab !== 'home' || shown !== tabs.home || $('#tab [data-a=redraw]')) return
  try { localStorage.snapshot = JSON.stringify([$('#tab').innerHTML, $('#nav').innerHTML]) } catch { localStorage.removeItem('snapshot') }
}, 500) }
/** Sửa `a` cho giống `b` mà chỉ đụng vào chỗ khác nhau, để phần không đổi khỏi nháy và hàng đang cuộn khỏi nhảy. */
function patch(a, b) {
  if (a.isEqualNode(b)) return
  if (a.nodeName !== b.nodeName || a.childNodes.length !== b.childNodes.length) return a.replaceWith(b)
  if (a.nodeType !== 1) { a.data = b.data; return }
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name)
  for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value)
  const next = [...b.childNodes]
  ;[...a.childNodes].forEach((x, i) => patch(x, next[i]))
}
async function drawTab() {
  const first = !S.wallets.length, page = first ? hello : tabs[ui.tab], el = $('#tab')
  const turn = drawTab.turn = (drawTab.turn || 0) + 1
  // Màn hình chào không có số liệu; vẽ lại khi vừa đồng bộ xong chỉ làm mất chữ đang gõ và lần bấm dở.
  if (first && shown === hello && $('.hello', el)) return drawNet()
  let html, bad
  // Vừa bấm sang tab khác mà chưa có gì để hiện thì nói rõ, kẻo tưởng app bị đơ.
  const slow = shown && shown !== page && setTimeout(() => { if (turn === drawTab.turn) toast(local.on ? 'Đang tính, chờ một chút' : 'Đang chờ máy chủ trả lời, mạng hơi chậm') }, 600)
  try {
    if (page.load) await page.load()
    if (turn !== drawTab.turn) return
    html = page.body()
  } catch (e) { if (turn !== drawTab.turn) return; console.warn(e); bad = true; html = broken(e) } finally { clearTimeout(slow) }
  const y = shown === page ? el.scrollTop : 0, next = el.cloneNode(false)
  next.innerHTML = html
  // Số phần lớn khác đi (ví có thẻ tiết kiệm và ví không có) thì `patch` sẽ thay luôn cả `#tab`, mất hết chỗ nghe bấm: khi đó vẽ lại bên trong.
  const patched = shown === page && !!page.patch && !bad && next.childNodes.length === el.childNodes.length
  shown = page
  if (keypad && el.contains(keypad.input)) closePad()
  el.classList.toggle('swipes', !!page.swipe)
  if (patched) {
    next.className = el.className
    patch(el, next)
  } else el.replaceChildren(...next.childNodes)
  el.scrollTop = y
  if (!bad) page.after?.(el, patched)
  $('#nav').hidden = first
  $('#nav').inert = false
  drawNet()
  $('#nav').style.display = first ? 'none' : ''
  const nav = h`<div class="brand"><img src="/logo.svg" alt="">Sổ chi tiêu</div>${NAV.map(([k, ic, label]) => k ? h`<button data-v="${k}" ${k === ui.tab ? 'aria-current=page' : ''}>${icon(ic)}${label}</button>` : h`<button class="add" data-v="" aria-label="${label}"><span>${icon(S.set.travel ? 'plane' : ic)}</span><em>${label}</em></button>`)}`
  if (drawTab.nav !== String(nav) || !$('#nav').childElementCount) $('#nav').innerHTML = drawTab.nav = String(nav)
  drawMic()
  if (!first && !bad) snap()
}
async function go(t) {
  ui.tab = t
  if (t === 'home') await back(0)
  else if (depth() < 1) history.pushState({ depth: 1 }, '')
  return drawTab()
}
$('#nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !closing) guard(async () => {
  const { v } = b.dataset
  if (!v && stack.at(-1)?.form) return
  if (stack.length) await back(stack.length)
  return v ? go(v) : openForm()
}) })
let wasPc = pc()
addEventListener('resize', () => { if (wasPc !== pc()) { wasPc = pc(); if (shown) guard(drawTab) } })
bind($('#tab'), { get on() { return shown?.on }, get input() { return shown?.input } })
// Vuốt ngang trong tab. Chừa mép màn hình cho thao tác vuốt lùi của Android, chừa hàng tự cuộn ngang;
// đang cuộn dọc thì trình duyệt báo `touchcancel`, nên không tính là vuốt.
let swipe = null
$('#tab').addEventListener('touchstart', e => {
  swipeBack()
  const { clientX: x, clientY: y } = e.touches[0], edge = innerWidth * .07, to = shown?.swipe
  if (e.touches.length === 1 && to && x > edge && x < innerWidth - edge && !e.target.closest('.tabs')) swipe = { x, y, to, part: $(to.part, $('#tab')), on: false }
}, { passive: true })
$('#tab').addEventListener('touchmove', e => {
  if (!swipe) return
  const dx = e.touches[0].clientX - swipe.x, dy = e.touches[0].clientY - swipe.y
  if (!swipe.on) {
    if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) swipe = null
    else swipe.on = Math.abs(dx) > 12 && Math.abs(dx) > 1.5 * Math.abs(dy)
  }
  // Hết kỳ để xem thì chỉ nhích một chút, cho biết đã tới cuối.
  if (swipe?.on && swipe.part) swipe.part.style.transform = `translateX(${swipe.to.can(dx < 0 ? 1 : -1) ? dx : dx / 5}px)`
}, { passive: true })
/** Bỏ dở lượt vuốt: danh sách trượt về chỗ cũ. */
function swipeBack() {
  const part = swipe?.part, at = part?.style.transform
  swipe = null
  if (!at) return
  part.style.transform = ''
  if (!calm()) part.animate([{ transform: at }, {}], { duration: 160, easing: 'ease-out' })
}
$('#tab').addEventListener('touchcancel', swipeBack)
$('#tab').addEventListener('touchend', e => {
  if (!swipe) return
  const { to, on, x } = swipe, dx = e.changedTouches[0].clientX - x, way = dx < 0 ? 1 : -1
  if (!on || Math.abs(dx) <= Math.min(innerWidth * .15, 120) || !to.can(way)) return swipeBack()
  swipe = null
  guard(() => to.go(way))
})
// Sang ngày mới khi app vẫn mở: ghi giao dịch định kỳ và tính lại số dư. Quay lại app thì lấy phần mới của người kia.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return
  if (stale) reread()
  if (S.day && S.day !== today()) guard(refresh)
  if (local.online) quiet(); else reconnect()
})
const quiet = () => { if (!document.hidden && canKeep) exchange().catch(e => console.warn(e.message)) }
addEventListener('online', () => { drawNet(); reconnect(); pushHide().catch(e => console.warn(e.message)) })
// Rời trang thì bỏ lượt gửi đang chờ, để cửa sổ mở sau không phải đợi.
addEventListener('pagehide', () => Store.halt())
addEventListener('offline', () => { local.online = false; drawNet() })
// Dưới 60 giây, vì máy chủ đóng kết nối rảnh ở giây thứ 60: gửi đúng lúc đó là gặp lỗi 502.
setInterval(quiet, 45000)
$('#net').addEventListener('click', () => { if (stack.at(-1)?.title !== 'Đồng bộ') netPage() })
// Tab khác hoặc bộ chạy nền vừa ghi vào bản sổ chung của máy này.
// Đang ẩn thì chỉ ghi nhớ, khi hiện lại mới đọc: đọc lúc ẩn mà bị hệ điều hành đóng băng giữa chừng là chặn kho của cửa sổ đang dùng.
let stale = false
const reread = () => { stale = false; return guard(async () => {
  const { meta, queue } = await Store.load('meta')
  local.queue = queue; drawNet()
  // Bộ chạy nền chỉ gửi hàng chờ đi thì sổ không đổi, khỏi đọc và vẽ lại.
  if (local.on && !(local.mark && local.mark === markOf(meta)) && await openKept()) await refresh()
  if (!local.online) quiet()
}) }
link?.addEventListener('message', () => { if (document.hidden) stale = true; else reread() })

/** Bản mới của app chỉ thay vào khi không ai đang nhập dở. */
let newer = false
const reload = () => { if (newer && !busy && !stack.some(p => p.form)) location.reload() }
addEventListener('popstate', reload)
function startKeeping() {
  if (!canKeep) return
  navigator.storage?.persist?.().catch(() => {})
  quiet()
}
if (isSecureContext && 'serviceWorker' in navigator) {
  let had = !!navigator.serviceWorker.controller
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(e => console.warn(e))
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { newer = true; reload() } had = true })
  navigator.serviceWorker.addEventListener('message', e => { if (e.data?.open != null) guard(() => openAt(e.data.open)) })
}
/** Mở đúng chỗ một lời nhắc nói tới: `tx/ID`, `bills`, `deposit/ID`, `wallet/ID`, `budget/ID`. */
async function openAt(target) {
  const [a, id] = target.split('/')
  if (stack.some(p => p.form)) return
  if (['tx', 'bills', 'deposit'].includes(a)) await common[a](id)
  else if (a === 'wallet') await walletPage(Number(id))
  else if (a === 'budget') await budgetPage(Number(id))
}

const first = new URLSearchParams(location.search)
// Tải lại app khi đang ở trang trong: lùi về bước đầu, kẻo còn những bước vuốt lùi không làm gì.
if (depth() > 0 && !location.search) history.go(-depth())
else history.replaceState({ depth: 0 }, '', '/')
async function start() {
  step('đọc sổ trong máy')
  if (canKeep) core().catch(() => {}) // nạp song song với việc đọc sổ
  const kept = local.on || await openKept()
  if (!kept) step('tải sổ từ máy tính')
  // Hỏi máy chủ, đồng thời thử lại sổ trong máy; bên nào được trước thì mở bằng bên đó.
  if (kept === null) {
    const note = $('#boot.opening p')
    if (note) note.textContent = 'Sổ trong máy đang bận, đang thử lại…'
    await Promise.race([sync(), revive().then(() => window.started ? refresh().then(quiet) : sync())])
  } else await sync()
  if (wal(ui.wallet)?.archived) ui.wallet = 0 // ví đã cất thì không có trong danh sách chọn
  await drawTab()
  window.started = true
  startKeeping()
  pushCheck().catch(e => console.warn(e.message))
  micCheck()
  const target = first.get('open')
  if (target) await openAt(target)
}
/** Chưa mở được vì không tới được máy chủ thì tự thử lại, nối được là vào ngay. */
async function boot() {
  try { await start() } catch (e) {
    window.started = true
    $('#nav').innerHTML = ''
    const text = e.offline ? 'Máy này chưa có bản sổ để dùng khi mất mạng, nên cần nối được máy tính để tải về. Hãy bật mạng và Tailscale; nối được là app tự mở.' : e.message
    $('#tab').innerHTML = h`${empty(e.offline ? 'wifi-off' : 'circle-alert', text)}<div style="padding:0 24px"><button class="btn" onclick="location.reload()">Thử lại</button></div>`
    if (e.offline) setTimeout(boot, 3000)
  }
}
boot()
