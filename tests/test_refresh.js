// يحاكي Apps Script (SpreadsheetApp / Sheets / Logger) لاختبار runRefresh_ بدون تشغيله فعليًا في Google.
const assert = require('assert');
const path = require('path');

class FakeRange {
  constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
  getValues() { const o = []; for (let i = 0; i < this.nr; i++) { const row = []; for (let j = 0; j < this.nc; j++) row.push(((this.sh.data[this.r - 1 + i] || [])[this.c - 1 + j]) ?? ''); o.push(row); } return o; }
  getDisplayValues() { return this.getValues().map(r => r.map(String)); }
  setValues(v) { v.forEach((row, i) => row.forEach((x, j) => { const R = this.r - 1 + i; (this.sh.data[R] = this.sh.data[R] || [])[this.c - 1 + j] = x; })); return this; }
  setFontWeight() { return this; } setBackground() { return this; }
  setNumberFormat(f) { for (let i = 0; i < this.nr; i++) { this.sh.fmt = this.sh.fmt || {}; this.sh.fmt[this.c] = f; } return this; }
}
class FakeSheet {
  constructor(name, data) { this.name = name; this.data = data || []; }
  getName() { return this.name; }
  getLastRow() { let n = this.data.length; while (n > 0 && (this.data[n - 1] || []).every(x => x === '' || x == null)) n--; return n; }
  getLastColumn() { return Math.max(0, ...this.data.map(r => (r || []).length)); }
  getRange(r, c, nr = 1, nc = 1) { return new FakeRange(this, r, c, nr, nc); }
  clearContents() { this.data = []; } setFrozenRows() {} setColumnWidth() {}
}
class FakeSS {
  constructor(name, sheets) { this.name = name; this.sheets = sheets || []; }
  getName() { return this.name; } getSheets() { return this.sheets; }
  getSheetByName(n) { return this.sheets.find(s => s.name === n) || null; }
  insertSheet(n) { const s = new FakeSheet(n); this.sheets.push(s); return s; }
}

// ---- مصادر شهرية وهمية بنفس شكل شيتاتك (بما فيها الصف المكسور) ----
const trim = r => { const a = r.slice(); while (a.length && a[a.length - 1] === '') a.pop(); return a; };
function monthSrc(label, k, scale) {
  const delivery = [[], ['', 'Delivery performance  ' + label], [], ['', 'Account Manager', 'الراسل', 'delivered', '%', 'inprogress', '%', 'return', '%', 'returned', '%', 'compensated', '%', 'Grand Total'],
    ['1', 'mariam Eid', 'Noula - نولا', String(100 * scale), '', '5', '', '1', '', String(20 * scale), '', '0', '', ''],
    ['2', '#N/A', 'شربيني   برجاء الرجوع للحسابات قبل التعامل', '50', '', '0', '', '0', '', '5', '', '0', '', ''],
    ['3', '#N/A', 'Grand Total', '0', '#DIV/0!', '0', '', '0', '', '0', '', '0', '', '0']].map(trim);
  const pickup = [[], ['Daily pick up  ' + label, '', '', '1000'], ['', '', '', '', '', '', '30', '40'], ['', 'Account Manager', 'الراسل', 'Data entery', 'Total of AWB', 'Average \nper day', 'Customer \nStatus', 'Thu , 1 ' + label.slice(0, 3), 'Fri , 2 ' + label.slice(0, 3)],
    ['1', 'Mariam Eid', 'Noula - نولا', 'x', String(120 * scale), '4', 'normal', String(10 * scale), String(20 * scale)],
    ['2', '#N/A', 'Grand Total', '#N/A', '0', '#DIV/0!', '#DIV/0!', '0', '0']].map(trim);
  return { name: ' Volume tracking ' + label, delivery, pickup };
}
const SRC = {
  idJune_____________________1: monthSrc('June 2026', '2026-06', 1),
  idJuly_____________________2: monthSrc('July 2026', '2026-07', 2),
  idAug______________________3: monthSrc('August 2026', '2026-08', 3),
  idSep______________________4: monthSrc('September 2026', '2026-09', 4),
};
let apiCalls = 0, failIds = {};
function setupGlobals(withApi) {
  global.Logger = { log() {} };
  global.TRIGGERS = [];
  global.LOCK = { held: false, busy: false };
  global.LockService = { getScriptLock() { return { tryLock() { if (global.LOCK.busy) return false; global.LOCK.held = true; return true; }, releaseLock() { global.LOCK.held = false; } }; } };
  global.ScriptApp = { getProjectTriggers() { return global.TRIGGERS; }, newTrigger(fn) { const o = { fn, timeBased() { return o; }, everyDays() { return o; }, atHour() { return o; }, inTimezone(z) { o.tz = z; return o; }, create() { global.TRIGGERS.push({ getHandlerFunction: () => fn, tz: o.tz }); return o; } }; return o; } };
  global.SpreadsheetApp = {
    _active: null, getActive() { return this._active; }, getUi() { return { alert() {}, createMenu() { return { addItem() { return this; }, addToUi() {} }; } }; },
    openById(id) { const s = SRC[id]; if (failIds[id]) throw new Error('no access'); return new FakeSS(s.name, [new FakeSheet('delivery performance ', s.delivery), new FakeSheet('daily pick up ', s.pickup), new FakeSheet('Source', [])]); }
  };
  if (withApi) global.Sheets = { Spreadsheets: {
    get(id) { apiCalls++; if (failIds[id]) throw new Error('no access'); return { properties: { title: SRC[id].name }, sheets: [{ properties: { title: 'Source' } }, { properties: { title: 'daily pick up ' } }, { properties: { title: 'delivery performance ' } }] }; },
    Values: { batchGet(id, o) { assert(/^'delivery performance '!A1:AD\d+$/.test(o.ranges[0]), o.ranges[0]); assert(/^'daily pick up '!A1:BH\d+$/.test(o.ranges[1]), o.ranges[1]); return { valueRanges: [{ values: SRC[id].delivery }, { values: SRC[id].pickup }] }; } } } };
  else delete global.Sheets;
}
function freshMaster(ids) {
  const reg = new FakeSheet('Registry', [['link', 'Y/N', 'month', 'detected', 'last', 'status'], ...ids.map(i => [i, 'Y', '', '', '', ''])]);
  const ss = new FakeSS('master', [reg]); global.SpreadsheetApp._active = ss; return ss;
}
const tbl = (ss, n) => (ss.getSheetByName(n).data.slice(1));
const stat = ss => ss.getSheetByName('Registry').data.slice(1).map(r => r[5]);

