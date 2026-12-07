'use strict';

function suiviDailyCurveDay(value, month, fallbackDay) {
 const validDate = /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && String(value).slice(0, 7) === month;
 const candidate = validDate ? Number(String(value).slice(8, 10)) : Number(fallbackDay);
 const [year, monthNumber] = month.split('-').map(Number);
 const days = new Date(year, monthNumber, 0).getDate();
 return Number.isInteger(candidate) && candidate >= 1 ? Math.min(candidate, days) : 1;
}

// Rows are the same calculated rows shown by the Suivi income and expense-detail modals.
function buildSuiviDailyCurve(k, incomeRows, expenseRows, openingBalances = {J:0, C:0}) {
 const [year, monthNumber] = k.split('-').map(Number);
 const days = new Date(year, monthNumber, 0).getDate();
 const daily = {julien:Array(days + 1).fill(0), carla:Array(days + 1).fill(0)};
 const upcoming = {julien:Array(days + 1).fill(false), carla:Array(days + 1).fill(false), total:Array(days + 1).fill(false)};
 const add = (person, day, amount, isUpcoming = false) => {
  const key = person === 'C' || person === 'Carla' ? 'carla' : 'julien';
  const index = Math.max(1, Math.min(days, Number(day) || 1));
  daily[key][index] += Math.round((Number(amount) || 0) * 100);
  if (isUpcoming && Number(amount)) { upcoming[key][index] = true; upcoming.total[index] = true; }
 };
 for (const row of incomeRows || []) {
  add(row.person, suiviDailyCurveDay(row.date, k, row.fallbackDay), Math.max(0, Number(row.amount) || 0), row.received !== true);
 }
 for (const row of expenseRows || []) {
  add(row.person, suiviDailyCurveDay(row.date, k, row.fallbackDay), -Math.max(0, Number(row.amount) || 0), row.paid !== true);
 }
 const points = [];
 let julien = Math.round((Number(openingBalances.J) || 0) * 100), carla = Math.round((Number(openingBalances.C) || 0) * 100);
 const opening = {julien:julien / 100, carla:carla / 100, total:(julien + carla) / 100};
 for (let day = 1; day <= days; day++) {
  julien += daily.julien[day];
  carla += daily.carla[day];
  points.push({day, julien:julien / 100, carla:carla / 100, total:(julien + carla) / 100});
 }
 return {days, points, daily, upcoming, opening};
}

// Maps an SVG x-coordinate to the nearest date's end-of-day balances.
// The cutoff is based only on the calendar date, never on payment status.
// A segment is dotted when it starts on the current day or later; this makes
// the link from today to tomorrow dotted while today's balance stays solid.
function suiviCurveFutureStartDay(month, now = new Date()) {
 const [year, monthNumber] = month.split('-').map(Number);
 const days = new Date(year, monthNumber, 0).getDate();
 const currentYear = now.getFullYear(), currentMonth = now.getMonth() + 1;
 if (year < currentYear || (year === currentYear && monthNumber < currentMonth)) return days + 1;
 if (year > currentYear || (year === currentYear && monthNumber > currentMonth)) return 1;
 return Math.max(1, Math.min(days, now.getDate()));
}

function suiviCurveDefaultDay(month, days, now = new Date()) {
 const [year, monthNumber] = month.split('-').map(Number);
 if (year === now.getFullYear() && monthNumber === now.getMonth() + 1) return Math.max(1, Math.min(days, now.getDate()));
 return days;
}

function suiviCurveSeriesKeys(filter = 'Tout') {
 if (filter === 'J') return ['julien'];
 if (filter === 'C') return ['carla'];
 return ['julien', 'carla', 'total'];
}

