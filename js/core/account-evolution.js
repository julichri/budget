'use strict';

function trackingProjection() {
  let [yy, mm] = monthKey.split('-').map(Number), days = new Date(yy, mm, 0).getDate(), now =
    getToday(), currentKey = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`, today = monthKey === currentKey ? Math.min(
      now.getDate(), days) : monthKey < currentKey ? days : 1, stored = latestBalanceDate(monthKey),
    balanceAnchorDate = stored || (data.balanceAdjustments || []).filter(a => String(a.date || '')
      .startsWith(monthKey + '-')).map(a => a.date).sort().at(-1) || '', anchor = stored ? Math.max(
      1, Math.min(days, Number(stored.slice(8, 10)) || today)) : balanceAnchorDate ? Math.max(1,
      Math.min(days, Number(balanceAnchorDate.slice(8, 10)) || today)) : today, realRecord =
    stored ? balanceRecordFor(stored) : null, actual = {
      J: Array(days + 1).fill(0),
      C: Array(days + 1).fill(0)
    }, planned = {
      J: Array(days + 1).fill(0),
      C: Array(days + 1).fill(0)
    };
  const add = (kind, person, amount, day) => {
    amount = Number(amount) || 0;
    if (Math.abs(amount) <= .005) return;
    let d = Number(day);
    if (!Number.isInteger(d) || d < 1) d = kind === 'planned' ? Math.min(days, today + 1) : today;
    d = Math.min(days, d);
    if (kind === 'planned' && d < today) d = Math.min(days, today + 1);
    if (kind === 'planned' && d <= anchor) d = Math.min(days, anchor + 1);
    if (kind === 'actual' && d > today) kind = 'planned';
    (kind === 'actual' ? actual : planned)[person][d] += amount
  };
  for (const inc of data.incomes || []) {
    if (!activeIncomeInMonth(inc)) continue;
    let person = inc.person === 'C' ? 'C' : 'J',
      day = inc.day == null || inc.day === '' ? null : Number(inc.day),
      slots = day && day >= 1 ? [Math.min(day, days)] : [1, 8, 15, 22].map(d => Math.min(d, days));
    for (const d of slots) {
      let received = inc.receivedDays?.[monthKey]?.[String(d)],
        kind = received === undefined ? (d <= today ? 'actual' : 'planned') : (received ? 'actual' :
          'planned');
      add(kind, person, (Number(inc.amount) || 0) / slots.length, d)
    }
  }
  for (const e of expenseItemsForMonth()) {
    for (const person of ['J', 'C']) {
      let contribution = trackingExpenseContribution(e, person),
        paidCents = Math.round(contribution.paid * 100),
        remaining = contribution.remaining;
      if (e.mode === 'Multiple' && !isParts(e)) {
        let left = paidCents;
        for (const payment of paymentsFor(e)) {
          let owner = payment.payer === 'C' ? 'C' : payment.payer === 'J' ? 'J' : (e.payer === 'C' ?
            'C' : 'J');
          if (owner !== person || left <= 0) continue;
          let cents = Math.min(left, Math.max(0, Math.round((Number(payment.amount) || 0) * 100)));
          left -= cents;
          let dt = dateKey(payment.date),
            day = dt.startsWith(monthKey + '-') ? Number(dt.slice(8, 10)) : today;
          add('actual', person, -cents / 100, day)
        }
      } else if (paidCents) {
        let who = isParts(e) ? (person === 'J' ? 'Julien' : 'Carla') : '',
          dt = paidDateFor(e, monthKey, who),
          day = dt ? Number(dt.slice(8, 10)) : today;
        add('actual', person, -paidCents / 100, day)
      }
      let due = isParts(e) ? effectiveExpenseDay(e, monthKey, person === 'J' ? 'Julien' : 'Carla') :
        effectiveExpenseDay(e);
      add('planned', person, -remaining, due);
    }
  }
  // Les opérations appariées alimentent les deux soldes individuels : payées à la date réelle,
  // dette résiduelle au jour prévu ou demain si elle est échue.
  for (const e of accountOperationsForMonth()) {
    let role = String(e.operationRole || ''),
      isSettled = role.startsWith('paid-'),
      isRemainder = role.startsWith('remaining-') || role.startsWith('default-');
    if (!isSettled && !isRemainder) continue;
    let date = dateKey(e.operationDate || e.paidDates?.[monthKey] || ''),
      day = date.startsWith(monthKey + '-') ? Number(date.slice(8, 10)) : Number(e.day) || null,
      person = e.owner === 'Julien' ? 'J' : 'C',
      kind = isSettled ? 'actual' : 'planned';
    add(kind, person, Number(e.amount) || 0, day);
  }
  // Un solde réel est un point d'ancrage : ignorer les flux du jour à cet endroit.
  for (const person of ['J', 'C']) {
    actual[person][anchor] = 0;
    planned[person][anchor] = 0
  }
  const anchorDate = stored || `${monthKey}-${String(anchor).padStart(2,'0')}`,
    anchorUnpaid = {
      J: 0,
      C: 0
    };
  for (const event of chartEvents('Toutes', 'balance', monthKey)) {
    if (event.type === 'expense' && !event.checked && String(event.status || '').startsWith(
        'À payer') && (event.realDate || event.date) === anchorDate) anchorUnpaid[event.person ===
      'C' ? 'C' : 'J'] += Number(event.amount) || 0
  }
  const balances = {
    J: Array(days + 1).fill(null),
    C: Array(days + 1).fill(null)
  };
  for (const person of ['J', 'C']) {
    const anchors = Object.keys(data.realBalances || {}).filter(date => date.startsWith(monthKey +
        '-') && date <= `${monthKey}-${String(today).padStart(2,'0')}` && balanceRecordFor(date)?.[person] !== null &&
      balanceRecordFor(date)?.[person] !== undefined && Number.isFinite(Number(balanceRecordFor(
        date)[person]))).sort().map(date => ({
      date,
      day: Number(date.slice(8, 10)),
      value: Number(balanceRecordFor(date)[person])
    }));
    if (anchors.length) balances[person] = rebaseBalanceSeries({
      days,
      today,
      anchors,
      actual: actual[person],
      planned: planned[person],
      manual: Array(days + 1).fill(0),
      opening: Number(data.openingBalances?.[person]) || 0
    }).balances
  }
  return {
    days,
    today,
    anchor,
    balanceDate: stored,
    hasRealBalance: ['J', 'C'].some(p => balances[p][anchor] !== null),
    points: Array.from({
      length: days + 1
    }, (_, day) => ({
      day,
      julien: balances.J[day],
      carla: balances.C[day]
    })),
    balances
  }
}

function projection() {
  let [y, m] = monthKey.split('-').map(Number), days = new Date(y, m, 0).getDate(), flows = Array
    .from({
      length: days + 1
    }, () => ({
      incJ: 0,
      incC: 0,
      expJ: 0,
      expC: 0
    }));

  function add(amount, day, key) {
    let slots = Number.isInteger(day) && day >= 1 ? [Math.min(day, days)] : [1, 8, 15, 22].map(d =>
      Math.min(d, days));
    if (slots.length === 1) flows[slots[0]][key] += amount;
    else slots.forEach(d => flows[d][key] += amount / 4)
  }
  for (const inc of data.incomes || []) {
    if (!activeIncomeInMonth(inc)) continue;
    let day = inc.day == null || inc.day === '' ? null : Number(inc.day),
      p = inc.person === 'C' ? 'C' : 'J',
      slots = day && day >= 1 ? [Math.min(day, days)] : [1, 8, 15, 22].map(d => Math.min(d, days));
    for (const d of slots) {
      let received = inc.receivedDays?.[monthKey]?.[String(d)],
        actualDate = inc.receivedDatesByDay?.[monthKey]?.[String(d)],
        actualDay = Number(String(actualDate || '').slice(8, 10)),
        kind = received === undefined ? (d <= today ? 'actual' : 'planned') : (received ? 'actual' :
          'planned');
      add(kind, p, (Number(inc.amount) || 0) / slots.length, kind === 'actual' && actualDate
        ?.startsWith(monthKey + '-') ? actualDay : d)
    }
  }
  for (const e of expenseItemsForMonth()) {
    if (e.debtRepayment && e.reimbursedMonths?.[monthKey] === false) continue;
    let amount = e.debtRepayment ? (Number(e.amount) || 0) : Math.max(0, Number(e.amount) || 0),
      day = effectiveExpenseDay(e);
    if (e.debtRepayment) {
      let from = e.reimbursementFrom === 'C' ? 'C' : 'J',
        to = from === 'C' ? 'J' : 'C',
        value = Math.abs(amount);
      add(value, day, from === 'J' ? 'expJ' : 'expC');
      add(value, day, to === 'J' ? 'incJ' : 'incC')
    } else if (isParts(e)) {
      let [j, c] = shares(e), dj = effectiveExpenseDay(e, monthKey, 'Julien'), dc =
        effectiveExpenseDay(e, monthKey, 'Carla');
      add(j, dj, 'expJ');
      add(c, dc, 'expC')
    } else {
      let account = (e.owner === 'Julien' || e.owner === 'Carla') ? (e.owner === 'Julien' ? 'J' :
        'C') : (e.split === 'J' ? 'J' : e.split === 'C' ? 'C' : e.payer === 'C' ? 'C' : 'J');
      add(amount, day, account === 'J' ? 'expJ' : 'expC')
    }
  }
  for (const r of (data.reimbursements?.[monthKey] || [])) {
    let date = String(r.date || ''),
      day = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Number(date.slice(8, 10)) : null;
    if (!day) {
      let n = Number(r.day);
      day = n >= 1 && n <= 31 ? n : null
    }
    let from = r.from === 'C' ? 'C' : 'J',
      to = from === 'J' ? 'C' : 'J',
      amount = Number(r.amount) || 0;
    if (r.reimbursedMonths?.[monthKey] === false) continue;
    add(-amount, day, from === 'J' ? 'expJ' : 'expC');
    add(amount, day, to === 'J' ? 'incJ' : 'incC')
  }
  let startJ = balanceFor('J'),
    startC = balanceFor('C'),
    j = startJ,
    c = startC,
    points = [{
      day: 0,
      julien: j,
      carla: c
    }];
  for (let d = 1; d <= days; d++) {
    let f = flows[d];
    if (j !== null) j += f.incJ - f.expJ;
    if (c !== null) c += f.incC - f.expC;
    points.push({
      day: d,
      julien: j === null ? null : Math.round(j * 100) / 100,
      carla: c === null ? null : Math.round(c * 100) / 100
    })
  }
  let jvals = points.map(p => p.julien).filter(v => v !== null),
    cvals = points.map(p => p.carla).filter(v => v !== null);
  return {
    days,
    points,
    minJ: jvals.length ? Math.min(...jvals) : null,
    minC: cvals.length ? Math.min(...cvals) : null
  }
}

function chartSeriesLabel(p) {
  return p === 'J' ? 'Julien' : p === 'C' ? 'Carla' : 'Tout'
}

function balanceAdjustmentLabel(person) {
  return 'Ajustement solde' + (person === 'C' ? ' Carla' : person === 'J' ? ' Julien' : '')
}

function isMultipleRemainingLedgerEvent(e) {
  if (!e || e.type !== 'expense' || !String(e.sub || '').startsWith('remaining:')) return false;
  const expense = (data.expenses || []).find(x => String(x.id) === String(e.id));
  return expense?.mode === 'Multiple' && !isParts(expense)
}

function hasIndicativeExpenseDay(e, k = monthKey, who = '') {
  if (e?.mode === 'Multiple' && !isParts(e)) return false;
  const overrides = who ? e?.[`dayOverrides${who}`] : e?.dayOverrides,
    override = Number(overrides?.[k]);
  if (Number.isInteger(override) && override >= 1 && override <= 31) return true;
  const value = who ? e?.[who === 'Julien' ? 'dayJulien' : 'dayCarla'] : e?.day,
    day = Number(value);
  return Number.isInteger(day) && day >= 1 && day <= 31
}

function isNoIndicativeDayRemainingEvent(e) {
  return e?.type === 'expense' && e.noIndicativeDayRemaining === true
}

function compareChartLedgerEvents(a, b) {
  return a.plotDay - b.plotDay || Number(!isNoIndicativeDayRemainingEvent(a)) - Number(!
    isNoIndicativeDayRemainingEvent(b)) || a.order - b.order
}

function chartEvents(person, chart = 'balance', k = monthKey) {
  const [yy, mm] = k.split('-').map(Number), days = new Date(yy, mm, 0).getDate(), now = getToday(),
    cur = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`, today = k === cur ? Math.min(now.getDate(), days) : k < cur ?
    days : 1, rows = [];
  let order = 0,
    storedAnchor = latestBalanceDate(k),
    adjustmentAnchor = (data.balanceAdjustments || []).filter(a => String(a.date || '').startsWith(
      k + '-')).map(a => a.date).sort().at(-1) || '',
    anchorDay = Number((storedAnchor || adjustmentAnchor || '').slice(8, 10)) || 0;
  const dayOf = v => {
      let d = Number(String(v || '').slice(8, 10));
      return Number.isInteger(d) && d >= 1 && d <= days ? d : null
    },
    dateOf = d => `${k}-${String(Math.max(1,Math.min(days,Number(d)||today))).padStart(2,'0')}`;
  const add = x => {
    x.amount = Math.round((Number(x.amount) || 0) * 100) / 100;
    const deferred = !x.checked && !x.noIndicativeDayRemaining && (x.day < today || x.day <=
      anchorDay);
    x.plotDay = deferred ? Math.min(days, Math.max(today + 1, anchorDay + 1)) : x.day;
    x.plotDate = dateOf(x.plotDay);
    x.order = order++;
    rows.push(x)
  };
  const selected = id => person === 'Toutes' || person === id;
  if (chart === 'balance') {
    // Cash-flow ledger identique aux flux utilisés par trackingProjection: revenus du titulaire,
    // dépenses débitées au payeur réel, puis opérations de règlement en impacts opposés.
    // Une ligne par enregistrement revenu (les revenus distincts, même libellé/personne, restent séparés).
    // Les échéances hebdomadaires 1/8/15/22 restent une logique de projection, pas quatre lignes de ledger.
    for (const i of data.incomes || []) {
      if (!activeIncomeInMonth(i, k)) continue;
      let who = i.person === 'C' ? 'C' : 'J';
      if (!selected(who)) continue;
      let configured = incomeDay(i, k),
        theoretical = theoreticalIncomeDay(i, k),
        plannedDay = Math.min(days, configured || theoretical || 1),
        received = i.receivedMonths?.[k] === true,
        actual = dateKey(i.receivedDates?.[k]),
        date = received && actual.startsWith(k + '-') ? actual : dateOf(received ? today :
          plannedDay),
        day = dayOf(date) || plannedDay;
      add({
        type: 'income',
        id: i.id,
        sub: 'month',
        name: i.name || 'Revenu',
        person: who,
        amount: Number(i.amount) || 0,
        checked: received,
        date,
        day,
        theoreticalDay: theoretical || configured || plannedDay,
        realDate: date,
        status: received ? 'Reçu' : 'À recevoir'
      })
    }
    for (const adjustment of (data.balanceAdjustments || [])) {
      let who = adjustment.person === 'C' ? 'C' : 'J',
        date = dateKey(adjustment.date);
      if (!selected(who) || !date || !date.startsWith(k + '-')) continue;
      let day = dayOf(date);
      if (!day) continue;
      add({
        type: 'balance-adjustment',
        id: String(adjustment.id),
        name: balanceAdjustmentLabel(who),
        person: who,
        amount: Number(adjustment.amount) || 0,
        enteredBalance: adjustment.enteredBalance,
        checked: true,
        date,
        realDate: date,
        day,
        theoreticalDay: day,
        status: `Ajustement enregistré · ${who==='J'?'Julien':'Carla'}`
      })
    }
    for (const e of expenseItemsForMonth(k)) {
      const people = ['J', 'C'];
      for (const id of people) {
        if (!selected(id)) continue;
        let contribution = trackingExpenseContribution(e, id, k),
          paidCents = Math.round(contribution.paid * 100),
          who = id === 'J' ? 'Julien' : 'Carla',
          theoreticalDay = theoreticalExpenseDay(e, k, isParts(e) ? who : '') ||
          effectiveExpenseDay(e, k, isParts(e) ? who : '') || today;
        if (e.mode === 'Multiple' && !isParts(e)) {
          let left = paidCents;
          for (const [n, payment] of paymentsFor(e, k).entries()) {
            let owner = payment.payer === 'C' ? 'C' : payment.payer === 'J' ? 'J' : (e.payer ===
              'C' ? 'C' : 'J');
            if (owner !== id || left <= 0) continue;
            let cents = Math.min(left, Math.max(0, Math.round((Number(payment.amount) || 0) *
            100)));
            left -= cents;
            if (!cents) continue;
            let date = dateKey(payment.date) || dateOf(today);
            add({
              type: 'expense',
              id: e.id,
              sub: `payment:${n}`,
              name: e.name || 'Dépense',
              person: id,
              amount: -cents / 100,
              checked: true,
              date,
              day: dayOf(date) || today,
              theoreticalDay,
              realDate: date,
              status: 'Payé · avancé par ' + who,
              comment: payment.comment || ''
            })
          }
        } else if (paidCents > 0) {
          let suffix = isParts(e) ? (id === 'J' ? 'Julien' : 'Carla') : '',
            dt = paidDateFor(e, k, suffix),
            date = dt || dateOf(today);
          add({
            type: 'expense',
            id: e.id,
            sub: `paid:${id}`,
            name: e.name || 'Dépense',
            person: id,
            amount: -paidCents / 100,
            checked: true,
            date,
            day: dayOf(date) || today,
            theoreticalDay,
            realDate: date,
            status: isParts(e) ? 'Payé par ' + who : 'Payé par ' + who
          })
        }
        let remaining = Math.round(contribution.remaining * 100);
        if (remaining > 0) {
          let due = isParts(e) ? (theoreticalExpenseDay(e, k, id === 'J' ? 'Julien' : 'Carla') ||
              effectiveExpenseDay(e, k, id === 'J' ? 'Julien' : 'Carla')) : (theoreticalExpenseDay(
              e, k) || effectiveExpenseDay(e, k)),
            noIndicativeDay = !hasIndicativeExpenseDay(e, k, isParts(e) ? who : '');
          if (noIndicativeDay && (k !== cur || today >= days)) continue;
          let date = noIndicativeDay ? dateOf(today + 1) : dateOf(due || today);
          add({
            type: 'expense',
            id: e.id,
            sub: `remaining:${id}`,
            name: e.name || 'Dépense',
            person: id,
            amount: -remaining / 100,
            checked: false,
            date,
            day: dayOf(date) || today,
            theoreticalDay: noIndicativeDay ? today + 1 : theoreticalDay,
            realDate: date,
            noIndicativeDayRemaining: noIndicativeDay,
            status: 'À payer · ' + who
          })
        }
      }
    }
    for (const op of accountOperationsForMonth(k)) {
      const id = op.owner === 'Julien' ? 'J' : 'C';
      if (!selected(id)) continue;
      let role = String(op.operationRole || ''),
        sourceId = role.startsWith('paid-') ? String(op.pairGroup || '').replace(
          /^(?:paid|repayment):/, '') : undefined,
        source = (data.reimbursements?.[k] || []).find(r => String(r.id) === sourceId) || (data
          .expenses || []).find(x => x.debtRepayment && String(x.id) === sourceId),
        settled = role.startsWith('paid-') && (source?.reimbursedMonths?.[k] !== false),
        settlementDone = role.startsWith('remaining-') || role.startsWith('default-') ? !!data
        .accountSettlementDates?.[k] : false,
        date = dateKey(settlementDone ? data.accountSettlementDates[k] : (settled ? op
          .operationDate : op.paidDates?.[k]) || '') || dateOf(op.day),
        impact = Number(op.amount || 0);
      if (Math.abs(impact) < .005) continue;
      let type = role.startsWith('paid-') ? 'refund' : 'settlement',
        kind = role.startsWith('paid-') ? 'Remboursement' : 'Règlement',
        status = role === 'paid-debtor' ? `Payé · ${id==='J'?'Julien':'Carla'}` : role === 'paid-payer' ?
        `Payé · ${id==='J'?'Julien':'Carla'}` : role === 'paid-receiver' ? `Reçu · ${id==='J'?'Julien':'Carla'}` : role
        .endsWith('-debtor') ? `À rembourser · ${id==='J'?'Julien':'Carla'}` : `À recevoir · ${id==='J'?'Julien':'Carla'}`;
      let sourceDue = source ? (source.plannedDay || source.day || source.reimbursementDate ||
          source.date) : null,
        theoreticalDay = Number(String(sourceDue || '').slice(8, 10)) || Number(op.day) || today;
      add({
        type,
        id: op.id,
        sourceId: role.startsWith('paid-') || role === 'repayment-debt-clear' ? String(op
          .pairGroup || '').replace(/^(?:paid|repayment):/, '') : undefined,
        sourceType: source?.sourceType || source?.ledgerSource || 'legacy',
        sub: role,
        name: op.name || kind,
        person: id,
        amount: impact,
        checked: role === 'repayment-debt-clear' || settled || settlementDone,
        date,
        day: dayOf(date) || today,
        theoreticalDay,
        realDate: date,
        status,
        ledgerOnly: false
      })
    }
  } else {
    // Dépenses cumulées = parts attribuées, actualisées selon le statut de paiement.
    for (const e of expenseItemsForMonth(k)) {
      const cents = Math.max(0, Math.round((Number(e.amount) || 0) * 100));
      if (!cents) continue;
      let sh = shares(e, k),
        j = Math.max(0, Math.min(cents, Math.round((Number(sh[0]) || 0) * 100))),
        share = {
          J: j,
          C: cents - j
        },
        due = effectiveExpenseDay(e, k);
      if (isParts(e)) {
        for (const id of ['J', 'C']) {
          let value = share[id],
            who = id === 'J' ? 'Julien' : 'Carla';
          if (!selected(id) || !value) continue;
          let checked = id === 'J' ? !!e.paidJulien : !!e.paidCarla,
            paidDate = paidDateFor(e, k, who),
            theoreticalDay = theoreticalExpenseDay(e, k, who) || effectiveExpenseDay(e, k, who) ||
            today,
            personDue = effectiveExpenseDay(e, k, who);
          if (checked) {
            let date = paidDate || dateOf(today);
            add({
              type: 'expense',
              id: e.id,
              sub: `parts-paid:${id}`,
              name: e.name || 'Dépense',
              person: id,
              amount: value / 100,
              checked: true,
              date,
              day: dayOf(date) || today,
              theoreticalDay,
              realDate: date,
              status: `Part payée · ${who}`
            })
          } else {
            let date = dateOf(personDue || today);
            add({
              type: 'expense',
              id: e.id,
              sub: `parts-due:${id}`,
              name: e.name || 'Dépense',
              person: id,
              amount: value / 100,
              checked: false,
              date,
              day: dayOf(date) || today,
              theoreticalDay,
              realDate: date,
              status: `Part à payer · ${who}`
            })
          }
        }
        continue;
      }
      const paidCents = Math.min(cents, Math.max(0, Math.round(paidAmount(e, k) * 100))),
        allocated = {
          J: 0,
          C: 0
        };
      if (paidCents) {
        allocated.J = Math.min(share.J, Math.round(paidCents * share.J / cents));
        allocated.C = Math.min(share.C, paidCents - allocated.J);
        let spare = paidCents - allocated.J - allocated.C;
        if (spare > 0) {
          let extra = Math.min(share.J - allocated.J, spare);
          allocated.J += extra;
          spare -= extra;
          if (spare > 0) allocated.C += Math.min(share.C - allocated.C, spare)
        }
      }
      const pushPaid = (id, value, date, sub) => {
        if (!selected(id) || value <= 0) return;
        let d = date || dateOf(today);
        add({
          type: 'expense',
          id: e.id,
          sub,
          name: e.name || 'Dépense',
          person: id,
          amount: value / 100,
          checked: true,
          date: d,
          day: dayOf(d) || today,
          realDate: d,
          status: `Part attribuée à ${id==='J'?'Julien':'Carla'} · payée`
        })
      };
      if (e.mode === 'Multiple') {
        let left = {
          ...allocated
        };
        for (const [n, payment] of paymentsFor(e, k).entries()) {
          let date = dateKey(payment.date) || dateOf(today),
            total = Math.max(0, Math.round((Number(payment.amount) || 0) * 100)),
            piece = {
              J: 0,
              C: 0
            };
          if (paidCents) {
            piece.J = Math.min(left.J, Math.round(total * allocated.J / paidCents));
            piece.C = Math.min(left.C, total - piece.J, left.C);
            let spare = total - piece.J - piece.C;
            if (spare > 0) {
              let extra = Math.min(left.J - piece.J, spare);
              piece.J += extra;
              spare -= extra;
              if (spare > 0) piece.C += Math.min(left.C - piece.C, spare)
            }
          }
          for (const id of ['J', 'C']) {
            left[id] = Math.max(0, left[id] - piece[id]);
            pushPaid(id, piece[id], date, `multi-paid:${n}:${id}`)
          }
        }
      } else if (paidCents) {
        let date = paidDateFor(e, k) || dateOf(today);
        for (const id of ['J', 'C']) pushPaid(id, allocated[id], date, `paid:${id}`)
      }
      for (const id of ['J', 'C']) {
        let remainder = Math.max(0, share[id] - allocated[id]);
        if (!selected(id) || remainder <= 0) continue;
        let date = e.mode === 'Multiple' ? dateOf(today) : dateOf(due || today);
        add({
          type: 'expense',
          id: e.id,
          sub: `remaining:${id}`,
          name: e.name || 'Dépense',
          person: id,
          amount: remainder / 100,
          checked: false,
          date,
          day: dayOf(date) || today,
          realDate: date,
          status: `Part à payer · ${id==='J'?'Julien':'Carla'}`
        })
      }
    }
    // Un remboursement reçu réduit la dépense nette cumulée du bénéficiaire.
    const receivedRefunds = [...(data.reimbursements?.[k] || []).filter(r => !r
        .settlementExpenseId && r.reimbursedMonths?.[k] !== false), ...(data.expenses || [])
      .filter(e => e.debtRepayment && e.reimbursedMonths?.[k] !== false).map(e => ({
        id: e.id,
        date: e.reimbursementDate,
        amount: e.amount,
        from: e.reimbursementFrom,
        to: e.reimbursementFrom === 'C' ? 'J' : 'C',
        ledgerSource: 'expense'
      }))
    ];
    for (const r of receivedRefunds) {
      const from = r.from === 'C' ? 'C' : 'J',
        to = r.to === 'C' || r.to === 'J' ? r.to : (from === 'C' ? 'J' : 'C');
      if (!selected(to)) continue;
      const amount = Math.abs(Number(r.amount) || 0);
      if (amount <= 0) continue;
      const dt = dateKey(r.date) || dateOf(today),
        date = dt.startsWith(k + '-') ? dt : dateOf(today);
      add({
        type: 'refund',
        id: `refund-spending:${r.id}`,
        sourceId: String(r.id),
        sourceType: r.ledgerSource || 'legacy',
        sub: 'received-spending',
        name: `Remboursement reçu · ${to==='J'?'Julien':'Carla'}`,
        person: to,
        amount: -amount,
        checked: true,
        date,
        day: dayOf(date) || today,
        theoreticalDay: dayOf(date) || today,
        realDate: date,
        status: `Reçu · ${to==='J'?'Julien':'Carla'}`
      })
    }
    const adjustment = homeMonthlyTotals(k).adjustment;
    for (const id of ['J', 'C']) {
      const amount = Number(adjustment[id]) || 0;
      if (!selected(id) || Math.abs(amount) < 1) continue;
      let date = dateOf(today + 1);
      add({
        type: 'adjustment',
        sub: `housing:${id}`,
        name: 'Ajustement logement',
        person: id,
        amount: amount / 100,
        checked: false,
        date,
        day: dayOf(date) || today,
        theoreticalDay: Math.min(new Date(...k.split('-').map(Number), 0).getDate(), today + 1),
        realDate: date,
        status: `Ajustement calculé · ${id==='J'?'Julien':'Carla'}`
      })
    }
  }
  return rows.sort(compareChartLedgerEvents)
}

