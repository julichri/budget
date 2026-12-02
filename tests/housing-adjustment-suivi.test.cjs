const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const render = fs.readFileSync(path.join(__dirname, '../js/views/render.js'), 'utf8');

const breakdownStart = render.indexOf('function suiviPartnerDebtBreakdown(');
const breakdownEnd = render.indexOf('\nfunction suiviHousingAdjustmentRow', breakdownStart);
assert(breakdownStart >= 0 && breakdownEnd > breakdownStart, 'partner debt helper exists');
const housingStart = breakdownEnd + 1;
const housingEnd = render.indexOf('\nfunction suiviPartnerDebtByGroup', housingStart);
assert(housingEnd > housingStart, 'housing adjustment display helper exists');
const groups = [{id:'essential', type:'ESS'}, {id:'leisure', type:'L'}, {id:'savings', type:'EP'}];
let settlementResult;
let owed = 80;
const context = vm.createContext({
  SUIVI_BUDGET_GROUPS: groups,
  data: {expenses:[{id:'advance', name:'Avance partenaire', amount:50, category:'Alimentation', type:'ESS'}]},
  settlement: () => settlementResult,
  monthKey: '2026-12',
  suiviCategoryGroup: e => e.type || 'ESS',
  effectiveExpenseDay: () => null,
  housingSplit: () => ({owed}),
  suiviPersonFilter: 'Tout',
});
vm.runInContext(render.slice(breakdownStart, breakdownEnd), context);
vm.runInContext(render.slice(housingStart, housingEnd), context);
settlementResult = {net:130, details:[
  {id:'advance', name:'Avance partenaire', category:'Alimentation', amount:50, payer:'J'},
  {name:'Ajustement frais logement', category:'Logement', amount:80, housingAdjustment:true},
]};
let debt = context.suiviPartnerDebtBreakdown('2026-12');
assert.equal(debt.net, 50, 'housing adjustment is excluded from partner debt net');
assert.equal(debt.byGroup.J.essential, 50, 'yellow debt contains partner advance only');
assert.equal(debt.rows.reduce((sum,row)=>sum+row.amount,0), 50);
assert.deepEqual(JSON.parse(JSON.stringify(context.suiviHousingAdjustmentRow('2026-12','C'))), {
  name:'Ajustement frais logement', category:'Logement', amount:80, date:'2026-12-15',
  party:'À payer par Carla à Julien · Frais de logement', kind:'housing-adjustment', housingAdjustment:true, paid:false,
});
assert.equal(context.suiviHousingAdjustmentRow('2026-12','J'), null, 'creditor does not see debtor line');
context.suiviPersonFilter='J';
assert.equal(context.suiviHousingAdjustmentRow('2026-12'), null, 'configured creditor filter does not show housing item');
context.suiviPersonFilter='C';
assert.equal(context.suiviHousingAdjustmentRow('2026-12').amount, 80, 'configured debtor filter does show housing item');

owed = -35;
settlementResult = {net:-35, details:[{name:'Ajustement frais logement', category:'Logement', amount:-35, housingAdjustment:true}]};
debt = context.suiviPartnerDebtBreakdown('2026-12');
assert.equal(debt.net, 0, 'housing-only settlement produces no partner debt');
assert.equal(debt.rows.length, 0, 'housing-only settlement produces no yellow debt rows');
assert.equal(context.suiviHousingAdjustmentRow('2026-12','J').amount, 35, 'negative adjustment identifies Julien as debtor');
assert.equal(context.suiviHousingAdjustmentRow('2026-12','C'), null);
assert(render.includes("housingAdjustment&&groups.some(item=>item.type==='ESS')"), 'housing adjustment is included in housing/essential details');
assert(render.includes("row.kind==='debt'?'is-debt'"), 'housing rows do not take partner-debt styling');
const calculations = fs.readFileSync(path.join(__dirname, '../js/core/expense-calculations.js'), 'utf8');
assert(calculations.includes("details.filter(d=>!d.housingAdjustment&&!d.reimbursement)"), 'source lines distinguish advances, reimbursements, and housing adjustment');
assert(calculations.includes("name:'Ajustement logement'"), 'housing adjustment is represented in the signed settlement breakdown');
console.log('housing-adjustment-suivi tests passed');
