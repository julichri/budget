'use strict';
function reimbursementLineSelection(line, byExpense, usedItemIds, from, to, k, alreadyReimbursed =
  false) {
  const signedLine = Number(line.retained) || 0;
  if (alreadyReimbursed) return {
    amount: 0,
    itemIds: [],
    canSelect: false
  };
  if (line.component === 'settlement-housing-adjustment') {
    const amount = Math.round(signedLine * 100) / 100;
    return {
      amount,
      itemIds: [String(line.id)],
      canSelect: Math.abs(amount) > 0.005
    }
  }
  const sourceFrom = signedLine < 0 ? to : from,
    pool = (byExpense.get(String(line.id)) || []).filter(item => item.from === sourceFrom && !
      usedItemIds.has(item.id)),
    targetCents = Math.round(Math.abs(signedLine) * 100),
    options = [];
  let allocated = 0;
  for (const item of pool) {
    const cents = Math.round((Number(item.amount) || 0) * 100);
    if (!cents || allocated + cents > targetCents + 1) continue;
    options.push(item);
    usedItemIds.add(item.id);
    allocated += cents
  }
  const sign = signedLine < 0 ? -1 : 1,
    amount = Math.round(options.reduce((sum, item) => sum + (Number(item.amount) || 0), 0) * 100) /
    100 * sign;
  return {
    amount,
    itemIds: options.map(item => item.id),
    canSelect: options.length > 0 && Math.abs(amount) > 0.005
  }
}

function homeMonthlyCards(summary, totals) {
  const personCard = (id, name, personClass) => {
    const balance = totals.balance[id],
      balanceClass = balance > 0 ? 'forecast-positive' : balance < 0 ? 'forecast-negative' :
      'home-neutral';
    return `<article class="home-person-card ${id==='J'?'julien':'carla'}"><header class="home-person-head"><span class="home-person-dot"></span><h3>${name}</h3><span class="home-person-kicker">Ce mois</span></header><section class="home-person-section"><div class="home-person-section-title">Revenus</div><div class="home-person-line"><span>Total</span><strong>${breakdownButton(summary.incomes[id]/100,'home',id,'monthIncome')}</strong></div><div class="home-person-line"><span>Déjà reçu</span><strong>${eur(totals.incomeReceived[id]/100)}</strong></div><div class="home-person-line remaining"><span>Reste à recevoir</span><strong>${eur(totals.remainingIncome[id]/100)}</strong></div></section><section class="home-person-section"><div class="home-person-section-title">Dépenses</div><div class="home-person-line"><span>Total</span><strong>${breakdownButton(summary.people[id].total/100,'home',id,'monthExpenses')}</strong></div><div class="home-person-line"><span>Déjà payé</span><strong>${eur(totals.expensesPaid[id]/100)}</strong></div><div class="home-person-line remaining"><span>Reste à payer</span><strong>${eur(totals.remainingExpenses[id]/100)}</strong></div></section><footer class="home-person-balance"><span>Solde fin de mois</span><strong class="${balanceClass}">${eur(balance/100)}</strong><small>Total revenus − total dépenses</small></footer></article>`
  };
  return `<section class="home-people-grid" aria-label="Totaux mensuels par personne">${personCard('J','Julien','julien')}${personCard('C','Carla','carla')}</section>`;
}

