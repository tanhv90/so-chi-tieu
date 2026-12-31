#!/bin/sh
# Lấy giá MUA VÀO của mọi ngoại tệ Vietcombank niêm yết (chuyển khoản) và vàng (PNJ), 3 giờ một lần, rồi gửi cho app.
# Chỉ tải hai bảng giá công khai; không gửi gì từ sổ ra ngoài. App tự từ chối giá nhảy vô lý.
set -u
VCB=https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx
PNJ='https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=00'

save() { # đơn vị, ngày, giá đồng, nguồn, giá đó là của bao nhiêu đơn vị
  code=$(curl -sS --max-time 20 -o /tmp/response -w '%{http_code}' -H 'Host: localhost' -H 'Content-Type: application/json' \
    -d "$(jq -nc --arg u "$1" --arg d "$2" --argjson p "$3" --arg s "$4" --argjson n "$5" '{unit:$u,date:$d,price:$p,source:$s,per:$n}')" "${APP_URL:-http://app:3000}/api/rates") || return 1
  [ "$code" = 200 ] && { echo "$1 $2 $3"; return 0; }
  echo "app từ chối giá $1: $(cat /tmp/response)" >&2; return 1
}

vcb() {
  xml=$(curl -fsSL --max-time 30 "$VCB") || return 1
  day=$(printf '%s' "$xml" | sed -nE 's#.*<DateTime>([0-9]+)/([0-9]+)/([0-9]{4}) .*#\3 \1 \2#p' | head -n 1)
  [ -n "$day" ] || { echo "Bảng tỷ giá Vietcombank đổi định dạng" >&2; return 1; }
  day=$(printf '%04d-%02d-%02d' $day)
  ok=0
  # Gửi giá của 100 đơn vị để giữ hai số lẻ: 1 won là 18,79 đồng. Thiếu USD hay EUR là bảng đã đổi định dạng.
  all=$(printf '%s' "$xml" | sed -nE 's/.*CurrencyCode="([A-Z]{3})".*Transfer="([0-9,.]+)".*/\1 \2/p' | tr -d ,)
  for u in USD EUR; do printf '%s\n' "$all" | grep -q "^$u " || ok=1; done
  while read -r u p; do
    [ -n "$p" ] || continue
    save "$u" "$day" "$(jq -n "$p * 100 | round")" vcb 100 || ok=1
  done <<EOF
$all
EOF
  return $ok
}

pnj() {
  json=$(curl -fsSL --max-time 30 "$PNJ") || return 1
  day=$(printf '%s' "$json" | jq -er '.updateDate | split(" ")[0] | split("/") | "\(.[2])-\(.[1])-\(.[0])"') || return 1
  ok=0
  # Bảng ghi nghìn đồng mỗi chỉ.
  for x in SJC:SJC N24K:NHAN; do
    p=$(printf '%s' "$json" | jq -er --arg m "${x%:*}" '.data[] | select(.masp==$m) | .giamua | tonumber | . * 1000 | round') \
      && save "${x#*:}" "$day" "$p" pnj 1 || ok=1
  done
  return $ok
}

once() { bad=0; vcb || { echo "Chưa lấy được tỷ giá Vietcombank" >&2; bad=1; }; pnj || { echo "Chưa lấy được giá vàng PNJ" >&2; bad=1; }; return $bad; }

[ "${1:-}" = once ] && { once; exit $?; }
trap 'exit 0' INT TERM
while :; do
  if once; then nap=10800; else nap=1800; fi
  sleep $nap & wait $!
done
