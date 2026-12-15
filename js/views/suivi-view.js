'use strict';
function suiviProgressDebtForGroup(breakdown, groupId) {
  return {
    J: Number(breakdown?.byGroup?.J?.[groupId]) || 0,
    C: Number(breakdown?.byGroup?.C?.[groupId]) || 0
  };
}

function suiviProgressTrack(spentJ, spentC, planned, person, label, debtByPerson = {},
  repaidByPerson = {}) {
  const values = person === 'J' ? [
    ['julien', spentJ, 'J', 'Payé']
  ] : person === 'C' ? [
    ['carla', spentC, 'C', 'Payé']
  ] : [
    ['julien', spentJ, 'J', 'Payé'],
    ['carla', spentC, 'C', 'Payé']
  ];
  const total = values.reduce((sum, item) => sum + item[1], 0),
    width = planned ? Math.min(100, Math.max(0, total / planned * 100)) : 0,
    segmentMarkup = [];
  const debtShown = person === 'J' ? Number(debtByPerson.J) || 0 : person === 'C' ? Number(
      debtByPerson.C) || 0 : (Number(debtByPerson.J) || 0) + (Number(debtByPerson.C) || 0),
    repaidShown = person === 'J' ? Number(repaidByPerson.J) || 0 : person === 'C' ? Number(
      repaidByPerson.C) || 0 : (Number(repaidByPerson.J) || 0) + (Number(repaidByPerson.C) || 0);
  const pushSegment = (who, amount, labelText) => {
    const segmentWidth = planned ? Math.max(0, amount / planned * 100) : 0;
    if (amount > 0.005) {
      const tooltip = `${labelText} : ${eur(amount)}`;
      segmentMarkup.push(`<i class="suivi-progress-segment ${who}" style="width:${segmentWidth}%" title="${esc(tooltip)}" aria-label="${esc(tooltip)}" tabindex="0"></i>`)
    }
  };
  for (const [who, amount, id, paidLabel] of values) {
    pushSegment(who, amount, paidLabel);
    pushSegment('debt', Number(debtByPerson[id]) || 0, 'Dette partenaire');
    pushSegment('carla', Number(repaidByPerson[id]) || 0, 'Déjà remboursé')
  }
  const remaining = Math.max(0, Math.round((Number(planned || 0) - total) * 100) / 100);
  pushSegment('remaining', remaining, 'Reste à payer');
  const visibleWidth = Math.min(100, Math.max(0, width + (planned ? debtShown / planned * 100 : 0) +
    (planned ? repaidShown / planned * 100 : 0) + (planned ? remaining / planned * 100 : 0)));
  return `<span class="suivi-progress-track" role="img" aria-label="${label} · Julien ${eur(person==='C'?0:spentJ)} · Dette partenaire non remboursée ${eur(debtShown)} · Remboursé ${eur(repaidShown)} · Carla ${eur(person==='J'?0:spentC)}"><span class="suivi-progress-fill" style="width:${visibleWidth}%">${segmentMarkup.join('')}</span></span>`;
}

function suiviVisibleDebtRows(breakdown, person, selectedGroupIds) {
  return (breakdown.detailRows || []).filter(row => !row.upcoming && row.remaining > 0.005 &&
    selectedGroupIds.has(row.groupId) && (person === 'Tout' || person === (row.creditor === 'J' ?
      'J' : 'C')))
}

function suiviPartnerDebtByGroup(k = monthKey) {
  return suiviPartnerDebtBreakdown(k).byGroup;
}