function suiviCurveNoteText(point, month, filter = 'Tout') {
 const date = `${String(point.day).padStart(2,'0')}/${String(month.split('-')[1]).padStart(2,'0')}/${month.slice(0,4)}`;
 const money = new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
 const labels = {julien:'Julien', carla:'Carla', total:'Total'};
 return `Au ${date} : ${suiviCurveSeriesKeys(filter).map(key => `${labels[key]} ${money.format(point[key])}`).join(' · ')}.`;
}

function suiviCurveNearestPoint(model, svgX, plotLeft = 62, plotWidth = 743) {
 if (!model || !model.points || !model.points.length) return null;
 const firstDayX = plotLeft;
 const lastDayX = plotLeft + plotWidth;
 const ratio = Math.max(0, Math.min(1, (Number(svgX) - firstDayX) / (lastDayX - firstDayX || 1)));
 const index = Math.round(ratio * Math.max(0, model.days - 1));
 return {index, point:model.points[index]};
}

function suiviDailyCurveMarkup(model, k) {
 const root = document.querySelector('[data-suivi-monthly-curve]'); if (!root) return;
 const {days, points, opening} = model, W = 820, H = 300, L = 62, R = 15, T = 20, B = 39;
 const innerW = W - L - R, innerH = H - T - B;
 const filter = typeof suiviPersonFilter === 'undefined' ? 'Tout' : suiviPersonFilter;
 const keys = suiviCurveSeriesKeys(filter);
 const labels = {julien:'Julien', carla:'Carla', total:'Total'};
 const classes = {julien:'julien', carla:'carla', total:'total'};
 const values = [...points.flatMap(point => keys.map(key => point[key])), ...keys.map(key => opening[key])];
 const low = Math.min(0, ...values), high = Math.max(1, ...values);
 const pad = Math.max(1, (high - low) * .1), min = low - pad, max = high + pad;
 const x = day => L + (day - 1) * innerW / Math.max(1, days - 1);
 const y = value => T + (max - value) / (max - min) * innerH;
 const fmt = new Intl.NumberFormat('fr-FR', {maximumFractionDigits:0});
 const futureStartDay = suiviCurveFutureStartDay(k);
 const line = (key, cls) => {
  const paths = []; let startDay = 1;
  while (startDay < days) {
   const isUpcoming = startDay >= futureStartDay; let endDay = startDay;
   while (endDay + 1 < days && (endDay + 1 >= futureStartDay) === isUpcoming) endDay++;
   const commands = [`M${x(startDay).toFixed(1)},${y(points[startDay - 1][key]).toFixed(1)}`];
   for (let day = startDay + 1; day <= endDay + 1; day++) commands.push(`L${x(day).toFixed(1)},${y(points[day - 1][key]).toFixed(1)}`);
   paths.push(`<path class="suivi-curve-line ${cls}${isUpcoming?' upcoming':''}" d="${commands.join(' ')}"/>`);
   startDay = endDay + 1;
  }
  // A one-day month has no segment, but retain a visible balance marker as a path.
  if (days === 1) paths.push(`<path class="suivi-curve-line ${cls}${futureStartDay <= 1?' upcoming':''}" d="M${x(1).toFixed(1)},${y(points[0][key]).toFixed(1)}"/>`);
  return paths.join('');
 };
 const ticks = [min, (min + max) / 2, max];
 const xTicks = [1, Math.ceil(days / 4), Math.ceil(days / 2), Math.ceil(days * 3 / 4), days].filter((day, index, all) => all.indexOf(day) === index);
 const defaultPoint = points[suiviCurveDefaultDay(k, days) - 1];
 const money = new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
 const legend = keys.map(key => `<span class="suivi-curve-series ${classes[key]}"><i class="${classes[key]}"></i>${labels[key]}</span>`).join('');
 const summary = point => keys.map(key => `<span class="suivi-curve-value ${classes[key]}"><b>${labels[key]}</b><strong>${esc(money.format(point[key]))}</strong></span>`).join('');
 root.innerHTML = `<div class="suivi-curve-chart-wrap"><svg class="suivi-curve-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Simulation du solde des comptes du 1er au ${days} ${esc(monthName(k))}"><g>${ticks.map(value => `<line class="suivi-curve-grid" x1="${L}" x2="${W-R}" y1="${y(value)}" y2="${y(value)}"/><text class="suivi-curve-axis" x="${L-8}" y="${y(value)+4}" text-anchor="end">${esc(fmt.format(value))} €</text>`).join('')}<line class="suivi-curve-zero" x1="${L}" x2="${W-R}" y1="${y(0)}" y2="${y(0)}"/>${xTicks.map(day => `<text class="suivi-curve-axis" x="${x(day)}" y="${H-12}" text-anchor="middle">${day}</text>`).join('')}${keys.map(key => line(key,classes[key])).join('')}</g><line class="suivi-curve-crosshair" x1="${L}" x2="${L}" y1="${T}" y2="${H-B}" hidden/>${keys.map(key => `<circle class="suivi-curve-marker ${classes[key]}" data-curve-marker="${key}" r="4" hidden/>`).join('')}<rect class="suivi-curve-hitarea" x="${L}" y="${T}" width="${innerW}" height="${innerH}"/></svg></div><div class="suivi-curve-legend">${legend}</div><div class="suivi-curve-values" aria-live="polite">${summary(defaultPoint)}</div><p class="suivi-curve-note" role="status" aria-live="polite">${esc(suiviCurveNoteText(defaultPoint, k, filter))}</p>`;
 const svg = root.querySelector('.suivi-curve-chart');
 const crosshair = svg.querySelector('.suivi-curve-crosshair'), note = root.querySelector('.suivi-curve-note');
 const valuesRoot = root.querySelector('.suivi-curve-values');
 const defaultNote = suiviCurveNoteText(defaultPoint, k, filter);
 const markers = keys.map(key => svg.querySelector(`[data-curve-marker="${key}"]`));
 const hide = () => { crosshair.setAttribute('hidden',''); markers.forEach(marker => marker.setAttribute('hidden','')); note.textContent = defaultNote; valuesRoot.innerHTML = summary(defaultPoint); };
 const show = event => {
  const matrix = svg.getScreenCTM(); let svgX;
  if (matrix && svg.createSVGPoint) { const p = svg.createSVGPoint(); p.x = event.clientX; p.y = event.clientY; svgX = p.matrixTransform(matrix.inverse()).x; }
  else { const rect = svg.getBoundingClientRect(); svgX = (event.clientX - rect.left) / rect.width * W; }
  const selected = suiviCurveNearestPoint(model, svgX, L, innerW); if (!selected) return;
  const point = selected.point, px = x(point.day);
  crosshair.setAttribute('x1',px); crosshair.setAttribute('x2',px); crosshair.removeAttribute('hidden');
  markers.forEach((marker,index) => { marker.setAttribute('cx',px); marker.setAttribute('cy',y(point[keys[index]])); marker.removeAttribute('hidden'); });
  note.textContent = suiviCurveNoteText(point, k, filter); valuesRoot.innerHTML = summary(point);
 };
 svg.addEventListener('pointermove',show); svg.addEventListener('pointerleave',hide); svg.addEventListener('pointercancel',hide); svg.addEventListener('touchend',hide,{passive:true}); svg.addEventListener('touchcancel',hide,{passive:true});
}

