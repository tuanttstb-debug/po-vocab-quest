/* engine.js — lõi PO Banking Vocab Quest (UMD: chạy cả Node CLI lẫn HTML offline).
 * Luật chơi: ../RULES.md — đổi luật thì sửa RULES.md trước, rồi sửa CFG/hàm ở đây, chạy test/core.mjs.
 * Thuần: không đọc file, không dùng Date.now() trong logic (ngày truyền vào dạng 'YYYY-MM-DD'). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PVQ = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CFG = {
    newPerDay: 5, reviewCap: 10, reviveReviewCap: 20, reviveNew: 3, extraPractice: 5,
    backlogAt: 20, backlogNew: 2, topicNewPerDay: 2, topicNewSlow: 1, // v2.2: tồn thẻ · chuyên đề (stage 0)
    hpMax: 100, missPenalty: 10, questHeal: 5, reviveDays: 2, reviveHp: 50,
    restDays: [0],            // 0 = Chủ nhật: nghỉ không bị phạt
    shieldEvery: 7, shieldMax: 2,
    boxDays: [0, 1, 2, 4, 8, 16], // hộp 1..5 → số ngày tới lần ôn sau
    bossReadyBox: 3, bossReadyShare: 0.7, bossPass: 0.8, bossRetryDays: 2, bossMinTerms: 6,
    pauseMaxDays: 14,
    topicStudyMax: 10, topicStudyNew: 5, // v2.4: lượt "Học chủ đề" — tối đa 10 thẻ, trong đó tối đa 5 thẻ mới
    xp: { right: 10, near: 5, wrong: -2, quest: 20, sentence: 20, sentenceAuto: 10, speak: 30, boss: 100 }
  };
  var TOPIC_NAME = 'Chuyên đề · Mô hình rủi ro & Cảnh báo sớm'; // kho stage 0 — luôn mở
  var TOPIC_BOSS = { name: 'Model Defense', minSeen: 30, readyShare: 0.7, maxItems: 30,
    prompt: 'Walk me through how you would build, validate and monitor an early warning model for corporate credit. Cover the target definition, data and features, model choice, how you set the alert threshold, and how you keep the model honest after go-live. (200–250 words)' };
  // v2.4: nhóm chủ đề trong kho chuyên đề (RULES §1b) — theo dải id, không thêm cột Deck. Thẻ ngoài dải → nhóm "Thẻ khác".
  var TOPIC_GROUPS = [
    { id: 'tin-dung', part: 'Nhập môn', name: 'Tín dụng & nợ xấu', from: 'N-01', to: 'N-08', when: 'Tuần 0 · 21–22/12' },
    { id: 'thong-ke', part: 'Nhập môn', name: 'Thống kê nền', from: 'N-09', to: 'N-20', when: 'Tuần 0 · 23–24/12' },
    { id: 'hoc-may', part: 'Nhập môn', name: 'Học máy nền', from: 'N-21', to: 'N-25', when: 'Tuần 0 · 25/12' },
    { id: 'van-hanh', part: 'Nhập môn', name: 'Vận hành cảnh báo', from: 'N-26', to: 'N-29', when: 'Tuần 0 · 25–26/12' },
    { id: 'ews', part: 'Chuyên sâu', name: 'Dấu hiệu cảnh báo sớm', from: 'T-01', to: 'T-06', when: 'GĐ1 · ôn lại' },
    { id: 'hoi-quy', part: 'Chuyên sâu', name: 'M2 · Hồi quy', from: 'T-07', to: 'T-12', when: 'Tuần 1 · 28/12' },
    { id: 'logistic', part: 'Chuyên sâu', name: 'M3 · Logistic, WoE/IV & nhãn', from: 'T-13', to: 'T-24', when: 'Tuần 2 · 04/01' },
    { id: 'danh-gia', part: 'Chuyên sâu', name: 'M4 · Đánh giá & ngưỡng', from: 'T-25', to: 'T-36', when: 'Tuần 3 · 11/01' },
    { id: 'cay', part: 'Chuyên sâu', name: 'M5 · Cây, boosting & giải thích', from: 'T-37', to: 'T-42', when: 'Tuần 4 · 18/01' },
    { id: 'theo-doi', part: 'Chuyên sâu', name: 'M6 · Theo dõi & quản trị', from: 'T-43', to: 'T-50', when: 'Tuần 5 · 25/01' }
  ];
  var LEVELS = [
    { xp: 0, t: 'Intern' }, { xp: 150, t: 'Analyst' }, { xp: 400, t: 'Associate PO' },
    { xp: 800, t: 'Product Owner' }, { xp: 1300, t: 'Senior PO' }, { xp: 2000, t: 'Lead PO' },
    { xp: 3000, t: 'Head of Product' }, { xp: 4500, t: 'Chief Product Officer' }
  ];

  // ───────── ngày ─────────
  function toDate(s) { var p = s.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  function fmt(d) { return d.toISOString().slice(0, 10); }
  function addDays(s, n) { var d = toDate(s); d.setUTCDate(d.getUTCDate() + n); return fmt(d); }
  function diffDays(a, b) { return Math.round((toDate(b) - toDate(a)) / 86400000); } // b - a
  function weekday(s) { return toDate(s).getUTCDay(); }
  function localToday() { var d = new Date(); return fmt(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))); }
  function viDate(s) { var p = s.split('-'); return p[2] + '/' + p[1]; }

  // ───────── kho từ ─────────
  // TSV hạt giống (seed/deck.tsv) → mảng dòng [id, stage, term, vi, example, note] — bỏ tiêu đề + dòng chú thích '#'
  function tsvToRows(tsv) {
    return String(tsv).replace(/\r/g, '').split('\n').slice(1)
      .filter(function (l) { return l.trim() && l.charAt(0) !== '#'; })
      .map(function (l) { var c = l.split('\t'); while (c.length < 6) c.push(''); return c.slice(0, 6); });
  }
  // stages.json hạt giống → mảng dòng [id, name, start, end, roadmap, boss, reward] (đúng cột tab Stages)
  var STAGE_COLS = ['id', 'name', 'start', 'end', 'roadmap', 'boss', 'reward'];
  function stagesToRows(json) {
    var s = typeof json === 'string' ? JSON.parse(json) : json;
    return s.stages.map(function (g) { return STAGE_COLS.map(function (k) { return String(g[k] == null ? '' : g[k]); }); });
  }
  function parseDeck(tsv, stagesJson) {
    var s = typeof stagesJson === 'string' ? JSON.parse(stagesJson) : stagesJson;
    return buildDeck(tsvToRows(tsv), stagesToRows(s), s.season);
  }
  // Dựng kho từ từ dòng (đọc từ Sheet tab Deck + Stages, hoặc từ seed)
  function buildDeck(rows, stageRows, season) {
    var cards = [], errors = [], ids = {};
    rows.forEach(function (c, idx) {
      var i = idx + 1; // số dòng dữ liệu (dòng Sheet = i + 1)
      c = c.map(function (x) { return String(x == null ? '' : x); });
      if (!c.join('').trim()) return;
      if (c.length < 5 || !c[4]) { errors.push('Dòng ' + (i + 1) + ': thiếu cột (cần id, stage, term, vi, example)'); return; }
      var m = /\[\[(.+?)\]\]/.exec(c[4]);
      var card = { id: c[0].trim(), stage: +c[1], terms: c[2].split('|').map(function (x) { return x.trim(); }).filter(Boolean),
        vi: c[3].trim(), example: c[4].trim(), note: (c[5] || '').trim(), cloze: m ? m[1] : null };
      if (!card.id || ids[card.id]) errors.push('Dòng ' + (i + 1) + ': id trống hoặc trùng "' + card.id + '"');
      if (!/^\d+$/.test(c[1].trim())) errors.push('Dòng ' + (i + 1) + ': stage không hợp lệ (0 = chuyên đề, 1..n = chặng)');
      if (!card.cloze) errors.push('Dòng ' + (i + 1) + ' (' + card.id + '): ví dụ thiếu [[...]]');
      if (!card.terms.length) errors.push('Dòng ' + (i + 1) + ': term trống');
      ids[card.id] = 1; cards.push(card);
    });
    var stages = stageRows.filter(function (r) { return String(r[0]).trim(); }).map(function (r) {
      var g = {}; STAGE_COLS.forEach(function (k, j) { g[k] = String(r[j] == null ? '' : r[j]).trim(); }); g.id = +g.id; return g;
    }).sort(function (a, b) { return a.id - b.id; });
    if (!stages.length) errors.push('Chưa có chặng nào (tab Stages trống)');
    var byId = {}; cards.forEach(function (c) { byId[c.id] = c; });
    return { cards: cards, byId: byId, stages: stages, season: season || 'Mùa 1 — PO Banking Vocab Quest', errors: errors };
  }
  function stageCards(deck, n) { return deck.cards.filter(function (c) { return c.stage === n; }); }
  function stageInfo(deck, n) { return deck.stages.filter(function (s) { return s.id === n; })[0] || null; }

  // ───────── chấm ─────────
  function norm(s) {
    return String(s || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/[–—-]/g, ' ')
      .replace(/[^a-z0-9' ]+/g, ' ').replace(/\b(a|an|the)\b/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function lev(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length, prev = [], cur, i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur = [i];
      for (j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  function answersOf(card, type) {
    var list = card.terms.slice();
    if (type === 'cloze' && card.cloze) list.unshift(card.cloze);
    return list;
  }
  function grade(input, answers) {
    var x = norm(input);
    if (!x) return 'wrong';
    var best = Infinity;
    for (var i = 0; i < answers.length; i++) {
      var a = norm(answers[i]);
      if (x === a) return 'right';
      var d = lev(x, a), tol = a.length >= 10 ? 2 : (a.length >= 4 ? 1 : 0);
      if (d <= tol && d < best) best = d;
    }
    return best < Infinity ? 'near' : 'wrong';
  }
  function hintOf(term, level) {
    // level 2: chữ đầu + gạch theo độ dài · level 1: chỉ chữ đầu mỗi từ + số từ
    var words = term.split(' ');
    if (level === 2) return words.map(function (w) { return w.charAt(0) + w.slice(1).replace(/[a-z0-9]/gi, '_'); }).join(' ');
    return words.map(function (w) { return w.charAt(0) + '…'; }).join(' ') + ' (' + words.length + ' từ)';
  }
  function clozeText(card) { return card.example.replace(/\[\[(.+?)\]\]/, function (_, w) { return w.charAt(0) + '_____'; }); }
  function plainExample(card) { return card.example.replace(/\[\[(.+?)\]\]/g, '$1'); }

  function makeItem(card, cs, mode) {
    var box = cs ? cs.box : 0, seen = cs ? cs.seen : 0, type, prompt, hint;
    if (mode === 'boss') type = seen % 2 ? 'cloze' : 'vi2en';
    else if (!cs) type = 'learn'; // thẻ mới: nhìn từ + nghĩa + ví dụ rồi gõ lại (kiểu qwerty-learner)
    else type = box >= 3 && (box + seen) % 2 === 0 ? 'cloze' : 'vi2en';
    if (type === 'learn') { prompt = card.terms[0]; hint = card.vi + ' · ' + plainExample(card); }
    else if (type === 'cloze') { prompt = clozeText(card); hint = card.vi; }
    else { prompt = card.vi; hint = hintOf(card.terms[0], mode === 'boss' || box >= 3 ? 1 : 2); }
    return { id: card.id, type: type, prompt: prompt, hint: hint, isNew: !cs };
  }
  function gradeItem(deck, item, input) {
    var card = deck.byId[item.id];
    var r = grade(input, answersOf(card, 'cloze')); // chấp nhận cả dạng gốc lẫn dạng chia trong câu ví dụ
    return { id: item.id, input: input, result: r, answer: item.type === 'cloze' ? card.cloze : card.terms[0],
      example: plainExample(card), note: card.note, vi: card.vi };
  }

  // ───────── trạng thái ─────────
  function newState(today) {
    return { version: 1, createdAt: today, updatedAt: today, stage: 1, xp: 0, hp: CFG.hpMax, streak: 0, bestStreak: 0,
      shields: 0, revive: 0, lastSettled: addDays(today, -1), doneDays: [], bonusDays: {}, pauses: [], cards: {},
      cleared: [], boss: { retryAfter: null }, pending: null, log: [], lessons: {} };
  }
  function level(xp) {
    var i = 0; while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].xp) i++;
    var next = LEVELS[i + 1];
    return { n: i + 1, title: LEVELS[i].t, xp: xp, from: LEVELS[i].xp, to: next ? next.xp : null };
  }
  function addXp(st, n) { st.xp = Math.max(0, st.xp + n); }
  function isPaused(st, d) { return st.pauses.some(function (p) { return d >= p.from && d <= p.to; }); }
  function logEv(st, day, text) { st.log.unshift(day + ' · ' + text); if (st.log.length > 60) st.log.length = 60; }

  // Quyết toán các ngày đã qua (từ lastSettled+1 tới hôm qua): bỏ ngày → khiên hoặc mất HP.
  function settle(st, today) {
    var ev = [], d = addDays(st.lastSettled, 1);
    while (d < today) {
      if (st.doneDays.indexOf(d) < 0 && CFG.restDays.indexOf(weekday(d)) < 0 && !isPaused(st, d)) {
        if (st.shields > 0) { st.shields--; ev.push({ day: d, kind: 'shield' }); logEv(st, d, 'Bỏ ngày — dùng 1 khiên, giữ chuỗi'); }
        else {
          st.hp = Math.max(0, st.hp - CFG.missPenalty); st.streak = 0; ev.push({ day: d, kind: 'miss' });
          logEv(st, d, 'Bỏ ngày — mất ' + CFG.missPenalty + ' HP, chuỗi về 0');
          if (st.hp === 0 && !st.revive) { st.revive = CFG.reviveDays; ev.push({ day: d, kind: 'revive' }); logEv(st, d, 'HP = 0 → nhiệm vụ hồi sinh ' + CFG.reviveDays + ' ngày'); }
        }
      }
      d = addDays(d, 1);
    }
    if (st.lastSettled < addDays(today, -1)) st.lastSettled = addDays(today, -1);
    return ev;
  }

  // ───────── nhiệm vụ ngày ─────────
  function seededShuffle(arr, seedStr) {
    var s = 0; for (var i = 0; i < seedStr.length; i++) s = (s * 31 + seedStr.charCodeAt(i)) >>> 0;
    var a = arr.slice();
    for (var j = a.length - 1; j > 0; j--) { s = (s * 1103515245 + 12345) >>> 0; var k = s % (j + 1); var t = a[j]; a[j] = a[k]; a[k] = t; }
    return a;
  }
  // Kế hoạch lượt (thuần, không đổi state) — dùng chung cho buildQuest và màn chính.
  // Lượt đầu trong ngày: ôn tới hạn + thẻ mới chặng + thẻ chuyên đề. Đã xong ngày → "Ôn thêm": chỉ thẻ tới hạn.
  function questPlan(st, deck, today) {
    var reviving = st.revive > 0, again = st.doneDays.indexOf(today) >= 0;
    var dueAll = deck.cards.filter(function (c) { var s = st.cards[c.id]; return s && s.due <= today && c.stage <= st.stage; })
      .sort(function (a, b) { var x = st.cards[a.id], y = st.cards[b.id]; return x.box - y.box || (x.due < y.due ? -1 : x.due > y.due ? 1 : 0); });
    var backlog = dueAll.length > CFG.backlogAt;
    var due = dueAll.slice(0, reviving ? CFG.reviveReviewCap : CFG.reviewCap), fresh = [], topic = [];
    if (!again) {
      fresh = st.stage <= deck.stages.length ? stageCards(deck, st.stage).filter(function (c) { return !st.cards[c.id]; })
        .slice(0, reviving ? CFG.reviveNew : backlog ? CFG.backlogNew : CFG.newPerDay) : [];
      topic = stageCards(deck, 0).filter(function (c) { return !st.cards[c.id]; })
        .slice(0, reviving || backlog ? CFG.topicNewSlow : CFG.topicNewPerDay);
    }
    return { again: again, backlog: backlog, dueTotal: dueAll.length, due: due, fresh: fresh, topic: topic };
  }
  function buildQuest(st, deck, today) {
    var events = settle(st, today);
    if (st.pending && st.pending.day === today && st.pending.mode === 'daily') return { quest: st.pending, events: events };
    var plan = questPlan(st, deck, today), due = plan.due, fresh = plan.fresh.concat(plan.topic);
    var picked = due.concat(fresh), extra = false;
    if (!picked.length) { // hết thẻ tới hạn + hết thẻ mới → luyện thêm thẻ hộp thấp nhất (vẫn giữ chuỗi)
      extra = true;
      picked = deck.cards.filter(function (c) { return st.cards[c.id] && c.stage <= st.stage && st.cards[c.id].box < 5; })
        .sort(function (a, b) { return st.cards[a.id].box - st.cards[b.id].box; }).slice(0, CFG.extraPractice);
    }
    // Ôn trước (trộn), thẻ mới sau — để thẻ mới không lộ đáp án cho thẻ ôn
    picked = extra ? seededShuffle(picked, today) : seededShuffle(due, today).concat(fresh);
    var items = picked.map(function (c) { return makeItem(c, st.cards[c.id], 'daily'); });
    var pool = (fresh.length ? fresh : picked);
    var words = pool.slice(0, 2).map(function (c) { return c.terms[0]; });
    st.pending = { mode: 'daily', day: today, items: items, words: words, extra: extra, again: plan.again };
    return { quest: st.pending, events: events };
  }
  function applyCard(st, id, result, today) {
    var s = st.cards[id] || { box: 0, due: today, seen: 0, right: 0, wrong: 0 };
    s.seen++; s.last = today;
    if (result === 'right') { s.box = Math.min(5, s.box + 1); s.right++; s.due = addDays(today, CFG.boxDays[s.box]); }
    else if (result === 'near') { s.box = Math.max(1, s.box); s.due = addDays(today, 1); }
    else { s.box = 1; s.wrong++; s.due = addDays(today, 1); }
    st.cards[id] = s;
    addXp(st, CFG.xp[result]);
  }
  function answerQuest(st, deck, today, inputs) {
    var q = st.pending;
    if (!q || q.mode !== 'daily') throw new Error('Chưa có nhiệm vụ đang mở — chạy "quest" trước.');
    var before = level(st.xp).n, results = [];
    q.items.forEach(function (it, i) {
      var r = gradeItem(deck, it, inputs[i] || '');
      applyCard(st, it.id, r.result, today); results.push(r);
    });
    var first = st.doneDays.indexOf(today) < 0, rewards = [];
    if (first) {
      st.doneDays.push(today); if (st.doneDays.length > 120) st.doneDays.shift();
      st.streak++; st.bestStreak = Math.max(st.bestStreak, st.streak);
      addXp(st, CFG.xp.quest); st.hp = Math.min(CFG.hpMax, st.hp + CFG.questHeal);
      if (st.streak % CFG.shieldEvery === 0 && st.shields < CFG.shieldMax) { st.shields++; rewards.push('🛡 +1 khiên (chuỗi ' + st.streak + ' ngày)'); }
      if (st.revive > 0) { st.revive--; if (!st.revive) { st.hp = CFG.reviveHp; rewards.push('❤ Hồi sinh xong — HP về ' + CFG.reviveHp); } }
    }
    var score = results.filter(function (r) { return r.result === 'right'; }).length;
    logEv(st, today, 'Nhiệm vụ ngày: ' + score + '/' + results.length + ' đúng');
    st.pending = null; st.updatedAt = today;
    var after = level(st.xp).n;
    if (after > before) rewards.push('⬆ Lên cấp ' + after + ' — ' + level(st.xp).title);
    return { results: results, score: score, total: results.length, firstToday: first, words: q.words, rewards: rewards };
  }

  // ───────── thưởng câu thật / nói ─────────
  function stems(s) {
    return norm(s).split(' ').filter(Boolean).map(function (w) { return w.length > 4 ? w.replace(/(ings|ing|ed|es|s|e)$/, '') : w; }).join(' ');
  }
  function usesTerm(text, card) {
    var t = ' ' + stems(text) + ' ';
    return answersOf(card, 'cloze').some(function (alt) {
      var n = stems(alt); return !!n && t.indexOf(' ' + n + ' ') >= 0;
    });
  }
  function termsUsed(deck, text, cards) { return cards.filter(function (c) { return usesTerm(text, c); }).map(function (c) { return c.terms[0]; }); }
  function bonus(st, today, kind, xp) {
    st.bonusDays[kind] = st.bonusDays[kind] || [];
    if (st.bonusDays[kind].indexOf(today) >= 0) return { ok: false, msg: 'Hôm nay đã nhận thưởng "' + kind + '" rồi.' };
    var cap = kind === 'speak' ? CFG.xp.speak : CFG.xp.sentence;
    var n = Math.max(0, Math.min(cap, xp));
    st.bonusDays[kind].push(today); if (st.bonusDays[kind].length > 120) st.bonusDays[kind].shift();
    addXp(st, n); st.updatedAt = today; logEv(st, today, 'Thưởng ' + kind + ': +' + n + ' XP');
    return { ok: true, xp: n };
  }

  // ───────── boss ─────────
  function bossStatus(st, deck) {
    if (st.stage > deck.stages.length) return { ready: false, done: true, reason: 'Đã hoàn thành cả mùa.' };
    var cs = stageCards(deck, st.stage), seen = cs.filter(function (c) { return st.cards[c.id]; }).length;
    var strong = cs.filter(function (c) { return st.cards[c.id] && st.cards[c.id].box >= CFG.bossReadyBox; }).length;
    var need = Math.ceil(cs.length * CFG.bossReadyShare);
    var r = { ready: false, seen: seen, total: cs.length, strong: strong, need: need, retryAfter: st.boss.retryAfter };
    if (st.revive > 0) r.reason = 'Đang hồi sinh — xong nhiệm vụ hồi sinh mới được đánh boss.';
    else if (seen < cs.length) r.reason = 'Còn ' + (cs.length - seen) + ' thẻ chặng này chưa học.';
    else if (strong < need) r.reason = 'Cần ' + need + ' thẻ đạt hộp ' + CFG.bossReadyBox + '+ (đang ' + strong + ').';
    else r.ready = true;
    return r;
  }
  // Boss chuyên đề (RULES §5b): độc lập với chặng, khóa riêng st.boss.topicRetryAfter, ghi cleared với stage 0.
  function topicBossStatus(st, deck) {
    var seen = stageCards(deck, 0).filter(function (c) { return st.cards[c.id]; });
    var strong = seen.filter(function (c) { return st.cards[c.id].box >= CFG.bossReadyBox; }).length;
    var need = Math.ceil(seen.length * TOPIC_BOSS.readyShare), won = st.cleared.some(function (c) { return c.stage === 0; });
    var r = { ready: false, seen: seen.length, minSeen: TOPIC_BOSS.minSeen, total: stageCards(deck, 0).length, strong: strong, need: need,
      won: won, retryAfter: (st.boss && st.boss.topicRetryAfter) || null, name: TOPIC_BOSS.name };
    if (!r.total) r.reason = 'Chưa có kho chuyên đề.';
    else if (st.revive > 0) r.reason = 'Đang hồi sinh — xong nhiệm vụ hồi sinh mới được đánh boss.';
    else if (seen.length < TOPIC_BOSS.minSeen) r.reason = 'Cần học ' + TOPIC_BOSS.minSeen + ' thẻ chuyên đề (đang ' + seen.length + ').';
    else if (strong < need) r.reason = 'Cần ' + need + ' thẻ chuyên đề đạt hộp ' + CFG.bossReadyBox + '+ (đang ' + strong + ').';
    else r.ready = true;
    return r;
  }
  function startTopicBoss(st, deck, today) {
    settle(st, today);
    var b = topicBossStatus(st, deck);
    if (!b.ready) throw new Error('Chưa mở boss chuyên đề: ' + b.reason);
    if (b.retryAfter && today < b.retryAfter) throw new Error('Boss chuyên đề khóa tới ' + viDate(b.retryAfter) + ' (thua lần trước).');
    var cs = seededShuffle(stageCards(deck, 0).filter(function (c) { return st.cards[c.id]; }), 'topic' + today).slice(0, TOPIC_BOSS.maxItems);
    st.pending = { mode: 'boss', topic: true, day: today, stage: 0, items: cs.map(function (c) { return makeItem(c, st.cards[c.id], 'boss'); }), prompt: TOPIC_BOSS.prompt };
    return st.pending;
  }
  function startBoss(st, deck, today) {
    settle(st, today);
    var b = bossStatus(st, deck);
    if (!b.ready) throw new Error('Chưa mở boss: ' + b.reason);
    if (st.boss.retryAfter && today < st.boss.retryAfter) throw new Error('Boss khóa tới ' + viDate(st.boss.retryAfter) + ' (thua lần trước).');
    var cs = seededShuffle(stageCards(deck, st.stage), 'boss' + today);
    var items = cs.map(function (c) { return makeItem(c, st.cards[c.id], 'boss'); });
    st.pending = { mode: 'boss', day: today, stage: st.stage, items: items, prompt: stageInfo(deck, st.stage).boss };
    return st.pending;
  }
  function answerBoss(st, deck, today, inputs, essay) {
    var q = st.pending;
    if (!q || q.mode !== 'boss') throw new Error('Chưa mở trận boss — chạy "boss" trước.');
    var results = q.items.map(function (it, i) { var r = gradeItem(deck, it, inputs[i] || ''); applyCard(st, it.id, r.result, today); return r; });
    var score = results.filter(function (r) { return r.result === 'right'; }).length, total = results.length;
    var used = termsUsed(deck, essay || '', stageCards(deck, q.stage));
    var quizOk = score / total >= CFG.bossPass, essayOk = used.length >= CFG.bossMinTerms, win = quizOk && essayOk;
    var info = stageInfo(deck, q.stage), rewards = [];
    if (q.topic) { // boss chuyên đề: không đổi chặng, không hồi máu
      st.boss = st.boss || { retryAfter: null };
      var first = !st.cleared.some(function (c) { return c.stage === 0; });
      if (win) {
        st.boss.topicRetryAfter = null;
        if (first) {
          st.cleared.push({ stage: 0, day: today, score: score + '/' + total, terms: used.length });
          addXp(st, CFG.xp.boss); if (st.shields < CFG.shieldMax) st.shields++;
          rewards.push('🏆 Hạ boss chuyên đề — ' + TOPIC_BOSS.name + ' · +' + CFG.xp.boss + ' XP · +1 khiên');
        } else rewards.push('🏆 Thắng lại ' + TOPIC_BOSS.name + ' (luyện tập — không cộng thưởng lần 2)');
        logEv(st, today, 'THẮNG boss chuyên đề (' + score + '/' + total + ', ' + used.length + ' thuật ngữ)');
      } else {
        st.boss.topicRetryAfter = addDays(today, CFG.bossRetryDays);
        logEv(st, today, 'Thua boss chuyên đề (' + score + '/' + total + ', ' + used.length + ' thuật ngữ) — đánh lại từ ' + viDate(st.boss.topicRetryAfter));
      }
      st.pending = null; st.updatedAt = today;
      return { topic: true, results: results, score: score, total: total, quizOk: quizOk, used: used, essayOk: essayOk, win: win, rewards: rewards,
        retryAfter: win ? null : st.boss.topicRetryAfter, needScore: Math.ceil(total * CFG.bossPass), needTerms: CFG.bossMinTerms };
    }
    if (win) {
      st.cleared.push({ stage: q.stage, day: today, score: score + '/' + total, terms: used.length });
      st.stage = q.stage + 1; addXp(st, CFG.xp.boss); st.hp = CFG.hpMax;
      if (st.shields < CFG.shieldMax) st.shields++;
      st.boss.retryAfter = null;
      rewards.push('🏆 Qua chặng ' + q.stage + ' — ' + info.name + ' · +' + CFG.xp.boss + ' XP · HP đầy · +1 khiên');
      rewards.push('🎁 Phần thưởng thật: ' + info.reward);
      logEv(st, today, 'THẮNG boss chặng ' + q.stage + ' (' + score + '/' + total + ', ' + used.length + ' từ trong bài viết)');
    } else {
      st.boss.retryAfter = addDays(today, CFG.bossRetryDays);
      logEv(st, today, 'Thua boss chặng ' + q.stage + ' (' + score + '/' + total + ', ' + used.length + ' từ) — đánh lại từ ' + viDate(st.boss.retryAfter));
    }
    st.pending = null; st.updatedAt = today;
    return { results: results, score: score, total: total, quizOk: quizOk, used: used, essayOk: essayOk, win: win, rewards: rewards,
      retryAfter: st.boss.retryAfter, needScore: Math.ceil(total * CFG.bossPass), needTerms: CFG.bossMinTerms };
  }

  // ───────── học theo chủ đề (v2.4, RULES §1b) ─────────
  function idKey(id) { var m = /^([A-Za-z]+)-?(\d+)$/.exec(String(id).trim()); return m ? { p: m[1].toUpperCase(), n: +m[2] } : null; }
  function inRange(id, g) {
    var k = idKey(id), a = idKey(g.from), b = idKey(g.to);
    return !!(k && a && b && k.p === a.p && k.n >= a.n && k.n <= b.n);
  }
  function groupOf(card) { for (var i = 0; i < TOPIC_GROUPS.length; i++) if (inRange(card.id, TOPIC_GROUPS[i])) return TOPIC_GROUPS[i].id; return 'khac'; }
  function groupCards(deck, gid) { return stageCards(deck, 0).filter(function (c) { return groupOf(c) === gid; }); }
  // Tiến độ từng nhóm (thuần) — nhóm "Thẻ khác" chỉ hiện khi có thẻ ngoài dải.
  function topicGroups(st, deck, today) {
    var defs = TOPIC_GROUPS.concat([{ id: 'khac', part: 'Khác', name: 'Thẻ khác', when: '' }]);
    return defs.map(function (g) {
      var cs = groupCards(deck, g.id), seen = cs.filter(function (c) { return st.cards[c.id]; });
      return { id: g.id, part: g.part, name: g.name, when: g.when, total: cs.length, seen: seen.length,
        strong: seen.filter(function (c) { return st.cards[c.id].box >= CFG.bossReadyBox; }).length,
        mastered: seen.filter(function (c) { return st.cards[c.id].box >= 5; }).length,
        due: seen.filter(function (c) { return st.cards[c.id].due <= today; }).length };
    }).filter(function (g) { return g.total > 0; });
  }
  function groupInfo(gid) { return TOPIC_GROUPS.filter(function (g) { return g.id === gid; })[0] || { id: 'khac', name: 'Thẻ khác' }; }
  // Lượt học 1 chủ đề: thẻ tới hạn của nhóm trước → thẻ mới theo thứ tự kho (≤ topicStudyNew) → hết cả hai thì luyện thẻ hộp thấp nhất.
  // Không tính là nhiệm vụ ngày (không chuỗi/HP/thưởng ngày), XP từng thẻ tính bình thường.
  function startTopicStudy(st, deck, today, gid) {
    settle(st, today);
    var cs = groupCards(deck, gid);
    if (!cs.length) throw new Error('Không có chủ đề "' + gid + '".');
    var due = cs.filter(function (c) { var s = st.cards[c.id]; return s && s.due <= today; })
      .sort(function (a, b) { var x = st.cards[a.id], y = st.cards[b.id]; return x.box - y.box || (x.due < y.due ? -1 : x.due > y.due ? 1 : 0); })
      .slice(0, CFG.topicStudyMax);
    var fresh = cs.filter(function (c) { return !st.cards[c.id]; }).slice(0, Math.min(CFG.topicStudyNew, CFG.topicStudyMax - due.length));
    var picked, practice = false;
    if (due.length || fresh.length) picked = seededShuffle(due, 'tp' + gid + today).concat(fresh);
    else {
      practice = true;
      picked = seededShuffle(cs.slice().sort(function (a, b) { return st.cards[a.id].box - st.cards[b.id].box; }).slice(0, CFG.extraPractice), 'tp' + gid + today);
    }
    var g = groupInfo(gid);
    st.pending = { mode: 'topic', group: gid, name: g.name, day: today, practice: practice, items: picked.map(function (c) { return makeItem(c, st.cards[c.id], 'daily'); }) };
    return st.pending;
  }
  function answerTopic(st, deck, today, inputs) {
    var q = st.pending;
    if (!q || q.mode !== 'topic') throw new Error('Chưa mở lượt học chủ đề — chọn chủ đề trước.');
    var before = level(st.xp).n, results = [], rewards = [];
    q.items.forEach(function (it, i) { var r = gradeItem(deck, it, inputs[i] || ''); applyCard(st, it.id, r.result, today); results.push(r); });
    var score = results.filter(function (r) { return r.result === 'right'; }).length;
    logEv(st, today, 'Học chủ đề ' + q.name + ': ' + score + '/' + results.length + ' đúng');
    st.pending = null; st.updatedAt = today;
    var after = level(st.xp).n;
    if (after > before) rewards.push('⬆ Lên cấp ' + after + ' — ' + level(st.xp).title);
    var g = topicGroups(st, deck, today).filter(function (x) { return x.id === q.group; })[0];
    return { results: results, score: score, total: results.length, group: q.group, name: q.name, rewards: rewards, progress: g };
  }

  // ───────── nghỉ phép ─────────
  function addPause(st, today, from, to) {
    if (from < today) throw new Error('Chỉ đặt nghỉ từ hôm nay trở đi (không hồi tố).');
    var n = diffDays(from, to) + 1;
    if (n < 1 || n > CFG.pauseMaxDays) throw new Error('Mỗi lần nghỉ 1–' + CFG.pauseMaxDays + ' ngày.');
    st.pauses.push({ from: from, to: to }); logEv(st, today, 'Đặt nghỉ ' + viDate(from) + '–' + viDate(to));
    st.updatedAt = today;
  }

  // ───────── tổng hợp ─────────
  function summary(st, deck, today) {
    var lv = level(st.xp), cards = deck.cards.filter(function (c) { return st.cards[c.id]; });
    var mastered = cards.filter(function (c) { return st.cards[c.id].box >= 5; }).length;
    var info = stageInfo(deck, st.stage), pace = null;
    if (info) { var late = diffDays(info.end, today); pace = late > 0 ? 'chậm ' + late + ' ngày so với nhịp' : 'đúng nhịp (đích ' + viDate(info.end) + ')'; }
    var dueToday = deck.cards.filter(function (c) { var s = st.cards[c.id]; return s && s.due <= today && c.stage <= st.stage; }).length;
    var tc = stageCards(deck, 0), topic = { name: TOPIC_NAME, total: tc.length,
      seen: tc.filter(function (c) { return st.cards[c.id]; }).length, strong: tc.filter(function (c) { return st.cards[c.id] && st.cards[c.id].box >= 3; }).length,
      groups: topicGroups(st, deck, today) };
    return { topic: topic, backlog: dueToday > CFG.backlogAt, level: lv, hp: st.hp, streak: st.streak, bestStreak: st.bestStreak, shields: st.shields, revive: st.revive,
      stage: st.stage, stageInfo: info, pace: pace, seen: cards.length, mastered: mastered, total: deck.cards.length,
      dueToday: dueToday, doneToday: st.doneDays.indexOf(today) >= 0, boss: bossStatus(st, deck), topicBoss: topicBossStatus(st, deck), cleared: st.cleared };
  }

  return { CFG: CFG, LEVELS: LEVELS, TOPIC_NAME: TOPIC_NAME, TOPIC_BOSS: TOPIC_BOSS, TOPIC_GROUPS: TOPIC_GROUPS, topicGroups: topicGroups, groupOf: groupOf,
    startTopicStudy: startTopicStudy, answerTopic: answerTopic, questPlan: questPlan, topicBossStatus: topicBossStatus, startTopicBoss: startTopicBoss, parseDeck: parseDeck, buildDeck: buildDeck, tsvToRows: tsvToRows, stagesToRows: stagesToRows, STAGE_COLS: STAGE_COLS, stageCards: stageCards, stageInfo: stageInfo, norm: norm, grade: grade,
    gradeItem: gradeItem, newState: newState, level: level, settle: settle, buildQuest: buildQuest, answerQuest: answerQuest,
    termsUsed: termsUsed, bonus: bonus, bossStatus: bossStatus, startBoss: startBoss, answerBoss: answerBoss, addPause: addPause,
    summary: summary, addDays: addDays, diffDays: diffDays, localToday: localToday, viDate: viDate, plainExample: plainExample };
});
