'use strict'
/* Sổ giữ trong máy và hàng chờ gửi đi. Dùng chung cho trang web và bộ chạy nền (sw.js). */
const Store = (() => {
  let opened
  const db = () => opened ||= new Promise((ok, no) => {
    const r = indexedDB.open('so-chi-tieu', 2)
    r.onupgradeneeded = e => {
      // Bản 1 đặt tên hai kho là `so` và `cho`. Đổi tên tại chỗ, nên sổ và các khoản chưa gửi còn nguyên.
      if (e.oldVersion === 1) { r.transaction.objectStore('so').name = 'ledger'; r.transaction.objectStore('cho').name = 'queue' }
      else { r.result.createObjectStore('ledger'); r.result.createObjectStore('queue', { autoIncrement: true }) }
    }
    r.onsuccess = () => {
      // Cửa sổ khác mang bản app mới hơn cần nâng cấp kho thì nhường, kẻo nó phải chờ.
      r.result.onversionchange = () => { r.result.close(); opened = null }
      ok(r.result)
    }
    r.onerror = () => { opened = null; no(r.error) }
  })
  const stuck = () => new Error('Một cửa sổ khác của app đang giữ sổ. Hãy đóng hẳn các cửa sổ khác (cả trong Chrome) rồi bấm lại')
  const inTime = p => { let timer; return Promise.race([p, new Promise((_, no) => { timer = setTimeout(() => no(stuck()), 5000) })]).finally(() => clearTimeout(timer)) }
  /** Chạy trọn trong một transaction: hoặc lưu đủ cả sổ lẫn hàng chờ, hoặc không lưu gì. */
  const tx = async (mode, f) => {
    const t = (await inTime(db())).transaction(['ledger', 'queue'], mode, { durability: 'strict' }), out = {}
    f(t.objectStore('ledger'), t.objectStore('queue'), out)
    return new Promise((ok, no) => {
      // Cửa sổ khác bị đóng băng giữa chừng có thể chặn kho mãi. Hết hạn thì huỷ hẳn, để bấm Lưu lại không ghi hai lần.
      let late = false
      const timer = setTimeout(() => { late = true; try { t.abort() } catch { /* vừa xong */ } }, 5000)
      const end = f => () => { clearTimeout(timer); f() }
      t.oncomplete = end(() => ok(Object.fromEntries(Object.entries(out).map(([k, r]) => [k, r.result]))))
      t.onabort = t.onerror = end(() => no(late ? stuck() : t.error || new Error('Máy không lưu được, có thể đã hết bộ nhớ')))
    })
  }
  /** Đọc hàng chờ cùng những phần được hỏi tên, mặc định là đủ. Sổ nhiều năm rất nặng, nên chỉ hỏi đúng phần cần.
   *  Khi không còn gì chờ gửi thì `image` giống hệt `base`, nên trong kho chỉ cất `base` và để trống `image`. */
  const load = async (...keys) => {
    if (!keys.length) keys = ['base', 'image', 'meta']
    const r = await tx('readonly', (ledger, ops, out) => { for (const k of keys) out[k] = ledger.get(k); out.queue = ops.getAll() })
    if (keys.includes('image')) r.image ||= r.base || (await tx('readonly', (ledger, ops, out) => { out.base = ledger.get('base') })).base
    return r
  }
  const core = async () => (await tx('readonly', (ledger, ops, out) => { out.core = ledger.get('core') })).core
  const queue = async () => (await tx('readonly', (ledger, ops, out) => { out.q = ops.getAll() })).q
  /** `change` có thể gồm base, image, meta; `op` là thao tác thêm vào hàng chờ. */
  const save = (change, op) => tx('readwrite', (ledger, ops) => { for (const [k, v] of Object.entries(change)) ledger.put(v, k); if (op) ops.add(op) })
  /** Bỏ các thao tác máy chủ đã nhận. `sent` đếm chúng từ lần tải sổ gần nhất (`of` là dấu của bản sổ đó), `bad` là có khoản bị từ chối. */
  const done = (ids, bad) => tx('readwrite', (ledger, ops) => {
    let n = 0
    ops.openCursor().onsuccess = e => {
      const c = e.target.result
      if (c) { if (ids.has(c.value.id)) { c.delete(); n++ } return c.continue() }
      const m = ledger.get('meta'), r = ledger.get('sent')
      r.onsuccess = () => {
        const of = m.result?.stamp || '', old = r.result?.of === of ? r.result : null
        ledger.put({ of, n: (old?.n || 0) + n, bad: bad || !!old?.bad }, 'sent')
      }
    }
  })
  /** Mỗi lúc một bên làm. Chờ quá hạn nghĩa là bên giữ khoá đã chết hoặc bị đóng băng (cửa sổ cũ vừa đóng), nên giành lấy.
   *  Giành an toàn: hàng chờ là bản gốc, mỗi thao tác có mã riêng, còn sổ luôn dựng lại được từ `base` và hàng chờ. */
  const lock = async (name, f) => {
    let mine = false, free = 0
    const go = () => { mine = true; clearInterval(watch); return f() }
    // Khoá không còn ai giữ mà vẫn không tới lượt (cửa sổ cũ chết giữa chừng) thì khỏi chờ hết hạn.
    const cut = new AbortController(), end = Date.now() + (name === 'ledger' ? 2000 : 12000)
    const watch = setInterval(async () => {
      const { held } = await navigator.locks.query()
      free = held.some(l => l.name === name) ? 0 : free + 1
      if (!mine && (free > 2 || Date.now() > end)) cut.abort()
    }, 400)
    try { return await navigator.locks.request(name, { signal: cut.signal }, go) } catch (e) {
      clearInterval(watch)
      if (mine) throw e
      return navigator.locks.request(name, { steal: true }, go)
    }
  }

  /** Gọi máy chủ. Lỗi mạng mang `offline`, lỗi do máy chủ từ chối mang `code`. */
  let stop = new AbortController()
  /** Bỏ các lượt đồng bộ đang chờ. An toàn vì mỗi thao tác có mã riêng, gửi lại không ghi hai lần. */
  const halt = () => { stop.abort(); stop = new AbortController() }
  async function net(path, method = 'GET', body, bytes) {
    let res
    const cut = new AbortController(), end = () => cut.abort(), syncing = path === '/api/ops' || path === '/api/pull', outer = stop.signal
    // Đồng bộ: máy chủ phải trả lời trong 8 giây, còn tải nội dung về thì được lâu hơn.
    let timer = setTimeout(end, syncing ? 8000 : 20000)
    if (syncing) outer.addEventListener('abort', end)
    try {
      res = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body), signal: cut.signal })
      if (syncing) { clearTimeout(timer); timer = setTimeout(end, 60000) }
      if (res.ok) return bytes ? new Uint8Array(await res.arrayBuffer()) : await res.json()
    } catch { throw Object.assign(new Error('Không kết nối được máy chủ'), { offline: true }) } finally { clearTimeout(timer); outer.removeEventListener('abort', end) }
    const e = await res.json().catch(() => ({}))
    // 502, 504 là Tailscale tới được máy tính nhưng app chưa chạy.
    throw Object.assign(new Error(e.message || `Lỗi ${res.status}`), { code: e.error || e.code || String(res.status), offline: res.status >= 502 })
  }

  /** Gửi hết hàng chờ theo đúng thứ tự. Mỗi thao tác có mã riêng nên lỡ gửi lại cũng không ghi hai lần. */
  async function flush(schema) {
    const { meta } = await load('meta')
    if (!meta) return
    for (;;) {
      const ops = (await queue()).slice(0, 50)
      if (!ops.length) return
      const got = await net('/api/ops', 'POST', { schema: schema || meta.schema, device: meta.device, ops })
      await done(new Set(got.map(x => x.id)), got.some(x => x.error))
    }
  }
  return { load, core, queue, save, lock, net, halt, flush, wipe: () => tx('readwrite', (ledger, ops) => { ledger.clear(); ops.clear() }) }
})()
