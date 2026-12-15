'use strict';
let budgetRuleView = 'Foyer',
  budgetRuleOpenCategory = '';

function expenseAmountClass(e) {
  if (e.autoAccountOperation || e.accountOperation) return e.owner === 'Carla' ? 'carla' : 'julien';
  if (e.debtRepayment) return 'julien';
  if (isCouple(e)) return 'shared';
  return e.owner === 'Carla' || e.split === 'C' ? 'carla' : 'julien'
}

function recurrenceDisplay(item) {
  let months = Array.isArray(item?.activeMonths) ? [...new Set(item.activeMonths.map(Number).filter(
    m => Number.isInteger(m) && m >= 1 && m <= 12))].sort((a, b) => a - b) : [];
  if (!months.length && Number(item?.recurrence) > 0) {
    let frequency = Number(item.recurrence),
      start = /^\d{4}-(0[1-9]|1[0-2])$/.test(item.recurrenceStart || '') ? item.recurrenceStart :
      '';
    if (start && Number.isInteger(frequency)) {
      const [year, month] = start.split('-').map(Number);
      months = [...new Set(Array.from({
        length: Math.ceil(12 / frequency)
      }, (_, i) => new Date(year, month - 1 + i * frequency, 1).getMonth() + 1))].sort((a, b) =>
        a - b)
    }
  }
  if (!months.length) return '';
  const names = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.',
    'nov.', 'déc.'
  ];
  let label = months.length === 12 ? 'Tous les mois' : months.length === 10 && months.every((m,
    i) => m === i + 1) ? 'Jan–Oct' : months.map(m => names[m - 1]).join(', ');
  return ` · ${label}${item.recurrenceEnd?` jusqu’au ${item.recurrenceEnd}`:''}`
}

function expenseListMarkup(list) {
  if (!['day', 'category', 'type'].includes(expenseSort)) return list.map(e => rowExpense(e)).join(
    '');
  let groups = [];
  if (expenseSort === 'day') {
    // Build by the complete ISO date, then sort the groups independently of
    // input order; day-of-month labels are not unique across month boundaries.
    const byDate = new Map();
    for (const expense of list) {
      let group = expenseGroupingKey(expense), current = byDate.get(group.key);
      if (current) current.items.push(expense);
      else byDate.set(group.key, {key: group.key, label: group.label, items: [expense]});
    }
    groups = [...byDate.values()].sort((a, b) => {
      if (a.key === 'day:none') return b.key === 'day:none' ? 0 : 1;
      if (b.key === 'day:none') return -1;
      return a.key.localeCompare(b.key);
    });
  } else {
    for (const expense of list) {
      let group = expenseGroupingKey(expense);
      let last = groups[groups.length - 1];
      if (last && last.key === group.key) last.items.push(expense);
      else groups.push({key: group.key, label: group.label, items: [expense]});
    }
  }
  return groups.map(group => {
    let cents = group.items.reduce((sum, e) => sum + Math.round((Number(expenseAmount(e)) ||
      0) * 100), 0);
    return `<section class="breakdown-group expense-group"><header class="breakdown-group-head"><strong>${esc(group.label)}</strong><b>${eur(cents/100)}</b></header>${group.items.map(e=>rowExpense(e)).join('')}</section>`
  }).join('')
}

function expenseGroupingKey(e, sort = expenseSort) {
  if (sort === 'day') {
    let date = suiviExpenseDisplayDate(e, monthKey), valid = /^\d{4}-\d{2}-\d{2}$/.test(date);
    return {key:valid?`day:${date}`:'day:none',label:valid?`Le ${Number(date.slice(8,10))}`:'Sans jour'}
  }
  if (sort === 'category') {
    let category = String(e.category || '').trim();
    return {
      key: `category:${category.toLocaleLowerCase('fr')}`,
      label: category || 'Sans catégorie'
    }
  }
  if (sort === 'type') {
    let type = String(e.type || '').trim();
    return {
      key: `type:${type.toLocaleLowerCase('fr')}`,
      label: budgetTypeLabel(type) || 'Sans type'
    }
  }
  return null
}

