'use strict';

function syncBottomNavHeight() {
  const root = document.documentElement,
    nav = document.querySelector('.nav');
  if (!nav) return;
  const safe = parseFloat(getComputedStyle(root).getPropertyValue('--safe-b')) || 0;
  root.style.setProperty('--bottom-nav-height', `${Math.max(0,nav.getBoundingClientRect().height-safe)}px`);
  if (!window.__bottomNavResizeObserver && 'ResizeObserver' in window) {
    window.__bottomNavResizeObserver = new ResizeObserver(syncBottomNavHeight);
    window.__bottomNavResizeObserver.observe(nav);
    const inner = nav.querySelector('.navinner');
    if (inner) window.__bottomNavResizeObserver.observe(inner)
  } else if (!('ResizeObserver' in window) && !window.__bottomNavResizeFallback) {
    window.__bottomNavResizeFallback = true;
    window.addEventListener('resize', syncBottomNavHeight, {
      passive: true
    })
  }
}

function render() {
  syncModeBanner();
  syncTestDateControl();
  document.getElementById('nav').innerHTML = TABS.map(([id, ico, name]) => `<button class="${tab===id?'active':''}" data-tab="${id}"><span class="ico">${ico}</span>${name}</button>`)
    .join('');
  document.getElementById('nav').querySelectorAll('button').forEach(b => b.onclick = () => {
    tab = b.dataset.tab;
    render()
  });
  syncBottomNavHeight();
  document.getElementById('fab').style.display = ['home', 'settings', 'housing', 'suivi',
    'reimbursements'
  ].includes(tab) ? 'none' : 'block';
  let v = document.getElementById('view');
  v.innerHTML = tab === 'home' ? home() : tab === 'reimbursements' ? reimbursementsView() : tab ===
    'expenses' ? expenseView() : tab === 'income' ? incomeView() : tab === 'suivi' ? suiviView() :
    tab === 'housing' ? housingView() : settingsView();
  bindView()
}

