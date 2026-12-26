#!/usr/bin/env node
// cli.mjs v2 — PO Banking Vocab Quest trên terminal / Claude Code (/eng). Tiến độ đọc/ghi qua API Apps Script (Google Sheet).
// Lõi: docs/engine.js · luật: RULES.md · cấu hình: .pvq-secret.json { "api": "https://script.google.com/macros/s/…/exec", "token": "…" } (gitignore)
// Lệnh: status | quest | answer <đ1> … | cau "<câu>" [--xp N] | noi --xp N | boss | boss-answer --essay "<bài>" <đ1> … |
//       boss --topic (boss chuyên đề Model Defense, RULES §5b) | nghi <YYYY-MM-DD> [<YYYY-MM-DD>] | play | log | check
//       history [--ai | --sai] [--n 10] (xem lại phiên trước: câu viết + nhận xét AI · thẻ hay sai)
//       buoi [<id>] [--n 1] (bài đã nộp của buổi học trên web — chỉ đọc)
//       init (đặt mã khoá lần đầu) | seed [--force] (nạp seed/ lên tab Deck + Stages) | seed-add [--before <id>] (chỉ thêm thẻ id mới, giữ Deck đang có) | ping
// Đáp án/câu có dấu nháy → --file <tệp> (mỗi dòng 1 đáp án) · --essay-file <tệp>. Thử nghiệm: PVQ_API=http://localhost:8787/api (server test/serve.mjs).
import { createRequire } from 'node:module';
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';

const HERE = dirname(fileURLToPath(import.meta.url));
const E = createRequire(import.meta.url)('./docs/engine.js');
const SECRET = process.env.PVQ_SECRET || join(HERE, '.pvq-secret.json');
const conf = existsSync(SECRET) ? JSON.parse(readFileSync(SECRET, 'utf8')) : {};
const API = process.env.PVQ_API || conf.api, TOKEN = process.env.PVQ_TOKEN || conf.token;

let args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); if (i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v; };
const flag = (name) => { const i = args.indexOf(name); if (i < 0) return false; args.splice(i, 1); return true; };
const today = E.localToday();
const fileArg = opt('--file'), essayFile = opt('--essay-file'), xpArg = opt('--xp'), nArg = opt('--n'), force = flag('--force'), topicFlag = flag('--topic'), beforeId = opt('--before');
const cmd = args.shift() || 'status';
if (fileArg) args = readFileSync(fileArg, 'utf8').replace(/\r/g, '').replace(/\n$/, '').split('\n');
if (essayFile) { const t = readFileSync(essayFile, 'utf8'); if (cmd === 'cau') args = [t]; else args.push('--essay', t); }

async function api(action, body = {}) {
  if (!API || !TOKEN) throw new Error(`Thiếu cấu hình API — tạo ${SECRET} dạng {"api": "…/exec", "token": "…"}`);
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, token: TOKEN, ...body }), redirect: 'follow' });
  if (!r.ok) throw new Error('API HTTP ' + r.status);
  const j = await r.json();
  if (!j.ok && !j.conflict) throw new Error(j.error || 'API lỗi không rõ');
  return j;
}

// Phiên: tải 1 lần → chạy lệnh trên state → lưu 1 lần (rev chống ghi đè với web)
let rev = 0, deck = null, st = null, sentTop = null, histQ = []; // histQ: mục lịch sử gửi kèm lần save tới (tab History)
const histOf = (kind, r, stage) => ({ kind, day: today, stage, score: r.score + '/' + r.total, items: r.results.map((x) => [x.id, x.result, x.input || '']) });
async function open() {
  const r = await api('load');
  rev = r.rev; deck = E.buildDeck(r.deck || [], r.stages || []);
  st = r.state || E.newState(today);
  sentTop = r.state && r.state.log && r.state.log.length ? r.state.log[0] : null;
  if (deck.errors.length) console.log('⚠ Kho từ trên Sheet có lỗi (dòng lỗi bị bỏ qua):\n- ' + deck.errors.slice(0, 10).join('\n- '));
  if (!deck.cards.length && cmd !== 'check') throw new Error('Tab Deck trống — chạy: node cli.mjs seed');
}
async function save() {
  const L = st.log || [];
  let n = sentTop == null ? L.length : L.indexOf(sentTop); if (n < 0) n = 0;
  const logs = L.slice(0, Math.min(n, 50)).reverse().map((l) => [l.slice(0, 10), 'event', l.slice(13)]);
  const r = await api('save', { rev, state: st, logs, hist: histQ });
  if (r.conflict) throw new Error('Sheet vừa được cập nhật ở nơi khác (web) — chạy lại lệnh để lấy bản mới.');
  rev = r.rev; sentTop = L[0] || null; histQ = [];
}