function suiviView() {
  const person = suiviPersonFilter === 'J' ? 'J' : suiviPersonFilter === 'C' ? 'C' : 'Tout',
    income = person === 'J' ? valIncome('J') : person === 'C' ? valIncome('C') : valIncome('J') +
    valIncome('C');
  const personName = person === 'J' ? 'Julien' : person === 'C' ? 'Carla' : 'Tout',
    incomeLines = suiviIncomeLines(person),
    expectedIncome = Math.round(incomeLines.reduce((sum, row) => sum + row.amount, 0) * 100) / 100,
    receivedIncome = Math.round(incomeLines.filter(row => row.received).reduce((sum, row) => sum +
      row.amount, 0) * 100) / 100,
    remainingIncome = Math.max(0, Math.round((expectedIncome - receivedIncome) * 100) / 100),
    incomeWidth = expectedIncome ? Math.min(100, Math.max(0, receivedIncome / expectedIncome *
    100)) : 0,
    incomePct = expectedIncome ? Math.round(receivedIncome / expectedIncome * 100) : 0;
  const remainingBadge = value => `<span class="suivi-remaining-badge${value<=0?' is-settled':''}">${value<=0?'Soldé':`Reste ${eur(value)}`}</span>`;
  const debtBreakdown = suiviPartnerDebtBreakdown(monthKey),
    debtByGroup = debtBreakdown.byGroup,
    repaidByGroup = debtBreakdown.reimbursedByGroup;
  const rows = SUIVI_BUDGET_GROUPS.map(group => {
    const lines = suiviLines(group.id, person),
      spent = suiviSum(lines),
      planned = suiviPlannedTotal(group.id, person),
      spentJ = suiviSum(suiviLines(group.id, 'J')),
      spentC = suiviSum(suiviLines(group.id, 'C')),
      remaining = Math.max(0, Math.round((planned - spent) * 100) / 100),
      budget = Math.round(income * group.rate * 100) / 100,
      pct = income ? Math.round(spent / income * 100) : 0;
    return `<button type="button" class="suivi-progress-row" data-suivi-detail="${group.id}" aria-label="Détail ${group.label}"><span class="suivi-progress-head"><span class="suivi-progress-title">${group.label}<small>${pct}% du revenu · repère ${eur(budget)} (${group.rate*100}%)</small></span><strong><span class="suivi-amount">${eur(spent)} <span>/ ${eur(planned)}</span></span>${remainingBadge(remaining)}</strong></span>${suiviProgressTrack(spentJ,spentC,planned,person,group.label,suiviProgressDebtForGroup(debtBreakdown,group.id),{J:0,C:0})}</button>`
  }).join('');
  const totalLines = SUIVI_BUDGET_GROUPS.flatMap(group => suiviLines(group.id, person)),
    spent = suiviSum(totalLines),
    spentJ = suiviSum(SUIVI_BUDGET_GROUPS.flatMap(group => suiviLines(group.id, 'J'))),
    spentC = suiviSum(SUIVI_BUDGET_GROUPS.flatMap(group => suiviLines(group.id, 'C'))),
    planned = Math.round(SUIVI_BUDGET_GROUPS.reduce((sum, group) => sum + suiviPlannedTotal(group
      .id, person), 0) * 100) / 100,
    remaining = Math.max(0, Math.round((planned - spent) * 100) / 100),
    budget = Math.round(income * 100) / 100;
  const totalDebtByPerson = {
      J: debtBreakdown.creditors.J.outstanding,
      C: debtBreakdown.creditors.C.outstanding
    },
    totalRepaidByPerson = {
      J: debtBreakdown.creditors.J.reimbursed,
      C: debtBreakdown.creditors.C.reimbursed
    };
  return `<div class="eyebrow">Vue d’ensemble du budget</div>
 <h1 class="hero"><em>${esc(monthName(monthKey))}</em> · à date</h1>
 <div class="person-segments suivi-person-filter" role="group" aria-label="Filtrer le suivi par personne">${[['Tout','Tout','all'],['J','Julien','julien'],['C','Carla','carla']].map(([id,label,cls])=>`<button type="button" class="person-segment ${person===id?'selected '+cls:''}" data-suivi-person="${id}" aria-pressed="${person===id}">${label}</button>`).join('')}</div>
 <button type="button" class="suivi-progress-row suivi-income-row" data-suivi-income-detail aria-label="Détail des revenus du mois"><span class="suivi-progress-head"><span class="suivi-progress-title">Suivi des revenus<small>Salaires, aides et autres revenus · ${incomePct}% reçu</small></span><strong><span class="suivi-amount">${eur(receivedIncome)} <span>/ ${eur(expectedIncome)}</span></span>${remainingBadge(remainingIncome)}</strong></span><span class="suivi-progress-track"><i style="width:${incomeWidth}%;background:linear-gradient(90deg,#38bdf8,#73d8b2)" title="Reçu : ${esc(eur(receivedIncome))}" aria-label="Reçu : ${esc(eur(receivedIncome))}" tabindex="0"></i>${remainingIncome>0?`<i class="suivi-progress-segment remaining" style="width:${expectedIncome?remainingIncome/expectedIncome*100:0}%" title="Reste à recevoir : ${esc(eur(remainingIncome))}" aria-label="Reste à recevoir : ${esc(eur(remainingIncome))}" tabindex="0"></i>`:''}</span></button>
 <article class="card suivi-card"><div class="suivi-card-title"><div><div class="label">Repères mensuels · ${esc(personName)}</div><h2>Suivi des dépenses</h2></div><div class="suivi-bar-legend" aria-label="Bleu : part individuelle de Julien · Orange : dette partenaire à rembourser · Rose : part individuelle de Carla"><span><i class="julien"></i>Julien</span><span><i class="debt"></i>Dette à rembourser</span><span><i class="carla"></i>Carla</span></div></div>${rows}<button type="button" class="suivi-total" data-suivi-detail="total" aria-label="Détail du total des dépenses"><span><b>TOTAL</b><small>Essentiels + loisirs + épargne · repère revenu ${eur(budget)}</small></span><strong><span class="suivi-amount">${eur(spent)} <span>/ ${eur(planned)}</span></span>${remainingBadge(remaining)}</strong>${suiviProgressTrack(spentJ,spentC,planned,person,'Total des dépenses',totalDebtByPerson,{J:0,C:0})}</button></article>
`;
}

function suiviExpenseDebtAmounts(expense, debtor, k = monthKey, creditor = debtor === 'J' ? 'C' :
  'J') {
  if (!expense) return {
    remaining: 0,
    reimbursed: 0
  };
  const rows = suiviPartnerDebtBreakdown(k).detailRows || [],
    matching = rows.filter(row => String(row.expenseId) === String(expense.id) && row.creditor ===
      creditor && row.debtor === debtor);
  return {
    remaining: Math.round(matching.reduce((sum, row) => sum + (Number(row.remaining) || 0), 0) *
      100) / 100,
    reimbursed: Math.round(matching.reduce((sum, row) => sum + (Number(row.reimbursed) || 0), 0) *
      100) / 100
  }
}

function suiviUnpaidMultipleDate(e, k = monthKey) { return suiviExpenseDisplayDate(e, k) }
function suiviSum(lines) {
  return Math.round(lines.reduce((sum, row) => sum + row.amount, 0) * 100) / 100
}

