const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const render = fs.readFileSync(path.join(__dirname, '../js/views/render.js'), 'utf8');
const groups = [
  {id:'essential', label:'Essentiels', type:'ESS'},
  {id:'leisure', label:'Loisirs', type:'L'},
  {id:'savings', label:'Épargne', type:'EP'},
];
const extract = (name, nextName) => {
  const start = render.indexOf(`function ${name}(`);
  const end = render.indexOf(`\nfunction ${nextName}(`, start);
  assert(start >= 0 && end > start, `${name} exists`);
  return render.slice(start, end);
};
const context = vm.createContext({
  SUIVI_BUDGET_GROUPS: groups,
  data: {expenses: []},
  monthKey: '2026-12',
  dateInputToday: () => '2026-12-14',
  monthName: () => 'Décembre 2026',
  suiviPersonFilter: 'Tout',
  expenseItemsForMonth: () => [],
  housingSplit: () => ({owed: 0}),
  shares: () => [0, 0],
  isParts: () => false,
  expenseItemsForMonth: () => [],
  suiviCategoryGroup: expense => expense.type || 'ESS',
  dateInputToday: () => '2026-12-14',
  suiviSum: rows => Math.round(rows.reduce((sum,row)=>sum+row.amount,0)*100)/100,
  suiviPaidEntries: () => [],
  suiviCategoryGroup: expense => expense.type || 'ESS',
  isParts: () => false,
  shares: () => [0, 0],
  effectiveExpenseDay: () => null,
  suiviPaidEntries: () => [],
  suiviUnpaidMultipleDate: () => '',
  paidDateFor: () => '',
  suiviDebtDetailMarkup: row => Array.isArray(row) ? row.map(context.suiviDebtDetailMarkup).join('') : `<article>${row.name}</article>`,
  suiviScrollToToday: () => {},
  suiviSortByTitle: rows => [...rows].sort((a,b) => String(a.name || '').localeCompare(String(b.name || ''))),
  suiviSortByDate: rows => rows,
  suiviDateLabel: date => date,
  eur: value => `${Number(value || 0).toFixed(2).replace('.', ',')} €`,
  esc: value => String(value ?? ''),
  modal: (_title, body) => { context.lastBody = body; return {querySelector: () => null, querySelectorAll: () => []}; },
});
const detailStart = render.indexOf('function suiviMonthDate(');
const detailEnd = render.indexOf('\nfunction suiviPartnerDebtSourceModal(', detailStart);
const rowsStart = render.indexOf('function suiviDetailRows(');
const rowsEnd = render.indexOf('\nfunction suiviIncomeLines(', rowsStart);
assert(detailStart >= 0 && detailEnd > detailStart && rowsStart >= 0 && rowsEnd > rowsStart, 'Suivi detail helpers exist');
const plannedStart = render.indexOf('function suiviPlannedTotal(');
const plannedEnd = render.indexOf('\nfunction suiviSum(', plannedStart);
vm.runInContext(render.slice(plannedStart, plannedEnd) + '\n' + render.slice(detailStart, detailEnd) + '\n' + render.slice(rowsStart, rowsEnd), context);

function scenario(amount, debtor, reimbursed = 0) {
  const creditor = debtor === 'C' ? 'J' : 'C';
  const outstanding = amount - reimbursed;
  context.housingSplit = () => ({owed: debtor === 'C' ? amount/100 : -amount/100});
  context.suiviPersonFilter = debtor;
  context.suiviPartnerDebtBreakdown = () => ({
    byGroup: {J:{essential:outstanding/100,leisure:0,savings:0}, C:{essential:0,leisure:0,savings:0}},
    reimbursedByGroup: {J:{essential:reimbursed/100,leisure:0,savings:0}, C:{essential:0,leisure:0,savings:0}},
    detailRows: [{groupId:'essential', creditor, debtor, date:'2026-12-15', name:'Ajustement frais logement',
      fullAmount:amount/100, partnerShare:amount/100, reimbursed:reimbursed/100, remaining:outstanding/100,
      housingAdjustment:true, itemId:'housing-adjustment:2026-12'}],
  });
  context.suiviDetailRows = context.suiviDetailRows;
  return {debtor, creditor, outstanding};
}

for (const debtor of ['J', 'C']) {
  const {creditor, outstanding} = scenario(36094, debtor);
  const leisure = context.suiviDetailRows([groups[1]], debtor);
  assert.equal(leisure.length, 0, `${debtor}: Loisirs rows exclude the housing adjustment`);
  context.suiviDetailModal('leisure');
  assert.match(context.lastBody, /Payé à date <strong>0,00 \u00a0?€<\/strong>/);
  assert.match(context.lastBody, /Total prévu <strong>0,00 \u00a0?€<\/strong>/);
  assert.match(context.lastBody, /Reste à payer <strong>0,00 \u00a0?€<\/strong>/);
  assert.match(context.lastBody, /Dette partenaire <strong>0,00 \u00a0?€<\/strong>/);
  assert.doesNotMatch(context.lastBody, /Ajustement frais logement/);

  const essential = context.suiviDetailRows([groups[0]], debtor);
  assert.equal(essential.length, 1, `${debtor}: Essentiels includes the outstanding housing adjustment`);
  assert.equal(essential[0].name, 'Ajustement frais logement');
  assert.equal(essential[0].category, 'Essentiels');
  context.suiviDetailModal('essential');
  assert.match(context.lastBody, /Total prévu <strong>360,94 \u00a0?€<\/strong>/);
  assert.match(context.lastBody, /Reste à payer <strong>360,94 \u00a0?€<\/strong>/);
  assert.match(context.lastBody, /Ajustement frais logement/);
  context.suiviPersonFilter = creditor;
  context.suiviDetailModal('leisure');
  assert.match(context.lastBody, /Dette partenaire <strong>0,00 \u00a0?€<\/strong>/,
    `${creditor}: housing debt must not pollute Loisirs debt totals`);
  context.suiviDetailModal('essential');
  assert.match(context.lastBody, /Dette partenaire <strong>360,94 \u00a0?€<\/strong>/,
    `${creditor}: housing debt remains categorized under Essentiels`);
}

// Reimbursed housing adjustments remain a paid Essentiels line, never a Loisirs line.
scenario(36094, 'C', 36094);
context.suiviDetailRows = context.suiviDetailRows;
assert.equal(context.suiviDetailRows([groups[1]], 'C').length, 0);
assert.equal(context.suiviDetailRows([groups[0]], 'C').reduce((sum,row)=>sum+(row.paid?row.amount:0),0), 360.94);
console.log('suivi-housing-adjustment-category tests passed');