const bar = (v, max, w = 20) => { const f = Math.max(0, Math.min(w, Math.round(v / max * w))); return '█'.repeat(f) + '░'.repeat(w - f); };
const icon = { right: '✅', near: '🟡', wrong: '❌' };
function printStatus() {
  const s = E.summary(st, deck, today), lv = s.level;
  const xpLine = lv.to ? `${lv.xp}/${lv.to} XP ${bar(lv.xp - lv.from, lv.to - lv.from)}` : `${lv.xp} XP (cấp tối đa)`;
  console.log(`🎮 ${deck.season}`);
  console.log(`Cấp ${lv.n} · ${lv.title} — ${xpLine}`);
  console.log(`❤ HP ${s.hp}/100 ${bar(s.hp, 100)} · 🔥 chuỗi ${s.streak} ngày (kỷ lục ${s.bestStreak}) · 🛡 khiên ${s.shields}/2` + (s.revive ? ` · ⚠ HỒI SINH còn ${s.revive} nhiệm vụ (gấp đôi thẻ)` : ''));
  if (s.stageInfo) console.log(`🗺 Chặng ${s.stage}/${deck.stages.length} — ${s.stageInfo.name} · ${s.pace}\n   Lộ trình: ${s.stageInfo.roadmap} · 🎁 ${s.stageInfo.reward || '(chưa đặt phần thưởng — tab Stages)'}`);
  else console.log('🏁 Đã qua cả mùa!');
  console.log(`📚 Đã học ${s.seen}/${s.total} thẻ · thuộc chắc (hộp 5) ${s.mastered} · tới hạn hôm nay ${s.dueToday}` + (s.doneToday ? ' · ✔ đã xong nhiệm vụ hôm nay' : ' · ✖ CHƯA làm nhiệm vụ hôm nay'));
  const b = s.boss;
  if (!b.done) console.log(b.ready ? (b.retryAfter && today < b.retryAfter ? `👹 Boss khóa tới ${E.viDate(b.retryAfter)}` : '👹 BOSS ĐÃ MỞ — gõ: boss') : `👹 Boss: ${b.reason}`);
}
function promptLine(it) {
  if (it.type === 'learn') return `🆕 Thẻ mới: ${it.prompt.toUpperCase()} — ${it.hint}  → gõ lại cụm này`;
  if (it.type === 'cloze') return `✍ Điền: ${it.prompt}   (nghĩa: ${it.hint})`;
  return `🔁 "${it.prompt}" → ${it.hint}`;
}
function printEvents(events) {
  events.forEach((e) => console.log(e.kind === 'miss' ? `💔 ${E.viDate(e.day)} bỏ ngày: −${E.CFG.missPenalty} HP, chuỗi về 0` : e.kind === 'shield' ? `🛡 ${E.viDate(e.day)} bỏ ngày: khiên đỡ, giữ chuỗi` : `☠ HP về 0 → hồi sinh: ${E.CFG.reviveDays} nhiệm vụ gấp đôi thẻ`));
}
function printResults(r) {
  r.results.forEach((x, i) => {
    const line = `${i + 1}. ${icon[x.result]} ${x.input || '(bỏ trống)'}`;
    console.log(x.result === 'right' ? line : `${line}  → ${x.answer}  · ${x.example}${x.note ? '  💡 ' + x.note : ''}`);
  });
}