function chartLedgerDateLabel(value) {
  let [y, m, d] = String(value || '').split('-').map(Number);
  if (!y || !m || !d) return 'Date inconnue';
  let label = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit'
  }).format(new Date(y, m - 1, d, 12));
  return label.replace(/\./g, '').replace(/^./, c => c.toLocaleUpperCase('fr-FR'))
}

function chartLedgerMarkup(events, interactive = false, allowPayments = false) {
  const displayAmount = e => allowPayments && e.type !== 'balance-adjustment' ? -Number(e.amount ||
      0) : Number(e.amount || 0),
    money = x => {
      const amount = displayAmount(x);
      return `${amount>0?'+':amount<0?'−':''}${eur(Math.abs(amount))}`
    },
    groups = new Map();
  events.forEach((e, n) => {
    let date = e.plotDate || e.realDate || e.date || '';
    if (!groups.has(date)) groups.set(date, []);
    groups.get(date).push({
      e,
      n
    })
  });
  return events.length ? [...groups.entries()].map(([date, items]) => {
      let dailyCents = items.reduce((sum, {
          e
        }) => sum + (e.type === 'balance-adjustment' ? 0 : Math.round(displayAmount(e) * 100)),
        0);
      return `<section class="chart-ledger-group" data-ledger-date="${esc(date)}"><header class="chart-ledger-group-head"><strong>${esc(chartLedgerDateLabel(date))}</strong><span class="chart-ledger-group-summary"><b class="chart-ledger-count">${items.length} élément${items.length>1?'s':''}</b><b class="chart-ledger-day-total ${dailyCents>0?'positive':dailyCents<0?'negative':''}">${dailyCents>0?'+':dailyCents<0?'−':''}${eur(Math.abs(dailyCents)/100)}</b></span></header>${items.map(({e,n})=>`<article class="chart-ledger-row ${e.type==='refund'?'reimbursement':e.type==='settlement'?'settlement':e.type==='balance-adjustment'?'balance-adjustment':''} ${e.checked?'ledger-complete':''}" data-ledger-row="${n}"><div class="chart-ledger-copy"><span class="chart-ledger-kind ${e.type==='income'?'income':e.type==='refund'?'reimbursement':e.type==='settlement'?'settlement':e.type==='balance-adjustment'?'balance-adjustment':''}">${e.type==='income'?'Revenu':e.type==='refund'?'Remboursement':e.type==='settlement'?'Règlement':e.type==='adjustment'?'Ajustement logement':e.type==='balance-adjustment'?(e.derived?'Écart de solde constaté':balanceAdjustmentLabel(e.person)):(isNoIndicativeDayRemainingEvent(e)||isMultipleRemainingLedgerEvent(e))?'Dépense - Montant disponible':'Dépense'}</span>${e.type==='expense'?`<button type="button" class="chart-ledger-trigger chart-ledger-title" data-chart-edit-expense="${esc(e.id)}" aria-label="Modifier la dépense ${esc(e.name)}">${esc(e.name)}</button>`:e.type==='income'?`<button type="button" class="chart-ledger-trigger chart-ledger-title" data-chart-edit-income="${esc(e.id)}" aria-label="Modifier le revenu ${esc(e.name)}">${esc(e.name)}</button>`:`<strong class="chart-ledger-title">${esc(e.name)}</strong>`}<span class="chart-ledger-meta">${e.type==='balance-adjustment'?esc(e.status):`Jour prévu : ${String(e.theoreticalDay||e.day||'—').padStart(2,'0')} · ${esc(e.status)}${(e.person==='J'||e.person==='C')&&!String(e.status||'').split('·').some(part=>part.trim()===chartSeriesLabel(e.person))?` · ${chartSeriesLabel(e.person)}`:''}${e.comment?`<small class="chart-ledger-payment-comment">${esc(e.comment)}</small>`:''}`}</span></div><div class="chart-ledger-end"><strong class="chart-ledger-amount ${e.type==='refund'?'reimbursement':e.type==='settlement'?'settlement':e.type==='balance-adjustment'?(e.amount<0?'negative':'positive'):''}">${money(e)}</strong>${interactive&&e.type==='balance-adjustment'?`<button type="button" class="danger balance-adjustment-delete" data-delete-balance-adjustment="${esc(e.id)}" aria-label="Supprimer l’ajustement de solde" title="Supprimer l’ajustement">✕</button>`:interactive&&e.type!=='adjustment'?chartLedgerControls(e,n):''}</div></article>`).join('')}</section>`
    }).join('') :
    '<div class="chart-ledger-empty">Aucun élément correspondant pour cette période.</div>'
}