function suiviLines(groupId, person = suiviPersonFilter) {
  const group = SUIVI_BUDGET_GROUPS.find(item => item.id === groupId),
    rows = [];
  for (const expense of expenseItemsForMonth(monthKey)) {
    if (suiviCategoryGroup(expense) !== group?.type || expense.debtRepayment || expense
      .autoAccountOperation || expense.accountOperation) continue;
    const amount = Math.max(0, Number(expense.amount) || 0);
    if (!amount) continue;
    const split = shares(expense, monthKey),
      shareTotal = Math.max(0, split[0]) + Math.max(0, split[1]);
    let remainingPaid = Math.max(0, amount),
      unpaidDebtRemaining = person === 'J' || person === 'C' ? suiviExpenseDebtAmounts(expense,
        person, monthKey).remaining : 0;
    for (const entry of suiviPaidEntries(expense, monthKey)) {
      if (entry.date && (entry.date.slice(0, 7) !== monthKey || entry.date > dateInputToday()))
        continue;
      const paidValue = Math.min(remainingPaid, Math.max(0, Number(entry.amount) || 0));
      if (paidValue <= .0001) continue;
      remainingPaid -= paidValue;
      if (person === 'Tout') {
        for (const [who, index] of [
            ['J', 0],
            ['C', 1]
          ]) {
          let share = shareTotal > 0 ? paidValue * (split[index] / shareTotal) : 0;
          if (who !== 'Tout') {
            const debt = suiviExpenseDebtAmounts(expense, who, monthKey, entry.person),
              unpaid = Math.min(share, debt.remaining);
            share -= unpaid;
            if (unpaid > .0001) rows.push({
              expense,
              amount: unpaid,
              paidBy: entry.person,
              paid: false,
              person: who
            })
          }
          if (share > .0001) rows.push({
            expense,
            amount: share,
            paidBy: entry.person,
            paid: true,
            person: who
          })
        }
        continue;
      }
      const index = person === 'J' ? 0 : 1;
      let share = shareTotal > 0 ? paidValue * (split[index] / shareTotal) : 0;
      if (share <= .0001) continue;
      const unpaid = Math.min(share, unpaidDebtRemaining);
      unpaidDebtRemaining -= unpaid;
      share -= unpaid;
      if (share > .0001) rows.push({
        expense,
        amount: share,
        paidBy: entry.person,
        paid: true,
        person
      });
    }
  }
  // A housing adjustment is an essential expense for the debtor only once reimbursed.
  if ((person === 'J' || person === 'C') && group?.type === 'ESS') {
    const adjustment = (suiviPartnerDebtBreakdown(monthKey).detailRows || []).find(row => row
      .housingAdjustment && row.debtor === person);
    const paid = Math.max(0, Number(adjustment?.reimbursed) || 0);
    if (paid > 0.0001) rows.push({
      expense: {
        name: 'Ajustement frais logement',
        category: group.label,
        type: 'ESS'
      },
      amount: paid,
      paidBy: person,
      paid: true,
      person
    });
  }
  return rows;
}

function suiviDetailModal(groupId) {
  const group = groupId === 'total' ? null : SUIVI_BUDGET_GROUPS.find(item => item.id === groupId),
    groups = group ? [group] : SUIVI_BUDGET_GROUPS,
    rows = suiviDetailRows(groups, suiviPersonFilter),
    total = Math.round(rows.filter(row => row.paid && row.countInTotals !== false).reduce((sum,
      row) => sum + row.amount, 0) * 100) / 100,
    planned = Math.round(groups.reduce((sum, item) => sum + suiviPlannedTotal(item.id,
      suiviPersonFilter), 0) * 100) / 100,
    remaining = Math.max(0, Math.round((planned - total) * 100) / 100),
    title = group ? group.label : 'Total · détail';
  const breakdown = suiviPartnerDebtBreakdown(monthKey),
    selectedGroupIds = new Set(groups.map(item => item.id)),
    debtRows = suiviVisibleDebtRows(breakdown, suiviPersonFilter, selectedGroupIds),
    debtTotal = Math.round(debtRows.reduce((sum, row) => sum + row.remaining, 0) * 100) / 100;
  const sortedRows = suiviSortByTitle(rows),
    combined = suiviSortByTitle([...sortedRows, ...debtRows.map(row => ({
      ...row,
      kind: 'debt'
    }))]),
    body = `<div class="suivi-detail-total"><span>Payé à date <strong>${eur(total)}</strong></span><span>Total prévu <strong>${eur(planned)}</strong></span><span>Reste à payer <strong>${eur(remaining)}</strong></span><span>Dette partenaire <strong>${eur(debtTotal)}</strong></span></div><div class="suivi-detail-filters person-segments" role="group" aria-label="Filtrer par statut de paiement">${[['all','Tout'],['paid','Payé'],['unpaid','Non payé']].map(([key,label])=>`<button type="button" class="person-segment ${key==='all'?'selected all':''}" data-suivi-status-filter="${key}" aria-pressed="${key==='all'}">${label}</button>`).join('')}</div>${combined.length?`<div class="suivi-detail-list">${combined.map((row,index)=>row.kind==='debt'?suiviDebtDetailMarkup(row,index):`<div class="suivi-detail-line ${row.paid?'is-paid':'is-unpaid'}" data-suivi-status="${row.paid?'paid':'unpaid'}" data-suivi-date="${esc(row.date)}" data-suivi-index="${index}"><span><b>${esc(row.name)}</b><small>${suiviDateLabel(row.date)} · ${esc(row.category||'Sans catégorie')} · ${esc(row.party||'—')} · ${row.paid?'Payé':'À payer'}</small></span><strong>${eur(row.amount)}</strong></div>`).join('')}</div>`:'<div class="empty">Aucune opération dans cette catégorie pour ce mois.</div>'}`;
  const root = modal(`${title} · ${monthName(monthKey)}`, body);
  root.querySelector('.modal')?.classList.add('suivi-detail-modal');
  suiviScrollToToday(root, combined);
  root.querySelectorAll('[data-suivi-status-filter]').forEach(button => button.addEventListener(
    'click', () => {
      const status = button.dataset.suiviStatusFilter;
      root.querySelectorAll('[data-suivi-status-filter]').forEach(item => {
        const active = item === button;
        item.classList.toggle('selected', active);
        item.classList.toggle('all', active && status === 'all');
        item.classList.toggle('paid', active && status === 'paid');
        item.classList.toggle('unpaid', active && status === 'unpaid');
        item.setAttribute('aria-pressed', String(active))
      });
      root.querySelectorAll('[data-suivi-status]').forEach(row => {
        row.hidden = status !== 'all' && row.dataset.suiviStatus !== status
      })
    }));
}

