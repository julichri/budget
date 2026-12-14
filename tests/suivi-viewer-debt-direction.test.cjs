const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');
const month = '2026-12';
const calculations = fs.readFileSync(path.join(root, 'js/core/expense-calculations.js'), 'utf8');
const render = fs.readFileSync(path.join(root, 'js/views/render.js'), 'utf8');
const modals = fs.readFileSync(path.join(root, 'js/views/modals.js'), 'utf8');
const expense = {id:'julien-paid',name:'Assurance partagée',amount:100,owner:'Commun',settlementMode:'avance',shareMode:'custom',shareJulien:50,payer:'J',mode:'Unique',paidMonths:{[month]:true},day:8,category:'Assurance',type:'ESS'};
const groups = [{id:'essential',label:'Essentiels',type:'ESS'},{id:'leisure',label:'Loisirs',type:'L'},{id:'savings',label:'Épargne',type:'EP'}];
const context = vm.createContext({
  data:{expenses:[expense],reimbursements:{[month]:[]}}, monthKey:month, SUIVI_BUDGET_GROUPS:groups,
  SUIVI_CATEGORY_GROUPS:{ESS:['Assurance'],L:[],EP:[]}, ratio:()=>0.5,
  housingSplit:()=>({owed:context.housingOwed}), dateInputToday:()=>`${month}-14`, effectiveExpenseDay:()=>8,
  paidDateFor:()=>`${month}-08`, activeIncomeInMonth:()=>false, rollbackHousingAdjustmentReimbursement:()=>{},
  esc:value=>String(value||''), eur:value=>`${Number(value||0).toFixed(2).replace('.',',')} €`, suiviDateLabel:value=>String(value||''),
});
context.housingOwed=20;
const calcStart=calculations.indexOf('function isHousingAdjustment('),calcEnd=calculations.indexOf('\nfunction accountOperationsForMonth',calcStart);
assert(calcStart>=0&&calcEnd>calcStart,'expense and settlement logic exists');
vm.runInContext(calculations.slice(calcStart,calcEnd),context);
function loadFunction(source,name){
  const start=source.indexOf(`function ${name}(`);
  assert(start>=0,`${name} exists`);
  let end=source.indexOf('\nfunction ',start+1);if(end<0)end=source.length;
  vm.runInContext(source.slice(start,end),context);
}
for(const name of ['suiviCategoryGroup','suiviMonthDate','suiviSortByTitle','suiviPaidEntries','suiviExpenseDebtAmounts','suiviLines','suiviSum','suiviPlannedTotal','suiviPartnerDebtBreakdown','suiviVisibleDebtRows','suiviDateLabel','suiviDebtDetailMarkup','suiviDetailRows'])loadFunction(render,name);
const cancelStart=modals.indexOf('function cancelReimbursement('),cancelEnd=modals.indexOf('\nfunction ',cancelStart+1);
assert(cancelStart>=0&&cancelEnd>cancelStart,'reimbursement cancellation flow exists');
vm.runInContext(modals.slice(cancelStart,cancelEnd),context);
const groupIds=new Set(['essential']);
function view(person){
  const debt=context.suiviVisibleDebtRows(context.suiviPartnerDebtBreakdown(month),person,groupIds);
  const lines=context.suiviDetailRows([groups[0]],person);
  return {debt,lines,orange:context.suiviDebtDetailMarkup(debt)};
}
let julien=view('J'),carla=view('C');
assert.equal(julien.debt.length,2,'Julien sees both the unpaid Carla share and the housing adjustment debt advanced to him');
assert.deepEqual(JSON.parse(JSON.stringify(julien.debt.map(row=>[row.creditor,row.debtor,row.remaining]))),[['J','C',50],['J','C',20]],'orange rows in Julien view are only debts owed to Julien');
assert.equal(carla.debt.length,0,'Carla does not see orange rows for amounts Julien advanced');
assert.match(julien.orange,/Dette partenaire \(non remboursée\)/,'the creditor receives orange badge markup');
assert(julien.orange.includes('<strong>50,00 €</strong>'),'orange row amount is exactly the partner share advanced');
assert.equal(carla.orange,'','the debtor view contains no orange row markup');
const julienShare=julien.lines.find(row=>row.name==='Assurance partagée');
assert(julienShare,'Julien has a normal individual expense line');
assert.equal(julienShare.amount,50);
assert.equal(julienShare.paid,true,'Julien own share remains normally paid');
const carlaShare=carla.lines.find(row=>row.name==='Assurance partagée');
assert(carlaShare,'Carla has a line for her individual share');
assert.equal(carlaShare.amount,50);
assert.equal(carlaShare.paid,false,'Carla share is normal unpaid rather than partner-debt status');
assert.equal(carlaShare.kind,undefined,'Carla line is not an orange debt entry');
const housingUnpaid=carla.lines.find(row=>row.name==='Ajustement frais logement');
assert(housingUnpaid,'the housing debtor has an ordinary expense line');
assert.equal(housingUnpaid.amount,20);
assert.equal(housingUnpaid.paid,false,'housing amount is unpaid before reimbursement');
assert.equal(housingUnpaid.category,'Essentiels','housing adjustment is categorized as an essential expense in the debtor detail list');
assert.equal(context.suiviPlannedTotal('essential','C'),70,'positive adjustment is included in Carla essentials total');
assert.equal(context.suiviPlannedTotal('essential','J'),30,'positive adjustment is subtracted from Julien essentials total');
assert.equal(context.suiviPlannedTotal('essential','Tout'),100,'signed housing adjustment nets to household total');
assert.equal(julien.lines.some(row=>row.name==='Ajustement frais logement'),false,'housing adjustment is not charged as an expense to its creditor');
const debt=context.suiviPartnerDebtBreakdown(month);
const expenseSource=debt.detailRows.find(row=>row.expenseId===expense.id&&row.creditor==='J');
assert(expenseSource,'Julien-specific expense debt source exists');
context.data.reimbursements[month].push({id:'repay-carla',date:`${month}-12`,amount:50,from:'C',to:'J',itemIds:[expenseSource.itemId]});
julien=view('J');carla=view('C');
assert.equal(julien.debt.some(row=>row.expenseId===expense.id),false,'reimbursement removes the expense orange line from Julien view');
assert.equal(julien.orange.includes('Assurance partagée'),false,'reimbursement removes the orange row markup');
assert.equal(julien.debt.some(row=>row.housingAdjustment),true,'unreimbursed housing debt remains on the creditor view only');
assert.equal(carla.debt.some(row=>row.expenseId===expense.id),false,'reimbursement does not create an orange line in Carla view');
const reimbursedCarlaShare=carla.lines.find(row=>row.name==='Assurance partagée');
assert(reimbursedCarlaShare,'Carla expense line remains visible after reimbursement');
assert.equal(reimbursedCarlaShare.paid,true,'reimbursement marks Carla individual line paid');
assert.equal(reimbursedCarlaShare.amount,50);
assert.equal(context.cancelReimbursement('repay-carla',month),true,'existing cancellation flow cancels the reimbursement');
julien=view('J');carla=view('C');
assert.equal(julien.debt.some(row=>row.expenseId===expense.id&&row.remaining===50),true,'cancellation restores the orange line in Julien view');
assert.match(julien.orange,/Assurance partagée/,'cancellation restores orange markup for the creditor');
assert.equal(carla.debt.some(row=>row.expenseId===expense.id),false,'cancellation never moves orange line to Carla view');
const restoredCarlaShare=carla.lines.find(row=>row.name==='Assurance partagée');
assert(restoredCarlaShare);
assert.equal(restoredCarlaShare.paid,false,'cancellation restores Carla unpaid status');
// Housing reimbursement is linked by its stable source id and follows the same direction logic.
let housingSource=context.suiviPartnerDebtBreakdown(month).detailRows.find(row=>row.housingAdjustment);
context.data.reimbursements[month].push({id:'repay-housing',date:`${month}-13`,amount:20,from:'C',to:'J',itemIds:[housingSource.itemId]});
let paidHousing=view('C').lines.find(row=>row.name==='Ajustement frais logement');
assert(paidHousing,'reimbursed housing line remains visible for the debtor');
assert.equal(paidHousing.paid,true,'housing reimbursement marks debtor line paid');
assert.equal(paidHousing.amount,20);
assert.equal(paidHousing.category,'Essentiels','reimbursed housing adjustment stays under essentials');
assert.equal(view('J').debt.some(row=>row.housingAdjustment),false,'housing reimbursement removes creditor orange line');
assert.equal(context.cancelReimbursement('repay-housing',month),true);
assert.equal(view('C').lines.find(row=>row.name==='Ajustement frais logement').paid,false,'cancelling housing reimbursement restores unpaid expense status');
assert.equal(view('J').debt.some(row=>row.housingAdjustment),true,'cancelling housing reimbursement restores creditor orange line');
context.housingOwed=-20;
const reverseHousing=view('J').lines.find(row=>row.name==='Ajustement frais logement');
assert(reverseHousing,'housing adjustment line follows reversed creditor direction');
assert.equal(reverseHousing.paid,false,'reversed adjustment debtor sees unpaid expense');
assert.equal(reverseHousing.category,'Essentiels','the reversed signed adjustment is still categorized as essential');
assert.equal(context.suiviPlannedTotal('essential','J'),70,'negative adjustment is included in Julien essentials total');
assert.equal(context.suiviPlannedTotal('essential','C'),30,'negative adjustment is subtracted from Carla essentials total');
assert.equal(context.suiviPlannedTotal('essential','Tout'),100,'reversed signed housing adjustment also nets to household total');
assert.equal(context.suiviPartnerDebtBreakdown(month).detailRows.find(row=>row.housingAdjustment).creditor,'C');
const titleSort=context.suiviSortByTitle([{name:'école 10'},{name:'Banane'},{name:'École 2'},{name:'avion'}]).map(row=>row.name);
assert.deepEqual(JSON.parse(JSON.stringify(titleSort)),['avion','Banane','École 2','école 10'],'Suivi sorts French accents and numeric titles case-insensitively');
console.log('suivi-viewer-debt-direction tests passed: viewer-specific debt, individual status, repayment, cancellation and housing direction');
