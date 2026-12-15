'use strict';
function suiviIncomeLines(person = 'Tout') {
  return (data.incomes || []).filter(i => activeIncomeInMonth(i, monthKey) && (person === 'Tout' ||
    i.person === person)).map(i => {
    const received = incomeReceived(i, monthKey),
      actual = String(i.receivedDates?.[monthKey] || ''),
      day = incomeDay(i, monthKey) || 1;
    return {
      income: i,
      received,
      amount: Math.max(0, Number(i.amount) || 0),
      date: received && /^\d{4}-\d{2}-\d{2}$/.test(actual) ? actual : suiviMonthDate(day)
    }
  });
}

function incomeView() {
  let incomes = (data.incomes || []).filter(i => !i.autoHousingAdjustment && i.name !==
      'Ajustement frais logement' && activeIncomeInMonth(i)),
    s = valIncome('J'),
    c = valIncome('C'),
    includedJ = incomes.filter(i => i.person === 'J' && i.includeInSplit !== false).reduce((n, i) =>
      n + (Number(i.amount) || 0), 0),
    includedC = incomes.filter(i => i.person === 'C' && i.includeInSplit !== false).reduce((n, i) =>
      n + (Number(i.amount) || 0), 0),
    pctJ = Math.round(ratio() * 100),
    pctC = 100 - pctJ;
  return `<div class="eyebrow">Ressources du foyer</div><h1 class="hero">Les <em>revenus.</em></h1><div class="grid"><div class="card"><div class="label">Julien · total</div><div class="value">${eur(s)}</div></div><div class="card"><div class="label">Carla · total</div><div class="value">${eur(c)}</div></div></div><article class="card income-split-card"><div class="label">Répartition au prorata des revenus</div><div class="income-split-bar" role="img" aria-label="Julien ${pctJ} %, Carla ${pctC} %"><span style="width:${pctJ}%"></span><span style="width:${pctC}%"></span></div><div class="income-split-values"><strong class="person-color julien-text">Julien ${pctJ}%</strong><strong class="person-color carla-text">Carla ${pctC}%</strong></div><div class="sub">Calculée en direct sur les revenus actifs inclus : Julien ${eur(includedJ)} · Carla ${eur(includedC)}. Les revenus exclus ne modifient pas la répartition.</div></article><div class="sectionhead"><h2>Sources de revenus · ${esc(monthName(monthKey))}</h2><button id="addIncome">+ Ajouter</button></div><div class="person-segments income-person-filter" role="group" aria-label="Filtrer les sources par personne">${[['Tout','Tout'],['J','Julien'],['C','Carla']].map(([id,label])=>`<button type="button" class="person-segment ${incomePersonFilter===id?'selected '+(id==='J'?'julien':id==='C'?'carla':'all'):''}" data-income-person-filter="${id}" aria-pressed="${incomePersonFilter===id}">${label}</button>`).join('')}</div><div class="income-list">${incomes.filter(i=>incomePersonFilter==='Tout'||i.person===incomePersonFilter).map(i=>{let who=i.person==='J'?'Julien':'Carla',person=i.person==='J'?'julien':'carla',included=i.includeInSplit!==false;return `<article class="income-card ${person} ${incomeReceived(i)?'received':''} ${i.autoHousingAdjustment?'auto-income-card':''}" ${i.autoHousingAdjustment?'':`data-edit-income="${esc(i.id)}"`}><button type="button" class="income-card-main" ${i.autoHousingAdjustment?'':`data-edit-income="${esc(i.id)}"`} aria-label="${i.autoHousingAdjustment?'Ligne automatique':`Modifier ${esc(i.name)}`}"><span class="income-person-dot" aria-hidden="true"></span><span class="income-card-copy"><span class="income-card-title">${esc(i.name)}${i.autoHousingAdjustment?' · automatique':''}${i.amountEstimated?' · estimé':''}</span><span class="income-card-meta">${who} · jour ${esc(i.autoHousingAdjustment?autoIncomeDay(i):incomeDay(i)??'Hebdomadaire')}${recurrenceDisplay(i)?esc(recurrenceDisplay(i)):''} · mois sélectionné</span></span><strong class="income-card-amount">${eur(i.amount)}</strong></button>${i.autoHousingAdjustment?`<span class="auto-row-tag">AUTO</span><div class="income-auto-received"><label class="income-paid-day ${autoIncomeReceived(i)?'received':''}"><span>${autoIncomeReceived(i)?'Reçu · jour réel':'Jour reçu'}</span><input type="number" inputmode="numeric" min="1" max="31" step="1" placeholder="—" value="${incomePaidDay(i)}" data-paid-day-income="${esc(i.id)}" aria-label="Jour de réception réel de 1 à 31"></label><span class="expense-day auto-expense-day">J${esc(Number.isInteger(Number(i.day))&&Number(i.day)>=1&&Number(i.day)<=31?Number(i.day):'—')}</span></div>`:`<button type="button" class="danger income-card-delete" data-del-income="${esc(i.id)}" aria-label="Supprimer ${esc(i.name)}">✕</button><div class="income-received-row"><label class="income-paid-day ${incomeReceived(i)?'received':''}"><span>${incomeReceived(i)?'Reçu · jour réel':'Jour reçu'}</span><input type="number" inputmode="numeric" min="1" max="31" step="1" placeholder="—" value="${incomePaidDay(i)}" data-paid-day-income="${esc(i.id)}" aria-label="Jour de réception réel pour ${esc(i.name)}, de 1 à 31"></label><span class="expense-day-control theoretical-day" aria-label="Jour théorique de réception${Number.isInteger(Number(i.day))&&Number(i.day)>=1&&Number(i.day)<=31?`: ${Number(i.day)}`:' : hebdomadaire'}"><span class="theoretical-day-value">${Number.isInteger(Number(i.day))&&Number(i.day)>=1&&Number(i.day)<=31?`J${Number(i.day)}`:'Hebdo'}</span></span></div><label class="income-include"><span><b>Pris en compte dans la répartition</b><small>${included?'Inclus dans le prorata':'Exclu du prorata'}</small></span><input type="checkbox" role="switch" data-income-split="${esc(i.id)}" aria-label="Pris en compte dans la répartition : ${esc(i.name)}" ${included?'checked':''}></label>`}</article>`}).join('')||'<div class="empty">Aucun revenu actif pour ce mois.</div>'}</div><p class="note">Le prorata s’applique aux dépenses communes, au curseur de répartition par défaut et à l’accueil. Si aucun revenu actif n’est inclus, la répartition est de 50/50.</p>`
}