function suiviDebtDetailMarkup(row, index) {
  if (Array.isArray(row)) return row.map((item, i) => suiviDebtDetailMarkup(item, i)).join('');
  const group = SUIVI_BUDGET_GROUPS.find(item => item.id === row.groupId),
    debtor = row.debtor === 'C' ? 'Carla' : 'Julien',
    date = suiviDateLabel(row.date);
  return `<article class="suivi-detail-line is-debt" data-suivi-status="unpaid" data-suivi-date="${esc(row.date)}" data-suivi-index="${index}"><span><b>${esc(row.name||'Dépense avancée')}</b><small>${date} · ${esc(group?.label||'Sans catégorie')} · ${debtor} · <em class="suivi-debt-badge">Dette partenaire (non remboursée)</em></small></span><strong>${eur(row.remaining)}</strong></article>`
}

function suiviMonthDate(day) {
  const [year, month] = monthKey.split('-').map(Number), safe = Math.min(Math.max(1, Number(day) ||
    1), new Date(year, month, 0).getDate());
  return `${monthKey}-${String(safe).padStart(2,'0')}`
}

function suiviSortByTitle(rows) {
  return [...rows].sort((a, b) => String(a.name || a.expense?.name || a.detail?.name || '')
    .localeCompare(String(b.name || b.expense?.name || b.detail?.name || ''), 'fr', {
      sensitivity: 'base',
      numeric: true
    }) || String(a.date || '').localeCompare(String(b.date || ''), 'en'))
}

function suiviCategoryGroup(expense) {
  const type = String(expense.type || '').toUpperCase();
  if (SUIVI_BUDGET_GROUPS.some(group => group.type === type)) return type;
  const category = String(expense.category || '').trim().toLocaleLowerCase('fr');
  for (const group of SUIVI_BUDGET_GROUPS) {
    if ((SUIVI_CATEGORY_GROUPS[group.type] || []).some(name => name.toLocaleLowerCase('fr') ===
        category)) return group.type
  }
  return 'ESS';
}

function suiviPartnerDebtSourceModal(groupId, creditor) {
  const group = SUIVI_BUDGET_GROUPS.find(item => item.id === groupId),
    breakdown = suiviPartnerDebtBreakdown(monthKey),
    rows = suiviSortByTitle(breakdown.detailRows.filter(row => row.groupId === groupId && row
      .creditor === creditor)),
    total = rows.reduce((sum, row) => sum + row.remaining, 0),
    person = creditor === 'J' ? 'Julien' : 'Carla',
    debtor = creditor === 'J' ? 'Carla' : 'Julien';
  const body = `<p class="note">Détail des avances payées par ${person} pour ${debtor}. Les remboursements sont affectés aux plus anciennes avances (FIFO). Ce détail explique le montant jaune; il ne s’ajoute pas aux totaux de dépenses.</p><div class="suivi-detail-total"><span>Reste non remboursé <strong>${eur(total)}</strong></span></div>${rows.length?`<div class="suivi-detail-list suivi-debt-source-list">${rows.map(row=>`<article class="suivi-detail-line is-debt-source"><span><b>${esc(row.name)}</b><small>${suiviDateLabel(row.date)} · Dépense totale ${eur(row.fullAmount)} · Part partenaire avancée ${eur(row.partnerShare)}</small><small>Déjà remboursé (FIFO) ${eur(row.reimbursed)} · Reste ${eur(row.remaining)}</small></span><strong>${eur(row.remaining)}</strong></article>`).join('')}</div>`:'<div class="empty">Aucune dépense avancée dans cette catégorie.</div>'}`;
  const root = modal(`${group?.label||'Dette partenaire'} · ${person} · détail`, body);
  root.querySelector('.modal')?.classList.add('suivi-detail-modal');
}

function suiviSortByDate(rows) {
  return [...rows].sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''), 'en'))
}

function suiviDateLabel(date) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date || '') ? date.slice(8, 10) + '/' + date.slice(5, 7) + '/' +
    date.slice(0, 4) : 'Date inconnue'
}

function suiviScrollTargetIndex(rows, today = dateInputToday()) {
  if (!rows.length) return -1;
  const sorted = suiviSortByDate(rows),
    index = sorted.findIndex(row => String(row.date || '') >= today);
  return index < 0 ? sorted.length - 1 : index
}

