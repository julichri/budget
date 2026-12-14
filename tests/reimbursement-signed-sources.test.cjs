const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');
const calculations = fs.readFileSync(path.join(root, 'js/core/expense-calculations.js'), 'utf8');
const render = fs.readFileSync(path.join(root, 'js/views/render.js'), 'utf8');
const month = '2026-12';
const expenses = [
  {id:'advance-j',name:'Courses Julien',amount:200,owner:'Commun',settlementMode:'avance',shareMode:'custom',shareJulien:50,payer:'J',mode:'Unique',paidMonths:{[month]:true}},
  {id:'advance-c',name:'Noël Carla',amount:180,owner:'Commun',settlementMode:'avance',shareMode:'custom',shareJulien:50,payer:'C',mode:'Unique',paidMonths:{[month]:true}},
];
const data = {expenses,incomes:[],reimbursements:{[month]:[]}};
const context=vm.createContext({data,monthKey:month,ratio:()=>0.5,newId:()=> 'generated-id',isPaid:()=>true,dateInputToday:()=>`${month}-14`,housingSplit:()=>({owed:0}),rollbackHousingAdjustmentReimbursement:()=>{}});
vm.runInContext(calculations,context);
vm.runInContext(render.slice(render.indexOf('function reimbursementSelectionState'),render.indexOf('\nfunction reimbursementsView')),context);
const modalSource=fs.readFileSync(path.join(root,'js/views/modals.js'),'utf8');
vm.runInContext(modalSource.slice(modalSource.indexOf('function cancelReimbursement('),modalSource.indexOf('\n\nfunction incomeModal')),context);
const lines=context.settlementSourceLines(month,1,true);
const used=new Set(),byExpense=new Map();
for (const debtor of ['C','J']) for(const item of context.reimbursementDueItems(debtor,month,null,true)) {
  const key=String(item.expenseId); if(!byExpense.has(key))byExpense.set(key,[]); byExpense.get(key).push(item);
}
const positive=lines.find(x=>x.id==='advance-j'),negative=lines.find(x=>x.id==='advance-c');
assert.equal(positive.retained,100); assert.equal(negative.retained,-90);
const positiveChoice=context.reimbursementLineSelection(positive,byExpense,used,'C','J',month);
const negativeChoice=context.reimbursementLineSelection(negative,byExpense,used,'C','J',month);
assert.equal(positiveChoice.canSelect,true); assert.equal(positiveChoice.amount,100);
assert.equal(negativeChoice.canSelect,true); assert.equal(negativeChoice.amount,-90,'opposite-direction source offsets the selected total');
const combined=[...positiveChoice.itemIds,...negativeChoice.itemIds];
assert.equal(combined.length,2);
const record={id:'signed-record',amount:Math.round((positiveChoice.amount+negativeChoice.amount)*100)/100,from:'C',to:'J',itemIds:combined};
data.reimbursements[month].push(record);
assert.equal(record.amount,10); assert.equal(context.settlement(month,true).net,0,'signed record reduces debt by the selected net amount');
assert.equal(context.reimbursementLineLinked(positive,data.reimbursements[month],month),true);
assert.equal(context.reimbursementLineLinked(negative,data.reimbursements[month],month),true);
assert.equal(context.cancelReimbursement(record.id,month),true,'record can be cancelled through the normal cancellation helper');
assert.equal(context.settlement(month,true).net,10,'cancel restores the net debt');

// The computed housing adjustment has a deterministic selectable source ID.
context.housingSplit=()=>({owed:100});
const housingLine=context.settlementSourceLines(month,1,true).find(x=>x.component==='settlement-housing-adjustment');
assert.equal(housingLine.id,`housing-adjustment:${month}`);
const housingChoice=context.reimbursementLineSelection(housingLine,new Map(),new Set(),'C','J',month);
assert.equal(housingChoice.canSelect,true); assert.equal(housingChoice.amount,100);
const housingRecord={id:'housing-record',amount:housingChoice.amount,from:'C',to:'J',itemIds:housingChoice.itemIds};
data.reimbursements[month].push(housingRecord);
assert.equal(context.reimbursementLineLinked(housingLine,data.reimbursements[month],month),true);
assert.equal(context.settlement(month,true).net,10,'housing reimbursement is counted once alongside existing expense net');
assert.equal(context.cancelReimbursement(housingRecord.id,month),true,'synthetic housing line reimbursement can be cancelled');
assert.equal(context.reimbursementLineLinked(housingLine,data.reimbursements[month],month),false);
assert.equal(context.settlement(month,true).net,110,'cancelling restores the housing debt');
assert.match(render,/Le total net doit être supérieur à 0 € : la compensation sélectionnée est trop importante\./);
console.log('signed reimbursement source tests passed');
