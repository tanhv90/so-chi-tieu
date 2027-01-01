# Hướng dẫn sử dụng

Cài đặt lần đầu: làm theo [README.md](README.md) trước. Chạy các lệnh `docker compose` trong thư mục chứa file này, trên máy chủ (máy đang chạy sổ).

## 1. Điện thoại

**Trên máy chủ** (làm một lần, máy đã cài [Tailscale](https://tailscale.com)):

1. Mở `.env`, sửa `MEMBERS` thành email đăng nhập Tailscale và tên của từng người:

   ```
   MEMBERS=an@example.com=An, binh@example.com=Bình
   ```
2. Nạp lại rồi đưa sổ vào mạng Tailscale:

   ```bash
   docker compose up -d
   ```

   ```bash
   tailscale serve --bg 3000
   ```

   Đã đổi `APP_PORT` thì thay 3000 bằng cổng đó. Nếu Tailscale hỏi bật HTTPS thì mở đường dẫn nó đưa ra và đồng ý. Trên Linux có thể phải thêm `sudo`.
3. Lấy địa chỉ sổ, dạng `https://ten-may.ten-mang.ts.net`:

   ```bash
   tailscale serve status
   ```

**Trên điện thoại:**

1. Cài **Tailscale** từ Google Play, đăng nhập bằng email đã khai trong `MEMBERS`. Android không cho bật cùng lúc với VPN khác.
2. Mở địa chỉ đó bằng Chrome, bấm ⋮ → **Thêm vào màn hình chính**.
3. Mở app từ màn hình chính, vào Tài khoản → Cài đặt. Khi dòng **Đồng bộ** ghi "Đã gửi hết, lúc…" là máy đã giữ sẵn sổ.
4. Cũng ở đó, bật **Thông báo nhắc hẹn**, cho phép thông báo, bấm **Gửi thử một thông báo** rồi đóng app. Thông báo tới trong khoảng một phút.

## 2. Thêm người dùng

1. Vào [trang Users của Tailscale](https://login.tailscale.com/admin/users) → **Invite external users**, nhập email, chọn vai trò Member. Người đó đã có trong danh sách thì bỏ qua bước này.
2. Trên điện thoại của người đó: cài Tailscale, đăng nhập bằng email vừa mời, rồi làm phần **Trên điện thoại** ở mục 1.
3. Mở `.env`, thêm vào cuối dòng `MEMBERS`: `, email=Tên`
4. Nạp lại:

   ```bash
   docker compose up -d
   ```

Nếu app báo "Tài khoản … chưa được thêm vào sổ", chép đúng email trong câu đó vào `MEMBERS`.

Mọi người trong sổ xem và sửa được tất cả, không có ví riêng tư. Người được mời vào Tailscale có thể thấy cả các máy khác của bạn, tuỳ luật truy cập (Access controls) bạn đặt.

## 3. Sao lưu lên Cloudflare R2

1. Trong Cloudflare, mở **R2 object storage**, tạo một bucket riêng cho sổ, để private.
2. Trang Overview → **Account Details** → **API Tokens** → **Manage** → **Create Account API token**. Chọn quyền **Object Read & Write**, giới hạn vào đúng bucket vừa tạo.
3. Chép Access Key ID và Secret Access Key ngay, vì Secret chỉ hiện một lần. Địa chỉ S3 có dạng `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`, phần đầu là Account ID.
4. Mở `.env`, điền 4 dòng `R2_…`, đặt `BACKUP_PASSWORD` thật dài (chạy `openssl rand -hex 24` để tạo), rồi bỏ dấu `#` trước `COMPOSE_PROFILES=backup`. **Cất mật khẩu này thêm ở nơi khác**: mất nó là không mở lại được bản sao lưu.
5. Bật và thử ngay một bản:

   ```bash
   docker compose up -d
   ```

   ```bash
   docker compose run --rm backup now
   ```

Từ đó mỗi ngày có một bản sau 2 giờ sáng; máy tắt lúc đó thì làm bù khi bật lại. Giữ 30 bản ngày và 12 bản tháng. Mỗi lần đều tải lại để kiểm tra bản sao lưu không hỏng. Quá 2 ngày không sao lưu được, app hiện cảnh báo ở Tổng quan.

## 4. Khôi phục

Xem các bản đang có:

```bash
docker compose run --rm backup list
```

Khôi phục bản mới nhất (thêm mã ở cuối lệnh thứ hai nếu muốn bản khác):

```bash
docker compose stop app
```

```bash
docker compose run --rm -v so-chi-tieu_data:/data backup restore
```

```bash
docker compose start app
```

Sổ đang dùng được cất vào thư mục `before-restore-…` trong volume, không bị xoá.

**Máy cũ hỏng, chuyển sang máy mới:** cần 4 giá trị `R2_…` và `BACKUP_PASSWORD` cũ. Cài lại theo mục 1, điền `.env` như cũ nhưng để nguyên dấu `#` trước `COMPOSE_PROFILES`, chạy `docker compose up -d` một lần để tạo sổ trống, rồi làm ba lệnh khôi phục ở trên. Đúng sổ rồi mới bỏ dấu `#` để bật sao lưu lại. Bản sao lưu chỉ có sổ; khoá Claude và `.env` phải đặt lại, điện thoại phải bật lại thông báo.

## 5. Ngoại tệ, vàng, sổ tiết kiệm

- **Xem chung một chỗ:** bấm **Tổng tài sản, xem chi tiết** ở Tổng quan. Vòng tròn chia theo tỷ lệ bốn loại: tiền mặt và ví, sổ tiết kiệm, ngoại tệ, vàng. Bấm một loại để xem các ví bên trong. Thẻ tín dụng nằm ngoài vòng tròn nhưng vẫn được trừ vào tổng.
- **Logo ngân hàng:** sửa ví → **Chọn logo ngân hàng, ví điện tử**. Logo không kèm trong repo, nên phần này chỉ hiện sau khi chạy hai lệnh ở đầu `bank-logos/build.py` rồi `docker compose up -d --build app`.
- **Ngoại tệ, vàng:** Tài khoản → Ví của tôi → tạo ví, chọn Loại tiền. Đang có sẵn thì nhập số lượng và tổng tiền đã mua. Mua bán về sau dùng **Chuyển tiền** giữa ví đồng và ví đó.
- **Sổ tiết kiệm:** ở tab Sổ giao dịch, chọn ví ngân hàng rồi bấm ba chấm → **Mở sổ tiết kiệm**; ví đã có sổ thì có sẵn nút **Mở sổ mới**. Số dư ví phải gồm cả khoản đang gửi; app tách riêng phần dùng được. Ví có sổ tiết kiệm thì số lớn ở Tổng quan và trong ví là tiền dùng được, bên dưới là số đang gửi và lần tới hạn gần nhất. Nhập nhầm thì mở sổ, bấm bút chì để sửa; ngày gửi và kỳ hạn sửa được khi sổ chưa nhận lãi.
- **Giá:** app tự lấy giá mua vào: ngoại tệ từ Vietcombank (20 loại, như USD, EUR, JPY, CNY, KRW, THB), vàng từ PNJ. Loại tiền khác, như TWD hay LAK, thì tạo ví rồi bấm vào ví để nhập giá tay; chưa có giá thì ví chưa được cộng vào tổng. Đồng tiền nhỏ có giá tính cho 100 hoặc 1000 đơn vị, ví dụ 100 JPY. Tiệm bạn bán giá khác thì sửa ở Tài khoản → Tỷ giá và giá vàng; giá nhập tay không bị ghi đè.

Xem lần lấy giá gần nhất:

```bash
docker compose logs --tail 8 prices
```

## 6. Khi mất mạng

- Cứ dùng như thường. Dải ở cuối màn hình cho biết còn bao nhiêu khoản chờ gửi; có mạng và Tailscale đang bật thì app tự gửi.
- Muốn chắc trước khi đổi hay xoá máy: mở Cài đặt → Đồng bộ, xem đã hết khoản chờ chưa. Xoá dữ liệu trang trong Chrome sẽ mất các khoản chưa gửi.
- Hai máy ghi đụng nhau thì app để lời nhắn ở Tổng quan. Bản cũ và khoản đã xoá lấy lại được ở Tài khoản → Lịch sử thay đổi.
- Xoá toàn bộ dữ liệu (cần khoá, xem mục cuối), xuất CSV và bật nhắc cần có mạng.

## 7. Nhắc hẹn

App nhắc nợ tới hẹn, hoá đơn, thẻ tín dụng, sổ tiết kiệm đáo hạn và ngân sách sắp hết, từ 8 giờ tới 21 giờ, khi máy chủ đang bật. Nội dung được mã hoá trước khi đi qua dịch vụ thông báo của Google. Xem bộ gửi có chạy không:

```bash
docker compose logs --tail 8 notifier
```

- **Ngân sách:** báo một lần khi đã dùng từ 80%, một lần nữa khi hết hoặc vượt mức. Đổi số tiền của ngân sách thì tính lại từ đầu.
- **Thẻ tín dụng:** báo trước hạn 3 ngày và đúng ngày. Điền **Ngày phải trả** khi thêm hay sửa thẻ, bỏ trống là không nhắc. App không biết ngày sao kê, nên coi khoản quẹt trong 15 ngày trước hạn là của kỳ sau. Ghi khoản trả thẻ bằng **Chuyển tiền** vào thẻ; trả đủ nợ của kỳ thì app thôi nhắc.

**Khoản lặp lại hằng tháng (YouTube, internet):** lúc thêm khoản chi, bật **Lặp lại hằng tháng**. Tới ngày đó các tháng sau, khoản này hiện ở Tổng quan để chọn Lưu vào sổ, Bỏ qua kỳ này hoặc Để sau. Chưa chọn thì app không ghi gì. Sửa hay xoá lịch ở Tài khoản → Hoá đơn.

**Ví mặc định:** Tài khoản → Cài đặt → **Ví mặc định**. Ví này tự điền khi thêm giao dịch và khi nói mà không nhắc tên ví; mỗi máy chọn riêng, không đồng bộ. Đang lọc một ví ở tab Sổ thì app điền ví đó.

## 8. Dự toán năm và sổ nợ

- **Dự toán năm:** Tài khoản → Dự toán năm. Mỗi tháng là một ô, bấm **Thêm** để ghi khoản lớn của tháng đó (lương, thưởng, đóng bảo hiểm…). Chọn **Một lần**, hoặc **Lặp lại hằng tháng** trong số tháng tự chọn. Bấm vào một khoản lặp lại để sửa riêng tháng đó hay sửa cả đợt. Dự toán không đổi sổ thật.
- **Sổ nợ:** Tài khoản → Sổ nợ → dấu +. Nút **Danh bạ** chỉ có trên Chrome Android; máy tính thì gõ tay. Cùng số điện thoại được gộp thành một người. Khoản thường cũng có nút này: Thêm giao dịch → Thêm chi tiết → **Với ai**, app chỉ lấy tên.

## 9. Xem sổ, tính tiền, xem báo cáo

- Ở tab Sổ giao dịch, vuốt sang trái để xem kỳ sau, sang phải để xem kỳ trước, theo đúng tuần, tháng, quý hay năm đang chọn.
- Bấm vào ô số tiền thì bàn phím của app hiện ra, có sẵn **+ − × ÷**. Nhân chia tính trước, cộng trừ sau. Không cần bấm **=**: bấm Lưu là app lấy luôn kết quả.
- Tổng quan → **Xem báo cáo**: thanh màu là kỳ đang xem, vạch đứng là trung bình 3 kỳ trước (theo năm thì so với năm trước). Kỳ chưa hết thì chỉ so với cùng số ngày đầu của các kỳ trước.
- Bấm vào một nhóm để xem nhóm đó qua các tháng; bấm vào một tháng để xem tiền tháng đó đi vào đâu.

## 10. Nhập bằng giọng nói hoặc từ ảnh

Phần này cần khoá Claude API và tính tiền theo số lần dùng. Không bật thì nút mic và nút máy ảnh không hiện, mọi thứ khác vẫn chạy.

1. Tạo khoá ở [Claude Console](https://platform.claude.com/settings/keys), nên đặt hạn mức chi thấp.
2. Trên máy chủ, dán khoá vào file dưới đây rồi lưu. Không cần khởi động lại gì.

   ```bash
   nano .env.d/claude.key
   ```
3. Mở đường cho điện thoại gọi tới phần này:

   ```bash
   tailscale serve --bg --set-path=/ai http://127.0.0.1:3001/ai
   ```

   Đã đổi `AI_PORT` thì thay 3001 bằng cổng đó.
4. Mở lại app trên điện thoại, bấm nút mic ở Tổng quan, cho phép dùng micro, rồi nói liền nhiều khoản: "ăn sáng 20 nghìn, cà phê 30 nghìn, rút ngân hàng 1 triệu ra tiền mặt". Nói xong, bấm vào chữ để sửa nếu cần, rồi bấm **Tách thành từng khoản**. Chưa bấm thì chưa gửi gì tới Claude.
5. App hiện danh sách khoản gợi ý. Bấm vào khoản nào sai để sửa. Với từng khoản, bấm **Đồng ý** để ghi hoặc **Bỏ**; hoặc dùng **Đồng ý hết** và **Bỏ hết** ở cuối màn hình. Chưa đồng ý thì chưa có gì được ghi.

Trả nợ và thu nợ vẫn phải nhập trong Sổ nợ. **Từ ảnh:** bấm nút máy ảnh phía trên nút mic, rồi **Chụp ảnh** hoặc **Chọn ảnh** (tối đa 5 ảnh một lần). Dùng được hoá đơn, biên lai, ảnh chụp màn hình chuyển khoản hoặc lịch sử giao dịch. Kết quả hiện trong cùng danh sách để bạn đồng ý hay bỏ; bấm vào ảnh nhỏ để phóng to mà đối chiếu.

- Một hoá đơn thành một khoản theo số tiền phải trả, không tách từng món.
- Khoản có cùng ngày, cùng số tiền với khoản đã có thì app nhắc có thể trùng. App chỉ nhắc, không tự bỏ.
- Ảnh được thu nhỏ rồi gửi tới Claude để đọc; sổ không lưu ảnh. Ảnh có số tài khoản hay thông tin bạn không muốn gửi thì cắt bớt trước.

App dừng ở 300 lượt mỗi ngày, tính cả câu nói và ảnh, để một lỗi lặp không đốt hết tiền trong tài khoản.

Báo chưa có khoá dù đã dán: phần này chạy bằng người dùng số 1000, nên file khoá phải cho người dùng đó đọc được. Xem số của bạn bằng `id -u`.

## 11. Cấu hình

Các biến trong `.env`:

| Biến | Bắt buộc | Ý nghĩa |
|---|---|---|
| `MEMBERS` | Khi dùng từ điện thoại | Ai được vào sổ: `email=Tên`, cách nhau bằng dấu phẩy |
| `APP_PORT` | Không | Cổng của app, mặc định 3000 |
| `AI_PORT` | Không | Cổng của phần tách câu nói, mặc định 3001 |
| `WIPE_KEY` | Khi xoá sổ hoặc quên mã khoá app | Khoá từ 8 ký tự trở lên |
| `COMPOSE_PROFILES` | Khi sao lưu | Đặt `backup` để bật sao lưu |
| `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Khi sao lưu | Nơi chứa bản sao lưu trên Cloudflare R2 |
| `BACKUP_PASSWORD` | Khi sao lưu | Mật khẩu mã hoá bản sao lưu |

Khoá Claude không nằm trong `.env` mà ở file riêng `.env.d/claude.key`. Git bỏ qua cả hai.

Không mở được app thì xem lỗi:

```bash
docker compose logs --tail 30 app
```

## 12. Dữ liệu và bảo mật

- Sổ nằm trong volume Docker `so-chi-tieu_data`, còn nguyên khi tắt hay build lại. **`docker compose down -v` xoá luôn dữ liệu.**
- **Luôn giữ cổng ở `127.0.0.1` như trong `compose.yaml`.** App tin tên người dùng do Tailscale gắn vào, nên mở cổng ra mạng, hoặc đặt sau một proxy khác, thì ai cũng tự khai tên được. Vì vậy cũng đừng dùng `tailscale funnel`.
- Ai dùng được máy chủ thì mở được sổ qua `localhost` mà không cần đăng nhập.
- **Khoá app:** Tài khoản → Cài đặt → Khoá app, đặt mã 4 số và bật thêm vân tay nếu máy có. Mỗi máy đặt riêng. Khoá chỉ che màn hình khi người khác cầm máy; ai mở địa chỉ sổ bằng trình duyệt khác trên cùng máy thì vẫn xem được, nên hãy giữ cả khoá màn hình của máy. Quên mã thì bấm **Quên mã?** rồi nhập `WIPE_KEY` (cách đặt ở mục cuối); cần có mạng, sổ không mất gì.
- File sổ và bản sổ trên điện thoại không được mã hoá riêng. Bản sao lưu lên R2 thì có.
- Những gì gửi ra ngoài: tải bảng giá công khai của Vietcombank và PNJ; thông báo nhắc hẹn đi qua dịch vụ của trình duyệt, đã mã hoá; nếu bật giọng nói thì âm thanh đi qua Google, còn câu nói, tên ví và tên nhóm đi tới Claude; ảnh bạn chọn để nhập cũng đi tới Claude.

## 13. Cập nhật

```bash
git pull
```

```bash
docker compose up -d --build
```

App tự chụp lại sổ trước khi đổi cấu trúc dữ liệu. Nên tải thêm một bản ở Tài khoản → Cài đặt → **Tải cả sổ về máy**.

## 14. Tắt và gỡ

Tắt đường vào từ điện thoại:

```bash
tailscale serve --https=443 off
```

Nếu đã mở thêm đường `/ai` cho giọng nói, lệnh này có thể hỏi có xoá cả hai không; đồng ý là tắt hết. Đừng dùng `tailscale serve reset` nếu máy còn chia sẻ ứng dụng khác, vì nó xoá hết.

Dừng app, vẫn giữ sổ:

```bash
docker compose down
```

Xoá dữ liệu mẫu hoặc làm lại từ đầu:

1. Mở `.env`, đặt `WIPE_KEY` thành một khoá từ 8 ký tự trở lên. Khoá có dấu `$` hoặc `#` thì đặt trong dấu nháy đơn. Để trống thì không ai xoá được.
2. Nạp lại:

   ```bash
   docker compose up -d app
   ```
3. Trong app: Tài khoản → Cài đặt → **Xoá toàn bộ dữ liệu**, nhập khoá đó.
