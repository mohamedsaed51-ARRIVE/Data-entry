/**
 * ARRIVE – Consolidated Volume Dashboard
 * ---------------------------------------
 * يجمع شيتات "Volume tracking <Month> <Year>" في شيت رئيسي واحد.
 * كل شهر جديد = لينك جديد في ورقة Registry ثم "تحديث الكل".
 *
 * المصادر المقروءة من كل شهر (أوراق مجمعة وخفيفة، مش ورقة Source الكبيرة):
 *   - "delivery performance"  → delivered / inprogress / return / returned / compensated لكل راسل
 *   - "daily pick up"         → إجمالي البيك أب والحجم اليومي لكل راسل
 * الأعمدة بتتقرأ بأسماء العناوين وليس بمواضعها، لأن ترتيب الأعمدة بيتغير من شهر لشهر.
 */

const CFG = {
  REGISTRY: 'Registry',
  DELIVERY_OUT: 'Delivery_Data',
  PICKUP_OUT: 'Pickup_Data',
  DAILY_OUT: 'Daily_Data',
  CHECKS_OUT: 'Checks',
  DELIVERY_TAB: 'delivery performance',
  PICKUP_TAB: 'daily pick up',
  UNKNOWN_AM: 'غير محدد',
  INITIAL_SHEETS: [
    '1iF7-P4lwZoZRq8fPa-1QiMm7eVo_3_YcdNC2leXGBBA', // June 2026
    '1-2N1wC2SuZrfLQg5dFKxxZdtouIuRoyRsRLWoNyY5cg', // July 2026
    '1aTa3npGm2YbkBy_Q_Css1eVeVMDaErWR26gmOMJJe5o', // August 2026
    '1ex70TTRfyIzoIEnUCrYJNzkvpFnQrNVaq9HulB7Y-Vo', // September 2026
    '1Hys4GtgDDAqb6ijki75dV3jAX3COBUJWLQVEB4DB0eI'  // October 2026
  ]
};

const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];

/* ======================= Pure parsing helpers (testable) ======================= */

function norm_(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toLowerCase(); }

function toNum_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  const s = String(v == null ? '' : v).replace(/[,\s%]/g, '');
  if (s === '' || /^#/.test(s)) return 0;
  const n = parseFloat(s);
  return isFinite(n) ? n : 0;
}

