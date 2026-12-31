'use strict'
/* Nhập nhiều khoản một lúc bằng giọng nói, bằng chữ, hoặc từ ảnh hoá đơn, chuyển khoản. Trình duyệt chuyển giọng nói thành
 * chữ hoặc thu nhỏ ảnh, dịch vụ `ai` trên máy chủ nhờ Claude tách thành từng khoản, người dùng duyệt rồi mới lưu qua `api` như mọi khoản khác. */
const Ear = window.SpeechRecognition || window.webkitSpeechRecognition

/** Nút mic chỉ hiện khi máy chủ có dịch vụ này; nhớ lại để lúc mất mạng nút không nhấp nháy. */
async function micCheck() {
  try { await Store.net('/ai/ready'); localStorage.ai = '1' } catch (e) { if (!e.offline) localStorage.removeItem('ai') }
  drawMic()
}
function drawMic() {
  for (const [id, name, photo] of [['#mic', 'mic', false], ['#cam', 'camera', true]]) {
    const el = $(id)
    el.hidden = localStorage.ai !== '1' || !S.wallets.length || !['home', 'book'].includes(ui.tab)
    if (!el.innerHTML) { el.innerHTML = icon(name); el.onclick = () => { if (!closing && !stack.length) guard(() => talkPage(photo)) } }
  }
}

const PHOTOS = 5
/** Thu nhỏ ngay trong máy rồi mới gửi: nhanh hơn, rẻ hơn, và bỏ luôn vị trí chụp ghi kèm trong ảnh.
 *  1,6 triệu điểm ảnh là vừa đủ đọc số trên hoá đơn chụp nghiêng; nhỏ hơn thì bắt đầu đọc sai ngày. */
async function shrink(file) {
  const pic = await createImageBitmap(file).catch(() => { throw new Error('Không đọc được ảnh này, hãy chọn ảnh khác') })
  const k = Math.min(1, 2576 / Math.max(pic.width, pic.height), Math.sqrt(1.6e6 / (pic.width * pic.height)))
  const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(pic.width * k)), height: Math.max(1, Math.round(pic.height * k)) }), x = c.getContext('2d')
  // Ảnh PNG có nền trong suốt thì thành đen khi đổi sang JPEG, nên lót trắng.
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height)
  x.imageSmoothingQuality = 'high'; x.drawImage(pic, 0, 0, c.width, c.height); pic.close()
  return c.toDataURL('image/jpeg', .8)
}
/** Mở máy ảnh hoặc chỗ chọn ảnh của điện thoại. */
const pickPhotos = camera => new Promise(ok => {
  const el = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: !camera })
  if (camera) el.setAttribute('capture', 'environment')
  el.onchange = () => ok([...el.files]); el.oncancel = () => ok([])
  el.click()
})

/** Chrome Android có lúc trả các đoạn cộng dồn ("ăn", "ăn sáng", "ăn sáng 20") thay vì nối tiếp nhau. */
function heard(results) {
  const out = []
  for (const r of results) {
    const s = r[0].transcript.trim(), last = out.at(-1)
    if (!s) continue
    if (last && fold(s).startsWith(fold(last))) out[out.length - 1] = s; else out.push(s)
  }
  return out.join(' ')
}
const EAR_ERRORS = {
  'not-allowed': 'Chrome chưa được dùng micro. Hãy cho phép micro trong cài đặt trang, hoặc bấm vào ô chữ rồi dùng nút mic trên bàn phím',
  'service-not-allowed': 'Máy này không cho dùng nhận giọng nói. Hãy bấm vào ô chữ rồi dùng nút mic trên bàn phím',
  'audio-capture': 'Không tìm thấy micro',
  network: 'Nhận giọng nói cần có mạng',
  'language-not-supported': 'Máy này chưa nhận được tiếng Việt. Hãy bấm vào ô chữ rồi dùng nút mic trên bàn phím',
}
/** Nghe tới khi bấm Xong hoặc im lặng hẳn. Chrome tự ngắt sau mỗi quãng nghỉ ngắn, nên còn nói thì mở lượt nghe mới. */
function listen({ text, end }) {
  let done = '', now = '', error = '', stopped = false, rec
  const limit = Date.now() + 120000
  const all = () => [done, now].filter(Boolean).join(', ')
  const begin = () => {
    rec = new Ear()
    Object.assign(rec, { lang: 'vi-VN', interimResults: true, continuous: false, maxAlternatives: 1 })
    rec.onresult = e => { now = heard(e.results); text(all()) }
    rec.onerror = e => { if (!['no-speech', 'aborted'].includes(e.error)) error = EAR_ERRORS[e.error] || 'Chưa nghe được, hãy thử lại' }
    rec.onend = () => {
      const more = now && !stopped && !error && Date.now() < limit
      done = all(); now = ''
      if (more) try { return begin() } catch { /* không mở tiếp được thì dừng ở đây */ }
      end(done, error)
    }
    rec.start()
  }
  begin()
  return { stop() { stopped = true; rec.stop() }, drop() { stopped = true; rec.onresult = rec.onerror = rec.onend = null; rec.abort() } }
}

