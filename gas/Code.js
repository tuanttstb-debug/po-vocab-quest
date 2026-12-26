/* Code.js — API Apps Script cho PO Banking Vocab Quest. DB = Google Sheet gắn kèm (6 tab: Deck, Stages, Player, Progress, Log, History).
 * Gọi: POST body JSON (Content-Type text/plain để tránh CORS preflight) { action, token, ... }.
 * Bảo mật: mã khóa lưu ở Script Properties (PVQ_TOKEN), KHÔNG nằm trong repo. Lần đầu: action 'init' đặt mã (chỉ khi chưa có).
 * Logic game KHÔNG ở đây — chạy ở trình duyệt/CLI (docs/engine.js). Server chỉ lưu/đọc + chống ghi đè (rev). */
var PVQ_VER = '1.3';

function doGet() { return pvqJson_({ ok: true, app: 'po-vocab-quest', ver: PVQ_VER }); }

function doPost(e) {
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (req.action === 'init') return pvqJson_(pvqInit_(req));
    pvqAuth_(req.token);
    switch (req.action) {
      case 'ping': return pvqJson_({ ok: true, ver: PVQ_VER });
      case 'load': return pvqJson_(pvqLoad_());
      case 'save': return pvqJson_(pvqSave_(req));
      case 'seed': return pvqJson_(pvqSeed_(req));
      case 'review': return pvqJson_(pvqReview_(req));
      case 'history': return pvqJson_(pvqHistory_(req));
      case 'aiinfo': return pvqJson_({ ok: true, hasKey: !!pvqProps_().getProperty('GEMINI_API_KEY'), chain: pvqAiChain_(), daily: Number(pvqProps_().getProperty('PVQ_AI_DAILY') || 40), used: pvqProps_().getProperty('PVQ_AI_USED') || '' });
      default: return pvqJson_({ ok: false, error: 'action không hợp lệ: ' + req.action });
    }
  } catch (err) {
    return pvqJson_({ ok: false, error: String((err && err.message) || err) });
  }
}

/** Chạy tay 1 lần trong trình soạn Apps Script: cấp quyền + tạo 5 tab. */
function setup() { pvqEnsureTabs_(); return 'OK — đã tạo/kiểm tab: ' + Object.keys(PVQ_TABS).join(', '); }

function pvqJson_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function pvqProps_() { return PropertiesService.getScriptProperties(); }

function pvqAuth_(token) {
  var want = pvqProps_().getProperty('PVQ_TOKEN');
  if (!want) throw new Error('Chưa khởi tạo mã khóa (chạy init).');
  if (!token || String(token) !== want) throw new Error('Sai mã khóa.');
}

function pvqInit_(req) {
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    if (pvqProps_().getProperty('PVQ_TOKEN')) return { ok: false, error: 'Đã khởi tạo rồi — đổi mã trong Script Properties.' };
    var t = String(req.token || '');
    if (t.length < 12) return { ok: false, error: 'Mã khóa cần ≥ 12 ký tự.' };
    pvqProps_().setProperty('PVQ_TOKEN', t);
    pvqProps_().setProperty('PVQ_REV', '0');
    pvqEnsureTabs_();
    return { ok: true };
  } finally { lock.releaseLock(); }
}

function pvqSheet_(name) { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name); }

function pvqEnsureTabs_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(PVQ_TABS).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    var head = PVQ_TABS[name];
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
    sh.getRange(1, 1, sh.getMaxRows(), head.length).setNumberFormat('@'); // chữ thuần: không cho Sheet tự đổi ngày/số
  });
  var def = ss.getSheetByName('Sheet1') || ss.getSheetByName('Trang tính1');
  if (def && ss.getSheets().length > 1 && def.getLastRow() === 0) ss.deleteSheet(def);
}

function pvqRead_(name) {
  var sh = pvqSheet_(name);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, PVQ_TABS[name].length).getDisplayValues();
}

function pvqWrite_(name, rows) {
  var sh = pvqSheet_(name), n = PVQ_TABS[name].length;
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, n).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, n).setNumberFormat('@').setValues(rows.map(function (r) {
    var x = r.slice(0, n); while (x.length < n) x.push(''); return x.map(function (v) { return v == null ? '' : String(v); });
  }));
}

function pvqRev_() { return Number(pvqProps_().getProperty('PVQ_REV') || 0); }