try {
  switch (cmd) {
    case 'ping': console.log(JSON.stringify(await api('ping'))); break;
    case 'aiinfo': console.log(JSON.stringify(await api('aiinfo'))); break;
    case 'review': { // phân tích câu/bài bằng Gemini (không cộng XP) — kiểm AI live
      const kind = flag('--boss') ? 'boss' : 'sentence', text = args.join(' ').replace(/^--essay\s*/, '');
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'review', token: TOKEN, kind, text, words: [] }), redirect: 'follow' }).then((x) => x.json());
      if (!r.ok) { console.log('⚠ ' + r.error + (r.code ? ' [' + r.code + ']' : '')); break; }
      const v = r.review;
      console.log(`🤖 ${r.model} · ${(r.ms / 1000).toFixed(1)}s · còn ${r.left} lượt — điểm ${v.score}/20
${v.summary}`);
      v.issues.forEach((x, i) => console.log(`  ${i + 1}. "${x.original}" → "${x.fix}" (${x.type}) — ${x.why}`));
      console.log(`✨ ${v.improved}
🎙 ${v.spoken}` + (v.vocab_tip ? `
💡 ${v.vocab_tip}` : '')); break;
    }
    case 'init': {
      if (!API || !TOKEN) throw new Error(`Điền ${SECRET} trước: {"api": "…/exec", "token": "<mã ≥ 12 ký tự>"}`);
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'init', token: TOKEN }), redirect: 'follow' }).then((x) => x.json());
      console.log(r.ok ? '✅ Đã đặt mã khoá + tạo 5 tab. Tiếp: node cli.mjs seed' : '⚠ ' + r.error); break;
    }
    case 'seed': {
      const tsv = readFileSync(join(HERE, 'seed/deck.tsv'), 'utf8'), stages = readFileSync(join(HERE, 'seed/stages.json'), 'utf8');
      const d = E.parseDeck(tsv, stages);
      if (d.errors.length) throw new Error('Seed có lỗi:\n- ' + d.errors.join('\n- '));
      const r = await api('seed', { force, deck: E.tsvToRows(tsv), stages: E.stagesToRows(stages) });
      console.log(`✅ Đã nạp ${r.deck} thẻ + ${r.stages} chặng (phần thưởng đã điền trên Sheet được giữ).`); break;
    }
    case 'seed-add': { // v2.2: thêm thẻ MỚI từ seed/deck.tsv (id chưa có trên Sheet) — giữ nguyên mọi dòng Deck đang có, sao lưu trước
      const r = await api('load'), have = new Set((r.deck || []).map((x) => String(x[0]).trim()));
      const add = E.tsvToRows(readFileSync(join(HERE, 'seed/deck.tsv'), 'utf8')).filter((x) => x[0].trim() && !have.has(x[0].trim()));
      if (!add.length) { console.log('Sheet đã có đủ thẻ trong seed — không thêm gì.'); break; }
      // --before <id>: chèn khối thẻ mới ngay trước dòng có id đó (thứ tự dòng = thứ tự ra thẻ mới), mặc định nối cuối
      const cur = r.deck || [], at = beforeId ? cur.findIndex((x) => String(x[0]).trim() === beforeId) : -1;
      if (beforeId && at < 0) throw new Error('Không thấy id ' + beforeId + ' trên Sheet — dừng, chưa ghi.');
      const merged = at < 0 ? cur.concat(add) : cur.slice(0, at).concat(add, cur.slice(at)), chk = E.buildDeck(merged, r.stages || []);
      if (chk.errors.length) throw new Error('Kho sau khi gộp có lỗi — dừng, chưa ghi:\n- ' + chk.errors.slice(0, 10).join('\n- '));
      const bdir = join(HERE, '.backup'); mkdirSync(bdir, { recursive: true });
      const bfile = join(bdir, `deck-${today}-${Date.now()}.json`); writeFileSync(bfile, JSON.stringify({ deck: r.deck, stages: r.stages }, null, 1));
      const w = await api('seed', { force: true, deck: merged, stages: r.stages || [] });
      console.log(`✅ Thêm ${add.length} thẻ (${add[0][0]} … ${add[add.length - 1][0]}) · Deck trên Sheet: ${(r.deck || []).length} → ${w.deck} thẻ · sao lưu: ${bfile}`); break;
    }
    case 'check': await open(); console.log(`Kho từ: ${deck.cards.length} thẻ · ${deck.stages.length} chặng · lỗi: ${deck.errors.length}`);
      deck.stages.forEach((s) => console.log(`  Chặng ${s.id} ${s.name}: ${E.stageCards(deck, s.id).length} thẻ · ${E.viDate(s.start)}–${E.viDate(s.end)} · thưởng: ${s.reward || '(chưa đặt)'}`)); break;
    case 'status': { await open(); const before = st.lastSettled, ev = E.settle(st, today); printEvents(ev); if (ev.length || st.lastSettled !== before || rev === 0) await save(); printStatus(); break; }
    case 'log': await open(); console.log(st.log.slice(0, 20).join('\n') || '(chưa có)'); break;
    case 'quest': {
      await open();
      const { quest, events } = E.buildQuest(st, deck, today); await save();
      printEvents(events);
      console.log(`\n📜 NHIỆM VỤ ${E.viDate(quest.day)} — ${quest.items.length} thẻ${quest.extra ? ' (luyện thêm, không còn thẻ tới hạn)' : ''}${st.revive ? ' · chế độ HỒI SINH' : ''}`);
      quest.items.forEach((it, i) => console.log(`${i + 1}. ${promptLine(it)}`));
      console.log(`\n✍ Câu thật (+${E.CFG.xp.sentence} XP): viết 1–2 câu về việc hôm nay, dùng: ${quest.words.map((w) => '"' + w + '"').join(' và ')}`);
      break;
    }
    case 'answer': {
      await open();
      const r = E.answerQuest(st, deck, today, args); histQ.push(histOf('quest', r, st.stage)); await save();
      printResults(r);
      console.log(`\nKết quả: ${r.score}/${r.total} đúng` + (r.firstToday ? ` · +${E.CFG.xp.quest} XP hoàn thành · +${E.CFG.questHeal} HP` : ' · (đã tính thưởng ngày trước đó)'));
      r.rewards.forEach((x) => console.log(x));
      console.log(`Câu thật còn chờ: dùng ${r.words.map((w) => '"' + w + '"').join(' và ')}`);
      printStatus(); break;
    }
    case 'cau': {
      await open();
      const text = args.join(' '), used = E.termsUsed(deck, text, deck.cards.filter((c) => c.stage <= st.stage));
      if (used.length < 2) { console.log(`Câu mới dùng ${used.length} từ của kho (${used.join(', ') || 'chưa có'}) — cần ≥ 2 để nhận thưởng.`); break; }
      const r = E.bonus(st, today, 'sentence', xpArg == null ? E.CFG.xp.sentence : +xpArg); if (r.ok) await save();
      console.log(r.ok ? `✍ +${r.xp} XP câu thật (dùng: ${used.join(', ')})` : r.msg); break;
    }
    case 'noi': { await open(); const r = E.bonus(st, today, 'speak', +(xpArg || 0)); if (r.ok) await save(); console.log(r.ok ? `🎙 +${r.xp} XP bài nói` : r.msg); break; }
    case 'boss': {
      await open();
      const q = topicFlag ? E.startTopicBoss(st, deck, today) : E.startBoss(st, deck, today); await save();
      console.log(q.topic ? `👹 BOSS CHUYÊN ĐỀ — ${E.TOPIC_BOSS.name} · ${q.items.length} câu, cần ≥ ${Math.ceil(q.items.length * E.CFG.bossPass)} đúng + bài viết dùng ≥ ${E.CFG.bossMinTerms} thuật ngữ chuyên đề`
        : `👹 BOSS CHẶNG ${q.stage} — ${q.items.length} câu, cần ≥ ${Math.ceil(q.items.length * E.CFG.bossPass)} đúng + bài viết dùng ≥ ${E.CFG.bossMinTerms} từ của chặng`);
      q.items.forEach((it, i) => console.log(`${i + 1}. ${promptLine(it)}`));
      console.log(`\n✍ Bài viết boss: ${q.prompt}`); break;
    }
    case 'boss-answer': {
      await open();
      const essay = opt('--essay') || '';
      const stg = st.pending && st.pending.stage, r = E.answerBoss(st, deck, today, args, essay); histQ.push(histOf('boss-quiz', r, stg)); await save();
      printResults(r);
      console.log(`\nTrắc nghiệm ${r.score}/${r.total} (cần ${r.needScore}) ${r.quizOk ? '✅' : '❌'} · Bài viết dùng ${r.used.length} từ (cần ${r.needTerms}) ${r.essayOk ? '✅' : '❌'}: ${r.used.join(', ')}`);
      console.log(r.win ? r.rewards.join('\n') : `💀 Thua${r.topic ? ' boss chuyên đề' : ''} — đánh lại từ ${E.viDate(r.retryAfter)}. Ôn thẻ sai trong nhiệm vụ ngày.`);
      printStatus(); break;
    }
    case 'chude': { // v2.4: danh sách chủ đề chuyên đề · chude <id> → mở lượt học riêng chủ đề (RULES §1b)
      await open();
      if (!args[0]) {
        const gs = E.topicGroups(st, deck, today);
        console.log(`📚 ${E.TOPIC_NAME} — ${gs.length} chủ đề (gõ: chude <id>)`);
        gs.forEach((g) => console.log(`  ${g.id.padEnd(9)} ${bar(g.seen, g.total, 10)} ${String(g.seen).padStart(2)}/${g.total} · thuộc ${g.strong}${g.due ? ` · ${g.due} tới hạn` : ''} — ${g.part} · ${g.name}${g.when ? ' (' + g.when + ')' : ''}`));
        break;
      }
      const q = E.startTopicStudy(st, deck, today, args[0]); await save();
      console.log(`\n📖 CHỦ ĐỀ ${q.name} — ${q.items.length} thẻ${q.practice ? ' (luyện lại, không còn thẻ tới hạn/mới)' : ''} · không thay nhiệm vụ ngày`);
      q.items.forEach((it, i) => console.log(`${i + 1}. ${promptLine(it)}`));
      break;
    }
    case 'chude-answer': {
      await open();
      const r = E.answerTopic(st, deck, today, args); histQ.push(histOf('quest', r, 'Chủ đề · ' + r.name)); await save();
      printResults(r);
      console.log(`\nChủ đề ${r.name}: ${r.score}/${r.total} đúng · đã học ${r.progress.seen}/${r.progress.total}, thuộc ${r.progress.strong}`);
      r.rewards.forEach((x) => console.log(x));
      if (!st.doneDays.includes(today)) console.log('⚠ Chưa làm nhiệm vụ ngày — lượt chủ đề không giữ chuỗi.');
      break;
    }
    case 'nghi': await open(); E.addPause(st, today, args[0], args[1] || args[0]); await save(); console.log(`🏖 Đã đặt nghỉ ${args[0]} → ${args[1] || args[0]} (không mất HP, không tính chuỗi).`); break;
    case 'play': await open(); await play(); break;
    case 'history': await history(); break;
    case 'buoi': { // v2.5: đọc bài đã nộp của buổi học (chỉ đọc, không quyết toán ngày) — /hoc dùng để chấm
      const r = await api('history', { kind: 'lesson', limit: 100 });
      const list = r.items.filter((x) => !args[0] || x.data.lesson === args[0]).slice(0, +(nArg || 1));
      if (!list.length) console.log('(chưa có bài nộp' + (args[0] ? ' cho ' + args[0] : '') + ')');
      for (const it of list) {
        console.log(`\n📘 ${it.data.lesson} · ${it.stage} · nộp ${it.time} · câu máy chấm ${it.score}`);
        for (const x of it.data.answers || []) console.log(`  [${x.id}] ${x.q}\n     → ${x.a || '(bỏ trống)'}${x.ok === null ? '' : x.ok ? '  ✅' : '  ❌'}`);
      }
      break;
    }
    default: console.log('Lệnh không rõ: ' + cmd + '\nDùng: status | quest | answer … | cau "…" | noi --xp N | boss | boss-answer --essay "…" … | chude [id] | chude-answer … | nghi | play | log | check | history [--ai|--sai] [--n N] | buoi [id] [--n N] | init | seed | ping');
  }
} catch (e) { console.log('⚠ ' + e.message); process.exitCode = 1; }

