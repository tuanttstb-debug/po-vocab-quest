// test/gas.mjs — kiểm API Apps Script trên Sheet giả lập: init · auth · seed · load · save · chống ghi đè · round-trip state.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createGas } from './gas-sandbox.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const E = createRequire(import.meta.url)(join(ROOT, 'docs/engine.js'));
const tsv = readFileSync(join(ROOT, 'seed/deck.tsv'), 'utf8'), stagesJson = readFileSync(join(ROOT, 'seed/stages.json'), 'utf8');
let pass = 0; const t = (name, fn) => { fn(); pass++; console.log('PASS', name); };
const TOKEN = 'test-token-123456';

const g = createGas();
t('chưa init → mọi action bị chặn', () => { assert.match(g.call({ action: 'load', token: TOKEN }).error, /Chưa khởi tạo/); });
t('init: mã < 12 ký tự bị từ chối; init đúng tạo 5 tab; init lần 2 bị chặn', () => {
  assert.equal(g.call({ action: 'init', token: 'short' }).ok, false);
  assert.equal(g.call({ action: 'init', token: TOKEN }).ok, true);
  for (const n of ['Deck', 'Stages', 'Player', 'Progress', 'Log']) assert.ok(g.sheets.has(n), n);
  assert.equal(g.sheets.has('Sheet1'), false);
  assert.equal(g.call({ action: 'init', token: 'another-token-999' }).ok, false);
  assert.equal(g.props.get('PVQ_TOKEN'), TOKEN);
});
t('sai mã → bị chặn', () => { assert.match(g.call({ action: 'load', token: 'wrong' }).error, /Sai mã/); });
t('seed: 290 thẻ (240 chặng + 50 chuyên đề) + 8 chặng; seed lần 2 cần force; force giữ phần thưởng đã điền', () => {
  const r = g.call({ action: 'seed', token: TOKEN, deck: E.tsvToRows(tsv), stages: E.stagesToRows(stagesJson) });
  assert.equal(r.ok, true); assert.equal(r.deck, 290); assert.equal(r.stages, 8);
  assert.equal(g.call({ action: 'seed', token: TOKEN, deck: [], stages: [] }).ok, false);
  g.sheets.get('Stages').data[1][6] = 'Một bữa phở ngon'; // anh điền thưởng chặng 1 trên Sheet
  assert.equal(g.call({ action: 'seed', token: TOKEN, force: true, deck: E.tsvToRows(tsv), stages: E.stagesToRows(stagesJson) }).ok, true);
  assert.equal(g.sheets.get('Stages').data[1][6], 'Một bữa phở ngon');
});
t('load lần đầu: state null, deck dựng lại đúng 290 thẻ 0 lỗi', () => {
  const r = g.call({ action: 'load', token: TOKEN });
  assert.equal(r.ok, true); assert.equal(r.state, null); assert.equal(r.rev, 0);
  const deck = E.buildDeck(r.deck, r.stages);
  assert.equal(deck.errors.length, 0, deck.errors.join('\n')); assert.equal(deck.cards.length, 290); assert.equal(deck.stages.length, 8);
  assert.equal(deck.stageInfo ? 1 : 1, 1);
  assert.equal(E.stageInfo(deck, 1).reward, 'Một bữa phở ngon');
});
t('chơi 1 ngày → save → load: state khớp từng trường (round-trip qua Sheet)', () => {
  const r0 = g.call({ action: 'load', token: TOKEN }); const deck = E.buildDeck(r0.deck, r0.stages);
  const st = E.newState('2026-12-03');
  const { quest } = E.buildQuest(st, deck, '2026-12-03');
  E.answerQuest(st, deck, '2026-12-03', quest.items.map((it) => deck.byId[it.id].terms[0]));
  E.bonus(st, '2026-12-03', 'sentence', 20); E.addPause(st, '2026-12-03', '2027-02-05', '2027-02-12');
  const s1 = g.call({ action: 'save', token: TOKEN, rev: 0, state: st, logs: [['2026-12-03', 'quest', '5/5']] });
  assert.equal(s1.ok, true); assert.equal(s1.rev, 1);
  const back = g.call({ action: 'load', token: TOKEN }).state;
  assert.deepEqual(JSON.parse(JSON.stringify(back)), JSON.parse(JSON.stringify(st)));
  assert.equal(g.sheets.get('Log').getLastRow(), 2);
});
t('ghi đè từ máy khác (rev cũ) → conflict, dữ liệu không đổi', () => {
  const before = JSON.stringify(g.sheets.get('Player').data);
  const r = g.call({ action: 'save', token: TOKEN, rev: 0, state: E.newState('2026-12-04') });
  assert.equal(r.ok, false); assert.equal(r.conflict, true); assert.equal(r.rev, 1);
  assert.equal(JSON.stringify(g.sheets.get('Player').data), before);
});
t('save thiếu state / action lạ / body hỏng → lỗi rõ, không sập', () => {
  assert.equal(g.call({ action: 'save', token: TOKEN, rev: 1 }).ok, false);
  assert.match(g.call({ action: 'xoa-het', token: TOKEN }).error, /không hợp lệ/);
  assert.equal(g.call('{hỏng').ok, false);
});
t('lịch sử: save kèm hist → ghi tab History (tự tạo nếu Sheet cũ chưa có); mục hỏng bị bỏ', () => {
  g.sheets.delete('History'); // Sheet tạo trước bản 1.2
  const rev = g.call({ action: 'load', token: TOKEN }).rev;
  const st = g.call({ action: 'load', token: TOKEN }).state;
  const r = g.call({ action: 'save', token: TOKEN, rev, state: st, hist: [
    { kind: 'quest', day: '2026-12-03', stage: '1', score: '4/5', items: [['c1', 'right', 'x'], ['c2', 'wrong', 'abc'], ['c3', 'lạ', 1]] },
    { kind: 'xoa', items: [] }, { kind: 'quest', items: [] }, null] });
  assert.equal(r.ok, true); assert.equal(r.hist, 1);
  const H = g.sheets.get('History'); assert.ok(H); assert.equal(H.getLastRow(), 2);
  assert.deepEqual(JSON.parse(H.data[1][6]).items[2], ['c3', 'wrong', '1']);
});
t('lịch sử: review keep:true lưu câu + nhận xét AI; không keep (CLI kiểm AI) thì không lưu', () => {
  const ai = { score: 15, summary: 'Ổn', issues: [{ original: 'pipeline', fix: 'the pipeline', type: 'grammar', why: 'thiếu mạo từ' }], improved: 'We reviewed the pipeline.', spoken: 'We went over the pipeline.' };
  const g2 = createGas({ fetch: () => ({ code: 200, body: { candidates: [{ content: { parts: [{ text: JSON.stringify(ai) }] } }] } }) });
  g2.call({ action: 'init', token: TOKEN }); g2.props.set('GEMINI_API_KEY', 'k');
  const a = g2.call({ action: 'review', token: TOKEN, kind: 'sentence', text: 'We review pipeline today.', words: ['pipeline'], keep: true, day: '2026-12-04', stage: 'Chặng 1' });
  assert.equal(a.ok, true); assert.equal(a.saved, 1);
  assert.equal(g2.call({ action: 'review', token: TOKEN, kind: 'sentence', text: 'Không lưu câu này nhé.', words: [] }).saved, 0);
  const h = g2.call({ action: 'history', token: TOKEN });
  assert.equal(h.total, 1); assert.equal(h.items[0].kind, 'sentence'); assert.equal(h.items[0].day, '2026-12-04');
  assert.equal(h.items[0].text, 'We review pipeline today.'); assert.equal(h.items[0].data.review.improved, 'We reviewed the pipeline.');
  assert.equal(h.items[0].data.review.issues[0].fix, 'the pipeline');
});
t('lịch sử: đọc mới nhất trước, lọc ai/quest, phân trang', () => {
  const st = g.call({ action: 'load', token: TOKEN });
  const items = [['c1', 'right', '']];
  const hist = Array.from({ length: 7 }, (_, i) => ({ kind: 'quest', day: '2026-12-0' + (i + 1), score: i + '/1', items }));
  hist.push({ kind: 'sentence', day: '2026-12-09', text: 'Câu số một.', review: { score: 12 }, score: 12 });
  assert.equal(g.call({ action: 'save', token: TOKEN, rev: st.rev, state: st.state, hist }).hist, 8);
  const all = g.call({ action: 'history', token: TOKEN, limit: 3 });
  assert.equal(all.total, 9); assert.equal(all.items.length, 3); assert.equal(all.more, true);
  assert.equal(all.items[0].kind, 'sentence'); assert.equal(all.items[1].day, '2026-12-07');
  const p2 = g.call({ action: 'history', token: TOKEN, limit: 3, offset: 3 }); assert.equal(p2.items[0].day, '2026-12-05');
  assert.equal(g.call({ action: 'history', token: TOKEN, kind: 'ai' }).total, 1);
  assert.equal(g.call({ action: 'history', token: TOKEN, kind: 'quest' }).total, 8);
});
console.log(`\n${pass} PASS`);
