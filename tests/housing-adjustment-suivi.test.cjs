const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const render = fs.readFileSync(path.join(__dirname, '../js/views/render.js'), 'utf8');

const breakdownStart = render.indexOf('function suiviPartnerDebtBreakdown(');
const breakdownEnd = render.indexOf('\nfunction suiviPartnerDebtByGroup', breakdownStart);
assert(breakdownStart >= 0 && breakdownEnd > breakdownStart, 'partner debt helper exists');
assert(breakdownEnd > breakdownStart, 'partner debt breakdown includes housing source');
const groups = [{id:'essential', type:'ESS'}, {id:'leisure', type:'L'}, {id:'savings', type:'EP'}];
let settlementResult;
let owed = 80;
const context = vm.createContext({
  SUIVI_BUDGET_GROUPS: groups,
  data: {expenses:[{id:'advance', name:'Avance partenaire', amount:50, category:'Alimentation', type:'ESS', payer:'J', paid:true}]},
  settlement: () => settlementResult,
  monthKey: '2026-12',
  suiviCategoryGroup: e => e.type || 'ESS',
  effectiveExpenseDay: () => null,
  housingSplit: () => ({owed}),
  suiviPersonFilter: 'Tout',
  expenseItemsForMonth: () => context.data.expenses,
  paidPartnerDebtCents: (_expense, _month, amount) => Math.round(amount * 100),
  isParts: () => false,
  isHousingAdjustment: () => false,
  paidEntries: () => [{amount:50, payer:'J'}],
  isPaid: () => true,
  paymentsFor: () => [],
  esc: value => String(value || ''),
  eur: value => `${Number(value || 0).toFixed(2).replace('.', ',')} €`,
  suiviDateLabel: value => String(value || ''),
});
vm.runInContext(render.slice(breakdownStart, breakdownEnd), context);
const modals = fs.readFileSync(path.join(__dirname, '../js/views/modals.js'), 'utf8');
const cancelStart = modals.indexOf('function cancelReimbursement(');
const cancelEnd = modals.indexOf('\n\nfunction incomeModal', cancelStart);
assert(cancelStart >= 0 && cancelEnd > cancelStart, 'normal reimbursement cancellation helper exists');
context.rollbackHousingAdjustmentReimbursement = () => {};
vm.runInContext(modals.slice(cancelStart, cancelEnd), context);
settlementResult = {net:130, details:[
  {id:'advance', name:'Avance partenaire', category:'Alimentation', amount:50, payer:'J'},
  {name:'Ajustement frais logement', category:'Logement', amount:80, housingAdjustment:true},
]};
let debt = context.suiviPartnerDebtBreakdown('2026-12');
assert.equal(debt.net, 130, 'housing adjustment remains part of partner debt net');
assert.equal(debt.byGroup.J.essential, 130, 'orange debt contains partner advance and housing adjustment');
assert.equal(debt.rows.filter(row=>row.kind==='debt').reduce((sum,row)=>sum+row.amount,0), 130);
const housingDebt = debt.detailRows.find(row=>row.housingAdjustment);
assert.equal(housingDebt.remaining, 80, 'housing adjustment is an outstanding partner-debt source');
assert.equal(housingDebt.creditor, 'J', 'positive housing adjustment is owed to Julien');
assert.equal(housingDebt.debtor, 'C', 'Carla is the housing adjustment debtor');
assert.equal(housingDebt.itemId, 'housing-adjustment:2026-12');
assert.equal(debt.detailRows.filter(row=>row.housingAdjustment).length, 1, 'housing adjustment appears once in debt sources');
const detailStart = render.indexOf('function suiviVisibleDebtRows(');
const detailEnd = render.indexOf('\nfunction suiviPartnerDebtSourceModal', detailStart);
assert(detailStart >= 0 && detailEnd > detailStart, 'Suivi debt detail rendering helpers exist');
vm.runInContext(render.slice(detailStart, detailEnd), context);
const creditorRows = context.suiviVisibleDebtRows(debt, 'J', new Set(['essential']));
const debtorRows = context.suiviVisibleDebtRows(debt, 'C', new Set(['essential']));
assert.equal(creditorRows.filter(row => row.remaining > 0).reduce((sum,row) => sum + row.remaining,0), 130, 'Julien sees all debt sources, including the housing amount he advanced');
assert.equal(creditorRows.find(row => row.housingAdjustment).remaining, 80, 'the housing adjustment amount is displayed as its own debt row');
assert.equal(debtorRows.length, 0, 'Carla never sees orange rows for the debt owed by her');
assert.match(context.suiviDebtDetailMarkup(creditorRows), /is-debt/);
assert.match(context.suiviDebtDetailMarkup(creditorRows), /Dette partenaire \(non remboursée\)/);

