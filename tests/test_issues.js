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
['NO_AM', 'FLAGGED', 'MISMATCH', 'ONE_SIDE', 'STATUS_ERR', 'SETUP_NA', 'AM_CHANGED', 'NO_STATUS', 'DAILY_GAP'].forEach(k => assert(t.includes(k), 'missing ' + k));
assert.strictEqual(t.filter(x => x === 'ONE_SIDE').length, 2);      // C (delivery only) + D (pickup only)
assert.strictEqual(out[0][2], 'high');                               // high first
console.log('ISSUES TESTS PASSED');