function suiviPaidEntries(expense, k = monthKey) {
  if (isParts(expense)) return ['J', 'C'].flatMap(person => {
    const checked = person === 'J' ? !!expense.paidJulien : !!expense.paidCarla,
      amount = shares(expense, k)[person === 'J' ? 0 : 1];
    if (!checked || amount <= 0) return [];
    const date = paidDateFor(expense, k, person === 'J' ? 'Julien' : 'Carla');
    return [{
      amount,
      person,
      date,
      itemId: `${expense.id}|${k}|paid:${person}|${Number(amount)||0}|${date||''}`
    }];
  });
  if (expense.mode === 'Multiple') {
    let remaining = Math.max(0, Number(expense.amount) || 0),
      entries = [];
    for (const payment of paymentsFor(expense, k)) {
      const amount = Math.min(remaining, Math.max(0, Number(payment.amount) || 0)),
        payer = payment.payer === 'C' ? 'C' : payment.payer === 'J' ? 'J' : expense.payer === 'C' ?
        'C' : 'J',
        key = `payment:${payment.id||payment.reimbursementId||(payment.reimbursementId=newId())}:${Number(payment.amount)||0}:${dateKey(payment.date)||''}`;
      if (amount > .0001) entries.push({
        amount,
        person: payer,
        date: dateKey(payment.date),
        itemId: `${expense.id}|${k}|${key}|${payer}`
      });
      remaining -= amount;
      if (remaining <= .0001) break
    }
    return entries;
  }
  if (!(expense.paidMonths && expense.paidMonths[k] !== undefined ? expense.paidMonths[k] : expense
      .paid)) return [];
  const date = paidDateFor(expense, k),
    amount = Math.max(0, Number(expense.amount) || 0),
    person = expense.payer === 'C' ? 'C' : 'J';
  return [{
    amount,
    person,
    date,
    itemId: `${expense.id}|${k}|paid:0:${expense.day||''}:${Number(amount)||0}|${person}`
  }];
}

function suiviDetailRows(groups, person = 'Tout') {
  const rows = [];
  for (const group of groups)
    for (const expense of expenseItemsForMonth(monthKey)) {
      if (suiviCategoryGroup(expense) !== group.type || expense.debtRepayment || expense
        .autoAccountOperation || expense.accountOperation) continue;
      const amount = Math.max(0, Number(expense.amount) || 0);
      if (!amount) continue;
      const split = shares(expense, monthKey),
        shareTotal = Math.max(0, split[0]) + Math.max(0, split[1]);
      const allocated = (value, who) => person === 'Tout' ? value : isParts(expense) ? (who ===
        person ? value : 0) : shareTotal > 0 ? value * (split[person === 'J' ? 0 : 1] /
        shareTotal) : 0;
      const push = (value, who, paid, date = '', includeFuture = false, preallocated = false) => {
        if (date && (date.slice(0, 7) !== monthKey || (date > dateInputToday() && !
          includeFuture))) return;
        value = preallocated ? value : allocated(value, who);
        const sortDate = date || suiviExpenseDisplayDate(expense, monthKey);
        if (value > .0001) rows.push({
          name: expense.name || 'Dépense',
          category: expense.category || '',
          party: who === 'C' ? 'Carla' : 'Julien',
          amount: value,
          paid,
          date: sortDate
        })
      };
      if (isParts(expense)) {
        for (const [who, index] of [
            ['J', 0],
            ['C', 1]
          ]) {
          const part = Math.max(0, Number(split[index]) || 0);
          if (!part) continue;
          const paid = who === 'J' ? !!expense.paidJulien : !!expense.paidCarla,
            date = paidDateFor(expense, monthKey, who === 'J' ? 'Julien' : 'Carla'),
            paidToDate = paid && (!date || (date.slice(0, 7) === monthKey && date <=
            dateInputToday()));
          push(part, who, paidToDate, suiviExpenseDisplayDate(expense, monthKey), true)
        }
      } else if (expense.mode === 'Multiple') {
        let remaining = amount;
        for (const entry of suiviPaidEntries(expense, monthKey)) {
          if (entry.date && (entry.date.slice(0, 7) !== monthKey || entry.date > dateInputToday()))
            continue;
          const paidValue = Math.min(remaining, Math.max(0, Number(entry.amount) || 0));
          if (paidValue <= .0001) continue;
          remaining -= paidValue;
          push(paidValue, entry.person, true, suiviExpenseDisplayDate(expense, monthKey), true)
        }
        if (remaining > .0001) push(remaining, expense.payer === 'C' ? 'C' : 'J', false,
          suiviUnpaidMultipleDate(expense, monthKey), true);
      } else {
        const entry = suiviPaidEntries(expense, monthKey)[0],
          paidToDate = !!entry && (!entry.date || (entry.date.slice(0, 7) === monthKey && entry
            .date <= dateInputToday()));
        if (person === 'J' || person === 'C') {
          const creditor = entry?.person || (expense.payer === 'C' ? 'C' : 'J'),
            viewerShare = allocated(amount, creditor),
            isCreditor = person === creditor,
            debtor = isCreditor ? (person === 'J' ? 'C' : 'J') : person,
            debt = suiviExpenseDebtAmounts(expense, debtor, monthKey, creditor),
            paidShare = isCreditor ? (paidToDate ? viewerShare : 0) : Math.min(viewerShare, debt
              .reimbursed),
            unpaidShare = Math.max(0, viewerShare - paidShare),
            lineDate = paidToDate ? entry.date : '';
          if (paidShare > .0001) push(paidShare, person, true, lineDate, false, true);
          if (unpaidShare > .0001) push(unpaidShare, person, false, lineDate, false, true);
          // Partner reimbursement is a separate informational paid line in the creditor's view.
          // Exclude that row from own-budget header totals to prevent double counting.
          if (isCreditor && debt.reimbursed > .0001) {
            const partner = person === 'J' ? 'C' : 'J',
              value = Math.min(allocated(amount, partner), debt.reimbursed),
              source = (suiviPartnerDebtBreakdown(monthKey).detailRows || []).find(row => String(row
                .expenseId) === String(expense.id) && row.creditor === creditor);
            if (value > .0001) {
              push(value, partner, true, source?.date || '', true, true);
              const last = rows[rows.length - 1];
              if (last) last.countInTotals = false;
            }
          }
        } else if (paidToDate) push(amount, entry.person, true, suiviExpenseDisplayDate(expense, monthKey), true);
        else push(amount, expense.payer === 'C' ? 'C' : 'J', false);
      }
    }
  // The housing adjustment is a signed partner obligation, not an ordinary expense
  // record. Show it as the debtor's normal expense line; repayment settles that line.
  if ((person === 'J' || person === 'C') && groups.some(item => item.type === 'ESS')) {
    const adjustment = (suiviPartnerDebtBreakdown(monthKey).detailRows || []).find(row => row
      .housingAdjustment && row.debtor === person);
    if (adjustment && adjustment.partnerShare > 0.0001) {
      const name = 'Ajustement frais logement',
        amount = Math.max(0, Number(adjustment.reimbursed) || 0),
        unpaid = Math.max(0, Number(adjustment.remaining) || 0),
        date = adjustment.date || suiviMonthDate(15);
      if (amount > 0.0001) rows.push({
        name,
        category: SUIVI_BUDGET_GROUPS.find(item => item.type === 'ESS')?.label || 'Essentiels',
        party: person === 'C' ? 'Carla' : 'Julien',
        amount,
        paid: true,
        date,
        countInTotals: true
      });
      if (unpaid > 0.0001) rows.push({
        name,
        category: SUIVI_BUDGET_GROUPS.find(item => item.type === 'ESS')?.label || 'Essentiels',
        party: person === 'C' ? 'Carla' : 'Julien',
        amount: unpaid,
        paid: false,
        date,
        countInTotals: true
      });
    }
  }
  return rows;
}

