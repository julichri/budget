'use strict';

function suiviDailyCurveDay(value, month, fallbackDay) {
 const validDate = /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && String(value).slice(0, 7) === month;
 const candidate = validDate ? Number(String(value).slice(8, 10)) : Number(fallbackDay);
 return Number.isInteger(candidate) && candidate >= 1 ? Math.min(candidate, new Date(...month.split('-').map(Number), 0).getDate()) : 1;
}

// Flux réels: encaissements/paiements marqués comme tels et datés réellement.
// Flux prévus: reste dû / revenu non reçu à son jour théorique.
function buildSuiviDailyCurve(k, state, helpers) {
 const days = new Date(...k.split('-').map(Number), 0).getDate();
 const flows = {incomePaid:Array(days+1).fill(0), incomePlanned:Array(days+1).fill(0), expensePaid:Array(days+1).fill(0), expensePlanned:Array(days+1).fill(0)};
 const add = (series, day, amount) => { const d=Math.max(1,Math.min(days,Number(day)||1)); flows[series][d]+=Number(amount)||0; };
 for (const income of state.incomes || []) {
  if (!helpers.activeIncomeInMonth(income,k)) continue;
  const amount=Math.max(0,Number(income.amount)||0), received=income.receivedMonths?.[k]===true;
  const due=suiviDailyCurveDay('',k,helpers.incomeDay(income,k)||income.dayOverrides?.[k]||income.day);
  const actual=suiviDailyCurveDay(income.receivedDates?.[k],k,helpers.incomePaidDay(income,k)||due);
  add(received?'incomePaid':'incomePlanned',received?actual:due,amount);
 }
 for (const expense of helpers.expenseItemsForMonth(k)) {
  const amount=Math.max(0,Number(expense.amount)||0); if (!amount) continue;
  const paidTotal=Math.min(amount,Math.max(0,Number(helpers.paidAmount(expense,k))||0));
  let paidLeft=paidTotal;
  if (expense.mode==='Multiple' && !helpers.isParts(expense)) {
   for (const payment of helpers.paymentsFor(expense,k)) {
    if (paidLeft<=0) break;
    const value=Math.min(paidLeft,Math.max(0,Number(payment.amount)||0)); if (!value) continue; paidLeft-=value;
    const date=helpers.dateKey(payment.date), day=suiviDailyCurveDay(date,k,helpers.paidDateFor(expense,k)||helpers.effectiveExpenseDay(expense,k));
    add('expensePaid',day,value);
   }
  } else if (paidTotal>0 && helpers.isParts(expense)) {
   const [julien,carla]=helpers.shares(expense,k);
   for (const [who,checked,share] of [['Julien',expense.paidJulien,julien],['Carla',expense.paidCarla,carla]]) {
    if (!checked || share<=0) continue;
    const paidDate=helpers.paidDateFor(expense,k,who);
    const day=suiviDailyCurveDay(paidDate,k,helpers.effectiveExpenseDay(expense,k,who)||helpers.expenseDay(expense)||1);
    add('expensePaid',day,Math.min(share,paidTotal));
   }
  } else if (paidTotal>0) {
   const paidDate=helpers.paidDateFor(expense,k);
   const day=suiviDailyCurveDay(paidDate,k,helpers.effectiveExpenseDay(expense,k)||helpers.expenseDay(expense)||1);
   add('expensePaid',day,paidTotal);
  }
  const remaining=Math.max(0,amount-paidTotal);
  if (remaining>.005) {
   const dueDay=helpers.theoreticalExpenseDay(expense,k) || helpers.effectiveExpenseDay(expense,k) || helpers.expenseDay(expense) || 1;
   add('expensePlanned',dueDay,remaining);
  }
 }
 const points=[]; let incomePaid=0,incomePlanned=0,expensePaid=0,expensePlanned=0;
 for(let day=1;day<=days;day++){
  incomePaid+=flows.incomePaid[day]; incomePlanned+=flows.incomePlanned[day]; expensePaid+=flows.expensePaid[day]; expensePlanned+=flows.expensePlanned[day];
  points.push({day,incomePaid,incomeProjected:incomePaid+incomePlanned,expensePaid,expenseProjected:expensePaid+expensePlanned,netActual:incomePaid-expensePaid,netProjected:incomePaid+incomePlanned-expensePaid-expensePlanned});
 }
 return {days,points,flows};
}

