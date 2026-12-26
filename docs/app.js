/* app.js — giao diện web PO Vocab Quest v2 (GitHub Pages ⇄ API Apps Script ⇄ Google Sheet).
 * Logic game ở engine.js (dùng chung với cli.mjs). File này chỉ: đăng nhập · tải/lưu qua API · vẽ màn hình.
 * Lưu: mỗi thao tác đổi tiến độ → save() ghi nháp vào máy (pvq-unsaved) rồi đẩy lên Sheet theo hàng đợi 1 lệnh; rev chống ghi đè. */
(function () {
  'use strict';
  document.documentElement.classList.remove('no-js');
  var E = window.PVQ, CONF = window.PVQ_CONFIG || {}, VER = 'v2.5';
  var K = { token: 'pvq-token', api: 'pvq-api', theme: 'pvq-theme', unsaved: 'pvq-unsaved' };
  var S = { api: '', token: '', rev: 0, deck: null, st: null, today: E.localToday(), sentLogTop: null, saving: false, dirty: false, failed: false, play: null, view: '', histQ: [], hist: null };
  var $ = function (id) { return document.getElementById(id); };
  var app = $('app');

  // ───────── tiện ích ─────────
  var LS = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* bị chặn */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* bị chặn */ } },
    json: function (k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ic(name, cls) { return '<svg class="i' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>'; }
  function pct(a, b) { return b ? Math.max(0, Math.min(100, Math.round(a / b * 100))) : 0; }
  function stripEmoji(s) { return String(s).replace(/^[^\p{L}\p{N}+−-]+/u, ''); }
  var WD = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  function dayLabel(d) { var x = new Date(d + 'T00:00:00'); return WD[x.getDay()] + ', ' + E.viDate(d); }

  function toast(kind, msg) {
    var el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.innerHTML = ic(kind === 'good' ? 'check' : kind === 'bad' ? 'alert' : kind === 'warn' ? 'alert' : 'sparkles') + '<span>' + msg + '</span>';
    $('toasts').appendChild(el);
    setTimeout(function () { el.remove(); }, kind === 'bad' ? 6000 : 3500);
  }
  function confirmBox(title, body, yes, opts) {
    opts = opts || {};
    return new Promise(function (res) {
      var d = $('dlgConfirm');
      $('cfTitle').textContent = title; $('cfBody').textContent = body;
      $('cfYes').textContent = yes || 'Đồng ý';
      $('cfYes').className = 'btn btn-sm ' + (opts.danger ? 'btn-danger' : 'btn-primary');
      $('cfNo').hidden = !!opts.noCancel;
      var done = function (v) { d.close(); $('cfYes').onclick = $('cfNo').onclick = null; d.oncancel = null; res(v); };
      $('cfYes').onclick = function () { done(true); };
      $('cfNo').onclick = function () { done(false); };
      d.oncancel = function (ev) { if (opts.noCancel) ev.preventDefault(); else done(false); };
      d.showModal(); $('cfYes').focus();
    });
  }

  // Phát âm (Web Speech — chạy ngay trên máy, không gọi mạng)
  var TTS = 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
  function pickVoice() {
    var vs = window.speechSynthesis.getVoices().filter(function (v) { return /^en[-_]/i.test(v.lang); });
    var pref = /Natural|Neural|Aria|Jenny|Guy|Google US|Samantha|Microsoft Zira/i;
    return vs.filter(function (v) { return pref.test(v.name); })[0] || vs.filter(function (v) { return /en[-_]US/i.test(v.lang); })[0] || vs[0] || null;
  }
  function speak(text) {
    if (!TTS || !text) return;
    window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = 0.95;
    var v = pickVoice(); if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  }
  function sayBtn(text) { return TTS ? '<button class="speak" type="button" data-say="' + esc(text) + '" aria-label="Nghe phát âm: ' + esc(text) + '" title="Nghe phát âm">' + ic('volume') + '</button>' : ''; }
  document.addEventListener('click', function (ev) { var b = ev.target.closest && ev.target.closest('[data-say]'); if (b) speak(b.getAttribute('data-say')); });

  // ───────── giao diện sáng/tối ─────────
  function themePref() { return LS.get(K.theme) || 'light'; }
  function applyTheme(pref) {
    var t = pref === 'auto' ? (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : pref;
    document.documentElement.setAttribute('data-theme', t);
    $('btnTheme').innerHTML = ic(t === 'dark' ? 'sun' : 'moon');
    $('btnTheme').setAttribute('aria-label', t === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối');
    document.querySelectorAll('[data-theme-set]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-theme-set') === pref)); });
  }
  function setTheme(pref) { LS.set(K.theme, pref); applyTheme(pref); }
  $('btnTheme').onclick = function () { setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); };
  document.querySelectorAll('[data-theme-set]').forEach(function (b) { b.onclick = function () { setTheme(b.getAttribute('data-theme-set')); }; });
  applyTheme(themePref());

  // ───────── API ─────────
  function api(action, body, timeoutMs) {
    var payload = { action: action, token: S.token };
    Object.keys(body || {}).forEach(function (k) { payload[k] = body[k]; });
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctl && setTimeout(function () { ctl.abort(); }, timeoutMs || 30000);
    return fetch(S.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), redirect: 'follow', signal: ctl && ctl.signal })
      .then(function (r) { if (!r.ok) throw new Error('Máy chủ trả lỗi HTTP ' + r.status); return r.json(); })
      .catch(function (e) { throw new Error(e && e.name === 'AbortError' ? 'Quá ' + Math.round((timeoutMs || 30000) / 1000) + ' giây không có phản hồi từ Google.' : (e && e.message) || String(e)); })
      .finally(function () { if (timer) clearTimeout(timer); });
  }
  function isAuthErr(msg) { return /Sai mã|Chưa khởi tạo/.test(msg || ''); }

  // ───────── lưu ─────────
  function setSync(kind, detail) {
    var b = $('sync'); b.hidden = false; b.className = 'sync ' + kind;
    var map = { ok: ['cloud', 'Đã lưu'], busy: ['refresh', 'Đang lưu…'], bad: ['cloud-off', 'Chưa lưu · thử lại'] };
    b.innerHTML = ic(map[kind][0], 'sm') + '<span>' + map[kind][1] + '</span>';
    b.title = kind === 'bad' ? 'Chưa lưu lên Sheet' + (detail ? ': ' + detail : '') + ' — bấm để thử lại' : map[kind][1];
    b.setAttribute('aria-label', b.title);
  }
  $('sync').onclick = function () { if (S.failed) { S.dirty = true; pump(); } };
  function persistLocal() { try { localStorage.setItem(K.unsaved, JSON.stringify({ rev: S.rev, state: S.st, histQ: S.histQ, at: Date.now() })); } catch (e) { /* bị chặn */ } }
  function newLogs() {
    var L = S.st.log || [], n = S.sentLogTop == null ? L.length : L.indexOf(S.sentLogTop);
    if (n < 0) n = 0;
    return L.slice(0, Math.min(n, 50)).reverse().map(function (l) { return [l.slice(0, 10), 'event', l.slice(13)]; });
  }
  function save() { S.dirty = true; persistLocal(); pump(); }
  function pump() {
    if (S.saving || !S.dirty) return;
    S.saving = true; S.dirty = false; setSync('busy');
    var logs = newLogs(), top = (S.st.log || [])[0] || null, hist = S.histQ.slice(0, 10);
    api('save', { rev: S.rev, state: JSON.parse(JSON.stringify(S.st)), logs: logs, hist: hist }).then(function (r) {
      S.saving = false;
      if (r.ok) {
        if (r.hist < hist.length && hist.some(function (x) { return x.kind === 'lesson'; })) toast('bad', 'Sheet chưa ghi được bài học. Câu trả lời vẫn còn trên máy này, báo trợ lý kiểm tra.');
        S.rev = r.rev; S.sentLogTop = top; S.failed = false;
        S.histQ.splice(0, hist.length); if (S.histQ.length) S.dirty = true;
        if (S.dirty) { persistLocal(); pump(); return; }
        LS.del(K.unsaved); setSync('ok'); return;
      }
      if (r.conflict) { S.failed = true; setSync('bad', 'dữ liệu đã đổi ở nơi khác'); onConflict(); return; }
      throw new Error(r.error || 'Lỗi không rõ');
    }).catch(function (e) {
      S.saving = false; S.dirty = true; S.failed = true; setSync('bad', e.message);
      if (isAuthErr(e.message)) { LS.del(K.token); renderLogin(e.message); }
    });
  }
  function onConflict() {
    confirmBox('Tiến độ đã đổi ở nơi khác', 'Sheet vừa được cập nhật từ thiết bị khác (hoặc Claude Code /eng). Tải lại bản mới nhất để chơi tiếp — thao tác chưa lưu trên máy này sẽ bỏ.', 'Tải lại', { noCancel: true })
      .then(function () { LS.del(K.unsaved); S.dirty = false; S.failed = false; reload(); });
  }
  window.addEventListener('beforeunload', function (ev) { if (S.saving || S.dirty) { ev.preventDefault(); ev.returnValue = ''; } });

  // ───────── khởi động ─────────
  function showChrome(on) { $('btnSettings').hidden = !on; $('btnHistory').hidden = !on; if (!on) $('sync').hidden = true; }
  function boot() {
    S.api = LS.get(K.api) || CONF.api || '';
    S.token = LS.get(K.token) || '';
    if (!S.api || !S.token) { renderLogin(); return; }
    reload();
  }
  function reload() {
    renderLoading();
    api('load').then(function (r) {
      if (!r.ok) throw new Error(r.error);
      S.rev = r.rev; S.today = E.localToday();
      S.deck = E.buildDeck(r.deck || [], r.stages || []);
      S.sentLogTop = r.state && r.state.log && r.state.log.length ? r.state.log[0] : null;
      var st = r.state, restored = false, un = LS.json(K.unsaved);
      if (un && un.histQ && un.histQ.length) S.histQ = un.histQ; // lịch sử chưa gửi: giữ cả khi bản tiến độ đã cũ
      if (un && un.state) {
        if (un.rev === r.rev) { st = un.state; restored = true; }
        else { LS.del(K.unsaved); toast('warn', 'Bản chưa lưu trên máy này cũ hơn Sheet — đã dùng bản trên Sheet.'); }
      }
      var fresh = !st;
      S.st = st || E.newState(S.today);
            S.histQ.forEach(function (x) { if (x.kind === 'lesson') (S.st.lessons = S.st.lessons || {})[x.lesson] = x.day; }); // bài đã nộp nhưng chưa kịp lưu
      showChrome(true); setSync('ok');
      if (!S.deck.cards.length) { renderEmptyDeck(); return; }
      var before = S.st.lastSettled, ev = E.settle(S.st, S.today);
      var deep = /^#hoc\/([\w-]+)$/.exec(location.hash);
      if (deep) { history.replaceState(null, '', location.pathname); openLesson(deep[1]); } else renderHome(ev);
      if (restored) toast('info', 'Đã khôi phục tiến độ chưa kịp lưu lần trước.');
      if (fresh || restored || ev.length || S.st.lastSettled !== before || S.histQ.length) save();
    }).catch(function (e) {
      if (isAuthErr(e.message)) { LS.del(K.token); renderLogin(e.message); return; }
      renderError(e.message);
    });
  }

  // ───────── màn: đăng nhập · tải · lỗi ─────────
  function renderLogin(err) {
    S.view = 'login'; showChrome(false);
    var needApi = !CONF.api;
    app.innerHTML = '<div class="center view-enter"><form class="card login" id="loginForm" novalidate>' +
      '<span class="brand-mark">' + ic('logo') + '</span>' +
      '<h1>PO Vocab Quest</h1><p class="muted">Từ vựng tiếng Anh ngân hàng cho Product Owner — 5–7 phút mỗi ngày, tiến độ lưu trên Google Sheet của riêng anh.</p>' +
      (needApi ? '<div class="field"><label for="apiIn">Địa chỉ API (Apps Script /exec)</label><input id="apiIn" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://script.google.com/macros/s/…/exec" value="' + esc(S.api) + '"></div>' : '') +
      '<div class="field"><label for="tokenIn">Mã khoá</label><input id="tokenIn" type="password" autocomplete="current-password" placeholder="Mã đặt lúc khởi tạo"></div>' +
      '<div class="field-err" id="loginErr" role="alert">' + esc(err || '') + '</div>' +
      '<button class="btn btn-primary btn-block" id="loginBtn">Vào học ' + ic('arrow', 'sm') + '</button>' +
      '<p class="muted" style="margin:14px 0 0;font-size:13px">Nhập 1 lần, trình duyệt này sẽ nhớ. Mã khoá không nằm trong mã nguồn.</p>' +
      '</form></div>' + footer();
    var f = $('loginForm');
    (needApi && !S.api ? $('apiIn') : $('tokenIn')).focus();
    f.onsubmit = function (ev) {
      ev.preventDefault();
      var apiUrl = needApi ? $('apiIn').value.trim() : CONF.api, tok = $('tokenIn').value.trim();
      if (needApi && !/^https:\/\/script\.google(usercontent)?\.com\//.test(apiUrl)) { $('loginErr').textContent = 'Địa chỉ API phải là link Web app của Apps Script (…/exec).'; return; }
      if (tok.length < 12) { $('loginErr').textContent = 'Mã khoá có ít nhất 12 ký tự.'; return; }
      var btn = $('loginBtn'); btn.disabled = true; btn.innerHTML = ic('refresh', 'sm') + ' Đang kiểm tra…';
      S.api = apiUrl; S.token = tok;
      api('ping').then(function (r) {
        if (!r.ok) throw new Error(r.error);
        if (needApi) LS.set(K.api, apiUrl);
        LS.set(K.token, tok); reload();
      }).catch(function (e) {
        btn.disabled = false; btn.innerHTML = 'Vào học ' + ic('arrow', 'sm');
        $('loginErr').textContent = isAuthErr(e.message) ? 'Mã khoá không đúng.' : 'Không kết nối được: ' + e.message;
      });
    };
  }
  function renderLoading() {
    S.view = 'loading';
    app.innerHTML = '<div class="page" aria-busy="true" aria-label="Đang tải"><div class="grid home">' +
      '<div class="skel" style="height:220px"></div><div class="skel" style="height:220px"></div>' +
      '<div class="skel" style="height:300px"></div><div class="skel" style="height:300px"></div></div></div>';
  }
  function renderError(msg) {
    S.view = 'error';
    app.innerHTML = '<div class="center view-enter"><div class="card login"><span class="brand-mark" style="background:var(--danger-solid)">' + ic('cloud-off') + '</span>' +
      '<h1>Chưa kết nối được</h1><p class="muted">' + esc(msg) + '</p><p class="muted">Kiểm tra mạng (máy cơ quan có thể chặn script.google.com), rồi thử lại.</p>' +
      '<div class="row" style="margin-top:16px"><button class="btn btn-primary" id="retry">' + ic('refresh', 'sm') + 'Thử lại</button><button class="btn btn-text" id="relog">Nhập lại mã</button></div></div></div>';
    $('retry').onclick = reload;
    $('relog').onclick = function () { LS.del(K.token); renderLogin(); };
  }
  function renderEmptyDeck() {
    S.view = 'empty';
    app.innerHTML = '<div class="center view-enter"><div class="card login"><span class="brand-mark">' + ic('book') + '</span><h1>Kho từ đang trống</h1>' +
      '<p class="muted">Tab Deck trên Sheet chưa có thẻ. Nạp kho hạt giống bằng lệnh <code>node cli.mjs seed</code> trong thư mục dự án, rồi tải lại.</p>' +
      '<button class="btn btn-primary" id="retry">' + ic('refresh', 'sm') + 'Tải lại</button></div></div>';
    $('retry').onclick = reload;
  }
  function logText(t) { return t.replace(/^Thưởng sentence/, 'Thưởng câu thật').replace(/^Thưởng speak/, 'Thưởng bài nói'); }
  function footer() { return '<footer class="foot">PO Vocab Quest ' + VER + ' · <a href="https://github.com/tuanttstb-debug/po-vocab-quest/blob/main/RULES.md" target="_blank" rel="noopener">Luật chơi</a></footer>'; }

  // ───────── màn chính ─────────
  function questPreview(s) {
    var st = S.st, CFG = E.CFG, rev = st.revive > 0;
    var p = E.questPlan(st, S.deck, S.today);
    if (st.pending && st.pending.mode === 'daily' && st.pending.day === S.today) return { n: st.pending.items.length, due: null, fresh: null, topic: null, resume: true, again: p.again, dueTotal: p.dueTotal, backlog: p.backlog };
    var n = p.due.length + p.fresh.length + p.topic.length;
    if (!n) n = Math.min(CFG.extraPractice, Object.keys(st.cards).length);
    return { n: n, due: p.due.length, fresh: p.fresh.length, topic: p.topic.length, resume: false, again: p.again, dueTotal: p.dueTotal, backlog: p.backlog };
  }
  function eventAlert(e) {
    if (e.kind === 'miss') return '<div class="alert bad">' + ic('heart', 'sm') + '<span><b>' + E.viDate(e.day) + ' bỏ nhiệm vụ:</b> −' + E.CFG.missPenalty + ' HP, chuỗi về 0.</span></div>';
    if (e.kind === 'shield') return '<div class="alert warn">' + ic('shield', 'sm') + '<span><b>' + E.viDate(e.day) + ' bỏ nhiệm vụ:</b> khiên đã đỡ, chuỗi được giữ.</span></div>';
    return '<div class="alert bad">' + ic('alert', 'sm') + '<span><b>Máu về 0.</b> Hoàn thành ' + E.CFG.reviveDays + ' nhiệm vụ hồi sinh (gấp đôi thẻ ôn) để hồi lại ' + E.CFG.reviveHp + ' HP.</span></div>';
  }
  function renderHome(events) {
    S.play = null; S.view = 'home'; document.body.classList.remove('in-session');
    var st = S.st, deck = S.deck, s = E.summary(st, deck, S.today), lv = s.level, b = s.boss, qp = questPreview(s);
    var h = '<div class="page view-enter">';

    // Cảnh báo
    var al = (events || []).map(eventAlert);
    if (s.revive && !(events || []).some(function (e) { return e.kind === 'revive'; })) al.push('<div class="alert bad">' + ic('heart', 'sm') + '<span><b>Đang hồi sinh:</b> còn ' + s.revive + ' nhiệm vụ gấp đôi thẻ ôn. Boss tạm khoá.</span></div>');
    if (qp.backlog && !s.doneToday) al.push('<div class="alert warn">' + ic('refresh', 'sm') + '<span><b>Đang tồn ' + qp.dueTotal + ' thẻ tới hạn.</b> Hôm nay bớt từ mới (' + E.CFG.backlogNew + ' thẻ chặng + ' + E.CFG.topicNewSlow + ' chuyên đề). Xong nhiệm vụ, bấm <b>Ôn thêm</b> để gỡ tồn nhanh — mỗi lượt 10 thẻ, không thêm từ mới.</span></div>');
    if (deck.errors.length) al.push('<div class="alert warn">' + ic('alert', 'sm') + '<span><b>Kho từ trên Sheet có ' + deck.errors.length + ' dòng lỗi</b> (đã bỏ qua): ' + esc(deck.errors.slice(0, 3).join(' · ')) + '</span></div>');
    if (al.length) h += '<div class="alerts">' + al.join('') + '</div>';
    h += lessonCardHtml() + '<div class="grid home">';

    // Hero
    var seenPct = pct(s.seen, s.total), C = 2 * Math.PI * 42;
    var sub = s.doneToday ? (qp.dueTotal ? 'Chuỗi đã được giữ. Còn <b>' + qp.dueTotal + ' thẻ tới hạn</b> — Ôn thêm từng lượt 10 thẻ, không thêm từ mới, XP từng thẻ vẫn tính.' : 'Chuỗi đã được giữ, không còn thẻ tới hạn. Luyện thêm 5 thẻ hộp thấp nhất nếu anh muốn.')
      : qp.resume ? 'Anh đang làm dở nhiệm vụ hôm nay — tiếp tục từ đầu lượt.' : 'Ôn thẻ tới hạn trước, rồi học thẻ mới. Bỏ ngày thường mất ' + E.CFG.missPenalty + ' HP.';
    h += '<section class="card hero" style="grid-area:hero" aria-labelledby="heroT"><div class="hero-row"><div class="hero-main">' +
      '<div class="eyebrow">' + esc(dayLabel(S.today)) + '</div>' +
      '<h1 id="heroT">' + (s.doneToday ? 'Đã xong nhiệm vụ hôm nay' : 'Nhiệm vụ hôm nay') + '</h1><p>' + sub + '</p>' +
      '<div class="hero-meta"><span>' + ic('target', 'sm') + qp.n + ' thẻ · ' + Math.max(3, Math.round(qp.n * 0.5)) + ' phút</span>' +
      (qp.due ? '<span>' + ic('refresh', 'sm') + qp.due + ' ôn tập</span>' : '') + (qp.fresh ? '<span>' + ic('sparkles', 'sm') + qp.fresh + ' từ mới</span>' : '') +
      (qp.topic ? '<span>' + ic('bulb', 'sm') + qp.topic + ' chuyên đề</span>' : '') + '</div>' +
      '<div class="hero-cta"><button class="btn ' + (s.doneToday && !qp.dueTotal ? 'btn-ghost-w' : 'btn-white') + '" id="btnQuest">' +
      (qp.resume ? (qp.again ? 'Tiếp tục lượt ôn' : 'Tiếp tục nhiệm vụ') : s.doneToday ? (qp.dueTotal ? 'Ôn thêm ' + qp.n + ' thẻ' : 'Luyện thêm') : 'Bắt đầu') + ic('arrow', 'sm') + '</button></div></div>' +
      '<div class="ring" role="img" aria-label="Đã học ' + s.seen + ' trên ' + s.total + ' thẻ"><svg viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="42"/><circle class="fg" cx="50" cy="50" r="42" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - seenPct / 100)).toFixed(1) + '"/></svg>' +
      '<div class="ring-txt"><div><b>' + s.seen + '</b><small>/' + s.total + ' thẻ</small></div></div></div></div></section>';

    // Chỉ số
    var nextLv = lv.to ? E.LEVELS[lv.n] : null;
    var week = '', d = E.addDays(S.today, -6);
    for (var k = 0; k < 7; k++) {
      var on = st.doneDays.indexOf(d) >= 0, rest = !on && (new Date(d + 'T00:00:00').getDay() === 0 || st.pauses.some(function (p) { return d >= p.from && d <= p.to; }));
      week += '<i class="' + (on ? 'on' : rest ? 'rest' : '') + '" title="' + E.viDate(d) + (on ? ' · đã làm' : rest ? ' · nghỉ' : '') + '"></i>';
      d = E.addDays(d, 1);
    }
    h += '<section class="stats" style="grid-area:stats" aria-label="Chỉ số">' +
      '<div class="stat t-xp"><div class="stat-top"><span class="stat-ic">' + ic('zap') + '</span>Cấp ' + lv.n + '</div><div class="stat-val">' + esc(lv.title) + '</div>' +
      '<div class="bar" role="progressbar" aria-label="Tiến độ lên cấp" aria-valuenow="' + pct(lv.xp - lv.from, (lv.to || lv.xp) - lv.from) + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + (lv.to ? pct(lv.xp - lv.from, lv.to - lv.from) : 100) + '%"></i></div>' +
      '<div class="stat-sub">' + lv.xp + ' XP' + (nextLv ? ' · còn ' + (lv.to - lv.xp) + ' lên ' + esc(nextLv.t) : ' · cấp cao nhất') + '</div></div>' +
      '<div class="stat t-hp"><div class="stat-top"><span class="stat-ic">' + ic('heart') + '</span>Máu</div><div class="stat-val">' + s.hp + '<small>/100</small></div>' +
      '<div class="bar" role="progressbar" aria-label="Máu" aria-valuenow="' + s.hp + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + s.hp + '%"></i></div>' +
      '<div class="stat-sub">' + (s.revive ? 'Đang hồi sinh' : s.hp <= 30 ? 'Máu thấp — đừng bỏ ngày' : 'Bỏ ngày thường −' + E.CFG.missPenalty + ' HP') + '</div></div>' +
      '<div class="stat t-streak"><div class="stat-top"><span class="stat-ic">' + ic('flame') + '</span>Chuỗi ngày</div><div class="stat-val">' + s.streak + '<small> ngày</small></div>' +
      '<div class="week" aria-label="7 ngày gần nhất">' + week + '</div><div class="stat-sub">Kỷ lục ' + s.bestStreak + ' ngày</div></div>' +
      '<div class="stat t-shield"><div class="stat-top"><span class="stat-ic">' + ic('shield') + '</span>Khiên</div><div class="stat-val">' + s.shields + '<small>/' + E.CFG.shieldMax + '</small></div>' +
      '<div class="pips" aria-hidden="true">' + Array.apply(null, Array(E.CFG.shieldMax)).map(function (_, i) { return '<i class="' + (i < s.shields ? 'on' : '') + '"></i>'; }).join('') + '</div>' +
      '<div class="stat-sub">+1 khiên mỗi ' + E.CFG.shieldEvery + ' ngày liên tục</div></div></section>';

    // Chặng hiện tại
    var info = s.stageInfo;
    if (info) {
      var late = E.diffDays(info.end, S.today);
      h += '<section class="card" style="grid-area:stage" aria-labelledby="stgT"><div class="row" style="justify-content:space-between"><span class="eyebrow">Chặng ' + s.stage + '/' + deck.stages.length + '</span>' +
        '<span class="badge ' + (late > 0 ? 'warn' : 'good') + '">' + ic(late > 0 ? 'alert' : 'check', 'sm') + (late > 0 ? 'Chậm ' + late + ' ngày' : 'Đúng nhịp · đích ' + E.viDate(info.end)) + '</span></div>' +
        '<h2 class="stage-name" id="stgT">' + esc(info.name) + '</h2>' +
        '<div class="prog"><div class="prog-h"><span>Đã học</span><b>' + b.seen + '/' + b.total + ' thẻ</b></div><div class="bar"><i style="width:' + pct(b.seen, b.total) + '%"></i></div></div>' +
        '<div class="prog strong"><div class="prog-h"><span>Thuộc (hộp ' + E.CFG.bossReadyBox + '+) để mở boss</span><b>' + b.strong + '/' + b.need + '</b></div><div class="bar"><i style="width:' + pct(b.strong, b.need) + '%"></i></div></div>' +
        '<dl class="kv"><dt>' + ic('target', 'sm') + 'Kỹ năng</dt><dd>' + esc(info.roadmap) + '</dd>' +
        '<dt>' + ic('gift', 'sm') + 'Phần thưởng</dt><dd>' + (info.reward ? esc(info.reward) : '<span class="empty">Chưa đặt — điền ở tab Stages trên Sheet</span>') + '</dd>' +
        '<dt>' + ic('pen', 'sm') + 'Đề boss</dt><dd lang="en">' + esc(info.boss) + '</dd></dl></section>';
    } else {
      h += '<section class="card" style="grid-area:stage"><span class="eyebrow">Mùa 1</span><h2 class="stage-name">Đã chinh phục cả ' + deck.stages.length + ' chặng</h2><p class="muted">Tiếp tục luyện thêm để giữ thẻ ở hộp cao.</p></section>';
    }

    // Bản đồ
    var cleared = st.cleared.filter(function (c) { return c.stage > 0; }).map(function (c) { return c.stage; }); // stage 0 = boss chuyên đề, không tính bản đồ
    h += '<div class="side">';
    var pathHtml = '<section class="card" aria-labelledby="mapT"><div class="card-h"><h2 id="mapT">Bản đồ mùa</h2><span class="aside">' + cleared.length + '/' + deck.stages.length + ' chặng</span></div><ol class="path" style="list-style:none;margin:0;padding:0">' +
      deck.stages.map(function (g) {
        var cls = cleared.indexOf(g.id) >= 0 ? 'done' : g.id === st.stage ? 'cur' : 'lock';
        return '<li class="step ' + cls + '" title="Chặng ' + g.id + ' — ' + esc(g.name) + '"><span class="dot" aria-label="Chặng ' + g.id + (cls === 'done' ? ' đã qua' : cls === 'cur' ? ' đang chơi' : ' chưa mở') + '">' +
          (cls === 'done' ? ic('check') : cls === 'lock' ? ic('lock') : g.id) + '</span><small>' + (cls === 'done' ? 'Đã qua' : E.viDate(g.end)) + '</small></li>';
      }).join('') + '</ol></section>';

    // Boss
    var locked = b.retryAfter && S.today < b.retryAfter, canBoss = b.ready && !locked;
    h += '<section class="card" aria-labelledby="bossT"><div class="boss ' + (canBoss ? '' : 'locked') + '"><span class="boss-ic">' + ic(b.done ? 'crown' : canBoss ? 'swords' : 'lock') + '</span><div style="flex:1;min-width:0">' +
      '<h3 id="bossT">' + (b.done ? 'Mùa 1 hoàn thành' : canBoss ? 'Boss chặng ' + st.stage + ' đã mở' : 'Boss chặng ' + st.stage) + '</h3>' +
      '<p class="muted">' + (b.done ? 'Không còn boss nào.' : canBoss ? b.total + ' câu (cần ≥ ' + Math.round(E.CFG.bossPass * 100) + '%) + bài viết tiếng Anh dùng ≥ ' + E.CFG.bossMinTerms + ' từ của chặng.' : locked ? 'Khoá tới ' + E.viDate(b.retryAfter) + ' sau trận thua. Ôn thẻ sai trong nhiệm vụ ngày.' : esc(b.reason)) + '</p>' +
      (canBoss ? '<button class="btn btn-danger" id="btnBoss" style="margin-top:12px">' + ic('swords', 'sm') + 'Vào trận</button>' : '') + '</div></div></section>';
    var tp = s.topic;
    if (tp.total) h += '<section class="card" aria-labelledby="tpT"><div class="card-h"><h2 id="tpT">' + esc(tp.name) + '</h2><span class="aside">' + tp.seen + '/' + tp.total + ' thẻ</span></div>' +
      '<p class="muted" style="margin:0 0 4px">Bấm vào chủ đề để học riêng (tối đa ' + E.CFG.topicStudyMax + ' thẻ/lượt, thẻ tới hạn trước). Nhiệm vụ ngày vẫn tự rải ' + E.CFG.topicNewPerDay + ' thẻ mới theo lịch.</p>' +
      '<div class="tp-legend" aria-hidden="true"><span><i class="lg-seen"></i>Đã học</span><span><i class="lg-strong"></i>Thuộc (hộp 3+)</span></div>' +
      topicListHtml(tp.groups) + topicBossHtml(s.topicBoss) + '</section>';
    h += pathHtml + '<section class="card hist-cta" aria-labelledby="hcT"><div class="card-h"><h2 id="hcT">Ôn lại phiên trước</h2></div>' +
      '<p class="muted" style="margin:0 0 12px">Câu đã viết, nhận xét AI và thẻ hay sai — có chế độ tự kiểm tra.</p>' +
      '<button class="btn btn-block" type="button" id="btnHist2">' + ic('history', 'sm') + 'Xem lịch sử học</button></section></div>';

    h += '</div></div>' + footer();
    app.innerHTML = h;
    $('btnQuest').onclick = startQuest;
    if ($('btnLesson')) $('btnLesson').onclick = function () { openLesson(this.getAttribute('data-lesson')); };
    if ($('btnBoss')) $('btnBoss').onclick = startBoss;
    if ($('btnTopicBoss')) $('btnTopicBoss').onclick = startTopicBoss;
    document.querySelectorAll('[data-topic]').forEach(function (b) { b.onclick = function () { startTopicStudy(b.getAttribute('data-topic')); }; });
    $('btnHist2').onclick = openHistory;
  }
  // v2.4: danh sách chủ đề trong khối Chuyên đề (RULES §1b) — mỗi dòng là 1 nút mở lượt học riêng chủ đề đó
  function topicListHtml(groups) {
    var cur = (groups.filter(function (g) { return g.seen < g.total; })[0] || {}).id, part = '', h = '';
    groups.forEach(function (g) {
      if (g.part !== part) {
        if (part) h += '</ul>';
        part = g.part;
        var inPart = groups.filter(function (x) { return x.part === part; });
        h += '<div class="tp-part"><span>' + esc(part) + '</span><small>' + inPart.reduce(function (a, x) { return a + x.seen; }, 0) + '/' + inPart.reduce(function (a, x) { return a + x.total; }, 0) + '</small></div><ul class="tp-list">';
      }
      var full = g.seen >= g.total, icon = g.mastered >= g.total ? 'crown' : full ? 'check' : g.seen ? 'book' : 'sparkles';
      var label = g.name + ': đã học ' + g.seen + '/' + g.total + ', thuộc ' + g.strong + (g.due ? ', ' + g.due + ' thẻ tới hạn' : '') + '. Bấm để học chủ đề này';
      h += '<li><button type="button" class="tp-row' + (g.id === cur ? ' cur' : '') + (full ? ' full' : '') + '" data-topic="' + esc(g.id) + '" aria-label="' + esc(label) + '">' +
        '<span class="tp-ic">' + ic(icon, 'sm') + '</span>' +
        '<span class="tp-main"><span class="tp-name">' + esc(g.name) + '</span>' +
        '<span class="tp-sub">' + (g.id === cur ? '<b>Theo lịch</b> · ' : '') + esc(g.when || '') + '</span>' +
        '<span class="tp-bar"><i class="seen" style="width:' + pct(g.seen, g.total) + '%"></i><i class="strong" style="width:' + pct(g.strong, g.total) + '%"></i></span></span>' +
        '<span class="tp-side"><b>' + g.seen + '/' + g.total + '</b>' + (g.due ? '<span class="badge warn">' + g.due + ' tới hạn</span>' : '') + '</span>' +
        '<span class="tp-go">' + ic('arrow', 'sm') + '</span></button></li>';
    });
    return h + (part ? '</ul>' : '');
  }

  // ───────── buổi học (v2.5) — nội dung ở lessons.js, kết quả ghi tab History (kind = lesson) ─────────
  var L = window.PVQ_LESSONS, LK = 'pvq-lesson';
  function lessonStore() { return LS.json(LK) || {}; }
  function lessonPut(id, rec) { var a = lessonStore(); a[id] = rec; LS.set(LK, JSON.stringify(a)); }
  function lessonDone(id) { return S.st && S.st.lessons && S.st.lessons[id]; }
  function lessonCardHtml() {
    if (!L || !L.list.length) return '';
    var next = L.list.filter(function (l) { return !lessonDone(l.id); })[0], done = L.list.filter(function (l) { return lessonDone(l.id); });
    var l = next || L.list[L.list.length - 1], d = lessonStore()[l.id], half = next && d && !d.sent && Object.keys(d.ans || {}).length;
    return '<section class="card ls-card" aria-labelledby="lsT"><span class="ls-ic">' + ic('bulb', 'lg') + '</span><div class="ls-main"><span class="eyebrow">' + esc(l.module) + '</span>' +
      '<h2 id="lsT">' + esc(l.title) + '</h2><p class="muted">' + (next ? l.minutes + ' phút · xem hình, tự giải thích, làm bài nhỏ rồi nộp.' : 'Đã nộp ' + E.viDate(lessonDone(l.id)) + '. Buổi kế tiếp đang được soạn.') +
      (next && done.length ? ' Đã xong ' + done.length + '/' + L.list.length + ' buổi.' : '') + '</p></div>' +
      '<button class="btn ' + (next ? 'btn-primary' : '') + '" type="button" id="btnLesson" data-lesson="' + esc(l.id) + '">' + (half ? 'Học tiếp' : next ? 'Vào buổi học' : 'Xem lại') + ic('arrow', 'sm') + '</button></section>';
  }
  function openLesson(id) {
    var l = L && L.byId(id); if (!l) { toast('warn', 'Không tìm thấy buổi học này.'); renderHome(); return; }
    var d = lessonStore()[id] || { ans: {}, step: 0 };
    S.lesson = { l: l, ans: d.ans || {}, step: d.step || 0 };
    if (d.sent) renderLessonResult(); else if (lessonDone(id)) { S.lesson.ans = null; renderLessonResult(); } else renderLesson();
  }
  function lessonQ(q, i) {
    var v = S.lesson.ans[q.id], h = '<fieldset class="card ls-q"><legend class="sr-only">Câu ' + (i + 1) + '</legend><span class="kind">' + esc(q.tag) + '</span><p class="ls-qt" id="lq-' + q.id + '">' + esc(q.q) + '</p>';
    if (q.kind === 'choice') h += '<div class="ls-opts">' + q.options.map(function (o, k) {
      return '<label class="ls-opt"><input type="radio" name="' + q.id + '" data-la="' + q.id + '" value="' + k + '"' + (String(v) === String(k) ? ' checked' : '') + '><span>' + esc(o) + '</span></label>'; }).join('') + '</div>';
    else if (q.kind === 'number') h += '<div class="ls-num"><input type="text" inputmode="decimal" autocomplete="off" data-la="' + q.id + '" aria-labelledby="lq-' + q.id + '" value="' + esc(v || '') + '"><span>' + esc(q.unit || '') + '</span></div>';
    else h += '<textarea class="write" maxlength="1500" data-la="' + q.id + '" aria-labelledby="lq-' + q.id + '" placeholder="Viết 1–3 câu theo cách hiểu của anh">' + esc(v || '') + '</textarea>';
    return h + '</fieldset>';
  }
  function dpdInfo(n) {
    var g = n < 10 ? 1 : n <= 90 ? 2 : n <= 180 ? 3 : n <= 360 ? 4 : 5;
    return { g: g, bad: g >= 3 };
  }
  function linesSvg(b) {
    var W = 640, H = 240, x0 = 40, x1 = 624, y0 = 14, y1 = 206, idx = b.series.map(function (s) { return s.values.map(function (v) { return v / s.values[0] * 100; }); });
    var mx = Math.ceil(Math.max.apply(null, [].concat.apply([], idx)) / 20) * 20, n = b.months.length;
    var X = function (i) { return x0 + (x1 - x0) * i / (n - 1); }, Y = function (v) { return y1 - (y1 - y0) * v / mx; }, h = '';
    for (var t = 0; t <= mx; t += 50) h += '<line class="gl" x1="' + x0 + '" x2="' + x1 + '" y1="' + Y(t) + '" y2="' + Y(t) + '"/><text x="' + (x0 - 8) + '" y="' + (Y(t) + 4) + '" text-anchor="end">' + t + '</text>';
    [0, Math.floor((n - 1) / 2), n - 1].forEach(function (i, k) { h += '<text x="' + X(i) + '" y="230" text-anchor="' + ['start', 'middle', 'end'][k] + '">' + b.months[i] + '</text>'; });
    h += '<line class="cur" y1="' + y0 + '" y2="' + y1 + '"/>';
    idx.forEach(function (vs, k) { h += '<polyline class="ln ' + b.series[k].color + '" points="' + vs.map(function (v, i) { return X(i).toFixed(1) + ',' + Y(v).toFixed(1); }).join(' ') + '"/><circle class="pt ' + b.series[k].color + '" r="6"/>'; });
    return { svg: '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(b.title) + '">' + h + '</svg>', X: X, Y: Y, idx: idx };
  }
  function fmt(n) { return Number(n).toLocaleString('vi-VN'); }
  function lessonBlock(b, i) {
    if (b.t === 'p') return '<p class="ls-p">' + b.html + '</p>';
    if (b.t === 'like') return '<div class="alert info">' + ic('bulb', 'sm') + '<span>' + b.html + '</span></div>';
    if (b.t === 'terms') return '<dl class="ls-terms">' + b.items.map(function (x) { return '<div class="card"><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') + '</dl>';
    if (b.t === 'dpd') return '<section class="card" data-dpd><h2 class="ls-h">Số ngày quá hạn quyết định nhóm nợ</h2><p class="muted">Kéo thanh để xem nhóm nợ đổi ở đâu.</p>' +
      '<div class="ls-dpd"><b class="dn"></b><span class="badge dg"></span><span class="badge db"></span></div><input class="ls-range" type="range" min="0" max="400" step="1" value="5" aria-label="Số ngày quá hạn">' +
      '<div class="ls-groups" aria-hidden="true">' + [['1', '< 10'], ['2', '10–90'], ['3', '91–180'], ['4', '181–360'], ['5', '> 360']].map(function (g) { return '<span data-g="' + g[0] + '"><b>Nhóm ' + g[0] + '</b>' + g[1] + '</span>'; }).join('') + '</div>' +
      '<p class="muted ls-note">Nợ xấu là nhóm 3–5. Thực tế còn tiêu chí định tính, buổi này tạm bỏ qua.</p></section>';
    if (b.t === 'lines') return '<section class="card" data-lines="' + i + '"><h2 class="ls-h">' + esc(b.title) + '</h2><p class="muted">' + esc(b.note) + '</p><div class="ls-chart">' + linesSvg(b).svg + '</div>' +
      '<input class="ls-range" type="range" min="0" max="' + (b.months.length - 1) + '" value="0" aria-label="Chọn tháng"><div class="ls-read" aria-live="polite"></div><p class="ls-end">' + ic('alert', 'sm') + esc(b.end) + '</p></section>';
    if (b.t === 'bars') { var m = Math.max.apply(null, b.values); return '<section class="card"><h2 class="ls-h">' + esc(b.title) + '</h2><p class="muted">' + esc(b.note) + '</p><ul class="ls-bars">' + b.values.map(function (v, k) {
      return '<li aria-label="' + esc(b.labels[k]) + ': ' + v + ' ' + esc(b.unit) + '"><span>' + esc(b.labels[k]) + '</span><i style="width:' + (v / m * 75) + '%"></i><b>' + v + '</b></li>'; }).join('') + '</ul></section>'; }
    return '';
  }
  function wireBlocks(blocks) {
    document.querySelectorAll('[data-dpd]').forEach(function (box) {
      var r = box.querySelector('input'), up = function () {
        var n = +r.value, d = dpdInfo(n);
        box.querySelector('.dn').textContent = n + ' ngày'; box.querySelector('.dg').textContent = 'Nhóm ' + d.g;
        var bd = box.querySelector('.db'); bd.textContent = d.bad ? 'Nợ xấu' : 'Chưa phải nợ xấu'; bd.className = 'badge db ' + (d.bad ? 'bad' : 'good');
        r.setAttribute('aria-valuetext', n + ' ngày, nhóm ' + d.g + ', ' + bd.textContent);
        box.querySelectorAll('[data-g]').forEach(function (x) { x.classList.toggle('on', +x.getAttribute('data-g') === d.g); });
      }; r.oninput = up; up();
    });
    document.querySelectorAll('[data-lines]').forEach(function (box) {
      var b = blocks[+box.getAttribute('data-lines')], c = linesSvg(b), r = box.querySelector('input'), up = function () {
        var i = +r.value, cur = box.querySelector('.cur'); cur.setAttribute('x1', c.X(i)); cur.setAttribute('x2', c.X(i));
        box.querySelectorAll('.pt').forEach(function (p, k) { p.setAttribute('cx', c.X(i)); p.setAttribute('cy', c.Y(c.idx[k][i])); });
        box.querySelector('.ls-read').innerHTML = '<b>' + b.months[i] + '</b>' + b.series.map(function (s, k) { return '<span><i class="' + s.color + '"></i>' + esc(s.name) + ' <b>' + fmt(s.values[i]) + '</b> (' + Math.round(c.idx[k][i]) + ')</span>'; }).join('') + '<span>' + esc(b.row.name) + ' <b>' + b.row.values[i] + '</b></span>';
        r.setAttribute('aria-valuetext', b.months[i]);
      }; r.oninput = up; up();
    });
  }
  function renderLesson() {
    var P = S.lesson, l = P.l, NAMES = ['Khái niệm', 'Tự giải thích', 'Bài nhỏ'], blocks = P.step === 0 ? l.concept : P.step === 2 ? l.exercise : [], qs = P.step === 1 ? l.questions : P.step === 2 ? l.exerciseQuestions : [];
    S.view = 'session'; S.play = null; document.body.classList.add('in-session');
    app.innerHTML = '<div class="session lesson view-enter"><div class="s-top"><button class="icon-btn" id="lsClose" type="button" aria-label="Về trang chính">' + ic('x') + '</button>' +
      '<div class="s-prog" role="progressbar" aria-label="Tiến độ buổi học" aria-valuemin="0" aria-valuemax="3" aria-valuenow="' + (P.step + 1) + '"><i style="width:' + pct(P.step + 1, 3) + '%"></i></div><span class="s-count">' + (P.step + 1) + '/3</span></div>' +
      '<div class="eyebrow">' + esc(l.module) + '</div><h1 class="ls-title">' + esc(P.step ? NAMES[P.step] : l.title) + '</h1>' + (P.step ? '' : '<p class="ls-core">' + esc(l.core) + '</p>') +
      '<div class="stack">' + blocks.map(lessonBlock).join('') + qs.map(lessonQ).join('') + '</div></div>' +
      '<div class="dock"><div class="dock-in">' + (P.step ? '<button class="btn ls-back" type="button" id="lsBack">Quay lại</button>' : '') + '<button class="btn btn-primary ls-next" type="button" id="lsNext">' + ['Sang phần tự giải thích', 'Sang bài nhỏ', 'Nộp bài'][P.step] + ic('arrow', 'sm') + '</button></div></div>';
    wireBlocks(blocks); window.scrollTo(0, 0);
    var keep = function () { lessonPut(l.id, { ans: P.ans, step: P.step }); };
    app.querySelectorAll('[data-la]').forEach(function (el) { el.oninput = function () { P.ans[el.getAttribute('data-la')] = el.value; keep(); }; });
    var go = function (n) { P.step = n; keep(); renderLesson(); };
    $('lsClose').onclick = function () { keep(); renderHome(); };
    if ($('lsBack')) $('lsBack').onclick = function () { go(P.step - 1); };
    $('lsNext').onclick = function () {
      if (P.step < 2) { go(P.step + 1); return; }
      var miss = L.all(l).filter(function (q) { return !String(P.ans[q.id] == null ? '' : P.ans[q.id]).trim(); }).length;
      (miss ? confirmBox('Còn ' + miss + ' câu chưa trả lời', 'Nộp xong sẽ hiện đáp án mẫu. Anh vẫn muốn nộp?', 'Nộp bài') : Promise.resolve(true)).then(function (ok) { if (ok) submitLesson(); });
    };
  }
  function submitLesson() {
    var P = S.lesson, l = P.l;
    if (!S.st.lessons) S.st.lessons = {};
    S.st.lessons[l.id] = S.today;
    lessonPut(l.id, { ans: P.ans, step: 0, sent: S.today });
    queueHist(L.entry(l, P.ans, S.today)); save(); renderLessonResult();
  }
  function lessonAnswers(l, answers) {
    return '<ol class="ls-res">' + answers.map(function (x) {
      var q = l && L.all(l).filter(function (y) { return y.id === x.id; })[0], st = x.ok === true ? 'good' : x.ok === false ? 'bad' : '';
      return '<li class="card"><p class="ls-qt">' + esc(x.q) + '</p>' + (st ? '<span class="badge ' + st + '">' + (x.ok ? 'Đúng' : 'Chưa đúng') + '</span>' : '') +
        '<p class="ls-a"><small>Anh trả lời</small>' + (x.a ? esc(x.a) : '<em>Bỏ trống</em>') + '</p>' + (q ? '<p class="ls-a model"><small>Đáp án mẫu</small>' + esc(q.model) + '</p>' : '') + '</li>';
    }).join('') + '</ol>';
  }
  function renderLessonResult() {
    var P = S.lesson, l = P.l, e = P.ans && L.entry(l, P.ans, S.today);
    S.view = 'lesson'; S.play = null; document.body.classList.remove('in-session');
    app.innerHTML = '<div class="page lesson view-enter" style="max-width:720px"><button class="btn-text back" type="button" id="lsHome">' + ic('arrow', 'sm flip') + 'Trang chính</button>' +
      '<div class="eyebrow">' + esc(l.module) + '</div><h1 class="ls-title">Đã nộp: ' + esc(l.title) + '</h1>' +
      '<p class="muted">' + (e ? 'Câu có đáp án máy: đúng ' + e.score + '. Câu tự viết: so với đáp án mẫu bên dưới, trợ lý sẽ đọc bài trên Sheet và nhận xét sau.' : 'Bài này nộp ở thiết bị khác. Câu trả lời nằm trong Lịch sử học.') + '</p>' +
      (e ? lessonAnswers(l, e.answers) : '') + '<div class="row" style="margin-top:16px"><button class="btn" type="button" id="lsAgain">' + ic('refresh', 'sm') + 'Làm lại từ đầu</button><button class="btn" type="button" id="lsHist">' + ic('history', 'sm') + 'Lịch sử học</button></div></div>' + footer();
    window.scrollTo(0, 0);
    $('lsHome').onclick = function () { renderHome(); };
    $('lsHist').onclick = openHistory;
    $('lsAgain').onclick = function () { S.lesson = { l: l, ans: {}, step: 0 }; lessonPut(l.id, { ans: {}, step: 0 }); renderLesson(); };
  }

  // ───────── phiên học ─────────
  var KIND = { learn: ['sparkles', 'Từ mới · gõ lại', 'new'], vi2en: ['refresh', 'Nhớ lại', ''], cloze: ['pen', 'Điền vào câu', ''] };
  function startQuest() {
    var r = E.buildQuest(S.st, S.deck, S.today); save();
    S.play = { mode: 'daily', q: r.quest, i: 0, inputs: [], results: [], graded: null, before: snap() };
    renderSession();
  }
  function startBoss() {
    try {
      var q = E.startBoss(S.st, S.deck, S.today); save();
      S.play = { mode: 'boss', q: q, i: 0, inputs: [], results: [], graded: null, before: snap() };
      renderSession();
    } catch (e) { toast('bad', esc(e.message)); }
  }
  function startTopicStudy(gid) {
    try {
      var q = E.startTopicStudy(S.st, S.deck, S.today, gid); save();
      S.play = { mode: 'topic', q: q, i: 0, inputs: [], results: [], graded: null, before: snap() };
      renderSession();
    } catch (e) { toast('bad', esc(e.message)); }
  }
  function startTopicBoss() {
    try {
      var q = E.startTopicBoss(S.st, S.deck, S.today); save();
      S.play = { mode: 'boss', q: q, i: 0, inputs: [], results: [], graded: null, before: snap() };
      renderSession();
    } catch (e) { toast('bad', esc(e.message)); }
  }
  // Khối boss chuyên đề trong thẻ Chuyên đề ở trang chính (RULES §5b)
  function topicBossHtml(tb) {
    if (!tb || !tb.total) return '';
    var locked = tb.retryAfter && S.today < tb.retryAfter, can = tb.ready && !locked;
    var line = tb.won && !can ? 'Đã hạ — vẫn có thể đánh lại để luyện khi đủ điều kiện.' : can ? 'Tối đa ' + E.TOPIC_BOSS.maxItems + ' câu từ thẻ đã học (cần ≥ ' + Math.round(E.CFG.bossPass * 100) + '%) + bài bảo vệ mô hình bằng tiếng Anh dùng ≥ ' + E.CFG.bossMinTerms + ' thuật ngữ.'
      : locked ? 'Khoá tới ' + E.viDate(tb.retryAfter) + ' sau trận thua.' : tb.reason;
    return '<div class="boss ' + (can ? '' : 'locked') + '" style="margin-top:14px"><span class="boss-ic">' + ic(tb.won ? 'crown' : can ? 'swords' : 'lock') + '</span><div style="flex:1;min-width:0">' +
      '<h3 id="tbT">Boss chuyên đề · ' + esc(tb.name) + (tb.won ? ' ✓' : '') + '</h3><p class="muted">' + esc(line) + '</p>' +
      (can ? '<button class="btn btn-danger" id="btnTopicBoss" style="margin-top:12px">' + ic('swords', 'sm') + (tb.won ? 'Đánh lại' : 'Vào trận') + '</button>' : '') + '</div></div>';
  }
  function snap() { return { xp: S.st.xp, hp: S.st.hp, streak: S.st.streak, shields: S.st.shields }; }
  function exampleHtml(card) { return esc(card.example).replace(/\[\[(.+?)\]\]/g, '<mark>$1</mark>'); }

  function renderSession() {
    S.view = 'session'; document.body.classList.add('in-session');
    var boss = S.play.mode === 'boss';
    app.innerHTML = '<div class="session' + (boss ? ' boss-mode' : '') + '">' +
      '<div class="s-top"><button class="icon-btn" id="sxClose" type="button" aria-label="Thoát lượt học">' + ic('x') + '</button>' +
      '<div class="s-prog" role="progressbar" aria-label="Tiến độ lượt" aria-valuemin="0" aria-valuemax="' + S.play.q.items.length + '" id="sProg"><i></i></div><span class="s-count" id="sCount"></span></div>' +
      '<div id="qBox"></div></div>' +
      '<div class="dock" id="dock"><div class="dock-in" id="dockIn"></div></div>';
    $('sxClose').onclick = function () {
      confirmBox('Thoát lượt này?', S.play.mode === 'topic' ? 'Câu trả lời của lượt chủ đề này chưa được tính. Chọn lại chủ đề để học từ đầu.' : 'Câu trả lời của lượt này chưa được tính. ' + (boss ? 'Trận boss' : 'Nhiệm vụ') + ' vẫn giữ nguyên để làm lại từ đầu.', 'Thoát', { danger: true })
        .then(function (ok) { if (ok) renderHome(); });
    };
    renderItem();
    window.scrollTo(0, 0);
  }
  function setProg(done) {
    var n = S.play.q.items.length;
    $('sProg').firstChild.style.width = pct(done, n) + '%';
    $('sProg').setAttribute('aria-valuenow', done);
    $('sCount').textContent = Math.min(S.play.i + 1, n) + '/' + n;
  }
  function renderItem() {
    var P = S.play, it = P.q.items[P.i], card = S.deck.byId[it.id], k = KIND[it.type], h = '';
    P.graded = null;
    h += '<div class="view-enter"><span class="kind ' + k[2] + '">' + ic(k[0], 'sm') + (P.mode === 'boss' ? 'Boss · ' : P.mode === 'topic' ? esc(P.q.name) + ' · ' : card.stage === 0 ? 'Chuyên đề · ' : '') + k[1] + '</span>';
    if (it.type === 'learn') {
      h += '<p class="q-title">Từ mới — đọc, nghe rồi gõ lại chính xác:</p><div class="q-term" lang="en"><b>' + esc(card.terms[0]) + '</b>' + sayBtn(card.terms[0]) + '</div>' +
        '<p class="q-meaning">' + esc(card.vi) + '</p><div class="q-example" lang="en">' + exampleHtml(card) + '</div>' +
        (card.note ? '<p class="hint-note" style="display:flex;gap:6px;align-items:center;margin-top:10px">' + ic('bulb', 'sm') + esc(card.note) + '</p>' : '');
    } else if (it.type === 'vi2en') {
      h += '<p class="q-title">Gõ cụm tiếng Anh có nghĩa:</p><p class="q-prompt">' + esc(it.prompt) + '</p><div class="hint" lang="en" aria-label="Gợi ý chữ cái">' + esc(it.hint) + '</div>';
    } else {
      h += '<p class="q-title">Điền cụm còn thiếu vào câu:</p><p class="q-cloze" lang="en">' + esc(it.prompt).replace(/(\w)_____/, '<span class="blank">$1</span>') + '</p><p class="q-meaning">Nghĩa: ' + esc(it.hint) + '</p>';
    }
    h += '<form class="answer" id="ansForm" autocomplete="off"><label class="sr-only" for="ans">Câu trả lời</label>' +
      '<input id="ans" type="text" lang="en" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" placeholder="Gõ câu trả lời…">' +
      '<div class="answer-tip"><span id="ansTip"><kbd>Enter</kbd> để kiểm tra</span><button class="btn-text" type="button" id="btnSkip" style="min-height:32px;padding:0 6px">Không nhớ</button></div></form></div>';
    $('qBox').innerHTML = h;
    $('dock').className = 'dock';
    $('dockIn').innerHTML = '<div class="fb"></div><button class="btn btn-primary" type="button" id="btnCheck">Kiểm tra</button>';
    setProg(P.i);
    var input = $('ans');
    input.focus({ preventScroll: true });
    $('ansForm').onsubmit = function (ev) { ev.preventDefault(); P.graded ? next() : check(input.value); };
    $('btnCheck').onclick = function () { P.graded ? next() : check(input.value); };
    $('btnSkip').onclick = function () { if (!P.graded) check(''); };
  }
  function check(value) {
    var P = S.play, it = P.q.items[P.i], card = S.deck.byId[it.id];
    var g = E.gradeItem(S.deck, it, value);
    P.graded = g; P.inputs.push(value); P.results.push(g);
    var input = $('ans'); input.readOnly = true; input.classList.add(g.result);
    $('btnSkip').hidden = true; $('ansTip').innerHTML = '<kbd>Enter</kbd> để tiếp tục';
    var T = { right: ['check', 'Chính xác!'], near: ['minus', 'Gần đúng — chú ý chính tả'], wrong: ['x', value.trim() ? 'Chưa đúng' : 'Đáp án là'] }[g.result];
    $('dock').className = 'dock ' + g.result;
    $('dockIn').innerHTML = '<div class="fb" aria-live="assertive"><span class="fb-ic">' + ic(T[0]) + '</span><div style="min-width:0">' +
      '<div class="fb-t">' + T[1] + '</div>' +
      (g.result !== 'right' ? '<div class="fb-a" lang="en"><b>' + esc(g.answer) + '</b> ' + sayBtn(g.answer) + '</div>' : '') +
      '<div class="fb-x" lang="en">' + esc(g.example) + '</div>' + (g.note && g.result !== 'right' ? '<div class="fb-x">' + esc(g.note) + '</div>' : '') +
      '</div></div><button class="btn ' + (g.result === 'wrong' ? 'btn-danger' : 'btn-success') + '" type="button" id="btnCheck">' + (P.i + 1 < P.q.items.length ? 'Tiếp tục' : P.mode === 'boss' ? 'Sang bài viết' : 'Xem kết quả') + '</button>';
    $('btnCheck').onclick = next;
    setProg(P.i + 1);
    if (g.result === 'right' && it.type === 'learn') speak(card.terms[0]);
    input.focus({ preventScroll: true });
  }
  function next() {
    var P = S.play; P.i++;
    if (P.i < P.q.items.length) { renderItem(); return; }
    if (P.mode === 'boss') renderEssay(); else if (P.mode === 'topic') finishTopic(); else finishQuest();
  }
  // Kết quả lượt học chủ đề: không có câu thật / thưởng ngày (RULES §1b)
  function finishTopic() {
    var P = S.play, r = E.answerTopic(S.st, S.deck, S.today, P.inputs), g = r.progress || { seen: 0, total: 0, strong: 0, due: 0 };
    queueHist({ kind: 'quest', day: S.today, stage: 'Chủ đề · ' + r.name, score: r.score + '/' + r.total, items: r.results.map(function (x) { return [x.id, x.result, x.input || '']; }) });
    save();
    S.play = null; S.view = 'result'; document.body.classList.remove('in-session');
    var c = countBy(r.results), more = g.due || g.seen < g.total;
    var h = '<div class="session view-enter" style="padding-bottom:48px"><div class="stack">' +
      '<section class="card result-head">' + scoreRing(r.score, r.total) + '<h1>' + esc(r.name) + '</h1>' +
      '<p class="muted" style="margin:0">' + c.right + ' đúng · ' + c.near + ' gần đúng · ' + c.wrong + ' sai · chủ đề đã học ' + g.seen + '/' + g.total + ', thuộc ' + g.strong + '</p>' +
      '<div class="gains">' + gainsHtml(P.before, r.rewards) + '</div>' +
      (S.st.doneDays.indexOf(S.today) < 0 ? '<p class="muted" style="margin:10px 0 0">Lượt chủ đề không thay nhiệm vụ ngày — vẫn bấm <b>Bắt đầu</b> nhiệm vụ hôm nay để giữ chuỗi.</p>' : '') + '</section>' +
      '<section class="card" aria-labelledby="revT"><div class="card-h"><h2 id="revT">Xem lại ' + r.total + ' thẻ</h2></div>' + reviewList(r.results) + '</section>' +
      '<button class="btn btn-primary btn-block" id="btnTopicMore" type="button">' + ic(more ? 'sparkles' : 'refresh', 'sm') + (more ? 'Học tiếp chủ đề này' : 'Luyện lại chủ đề này') + '</button>' +
      '<button class="btn btn-block" id="btnHome" type="button" style="margin-top:10px">Về trang chính</button></div></div>';
    app.innerHTML = h; window.scrollTo(0, 0);
    $('btnHome').onclick = function () { renderHome(); };
    $('btnTopicMore').onclick = function () { startTopicStudy(r.group); };
  }

  // ───────── kết quả ngày ─────────
  function countBy(results) { var c = { right: 0, near: 0, wrong: 0 }; results.forEach(function (r) { c[r.result]++; }); return c; }
  function reviewList(results, onlyMiss) {
    var list = onlyMiss ? results.filter(function (r) { return r.result !== 'right'; }) : results;
    if (!list.length) return '<p class="muted" style="margin:0">Không có thẻ nào sai.</p>';
    return '<ul class="review">' + list.map(function (r) {
      return '<li><span class="mk ' + r.result + '">' + ic(r.result === 'right' ? 'check' : r.result === 'near' ? 'minus' : 'x') + '</span><div style="min-width:0;flex:1">' +
        '<b lang="en">' + esc(r.answer) + '</b> <span class="vi">— ' + esc(r.vi) + '</span>' +
        (r.result !== 'right' ? '<small>Anh gõ: <s>' + esc(r.input || '(bỏ trống)') + '</s></small>' : '') + '<small lang="en">' + esc(r.example) + '</small></div>' + sayBtn(r.answer) + '</li>';
    }).join('') + '</ul>';
  }
  function rewardChip(text) {
    var t = stripEmoji(text), icon = /khiên/i.test(t) ? ['shield', 'shield'] : /cấp/i.test(t) ? ['crown', 'xp'] : /Hồi sinh/i.test(t) ? ['heart', 'hp'] : /thưởng thật/i.test(t) ? ['gift', 'good'] : ['trophy', 'good'];
    return '<span class="gain ' + icon[1] + '">' + ic(icon[0], 'sm') + esc(t) + '</span>';
  }
  function gainsHtml(before, extra) {
    var st = S.st, g = '', dx = st.xp - before.xp, dh = st.hp - before.hp;
    g += '<span class="gain xp">' + ic('zap', 'sm') + (dx >= 0 ? '+' : '') + dx + ' XP</span>';
    if (dh) g += '<span class="gain hp">' + ic('heart', 'sm') + (dh > 0 ? '+' : '') + dh + ' HP</span>';
    if (st.streak > before.streak) g += '<span class="gain streak">' + ic('flame', 'sm') + 'Chuỗi ' + st.streak + ' ngày</span>';
    return g + (extra || []).map(rewardChip).join('');
  }
  function scoreRing(score, total, boss) {
    var C = 2 * Math.PI * 44, p = pct(score, total);
    return '<div class="score-ring' + (boss ? ' boss' : '') + '" role="img" aria-label="' + score + ' trên ' + total + ' đúng"><svg viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="44"/><circle class="fg" cx="50" cy="50" r="44" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - p / 100)).toFixed(1) + '"/></svg>' +
      '<div class="ring-txt"><div><b>' + score + '</b><small>/' + total + ' đúng</small></div></div></div>';
  }
  function finishQuest() {
    var P = S.play, r = E.answerQuest(S.st, S.deck, S.today, P.inputs);
    queueHist({ kind: 'quest', day: S.today, stage: S.st.stage, score: r.score + '/' + r.total, items: r.results.map(function (x) { return [x.id, x.result, x.input || '']; }) });
    save();
    S.play = null; S.view = 'result'; document.body.classList.remove('in-session');
    var c = countBy(r.results), ratio = r.score / (r.total || 1);
    var title = ratio >= 0.9 ? 'Xuất sắc!' : ratio >= 0.7 ? 'Làm tốt lắm!' : 'Đã xong — thẻ sai sẽ quay lại ngày mai';
    var sentDone = (S.st.bonusDays.sentence || []).indexOf(S.today) >= 0;
    var h = '<div class="session view-enter" style="padding-bottom:48px"><div class="stack">' +
      '<section class="card result-head">' + scoreRing(r.score, r.total) + '<h1>' + title + '</h1>' +
      '<p class="muted" style="margin:0">' + c.right + ' đúng · ' + c.near + ' gần đúng · ' + c.wrong + ' sai' + (r.firstToday ? '' : ' · đã tính thưởng ngày trước đó') + '</p>' +
      '<div class="gains">' + gainsHtml(P.before, r.rewards) + '</div></section>';
    h += '<section class="card" id="sentCard" aria-labelledby="sentT"><div class="card-h"><h2 id="sentT">Câu thật</h2><span class="aside">' + (sentDone ? 'Đã nhận XP hôm nay' : 'tới +' + E.CFG.xp.sentence + ' XP') + '</span></div>' +
      '<p class="muted" style="margin:0">Viết 1–2 câu tiếng Anh về việc hôm nay, dùng ít nhất 2 từ của kho. AI sẽ chấm, chỉ lỗi và đề xuất bản viết tốt hơn. Gợi ý:</p>' +
      '<div class="terms" id="sentTerms">' + r.words.map(function (w) { return '<span class="term" data-w="' + esc(w) + '" lang="en">' + ic('check', 'sm') + esc(w) + '</span>'; }).join('') + '</div>' +
      '<label class="sr-only" for="sent">Câu thật</label><textarea class="write" id="sent" lang="en" spellcheck="true" placeholder="Today I …"></textarea>' +
      '<div class="row" style="justify-content:space-between;margin-top:10px"><span class="counter" id="sentCnt">Đã dùng <b>0</b> từ của kho</span>' +
      '<button class="btn btn-primary btn-sm" id="btnSent" type="button">' + ic('sparkles', 'sm') + 'Phân tích bằng AI</button></div>' +
      '<div class="field-err" id="sentErr" role="alert"></div>' + privacyNote() +
      '<div id="sentAi" aria-live="polite"></div></section>';
    var left = E.questPlan(S.st, S.deck, S.today).dueTotal;
    h += '<section class="card" aria-labelledby="revT"><div class="card-h"><h2 id="revT">Xem lại ' + r.total + ' thẻ</h2></div>' + reviewList(r.results) + '</section>' +
      (left ? '<button class="btn btn-primary btn-block" id="btnMore" type="button">' + ic('refresh', 'sm') + 'Ôn thêm ' + Math.min(left, E.CFG.reviewCap) + ' thẻ · còn ' + left + ' tới hạn</button>' : '') +
      '<button class="btn ' + (left ? '' : 'btn-primary') + ' btn-block" id="btnHome" type="button"' + (left ? ' style="margin-top:10px"' : '') + '>Về trang chính</button></div></div>';
    app.innerHTML = h; window.scrollTo(0, 0);
    $('btnHome').onclick = function () { renderHome(); };
    if ($('btnMore')) $('btnMore').onclick = startQuest;
    var pool = S.deck.cards.filter(function (x) { return x.stage <= S.st.stage; });
    var want = r.words.map(function (w) { return S.deck.cards.filter(function (x) { return x.terms[0] === w; })[0]; }).filter(Boolean);
    $('sent').oninput = function () {
      var used = E.termsUsed(S.deck, this.value, pool), on = E.termsUsed(S.deck, this.value, want);
      document.querySelectorAll('#sentTerms .term').forEach(function (t) { t.classList.toggle('on', on.indexOf(t.getAttribute('data-w')) >= 0); });
      $('sentCnt').innerHTML = 'Đã dùng <b>' + used.length + '</b> từ của kho' + (used.length ? ': ' + esc(used.join(', ')) : '');
      $('sentErr').textContent = '';
    };
    $('btnSent').onclick = function () {
      var text = $('sent').value.trim(), used = E.termsUsed(S.deck, text, pool);
      if (used.length < 2) { $('sentErr').textContent = 'Câu mới dùng ' + used.length + ' từ của kho — cần ít nhất 2.'; $('sent').focus(); return; }
      var stage = E.stageInfo(S.deck, S.st.stage);
      runReview($('sentAi'), $('btnSent'), { kind: 'sentence', text: text, words: used.concat(r.words).filter(function (w, i, a) { return a.indexOf(w) === i; }), stage: stage && stage.name },
        function (rv) { // thành công → XP theo điểm AI (1 lần/ngày)
          var b = E.bonus(S.st, S.today, 'sentence', rv.score);
          if (b.ok) { save(); toast('good', '+' + b.xp + ' XP câu thật (AI chấm ' + rv.score + '/20)'); $('sentCard').querySelector('.aside').textContent = '+' + b.xp + ' XP'; }
        },
        function () { // AI lỗi → cho tự chấm như cũ
          if ((S.st.bonusDays.sentence || []).indexOf(S.today) >= 0) return '';
          return '<button class="btn btn-sm" type="button" id="btnSelf">' + ic('check', 'sm') + 'Tự chấm (+' + E.CFG.xp.sentenceAuto + ' XP)</button>';
        });
    };
  }

  // ───────── AI: phân tích câu viết (Gemini qua Apps Script) ─────────
  var ISSUE_TYPE = { grammar: 'Ngữ pháp', collocation: 'Kết hợp từ', word_choice: 'Chọn từ', spelling: 'Chính tả', tone: 'Văn phong', clarity: 'Rõ ý' };
  function privacyNote() { return '<p class="muted ai-note">' + ic('shield', 'sm') + 'AI dùng Gemini gói miễn phí — không ghi tên khách hàng, số liệu thật của ngân hàng.</p>'; }
  function highlightText(text, issues) {
    var marks = [];
    issues.forEach(function (x, i) {
      if (!x.original) return;
      var at = text.indexOf(x.original);
      if (at >= 0 && !marks.some(function (m) { return at < m.end && at + x.original.length > m.start; })) marks.push({ start: at, end: at + x.original.length, n: i + 1 });
    });
    marks.sort(function (a, b) { return a.start - b.start; });
    var out = '', pos = 0;
    marks.forEach(function (m) { out += esc(text.slice(pos, m.start)) + '<mark class="err">' + esc(text.slice(m.start, m.end)) + '<sup>' + m.n + '</sup></mark>'; pos = m.end; });
    return out + esc(text.slice(pos));
  }
  function reviewHtml(rv, text, meta) {
    var boss = !!rv.rubric, h = '<div class="ai view-enter">';
    h += '<div class="ai-head"><div class="ai-score' + (rv.score >= 16 ? ' good' : rv.score >= 11 ? '' : ' low') + '"><b>' + rv.score + '</b><small>/20</small></div>' +
      '<div style="min-width:0"><div class="eyebrow">' + ic('sparkles', 'sm') + ' Nhận xét AI</div><p class="ai-sum">' + esc(rv.summary) + '</p></div></div>';
    if (boss) {
      h += '<div class="rubric">' + [['content', 'Nội dung'], ['structure', 'Cấu trúc'], ['language', 'Ngôn ngữ'], ['impact', 'Sức thuyết phục']].map(function (k) {
        var v = rv.rubric[k[0]];
        return '<div class="rb"><span>' + k[1] + '</span><div class="bar"><i style="width:' + v * 20 + '%"></i></div><b>' + v + '/5</b></div>';
      }).join('') + '</div>';
    }
    h += '<h3 class="ai-h">Bài của anh</h3><div class="ai-orig" lang="en">' + highlightText(text, rv.issues) + '</div>';
    if (rv.issues.length) {
      h += '<h3 class="ai-h">Cần sửa · ' + rv.issues.length + '</h3><ol class="fixes">' + rv.issues.map(function (x, i) {
        return '<li><span class="fix-n">' + (i + 1) + '</span><div style="min-width:0"><div class="fix-line" lang="en"><s>' + esc(x.original) + '</s>' + ic('arrow', 'sm') + '<b>' + esc(x.fix) + '</b></div>' +
          '<div class="fix-why"><span class="badge">' + esc(ISSUE_TYPE[x.type] || 'Rõ ý') + '</span>' + esc(x.why) + '</div></div></li>';
      }).join('') + '</ol>';
    } else h += '<div class="alert good" style="margin-top:12px">' + ic('check', 'sm') + '<span>Không có lỗi cần sửa — câu đã chuẩn.</span></div>';
    h += '<h3 class="ai-h">Bản viết tốt hơn</h3><div class="better" lang="en"><p>' + esc(rv.improved) + '</p><div class="better-act">' + sayBtn(rv.improved) +
      '<button class="speak" type="button" data-copy="' + esc(rv.improved) + '" aria-label="Chép bản viết" title="Chép">' + ic('copy') + '</button></div></div>';
    if (rv.spoken && rv.spoken !== rv.improved) h += '<h3 class="ai-h">Bản để nói trong họp</h3><div class="better spoken" lang="en"><p>' + esc(rv.spoken) + '</p><div class="better-act">' + sayBtn(rv.spoken) + '</div></div>';
    if (rv.vocab_tip) h += '<p class="ai-tip">' + ic('bulb', 'sm') + '<span>' + esc(rv.vocab_tip) + '</span></p>';
    h += '<p class="ai-meta">' + esc(meta || '') + '</p></div>';
    return h;
  }
  function runReview(box, btn, req, onOk, onFailExtra) {
    var label = btn.innerHTML;
    btn.disabled = true; btn.innerHTML = ic('refresh', 'sm') + 'Đang phân tích…';
    box.innerHTML = '<div class="ai-loading" role="status"><div class="skel" style="height:64px;border-radius:14px"></div><div class="skel" style="height:14px;width:70%;border-radius:7px"></div><div class="skel" style="height:14px;width:50%;border-radius:7px"></div>' +
      '<p class="muted" style="margin:0">' + ic('sparkles', 'sm') + ' AI đang đọc bài của anh — thường 3–10 giây.</p></div>';
    api('review', Object.assign({ keep: true, day: S.today }, req), 70000).then(function (r) {
      btn.disabled = false; btn.innerHTML = ic('refresh', 'sm') + 'Phân tích lại';
      if (!r.ok) throw Object.assign(new Error(r.error || 'Lỗi AI'), { retriable: r.retriable });
      box.innerHTML = reviewHtml(r.review, req.text, (r.model || '') + ' · ' + ((r.ms / 1000).toFixed(1)) + ' giây' + (r.left != null ? ' · còn ' + r.left + ' lượt hôm nay' : '') + (r.saved ? ' · đã lưu vào Lịch sử' : ''));
      if (onOk) onOk(r.review);
    }).catch(function (e) {
      btn.disabled = false; btn.innerHTML = label;
      var extra = onFailExtra ? onFailExtra() : '';
      box.innerHTML = '<div class="alert warn" style="margin-top:12px">' + ic('alert', 'sm') + '<span><b>Chưa phân tích được.</b> ' + esc(e.message) + '</span></div>' + (extra ? '<div class="row" style="margin-top:10px">' + extra + '</div>' : '');
    });
  }
  document.addEventListener('click', function (ev) { // AI lỗi → tự chấm câu thật như bản cũ
    var b = ev.target.closest && ev.target.closest('#btnSelf'); if (!b || !S.st) return;
    var r = E.bonus(S.st, S.today, 'sentence', E.CFG.xp.sentenceAuto);
    if (r.ok) { save(); toast('good', '+' + r.xp + ' XP câu thật (tự chấm)'); }
    b.remove();
  });
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-copy]'); if (!b) return;
    var txt = b.getAttribute('data-copy');
    (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { toast('good', 'Đã chép bản viết'); }, function () { toast('warn', 'Trình duyệt chặn chép — hãy bôi đen để chép.'); });
  });

  // ───────── boss: bài viết + kết quả ─────────
  function renderEssay() {
    var P = S.play; S.view = 'essay'; document.body.classList.remove('in-session');
    var pool = E.stageCards(S.deck, P.q.stage), need = E.CFG.bossMinTerms, scope = P.q.topic ? 'thuật ngữ chuyên đề' : 'từ của chặng';
    app.innerHTML = '<div class="session boss-mode view-enter" style="padding-bottom:48px"><div class="s-top"><span class="kind">' + ic('swords', 'sm') + 'Boss · đòn cuối</span><span class="s-count" style="margin-left:auto">' + P.q.items.length + '/' + P.q.items.length + '</span></div>' +
      '<section class="card"><h2 style="margin:0 0 8px;font-size:18px">' + (P.q.topic ? 'Bài bảo vệ mô hình · ' + esc(E.TOPIC_BOSS.name) : 'Bài viết boss') + '</h2><div class="boss-prompt" lang="en">' + esc(P.q.prompt) + '</div>' +
      '<p class="muted" style="margin:0 0 12px">Viết tiếng Anh, dùng ít nhất <b>' + need + '</b> ' + (P.q.topic ? 'thuật ngữ chuyên đề (target definition, AUC, cut-off, PSI…)' : 'từ/cụm của chặng ' + P.q.stage) + '. Nộp xong, AI chấm theo rubric 4 trục và đề xuất bản viết tốt hơn.</p>' + privacyNote() + '' +
      '<label class="sr-only" for="essay">Bài viết boss</label><textarea class="write" id="essay" lang="en" spellcheck="true" style="min-height:220px"></textarea>' +
      '<div class="row" style="justify-content:space-between;margin-top:10px"><span class="counter" id="essCnt">Đã dùng <b>0/' + need + '</b> ' + scope + '</span></div>' +
      '<div class="terms" id="essTerms"></div>' +
      '<button class="btn btn-danger btn-block" id="btnEssay" type="button">' + ic('swords', 'sm') + 'Nộp bài — tung đòn cuối</button></section></div>';
    window.scrollTo(0, 0); $('essay').focus();
    var used = [];
    $('essay').oninput = function () {
      used = E.termsUsed(S.deck, this.value, pool);
      $('essCnt').innerHTML = 'Đã dùng <b>' + used.length + '/' + need + '</b> ' + scope;
      $('essTerms').innerHTML = used.map(function (w) { return '<span class="term on" lang="en">' + ic('check', 'sm') + esc(w) + '</span>'; }).join('');
    };
    $('btnEssay').onclick = function () {
      var go = used.length >= need ? Promise.resolve(true)
        : confirmBox('Bài viết chưa đủ từ', 'Bài mới dùng ' + used.length + '/' + need + ' ' + scope + ' — nộp lúc này chắc chắn thua phần bài viết. Vẫn nộp?', 'Vẫn nộp', { danger: true });
      go.then(function (ok) { if (ok) finishBoss($('essay').value); });
    };
  }
  function finishBoss(essay) {
    var P = S.play, r = E.answerBoss(S.st, S.deck, S.today, P.inputs, essay);
    queueHist({ kind: 'boss-quiz', day: S.today, stage: P.q.stage, score: r.score + '/' + r.total, items: r.results.map(function (x) { return [x.id, x.result, x.input || '']; }) });
    save();
    S.play = null; S.view = 'result';
    var h = '<div class="session view-enter" style="padding-bottom:48px"><div class="stack"><section class="card result-head">' + scoreRing(r.score, r.total, !r.win) +
      '<h1>' + (r.win ? 'Chiến thắng!' : 'Chưa hạ được boss') + '</h1>' +
      '<p class="muted" style="margin:0">' + (r.win ? (r.topic ? 'Anh đã bảo vệ được mô hình bằng tiếng Anh — dùng bài AI sửa bên dưới để tập nói trước buổi bảo vệ 30/01.' : 'Chặng mới đã mở.') : 'Đánh lại từ ' + E.viDate(r.retryAfter) + '. Thẻ sai sẽ quay lại trong nhiệm vụ ngày.') + '</p>' +
      '<div class="gains">' + (r.win ? gainsHtml(P.before, r.rewards) : '') + '</div></section>' +
      '<section class="card"><div class="stack" style="gap:8px">' +
      '<div class="alert ' + (r.quizOk ? 'good' : 'bad') + '">' + ic(r.quizOk ? 'check' : 'x', 'sm') + '<span><b>Trắc nghiệm ' + r.score + '/' + r.total + '</b> (cần ' + r.needScore + ')</span></div>' +
      '<div class="alert ' + (r.essayOk ? 'good' : 'bad') + '">' + ic(r.essayOk ? 'check' : 'x', 'sm') + '<span><b>Bài viết dùng ' + r.used.length + ' từ</b> (cần ' + r.needTerms + ')' + (r.used.length ? ': ' + esc(r.used.join(', ')) : '') + '</span></div></div></section>' +
      (essay.trim().length >= 8 ? '<section class="card" aria-labelledby="essAiT"><div class="card-h"><h2 id="essAiT">Nhận xét bài viết</h2><span class="aside">rubric 4 trục</span></div>' +
        '<div class="row"><button class="btn btn-sm" type="button" id="btnEssAi">' + ic('sparkles', 'sm') + 'Phân tích bằng AI</button></div><div id="essAi" aria-live="polite"></div></section>' : '') +
      '<section class="card"><div class="card-h"><h2>Thẻ cần ôn</h2></div>' + reviewList(r.results, true) + '</section>' +
      '<button class="btn btn-primary btn-block" id="btnHome" type="button">Về trang chính</button></div></div>';
    app.innerHTML = h; window.scrollTo(0, 0);
    $('btnHome').onclick = function () { renderHome(); };
    if ($('btnEssAi')) {
      var info = E.stageInfo(S.deck, P.q.stage);
      var go = function () { runReview($('essAi'), $('btnEssAi'), { kind: 'boss', text: essay.trim(), words: E.stageCards(S.deck, P.q.stage).map(function (c) { return c.terms[0]; }), prompt: P.q.prompt, stage: P.q.topic ? E.TOPIC_NAME + ' · ' + E.TOPIC_BOSS.name : info && info.name }); };
      $('btnEssAi').onclick = go; go(); // tự phân tích ngay khi nộp bài
    }
  }

  // ───────── lịch sử học: xem lại phiên trước để ôn tập ─────────
  // Nguồn: tab History trên Sheet. Nhiệm vụ/boss → gửi kèm lệnh save (hàng đợi S.histQ, không mất khi mạng lỗi);
  // câu thật/bài boss → server tự lưu ngay khi AI chấm xong (review keep:true).
  var HK = { quest: ['target', 'Nhiệm vụ ngày'], 'boss-quiz': ['swords', 'Boss · trắc nghiệm'], sentence: ['pen', 'Câu thật'], boss: ['swords', 'Bài viết boss'], lesson: ['bulb', 'Buổi học'] };
  function queueHist(e) { S.histQ.push(e); }
  function histCards(items) {
    return (items || []).map(function (x) {
      var c = S.deck.byId[x[0]]; if (!c) return null;
      return { id: x[0], result: x[1], input: x[2], answer: c.terms[0], vi: c.vi, example: E.plainExample(c) };
    }).filter(Boolean);
  }
  function openHistory() {
    if (!S.st) return;
    if (S.view === 'session' || S.view === 'essay') { toast('warn', 'Làm xong lượt đang dở rồi hẵng mở lịch sử.'); return; }
    S.hist = { filter: S.hist ? S.hist.filter : 'all', items: [], offset: 0, more: false, total: null, quiz: S.hist ? S.hist.quiz : false };
    renderHistory(); loadHistory(false);
  }
  function renderHistory() {
    S.view = 'history'; document.body.classList.remove('in-session');
    var H = S.hist, F = [['all', 'Tất cả', 'history'], ['ai', 'Câu viết & AI', 'sparkles'], ['wrong', 'Thẻ hay sai', 'refresh']];
    app.innerHTML = '<div class="page hist view-enter">' +
      '<button class="btn-text back" type="button" id="histBack">' + ic('arrow', 'sm flip') + 'Trang chính</button>' +
      '<div class="hist-head"><div><h1>Lịch sử học</h1><p class="muted">Xem lại câu đã viết, nhận xét AI và thẻ hay sai để ôn tập.</p></div></div>' +
      '<div class="hist-bar"><div class="seg" role="group" aria-label="Lọc lịch sử">' + F.map(function (f) {
        return '<button type="button" data-hf="' + f[0] + '" aria-pressed="' + (H.filter === f[0]) + '">' + ic(f[2], 'sm') + f[1] + '</button>';
      }).join('') + '</div>' +
      '<label class="switch"><input type="checkbox" id="histQuiz"' + (H.quiz ? ' checked' : '') + (H.filter === 'wrong' ? ' disabled' : '') + '><span>Tự kiểm tra — che bản sửa</span></label></div>' +
      '<div id="histBody" class="' + (H.quiz ? 'quiz' : '') + '"></div></div>' + footer();
    window.scrollTo(0, 0);
    $('histBack').onclick = function () { renderHome(); };
    document.querySelectorAll('[data-hf]').forEach(function (b) {
      b.onclick = function () { var f = b.getAttribute('data-hf'); if (f === H.filter) return; H.filter = f; H.items = []; H.offset = 0; H.total = null; renderHistory(); loadHistory(false); };
    });
    $('histQuiz').onchange = function () { H.quiz = this.checked; $('histBody').classList.toggle('quiz', H.quiz); $('histBody').querySelectorAll('.ai.peek').forEach(function (x) { x.classList.remove('peek'); }); };
    drawHistory();
  }
  function loadHistory(more) {
    var H = S.hist, f = H.filter;
    if (!more) $('histBody').innerHTML = '<div class="stack" aria-busy="true"><div class="skel" style="height:72px"></div><div class="skel" style="height:72px"></div><div class="skel" style="height:72px"></div></div>';
    var req = f === 'wrong' ? { kind: 'quest', limit: 100 } : { kind: f === 'ai' ? 'ai' : 'all', limit: 20, offset: H.offset };
    var btn = $('histMore'); if (btn) { btn.disabled = true; btn.innerHTML = ic('refresh', 'sm') + 'Đang tải…'; }
    api('history', req, 45000).then(function (r) {
      if (!r.ok) throw new Error(r.error);
      if (S.view !== 'history' || H.filter !== f) return;
      H.items = H.items.concat(r.items); H.offset = H.items.length; H.more = f !== 'wrong' && r.more; H.total = r.total;
      drawHistory();
    }).catch(function (e) {
      if (S.view !== 'history') return;
      if (isAuthErr(e.message)) { LS.del(K.token); renderLogin(e.message); return; }
      $('histBody').innerHTML = '<div class="alert warn">' + ic('alert', 'sm') + '<span><b>Chưa tải được lịch sử.</b> ' + esc(e.message) +
        ' <button class="btn-text" type="button" id="histRetry" style="min-height:32px">Thử lại</button></span></div>';
      $('histRetry').onclick = function () { H.items = []; H.offset = 0; loadHistory(false); };
    });
  }
  function histEmpty(msg) {
    return '<div class="card hist-empty">' + ic('history', 'lg') + '<p><b>' + msg + '</b></p><p class="muted">Lịch sử ghi từ bản v2.1 (04/12/2026): mỗi nhiệm vụ ngày, trận boss và mỗi lần AI chấm câu viết sẽ hiện ở đây.</p></div>';
  }
  function drawHistory() {
    var H = S.hist, box = $('histBody'); if (!box) return;
    if (H.filter === 'wrong') { box.innerHTML = drawWrong(H.items); return; }
    if (!H.items.length) { if (H.offset || H.total === 0) box.innerHTML = histEmpty(H.filter === 'ai' ? 'Chưa có câu viết nào được AI chấm.' : 'Chưa có phiên nào được ghi.'); return; }
    var days = [], by = {};
    H.items.forEach(function (it) { if (!by[it.day]) { by[it.day] = []; days.push(it.day); } by[it.day].push(it); });
    var firstAi = true, h = '';
    days.forEach(function (d) {
      h += '<section class="hist-day" aria-label="' + esc(dayLabel(d)) + '"><h2 class="hist-dh">' + ic('calendar', 'sm') + esc(dayLabel(d)) + '</h2><div class="hist-list">';
      by[d].forEach(function (it) {
        var ls = it.kind === 'lesson', ai = it.kind === 'sentence' || it.kind === 'boss', k = HK[it.kind] || ['history', it.kind], rv = it.data && it.data.review;
        var open = ai && firstAi && rv; if (open) firstAi = false;
        var sc = ai ? (rv ? rv.score : Number(it.score) || 0) : null, scCls = ai ? (sc >= 16 ? 'good' : sc >= 11 ? 'warn' : 'bad') : '';
        var badge = ai ? '<span class="badge ' + scCls + '">' + sc + '/20</span>' : '<span class="badge">' + esc(it.score) + ' đúng</span>';
        var sub = ai ? '<span class="hi-sub" lang="en">' + esc(it.text) + '</span>' : '<span class="hi-sub">' + esc(ls ? it.stage : missLine(it)) + '</span>';
        h += '<details class="card hist-item k-' + esc(it.kind) + '"' + (open ? ' open' : '') + '><summary><span class="hi-ic">' + ic(k[0], 'sm') + '</span>' +
          '<span class="hi-main"><b>' + esc(k[1]) + '</b>' + sub + '</span>' + badge + '<span class="hi-chev">' + ic('chevron', 'sm') + '</span></summary><div class="hi-body">';
        if (ai && rv) {
          if (it.kind === 'boss' && it.data.prompt) h += '<div class="boss-prompt" lang="en">' + esc(it.data.prompt) + '</div>';
          h += reviewHtml(rv, it.text, [it.data.model, it.time ? new Date(it.time).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : ''].filter(Boolean).join(' · '));
        } else if (ai) h += '<div class="ai-orig" lang="en">' + esc(it.text) + '</div>';
        else if (ls) h += lessonAnswers(L.byId(it.data.lesson), it.data.answers || []);
        else h += reviewList(histCards(it.data && it.data.items));
        h += '</div></details>';
      });
      h += '</div></section>';
    });
    if (H.more) h += '<button class="btn btn-block" type="button" id="histMore">Xem thêm phiên cũ hơn</button>';
    box.innerHTML = h;
    box.querySelectorAll('.hist-item .ai').forEach(function (a) {
      a.insertAdjacentHTML('afterbegin', '<button class="btn btn-sm ai-reveal" type="button">' + ic('bulb', 'sm') + 'Đã nhớ lại — hiện bản sửa</button>');
    });
    if ($('histMore')) $('histMore').onclick = function () { loadHistory(true); };
  }
  function missLine(it) {
    var cs = histCards(it.data && it.data.items), miss = cs.filter(function (c) { return c.result !== 'right'; });
    return miss.length ? 'Sai/gần đúng: ' + miss.map(function (c) { return c.answer; }).join(', ') : 'Không sai thẻ nào';
  }
  function drawWrong(items) {
    var agg = {}, order = [];
    items.forEach(function (it) { // mới nhất trước → lần đầu gặp = lần gần nhất
      histCards(it.data && it.data.items).forEach(function (c) {
        var a = agg[c.id];
        if (!a) { a = agg[c.id] = { c: c, seen: 0, miss: 0, lastMissDay: null, lastInput: '' }; order.push(c.id); }
        a.seen++;
        if (c.result !== 'right') { a.miss++; if (!a.lastMissDay) { a.lastMissDay = it.day; a.lastInput = c.input; } }
      });
    });
    var list = order.map(function (id) { return agg[id]; }).filter(function (a) { return a.miss > 0; })
      .sort(function (a, b) { return b.miss - a.miss || (b.lastMissDay > a.lastMissDay ? 1 : -1); }).slice(0, 40);
    if (!list.length) return histEmpty(items.length ? 'Chưa có thẻ nào sai trong ' + items.length + ' phiên gần nhất.' : 'Chưa có phiên nào được ghi.');
    return '<section class="card"><div class="card-h"><h2>' + list.length + ' thẻ hay sai</h2><span class="aside">trong ' + items.length + ' phiên gần nhất</span></div><ul class="review">' +
      list.map(function (a) {
        var box = S.st.cards[a.c.id] ? S.st.cards[a.c.id].box : 0;
        return '<li><span class="mk wrong">' + a.miss + '×</span><div style="min-width:0;flex:1"><b lang="en">' + esc(a.c.answer) + '</b> <span class="vi">— ' + esc(a.c.vi) + '</span>' +
          '<small>Sai ' + a.miss + '/' + a.seen + ' lần · gần nhất ' + esc(E.viDate(a.lastMissDay)) + (a.lastInput ? ' · anh gõ: <s>' + esc(a.lastInput) + '</s>' : '') + ' · đang ở hộp ' + box + '/5</small>' +
          '<small lang="en">' + esc(a.c.example) + '</small></div>' + sayBtn(a.c.answer) + '</li>';
      }).join('') + '</ul><p class="muted" style="margin:12px 0 0;font-size:13.5px">Thẻ sai đã tự về hộp 1 và sẽ quay lại trong nhiệm vụ ngày — đọc to cụm từ + câu ví dụ trước khi làm nhiệm vụ.</p></section>';
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('.ai-reveal'); if (!b) return;
    var a = b.closest('.ai'); a.classList.toggle('peek');
    b.innerHTML = a.classList.contains('peek') ? ic('x', 'sm') + 'Che lại' : ic('bulb', 'sm') + 'Đã nhớ lại — hiện bản sửa';
  });
  $('btnHistory').onclick = openHistory;

  // ───────── cài đặt ─────────
  var dlg = $('dlgSettings');
  function fillSettings() {
    $('ver').textContent = 'PO Vocab Quest ' + VER;
    $('logList').innerHTML = (S.st.log || []).slice(0, 20).map(function (l) { return '<li><span>' + esc(E.viDate(l.slice(0, 10))) + '</span>' + esc(logText(l.slice(13))) + '</li>'; }).join('') || '<li>Chưa có hoạt động.</li>';
    var up = (S.st.pauses || []).filter(function (p) { return p.to >= S.today; });
    $('pauseList').innerHTML = up.map(function (p) { return '<li><span>' + ic('umbrella', 'sm') + '</span>Nghỉ ' + E.viDate(p.from) + ' → ' + E.viDate(p.to) + '</li>'; }).join('');
    if (!$('pFrom').value || $('pFrom').value < S.today) { $('pFrom').value = S.today; $('pTo').value = S.today; }
    $('pFrom').min = S.today; $('pTo').min = S.today;
    applyTheme(themePref());
  }
  $('btnSettings').onclick = function () { if (!S.st) return; fillSettings(); dlg.showModal(); };
  dlg.addEventListener('click', function (ev) { if (ev.target === dlg || (ev.target.closest && ev.target.closest('[data-close]'))) dlg.close(); });
  $('btnReload').onclick = function () {
    var go = S.dirty || S.saving ? confirmBox('Còn thay đổi chưa lưu', 'Tải lại lúc này có thể bỏ thao tác chưa lên Sheet. Vẫn tải lại?', 'Tải lại', { danger: true }) : Promise.resolve(true);
    go.then(function (ok) { if (ok) { dlg.close(); if (S.view === 'session') S.play = null; reload(); } });
  };
  $('btnPause').onclick = function () {
    try {
      E.addPause(S.st, S.today, $('pFrom').value, $('pTo').value || $('pFrom').value); save();
      toast('good', 'Đã đặt nghỉ ' + E.viDate($('pFrom').value) + ' → ' + E.viDate($('pTo').value || $('pFrom').value));
      fillSettings(); if (S.view === 'home') renderHome();
    } catch (e) { toast('bad', esc(e.message)); }
  };
  $('btnLogout').onclick = function () {
    confirmBox('Đăng xuất trên máy này?', 'Mã khoá sẽ bị xoá khỏi trình duyệt này. Tiến độ trên Sheet giữ nguyên.', 'Đăng xuất', { danger: true }).then(function (ok) {
      if (!ok) return;
      dlg.close(); LS.del(K.token); S.token = ''; S.st = null; renderLogin();
    });
  };

  // Qua nửa đêm khi tab còn mở → quyết toán ngày mới
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible' || !S.st || S.view !== 'home') return;
    var t = E.localToday();
    if (t !== S.today) { S.today = t; var ev = E.settle(S.st, t); save(); renderHome(ev); }
  });

  boot();
})();