function chartLedgerControls(e, n) {
  if (e.sub === 'repayment-debt-clear') return `<button type="button" class="textbtn" data-edit-reimbursement-source="${esc(e.sourceId||'')}">Modifier</button><button type="button" class="danger" data-delete-reimbursement-source="${esc(e.sourceId||'')}" aria-label="Supprimer le remboursement des deux côtés">✕</button>`;
  if (e.type === 'settlement' && e.name === 'Opération compte · dette restante')
  return `<button type="button" class="textbtn chart-ledger-add-payment" data-chart-add-reimbursement-row="${n}">+ Saisir un remboursement</button>`;
  if (e.type === 'settlement' && e.name === 'Opération compte · dette du mois')
  return `<button type="button" class="textbtn chart-ledger-add-payment" data-chart-add-reimbursement-row="${n}">+ Saisir un remboursement</button>`;
  let action = '';
  if (e.type === 'expense' && e.sub.startsWith('remaining:') && (data.expenses || []).some(x =>
      String(x.id) === String(e.id) && x.mode === 'Multiple' && !isParts(x))) action =
    `<button type="button" class="textbtn chart-ledger-add-payment" data-chart-add-payment="${esc(e.id)}">+ Ajouter un paiement</button>`;
  else if (e.type === 'refund' && (e.status.startsWith('À rembourser') || e.status.startsWith(
      'À recevoir'))) action = `<button type="button" class="textbtn chart-ledger-add-payment" data-chart-add-reimbursement-row="${n}">+ Saisir un remboursement</button>`;
  else if (e.type === 'refund' && e.checked) action = `<button type="button" class="textbtn" data-edit-reimbursement-source="${esc(e.sourceId||'')}">Modifier</button><button type="button" class="danger" data-delete-reimbursement-source="${esc(e.sourceId||'')}" aria-label="Supprimer le remboursement des deux côtés" title="Supprimer le remboursement des deux côtés">×</button>`;
  return `${chartLedgerDayInput(e,n)}${action}`
}

function chartLedgerDayInput(e, n) {
  // Les opérations de dette sont signées par personne et datées par la source du remboursement; un champ de jour séparé n'est pas utile ici.
  if (e.name === 'Opération compte · dette restante' || e.name === 'Opération compte · payé')
  return '';
  const date = String(e.realDate || e.date || ''),
    value = e.checked && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.slice(8, 10) : '';
  const label = e.type === 'income' ? 'Jour de réception' : e.type === 'settlement' ?
    'Jour du règlement' : e.type === 'refund' ? (String(e.status || '').startsWith('Payé') ?
      'Jour payé' : 'Jour reçu') : 'Jour payé';
  return `<label class="chart-ledger-day-field" aria-label="${label} · ${esc(e.name)}"><span>${e.checked?'Jour réel':'Jour payé/reçu'}</span><input type="number" inputmode="numeric" min="1" max="31" step="1" placeholder="—" value="${value}" data-ledger-day="${n}" aria-label="${label}, de 1 à 31 · ${esc(e.name)}"></label>`
}

function setChartLedgerDay(e, raw, k = monthKey) {
  if (raw === '') {
    if (e.checked) setChartLedgerChecked(e, false, k);
    return true
  }
  const day = Number(raw);
  if (!Number.isInteger(day) || day < 1 || day > 31) return false;
  const [year, month] = k.split('-').map(Number), monthDays = new Date(year, month, 0).getDate(),
    realDay = Math.min(day, monthDays), date = `${k}-${String(realDay).padStart(2,'0')}`;
  if (e.type === 'income') {
    const i = (data.incomes || []).find(x => String(x.id) === String(e.id));
    if (!i) return false;
    i.receivedMonths = i.receivedMonths || {};
    i.receivedMonths[k] = true;
    i.receivedDates = {
      ...(i.receivedDates || {}),
      [k]: date
    };
    i.dayOverrides = {
      ...(i.dayOverrides || {}),
      [k]: realDay
    };
    return true
  }
  if (e.type === 'expense') {
    const x = (data.expenses || []).find(x => String(x.id) === String(e.id));
    if (!x) return false;
    if (e.sub.startsWith('parts-paid:') || e.sub.startsWith('parts-due:')) {
      const who = e.sub.endsWith(':J') ? 'Julien' : 'Carla',
        field = who === 'Julien' ? 'paidJulien' : 'paidCarla',
        dates = `paidDates${who}`,
        overrides = `dayOverrides${who}`;
      x[field] = true;
      x[dates] = {
        ...(x[dates] || {}),
        [k]: date
      };
      x[overrides] = {
        ...(x[overrides] || {}),
        [k]: realDay
      };
      return true
    }
    if (e.sub.startsWith('payment:') || e.sub.startsWith('cancelled-payment:')) {
      const list = x.payments?.[k] || [],
        key = e.sub.split(':').slice(1).join(':'),
        idx = list.findIndex((p, n) => String(p.id || n) === key);
      if (idx < 0) return false;
      list[idx].cancelled = false;
      list[idx].date = date;
      return true
    }
    if (e.sub.startsWith('remaining:') && x.mode === 'Multiple') {
      x.payments = x.payments || {};
      x.payments[k] = x.payments[k] || [];
      x.payments[k].push({
        id: newId(),
        amount: Math.abs(Number(e.amount) || 0),
        payer: e.person === 'C' ? 'C' : 'J',
        date
      });
      return true
    }
    x.paidMonths = {
      ...(x.paidMonths || {}),
      [k]: true
    };
    x.paid = true;
    x.paidDates = {
      ...(x.paidDates || {}),
      [k]: date
    };
    x.dayOverrides = {
      ...(x.dayOverrides || {}),
      [k]: realDay
    };
    x.paidDate = date;
    if (x.autoHousingAdjustment) {
      data.autoHousingPaidMonths = data.autoHousingPaidMonths || {};
      data.autoHousingPaidMonths[k] = true
    }
    return true
  }
  if (e.type === 'refund') {
    const source = e.sourceType === 'expense' ? (data.expenses || []).find(x => x.debtRepayment &&
      String(x.id) === String(e.sourceId)) : ((data.reimbursements?.[k] || []).find(x => String(x
      .id) === String(e.sourceId)) || (data.expenses || []).find(x => x.debtRepayment && String(
      x.id) === String(e.sourceId)));
    if (!source) return false;
    source.reimbursedMonths = {
      ...(source.reimbursedMonths || {}),
      [k]: true
    };
    source.paymentUndoMonths = {
      ...(source.paymentUndoMonths || {})
    };
    delete source.paymentUndoMonths[k];
    if (e.sourceType === 'expense') source.reimbursementDate = date;
    else source.date = date;
    return true
  }
  if (e.type === 'settlement') {
    data.accountSettlementDates = {
      ...(data.accountSettlementDates || {}),
      [k]: date
    };
    return true
  }
  return false
}

