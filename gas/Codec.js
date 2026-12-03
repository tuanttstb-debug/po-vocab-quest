/* Codec.js — chuyển trạng thái game ⇄ dòng Sheet. Thuần (không gọi SpreadsheetApp) → test được bằng Node (test/gas.mjs).
 * Tab Player: [key, value] — số/chuỗi để nguyên, mảng/đối tượng lưu JSON.
 * Tab Progress: [id, box, due, seen, right, wrong, last] — 1 dòng/thẻ đã học. */
var PVQ_TABS = {
  Deck: ['id', 'stage', 'term', 'vi', 'example', 'note'],
  Stages: ['id', 'name', 'start', 'end', 'roadmap', 'boss', 'reward'],
  Player: ['key', 'value'],
  Progress: ['id', 'box', 'due', 'seen', 'right', 'wrong', 'last'],
  Log: ['time', 'day', 'kind', 'detail']
};
var PVQ_NUM_KEYS = ['version', 'stage', 'xp', 'hp', 'streak', 'bestStreak', 'shields', 'revive'];
var PVQ_STR_KEYS = ['createdAt', 'updatedAt', 'lastSettled'];
var PVQ_JSON_KEYS = ['doneDays', 'bonusDays', 'pauses', 'cleared', 'boss', 'pending', 'log'];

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
  st.cards = {};
  (progressRows || []).forEach(function (r) {
    if (!r[0]) return;
    st.cards[String(r[0])] = { box: Number(r[1]) || 0, due: String(r[2]), seen: Number(r[3]) || 0, right: Number(r[4]) || 0,
      wrong: Number(r[5]) || 0, last: r[6] ? String(r[6]) : undefined };
  });
  return st;
}

if (typeof module === 'object' && module.exports) module.exports = { PVQ_TABS: PVQ_TABS, pvqStateToRows: pvqStateToRows, pvqRowsToState: pvqRowsToState };