// Chơi tương tác trong cửa sổ PowerShell/terminal thật (không dùng trong Bash của Claude Code)
// Lịch sử (tab History): --ai = câu viết + nhận xét AI · --sai = thẻ hay sai · mặc định tất cả. /eng dùng để ôn lại.
async function history() {
  const ai = flag('--ai'), sai = flag('--sai'), n = Math.max(1, +(nArg || (sai ? 100 : 10)));
  const r = await api('history', { kind: sai ? 'quest' : ai ? 'ai' : 'all', limit: n });
  if (!r.items.length) { console.log('(chưa có lịch sử — bắt đầu ghi từ web v2.1)'); return; }
  const ld = await api('load'); const dk = E.buildDeck(ld.deck || [], ld.stages || []);
  const term = (id) => (dk.byId[id] ? dk.byId[id].terms[0] : id);
  if (sai) {
    const agg = new Map();
    for (const it of r.items) for (const [id, res, inp] of it.data.items || []) {
      const a = agg.get(id) || { seen: 0, miss: 0, last: '', day: '' }; a.seen++;
      if (res !== 'right') { a.miss++; if (!a.day) { a.day = it.day; a.last = inp; } }
      agg.set(id, a);
    }
    const list = [...agg].filter(([, a]) => a.miss).sort((x, y) => y[1].miss - x[1].miss).slice(0, 30);
    console.log(`🔁 ${list.length} thẻ hay sai trong ${r.items.length} phiên gần nhất:`);
    list.forEach(([id, a]) => console.log(`  ${a.miss}/${a.seen}× ${term(id)} — ${dk.byId[id] ? dk.byId[id].vi : ''} (gần nhất ${E.viDate(a.day)}${a.last ? ', gõ: "' + a.last + '"' : ''})`));
    return;
  }
  console.log(`📚 ${r.items.length}/${r.total} mục mới nhất`);
  for (const it of r.items) {
    if (it.kind === 'quest' || it.kind === 'boss-quiz') {
      const miss = (it.data.items || []).filter((x) => x[1] !== 'right').map((x) => term(x[0]));
      console.log(`\n${E.viDate(it.day)} · ${it.kind === 'quest' ? 'Nhiệm vụ' : 'Boss trắc nghiệm'} ${it.score} đúng` + (miss.length ? ` · sai: ${miss.join(', ')}` : ''));
      continue;
    }
    if (it.kind === 'lesson') { console.log(`\n${E.viDate(it.day)} · Buổi học ${it.stage} · ${it.score} (chi tiết: buoi ${it.data.lesson})`); continue; }
    const v = it.data.review || {};
    console.log(`\n${E.viDate(it.day)} · ${it.kind === 'boss' ? 'Bài boss' : 'Câu thật'} · AI ${v.score}/20${v.rubric ? ` (ND ${v.rubric.content} · CT ${v.rubric.structure} · NN ${v.rubric.language} · TP ${v.rubric.impact})` : ''}`);
    console.log(`  ✍ ${it.text}`);
    (v.issues || []).forEach((x, i) => console.log(`  ${i + 1}. "${x.original}" → "${x.fix}" — ${x.why}`));
    if (v.improved) console.log(`  ✨ ${v.improved}`);
    if (v.spoken && v.spoken !== v.improved) console.log(`  🎙 ${v.spoken}`);
    if (v.vocab_tip) console.log(`  💡 ${v.vocab_tip}`);
  }
}

