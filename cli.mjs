#!/usr/bin/env node
// cli.mjs — PO Banking Vocab Quest trên terminal / Claude Code (/eng). Lõi: src/engine.js · luật: RULES.md
// Lệnh: status | quest | answer <đ1> <đ2> … | cau "<câu>" [--xp N] | noi --xp N | boss | boss-answer --essay "<bài>" <đ1> … |
//       nghi <YYYY-MM-DD> <YYYY-MM-DD> | play | log | check | export <file> | import <file>     (thêm --today YYYY-MM-DD để thử)
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, existsSync, renameSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';

const HERE = dirname(fileURLToPath(import.meta.url));
const E = createRequire(import.meta.url)('./src/engine.js');
const STATE = process.env.PVQ_STATE || join(HERE, 'state.json');

let args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); if (i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v; };
const today = opt('--today') || E.localToday();
// --file <tệp>: mỗi dòng 1 đáp án (dòng trống = bỏ trống) · --essay-file <tệp>: bài viết boss / câu thật — tránh lỗi dấu nháy khi gọi từ shell
const fileArg = opt('--file'), essayFile = opt('--essay-file'), xpArg = opt('--xp');
const cmd = args.shift() || 'status';
if (fileArg) args = readFileSync(fileArg, 'utf8').replace(/\r/g, '').replace(/\n$/, '').split('\n');
if (essayFile) { const t = readFileSync(essayFile, 'utf8'); if (cmd === 'cau') args = [t]; else args.push('--essay', t); }

const deck = E.parseDeck(readFileSync(join(HERE, 'deck/deck.tsv'), 'utf8'), readFileSync(join(HERE, 'deck/stages.json'), 'utf8'));
if (deck.errors.length) { console.log('⚠ Kho từ có lỗi:\n- ' + deck.errors.join('\n- ')); if (cmd !== 'check') process.exit(1); }

const load = () => existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : E.newState(today);
const save = (st) => { const tmp = STATE + '.tmp'; writeFileSync(tmp, JSON.stringify(st, null, 1), 'utf8'); renameSync(tmp, STATE); };
const bar = (v, max, w = 20) => { const f = Math.max(0, Math.min(w, Math.round(v / max * w))); return '█'.repeat(f) + '░'.repeat(w - f); };
const icon = { right: '✅', near: '🟡', wrong: '❌' };

function printStatus(st) {
  const s = E.summary(st, deck, today), lv = s.level;
  const xpLine = lv.to ? `${lv.xp}/${lv.to} XP ${bar(lv.xp - lv.from, lv.to - lv.from)}` : `${lv.xp} XP (cấp tối đa)`;
  console.log(`🎮 ${deck.season}`);
  console.log(`Cấp ${lv.n} · ${lv.title} — ${xpLine}`);
  console.log(`❤ HP ${s.hp}/100 ${bar(s.hp, 100)} · 🔥 chuỗi ${s.streak} ngày (kỷ lục ${s.bestStreak}) · 🛡 khiên ${s.shields}/2` + (s.revive ? ` · ⚠ HỒI SINH còn ${s.revive} nhiệm vụ (gấp đôi thẻ)` : ''));
  if (s.stageInfo) {
    console.log(`🗺 Chặng ${s.stage}/8 — ${s.stageInfo.name} · ${s.pace}`);
    console.log(`   Lộ trình: ${s.stageInfo.roadmap}`);
  } else console.log('🏁 Đã qua cả 8 chặng Mùa 1!');
  console.log(`📚 Đã học ${s.seen}/${s.total} thẻ · thuộc chắc (hộp 5) ${s.mastered} · tới hạn hôm nay ${s.dueToday}` + (s.doneToday ? ' · ✔ đã xong nhiệm vụ hôm nay' : ' · ✖ CHƯA làm nhiệm vụ hôm nay'));
  const b = s.boss;
  if (!b.done) console.log(b.ready ? (b.retryAfter && today < b.retryAfter ? `👹 Boss khóa tới ${E.viDate(b.retryAfter)}` : '👹 BOSS ĐÃ MỞ — gõ: boss') : `👹 Boss: ${b.reason}`);
}
function printQuest(q, st) {
  console.log(`\n📜 NHIỆM VỤ ${E.viDate(q.day)} — ${q.items.length} thẻ${q.extra ? ' (luyện thêm, không còn thẻ tới hạn)' : ''}${st.revive ? ' · chế độ HỒI SINH' : ''}`);
  q.items.forEach((it, i) => console.log(`${i + 1}. ${promptLine(it)}`));
  console.log(`\n✍ Câu thật (+${E.CFG.xp.sentence} XP): viết 1–2 câu về việc hôm nay, dùng: ${q.words.map((w) => '"' + w + '"').join(' và ')}`);
}
function promptLine(it) {
  if (it.type === 'learn') return `🆕 Thẻ mới: ${it.prompt.toUpperCase()} — ${it.hint}  → gõ lại cụm này`;
  if (it.type === 'cloze') return `✍ Điền: ${it.prompt}   (nghĩa: ${it.hint})`;
  return `🔁 "${it.prompt}" → ${it.hint}`;
}
function printResults(r) {
  r.results.forEach((x, i) => {
    const line = `${i + 1}. ${icon[x.result]} ${x.input || '(bỏ trống)'}`;
    console.log(x.result === 'right' ? line : `${line}  → ${x.answer}  · ${x.example}${x.note ? '  💡 ' + x.note : ''}`);
  });
}