assert.match(render.slice(render.indexOf('function suiviDetailModal('),render.indexOf('function suiviPartnerDebtSourceModal(')), /Dette partenaire/);
assert(render.slice(render.indexOf('function suiviDetailModal('),render.indexOf('function suiviPartnerDebtSourceModal(')).includes('row.kind===\'debt\'?suiviDebtDetailMarkup(row,index)'), 'Suivi detail renders sorted outstanding sources for the creditor');
assert.doesNotMatch(render.slice(render.indexOf('function suiviDetailModal('),render.indexOf('function suiviPartnerDebtSourceModal(')), /suiviHousingAdjustmentRow/);

context.data.expenses = [];
owed = -35;
settlementResult = {net:-35, details:[{name:'Ajustement frais logement', category:'Logement', amount:-35, housingAdjustment:true}]};
debt = context.suiviPartnerDebtBreakdown('2026-12');
assert.equal(debt.net, -35, 'negative housing-only settlement is partner debt');
assert.equal(debt.creditors.C.outstanding, 35, 'Julien owes Carla for a negative adjustment');
assert.equal(debt.rows.filter(row=>row.kind==='debt').reduce((sum,row)=>sum+row.amount,0), 35);
assert.equal(debt.detailRows.filter(row=>row.housingAdjustment).length, 1);
assert.match(render.slice(render.indexOf('function suiviDetailModal('),render.indexOf('function suiviPartnerDebtSourceModal(')), /combined.map\(\(row,index\)=>row.kind===['"]debt['"]\?suiviDebtDetailMarkup\(row,index\)/, 'Suivi detail renders the orange outstanding debt rows');
const calculations = fs.readFileSync(path.join(__dirname, '../js/core/expense-calculations.js'), 'utf8');
assert(calculations.includes("details.filter(d=>!d.housingAdjustment&&!d.reimbursement)"), 'source lines distinguish advances, reimbursements, and housing adjustment');
assert(calculations.includes("name:'Ajustement logement'"), 'housing adjustment is represented in the signed settlement breakdown');
// Exact item linkage marks the source paid; removing that reimbursement restores the orange debt.
const housingItemId = 'housing-adjustment:2026-12';
context.data = {expenses:[], reimbursements:{'2026-12':[]}};
context.housingSplit = () => ({owed:80});
context.settlement = () => {
  const refunds = context.data.reimbursements['2026-12'];
  const details = [{name:'Ajustement frais logement',category:'Logement',amount:80,housingAdjustment:true}, ...refunds.map(refund=>({name:'Remboursement',from:refund.from,to:refund.to,amount:refund.from==='C'?-refund.amount:refund.amount,reimbursement:true}))];
  return {net:details.reduce((sum,item)=>sum+item.amount,0),details};
};
let before = context.suiviPartnerDebtBreakdown('2026-12');
assert.equal(before.creditors.J.outstanding,80);
context.data.reimbursements['2026-12'].push({id:'housing-refund',amount:80,from:'C',to:'J',itemIds:[housingItemId]});
let after = context.suiviPartnerDebtBreakdown('2026-12');
assert.equal(after.creditors.J.outstanding,0, 'recorded housing reimbursement removes orange outstanding line');
assert.equal(after.detailRows.find(row=>row.housingAdjustment).reimbursed,80, 'housing repayment is counted as reimbursed/paid');
assert.equal(after.rows.find(row=>row.kind==='reimbursed').amount,80);
assert.equal(context.suiviVisibleDebtRows(after,'J',new Set(['essential'])).length,0, 'reimbursed housing source no longer renders orange');
assert.equal(context.data.reimbursements['2026-12'][0].itemIds[0],housingItemId, 'reimbursement retains the exact housing source link');
assert.equal(context.cancelReimbursement('housing-refund', '2026-12'), true, 'housing adjustment can be cancelled with the normal reimbursement action');
let cancelled = context.suiviPartnerDebtBreakdown('2026-12');
assert.equal(cancelled.creditors.J.outstanding,80, 'cancelling the reimbursement restores housing debt');
assert.equal(cancelled.detailRows.find(row=>row.housingAdjustment).reimbursed,0);
assert.equal(context.suiviVisibleDebtRows(cancelled,'J',new Set(['essential'])).length,1, 'cancellation restores the orange row for the creditor');
assert(render.includes("data-cancel-reimbursement"), 'housing reimbursement can use the existing cancel action');
console.log('housing-adjustment-suivi tests passed');
