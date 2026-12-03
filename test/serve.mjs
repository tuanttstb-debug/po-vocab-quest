// serve.mjs — chạy giao diện docs/ trên máy với API Apps Script GIẢ LẬP (gas-sandbox) để test trình duyệt, không đụng Sheet thật.
// node test/serve.mjs [--port 8787] [--preset new|mid|boss]   → mở http://localhost:8787  · mã khoá: test-token-123456
// Khác bản thật đúng 2 chỗ: config.js trỏ /api, CSP thêm 'self' vào connect-src. Mọi luật/logic dùng nguyên gas/*.js + docs/engine.js.
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGas } from './gas-sandbox.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = join(ROOT, 'docs');
const E = createRequire(import.meta.url)(join(DOCS, 'engine.js'));
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const PORT = +arg('--port', 8787), PRESET = arg('--preset', 'new'), TOKEN = 'test-token-123456';

const gas = createGas();
gas.call({ action: 'init', token: TOKEN });
const tsv = readFileSync(join(ROOT, 'seed/deck.tsv'), 'utf8'), stages = readFileSync(join(ROOT, 'seed/stages.json'), 'utf8');
gas.call({ action: 'seed', token: TOKEN, deck: E.tsvToRows(tsv), stages: E.stagesToRows(stages) });
gas.sheets.get('Stages').data[1][6] = 'Một bữa tối ngon cùng gia đình';

if (PRESET !== 'new') { // dựng tiến độ mẫu bằng chính engine: chơi N ngày trả lời đúng hết
  const r = gas.call({ action: 'load', token: TOKEN }), deck = E.buildDeck(r.deck, r.stages);
  const today = E.localToday(), days = PRESET === 'boss' ? 12 : 5;
  const st = E.newState(E.addDays(today, -days - 1));
  for (let k = days; k >= 1; k--) {
    const d = E.addDays(today, -k);
    const { quest } = E.buildQuest(st, deck, d);
    E.answerQuest(st, deck, d, quest.items.map((it, i) => (i % 6 === 5 ? 'wrong answer' : deck.byId[it.id].terms[0])));
  }
  if (PRESET === 'boss') for (const c of E.stageCards(deck, 1)) Object.assign(st.cards[c.id] ||= { seen: 1, right: 1, wrong: 0, due: today }, { box: 3 });
  st.hp = 70;
  gas.call({ action: 'save', token: TOKEN, rev: 0, state: st });
  console.log(`preset ${PRESET}: ${Object.keys(st.cards).length} thẻ, ${st.xp} XP, chuỗi ${st.streak}`);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api' && req.method === 'POST') {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const delay = +(process.env.PVQ_DELAY || 300); // giả lập độ trễ Apps Script
      setTimeout(() => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(gas.call(body))); }, delay);
    });
    return;
  }
  if (url.pathname === '/config.js') { res.writeHead(200, { 'Content-Type': TYPES['.js'] }); res.end("window.PVQ_CONFIG = { api: '/api' };"); return; }
  const file = normalize(join(DOCS, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname)));
  if (!file.startsWith(DOCS) || !existsSync(file)) { res.writeHead(404); res.end('404'); return; }
  let out = readFileSync(file);
  if (file.endsWith('index.html')) out = out.toString().replace('connect-src ', "connect-src 'self' ");
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(out);
}).listen(PORT, () => console.log(`PVQ test server http://localhost:${PORT}  (mã khoá: ${TOKEN})`));
