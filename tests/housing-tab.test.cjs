const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const constants = fs.readFileSync(path.join(root, 'js/core/constants.js'), 'utf8');
const render = fs.readFileSync(path.join(root, 'js/views/render.js'), 'utf8');
const ids = [...constants.matchAll(/\['(home|suivi|income|expenses|reimbursements|housing|settings)'/g)].map(match => match[1]);
assert.deepEqual(ids, ['home', 'suivi', 'income', 'expenses', 'reimbursements', 'housing', 'settings']);
assert.match(constants, /\['housing','⚿','Logement'\]/);
assert.match(render, /TABS\.map\(\(\[id,ico,name\]\)/);
assert.match(render, /tab==='housing'\?housingView\(\)/);
const elements = {
  nav: { innerHTML: '', querySelectorAll: () => [] },
  fab: { style: {} },
  view: { innerHTML: '' },
};
const context = {
  tab: 'housing',
  document: { getElementById: id => elements[id] },
  syncModeBanner: () => {},
  syncTestDateControl: () => {},
  bindView: () => {},
  data: { logement: { habite: 'julien', mode: 'prorata', julien: { depenses: [], recettes: [] }, carla: { depenses: [], recettes: [] } }, expenses: [], incomes: [] },
  monthKey: '2026-12',
  isHousingAdjustment: () => false,
  sameId: (a, b) => String(a) === String(b),
  activeIncomeInMonth: () => true,
  esc: value => String(value),
  monthName: () => 'décembre 2026',
  eur: value => `${Number(value).toFixed(2)} €`,
};
vm.createContext(context);
vm.runInContext(render, context);
const screen = context.housingView();
assert.match(screen, /Le <em>logement\.<\/em>/);
assert.match(screen, /Bien de Julien/);
assert.match(screen, /Bien de Carla/);
assert.match(screen, /data-housing-edit="julien"/);
assert.match(screen, /data-housing-edit="carla"/);
console.log('housing tab order, routing, and rendered screen tests passed');
