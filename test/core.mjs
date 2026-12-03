// test/core.mjs — kiểm lõi trên ngày giả lập (không chạm state.json thật). Chạy: node test/core.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..');
const E = createRequire(import.meta.url)(join(ROOT, 'docs/engine.js'));
const deck = E.parseDeck(readFileSync(join(ROOT, 'seed/deck.tsv'), 'utf8'), readFileSync(join(ROOT, 'seed/stages.json'), 'utf8'));
let pass = 0; const t = (name, fn) => { fn(); pass++; console.log('PASS', name); };

const answerOf = (it) => { const c = deck.byId[it.id]; return it.type === 'cloze' ? c.cloze : c.terms[0]; };
const playDay = (st, day, ok = true) => { const { quest } = E.buildQuest(st, deck, day); return E.answerQuest(st, deck, day, quest.items.map((it) => ok ? answerOf(it) : 'zzz')); };

t('kho từ: 240 thẻ, 8 chặng × 30, 0 lỗi, không trùng term', () => {
  assert.equal(deck.errors.length, 0, deck.errors.join('\n'));
  assert.equal(deck.cards.length, 240);
  for (let s = 1; s <= 8; s++) assert.equal(E.stageCards(deck, s).length, 30, 'chặng ' + s);
  const seen = new Set(); deck.cards.forEach((c) => { const k = E.norm(c.terms[0]); assert.ok(!seen.has(k), 'trùng ' + k); seen.add(k); });
});
t('chấm: đúng / gần đúng / sai, bỏ qua mạo từ + hoa thường + gạch nối', () => {
  assert.equal(E.grade('Issue a Guarantee', ['issue a guarantee']), 'right');
  assert.equal(E.grade('issue guarantee', ['issue a guarantee']), 'right');
  assert.equal(E.grade('e signature', ['e-signature']), 'right');
  assert.equal(E.grade('benificiary', ['beneficiary']), 'near');
  assert.equal(E.grade('applicant', ['beneficiary']), 'wrong');
  assert.equal(E.grade('', ['x']), 'wrong');
});
t('ngày 1: 5 thẻ mới, đúng hết → hộp 1, +XP, chuỗi 1', () => {
  const st = E.newState('2026-12-03');
  const r = playDay(st, '2026-12-03');
  assert.equal(r.total, 5); assert.equal(r.score, 5);
  assert.equal(st.xp, 5 * 10 + 20); assert.equal(st.streak, 1);
  Object.values(st.cards).forEach((c) => { assert.equal(c.box, 1); assert.equal(c.due, '2026-12-04'); });
});
t('bỏ 2 ngày thường → −20 HP, chuỗi 0; Chủ nhật không phạt', () => {
  const st = E.newState('2026-12-03'); playDay(st, '2026-12-03'); // T5
  E.settle(st, '2026-12-08'); // bỏ T6 04, T7 05, (CN 06 nghỉ), T2 07
  assert.equal(st.hp, 100 - 3 * 10); assert.equal(st.streak, 0);
});
t('khiên đỡ ngày bỏ; chuỗi 7 ngày → +1 khiên', () => {
  const st = E.newState('2026-12-01'); let d = '2026-12-01', n = 0;
  while (n < 7) { if (new Date(d).getUTCDay() !== 0) { playDay(st, d); n++; } d = E.addDays(d, 1); }
  assert.equal(st.streak, 7); assert.equal(st.shields, 1);
  E.settle(st, E.addDays(d, 1)); // bỏ đúng 1 ngày thường
  assert.equal(st.shields, 0); assert.equal(st.hp, 100); assert.equal(st.streak, 7);
});
t('HP về 0 → hồi sinh 2 nhiệm vụ gấp đôi, xong về 50 HP', () => {
  const st = E.newState('2026-12-01'); st.hp = 10; st.lastSettled = '2026-12-01';
  E.settle(st, '2026-12-03'); // bỏ 02/12
  assert.equal(st.hp, 0); assert.equal(st.revive, 2);
  playDay(st, '2026-12-03'); assert.equal(st.revive, 1);
  playDay(st, '2026-12-04'); assert.equal(st.revive, 0); assert.equal(st.hp, 50);
});
t('sai → về hộp 1, mai ôn lại, −2 XP', () => {
  const st = E.newState('2026-12-03'); st.xp = 100; const r = playDay(st, '2026-12-03', false);
  assert.equal(r.score, 0); assert.equal(st.xp, 100 - 10 + 20); // 5 × −2 + 20 hoàn thành (XP không âm)
  Object.values(st.cards).forEach((c) => { assert.equal(c.box, 1); assert.equal(c.wrong, 1); });
});
t('mô phỏng đủ chặng 1 → boss mở → thắng → sang chặng 2', () => {
  const st = E.newState('2026-12-03'); let d = '2026-12-03';
  for (let i = 0; i < 40 && !E.bossStatus(st, deck).ready; i++) { playDay(st, d); d = E.addDays(d, 1); }
  assert.ok(E.bossStatus(st, deck).ready, JSON.stringify(E.bossStatus(st, deck)));
  const q = E.startBoss(st, deck, d);
  assert.equal(q.items.length, 30);
  const essay = 'I owned the bank guarantee product end-to-end. We ran a pilot, rolled out to all branches, cut the turnaround time and the beneficiary can verify online.';
  const r = E.answerBoss(st, deck, d, q.items.map(answerOf), essay);
  assert.ok(r.used.length >= 6, r.used.join(','));
  assert.ok(r.win); assert.equal(st.stage, 2); assert.equal(st.hp, 100);
  console.log('     → boss chặng 1 mở sau', E.diffDays('2026-12-03', d), 'ngày');
});
t('thua boss → khóa 2 ngày', () => {
  const st = E.newState('2026-12-03'); let d = '2026-12-03';
  for (let i = 0; i < 40 && !E.bossStatus(st, deck).ready; i++) { playDay(st, d); d = E.addDays(d, 1); }
  const q = E.startBoss(st, deck, d);
  const r = E.answerBoss(st, deck, d, q.items.map(answerOf), 'too short');
  assert.equal(r.win, false); assert.equal(st.stage, 1);
  assert.throws(() => E.startBoss(st, deck, E.addDays(d, 1)));
});
t('thưởng câu thật chỉ 1 lần/ngày; nghỉ phép không phạt', () => {
  const st = E.newState('2026-12-04');
  assert.equal(E.bonus(st, '2026-12-04', 'sentence', 20).ok, true);
  assert.equal(E.bonus(st, '2026-12-04', 'sentence', 20).ok, false);
  E.addPause(st, '2026-12-04', '2026-12-04', '2026-12-10');
  E.settle(st, '2026-12-11'); assert.equal(st.hp, 100);
  assert.throws(() => E.addPause(st, '2026-12-11', '2026-12-01', '2026-12-02'));
});
console.log(`\n${pass} PASS`);
