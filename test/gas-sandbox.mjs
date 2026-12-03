// gas-sandbox.mjs — chạy gas/*.js trong Node với SpreadsheetApp/PropertiesService/LockService/ContentService giả lập.
// Dùng cho test/gas.mjs (API) và test/browser.mjs (chặn request tới script.google.com → trả lời bằng sandbox này).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function makeSheet(name) {
  const data = []; // mảng dòng, mỗi dòng mảng ô (chuỗi)
  const sh = {
    name, data,
    getLastRow: () => { let n = data.length; while (n > 0 && !(data[n - 1] || []).some((v) => v !== '' && v != null)) n--; return n; },
    getMaxRows: () => Math.max(1000, data.length),
    setFrozenRows: () => sh,
    getRange: (r, c, nr = 1, nc = 1) => ({
      setValues(vals) {
        if (vals.length !== nr || vals.some((row) => row.length !== nc)) throw new Error(`setValues: kích thước sai ${vals.length}x${vals[0]?.length} ≠ ${nr}x${nc}`);
        vals.forEach((row, i) => { const R = r - 1 + i; data[R] = data[R] || []; row.forEach((v, j) => { data[R][c - 1 + j] = v; }); });
        return this;
      },
      getDisplayValues() {
        return Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => { const v = (data[r - 1 + i] || [])[c - 1 + j]; return v == null ? '' : String(v); }));
      },
      clearContent() { for (let i = 0; i < nr; i++) { const R = r - 1 + i; if (data[R]) for (let j = 0; j < nc; j++) data[R][c - 1 + j] = ''; } return this; },
      setNumberFormat() { return this; },
      setFontWeight() { return this; }
    })
  };
  return sh;
}

export function createGas(opts = {}) {
  const sheets = new Map([['Sheet1', makeSheet('Sheet1')]]);
  const props = new Map();
  const ss = {
    getSheetByName: (n) => sheets.get(n) || null,
    insertSheet: (n) => { const s = makeSheet(n); sheets.set(n, s); return s; },
    getSheets: () => [...sheets.values()],
    deleteSheet: (s) => sheets.delete(s.name)
  };
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (props.has(k) ? props.get(k) : null), setProperty: (k, v) => props.set(k, String(v)) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType() { return this; }, getContent: () => s }) },
    UrlFetchApp: { fetch: (url, o) => { const r = (opts.fetch || (() => ({ code: 500, body: '{}' })))(url, o); return { getResponseCode: () => r.code, getContentText: () => (typeof r.body === 'string' ? r.body : JSON.stringify(r.body)) }; } },
    Utilities: { sleep() {} },
    console, JSON, Date, Number, String, Object, Array, Error, Math, encodeURIComponent
  };
  vm.createContext(ctx);
  for (const f of ['gas/Codec.js', 'gas/Ai.js', 'gas/Code.js']) vm.runInContext(readFileSync(join(ROOT, f), 'utf8'), ctx, { filename: f });
  const call = (body) => JSON.parse(ctx.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).getContent());
  return { call, sheets, props, ctx };
}
