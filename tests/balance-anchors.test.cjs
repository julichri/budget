'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../js/core/expense-calculations.js'), 'utf8');
const start = source.indexOf('function balanceRecordFor(');
const end = source.indexOf('\nfunction selectedBalanceDate(', start);
assert(start >= 0 && end > start, 'balance helpers are present');
const context = vm.createContext({data:{realBalances:{}}, validDateKey:s=>/^\d{4}-\d{2}-\d{2}$/.test(s)});
vm.runInContext(source.slice(start, end), context);
assert.equal(context.parseSignedBalance('-12,34'), -12.34, 'comma decimals and typed minus are parsed');
assert.equal(context.parseSignedBalance('−12,34'), -12.34, 'Unicode minus is parsed');
assert.equal(context.parseSignedBalance('+0,50'), 0.5, 'explicit plus and comma are parsed');
assert.equal(context.parseSignedBalance('12x'), null, 'invalid suffix is rejected');
assert.equal(context.saveRealBalanceAnchor('2026-12-10','J',-42.5), true);
assert.equal(context.saveRealBalanceAnchor('2026-12-14','J',-20), true);
assert.equal(context.saveRealBalanceAnchor('2026-12-14','C',7.25), true);
assert.deepEqual(JSON.parse(JSON.stringify(context.data.realBalances)), {
  '2026-12-10':{J:-42.5}, '2026-12-14':{J:-20,C:7.25}
}, 'saving dated anchors preserves earlier dates and separate people');
assert.equal(context.saveRealBalanceAnchor('not-a-date','J',1), false);
const anchorFn = source.slice(source.indexOf('function rebaseBalanceSeries('), source.indexOf('\nfunction saveRealBalanceAnchor('));
vm.runInContext(anchorFn, context);
const result = context.rebaseBalanceSeries({
  days:6, today:6, opening:100,
  anchors:[{day:2,date:'2026-12-02',value:-10},{day:5,date:'2026-12-05',value:20}],
  actual:[0,1,2,3,4,5,6], planned:[0,10,10,10,10,10,10], manual:[0,0,0,0,0,0,0]
});
assert.deepEqual(Array.from(result.balances), [100,101,-10,-7,-3,20,26], 'each anchor is exact and only following daily flows rebase it');
assert.equal(result.anchorGaps.length,2, 'anchor offsets are retained for between-anchor accounting');
console.log('balance anchors tests passed');
