#!/usr/bin/env python3
"""Gom logo ngân hàng thành web/bank-logos.js để chọn làm biểu tượng ví.

Logo là nhãn hiệu của từng ngân hàng, giấy phép MIT của app không bao gồm chúng, nên file sinh ra không nằm trong git.
Thiếu file đó app vẫn chạy, chỉ là không có phần chọn logo.

    npm pack vnlogos@0.15.0 --ignore-scripts && tar xzf vnlogos-0.15.0.tgz
    python3 bank-logos/build.py package/logos
"""
import base64
import json
import pathlib
import re
import sys
import urllib.parse

# mã | tên | từ trong tên ví thì gợi ý logo này (ngoài mã) | tên gọi khác để tìm. Ngân hàng nhiều người dùng đứng trước.
BANKS = """
vcb|Vietcombank|vietcom|ngoại thương
tcb|Techcombank|techcom|kỹ thương
acb|ACB||á châu
bidv|BIDV||đầu tư phát triển
ctg|VietinBank|vietin|công thương
agribank|Agribank|agri vbard|nông nghiệp
mbb|MB Bank|mb mbbank|quân đội
vpb|VPBank|vpbank|thịnh vượng
tpb|TPBank|tpbank|tiên phong
stb|Sacombank|sacom|sài gòn thương tín
vib|VIB||quốc tế
hdb|HDBank|hdbank|
shb|SHB||sài gòn hà nội
msb|MSB|maritime|hàng hải
ocb|OCB||phương đông
seab|SeABank|seabank|đông nam á
eib|Eximbank|exim|xuất nhập khẩu
lpb|LPBank|lpbank lienviet|liên việt lộc phát
momo-wallet|MoMo|momo|
zalopay-wallet|ZaloPay|zalopay zalo|
vtlmoney|Viettel Money|viettel viettelpay|
vnptmoney|VNPT Money|vnpt|
hsbc|HSBC||
citi|Citibank|citi|
shinhan|Shinhan Bank|shinhan|
woori|Woori Bank|woori|
uob|UOB||
sc|Standard Chartered|standard chartered|
pbvn|Public Bank||public
cimb|CIMB||
timo|Timo||
cake|Cake||
ubank|Ubank||
tnex|TNEX||
vikki|Vikki (Đông Á cũ)|dab donga|đông á
abb|ABBank|abbank|an bình
bab|Bac A Bank|bacabank|bắc á
bvb|BVBank (Bản Việt)|bvbank vietcapital|bản việt
klb|KienlongBank|kienlong|kiên long
nab|Nam A Bank|namabank|nam á
ncb|NCB||quốc dân
pgb|PGBank|pgbank|
pvcb|PVcomBank|pvcom|
scb|SCB||
sgb|Saigonbank||sài gòn công thương
vab|VietABank|vietabank|việt á
vbb|Vietbank|vietbank|
bvbh|BaoViet Bank|baoviet|bảo việt
gpb|GPBank|gpbank|
mbv|MBV (OceanBank cũ)|oceanbank ocean|
vcbneo|VCBNeo (CB cũ)|cbbank|
coopbank|Co-opBank|coop|hợp tác xã
vbsp|NH Chính sách xã hội||chính sách
vrb|VRB (Việt Nga)||việt nga
ivb|Indovina Bank|indovina|
hlb|Hong Leong Bank|hongleong|hong leong
dbs|DBS||
kbank|KBank|kasikorn|
kookmin-hcm|KB Kookmin|kookmin|
kebhana-hcm|KEB Hana|hana|
ibk-hcm|IBK||
nonghyup|NongHyup||
bnp-hcm|BNP Paribas|bnp|
icbc|ICBC||
bochk|Bank of China (HK)||
cathay|Cathay United|cathay|
esun|E.SUN Bank|esun|
sinopac|Bank SinoPac|sinopac|
bidc|BIDC||
@payoneer|Payoneer||
@vndirect|VNDIRECT||
@vnpay|VNPAY||
"""

ACTIVE = re.compile(r"<script|<foreignObject|<!ENTITY|<image|\son\w+=|(?:href|src)=[\"'](?!#)|url\([\"']?(?!#)|@import", re.I)


def data_uri(path):
    if path.suffix == ".svg":
        text = path.read_text("utf-8")
        if ACTIVE.search(text):
            sys.exit(f"{path}: có mã hoặc liên kết ra ngoài, không dùng")
        return "data:image/svg+xml," + urllib.parse.quote(text, safe=" =:/;,.()-+*!~'")
    return "data:image/png;base64," + base64.b64encode(path.read_bytes()).decode()


def main():
    logos = pathlib.Path(sys.argv[1])
    rows = []
    for line in BANKS.strip().splitlines():
        code, name, words, other = line.split("|")
        path = logos / "brands" / f"{code[1:]}.png" if code[0] == "@" else logos / "banks" / f"{code}-round.svg"
        short = re.sub(r"-(wallet|hcm)$", "", code.lstrip("@"))
        rows.append([short, name, words, other, data_uri(path)])
    out = pathlib.Path(__file__).resolve().parent.parent / "web" / "bank-logos.js"
    out.write_text("const BANK_LOGOS = " + json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + "\n", "utf-8")
    print(f"{len(rows)} logo, {out.stat().st_size // 1024} KB: {out}")


main()