function reimbursementsView() {
  const net = settlement(monthKey, true).net || 0,
    from = net >= 0 ? 'C' : 'J',
    to = from === 'C' ? 'J' : 'C',
    direction = net > 0 ? 'Carla doit à Julien' : net < 0 ? 'Julien doit à Carla' : 'À jour';
  const lines = settlementSourceLines(monthKey, net < 0 ? -1 : 1, true),
    due = ['C', 'J'].flatMap(debtor => reimbursementDueItems(debtor, monthKey, null, true)),
    byExpense = new Map(),
    usedItemIds = new Set(),
    active = reimbursementSources(monthKey).filter(r => r.reimbursedMonths?.[monthKey] !== false);
  for (const item of due) {
    const key = String(item.expenseId);
    if (!byExpense.has(key)) byExpense.set(key, []);
    byExpense.get(key).push(item)
  }
  let legacyRemaining = Math.round(active.filter(r => !Array.isArray(r.itemIds) && r.from === from)
    .reduce((sum, r) => sum + Math.abs(Number(r.amount) || 0), 0) * 100);
  const sourceRows = lines.map(line => {
    const itemLinked = reimbursementLineLinked(line, active, monthKey),
      lineIsDebtSource = Math.sign(Number(line.retained) || 0) === Math.sign(net),
      payerMatches = String(line.party || '').includes(payerName(to));
    let legacyCovered = false;
    if (!itemLinked && lineIsDebtSource && payerMatches && legacyRemaining > 0) {
      const covered = Math.min(legacyRemaining, Math.round(Math.abs(Number(line.retained) ||
        0) * 100));
      legacyRemaining -= covered;
      legacyCovered = covered > 0
    }
    const reimbursed = itemLinked || legacyCovered;
    if (reimbursed) return '';
    const selection = reimbursementLineSelection(line, byExpense, usedItemIds, from, to,
        monthKey, false),
      amount = selection.amount,
      canSelect = selection.canSelect,
      itemIds = selection.itemIds,
      state = String(line.status || '');
    return `<label class="reimbursement-source-row ${canSelect?'selectable':'unselectable'}" data-reimbursement-row><input type="checkbox" name="reimbursement-source" value="${esc(line.id??'')}" data-item-ids="${esc(JSON.stringify(itemIds))}" data-source-amount="${amount}" ${canSelect?'':'disabled'}><span class="reimbursement-source-copy"><b>${esc(line.name||'Dépense')}</b><small>${esc(line.party||'—')} · ${esc(state)}</small></span><strong>${eur(line.retained||0)}</strong>${canSelect?`<small class="reimbursement-source-eligible">À sélectionner · ${eur(amount)}${state==='À venir'?' · non payé':''}</small>`:''}</label>`
  }).join('');
  const historyDetails = new Map();
  for (const item of due) {
    const sourceLine = lines.find(line => String(line.id) === String(item.expenseId) && Math.sign(
      Number(line.retained) || 0) === (Math.sign(net) || 1));
    if (sourceLine) historyDetails.set(String(item.id), {
      label: item.name || sourceLine.name || 'Dépense',
      amount: Math.abs(Number(item.amount) || 0)
    })
  }
  for (const line of lines.filter(item => item.component === 'settlement-housing-adjustment'))
    historyDetails.set(String(line.id), {
      label: line.name || 'Ajustement logement',
      amount: Math.abs(Number(line.retained) || 0)
    });
  const records = active.map(source => {
    const ids = Array.isArray(source.itemIds) ? source.itemIds : [],
      details = ids.map(id => {
        const found = historyDetails.get(String(id));
        if (found) return found;
        for (const debtor of ['C', 'J']) {
          const item = reimbursementDueItems(debtor, monthKey, source.id, true).find(
            candidate => String(candidate.id) === String(id));
          if (item) return {
            label: item.name || 'Dépense',
            amount: Math.abs(Number(item.amount) || 0)
          }
        }
        return null
      }).filter(Boolean),
      detailMarkup = details.length ? `<ul class="reimbursement-history-details">${details.map(item=>`<li><span>${esc(item.label)}</span><strong>${eur(item.amount)}</strong></li>`).join('')}</ul>` : `<ul class="reimbursement-history-details"><li><span>Source antérieure non détaillée</span><strong>${eur(Math.abs(Number(source.amount)||0))}</strong></li></ul>`;
    return `<article class="reimbursement-history-row"><div class="reimbursement-history-main"><span><b>${esc(source.date||source.reimbursementDate||'Date inconnue')}</b><small>${esc(payerName(source.from||source.reimbursementFrom))} → ${esc(payerName(source.to||(source.reimbursementFrom==='C'?'J':'C')))}</small></span><strong>${eur(Math.abs(Number(source.amount)||0))}</strong></div>${detailMarkup}<button class="danger" type="button" data-cancel-reimbursement="${esc(source.id)}">Annuler</button></article>`
  }).join('');
  return `<div class="eyebrow">Gestion de la dette partagée</div><h1 class="hero"><em>Remboursements.</em></h1><article class="card reimbursement-debt-summary"><div><span>Dette partenaire · détail des sources</span><small>${direction} · ${monthName(monthKey)}</small></div><strong>${eur(Math.abs(net))}</strong></article><p class="reimbursement-page-note">Les sources ci-dessous utilisent le même calcul et la même liste que le détail affiché dans l’Accueil. Sélectionnez les éléments disponibles à rembourser ; le montant est calculé automatiquement. Les sources à venir peuvent aussi être remboursées avant leur paiement.</p><section class="card wide reimbursement-management"><div class="sectionhead"><h2>Sources de la dette</h2><span class="small">${esc(payerName(from))} rembourse ${esc(payerName(to))}</span></div><form id="reimbursementRecordForm"><div class="reimbursement-source-tools"><button class="btn secondary" type="button" data-reimbursement-select-all>Tout sélectionner</button></div><div class="reimbursement-source-list">${sourceRows||'<div class="reimbursement-empty">Aucune source de dette non remboursée pour ce mois.</div>'}</div><div class="reimbursement-total"><span>Total sélectionné</span><strong data-reimbursement-total>0,00 €</strong><small data-reimbursement-validation role="status"></small></div><div class="reimbursement-record-controls"><label>Date du remboursement<input type="date" name="date" required value="${dateInputToday()}"></label><button class="btn" type="submit" disabled>Enregistrer le remboursement</button></div></form></section><section class="card wide reimbursement-history"><div class="sectionhead"><h2>Historique des remboursements</h2></div>${records||'<div class="sub">Aucun remboursement enregistré ce mois-ci.</div>'}</section>`
}