function normAM_(s) {
  s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  if (!s || /^#n\/a$/i.test(s)) return CFG.UNKNOWN_AM;
  return s.toLowerCase().replace(/(^|\s)\S/g, function (c) { return c.toUpperCase(); });
}

/** يرجع {name, flagged}. flagged = الحساب عليه تنبيه "الرجوع للحسابات / غير قابل للفتح". */
function cleanClient_(s) {
  let name = String(s == null ? '' : s).replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const re = /\s*(برجاء\s*(ال)?رجوع\s*(ال|لل|ل)?\s*حسابات.*|غير\s*قابل\s*للفتح.*)$/;
  const flagged = re.test(name);
  if (flagged) name = name.replace(re, '').trim();
  return { name: name, flagged: flagged };
}

function clientKey_(name) { return norm_(name); }

function monthKeyFromText_(text) {
  const m = String(text || '').match(/(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{4})/i);
  if (!m) return null;
  const idx = MONTHS.indexOf(m[1].toLowerCase()) + 1;
  return m[2] + '-' + (idx < 10 ? '0' + idx : idx);
}

function monthLabel_(key) {
  const p = key.split('-');
  const n = MONTHS[parseInt(p[1], 10) - 1];
  return n.charAt(0).toUpperCase() + n.slice(1) + ' ' + p[0];
}

function findHeaderRow_(values, predicate, maxRows) {
  const lim = Math.min(values.length, maxRows || 15);
  for (let r = 0; r < lim; r++) {
    for (let c = 0; c < values[r].length; c++) {
      if (predicate(norm_(values[r][c]))) return r;
    }
  }
  return -1;
}

function isSkippableRow_(client) {
  return !client || /^grand total$/i.test(client) || /^total$/i.test(client);
}

/** يقرأ ورقة delivery performance (مصفوفة نصوص) → {title, rows[]} */
function parseDelivery_(values) {
  const hr = findHeaderRow_(values, function (t) { return t === 'delivered'; });
  if (hr < 0) throw new Error('لم أجد عنوان "delivered" في ورقة delivery performance');
  const col = {};
  values[hr].forEach(function (h, i) {
    const k = norm_(h);
    if (k && !(k in col)) col[k] = i;
  });
  const need = ['account manager', 'الراسل', 'delivered', 'inprogress', 'return', 'returned', 'compensated'];
  need.forEach(function (k) { if (!(k in col)) throw new Error('عمود مفقود في delivery performance: ' + k); });
  let title = '';
  for (let r = 0; r < hr; r++) values[r].forEach(function (v) { if (/delivery performance/i.test(String(v))) title = String(v); });
  const rows = [];
  for (let r = hr + 1; r < values.length; r++) {
    const row = values[r];
    const cc = cleanClient_(row[col['الراسل']]);
    if (isSkippableRow_(cc.name)) continue;
    const d = toNum_(row[col['delivered']]), p = toNum_(row[col['inprogress']]),
      rt = toNum_(row[col['return']]), rd = toNum_(row[col['returned']]), cp = toNum_(row[col['compensated']]);
    const total = d + p + rt + rd + cp;
    if (total <= 0) continue;
    rows.push({ am: normAM_(row[col['account manager']]), client: cc.name, flagged: cc.flagged,
      delivered: d, inprogress: p, ret: rt, returned: rd, compensated: cp, total: total });
  }
  return { title: title, rows: rows };
}

/** يقرأ ورقة daily pick up → {title, headerTotal, sheetDailyTotals[], days[], rows[]} */
function parsePickup_(values, monthKey) {
  const hr = findHeaderRow_(values, function (t) { return t === 'total of awb'; });
  if (hr < 0) throw new Error('لم أجد عنوان "Total of AWB" في ورقة daily pick up');
  const dayRe = /^[A-Za-z]{3,9}\s*,\s*(\d{1,2})\s+[A-Za-z]{3,9}/;
  const col = { days: [] };
  values[hr].forEach(function (h, i) {
    const k = norm_(h);
    if (!k) return;
    const dm = String(h).trim().match(dayRe);
    if (dm) { col.days.push({ idx: i, day: parseInt(dm[1], 10) }); return; }
    if (k === 'account manager') col.am = i;
    else if (k === 'الراسل') col.client = i;
    else if (k === 'total of awb') col.total = i;
    else if (k.indexOf('average') === 0) col.avg = i;
    else if (k.indexOf('customer') === 0 && k.indexOf('status') > 0) col.status = i;
    else if (k.indexOf('data entery') === 0 || k.indexOf('data entry') === 0) col.entry = i;
    else if (k.indexOf('days since') === 0) col.since = i;
  });
  if (col.client == null || col.total == null || !col.days.length) throw new Error('أعمدة ناقصة في daily pick up');

  let title = '', headerTotal = 0;
  for (let r = 0; r < hr; r++) {
    if (values[r].some(function (v) { return /daily pick up/i.test(String(v)); })) {
      title = values[r].filter(function (v) { return /daily pick up/i.test(String(v)); })[0];
      for (let c = 0; c < values[r].length; c++) {
        const n = toNum_(values[r][c]);
        if (n > 1000) { headerTotal = n; break; }
      }
    }
  }
  const sheetDaily = hr > 0 ? col.days.map(function (d) { return toNum_(values[hr - 1][d.idx]); }) : [];
  const rows = [];
  const dailySum = col.days.map(function () { return 0; });
  for (let r = hr + 1; r < values.length; r++) {
    const row = values[r];
    const cc = cleanClient_(row[col.client]);
    if (isSkippableRow_(cc.name)) continue;
    const days = col.days.map(function (d) { return toNum_(row[d.idx]); });
    const daysSum = days.reduce(function (a, b) { return a + b; }, 0);
    const total = toNum_(row[col.total]);
    if (total <= 0 && daysSum <= 0) continue;
    days.forEach(function (v, i) { dailySum[i] += v; });
    rows.push({
      am: normAM_(col.am != null ? row[col.am] : ''), client: cc.name, flagged: cc.flagged,
      total: total, avg: col.avg != null ? toNum_(row[col.avg]) : 0,
      status: col.status != null ? String(row[col.status] || '').trim() : '',
      entry: col.entry != null ? String(row[col.entry] || '').trim() : '',
      daysSum: daysSum
    });
  }
  const p = monthKey.split('-');
  const daily = col.days.map(function (d, i) {
    const mm = p[1], dd = d.day < 10 ? '0' + d.day : '' + d.day;
    return { date: p[0] + '-' + mm + '-' + dd, day: d.day, volume: dailySum[i] };
  });
  return { title: title, headerTotal: headerTotal, sheetDailyTotal: sheetDaily.reduce(function (a, b) { return a + b; }, 0), daily: daily, rows: rows };
}

function extractId_(s) {
  s = String(s || '').trim();
  const m = s.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (m) return m[1];
  return /^[a-zA-Z0-9_-]{25,}$/.test(s) ? s : null;
}

function findSheetLoose_(ss, wanted) {
  const w = norm_(wanted);
  const all = ss.getSheets();
  for (let i = 0; i < all.length; i++) if (norm_(all[i].getName()) === w) return all[i];
  return null;
}

/* ======================= Setup / menu ======================= */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('ARRIVE Dashboard')
    .addItem('تحديث الكل', 'refreshAll')
    .addItem('إعداد أولي (Registry)', 'setup')
    .addItem('تفعيل التحديث اليومي', 'installDailyTrigger')
    .addToUi();
}

