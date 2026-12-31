# Sổ chi tiêu

Sổ chi tiêu chung cho gia đình, tự chạy trên máy của bạn. Mỗi người ghi trên điện thoại của mình, mất mạng vẫn ghi được, có mạng thì tự đồng bộ.

*A self-hosted, offline-first expense tracker for families. The app and its documentation are in Vietnamese.*

<table>
<tr>
<td align="center"><img src="screenshots/overview.png" width="200" alt="Màn Tổng quan"><br>Tổng quan</td>
<td align="center"><img src="screenshots/assets.png" width="200" alt="Màn Tài sản"><br>Tài sản</td>
<td align="center"><img src="screenshots/voice-entry.png" width="200" alt="Màn Nói để ghi"><br>Nói để ghi</td>
</tr>
<tr>
<td align="center"><img src="screenshots/reports.png" width="200" alt="Màn Báo cáo"><br>Báo cáo</td>
<td align="center"><img src="screenshots/budgets.png" width="200" alt="Màn Ngân sách"><br>Ngân sách</td>
<td align="center"><img src="screenshots/yearly-plan.png" width="200" alt="Màn Dự toán năm"><br>Dự toán năm</td>
</tr>
</table>

<sub>Ảnh chụp bằng dữ liệu mẫu.</sub>

## Có gì

- Thu, chi, chuyển tiền, thẻ tín dụng, ngân sách, hoá đơn lặp lại, sổ nợ, dự toán năm, báo cáo.
- Tiền mặt, ngân hàng, sổ tiết kiệm, ngoại tệ và vàng trong một chỗ, tự lấy giá.
- Nhắc trên điện thoại khi có khoản tới hạn hoặc ngân sách sắp hết.
- Tuỳ chọn: nhập bằng giọng nói hoặc ảnh hoá đơn (cần khoá Claude API, có tính phí), sao lưu mã hoá lên Cloudflare R2.

Dữ liệu là một file SQLite trên máy của bạn. App dành cho điện thoại Android dùng Chrome, chưa thử trên iPhone.

## Chạy thử

Cần Docker có Docker Compose. Mới thử trên Linux x86-64.

```bash
git clone https://github.com/tanhv90/so-chi-tieu.git
cd so-chi-tieu
cp -n .env.example .env
mkdir -p .env.d
docker compose up -d --build
```

Lần đầu mất vài phút. Xong thì mở http://localhost:3000, tạo ví đầu tiên hoặc bấm **Xem thử với dữ liệu mẫu**.

Dùng từ điện thoại qua Tailscale: xem [GUIDE.md](GUIDE.md#1-điện-thoại).

> **Giữ cổng ở `127.0.0.1`.** App tin tên người dùng do Tailscale gắn vào, nên mở cổng ra mạng thì ai cũng vào được sổ.

## Cấu trúc thư mục

```
src/          Máy chủ và nghiệp vụ, viết bằng Blood: ví, giao dịch, báo cáo, đồng bộ
phone/        Biên dịch src/ sang WebAssembly để app chạy khi mất mạng
bank-logos/   Tạo bộ logo ngân hàng (logo không kèm trong repo)
web/          Giao diện: HTML, CSS, JavaScript thuần
ai/           Tách câu nói và ảnh thành từng khoản bằng Claude (Node)
notifier/     Gửi thông báo tới điện thoại (Node)
prices/       Lấy tỷ giá và giá vàng (shell)
backup/       Sao lưu và khôi phục bằng restic (shell)
compose.yaml  Các dịch vụ trên, chạy cùng nhau
```

Nên đọc trước: `src/actions.blood` (danh sách API), `src/schema.blood` (bảng dữ liệu), `web/app.js` (các màn hình).

## Tài liệu

- [GUIDE.md](GUIDE.md): dùng từ điện thoại, thêm người, cấu hình, sao lưu, bảo mật, cập nhật, gỡ.
- [DEVELOPMENT.md](DEVELOPMENT.md): chạy test, cách đồng bộ hoạt động, các quy tắc cần giữ khi sửa code.

## Giấy phép

[MIT](LICENSE). Icon của [Lucide](https://lucide.dev), giấy phép ISC, xem [LICENSES/lucide.txt](LICENSES/lucide.txt). Logo ngân hàng là nhãn hiệu của từng ngân hàng, không kèm theo mã nguồn; muốn có thì tự tạo theo [bank-logos/build.py](bank-logos/build.py).