delete require.cache[require.resolve('../Code.gs')];
setupGlobals(true);
const m = require(path.join(__dirname, '..', 'Code.gs'));
const ids = Object.keys(SRC);

// 1) أول تشغيل عبر API: كل الشهور تتقرأ
let ss = freshMaster(ids.slice(0, 3));
m.refreshAll();
assert.deepStrictEqual([...new Set(tbl(ss, 'Delivery_Data').map(r => r[0]))], ['2026-06', '2026-07', '2026-08']);
assert.strictEqual(tbl(ss, 'Delivery_Data').length, 6);                // صف Grand Total مستبعد
assert.strictEqual(tbl(ss, 'Delivery_Data')[0][1], 'Mariam Eid');      // توحيد الاسم
assert.strictEqual(tbl(ss, 'Delivery_Data')[1][2], 'شربيني');          // اسم نظيف
assert.strictEqual(tbl(ss, 'Delivery_Data')[1][9], 1);                 // علامة مراجعة
assert.strictEqual(tbl(ss, 'Daily_Data').length, 6);
assert.strictEqual(tbl(ss, 'Checks').length, 3);
assert(stat(ss).every(x => /^تم/.test(x) && /api/.test(x)), stat(ss).join('|'));
assert.strictEqual(ss.getSheetByName('Registry').data[1][3], '2026-06');
assert.strictEqual(global.TRIGGERS.length, 1, 'daily trigger auto-installed once');
assert.strictEqual(global.TRIGGERS[0].tz, 'Africa/Cairo');
console.log('1 OK first run via API + daily trigger auto-installed');

// 2) إعادة التشغيل: الأقدم يتخطى، آخر شهرين يتقرأ، والبيانات كلها باقية
apiCalls = 0; m.refreshAll();
assert.strictEqual(apiCalls, 2, 'only the 2 latest months re-read, got ' + apiCalls);
assert(/^محفوظ/.test(stat(ss)[0]) && /^تم/.test(stat(ss)[1]) && /^تم/.test(stat(ss)[2]), stat(ss).join('|'));
assert.deepStrictEqual([...new Set(tbl(ss, 'Delivery_Data').map(r => r[0]))], ['2026-06', '2026-07', '2026-08']);
assert.strictEqual(tbl(ss, 'Delivery_Data').length, 6);               // لا تكرار
assert.strictEqual(global.TRIGGERS.length, 1, 'no duplicate trigger');
console.log('2 OK incremental re-run, no duplicates, no duplicate trigger');

