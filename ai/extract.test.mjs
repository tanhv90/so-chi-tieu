import assert from 'node:assert/strict'
import test from 'node:test'
import { Ask, AskPhoto, clean, prompt } from './extract.mjs'

const ask = Ask.parse({
  text: 'Ăn sáng 20.000 trả tiền mặt', today: '2026-12-30',
  wallets: [{ id: 2 ** 41 + 1, name: 'Tiền mặt', unit: 'VND', kind: 'basic' }, { id: 7, name: 'Đô', unit: 'USD', kind: 'basic' }],
  categories: [{ id: 11, name: 'Ăn uống', kind: 'expense', parent: '' }, { id: 12, name: 'Cà phê', kind: 'expense', parent: 'Ăn uống' }],
})
const item = x => ({ kind: 'entry', currency: 'VND', amount: 20000, category: 'Ăn uống', wallet_said: 'trả tiền mặt', wallet: null, to_wallet: null, received: null, date: '2026-12-30', note: 'Ăn sáng', person: '', doubt: '', ...x })
const one = x => clean({ items: [item(x)], skipped: [] }, ask).items[0]

test('đổi tên về mã thật và số tiền về đơn vị nhỏ nhất', () => {
  assert.equal(one({ wallet: 'Tiền mặt' }).wallet_id, 2 ** 41 + 1)
  for (const s of ['Ăn uống > Cà phê', 'cà phê']) assert.equal(one({ category: s }).category_id, 12)
  assert.equal(one({ wallet: 'Đô | USD', currency: 'USD', amount: 12.5 }).amount, 1250)
  assert.equal(one({ kind: 'transfer', wallet: 'Tiền mặt', to_wallet: 'Đô', received: 10 }).received, 1000)
})
test('tên, số tiền hay ngày sai thì bỏ trống hoặc báo, không đoán', () => {
  assert.deepEqual([one({ category: 'Nhà cửa' }).category_id, one({ wallet: 'VCB' }).wallet_id], [0, 0])
  assert.deepEqual([one({ amount: -5 }).amount, one({ amount: 1e20 }).amount], [0, 0])
  assert.equal(one({ kind: 'transfer', wallet: 'Tiền mặt', to_wallet: 'Tiền mặt' }).to_id, 0)
  assert.equal(one({ date: '2026-02-31' }).date, '2026-12-30')
  assert.match(one({ date: '2026-02-31' }).doubt, /ngày/)
  assert.match(one({ date: '2026-12-31' }).doubt, /chưa tới/)
})
test('câu hỏi chỉ có tên, có thứ trong tuần', () => {
  const p = prompt(ask)
  assert.match(p, /Thứ Tư, 2026-12-30/i)
  assert.match(p, /\[chi\]\nĂn uống\nĂn uống > Cà phê\n/)
  assert.ok(!p.includes(String(2 ** 41 + 1)))
})
test('từ chối dữ liệu gửi lên không đúng', () => {
  assert.ok(!Ask.safeParse({ ...ask, text: '  ' }).success)
  assert.ok(!Ask.safeParse({ ...ask, today: '2026-13-01' }).success)
})
test('hai ví trùng tên vẫn phân biệt được', () => {
  const two = { ...ask, wallets: [{ id: 1, name: 'ACB', unit: 'VND', kind: 'basic' }, { id: 2, name: 'ACB', unit: 'VND', kind: 'basic' }] }
  assert.deepEqual(['ACB', 'ACB #2'].map(wallet => clean({ items: [item({ wallet })], skipped: [] }, two).items[0].wallet_id), [1, 2])
})
test('ví không có chữ làm chứng trong câu nói thì bỏ trống', () => {
  for (const wallet_said of ['', 'từ ACB']) assert.equal(one({ wallet: 'Tiền mặt', wallet_said }).wallet_id, 0)
})
test('ảnh: chỉ nhận JPEG, ví cần chữ in trong ảnh làm chứng', () => {
  const { text, ...book } = ask, photo = AskPhoto.parse({ ...book, image: '/9j/4AAQ' })
  for (const image of ['', 'iVBORw0K', '/9j/ "}', '/9j/' + 'A'.repeat(4e6)]) assert.ok(!AskPhoto.safeParse({ ...book, image }).success)
  assert.ok(!prompt(photo).includes('loi_noi') && !prompt(photo).includes('/9j/'))
  const w = wallet_said => clean({ items: [item({ wallet: 'Tiền mặt', wallet_said, screen: '', doubt: 'none', doubt_detail: '' })], skipped: [] }, photo).items[0]
  assert.deepEqual([w('CURRENCIES MAT').wallet_id, w('').wallet_id], [2 ** 41 + 1, 0])
  const to = (from_name, to_name) => clean({ items: [item({ kind: 'transfer', wallet: 'Tiền mặt', to_wallet: 'Đô', from_name, to_name, screen: '', doubt: 'none', doubt_detail: '' })], skipped: [] }, photo).items[0]
  assert.deepEqual([to('NGUYEN VAN A', 'Nguyễn Văn A').kind, to('', '').kind, to('', 'TRAN B').kind, to('', 'TRAN B').to_id], ['transfer', 'transfer', 'entry', 0])
  const bad = clean({ items: [item({ failed: true, note: 'Vé phim' })], skipped: [] }, photo)
  assert.deepEqual([bad.items.length, bad.skipped.length], [0, 1])
  const usd = clean({ items: [item({ currency: 'USD', amount: 20, screen: '', wallet_said: '', doubt: 'currency', doubt_detail: '' })], skipped: [] }, photo).items[0]
  assert.deepEqual([usd.wallet_id, usd.amount, usd.doubt], [7, 2000, ''])
})
test('ảnh màn hình ngân hàng: ví theo tên ngân hàng, không có ví đó thì bỏ trống', () => {
  const wallets = [{ id: 1, name: 'Á Châu', unit: 'VND', kind: 'basic' }, { id: 2, name: 'Tiền mặt', unit: 'VND', kind: 'basic' }, { id: 3, name: 'MB Bank', unit: 'VND', kind: 'basic' }]
  const at = (screen, wallet = 'Tiền mặt') => clean({ items: [item({ screen, wallet, from_name: '', to_name: '', doubt: 'none', doubt_detail: '' })], skipped: [] }, { ...ask, wallets, image: 'x' }).items[0]
  assert.deepEqual([at('ACB ONE'), at('MBBank'), at('Techcombank', 'Á Châu'), at('Ngân hàng Quân Đội'), at('')].map(x => x.wallet_id), [1, 3, 0, 3, 2])
  assert.equal(at('Techcombank').doubt, 'Chưa có ví Techcombank trong sổ.')
})
test('ngoại tệ: vào ví cùng loại tiền, không có thì để người dùng nhập', () => {
  const wallets = [{ id: 1, name: 'Tiền mặt', unit: 'VND', kind: 'basic' }, { id: 2, name: 'Thẻ ACB', unit: 'VND', kind: 'credit' }, { id: 3, name: 'Yên', unit: 'JPY', scale: 1, kind: 'basic' }, { id: 4, name: 'Dinar', unit: 'KWD', scale: 1000, kind: 'basic' }, { id: 5, name: 'Nhẫn', unit: 'NHAN', scale: 1000, kind: 'basic' }]
  const book = Ask.parse({ ...ask, text: 'mì 1200 yên tiền mặt, thẻ ACB', wallets })
  const at = x => { const r = clean({ items: [item({ wallet_said: '', ...x })], skipped: [] }, book).items[0]; return [r.wallet_id, r.amount, r.doubt] }
  assert.deepEqual(at({ currency: 'JPY', amount: 1200 }), [3, 1200, ''])
  assert.deepEqual(at({ currency: 'JPY', amount: 1200, wallet: 'Tiền mặt', wallet_said: 'tiền mặt' }), [3, 1200, ''])
  assert.deepEqual(at({ currency: 'KWD', amount: 1.25 }), [4, 1250, ''])
  assert.deepEqual(at({ currency: 'JPY', amount: 1200, wallet: 'Thẻ ACB', wallet_said: 'thẻ ACB' }), [2, 0, 'Khoản này là 1.200 JPY, hãy nhập số tiền đồng đã trừ.'])
  assert.deepEqual(at({ currency: 'THB', amount: 50 }).slice(0, 2), [0, 0])
  assert.match(at({ currency: 'THB', amount: 50 })[2], /50 THB, chưa rõ dùng ví THB nào/)
  assert.deepEqual(at({ currency: 'VND', amount: 20000 }), [0, 20000, ''])
  const swap = clean({ items: [item({ kind: 'transfer', wallet: 'Tiền mặt', to_wallet: 'Yên', currency: 'VND', amount: 1.6e6, received: 10000 })], skipped: [] }, book).items[0]
  assert.deepEqual([swap.amount, swap.to_id, swap.received], [1.6e6, 3, 10000])
  assert.match(prompt(book), /Yên \| JPY\n/)
  for (const unit of ['', 'jpy', 'X\nY', 'USDT']) assert.ok(!Ask.safeParse({ ...book, wallets: [{ ...wallets[0], unit }] }).success)
})