function suiviPartnerDebtBreakdown(k = monthKey) {
  // Legacy source fallback preserves the paid-only settlement(k) scope.
  function sourceRowsForMonth(k = monthKey) {
    const rows = [],
      fallback = typeof expenseItemsForMonth !== 'function' || typeof paidPartnerDebtCents !==
      'function';
    if (fallback) {
      for (const detail of settlement(k)?.details || []) {
        if (detail.reimbursement) continue;
        const creditor = detail.housingAdjustment ? (Number(detail.amount) > 0 ? 'J' : 'C') : detail
          .payer === 'C' ? 'C' : detail.payer === 'J' ? 'J' : null;
        if (!creditor) continue;
        const expense = detail.id === undefined ? null : (data.expenses || []).find(item => String(
            item.id) === String(detail.id)),
          group = detail.housingAdjustment ? SUIVI_BUDGET_GROUPS.find(item => item.type === 'ESS') :
          SUIVI_BUDGET_GROUPS.find(item => item.type === suiviCategoryGroup(expense || {
            category: detail.category || ''
          }));
        if (group) rows.push({
          itemId: detail.housingAdjustment ? `housing-adjustment:${k}` : String(detail.id ??
            `legacy:${rows.length}`),
          expenseId: expense?.id,
          detail,
          expense,
          group,
          creditor,
          cents: Math.round(Math.abs(Number(detail.amount) || 0) * 100),
          upcoming: !!detail.upcoming,
          date: detail.housingAdjustment ? `${k}-15` : ''
        })
      }
      return rows
    }
    const add = (expense, entry, key, upcoming = false) => {
      const payer = entry.payer === 'C' ? 'C' : 'J',
        cents = paidPartnerDebtCents(expense, k, entry.amount, payer);
      if (!cents) return;
      const itemId = `${expense.id}|${k}|${key}|${payer}`,
        group = SUIVI_BUDGET_GROUPS.find(item => item.type === suiviCategoryGroup(expense));
      if (!group) return;
      let date = '';
      if (entry.date) date = dateKey(entry.date);
      if (!date && typeof paidDateFor === 'function' && !upcoming) date = paidDateFor(expense, k);
      if (!date) {
        const day = (typeof effectiveExpenseDay === 'function' ? effectiveExpenseDay(expense, k,
          payer === 'J' ? 'Julien' : 'Carla') : null) || expense.day || 1;
        date = `${k}-${String(day).padStart(2,'0')}`
      }
      rows.push({
        itemId,
        expenseId: expense.id,
        expense,
        group,
        creditor: payer,
        cents,
        upcoming,
        date,
        detail: {
          id: expense.id,
          name: expense.name,
          category: expense.category,
          gross: Number(entry.amount) || 0,
          amount: (payer === 'J' ? 1 : -1) * cents / 100,
          payer,
          upcoming
        }
      })
    };
    for (const expense of expenseItemsForMonth(k)) {
      if (isParts(expense) || expense.debtRepayment || expense.accountOperation || expense
        .autoAccountOperation || isHousingAdjustment(expense)) continue;
      const amount = Math.max(0, Number(expense.amount) || 0);
      if (!amount) continue;
      let paid = 0;
      if (expense.mode === 'Multiple') {
        for (const payment of paymentsFor(expense, k)) {
          const value = Math.min(Math.max(0, amount - paid), Math.max(0, Number(payment.amount) ||
            0));
          if (value <= .0001) continue;
          const payer = payment.payer === 'C' ? 'C' : payment.payer === 'J' ? 'J' : expense
            .payer === 'C' ? 'C' : 'J',
            key = `payment:${payment.id||payment.reimbursementId||(payment.reimbursementId=newId())}:${Number(payment.amount)||0}:${dateKey(payment.date)||''}`;
          add(expense, {
            amount: value,
            payer,
            date: payment.date
          }, key);
          paid += value
        }
        const remaining = Math.max(0, amount - paid);
        if (remaining > .005) {
          const payer = expense.payer === 'C' ? 'C' : 'J';
          add(expense, {
            amount: remaining,
            payer
          }, `upcoming:${payer}`, true)
        }
      } else {
        const checked = expense.paidMonths && expense.paidMonths[k] !== undefined ? expense
          .paidMonths[k] : expense.paid;
        if (checked) {
          const value = Math.min(amount, Math.max(0, Number(expense.amount) || 0)),
            payer = expense.payer === 'C' ? 'C' : 'J',
            entries = paidEntries(expense, k);
          let remaining = value;
          for (let i = 0; i < entries.length && remaining > .0001; i++) {
            const entry = entries[i],
              part = Math.min(remaining, Math.max(0, Number(entry.amount) || 0)),
              who = entry.payer === 'C' ? 'C' : entry.payer === 'J' ? 'J' : payer;
            if (part > .0001) add(expense, {
              ...entry,
              amount: part,
              payer: who
            }, `paid:${i}:${entry.day||''}:${Number(entry.amount)||0}`);
            remaining -= part
          }
          paid = value;
        }
        const remaining = Math.max(0, amount - paid);
        if (remaining > .005 && !checked) {
          const payer = expense.payer === 'C' ? 'C' : 'J';
          add(expense, {
            amount: remaining,
            payer
          }, `upcoming:${payer}`, true)
        }
      }
    }
    const adjustment = (settlement(k)?.details || []).find(detail => detail.housingAdjustment);
    if (adjustment) {
      const amount = Number(adjustment.amount) || 0,
        cents = Math.round(Math.abs(amount) * 100),
        group = SUIVI_BUDGET_GROUPS.find(item => item.type === 'ESS');
      if (cents && group) rows.push({
        itemId: `housing-adjustment:${k}`,
        detail: adjustment,
        group,
        creditor: amount > 0 ? 'J' : 'C',
        cents,
        upcoming: false,
        date: `${k}-15`
      })
    }
    return rows;
  }
  const groups = SUIVI_BUDGET_GROUPS,
    byGroup = {
      J: Object.fromEntries(groups.map(g => [g.id, 0])),
      C: Object.fromEntries(groups.map(g => [g.id, 0]))
    },
    reimbursedByGroup = {
      J: Object.fromEntries(groups.map(g => [g.id, 0])),
      C: Object.fromEntries(groups.map(g => [g.id, 0]))
    },
    rows = [],
    detailRows = [],
    sourceRows = sourceRowsForMonth(k),
    allocations = {
      J: 0,
      C: 0
    },
    creditors = {};
  if (typeof expenseItemsForMonth !== 'function' || typeof paidPartnerDebtCents !== 'function') {
    const debt = settlement(k),
      gross = {
        J: [],
        C: []
      },
      refunds = {
        J: 0,
        C: 0
      };
    for (const detail of debt.details || []) {
      if (detail.reimbursement) {
        refunds[detail.to === 'C' ? 'C' : 'J'] += Math.round(Math.abs(Number(detail.amount) || 0) *
          100);
        continue
      }
      const creditor = detail.housingAdjustment ? (Number(detail.amount) > 0 ? 'J' : 'C') : detail
        .payer === 'C' ? 'C' : detail.payer === 'J' ? 'J' : null;
      if (!creditor) continue;
      const expense = detail.id === undefined ? null : (data.expenses || []).find(item => String(
          item.id) === String(detail.id)),
        group = detail.housingAdjustment ? groups.find(item => item.type === 'ESS') : groups.find(
          item => item.type === suiviCategoryGroup(expense || {
            category: detail.category || ''
          }));
      if (group) gross[creditor].push({
        detail,
        expense,
        group,
        cents: Math.round(Math.abs(Number(detail.amount) || 0) * 100)
      })
    }
    for (const creditor of ['J', 'C']) {
      const total = gross[creditor].reduce((n, x) => n + x.cents, 0),
        repaid = Math.min(total, refunds[creditor]);
      let left = repaid;
      for (const source of gross[creditor]) {
        const used = Math.min(source.cents, left);
        left -= used;
        const remain = source.cents - used;
        byGroup[creditor][source.group.id] += remain / 100;
        reimbursedByGroup[creditor][source.group.id] += used / 100;
        detailRows.push({
          groupId: source.group.id,
          creditor,
          debtor: creditor === 'J' ? 'C' : 'J',
          date: '',
          name: source.expense?.name || source.detail.name || 'Dépense avancée',
          fullAmount: Number(source.expense?.amount) || Number(source.detail.gross) || 0,
          partnerShare: source.cents / 100,
          reimbursed: used / 100,
          remaining: remain / 100,
          housingAdjustment: !!source.detail.housingAdjustment,
          itemId: source.itemId
        })
      }
      const debtor = creditor === 'J' ? 'C' : 'J';
      creditors[creditor] = {
        gross: total / 100,
        outstanding: (total - repaid) / 100,
        reimbursed: repaid / 100,
        debtor
      };
      for (const group of groups) {
        const remain = byGroup[creditor][group.id],
          used = reimbursedByGroup[creditor][group.id];
        if (remain) rows.push({
          name: 'Dette partenaire (non remboursée)',
          category: group.label,
          amount: remain,
          date: `${k}-15`,
          groupId: group.id,
          kind: 'debt',
          creditor,
          debtor,
          paid: false
        });
        if (used) rows.push({
          name: 'Dette partenaire remboursée',
          category: group.label,
          amount: used,
          date: `${k}-15`,
          groupId: group.id,
          kind: 'reimbursed',
          creditor,
          debtor,
          paid: true
        })
      }
    }
    return {
      byGroup,
      reimbursedByGroup,
      rows,
      detailRows,
      creditors,
      net: Math.round((Number(debt.net) || 0) * 100) / 100
    };
  }
  const active = (data.reimbursements?.[k] || []).filter(r => !r.settlementExpenseId && r
      .reimbursedMonths?.[k] !== false),
    byId = new Map(sourceRows.map(row => [String(row.itemId), row]));
  for (const reimbursement of active) {
    const amount = Math.round(Math.abs(Number(reimbursement.amount) || 0) * 100);
    if (Array.isArray(reimbursement.itemIds)) {
      for (const id of reimbursement.itemIds) {
        const source = byId.get(String(id));
        if (!source) continue;
        const used = Math.min(source.cents, Math.max(0, source.reimbursedCents || 0));
        source.reimbursedCents = used;
        const add = Math.max(0, source.cents - used);
        if (!add) continue;
        source.reimbursedCents = used + add;
        allocations[source.creditor] += add;
      }
    } else {
      const debtor = reimbursement.from === 'C' ? 'C' : 'J',
        creditor = reimbursement.to === 'J' || reimbursement.to === 'C' ? reimbursement.to : (
          debtor === 'J' ? 'C' : 'J');
      let remaining = amount;
      for (const source of sourceRows) {
        if (source.creditor !== creditor || remaining <= 0) continue;
        const used = Math.min(source.cents, Math.max(0, source.reimbursedCents || 0)),
          available = source.cents - used,
          applied = Math.min(remaining, available);
        if (applied) {
          source.reimbursedCents = used + applied;
          allocations[creditor] += applied;
          remaining -= applied
        }
      }
    }
  }
  for (const creditor of ['J', 'C']) {
    const sources = sourceRows.filter(row => row.creditor === creditor),
      debtSources = sources.filter(row => !row.upcoming),
      gross = debtSources.reduce((n, row) => n + row.cents, 0),
      repaid = debtSources.reduce((n, row) => n + (row.reimbursedCents || 0), 0),
      byGroupCents = Object.fromEntries(groups.map(g => [g.id, 0])),
      repaidGroupCents = Object.fromEntries(groups.map(g => [g.id, 0]));
    for (const source of sources) {
      const used = source.reimbursedCents || 0,
        outstanding = source.cents - used;
      if (!source.upcoming) {
        byGroupCents[source.group.id] += outstanding;
        repaidGroupCents[source.group.id] += used;
      }
      detailRows.push({
        itemId: source.itemId,
        expenseId: source.expenseId,
        groupId: source.group.id,
        creditor,
        debtor: creditor === 'J' ? 'C' : 'J',
        date: source.date || `${k}-01`,
        name: source.expense?.name || source.detail.name || 'Dépense avancée',
        fullAmount: Math.max(0, Number(source.expense?.amount) || Number(source.detail.gross) ||
          0),
        partnerShare: source.cents / 100,
        reimbursed: used / 100,
        remaining: outstanding / 100,
        upcoming: !!source.upcoming,
        payer: creditor,
        housingAdjustment: !!source.detail.housingAdjustment
      });
    }
    for (const group of groups) {
      byGroup[creditor][group.id] = byGroupCents[group.id] / 100;
      reimbursedByGroup[creditor][group.id] = repaidGroupCents[group.id] / 100
    }
    const debtor = creditor === 'J' ? 'C' : 'J';
    creditors[creditor] = {
      gross: gross / 100,
      outstanding: (gross - repaid) / 100,
      reimbursed: repaid / 100,
      debtor
    };
    for (const group of groups) {
      const outstanding = byGroupCents[group.id],
        repaidForGroup = repaidGroupCents[group.id];
      if (outstanding) rows.push({
        name: 'Dette partenaire (non remboursée)',
        category: group.label,
        amount: outstanding / 100,
        date: `${k}-15`,
        groupId: group.id,
        kind: 'debt',
        creditor,
        debtor,
        paid: false
      });
      if (repaidForGroup) rows.push({
        name: 'Dette partenaire remboursée',
        category: group.label,
        amount: repaidForGroup / 100,
        date: `${k}-15`,
        groupId: group.id,
        kind: 'reimbursed',
        creditor,
        debtor,
        paid: true
      })
    }
  }
  return {
    byGroup,
    reimbursedByGroup,
    rows,
    detailRows,
    creditors,
    net: Math.round((Number(settlement(k)?.net) || 0) * 100) / 100
  };
}

