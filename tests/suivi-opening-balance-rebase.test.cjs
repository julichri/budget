'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../js/views/suivi-monthly-curve.js'), 'utf8');
const start = source.indexOf('function suiviOpeningBalanceFromAnchor(');
const end = source.indexOf('\nfunction suiviCurveEnteredBalanceDays', start);
assert(start >= 0 && end > start, 'today-balance rebasing helper exists');
const context = vm.createContext({});
vm.runInContext(source.slice(start, end), context);
const balance = context.suiviOpeningBalanceFromAnchor;
const anchor = {date:'2026-12-10', value:1000};
const incomes = [
  {person:'J', amount:200, date:'2026-12-10', received:true}, // Balance-date flow already reflected in anchor.
  {person:'J', amount:1500, date:'2026-12-11', received:true},
  {person:'C', amount:900, date:'2026-12-12', received:true},
  {person:'J', amount:300, date:'2026-12-15', received:false}, // Forecast is not counted.
  {person:'J', amount:100, date:'2026-12-16', received:true}, // Future is not counted.
];
const expenses = [
  {person:'J', amount:100, date:'2026-12-11', paid:true},
  {person:'J', amount:70, date:'2026-12-10', paid:true}, // Balance-date flow excluded.
  {person:'C', amount:80, date:'2026-12-12', paid:false},
  {person:'C', amount:300, date:'2026-12-13', paid:true},
];
assert.equal(balance('J', anchor, '2026-12-14', incomes, expenses), 2400,
  'Julien balance replays only his received income and paid expenses strictly after the anchor date');
assert.equal(balance('C', anchor, '2026-12-14', incomes, expenses), 1600,
  'Carla balance replays only her received income and paid expenses strictly after the anchor date');
assert.equal(balance('J', {date:'2026-12-14',value:55}, '2026-12-14', incomes, expenses), 55,
  'same-day anchor is not double-counted');