function setup() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(CFG.REGISTRY);
  if (!sh) {
    sh = ss.insertSheet(CFG.REGISTRY);
    sh.getRange(1, 1, 1, 6).setValues([['لينك أو ID الشيت الشهري', 'مفعّل؟ (Y/N)', 'الشهر (اختياري YYYY-MM)', 'الشهر المكتشف', 'آخر تحديث', 'الحالة']]);
    sh.getRange(2, 1, CFG.INITIAL_SHEETS.length, 2).setValues(CFG.INITIAL_SHEETS.map(function (id) { return [id, 'Y']; }));
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, 6).setFontWeight('bold').setBackground('#e8eaed');
    sh.setColumnWidth(1, 420);
    sh.setColumnWidth(6, 420);
  }
  SpreadsheetApp.getUi().alert('تم إنشاء ورقة Registry. أضف لينك كل شهر جديد في عمود A ثم اختر: ARRIVE Dashboard > تحديث الكل');
}

function installDailyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'refreshAll') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('refreshAll').timeBased().everyDays(1).atHour(6).create();
}

/* ======================= Refresh ======================= */

function refreshAll() {
  const ss = SpreadsheetApp.getActive();
  const reg = ss.getSheetByName(CFG.REGISTRY);
  if (!reg) { setup(); return; }
  const last = reg.getLastRow();
  const regRows = last > 1 ? reg.getRange(2, 1, last - 1, 6).getValues() : [];

  const delOut = [], pickOut = [], dailyOut = [], checks = [];
  const seen = {};
  const status = [];

  regRows.forEach(function (rr, i) {
    const id = extractId_(rr[0]);
    const active = String(rr[1] || 'Y').toUpperCase() !== 'N';
    if (!rr[0]) { status.push(['', '', '']); return; }
    if (!id) { status.push(['', new Date(), 'خطأ: لينك غير صالح']); return; }
    if (!active) { status.push([rr[3] || '', rr[4] || '', 'متوقف (N)']); return; }
    try {
      const src = SpreadsheetApp.openById(id);
      const dSh = findSheetLoose_(src, CFG.DELIVERY_TAB);
      const pSh = findSheetLoose_(src, CFG.PICKUP_TAB);
      if (!dSh) throw new Error('ورقة "delivery performance" غير موجودة');
      if (!pSh) throw new Error('ورقة "daily pick up" غير موجودة');
      const dVals = dSh.getDataRange().getDisplayValues();
      const pVals = pSh.getDataRange().getDisplayValues();

      let key = String(rr[2] || '').trim();
      const dRaw = parseDelivery_(dVals);
      if (!/^\d{4}-\d{2}$/.test(key)) key = monthKeyFromText_(dRaw.title) || monthKeyFromText_(src.getName());
      if (!key) throw new Error('تعذر تحديد الشهر (حط YYYY-MM في العمود C)');
      if (seen[key]) throw new Error('الشهر ' + key + ' مكرر مع صف آخر');
      seen[key] = true;

      const pRaw = parsePickup_(pVals, key);

      dRaw.rows.forEach(function (x) {
        delOut.push([key, x.am, x.client, x.delivered, x.inprogress, x.ret, x.returned, x.compensated, x.total, x.flagged ? 1 : 0]);
      });
      pRaw.rows.forEach(function (x) {
        pickOut.push([key, x.am, x.client, x.total, x.avg, x.status, x.entry, x.daysSum, x.flagged ? 1 : 0]);
      });
      pRaw.daily.forEach(function (d) { dailyOut.push([key, d.date, d.day, d.volume]); });

      const dTot = dRaw.rows.reduce(function (a, x) { return a + x.total; }, 0);
      const pTot = pRaw.rows.reduce(function (a, x) { return a + x.total; }, 0);
      const naD = dRaw.rows.filter(function (x) { return x.am === CFG.UNKNOWN_AM; }).length;
      const flg = dRaw.rows.filter(function (x) { return x.flagged; }).length;
      checks.push([key, dTot, pTot, dTot - pTot, pRaw.headerTotal, pRaw.sheetDailyTotal,
        pRaw.daily.reduce(function (a, d) { return a + d.volume; }, 0) - pRaw.sheetDailyTotal,
        dRaw.rows.length, pRaw.rows.length, naD, flg]);
      status.push([key, new Date(), 'تم (' + dRaw.rows.length + ' راسل)']);
    } catch (e) {
      status.push(['', new Date(), 'خطأ: ' + e.message]);
    }
  });

  if (regRows.length) reg.getRange(2, 4, status.length, 3).setValues(status);

  writeTable_(ss, CFG.DELIVERY_OUT, ['Month', 'AccountManager', 'Client', 'Delivered', 'InProgress', 'Return', 'Returned', 'Compensated', 'Total', 'Flagged'], delOut);
  writeTable_(ss, CFG.PICKUP_OUT, ['Month', 'AccountManager', 'Client', 'TotalAWB', 'AvgPerDay', 'CustomerStatus', 'Setup', 'DaysSum', 'Flagged'], pickOut);
  writeTable_(ss, CFG.DAILY_OUT, ['Month', 'Date', 'Day', 'Volume'], dailyOut);
  writeTable_(ss, CFG.CHECKS_OUT, ['Month', 'Delivery total (calc)', 'Pickup total (calc)', 'Diff delivery-pickup', 'Pickup total (sheet header)', 'Daily total (sheet row)', 'Diff daily (calc - sheet)', 'Delivery clients', 'Pickup clients', 'AM = #N/A clients', 'Flagged accounts'], checks);
}

