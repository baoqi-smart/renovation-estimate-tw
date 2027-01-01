// SPDX-License-Identifier: AGPL-3.0-only
'use strict';
const assert = require('node:assert/strict');
const { build } = require('./engine.js');
const example = require('./data/example.json');

const partial = build(example);
assert.equal(partial.complete, false);
assert.equal(partial.knownCostLow, 38000);
assert.equal(partial.knownCostHigh, 51000);
assert.deepEqual(partial.lines.map(row => [row.subtotalLow, row.subtotalHigh]), [
  [16000, 20000], [12000, 16000], [10000, 15000]
]);
assert.equal(partial.scenario, null, '缺少履約成本時，不能把價差當成毛利');

const job = {
  quote: 100000,
  items: [
    { name: '工料及施作（組）', qty: 2, low: 30000, high: 35000 },
    { name: '其他全部履約成本（式）', qty: 1, low: 10000, high: 10000 }
  ],
  complete: true
};
function checkScenario(quote, expected) {
  const { scenario } = build({ ...job, quote });
  const { costLow, costHigh, grossLow, grossHigh, rateLowPct, rateHighPct } = scenario;
  assert.deepEqual([costLow, costHigh], [70000, 80000]);
  assert.deepEqual([grossLow, grossHigh, rateLowPct, rateHighPct], expected);
}
checkScenario(100000, [20000, 30000, 20, 30]);
checkScenario(80000, [0, 10000, 0, 12.5]);
checkScenario(50000, [-30000, -20000, -60, -40]);

// 未完成、未表態與錯誤型別不可混用，避免字串 "false" 意外開啟毛利推算。
assert.equal(build({ ...job, complete: false }).scenario, null);
for (const complete of [undefined, 'false', 1, null]) {
  assert.throws(() => build({ ...job, complete }));
}
for (const quote of [0, -1, Infinity, NaN, '100000', 1e12]) {
  assert.throws(() => build({ ...job, quote }));
}
const item = job.items[0];
for (const invalid of [
  { name: ' ' }, { qty: 0 }, { qty: -1 }, { low: -1 }, { high: 29000 },
  { low: undefined }, { high: Infinity }, { qty: 1e8 }
]) {
  assert.throws(() => build({ ...job, items: [{ ...item, ...invalid }] }));
}
for (const items of [[], Array(201).fill(item)]) {
  assert.throws(() => build({ ...job, items }));
}
console.log('工程透視測試通過：範例匯入、缺項、毛利區間、損益兩平、虧損及輸入檢核。');
