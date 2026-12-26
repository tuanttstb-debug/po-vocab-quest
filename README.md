# PO Banking Vocab Quest

Game luyện từ vựng tiếng Anh chuyên ngành ngân hàng cho Product Owner — 8 chặng × 30 từ/cụm, nhiệm vụ ngày 5–7 phút, thưởng/phạt kiểu RPG (XP · HP · chuỗi · khiên), boss cuối chặng, phát âm bằng giọng đọc của trình duyệt.

| Phần | Ở đâu |
|---|---|
| Web (GitHub Pages) | `docs/` — `index.html` · `styles.css` · `app.js` · `config.js` (địa chỉ API) |
| Lõi game dùng chung web + CLI | `docs/engine.js` |
| Nội dung buổi học (v2.5) | `docs/lessons.js` — thêm buổi = nối 1 phần tử, cách viết ở đầu file |
| API (Google Apps Script, DB = Google Sheet: Deck · Stages · Player · Progress · Log · History) | `gas/` |
| CLI / Claude Code | `cli.mjs` — cấu hình `.pvq-secret.json` (không commit) |
| Luật chơi | `RULES.md` · kho hạt giống `seed/` · hệ thiết kế `design-system/po-vocab-quest/MASTER.md` |

## Kiểm thử
```bash
node test/core.mjs          # lõi game
node test/gas.mjs           # API trên Sheet giả lập
node test/lessons.mjs       # nội dung buổi học + vòng nộp bài
node test/serve.mjs                       # web + API giả lập ở http://localhost:8787 (mã test-token-123456)
node test/serve.mjs --port 8788 --preset boss
node test/serve.mjs --port 8789 --preset mid --ai fail
node test/serve.mjs --port 8790 --preset backlog    # v2.2: tồn 52 thẻ, Ôn thêm, chuyên đề
node test/serve.mjs --port 8791 --preset topicboss  # v2.3: boss chuyên đề
python -I -X utf8 test/browser.py         # Playwright + Chrome: 375/768/1366, sáng/tối, nhiệm vụ, boss, tồn thẻ (khởi động lại server trước mỗi lần chạy)
```

Buổi học: `node test/serve.mjs --port 8792` → `python -I -X utf8 test/browser-lesson.py`.

## Thêm thẻ vào kho đang chạy
Thêm dòng vào `seed/deck.tsv` (id mới) → `node test/core.mjs` → `node cli.mjs seed-add`: chỉ thêm id chưa có, giữ nguyên Deck/phần thưởng/tiến độ trên Sheet, sao lưu Deck cũ vào `.backup/` (gitignore).
`stage = 0` = **chuyên đề** (luôn mở, 2 thẻ mới/ngày, boss riêng "Model Defense" — RULES §5b, CLI `boss --topic`) — hiện là "Mô hình rủi ro & Cảnh báo sớm": **N-01…N-29 nhập môn** (tín dụng & nợ xấu · thống kê nền · học máy nền · vận hành cảnh báo) rồi T-01…T-50. Thứ tự dòng = thứ tự ra thẻ mới → thêm khối lên trước dùng `seed-add --before <id>`.

## Cài lần đầu
1. `clasp create --type sheets --rootDir gas` → `clasp push` → `clasp deploy` → dán link `/exec` vào `docs/config.js`.
2. Mở Apps Script, chạy hàm `setup` 1 lần để cấp quyền.
3. Ghi `.pvq-secret.json` `{ "api": "…/exec", "token": "<≥ 12 ký tự>" }` → `node cli.mjs init` → `node cli.mjs seed`.
4. Bật GitHub Pages (nhánh `main`, thư mục `/docs`).
