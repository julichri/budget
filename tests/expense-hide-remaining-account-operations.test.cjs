const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const render = fs.readFileSync(require.resolve('../js/views/render.js'), 'utf8');
const start = render.indexOf('function expenseView()');
const end = render.indexOf('\nfunction rulesView()', start);
assert(start >= 0 && end > start, 'expenseView() source is available');
const operations = [
  { id: 'remaining-creditor', name: 'Opération compte · dette restante', autoAccountOperation: true, accountOperation: true, operationRole: 'remaining-creditor', amount: 20 },
  { id: 'default-debtor', name: 'Opération compte · dette restante', autoAccountOperation: true, accountOperation: true, operationRole: 'default-debtor', amount: -20 },
  { id: 'paid-debtor', name: 'Opération compte · payé', autoAccountOperation: true, accountOperation: true, operationRole: 'paid-debtor', amount: -5 },
  { id: 'paid-receiver', name: 'Opération compte · payé', autoAccountOperation: true, accountOperation: true, operationRole: 'paid-receiver', amount: 5 },
];
const context = {
  expenseSearch: '', personFilter: 'Toutes', selectedExpenseTags: [], data: { hidePaidExpenses: false },
  expenseSort: 'name', accountOperationsForMonth: () => operations,
  expenseItemsForMonth: () => [], expenseFilterTags: () => [], isForPerson: () => true,
  expenseTags: () => [], budgetTypeLabel: x => x || '', sortExpenses: x => x,
  isPaid: () => false, filteredSummary: () => '', expenseListMarkup: xs => xs.map(x => x.id).join(','),
  sortSelect: () => '', expenseTagsSelect: () => '', personSegments: () => '', eur: () => '', esc: x => String(x || ''),
};
vm.createContext(context);
vm.runInContext(render.slice(start, end), context);
const html = context.expenseView();
assert(!html.includes('remaining-creditor'));
assert(!html.includes('default-debtor'));
assert(html.includes('paid-debtor'));
assert(html.includes('paid-receiver'));
assert.equal(operations.length, 4, 'source operations remain available to other calculations');
console.log('expense-hide-remaining-account-operations tests passed');