function chartLedgerWithStatuses(person, chart) {
  let events = chartEvents(person, chart);
  if (chart !== 'balance') {
    if (chart === 'spending') {
      const personId = person === 'C' ? 'C' : 'J',
        model = accountEvolutionBalanceModel(monthKey),
        recorded = chartEvents(person, 'balance', monthKey).filter(e => e.type ===
          'balance-adjustment'),
        gaps = (model.anchorAdjustments || []).filter(e => person === 'Toutes' || e.person ===
          personId);
      for (const event of [...recorded, ...gaps]) {
        event.order = events.length;
        event.ledgerOnly = true;
        events.push(event)
      }
      events.sort(compareChartLedgerEvents)
    }
    return events
  }
  let k = monthKey,
    bySource = new Map([...(data.reimbursements?.[k] || []).filter(r => !r.settlementExpenseId).map(
      r => [String(r.id), {
        ...r,
        ledgerSource: 'legacy'
      }]), ...(data.expenses || []).filter(e => e.debtRepayment).map(e => [String(e.id), {
      ...e,
      ledgerSource: 'expense'
    }])]);
  for (const e of events) {
    if (e.type === 'settlement' && e.sub !== 'repayment-debt-clear') {
      let done = !!data.accountSettlementDates?.[k];
      e.checked = done;
      if (done) {
        e.date = data.accountSettlementDates[k];
        e.realDate = e.date;
        e.day = Number(e.date.slice(8, 10));
        e.status = `Règlement fait · ${e.person==='J'?'Julien':'Carla'}`
      } else e.status = `À ${e.status.startsWith('À recevoir')?'recevoir':'payer'} · ${e.person==='J'?'Julien':'Carla'}`;
      e.plotDay = (!done && e.day < getToday().getDate()) ? Math.min(new Date(...k.split('-').map(
        Number), 0).getDate(), getToday().getDate() + 1) : e.day;
      e.plotDate = `${k}-${String(e.plotDay).padStart(2,'0')}`
    }
    if (e.type === 'refund') {
      let source = bySource.get(String(e.sourceId || ''));
      if (source) {
        let done = source.reimbursedMonths?.[k] !== false;
        e.checked = done;
        e.sourceType = source.ledgerSource;
        e.status = done ? (e.status.startsWith('Payé') ? 'Payé' : 'Reçu') +
          ` · ${e.person==='J'?'Julien':'Carla'}` : `À ${e.status.startsWith('Payé')?'rembourser':'recevoir'} · ${e.person==='J'?'Julien':'Carla'}`
      }
    }
  }
  const day = getToday().getDate(),
    paidByFrom = {
      J: 0,
      C: 0
    };
  for (const r of bySource.values())
    if (r.reimbursedMonths?.[k] !== false) {
      const from = r.from === 'C' ? 'C' : 'J';
      paidByFrom[from] += Math.abs(Number(r.amount) || 0)
    } for (const [id, r] of bySource) {
    if (r.reimbursedMonths?.[k] !== false) continue;
    let from = r.from === 'C' ? 'C' : 'J',
      to = from === 'C' ? 'J' : 'C',
      due = Math.abs(Number(r.amount) || 0),
      offset = Math.min(due, paidByFrom[from]);
    paidByFrom[from] = Math.max(0, paidByFrom[from] - offset);
    let value = Math.round((due - offset) * 100) / 100;
    if (value <= 0.005) continue;
    let dt = dateKey(r.date) || `${k}-${String(day).padStart(2,'0')}`;
    for (const [who, role, amount] of [
        [from, 'refund-payer', -value],
        [to, 'refund-receiver', value]
      ])
      if (person === 'Toutes' || person === who) {
        let plotDay = Number(dt.slice(8, 10)) || day;
        events.push({
          type: 'refund',
          id: `pending-refund:${id}:${role}`,
          sourceId: id,
          sourceType: r.ledgerSource,
          sub: role,
          name: `Remboursement · ${who==='J'?'Julien':'Carla'}`,
          person: who,
          amount,
          checked: false,
          date: dt,
          realDate: dt,
          day: plotDay,
          plotDay: plotDay < day ? Math.min(new Date(...k.split('-').map(Number), 0).getDate(),
            day + 1) : plotDay,
          plotDate: `${k}-${String(plotDay<day?Math.min(new Date(...k.split('-').map(Number),0).getDate(),day+1):plotDay).padStart(2,'0')}`,
          status: `À ${role==='refund-payer'?'rembourser':'recevoir'} · ${who==='J'?'Julien':'Carla'}`,
          canUndo: !!r.paymentUndoMonths?.[k],
          theoreticalDay: Number(String(r.plannedDay || r.day || r.date || '').slice(8, 10)) ||
            plotDay,
          ledgerOnly: true,
          order: events.length
        })
      }
  }
  for (const e of events.filter(x => x.type === 'expense' && x.sub.startsWith('remaining:'))) {
    let expense = (data.expenses || []).find(x => String(x.id) === String(e.id));
    if (expense?.mode === 'Multiple') {
      let owner = expense.payer === 'C' ? 'C' : 'J',
        cancelled = (expense.payments?.[k] || []).filter(x => x.cancelled && (x.payer === 'C' ?
          'C' : x.payer === 'J' ? 'J' : owner) === e.person).reduce((n, x) => n + Math.max(0,
          Number(x.amount) || 0), 0);
      if (cancelled > 0) e.amount = -Math.max(0, Math.abs(e.amount) - cancelled)
    }
  }
  for (const expense of expenseItemsForMonth(k).filter(e => e.mode === 'Multiple'))
    for (const [n, payment] of(expense.payments?.[k] || []).entries())
      if (payment.cancelled) {
        let who = payment.payer === 'C' ? 'C' : payment.payer === 'J' ? 'J' : expense.payer ===
          'C' ? 'C' : 'J';
        if (person !== 'Toutes' && person !== who) continue;
        let dt = dateKey(payment.date) || `${k}-${String(day).padStart(2,'0')}`,
          plotDay = Number(dt.slice(8, 10)) || day;
        events.push({
          type: 'expense',
          id: expense.id,
          sub: `cancelled-payment:${payment.id||n}`,
          name: expense.name || 'Dépense',
          person: who,
          amount: -Math.abs(Number(payment.amount) || 0),
          checked: false,
          date: dt,
          realDate: dt,
          day: plotDay,
          plotDay: plotDay < day ? Math.min(new Date(...k.split('-').map(Number), 0).getDate(),
            day + 1) : plotDay,
          plotDate: `${k}-${String(plotDay<day?Math.min(new Date(...k.split('-').map(Number),0).getDate(),day+1):plotDay).padStart(2,'0')}`,
          status: `À payer · ${who==='J'?'Julien':'Carla'}`,
          theoreticalDay: theoreticalExpenseDay(expense, k) || effectiveExpenseDay(expense,
            k) || plotDay,
          ledgerOnly: true,
          order: events.length
        })
      }
  events.sort(compareChartLedgerEvents);
  for (const event of events) {
    if (event.type !== 'balance-adjustment') continue;
    let who = event.person === 'C' ? 'C' : 'J',
      cumulative = events.filter(x => !x.ledgerOnly && x.person === event.person && x.plotDay <=
        event.plotDay).reduce((sum, x) => sum + (Number(x.amount) || 0), 0);
    event.status = `Solde saisi : ${eur(Math.round(cumulative*100)/100)}`
  }
  return events
}

function deleteReimbursementSource(id, k = monthKey) {
  const list = data.reimbursements?.[k] || [],
    idx = list.findIndex(r => String(r.id) === String(id));
  if (idx >= 0) {
    const removed = list[idx];
    rollbackHousingAdjustmentReimbursement(removed, k);
    list.splice(idx, 1);
    return true
  }
  const expense = (data.expenses || []).find(e => e.debtRepayment && String(e.id) === String(id));
  if (expense) {
    data.expenses = data.expenses.filter(e => e !== expense);
    return true
  }
  return false
}

function setChartLedgerChecked(e, checked, k = monthKey) {
  if (e.type === 'income') {
    let i = (data.incomes || []).find(x => String(x.id) === String(e.id));
    if (!i) return;
    i.receivedMonths = i.receivedMonths || {};
    i.receivedDates = i.receivedDates || {};
    i.dayOverrides = i.dayOverrides || {};
    if (checked) {
      let day = incomeDay(i, k) || Number(localDateKey().slice(8, 10));
      i.receivedMonths[k] = true;
      i.receivedDates[k] = `${k}-${String(day).padStart(2,'0')}`;
      i.dayOverrides[k] = day
    } else {
      delete i.receivedMonths[k];
      delete i.receivedDates[k];
      delete i.dayOverrides[k]
    }
    return
  }
  if (e.type === 'expense') {
    let x = (data.expenses || []).find(x => String(x.id) === String(e.id));
    if (!x) return;
    if (e.sub.startsWith('parts-paid:') || e.sub.startsWith('parts-due:')) {
      let who = e.sub.endsWith(':J') ? 'Julien' : 'Carla',
        field = who === 'Julien' ? 'paidJulien' : 'paidCarla',
        dates = `paidDates${who}`;
      x[field] = checked;
      x[dates] = x[dates] || {};
      if (checked) x[dates][k] = localDateKey();
      else delete x[dates][k];
      return
    }
    if (e.sub.startsWith('payment:') || e.sub.startsWith('cancelled-payment:')) {
      let list = x.payments?.[k] || [],
        key = e.sub.split(':').slice(1).join(':'),
        idx = list.findIndex((p, n) => String(p.id || n) === key);
      if (idx >= 0) {
        list[idx].cancelled = !checked;
        if (checked) list[idx].date = localDateKey();
        else list[idx].date = ''
      }
      return
    }
    if (e.sub.startsWith('remaining:') && x.mode === 'Multiple') {
      if (checked) {
        x.payments = x.payments || {};
        x.payments[k] = x.payments[k] || [];
        x.payments[k].push({
          id: newId(),
          amount: Math.abs(e.amount),
          payer: x.payer === 'C' ? 'C' : 'J',
          date: localDateKey()
        })
      }
      return
    }
    x.paidMonths = x.paidMonths || {};
    x.paidDates = x.paidDates || {};
    x.dayOverrides = x.dayOverrides || {};
    x.paidMonths[k] = checked;
    x.paid = checked;
    if (checked) {
      x.paidDates[k] = localDateKey();
      x.paidDate = x.paidDates[k]
    } else {
      delete x.paidDates[k];
      if (x.paidDate?.startsWith(k + '-')) delete x.paidDate
    }
    return
  }
  if (e.type === 'refund') {
    let source = e.sourceType === 'expense' ? (data.expenses || []).find(x => x.debtRepayment &&
      String(x.id) === String(e.sourceId)) : ((data.reimbursements?.[k] || []).find(x => String(x
      .id) === String(e.sourceId)) || (data.expenses || []).find(x => x.debtRepayment && String(
      x.id) === String(e.sourceId)));
    if (!source) return;
    source.reimbursedMonths = source.reimbursedMonths || {};
    if (checked && !source.plannedDay) source.plannedDay = Number(String(source.reimbursementDate ||
      source.date || '').slice(8, 10)) || Number(source.day) || Number(e.theoreticalDay) || null;
    source.reimbursedMonths[k] = checked;
    source.paymentUndoMonths = source.paymentUndoMonths || {};
    if (checked) delete source.paymentUndoMonths[k];
    else source.paymentUndoMonths[k] = true;
    if (e.sourceType === 'legacy') source.date = checked ? localDateKey() : '';
    else source.reimbursementDate = checked ? localDateKey() : '';
    return
  }
  if (e.type === 'settlement') {
    data.accountSettlementDates = data.accountSettlementDates || {};
    if (checked) data.accountSettlementDates[k] = localDateKey();
    else delete data.accountSettlementDates[k]
  }
}

function hasOutstandingReimbursement(events) {
  return events.some(e => e.type === 'refund' && (e.status.startsWith('À rembourser') || e.status
    .startsWith('À recevoir')) && Math.abs(Number(e.amount) || 0) > 0.005)
}

