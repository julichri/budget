const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const render = fs.readFileSync(path.join(__dirname, '../js/views/render.js'), 'utf8');
const start = render.indexOf('function suiviPartnerDebtBreakdown(');
const end = render.indexOf('\nfunction suiviPartnerDebtByGroup', start);
assert(start >= 0 && end > start, 'partner debt breakdown helper is present');
const expenses = [
 {id:'a',name:'Avance commun',amount:100,category:'Logement',type:'ESS',day:4},
 {id:'b',name:'Dépense avancée',amount:50,category:'Loisir',type:'L',day:8},
];
let settlementResult;
const context = vm.createContext({
 SUIVI_BUDGET_GROUPS:[{id:'essential',label:'Essentiels',type:'ESS'},{id:'leisure',label:'Loisirs',type:'L'},{id:'savings',label:'Épargne',type:'EP'}],
 data:{expenses}, settlement:()=>settlementResult,
 suiviCategoryGroup:e=>e.type||'ESS', effectiveExpenseDay:()=>null,
});
vm.runInContext(render.slice(start,end),context);
settlementResult={net:9.99,details:[{id:'a',name:'Avance commun',payer:'J',amount:6.66},{id:'b',name:'Dépense avancée',payer:'J',amount:4.34},{name:'Remboursement',from:'C',to:'J',amount:-1,reimbursement:true},{id:'other-direction',category:'Logement',payer:'C',amount:-2}]};
let result=context.suiviPartnerDebtBreakdown('2026-12');
assert.equal(result.byGroup.J.essential+result.byGroup.J.leisure+result.byGroup.J.savings,10);
assert.equal(result.byGroup.C.essential+result.byGroup.C.leisure+result.byGroup.C.savings,2);
assert.equal(result.rows.filter(x=>x.kind==='debt').reduce((n,x)=>n+x.amount,0),12);
assert.equal(result.rows.filter(x=>x.kind==='reimbursed').reduce((n,x)=>n+x.amount,0),1);
assert.equal(result.creditors.J.outstanding,10);assert.equal(result.creditors.C.outstanding,2);
assert.equal(result.rows.filter(x=>x.kind==='debt').every(x=>x.name==='Dette partenaire (non remboursée)'),true);
assert.ok(result.rows.every(row=>row.amount>0));
settlementResult={net:0,details:[]};result=context.suiviPartnerDebtBreakdown('2026-12');assert.equal(result.rows.length,0);
console.log('partner-debt-detail tests passed');
