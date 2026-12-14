'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../js/views/suivi-monthly-curve.js'), 'utf8');
const start = source.indexOf('function suiviCurveEnteredBalanceDays(');
const end = source.indexOf('\n// Maps an SVG x-coordinate', start);
assert(start >= 0 && end > start, 'daily curve helpers are present');
const context = vm.createContext({
  data: { realBalances: { '2026-12-14': { J: 641.02, C: 2428.15 } } },
  dateInputToday: () => '2026-12-14',
});
vm.runInContext(source.slice(start, end), context);

const incomes = [
  { person: 'J', amount: 2953.92, date: '2026-12-12', received: true, name: 'Salaire Julien' },
  { person: 'C', amount: 4163.65, date: '2026-12-12', received: true, name: 'Salaire Carla' },
  { person: 'J', amount: 0.00, date: '2026-12-14', received: true, name: 'Revenu nul' },
];
const expenses = [
  { person: 'J', amount: 129.90, date: '2026-12-03', paid: true, name: 'Courses' },
  { person: 'J', amount: 875.00, date: '2026-12-12', paid: true, name: 'Loyer' },
  { person: 'J', amount: 46.70, date: '2026-12-14', paid: true, name: 'Transport' },
  { person: 'C', amount: 998.00, date: '2026-12-05', paid: true, name: 'Facture' },
  { person: 'C', amount: 72.45, date: '2026-12-12', paid: true, name: 'Courses' },
  { person: 'C', amount: 310.25, date: '2026-12-14', paid: true, name: 'Dépense' },
  { person: 'J', amount: 500.00, date: '2026-12-20', paid: false, name: 'Prévision' },
  { person: 'C', amount: 200.00, date: '2026-12-18', paid: false, name: 'Remboursement prévu' },
  { person: 'C', amount: 0.00, date: '2026-12-23', paid: false, name: 'Prévision nulle' },
];
const model = context.buildSuiviDailyCurve('2026-12', incomes, expenses, { J: 0, C: 0 }, new Date(2026, 11, 14));
const anchor = model.points.find(point => point.day === 14);
assert.equal(anchor.julien, 641.02, 'Julien curve equals the entered balance on the anchor date');
assert.equal(anchor.carla, 2428.15, 'Carla curve equals the entered balance on the anchor date');
for (const person of ['julien', 'carla']) {
  for (const point of model.points) assert(Math.abs(point[person]) < 50000, `${person} day ${point.day} remains within a realistic range`);
}
for (const point of model.points) {
  assert(Math.abs(point.total) < 50000, `total day ${point.day} remains within a realistic range`);
  assert.equal(point.total, Math.round((point.julien + point.carla) * 100) / 100, `total matches partners on day ${point.day}`);
}
assert.equal(model.points.find(point => point.day === 13).julien, 687.72, 'pre-anchor balance reverses Dec 14 operations at EUR scale');
assert.equal(model.points.find(point => point.day === 13).carla, 2738.40, 'Carla pre-anchor balance reverses Dec 14 operations at EUR scale');
assert.equal(model.points.find(point => point.day === 18).julien, 641.02, 'Julien remains anchored until a later operation occurs');
assert.equal(model.points.find(point => point.day === 20).julien, 141.02, 'Julien balance moves forward from the anchor by later operations');
assert.equal(model.points.find(point => point.day === 17).carla, 2428.15, 'Carla remains anchored until a later operation occurs');
assert.equal(model.points.find(point => point.day === 18).carla, 2228.15, 'Carla balance moves forward from the anchor by planned operations');
console.log('suivi daily curve real-balance regression tests passed');
