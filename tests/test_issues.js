const assert = require('assert');
const { buildIssues_ } = require('../Code.gs');
const del = [
  ['2026-06', 'Ali', 'A', 1, 0, 0, 0, 0, 10, 0], ['2026-06', 'غير محدد', 'B', 1, 0, 0, 0, 0, 5, 1],
  ['2026-06', 'Ali', 'C', 1, 0, 0, 0, 0, 7, 0], ['2026-07', 'Sara', 'A', 1, 0, 0, 0, 0, 10, 0]
];
const pick = [
  ['2026-06', 'Ali', 'A', 9, 0, 'normal', '', 9, 0], ['2026-06', 'x', 'B', 5, 0, '#DIV/0!', '#N/A', 5, 1],
  ['2026-06', 'Ali', 'D', 3, 0, '', '', 3, 0], ['2026-07', 'Sara', 'A', 10, 0, '', '', 8, 0]
];
const out = buildIssues_(del, pick), t = out.map(r => r[1]);
['NO_AM', 'FLAGGED', 'MISMATCH', 'ONE_SIDE', 'STATUS_ERR', 'AM_CHANGED', 'NO_STATUS', 'DAILY_GAP'].forEach(k => assert(t.includes(k), 'missing ' + k));
assert.strictEqual(t.filter(x => x === 'ONE_SIDE').length, 2);      // C (delivery only) + D (pickup only)
assert.strictEqual(out[0][2], 'high');                               // high first

// ---- تاب Data entry (نفس شكل الشيت الحقيقي، بما فيه الجدول الملخص على اليمين) ----
const { parseEntry_ } = require('../Code.gs');
const vals = [
  ['', 'Client Code ', 'الراسل', 'نوع التجهيز', '', '', 'نوع التجهيز', 'عدد الاكونتات', 'Volume'],
  ['1', 'ARV1', 'A', 'استلام اسكانر', '', '', 'استلام اسكانر', '137', '68076'],
  ['2', 'ARV2', 'B برجاء الرجوع للحسابات قبل التعامل', '', '', '', '#N/A', '42', '3612'],
  ['3', 'ARV3', 'C', '#N/A'],
  ['4', 'ARV7229', 'Shantety', 'طباعة وتجهيز'], ['5', 'ARV7229', 'Shantety', ''],
  ['6', 'ARV9', 'Idle', ''], ['433']
];
const pe = parseEntry_(vals);
assert.strictEqual(pe.length, 6);
assert.strictEqual(pe[0].type, 'استلام اسكانر');                    // أول عمود نوع التجهيز (D) وليس الملخص (G)
assert.strictEqual(pe[1].flagged, true); assert.strictEqual(pe[1].client, 'B');
const entry = pe.map(x => ['2026-06', x.code, x.client, x.type, x.flagged ? 1 : 0]);
const d2 = [['2026-06', 'Ali', 'A', 1, 0, 0, 0, 0, 10, 0], ['2026-06', 'Ali', 'B', 1, 0, 0, 0, 0, 5, 1], ['2026-06', 'Ali', 'C', 1, 0, 0, 0, 0, 4, 0],
  ['2026-06', 'Ali', 'Shantety', 1, 0, 0, 0, 0, 6, 0], ['2026-06', 'Ali', 'Missing Co', 1, 0, 0, 0, 0, 9, 0]];
const o2 = buildIssues_(d2, [], entry), c = {};
o2.forEach(r => c[r[1]] = (c[r[1]] || 0) + 1);
assert.strictEqual(c.DE_NO_TYPE, 2);   // B (حجم 5) + Shantety المكرر الفارغ؟ لا: B و Shantety(صف 5) كلاهما فارغ وعليهما حجم
assert.strictEqual(c.DE_NA, 1);        // C
assert.strictEqual(c.DE_IDLE, 1);      // Idle
assert.strictEqual(c.DE_DUP, 1);       // ARV7229 مكرر
assert.strictEqual(c.DE_MISSING, 1);   // Missing Co
assert(!buildIssues_(d2, [], []).some(r => r[1] === 'DE_MISSING'));  // لا Data entry للشهر = لا تنبيه
console.log('ISSUES TESTS PASSED');