function writeTable_(ss, name, header, rows) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  sh.clearContents();
  sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold').setBackground('#e8eaed');
  sh.setFrozenRows(1);
  if (rows.length) sh.getRange(2, 1, rows.length, header.length).setValues(rows);
}

/* ======================= Web app ======================= */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('ARRIVE – لوحة الحجم المجمعة')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function readTable_(name) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();
}

function getDashboardData() {
  const delivery = readTable_(CFG.DELIVERY_OUT);
  const keys = {};
  delivery.forEach(function (r) { keys[r[0]] = true; });
  const months = Object.keys(keys).sort().map(function (k) { return { key: k, label: monthLabel_(k) }; });
  return {
    generatedAt: new Date().toISOString(),
    months: months,
    delivery: delivery,                       // [month, am, client, delivered, inprogress, return, returned, compensated, total, flagged]
    pickup: readTable_(CFG.PICKUP_OUT),       // [month, am, client, total, avg, status, setup, daysSum, flagged]
    daily: readTable_(CFG.DAILY_OUT).map(function (r) { return [r[0], String(r[1]), r[2], r[3]]; }),
    checks: readTable_(CFG.CHECKS_OUT)
  };
}

if (typeof module !== 'undefined') {
  module.exports = { parseDelivery_, parsePickup_, normAM_, cleanClient_, monthKeyFromText_, extractId_, toNum_ };
}
