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
  ISSUES_OUT: 'Data_Issues',
  ENTRY_OUT: 'Entry_Data',
  ENTRY_TAB: 'Data entry',
  DELIVERY_TAB: 'delivery performance',
  PICKUP_TAB: 'daily pick up',
  UNKNOWN_AM: 'غير محدد',
  MAX_ROWS: 3000,                    // أقصى عدد صفوف يُقرأ من كل ورقة
  TIME_BUDGET_MS: 4.5 * 60 * 1000,   // حد Apps Script 6 دقايق؛ نوقف قبله ونكمل في التشغيل التالي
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

/** يقرأ تاب Data entry (الأعمدة A:D فقط؛ الجدول الملخص على اليمين لا يُقرأ) → [{code, client, flagged, type}] */
function parseEntry_(values) {
  const hr = findHeaderRow_(values, function (t) { return t === 'client code'; }, 10);
  if (hr < 0) return [];
  const h = values[hr];
  let cCode = -1, cName = -1, cType = -1;
  h.forEach(function (v, i) {
    const k = norm_(v);
    if (k === 'client code' && cCode < 0) cCode = i;
    else if (k === 'الراسل' && cName < 0) cName = i;
    else if (k === 'نوع التجهيز' && cType < 0) cType = i;
  });
  if (cCode < 0 || cName < 0 || cType < 0) return [];
  const rows = [];
  for (let r = hr + 1; r < values.length; r++) {
    const row = values[r];
    const cc = cleanClient_(row[cName]);
    if (isSkippableRow_(cc.name)) continue;
    rows.push({ code: String(row[cCode] == null ? '' : row[cCode]).trim(), client: cc.name, flagged: cc.flagged,
      type: String(row[cType] == null ? '' : row[cType]).replace(/\s+/g, ' ').trim() });
  }
  return rows;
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


/* ======================= Data issues (تابات مشاكل الداتا) ======================= */

/** أنواع المشاكل: [الكود، الوصف، الخطورة]. الخطورة: high / medium / low */
const ISSUE_TYPES = {
  // --- من تاب Data entry (المصدر الأساسي لمشاكل الداتا) ---
  DE_NO_TYPE: ['راسل عليه حجم ونوع التجهيز فارغ (Data entry)', 'high', 'entry'],
  DE_NA: ['نوع التجهيز #N/A (Data entry)', 'high', 'entry'],
  DE_MISSING: ['راسل عليه حجم وغير موجود في تاب Data entry', 'high', 'entry'],
  DE_DUP: ['تكرار كود/اسم الراسل في Data entry', 'medium', 'entry'],
  DE_IDLE: ['راسل في Data entry بدون نوع تجهيز وبدون حجم', 'low', 'entry'],
  // --- فحوصات أخرى على أوراق التسليم والبيك أب ---
  NO_AM: ['راسل بدون مدير حساب (#N/A)', 'high', 'other'],
  MISMATCH: ['فرق بين إجمالي التسليم والبيك أب للراسل', 'high', 'other'],
  ONE_SIDE: ['راسل موجود في ورقة واحدة فقط', 'high', 'other'],
  FLAGGED: ['حساب عليه تنبيه «الرجوع للحسابات / غير قابل للفتح»', 'medium', 'other'],
  STATUS_ERR: ['حالة العميل خطأ (#DIV/0! / #N/A)', 'medium', 'other'],
  AM_CHANGED: ['اختلاف مدير الحساب عن الشهر السابق', 'medium', 'other'],
  DAILY_GAP: ['مجموع الأيام لا يساوي Total of AWB', 'medium', 'other'],
  NO_STATUS: ['حالة العميل فارغة رغم وجود حجم', 'low', 'other']
};

/**
 * يبني قائمة مشاكل الداتا من صفوف Delivery_Data و Pickup_Data (دالة نقية قابلة للاختبار).
 * entry (اختياري) = صفوف Entry_Data: [month, code, client, setupType, flagged]
 * يرجع صفوفًا: [month, type, severity, am, client, detail, value]
 */
function buildIssues_(del, pick, entry) {
  const out = [];
  const add = function (m, t, am, client, detail, value) {
    out.push([m, t, ISSUE_TYPES[t][1], am, client, detail, value == null ? '' : value]);
  };
  const dBy = {}, pBy = {};
  del.forEach(function (r) { dBy[r[0] + '|' + clientKey_(r[2])] = r; });
  pick.forEach(function (r) { pBy[r[0] + '|' + clientKey_(r[2])] = r; });
  const lastAM = {};
  del.slice().sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; }).forEach(function (r) {
    const k = clientKey_(r[2]), m = r[0], total = toNum_(r[8]);
    if (r[1] === CFG.UNKNOWN_AM) add(m, 'NO_AM', r[1], r[2], 'مدير الحساب غير محدد', total);
    if (toNum_(r[9]) === 1) add(m, 'FLAGGED', r[1], r[2], 'علامة مراجعة حسابات', total);
    const p = pBy[m + '|' + k];
    if (!p) add(m, 'ONE_SIDE', r[1], r[2], 'موجود في delivery performance وغير موجود في daily pick up', total);
    else if (Math.abs(total - toNum_(p[3])) > 0) add(m, 'MISMATCH', r[1], r[2], 'تسليم ' + total + ' ≠ بيك أب ' + toNum_(p[3]), total - toNum_(p[3]));
    const prev = lastAM[k];
    if (prev && prev.am !== r[1] && prev.am !== CFG.UNKNOWN_AM && r[1] !== CFG.UNKNOWN_AM)
      add(m, 'AM_CHANGED', r[1], r[2], prev.am + ' (' + prev.m + ') ← ' + r[1], total);
    lastAM[k] = { am: r[1], m: m };
  });
  pick.forEach(function (r) {
    const k = clientKey_(r[2]), m = r[0], total = toNum_(r[3]);
    if (!dBy[m + '|' + k]) add(m, 'ONE_SIDE', r[1], r[2], 'موجود في daily pick up وغير موجود في delivery performance', total);
    const st = String(r[5] == null ? '' : r[5]).trim();
    if (/^#/.test(st)) add(m, 'STATUS_ERR', r[1], r[2], 'قيمة الحالة: ' + st, total);
    else if (!st && total > 0) add(m, 'NO_STATUS', r[1], r[2], 'عمود Customer Status فارغ', total);
    const ds = toNum_(r[7]);
    if (Math.abs(ds - total) > 0.5) add(m, 'DAILY_GAP', r[1], r[2], 'مجموع الأيام ' + ds + ' ≠ Total of AWB ' + total, ds - total);
  });
  // ---- مشاكل تاب Data entry ----
  const entryMonths = {};
  (entry || []).forEach(function (r) { entryMonths[r[0]] = true; });
  const eBy = {}, codeSeen = {}, nameSeen = {};
  (entry || []).forEach(function (r) {
    const m = r[0], k = clientKey_(r[2]), type = String(r[3] == null ? '' : r[3]).trim();
    const d = dBy[m + '|' + k], vol = d ? toNum_(d[8]) : 0, am = d ? d[1] : CFG.UNKNOWN_AM;
    eBy[m + '|' + k] = true;
    if (/^#n\/a$/i.test(type)) add(m, 'DE_NA', am, r[2], 'الكود ' + r[1] + ' – نوع التجهيز #N/A', vol);
    else if (!type) add(m, vol > 0 ? 'DE_NO_TYPE' : 'DE_IDLE', am, r[2], 'الكود ' + r[1] + ' – نوع التجهيز فارغ', vol);
    const ck = m + '|' + String(r[1]).trim().toLowerCase(), nk = m + '|' + k;
    if (String(r[1]).trim() && codeSeen[ck]) add(m, 'DE_DUP', am, r[2], 'كود مكرر ' + r[1] + ' (مع «' + codeSeen[ck] + '»)', vol);
    else if (nameSeen[nk]) add(m, 'DE_DUP', am, r[2], 'اسم مكرر بكود مختلف (' + r[1] + ' / ' + nameSeen[nk] + ')', vol);
    codeSeen[ck] = codeSeen[ck] || r[2]; nameSeen[nk] = nameSeen[nk] || r[1];
  });
  del.forEach(function (r) {
    if (entryMonths[r[0]] && toNum_(r[8]) > 0 && !eBy[r[0] + '|' + clientKey_(r[2])])
      add(r[0], 'DE_MISSING', r[1], r[2], 'غير موجود في تاب Data entry', toNum_(r[8]));
  });

  const rank = { high: 0, medium: 1, low: 2 };
  return out.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : (rank[a[2]] - rank[b[2]]) || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0); });
}