function suiviIncomeModal() {
  const lines = suiviIncomeLines(suiviPersonFilter),
    expected = Math.round(lines.reduce((sum, row) => sum + row.amount, 0) * 100) / 100,
    received = Math.round(lines.filter(row => row.received).reduce((sum, row) => sum + row.amount,
      0) * 100) / 100;
  const sortedLines = suiviSortByDate(lines),
    body = `<div class="suivi-detail-total">Reçu <strong>${eur(received)} / ${eur(expected)}</strong></div>${sortedLines.length?`<div class="suivi-detail-list">${sortedLines.map((row,index)=>`<div class="suivi-detail-line ${row.received?'is-paid':'is-unpaid'}" data-suivi-date="${esc(row.date)}" data-suivi-index="${index}"><span><b>${esc(row.income.name||'Revenu')}</b><small>${suiviDateLabel(row.date)} · ${row.income.person==='C'?'Carla':'Julien'} · ${row.received?'Reçu':'À recevoir'}</small></span><strong>${eur(row.amount)}</strong></div>`).join('')}</div>`:'<div class="empty">Aucun revenu actif pour ce mois.</div>'}`;
  const root = modal(`Revenus · ${monthName(monthKey)}`, body);
  root.querySelector('.modal')?.classList.add('suivi-detail-modal');
  suiviScrollToToday(root, sortedLines);
}
