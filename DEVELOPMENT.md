# Dành cho người sửa code

Cách cài và dùng app: [README.md](README.md), [GUIDE.md](GUIDE.md).

## Mã nguồn

| File | Nội dung |
|---|---|
| `src/calendar.blood` | Kỳ ngân sách, ngày lặp |
| `src/schema.blood` | Bảng SQLite, nâng cấp lược đồ, lịch sử, nhóm mặc định |
| `src/access.blood` | Ai được vào sổ |
| `src/ledger.blood` | Ví, giao dịch, chuyển tiền, vay nợ |
| `src/assets.blood` | Loại tiền, giá theo ngày, giá vốn, lời lỗ |
| `src/currencies.blood` | Danh sách ngoại tệ: số lẻ, giá tính cho bao nhiêu đơn vị, tên |
| `src/savings.blood` | Sổ tiết kiệm: tính lãi, đáo hạn, gửi tiếp, rút sớm |
| `src/planning.blood` | Ngân sách, sự kiện, lịch định kỳ, báo cáo |
| `src/forecast.blood` | Dự toán năm |
| `src/reminders.blood` | Lời nhắc tới hạn và các máy đã bật nhắc |
| `src/offline.blood` | Áp thao tác ghi lúc mất mạng, xử lý đụng nhau, khôi phục bản cũ, gói trang đã đổi |
| `src/actions.blood` | Danh sách route và việc của từng route, dùng chung cho máy chủ và điện thoại |
| `src/main.blood` | Máy chủ HTTP, file tĩnh, xuất CSV |
| `src/*_tests.blood` | Test nghiệp vụ, chạy khi build image |
| `phone/` | Điểm vào để biên dịch cùng mã nguồn trên sang WebAssembly cho điện thoại |
| `notifier/` | Gửi thông báo tới điện thoại mỗi phút một lượt, không dùng thư viện ngoài |
| `ai/` | Tách câu nói, ảnh hoá đơn thành từng khoản bằng Claude |
| `prices/` | Lấy tỷ giá Vietcombank (cả bảng; loại chưa có ví chỉ giữ giá mới nhất) và giá vàng PNJ, 3 giờ một lần |
| `bank-logos/` | Gom logo ngân hàng thành `web/bank-logos.js`. Logo là nhãn hiệu của từng ngân hàng nên file này không nằm trong git; cách tạo ghi ở đầu `build.py`. Thiếu nó thì app ẩn phần chọn logo |
| `backup/` | Bộ sao lưu và khôi phục bằng restic |
| `web/` | HTML, CSS, JavaScript thuần. `store.js` giữ sổ và hàng chờ trong máy, `quick-entry.js` nhập bằng giọng nói và từ ảnh, `lock.js` khoá app bằng mã hoặc vân tay (chỉ che màn hình, đặt riêng từng máy trong `localStorage`), `sw.js` chạy nền |

Số tiền là số nguyên của đơn vị nhỏ nhất: đồng, cent, 1/1000 chỉ. Loại tiền không có số lẻ như JPY, KRW thì đơn vị nhỏ nhất là 1 yên, 1 won. Giá là số đồng của 1 USD, 1 chỉ, hoặc 100 JPY, 1000 IDR với đồng tiền nhỏ, theo giá mua vào.

Thêm ngoại tệ thì thêm một dòng vào `src/currencies.blood`; Dockerfile sinh `web/currencies.js` từ file đó. Không đổi số lẻ hay mức tính giá của loại đã có, vì số dư và giá đã lưu sẽ bị hiểu sai.

## Sửa và thử

Tạo ảnh có sẵn Blood 0.0.27 (một lần):

```bash
docker build --target blood -t so-chi-tieu-toolchain .
```

Kiểm tra kiểu, báo hết lỗi:

```bash
docker run --rm -v "$PWD":/app:ro so-chi-tieu-toolchain blood check --all-errors
```

Chạy test:

```bash
docker run --rm -v "$PWD":/app:ro so-chi-tieu-toolchain blood test
```

`docker compose build app` cũng chạy test và biên dịch cả bản cho điện thoại; test hỏng thì không ra ảnh. Hai nhánh `build` và `phone` trong Dockerfile phải tách rời: cho nhánh này kế thừa cache của nhánh kia thì Blood báo lỗi `errno 18`.

Test của phần tách câu nói chạy khi build `ai`. `docker compose build` chạy tất cả.

**Đừng thử trên sổ đang dùng.** Compose luôn dùng tên project `so-chi-tieu` và ảnh `so-chi-tieu`, kể cả khi chạy từ một bản sao ở thư mục khác, nên `docker compose up` ở bản sao sẽ thay luôn app đang chạy. Để thử, dựng ảnh tên khác và chạy với sổ trống ở cổng 3100:

```bash
docker build -t so-chi-tieu:dev .
```

