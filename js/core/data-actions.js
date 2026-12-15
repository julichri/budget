'use strict';
function expenseMonthWindow(month){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||''))throw new Error('Mois invalide');const [year,monthNumber]=month.split('-').map(Number);return [-1,0,1].map(offset=>{const date=new Date(year,monthNumber-1+offset,1);return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}`})}
document.getElementById('prev').onclick=()=>moveMonth(-1);document.getElementById('next').onclick=()=>moveMonth(1);function moveMonth(delta){let [y,m]=monthKey.split('-').map(Number);let d=new Date(y,m-1+delta,1);monthKey=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;load()}document.getElementById('fab').onclick=()=>tab==='income'?incomeModal():expenseModal();
async function moveExpenseToMonth(expense,sourceMonth,targetMonth,origin,modalRoot){
 if(testMode){
  const source=structuredClone(testMonthData.get(sourceMonth)||fresh()),target=structuredClone(testMonthData.get(targetMonth)||fresh());
  const sourceExpense=source.expenses.find(x=>String(x.id)===String(expense.id));
  if(!sourceExpense){toast('Dépense introuvable dans le mois source');return false}
  if(target.expenses.some(x=>String(x.id)===String(expense.id))){toast('Une dépense portant le même identifiant existe déjà dans le mois cible');return false}
  const moved=shiftExpenseMonthFields(sourceExpense,sourceMonth,targetMonth);source.expenses=source.expenses.filter(x=>String(x.id)!==String(expense.id));target.expenses.unshift(moved);
  testMonthData.set(sourceMonth,cleanMonthState(source));testMonthData.set(targetMonth,cleanMonthState(target));
  if(monthKey===sourceMonth)data=source;
  modalRoot.innerHTML='';render();if(origin)openChartLedger(origin.person,origin.chart,true);toast(`Dépense déplacée vers ${monthName(targetMonth)}`);return true;
 }
 if(!repository){toast('Connectez-vous à Supabase avant de déplacer cette dépense');return false}
 if(monthKey!==sourceMonth){toast('Le mois affiché a changé; rechargez puis réessayez');return false}
 const source=cleanMonthState(data),sourceExpense=source.expenses.find(x=>String(x.id)===String(expense.id));
 if(!sourceExpense){toast('Dépense introuvable dans le mois source');return false}
 let target,originalTarget;
 try{
  target=cleanMonthState(await repository.loadState(targetMonth));originalTarget=cleanMonthState(target);
  if(target.expenses.some(x=>String(x.id)===String(expense.id))){toast('Une dépense portant le même identifiant existe déjà dans le mois cible');return false}
  target.expenses.unshift(shiftExpenseMonthFields(sourceExpense,sourceMonth,targetMonth));
  source.expenses=source.expenses.filter(x=>String(x.id)!==String(expense.id));
  await repository.saveState(target,targetMonth);
  await repository.saveState(source,sourceMonth);
  if(monthKey===sourceMonth)data=source;
  modalRoot.innerHTML='';render();if(origin)openChartLedger(origin.person,origin.chart,true);toast(`Dépense déplacée vers ${monthName(targetMonth)}`);return true
 }catch(err){
  if(originalTarget)try{await repository.saveState(originalTarget,targetMonth)}catch(rollbackError){console.error('Échec du rollback du mois cible',rollbackError)}
  console.error(err);toast('Déplacement incomplet : vérifiez la connexion puis les deux mois');return false
 }
}
async function saveNewExpenseToMonth(expense,sourceMonth,targetMonth,modalRoot,origin){
 if(targetMonth===sourceMonth){data.expenses.unshift(expense);save();finishModal(modalRoot,origin);return true}
 try{
  let target;
  if(testMode){target=structuredClone(testMonthData.get(targetMonth)||fresh())}
  else{if(!repository){toast('Connectez-vous à Supabase pour enregistrer dans un autre mois');return false}target=cleanMonthState(await repository.loadState(targetMonth))}
  target.expenses.unshift(expense);
  if(testMode)testMonthData.set(targetMonth,cleanMonthState(target));else await repository.saveState(cleanMonthState(target),targetMonth);
  monthKey=targetMonth;await load();finishModal(modalRoot,origin);toast(`Dépense enregistrée dans ${monthName(targetMonth)}`);return true
 }catch(err){console.error(err);toast('Enregistrement impossible dans le mois choisi : vérifiez la connexion');return false}
}
function shiftExpenseMonthFields(expense,sourceMonth,targetMonth){
 const copy=structuredClone(expense),days=new Date(...targetMonth.split('-').map(Number),0).getDate();
 for(const field of ['paidMonths','paidDates','dayOverrides','paidDatesJulien','paidDatesCarla','dayOverridesJulien','dayOverridesCarla','reimbursedMonths','paymentUndoMonths']){
  const map=copy[field];if(!map||typeof map!=='object'||Array.isArray(map)||!Object.prototype.hasOwnProperty.call(map,sourceMonth))continue;
  map[targetMonth]=map[sourceMonth];delete map[sourceMonth];
  if((field==='paidDates'||field==='paidDatesJulien'||field==='paidDatesCarla')&&typeof map[targetMonth]==='string'){
   const day=Number(map[targetMonth].slice(8,10));if(/^\d{4}-\d{2}-\d{2}$/.test(map[targetMonth]))map[targetMonth]=`${targetMonth}-${String(Math.min(day,days)).padStart(2,'0')}`
  }
 }
 if(copy.paidDate?.startsWith(sourceMonth+'-')){const day=Number(copy.paidDate.slice(8,10));copy.paidDate=`${targetMonth}-${String(Math.min(day,days)).padStart(2,'0')}`}
 if(copy.payments&&Array.isArray(copy.payments[sourceMonth])){copy.payments[targetMonth]=copy.payments[sourceMonth].map(p=>{const moved={...p};if(typeof moved.date==='string'&&moved.date.startsWith(sourceMonth+'-')){const day=Number(moved.date.slice(8,10));moved.date=`${targetMonth}-${String(Math.min(day,days)).padStart(2,'0')}`}return moved});delete copy.payments[sourceMonth]}
 return copy
}
function recurrenceOccurs(item,targetMonth,sourceMonth=''){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(targetMonth||''))return false;
 const [ty,tm]=targetMonth.split('-').map(Number);
 const explicitMonths=Array.isArray(item?.activeMonths)?item.activeMonths.map(Number).filter(m=>Number.isInteger(m)&&m>=1&&m<=12):[];
 if(explicitMonths.length){
  if(!explicitMonths.includes(tm))return false;
 }else{
  // Compatibilité avec l'ancien couple périodicité/mois de départ.
  const frequency=Number(item?.recurrence)||0;
  if(!Number.isInteger(frequency)||frequency<1)return false;
  const start=/^\d{4}-(0[1-9]|1[0-2])$/.test(item.recurrenceStart||'')?item.recurrenceStart:sourceMonth;
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(start)||targetMonth<start)return false;
  const [sy,sm]=start.split('-').map(Number), elapsed=(ty-sy)*12+(tm-sm);
  if(elapsed<0||elapsed%frequency!==0)return false;
 }
 if(/^\d{4}-(0[1-9]|1[0-2])$/.test(item?.recurrenceEnd||'')&&targetMonth>item.recurrenceEnd)return false;
 return true;
}
function makeRepository(sb,homeCode){
 const db=sb,home=homeCode;
 const check=async q=>{const r=await q;if(r.error)throw r.error;return r.data};
 async function loadState(month){
  const row=await check(db.from('budget_months').select('state_meta,data,income_receipts').eq('home_code',home).eq('month_key',month).maybeSingle());
  const snapshot=row?.data;
  // Un mois existant est strictement conservé. Les mois absents démarrent avec
  // uniquement les éléments récurrents dont l’échéance tombe ce mois-ci.
  if(snapshot&&Array.isArray(snapshot.expenses)&&Array.isArray(snapshot.incomes)){
   for(const [id,status] of Object.entries(row?.income_receipts||{})){const income=snapshot.incomes.find(i=>String(i.id)===String(id));if(!income)continue;income.receivedMonths={...(income.receivedMonths||{}),[month]:!!status.received};income.receivedDates={...(income.receivedDates||{})};income.dayOverrides={...(income.dayOverrides||{})};if(status.date)income.receivedDates[month]=status.date;else delete income.receivedDates[month];if(status.day!=null)income.dayOverrides[month]=status.day;else delete income.dayOverrides[month]}
   return cleanMonthState(snapshot)
  }
  if(row)return fresh();
  const created=fresh();
  const history=await check(db.from('budget_months').select('month_key,data').eq('home_code',home).lt('month_key',month).order('month_key',{ascending:false}));
  const newestByKind={expenses:new Map(),incomes:new Map()};
  for(const row of history||[]){
   const state=row?.data;
   for(const kind of ['expenses','incomes'])for(const item of state?.[kind]||[]){
    const id=String(item?.id??'');
    if(!id||newestByKind[kind].has(id))continue;
    newestByKind[kind].set(id,{item,sourceMonth:row.month_key,shouldGenerate:recurrenceOccurs(item,month,row.month_key)});
   }
  }
  for(const kind of ['expenses','incomes'])for(const {item,sourceMonth,shouldGenerate} of newestByKind[kind].values()){
   if(!shouldGenerate)continue;
   const copy=structuredClone(item);copy.recurrenceSourceId=String(item.recurrenceSourceId||item.id);
   if(kind==='expenses'){
    if(isHousingAdjustment(copy)||copy.autoHousingAdjustment||copy.autoAccountOperation||copy.accountOperation||copy.debtRepayment)continue;
    copy.paid=false;copy.paidMonths={[month]:false};copy.paidDates={};copy.dayOverrides={};copy.paidDatesJulien={};copy.paidDatesCarla={};copy.dayOverridesJulien={};copy.dayOverridesCarla={};copy.paidJulien=false;copy.paidCarla=false;copy.payments={};
    if(copy.paidDate&&String(copy.paidDate).startsWith(sourceMonth+'-'))delete copy.paidDate;
   }else{
    if(copy.autoHousingAdjustment||copy.name==='Ajustement frais logement')continue;
    copy.receivedMonths={[month]:false};copy.receivedDates={};copy.dayOverrides={};
   }
   if(copy.variableAmount)copy.amountEstimated=true;else delete copy.amountEstimated;
   created[kind].push(copy);
  }
  await saveState(created,month);
  return cleanMonthState(created);
 }
 async function loadFutureSnapshots(fromMonth){
  return check(db.from('budget_months').select('month_key,data').eq('home_code',home).gt('month_key',fromMonth).order('month_key',{ascending:true}));
 }
 async function saveRealBalance(date,person,value){
  const personne=person==='J'?'julien':'carla';
  await check(db.from('soldes_reels').upsert([{home_code:home,personne,date_solde:date,montant:value}],{onConflict:'home_code,personne,date_solde'}));
 }
 async function saveState(state,month){
  await check(db.from('foyers').upsert([{code:home,nom:home}],{onConflict:'code'}));
  const meta={...state};delete meta.incomes;delete meta.expenses;delete meta.realBalances;delete meta.reimbursements;
  // Le snapshot complet (et sa clé month_key) rend les montants strictement propres au mois.
  const income_receipts=Object.fromEntries((state.incomes||[]).filter(i=>!i.autoHousingAdjustment&&i.name!=='Ajustement frais logement').map(i=>[String(i.id),{received:!!i.receivedMonths?.[month],date:i.receivedDates?.[month]||null,day:i.dayOverrides?.[month]??null}]));
  await check(db.from('budget_months').upsert([{home_code:home,month_key:month,month,data:structuredClone(state),state_meta:meta,income_receipts}],{onConflict:'home_code,month_key'}));
 }
 return {loadState,saveState,saveRealBalance,loadFutureSnapshots};
}
function recurringIdentity(item){return String(item?.recurrenceSourceId||item?.id||'')}
function recurringItemPaid(item,kind,month){if(kind==='income')return autoIncomeReceived(item,month)||!!item.receivedMonths?.[month];return !!(item.paidMonths?.[month]??item.paid)||!!item.paidJulien||!!item.paidCarla||isPaid(item,month)}
async function propagateRecurringItem(kind,sourceItem,sourceMonth,{deleteItem=false,removeFuture=false}={}){
 const collection=kind==='income'?'incomes':'expenses',id=recurringIdentity(sourceItem);if(!id)return;
 await saveQueue.catch(()=>{});
 let targets=[];
 if(testMode){for(const [month,state] of testMonthData)if(month>sourceMonth)targets.push({month,state:structuredClone(state),test:true})}
 else if(repository){targets=(await repository.loadFutureSnapshots(sourceMonth)||[]).map(row=>({month:row.month_key,state:cleanMonthState(row.data),test:false}))}
 const reserved=new Set(['id','recurrenceSourceId','paid','paidMonths','paidDates','paidDate','dayOverrides','paidJulien','paidCarla','paidDatesJulien','paidDatesCarla','dayOverridesJulien','dayOverridesCarla','payments','receivedMonths','receivedDates','amountEstimated']);
 for(const target of targets){let state=target.state;state[collection]=Array.isArray(state[collection])?state[collection]:[];let index=state[collection].findIndex(item=>recurringIdentity(item)===id||String(item?.id||'')===id);if(index<0)continue;let occurrence=state[collection][index];if(recurringItemPaid(occurrence,kind,target.month))continue;
  if(deleteItem||removeFuture){state[collection].splice(index,1)}else{const next={...occurrence};for(const key of new Set([...Object.keys(next),...Object.keys(sourceItem)])){if(reserved.has(key))continue;if(Object.prototype.hasOwnProperty.call(sourceItem,key))next[key]=structuredClone(sourceItem[key]);else delete next[key]}next.id=occurrence.id;next.recurrenceSourceId=id;state[collection][index]=next}
  if(target.test)testMonthData.set(target.month,cleanMonthState(state));else await repository.saveState(cleanMonthState(state),target.month);
 }
}
function validDay(x){let n=Number(x);return Number.isInteger(n)&&n>=1&&n<=31?n:null}
async function connectSupabase(){
 settings={url:document.getElementById('sbUrl')?.value.trim().replace(/\/$/, '')||settings.url,key:document.getElementById('sbKey')?.value.trim()||settings.key,code:testMode?'FOYER_TEST':(document.getElementById('homeCode')?.value.trim()||settings.code)};
 if(!settings.url||!settings.key||!settings.code){toast('Complétez URL, clé publique et code de foyer');return}
 try{persistSettings();if(!window.supabase)throw new Error('Librairie indisponible. Vérifiez Internet.');client=window.supabase.createClient(settings.url,settings.key);repository=makeRepository(client,settings.code);showConnection('Connexion…','warn');await load();const status=document.getElementById('syncStatus');if(status)status.textContent='Connecté · foyer '+settings.code;toast('Connexion Supabase réussie')}
 catch(err){repository=null;showConnection('Connexion/chargement impossible : '+(err.message||'vérifiez SQL, réseau et RLS.'),'error');toast('Erreur Supabase : '+(err.message||'voir le message'))}
}
function localLegacyMonths(){let raw=JSON.parse(localStorage.getItem('budgetApp')||'{}');return Object.entries(raw).filter(([k,v])=>/^\d{4}-\d{2}$/.test(k)&&v&&typeof v==='object').sort(([a],[b])=>a.localeCompare(b))}
async function importLocalData(){if(localStorage.getItem('budgetImported:'+settings.code)){toast('Import local déjà effectué pour ce foyer');return}if(!repository||!client){toast('Connectez d’abord Supabase');return}if(testMode){toast('Import désactivé en mode test');return}let months;try{months=localLegacyMonths()}catch(e){toast('Données locales illisibles');return}if(!months.length){toast('Aucune donnée locale à importer');return}if(!confirm(`Importer ${months.length} mois de données locales dans le foyer ${settings.code} ? Cette action écrira dans Supabase.`))return;try{for(const [mk,raw] of months){let imported=migrateMonth(structuredClone(raw),mk);await repository.saveState(imported,mk)}localStorage.setItem('budgetImported:'+settings.code,new Date().toISOString());await load();toast(`Import terminé : ${months.length} mois`)}catch(err){showConnection('Import interrompu : '+(err.message||'erreur réseau/policy')+'. Les mois déjà traités restent importés.','error');toast('Import incomplet — voir le message')}}

function exportMonth(){let blob=new Blob([JSON.stringify({month:monthKey,...data},null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`budget-${monthKey}.json`;a.click();URL.revokeObjectURL(a.href)}