function breakdownSignedButton(amount, scope, person, key) {
  const sign = amount < 0 ? '−' : amount > 0 ? '+' : '';
  return `<button type="button" class="amount-drilldown" data-breakdown="${scope}|${person}|${key}" aria-label="Voir le détail ${esc(key)} · ${esc(person==='J'?'Julien':'Carla')} · ${sign}${eur(Math.abs(amount))}">${sign}${eur(Math.abs(amount))}</button>`
}

function drillModal(scope, person, key) {
  let lines = [],
    target = 0,
    title = '';
  if (scope === 'home') {
    const list = expenseItemsForMonth();
    const people = person === 'Total' ? ['J', 'C'] : [person],
      names = {
        advance: 'Dépenses payées · Total',
        leftAdvance: 'Dépenses à payer · Total',
        personal: 'Dépenses · Personnel',
        paidPersonal: 'Dépenses payées · Personnel',
        leftPersonal: 'Dépenses à payer · Personnel',
        partnerAdvance: 'Avances · Pour partenaire',
        leftPartner: 'À payer · Pour partenaire',
        income: 'Revenus',
        expense: 'Dépenses · Total'
      };
    title = names[key] || (key === 'expenseTotal' ? 'Dépenses · part attribuée' : 'Détail');
    if (key === 'expenseTotal') {
      const list = expenseItemsForMonth();
      if (person === 'Total' || person === 'J' || person === 'C') {
        for (const id of (person === 'Total' ? ['J', 'C'] : [person])) {
          const idx = id === 'J' ? 0 : 1,
            who = id === 'J' ? 'Julien' : 'Carla';
          for (const e of list) {
            const sh = shares(e, monthKey),
              value = Math.round(Math.max(0, Number(sh[idx]) || 0) * 100) / 100;
            if (value > 0) lines.push({
              id: e.id,
              component: `personal:${id}`,
              name: e.name || 'Dépense',
              gross: Math.abs(Number(e.amount) || 0),
              retained: value,
              party: `${who} · Personnel`,
              status: isPaid(e, monthKey) ? 'Payé' : 'À payer',
              category: String(e.category || '').trim()
            })
          }
        }
        if (person === 'C' || person === 'Total') {
          for (const e of list) {
            const amount = Number(e.amount) || 0;
            if (amount <= 0 || e.debtRepayment) continue;
            const state = isPaid(e, monthKey) ? 'paid' : 'unpaid';
            for (const id of ['J', 'C']) {
              const payer = e.payer === 'C' ? 'C' : e.payer === 'J' ? 'J' : null,
                partnerOwner = id === 'J' ? 'Carla' : 'Julien';
              let value = 0;
              if (e.owner === 'Commun' && e.settlementMode === 'avance' && e.shareMode ===
                'prorata' && payer === id && e.shareJulien !== null && e.shareJulien !==
                undefined && Number.isFinite(Number(e.shareJulien))) {
                const pct = Number(e.shareJulien),
                  partnerPct = id === 'J' ? 100 - pct : pct;
                value = Math.round(amount * partnerPct * 100) / 10000
              } else if (e.owner === partnerOwner && payer === id) value = Math.round(amount *
                100) / 100;
              if (value > 0) lines.push({
                id: e.id,
                component: `partner:${id}:${state}`,
                name: e.name || 'Dépense',
                gross: amount,
                retained: value,
                party: `${payerName(payer)} · ${partnerOwner} · Pour partenaire`,
                status: state === 'paid' ? 'Payé' : 'À payer',
                category: String(e.category || '').trim()
              })
            }
          }
        }
      }
      target = lines.reduce((n, x) => n + Math.round((Number(x.retained) || 0) * 100), 0) / 100;
    } else if (key === 'debt') {
      const net = settlement(monthKey, true).net || 0;
      title = 'Dette partenaire · détail des sources';
      // Conserver le signe des avances nettes, remboursements et ajustement logement pour réconcilier exactement le règlement.
      lines = settlementSourceLines(monthKey, net < 0 ? -1 : 1, true);
      target = Math.abs(net);
    } else if (key === 'monthExpenses') {
      title = 'Dépenses · Totaux du mois';
      const summary = homeMonthlyTotals(monthKey),
        ids = person === 'Total' ? ['J', 'C'] : [person];
      if (person === 'Total') {
        for (const e of summary.expenses) {
          const cents = Math.max(0, Math.round((Number(e.amount) || 0) * 100));
          if (cents) lines.push({
            id: e.id,
            component: 'month-expense',
            name: e.name || 'Dépense',
            gross: cents / 100,
            retained: cents / 100,
            party: `${e.owner||e.split||'Concernés'}`,
            status: isPaid(e, monthKey) ? 'Payé' : 'À payer',
            category: String(e.category || '').trim()
          })
        }
      } else {
        const id = person,
          idx = id === 'J' ? 0 : 1,
          who = id === 'J' ? 'Julien' : 'Carla';
        for (const e of summary.expenses) {
          const cents = Math.max(0, Math.round((Number(e.amount) || 0) * 100)),
            raw = shares(e, monthKey),
            j = Math.max(0, Math.min(cents, Math.round((Number(raw[0]) || 0) * 100))),
            value = id === 'J' ? j : cents - j;
          if (value) lines.push({
            id: e.id,
            component: `month-expense:${id}`,
            name: e.name || 'Dépense',
            gross: cents / 100,
            retained: value / 100,
            party: `${who} · ${e.owner||e.split||'Concernés'}`,
            status: isPaid(e, monthKey) ? 'Payé' : 'À payer',
            category: String(e.category || '').trim()
          })
        }
      }
      for (const id of ids) {
        const cents = summary.adjustment[id];
        lines.push({
          name: 'Ajustement logement',
          gross: Math.abs(cents) / 100,
          retained: cents / 100,
          party: `${id==='J'?'Julien':'Carla'} · Logement`,
          status: 'Ajustement calculé',
          category: 'Logement',
          housingAdjustment: true
        })
      }
      target = person === 'Total' ? summary.expenseTotal / 100 : summary.people[person].total / 100;
    } else if (key === 'monthIncome') {
      title = 'Revenus · Totaux du mois';
      const selected = (data.incomes || []).filter(i => !i.autoHousingAdjustment && i.name !==
        'Ajustement frais logement' && activeIncomeInMonth(i, monthKey) && (person === 'Total' ||
          i.person === person));
      for (const i of selected) lines.push({
        name: i.name || 'Revenu',
        gross: Number(i.amount) || 0,
        retained: Number(i.amount) || 0,
        party: i.person === 'C' ? 'Carla' : 'Julien',
        status: 'Revenu actif',
        kind: 'income',
        category: String(i.category || '').trim()
      });
      target = lines.reduce((n, x) => n + Math.round((Number(x.retained) || 0) * 100), 0) / 100;
    } else
      for (const id of people) {
        const who = id === 'J' ? 'Julien' : 'Carla',
          idx = id === 'J' ? 0 : 1;
        if (key === 'income') {
          let selected = (data.incomes || []).filter(i => !i.autoHousingAdjustment && i.name !==
            'Ajustement frais logement' && activeIncomeInMonth(i) && i.person === id);
          for (const i of selected) lines.push({
            name: i.name || 'Revenu',
            gross: Number(i.amount) || 0,
            retained: Number(i.amount) || 0,
            party: who,
            status: i.autoHousingAdjustment ? (autoIncomeReceived(i) ? 'Reçu' : 'À recevoir') :
              'Revenu actif',
            kind: 'income',
            category: String(i.category || '').trim()
          });
          continue;
        }
        if (key === 'expense' && person === 'Total') {
          // La dépense totale du foyer est une seule occurrence par ligne.
          if (id === 'J')
            for (const e of list) lines.push({
              id: e.id,
              component: 'home:expense',
              name: e.name || 'Dépense',
              gross: Math.abs(Number(e.amount) || 0),
              retained: Number(e.amount) || 0,
              party: `${payerName(e.payer)} · ${e.owner||e.split||'Concernés'}`,
              status: isPaid(e, monthKey) ? 'Payé' : 'À payer',
              category: String(e.category || '').trim()
            });
          continue;
        }
        if (key === 'partnerAdvance' || key === 'leftPartner') {
          const state = key === 'partnerAdvance' ? 'paid' : 'unpaid';
          for (const e of list) {
            let amount = Math.max(0, Number(e.amount) || 0);
            if (!amount || ((isPaid(e, monthKey) ? 'paid' : 'unpaid') !== state)) continue;
            let payer = e.payer === 'C' ? 'C' : e.payer === 'J' ? 'J' : null,
              partnerOwner = id === 'J' ? 'Carla' : 'Julien',
              value = null;
            if (e.owner === 'Commun' && e.settlementMode === 'avance' && e.shareMode ===
              'prorata' && payer === id && e.shareJulien !== null && e.shareJulien !== undefined &&
              Number.isFinite(Number(e.shareJulien))) {
              let pct = Number(e.shareJulien),
                partnerPct = id === 'J' ? 100 - pct : pct;
              value = Math.round(amount * partnerPct * 100)
            }
            if (e.owner === partnerOwner && payer === id) value = Math.round(amount * 10000);
            if (value !== null && value > 0) lines.push({
              id: e.id,
              component: `partner:${id}:${state}`,
              name: e.name || 'Dépense',
              gross: amount,
              retained: value / 10000,
              party: `${payerName(payer)} · ${partnerOwner} · Pour partenaire`,
              status: state === 'paid' ? 'Payé' : 'À payer',
              category: String(e.category || '').trim()
            });
          }
          continue;
        }
        for (const e of list) {
          const amount = Math.max(0, Number(e.amount) || 0),
            rawShares = shares(e),
            amountCents = Math.round(amount * 100),
            jCents = Math.max(0, Math.min(amountCents, Math.round(rawShares[0] * 100))),
            sh = [jCents / 100, (amountCents - jCents) / 100],
            by = paidByPerson(e),
            paidTotal = Math.min(amount, by.J + by.C),
            paidCents = Math.min(Math.round(paidTotal * 100), amountCents),
            paidJ = Math.min(Math.round(sh[0] * 100), amount ? Math.round(paidCents * sh[0] /
              amount) : 0),
            paidC = Math.min(Math.round(sh[1] * 100), paidCents - paidJ),
            paidOwn = isParts(e) ? Math.min(sh[idx], by[id]) : (id === 'J' ? paidJ : paidC) / 100;
          let retained = 0,
            gross = amount,
            status = isPaid(e, monthKey) ? 'Payé' : 'À payer',
            party = `${who} · ${e.owner||e.split||'Concernés'}`;
          if (key === 'advance') {
            if (isParts(e)) continue;
            for (const [paymentIndex, entry] of paidEntries(e, monthKey).entries()) {
              let payer = entry.payer === 'C' ? 'C' : 'J',
                value = Math.max(0, Number(entry.amount) || 0);
              if (payer !== id || value <= 0) continue;
              lines.push({
                id: e.id,
                component: `advance:${id}:${paymentIndex}`,
                name: e.name || 'Dépense',
                gross: value,
                retained: value,
                party: `${payerName(id)} · ${e.owner||e.split||'Concernés'}`,
                status: isPaid(e, monthKey) ? 'Payé' : (e.mode === 'Multiple' ?
                  'Partiellement payé' : 'Payé'),
                category: String(e.category || '').trim()
              })
            }
            continue;
          }
          if (key === 'leftAdvance') {
            if (isParts(e)) continue;
            let value = Math.max(0, amount - paidTotal),
              defaultPayer = e.payer === 'C' ? 'C' : 'J';
            if (defaultPayer === id && value > 0) lines.push({
              id: e.id,
              component: `leftAdvance:${id}`,
              name: e.name || 'Dépense',
              gross: value,
              retained: value,
              party: `${payerName(id)} · ${e.owner||e.split||'Concernés'}`,
              status: 'À payer',
              category: String(e.category || '').trim()
            });
            continue;
          }
          if (key === 'personal' || key === 'expense') {
            retained = sh[idx];
            party = `${who} · ${e.owner||e.split||'Concernés'}`
          } else if (key === 'paidPersonal') {
            retained = paidOwn;
            gross = Math.min(amount, paidAmount(e, monthKey));
            party = `${payerName(e.payer)} · part de ${who}`;
            status = paidOwn >= sh[idx] - .005 ? 'Payé' : paidOwn > 0 ? 'Partiellement payé' :
              'À payer'
          } else if (key === 'leftPersonal') {
            retained = Math.max(0, sh[idx] - paidOwn);
            gross = Math.max(0, amount - Math.min(amount, paidAmount(e, monthKey)));
            party = `${who} · ${e.owner||e.split||'Concernés'}`;
            status = retained > 0 ? 'À payer' : 'Payé'
          }
          if (retained > 0) lines.push({
            id: e.id,
            component: `home:${key}:${id}`,
            name: e.name || 'Dépense',
            gross,
            retained,
            party,
            status,
            category: String(e.category || '').trim()
          });
        }
      }
    if (key === 'expense') target = person === 'Total' ? list.reduce((n, e) => n + Math.round((
      Number(e.amount) || 0) * 100), 0) / 100 : lines.reduce((n, x) => n + x.retained, 0);
    else target = lines.reduce((n, x) => n + x.retained, 0);
  } else if (scope === 'tracking') {
    const filter = person === 'Total' ? 'Toutes' : person,
      ledger = trackingLedger(filter, monthKey, {
        excludeSettlementLines: key === 'paid' || key === 'remaining'
      }),
      valueKey = key === 'spend' ? 'spend' : key === 'paid' ? 'paid' : 'remaining',
      personLabel = person === 'J' ? 'Julien' : person === 'C' ? 'Carla' : 'Julien & Carla',
      isPerson = person === 'J' || person === 'C';
    title = key === 'spend' ? 'Dépenses prévues' : key === 'paid' ? 'Déjà payé' : 'Reste à payer';
    target = ledger.totals[valueKey];
    if (key === 'reimbursed' || key === 'toReimburse') {
      const totals = trackingReimbursementTotals(),
        signed = trackingReimbursementSignedTotals(),
        isReimbursed = key === 'reimbursed',
        kind = isReimbursed ? 'reimbursed' : 'pending',
        centsKey = isReimbursed ? 'reimbursedCents' : 'pendingCents';
      title = isReimbursed ? 'Déjà remboursé' : 'Reste à rembourser';
      target = person === 'Total' ? totals[centsKey] / 100 : signed[kind][person];
      const ops = accountOperationsForMonth();
      for (const operation of ops) {
        const amount = Math.round((Number(operation.amount) || 0) * 100),
          owner = operation.owner === 'Carla' ? 'C' : 'J',
          role = String(operation.operationRole || ''),
          matches = isReimbursed ? role.startsWith('paid-') : role.startsWith('remaining-') || role
          .startsWith('default-');
        if (!matches || (person !== 'Total' && person !== owner)) continue;
        if (person === 'Total' && !(isReimbursed ? (role === 'paid-payer' || role ===
            'paid-debtor') : role.endsWith('-debtor'))) continue;
        const retained = person === 'Total' ? Math.abs(amount) / 100 : -amount / 100;
        lines.push({
          id: operation.id,
          person: owner,
          name: operation.name || 'Opération de remboursement',
          gross: Math.abs(amount) / 100,
          retained,
          party: isReimbursed ? `${(role==='paid-payer'||role==='paid-debtor')?'Remboursé par':'Reçu par'} ${owner==='J'?'Julien':'Carla'}` : `${role.endsWith('-debtor')?'À rembourser par':'À recevoir par'} ${owner==='J'?'Julien':'Carla'}`,
          status: isReimbursed ? 'Déjà remboursé' : 'En attente',
          category: 'Remboursement'
        });
      }
    } else if (key === 'paid' && isPerson) {
      const id = person,
        paid = trackingExpensePaidTotals(),
        amounts = paid;
      target = amounts[id];
      for (const e of expenseItemsForMonth()) {
        const amountCents = Math.max(0, Math.round((Number(e.amount) || 0) * 100)),
          by = paidByPerson(e, monthKey),
          paidTotal = Math.min(amountCents, Math.round((Number(by.J) || 0) * 100) + Math.round((
            Number(by.C) || 0) * 100)),
          detail = trackingPaidDetailEntries(e, monthKey, amountCents, by, paidTotal);
        for (const [entryIndex, entry] of detail.entries.entries()) {
          const retained = entry.attributed[id] / 100;
          if (retained <= .005) continue;
          lines.push({
            id: e.id,
            component: `tracking-paid:${id}:${entry.payer}:${entryIndex}`,
            name: e.name || 'Dépense',
            gross: entry.cents / 100,
            retained,
            party: `Type : ${trackingDetailType(e)} · Payeur : ${payerName(entry.payer==='C'?'C':'J')} · Attribué à ${personLabel}`,
            status: 'Déjà payé',
            category: String(e.category || '')
          })
        }
      }

    } else if (key === 'remaining' && isPerson) {
      const id = person,
        personLedger = trackingLedger(id, monthKey, {
          excludeSettlementLines: true
        }),
        amounts = trackingExpenseRemainingTotals();
      target = amounts[id];
      for (const row of personLedger.rows) {
        const retained = row.remaining;
        if (Math.abs(retained) <= .005) continue;
        const expense = row.kind === 'account' ? null : expenseItemsForMonth().find(e => String(e
          .id) === String(row.id));
        const type = row.kind === 'account' ? 'Opération compte' : expense ? trackingDetailType(
          expense) : 'Ajustement logement';
        const payer = expense ? (expense.payer === 'C' ? 'Carla' : 'Julien') : row.kind ===
          'account' ? (row.party || 'Opération compte') : 'Calcul automatique';
        lines.push({
          id: row.id,
          person: row.person,
          name: row.name,
          gross: row.gross,
          retained,
          party: `Type : ${type} · Payeur : ${payer} · Attribué à ${personLabel}`,
          status: row.status,
          category: row.kind === 'account' ? 'Opération compte' : row.category || 'Logement'
        });
      }

    } else {
      for (const row of ledger.rows) {
        const retained = row[valueKey];
        if (Math.abs(retained) <= .005) continue;
        const expense = row.kind === 'account' ? null : expenseItemsForMonth().find(e => String(e
          .id) === String(row.id));
        let payer = row.kind === 'account' ? (row.party || 'Opération compte') : (expense?.payer ===
          'C' ? 'Carla' : expense?.payer === 'J' ? 'Julien' : 'Julien');
        if (key === 'paid' && expense) {
          const by = paidByPerson(expense, monthKey),
            payers = ['J', 'C'].filter(id => (Number(by[id]) || 0) > .005).map(id => id === 'J' ?
              'Julien' : 'Carla');
          if (payers.length) payer = payers.join(' et ')
        }
        const type = row.kind === 'account' ? 'Opération compte' : expense ? trackingDetailType(
          expense) : (row.category || 'Dépense');
        lines.push({
          id: row.id,
          person: row.person,
          name: row.name,
          gross: row.gross,
          retained,
          party: `Type : ${type} · Payeur : ${payer} · Attribué à ${row.person==='J'?'Julien':row.person==='C'?'Carla':personLabel} · ${row.party||''}`,
          status: row.status,
          category: row.kind === 'account' ? 'Opération compte' : row.category || ''
        });
      }
    }
  }
  if (lines.some(x => x.id !== undefined && x.id !== null) && !(scope === 'tracking' && [
      'remaining', 'reimbursed', 'toReimburse'
    ].includes(key))) {
    const byExpense = new Map(),
      unidentified = [];
    for (const line of lines) {
      if (line.id === undefined || line.id === null) {
        unidentified.push(line);
        continue
      }
      const id = `${String(line.id)}|${String(line.person??'')}`;
      let row = byExpense.get(id);
      if (!row) {
        row = {
          ...line,
          retained: 0,
          gross: 0,
          components: new Map(),
          parties: new Set(),
          statuses: new Set()
        };
        byExpense.set(id, row)
      }
      const component = String(line.component || `single:${line.category||''}:${line.party||''}`),
        cents = Math.round((Number(line.retained) || 0) * 100);
      row.components.set(component, Math.max(row.components.get(component) || 0, cents));
      row.gross = Math.max(row.gross, Math.abs(Number(line.gross) || 0));
      if (line.name) row.name = line.name;
      if (line.category && (!row.category || row.category === 'Sans catégorie')) row.category =
        String(line.category).trim();
      if (line.party) row.parties.add(line.party);
      if (line.status) row.statuses.add(line.status)
    }
    lines = [...unidentified, ...[...byExpense.values()].map(row => ({
      ...row,
      retained: [...row.components.values()].reduce((sum, n) => sum + n, 0) / 100,
      party: [...row.parties].join(' · '),
      status: [...row.statuses].join(' · ')
    }))];
  }
  lines = formatDrillLines(lines, target, scope === 'home' && key === 'debt');
  const breakdownRow = x => `<article class="breakdown-row"><div class="breakdown-top"><strong>${esc(x.name)}</strong><b>${x.retained>0?'+':''}${eur(x.retained)}</b></div><div class="breakdown-meta"><span>${esc(x.party||'—')} · ${esc(x.status||'—')}</span>${x.shares?`<span>Part Julien ${eur(x.shares.J)} · Carla ${eur(x.shares.C)} · montant signé ${x.retained>0?'+':''}${eur(x.retained)}</span>`:`<span>Brut ${eur(x.gross)} · retenu ${eur(x.retained)}</span>`}</div></article>`;
  const groups = new Map(),
    ungrouped = [];
  for (const x of lines) {
    let category = String(x.category || '').trim();
    if (!category && x.kind === 'income') {
      ungrouped.push(x);
      continue
    }
    category = category || 'Sans catégorie';
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(x)
  }
  const groupEntries = [...groups.entries()].map(([category, items]) => ({
    category,
    items,
    cents: items.reduce((n, x) => n + Math.round((Number(x.retained) || 0) * 100), 0)
  })).sort((a, b) => {
    if (a.category === 'Sans catégorie') return b.category === 'Sans catégorie' ? 0 : 1;
    if (b.category === 'Sans catégorie') return -1;
    return b.cents - a.cents || a.category.localeCompare(b.category, 'fr', {
      sensitivity: 'base'
    })
  });
  const groupedMarkup = groupEntries.map(g => `<section class="breakdown-group"><header class="breakdown-group-head"><strong>${esc(g.category)}</strong><b>${eur(g.cents/100)}</b></header>${g.items.map(breakdownRow).join('')}</section>`).join('');
  const totalCents = lines.reduce((n, x) => n + Math.round((Number(x.retained) || 0) * 100), 0),
    total = totalCents / 100,
    body = `<div class="breakdown-list">${lines.length?groupedMarkup+ungrouped.map(breakdownRow).join(''):'<div class="empty">Aucune ligne contributrice.</div>'}</div><div class="breakdown-total"><span>Total des lignes</span><strong>${eur(total)}</strong></div>`;
  const debtHeading = scope === 'home' && key === 'debt' ? (target > 0 ? 'Carla doit à Julien' :
    target < 0 ? 'Julien doit à Carla' : 'À jour') : null;
  const root = modal(`${title} · ${debtHeading|| (person==='J'?'Julien':person==='C'?'Carla':'Total')}`, body);
  root.querySelector('.modal')?.classList.add('breakdown-modal', ...(scope === 'home' ? [
    'budget-breakdown-modal'
  ] : []));
}