function openChartLedger(person, chart, focus = true) {
  let events = chartLedgerWithStatuses(person, chart),
    title = `${chart==='balance'?'Évolution des comptes':'Dépenses cumulées'} · ${chartSeriesLabel(person)}`,
    interactive = chart === 'balance',
    allowPayments = chart === 'spending',
    root = modal(esc(title), `<section class="chart-ledger-dialog"><p class="chart-ledger-note">${chart==='balance'?'Montants signés : revenus et remboursements reçus augmentent le solde ; dépenses et remboursements versés le diminuent.':'Montants attribués selon les parts définies (curseur/prorata), sans dépendre du payeur ; les dépenses sont affichées en positif dans cette courbe de cumul, mais diminuent le solde dans « Évolution des comptes ». Les écarts et ajustements de solde sont informatifs et exclus du cumul des dépenses. '} Les éléments sont classés chronologiquement ; les restants sans jour indicatif sont placés à demain ; les autres échéances passées non réglées sont aussi reportées à demain.</p>${chart==='balance'?`<div class="chart-ledger-actions"><button type="button" class="btn secondary" data-open-month-account-table>Tableau du mois entier</button></div>`:''}<div class="chart-ledger-list">${chartLedgerMarkup(events,interactive,allowPayments)}</div></section>`);
  root.querySelector('.modal')?.classList.add('chart-ledger-dialog');
  root.querySelector('[data-open-month-account-table]')?.addEventListener('click', () =>
    openAccountMonthTable(person));
  let list = root.querySelector('.chart-ledger-list'),
    now = getToday(),
    todayKey = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`,
    desired = monthKey === todayKey.slice(0, 7) ? todayKey : monthKey < todayKey.slice(0, 7) ?
    `${monthKey}-${String(new Date(...monthKey.split('-').map(Number),0).getDate()).padStart(2,'0')}` : `${monthKey}-01`,
    groups = [...root.querySelectorAll('[data-ledger-date]')],
    target = groups.find(g => g.dataset.ledgerDate >= desired) || groups[groups.length - 1];
  if (target) {
    target.classList.add('today-focus');
    requestAnimationFrame(() => {
      if (!list || !target.isConnected) return;
      let top = target.getBoundingClientRect().top - list.getBoundingClientRect().top + list
        .scrollTop;
      list.scrollTo({
        top: Math.max(0, top - 8),
        behavior: 'smooth'
      })
    })
  }
  root.querySelectorAll('[data-chart-edit-expense]').forEach(button => button.addEventListener(
    'click', ev => {
      ev.stopPropagation();
      let expense = (data.expenses || []).find(x => String(x.id) === button.dataset
        .chartEditExpense);
      if (expense) expenseModal(expense, {
        person,
        chart
      })
    }));
  root.querySelectorAll('[data-chart-edit-income]').forEach(button => button.addEventListener(
    'click', ev => {
      ev.stopPropagation();
      let income = (data.incomes || []).find(x => String(x.id) === button.dataset
        .chartEditIncome);
      if (income) incomeModal(income, {
        person,
        chart
      })
    }));
  root.querySelectorAll('[data-chart-add-payment]').forEach(button => button.addEventListener(
    'click', ev => {
      ev.stopPropagation();
      let expense = (data.expenses || []).find(x => String(x.id) === button.dataset
        .chartAddPayment);
      if (expense) paymentModal(expense, {
        person,
        chart
      })
    }));
  root.querySelectorAll('[data-chart-add-reimbursement]').forEach(button => button.addEventListener(
    'click', ev => {
      ev.stopPropagation();
      reimbursementModal({
        person,
        chart
      })
    }));
  root.querySelectorAll('[data-chart-add-reimbursement-row]').forEach(button => button
    .addEventListener('click', ev => {
      ev.stopPropagation();
      let item = events[Number(button.dataset.chartAddReimbursementRow)];
      if (item) {
        let from = item.status.startsWith('À rembourser') ? item.person : (item.person === 'J' ?
          'C' : 'J');
        reimbursementModal({
          person,
          chart
        }, from, Math.abs(Number(item.amount) || 0))
      }
    }));
  root.querySelectorAll('[data-edit-reimbursement-source]').forEach(button => button
    .addEventListener('click', ev => {
      ev.stopPropagation();
      reimbursementModal({
        person,
        chart
      }, null, null, button.dataset.editReimbursementSource)
    }));
  root.querySelectorAll('[data-delete-reimbursement-source]').forEach(button => button
    .addEventListener('click', ev => {
      ev.stopPropagation();
      deleteReimbursementSource(button.dataset.deleteReimbursementSource, monthKey);
      save();
      render();
      openChartLedger(person, chart, true);
      toast('Remboursement supprimé des deux côtés')
    }));
  root.querySelectorAll('[data-ledger-day]').forEach(input => {
    input.addEventListener('click', ev => ev.stopPropagation());
    input.addEventListener('change', ev => {
      ev.stopPropagation();
      let item = events[Number(input.dataset.ledgerDay)];
      if (!item) return;
      if (!setChartLedgerDay(item, input.value, monthKey)) {
        toast('Saisissez un jour entre 1 et 31');
        input.value = item.checked ? String((item.realDate || item.date || '').slice(8,
          10)) : '';
        return
      }
      save();
      render();
      openChartLedger(person, chart, true)
    })
  });
  root.querySelectorAll('[data-delete-balance-adjustment]').forEach(button => button
    .addEventListener('click', ev => {
      ev.stopPropagation();
      data.balanceAdjustments = (data.balanceAdjustments || []).filter(a => String(a.id) !==
        button.dataset.deleteBalanceAdjustment);
      save();
      render();
      openChartLedger(person, chart, true);
      toast('Ajustement de solde supprimé')
    }))
}

function accountEvolutionBalanceEvents(k = monthKey, person = 'Toutes') {
  // Les dettes/règlements encore dus sont des lignes de suivi, pas des mouvements de compte.
  // Seuls les mouvements payés/reçus ont un impact ; « dette restante » est exclue.
  return chartEvents('Toutes', 'balance', k).filter(event => !event.ledgerOnly && (person ===
    'Toutes' || event.person === person) && !(event.type === 'settlement' && !String(event
    .sub || '').startsWith('paid-') && event.sub !== 'repayment-debt-clear')).sort(
    compareChartLedgerEvents);
}

function accountEvolutionTableEvents(k = monthKey, person = 'Toutes') {
  return accountEvolutionBalanceEvents(k, person)
}

function accountEvolutionBalanceModel(k = monthKey, events = accountEvolutionBalanceEvents(k)) {
  const [y, m] = k.split('-').map(Number), days = new Date(y, m, 0).getDate(), now = getToday(),
    current = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`, today = k === current ? Math.min(now.getDate(), days) : k <
    current ? days : 1;
  const actual = {
      J: Array(days + 1).fill(0),
      C: Array(days + 1).fill(0)
    },
    planned = {
      J: Array(days + 1).fill(0),
      C: Array(days + 1).fill(0)
    },
    manual = {
      J: Array(days + 1).fill(0),
      C: Array(days + 1).fill(0)
    };
  for (const event of events) {
    const person = event.person === 'C' ? 'C' : 'J',
      day = Math.max(1, Math.min(days, Number(event.plotDay) || 1)),
      amount = Number(event.amount) || 0;
    if (event.type === 'balance-adjustment') manual[person][day] = Math.round((manual[person][day] +
      amount) * 100) / 100;
    else {
      const bucket = event.checked && day <= today ? actual : planned;
      bucket[person][day] = Math.round((bucket[person][day] + amount) * 100) / 100
    }
  }
  const stored = latestBalanceDate(k),
    anchor = stored ? Math.max(1, Math.min(days, Number(stored.slice(8, 10)) || today)) : 0,
    anchorAdjustments = [],
    balances = {
      J: Array(days + 1).fill(null),
      C: Array(days + 1).fill(null)
    },
    currentMonth = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`,
    futureMonth = k > currentMonth;
  // Chaque solde constaté ancre son propre jour. Si plusieurs constats existent,
  // l'écart entre le solde projeté et le suivant est exposé comme ajustement dérivé.
  for (const person of ['J', 'C']) {
    const anchors = Object.keys(data.realBalances || {}).filter(date => date.startsWith(k + '-') &&
      date <= `${k}-${String(today).padStart(2,'0')}` && balanceRecordFor(date)?.[person] !== null &&
      balanceRecordFor(date)?.[person] !== undefined && Number.isFinite(Number(balanceRecordFor(
        date)[person]))).sort().map(date => ({
      date,
      day: Math.max(1, Math.min(days, Number(date.slice(8, 10)) || 1)),
      value: Number(balanceRecordFor(date)[person])
    }));
    const opening = Number(data.openingBalances?.[person]),
      series = rebaseBalanceSeries({
        days,
        today,
        anchors,
        actual: actual[person],
        planned: planned[person],
        manual: manual[person],
        opening,
        futureMonth
      });
    balances[person] = series.balances;
    for (const {
        anchor,
        gap
      }
      of series.anchorGaps) anchorAdjustments.push({
      type: 'balance-adjustment',
      id: `anchor-gap:${person}:${anchor.date}`,
      sub: 'anchor-gap',
      name: `Écart de solde saisi · ${person==='J'?'Julien':'Carla'}`,
      person,
      amount: gap,
      checked: true,
      date: anchor.date,
      realDate: anchor.date,
      day: anchor.day,
      plotDay: anchor.day,
      plotDate: anchor.date,
      theoreticalDay: anchor.day,
      status: `Écart avec le solde constaté : ${eur(gap)}`,
      derived: true,
      order: -1
    });
  }
  events.push(...anchorAdjustments);
  const points = Array.from({
      length: days + 1
    }, (_, day) => ({
      day,
      julien: balances.J[day],
      carla: balances.C[day]
    })),
    rowBalances = new Map();
  for (const person of ['J', 'C'])
    for (let day = 1; day <= days; day++) {
      const own = events.filter(event => event.person === person && event.plotDay === day),
        includes = event => !(stored && day === anchor && event.type !== 'balance-adjustment' && !(
          event.type === 'expense' && !event.checked && String(event.status || '').startsWith(
            'À payer'))),
        includedTotal = own.filter(includes).reduce((sum, event) => sum + Number(event.amount || 0),
          0);
      let running = Math.round(((person === 'J' ? points[day].julien : points[day].carla) -
        includedTotal) * 100) / 100;
      for (const event of own) {
        if (includes(event)) running = Math.round((running + Number(event.amount || 0)) * 100) /
        100;
        rowBalances.set(event, running)
      }
    }
  return {
    days,
    today,
    anchor,
    stored,
    rowBalances,
    points,
    anchorAdjustments
  };
}
async function resolveMonthOpeningBalances(target) {
  const [year, month] = target.split('-').map(Number);
  let cursor = new Date(year, month - 2, 1),
    history = [],
    opening = {
      J: 0,
      C: 0
    },
    found = {
      J: false,
      C: false
    },
    priorData = data,
    priorMonth = monthKey;
  try {
    for (let count = 0; count < 36; count++) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth()+1).padStart(2,'0')}`;
      let state = testMode ? (testMonthData.has(key) ? cleanMonthState(testMonthData.get(key)) :
        fresh()) : repository ? await repository.loadState(key) : fresh();
      state = cleanMonthState(state || fresh());
      history.push({
        key,
        state
      });
      for (const date of Object.keys(state.realBalances || {}))
        for (const person of ['J', 'C']) {
          const value = state.realBalances[date]?.[person];
          if (date.startsWith(key + '-') && value !== null && value !== undefined && Number
            .isFinite(Number(value))) found[person] = true
        }
      if (found.J && found.C) break;
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1);
    }
    for (const item of history.reverse()) {
      monthKey = item.key;
      data = migrateMonth(item.state, item.key);
      data.openingBalances = {
        ...opening
      };
      const model = accountEvolutionBalanceModel(item.key),
        end = model.points[model.days];
      for (const person of ['J', 'C']) {
        const value = end?.[person === 'J' ? 'julien' : 'carla'];
        if (value !== null && value !== undefined && Number.isFinite(Number(value))) opening[
          person] = Math.round(Number(value) * 100) / 100
      }
    }
  } catch (error) {
    console.warn('Carry-over calculation fallback:', error);
    opening = {
      J: 0,
      C: 0
    }
  } finally {
    if (typeof priorData !== 'undefined') {
      data = priorData;
      monthKey = priorMonth
    }
  }
  return opening;
}

function formatAccountTableDate(value) {
  const date = dateKey(value);
  return date ? `${date.slice(8,10)}/${date.slice(5,7)}/${date.slice(0,4)}` : ''
}

function accountEvolutionTableMarkup(k, person) {
  const events = accountEvolutionTableEvents(k, person),
    model = accountEvolutionBalanceModel(k, events);
  const kind = event => event.type === 'income' ? 'Revenu' : event.type === 'expense' ? (String(
        event.sub || '').startsWith('payment:') || String(event.sub || '').startsWith('paid:') ?
      'Paiement de dépense' : (isNoIndicativeDayRemainingEvent(event) ||
        isMultipleRemainingLedgerEvent(event)) ? 'Dépense · montant disponible' : 'Dépense') : event
    .type === 'refund' ? 'Remboursement' : event.type === 'settlement' ? 'Règlement' : event
    .type === 'adjustment' ? 'Ajustement logement' : event.type === 'balance-adjustment' ?
    'Ajustement de solde' : 'Opération';
  const rows = events.map(event => {
    const cents = Math.round((Number(event.amount) || 0) * 100),
      balance = model.rowBalances.get(event),
      date = event.plotDate || event.realDate || event.date || '',
      realDate = event.checked ? formatAccountTableDate(event.realDate || event.date) : '—';
    return `<tr><td><strong>${esc(kind(event))} · ${esc(event.name||'Sans libellé')}</strong><small>${esc(chartLedgerDateLabel(date))}${event.status?` · ${esc(event.status)}`:''}</small></td><td>${esc(realDate)}</td><td class="money-credit">${cents>0?eur(cents/100):'—'}</td><td class="money-debit">${cents<0?eur(-cents/100):'—'}</td><td class="money-balance">${eur(balance??0)}</td></tr>`
  }).join('');
  const ending = model.points[model.days],
    finalBalance = person === 'J' ? ending.julien : person === 'C' ? ending.carla : ending.julien +
    ending.carla;
  return `<section class="account-month-table-wrap"><p class="chart-ledger-note">${esc(monthName(k))} · ${esc(chartSeriesLabel(person))}. Crédits et débits reprennent les mouvements pris en compte, classés par date ; le solde réel enregistré ancre le calcul et les échéances passées non réglées sont reportées à demain. Les lignes « dette restante » non payées n’affectent pas le solde.</p><div class="account-month-table-scroll"><table class="account-month-table"><thead><tr><th>Libellé</th><th>Payé / reçu le</th><th>Crédit</th><th>Débit</th><th>Solde du compte</th></tr></thead><tbody>${rows||'<tr><td colspan="5" class="chart-ledger-empty">Aucun mouvement ce mois-ci.</td></tr>'}</tbody><tfoot><tr><th colspan="4">Solde final · ${esc(chartSeriesLabel(person))}</th><td class="money-balance">${eur(finalBalance)}</td></tr></tfoot></table></div></section>`;
}