function issueTypesList_() {
  return Object.keys(ISSUE_TYPES).map(function (k) { return { key: k, label: ISSUE_TYPES[k][0], severity: ISSUE_TYPES[k][1], src: ISSUE_TYPES[k][2] }; });
}

/* ======================= Setup / menu ======================= */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('ARRIVE Dashboard')
    .addItem('تحديث الكل', 'refreshAll')
    .addItem('تحديث كامل (كل الشهور)', 'refreshAllForce')
    .addItem('تشخيص البطء', 'diagnose')
    .addItem('إعداد أولي (Registry)', 'setup')
    .addItem('تفعيل التحديث اليومي', 'installDailyTrigger')
    .addItem('مفتاح الوصول لـ Vercel', 'setupApiToken')
    .addItem('فتح الداشبورد بدون مفتاح', 'allowPublicAccess')
    .addItem('إرجاع الحماية بالمفتاح', 'requireTokenAccess')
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
  ScriptApp.newTrigger('refreshAll').timeBased().everyDays(1).atHour(6).inTimezone('Africa/Cairo').create();
}

/** يسجّل التحديث اليومي (6 صباحًا بتوقيت القاهرة) تلقائيًا لو غير موجود. آمن للتكرار. */
function ensureDailyTrigger_() {
  try {
    const has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'refreshAll'; });
    if (!has) ScriptApp.newTrigger('refreshAll').timeBased().everyDays(1).atHour(6).inTimezone('Africa/Cairo').create();
  } catch (e) { Logger.log('تعذر تسجيل التحديث اليومي: ' + e.message); }
}

