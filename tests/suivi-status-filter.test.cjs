const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const render = fs.readFileSync(path.join(__dirname, '../js/views/render.js'), 'utf8');
const start = render.indexOf('function suiviDetailModal(');
const end = render.indexOf('\nfunction suiviDetailRows(', start);
assert(start >= 0 && end > start, 'Suivi detail modal helper is present');
const modal = render.slice(start, end);
for (const [key, label] of [['paid', 'Payé'], ['unpaid', 'Non payé'], ['all', 'Tout']]) {
  assert(modal.includes(`['${key}','${label}']`), `${label} filter is rendered`);
}
assert(modal.includes("key==='all'?'selected all':''"), 'Tout is selected by default');
for (const status of ['all', 'paid', 'unpaid']) {
  assert(modal.includes(`item.classList.toggle('${status}',active&&status==='${status}')`), `${status} active class follows selection`);
}
assert(modal.includes('item.setAttribute(\'aria-pressed\',String(active))'), 'aria-pressed continues to track the selected filter');
assert(modal.includes('data-suivi-status="${row.paid?\'paid\':\'unpaid\'}"'), 'Rows carry paid/unpaid status');
assert(modal.includes("row.hidden=status!=='all'&&row.dataset.suiviStatus!==status"), 'Filter toggles only row visibility');
assert(modal.includes('suivi-detail-total'), 'Totals remain independently rendered outside the filtered list');
assert(modal.includes('const sortedRows=suiviSortByTitle(rows)'), 'Suivi expense lines are sorted alphabetically');
assert(modal.includes('combined=suiviSortByTitle([...sortedRows,...debtRows.map'), 'normal and orange lines use one alphabetical list');
assert(modal.includes("root.querySelectorAll('[data-suivi-status]')"), 'status filters hide/show rows without changing sort order');
const suiviCss = fs.readFileSync(path.join(__dirname, '../css/overrides/08-suivi.css'), 'utf8');
for (const [status, color] of [['paid', '#193c2a'], ['unpaid', '#45251f'], ['all', '#38bdf8']]) {
  assert(suiviCss.includes(`.person-segment.selected.${status}`), `${status} active filter has a dedicated visual style`);
  assert(suiviCss.includes(color), `${status} active filter color is present`);
}
console.log('suivi-status-filter tests passed');

const modals = fs.readFileSync(path.join(__dirname, '../js/views/modals.js'), 'utf8');
const dayStart = modals.indexOf('function expenseIndicativeDay(');
const dayEnd = modals.indexOf('\nfunction finishModal', dayStart);
assert(dayStart >= 0 && dayEnd > dayStart, 'indicative day helper is present');
const dayContext = {};
require('node:vm').runInNewContext(modals.slice(dayStart, dayEnd), dayContext);
assert.equal(dayContext.expenseIndicativeDay({mode:'Multiple',day:30},'2026-04'), 30, 'Multiple day clips at month end');
assert.equal(dayContext.expenseIndicativeDay({mode:'Multiple',day:10},'2026-04'), 11, 'Multiple day increments by one');
assert.equal(dayContext.expenseIndicativeDay({mode:'Unique',day:8},'2026-04'), 8, 'communal day remains unchanged');
