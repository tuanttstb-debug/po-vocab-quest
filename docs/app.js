/* app.js — giao diện HTML offline của PO Banking Vocab Quest. Logic nằm ở engine.js (dùng chung với cli.mjs). */
(function () {
  'use strict';
  document.documentElement.classList.remove('no-js');
  var E = window.PVQ, KEY = 'pvq-state-v1';
  var deck = E.parseDeck(window.PVQ_DATA.tsv, window.PVQ_DATA.stages);
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var today = E.localToday(), storageOk = true, st, play = null;

  function load() {
    try { var raw = localStorage.getItem(KEY); if (raw) return JSON.parse(raw); } catch (e) { storageOk = false; }
    return E.newState(today);
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { storageOk = false; } }
  function banner(kind, html) { $('banner').innerHTML = html ? '<div class="msg ' + kind + '" role="status">' + html + '</div>' : ''; }

  // ───────── đầu trang ─────────
  function renderTop() {
    var s = E.summary(st, deck, today), lv = s.level;
    $('lvName').textContent = 'Cấp ' + lv.n + ' · ' + lv.title;
    $('xpTxt').textContent = lv.to ? lv.xp + '/' + lv.to + ' XP' : lv.xp + ' XP';
    $('xpBar').style.width = (lv.to ? Math.round((lv.xp - lv.from) / (lv.to - lv.from) * 100) : 100) + '%';
    $('hpTxt').textContent = s.hp + '/100'; $('hpBar').style.width = s.hp + '%';
    var chips = ['🔥 Chuỗi ' + s.streak + ' ngày', '🛡 Khiên ' + s.shields + '/2', '📚 ' + s.seen + '/' + s.total + ' thẻ', '⭐ Thuộc chắc ' + s.mastered];
    var html = chips.map(function (c) { return '<span class="chip">' + c + '</span>'; }).join('');
    if (s.revive) html += '<span class="chip alert">⚠ Hồi sinh: còn ' + s.revive + ' nhiệm vụ gấp đôi</span>';
    if (!s.doneToday) html += '<span class="chip alert">Hôm nay chưa làm nhiệm vụ</span>';
    $('chips').innerHTML = html;
    var done = st.cleared.map(function (c) { return c.stage; });
    $('map').innerHTML = deck.stages.map(function (g) {
      var cls = done.indexOf(g.id) >= 0 ? 'done' : (g.id === st.stage ? 'cur' : '');
      return '<div class="node ' + cls + '" title="' + esc(g.name) + '"><b>' + (cls === 'done' ? '✓' : g.id) + '</b>' + E.viDate(g.end) + '</div>';
    }).join('');
    $('stageTxt').innerHTML = s.stageInfo ? '<b>Chặng ' + s.stage + ' — ' + esc(s.stageInfo.name) + '</b> · ' + esc(s.pace) + '<br>Lộ trình: ' + esc(s.stageInfo.roadmap) + '<br>🎁 Thưởng khi qua chặng: ' + esc(s.stageInfo.reward)
      : '🏁 Đã qua cả 8 chặng Mùa 1!';
    $('log').textContent = st.log.slice(0, 20).join('\n') || '(chưa có)';
  }

  // ───────── màn chính ─────────
  function renderHome(events) {
    play = null;
    var s = E.summary(st, deck, today), b = s.boss, h = '';
    (events || []).forEach(function (e) {
      h += '<div class="msg ' + (e.kind === 'shield' ? 'warn' : 'bad') + '">' + (e.kind === 'miss' ? '💔 ' + E.viDate(e.day) + ' bỏ ngày: −' + E.CFG.missPenalty + ' HP, chuỗi về 0'
        : e.kind === 'shield' ? '🛡 ' + E.viDate(e.day) + ' bỏ ngày: khiên đỡ, giữ chuỗi' : '☠ Máu về 0 → nhiệm vụ hồi sinh ' + E.CFG.reviveDays + ' ngày (gấp đôi thẻ)') + '</div>';
    });
    h += '<h2>' + (s.doneToday ? '✔ Đã xong nhiệm vụ hôm nay' : '📜 Nhiệm vụ hôm nay') + '</h2>';
    h += '<p class="muted">' + (s.doneToday ? 'Có thể luyện thêm (không cộng thưởng ngày lần nữa).' : 'Khoảng 5–7 phút: ' + s.dueToday + ' thẻ tới hạn + tối đa ' + E.CFG.newPerDay + ' thẻ mới. Bỏ ngày thường mất ' + E.CFG.missPenalty + ' HP.') + '</p>';
    h += '<div class="row"><button class="btn btn-p" id="btnQuest">' + (s.doneToday ? 'Luyện thêm' : 'Bắt đầu nhiệm vụ') + '</button>';
    if (!b.done) {
      var locked = b.retryAfter && today < b.retryAfter;
      h += '<button class="btn btn-boss" id="btnBoss"' + (b.ready && !locked ? '' : ' disabled') + '>👹 Đánh boss chặng ' + st.stage + '</button></div>';
      h += '<p class="muted">' + (b.ready ? (locked ? 'Boss khóa tới ' + E.viDate(b.retryAfter) + ' (thua lần trước).' : 'Boss đã mở: 30 câu (cần ≥ 80%) + bài viết dùng ≥ ' + E.CFG.bossMinTerms + ' từ của chặng.') : 'Boss: ' + esc(b.reason)) + '</p>';
    } else h += '</div>';
    $('stage').innerHTML = h;
    $('btnQuest').onclick = startQuest;
    if ($('btnBoss')) $('btnBoss').onclick = startBoss;
    renderTop();
  }

  // ───────── vòng chơi ─────────
  function startQuest() { var r = E.buildQuest(st, deck, today); save(); play = { mode: 'daily', q: r.quest, i: 0, inputs: [], graded: null }; renderItem(); }
  function startBoss() {
    try { var q = E.startBoss(st, deck, today); save(); play = { mode: 'boss', q: q, i: 0, inputs: [], graded: null }; renderItem(); }
    catch (e) { banner('bad', esc(e.message)); }
  }
  var KIND = { learn: '🆕 Thẻ mới — gõ lại cụm từ', vi2en: '🔁 Nhớ lại — gõ cụm tiếng Anh', cloze: '✍ Điền vào câu' };
  function renderItem() {
    var it = play.q.items[play.i], n = play.q.items.length;
    var h = '<div class="q-top"><span class="q-kind">' + (play.mode === 'boss' ? '👹 Boss · ' : '') + KIND[it.type] + '</span><span>' + (play.i + 1) + '/' + n + '</span></div>';
    h += '<div class="q-prompt">' + esc(it.type === 'learn' ? it.prompt : it.prompt) + '</div>';
    h += '<div class="q-hint' + (it.type === 'vi2en' ? '' : ' plain') + '">' + esc(it.type === 'cloze' ? 'Nghĩa: ' + it.hint : it.hint) + '</div>';
    h += '<form id="f" autocomplete="off"><input type="text" id="ans" aria-label="Câu trả lời" autocapitalize="off" spellcheck="false" placeholder="Gõ đáp án rồi Enter">';
    h += '<div class="row" style="margin-top:10px"><button class="btn btn-p" id="btnGo">Kiểm tra</button></div></form><div class="fb" id="fb" aria-live="polite"></div>';
    $('stage').innerHTML = h; banner('', '');
    var input = $('ans');
    if (play.i === 0) $('stage').scrollIntoView({ block: 'start' });
    input.focus({ preventScroll: play.i > 0 });
    $('f').onsubmit = function (ev) {
      ev.preventDefault();
      if (play.graded) return next();
      var g = E.gradeItem(deck, it, input.value); play.graded = g; play.inputs.push(input.value);
      input.readOnly = true;
      var cls = g.result === 'right' ? 'good' : g.result === 'near' ? 'warn' : 'bad';
      var lab = g.result === 'right' ? '✅ Đúng' : g.result === 'near' ? '🟡 Gần đúng — đáp án: <b>' + esc(g.answer) + '</b>' : '❌ Đáp án: <b>' + esc(g.answer) + '</b>';
      $('fb').innerHTML = '<div class="msg ' + cls + '">' + lab + (g.result === 'right' ? '' : '<br><small>' + esc(g.example) + (g.note ? ' · 💡 ' + esc(g.note) : '') + '</small>') + '</div>';
      $('btnGo').textContent = play.i + 1 < play.q.items.length ? 'Tiếp →' : 'Xem kết quả';
      $('btnGo').focus();
    };
  }
  function next() { play.graded = null; play.i++; if (play.i < play.q.items.length) renderItem(); else (play.mode === 'boss' ? renderEssay() : finishQuest()); }

  function resultList(results) {
    return '<ul class="res">' + results.map(function (r) {
      return '<li>' + (r.result === 'right' ? '✅' : r.result === 'near' ? '🟡' : '❌') + ' <b>' + esc(r.answer) + '</b> — ' + esc(r.vi) + (r.result === 'right' ? '' : '<small>Anh gõ: ' + esc(r.input || '(bỏ trống)') + ' · ' + esc(r.example) + '</small>') + '</li>';
    }).join('') + '</ul>';
  }
  function finishQuest() {
    var r = E.answerQuest(st, deck, today, play.inputs); save();
    var h = '<h2>Kết quả: ' + r.score + '/' + r.total + ' đúng</h2>';
    if (r.firstToday) h += '<div class="msg good">+' + E.CFG.xp.quest + ' XP hoàn thành nhiệm vụ · +' + E.CFG.questHeal + ' HP</div>';
    r.rewards.forEach(function (x) { h += '<div class="msg good">' + esc(x) + '</div>'; });
    h += resultList(r.results);
    h += '<h2>✍ Câu thật (+' + E.CFG.xp.sentenceAuto + ' XP)</h2><p class="muted">Viết 1–2 câu về việc hôm nay, dùng: <b>' + r.words.map(esc).join('</b> và <b>') + '</b>. Muốn được chấm sâu + bản nói sang hơn → dán vào Claude Code <code>/eng</code>.</p>';
    h += '<textarea id="sent" aria-label="Câu thật"></textarea><div class="row" style="margin-top:10px"><button class="btn btn-p" id="btnSent">Chấm câu</button><button class="btn" id="btnHome">Về bản đồ</button></div><div id="sentFb" aria-live="polite"></div>';
    $('stage').innerHTML = h; renderTop();
    $('btnHome').onclick = function () { renderHome(); };
    $('btnSent').onclick = function () {
      var text = $('sent').value, used = E.termsUsed(deck, text, deck.cards.filter(function (c) { return c.stage <= st.stage; }));
      if (used.length < 2) { $('sentFb').innerHTML = '<div class="msg warn">Câu mới dùng ' + used.length + ' từ của kho (' + esc(used.join(', ') || 'chưa có') + ') — cần ≥ 2.</div>'; return; }
      var b = E.bonus(st, today, 'sentence', E.CFG.xp.sentenceAuto); save(); renderTop();
      $('sentFb').innerHTML = '<div class="msg ' + (b.ok ? 'good' : 'warn') + '">' + (b.ok ? '+' + b.xp + ' XP · dùng: ' + esc(used.join(', ')) : esc(b.msg)) + '</div>';
    };
  }
  function renderEssay() {
    var h = '<h2>👹 Bài viết boss</h2><p>' + esc(play.q.prompt) + '</p><p class="muted">Viết tiếng Anh, dùng ≥ ' + E.CFG.bossMinTerms + ' từ/cụm của chặng ' + play.q.stage + '. Sau đó dán sang Claude <code>/eng</code> để được chấm nội dung + bản nói.</p>';
    h += '<textarea id="essay" aria-label="Bài viết boss" style="min-height:180px"></textarea><p class="muted" id="cnt">Đã dùng 0 từ của chặng</p><button class="btn btn-boss" id="btnEssay">Nộp bài — tung đòn cuối</button>';
    $('stage').innerHTML = h;
    var pool = E.stageCards(deck, play.q.stage);
    $('essay').oninput = function () { var u = E.termsUsed(deck, this.value, pool); $('cnt').textContent = 'Đã dùng ' + u.length + ' từ của chặng: ' + u.join(', '); };
    $('btnEssay').onclick = function () {
      var r = E.answerBoss(st, deck, today, play.inputs, $('essay').value); save();
      var h2 = '<h2>' + (r.win ? '🏆 THẮNG BOSS!' : '💀 Thua boss') + '</h2>';
      h2 += '<div class="msg ' + (r.quizOk ? 'good' : 'bad') + '">Trắc nghiệm ' + r.score + '/' + r.total + ' (cần ' + r.needScore + ')</div>';
      h2 += '<div class="msg ' + (r.essayOk ? 'good' : 'bad') + '">Bài viết dùng ' + r.used.length + ' từ (cần ' + r.needTerms + '): ' + esc(r.used.join(', ')) + '</div>';
      h2 += r.win ? r.rewards.map(function (x) { return '<div class="msg good">' + esc(x) + '</div>'; }).join('') : '<div class="msg warn">Đánh lại từ ' + E.viDate(r.retryAfter) + '. Thẻ sai sẽ quay lại trong nhiệm vụ ngày.</div>';
      h2 += resultList(r.results.filter(function (x) { return x.result !== 'right'; })) + '<button class="btn btn-p" id="btnHome">Về bản đồ</button>';
      $('stage').innerHTML = h2; $('btnHome').onclick = function () { renderHome(); }; renderTop();
    };
  }

  // ───────── công cụ ─────────
  $('btnExport').onclick = function () {
    var blob = new Blob([JSON.stringify(st, null, 1)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'pvq-state-' + today + '.json';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  $('fileImport').onchange = function () {
    var f = this.files[0]; if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      try {
        var inc = JSON.parse(rd.result);
        if (!inc.cards || inc.version !== 1) throw new Error('File không phải tiến độ PO Vocab Quest.');
        try { localStorage.setItem(KEY + '-bak', JSON.stringify(st)); } catch (e) { /* bỏ qua */ }
        var older = inc.updatedAt < st.updatedAt; st = inc; save(); renderHome(E.settle(st, today)); save();
        banner(older ? 'warn' : 'good', older ? 'Đã nạp — lưu ý file cũ hơn tiến độ đang có (bản trước giữ ở bộ nhớ dự phòng).' : 'Đã nạp tiến độ.');
      } catch (e) { banner('bad', 'Không nạp được: ' + esc(e.message)); }
    };
    rd.readAsText(f); this.value = '';
  };
  $('pFrom').value = today; $('pTo').value = today;
  $('btnPause').onclick = function () {
    try { E.addPause(st, today, $('pFrom').value, $('pTo').value); save(); renderTop(); banner('good', '🏖 Đã đặt nghỉ ' + E.viDate($('pFrom').value) + '–' + E.viDate($('pTo').value) + '.'); }
    catch (e) { banner('bad', esc(e.message)); }
  };

  // ───────── khởi động ─────────
  st = load();
  var ev = E.settle(st, today); save();
  renderHome(ev);
  if (!storageOk) banner('warn', 'Trình duyệt chặn lưu trữ — tiến độ chỉ còn tới khi đóng tab. Bấm "Xuất tiến độ" trước khi đóng.');
})();
