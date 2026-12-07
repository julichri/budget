'use strict';

function suiviDailyCurveDay(value, month, fallbackDay) {
 const validDate = /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && String(value).slice(0, 7) === month;
 const candidate = validDate ? Number(String(value).slice(8, 10)) : Number(fallbackDay);
 const [year, monthNumber] = month.split('-').map(Number);
 const days = new Date(year, monthNumber, 0).getDate();
 return Number.isInteger(candidate) && candidate >= 1 ? Math.min(candidate, days) : 1;
}

// Rows are the same calculated rows shown by the Suivi income and expense-detail modals.
function buildSuiviDailyCurve(k, incomeRows, expenseRows) {
 const [year, monthNumber] = k.split('-').map(Number);
 const days = new Date(year, monthNumber, 0).getDate();
 const daily = {julien:Array(days + 1).fill(0), carla:Array(days + 1).fill(0)};
 const add = (person, day, amount) => {
  const key = person === 'C' || person === 'Carla' ? 'carla' : 'julien';
  const index = Math.max(1, Math.min(days, Number(day) || 1));
  daily[key][index] += Math.round((Number(amount) || 0) * 100);
 };
 for (const row of incomeRows || []) {
  add(row.person, suiviDailyCurveDay(row.date, k, row.fallbackDay), Math.max(0, Number(row.amount) || 0));
 }
 for (const row of expenseRows || []) {
  add(row.person, suiviDailyCurveDay(row.date, k, row.fallbackDay), -Math.max(0, Number(row.amount) || 0));
 }
 const points = [];
 let julien = 0, carla = 0;
 for (let day = 1; day <= days; day++) {
  julien += daily.julien[day];
  carla += daily.carla[day];
  points.push({day, julien:julien / 100, carla:carla / 100, total:(julien + carla) / 100});
 }
 return {days, points, daily};
}

function suiviDailyCurveMarkup(model, k) {
 const root = document.querySelector('[data-suivi-monthly-curve]'); if (!root) return;
 const {days, points} = model, W = 820, H = 300, L = 62, R = 15, T = 20, B = 39;
 const innerW = W - L - R, innerH = H - T - B;
 const values = points.flatMap(point => [point.julien, point.carla, point.total]);
 const low = Math.min(0, ...values), high = Math.max(1, ...values);
 const pad = Math.max(1, (high - low) * .1), min = low - pad, max = high + pad;
 const x = day => L + (day - 1) * innerW / Math.max(1, days - 1);
 const y = value => T + (max - value) / (max - min) * innerH;
 const fmt = new Intl.NumberFormat('fr-FR', {maximumFractionDigits:0});
 const line = (key, cls) => `<path class="suivi-curve-line ${cls}" d="${points.map((point, index) => `${index ? 'L' : 'M'}${x(point.day).toFixed(1)},${y(point[key]).toFixed(1)}`).join(' ')}"/>`;
 const ticks = [min, (min + max) / 2, max];
 const xTicks = [1, Math.ceil(days / 4), Math.ceil(days / 2), Math.ceil(days * 3 / 4), days].filter((day, index, all) => all.indexOf(day) === index);
 const latest = points[points.length - 1];
 root.innerHTML = `<div class="suivi-curve-chart-wrap"><svg class="suivi-curve-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Flux nets cumulés du 1er au ${days} ${esc(monthName(k))}"><g>${ticks.map(value => `<line class="suivi-curve-grid" x1="${L}" x2="${W-R}" y1="${y(value)}" y2="${y(value)}"/><text class="suivi-curve-axis" x="${L-8}" y="${y(value)+4}" text-anchor="end">${esc(fmt.format(value))} €</text>`).join('')}${xTicks.map(day => `<text class="suivi-curve-axis" x="${x(day)}" y="${H-12}" text-anchor="middle">${day}</text>`).join('')}${line('julien','julien')}${line('carla','carla')}${line('total','total')}</g></svg></div><div class="suivi-curve-legend"><span><i class="julien"></i>Julien · net cumulé</span><span><i class="carla"></i>Carla · net cumulé</span><span><i class="total"></i>Total · net cumulé</span></div><p class="suivi-curve-note">Au ${days} : Julien ${eur(latest.julien)} · Carla ${eur(latest.carla)} · Total ${eur(latest.total)}.</p>`;
}

function mountSuiviMonthlyCurve() {
 const view = document.getElementById('view'), layout = view?.querySelector('.suivi-balance-layout');
 if (!layout || view.querySelector('[data-suivi-monthly-curve]')) return;
 const card = document.createElement('article'); card.className = 'card suivi-monthly-curve';
 card.innerHTML = '<div class="suivi-card-title"><div><div class="label">Flux nets cumulés · mois sélectionné</div><h2>Revenus moins dépenses, jour par jour</h2></div><span class="suivi-curve-period">Du 1er au dernier jour</span></div><div data-suivi-monthly-curve aria-live="polite"><div class="suivi-curve-empty">Chargement de la courbe…</div></div>';
 layout.insertAdjacentElement('afterend', card);
 try {
  // These are the exact row builders used by “Revenus · mois” and “Total · détail”.
  const incomeRows = ['J','C'].flatMap(person => suiviIncomeLines(person).map(row => ({person, amount:row.amount, date:row.date})));
  const groups = SUIVI_BUDGET_GROUPS;
  const expenseRows = ['J','C'].flatMap(person => suiviDetailRows(groups, person).map(row => ({person, amount:row.amount, date:row.date})));
  suiviDailyCurveMarkup(buildSuiviDailyCurve(monthKey, incomeRows, expenseRows), monthKey);
 } catch (error) {
  console.error('Courbe journalière du Suivi :', error);
  const root = card.querySelector('[data-suivi-monthly-curve]');
  if (root) root.innerHTML = '<div class="suivi-curve-empty">Impossible de calculer les flux du mois.</div>';
 }
}

if (typeof module !== 'undefined' && module.exports) module.exports = {buildSuiviDailyCurve, suiviDailyCurveDay};
if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
 const view = document.getElementById('view');
 if (view) {
  const suiviMonthlyCurveObserver = new MutationObserver(mountSuiviMonthlyCurve);
  suiviMonthlyCurveObserver.observe(view, {childList:true, subtree:true});
  mountSuiviMonthlyCurve();
 }
}
