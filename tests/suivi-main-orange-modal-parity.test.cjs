const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const month = '2026-12';
const calculations = fs.readFileSync(path.join(root, 'js/core/expense-calculations.js'), 'utf8');
const render = fs.readFileSync(path.join(root, 'js/views/render.js'), 'utf8');
const modals = fs.readFileSync(path.join(root, 'js/views/modals.js'), 'utf8');
const groups = [
  {id:'essential',label:'Essentiels',type:'ESS'},
  {id:'leisure',label:'Loisirs',type:'L'},
  {id:'savings',label:'Épargne',type:'EP'},
];
const paidJulien = {id:'paid-j',name:'Avance Julien',amount:100,owner:'Commun',settlementMode:'avance',shareMode:'custom',shareJulien:50,payer:'J',paid:true,mode:'Unique',category:'Assurance',type:'ESS',day:8};
const paidCarla = {id:'paid-c',name:'Avance Carla',amount:80,owner:'Commun',settlementMode:'avance',shareMode:'custom',shareJulien:50,payer:'C',paid:true,mode:'Unique',category:'Loisir',type:'L',day:9};
const unpaid = {id:'unpaid-j',name:'Avance non payée',amount:70,owner:'Commun',settlementMode:'avance',shareMode:'custom',shareJulien:50,payer:'J',paid:false,mode:'Unique',category:'Assurance',type:'ESS',day:10};
const data = {expenses:[paidJulien,paidCarla,unpaid],reimbursements:{[month]:[]}};
const context = vm.createContext({
  data,monthKey:month,SUIVI_BUDGET_GROUPS:groups,SUIVI_CATEGORY_GROUPS:{ESS:['Assurance'],L:['Loisir'],EP:[]},
  ratio:()=>0.5,housingSplit:()=>({owed:30}),dateInputToday:()=>`${month}-14`,effectiveExpenseDay:()=>8,
  paidDateFor:()=>`${month}-08`,activeIncomeInMonth:()=>false,rollbackHousingAdjustmentReimbursement:()=>{},
  esc:value=>String(value||''),eur:value=>`${Number(value||0).toFixed(2).replace('.',',')} €`,suiviDateLabel:value=>String(value||''),
});
const calcStart=calculations.indexOf('function isHousingAdjustment('),calcEnd=calculations.indexOf('\nfunction accountOperationsForMonth',calcStart);
assert(calcStart>=0&&calcEnd>calcStart,'expense calculation functions exist');
vm.runInContext(calculations.slice(calcStart,calcEnd),context);
function load(source,name){const start=source.indexOf(`function ${name}(`);assert(start>=0,`${name} exists`);let end=source.indexOf('\nfunction ',start+1);if(end<0)end=source.length;vm.runInContext(source.slice(start,end),context)}
for(const name of ['suiviCategoryGroup','suiviPartnerDebtBreakdown','suiviVisibleDebtRows','suiviProgressDebtForGroup','suiviProgressTrack'])load(render,name);
const cancelStart=modals.indexOf('function cancelReimbursement('),cancelEnd=modals.indexOf('\nfunction ',cancelStart+1);
assert(cancelStart>=0&&cancelEnd>cancelStart,'normal reimbursement cancellation helper exists');
vm.runInContext(modals.slice(cancelStart,cancelEnd),context);
assert.match(render,/suiviProgressTrack\(spentJ,spentC,planned,person,group\.label,suiviProgressDebtForGroup\(debtBreakdown,group\.id\)/,'main Suivi cards read orange amounts through the modal debt breakdown helper');

function checkParity(label,expectedByGroup){
  const breakdown=context.suiviPartnerDebtBreakdown(month);
  for(const group of groups){
    for(const viewer of ['J','C']){
      const modalRows=context.suiviVisibleDebtRows(breakdown,viewer,new Set([group.id]));
      const modalSum=Math.round(modalRows.reduce((sum,row)=>sum+row.remaining,0)*100)/100;
      const main=context.suiviProgressDebtForGroup(breakdown,group.id)[viewer];
      assert.equal(main,modalSum,`${label}: ${viewer} main orange matches modal orange rows for ${group.id}`);
      assert.equal(main,expectedByGroup[group.id][viewer],`${label}: expected ${viewer} debt amount for ${group.id}`);
      const markup=context.suiviProgressTrack(0,0,200,'J',group.label,{J:main,C:0},{J:0,C:0});
      assert(markup.includes(`Dette partenaire non remboursée ${context.eur(modalSum)}`),`${label}: main-view accessible orange amount matches modal row sum`);
    }
  }
  assert.equal(breakdown.detailRows.find(row=>row.expenseId==='unpaid-j').upcoming,true,'unpaid expense remains upcoming');
  assert.equal(context.suiviVisibleDebtRows(breakdown,'J',new Set(['essential'])).some(row=>row.expenseId==='unpaid-j'),false,'unpaid expense never contributes a modal or main orange row');
}

checkParity('before reimbursement',{essential:{J:80,C:0},leisure:{J:0,C:40},savings:{J:0,C:0}});
assert.equal(context.suiviPartnerDebtBreakdown(month).detailRows.find(row=>row.housingAdjustment).remaining,30,'housing adjustment is included in the main/modal parity amount for its creditor');
assert.equal(context.suiviPartnerDebtBreakdown(month).detailRows.find(row=>row.housingAdjustment).remaining,30,'housing adjustment is included in the main/modal parity amount for its creditor');
const jSource=context.suiviPartnerDebtBreakdown(month).detailRows.find(row=>row.expenseId==='paid-j'&&row.creditor==='J');
data.reimbursements[month].push({id:'refund-j',amount:50,from:'C',to:'J',itemIds:[jSource.itemId]});
checkParity('after reimbursement',{essential:{J:30,C:0},leisure:{J:0,C:40},savings:{J:0,C:0}});
assert.equal(context.cancelReimbursement('refund-j',month),true,'existing cancellation removes the reimbursement record');
checkParity('after cancellation',{essential:{J:80,C:0},leisure:{J:0,C:40},savings:{J:0,C:0}});
console.log('suivi-main-orange-modal-parity tests passed');

// Progress segments expose touch/focus-accessible euro tooltips for every category.
const tooltipMarkup=context.suiviProgressTrack(45.5,24,120,'Tout','Essentiels',{J:8.25,C:0},{J:3,C:0});
assert.match(tooltipMarkup,/title="Payé : 45,50 €/,'paid segments expose their amount');
assert.match(tooltipMarkup,/title="Dette partenaire : 8,25 €/,'orange debt segment exposes its amount');
assert.match(tooltipMarkup,/title="Payé : 24,00 €/,'Carla paid segment exposes its amount');
assert.match(tooltipMarkup,/title="Déjà remboursé : 3,00 €/,'reimbursed segment exposes its amount');
assert.match(tooltipMarkup,/title="Reste à payer : 50,50 €/,'remaining amount is represented with a tooltip segment');
assert.equal((tooltipMarkup.match(/tabindex="0"/g)||[]).length,5,'each rendered progress segment is keyboard/touch focusable');
assert.match(render,/title="Reçu : \$\{esc\(eur\(receivedIncome\)\)\}"/,'income progress bar marks its received amount');
assert.match(render,/Reste à recevoir : \$\{esc\(eur\(remainingIncome\)\)\}/,'income progress bar marks its remaining amount');