function setBudgetRuleType(expense, type) {
  if (!expense || !['ESS', 'L', 'EP'].includes(type)) return false;
  if (type === expense.type) delete expense.budgetRuleTypeOverride;
  else expense.budgetRuleTypeOverride = type;
  return true
}

function shortDate(date) {
  if (!date) return '';
  let m = String(date).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}` : date
}

function effectiveBudgetRuleType(expense) {
  const override = expense?.budgetRuleTypeOverride;
  return ['ESS', 'L', 'EP'].includes(override) ? override : expense?.type
}

function rowExpense(e) {
  let auto = !!e.autoHousingAdjustment,
    account = !!(e.autoAccountOperation || e.accountOperation),
    repay = !!e.debtRepayment,
    multi = e.mode === 'Multiple',
    paid = isPaid(e),
    shared = isCouple(e),
    parts = isParts(e),
    sh = shares(e),
    day = expenseDay(e),
    chips = expenseTags(e);
  let lineRows = parts ? `<div class="expense-part-lines">${[['J','Julien',sh[0],e.dayJulien,e.paidJulien],['C','Carla',sh[1],e.dayCarla,e.paidCarla]].map(([who,name,amount,pday,isChecked])=>`<div class="expense-part-line ${isChecked?'paid':''}"><strong class="expense-part-name person-color ${who==='J'?'julien-text':'carla-text'}">${name}</strong><b>${eur(amount)}</b><label class="expense-payment-day" aria-label="Jour payé pour ${name} · ${esc(e.name)}"><span>${isChecked?'Payé · jour réel':'Jour payé'}</span><input type="number" inputmode="numeric" min="1" max="31" step="1" placeholder="—" value="${expensePaidDay(e,who==='J'?'Julien':'Carla')}" data-paid-day-expense="${esc(e.id)}" data-paid-person="${who==='J'?'Julien':'Carla'}" aria-label="Jour payé pour ${name}, de 1 à 31"></label>${monthDayControl(e,who==='J'?'Julien':'Carla')}</div>`).join('')}</div>` : multi ? paymentMarkup(e) : account ?
    `<div class="expense-single-line"><span class="expense-paid-label">Opération automatique · ${esc(e.pairGroup||'')}</span></div>` : repay ? `<div class="expense-single-line"><span class="expense-paid-label">Remboursé · ${esc(e.reimbursementDate||'')}</span></div>` : `<div class="expense-single-line ${paid?'paid':''}"><label class="expense-payment-day" aria-label="Jour payé pour ${esc(e.name)}"><span>${paid?'Payé · jour réel':'Jour payé'}</span>${(shared&&e.settlementMode==='avance')||((e.owner==='Julien'||e.owner==='Carla')&&e.payer!==(e.owner==='Julien'?'J':'C'))?`<span class="expense-paid-by">par ${esc(payerName(e.payer).toLocaleLowerCase('fr'))}</span>`:''}<input type="number" inputmode="numeric" min="1" max="31" step="1" placeholder="—" value="${expensePaidDay(e)}" data-paid-day-expense="${esc(e.id)}" aria-label="Jour payé pour ${esc(e.name)}, de 1 à 31"></label></div>`;
  let lastDate = multi ? latestPaymentDate(e) : '',
    amountSummary = (multi || parts) ? `<div class="payment-summary">Payé ${eur(paidAmount(e))} sur ${eur(e.amount)}${lastDate?` · dernier ${lastDate}`:''}</div>` : '';
  return `<article class="expense-card ${expenseAmountClass(e)} ${paid?'paid':''}"><div class="expense-top"><div class="expense-heading">${auto?`<span class="expense-day auto-expense-day">J${esc(Number.isInteger(Number(e.day))&&Number(e.day)>=1&&Number(e.day)<=31?Number(e.day):15)}</span>`:account?dayBadge(day):monthDayControl(e)}<div class="expense-name" ${auto||account||repay?'':`data-edit="${esc(e.id)}"`}>${esc(e.name)}${auto||account?' · automatique':''}${e.amountEstimated?' · estimé':''}</div></div><div class="expense-total"><div class="expense-total-value"><b class="${expenseAmountClass(e)}">${eur(expenseAmount(e))}</b>${amountSummary}</div>${auto||account?`<span class="auto-row-tag">AUTO</span>${(e.operationRole?.startsWith('paid-')||e.operationRole==='repayment-debt-clear')?`<button class="danger" data-delete-account-payment="${esc(e.pairGroup||'')}:${esc(e.operationRole)}" aria-label="Supprimer le remboursement associé">×</button>`:''}`:`<button class="danger" data-delete="${esc(e.id)}" aria-label="Supprimer ${esc(e.name)}">×</button>`}</div></div>${lineRows}${shared?`<div class="share-lines expense-shares">${shareMarkup(e).replace('<div class="share-lines">','').replace('</div>','')}</div>`:''}<div class="expense-chips">${chips.map(c=>`<span role="button" tabindex="0" data-expense-tag="${esc(c)}" aria-label="Filtrer les dépenses : ${esc(c)}">${esc(c)}</span>`).join('')}${recurrenceDisplay(e)?`<span class="expense-recurrence-pill" role="button" tabindex="0" data-expense-recurrence-filter="${esc(recurrenceFilterKey(e))}" aria-label="Filtrer les dépenses : récurrence ${esc(recurrenceFilterKey(e))}">Récurrence${esc(recurrenceDisplay(e))}</span>`:''}</div></article>`
}

function budgetRuleCategoryData(view = 'Foyer', items = expenseItemsForMonth()) {
  const id = view === 'Julien' ? 'J' : view === 'Carla' ? 'C' : null;
  const definitions = [
    ['Essentiels', 'ESS', .5, '#b7f36a', 'Logement, charges, courses…'],
    ['Loisirs', 'L', .3, '#73d8b2', 'Abonnements, dépenses personnelles…'],
    ['Épargne', 'EP', .2, '#f3c773', 'Épargne et placements…']
  ];
  return definitions.map(([name, type, target, color, description]) => {
    const entries = items.filter(e => effectiveBudgetRuleType(e) === type).map(e => {
      const split = shares(e);
      return {
        id: e.id,
        type: e.type,
        budgetType: type,
        name: e.name || 'Dépense',
        julien: Math.max(0, Number(split[0]) || 0),
        carla: Math.max(0, Number(split[1]) || 0)
      }
    }).filter(e => id ? e[id === 'J' ? 'julien' : 'carla'] > 0 : e.julien + e.carla > 0);
    const julien = entries.reduce((n, e) => n + e.julien, 0),
      carla = entries.reduce((n, e) => n + e.carla, 0);
    return {
      name,
      type,
      target,
      color,
      description,
      entries,
      julien,
      carla,
      amount: id ? (id === 'J' ? julien : carla) : julien + carla
    };
  });
}

function expenseAmount(e) {
  return e.debtRepayment || e.autoAccountOperation || e.accountOperation ? Number(e.amount) || 0 :
    isParts(e) || e.mode === 'Multiple' ? Math.max(0, (Number(e.amount) || 0) - paidAmount(e)) :
    Number(e.amount) || 0
}

function pendingRows(limit = 100) {
  let a = visibleExpenses().filter(e => !isPaid(e)).slice(0, limit);
  return a.length ? `<div class="list">${a.map(e=>rowExpense(e)).join('')}</div>` :
    '<div class="card note">Tout est pointé — joli travail ✨</div>'
}

function expenseView() {
  let query = expenseSearch.trim().toLocaleLowerCase('fr'),
    tags = expenseFilterTags(),
    searchFiltered = [...expenseItemsForMonth(), ...accountOperationsForMonth()].filter(e => ![
      'remaining-', 'default-'
    ].some(prefix => String(e.operationRole || '').startsWith(prefix))).filter(e => isForPerson(e,
      personFilter)).filter(e => !query || [e.name, ...expenseTags(e), budgetTypeLabel(e.type)]
      .some(value => String(value || '').toLocaleLowerCase('fr').includes(query))).filter(e => !
      selectedExpenseTags.length || selectedExpenseTags.some(tag => tag.startsWith('category:') ?
        String(e.category || '') === tag.slice(9) : tag.startsWith('type:') ? String(e.type ||
        '') === tag.slice(5) : tag.startsWith('recurrence:') && recurrenceDisplay(e) &&
        recurrenceFilterKey(e) === tag.slice(11))),
    allList = sortExpenses(searchFiltered),
    hiddenPaid = !!data.hidePaidExpenses,
    hiddenCount = hiddenPaid ? allList.filter(isPaid).length : 0,
    list = hiddenPaid ? allList.filter(e => !isPaid(e)) : allList;
  return `<div class="eyebrow">Le détail du foyer</div><h1 class="hero">Les <em>dépenses.</em></h1>${personSegments()}<div class="expense-controls"><div class="expense-control-row">${sortSelect()}${expenseTagsSelect(tags)}<div class="paid-filter-row"><button type="button" class="paid-filter ${hiddenPaid?'selected':''}" id="expensePaidFilter" aria-pressed="${hiddenPaid}">Dépenses payées · ${hiddenPaid?'masquées':'affichées'}</button>${hiddenCount?`<span class="paid-hidden-count">${hiddenCount} masquée${hiddenCount>1?'s':''}</span>`:''}</div></div><div class="expense-search-row"><input class="expense-search" id="expenseSearch" type="search" value="${esc(expenseSearch)}" placeholder="Rechercher par nom, catégorie ou type…" aria-label="Rechercher par nom, catégorie ou type" autocomplete="off"></div></div><div class="sectionhead"><h2>${list.length} dépenses</h2></div>${filteredSummary(allList)}<div class="list expense-list">${expenseListMarkup(list)||'<div class="empty">Aucune dépense à afficher.</div>'}</div>`
}
function expenseTags(e) {
  let shared = isCouple(e),
    parts = isParts(e),
    tags = [String(e.category || ''), shared ? 'Commun' : 'Perso'];
  if (shared && parts) tags.push('Chacun sa part');
  else if (shared) tags.push(`${payerName(e.payer||'J')} avance`);
  if (e.type) tags.push(String(e.type));
  return tags.filter(Boolean)
}

function budgetTypeLabel(type) {
  return ({
    ESS: 'Essentiel',
    L: 'Loisir',
    EP: 'Épargne'
  })[type] || String(type || '')
}

function dayBadge(day) {
  return day ? `<span class="expense-day">J${esc(day)}</span>` : `<span class="expense-day no-day">Sans jour</span>`
}

function latestPaymentDate(e, k = monthKey) {
  let dates = paymentsFor(e, k).map(p => String(p.date || '')).filter(d => /^\d{4}-\d{2}-\d{2}$/
    .test(d));
  return dates.length ? shortDate(dates.reduce((latest, d) => d > latest ? d : latest)) : ''
}

function paymentMarkup(e) {
  if (e.mode !== 'Multiple') return '';
  let raw = e.payments?.[monthKey] || [],
    ps = raw.map((p, index) => ({
      p,
      index
    })).filter(({
      p
    }) => !p.cancelled);
  return `${ps.length?`<div class="expense-payment-lines">${ps.map(({p,index})=>`<div class="expense-payment-entry"><div class="expense-payment-line"><input class="payment-date-edit" type="date" value="${esc(p.date||'')}" data-payment-date="${esc(e.id)}" data-payment-index="${index}" aria-label="Date réelle du paiement"><span class="expense-line-person">${esc(payerName(p.payer||e.payer))}</span><b>${eur(p.amount)}</b><span class="expense-payment-recorded">Payé</span><button type="button" class="danger payment-edit payment-edit-icon" data-edit-payment="${esc(e.id)}" data-payment-index="${index}" title="Modifier le paiement" aria-label="Modifier le paiement">✎</button><button type="button" class="danger payment-delete" data-del-payment="${esc(e.id)}" data-payment-index="${index}" title="Supprimer le paiement" aria-label="Supprimer ce paiement">×</button></div>${p.comment?`<small class="payment-comment">${esc(p.comment)}</small>`:''}</div>`).join('')}</div>`:''}<button class="textbtn expense-add-payment" data-add-payment="${esc(e.id)}" type="button">+ Ajouter un paiement</button>`
}

function shareMarkup(e) {
  if (!isCouple(e)) return '';
  let [j, c] = shares(e);
  return `<div class="share-lines"><span class="share-tag">Julien · ${eur(j)}</span><span class="share-tag carla">Carla · ${eur(c)}</span></div>`
}

function budgetRuleBlock(view = budgetRuleView) {
  const household = view === 'Foyer',
    id = view === 'Julien' ? 'J' : 'C',
    income = household ? valIncome('J') + valIncome('C') : valIncome(id),
    groups = budgetRuleCategoryData(view);
  const switcher = ['Foyer', 'Julien', 'Carla'].map(name => `<button type="button" class="person-segment ${view===name?'selected '+(name==='Foyer'?'all':name.toLowerCase()):''}" data-budget-rule-view="${name}" aria-pressed="${view===name}">${name}</button>`).join('');
  return `<section class="card home-budget-rule" aria-label="Règle 50/30/20"><div class="home-budget-rule-head"><div><div class="home-household-kicker">Repère de budget</div><h2>La règle 50/30/20</h2></div><span class="small">Revenus · ${eur(income)}</span></div><div class="person-segments budget-rule-switch" role="group" aria-label="Vue de la règle 50/30/20">${switcher}</div>${household?`<div class="budget-rule-legend" aria-label="Répartition par personne"><span><i class="carla"></i>Carla</span><span><i class="julien"></i>Julien</span></div>`:''}<div class="budget-rule-categories">${groups.map(group=>{
  const type=group.type,target=income*group.target,portion=group=>target?Math.max(0,Math.min(group/target*100,100)):0;
  const bars=household?`<span class="budget-rule-segment carla" style="width:${group.amount?portion(group.amount)*group.carla/group.amount:0}%" title="Carla · ${eur(group.carla)}"></span><span class="budget-rule-segment julien" style="width:${group.amount?portion(group.amount)*group.julien/group.amount:0}%" title="Julien · ${eur(group.julien)}"></span>`:`<span class="budget-rule-segment ${id==='J'?'julien':'carla'}" style="width:${portion(group.amount)}%"></span>`;
  const lines=group.entries.map(item=>{let amount=household?item.julien+item.carla:item[id==='J'?'julien':'carla'],splitInfo=household?`<small class=\"budget-rule-split-detail\">${item.carla?`<span class=\"carla-text\">Carla ${eur(item.carla)}</span>`:''}${item.carla&&item.julien?' · ':''}${item.julien?`<span class=\"julien-text\">Julien ${eur(item.julien)}</span>`:''}</small>`:'',assignment=`<label class=\"budget-rule-assignment-label\"><span>Classer dans</span><select class=\"budget-rule-assignment\" data-budget-rule-category-change=\"${type}\" data-expense-id=\"${esc(item.id)}\" aria-label=\"Catégorie 50/30/20 pour ${esc(item.name)}\">${[['ESS','Essentiels'],['L','Loisirs'],['EP','Épargne']].map(([value,label])=>`<option value=\"${value}\" ${value===type?'selected':''}>${label}</option>`).join('')}</select></label>`;return `<li><span>${esc(item.name)}${splitInfo}</span><b>${eur(amount)}</b>${assignment}</li>`}).join('');
  return `<details class=\"budget-rule-category\" data-budget-rule-category=\"${type}\" ${budgetRuleOpenCategory===type?'open':''}><summary><span class="budget-rule-title"><b>${group.name}</b><small>${group.description} · ${income?Math.round(group.amount/income*100):0}% du revenu · repère ${group.target*100}%</small></span><span class="budget-rule-total"><b>${eur(group.amount)}</b><small>cible ${eur(target)}</small></span><span class="budget-rule-chevron" aria-hidden="true">⌄</span><span class="bar budget-rule-bar" role="img" aria-label="${group.name} · ${eur(group.amount)} sur ${eur(target)}">${bars}</span></summary><ul class="budget-rule-items">${lines||'<li class="budget-rule-empty">Aucun élément pour cette vue.</li>'}</ul></details>`;
 }).join('')}</div></section>`;
}
