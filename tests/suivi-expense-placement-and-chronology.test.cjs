'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');
const calculations = fs.readFileSync(path.join(root, 'js/core/expense-calculations.js'), 'utf8');
const render = fs.readFileSync(path.join(root, 'js/views/expenses-view.js'), 'utf8');
const month = '2026-12';
const context = vm.createContext({
  monthKey: month, expenseSort: 'day', dateInputToday: () => '2026-12-31',
  dateKey: value => String(value || '').slice(0, 10),
  paidDateFor: (expense, key, who = '') => expense.paidDates?.[who]?.[key] || '',
  theoreticalExpenseDay: (expense, key, who = '') => who === 'Julien' ? expense.dayJulien : who === 'Carla' ? expense.dayCarla : expense.day,
  effectiveExpenseDay: (expense, key, who = '') => who === 'Julien' ? expense.dayJulien : who === 'Carla' ? expense.dayCarla : expense.day,
  paymentsFor: (expense, key) => expense.payments?.[key] || [],
  isPaid: expense => !!expense.paid,
  isParts: expense => expense.settlementMode === 'parts',
  shares: expense => [Number(expense.amount) / 2, Number(expense.amount) / 2],
  accountEvolutionBalancesAtToday: () => ({J: 100, C: 100}),
  esc: value => String(value ?? ''),
  eur: value => `${Number(value).toFixed(2)} €`,
  expenseAmount: expense => Number(expense.amount),
  rowExpense: expense => `<article>${expense.name}</article>`,
});
function loadFunction(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert(start >= 0, `${name} is present`);
  let end = source.indexOf('\nfunction ', start + 1);
  if (end < 0) end = source.length;
  vm.runInContext(source.slice(start, end), context);
}
for (const name of ['suiviDateForDay','suiviTomorrowDate','suiviLatestPaidDate','suiviExpenseDisplayDate','expenseDay','sortExpenses']) loadFunction(calculations, name);
for (const name of ['expenseGroupingKey','expenseListMarkup']) loadFunction(render, name);

const parts = {id:'parts', amount:100, settlementMode:'parts', owner:'Commun', dayJulien:22, dayCarla:26, paidJulien:false, paidCarla:false};
assert.equal(context.suiviExpenseDisplayDate(parts), '2026-12-22', 'unpaid split uses the earliest unpaid theoretical date');
parts.paidJulien = true;
assert.equal(context.suiviExpenseDisplayDate(parts), '2026-12-26', 'when one split is unpaid, paid split is excluded from selection');
parts.paidCarla = true;
parts.paidDates = {Julien:{[month]:'2026-12-30'}, Carla:{[month]:'2026-12-24'}};
assert.equal(context.suiviExpenseDisplayDate(parts), '2026-12-30', 'both paid splits use the latest actual paid date');

const multi = {id:'multi', amount:100, owner:'Julien', mode:'Multiple', day:22,
  payments:{[month]:[{amount:30,date:'2026-12-24',payer:'J'}]}};
assert.equal(context.suiviExpenseDisplayDate(multi), '2027-01-01', 'positive balance puts unpaid remainder no earlier than tomorrow, including rollover');
context.accountEvolutionBalancesAtToday = () => ({J: 0, C: 100});
assert.equal(context.suiviExpenseDisplayDate(multi), '2026-12-24', 'non-positive balance uses latest paid date');
multi.payments[month].push({amount:70,date:'2026-12-29',payer:'J'});
assert.equal(context.suiviExpenseDisplayDate(multi), '2026-12-29', 'fully paid multiple expense uses latest paid date');
assert.equal(context.suiviExpenseDisplayDate({id:'no-day',amount:10,owner:'Julien',mode:'Unique',paid:false}), '2027-01-01', 'missing theoretical date falls back to tomorrow');

context.accountEvolutionBalancesAtToday = () => ({J: 100, C: 100});
const rows = [
  {id:'late',name:'Jour 26',amount:10,day:26,owner:'Julien'},
  {id:'next',name:'Mois suivant',amount:20,day:1,owner:'Julien',mode:'Multiple',payments:{[month]:[{amount:5,date:'2026-12-24',payer:'J'}]}},
  {id:'middle',name:'Jour 22',amount:30,day:22,owner:'Julien'},
];
const sorted = context.sortExpenses(rows);
assert.deepEqual(Array.from(sorted, row => row.name), ['Jour 22','Jour 26','Mois suivant'], 'day sorting follows real dates across a month boundary');
const html = context.expenseListMarkup(sorted);
assert(html.indexOf('Le 22') < html.indexOf('Le 26') && html.indexOf('Le 26') < html.indexOf('Le 1'), 'group headers preserve chronological order despite day-of-month rollover');
assert.match(html, /Le 22<\/strong><b>30\.00/);
assert.match(html, /Le 26<\/strong><b>10\.00/);
assert.match(html, /Le 1<\/strong><b>20\.00/);

// Rendering must order date groups by ISO date itself, even if callers supply
// rows out of order; two dates with day number 1 are distinct groups.
const decFirst = {id:'dec-first',name:'Premier décembre',amount:2,day:1,owner:'Julien'};
const unordered = context.expenseListMarkup([rows[1], rows[0], rows[2], decFirst]);
const groupDates = ['day:2026-12-01','day:2026-12-22','day:2026-12-26','day:2027-01-01'];
assert.deepEqual(groupDates.slice().sort(), groupDates, 'expected chronology spans the selected month and its next-day rollover');
assert.deepEqual(Array.from([decFirst, rows[2], rows[0], rows[1]], expense => context.expenseGroupingKey(expense).key),
  ['day:2026-12-01','day:2026-12-22','day:2026-12-26','day:2027-01-01'],
  'day group identity includes year and month, not only day-of-month');
let cursor = -1;
for (const [index, label] of ['Le 1','Le 22','Le 26','Le 1'].entries()) {
  const next = unordered.indexOf(`<strong>${label}</strong>`, cursor + 1);
  assert(next > cursor, `day group ${label} is in strict date order`);
  cursor = next;
}
assert.equal((unordered.match(/<strong>Le 1<\/strong>/g)||[]).length, 2,
  'same day-of-month across December and January remains two separate date groups');
console.log('Suivi expense placement and chronological grouping regression tests passed');