function suiviPlannedTotal(groupId, person = suiviPersonFilter) {
  const group = SUIVI_BUDGET_GROUPS.find(item => item.id === groupId);
  let cents = 0;
  for (const expense of expenseItemsForMonth(monthKey)) {
    if (suiviCategoryGroup(expense) !== group?.type || expense.debtRepayment || expense
      .autoHousingAdjustment || expense.autoAccountOperation || expense.accountOperation) continue;
    const amount = Math.max(0, Number(expense.amount) || 0);
    if (!amount) continue;
    const split = shares(expense, monthKey),
      shareTotal = Math.max(0, split[0]) + Math.max(0, split[1]);
    let value = amount;
    if (person === 'J' || person === 'C') {
      if (isParts(expense)) value = Math.max(0, Number(split[person === 'J' ? 0 : 1]) || 0);
      else value = shareTotal > 0 ? amount * (split[person === 'J' ? 0 : 1] / shareTotal) : 0;
    }
    cents += Math.round(value * 100)
  }
  // Le coût est rattaché au groupe Logement/Essentiels, sans dette d’avance; les ajustements signés s’annulent au total foyer.
  if (group?.type === 'ESS' && person !== 'Tout') {
    const housing = Math.round((Number(housingSplit(monthKey).owed) || 0) * 100);
    cents += person === 'C' ? housing : -housing;
  }
  return cents / 100;
}

function suiviScrollToToday(root, rows) {
  const original = [...rows],
    sorted = suiviSortByDate(original),
    index = suiviScrollTargetIndex(sorted);
  if (index < 0) return;
  const originalIndex = original.indexOf(sorted[index]),
    list = root.querySelector('.suivi-detail-list'),
    target = list?.querySelector(`[data-suivi-index=\"${originalIndex}\"]`);
  if (list && target) list.scrollTop = Math.max(0, list.scrollTop + target.getBoundingClientRect()
    .top - list.getBoundingClientRect().top)
}