// 3) شهر جديد يتضاف + تحديث كامل
ss.getSheetByName('Registry').data.push([ids[3], 'Y', '', '', '', '']);
apiCalls = 0; m.refreshAll();
assert.deepStrictEqual([...new Set(tbl(ss, 'Delivery_Data').map(r => r[0]))], ['2026-06', '2026-07', '2026-08', '2026-09']);
apiCalls = 0; m.refreshAllForce(); assert.strictEqual(apiCalls, 4);
assert.strictEqual(tbl(ss, 'Delivery_Data').length, 8);
console.log('3 OK new month appended; force re-reads all');

// 4) حد الوقت: يتوقف ويحافظ على القديم ويكمل بعدين
ss = freshMaster(ids); const realNow = Date.now; let t = 0;
m.CFG.TIME_BUDGET_MS = 1000; Date.now = () => (t += 900);              // كل نداء يمر 0.9 ثانية
m.refreshAll(); Date.now = realNow;
const done1 = new Set(tbl(ss, 'Delivery_Data').map(r => r[0]));
assert(done1.size >= 1 && done1.size < 4, 'partial: ' + [...done1]);
assert(stat(ss).some(x => /^مؤجل/.test(x)), stat(ss).join('|'));
m.CFG.TIME_BUDGET_MS = 1e9; m.refreshAll(); m.refreshAll();
assert.strictEqual(new Set(tbl(ss, 'Delivery_Data').map(r => r[0])).size, 4);
console.log('4 OK time budget stops early and resumes');

// 5) شهر فيه خطأ: القديم يفضل والباقي يكمل
ss = freshMaster(ids.slice(0, 3)); m.refreshAll(); failIds[ids[2]] = true; m.refreshAllForce();
assert(/^خطأ/.test(stat(ss)[2]), stat(ss).join('|'));
assert.strictEqual(new Set(tbl(ss, 'Delivery_Data').map(r => r[0])).size, 3, 'old data of failed month kept');
failIds = {};
console.log('5 OK failed month keeps previous data');

// 6) بدون Sheets API (المسار البديل)
setupGlobals(false); ss = freshMaster(ids.slice(0, 2)); m.refreshAll();
assert(stat(ss).every(x => /^تم/.test(x) && /SpreadsheetApp/.test(x)), stat(ss).join('|'));
assert.strictEqual(tbl(ss, 'Delivery_Data').length, 4);
console.log('6 OK fallback without Sheets API');

// 7) أعمدة الشهر نصية + القراءة تحوّل Date إلى YYYY-MM
setupGlobals(true); ss = freshMaster(ids.slice(0, 2)); m.refreshAll();
assert.strictEqual(ss.getSheetByName('Delivery_Data').fmt[1], '@');
assert.strictEqual(ss.getSheetByName('Daily_Data').fmt[2], '@');
ss.getSheetByName('Delivery_Data').data[1][0] = new Date(2026, 5, 15);   // محاكاة تحويل Sheets للتاريخ
m.refreshAll();
assert.deepStrictEqual([...new Set(tbl(ss, 'Delivery_Data').map(r => r[0]))], ['2026-06', '2026-07']);
console.log('7 OK month stored as text, Date coerced back, no duplicates');

// 8) قفل: لو تشغيل آخر شغال لا نكتب شيئًا، والقفل يتحرر بعد التشغيل
ss = freshMaster(ids.slice(0, 2)); global.LOCK.busy = true; m.refreshAll();
assert.strictEqual(ss.getSheetByName('Delivery_Data'), null);
global.LOCK.busy = false; m.refreshAll();
assert.strictEqual(global.LOCK.held, false);
assert(ss.getSheetByName('Delivery_Data'));
console.log('8 OK lock prevents concurrent run and is released');

// 9) المؤجل يحتفظ بمفتاح الشهر
ss = freshMaster(ids); m.refreshAll();
m.CFG.TIME_BUDGET_MS = 1000; let t2 = 0; Date.now = () => (t2 += 900); m.refreshAllForce(); Date.now = realNow;
const keys = ss.getSheetByName('Registry').data.slice(1).map(r => r[3]);
assert(stat(ss).some(x => /^مؤجل/.test(x)) && keys.every(k => /^\d{4}-\d{2}$/.test(k)), keys.join('|'));
m.CFG.TIME_BUDGET_MS = 1e9;
console.log('9 OK deferred month keeps its key');
console.log('ALL REFRESH TESTS PASSED');
