const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js/core/data-actions.js'), 'utf8');
const block = source.slice(source.indexOf('function recurringIdentity'), source.indexOf('function validDay'));
const months = new Map();
const context = vm.createContext({
  testMode: true, testMonthData: months, saveQueue: Promise.resolve(),
  cleanMonthState: x => x, structuredClone,
  autoIncomeReceived: (item, month) => !!item.receivedMonths?.[month],
  isPaid: (item, month) => !!item.paidMonths?.[month],
});
vm.runInContext(block, context);
(async () => {
  const past = { expenses: [{ id: 'r', name: 'old', amount: 10, recurrence: 1 }] };
  months.set('2026-10', past);
  months.set('2026-11', { expenses: [{ id: 'r', recurrenceSourceId: 'r', name: 'old', amount: 10 }], incomes: [] });
  months.set('2026-12', { expenses: [{ id: 'r', recurrenceSourceId: 'r', name: 'old', amount: 10 }], incomes: [] });
  months.get('2026-12').expenses[0].paidMonths = { '2026-12': true };
  const edit = { id: 'r', name: 'new', amount: 40, category: 'Logement', recurrence: 1 };
  months.get('2026-11').expenses[0].amount = edit.amount; // the open/current-month form saves the edited source locally
  await context.propagateRecurringItem('expense', edit, '2026-11');
  assert.equal(months.get('2026-10').expenses[0].amount, 10, 'past month remains unchanged');
  assert.equal(months.get('2026-11').expenses[0].amount, 40, 'current occurrence remains as edited');
  assert.equal(months.get('2026-12').expenses[0].amount, 10, 'paid future occurrence remains untouched');
  months.set('2027-01', { expenses: [{ id: 'r', recurrenceSourceId: 'r', name: 'new', amount: 40 }], incomes: [] });
  await context.propagateRecurringItem('expense', edit, '2026-11', { deleteItem: true });
  assert.equal(months.get('2026-10').expenses.length, 1, 'deletion never changes past months');
  assert.equal(months.get('2026-11').expenses.length, 1, 'source/current month occurrence remains');
  assert.equal(months.get('2026-12').expenses.length, 1, 'paid future occurrence remains');
  assert.equal(months.get('2027-01').expenses.length, 0, 'future unpaid occurrence is deleted');
  // Income uses received status, not expense paid status.
  months.set('2026-12', { incomes: [{ id: 'salary', recurrenceSourceId: 'salary', amount: 100, receivedMonths: { '2026-12': true } }] });
  months.set('2027-01', { incomes: [{ id: 'salary', recurrenceSourceId: 'salary', amount: 100 }] });
  await context.propagateRecurringItem('income', { id: 'salary', amount: 150 }, '2026-11', { deleteItem: true });
  assert.equal(months.get('2026-12').incomes.length, 1, 'received income future occurrence stays');
  assert.equal(months.get('2027-01').incomes.length, 0, 'unreceived income future occurrence is deleted');
  console.log('recurrence propagation tests passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