function suiviCurveOpeningBalances(k) {
 const key = `budgetSuiviCurveOpening:${k}`;
 try {
  const saved = JSON.parse(localStorage.getItem(key) || 'null');
  if (saved && Number.isFinite(Number(saved.J)) && Number.isFinite(Number(saved.C))) return {J:Number(saved.J), C:Number(saved.C)};
 } catch (_) {}
 const opening = typeof data !== 'undefined' && data?.openingBalances || {};
 return {J:Number(opening.J) || 0, C:Number(opening.C) || 0};
}

function mountSuiviMonthlyCurve() {
 const view = document.getElementById('view'), layout = view?.querySelector('.suivi-card');
 if (!layout || view.querySelector('[data-suivi-monthly-curve]')) return;
 const card = document.createElement('article'); card.className = 'card suivi-monthly-curve';
 card.innerHTML = '<div class="suivi-card-title"><div><div class="label">Simulation de solde · mois sélectionné</div><h2>Solde bancaire, jour par jour</h2></div><span class="suivi-curve-period">Du 1er au dernier jour</span></div><div class="suivi-curve-openings"><label>Solde initial Julien (€)<input type="number" step="0.01" inputmode="decimal" data-suivi-opening="J" aria-label="Solde de départ Julien"></label><label>Solde initial Carla (€)<input type="number" step="0.01" inputmode="decimal" data-suivi-opening="C" aria-label="Solde de départ Carla"></label><span>Total initial <strong data-suivi-opening-total></strong></span></div><div data-suivi-monthly-curve aria-live="polite"><div class="suivi-curve-empty">Chargement de la courbe…</div></div>';
 layout.insertAdjacentElement('afterend', card);
 try {
  // These are the exact row builders used by “Revenus · mois” and “Total · détail”.
  const incomeRows = ['J','C'].flatMap(person => suiviIncomeLines(person).map(row => ({person, amount:row.amount, date:row.date, received:row.received})));
  const groups = SUIVI_BUDGET_GROUPS;
  const expenseRows = ['J','C'].flatMap(person => suiviDetailRows(groups, person).map(row => ({person, amount:row.amount, date:row.date, paid:row.paid})));
  const opening = suiviCurveOpeningBalances(monthKey);
  const inputs = card.querySelectorAll('[data-suivi-opening]');
  inputs.forEach(input => { input.value = opening[input.dataset.suiviOpening]; input.addEventListener('input', () => {
   const values = {};
   card.querySelectorAll('[data-suivi-opening]').forEach(field => { values[field.dataset.suiviOpening] = Number(field.value) || 0; });
   try { localStorage.setItem(`budgetSuiviCurveOpening:${monthKey}`, JSON.stringify(values)); } catch (_) {}
   card.querySelector('[data-suivi-opening-total]').textContent = eur(values.J + values.C);
   const nextIncomeRows = ['J','C'].flatMap(person => suiviIncomeLines(person).map(row => ({person, amount:row.amount, date:row.date, received:row.received})));
   const nextExpenseRows = ['J','C'].flatMap(person => suiviDetailRows(SUIVI_BUDGET_GROUPS, person).map(row => ({person, amount:row.amount, date:row.date, paid:row.paid})));
   suiviDailyCurveMarkup(buildSuiviDailyCurve(monthKey, nextIncomeRows, nextExpenseRows, values), monthKey);
  }); });
  card.querySelector('[data-suivi-opening-total]').textContent = eur(opening.J + opening.C);
  suiviDailyCurveMarkup(buildSuiviDailyCurve(monthKey, incomeRows, expenseRows, opening), monthKey);
 } catch (error) {
  console.error('Courbe journalière du Suivi :', error);
  const root = card.querySelector('[data-suivi-monthly-curve]');
  if (root) root.innerHTML = '<div class="suivi-curve-empty">Impossible de calculer les flux du mois.</div>';
 }
}

if (typeof module !== 'undefined' && module.exports) module.exports = {buildSuiviDailyCurve, suiviDailyCurveDay, suiviCurveNearestPoint, suiviCurveFutureStartDay, suiviCurveDefaultDay, suiviCurveSeriesKeys, suiviCurveNoteText, suiviCurveOpeningBalances};
if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
 const view = document.getElementById('view');
 if (view) {
  const suiviMonthlyCurveObserver = new MutationObserver(mountSuiviMonthlyCurve);
  suiviMonthlyCurveObserver.observe(view, {childList:true, subtree:true});
  mountSuiviMonthlyCurve();
 }
}
