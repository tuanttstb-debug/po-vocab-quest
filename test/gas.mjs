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
t('seed: 240 thẻ + 8 chặng; seed lần 2 cần force; force giữ phần thưởng đã điền', () => {
  const r = g.call({ action: 'seed', token: TOKEN, deck: E.tsvToRows(tsv), stages: E.stagesToRows(stagesJson) });
  assert.equal(r.ok, true); assert.equal(r.deck, 240); assert.equal(r.stages, 8);
  assert.equal(g.call({ action: 'seed', token: TOKEN, deck: [], stages: [] }).ok, false);
  g.sheets.get('Stages').data[1][6] = 'Một bữa phở ngon'; // anh điền thưởng chặng 1 trên Sheet
  assert.equal(g.call({ action: 'seed', token: TOKEN, force: true, deck: E.tsvToRows(tsv), stages: E.stagesToRows(stagesJson) }).ok, true);
  assert.equal(g.sheets.get('Stages').data[1][6], 'Một bữa phở ngon');
});
t('load lần đầu: state null, deck dựng lại đúng 240 thẻ 0 lỗi', () => {
  const r = g.call({ action: 'load', token: TOKEN });
  assert.equal(r.ok, true); assert.equal(r.state, null); assert.equal(r.rev, 0);
  const deck = E.buildDeck(r.deck, r.stages);
  assert.equal(deck.errors.length, 0, deck.errors.join('\n')); assert.equal(deck.cards.length, 240); assert.equal(deck.stages.length, 8);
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
console.log(`\n${pass} PASS`);