function formatDrillLines(lines, target, keepZero = false) {
  let normalized = lines.filter(x => keepZero || Math.abs(Number(x.retained) || 0) > .000001).map(
    x => ({
      ...x,
      grossCents: Math.round((Number(x.gross) || 0) * 100),
      retainedCents: Math.round((Number(x.retained) || 0) * 100)
    }));
  let delta = Math.round((Number(target) || 0) * 100) - normalized.reduce((n, x) => n + x
    .retainedCents, 0);
  for (let i = normalized.length - 1; i >= 0 && delta !== 0; i--) {
    let change = delta > 0 ? delta : Math.max(delta, -Math.abs(normalized[i].retainedCents));
    normalized[i].retainedCents += change;
    delta -= change
  }
  return normalized.map(x => ({
    ...x,
    gross: x.grossCents / 100,
    retained: x.retainedCents / 100
  }));
}

function home() {
  const totals = homeRemainingTotals(monthKey),
    summary = totals.monthly,
    household = totals.household,
    balanceClass = household.balance > 0 ? 'forecast-positive' : household.balance < 0 ?
    'forecast-negative' : 'home-neutral';
  const monthlyTile = homeMonthlyCards(summary, totals);
  return `<div class="eyebrow">Votre mois, en un coup d'œil</div><h1 class="hero">On avance<br><em>ensemble.</em></h1><section class="home-household-hero" aria-label="Synthèse du foyer · ${esc(monthName(monthKey))}"><div class="home-household-kicker">Synthèse du foyer · ${esc(monthName(monthKey))}</div><div class="home-household-label">Solde de fin de mois</div><strong class="home-household-balance ${balanceClass}">${eur(household.balance/100)}</strong><div class="home-household-equation"><div><span>Revenus du mois</span><b>${breakdownButton(household.income/100,'home','Total','monthIncome')}</b></div><i aria-hidden="true">−</i><div><span>Dépenses du mois</span><b>${breakdownButton(household.expenses/100,'home','Total','monthExpenses')}</b></div></div><p>Total des revenus − total des dépenses, qu’ils soient déjà reçus/payés ou non.</p></section><div class="sectionhead home-sectionhead"><h2>Par personne</h2></div>${monthlyTile}${budgetRuleBlock()}`;
}

