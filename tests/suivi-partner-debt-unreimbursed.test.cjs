const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const calculations = fs.readFileSync(path.join(__dirname, '../js/core/expense-calculations.js'), 'utf8');
const render = fs.readFileSync(path.join(__dirname, '../js/views/render.js'), 'utf8');
const month = '2026-12';
const groups = [{id:'essential', type:'ESS'}, {id:'leisure', type:'L'}, {id:'savings', type:'EP'}];
const expenses = [
  ...[100, 50, 10].map((amount, i) => ({id:`j-${i}`, name:`Avance Julien ${i}`, amount, owner:'Carla', payer:'J', paid:true, mode:'Unique', category:'Courses', type:'ESS', day:i+1})),
  {id:'c-0', name:'Avance Carla', amount:90, owner:'Julien', payer:'C', paid:true, mode:'Unique', category:'Loisir', type:'L'},
];
const data = {expenses, reimbursements:{[month]:[{id:'refund', amount:100, from:'C', to:'J'}]}};
const context = vm.createContext({data, monthKey:month, ratio:()=>0.5, housingSplit:()=>({owed:0}), SUIVI_BUDGET_GROUPS:groups,
  suiviCategoryGroup:e=>e.type || 'ESS', effectiveExpenseDay:()=>null, paidDateFor:()=>'', dateKey:value=>String(value||'').slice(0,10), paymentsFor:(expense,k)=>expense.payments?.[k]||[]});
const calcStart = calculations.indexOf('function isHousingAdjustment(');
const calcEnd = calculations.indexOf('\nfunction accountOperationsForMonth', calcStart);
vm.runInContext(calculations.slice(calcStart, calcEnd), context);
const renderStart = render.indexOf('function suiviPartnerDebtBreakdown(');
const renderEnd = render.indexOf('\nfunction suiviPartnerDebtByGroup', renderStart);
vm.runInContext(render.slice(renderStart, renderEnd), context);
const result = context.suiviPartnerDebtBreakdown(month);
assert.equal(context.settlement(month).net, -30, 'settlement totals remain unchanged and net both directions');
assert.equal(result.creditors.J.gross, 160);
assert.equal(result.creditors.J.reimbursed, 100);
assert.equal(result.creditors.J.outstanding, 60, 'Julien yellow shows only what Carla still owes him');
assert.equal(result.creditors.C.gross, 90);
assert.equal(result.creditors.C.reimbursed, 0);
assert.equal(result.creditors.C.outstanding, 90, 'Carla yellow shows only what Julien still owes her');
assert.deepEqual(JSON.parse(JSON.stringify(result.rows.filter(row=>row.kind==='debt').map(row=>[row.creditor,row.amount]))), [['J',60],['C',90]]);
assert.deepEqual(JSON.parse(JSON.stringify(result.rows.filter(row=>row.kind==='reimbursed').map(row=>row.amount))), [100]);
assert.equal(result.rows.some(row=>expenses.some(expense=>expense.name===row.name)), false, 'yellow/pink debt breakdown has no per-expense detail lines');
const julienDetails=result.detailRows.filter(row=>row.creditor==='J');
assert.equal(julienDetails.length,3, 'detail data exposes each advanced expense');
assert.deepEqual(JSON.parse(JSON.stringify(julienDetails.map(row=>[row.name,row.fullAmount,row.partnerShare,row.reimbursed,row.remaining]))), [
  ['Avance Julien 0',100,100,100,0],
  ['Avance Julien 1',50,50,0,50],
  ['Avance Julien 2',10,10,0,10],
]);
assert.deepEqual(JSON.parse(JSON.stringify(julienDetails.map(row=>row.date))), ['2026-12-01','2026-12-02','2026-12-03']);
assert.equal(julienDetails.reduce((sum,row)=>sum+row.remaining,0),result.creditors.J.outstanding,'per-expense remaining detail reconciles to yellow total');
console.log('suivi-partner-debt-unreimbursed tests passed');
