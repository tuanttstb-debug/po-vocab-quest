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

t('kho từ: 240 thẻ chặng (8 × 30) + 79 thẻ chuyên đề (29 nhập môn + 50), 0 lỗi, không trùng term', () => {
  assert.equal(deck.errors.length, 0, deck.errors.join('\n'));
  assert.equal(deck.cards.length, 319); assert.equal(E.stageCards(deck, 0).length, 79); assert.equal(E.stageCards(deck, 0)[0].id, 'N-01'); assert.equal(E.stageCards(deck, 0)[29].id, 'T-01');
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
t('ngày 1: 5 thẻ mới chặng + 2 chuyên đề, đúng hết → hộp 1, +XP, chuỗi 1', () => {
  const st = E.newState('2026-12-03');
  const r = playDay(st, '2026-12-03');
  assert.equal(r.total, 7); assert.equal(r.score, 7);
  assert.ok(st.cards['N-01'] && st.cards['N-02'] && !st.cards['N-03'], 'chuyên đề theo thứ tự kho: nhập môn trước');
  assert.equal(st.xp, 7 * 10 + 20); assert.equal(st.streak, 1);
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
  assert.equal(r.score, 0); assert.equal(st.xp, 100 - 14 + 20); // 7 × −2 + 20 hoàn thành (XP không âm)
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
// ───────── v2.2: ôn thêm · tồn thẻ · chuyên đề ─────────
const backlogState = (day, n) => { // n thẻ chặng 1 + 2 đã học, tới hạn hôm nay, hộp/ngày khác nhau
  const st = E.newState(E.addDays(day, -40)); st.stage = 2; st.lastSettled = E.addDays(day, -1); st.doneDays = [E.addDays(day, -1)];
  deck.cards.filter((c) => c.stage === 1 || c.stage === 2).slice(0, n).forEach((c, i) => {
    st.cards[c.id] = { box: 1 + (i % 3), due: E.addDays(day, -(i % 5)), seen: 2, right: 1, wrong: 1, last: E.addDays(day, -5) };
  });
  return st;
};
t('ôn thêm: đã xong ngày → lượt sau chỉ thẻ tới hạn, không thẻ mới, không cộng thưởng ngày', () => {
  const st = E.newState('2026-12-03'); let d = '2026-12-03';
  for (let i = 0; i < 6; i++) { if (new Date(d).getUTCDay() !== 0) playDay(st, d); d = E.addDays(d, 1); }
  while (new Date(d).getUTCDay() === 0) d = E.addDays(d, 1);
  playDay(st, d); const streak = st.streak, seen = Object.keys(st.cards).length;
  const p = E.questPlan(st, deck, d);
  assert.equal(p.again, true); assert.equal(p.fresh.length + p.topic.length, 0);
  const xp0 = st.xp, r = playDay(st, d);
  assert.equal(r.firstToday, false); assert.equal(st.streak, streak);
  assert.equal(Object.keys(st.cards).length, seen, 'không học thêm thẻ mới');
  assert.equal(st.xp - xp0, r.total * 10, 'chỉ XP từng thẻ');
});
t('tồn 52 thẻ: lượt đầu 10 ôn + 2 mới + 1 chuyên đề; ôn thêm 5 lượt → hết tồn', () => {
  const day = '2026-12-21', st = backlogState(day, 52);
  const p = E.questPlan(st, deck, day);
  assert.equal(p.dueTotal, 52); assert.equal(p.backlog, true);
  assert.equal(p.due.length, 10); assert.equal(p.fresh.length, 2); assert.equal(p.topic.length, 1);
  assert.ok(p.due.every((c, i, a) => i === 0 || st.cards[a[i - 1].id].box <= st.cards[c.id].box), 'hộp thấp trước');
  playDay(st, day);
  let rounds = 0; while (E.questPlan(st, deck, day).dueTotal > 0 && rounds < 10) { playDay(st, day); rounds++; }
  assert.equal(E.questPlan(st, deck, day).dueTotal, 0); assert.ok(rounds <= 5, 'rounds ' + rounds);
  assert.equal(E.summary(st, deck, day).backlog, false);
});
t('chuyên đề: không chặn/không tính boss chặng; summary đếm riêng', () => {
  const st = E.newState('2026-12-03'); playDay(st, '2026-12-03');
  const s = E.summary(st, deck, '2026-12-03');
  assert.equal(s.topic.total, 79); assert.equal(s.topic.seen, 2); assert.equal(s.boss.total, 30);
  assert.equal(E.bossStatus(st, deck).seen, 5);
});
t('kho Sheet: stage 0 hợp lệ, stage chữ báo lỗi', () => {
  const d = E.buildDeck([['X1', '0', 'auc', 'AUC', 'An [[AUC]] of 0.7', ''], ['X2', 'a', 'odds', 'odds', 'the [[odds]]', '']], [['1', 'C1', '', '', '', '', '']]);
  assert.equal(d.errors.length, 1); assert.ok(/X2|stage/.test(d.errors[0]) || /Dòng 3/.test(d.errors[0]));
});
// ───────── v2.3: boss chuyên đề (RULES §5b) ─────────
const ESSAY_TOPIC = 'First I agree the target definition and the observation window, then pick an explanatory variable set with information value. ' +
  'I start with logistic regression, check the AUC with out-of-time validation, set the cut-off with the cost of each false positive, and track the population stability index after go-live.';
const topicReady = (n = 30, box = 3) => {
  const st = E.newState('2026-12-01'); st.lastSettled = '2026-12-20';
  E.stageCards(deck, 0).slice(0, n).forEach((c) => { st.cards[c.id] = { box, due: '2026-12-30', seen: 3, right: 3, wrong: 0, last: '2026-12-20' }; });
  return st;
};
t('boss chuyên đề: khóa khi < 30 thẻ hoặc < 70% hộp 3+; mở khi đủ', () => {
  assert.equal(E.topicBossStatus(topicReady(29), deck).ready, false);
  assert.ok(/30 thẻ chuyên đề/.test(E.topicBossStatus(topicReady(29), deck).reason));
  assert.equal(E.topicBossStatus(topicReady(30, 2), deck).ready, false);
  assert.equal(E.topicBossStatus(topicReady(30), deck).ready, true);
  assert.throws(() => E.startTopicBoss(topicReady(10), deck, '2026-12-21'));
});
t('boss chuyên đề: chỉ hỏi thẻ đã học; thắng → +100 XP +1 khiên, KHÔNG đổi chặng/máu; thắng lại không cộng', () => {
  const st = topicReady(34); st.hp = 60; const d = '2026-12-21';
  const q = E.startTopicBoss(st, deck, d);
  assert.equal(q.topic, true); assert.equal(q.items.length, 30); assert.ok(q.items.every((it) => st.cards[it.id] && deck.byId[it.id].stage === 0));
  const r = E.answerBoss(st, deck, d, q.items.map(answerOf), ESSAY_TOPIC);
  assert.ok(r.used.length >= 6, r.used.join(',')); assert.ok(r.win);
  assert.equal(st.stage, 1); assert.equal(st.hp, 60); assert.equal(st.shields, 1);
  assert.ok(st.cleared.some((c) => c.stage === 0)); assert.equal(E.bossStatus(st, deck).total, 30);
  const xp = st.xp, q2 = E.startTopicBoss(st, deck, d), r2 = E.answerBoss(st, deck, d, q2.items.map(answerOf), ESSAY_TOPIC);
  assert.ok(r2.win); assert.equal(st.xp - xp, 30 * 10, 'thắng lại chỉ XP từng thẻ'); assert.equal(st.cleared.filter((c) => c.stage === 0).length, 1);
});
t('boss chuyên đề: thua → khóa riêng 2 ngày, boss chặng không bị khóa', () => {
  const st = topicReady(30), d = '2026-12-21', q = E.startTopicBoss(st, deck, d);
  const r = E.answerBoss(st, deck, d, q.items.map(() => 'zzz'), 'short');
  assert.equal(r.win, false); assert.equal(st.boss.topicRetryAfter, '2026-12-23'); assert.equal(st.boss.retryAfter, null);
  Object.values(st.cards).forEach((c) => { c.box = 3; }); // giả sử anh đã ôn lại đủ
  assert.throws(() => E.startTopicBoss(st, deck, '2026-12-22'), /khóa tới 23\/12/);
  assert.ok(E.startTopicBoss(st, deck, '2026-12-23').topic);
});
// ───────── v2.4: học theo chủ đề (RULES §1b) ─────────
t('chủ đề: 10 nhóm phủ đủ 79 thẻ chuyên đề, không thẻ nào rơi vào "Thẻ khác", đúng dải id', () => {
  const gs = E.topicGroups(E.newState('2026-12-21'), deck, '2026-12-21');
  assert.equal(gs.length, 10); assert.equal(gs.reduce((a, g) => a + g.total, 0), 79);
  assert.ok(!gs.some((g) => g.id === 'khac'));
  assert.deepEqual(gs.map((g) => g.total), [8, 12, 5, 4, 6, 6, 12, 12, 6, 8]);
  assert.equal(E.groupOf(deck.byId['N-08']), 'tin-dung'); assert.equal(E.groupOf(deck.byId['N-09']), 'thong-ke'); assert.equal(E.groupOf(deck.byId['T-43']), 'theo-doi');
  const extra = E.buildDeck([['X-01', '0', 'foo bar', 'vi', 'a [[foo bar]] b', '']], [['1', 'c1', '2026-12-01', '2026-12-10', '', '', '']]);
  assert.deepEqual(E.topicGroups(E.newState('2026-12-21'), extra, '2026-12-21').map((g) => g.id), ['khac']);
});
t('chủ đề: nhảy thẳng vào M4 → 5 thẻ mới đầu dải T-25…; thẻ tới hạn của chủ đề ra trước; không đụng chuỗi/HP/ngày', () => {
  const st = E.newState('2026-12-21'), d = '2026-12-21';
  const q = E.startTopicStudy(st, deck, d, 'danh-gia');
  assert.equal(q.mode, 'topic'); assert.deepEqual(q.items.map((x) => x.id), ['T-25', 'T-26', 'T-27', 'T-28', 'T-29']);
  assert.ok(q.items.every((x) => x.type === 'learn'));
  const xp = st.xp, r = E.answerTopic(st, deck, d, q.items.map(answerOf));
  assert.equal(r.score, 5); assert.equal(st.xp - xp, 50); assert.equal(st.streak, 0); assert.equal(st.hp, 100);
  assert.equal(st.doneDays.length, 0); assert.equal(st.pending, null); assert.equal(r.progress.seen, 5);
  // hôm sau: 5 thẻ cũ tới hạn ra trước (trộn), rồi 5 thẻ mới kế tiếp → tối đa 10
  const q2 = E.startTopicStudy(st, deck, '2026-12-22', 'danh-gia'), ids = q2.items.map((x) => x.id);
  assert.equal(ids.length, 10); assert.deepEqual(ids.slice(0, 5).sort(), ['T-25', 'T-26', 'T-27', 'T-28', 'T-29']);
  assert.deepEqual(ids.slice(5), ['T-30', 'T-31', 'T-32', 'T-33', 'T-34']);
});
t('chủ đề: hết thẻ mới + không tới hạn → luyện 5 thẻ hộp thấp nhất; nhiệm vụ ngày bỏ qua thẻ đã học qua chủ đề', () => {
  const st = E.newState('2026-12-01'); st.lastSettled = '2026-12-20';
  E.stageCards(deck, 0).slice(0, 8).forEach((c, i) => { st.cards[c.id] = { box: 2 + (i % 3), due: '2026-12-30', seen: 2, right: 2, wrong: 0, last: '2026-12-20' }; });
  const q = E.startTopicStudy(st, deck, '2026-12-21', 'tin-dung');
  assert.equal(q.practice, true); assert.equal(q.items.length, 5);
  assert.ok(q.items.every((x) => st.cards[x.id].box <= 3));
  st.pending = null;
  const p = E.questPlan(st, deck, '2026-12-21'); assert.deepEqual(p.topic.map((c) => c.id), ['N-09', 'N-10']);
});
t('chủ đề: nhiệm vụ ngày đang dở bị thay bởi lượt chủ đề → bấm nhiệm vụ lại dựng lại bình thường', () => {
  const st = E.newState('2026-12-21'), d = '2026-12-21';
  E.buildQuest(st, deck, d); E.startTopicStudy(st, deck, d, 'hoc-may');
  assert.throws(() => E.answerQuest(st, deck, d, []), /Chưa có nhiệm vụ/);
  const { quest } = E.buildQuest(st, deck, d); assert.equal(quest.mode, 'daily');
  assert.throws(() => E.startTopicStudy(st, deck, d, 'khong-co'), /Không có chủ đề/);
});
console.log(`\n${pass} PASS`);
