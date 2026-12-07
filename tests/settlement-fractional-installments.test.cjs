const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../js/core/expense-calculations.js'), 'utf8');
const start = source.indexOf('function isHousingAdjustment(');
const end = source.indexOf('\nfunction trackingExpensePaidTotals', start);
assert(start >= 0 && end > start, 'settlement and expense contribution calculations are available');
const data = { expenses: [], reimbursements: {} };
const housing = new Map();
const context = vm.createContext({
  data, monthKey: '2026-11', ratio: () => 0.5,
  housingSplit: month => ({ owed: housing.get(month) || 0 }),
  activeIncomeInMonth: () => true,
});
vm.runInContext(source.slice(start, end), context);

for (const [month, payer, expected] of [['2026-11', 'J', 0.05], ['2026-12', 'C', -0.05]]) {
  const expense = {
    id: `fractional-${month}`, name: 'Dix petits paiements', amount: 0.10,
    owner: 'Commun', settlementMode: 'avance', shareMode: 'custom', shareJulien: 50,
    payer, mode: 'Multiple', category: 'Alimentation', type: 'ESS',
    payments: { [month]: Array.from({ length: 10 }, () => ({ amount: 0.01, payer })) },
  };
  data.expenses = [expense];
  data.reimbursements = { [month]: [] };
  assert.equal(context.settlement(month).net, expected,
    `${month}: fractional partner-share cents across 10 partial payments must not disappear`);
  const detailSum = context.settlement(month).details.filter(row => row.id === expense.id)
    .reduce((sum, row) => sum + Math.round(row.amount * 100), 0);
  assert.equal(detailSum, Math.round(expected * 100), 'source detail reconciles to settlement net');
  assert.equal(context.trackingExpenseContribution(expense, payer, month).spend, 0.05,
    'the payer total remains their half of the shared expense');
  assert.equal(context.trackingExpenseContribution(expense, payer === 'J' ? 'C' : 'J', month).spend, 0.05,
    'the partner total retains their share regardless of repayment');
}

// Housing is retained in global settlement but excluded from the yellow partner-debt sources.
data.expenses = [{ id: 'personal', name: 'Avance Carla', amount: 20, owner: 'Carla', payer: 'J',
  paidMonths: { '2027-01': true }, category: 'Santé', type: 'ESS' }];
data.reimbursements = { '2027-01': [{ id: 'refund', amount: 3, from: 'C', to: 'J' }] };
housing.set('2027-01', 7);
const result = context.settlement('2027-01');
assert.equal(result.net, 24, '20 advance - 3 reimbursement + 7 housing adjustment');
assert.equal(result.details.filter(row => row.housingAdjustment).reduce((n, row) => n + row.amount, 0), 7);
assert.equal(result.details.filter(row => row.reimbursement).reduce((n, row) => n + row.amount, 0), -3);
console.log('settlement-fractional-installments tests passed');
