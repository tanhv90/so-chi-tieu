'use strict'
/* Khoá app bằng mã 4 số hoặc vân tay, đặt riêng cho từng máy. Khoá chỉ che màn hình: sổ trong máy không được mã hoá,
 * và phần gửi khoản chờ, nhận thông báo vẫn chạy khi đang khoá.
 * File này nạp ở <head>, trước khi index.html vẽ lại hình lần trước, nên không phụ thuộc vào app.js. */
const Lock = (() => {
  const KEY = 'app_lock', LEFT = 'lock_left', root = document.documentElement
  const can = isSecureContext && !!window.crypto?.subtle
  /** { salt, hash, wait, finger, misses, until }: `wait` là số phút được rời app, `finger` là mã khoá vân tay của máy. */
  const read = () => { try { const v = JSON.parse(localStorage[KEY] || 'null'); return v?.hash ? v : null } catch { return null } }
  const write = change => { localStorage[KEY] = JSON.stringify({ ...read(), ...change }) }
  const pack = b => btoa(String.fromCharCode(...new Uint8Array(b))), unpack = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
  const random = n => crypto.getRandomValues(new Uint8Array(n))
  const digest = async (code, salt) => {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits'])
    return pack(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unpack(salt), iterations: 150000 }, key, 256))
  }
  const keep = async code => { const salt = pack(random(16)); write({ wait: 1, ...read(), salt, hash: await digest(code, salt), misses: 0, until: 0 }) }

  // ---------- Khi nào khoá ----------
  let locked = false, left = 0, touched = Date.now(), waiting = []
  const away = since => { const gone = Date.now() - since; return gone < 0 || gone >= read().wait * 60000 }
  // Mở mới thì luôn hỏi; tải lại trang trong cùng cửa sổ thì chỉ hỏi khi đã rời quá lâu.
  try {
    const at = Number(sessionStorage[LEFT])
    sessionStorage.removeItem(LEFT)
    if (read() && (!at || away(at))) { locked = true; root.dataset.locked = '' }
  } catch { /* trình duyệt chặn bộ nhớ thì cũng không đặt được khoá */ }

  function lock(prompt = true) {
    if (!locked) { locked = true; root.dataset.locked = '' }
    view?.cancel?.() // đang đổi mã dở thì bỏ
    unlockScreen(prompt)
  }
  function unlock() {
    locked = false; left = 0; touched = Date.now()
    delete root.dataset.locked
    show(null)
    for (const ok of waiting.splice(0)) ok()
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      // Hộp hỏi vân tay của máy cũng có thể che app, đó không phải là rời app.
      if (!read() || locked || asking) return
      left = Date.now(); sessionStorage[LEFT] = left
      root.dataset.covered = '' // để lúc quay lại không thoáng thấy số liệu trước khi khoá
      return
    }
    sessionStorage.removeItem(LEFT)
    if (locked) { if (!asking && view?.finger) touch(true) }
    else if (left && read() && away(left)) lock()
    left = 0; touched = Date.now()
    delete root.dataset.covered
  })
  for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel']) addEventListener(e, () => { touched = Date.now() }, { passive: true, capture: true })
  // Máy tính để mở mà không ai dùng thì không có lúc nào "rời app", nên để yên lâu cũng khoá.
  setInterval(() => {
    const l = read()
    if (l && !locked && !asking && !document.hidden && Date.now() - touched > Math.max(l.wait, 5) * 60000) lock(false)
  }, 15000)

  // ---------- Màn nhập mã ----------
  const box = () => document.getElementById('lock')
  const icon = name => `<svg class="i" aria-hidden="true"><use href="/icons.svg#${name}"/></svg>`
  /** Màn đang hiện: { title, hint, enter(code), finger, forgot, cancel }. Mọi chữ trong đó đều cố định trong file này. */
  let view = null, code = '', checking = false, clock
  function show(v) {
    clearInterval(clock)
    view = v; code = ''; checking = false
    const el = box()
    if (!v) { asking?.abort(); if (el.open) el.close(); el.innerHTML = ''; return }
    el.innerHTML = v.form || `<img src="/logo.svg" alt=""><h1>${v.title}</h1><p class="mute" role="status"></p><div class="pins" aria-hidden="true">${'<i></i>'.repeat(4)}</div>
      <div class="keys">${shuffled().map((n, i) => (i === 9 ? v.finger ? `<button data-k="finger" class="plain" aria-label="Dùng vân tay">${icon('fingerprint')}</button>` : '<span></span>' : '') + `<button data-k="${n}">${n}</button>`).join('')}<button data-k="del" class="plain" aria-label="Xoá một số">${icon('delete')}</button></div>
      <div class="more">${v.finger ? '<button data-k="finger" class="link typed">Dùng vân tay</button>' : ''}${v.forgot ? '<button data-k="forgot" class="link">Quên mã?</button>' : ''}${v.cancel ? '<button data-k="cancel" class="link">Huỷ</button>' : ''}</div>`
    if (!el.open) el.showModal()
    if (v.form) return el.querySelector('input').focus()
    el.focus()
    say(v.hint)
    if (v.guarded) pause()
  }
  /** Vị trí các số đổi mỗi lần hiện, để người đứng cạnh hay vết tay trên kính không lộ mã. */
  function shuffled() {
    const a = [...'0123456789']
    for (let i = 9; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [a[i], a[j]] = [a[j], a[i]] }
    return a
  }
  function say(text, bad = false) {
    const p = box().querySelector('[role=status]')
    if (!p) return
    p.textContent = text; p.classList.toggle('red', bad)
    dots()
  }
  const dots = () => box().querySelectorAll('.pins i').forEach((x, i) => x.classList.toggle('on', i < code.length))
  /** Sai nhiều lần thì phải chờ; đếm lùi ngay trên màn. */
  function pause() {
    clearInterval(clock)
    const tick = () => {
      const s = Math.ceil(((read()?.until || 0) - Date.now()) / 1000), wait = s > 0
      box().querySelector('.keys').classList.toggle('off', wait)
      if (wait) say(`Sai mã nhiều lần. Thử lại sau ${s < 60 ? `${s} giây` : `${Math.ceil(s / 60)} phút`}${view.finger ? ', hoặc dùng vân tay' : ''}`, true)
      else if (clock) { clearInterval(clock); clock = 0; say(view.hint) }
      return wait
    }
    clock = 0
    if (tick()) clock = setInterval(tick, 500)
  }
  const paused = () => !!view?.guarded && (read()?.until || 0) > Date.now()
  async function press(k) {
    if (checking || paused()) return
    if (k === 'del') { code = code.slice(0, -1); return dots() }
    if (code.length === 4) return
    code += k; dots()
    if (code.length < 4) return
    const now = view, given = code
    checking = true
    try { await now.enter(given) } catch (e) { console.warn(e); if (view === now) { code = ''; say('Máy chưa kiểm tra được mã, hãy thử lại', true) } } finally { if (view === now) checking = false }
  }
  /** So với mã đã đặt; sai thì tự báo và đếm. Từ lần sai thứ 5 phải chờ 30 giây, rồi mỗi lần sai lại chờ gấp đôi, tối đa 15 phút. */
  async function matches(given) {
    const l = read(), now = view, ok = !l || await digest(given, l.salt) === l.hash
    if (view !== now) return false
    if (ok) { if (l) write({ misses: 0, until: 0 }); return true }
    const misses = (read()?.misses || 0) + 1
    write({ misses, until: misses < 5 ? 0 : Date.now() + Math.min(30000 * 2 ** (misses - 5), 900000) })
    code = ''
    if (misses < 5) say(misses === 4 ? 'Sai mã. Sai thêm một lần nữa sẽ phải chờ' : 'Sai mã, hãy nhập lại', true); else pause()
    navigator.vibrate?.(120)
    return false
  }
  function unlockScreen(prompt) {
    const finger = !!read()?.finger
    show({ title: 'Sổ đang khoá', hint: finger ? 'Chạm vân tay hoặc nhập mã' : 'Nhập mã 4 số', guarded: true, finger, forgot: true, enter: async c => { if (await matches(c)) unlock() } })
    if (finger && prompt) touch(true)
  }
  /** Hỏi lại mã đang dùng trước khi đổi hay tắt khoá. Trả về false nếu người dùng huỷ. */
  const verify = () => new Promise(ok => show({ title: 'Nhập mã đang dùng', hint: 'Để chắc là bạn', guarded: true, cancel: () => ok(false), enter: async c => { if (await matches(c)) ok(true) } }))
  /** Đặt mã mới, nhập hai lần cho khớp. Trả về mã, hoặc rỗng nếu huỷ. */
  const choose = (hint = 'Mã 4 số, vị trí các số đổi mỗi lần') => new Promise(ok => {
    const cancel = () => ok('')
    show({ title: 'Đặt mã mới', hint, cancel, enter: first => show({
      title: 'Nhập lại mã mới', hint: 'Để chắc là không bấm nhầm', cancel,
      enter: again => { if (again === first) ok(first); else choose('Hai lần không khớp, hãy đặt lại').then(ok) },
    }) })
  })
  /** Quên mã: máy chủ kiểm khoá đặt ở WIPE_KEY, đúng thì cho đặt mã mới. Sổ và hàng chờ không bị đụng tới. */
  function forgot() {
    asking?.abort()
    show({ back: () => unlockScreen(false), form: `<form><h1>Quên mã?</h1><p class="mute">Nhập khoá đặt ở WIPE_KEY trên máy chủ để tạo mã mới. Cần có mạng. Sổ và các khoản chưa gửi vẫn còn nguyên.</p>
      <div class="card"><div class="f">${icon('shield')}<label><small>Khoá đặt trên máy chủ</small><input type="password" autocomplete="off" required></label></div></div><p class="red" role="status"></p><button class="btn">Tạo mã mới</button><button type="button" class="btn soft" data-k="back">Quay lại</button></form>` })
    const el = box(), now = view
    el.querySelector('form').onsubmit = async e => {
      e.preventDefault()
      const b = el.querySelector('.btn')
      b.disabled = true
      try {
        await Store.net('/api/unlock', 'POST', { key: el.querySelector('input').value })
        if (view !== now) return
        const c = await choose()
        if (!c) return unlockScreen(false)
        await keep(c); unlock()
      } catch (e) { if (view === now) { say(e.offline ? 'Chưa nối được máy chủ. Hãy bật mạng và Tailscale rồi thử lại' : e.message, true); b.disabled = false } }
    }
  }

  // ---------- Vân tay ----------
  /** Lượt hỏi vân tay đang chờ. */
  let asking = null
  const canFinger = async () => { try { return can && !!await window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable() } catch { return false } }
  /** `quiet` là tự hỏi khi vừa hiện màn khoá: người dùng bỏ qua thì thôi, không báo lỗi. */
  async function touch(quiet) {
    if (asking) return
    const mine = asking = new AbortController(), now = view
    try {
      // Chrome chỉ cho hỏi khi trang đang được chọn, mà lúc vừa quay lại app thì có thể chưa.
      if (!document.hasFocus()) await new Promise((ok, no) => { addEventListener('focus', ok, { once: true, signal: mine.signal }); mine.signal.addEventListener('abort', () => no(new Error('thôi hỏi'))) })
      const got = await navigator.credentials.get({ signal: mine.signal, publicKey: { challenge: random(32), timeout: 60000, userVerification: 'required', allowCredentials: [{ type: 'public-key', id: unpack(read().finger), transports: ['internal'] }] } })
      // Bit 2 của cờ: máy đã xác nhận đúng chủ, chứ không chỉ là có người chạm.
      if (!(new Uint8Array(got.response.authenticatorData)[32] & 4)) throw new Error('chưa xác nhận')
      if (locked && view === now) { write({ misses: 0, until: 0 }); unlock() }
    } catch (e) {
      console.warn(e)
      if (!quiet && !mine.signal.aborted && view === now && !paused()) say('Chưa nhận được vân tay, hãy nhập mã', true)
    } finally { if (asking === mine) asking = null }
  }
  async function addFinger() {
    const mine = asking = new AbortController()
    try {
      const got = await navigator.credentials.create({ signal: mine.signal, publicKey: {
        challenge: random(32), rp: { name: 'Sổ chi tiêu' }, user: { id: random(16), name: 'Khoá app', displayName: 'Khoá app' }, timeout: 60000,
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      } })
      write({ finger: pack(got.rawId) })
    } catch (e) { console.warn(e); throw new Error('Chưa bật được vân tay. Vẫn mở được bằng mã') } finally { if (asking === mine) asking = null }
  }

  // ---------- Nối với trang ----------
  /** Gọi ngay sau thẻ <dialog id="lock">. */
  function start() {
    const el = box()
    el.addEventListener('click', e => {
      const k = e.target.closest('[data-k]')?.dataset.k
      if (!k) return
      if (k === 'finger') touch(false)
      else if (k === 'forgot') forgot()
      else if (k === 'back') view.back()
      else if (k === 'cancel') view.cancel()
      else press(k)
    })
    // Phím lùi hay Esc: đang khoá thì ở nguyên, đang đặt mã thì là Huỷ. Chrome vẫn có thể đóng hộp, nên mở lại.
    el.addEventListener('cancel', e => { if (e.target !== el) return; e.preventDefault(); (view?.back || view?.cancel)?.() })
    el.addEventListener('close', () => { if (!view || el.open) return; if (locked) el.showModal(); else view.cancel?.() })
    // Bắt phím trước app, kẻo Esc, Enter tác động vào trang nằm bên dưới.
    addEventListener('keydown', e => {
      if (!view) return
      e.stopPropagation()
      if (view.form || e.ctrlKey || e.metaKey || e.altKey) return
      if (/^\d$/.test(e.key)) { e.preventDefault(); if (!e.repeat) press(e.key) }
      if (e.key === 'Backspace') { e.preventDefault(); press('del') }
    }, true)
    if (locked) unlockScreen(true)
  }
  const settle = async job => { try { return await job() } finally { if (!locked) show(null) } }
  return {
    can, read, start, canFinger, addFinger,
    get locked() { return locked },
    /** Chờ tới khi mở khoá, cho việc cần hiện hộp thoại lên trên. */
    free: () => locked ? new Promise(ok => waiting.push(ok)) : Promise.resolve(),
    dropFinger: () => write({ finger: null }),
    setWait: wait => write({ wait }),
    turnOn: () => settle(async () => { const c = await choose(); if (c) await keep(c); return !!c }),
    change: () => settle(async () => { const c = await verify() && await choose(); if (c) await keep(c); return !!c }),
    turnOff: () => settle(async () => { const ok = await verify(); if (ok) localStorage.removeItem(KEY); return ok }),
  }
})()
