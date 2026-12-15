const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const render = fs.readFileSync(path.join(__dirname, '../js/views/render.js'), 'utf8');
const start = render.indexOf('function homeRemainingTotals(');
const end = render.indexOf('\nfunction homeMonthlyCards(', start);
assert(start >= 0 && end > start, 'home remaining calculation helper exists');
const month = '2026-12';
const context = vm.createContext({
  data: { incomes: [
    {person:'J',amount:3000,receivedMonths:{[month]:true}},
    {person:'J',amount:500},
    {person:'C',amount:2000},
    {person:'C',amount:250,receivedMonths:{[month]:true}},
  ], expenses: [
    {id:'shared',amount:100,owner:'Commun',shareMode:'custom',shareJulien:60,settlementMode:'avance',mode:'Unique',paid:true,payer:'J'},
    {id:'parts',amount:80,owner:'Commun',shareMode:'custom',shareJulien:50,settlementMode:'parts',paidJulien:true,paidCarla:false},
    {id:'multiple',amount:100,owner:'Julien',mode:'Multiple',payments:{[month]:[{amount:40,payer:'J'}]}},
    {id:'carla-expense',amount:70,owner:'Carla',paid:false},
  ]},
  activeIncomeInMonth: i => !i.autoHousingAdjustment,
  incomeReceived: (i,k) => !!i.receivedMonths?.[k],
  expenseItemsForMonth: k => context.data.expenses,
  shares: e => e.owner === 'Julien' ? [e.amount,0] : e.owner === 'Carla' ? [0,e.amount] : [e.amount*(e.shareJulien/100),e.amount*(1-e.shareJulien/100)],
  ownPaid: (e,k,person) => e.settlementMode === 'parts' ? (person==='J'&&e.paidJulien?e.amount/2:person==='C'&&e.paidCarla?e.amount/2:0) : e.mode === 'Multiple' ? 40*(person==='J'?1:0) : e.paid ? (person==='J'?e.amount*(e.shareJulien/100):e.amount*(1-e.shareJulien/100)) : 0,
  homeMonthlyTotals: k => ({incomes:{J:350000,C:225000},people:{J:{base:20000,total:20000},C:{base:15000,total:15000}},expenseTotal:35000}),
});
// The isolated function uses the same helper contracts as production.
vm.runInContext(render.slice(start,end), context);
const result = context.homeRemainingTotals(month);
assert.deepEqual(JSON.parse(JSON.stringify(result)), {
  remainingIncome:{J:50000,C:200000},
  remainingExpenses:{J:6000,C:11000},
  totalIncome:{J:350000,C:225000},
  totalExpenses:{J:20000,C:15000},
  incomeReceived:{J:300000,C:25000},
  expensesPaid:{J:14000,C:4000},
  balance:{J:330000,C:210000},
  monthly:{incomes:{J:350000,C:225000},people:{J:{base:20000,total:20000},C:{base:15000,total:15000}},expenseTotal:35000},
  household:{income:575000,expenses:35000,balance:540000},
});
assert.equal(result.balance.J, result.totalIncome.J-result.totalExpenses.J, 'Julien month-end balance uses total income minus total expenses, regardless of receipt/payment status');
assert.equal(result.balance.C, result.totalIncome.C-result.totalExpenses.C, 'Carla month-end balance uses total income minus total expenses');
assert.equal(result.household.balance, result.household.income-result.household.expenses, 'household month-end balance uses full-month totals, not remaining cash-flow');
assert.equal(result.balance.J, result.household.balance-result.balance.C, 'household balance equals Julien plus Carla month-end balances');
console.log('home month-end balance and remaining cash-flow tests passed');
