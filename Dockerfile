FROM debian:trixie-slim AS blood
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl git clang lld && rm -rf /var/lib/apt/lists/*
# Trình cài đặt chính thức, tự kiểm tra SHA-256. Ghim phiên bản vì Blood còn thay đổi nhiều.
RUN curl -fsSL https://blood-lang.org/install.sh -o /tmp/install.sh && sh /tmp/install.sh --version 0.0.27
ENV PATH=/root/.blood/bin:$PATH
WORKDIR /app
COPY package.lock ./
COPY src src

FROM blood AS build
COPY package.blood ./
RUN blood test && blood build -o /so-chi-tieu

# Lõi chạy trong điện thoại khi mất mạng: cùng mã nguồn, biên dịch sang WebAssembly.
FROM blood AS phone
COPY phone/package.blood ./
COPY phone/phone.blood src/
RUN blood build ledger.core_run -o /core.wasm --emit cdylib --target wasm32-unknown-unknown --opt s && gzip -9n /core.wasm

FROM debian:trixie-slim AS web
COPY web /web
COPY --from=phone /core.wasm.gz /web/
COPY src/currencies.blood /tmp/
# Giao diện dùng chung danh sách ngoại tệ với lõi.
RUN { echo 'const CURRENCIES = `'; grep -E '^[A-Z]{3}\|' /tmp/currencies.blood; echo '`'; } > /web/currencies.js && grep -q '^USD|' /web/currencies.js
# Logo ngân hàng không nằm trong git (xem bank-logos/build.py); thiếu thì app ẩn phần chọn logo.
RUN [ -s /web/bank-logos.js ] || echo 'const BANK_LOGOS = []' > /web/bank-logos.js
# Mã bản tính từ nội dung, để điện thoại chỉ tải lại khi app thật sự đổi.
RUN sed -i "s/__VERSION__/$(cat /web/* | sha256sum | cut -c1-12)/" /web/sw.js

FROM debian:trixie-slim
COPY --from=build /so-chi-tieu /usr/local/bin/so-chi-tieu
COPY --from=web /web /web
RUN mkdir /data /backup && chown 1000:1000 /data /backup
USER 1000
WORKDIR /data
ENV DB_PATH=/data/so-chi-tieu.db WEB_DIR=/web LISTEN_ALL=1 BACKUP_STATUS=/backup/status
EXPOSE 3000
CMD ["so-chi-tieu"]
