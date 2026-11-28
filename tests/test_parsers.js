const m = require(require('path').join(__dirname,'..','Code.gs'));
const assert = require('assert');
// --- Oct delivery performance (real rows incl. broken total row) ---
const del = [[],["","Delivery performance  October 2026"],[],["","Account Manager","الراسل","delivered","%","inprogress","%","return","%","returned","%","compensated","%","Grand Total"],
["1","Radwa AbdelReheem","Noula - نولا","5567","70.6%","9","0.1%","5","0.1%","2301","29.2%","3","0.0%","7885"],
["17","#N/A","شربيني اكاديمي   برجاء الرجوع للحسابات قبل التعامل","1748","96.8%","0","0.0%","1","0.1%","56","3.1%","0","0.0%","1805"],
["2","mariam Eid","Ellen forr Shoes &amp; Bags - ايلين","1099","77.0%","0","0.0%","0","0.0%","328","23.0%","0","0.0%","1427"],
["3","Mariam Eid","X","10","","0","","0","","0","","0","","10"],
["431","#N/A","","0","#DIV/0!","0","#DIV/0!","0","#DIV/0!","0","#DIV/0!","0","#DIV/0!","0"],
["432","#N/A","Grand Total","0","#DIV/0!","0","#DIV/0!","0","#DIV/0!","0","#DIV/0!","0","#DIV/0!","0"]];
const d = m.parseDelivery_(del);
assert.strictEqual(d.rows.length, 4);
assert.strictEqual(d.rows[0].total, 5567+9+5+2301+3);
assert.strictEqual(d.rows[1].flagged, true); assert.strictEqual(d.rows[1].client, 'شربيني اكاديمي'); assert.strictEqual(d.rows[1].am, 'غير محدد');
assert.strictEqual(d.rows[2].client, 'Ellen forr Shoes & Bags - ايلين'); assert.strictEqual(d.rows[2].am, 'Mariam Eid'); assert.strictEqual(d.rows[3].am, 'Mariam Eid');
assert.strictEqual(m.monthKeyFromText_(d.title), '2026-10');
// --- Oct pickup: Data entery col shifts days; Grand Total broken ---
const hdr = ["","Account Manager","الراسل","Data entery","Total of AWB","Average \nper day","Customer \nStatus","Thu , 1 Oct","Fri , 2 Oct","Sat , 3 Oct"];
const pk = [["","","Estimated Total","","","111,051"],["Daily pick up  October 2026","","","122167","","4,442"],["","","","","","","","4366","0","6425"],hdr,
["1","Radwa AbdelReheem","Noula - نولا","استلام اسكانر","7885","299","normal","312","0","436"],
["431","#N/A","","#N/A","0","#DIV/0!","#DIV/0!","0","0","0"],["432","#N/A","Grand Total","#N/A","0","#DIV/0!","#DIV/0!","0","0","0"]];
const p = m.parsePickup_(pk, '2026-10');
assert.strictEqual(p.rows.length, 1); assert.strictEqual(p.rows[0].total, 7885); assert.strictEqual(p.rows[0].status, 'normal'); assert.strictEqual(p.rows[0].entry, 'استلام اسكانر');
assert.strictEqual(p.headerTotal, 122167); assert.strictEqual(p.daily.length, 3); assert.strictEqual(p.daily[2].date, '2026-10-03'); assert.strictEqual(p.daily[2].volume, 436);
assert.strictEqual(p.sheetDailyTotal, 4366+0+6425);
// --- June pickup: no Customer Status, has "days since last pickup" ---
const pj = [[],["   Daily pick up  June 2026","","","112761"],["","","","","","","4282","4443"],["","Account Manager","الراسل","Total of AWB","Average \nper day","days since\nlast pickup","Mon , 1 Jun","Tue , 2 Jun"],["1","Reham Hamdy","Twear - تي وير","8229","274","","231","221"]];
const j = m.parsePickup_(pj, '2026-06'); assert.strictEqual(j.rows[0].total, 8229); assert.strictEqual(j.rows[0].status, ''); assert.strictEqual(j.daily[1].volume, 221); assert.strictEqual(j.headerTotal, 112761);
// --- July: Customer Status in F ---
const pu = [[],["Daily pick up  July 2026","","","114085","4,388"],["","","","","","","4280"],["","Account Manager","الراسل","Total of AWB","Average \nper day","Customer \nStatus","Wed , 1 Jul"],["1","Reham Hamdy","Swetiy - سويتى","5732","191","high","0"]];
const u = m.parsePickup_(pu,'2026-07'); assert.strictEqual(u.rows[0].status,'high');
// missing header -> clear error
assert.throws(()=>m.parseDelivery_([["x"]]), /delivered/);
assert.strictEqual(m.extractId_('https://docs.google.com/spreadsheets/d/1Hys4GtgDDAqb6ijki75dV3jAX3COBUJWLQVEB4DB0eI/edit?usp=sharing'), '1Hys4GtgDDAqb6ijki75dV3jAX3COBUJWLQVEB4DB0eI');
console.log('ALL PARSER TESTS PASSED');