function monthOperationsForPerson(k, person) {
  const events = accountEvolutionTableEvents(k, person),
    model = accountEvolutionBalanceModel(k, events);
  let operations = events.filter(event => !(event.type === 'balance-adjustment' && event.derived &&
    String(event.id || '').startsWith(`anchor-gap:${person}:`))).map(event => {
    const date = event.plotDate || event.realDate || event.date || `${k}-01`,
      day = Math.max(0, Math.min(model.days, Number(String(date).slice(8, 10)) || 1));
    return {
      date,
      event,
      balance: null
    }
  });
  for (const date of Object.keys(data.realBalances || {}).filter(date => date.startsWith(k + '-'))
      .sort()) {
    const value = balanceRecordFor(date)?.[person];
    if (value === null || value === undefined || !Number.isFinite(Number(value))) continue;
    const day = Number(date.slice(8, 10)),
      id = `real-balance:${person}:${date}`;
    operations = operations.filter(row => !(row.event.type === 'real-balance' && row.event
      .person === person && row.date === date));
    operations.push({
      date,
      event: {
        type: 'real-balance',
        id,
        person,
        amount: 0,
        anchorValue: Number(value),
        name: '',
        status: '',
        checked: true,
        realDate: date,
        plotDate: date,
        order: Number.MAX_SAFE_INTEGER
      },
      balance: Number(value)
    });
  }
  operations.sort((a, b) => {
    const byDate = String(a.date).localeCompare(String(b.date));
    if (byDate) return byDate;
    const noDayA = isNoIndicativeDayRemainingEvent(a.event),
      noDayB = isNoIndicativeDayRemainingEvent(b.event);
    if (noDayA !== noDayB) return noDayA ? -1 : 1;
    const aa = a.event.type === 'real-balance',
      ba = b.event.type === 'real-balance';
    if (aa !== ba) {
      const other = aa ? b.event : a.event,
        unpaid = other.type === 'expense' && !other.checked && String(other.status || '')
        .startsWith('À payer');
      return aa ? (unpaid ? -1 : 1) : (unpaid ? 1 : -1)
    }
    return (Number(a.event.order) || 0) - (Number(b.event.order) || 0)
  });
  // Le grand livre de la modale part du cumul des flux du mois. À chaque solde
  // réel, insérer un ajustement après les mouvements du jour (hors échéances
  // impayées du jour) afin que cette ligne atteigne exactement le montant saisi.
  const cents = value => Math.round((Number(value) || 0) * 100) / 100,
    formatBalance = value => eur(value),
    opening = model.points[0]?.[person === 'C' ? 'carla' : 'julien'];
  let running = cents(opening ?? 0);
  const anchorDates = new Set(operations.filter(row => row.event.type === 'real-balance').map(row =>
    row.date));
  const excludedUnpaid = row => {
    const event = row.event;
    return event.type === 'expense' && !event.checked && String(event.status || '').startsWith(
      'À payer') && anchorDates.has(row.date)
  };
  const advance = (row, balance) => {
    const event = row.event;
    if (event.type === 'real-balance') return cents(event.anchorValue);
    return excludedUnpaid(row) ? balance : cents(balance + Number(event.amount || 0))
  };
  // Quand un solde saisi correspond déjà à un point du cumul journalier, placer
  // sa ligne à cet endroit et réduire l'ajustement au seul écart avant insertion.
  const reordered = [];
  for (let start = 0; start < operations.length;) {
    let end = start + 1;
    while (end < operations.length && operations[end].date === operations[start].date) end++;
    const dayRows = operations.slice(start, end),
      manual = dayRows.filter(row => row.event.type === 'balance-adjustment' && !row.event.derived),
      others = dayRows.filter(row => !manual.includes(row));
    let arranged = others.slice();
    for (const row of manual) {
      const target = Number(row.event.enteredBalance);
      if (!Number.isFinite(target)) {
        arranged.push(row);
        continue
      }
      let best = null;
      for (let slot = 0; slot <= arranged.length; slot++) {
        let before = running;
        for (let i = 0; i < slot; i++) before = advance(arranged[i], before);
        const gap = cents(target - before),
          distance = Math.abs(gap),
          oldOrder = Math.max(0, dayRows.indexOf(row) - manual.filter(item => dayRows.indexOf(
            item) < dayRows.indexOf(row)).length);
        if (!best || distance < best.distance - 0.0001 || (Math.abs(distance - best.distance) <
            0.0001 && Math.abs(slot - oldOrder) < Math.abs(best.slot - oldOrder))) best = {
          slot,
          gap,
          distance,
          oldOrder
        }
      }
      if (best && best.distance <= 0.01) {
        row.event.amount = best.gap;
        arranged.splice(best.slot, 0, row)
      } else arranged.push(row);
    }
    reordered.push(...arranged);
    start = end;
  }
  operations.splice(0, operations.length, ...reordered);
  for (const row of operations) {
    const event = row.event;
    if (event.type === 'real-balance') {
      const target = cents(event.anchorValue),
        gap = cents(target - running),
        who = person === 'C' ? 'Carla' : 'Julien';
      event.adjustmentAnchor = true;
      event.enteredBalance = target;
      event.amount = gap;
      event.name = `Ajustement solde ${who} ${formatBalance(target)}`;
      event.status = `Ajustement au solde réel saisi · ${formatBalance(target)}`;
      row.balance = target;
      running = target;
      continue;
    }
    if (event.type === 'balance-adjustment' && !event.derived) {
      // Pour les anciens enregistrements sans champ dédié, reconstituer la saisie
      // depuis le solde avant l'ajustement et son montant enregistré.
      const stored = Number(event.enteredBalance);
      event.enteredBalance = Number.isFinite(stored) ? cents(stored) : cents(running + Number(event
        .amount || 0));
      if (!Number.isFinite(stored) || Math.abs(cents(running + Number(event.amount || 0)) - event
          .enteredBalance) > 0.01) event.amount = cents(event.enteredBalance - running);
    }
    const excluded = excludedUnpaid(row);
    if (!excluded) running = cents(running + Number(event.amount || 0));
    row.balance = running;
  }
  return operations;
}

function recalculateBalanceAdjustments(onlyMonth = null) {
  if (!data || !Array.isArray(data.balanceAdjustments) || !data.balanceAdjustments.length) return;
  const months = onlyMonth ? [onlyMonth] : [...new Set(data.balanceAdjustments.map(a => String(a
    .date || '').slice(0, 7)).filter(k => /^\d{4}-\d{2}$/.test(k)))];
  for (const k of months)
    for (const person of ['J', 'C']) {
      const rows = monthOperationsForPerson(k, person);
      for (const row of rows) {
        const event = row.event;
        if (event.type !== 'balance-adjustment' || event.derived) continue;
        const adjustment = data.balanceAdjustments.find(a => String(a.id) === String(event.id));
        if (!adjustment) continue;
        adjustment.amount = Math.round((Number(event.amount) || 0) * 100) / 100;
        if (adjustment.enteredBalance === undefined && Number.isFinite(Number(event
          .enteredBalance))) adjustment.enteredBalance = Math.round(Number(event.enteredBalance) *
          100) / 100;
      }
    }
}

function monthOperationKind(e) {
  if (e.type === 'real-balance') return e.adjustmentAnchor ? 'Ajustement solde' : 'Solde saisi';
  if (e.type === 'balance-adjustment') return e.derived ? 'Écart calculé' : 'Ajustement solde';
  if (e.type === 'income') return 'Revenu';
  if (e.type === 'expense') return String(e.sub || '').startsWith('payment:') ? 'Paiement' : String(
    e.sub || '').startsWith('remaining:') ? 'Échéance' : 'Dépense';
  if (e.type === 'refund') return 'Remboursement';
  if (e.type === 'settlement') return 'Opération compte · dette restante';
  if (e.type === 'adjustment') return 'Ajustement';
  return 'Opération'
}

function monthOperationLabel(e, row) {
  if ((e.type === 'balance-adjustment' && !e.derived) || (e.type === 'real-balance' && e
      .adjustmentAnchor)) {
    const who = e.person === 'C' ? 'Carla' : 'Julien',
      entered = e.enteredBalance ?? e.anchorValue;
    return `Ajustement solde ${who} : Solde saisi ${eur(Number.isFinite(Number(entered))?Number(entered):0)}`
  }
  return e.name || 'Sans libellé'
}

function monthOperationAction(e) {
  if (e.type === 'real-balance') return 'delete-balance';
  if (e.type === 'balance-adjustment') return e.derived ? 'calculated' : 'delete-adjustment';
  if (e.type === 'income') return 'delete-income';
  if (e.type === 'expense') {
    if (String(e.sub || '').startsWith('remaining:') || String(e.sub || '').startsWith(
      'parts-due:')) return 'calculated';
    return 'expense-payment'
  }
  if (e.type === 'refund') return e.sourceId ? 'delete-refund' : 'calculated';
  if (e.type === 'settlement') return data.accountSettlementDates?.[monthKey] ? 'clear-settlement' :
    'calculated';
  return 'calculated'
}

function moveMonthOperationDate(k, person, event, date) {
  if (!validDateKey(date) || !date.startsWith(k + '-')) return false;
  const day = Number(date.slice(8, 10)),
    old = dateKey(event.realDate || event.date || '');
  if (event.type === 'real-balance') {
    const value = balanceRecordFor(old)?.[person];
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return false;
    if (old !== date && balanceRecordFor(date)?.[person] !== null && balanceRecordFor(date)?.[
        person] !== undefined) return false;
    const record = data.realBalances[old];
    if (record) {
      delete record[person];
      if (record.J == null && record.C == null) delete data.realBalances[old]
    }
    data.realBalances[date] = {
      ...(data.realBalances[date] || {}),
      [person]: Number(value)
    };
    if (data.currentBalanceDate === old) {
      data.currentBalanceDate = null;
      data.currentBalanceJulien = null;
      data.currentBalanceCarla = null
    }
    return true;
  }
  if (event.type === 'income') {
    const income = (data.incomes || []).find(x => String(x.id) === String(event.id));
    if (!income) return false;
    income.dayOverrides = {
      ...(income.dayOverrides || {}),
      [k]: day
    };
    if (income.receivedMonths?.[k] === true) income.receivedDates = {
      ...(income.receivedDates || {}),
      [k]: date
    };
    return true;
  }
  if (event.type === 'expense') {
    const expense = (data.expenses || []).find(x => String(x.id) === String(event.id));
    if (!expense) return false;
    const sub = String(event.sub || '');
    if (sub.startsWith('payment:') || sub.startsWith('cancelled-payment:')) {
      const key = sub.slice(sub.indexOf(':') + 1),
        list = expense.payments?.[k] || [],
        idx = list.findIndex((payment, n) => String(payment.id || n) === key);
      if (idx < 0) return false;
      list[idx].date = date;
      return true
    }
    if (sub.startsWith('parts-paid:') || sub.startsWith('parts-due:')) {
      const who = sub.endsWith(':J') ? 'Julien' : 'Carla',
        suffix = who === 'Julien' ? 'Julien' : 'Carla';
      expense[`dayOverrides${suffix}`] = {
        ...(expense[`dayOverrides${suffix}`] || {}),
        [k]: day
      };
      if (sub.startsWith('parts-paid:')) expense[`paidDates${suffix}`] = {
        ...(expense[`paidDates${suffix}`] || {}),
        [k]: date
      };
      return true
    }
    expense.dayOverrides = {
      ...(expense.dayOverrides || {}),
      [k]: day
    };
    if (event.checked) {
      expense.paidDates = {
        ...(expense.paidDates || {}),
        [k]: date
      };
      expense.paidDate = date
    }
    return true;
  }
  if (event.type === 'refund') {
    const source = event.sourceType === 'expense' ? (data.expenses || []).find(x => x
      .debtRepayment && String(x.id) === String(event.sourceId)) : ((data.reimbursements?.[k] ||
    []).find(x => String(x.id) === String(event.sourceId)) || (data.expenses || []).find(x => x
      .debtRepayment && String(x.id) === String(event.sourceId)));
    if (!source) return false;
    if (event.sourceType === 'expense') source.reimbursementDate = date;
    else source.date = date;
    return true;
  }
  if (event.type === 'settlement') {
    data.accountSettlementDates = {
      ...(data.accountSettlementDates || {}),
      [k]: date
    };
    return true
  }
  if (event.type === 'balance-adjustment' && !event.derived) {
    const adjustment = (data.balanceAdjustments || []).find(x => String(x.id) === String(event.id));
    if (!adjustment) return false;
    if (adjustment.enteredBalance === undefined && Number.isFinite(Number(event.enteredBalance)))
      adjustment.enteredBalance = Number(event.enteredBalance);
    adjustment.date = date;
    return true
  }
  return false;
}

function monthOperationsMarkup(k) {
  const renderPerson = (person) => {
    if (trackingPersonFilter !== 'Toutes' && trackingPersonFilter !== person) return '';
    const operations = monthOperationsForPerson(k, person);
    return `<section class="month-operations-person ${person==='J'?'julien':'carla'}"><h3>${person==='J'?'Julien':'Carla'} <span>${operations.length} opération${operations.length>1?'s':''}</span></h3><div class="month-operations-scroll"><table class="month-operations-table"><thead><tr><th>Date</th><th>Type</th><th>Libellé</th><th>Statut</th><th>Montant</th><th>Solde</th><th>Action</th></tr></thead><tbody>${operations.map((row,index)=>{const e=row.event,action=monthOperationAction(e),amount=Number(e.amount)||0,label=monthOperationLabel(e,row);return `<tr class="${[e.type==='real-balance'?'month-op-real-balance':'',action==='calculated'?'':'month-op-done'].filter(Boolean).join(' ')}"><td data-label="Date"><input class="month-op-date" type="date" value="${esc(row.date)}" min="${esc(k)}-01" max="${esc(k)}-${String(new Date(...k.split('-').map(Number),0).getDate()).padStart(2,'0')}" data-month-op-date-person="${person}" data-month-op-date-index="${index}" aria-label="Modifier la date · ${esc(label)}" ${action==='calculated'?'disabled title="La date dépend de l’opération modèle ou du calcul du grand livre"':''}></td><td data-label="Type"><span class="month-op-kind ${esc(e.type)}">${esc(monthOperationKind(e))}</span></td><td data-label="Libellé"><strong>${esc(label)}</strong>${e.derived?'<small>Écart calculé entre deux soldes réels</small>':''}</td><td data-label="Statut">${esc(e.status||'—')}</td><td data-label="Montant" class="month-op-amount ${amount<0?'negative':'positive'}">${amount>0?'+':''}${eur(amount)}</td><td data-label="Solde" class="month-op-balance">${row.balance===null||row.balance===undefined?'—':eur(row.balance)}</td><td data-label="Action">${action==='calculated'?'':`<button type="button" class="btn secondary month-op-delete" data-month-op-person="${person}" data-month-op-index="${index}" data-month-op-action="${action}">${action==='delete-expense'?'Supprimer dépense':'Supprimer'}</button>`}</td></tr>`}).join('')||'<tr><td colspan="7" class="chart-ledger-empty">Aucune opération ce mois-ci.</td></tr>'}</tbody></table></div></section>`
  }
  return `<section class="month-operations-wrap"><p class="chart-ledger-note">Lignes issues du même grand livre que « Évolution des comptes ». Les échéances non réglées restent des prévisions. Chaque solde saisi apparaît sur sa propre ligne « Ajustement solde » : son montant corrige le cumul des opérations précédentes et la colonne Solde reprend exactement la valeur saisie. Les écarts calculés entre ancrages ne peuvent pas être supprimés isolément.</p>${renderPerson('J')}${renderPerson('C')}</section>`
}

