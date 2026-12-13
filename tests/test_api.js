// اختبار doGet(API): بدون مفتاح أو بمفتاح خاطئ لا بيانات، وبالمفتاح الصحيح JSON.
const assert = require('assert'), path = require('path');
let prop = null;
let pub = null;
global.PropertiesService = { getScriptProperties: () => ({ getProperty: k => k === 'DASH_PUBLIC' ? pub : prop }) };
global.ContentService = { MimeType: { JSON: 'json' }, createTextOutput: t => ({ t, setMimeType() { return this; } }) };
global.HtmlService = { createHtmlOutputFromFile: () => ({ setTitle() { return this; }, addMetaTag() { return this; }, html: true }) };
global.SpreadsheetApp = { getActive: () => ({ getSheetByName: () => null }) };
const m = require(path.join(__dirname, '..', 'Code.gs'));
const call = p => JSON.parse(m.doGet({ parameter: p }).t);
assert(Array.isArray(call({ action: 'data' }).months), 'default is open when no token is configured');
prop = 'secret';
assert.strictEqual(call({ action: 'data' }).error, 'unauthorized');
assert.strictEqual(call({ action: 'data', token: 'bad' }).error, 'unauthorized');
const ok = call({ action: 'data', token: 'secret' });
assert(Array.isArray(ok.months) && ok.error === undefined);
pub = '1';
assert(Array.isArray(call({ action: 'data' }).months), 'public mode needs no token');
pub = null;
assert.strictEqual(call({ action: 'data' }).error, 'unauthorized');
assert.strictEqual(m.doGet({ parameter: {} }).html, true);                       // الصفحة العادية
assert.strictEqual(m.doGet().html, true);
console.log('API TESTS PASSED');