function suiviDailyCurveMarkup(model, k) {
 const root=document.querySelector('[data-suivi-monthly-curve]'); if(!root)return;
 const {days,points}=model, W=820,H=300,L=58,R=15,T=20,B=39, innerW=W-L-R,innerH=H-T-B;
 const values=points.flatMap(p=>[p.incomePaid,p.incomeProjected,p.expensePaid,p.expenseProjected,p.netProjected]);
 const low=Math.min(0,...values),high=Math.max(1,...values),pad=Math.max(1,(high-low)*.1),min=low-pad,max=high+pad;
 const x=d=>L+(d-1)*innerW/Math.max(1,days-1),y=v=>T+(max-v)/(max-min)*innerH;
 const fmt=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:0});
 const line=(key,cls)=>`<path class="suivi-curve-line ${cls}" d="${points.map((p,i)=>`${i?'L':'M'}${x(p.day).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ')}"/>`;
 const ticks=[min,(min+max)/2,max], xTicks=[1,Math.ceil(days/4),Math.ceil(days/2),Math.ceil(days*3/4),days].filter((d,i,a)=>a.indexOf(d)===i);
 const latest=points.at(-1);
 root.innerHTML=`<div class="suivi-curve-chart-wrap"><svg class="suivi-curve-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Flux cumulés jour par jour du ${days} jours de ${esc(monthName(k))}"><g>${ticks.map(v=>`<line class="suivi-curve-grid" x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}"/><text class="suivi-curve-axis" x="${L-8}" y="${y(v)+4}" text-anchor="end">${esc(fmt.format(v))} €</text>`).join('')}${xTicks.map(d=>`<text class="suivi-curve-axis" x="${x(d)}" y="${H-12}" text-anchor="middle">${d}</text>`).join('')}${line('incomePaid','income actual')}${line('incomeProjected','income forecast')}${line('expensePaid','expense actual')}${line('expenseProjected','expense forecast')}${line('netProjected','net forecast')}${points.map(p=>`<circle class="suivi-curve-dot income ${p.day===1?'actual':'forecast'}" cx="${x(p.day)}" cy="${y(p.incomeProjected)}" r="2"><title>Jour ${p.day} · Revenus prévus cumulés ${esc(eur(p.incomeProjected))}</title></circle>`).join('')}</g></svg></div><div class="suivi-curve-legend"><span><i class="income"></i>Revenus reçus · cumul</span><span><i class="income forecast"></i>Revenus prévus · cumul</span><span><i class="expense"></i>Dépenses payées · cumul</span><span><i class="expense forecast"></i>Dépenses à payer · cumul</span><span><i class="net"></i>Net prévisionnel cumulé</span></div><p class="suivi-curve-note">Au ${days} : revenu reçu ${eur(latest.incomePaid)} · prévu ${eur(latest.incomeProjected)} ; dépenses payées ${eur(latest.expensePaid)} · prévues ${eur(latest.expenseProjected)}.</p>`;
}

function mountSuiviMonthlyCurve() {
 const view=document.getElementById('view'),layout=view?.querySelector('.suivi-balance-layout');
 if(!layout||view.querySelector('[data-suivi-monthly-curve]'))return;
 const card=document.createElement('article'); card.className='card suivi-monthly-curve';
 card.innerHTML='<div class="suivi-card-title"><div><div class="label">Flux cumulés · mois sélectionné</div><h2>Courbe du mois jour par jour</h2></div><span class="suivi-curve-period">Du 1er au dernier jour</span></div><div data-suivi-monthly-curve aria-live="polite"><div class="suivi-curve-empty">Chargement de la courbe…</div></div>';
 layout.insertAdjacentElement('afterend',card);
 try { suiviDailyCurveMarkup(buildSuiviDailyCurve(monthKey,data,{activeIncomeInMonth, incomeDay, incomePaidDay, expenseItemsForMonth, paidAmount, paymentsFor, isParts, shares, dateKey, paidDateFor, effectiveExpenseDay, expenseDay, theoreticalExpenseDay}),monthKey); }
 catch(error){ console.error('Courbe journalière du Suivi:',error); const root=card.querySelector('[data-suivi-monthly-curve]'); if(root)root.innerHTML='<div class="suivi-curve-empty">Impossible de calculer les flux du mois.</div>'; }
}
if(typeof module!=='undefined'&&module.exports){module.exports={buildSuiviDailyCurve,suiviDailyCurveDay};}
if(typeof document!=='undefined'&&typeof MutationObserver!=='undefined'){
 const suiviMonthlyCurveObserver=new MutationObserver(mountSuiviMonthlyCurve);
 suiviMonthlyCurveObserver.observe(document.getElementById('view'),{childList:true,subtree:true});
 mountSuiviMonthlyCurve();
}