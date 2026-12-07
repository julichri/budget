'use strict';
let suiviMonthlyCurveRequestId = 0;
function suiviMonthlyCurveMonths(endKey = monthKey, count = 12) {
 const [year, month] = endKey.split('-').map(Number);
 return Array.from({length: count}, (_, index) => {
  const date = new Date(year, month - 1 - (count - index - 1), 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
 });
}
function suiviMonthlyCurveMarkup(points, incomplete = false) {
 const root = document.querySelector('[data-suivi-monthly-curve]');
 if (!root) return;
 if (!points.length) {
  root.innerHTML = '<div class="suivi-curve-empty">Aucune donnée mensuelle disponible.</div>';
  return;
 }
 const W = 760, H = 270, L = 54, R = 14, T = 20, B = 42;
 const values = points.flatMap(point => [point.income, point.expense]);
 const low = Math.min(0, ...values), high = Math.max(1, ...values);
 const span = Math.max(1, high - low), pad = span * .12;
 const min = low < 0 ? low - pad : 0, max = high + pad, innerW = W - L - R, innerH = H - T - B;
 const x = index => L + (points.length === 1 ? innerW / 2 : index * innerW / (points.length - 1));
 const y = value => T + (max - value) / (max - min) * innerH;
 const pathFor = key => points.map((point, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)},${y(point[key]).toFixed(1)}`).join(' ');
 const ticks = Array.from({length: 5}, (_, index) => max - index * (max - min) / 4);
 const labels = points.map((point, index) => `<text class="suivi-curve-axis" x="${x(index).toFixed(1)}" y="${H - 12}" text-anchor="middle">${esc(new Intl.DateTimeFormat('fr-FR', {month: 'short'}).format(new Date(Number(point.key.slice(0, 4)), Number(point.key.slice(5, 7)) - 1, 1)).replace('.', ''))}</text>`).join('');
 const circles = key => points.map((point, index) => `<circle class="suivi-curve-dot ${key}" cx="${x(index).toFixed(1)}" cy="${y(point[key]).toFixed(1)}" r="3.3"><title>${esc(monthName(point.key))} · ${key === 'income' ? 'Revenus' : 'Dépenses'} : ${esc(eur(point[key]))}</title></circle>`).join('');
 const number = new Intl.NumberFormat('fr-FR', {notation: 'compact', maximumFractionDigits: 1});
 root.innerHTML = `<div class="suivi-curve-chart-wrap"><svg class="suivi-curve-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Évolution mensuelle des revenus et des dépenses sur ${points.length} mois" preserveAspectRatio="none"><g>${ticks.map(value => `<line class="suivi-curve-grid" x1="${L}" x2="${W - R}" y1="${y(value).toFixed(1)}" y2="${y(value).toFixed(1)}"/><text class="suivi-curve-axis" x="${L - 8}" y="${(y(value) + 4).toFixed(1)}" text-anchor="end">${esc(number.format(value))}</text>`).join('')}${labels}<path class="suivi-curve-line income" d="${pathFor('income')}"/>${pathFor('expense') ? `<path class="suivi-curve-line expense" d="${pathFor('expense')}"/>` : ''}${circles('income')}${circles('expense')}</g></svg></div><div class="suivi-curve-legend"><span><i class="income"></i>Revenus</span><span><i class="expense"></i>Total des dépenses</span></div>${incomplete ? '<p class="suivi-curve-note">Certaines données mensuelles n’ont pas pu être chargées ; les mois concernés sont affichés à zéro.</p>' : ''}`;
}
async function loadSuiviMonthlyCurve() {
 const root = document.querySelector('[data-suivi-monthly-curve]');
 if (!root) return;
 const requestId = ++suiviMonthlyCurveRequestId;
 const endKey = monthKey, months = suiviMonthlyCurveMonths(endKey);
 const loaded = [];
 let incomplete = false;
 for (const key of months) {
  try {
   let state;
   if (testMode) state = testMonthData.has(key) ? structuredClone(testMonthData.get(key)) : fresh();
   else if (repository) state = await repository.loadState(key);
   else state = key === endKey ? cleanMonthState(sourceData) : fresh();
   loaded.push({key, state: state || fresh()});
  } catch (error) {
   console.warn(`Monthly tracking curve: unable to load ${key}`, error);
   loaded.push({key, state: null});
   incomplete = true;
  }
 }
 // Toutes les requêtes réseau sont terminées avant le calcul temporaire.
 const sourceData = data, sourceMonth = monthKey, points = [];
 try {
  for (const item of loaded) {
   if (!item.state) { points.push({key: item.key, income: 0, expense: 0}); continue; }
   try {
    monthKey = item.key;
    data = migrateMonth(item.state, item.key) || fresh();
    const income = Math.round((valIncome('J', item.key) + valIncome('C', item.key)) * 100) / 100;
    const expense = homeMonthlyTotals(item.key).expenseTotal / 100;
    points.push({key: item.key, income, expense: Math.round(expense * 100) / 100});
   } catch (error) {
    console.warn(`Monthly tracking curve: unable to calculate ${item.key}`, error);
    points.push({key: item.key, income: 0, expense: 0});
    incomplete = true;
   }
  }
 } finally {
  data = sourceData;
  monthKey = sourceMonth;
 }
 if (requestId === suiviMonthlyCurveRequestId) suiviMonthlyCurveMarkup(points, incomplete);
}

function mountSuiviMonthlyCurve() {
 const view = document.getElementById('view');
 const layout = view?.querySelector('.suivi-balance-layout');
 if (!layout || view.querySelector('[data-suivi-monthly-curve]')) return;
 const card = document.createElement('article');
 card.className = 'card suivi-monthly-curve';
 card.innerHTML = '<div class="suivi-card-title"><div><div class="label">Historique · Tout le foyer</div><h2>Revenus et dépenses par mois</h2></div><span class="suivi-curve-period">12 derniers mois · au mois sélectionné</span></div><div data-suivi-monthly-curve aria-live="polite"><div class="suivi-curve-empty">Chargement de l’historique…</div></div>';
 layout.insertAdjacentElement('afterend', card);
 loadSuiviMonthlyCurve();
}
const suiviMonthlyCurveObserver = new MutationObserver(mountSuiviMonthlyCurve);
suiviMonthlyCurveObserver.observe(document.getElementById('view'), {childList: true, subtree: true});
mountSuiviMonthlyCurve();