function bindView() {
  document.querySelectorAll('[data-budget-rule-view]').forEach(button => button.addEventListener(
    'click', () => {
      budgetRuleView = button.dataset.budgetRuleView;
      render()
    }));
  document.querySelectorAll('[data-budget-rule-category]').forEach(details => details
    .addEventListener('toggle', () => {
      if (details.open) budgetRuleOpenCategory = details.dataset.budgetRuleCategory;
      else if (budgetRuleOpenCategory === details.dataset.budgetRuleCategory)
        budgetRuleOpenCategory = ''
    }));
  document.querySelectorAll('[data-budget-rule-category-change]').forEach(select => select
    .addEventListener('change', () => {
      const expense = (data.expenses || []).find(item => String(item.id) === select.dataset
          .expenseId),
        next = select.value;
      if (!setBudgetRuleType(expense, next)) return;
      budgetRuleOpenCategory = next;
      save();
      render()
    }));
  const reimbursementForm = document.getElementById('reimbursementRecordForm');
  if (reimbursementForm) {
    const updateReimbursementTotal = () => {
      const selected = [...reimbursementForm.querySelectorAll(
          '[name="reimbursement-source"]:checked')],
        cents = selected.reduce((sum, input) => sum + Math.round((Number(input.dataset
          .sourceAmount) || 0) * 100), 0),
        total = reimbursementForm.querySelector('[data-reimbursement-total]'),
        submit = reimbursementForm.querySelector('[type="submit"]');
      if (total) total.textContent = eur(cents / 100);
      const validation = reimbursementForm.querySelector('[data-reimbursement-validation]');
      if (validation) validation.textContent = cents <= 0 ?
        'Le total net doit être supérieur à 0 € pour enregistrer.' : '';
      if (submit) submit.disabled = cents <= 0;
      const visible = [...reimbursementForm.querySelectorAll('[data-reimbursement-row]')].filter(
          row => row.style.display !== 'none'),
        state = reimbursementSelectionState(visible.map(row => row.querySelector(
          '[name="reimbursement-source"]')).filter(Boolean)),
        toggle = reimbursementForm.querySelector('[data-reimbursement-select-all]');
      if (toggle) toggle.textContent = state.label
    };
    reimbursementForm.querySelectorAll('[name="reimbursement-source"]').forEach(input => input
      .addEventListener('change', updateReimbursementTotal));
    reimbursementForm.querySelector('[data-reimbursement-select-all]')?.addEventListener('click',
    () => {
        const visible = [...reimbursementForm.querySelectorAll('[data-reimbursement-row]')],
          state = reimbursementSelectionState(visible.map(row => row.querySelector(
            '[name="reimbursement-source"]')).filter(Boolean));
        state.selectable.forEach(input => {
          input.checked = state.nextChecked
        });
        updateReimbursementTotal()
      });
    reimbursementForm.addEventListener('submit', event => {
      event.preventDefault();
      const selected = [...reimbursementForm.querySelectorAll(
          '[name="reimbursement-source"]:checked')],
        itemIds = [...new Set(selected.flatMap(input => {
          try {
            return JSON.parse(input.dataset.itemIds || '[]')
          } catch (_) {
            return []
          }
        }))],
        amount = Math.round(selected.reduce((sum, input) => sum + (Number(input.dataset
          .sourceAmount) || 0), 0) * 100) / 100,
        date = reimbursementForm.elements.date.value;
      let day = Number(String(date).slice(8, 10));
      if (!itemIds.length) {
        toast('Sélectionnez au moins une source en attente de remboursement');
        return
      }
      if (amount <= 0.005) {
        toast(
          'Le total net doit être supérieur à 0 € : la compensation sélectionnée est trop importante.'
          );
        return
      }
      if (!date || !Number.isInteger(day) || day < 1 || day > 31) {
        toast('Saisissez une date valide');
        return
      }
      const net = settlement(monthKey, true).net || 0,
        from = net >= 0 ? 'C' : 'J';
      data.reimbursements = data.reimbursements || {};
      data.reimbursements[monthKey] = Array.isArray(data.reimbursements[monthKey]) ? data
        .reimbursements[monthKey] : [];
      data.reimbursements[monthKey].push({
        id: newId(),
        date,
        amount,
        from,
        to: from === 'C' ? 'J' : 'C',
        itemIds,
        accountOperation: true
      });
      save();
      render();
      toast('Remboursement enregistré')
    })
  }
  document.querySelectorAll('[data-suivi-person]').forEach(button => button.addEventListener(
    'click', () => {
      suiviPersonFilter = button.dataset.suiviPerson;
      localStorage.setItem('budgetSuiviPersonFilter', suiviPersonFilter);
      render()
    }));
  document.querySelectorAll('[data-suivi-detail]').forEach(button => button.addEventListener(
    'click', () => suiviDetailModal(button.dataset.suiviDetail)));
  document.querySelectorAll('[data-suivi-debt-detail]').forEach(button => button.addEventListener(
    'click', event => {
      event.stopPropagation();
      const [groupId, creditor] = button.dataset.suiviDebtDetail.split('|');
      suiviPartnerDebtSourceModal(groupId, creditor)
    }));
  document.querySelector('[data-suivi-income-detail]')?.addEventListener('click', suiviIncomeModal);
  document.querySelectorAll('[data-breakdown]').forEach(button => button.addEventListener('click',
  () => {
    let [scope, person, key] = button.dataset.breakdown.split('|');
    drillModal(scope, person, key)
  }));
  document.getElementById('expenseSearch')?.addEventListener('input', event => {
    let input = event.currentTarget,
      start = input.selectionStart;
    expenseSearch = input.value;
    render();
    let next = document.getElementById('expenseSearch');
    if (next) {
      next.focus();
      next.setSelectionRange(start, start)
    }
  });
  document.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => {
    tab = b.dataset.goto;
    render()
  });
  document.getElementById('expenseSortSelect')?.addEventListener('change', event => {
    expenseSort = event.currentTarget.value;
    localStorage.setItem('budgetExpenseSort', expenseSort);
    render()
  });
  document.querySelectorAll('[data-expense-filter-tag]').forEach(input => input.addEventListener(
    'change', event => {
      let dropdown = document.getElementById('expenseTagDropdown'),
        wasOpen = !!dropdown?.open,
        value = event.currentTarget.value;
      selectedExpenseTags = event.currentTarget.checked ? [...new Set([...selectedExpenseTags,
        value
      ])] : selectedExpenseTags.filter(tag => tag !== value);
      render();
      let next = document.getElementById('expenseTagDropdown');
      if (next) next.open = wasOpen
    }));
  document.querySelectorAll('[data-expense-tag]').forEach(tag => {
    let applyTag = () => {
      expenseSearch = tag.dataset.expenseTag;
      tab = 'expenses';
      render();
      let input = document.getElementById('expenseSearch');
      if (input) {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length)
      }
    };
    tag.addEventListener('click', applyTag);
    tag.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        applyTag()
      }
    })
  });
  document.querySelectorAll('[data-expense-recurrence-filter]').forEach(chip => {
    const applyRecurrence = () => {
      const value = `recurrence:${chip.dataset.expenseRecurrenceFilter}`;
      selectedExpenseTags = selectedExpenseTags.includes(value) ? selectedExpenseTags.filter(
        tag => tag !== value) : [...selectedExpenseTags, value];
      tab = 'expenses';
      render()
    };
    chip.addEventListener('click', applyRecurrence);
    chip.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        applyRecurrence()
      }
    })
  });
  document.getElementById('expensePaidFilter')?.addEventListener('click', () => {
    data.hidePaidExpenses = !data.hidePaidExpenses;
    save();
    render()
  });
  document.querySelectorAll('[data-person-filter]').forEach(b => b.onclick = () => {
    personFilter = b.dataset.personFilter;
    localStorage.setItem('budgetPersonFilter', personFilter);
    render()
  });
  document.querySelectorAll('[data-tracking-person-filter]').forEach(b => b.onclick = () => {
    trackingPersonFilter = b.dataset.trackingPersonFilter;
    localStorage.setItem('budgetTrackingPersonFilter', trackingPersonFilter);
    render()
  });
  document.querySelectorAll('[data-income-person-filter]').forEach(b => b.onclick = () => {
    incomePersonFilter = b.dataset.incomePersonFilter;
    localStorage.setItem('budgetIncomePersonFilter', incomePersonFilter);
    render()
  });
  document.querySelectorAll('[data-add-payment]').forEach(x => x.onclick = ev => {
    ev.stopPropagation();
    paymentModal(data.expenses.find(e => e.id === x.dataset.addPayment))
  });
  document.querySelectorAll('[data-edit-payment]').forEach(x => x.onclick = ev => {
    ev.stopPropagation();
    let expense = data.expenses.find(e => String(e.id) === x.dataset.editPayment);
    if (expense) paymentModal(expense, null, Number(x.dataset.paymentIndex))
  });
  document.querySelectorAll('[data-add-reimbursement]').forEach(button => button.addEventListener(
    'click', () => reimbursementModal()));
  document.querySelectorAll('[data-cancel-reimbursement]').forEach(button => button
    .addEventListener('click', () => {
      if (!confirm(
          'Annuler ce remboursement ? La dette des dépenses sélectionnées sera rétablie.'))
        return;
      if (cancelReimbursement(button.dataset.cancelReimbursement, monthKey)) {
        save();
        render();
        toast('Remboursement annulé')
      }
    }));
  document.querySelectorAll('[data-delete-account-payment]').forEach(x => x.onclick = () => {
    let id = x.dataset.deleteAccountPayment.replace(/^(?:paid|repayment):/, '').replace(
      /:(?:paid-payer|paid-receiver|paid-debtor|repayment-debt-clear)$/, '');
    let list = data.reimbursements?.[monthKey] || [],
      idx = list.findIndex(r => String(r.id) === id);
    if (idx >= 0) {
      list.splice(idx, 1);
      save();
      render();
      return
    }
    let expense = data.expenses.find(e => String(e.id) === id && e.debtRepayment);
    if (expense) {
      data.expenses = data.expenses.filter(e => e !== expense);
      save();
      render()
    }
  });
  document.querySelectorAll('[data-del-reimbursement]').forEach(x => x.onclick = () => {
    let list = data.reimbursements?.[monthKey];
    if (list) {
      let removed = list[Number(x.dataset.delReimbursement)];
      rollbackHousingAdjustmentReimbursement(removed, monthKey);
      list.splice(Number(x.dataset.delReimbursement), 1);
      save();
      render()
    }
  });
  document.querySelectorAll('[data-del-reimbursement-expense]').forEach(x => x.onclick = () => {
    if (!confirm('Supprimer ce remboursement ?')) return;
    data.expenses = data.expenses.filter(e => e.id !== x.dataset.delReimbursementExpense);
    save();
    render()
  });
  document.querySelectorAll('[data-del-payment]').forEach(x => x.onclick = ev => {
    ev.stopPropagation();
    let e = data.expenses.find(e => e.id === x.dataset.delPayment),
      idx = Number(x.dataset.paymentIndex);
    if (e) {
      e.payments[monthKey].splice(idx, 1);
      save();
      render()
    }
  });
  document.querySelectorAll('[data-edit]').forEach(x => x.onclick = () => expenseModal(data.expenses
    .find(e => e.id === x.dataset.edit)));
  document.querySelectorAll('[data-delete]').forEach(x => x.onclick = async () => {
    let item = data.expenses.find(e => e.id === x.dataset.delete);
    if (item?.autoHousingAdjustment) {
      toast('Cette ligne est automatique');
      return
    }
    if (!confirm(recurrenceHasRule(item) ?
        'Supprimer cette dépense récurrente ? Les occurrences futures non payées seront supprimées; les occurrences payées et les mois passés resteront inchangés.' :
        'Supprimer cette dépense ?')) return;
    if (item && recurrenceHasRule(item)) await propagateRecurringItem('expense', item,
      monthKey, {
        deleteItem: true
      });
    data.expenses = data.expenses.filter(e => e.id !== x.dataset.delete);
    save();
    render()
  });
  document.getElementById('addIncome')?.addEventListener('click', () => incomeModal());
  document.getElementById('housingHome')?.addEventListener('change', e => {
    housingState().habite = e.target.value;
    save();
    render()
  });
  document.querySelectorAll('[data-housing-mode]').forEach(b => b.onclick = () => {
    housingState().mode = b.dataset.housingMode;
    save();
    render()
  });
  document.querySelectorAll('[data-housing-edit]').forEach(b => b.onclick = () =>
    housingSelectionModal(b.dataset.housingEdit));
  document.querySelectorAll('[data-edit-income]').forEach(x => x.onclick = () => incomeModal(data
    .incomes.find(i => i.id === x.dataset.editIncome)));
  document.querySelectorAll(
    '.income-received-row,.income-auto-received,.income-include,.touch-check,.expense-day-control'
    ).forEach(control => {
    control.addEventListener('click', event => event.stopPropagation());
    control.addEventListener('change', event => event.stopPropagation())
  });
  document.querySelectorAll('[data-income-split]').forEach(x => x.onchange = () => {
    let income = data.incomes.find(i => i.id === x.dataset.incomeSplit);
    if (income) {
      income.includeInSplit = x.checked;
      save();
      render()
    }
  });
  document.querySelectorAll('[data-paid-day-expense]').forEach(x => x.onchange = () => {
    let expense = data.expenses.find(e => sameId(e.id, x.dataset.paidDayExpense)),
      raw = x.value,
      who = x.dataset.paidPerson || '';
    if (!expense) return;
    if (!setExpensePaidDay(expense, raw, who)) {
      toast('Le jour payé doit être entre 1 et 31');
      render();
      return
    }
    if (expense.autoHousingAdjustment) {
      data.autoHousingPaidMonths = data.autoHousingPaidMonths || {};
      data.autoHousingPaidMonths[monthKey] = raw !== ''
    }
    save();
    render()
  });
  document.querySelectorAll('[data-paid-day-income]').forEach(x => x.onchange = () => {
    let income = data.incomes.find(i => sameId(i.id, x.dataset.paidDayIncome)),
      raw = x.value;
    if (!income) return;
    if (!setIncomePaidDay(income, raw)) {
      toast('Le jour reçu doit être entre 1 et 31');
      render();
      return
    }
    save();
    render()
  });
  document.querySelectorAll('[data-income-real-day]').forEach(x => x.onchange = () => {
    let income = data.incomes.find(i => i.id === x.dataset.incomeRealDay),
      raw = x.value,
      day = Number(raw);
    if (!income) return;
    if (raw !== '' && (!Number.isInteger(day) || day < 1 || day > 31)) {
      toast('Le jour de réception doit être entre 1 et 31');
      render();
      return
    }
    income.dayOverrides = income.dayOverrides || {};
    if (raw === '') delete income.dayOverrides[monthKey];
    else income.dayOverrides[monthKey] = day;
    if (incomeReceived(income) && raw !== '') {
      income.receivedDates = income.receivedDates || {};
      income.receivedDates[monthKey] = `${monthKey}-${String(day).padStart(2,'0')}`
    }
    save();
    render()
  });
  document.querySelectorAll('[data-auto-day-income]').forEach(x => x.onchange = () => {
    let income = data.incomes.find(i => i.id === x.dataset.autoDayIncome),
      day = Number(x.value);
    if (!income) return;
    if (!Number.isInteger(day) || day < 1 || day > 31) {
      toast('Le jour de versement doit être entre 1 et 31');
      render();
      return
    }
    if (income.autoHousingAdjustment) {
      income.dayOverrides = income.dayOverrides || {};
      income.dayOverrides[monthKey] = day;
      if (autoIncomeReceived(income)) {
        income.receivedDates = income.receivedDates || {};
        income.receivedDates[monthKey] = `${monthKey}-${String(day).padStart(2,'0')}`
      }
    } else income.day = day;
    save();
    render()
  });
  document.querySelectorAll('[data-auto-day-expense]').forEach(x => x.onchange = () => {
    let expense = data.expenses.find(e => e.id === x.dataset.autoDayExpense),
      day = Number(x.value);
    if (!expense) return;
    if (!Number.isInteger(day) || day < 1 || day > 31) {
      toast('Le jour de prélèvement doit être entre 1 et 31');
      render();
      return
    }
    expense.dayOverrides = expense.dayOverrides || {};
    expense.dayOverrides[monthKey] = day;
    if (isPaid(expense)) {
      expense.paidDates = expense.paidDates || {};
      expense.paidDates[monthKey] = `${monthKey}-${String(day).padStart(2,'0')}`
    }
    save();
    render()
  });
  document.querySelectorAll('[data-real-day]').forEach(x => x.onchange = () => {
    let expense = data.expenses.find(e => sameId(e.id, x.dataset.realDay)),
      day = Number(x.value),
      who = x.dataset.realPerson,
      key = who ? `dayOverrides${who}` : 'dayOverrides';
    if (!expense) return;
    if (!Number.isInteger(day) || day < 1 || day > 31) {
      toast('Le jour doit être entre 1 et 31');
      render();
      return
    }
    expense[key] = expense[key] || {};
    expense[key][monthKey] = day;
    if (who) {
      let dateMap = expense[`paidDates${who}`];
      if (dateMap && dateMap[monthKey]) dateMap[monthKey] = `${monthKey}-${String(day).padStart(2,'0')}`
    } else if (isPaid(expense)) {
      expense.paidDates = expense.paidDates || {};
      expense.paidDates[monthKey] = `${monthKey}-${String(day).padStart(2,'0')}`
    }
    save();
    render()
  });
  document.querySelectorAll('[data-payment-date]').forEach(x => x.onchange = () => {
    let expense = data.expenses.find(e => e.id === x.dataset.paymentDate),
      p = expense?.payments?.[monthKey]?.[Number(x.dataset.paymentIndex)];
    if (expense && p) {
      p.date = x.value;
      save();
      render()
    }
  });
  document.querySelectorAll('[data-del-income]').forEach(x => x.onclick = async ev => {
    ev.stopPropagation();
    let item = data.incomes.find(i => i.id === x.dataset.delIncome);
    if (item?.autoHousingAdjustment) {
      toast('Cette ligne est automatique');
      return
    }
    if (!confirm(recurrenceHasRule(item) ?
        'Supprimer ce revenu récurrent ? Les occurrences futures non reçues seront supprimées; les occurrences reçues et les mois passés resteront inchangés.' :
        'Supprimer ce revenu ?')) return;
    if (item && recurrenceHasRule(item)) await propagateRecurringItem('income', item,
      monthKey, {
        deleteItem: true
      });
    data.incomes = data.incomes.filter(i => i.id !== x.dataset.delIncome);
    save();
    render()
  });
  document.getElementById('connect')?.addEventListener('click', connectSupabase);
  document.getElementById('toggleTest')?.addEventListener('click', () => setTestMode(!testMode));
  document.getElementById('testModeToggle')?.addEventListener('change', e => setTestMode(e.target
    .checked));
  document.getElementById('importLocal')?.addEventListener('click', importLocalData);
  document.getElementById('export')?.addEventListener('click', exportMonth);
  document.querySelectorAll('[data-balance-sign]').forEach(button => button.addEventListener(
    'click', () => {
      const input = document.querySelector(`[data-account-balance="${button.dataset.balanceSign}"]`);
      if (!input) return;
      const value = input.value.trim().replace(/[−﹣－]/g, '-');
      input.value = value.startsWith('-') ? value.slice(1) : `-${value}`;
      input.focus()
    }));
  bindAccountBalanceInputs();
  bindChart()
}

function bindAccountBalanceInputs() {
  const persist = (input, rerender = false) => {
    if (input.value.trim() === '') return;
    let entered = parseSignedBalance(input.value),
      date = dateInputToday(),
      who = input.dataset.accountBalance;
    if (entered === null) {
      if (rerender) {
        toast('Saisissez un solde valide (virgule ou point décimal)');
        render()
      }
      return
    }
    if (date.slice(0, 7) !== monthKey) {
      if (rerender) {
        toast('Sélectionnez le mois en cours pour ajuster le solde');
        render()
      }
      return
    }
    if (!saveRealBalanceAnchor(date, who, entered)) {
      if (rerender) {
        toast('Impossible d’enregistrer le solde');
        render()
      }
      return
    }
    save();
    if (rerender) {
      render();
      toast('Solde enregistré pour aujourd’hui')
    }
  };
  document.querySelectorAll('[data-account-balance]').forEach(input => {
    input.addEventListener('input', () => persist(input));
    input.addEventListener('change', () => persist(input, true))
  })
}
