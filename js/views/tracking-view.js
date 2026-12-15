'use strict';
function detectOverdraftPeriods(points, events, person, startDay = 0) {
  const key = person === 'J' ? 'julien' : 'carla',
    last = points.length - 1,
    start = Math.max(0, Math.min(last, Number(startDay) || 0)),
    ordered = (events || []).filter(e => !e.ledgerOnly && e.person === person && Number.isFinite(
      Number(e.amount))).sort((a, b) => (Number(a.plotDay) || 0) - (Number(b.plotDay) || 0) || (
      Number(a.order) || 0) - (Number(b.order) || 0)),
    periods = [];
  let active = null;
  for (let day = start; day <= last; day++) {
    const balance = points[day]?.[key];
    if (balance === null || balance === undefined || !Number.isFinite(Number(balance))) {
      if (active) {
        periods.push(active);
        active = null
      }
      continue
    }
    const previous = day > 0 ? Number(points[day - 1]?.[key]) : Number(balance),
      todayEvents = ordered.filter(e => Number(e.plotDay) === day);
    if (!active && Number(balance) < 0) {
      let running = Number.isFinite(previous) ? previous : Number(balance),
        trigger = null;
      for (const event of todayEvents) {
        const next = running + Number(event.amount);
        if (running >= 0 && next < 0) {
          trigger = event;
          break
        }
        running = next
      }
      active = {
        person,
        day,
        entryBalance: Number(balance),
        trigger: trigger?.name || (day === start ? 'Solde déjà négatif' : 'Flux du jour'),
        minBalance: Number(balance),
        minDay: day,
        returnDay: null
      }
    }
    if (active) {
      if (Number(balance) < active.minBalance) {
        active.minBalance = Number(balance);
        active.minDay = day
      }
      if (Number(balance) >= 0) {
        active.returnDay = day;
        periods.push(active);
        active = null
      }
    }
  }
  if (active) periods.push(active);
  return periods
}

