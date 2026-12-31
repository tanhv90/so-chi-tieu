#!/bin/sh
# Sao lưu sổ lên kho restic (Cloudflare R2). restic mã hoá trên máy này trước khi gửi đi.
#   schedule         chạy mãi, mỗi ngày một bản sau 2 giờ sáng; máy tắt lúc đó thì làm bù khi bật
#   now              sao lưu một bản ngay bây giờ
#   list             liệt kê các bản đang có
#   restore [mã]   lấy một bản (mặc định bản mới nhất) thay cho sổ hiện tại; app phải đang tắt
set -eu
umask 077

need() { eval "v=\${$1:-}"; [ -n "$v" ] || { echo "Thiếu $1 trong file .env" >&2; exit 2; }; }
need BACKUP_PASSWORD
if [ -z "${BACKUP_REPO:-}" ]; then
  need R2_ACCOUNT_ID; need R2_BUCKET; need R2_ACCESS_KEY_ID; need R2_SECRET_ACCESS_KEY
  BACKUP_REPO="s3:https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com/$R2_BUCKET"
fi
export RESTIC_REPOSITORY="$BACKUP_REPO" RESTIC_PASSWORD="$BACKUP_PASSWORD"
export AWS_ACCESS_KEY_ID="${R2_ACCESS_KEY_ID:-}" AWS_SECRET_ACCESS_KEY="${R2_SECRET_ACCESS_KEY:-}"
export AWS_DEFAULT_REGION=auto RESTIC_CACHE_DIR=/tmp/restic-cache

STATUS=/status/status
FILE=so-chi-tieu.db
work=/tmp/backup; mkdir -p "$work"

last_ok() { [ -s "$STATUS" ] && head -n 1 "$STATUS" || echo 0; }
# Ghi qua file tạm rồi đổi tên, để app không đọc phải nửa chừng.
report() { (umask 022; printf '%s\n%s\n' "$1" "$2" > "$STATUS.tmp"); mv "$STATUS.tmp" "$STATUS"; }

# File phải là SQLite lành lặn và có đủ bảng, nếu không thì thà báo lỗi còn hơn lưu bản hỏng.
check_db() {
  [ "$(sqlite3 "$1" 'PRAGMA integrity_check;' 2>&1)" = ok ] || { echo "File sổ bị hỏng" >&2; return 1; }
  sqlite3 "$1" 'SELECT count(*) FROM transactions;' > /dev/null || { echo "File không phải sổ chi tiêu" >&2; return 1; }
}

# Kho chưa có thì tạo. Mã 10 nghĩa là "không có kho"; mọi lỗi khác (sai khoá, mất mạng) phải báo ra.
open_repo() {
  # restic tự thử lại im lặng tới 15 phút khi mất mạng hoặc sai khoá; ở bước đầu thì báo sớm hơn.
  code=0; timeout 60 restic cat config > /dev/null || code=$?
  [ "$code" = 0 ] && return 0
  [ "$code" = 124 ] && { echo "Không vào được kho sao lưu sau 1 phút: kiểm tra mạng và các khoá R2 trong .env" >&2; return 1; }
  [ "$code" = 10 ] || return "$code"
  restic init
}

backup() {
  rm -f "$work/$FILE"
  curl -fsS --max-time 120 -H 'Host: localhost' -o "$work/$FILE" "${APP_URL:-http://app:3000}/api/snapshot" || return 1
  check_db "$work/$FILE" || return 1
  open_repo || return 1
  restic unlock > /dev/null || return 1   # chỉ gỡ khoá cũ của lần chạy bị ngắt giữa chừng
  (cd "$work" && restic backup --quiet --host so-chi-tieu "$FILE") || return 1
  restic forget --quiet --host so-chi-tieu --group-by host --keep-daily 30 --keep-monthly 12 --prune || return 1
  # Tải lại và kiểm tra cả nội dung, không chỉ mục lục: sổ nhỏ, và R2 không tính tiền tải về.
  restic check --quiet --read-data || return 1
  rm -f "$work/$FILE"
}

run() {
  if backup > "$work/log" 2>&1; then
    cat "$work/log"; report "$(date +%s)" ""; echo "$(date '+%F %T') đã sao lưu"
  else
    cat "$work/log" >&2
    report "$(last_ok)" "$( { grep '^Fatal' "$work/log" || grep -v '^ *$' "$work/log"; } | tail -n 1 | cut -c1-200)"; echo "$(date '+%F %T') sao lưu lỗi" >&2; return 1
  fi
}

case "${1:-schedule}" in
  schedule)
    trap 'exit 0' INT TERM
    [ -s "$STATUS" ] || report 0 ""
    while :; do
      # "Ngày sao lưu" đổi lúc 2 giờ sáng.
      if [ "$(date -d "@$(( $(last_ok) - 7200 ))" +%F)" != "$(date -d '2 hours ago' +%F)" ]; then
        run || { sleep 600 & wait $!; continue; }
      fi
      sleep 60 & wait $!
    done ;;
  now) run ;;
  list) restic snapshots --host so-chi-tieu ;;
  restore)
    [ -d /data ] || { echo "Chưa gắn thư mục dữ liệu; xem mục 4 trong GUIDE.md" >&2; exit 2; }
    if curl -s --max-time 3 -o /dev/null "${APP_URL:-http://app:3000}/"; then echo "Hãy tắt app trước: docker compose stop app" >&2; exit 2; fi
    out="$work/restore"; rm -rf "$out"
    restic restore "${2:-latest}" --host so-chi-tieu --target "$out"
    check_db "$out/$FILE"
    # Cất sổ hiện tại (kèm file -wal, -shm) chứ không xoá, để còn quay lại được.
    keep="/data/before-restore-$(date +%Y%m%d-%H%M%S)"; mkdir "$keep"
    for f in "/data/$FILE" "/data/$FILE"-*; do if [ -e "$f" ]; then mv "$f" "$keep/"; fi; done
    cp "$out/$FILE" "/data/$FILE.tmp"; mv "/data/$FILE.tmp" "/data/$FILE"
    echo "Đã khôi phục $(sqlite3 "/data/$FILE" 'SELECT count(*) FROM transactions;') giao dịch. Sổ cũ cất ở $keep" ;;
  *) echo "Lệnh: schedule | now | list | restore [mã]" >&2; exit 2 ;;
esac
