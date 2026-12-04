# PO Banking Vocab Quest

Game luyện từ vựng tiếng Anh chuyên ngành ngân hàng cho Product Owner — 8 chặng × 30 từ/cụm, nhiệm vụ ngày 5–7 phút, thưởng/phạt kiểu RPG (XP · HP · chuỗi · khiên), boss cuối chặng, phát âm bằng giọng đọc của trình duyệt.

| Phần | Ở đâu |
|---|---|
| Web (GitHub Pages) | `docs/` — `index.html` · `styles.css` · `app.js` · `config.js` (địa chỉ API) |
| Lõi game dùng chung web + CLI | `docs/engine.js` |
| API (Google Apps Script, DB = Google Sheet: Deck · Stages · Player · Progress · Log · History) | `gas/` |
| CLI / Claude Code | `cli.mjs` — cấu hình `.pvq-secret.json` (không commit) |
| Luật chơi | `RULES.md` · kho hạt giống `seed/` · hệ thiết kế `design-system/po-vocab-quest/MASTER.md` |

## Kiểm thử
```bash
node test/core.mjs          # lõi game
node test/gas.mjs           # API trên Sheet giả lập
node test/serve.mjs                       # web + API giả lập ở http://localhost:8787 (mã test-token-123456)
node test/serve.mjs --port 8788 --preset boss
python -I -X utf8 test/browser.py         # Playwright + Chrome: 375/768/1366, sáng/tối, nhiệm vụ, boss
```

## Cài lần đầu
1. `clasp create --type sheets --rootDir gas` → `clasp push` → `clasp deploy` → dán link `/exec` vào `docs/config.js`.
2. Mở Apps Script, chạy hàm `setup` 1 lần để cấp quyền.
3. Ghi `.pvq-secret.json` `{ "api": "…/exec", "token": "<≥ 12 ký tự>" }` → `node cli.mjs init` → `node cli.mjs seed`.
4. Bật GitHub Pages (nhánh `main`, thư mục `/docs`).