function homeRemainingTotals(k = monthKey) {
  const cents = value => Math.max(0, Math.round((Number(value) || 0) * 100));
  const remainingIncome = {
      J: 0,
      C: 0
    },
    remainingExpenses = {
      J: 0,
      C: 0
    };
  for (const income of data.incomes || []) {
    if (income.autoHousingAdjustment || income.name === 'Ajustement frais logement' || !
      activeIncomeInMonth(income, k) || incomeReceived(income, k)) continue;
    const person = income.person === 'C' ? 'C' : 'J';
    remainingIncome[person] += cents(income.amount);
  }
  for (const expense of expenseItemsForMonth(k)) {
    const [julienShare, carlaShare] = shares(expense, k), sharesByPerson = {
      J: julienShare,
      C: carlaShare
    };
    for (const person of ['J', 'C']) {
      const share = cents(sharesByPerson[person]),
        alreadyPaid = cents(ownPaid(expense, k, person));
      remainingExpenses[person] += Math.max(0, share - alreadyPaid);
    }
  }
  const monthly = homeMonthlyTotals(k),
    totalIncome = {
      J: monthly.incomes.J,
      C: monthly.incomes.C
    },
    totalExpenses = {
      J: monthly.people.J.total,
      C: monthly.people.C.total
    };
  const receivedTotals = {
    J: totalIncome.J - remainingIncome.J,
    C: totalIncome.C - remainingIncome.C
  };
  const expensesPaid = {
    J: monthly.people.J.base - remainingExpenses.J,
    C: monthly.people.C.base - remainingExpenses.C
  };
  const balance = {
    J: totalIncome.J - totalExpenses.J,
    C: totalIncome.C - totalExpenses.C
  };
  return {
    remainingIncome,
    remainingExpenses,
    totalIncome,
    totalExpenses,
    incomeReceived: receivedTotals,
    expensesPaid,
    balance,
    monthly,
    household: {
      income: totalIncome.J + totalIncome.C,
      expenses: totalExpenses.J + totalExpenses.C,
      balance: totalIncome.J + totalIncome.C - totalExpenses.J - totalExpenses.C
    }
  };
}