function openMonthOperations() {
  const k = monthKey,
    root = modal(`Relevé du mois · ${esc(monthName(k))}`, monthOperationsMarkup(k));
  root.querySelector('.modal')?.classList.add('month-operations-dialog');
  root.querySelectorAll('[data-month-op-date-index]').forEach(input => input.addEventListener(
    'change', () => {
      const rows = monthOperationsForPerson(k, input.dataset.monthOpDatePerson),
        row = rows[Number(input.dataset.monthOpDateIndex)];
      if (!row || !moveMonthOperationDate(k, input.dataset.monthOpDatePerson, row.event, input
          .value)) {
        toast('Date invalide ou solde déjà saisi à cette date');
        input.value = row?.date || '';
        return
      }
      save();
      render();
      openMonthOperations()
    }));
  root.querySelectorAll('[data-month-op-index]').forEach(button => button.addEventListener('click',
    () => {
      const person = button.dataset.monthOpPerson,
        rows = monthOperationsForPerson(k, person),
        row = rows[Number(button.dataset.monthOpIndex)],
        e = row?.event,
        action = button.dataset.monthOpAction;
      if (!e) return;
      let question = 'Supprimer cette opération ?';
      if (action === 'delete-balance') question = `Supprimer le solde réel saisi de ${person==='J'?'Julien':'Carla'} au ${formatAccountTableDate(row.date)} ?`;
      if (action === 'delete-expense') question = `Supprimer définitivement la dépense « ${e.name||'Dépense'} » ? Son échéance et ses éventuels paiements disparaîtront aussi.`;
      if (action === 'expense-payment') question = String(e.sub || '').startsWith('payment:') ?
        `Supprimer ce paiement de « ${e.name||'Dépense'} » ?` : `Annuler le statut de paiement de « ${e.name||'Dépense'} » ?`;
      if (action === 'delete-refund') question = `Supprimer ce remboursement de ${eur(Math.abs(Number(e.amount)||0))} ? Les écritures des deux personnes seront supprimées.`;
      if (action === 'delete-income') question = `Supprimer définitivement le revenu « ${e.name||'Revenu'} » ?`;
      if (action === 'delete-adjustment') question = 'Supprimer cet ajustement de solde ?';
      if (action === 'clear-settlement') question = 'Annuler le règlement saisi ?';
      if (!confirm(question)) return;
      if (action === 'delete-balance') {
        const date = row.date,
          record = data.realBalances?.[date];
        if (record) {
          delete record[person];
          if (record.J == null && record.C == null) delete data.realBalances[date]
        }
        if (date === data.currentBalanceDate) {
          if (person === 'J') data.currentBalanceJulien = null;
          else data.currentBalanceCarla = null;
          if (!data.realBalances?.[date]) data.currentBalanceDate = ''
        }
      } else if (action === 'delete-adjustment') data.balanceAdjustments = (data
        .balanceAdjustments || []).filter(a => String(a.id) !== String(e.id));
      else if (action === 'delete-income') data.incomes = (data.incomes || []).filter(i =>
        String(i.id) !== String(e.id));
      else if (action === 'delete-refund') {
        const list = data.reimbursements?.[k] || [],
          idx = list.findIndex(r => String(r.id) === String(e.sourceId));
        if (idx >= 0) {
          rollbackHousingAdjustmentReimbursement(list[idx], k);
          list.splice(idx, 1)
        } else {
          const source = (data.expenses || []).find(x => x.debtRepayment && String(x.id) ===
            String(e.sourceId));
          if (source) data.expenses = data.expenses.filter(x => x !== source)
        }
      } else if (action === 'clear-settlement') delete data.accountSettlementDates[k];
      else if (action === 'delete-expense') data.expenses = (data.expenses || []).filter(x =>
        String(x.id) !== String(e.id));
      else if (action === 'expense-payment') {
        const expense = (data.expenses || []).find(x => String(x.id) === String(e.id));
        if (expense) {
          const sub = String(e.sub || '');
          if (sub.startsWith('payment:')) {
            const index = Number(sub.slice('payment:'.length)),
              active = paymentsFor(expense, k)[index];
            expense.payments = expense.payments || {};
            expense.payments[k] = (expense.payments[k] || []).filter(payment => payment !==
              active)
          } else if (sub.startsWith('parts-paid:') || sub.startsWith('parts-due:')) {
            const who = sub.endsWith(':J') ? 'Julien' : 'Carla',
              field = who === 'Julien' ? 'paidJulien' : 'paidCarla';
            expense[field] = false;
            delete expense[`paidDates${who}`]?.[k]
          } else {
            expense.paidMonths = expense.paidMonths || {};
            expense.paidMonths[k] = false;
            expense.paid = false;
            delete expense.paidDates?.[k];
            if (expense.paidDate?.startsWith(k + '-')) delete expense.paidDate
          }
        }
      }
      save();
      render();
      openMonthOperations();
      toast('Opération supprimée · données et affichages actualisés')
    }))
}

function accountEvolutionProjection(k = monthKey) {
  return accountEvolutionBalanceModel(k)
}

function openAccountMonthTable(person) {
  const k = monthKey,
    root = modal(`Tableau du mois · ${esc(monthName(k))}`, accountEvolutionTableMarkup(k, person));
  root.querySelector('.modal')?.classList.add('account-month-table-dialog')
}

function accountEvolutionBalancesAtToday() {
  let todayKey = dateInputToday(),
    k = todayKey.slice(0, 7),
    projection = accountEvolutionProjection(k),
    point = projection.points[projection.today];
  return {
    J: point?.julien ?? null,
    C: point?.carla ?? null
  }
}

function chartMarkup(trackingOnly = false) {
  function legendAmount(key, v) {
    return `<span class="tracking-legend-amount ${key==='julien'?'julien':key==='carla'?'carla':'combined'}">${v===null?'—':eur(v)}</span>`
  }
  let pr = accountEvolutionProjection(),
    shown = trackingPersonFilter === 'J' ? ['julien'] : trackingPersonFilter === 'C' ? ['carla'] : [
      'julien', 'carla', 'combined'
    ];
  const value = (point, key) => key === 'combined' ? (point?.julien !== null && point?.julien !==
    undefined && point?.carla !== null && point?.carla !== undefined ? point.julien + point
    .carla : null) : point?.[key];
  let vals = pr.points.flatMap(p => shown.map(k => value(p, k)).filter(v => v !== null));
  vals.push(0);
  let min = Math.min(...vals),
    max = Math.max(...vals),
    pad = Math.max((max - min) * .12, 100);
  min -= pad;
  max += pad;
  let W = 700,
    H = 270,
    L = 48,
    R = 10,
    T = 12,
    B = 28,
    iw = W - L - R,
    ih = H - T - B,
    x = d => L + d / pr.days * iw,
    y = v => T + (max - v) / (max - min || 1) * ih;
  let path = (key, before) => pr.points.filter(p => before ? p.day <= pr.today : p.day >= pr.today)
    .map((p, i) => {
      let v = value(p, key);
      return v === null ? '' : `${i?'L':'M'}${x(p.day).toFixed(1)},${y(v).toFixed(1)}`
    }).filter(Boolean).join(' '),
    todayX = x(pr.today),
    ticks = [0, .25, .5, .75, 1].map(t => max - (max - min) * t),
    labels = [1, Math.ceil(pr.days / 4), Math.ceil(pr.days / 2), Math.ceil(pr.days * 3 / 4), pr
      .days].filter((n, i, a) => a.indexOf(n) === i);
  let accountMarkers = chartEvents('Toutes', 'balance').filter(e => !e.ledgerOnly && (e.type ===
    'settlement' || e.type === 'refund')).map(e => shown.flatMap(key => {
    let belongs = key === 'combined' || (key === 'julien' && e.person === 'J') || (key ===
        'carla' && e.person === 'C'),
      point = pr.points[e.plotDay],
      v = value(point, key);
    if (!belongs || v === null) return [];
    let cx = x(e.plotDay).toFixed(1),
      cy = y(v).toFixed(1),
      title = `${e.type==='refund'?'Remboursement':'Règlement'} · ${e.person==='J'?'Julien':'Carla'} · ${eur(Math.abs(e.amount))}`;
    return [`<g class="account-operation-marker"><title>${esc(title)}</title><path d="M${cx},${(Number(cy)-6).toFixed(1)}v12"/><circle cx="${cx}" cy="${cy}" r="4.2"/></g>`]
  })).flat().join('');
  let lineClass = key => key === 'combined' ? (trackingOnly ? 'combined-tracking' : 'combined') :
    key,
    lines = shown.map(key => {
      let cls = lineClass(key);
      return `<path class="chart-line ${cls}" d="${path(key,true)}"/><path class="chart-line ${cls} ${key==='combined'?'combined-forecast':'planned'}" d="${path(key,false)}"/>`
    }).join(' '),
    label = key => key === 'julien' ? 'Julien' : key === 'carla' ? 'Carla' : 'Commun · total',
    legends = shown.map(key => {
      let v = value(pr.points[pr.today], key),
        legendClass = lineClass(key),
        person = key === 'julien' ? 'J' : key === 'carla' ? 'C' : 'Toutes';
      return `<span class="legend-item"><i class="legend-swatch ${legendClass}"></i><button type="button" class="chart-ledger-trigger" data-series-drill="${person}" data-series-chart="balance">${label(key)} · solde à date ${legendAmount(key,v)}</button></span>`
    }).join(' ');
  let title = trackingPersonFilter === 'Toutes' ? 'des comptes Julien, Carla et Commun / total' :
    trackingPersonFilter === 'J' ? 'du compte Julien' : 'du compte Carla';

  return `<div class="chart-wrap"><svg class="balance-chart${trackingOnly?' tracking-chart':''}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Soldes ${title}; réel jusqu'au jour ${pr.today}, prévisionnel ensuite" preserveAspectRatio="none"><defs><linearGradient id="balanceCombinedGradient" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#f472b6"/></linearGradient></defs><g>${ticks.map(v=>`<line class="chart-grid" x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}"/><text class="chart-axis" x="${L-6}" y="${y(v)+3}" text-anchor="end">${new Intl.NumberFormat('fr-FR',{notation:'compact',maximumFractionDigits:1}).format(v)}</text>`).join('')}<line class="chart-zero" x1="${L}" x2="${W-R}" y1="${y(0)}" y2="${y(0)}"/>${labels.map(d=>`<text class="chart-axis" x="${x(d)}" y="${H-7}" text-anchor="middle">${d}</text>`).join('')}${lines}${accountMarkers}<rect class="chart-hover-area" x="48" y="12" width="642" height="230" fill="#fff" opacity="0" pointer-events="all"/><line class="today-line" x1="${todayX}" x2="${todayX}" y1="${T}" y2="${T+ih}"/><text class="today-label" x="${Math.min(W-R-3,todayX+4)}" y="${T+10}">Aujourd’hui · J${pr.today}</text></g></svg></div><div class="chart-legend${trackingOnly?' tracking-chart-legend':''}">${legends}<span class="legend-item"><i class="legend-swatch planned"></i>Prévisionnel</span></div><div class="chart-note">Soldes du compte : chaque solde réel enregistré dans ce mois ancre sa date ; les flux signés sont rejoués entre les ancrages et avant le premier. Le point d’ouverture est une estimation reconstruite. Sans solde réel enregistré dans le mois, la courbe s’appuie sur le solde d’ouverture reporté (0 si aucun solde initial n’est disponible). Revenus, dépenses, règlements et remboursements sont intégrés à leur date de prise en compte ; les échéances non réglées déjà passées sont reportées à demain. La ligne dorée marque Aujourd’hui.</div>`
}

function bindChart() {
  let svg = document.querySelector('.tracking-mobile .balance-chart:not(.spend-chart)'),
    wrap = svg?.closest('.chart-wrap');
  if (!svg || !wrap) return;
  let tip = wrap.querySelector('.chart-tip');
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'chart-tip';
    tip.setAttribute('role', 'status');
    tip.setAttribute('aria-live', 'polite');
    wrap.appendChild(tip)
  }
  let pr = accountEvolutionProjection(),
    points = pr.points;

  function show(ev) {
    let rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    let viewX = (ev.clientX - rect.left) / rect.width * 700,
      plotLeft = 48,
      plotRight = 690,
      day = Math.max(0, Math.min(pr.days, Math.round((viewX - plotLeft) / (plotRight - plotLeft) *
        pr.days))),
      p = points[day],
      xp = plotLeft + (plotRight - plotLeft) * day / (pr.days || 1),
      date = `${monthKey}-${String(day).padStart(2,'0')}`;
    tip.innerHTML = `<strong>${day===0?'Solde d’ouverture estimé':chartLedgerDateLabel(date)}</strong><span class="tip-j">Julien · ${p.julien===null?'solde à saisir':eur(p.julien)}</span><br><span class="tip-c">Carla · ${p.carla===null?'solde à saisir':eur(p.carla)}</span>`;
    tip.style.display = 'block';
    tip.style.left = `${Math.max(3,Math.min(wrap.clientWidth-tip.offsetWidth-3,(xp/700)*rect.width+9))}px`;
    tip.style.top = '8px'
  }
  svg.onpointermove = show;
  svg.onpointerdown = show;
  svg.onpointerleave = () => {
    tip.style.display = 'none'
  }
}