async function play() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q) => new Promise((res) => rl.question(q, res));
  const { quest, events } = E.buildQuest(st, deck, today); await save();
  printEvents(events); printStatus();
  console.log(`\n📜 ${quest.items.length} thẻ — gõ đáp án rồi Enter (bỏ trống = không nhớ)\n`);
  const inputs = [];
  for (const [i, it] of quest.items.entries()) {
    const a = await ask(`${i + 1}. ${promptLine(it)}\n   > `);
    const g = E.gradeItem(deck, it, a);
    console.log(g.result === 'right' ? '   ✅' : `   ${icon[g.result]} ${g.answer} · ${g.example}`);
    inputs.push(a);
  }
  const r = E.answerQuest(st, deck, today, inputs); histQ.push(histOf('quest', r, st.stage)); await save();
  console.log(`\nKết quả ${r.score}/${r.total}` + (r.firstToday ? ` · +${E.CFG.xp.quest} XP` : ''));
  r.rewards.forEach((x) => console.log(x));
  const s = await ask(`\n✍ Câu thật — viết 1–2 câu dùng ${r.words.map((w) => '"' + w + '"').join(' và ')} (Enter để bỏ qua):\n> `);
  if (s.trim()) {
    const used = E.termsUsed(deck, s, deck.cards.filter((c) => c.stage <= st.stage));
    if (used.length >= 2) { const b = E.bonus(st, today, 'sentence', E.CFG.xp.sentenceAuto); if (b.ok) await save(); console.log(b.ok ? `+${b.xp} XP (tự chấm). Dán câu vào Claude /eng để được chấm sâu.` : b.msg); }
    else console.log('Câu chưa dùng đủ 2 từ của kho.');
  }
  rl.close();
}
