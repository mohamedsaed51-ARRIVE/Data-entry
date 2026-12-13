// اختبار منطق render في index.html بمحاكاة DOM بسيطة: الفترة المعكوسة لا تكسر الواجهة.
const assert = require('assert'), fs = require('fs');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const js = html.match(/<script>\n([\s\S]*?)<\/script>\s*<\/body>/)[1].replace(/\nload\(\);\s*$/, '\n');
const els = {};
const el = id => els[id] = els[id] || { id, innerHTML: '', textContent: '', value: '', hidden: false };
global.document = { getElementById: el, documentElement: {} };
global.getComputedStyle = () => ({ getPropertyValue: () => '#000' });
global.google = { script: { run: {} } };
global.Chart = function () { this.destroy = () => {}; };
const api = new Function(js + '; return {init, render, esc, setD:(d)=>{D=d}};')();
const rows = [['2026-06', 'A "x"', 'c1', 90, 5, 1, 4, 0, 100, 0], ['2026-07', 'A "x"', 'c1', 80, 5, 1, 4, 0, 90, 0]];
api.init({ generatedAt: new Date().toISOString(), months: [{ key: '2026-06', label: 'June 2026' }, { key: '2026-07', label: 'July 2026' }],
  delivery: rows, pickup: [], daily: [], checks: [] });
assert(/value="A &quot;x&quot;"/.test(els.fAM.innerHTML), 'AM option escaped');
els.fFrom.value = '2026-07'; els.fTo.value = '2026-06';
api.render();                                                   // كان يرمي TypeError قبل الإصلاح
assert(/غير صحيحة/.test(els.warns.innerHTML));
els.fFrom.value = '2026-06'; els.fTo.value = '2026-07'; api.render();
assert(/kpi/.test(els.kpis.innerHTML));
console.log('UI TESTS PASSED');