const toEntry = x => ({ id: 0, wallet_id: x.wallet_id, category_id: x.category_id, amount: x.amount, note: x.note, date: x.date, person: x.person, phone: x.phone || '', due: x.due || '', remind: x.remind ?? 1, event_id: x.event_id ?? (Number(S.set.travel) || 0), exclude: x.exclude || false, ref_id: 0 })
const toTransfer = x => ({ id: 0, from: x.wallet_id, to: x.to_id, amount: x.amount, received: x.received, fee: x.fee || 0, note: x.note, date: x.date, exclude: x.exclude ?? true })
/** Còn thiếu gì thì chưa lưu được. */
const lacks = x => !x.amount ? 'Chưa có số tiền' : !wal(x.wallet_id) ? 'Chưa chọn ví' : x.kind === 'transfer'
  ? !wal(x.to_id) || x.to_id === x.wallet_id ? 'Chưa chọn ví đến' : unitOf(x.to_id) !== unitOf(x.wallet_id) && !x.received ? 'Chưa có số nhận được' : ''
  : !S.categories.some(c => c.id === x.category_id) ? 'Chưa chọn nhóm' : ''

function talkPage(photo = false) {
  if (!active().length) return toast('Hãy tạo ví trước')
  // Không nói ví thì dùng ví điền sẵn; ví ngoại tệ, vàng thì không, vì số tiền đang hiểu là đồng.
  const usual = usualWallet('VND')
  let text = '', told = '', items = [], skipped = [], error = '', ear = null, working = false, saying = true
  /** Ảnh đã chọn: `url` là ảnh đã thu nhỏ, `done` là đã đọc xong. */
  let pics = []
  const halt = () => { ear?.drop(); ear = null }
  const left = () => { if (!page.el.isConnected) { halt(); removeEventListener('popstate', left); document.removeEventListener('visibilitychange', hide) } }
  const hide = () => { if (document.hidden && ear) { halt(); page.again() } }

  const start = () => {
    error = ''
    const before = text.trim()
    const show = s => { text = [before, s].filter(Boolean).join(', '); const el = $('#said', page.el); if (el) { el.value = text; el.scrollTop = el.scrollHeight } }
    try {
      ear = listen({ text: show, end: (s, bad) => {
        ear = null
        if (!page.el.isConnected) return
        if (s) show(s)
        error = bad || (s ? '' : 'Chưa nghe thấy gì')
        // Dừng ở đây để người dùng sửa chữ; chỉ gửi khi họ bấm nút.
        return page.again()
      } })
    } catch { ear = null; error = 'Chưa mở được micro, hãy bấm lại' }
    return page.again()
  }
  /** Phần của sổ mà Claude cần biết: chỉ tên ví và tên nhóm. */
  const names = () => ({
    today: today(), wallets: active().map(w => ({ id: w.id, name: w.name, unit: w.unit, scale: UNITS[w.unit].scale, kind: w.kind })),
    categories: S.categories.filter(c => !['repay', 'collect', 'transfer_in', 'transfer_out'].includes(c.special)).map(c => ({ id: c.id, name: c.name, kind: c.kind, parent: c.parent_id ? cat(c.parent_id).name : '' })),
  })
  const ready = x => ({ ...x, wallet_id: x.wallet_id || (x.kind === 'entry' ? usual?.id || 0 : 0) })
  const failed = (e, kept) => e.code === 'no_key' ? 'Chưa dùng được vì máy tính chưa có khoá Claude' : e.offline ? `Cần nối được máy tính để tách khoản. ${kept} vẫn còn ở đây, có mạng thì bấm lại.` : e.message
  const add = async camera => {
    if (working) return
    const files = await pickPhotos(camera), room = PHOTOS - pics.filter(p => !p.done).length
    if (!files.length || !page.el.isConnected) return
    if (files.length > room) toast(`Mỗi lần đọc tối đa ${PHOTOS} ảnh`, true)
    error = ''
    for (const f of files.slice(0, room)) try { pics.push({ url: await shrink(f) }) } catch (e) { error = e.message }
    return pics.some(p => !p.done) ? look() : page.again()
  }
  /** Đọc mọi ảnh chưa đọc cùng lúc. Ảnh nào lỗi thì giữ lại để đọc tiếp, các ảnh kia vẫn vào danh sách. */
  const look = async () => {
    const todo = pics.filter(p => !p.done)
    if (working || !todo.length) return
    working = true; page.again()
    try {
      const all = await Promise.allSettled(todo.map(p => Store.net('/ai/photo', 'POST', { image: p.url.split(',')[1], ...names() }))), fresh = []
      skipped = []
      all.forEach((r, i) => {
        if (r.status === 'rejected') { error = failed(r.reason, 'Ảnh của bạn'); return }
        todo[i].done = true; fresh.push(...r.value.items.map(ready)); skipped.push(...r.value.skipped)
      })
      await twins(fresh)
      items = [...items, ...fresh]
      if (pics.every(p => p.done)) {
        if (items.length || skipped.length) { saying = false; error = '' } else { error = 'Không thấy khoản nào trong ảnh. Hãy chụp gần và rõ phần số tiền.'; pics = [] }
      }
    } finally { working = false; await page.again() }
  }
  /** Ảnh hay bị chọn hai lần, hoặc khoản đó đã nhập tay rồi. Chỉ nhắc, vì hai khoản giống nhau trong ngày vẫn có thể là thật. */
  const twins = async fresh => {
    if (!fresh.length) return
    const days = fresh.map(x => x.date).sort(), old = await list(days[0], days.at(-1), -1).catch(() => [])
    const way = x => x.kind === 'transfer' ? 0 : cat(x.category_id).flow
    fresh.forEach((x, i) => {
      const same = y => x.amount && y.date === x.date && y.amount === x.amount
      const had = old.find(y => same(y) && (!way(x) || cat(y.category_id).flow === way(x))) || [...items, ...fresh.slice(0, i)].find(y => same(y) && way(y) === way(x))
      if (had) x.doubt = [x.doubt, `Có thể trùng: ngày này đã có khoản cùng số tiền${had.note ? ` (${had.note})` : ''}.`].filter(Boolean).join(' ')
    })
  }
  const split = async () => {
    if (working) return
    if (!text.trim()) return toast('Hãy nói hoặc gõ trước đã')
    halt(); working = true; error = ''; page.again()
    try {
      const got = await Store.net('/ai/split', 'POST', { text: text.trim(), ...names() }), fresh = got.items.map(ready)
      items = [...items, ...fresh]; skipped = got.skipped
      if (fresh.length || skipped.length) { saying = false; told = [items.length > fresh.length && told, text.trim()].filter(Boolean).join(', '); text = '' } else error = 'Không thấy khoản nào trong câu này. Hãy nói rõ mua gì và bao nhiêu tiền.'
    } catch (e) {
      error = failed(e, 'Câu của bạn')
    } finally { working = false; await page.again() }
  }
  const row = (x, i) => {
    const c = x.kind === 'transfer' ? { name: 'Chuyển tiền', icon: 'arrow-left-right', color: '#5c7a99', flow: 0 } : cat(x.category_id), bad = lacks(x)
    const where = x.kind === 'transfer' ? `${wal(x.wallet_id)?.name || '?'} → ${wal(x.to_id)?.name || '?'}` : wal(x.wallet_id)?.name
    return h`<div class="said"><button class="row" data-a="edit" data-v="${i}" aria-label="Sửa ${x.note || c.name}">${dot(c)}<span class="m"><p>${x.note || c.name}</p><p class="mute">${[x.note && (x.category_id || x.kind === 'transfer') && c.name, where, nice(x.date), x.person && `với ${x.person}`].filter(Boolean).join(' · ')}</p>${bad ? h`<p class="red">${bad}, bấm để sửa</p>` : x.doubt && h`<p class="amber">${x.doubt}</p>`}</span><span class="e ${c.flow < 0 ? 'red' : c.flow > 0 ? 'blue' : ''}">${money(x.amount, unitOf(x.wallet_id))}</span></button><div class="pick"><button data-a="drop" data-v="${i}" aria-label="Bỏ ${x.note || c.name}">${icon('x')}Bỏ</button><button class="yes" data-a="take" data-v="${i}" aria-label="Đồng ý ${x.note || c.name}">${icon('check')}Đồng ý</button></div></div>`
  }
  /** Ghi các khoản đã đồng ý. Ghi được khoản nào thì bỏ khỏi danh sách ngay, để lỗi giữa chừng mà bấm lại không ghi hai lần. */
  const save = async picked => {
    if (busy) return toast('Đang lưu, chờ một chút')
    const bad = picked.find(lacks)
    if (bad) return toast(`${bad.note || 'Có khoản'}: ${lacks(bad).toLowerCase()}`, true)
    let n = 0
    busy = true
    for (const b of page.el.querySelectorAll('footer button, .pick button')) b.disabled = true
    try {
      for (const x of picked) {
        await (x.kind === 'transfer' ? api('/api/transfer', 'POST', toTransfer(x)) : api('/api/transactions', 'POST', toEntry(x)))
        items = items.filter(y => y !== x); n++
      }
      if (items.length || skipped.length) await page.again(); else await back()
      await refresh()
      toast(picked.length === 1 && picked[0].note ? `Đã ghi ${picked[0].note}` : `Đã ghi ${n} khoản`)
    } catch (e) {
      if (page.el.isConnected) await page.again()
      if (n) { await refresh(); throw new Error(`Đã ghi ${n} khoản. Khoản tiếp theo chưa ghi được: ${e.message}`) }
      throw e
    } finally { busy = false; if (!local.on) quiet() }
  }

  const foot = () => saying && photo ? h`<button class="btn" data-a="look">Đọc lại ảnh</button>` : saying ? h`<button class="btn" data-a="split" ${ear || working ? 'disabled' : ''}>Tách thành từng khoản</button>` : items.length ? h`<div class="both"><button class="btn bad" data-a="none">Bỏ hết</button><button class="btn" data-a="save">Đồng ý hết ${items.length} khoản</button></div>` : photo ? h`<button class="btn" data-a="photo">Chọn ảnh khác</button>` : h`<button class="btn" data-a="again">Nói lại</button>`
  const strip = which => {
    const some = pics.filter(which)
    return some.length > 0 && h`<div class="strip">${some.map(p => h`<button data-a="zoom" aria-label="Phóng to ảnh"><img src="${p.url}" alt="Ảnh đã chọn"></button>`)}</div>`
  }

  const page = {
    get title() { return photo ? 'Nhập từ ảnh' : 'Nói để ghi' }, close: true, form: true, again: () => paint(page),
    body: () => saying && photo ? h`${strip(p => !p.done)}
        ${error && h`<p class="red" style="padding:0 20px 8px" role="alert">${error}</p>`}
        ${working ? h`<p class="mute" style="padding:16px 20px;text-align:center" role="status">Đang đọc ảnh…</p>` : h`<div class="shots">${matchMedia('(pointer:coarse)').matches && h`<button data-a="shoot">${icon('camera')}Chụp ảnh</button>`}<button data-a="choose">${icon('image')}Chọn ảnh</button></div><p class="mute" style="padding:0 20px;text-align:center">Hoá đơn, biên lai, ảnh chụp màn hình chuyển khoản hoặc lịch sử giao dịch. Chọn được ${PHOTOS} ảnh một lần.</p>`}
        ${items.length > 0 && !working && h`<div style="text-align:center"><button class="link" data-a="list">Quay lại ${items.length} khoản đã tách</button></div>`}`
      : saying ? h`<div class="card pad"><label for="said" class="mute">${ear ? 'Đang nghe…' : text.trim() && !working ? 'Bấm vào chữ để sửa nếu cần' : 'Câu của bạn'}</label><textarea id="said" name="said" rows="4" placeholder="Ăn sáng 20 nghìn, cà phê 30 nghìn, chuyển 1 triệu từ ACB sang tiền mặt" ${ear || working ? 'readonly' : ''}>${text}</textarea></div>
        ${error && h`<p class="red" style="padding:0 20px 8px" role="alert">${error}</p>`}
        ${Ear ? h`<div class="talk"><button class="${ear ? 'on' : ''}" data-a="${ear ? 'done' : 'talk'}" ${working ? 'disabled' : ''} aria-label="${ear ? 'Nói xong' : 'Bắt đầu nói'}">${icon(ear ? 'check' : 'mic')}</button><p class="mute">${working ? 'Đang tách khoản…' : ear ? 'Bấm khi nói xong' : text.trim() ? 'Bấm để nói thêm' : 'Bấm để nói. Nói nhiều khoản một lúc cũng được.'}</p></div>` : h`<p class="mute" style="padding:0 20px">Trình duyệt này không nhận giọng nói. Bạn gõ chữ, hoặc dùng nút mic trên bàn phím.</p>`}
        ${items.length > 0 && !ear && !working && h`<div style="text-align:center"><button class="link" data-a="list">Quay lại ${items.length} khoản đã tách</button></div>`}`
      : h`${strip(p => p.done)}${told && h`<p class="mute told">Bạn nói: “${told}”</p>`}${items.length ? h`<div class="cap"><h2>${items.length} khoản gợi ý</h2></div><div class="card">${items.map(row)}</div>` : empty(photo ? 'camera' : 'mic', 'Không còn khoản nào')}${skipped.length > 0 && h`<div class="cap"><h2>Chưa ghi được</h2></div><div class="card pad">${skipped.map(s => h`<p class="mute">${s}</p>`)}</div>`}<div class="more"><button class="link" data-a="again">Nói thêm</button><button class="link" data-a="photo">Thêm ảnh</button></div>`,
    // Ở trang chọn ảnh thì chỉ có nút cuối màn hình khi còn ảnh chưa đọc được.
    get foot() { return saying && photo && (working || pics.every(p => p.done)) ? null : foot },
    input: { said: i => { text = i.value } },
    on: {
      talk: start, done: () => ear?.stop(), split,
      save: () => save([...items]),
      take: i => save([items[i]]),
      none: async () => {
        if (busy || !await ask(`Bỏ hết ${items.length} khoản?`, 'Không khoản nào trong danh sách này được ghi vào sổ.', 'Bỏ hết')) return
        items = []; skipped = []
        return back()
      },
      list: () => { saying = false; return page.again() },
      look, shoot: () => add(true), choose: () => add(false),
      photo: () => { photo = saying = true; error = ''; return page.again() },
      zoom: (v, b) => { b.classList.toggle('full') },
      again: () => { photo = false; saying = true; skipped = []; return Ear ? start() : page.again() },
      drop: i => { if (busy) return; items.splice(Number(i), 1); return page.again() },
      edit: i => {
        const x = items[i], keep = y => { items[i] = { ...x, ...y, doubt: '' }; return page.again() }
        if (x.kind === 'entry') return openForm({ ...toEntry(x), wallet_id: x.wallet_id || active()[0].id }, keep)
        const from = x.wallet_id || active().find(w => w.id !== x.to_id)?.id, to = x.to_id || active().find(w => w.id !== from)?.id
        return from && to ? transferForm({ ...toTransfer(x), from, to }, m => keep({ ...m, wallet_id: m.from, to_id: m.to })) : toast('Cần ít nhất hai ví để chuyển tiền')
      },
    },
  }
  const shown = open(page)
  addEventListener('popstate', left)
  document.addEventListener('visibilitychange', hide)
  // Mở ra là nghe luôn, vì người dùng vừa bấm nút mic.
  return Ear && !photo ? start() : shown
}