```bash
docker run --rm -p 127.0.0.1:3100:3000 so-chi-tieu:dev
```

Trước khi cập nhật sổ đang dùng, tải một bản ở `/api/snapshot`. App tự chụp sổ thành `so-chi-tieu.db.before-vN` khi bảng dữ liệu đổi.

## Quy tắc không được phá

1. **Không sửa `SCHEMA_V1`–`V5`.** Đổi bảng thì thêm bản mới và tăng `LATEST`.
2. **`ROUTES` trong `src/actions.blood` chỉ thêm vào cuối.** Số thứ tự được dùng ở `match` trong `actions.blood`, `main.blood` và `offline.blood`.
3. **Route ghi mới mặc định được xếp hàng chờ khi mất mạng.** Nếu chỉ chạy được ở máy chủ thì thêm vào `queueable` (`src/offline.blood`) và `DIRECT` (`web/app.js`).
4. **Mã mới phải lấy từ `new_id()` hoặc `fixed_id()`.** Máy chủ và điện thoại áp cùng một thao tác phải ra cùng mã. Vì vậy lõi cũng không tự đọc đồng hồ hay số ngẫu nhiên.
5. **Bảng mới** cần thêm vào danh sách xoá ở route 20 nếu phải mất đi khi xoá trắng sổ.
6. **File web mới** cần thêm vào `FILES` trong `web/sw.js`, nếu không sẽ thiếu khi mất mạng.
7. **Dịch vụ thông báo mới** phải thêm ở cả `push_host_ok` (`src/reminders.blood`) và `HOSTS` (`notifier/webpush.mjs`).
8. **Giữ cổng ở `127.0.0.1`**, cả `app` lẫn `ai`. Hai dịch vụ này tin tên người dùng do Tailscale gắn vào.
9. **Khoá Claude chỉ nằm trong `.env.d/claude.key`** trên máy chủ. Không đưa vào git, vào chat hay xuống điện thoại.

## Cài đặt nằm ở đâu

- **Riêng từng máy** (`localStorage`, đọc bằng `pref` trong `web/app.js`): ví mặc định, ẩn số tiền, kiểu tổng quan, số dư cuối ngày, giao diện sáng tối, cách xem sổ, khoá app. Lựa chọn mới về hiển thị hay thói quen nhập cũng để ở đây.
- **Chung cả sổ** (bảng `settings`): sự kiện đang du lịch (`travel`), khoá công khai của bộ gửi thông báo (`vapid`), và `hide:<mã máy>` để thông báo tới máy đang ẩn số tiền không hiện tiền.
- Bản cũ cất `default_wallet:<email>`, `hide`, `overview`, `daily` trong `settings`. App không ghi vào đó nữa, chỉ đọc làm giá trị ban đầu cho máy chưa tự chọn.

## Đồng bộ hoạt động thế nào

- `phone/phone.blood` biên dịch chính các file trong `src/` thành `core.wasm.gz` (khoảng 1,8 MB). Trình duyệt chạy lõi này trên trọn file SQLite giữ trong IndexedDB.
- Mỗi lần ghi: áp vào bản trong máy và thêm vào hàng chờ, lưu cùng một lượt (`api` trong `web/app.js`, `Store.save` trong `web/store.js`).
- Có mạng: gửi hàng chờ tới `/api/ops`, rồi gọi `/api/pull` để nhận riêng các trang SQLite đã đổi, sau đó áp lại những gì còn chờ (`exchange`).
- Sổ nhiều năm rất nặng, nên tránh đọc cả sổ: màn nào chỉ cần vài khoản thì dùng `listOf`, `limit` hoặc `report(..., true)`. Các lần `api` đọc gọi cùng lúc được gộp thành một lượt mở sổ (`read` trong `web/app.js`).
- Khi hàng chờ trống, kho trong máy chỉ cất `base`, còn `image` để trống. Đọc qua `Store.load` thì vẫn ra đủ. `local.mark` cho biết bản trong bộ nhớ có đúng là bản trong kho không.
- Gửi xong mà `rev` ở máy chủ chỉ tăng đúng số khoản vừa gửi thì không ai khác ghi gì, app khỏi vẽ lại.
- Máy chủ bỏ dần dấu vết thao tác cũ trong bảng `ops` (`forget_ops`), chỉ khi điện thoại đã thấy kết quả và đã quá 30 ngày.
- Đổi cách `web/app.js` gọi lõi thì tăng `core_api` trong `phone/phone.blood`, để app không dùng nhầm lõi cất từ bản trước.
- Mỗi thao tác có mã riêng, gửi lại nhiều lần vẫn chỉ ghi một lần (bảng `ops`). `base` là số thứ tự thay đổi mà máy đó đã thấy, dùng để biết có đụng nhau thật không.
- Đụng nhau xử lý ở `settled` và `apply_op` (`src/offline.blood`). Khoản không ghi được thành lời nhắn kèm nguyên nội dung.
- App cũ hơn máy chủ nhận lỗi `app_old` rồi tự tải bản mới, nhưng chờ người dùng đóng form đang nhập.
- Trình duyệt thiếu tính năng cần thiết thì gọi thẳng máy chủ và cần có mạng.

