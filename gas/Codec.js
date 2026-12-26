/* Codec.js — chuyển trạng thái game ⇄ dòng Sheet. Thuần (không gọi SpreadsheetApp) → test được bằng Node (test/gas.mjs).
 * Tab Player: [key, value] — số/chuỗi để nguyên, mảng/đối tượng lưu JSON.
 * Tab Progress: [id, box, due, seen, right, wrong, last] — 1 dòng/thẻ đã học.
 * Tab History: 1 dòng/phiên để xem lại & ôn tập — kind: quest (nhiệm vụ ngày) · boss-quiz (30 câu boss) · sentence (câu thật + nhận xét AI) · boss (bài viết boss + nhận xét AI).
 *   data (JSON): quest/boss-quiz → { items: [[id, result, input], …] } · sentence/boss → { review, words, prompt, model }
 *   · lesson (buổi học, bản 1.3) → { lesson, answers: [{ id, q, a, ok }] }, ok = null khi câu tự viết. */
var PVQ_TABS = {
  Deck: ['id', 'stage', 'term', 'vi', 'example', 'note'],
  Stages: ['id', 'name', 'start', 'end', 'roadmap', 'boss', 'reward'],
  Player: ['key', 'value'],
  Progress: ['id', 'box', 'due', 'seen', 'right', 'wrong', 'last'],
  Log: ['time', 'day', 'kind', 'detail'],
  History: ['time', 'day', 'kind', 'stage', 'score', 'text', 'data']
};
var PVQ_HIST_KINDS = ['quest', 'boss-quiz', 'sentence', 'boss', 'lesson'];
var PVQ_HIST_MAXDATA = 45000; // ô Google Sheet tối đa 50.000 ký tự

/** Mục lịch sử (từ client hoặc server) → dòng Sheet. Trả null nếu không hợp lệ. Thuần. */
function pvqHistRow(e, nowIso) {
  if (!e || PVQ_HIST_KINDS.indexOf(e.kind) < 0) return null;
  var day = /^\d{4}-\d{2}-\d{2}$/.test(String(e.day || '')) ? String(e.day) : String(nowIso).slice(0, 10);
  var data = {};
  if (e.kind === 'quest' || e.kind === 'boss-quiz') {
    if (!Array.isArray(e.items) || !e.items.length) return null;
    data.items = e.items.slice(0, 60).map(function (x) { return [String(x[0] || '').slice(0, 40), ['right', 'near', 'wrong'].indexOf(x[1]) >= 0 ? x[1] : 'wrong', String(x[2] == null ? '' : x[2]).slice(0, 120)]; });
  } else if (e.kind === 'lesson') {
    if (!e.lesson || !Array.isArray(e.answers) || !e.answers.length) return null;
    data = { lesson: String(e.lesson).slice(0, 40), answers: e.answers.slice(0, 20).map(function (x) {
      x = x || {};
      return { id: String(x.id || '').slice(0, 20), q: String(x.q || '').slice(0, 300), a: String(x.a == null ? '' : x.a).slice(0, 1500), ok: typeof x.ok === 'boolean' ? x.ok : null };
    }) };
  } else {
    if (!e.review || !String(e.text || '').trim()) return null;
    data = { review: e.review, words: (e.words || []).slice(0, 40), prompt: String(e.prompt || '').slice(0, 600), model: String(e.model || '') };
  }
  var json = JSON.stringify(data);
  if (json.length > PVQ_HIST_MAXDATA) return null;
  return [String(nowIso), day, e.kind, String(e.stage == null ? '' : e.stage).slice(0, 120), String(e.score == null ? '' : e.score).slice(0, 20),
    String(e.text || '').slice(0, 4000), json];
}

/** Dòng Sheet → mục lịch sử cho giao diện. Thuần. */
function pvqHistParse(r) {
  var data = {};
  try { data = JSON.parse(r[6] || '{}') || {}; } catch (e) { data = {}; }
  return { time: String(r[0]), day: String(r[1]), kind: String(r[2]), stage: String(r[3]), score: String(r[4]), text: String(r[5]), data: data };
}
var PVQ_NUM_KEYS = ['version', 'stage', 'xp', 'hp', 'streak', 'bestStreak', 'shields', 'revive'];
var PVQ_STR_KEYS = ['createdAt', 'updatedAt', 'lastSettled'];
var PVQ_JSON_KEYS = ['doneDays', 'bonusDays', 'pauses', 'cleared', 'boss', 'pending', 'log', 'lessons'];

function pvqStateToRows(st) {
  var player = [];
  PVQ_NUM_KEYS.concat(PVQ_STR_KEYS).forEach(function (k) { player.push([k, String(st[k] == null ? '' : st[k])]); });
  PVQ_JSON_KEYS.forEach(function (k) { player.push([k, JSON.stringify(st[k] == null ? null : st[k])]); });
  var progress = Object.keys(st.cards || {}).sort().map(function (id) {
    var c = st.cards[id];
    return [id, String(c.box), c.due, String(c.seen), String(c.right), String(c.wrong), c.last || ''];
  });
  return { player: player, progress: progress };
}

function pvqRowsToState(playerRows, progressRows) {
  if (!playerRows || !playerRows.length) return null;
  var st = {}, map = {};
  playerRows.forEach(function (r) { if (r[0] !== '' && r[0] != null) map[String(r[0])] = r[1]; });
  if (!('xp' in map)) return null;
  PVQ_NUM_KEYS.forEach(function (k) { st[k] = Number(map[k]) || 0; });
  PVQ_STR_KEYS.forEach(function (k) { st[k] = map[k] == null || map[k] === '' ? null : String(map[k]); });
  PVQ_JSON_KEYS.forEach(function (k) { try { st[k] = JSON.parse(map[k]); } catch (e) { st[k] = null; } });
  if (!st.doneDays) st.doneDays = [];
  if (!st.bonusDays) st.bonusDays = {};
  if (!st.pauses) st.pauses = [];
  if (!st.cleared) st.cleared = [];
  if (!st.boss) st.boss = { retryAfter: null };
  if (!st.log) st.log = [];
  if (!st.lessons) st.lessons = {}; // { id buổi học: ngày nộp }
  st.cards = {};
  (progressRows || []).forEach(function (r) {
    if (!r[0]) return;
    st.cards[String(r[0])] = { box: Number(r[1]) || 0, due: String(r[2]), seen: Number(r[3]) || 0, right: Number(r[4]) || 0,
      wrong: Number(r[5]) || 0, last: r[6] ? String(r[6]) : undefined };
  });
  return st;
}

if (typeof module === 'object' && module.exports) module.exports = { PVQ_TABS: PVQ_TABS, pvqStateToRows: pvqStateToRows, pvqRowsToState: pvqRowsToState, pvqHistRow: pvqHistRow, pvqHistParse: pvqHistParse };