function pvqLoad_() {
  return { ok: true, rev: pvqRev_(), deck: pvqRead_('Deck'), stages: pvqRead_('Stages'),
    state: pvqRowsToState(pvqRead_('Player'), pvqRead_('Progress')) };
}

function pvqSave_(req) {
  var lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    var rev = pvqRev_();
    if (Number(req.rev) !== rev) return { ok: false, conflict: true, rev: rev, error: 'Dữ liệu đã đổi ở máy khác — tải lại.' };
    if (!req.state || typeof req.state.xp !== 'number') return { ok: false, error: 'Thiếu state hợp lệ.' };
    var rows = pvqStateToRows(req.state);
    pvqWrite_('Player', rows.player);
    pvqWrite_('Progress', rows.progress);
    var logs = (req.logs || []).slice(0, 50);
    if (logs.length) {
      var sh = pvqSheet_('Log'), now = new Date().toISOString();
      sh.getRange(sh.getLastRow() + 1, 1, logs.length, 4).setNumberFormat('@')
        .setValues(logs.map(function (l) { return [now, String(l[0] || ''), String(l[1] || ''), String(l[2] || '').slice(0, 2000)]; }));
    }
    var hist = pvqHistAppend_(req.hist);
    pvqProps_().setProperty('PVQ_REV', String(rev + 1));
    return { ok: true, rev: rev + 1, hist: hist };
  } finally { lock.releaseLock(); }
}

function pvqSeed_(req) {
  var lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    pvqEnsureTabs_();
    var has = pvqRead_('Deck').length > 0;
    if (has && !req.force) return { ok: false, error: 'Tab Deck đã có dữ liệu — seed lại cần force (sẽ GHI ĐÈ Deck + Stages, không đụng tiến độ).' };
    if (!Array.isArray(req.deck) || !Array.isArray(req.stages)) return { ok: false, error: 'Thiếu deck/stages.' };
    pvqWrite_('Deck', req.deck);
    if (req.stages.length) {
      var old = {}; pvqRead_('Stages').forEach(function (r) { old[r[0]] = r[6]; }); // giữ phần thưởng anh đã điền
      pvqWrite_('Stages', req.stages.map(function (r) { var x = r.slice(); if (old[x[0]]) x[6] = old[x[0]]; return x; }));
    }
    return { ok: true, deck: req.deck.length, stages: req.stages.length };
  } finally { lock.releaseLock(); }
}

// ───────── Lịch sử phiên (tab History) — xem lại & ôn tập ─────────
function pvqHistSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName('History'), head = PVQ_TABS.History;
  if (!sh) { // Sheet tạo trước bản 1.2 chưa có tab này → tự tạo
    sh = ss.insertSheet('History');
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Ghi thêm các mục lịch sử (bỏ mục không hợp lệ). Trả số dòng đã ghi. Không bao giờ ném lỗi ra ngoài — lịch sử không được phá việc lưu tiến độ. */
function pvqHistAppend_(entries) {
  try {
    if (!Array.isArray(entries) || !entries.length) return 0;
    var now = new Date().toISOString();
    var rows = entries.slice(0, 10).map(function (e) { return pvqHistRow(e, now); }).filter(Boolean);
    if (!rows.length) return 0;
    var sh = pvqHistSheet_(), n = PVQ_TABS.History.length;
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, n).setNumberFormat('@').setValues(rows);
    return rows.length;
  } catch (e) { return 0; }
}

/** action 'history' — { kind?: 'ai'|'quest'|'lesson'|'all', offset?, limit? } → mục mới nhất trước. */
function pvqHistory_(req) {
  var sh = pvqHistSheet_(), last = sh.getLastRow();
  var rows = last < 2 ? [] : sh.getRange(2, 1, last - 1, PVQ_TABS.History.length).getDisplayValues();
  var want = req.kind === 'ai' ? ['sentence', 'boss'] : req.kind === 'quest' ? ['quest', 'boss-quiz'] : req.kind === 'lesson' ? ['lesson'] : PVQ_HIST_KINDS;
  var list = [];
  for (var i = rows.length - 1; i >= 0; i--) if (rows[i][0] && want.indexOf(rows[i][2]) >= 0) list.push(rows[i]);
  var offset = Math.max(0, Number(req.offset) || 0), limit = Math.max(1, Math.min(100, Number(req.limit) || 30));
  return { ok: true, total: list.length, offset: offset, items: list.slice(offset, offset + limit).map(pvqHistParse), more: offset + limit < list.length };
}