function trackingView() {
  let pr = trackingProjection(),
    chartBalances = accountEvolutionBalancesAtToday(),
    ledger = trackingLedger(trackingPersonFilter),
    settlementFreeLedger = trackingLedger(trackingPersonFilter, monthKey, {
      excludeSettlementLines: true
    }),
    paid = settlementFreeLedger.totals.paid,
    remaining = settlementFreeLedger.totals.remaining,
    paidPeople = trackingExpensePaidTotals(),
    reimbursementTotals = trackingReimbursementTotals(),
    reimbursed = trackingPersonFilter === 'Toutes' ? reimbursementTotals.reimbursed :
    reimbursementTotals.people[trackingPersonFilter].reimbursed,
    toReimburse = trackingPersonFilter === 'Toutes' ? reimbursementTotals.toReimburse :
    reimbursementTotals.people[trackingPersonFilter].toReimburse,
    reimbursementDisplay = trackingReimbursementDisplayTotals();
  let candidatePeople = trackingPersonFilter === 'J' ? ['J'] : trackingPersonFilter === 'C' ? [
    'C'] : ['J', 'C'],
    chartProjection = accountEvolutionProjection(),
    eligiblePeople = candidatePeople.filter(person => {
      let key = person === 'J' ? 'julien' : 'carla',
        v = pr.points[pr.anchor]?.[key];
      return v !== null && v !== undefined && Number.isFinite(Number(v))
    }),
    overdrafts = eligiblePeople.flatMap(person => detectOverdraftPeriods(chartProjection.points,
      chartEvents(person, 'balance'), person, Math.max(pr.anchor, pr.today))).sort((a, b) => a.day -
      b.day),
    alert = overdrafts.length ? `<div class="tracking-overdraft" role="status"><strong>Risque de découvert · ${overdrafts.length} passage${overdrafts.length>1?'s':''}</strong><div class="tracking-overdraft-list">${overdrafts.map(x=>{let who=x.person==='J'?'Julien':'Carla',cls=x.person==='J'?'julien':'carla',date=d=>chartLedgerDateLabel(`${monthKey}-${String(d).padStart(2,'0')}`).replace(/^[^ ]+ /,'');return `<article class="overdraft-item ${cls}"><div class="overdraft-head"><span class="overdraft-person">${who}</span><span class="overdraft-date">${date(x.day)}${x.returnDay?` → ${date(x.returnDay)}`:' · non résorbé'}</span></div><div class="overdraft-trigger">${esc(x.trigger||'Flux du jour')}</div><div class="overdraft-values"><span>À l’entrée <b>${eur(x.entryBalance)}</b></span><span>Point bas <b>${eur(x.minBalance)} · ${date(x.minDay)}</b></span></div></article>`}).join('')}</div></div>` : eligiblePeople.length ?
    `<div class="tracking-overdraft safe" role="status"><strong>Aucun découvert simulé</strong><span>sur la période après le solde réel enregistré.</span></div>` : `<div class="tracking-overdraft safe" role="status"><strong>Simulation indisponible</strong><span>Saisissez un solde réel pour le compte affiché afin de suivre son risque de découvert.</span></div>`,
    lastJ = latestRealBalance('J'),
    lastC = latestRealBalance('C'),
    balanceLine = (who, last) => last ? `Dernier solde Julien : <b>${eur(last.value)}</b> · ${last.date.slice(8,10)}/${last.date.slice(5,7)}/${last.date.slice(0,4)}` : `Aucun solde Julien enregistré`,
    balanceLineC = (last) => last ? `Dernier solde Carla : <b>${eur(last.value)}</b> · ${last.date.slice(8,10)}/${last.date.slice(5,7)}/${last.date.slice(0,4)}` : `Aucun solde Carla enregistré`;
  return `<div class="tracking-mobile"><div class="eyebrow">Dépenses et trésorerie</div><h1 class="hero">Suivi <em>du mois.</em></h1><div class="sectionhead"><h2>${esc(monthName(monthKey))} · à date</h2></div>${trackingPersonSegments()}<div class="sectionhead"><h2>Solde du compte</h2></div><div class="tracking-balance-overdraft-layout"><div class="tracking-balance-column"><article class="card wide forecast-card"><div class="account-fields">${(trackingPersonFilter==='J'||trackingPersonFilter==='Toutes')?`<div class="account-box j"><label class="person-color julien-text" for="balanceJulien">Julien · solde (€)</label><div class="balance-input-row"><input id="balanceJulien" data-account-balance="J" type="text" inputmode="decimal" autocomplete="off" placeholder="Saisir le solde réel" value="${chartBalances.J===null?'':esc(chartBalances.J)}"><button type="button" class="btn secondary balance-sign-toggle" data-balance-sign="J" aria-label="Changer le signe du solde de Julien" title="Changer le signe">+/−</button></div><div class="person-status">${balanceLine('J',lastJ)}</div></div>`:''}${(trackingPersonFilter==='C'||trackingPersonFilter==='Toutes')?`<div class="account-box c"><label class="person-color carla-text" for="balanceCarla">Carla · solde (€)</label><div class="balance-input-row"><input id="balanceCarla" data-account-balance="C" type="text" inputmode="decimal" autocomplete="off" placeholder="Saisir le solde réel" value="${chartBalances.C===null?'':esc(chartBalances.C)}"><button type="button" class="btn secondary balance-sign-toggle" data-balance-sign="C" aria-label="Changer le signe du solde de Carla" title="Changer le signe">+/−</button></div><div class="person-status">${balanceLineC(lastC)}</div></div>`:''}</div></article><p class="note tracking-balance-explanation">Solde réel enregistré à la date du jour. Chaque saisie est conservée comme ancrage daté ; la courbe se recale sur ce montant et conserve l’historique des précédentes saisies.${testDateKey?` (date de test : ${dateInputToday()})`:''}</p></div><article class="card wide tracking-alert-card">${alert}</article></div><div class="sectionhead"><h2>Dépenses</h2></div><div class="grid summary-grid"><div class="tracking-payment-grid"><article class="card summary-tile tracking-pair-card"><div class="value tracking-total ${trackingPersonFilter==='J'?'person-color julien-text':trackingPersonFilter==='C'?'person-color carla-text':''}">${breakdownButton(paid,'tracking',trackingPersonFilter==='Toutes'?'Total':trackingPersonFilter,'paid')}</div><section class="tracking-pair-section"><div class="label">Déjà payé</div><div class="tracking-split"><span class="person-color julien-text">Julien · ${breakdownButton(paidPeople.J,'tracking','J','paid')}</span><span class="person-color carla-text">Carla · ${breakdownButton(paidPeople.C,'tracking','C','paid')}</span></div></section><section class="tracking-pair-section tracking-reimbursement-section"><div class="label">Déjà remboursé</div><div class="tracking-split"><span class="person-color julien-text">Julien ${breakdownSignedButton(reimbursementDisplay.reimbursed.J,'tracking','J','reimbursed')}</span><span class="person-color carla-text">Carla ${breakdownSignedButton(reimbursementDisplay.reimbursed.C,'tracking','C','reimbursed')}</span></div></section><section class="tracking-pair-section"><div class="label tracking-italic">Total payé + remboursement</div><div class="tracking-split tracking-italic"><span class="person-color julien-text">Julien · ${eur(paidPeople.J+reimbursementDisplay.reimbursed.J)}</span><span class="person-color carla-text">Carla · ${eur(paidPeople.C+reimbursementDisplay.reimbursed.C)}</span></div></section></article><article class="card summary-tile tracking-pair-card"><div class="value tracking-total ${trackingPersonFilter==='J'?'person-color julien-text':trackingPersonFilter==='C'?'person-color carla-text':''}">${breakdownButton(remaining,'tracking',trackingPersonFilter==='Toutes'?'Total':trackingPersonFilter,'remaining')}</div><section class="tracking-pair-section"><div class="label">Reste à payer</div><div class="tracking-split"><span class="person-color julien-text">Julien · ${breakdownButton(trackingExpenseRemainingTotals().J,'tracking','J','remaining')}</span><span class="person-color carla-text">Carla · ${breakdownButton(trackingExpenseRemainingTotals().C,'tracking','C','remaining')}</span></div></section><section class="tracking-pair-section tracking-reimbursement-section"><div class="label">Reste à rembourser</div><div class="tracking-split"><span class="person-color julien-text">Julien ${breakdownSignedButton(reimbursementDisplay.pending.J,'tracking','J','toReimburse')}</span><span class="person-color carla-text">Carla ${breakdownSignedButton(reimbursementDisplay.pending.C,'tracking','C','toReimburse')}</span></div></section><section class="tracking-pair-section"><div class="label tracking-italic">Total payé + remboursement</div><div class="tracking-split tracking-italic"><span class="person-color julien-text">Julien · ${eur(trackingExpenseRemainingTotals().J+reimbursementDisplay.pending.J)}</span><span class="person-color carla-text">Carla · ${eur(trackingExpenseRemainingTotals().C+reimbursementDisplay.pending.C)}</span></div></section></article></div></div><div class="sectionhead"><h2>Évolution des comptes</h2><div class="sectionhead-actions"><button type="button" class="btn secondary suivi-julien" data-open-account-evolution="J">Suivi Julien</button><button type="button" class="btn secondary suivi-carla" data-open-account-evolution="C">Suivi Carla</button><button type="button" class="btn secondary" data-open-month-operations>Relevé du mois</button></div></div><div class="card wide chart-card">${chartMarkup(true)}</div><div class="sectionhead"><h2>Dépenses cumulées</h2></div><div class="card wide chart-card">${spendingChartMarkup(true)}</div><p class="note">Les modales des courbes sont consultatives. Les paiements multiples conservent leurs dates et montants individuels.</p></div>`
}