function spendingProjection(filter = trackingPersonFilter, k = monthKey) {
  let [y, m] = k.split('-').map(Number), days = new Date(y, m, 0).getDate(), now = getToday(),
    current = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`, today = k === current ? Math.min(now.getDate(), days) :
    k < current ? days : 1, actual = Array(days + 1).fill(0), planned = Array(days + 1).fill(0);
  const plan = (amount, day) => {
    if (Math.abs(amount) <= .005) return;
    let d = Number(day);
    if (!Number.isInteger(d) || d < 1) d = today;
    d = Math.min(days, d);
    if (d < today) d = Math.min(days, today + 1);
    planned[d] += amount
  };
  const paid = (amount, day) => {
    if (amount <= 0) return;
    let d = Number(day);
    if (!Number.isInteger(d) || d < 1) d = today;
    d = Math.min(days, d);
    if (d <= today) actual[d] += amount;
    else planned[d] += amount
  };
  for (const e of expenseItemsForMonth(k)) {
    const cents = Math.max(0, Math.round((Number(e.amount) || 0) * 100));
    if (!cents) continue;
    const sh = shares(e, k),
      j = Math.max(0, Math.min(cents, Math.round((Number(sh[0]) || 0) * 100))),
      personCents = {
        J: j,
        C: cents - j
      };
    if (isParts(e)) {
      for (const [id, who] of [
          ['J', 'Julien'],
          ['C', 'Carla']
        ]) {
        if (filter !== 'Toutes' && filter !== id) continue;
        let amount = personCents[id] / 100,
          settled = id === 'J' ? !!e.paidJulien : !!e.paidCarla,
          dt = paidDateFor(e, k, who),
          due = effectiveExpenseDay(e, k, who);
        if (settled) paid(amount, dt ? Number(dt.slice(8, 10)) : today);
        else plan(amount, due)
      }
      continue;
    }
    const paidCents = Math.min(cents, Math.max(0, Math.round(paidAmount(e, k) * 100)));
    // Les versements constatés sont répartis entre les parts Julien/Carla (plafonnées à leur part),
    // jamais attribués au seul payeur dans cette courbe de dépenses cumulées.
    let allocated = {
      J: 0,
      C: 0
    };
    if (paidCents) {
      allocated.J = Math.min(personCents.J, Math.round(paidCents * personCents.J / cents));
      allocated.C = Math.min(personCents.C, paidCents - allocated.J);
      let spare = paidCents - allocated.J - allocated.C;
      if (spare > 0) {
        let add = Math.min(personCents.J - allocated.J, spare);
        allocated.J += add;
        spare -= add;
        if (spare > 0) allocated.C += Math.min(personCents.C - allocated.C, spare)
      }
    }
    if (e.mode === 'Multiple') {
      let leftBy = {
        ...allocated
      };
      for (const payment of paymentsFor(e, k)) {
        let date = dateKey(payment.date),
          day = date.startsWith(k + '-') ? Number(date.slice(8, 10)) : today,
          total = Math.max(0, Math.round((Number(payment.amount) || 0) * 100)),
          partsBy = {
            J: 0,
            C: 0
          };
        if (paidCents) {
          partsBy.J = Math.min(leftBy.J, Math.round(total * allocated.J / paidCents));
          partsBy.C = Math.min(leftBy.C, total - partsBy.J, leftBy.C);
          let spare = total - partsBy.J - partsBy.C;
          if (spare > 0) {
            let extra = Math.min(leftBy.J - partsBy.J, spare);
            partsBy.J += extra;
            spare -= extra;
            if (spare > 0) partsBy.C += Math.min(leftBy.C - partsBy.C, spare)
          }
        }
        for (const id of ['J', 'C']) {
          leftBy[id] = Math.max(0, leftBy[id] - partsBy[id]);
          if (filter === 'Toutes' || filter === id) paid(partsBy[id] / 100, day)
        }
      }
    } else {
      let dt = paidDateFor(e, k),
        day = dt ? Number(dt.slice(8, 10)) : today;
      for (const id of ['J', 'C'])
        if (filter === 'Toutes' || filter === id) paid(allocated[id] / 100, day)
    }
    for (const id of ['J', 'C'])
      if (filter === 'Toutes' || filter === id) plan(Math.max(0, personCents[id] - allocated[id]) /
        100, effectiveExpenseDay(e, k));
  }
  const adjustment = homeMonthlyTotals(k).adjustment;
  for (const id of ['J', 'C'])
    if (filter === 'Toutes' || filter === id) plan((Number(adjustment[id]) || 0) / 100, today + 1);
  let cumulative = 0,
    points = [{
      day: 0,
      actual: 0,
      forecast: 0
    }];
  for (let d = 1; d <= days; d++) {
    cumulative += actual[d];
    let projected = cumulative + planned.slice(1, d + 1).reduce((a, b) => a + b, 0);
    points.push({
      day: d,
      actual: Math.round(cumulative * 100) / 100,
      forecast: Math.round(projected * 100) / 100
    })
  }
  let actualAtToday = points[today]?.actual || 0,
    totalForecast = actual.reduce((a, b) => a + b, 0) + planned.reduce((a, b) => a + b, 0);
  return {
    days,
    today,
    points,
    actualAtToday,
    totalForecast: Math.round(totalForecast * 100) / 100
  }
}

function spendingChartMarkup(trackingOnly = false) {
  let multi = trackingPersonFilter === 'Toutes',
    series = multi ? [{
      key: 'julien',
      label: 'Julien',
      pr: spendingProjection('J')
    }, {
      key: 'carla',
      label: 'Carla',
      pr: spendingProjection('C')
    }, {
      key: 'global',
      label: 'Commun · total',
      pr: spendingProjection('Toutes')
    }] : [{
      key: trackingPersonFilter === 'J' ? 'julien' : 'carla',
      label: trackingPersonFilter === 'J' ? 'Julien' : 'Carla',
      pr: spendingProjection(trackingPersonFilter)
    }];
  let pr = multi ? series[2].pr : series[0].pr;
  if (multi) {
    const j = series[0].pr,
      c = series[1].pr;
    pr = {
      ...series[2].pr,
      points: series[2].pr.points.map((p, i) => ({
        day: p.day,
        actual: Math.round(((j.points[i]?.actual || 0) + (c.points[i]?.actual || 0)) *
          100) / 100,
        forecast: Math.round(((j.points[i]?.forecast || 0) + (c.points[i]?.forecast || 0)) *
          100) / 100
      })),
      actualAtToday: Math.round((j.actualAtToday + c.actualAtToday) * 100) / 100,
      totalForecast: Math.round((j.totalForecast + c.totalForecast) * 100) / 100
    };
    series[2].pr = pr
  }
  let jIncome = valIncome('J'),
    cIncome = valIncome('C'),
    incomeTotal = trackingPersonFilter === 'J' ? jIncome : trackingPersonFilter === 'C' ? cIncome :
    jIncome + cIncome;
  let vals = series.flatMap(s => s.pr.points.map(p => p.forecast));
  vals.push(0, incomeTotal);
  let max = Math.max(1, ...vals) * 1.12,
    W = 700,
    H = 245,
    L = 48,
    R = 10,
    T = 12,
    B = 27,
    iw = W - L - R,
    ih = H - T - B,
    x = d => L + d / pr.days * iw,
    y = v => T + (max - v) / max * ih;
  let ticks = [0, .25, .5, .75, 1].map(t => max * (1 - t)),
    labels = [1, Math.ceil(pr.days / 4), Math.ceil(pr.days / 2), Math.ceil(pr.days * 3 / 4), pr
      .days].filter((n, i, a) => a.indexOf(n) === i);
  const seriesPaths = series.map(s => {
    let seriesClass = s.key === 'global' && trackingOnly ? 'global-tracking' : s.key,
      actual = s.pr.points.filter(p => p.day <= pr.today).map((p, i) =>
        `${i?'L':'M'}${x(p.day).toFixed(1)},${y(p.actual).toFixed(1)}`).join(' '),
      future = s.pr.points.filter(p => p.day >= pr.today).map((p, i) =>
        `${i?'L':'M'}${x(p.day).toFixed(1)},${y(p.forecast).toFixed(1)}`).join(' ');
    return `<path class="chart-line spent ${seriesClass}" d="${actual}"/><path class="chart-line planned ${seriesClass}" d="${future}"/>`
  }).join(' ');
  let actualCross = incomeTotal > 0 ? pr.points.find(p => p.day > 0 && p.day <= pr.today && p
      .actual >= incomeTotal) : null,
    forecastCross = incomeTotal > 0 ? pr.points.find(p => p.day > 0 && p.forecast >= incomeTotal) :
    null,
    firstCross = actualCross || forecastCross,
    crossClass = actualCross ? 'actual' : 'forecast',
    crossMsg = actualCross ? `Dépenses réellement payées au-dessus des revenus dès le ${String(actualCross.day).padStart(2,'0')}/${monthKey.slice(5,7)}.` : forecastCross ?
    `Prévision : le cumul dépasse les revenus dès le ${String(forecastCross.day).padStart(2,'0')}/${monthKey.slice(5,7)}.` : '';
  let legend = series.map(s => {
    let person = s.key === 'julien' ? 'J' : s.key === 'carla' ? 'C' : 'Toutes';
    return `<span class="legend-item"><i class="legend-swatch spent ${s.key==='global'&&trackingOnly?'global-tracking':s.key}"></i><button type="button" class="chart-ledger-trigger" data-series-drill="${person}" data-series-chart="spending">${s.label} · réellement payé ${trackingOnly?`<span class="tracking-legend-amount ${s.key==='global'?'combined':s.key}">${eur(s.pr.actualAtToday)}</span>`:eur(s.pr.actualAtToday)}</button></span>`
  }).join(' ');
  return `<div class="chart-wrap"><svg class="balance-chart spend-chart${trackingOnly?' tracking-chart':''}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Dépenses cumulées et prévision comparées aux revenus du mois : ${eur(incomeTotal)}" preserveAspectRatio="none"><defs><linearGradient id="spendingPersonGradient" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#f472b6"/></linearGradient></defs><g>${ticks.map(v=>`<line class="chart-grid" x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}"/><text class="chart-axis" x="${L-6}" y="${y(v)+3}" text-anchor="end">${new Intl.NumberFormat('fr-FR',{notation:'compact',maximumFractionDigits:1}).format(v)}</text>`).join('')}${labels.map(d=>`<text class="chart-axis" x="${x(d)}" y="${H-6}" text-anchor="middle">${d}</text>`).join('')}<line class="income-reference" x1="${L}" x2="${W-R}" y1="${y(incomeTotal)}" y2="${y(incomeTotal)}"/><text class="income-reference-label" x="${L+5}" y="${Math.max(T+11,y(incomeTotal)-5)}">Revenus : ${eur(incomeTotal)}</text>${seriesPaths}${firstCross?`<circle class="income-cross-marker" cx="${x(firstCross.day)}" cy="${y(crossClass==='actual'?firstCross.actual:firstCross.forecast)}" r="5"><title>${crossClass==='actual'?'Dépenses réelles':'Dépenses prévisionnelles'} au-dessus des revenus · jour ${firstCross.day}</title></circle>`:''}<line class="today-line" x1="${x(pr.today)}" x2="${x(pr.today)}" y1="${T}" y2="${T+ih}"/><circle class="today-dot" cx="${x(pr.today)}" cy="${y(pr.actualAtToday)}" r="4"/><text class="today-label" x="${Math.min(W-R-3,x(pr.today)+4)}" y="${T+10}">solde réel · J${pr.today}</text></g></svg></div><div class="chart-legend${trackingOnly?' tracking-chart-legend':''}">${legend}<span class="legend-item"><i class="legend-swatch planned"></i>Prévision fin de mois · ${eur(pr.totalForecast)}</span><span class="legend-item"><i class="legend-swatch" style="background:#73d8b2"></i>Revenus · ${eur(incomeTotal)}</span></div><div class="chart-note">Trait plein : montants déjà payés ou remboursés, à leur date réelle. Pointillé : reste à payer ou à rembourser au jour prévu ; toute échéance antérieure à Aujourd’hui est replacée à demain. Revenus calculés sur les éléments actifs du mois selon le filtre Tout / Julien / Carla.</div>${crossMsg?`<div class="income-cross-note" role="status">${crossMsg}</div>`:''}`
}

function balanceFieldMarkup() {
  return `<div class="account-fields"><div class="account-box j"><label class="person-color julien-text" for="balanceJulien">Compte Julien · €</label><div class="balance-input-row"><input id="balanceJulien" data-account-balance="J" type="text" inputmode="decimal" autocomplete="off" placeholder="Solde actuel" value="${balanceFor('J')===null?'':esc(balanceFor('J'))}"><button type="button" class="btn secondary balance-sign-toggle" data-balance-sign="J" aria-label="Changer le signe du solde de Julien" title="Changer le signe">+/−</button></div><div class="person-status ${projection().minJ!==null&&projection().minJ<0?'forecast-negative':'mint'}">${projection().minJ===null?'Saisissez un solde':projection().minJ<0?`Attention · minimum ${eur(projection().minJ)}`:`OK · minimum ${eur(projection().minJ)}`}</div></div><div class="account-box c"><label class="person-color carla-text" for="balanceCarla">Compte Carla · €</label><div class="balance-input-row"><input id="balanceCarla" data-account-balance="C" type="text" inputmode="decimal" autocomplete="off" placeholder="Solde actuel" value="${balanceFor('C')===null?'':esc(balanceFor('C'))}"><button type="button" class="btn secondary balance-sign-toggle" data-balance-sign="C" aria-label="Changer le signe du solde de Carla" title="Changer le signe">+/−</button></div><div class="person-status ${projection().minC!==null&&projection().minC<0?'forecast-negative':'mint'}">${projection().minC===null?'Saisissez un solde':projection().minC<0?`Attention · minimum ${eur(projection().minC)}`:`OK · minimum ${eur(projection().minC)}`}</div></div></div>`
}

function syncTestDateControl() {
  let input = document.getElementById('testDate'),
    bar = document.getElementById('testDateBar'),
    actual = realTodayKey();
  bar.style.display = testMode ? 'flex' : 'none';
  input.value = testMode && validDateKey(testDateKey) ? testDateKey : actual;
  bar.classList.toggle('is-test', testMode && !!testDateKey && testDateKey !== actual);
  input.onchange = () => {
    let value = input.value;
    if (!validDateKey(value)) {
      input.value = dateInputToday();
      return
    }
    testDateKey = value;
    localStorage.setItem('budgetTestDate', testDateKey);
    let d = getToday();
    monthKey = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    load()
  };
  document.getElementById('resetTestDate').onclick = () => {
    testDateKey = '';
    localStorage.removeItem('budgetTestDate');
    let d = getToday();
    monthKey = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    load()
  }
}