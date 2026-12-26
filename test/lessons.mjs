// test/lessons.mjs — kiểm nội dung buổi học (docs/lessons.js) + vòng nộp bài qua API giả lập.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { createGas } from './gas-sandbox.mjs';
const req = createRequire(import.meta.url), L = req('../docs/lessons.js'), E = req('../docs/engine.js');
let pass = 0; const t = (n, f) => { f(); pass++; console.log('PASS', n); };
const TYPES = ['p', 'terms', 'like', 'dpd', 'lines', 'bars'];
t('nội dung: id duy nhất, đủ trường, mọi câu có đáp án mẫu, dãy số khớp độ dài', () => {
  assert.equal(new Set(L.list.map((l) => l.id)).size, L.list.length);
  for (const l of L.list) {
    for (const k of ['module', 'title', 'minutes', 'core', 'concept', 'questions', 'exercise', 'exerciseQuestions']) assert.ok(l[k], l.id + ' thiếu ' + k);
    const qs = L.all(l); assert.equal(new Set(qs.map((q) => q.id)).size, qs.length);
    for (const q of qs) {
      assert.ok(q.q && q.tag && q.model, l.id + '/' + q.id); assert.ok(q.q.length <= 300);
      if (q.kind === 'choice') assert.ok(q.options[q.answer]); else if (q.kind === 'number') assert.equal(typeof q.answer, 'number'); else assert.equal(q.kind, 'text');
    }
    for (const b of [...l.concept, ...l.exercise]) {
      assert.ok(TYPES.includes(b.t), 'khối lạ ' + b.t);
      if (b.t === 'lines') for (const s of [...b.series, b.row]) assert.equal(s.values.length, b.months.length);
      if (b.t === 'bars') assert.equal(b.values.length, b.labels.length);
    }
  }
});
t('m0-1: đáp án số khớp biểu đồ (24 KH, 8% trên 300)', () => {
  const l = L.byId('m0-1'), sum = l.exercise.find((b) => b.t === 'bars').values.reduce((a, b) => a + b, 0);
  assert.equal(L.all(l).find((q) => q.id === 'b1').answer, sum); assert.equal(L.all(l).find((q) => q.id === 'b2').answer, sum / 300 * 100);
});
t('chấm máy: "8%", "8,0" đúng; trống/sai → false; tự viết → null', () => {
  const q = L.all(L.byId('m0-1')).find((x) => x.id === 'b2');
  assert.equal(L.check(q, '8%'), true); assert.equal(L.check(q, '8,0'), true); assert.equal(L.check(q, ''), false); assert.equal(L.check(q, '24'), false);
  assert.equal(L.check({ kind: 'text' }, 'abc'), null);
});
t('nộp bài → save → tab History → đọc lại đủ câu trả lời; st.lessons round-trip; state cũ không có lessons vẫn đọc được', () => {
  const g = createGas(), token = 'test-token-123456'; g.call({ action: 'init', token });
  const e = L.entry(L.byId('m0-1'), { q1: '0', q2: 'Vì chỉ tăng khi đã trễ', b1: '24', b2: '9' }, '2026-12-26');
  assert.equal(e.score, '2/3');
  const st = E.newState('2026-12-26'); st.lessons['m0-1'] = '2026-12-26';
  assert.equal(g.call({ action: 'save', token, rev: 0, state: st, hist: [e, { kind: 'lesson', lesson: 'x', answers: [] }] }).hist, 1);
  const h = g.call({ action: 'history', token, kind: 'lesson' }); assert.equal(h.total, 1);
  const d = h.items[0].data; assert.equal(d.lesson, 'm0-1'); assert.equal(d.answers.length, 6);
  assert.deepEqual([d.answers[0].a, d.answers[0].ok, d.answers[1].ok, d.answers[4].ok], ['Nhóm 2, chưa phải nợ xấu', true, null, false]);
  assert.equal(g.call({ action: 'history', token, kind: 'quest' }).total, 0);
  assert.equal(g.call({ action: 'load', token }).state.lessons['m0-1'], '2026-12-26');
  const P = g.sheets.get('Player').data; P.splice(P.findIndex((r) => r && r[0] === 'lessons'), 1);
  assert.equal(Object.keys(g.call({ action: 'load', token }).state.lessons).length, 0);
});
console.log(`\n${pass} PASS`);