## Khi hai máy ghi đụng nhau

| Tình huống | Quy tắc |
|---|---|
| Hai người cùng chi từ một ví | Giữ cả hai, số dư cộng lại từ giao dịch |
| Cùng sửa một khoản | Lần sửa sau thắng, bản cũ còn trong lịch sử |
| Một người xoá, một người sửa | Xoá thắng, khôi phục được từ lịch sử |
| Cùng trả một khoản nợ thành trả dư | Giữ cả hai và báo để người dùng xử lý |
| Cùng điều chỉnh số dư một ví | Giữ cả hai và báo để người dùng xử lý |
| Cùng trả một hoá đơn trong một kỳ | Ghi một lần và báo |
| Một người xoá ví, người kia vừa ghi thêm vào đó | Máy có khoản mới gửi trước: giữ ví và báo. Ví bị xoá trước: khoản đó nằm trong lời nhắn để nhập lại |
| Chuyển tiền giữa hai ví | Hai đầu luôn đi cùng nhau |
| Giao dịch định kỳ, đáo hạn tiết kiệm | Mã cố định theo ngày, không ghi hai lần |

## Cách tính tài sản

- **Ngoại tệ, vàng:** giao dịch cũ giữ giá của ngày giao dịch; tổng tài sản dùng giá mua vào mới nhất; lời lỗ so với giá vốn trung bình. Ngày thiếu giá thì dùng giá gần nhất trước đó. Mua bán không tính là thu hay chi.
- **Tiết kiệm:** lãi = gốc × lãi suất × số ngày ÷ 365. Ví dụ 100 triệu, 6%/năm, 181 ngày được 2.975.342 ₫. Rút sớm thì tính lại theo lãi rút sớm và trừ phần lãi đã nhận dư. Chỉ tiền lãi được tính là thu nhập.

## Nhập bằng giọng nói

- `web/quick-entry.js`: Chrome chuyển giọng nói thành chữ, người dùng duyệt danh sách, rồi từng khoản được lưu qua `api` như khi nhập tay. Tách khoản cần có mạng; lưu thì không.
- `ai/`: dịch vụ Node giữ khoá, gọi Claude (`MODEL`, mặc định `claude-haiku-5-5`), kiểm lại câu trả lời, không ghi vào sổ. Giới hạn 300 lượt mỗi ngày (`DAILY`).
- Gửi ra ngoài: câu nói, tên ví, tên nhóm. Không gửi số dư hay giao dịch cũ. Chrome gửi âm thanh tới Google để nhận giọng nói.
- Ảnh: app thu nhỏ còn 1,6 triệu điểm ảnh, đổi sang JPEG (bỏ luôn vị trí chụp) rồi gửi `/ai/photo`, mỗi ảnh một lượt gọi; không lưu ở đâu. Claude chép tên màn hình, tên hai đầu và trạng thái trước, rồi `clean` trong `extract.mjs` tự quyết định ví, khoản thất bại và chuyển cho người khác, vì để model tự suy ra thì hay nhầm.
- Tailscale Serve phải đưa `/ai` về cổng của `ai`. Thiếu đường này thì nút mic tự ẩn. Cách bật: mục 10 trong GUIDE.md.

## Vòng tròn tài sản

Thứ tự, tên và màu từng loại nằm ở `ASSETS` trong `web/app.js`. `assetGroups()` phải giữ tổng các loại cộng thẻ tín dụng bằng `total()`. Thêm loại tài sản mới (nhà đất, cổ phiếu, coin) thì phải thêm loại tiền ở `unit_of`, `UNITS`, `assetOf` và nguồn giá.

## Giới hạn đã biết

- Blood còn pre-alpha, nên phiên bản được ghim ở 0.0.27.
- Máy chủ tắt thì không đồng bộ và không nhắc được.
- Xoá dữ liệu trang trong Chrome, hoặc mất điện thoại, là mất các khoản chưa gửi.
- Bảng giá PNJ và Vietcombank không phải API công bố chính thức, có thể đổi hoặc bị chặn. Khi đó nhập giá tay.
- Múi giờ cố định là `Asia/Ho_Chi_Minh`, đặt trong `compose.yaml` và `notifier/Dockerfile`.
- Bảng dự toán lưu được cả lịch quý, năm và nhiều kịch bản, nhưng app chỉ hiện bản tên `Khoản lớn từng tháng` (`BIG` trong `web/app.js`). Các bản dự toán khác vẫn nằm trong sổ.
