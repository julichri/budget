const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const calculations = fs.readFileSync(path.join(__dirname, '../js/core/expense-calculations.js'), 'utf8');
const render = fs.readFileSync(path.join(__dirname, '../js/views/render.js'), 'utf8');
const start = calculations.indexOf('function isHousingAdjustment(');
const end = calculations.indexOf('\nfunction accountOperationsForMonth', start);
assert(start >= 0 && end > start);
const month = '2026-12';
const data = {
  expenses: [
    {id:'paid-part',name:'Avance payée',amount:40,owner:'Commun',settlementMode:'avance',shareMode:'custom',shareJulien:50,payer:'J',mode:'Multiple',payments:{[month]:[{amount:20,payer:'J'}]},category:'Alimentation'},
    {id:'future',name:'À payer',amount:60,owner:'Commun',settlementMode:'avance',shareMode:'custom',shareJulien:50,payer:'J',mode:'Unique',paidMonths:{[month]:false},category:'Logement'},
    {id:'housing-legacy',name:'Dette Carla historique',amount:10,split:'COM',settlementMode:'avance',shareMode:'custom',shareJulien:50,payer:'J',mode:'Unique',paidMonths:{[month]:false},category:'Transport'},
  ],
  reimbursements:{[month]:[{id:'refund',amount:5,from:'C',to:'J'}]},
};
const context = vm.createContext({data,monthKey:month,ratio:()=>0.5,housingSplit:()=>({owed:3}),isPaid:()=>false,payerName:p=>p==='C'?'Carla':'Julien'});
vm.runInContext(calculations.slice(start,end), context);
const paid = context.settlement(month), full = context.settlement(month,true);
assert.equal(paid.net, 8, 'paid-only settlement retains paid advance and reimbursement, plus housing');
assert.equal(full.net, 53, 'full-month settlement includes paid, unpaid and one housing adjustment, less reimbursement');
assert.equal(full.details.filter(row=>row.housingAdjustment).length,1,'housing adjustment is counted once, outside expense sources');
assert.equal(full.details.filter(row=>row.upcoming).length,3,'unpaid legacy COM and modern split sources are upcoming');
assert.equal(context.settlement(month).net,8,'default settlement remains paid-only for Suivi');

const sourceStart = calculations.indexOf('function settlementSourceLines(');
const sourceEnd = calculations.indexOf('\nfunction accountOperationSignedAmount',sourceStart);
vm.runInContext(calculations.slice(sourceStart,sourceEnd), context);
const formatStart=render.indexOf('function formatDrillLines('),formatEnd=render.indexOf('\nfunction drillModal(',formatStart);
vm.runInContext(render.slice(formatStart,formatEnd),context);
const lines=context.formatDrillLines(context.settlementSourceLines(month,1,true),Math.abs(full.net),true);
assert.equal(lines.reduce((n,line)=>n+Math.round(line.retained*100),0),5300,'detail rows reconcile exactly to full-month card');
assert.equal(lines.find(line=>line.name==='Ajustement logement').retained,3,'housing adjustment appears as housing cost in detail');
assert.equal(lines.find(line=>line.name==='À payer').status,'À venir','unpaid source is labeled upcoming');
const home = render.slice(render.indexOf('function home(){'), render.indexOf('function pendingRows('));
assert.match(home, /homeRemainingTotals\(monthKey\)/, 'home uses monthly remaining cash-flow and full-total calculations');
assert.match(home, /homeMonthlyCards\(summary,totals\)/, 'home presents per-person monthly income, expense, and balance cards');
assert.match(home, /home-household-hero/, 'home begins with household balance hero');
assert.doesNotMatch(home, /Dette partenaire|Remboursement|personSegments\(/, 'home does not restore removed debt/reimbursement cards or person selector');
assert.match(render, /remainingIncome\[person\]\+=cents\(income\.amount\)/, 'remaining income excludes already-received sources');
assert(render.includes('debt=settlement(k)'), 'Suivi breakdown continues to use default paid-only settlement');
console.log('partner-debt-paid-upcoming tests passed');
