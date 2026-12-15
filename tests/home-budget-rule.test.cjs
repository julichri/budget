const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../js/views/render.js'), 'utf8');
const start = source.indexOf('let budgetRuleView=');
const end = source.indexOf('\nfunction suiviUnpaidMultipleDate', start);
assert(start >= 0 && end > start, 'home budget rule rendering helpers exist');
const expenses = [
  {id:'shared',name:'Courses',amount:100,type:'ESS',owner:'Commun',shareMode:'custom',shareJulien:60},
  {id:'reassigned',name:'Budget loisirs override',amount:40,type:'ESS',budgetRuleTypeOverride:'L',owner:'Julien'},
  {id:'julien',name:'Livret Julien',amount:80,type:'EP',owner:'Julien'},
  {id:'carla',name:'Loisirs Carla',amount:30,type:'L',owner:'Carla'},
];
const context = vm.createContext({
  expenseItemsForMonth: () => expenses,
  shares: e => e.owner === 'Julien' ? [e.amount,0] : e.owner === 'Carla' ? [0,e.amount] : [e.amount*(e.shareJulien/100),e.amount*(1-e.shareJulien/100)],
  valIncome: who => who === 'J' ? 3000 : who === 'C' ? 2000 : 0,
  eur: n => `${Number(n).toFixed(2)} €`,
  esc: s => String(s),
});
vm.runInContext(source.slice(start,end), context);
assert.equal(context.setBudgetRuleType(expenses[0], 'L'), true);
assert.equal(context.budgetRuleCategoryData('Foyer')[0].amount, 0);
assert.equal(context.budgetRuleCategoryData('Foyer')[1].amount, 170);
assert.equal(expenses[0].budgetRuleTypeOverride, 'L');
assert.equal(context.setBudgetRuleType(expenses[0], 'ESS'), true);
assert.equal(context.budgetRuleCategoryData('Foyer')[0].amount, 100);
assert.equal('budgetRuleTypeOverride' in expenses[0], false);
assert.equal(context.setBudgetRuleType(expenses[0], 'invalid'), false);
let household = JSON.parse(JSON.stringify(context.budgetRuleCategoryData('Foyer')));
assert.equal(household[0].amount, 100);
assert.equal(household[0].julien, 60);
assert.equal(household[0].carla, 40);
assert.equal(household[1].entries[0].name, 'Budget loisirs override');
assert.equal(household[1].amount, 70);
assert.equal(household[0].amount, 100);
assert.equal(context.budgetRuleCategoryData('Julien')[0].amount, 60);
assert.equal(context.budgetRuleCategoryData('Carla')[0].amount, 40);
assert.equal(context.budgetRuleCategoryData('Julien')[2].entries[0].name, 'Livret Julien');
let html = context.budgetRuleBlock('Foyer');
for (const label of ['Foyer','Julien','Carla','Essentiels','Loisirs','Épargne']) assert.match(html, new RegExp(label));
assert.match(html, /data-budget-rule-view="Foyer"/);
assert.match(html, /<details class="budget-rule-category" data-budget-rule-category="ESS"/);
assert.match(html, /budget-rule-segment carla/);
assert.match(html, /budget-rule-segment julien/);
assert.match(html, /Carla 40\.00/);
assert.match(html, /data-budget-rule-category-change=\"ESS\" data-expense-id=\"shared\"/);
assert.match(html, /value=\"L\" selected>Loisirs/);
assert.match(source, /function setBudgetRuleType\(/);
assert.match(source, /save\(\);render\(\)/);
html = context.budgetRuleBlock('Julien');
assert.match(html, /budget-rule-segment julien/);
assert.doesNotMatch(html, /budget-rule-segment carla/);
assert.doesNotMatch(html, /budget-rule-legend/);
html = context.budgetRuleBlock('Carla');
assert.match(html, /budget-rule-segment carla/);
assert.doesNotMatch(html, /budget-rule-segment julien/);
assert.doesNotMatch(html, /budget-rule-legend/);
assert.doesNotMatch(source.slice(0, source.indexOf('let budgetRuleView=')), /function rulesView\(/, 'old standalone rule tab is removed');
assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '../js/core/constants.js'), 'utf8'), /\['rules'/, 'the old rule navigation item is removed');
console.log('home 50/30/20 views, split details, and legacy-tab removal passed');