const st = load();
try {
  switch (cmd) {
    case 'status': E.settle(st, today); save(st); printStatus(st); break;
    case 'quest': {
      const { quest, events } = E.buildQuest(st, deck, today); save(st);
      events.forEach((e) => console.log(e.kind === 'miss' ? `💔 ${E.viDate(e.day)} bỏ ngày: −${E.CFG.missPenalty} HP, chuỗi về 0` : e.kind === 'shield' ? `🛡 ${E.viDate(e.day)} bỏ ngày: khiên đỡ, giữ chuỗi` : `☠ HP về 0 → hồi sinh: ${E.CFG.reviveDays} nhiệm vụ gấp đôi thẻ`));
      printQuest(quest, st); break;
    }
    case 'answer': {
      const r = E.answerQuest(st, deck, today, args); save(st);
      printResults(r);
      console.log(`\nKết quả: ${r.score}/${r.total} đúng` + (r.firstToday ? ` · +${E.CFG.xp.quest} XP hoàn thành · +${E.CFG.questHeal} HP` : ' · (đã tính thưởng ngày trước đó)'));
      r.rewards.forEach((x) => console.log(x));
      console.log(`Câu thật còn chờ: dùng ${r.words.map((w) => '"' + w + '"').join(' và ')}`);
      printStatus(st); break;
    }
    case 'cau': {
      const xp = xpArg; const text = args.join(' ');
      const pool = deck.cards.filter((c) => c.stage <= st.stage);
      const used = E.termsUsed(deck, text, pool);
      if (used.length < 2) { console.log(`Câu mới dùng ${used.length} từ của kho (${used.join(', ') || 'chưa có'}) — cần ≥ 2 để nhận thưởng.`); break; }
      const r = E.bonus(st, today, 'sentence', xp == null ? E.CFG.xp.sentence : +xp); save(st);
      console.log(r.ok ? `✍ +${r.xp} XP câu thật (dùng: ${used.join(', ')})` : r.msg); break;
    }
    case 'noi': { const r = E.bonus(st, today, 'speak', +(xpArg || 0)); save(st); console.log(r.ok ? `🎙 +${r.xp} XP bài nói` : r.msg); break; }
    case 'boss': {
      const q = E.startBoss(st, deck, today); save(st);
      console.log(`👹 BOSS CHẶNG ${q.stage} — ${q.items.length} câu, cần ≥ ${Math.ceil(q.items.length * E.CFG.bossPass)} đúng + bài viết dùng ≥ ${E.CFG.bossMinTerms} từ của chặng`);
      q.items.forEach((it, i) => console.log(`${i + 1}. ${promptLine(it)}`));
      console.log(`\n✍ Bài viết boss: ${q.prompt}`); break;
    }
    case 'boss-answer': {
      const essay = opt('--essay') || '';
      const r = E.answerBoss(st, deck, today, args, essay); save(st);
      printResults(r);
      console.log(`\nTrắc nghiệm ${r.score}/${r.total} (cần ${r.needScore}) ${r.quizOk ? '✅' : '❌'} · Bài viết dùng ${r.used.length} từ (cần ${r.needTerms}) ${r.essayOk ? '✅' : '❌'}: ${r.used.join(', ')}`);
      console.log(r.win ? r.rewards.join('\n') : `💀 Thua — đánh lại từ ${E.viDate(r.retryAfter)}. Ôn thẻ sai trong nhiệm vụ ngày.`);
      printStatus(st); break;
    }
    case 'nghi': E.addPause(st, today, args[0], args[1] || args[0]); save(st); console.log(`🏖 Đã đặt nghỉ ${args[0]} → ${args[1] || args[0]} (không mất HP, không tính chuỗi).`); break;
    case 'log': E.settle(st, today); save(st); console.log(st.log.slice(0, 20).join('\n') || '(chưa có)'); break;
    case 'check': console.log(`Kho từ: ${deck.cards.length} thẻ · ${deck.stages.length} chặng · lỗi: ${deck.errors.length}`);
      deck.stages.forEach((s) => console.log(`  Chặng ${s.id} ${s.name}: ${E.stageCards(deck, s.id).length} thẻ · ${E.viDate(s.start)}–${E.viDate(s.end)} · thưởng: ${s.reward}`)); break;
    case 'export': copyFileSync(STATE, args[0]); console.log('Đã xuất tiến độ → ' + args[0]); break;
    case 'import': {
      const inc = JSON.parse(readFileSync(args[0], 'utf8'));
      if (!inc.cards || inc.version !== 1) throw new Error('File không phải tiến độ PO Vocab Quest.');
      if (existsSync(STATE)) copyFileSync(STATE, STATE + '.bak');
      if (inc.updatedAt < st.updatedAt) console.log(`⚠ File nhập cũ hơn (${inc.updatedAt} < ${st.updatedAt}) — vẫn nhập; bản cũ giữ ở state.json.bak`);
      save(inc); console.log('Đã nhập tiến độ.'); printStatus(inc); break;
    }
    case 'play': await play(); break;
    default: console.log('Lệnh không rõ: ' + cmd + '\nDùng: status | quest | answer … | cau "…" | boss | boss-answer --essay "…" … | nghi | play | log | check | export | import');
  }
} catch (e) { console.log('⚠ ' + e.message); process.exitCode = 1; }

