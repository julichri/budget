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
const expenses = [
  {id:'advance-carla',name:'Avances Julien pour Carla',amount:749.85,owner:'Carla',payer:'J',paidMonths:{[month]:true},mode:'Unique',category:'Enfants'},
  {id:'edf',name:'EDF électricité',amount:190.86,split:'COM',settlementMode:'avance',shareMode:'custom',shareJulien:56.60,payer:'J',paidMonths:{[month]:true},mode:'Unique',category:'Logement'},
  {id:'carla-paid',name:'Dépense Julien payée par Carla',amount:120,split:'J',payer:'C',paidMonths:{[month]:true},mode:'Unique',category:'Logement'},
];
const data = {expenses, reimbursements:{[month]:[{id:'repayment',amount:150,from:'C',to:'J'}]}};
const context = vm.createContext({data,monthKey:month,ratio:()=>0.5,housingSplit:()=>({owed:-49.09})});
vm.runInContext(calculations.slice(start,end), context);
const settlement = context.settlement(month);
const sourceFn = render.slice(render.indexOf('function formatDrillLines('), render.indexOf('\nfunction drillModal(', render.indexOf('function formatDrillLines(')));
const sourceContext=vm.createContext({data,monthKey:month,settlement:()=>settlement,shares:context.shares,isPaid:()=>true,payerName:p=>p==='C'?'Carla':'Julien'});
vm.runInContext(calculations.slice(calculations.indexOf('function settlementSourceLines('), calculations.indexOf('\nfunction accountOperationSignedAmount')), sourceContext);
vm.runInContext(sourceFn,sourceContext);
assert.equal(context.paidPartnerDebtCents(expenses[1],month,190.86,'J'),8283,'EDF includes Carla’s share (82.83 €)');
assert.equal(settlement.details.find(x=>x.id==='carla-paid').amount,-120,'Carla-paid Julien expense offsets debt');
assert.equal(settlement.net,513.59,'full settlement matches target scenario');
const signedLines=sourceContext.settlementSourceLines(month,1);
assert.equal(signedLines.find(x=>x.name==='Remboursements').retained,-150);
assert.equal(signedLines.find(x=>x.name==='Ajustement logement').retained,-49.09);
const lines=sourceContext.formatDrillLines(signedLines,Math.abs(settlement.net),true);
assert.equal(lines.reduce((sum,line)=>sum+Math.round(line.retained*100),0),51359,'detail sums exactly to the card total');
assert.deepEqual(JSON.parse(JSON.stringify(lines.map(line=>[line.name,line.retained]))),[
 ['Avances Julien pour Carla',749.85],['EDF électricité',82.83],['Dépense Julien payée par Carla',-120],['Remboursements',-150],['Ajustement logement',-49.09]
]);
console.log('partner-debt-reconciliation tests passed: 749.85 + 82.83 - 120.00 - 150.00 - 49.09 = 513.59 EUR');