/* ======================= Refresh ======================= */

function refreshAll() { runRefresh_(false); }
/** تحديث كامل: يعيد قراءة كل الشهور (بدل آخر شهرين فقط). */
function refreshAllForce() { runRefresh_(true); }

function q_(t) { return "'" + String(t).replace(/'/g, "''") + "'"; }

/**
 * يقرأ الورقتين المطلوبتين فقط (delivery performance + daily pick up) بدون تحميل الملف كله.
 * الأسرع: Sheets API (Advanced Service "Sheets"). لو غير مفعّل نستخدم SpreadsheetApp كحل بديل (أبطأ).
 */
function fetchMonthSources_(id) {
  const t0 = Date.now();
  if (typeof Sheets !== 'undefined') {
    const meta = Sheets.Spreadsheets.get(id, { fields: 'properties.title,sheets.properties.title' });
    const titles = (meta.sheets || []).map(function (s) { return s.properties.title; });
    const dT = titles.filter(function (t) { return norm_(t) === norm_(CFG.DELIVERY_TAB); })[0];
    const pT = titles.filter(function (t) { return norm_(t) === norm_(CFG.PICKUP_TAB); })[0];
    if (!dT) throw new Error('ورقة "delivery performance" غير موجودة');
    if (!pT) throw new Error('ورقة "daily pick up" غير موجودة');
    const eT = titles.filter(function (t) { return norm_(t) === norm_(CFG.ENTRY_TAB); })[0];
    const ranges = [q_(dT) + '!A1:AD' + CFG.MAX_ROWS, q_(pT) + '!A1:BH' + CFG.MAX_ROWS];
    if (eT) ranges.push(q_(eT) + '!A1:D' + CFG.MAX_ROWS);
    const res = Sheets.Spreadsheets.Values.batchGet(id, { ranges: ranges, valueRenderOption: 'FORMATTED_VALUE' });
    return { name: meta.properties.title, d: res.valueRanges[0].values || [], p: res.valueRanges[1].values || [],
      e: eT ? (res.valueRanges[2].values || []) : null, via: 'api', ms: Date.now() - t0 };
  }
  const src = SpreadsheetApp.openById(id);
  const dSh = findSheetLoose_(src, CFG.DELIVERY_TAB), pSh = findSheetLoose_(src, CFG.PICKUP_TAB);
  if (!dSh) throw new Error('ورقة "delivery performance" غير موجودة');
  if (!pSh) throw new Error('ورقة "daily pick up" غير موجودة');
  const rd = function (sh, maxC) {
    const r = Math.max(1, Math.min(sh.getLastRow(), CFG.MAX_ROWS)), c = Math.max(1, Math.min(sh.getLastColumn(), maxC));
    return sh.getRange(1, 1, r, c).getDisplayValues();
  };
  const eSh = findSheetLoose_(src, CFG.ENTRY_TAB);
  return { name: src.getName(), d: rd(dSh, 30), p: rd(pSh, 60), e: eSh ? rd(eSh, 4) : null, via: 'SpreadsheetApp', ms: Date.now() - t0 };
}

function isKey_(k) { return /^\d{4}-\d{2}$/.test(String(k || '')); }

function runRefresh_(force) {
  // قفل لمنع تشغيلين متزامنين (يدوي + trigger) من الكتابة فوق بعض.
  let lock = null;
  if (typeof LockService !== 'undefined') {
    lock = LockService.getScriptLock();
    if (!lock.tryLock(30000)) { Logger.log('تحديث آخر قيد التشغيل – تم التخطي'); return; }
  }
  try { doRefresh_(force); } finally { if (lock) lock.releaseLock(); }
}

function doRefresh_(force) {
  const start = Date.now();
  const ss = SpreadsheetApp.getActive();
  const reg = ss.getSheetByName(CFG.REGISTRY);
  if (!reg) { setup(); return; }
  ensureDailyTrigger_();
  const last = reg.getLastRow();
  const regRows = last > 1 ? reg.getRange(2, 1, last - 1, 6).getValues() : [];

  const old = { del: readTable_(CFG.DELIVERY_OUT), pick: readTable_(CFG.PICKUP_OUT), daily: readTable_(CFG.DAILY_OUT), checks: readTable_(CFG.CHECKS_OUT), entry: readTable_(CFG.ENTRY_OUT) };
  const have = {};
  old.del.forEach(function (r) { have[r[0]] = true; });
  // آخر شهرين دائمًا يُعاد قراءتهم (بيتغيروا). الأقدم يُترك لو اتقرأ قبل كده.
  const known = regRows.map(function (r) { return String(r[3] || ''); }).filter(isKey_).sort();
  const recent = {};
  known.slice(-2).forEach(function (k) { recent[k] = true; });

  const fresh = { del: [], pick: [], daily: [], checks: [], entry: [] };
  const processed = {}, seen = {}, status = [];

  regRows.forEach(function (rr) {
    if (!rr[0]) { status.push(['', '', '']); return; }
    const id = extractId_(rr[0]);
    const active = String(rr[1] || 'Y').toUpperCase() !== 'N';
    const prevKey = String(rr[3] || '');
    if (!id) { status.push(['', new Date(), 'خطأ: لينك غير صالح']); return; }
    if (!active) { status.push([prevKey, rr[4] || '', 'متوقف (N)']); return; }
    if (!force && isKey_(prevKey) && have[prevKey] && !recent[prevKey]) {
      seen[prevKey] = true;
      status.push([prevKey, rr[4] || '', 'محفوظ (لم يُعاد قراءته – استخدم التحديث الكامل لإعادته)']);
      return;
    }
    if (Date.now() - start > CFG.TIME_BUDGET_MS) {
      status.push([prevKey, rr[4] || '', 'مؤجل: وقت التشغيل قارب على الانتهاء – شغّل "تحديث الكل" مرة تانية']);
      return;
    }
    try {
      const t0 = Date.now();
      const srcData = fetchMonthSources_(id);
      let key = String(rr[2] || '').trim();
      const dRaw = parseDelivery_(srcData.d);
      if (!isKey_(key)) key = monthKeyFromText_(dRaw.title) || monthKeyFromText_(srcData.name);
      if (!key) throw new Error('تعذر تحديد الشهر (حط YYYY-MM في العمود C)');
      if (seen[key]) throw new Error('الشهر ' + key + ' مكرر مع صف آخر');
      const pRaw = parsePickup_(srcData.p, key);
      seen[key] = true;
      processed[key] = true;

      dRaw.rows.forEach(function (x) {
        fresh.del.push([key, x.am, x.client, x.delivered, x.inprogress, x.ret, x.returned, x.compensated, x.total, x.flagged ? 1 : 0]);
      });
      pRaw.rows.forEach(function (x) {
        fresh.pick.push([key, x.am, x.client, x.total, x.avg, x.status, x.entry, x.daysSum, x.flagged ? 1 : 0]);
      });
      if (srcData.e) parseEntry_(srcData.e).forEach(function (x) { fresh.entry.push([key, x.code, x.client, x.type, x.flagged ? 1 : 0]); });
      pRaw.daily.forEach(function (d) { fresh.daily.push([key, d.date, d.day, d.volume]); });

      const dTot = dRaw.rows.reduce(function (a, x) { return a + x.total; }, 0);
      const pTot = pRaw.rows.reduce(function (a, x) { return a + x.total; }, 0);
      const naD = dRaw.rows.filter(function (x) { return x.am === CFG.UNKNOWN_AM; }).length;
      const flg = dRaw.rows.filter(function (x) { return x.flagged; }).length;
      fresh.checks.push([key, dTot, pTot, dTot - pTot, pRaw.headerTotal, pRaw.sheetDailyTotal,
        pRaw.daily.reduce(function (a, d) { return a + d.volume; }, 0) - pRaw.sheetDailyTotal,
        dRaw.rows.length, pRaw.rows.length, naD, flg]);
      status.push([key, new Date(), 'تم (' + dRaw.rows.length + ' راسل) – ' + Math.round((Date.now() - t0) / 100) / 10 + ' ث عبر ' + srcData.via]);
    } catch (e) {
      status.push([prevKey, new Date(), 'خطأ: ' + e.message]);
    }
  });

  if (regRows.length) reg.getRange(2, 4, status.length, 3).setValues(status);

  // دمج: الشهور اللي اتعالجت تتبدّل، والباقي يفضل زي ما هو.
  const merge = function (oldRows, freshRows) {
    return oldRows.filter(function (r) { return !processed[r[0]]; }).concat(freshRows)
      .sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
  };
  writeTable_(ss, CFG.DELIVERY_OUT, ['Month', 'AccountManager', 'Client', 'Delivered', 'InProgress', 'Return', 'Returned', 'Compensated', 'Total', 'Flagged'], merge(old.del, fresh.del));
  writeTable_(ss, CFG.PICKUP_OUT, ['Month', 'AccountManager', 'Client', 'TotalAWB', 'AvgPerDay', 'CustomerStatus', 'Setup', 'DaysSum', 'Flagged'], merge(old.pick, fresh.pick));
  writeTable_(ss, CFG.DAILY_OUT, ['Month', 'Date', 'Day', 'Volume'], merge(old.daily, fresh.daily));
  const allDel = merge(old.del, fresh.del), allPick = merge(old.pick, fresh.pick), allEntry = merge(old.entry, fresh.entry);
  writeTable_(ss, CFG.ENTRY_OUT, ['Month', 'ClientCode', 'Client', 'SetupType', 'Flagged'], allEntry);
  writeTable_(ss, CFG.ISSUES_OUT, ['Month', 'IssueType', 'Severity', 'AccountManager', 'Client', 'Detail', 'Value'], buildIssues_(allDel, allPick, allEntry));
  writeTable_(ss, CFG.CHECKS_OUT, ['Month', 'Delivery total (calc)', 'Pickup total (calc)', 'Diff delivery-pickup', 'Pickup total (sheet header)', 'Daily total (sheet row)', 'Diff daily (calc - sheet)', 'Delivery clients', 'Pickup clients', 'AM = #N/A clients', 'Flagged accounts'], merge(old.checks, fresh.checks));
}

/** تشخيص البطء: يقيس كل خطوة على أول لينك في Registry ويعرض النتيجة. */
function diagnose() {
  const reg = SpreadsheetApp.getActive().getSheetByName(CFG.REGISTRY);
  const id = extractId_(reg.getRange(2, 1).getValue());
  const out = [];
  const t0 = Date.now();
  const src = fetchMonthSources_(id);
  out.push('القراءة عبر ' + src.via + ': ' + src.ms + ' ms (صفوف التسليم ' + src.d.length + '، صفوف البيك أب ' + src.p.length + ')');
  if (src.via !== 'api') out.push('تنبيه: خدمة Sheets API غير مفعّلة – فعّلها من Services (+) ← Google Sheets API لتسريع القراءة.');
  const t1 = Date.now();
  const dRaw = parseDelivery_(src.d);
  const key = monthKeyFromText_(dRaw.title) || monthKeyFromText_(src.name) || '2000-01';
  const pRaw = parsePickup_(src.p, key);
  out.push('التحليل: ' + (Date.now() - t1) + ' ms (' + dRaw.rows.length + ' راسل تسليم، ' + pRaw.rows.length + ' راسل بيك أب)');
  out.push('الإجمالي: ' + (Date.now() - t0) + ' ms');
  Logger.log(out.join('\n'));
  SpreadsheetApp.getUi().alert(out.join('\n'));
}

/** أعمدة تُكتب كنص حتى لا يحوّلها Sheets لتاريخ (مثل 2026-06). */
const TEXT_COLS_ = { Delivery_Data: [1], Pickup_Data: [1], Daily_Data: [1, 2], Checks: [1], Data_Issues: [1], Entry_Data: [1] };

function writeTable_(ss, name, header, rows) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  sh.clearContents();
  (TEXT_COLS_[name] || []).forEach(function (c) { sh.getRange(1, c, Math.max(rows.length + 1, 2), 1).setNumberFormat('@'); });
  sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold').setBackground('#e8eaed');
  sh.setFrozenRows(1);
  if (rows.length) sh.getRange(2, 1, rows.length, header.length).setValues(rows);
}

/* ======================= Web app ======================= */

/** يولّد مفتاح وصول للـ API (يُستخدم من Vercel) ويخزنه في Script Properties. شغّله مرة، وكرره لتغيير المفتاح. */
function setupApiToken() {
  const t = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('DASH_TOKEN', t);
  Logger.log('DASH_TOKEN = ' + t);
  try { SpreadsheetApp.getUi().alert('مفتاح الوصول (احفظه، وسيُطلب مرة واحدة عند فتح الداشبورد على Vercel):\n\n' + t); } catch (e) {}
  return t;
}

/** فتح الداشبورد للجميع بدون مفتاح (أي شخص معه الرابط يرى البيانات). */
function allowPublicAccess() { PropertiesService.getScriptProperties().setProperty('DASH_PUBLIC', '1'); try { SpreadsheetApp.getUi().alert('تم فتح الداشبورد بدون مفتاح.'); } catch (e) {} }
/** يرجّع الحماية بالمفتاح. */
function requireTokenAccess() { PropertiesService.getScriptProperties().deleteProperty('DASH_PUBLIC'); try { SpreadsheetApp.getUi().alert('رجعت الحماية بالمفتاح.'); } catch (e) {} }

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'data') {
    const props = PropertiesService.getScriptProperties();
    const token = props.getProperty('DASH_TOKEN');
    const open = props.getProperty('DASH_PUBLIC') === '1';
    // الافتراضي مفتوح (مثل باقي لوحات ARRIVE). لو تم توليد مفتاح (setupApiToken) يصبح مطلوبًا إلا لو فُعّل الوضع المفتوح.
    if (token && !open && p.token !== token) return json_({ error: 'unauthorized' });
    try { return json_(getDashboardData()); } catch (err) { return json_({ error: String(err && err.message || err) }); }
  }
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('ARRIVE – لوحة الحجم المجمعة')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function readTable_(name) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return [];
  const pad = function (n) { return n < 10 ? '0' + n : '' + n; };
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();
  // حماية: لو Sheets حوّل الشهر/التاريخ لـ Date نرجّعه لنص ثابت.
  vals.forEach(function (r) {
    if (r[0] instanceof Date) r[0] = r[0].getFullYear() + '-' + pad(r[0].getMonth() + 1);
    if (name === CFG.DAILY_OUT && r[1] instanceof Date) r[1] = r[1].getFullYear() + '-' + pad(r[1].getMonth() + 1) + '-' + pad(r[1].getDate());
  });
  return vals;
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
    checks: readTable_(CFG.CHECKS_OUT),
    issues: readTable_(CFG.ISSUES_OUT),       // [month, type, severity, am, client, detail, value]
    entry: readTable_(CFG.ENTRY_OUT),         // [month, code, client, setupType, flagged]
    issueTypes: issueTypesList_()
  };
}

if (typeof module !== 'undefined') {
  module.exports = { parseDelivery_, parsePickup_, normAM_, cleanClient_, monthKeyFromText_, buildIssues_, parseEntry_, ISSUE_TYPES, extractId_, toNum_, runRefresh_, doGet, getDashboardData, refreshAll, refreshAllForce, CFG };
}