// Chơi tương tác trong cửa sổ PowerShell/terminal thật (không dùng trong Bash của Claude Code)
async function play() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q) => new Promise((res) => rl.question(q, res));
  const { quest } = E.buildQuest(st, deck, today); save(st);
  printStatus(st);
  console.log(`\n📜 ${quest.items.length} thẻ — gõ đáp án rồi Enter (bỏ trống = không nhớ)\n`);
  const inputs = [];
  for (const [i, it] of quest.items.entries()) {
    const head = `${i + 1}. ${promptLine(it)}`;
    const a = await ask(head + '\n   > ');
    const g = E.gradeItem(deck, it, a);
    console.log(g.result === 'right' ? '   ✅' : `   ${icon[g.result]} ${g.answer} · ${g.example}`);
    inputs.push(a);
  }
  const r = E.answerQuest(st, deck, today, inputs); save(st);
  console.log(`\nKết quả ${r.score}/${r.total}` + (r.firstToday ? ` · +${E.CFG.xp.quest} XP` : ''));
  r.rewards.forEach((x) => console.log(x));
  const s = await ask(`\n✍ Câu thật — viết 1–2 câu dùng ${r.words.map((w) => '"' + w + '"').join(' và ')} (Enter để bỏ qua):\n> `);
  if (s.trim()) {
    const used = E.termsUsed(deck, s, deck.cards.filter((c) => c.stage <= st.stage));
    if (used.length >= 2) { const b = E.bonus(st, today, 'sentence', E.CFG.xp.sentenceAuto); save(st); console.log(b.ok ? `+${b.xp} XP (tự chấm). Dán câu vào Claude /eng để được chấm sâu.` : b.msg); }
    else console.log('Câu chưa dùng đủ 2 từ của kho.');
  }
  rl.close();
}
