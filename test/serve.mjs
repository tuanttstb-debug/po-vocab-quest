// serve.mjs — chạy giao diện docs/ trên máy với API Apps Script GIẢ LẬP (gas-sandbox) để test trình duyệt, không đụng Sheet thật.
// node test/serve.mjs [--port 8787] [--preset new|mid|boss|backlog|topicboss]   → mở http://localhost:8787  · mã khoá: test-token-123456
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

// Gemini giả lập: --ai ok (mặc định) | fail (503 mọi model) | off (chưa có key)
const AI = arg('--ai', 'ok');
function fakeGemini(url, o) {
  if (AI === 'fail') return { code: 503, body: { error: { message: 'This model is currently experiencing high demand' } } };
  const body = JSON.parse(o.payload), user = body.contents[0].parts[0].text, boss = /interview\/boss question/.test(user);
  const text = (user.split('"""\n')[1] || '').split('\n"""')[0];
  const word = (text.match(/\b(\w{5,})\b/) || [, 'today'])[1];
  const r = { score: boss ? 0 : 13, summary: 'Câu rõ ý nhưng thiếu mạo từ và cách dùng từ chưa tự nhiên.',
    issues: [{ original: word, fix: word + ' process', type: 'collocation', why: 'Nên nói rõ quy trình để câu tự nhiên hơn.' },
      { original: 'and the', fix: 'as well as the', type: 'tone', why: 'Trang trọng hơn khi báo cáo lãnh đạo.' }],
    improved: 'Today I walked my team through the end-to-end bank guarantee flow and explained when we issue a guarantee digitally.',
    spoken: 'Today I walked the team through our bank guarantee flow — and when we can issue a guarantee online.',
    vocab_tip: 'walk someone through something = hướng dẫn ai đó từng bước' };
  if (boss) r.rubric = { content: 3, structure: 4, language: 3, impact: 2 };
  return { code: 200, body: { candidates: [{ content: { parts: [{ text: JSON.stringify(r) }] } }] } };
}
const gas = createGas({ fetch: fakeGemini });
gas.call({ action: 'init', token: TOKEN });
if (AI !== 'off') gas.props.set('GEMINI_API_KEY', 'fake-key');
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
  if (PRESET === 'backlog') { // v2.2: chặng 2, tồn 52 thẻ tới hạn (giống tiến độ thật 19/12)
    st.stage = 2; st.cleared = [{ stage: 1, day: E.addDays(today, -6), score: '28/30', terms: 7 }]; st.cards = {};
    deck.cards.filter((c) => c.stage === 1 || c.stage === 2).slice(0, 52).forEach((c, i) => {
      st.cards[c.id] = { box: 1 + (i % 3), due: E.addDays(today, -(i % 5)), seen: 3, right: 2, wrong: 1, last: E.addDays(today, -5) };
    });
  }
  if (PRESET === 'topicboss') // v2.3: đủ điều kiện boss chuyên đề (34 thẻ chuyên đề hộp 3)
    E.stageCards(deck, 0).slice(0, 34).forEach((c) => { st.cards[c.id] = { box: 3, due: E.addDays(today, 3), seen: 3, right: 3, wrong: 0, last: E.addDays(today, -1) }; });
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
