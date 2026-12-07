const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

// data-actions.js registers a few UI callbacks at load time; stub only the DOM
// nodes those bindings touch so this browser-classic helper can be tested in Node.
const nodes = new Map();
const context = vm.createContext({
  document: { getElementById(id) { if (!nodes.has(id)) nodes.set(id, {}); return nodes.get(id); } },
  console,
  structuredClone: globalThis.structuredClone,
});
const source = fs.readFileSync(path.join(__dirname, '../js/core/data-actions.js'), 'utf8');
vm.runInContext(source, context, { filename: 'js/core/data-actions.js' });
const move = context.shiftExpenseMonthFields;
const monthWindow = context.expenseMonthWindow;
assert.deepEqual(Array.from(monthWindow('2026-11')), ['2026-10', '2026-11', '2026-12']);
assert.deepEqual(Array.from(monthWindow('2026-12')), ['2026-11', '2026-12', '2027-01'], 'December window rolls into the next year');
assert.deepEqual(Array.from(monthWindow('2027-01')), ['2026-12', '2027-01', '2027-02'], 'January window rolls into the previous year');

const input = {
  paidMonths: { '2026-11': true },
  paidDates: { '2026-11': '2026-11-30' },
  dayOverrides: { '2026-11': 30 },
  paidDate: '2026-11-30',
  paidDatesJulien: { '2026-11': '2026-11-30' },
  payments: { '2026-11': [{ date: '2026-11-30', amount: 12, payer: 'J' }] },
};
const moved = move(input, '2026-11', '2026-12');
assert.equal(moved.paidMonths['2026-11'], undefined);
assert.equal(moved.paidMonths['2026-12'], true);
assert.equal(moved.paidDates['2026-12'], '2026-12-30');
assert.equal(moved.dayOverrides['2026-12'], 30);
assert.equal(moved.paidDate, '2026-12-30');
assert.equal(moved.paidDatesJulien['2026-12'], '2026-12-30');
assert.equal(moved.payments['2026-12'][0].date, '2026-12-30');
assert.equal(input.paidDates['2026-11'], '2026-11-30', 'source expense is not mutated');

const clipped = move({ paidDate: '2026-01-31' }, '2026-01', '2026-02');
assert.equal(clipped.paidDate, '2026-02-28', 'day is clipped to the target month length');
console.log('month-transfer tests passed');