function breakdownButton(amount, scope, person, key, extraClass = '') {
  return `<button type="button" class="amount-drilldown ${extraClass}" data-breakdown="${scope}|${person}|${key}" aria-label="Voir le détail ${esc(key)} · ${esc(person==='J'?'Julien':person==='C'?'Carla':'Total')} · ${eur(amount)}">${eur(amount)}</button>`
}

function reimbursementSelectionState(inputs) {
  const selectable = inputs.filter(input => !input.disabled),
    allSelected = selectable.length > 0 && selectable.every(input => input.checked);
  return {
    selectable,
    allSelected,
    nextChecked: !allSelected,
    label: allSelected ? 'Tout désélectionner' : 'Tout sélectionner'
  }
}

function homeMonthlyTotals(k = monthKey) {
  const expenses = expenseItemsForMonth(k),
    base = {
      J: 0,
      C: 0
    };
  for (const e of expenses) {
    const cents = Math.max(0, Math.round((Number(e.amount) || 0) * 100)),
      raw = shares(e, k),
      j = Math.max(0, Math.min(cents, Math.round((Number(raw[0]) || 0) * 100)));
    base.J += j;
    base.C += cents - j
  }
  const calc = housingSplit(k),
    adjustmentC = Math.round((Number(calc.owed) || 0) * 100),
    adjustmentJ = -adjustmentC;
  const people = {
    J: {
      base: base.J,
      adjustment: adjustmentJ,
      total: base.J + adjustmentJ
    },
    C: {
      base: base.C,
      adjustment: adjustmentC,
      total: base.C + adjustmentC
    }
  };
  return {
    people,
    expenseTotal: people.J.total + people.C.total,
    incomes: {
      J: Math.round(valIncome('J', k) * 100),
      C: Math.round(valIncome('C', k) * 100)
    },
    incomeTotal: Math.round((valIncome('J', k) + valIncome('C', k)) * 100),
    adjustment: {
      J: adjustmentJ,
      C: adjustmentC
    },
    expenses
  };
}

function reimbursementLineLinked(line, active, k) {
  return active.some(r => Array.isArray(r.itemIds) && r.itemIds.some(id => String(id) === String(
    line.id) || String(id).startsWith(`${line.id}|${k}|`)))
}
