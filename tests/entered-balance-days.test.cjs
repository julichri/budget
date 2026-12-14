'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../js/views/suivi-monthly-curve.js'), 'utf8');
const start = source.indexOf('function suiviCurveEnteredBalanceDays(');
const end = source.indexOf('\nfunction suiviDailyCurveDay(', start);
assert(start >= 0 && end > start, 'entered-balance day helper is present');
const context = vm.createContext({});
vm.runInContext(source.slice(start, end) + '\nthis.helper = suiviCurveEnteredBalanceDays;', context);
const balances = {
  '2026-12-02': {J: 100},
  '2026-12-05': {C: -25.5},
  '2026-12-08': {J: 0, C: 12},
  '2026-12-10': {J: null, C: ''},
  '2026-12-31': {C: '48.25'},
  '2027-01-01': {J: 9},
  '2026-12-32': {J: 7},
};
assert.deepEqual(JSON.parse(JSON.stringify(context.helper(balances, '2026-12'))), [
  {date:'2026-12-02', day:2, people:['J']},
  {date:'2026-12-05', day:5, people:['C']},
  {date:'2026-12-08', day:8, people:['J','C']},
  {date:'2026-12-31', day:31, people:['C']},
], 'returns sorted visible-month dates with a person for each valid entered balance');
assert.deepEqual(JSON.parse(JSON.stringify(context.helper({}, '2026-12'))), []);
console.log('entered balance days tests passed');
