const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../js/core/expense-calculations.js'), 'utf8');
const start = source.indexOf('function valIncome(');
const end = source.length;
const month = '2026-12';
const expenses = [
  {id:'a',name:'Courses',amount:100,owner:'Carla',payer:'J',paidMonths:{[month]:true},mode:'Unique'},
  {id:'b',name:'Facture',amount:50,owner:'Carla',payer:'J',paidMonths:{[month]:true},mode:'Unique'},
];
const data = {expenses,reimbursements:{[month]:[{id:'legacy',amount:20,from:'C',to:'J'}]}};
const context = vm.createContext({data,monthKey:month,ratio:()=>0.5,newId:()=> 'generated-id',
  isPaid:()=>true, dateInputToday:()=>`${month}-14`, housingSplit:()=>({owed:0})});
vm.runInContext(source.slice(start,end),context);
const dues = context.reimbursementDueItems('C',month);
assert.deepEqual(JSON.parse(JSON.stringify(dues.map(x=>[x.name,x.amount]))),[['Courses',80],['Facture',50]]);
// Un remboursement itemisé enregistré retire uniquement l’élément sélectionné.
data.reimbursements[month].push({id:'new',amount:30,from:'C',itemIds:[dues[0].id]});
const remaining=context.reimbursementDueItems('C',month);
assert.deepEqual(JSON.parse(JSON.stringify(remaining.map(x=>[x.name,x.amount]))),[['Facture',30]]);
// Un remboursement marqué annulé ne bloque plus ses éléments.
data.reimbursements[month][1].reimbursedMonths={[month]:false};
assert.equal(context.reimbursementDueItems('C',month).length,2);
console.log('reimbursement item-selection tests passed');
