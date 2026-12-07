const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(require('node:path').join(__dirname,'../js/core/expense-calculations.js'),'utf8');
const a=src.indexOf('function isHousingAdjustment('),b=src.indexOf('\nfunction accountOperationsForMonth',a);assert(a>=0&&b>a);
const expense={id:'shared',name:'Commun',amount:100,owner:'Commun',settlementMode:'avance',shareJulien:50,shareMode:'custom',payer:'J',category:'Logement',type:'ESS'};
const data={expenses:[expense],reimbursements:{'2026-12':[{id:'r',amount:10,from:'C',to:'J'}]}};
const context=vm.createContext({data,ratio:()=>0.5,housingSplit:()=>({owed:0})});
vm.runInContext(src.slice(a,b),context);
const {paidPartnerDebtCents,settlement}=context;
// paidPartnerDebtCents accepts euro inputs but returns integer cents.
assert.equal(paidPartnerDebtCents(expense,'2026-12',30,'J'),1500);
// An unpaid unique expense contributes no yellow debt; existing reimbursement still offsets overall settlement.
expense.mode='Unique';expense.paidMonths={'2026-12':false};
assert.equal(settlement('2026-12').net,-10);
assert.equal(settlement('2026-12').details.filter(d=>d.id==='shared').length,0,'unpaid advance is not a debt source');
// Clear reimbursement to verify there is no yellow segment before any payment.
data.reimbursements['2026-12']=[];
assert.equal(settlement('2026-12').net,0);
// A recorded partial payment creates debt only for Carla's 50% share.
expense.mode='Multiple';expense.payments={'2026-12':[{amount:30,payer:'J'}]};
assert.equal(settlement('2026-12').net,15);
assert.equal(settlement('2026-12').details.find(d=>d.id==='shared').amount,15);
// Paid total is capped at expense amount (150 recorded -> 100 eligible -> 50 share).
expense.payments['2026-12']=[{amount:150,payer:'J'}];data.reimbursements['2026-12']=[{id:'r',amount:10,from:'C',to:'J'}];
assert.equal(settlement('2026-12').net,40);
assert.equal(settlement('2026-12').details.find(d=>d.id==='shared').amount,50);
// Mirror direction: Carla pays; Julien's half is the partner debt, in cents.
expense.payer='C';expense.payments['2026-12']=[{amount:40,payer:'C'}];
assert.equal(paidPartnerDebtCents(expense,'2026-12',40,'C'),2000);
console.log('settlement-paid-status tests passed');
