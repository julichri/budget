'use strict';


// Reconstitue le solde à aujourd’hui depuis le dernier ancrage réel. Les flux
// du jour de l’ancrage sont exclus (le solde saisi est déjà constaté en fin de
// journée, convention identique à rebaseBalanceSeries) ; seules les opérations
// marquées reçues/payées, datées après l’ancrage et au plus tard aujourd’hui comptent.
function suiviOpeningBalanceFromAnchor(person, anchor, today, incomeRows = [], expenseRows = []) {
 if (!anchor || !/^\d{4}-\d{2}-\d{2}$/.test(anchor.date || '') || !Number.isFinite(Number(anchor.value))) return null;
 let cents = Math.round(Number(anchor.value) * 100);
 const within = date => /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) && date > anchor.date && date <= today;
 for (const row of incomeRows || []) if (row.person === person && row.received === true && within(row.date)) cents += Math.round((Number(row.amount) || 0) * 100);
 for (const row of expenseRows || []) if (row.person === person && row.paid === true && within(row.date)) cents -= Math.round((Number(row.amount) || 0) * 100);
 return cents / 100;
}

function suiviCurveEnteredBalanceDays(realBalances, month) {
 const grouped = new Map();
 for (const [date, balances] of Object.entries(realBalances || {})) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.slice(0, 7) !== month) continue;
  const [year, monthNumber, day] = date.split('-').map(Number);
  const parsed = new Date(year, monthNumber - 1, day);
  if (parsed.getFullYear() !== year || parsed.getMonth() !== monthNumber - 1 || parsed.getDate() !== day) continue;
  const people = ['J', 'C'].filter(person => {
   const value = balances?.[person];
   return value !== null && value !== undefined && String(value).trim() !== '' && Number.isFinite(Number(value));
  });
  if (people.length) grouped.set(day, {date, day, people});
 }
 return [...grouped.values()].sort((a, b) => a.day - b.day);
}

function suiviDailyCurveDay(value, month, fallbackDay) {
 const validDate = /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && String(value).slice(0, 7) === month;
 const candidate = validDate ? Number(String(value).slice(8, 10)) : Number(fallbackDay);
 const [year, monthNumber] = month.split('-').map(Number);
 const days = new Date(year, monthNumber, 0).getDate();
 return Number.isInteger(candidate) && candidate >= 1 ? Math.min(candidate, days) : 1;
}

// Unpaid forecast entries with no date, or scheduled for today/past, roll to tomorrow.
function suiviCurveForecastDate(date, fallbackDay, month, paid, now = new Date()) {
 const valid = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
 const today = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
 let candidate = valid(date) && String(date).slice(0,7) === month ? String(date) : '';
 if (!candidate && Number.isInteger(Number(fallbackDay)) && Number(fallbackDay) > 0) {
  const [year, monthNumber] = month.split('-').map(Number), days = new Date(year, monthNumber, 0).getDate();
  candidate = `${month}-${String(Math.min(days, Number(fallbackDay))).padStart(2,'0')}`;
 }
 if (paid || today.slice(0,7) !== month || (candidate && candidate > today)) return candidate || (valid(date) ? String(date) : '');
 const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
 return `${tomorrow.getFullYear()}-${String(tomorrow.getMonth()+1).padStart(2,'0')}-${String(tomorrow.getDate()).padStart(2,'0')}`;
}

// Rows are the same calculated rows shown by the Suivi income and expense-detail modals.
function buildSuiviDailyCurve(k, incomeRows, expenseRows, openingBalances = {J:0, C:0}, now = new Date()) {
 const [year, monthNumber] = k.split('-').map(Number);
 const days = new Date(year, monthNumber, 0).getDate();
 const daily = {julien:Array(days + 1).fill(0), carla:Array(days + 1).fill(0)};
 const upcoming = {julien:Array(days + 1).fill(false), carla:Array(days + 1).fill(false), total:Array(days + 1).fill(false)};
 const events = [];
 const add = (row, person, amount, paid, name) => {
  const key = person === 'C' || person === 'Carla' ? 'carla' : 'julien';
  const forecastDate = suiviCurveForecastDate(row.date, row.fallbackDay, k, paid, now);
  const day = suiviDailyCurveDay(forecastDate, k, row.fallbackDay);
  const cents = Math.round((Number(amount) || 0) * 100);
  daily[key][day] += cents;
  if (!paid && cents) { upcoming[key][day] = true; upcoming.total[day] = true; }
  const normalizedPerson = key === 'carla' ? 'C' : 'J';
  const fallbackDate = `${k}-${String(day).padStart(2,'0')}`;
  events.push({date:/^\d{4}-\d{2}-\d{2}$/.test(forecastDate || '') ? forecastDate : fallbackDate,
   plotDay:day, person:normalizedPerson, name:String(name || 'Opération'), amount:cents / 100,
   paid:!!paid, status:paid?'Payé':'Prévu', order:events.length});
 };
 for (const row of incomeRows || []) {
  const person = row.person;
  add(row, person, Math.max(0, Number(row.amount) || 0), row.received === true, row.name || row.income?.name || 'Revenu');
 }
 for (const row of expenseRows || []) {
  const person = row.person;
  add(row, person, -Math.max(0, Number(row.amount) || 0), row.paid === true, row.name || 'Dépense');
 }
 const points = [];
 const todayKey = typeof dateInputToday === 'function' ? dateInputToday() : `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
 const isCurrentMonth = year === now.getFullYear() && monthNumber === now.getMonth() + 1;
 const todayDay = isCurrentMonth ? Math.max(1, Math.min(days, now.getDate())) : 0;
 const opening = {julien:(Number(openingBalances.J)||0),carla:(Number(openingBalances.C)||0),total:(Number(openingBalances.J)||0)+(Number(openingBalances.C)||0)};
 const series = {};
 for (const person of ['J','C']) {
  const key=person==='J'?'julien':'carla';
  const saved=typeof data!=='undefined'?Object.keys(data.realBalances||{}).filter(date=>date.startsWith(`${k}-`)&&date<=todayKey&&data.realBalances[date]?.[person]!==null&&data.realBalances[date]?.[person]!==undefined&&Number.isFinite(Number(data.realBalances[date][person]))).sort().map(date=>({day:Number(date.slice(8,10)),value:Math.round(Number(data.realBalances[date][person])*100),date})):[];
  const anchors=saved.length?saved:(isCurrentMonth?[{day:todayDay,value:Math.round((Number(openingBalances[person])||0)*100),date:todayKey}]:[]);
  const balances=Array(days+1).fill(null);
  if(!anchors.length){let running=Math.round((Number(openingBalances[person])||0)*100);for(let day=1;day<=days;day++){running+=Math.round(daily[key][day]);balances[day]=running/100}}
  else{
   const first=anchors[0];let running=first.value;
   for(let day=first.day;day>=1;day--){balances[day]=running/100;if(day>1)running-=Math.round(daily[key][day])}
   let previous=anchors[0];running=previous.value;
   for(const anchor of anchors.slice(1)){for(let day=previous.day+1;day<anchor.day;day++){running+=Math.round(daily[key][day]);balances[day]=running/100}balances[anchor.day]=anchor.value/100;running=anchor.value;previous=anchor}
   for(let day=previous.day+1;day<=days;day++){running+=Math.round(daily[key][day]);balances[day]=running/100}
  }
  series[key]=balances;
 }
 for(let day=1;day<=days;day++){const julien=series.julien[day],carla=series.carla[day];points.push({day,julien,carla,total:julien===null||carla===null?null:Math.round((julien+carla)*100)/100})}
 const anchorDay=isCurrentMonth?todayDay:0;
 return {days, points, daily, upcoming, opening, anchorDay, events, enteredBalanceDays: suiviCurveEnteredBalanceDays(typeof data !== 'undefined' ? data.realBalances : {}, k)};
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

function suiviCurveOperations(model, filter = 'Tout') {
 const person = filter === 'J' ? 'J' : filter === 'C' ? 'C' : null;
 return [...(model?.events || [])].filter(event => !person || event.person === person)
  .sort((a,b) => String(a.date).localeCompare(String(b.date)) || a.order - b.order);
}

function suiviCurveOperationStatusClass(event) {
 return event?.paid ? 'is-paid' : 'is-future';
}

function suiviCurveOperationMatchesDate(event, date) {
 return String(event?.date || '') === String(date || '');
}

const SUIVI_CURVE_LIST_MODE_KEY = 'budgetSuiviCurveListMode';
function suiviCurveListMode() {
 try { return localStorage.getItem(SUIVI_CURVE_LIST_MODE_KEY) === 'date' ? 'date' : 'all'; }
 catch (_) { return 'all'; }
}
function suiviCurveSetListMode(mode) {
 const value = mode === 'date' ? 'date' : 'all';
 try { localStorage.setItem(SUIVI_CURVE_LIST_MODE_KEY, value); } catch (_) {}
 return value;
}
function suiviCurveVisibleOperations(model, filter, date, mode = 'all') {
 const operations = suiviCurveOperations(model, filter);
 return mode === 'date' ? operations.filter(event => suiviCurveOperationMatchesDate(event, date)) : operations;
}

function suiviCurveFormatOperationAmount(amount) {
 const money = new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
 const value = Number(amount) || 0;
 return `${value >= 0 ? '+' : '−'}${money.format(Math.abs(value))}`;
}

function suiviCurveOperationsMarkup(model, filter = 'Tout', date, month, mode = 'date') {
 const operations = suiviCurveVisibleOperations(model, filter, date, mode);
 if (!operations.length) return '<div class="suivi-curve-operations-empty">Aucune opération à cette date</div>';
 return `<div class="suivi-curve-operations" aria-label="Opérations ${mode === 'date' ? 'à cette date' : 'du mois'}">${operations.map(event => {
  const selected = suiviCurveOperationMatchesDate(event, date);
  return `<div class="suivi-curve-operation ${suiviCurveOperationStatusClass(event)}${selected?' is-selected':''}" data-operation-date="${esc(event.date)}"><time datetime="${esc(event.date)}">${esc(event.date.slice(8,10)+'/'+event.date.slice(5,7)+'/'+event.date.slice(0,4))}</time><span class="suivi-curve-operation-name">${esc(event.name)}</span><span class="suivi-curve-operation-person">${event.person==='C'?'Carla':'Julien'}</span><strong class="suivi-curve-operation-amount ${event.amount>=0?'is-positive':'is-negative'}">${esc(suiviCurveFormatOperationAmount(event.amount))}</strong><span class="suivi-curve-operation-status">${esc(event.status)}</span></div>`;
 }).join('')}</div>`;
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
 const defaultDate = `${k}-${String(defaultPoint.day).padStart(2,'0')}`;
 const money = new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
 const legend = keys.map(key => `<span class="suivi-curve-series ${classes[key]}"><i class="${classes[key]}"></i>${labels[key]}</span>`).join('');
 const enteredBalanceLines = (model.enteredBalanceDays || []).flatMap(entry => entry.people.map(person => { const offset = entry.people.length > 1 ? (person === 'J' ? -1.25 : 1.25) : 0; const dateLabel = `${entry.date.slice(8,10)}/${entry.date.slice(5,7)}/${entry.date.slice(0,4)}`; return `<line class="suivi-curve-entered-balance ${person === 'J' ? 'julien' : 'carla'}" x1="${(x(entry.day)+offset).toFixed(2)}" x2="${(x(entry.day)+offset).toFixed(2)}" y1="${T}" y2="${H-B}"><title>Solde saisi · ${person === 'J' ? 'Julien' : 'Carla'} · ${dateLabel}</title></line>`; })).join('');
 const enteredBalanceLegend = '<span class="suivi-curve-series entered-balance-legend" title="Repère bleu : Julien · rose : Carla"><i class="entered-balance"></i>Solde saisi</span>';
 const summary = point => keys.map(key => `<span class="suivi-curve-value ${classes[key]}"><b>${labels[key]}</b><strong>${esc(money.format(point[key]))}</strong></span>`).join('');
 root.innerHTML = `<div class="suivi-curve-chart-wrap"><svg class="suivi-curve-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Simulation du solde des comptes du 1er au ${days} ${esc(monthName(k))}"><g>${ticks.map(value => `<line class="suivi-curve-grid" x1="${L}" x2="${W-R}" y1="${y(value)}" y2="${y(value)}"/><text class="suivi-curve-axis" x="${L-8}" y="${y(value)+4}" text-anchor="end">${esc(fmt.format(value))} €</text>`).join('')}<line class="suivi-curve-zero" x1="${L}" x2="${W-R}" y1="${y(0)}" y2="${y(0)}"/>${xTicks.map(day => `<text class="suivi-curve-axis" x="${x(day)}" y="${H-12}" text-anchor="middle">${day}</text>`).join('')}${keys.map(key => line(key,classes[key])).join('')}${enteredBalanceLines}</g><line class="suivi-curve-crosshair" x1="${L}" x2="${L}" y1="${T}" y2="${H-B}" hidden/>${keys.map(key => `<circle class="suivi-curve-marker ${classes[key]}" data-curve-marker="${key}" r="4" hidden/>`).join('')}<rect class="suivi-curve-hitarea" x="${L}" y="${T}" width="${innerW}" height="${innerH}"/></svg></div><div class="suivi-curve-legend">${legend}${enteredBalanceLegend}</div><div class="suivi-curve-values" aria-live="polite">${summary(defaultPoint)}</div><p class="suivi-curve-note" role="status" aria-live="polite">${esc(suiviCurveNoteText(defaultPoint, k, filter))}</p><button type="button" class="suivi-curve-open-list" data-suivi-curve-open-list>Voir les opérations</button><div class="suivi-curve-modal" data-suivi-curve-modal hidden><div class="suivi-curve-modal-backdrop" data-suivi-curve-close></div><section class="suivi-curve-dialog" role="dialog" aria-modal="true" aria-labelledby="suivi-curve-dialog-title"><header class="suivi-curve-dialog-header"><div><span class="suivi-curve-dialog-kicker">Mouvements du budget</span><h3 id="suivi-curve-dialog-title" data-suivi-curve-dialog-title>Opérations</h3></div><button type="button" class="suivi-curve-dialog-close" data-suivi-curve-close aria-label="Fermer">×</button></header><div class="suivi-curve-list-toolbar"><span class="suivi-curve-list-heading">Afficher</span><button type="button" class="suivi-curve-mode-toggle" data-suivi-curve-mode-toggle aria-pressed="false"><span class="suivi-curve-mode-label">Cette date</span><span class="suivi-curve-switch" aria-hidden="true"><i></i></span><span class="suivi-curve-mode-label">Tout le mois</span></button></div><div class="suivi-curve-modal-content" data-suivi-curve-modal-content></div></section></div>`;
 const svg = root.querySelector('.suivi-curve-chart');
 const crosshair = svg.querySelector('.suivi-curve-crosshair'), note = root.querySelector('.suivi-curve-note');
 const valuesRoot = root.querySelector('.suivi-curve-values');
 const defaultNote = suiviCurveNoteText(defaultPoint, k, filter);
 const markers = keys.map(key => svg.querySelector(`[data-curve-marker="${key}"]`));
 let activeDate = defaultDate;
 const modal = root.querySelector('[data-suivi-curve-modal]');
 const openButton = root.querySelector('[data-suivi-curve-open-list]');
 const closeModal = () => {
  if (modal.hidden) return;
  modal.hidden = true;
  document.body.style.overflow = modal.dataset.previousOverflow || '';
  openButton.focus();
 };
 const renderModal = (dateSnapshot, filterSnapshot) => {
  const mode = suiviCurveListMode();
  const dateLabel = `${dateSnapshot.slice(8,10)}/${dateSnapshot.slice(5,7)}/${dateSnapshot.slice(0,4)}`;
  root.querySelector('[data-suivi-curve-dialog-title]').textContent = mode === 'date' ? `Opérations · ${dateLabel}` : `Opérations · ${monthName(k)}`;
  const toggle = root.querySelector('[data-suivi-curve-mode-toggle]');
  toggle.classList.toggle('is-active', mode === 'all');
  toggle.setAttribute('aria-pressed', String(mode === 'all'));
  toggle.setAttribute('aria-label', mode === 'date' ? 'Cette date sélectionnée. Afficher tout le mois' : 'Tout le mois sélectionné. Afficher cette date');
  root.querySelectorAll('.suivi-curve-mode-label')[0].classList.toggle('is-current', mode === 'date');
  root.querySelectorAll('.suivi-curve-mode-label')[1].classList.toggle('is-current', mode === 'all');
  root.querySelector('[data-suivi-curve-modal-content]').innerHTML = suiviCurveOperationsMarkup(model, filterSnapshot, dateSnapshot, k, mode);
 };
 openButton.addEventListener('click', () => {
  // Freeze the hovered date and current person filter for this modal session.
  modal.dataset.openDate = activeDate;
  modal.dataset.openFilter = typeof suiviPersonFilter === 'undefined' ? 'Tout' : suiviPersonFilter;
  renderModal(modal.dataset.openDate, modal.dataset.openFilter);
  modal.dataset.previousOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  modal.hidden = false;
  root.querySelector('.suivi-curve-dialog-close').focus();
 });
 root.addEventListener('click', event => {
  if (event.target.closest('[data-suivi-curve-close]')) closeModal();
  if (event.target.closest('[data-suivi-curve-mode-toggle]') && !modal.hidden) {
   suiviCurveSetListMode(suiviCurveListMode() === 'date' ? 'all' : 'date');
   // Keep the date/filter captured when the modal opened; pointer movement cannot change it.
   renderModal(modal.dataset.openDate, modal.dataset.openFilter);
  }
 });
 if (root._suiviCurveKeydown) document.removeEventListener('keydown', root._suiviCurveKeydown);
 root._suiviCurveKeydown = event => { if (event.key === 'Escape' && !modal.hidden) closeModal(); };
 document.addEventListener('keydown', root._suiviCurveKeydown);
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
  activeDate = `${k}-${String(point.day).padStart(2,'0')}`;
 };
 svg.addEventListener('pointermove',show); svg.addEventListener('pointerleave',hide); svg.addEventListener('pointercancel',hide); svg.addEventListener('touchend',hide,{passive:true}); svg.addEventListener('touchcancel',hide,{passive:true});
}

function suiviCurveOpeningBalances(k, incomeRows = [], expenseRows = []) {
 const key = `budgetSuiviCurveOpening:${k}`;
 const today = typeof dateInputToday === 'function' ? dateInputToday() : '';
 try {
  const saved = JSON.parse(localStorage.getItem(key) || 'null');
  const hasSaved = saved && Number.isFinite(Number(saved.J)) && Number.isFinite(Number(saved.C));
  if (today && typeof latestRealBalanceOnOrBefore === 'function') {
   const julien = latestRealBalanceOnOrBefore('J', today), carla = latestRealBalanceOnOrBefore('C', today);
   if (julien || carla) return {J:julien ? (suiviOpeningBalanceFromAnchor('J',julien,today,incomeRows,expenseRows) ?? julien.value) : hasSaved ? Number(saved.J) : 0, C:carla ? (suiviOpeningBalanceFromAnchor('C',carla,today,incomeRows,expenseRows) ?? carla.value) : hasSaved ? Number(saved.C) : 0};
  }
  if (hasSaved) return {J:Number(saved.J), C:Number(saved.C)};
 } catch (_) {}
 if (today && today.slice(0,7) === k && typeof accountEvolutionBalancesAtToday === 'function') {
  const actual = accountEvolutionBalancesAtToday();
  return {J:actual.J === null ? 0 : Number(actual.J) || 0, C:actual.C === null ? 0 : Number(actual.C) || 0};
 }
 const opening = typeof data !== 'undefined' && data?.openingBalances || {};
 return {J:Number(opening.J) || 0, C:Number(opening.C) || 0};
}

function mountSuiviMonthlyCurve() {
 const view = document.getElementById('view'), layout = view?.querySelector('.suivi-card');
 if (!layout || view.querySelector('[data-suivi-monthly-curve]')) return;
 const card = document.createElement('article'); card.className = 'card suivi-monthly-curve';
 card.innerHTML = '<div class="suivi-card-title"><div><div class="label">Simulation de solde · mois sélectionné</div><h2>Solde bancaire, jour par jour</h2></div><span class="suivi-curve-period">Du 1er au dernier jour</span></div><div class="suivi-curve-openings"><label>Solde aujourd’hui Julien (€)<div class="suivi-opening-control"><input type="text" step="0.01" inputmode="decimal" data-suivi-opening="J" data-account-balance="J" aria-label="Solde aujourd’hui Julien"><button type="button" class="btn secondary balance-sign-toggle" data-balance-sign="J" aria-label="Changer le signe du solde de Julien">+/−</button></div></label><label>Solde aujourd’hui Carla (€)<div class="suivi-opening-control"><input type="text" step="0.01" inputmode="decimal" data-suivi-opening="C" data-account-balance="C" aria-label="Solde aujourd’hui Carla"><button type="button" class="btn secondary balance-sign-toggle" data-balance-sign="C" aria-label="Changer le signe du solde de Carla">+/−</button></div></label><span>Total aujourd’hui <strong data-suivi-opening-total></strong></span></div><div data-suivi-monthly-curve aria-live="polite"><div class="suivi-curve-empty">Chargement de la courbe…</div></div><section class="suivi-balance-history" aria-labelledby="suiviBalanceHistoryTitle"><div class="suivi-balance-history-head"><div><div class="label">Repères réels enregistrés</div><h3 id="suiviBalanceHistoryTitle">Historique des soldes saisis</h3></div></div><div data-real-balance-history></div></section>';
 layout.insertAdjacentElement('afterend', card);
 try {
  // These are the exact row builders used by “Revenus · mois” and “Total · détail”.
  const incomeRows = ['J','C'].flatMap(person => suiviIncomeLines(person).map(row => ({person, amount:row.amount, date:row.date, fallbackDay:Number(String(row.date||'').slice(8,10))||undefined, name:row.income?.name, income:row.income, received:row.received})));
  const groups = SUIVI_BUDGET_GROUPS;
  const expenseRows = ['J','C'].flatMap(person => suiviDetailRows(groups, person).map(row => ({person, amount:row.amount, date:row.date, fallbackDay:Number(String(row.date||'').slice(8,10))||undefined, name:row.name, paid:row.paid})));
  const opening = suiviCurveOpeningBalances(monthKey, incomeRows, expenseRows);
  const historyRoot = card.querySelector('[data-real-balance-history]');
  const historyMarkup = () => {
   const entries = typeof realBalanceHistory === 'function' ? realBalanceHistory() : [];
   if (!entries.length) return '<div class="suivi-balance-history-empty">Aucun solde réel saisi.</div>';
   const groups = new Map();
   for (const entry of entries) { if (!groups.has(entry.date)) groups.set(entry.date, []); groups.get(entry.date).push(entry); }
   return `<div class="suivi-balance-history-list">${[...groups.entries()].sort(([a],[b])=>b.localeCompare(a)).map(([date,dayEntries]) => `<section class="suivi-balance-history-day"><h4 class="suivi-balance-history-date"><time datetime="${esc(date)}">${esc(date.slice(8,10))}/${esc(date.slice(5,7))}/${esc(date.slice(0,4))}</time></h4><div class="suivi-balance-history-day-rows">${dayEntries.map(entry => { const personName = entry.person === 'J' ? 'Julien' : 'Carla', cls = entry.person === 'J' ? 'julien' : 'carla'; return `<article class="suivi-balance-history-row ${cls}" data-real-balance-row data-date="${esc(entry.date)}" data-person="${entry.person}"><div class="suivi-balance-history-person"><i aria-hidden="true"></i>${personName}</div><strong>${eur(entry.value)}</strong><button type="button" class="suivi-balance-history-pencil" data-edit-real-balance aria-label="Modifier le solde de ${personName} du ${esc(entry.date)}" title="Modifier">✎</button><div class="suivi-balance-history-edit" hidden><label>Date<input type="date" data-real-balance-date value="${esc(entry.date)}"></label><label>Montant (€)<input type="text" inputmode="decimal" data-real-balance-amount value="${esc(entry.value)}" aria-label="Montant ${personName} ${esc(entry.date)}"></label><button type="button" class="btn secondary" data-save-real-balance>Valider</button><button type="button" class="btn secondary" data-cancel-real-balance>Annuler</button><button type="button" class="danger" data-delete-real-balance>Supprimer</button></div></article>`; }).join('')}</div></section>`).join('')}</div>`;
  };
  const renderHistory = () => { if (historyRoot) historyRoot.innerHTML = historyMarkup(); };
  const refreshCurve = () => { const values={}; card.querySelectorAll('[data-suivi-opening]').forEach(field=>{const n=typeof parseSignedBalance==='function'?parseSignedBalance(field.value):Number(field.value);values[field.dataset.suiviOpening]=n===null||!Number.isFinite(n)?0:n}); const nextIncomeRows=['J','C'].flatMap(person=>suiviIncomeLines(person).map(row=>({person,amount:row.amount,date:row.date,fallbackDay:Number(String(row.date||'').slice(8,10))||undefined,name:row.income?.name,income:row.income,received:row.received}))); const nextExpenseRows=['J','C'].flatMap(person=>suiviDetailRows(SUIVI_BUDGET_GROUPS,person).map(row=>({person,amount:row.amount,date:row.date,fallbackDay:Number(String(row.date||'').slice(8,10))||undefined,name:row.name,paid:row.paid}))); card.querySelector('[data-suivi-opening-total]').textContent=eur(values.J+values.C); suiviDailyCurveMarkup(buildSuiviDailyCurve(monthKey,nextIncomeRows,nextExpenseRows,values),monthKey); };
  const syncCurveToSavedBalances = () => { const today = typeof dateInputToday === 'function' ? dateInputToday() : '', stored = typeof latestRealBalanceOnOrBefore === 'function' ? {J:latestRealBalanceOnOrBefore('J', today), C:latestRealBalanceOnOrBefore('C', today)} : {}, currentIncomeRows=['J','C'].flatMap(person=>suiviIncomeLines(person).map(row=>({person,amount:row.amount,date:row.date,received:row.received}))), currentExpenseRows=['J','C'].flatMap(person=>suiviDetailRows(SUIVI_BUDGET_GROUPS,person).map(row=>({person,amount:row.amount,date:row.date,paid:row.paid}))); for (const person of ['J','C']) { const field = card.querySelector(`[data-suivi-opening="${person}"]`); if (field) field.value = String(stored[person] ? (suiviOpeningBalanceFromAnchor(person,stored[person],today,currentIncomeRows,currentExpenseRows) ?? stored[person].value) : Number(data.openingBalances?.[person]) || 0); } };
  renderHistory();
  const inputs = card.querySelectorAll('[data-suivi-opening]');
  inputs.forEach(input => { input.value = String(opening[input.dataset.suiviOpening] ?? 0); input.addEventListener('input', () => {
   const values = {};
   card.querySelectorAll('[data-suivi-opening]').forEach(field => { const parsed = typeof parseSignedBalance === 'function' ? parseSignedBalance(field.value) : Number(field.value); values[field.dataset.suiviOpening] = parsed === null || !Number.isFinite(parsed) ? 0 : parsed; });
   const entered = typeof parseSignedBalance === 'function' ? parseSignedBalance(input.value) : Number(input.value);
   const parsedValues = {}; card.querySelectorAll('[data-suivi-opening]').forEach(field=>{const n=typeof parseSignedBalance==='function'?parseSignedBalance(field.value):Number(field.value);parsedValues[field.dataset.suiviOpening]=n===null||!Number.isFinite(n)?0:n});
   const today = typeof dateInputToday === 'function' ? dateInputToday() : '';
   if (entered !== null && Number.isFinite(entered) && today && today.slice(0,7) === monthKey && typeof saveRealBalanceAnchor === 'function') { saveRealBalanceAnchor(today, input.dataset.suiviOpening, entered); if (typeof save === 'function') save(); renderHistory(); }
   card.querySelector('[data-suivi-opening-total]').textContent = eur(values.J + values.C);
   const nextIncomeRows = ['J','C'].flatMap(person => suiviIncomeLines(person).map(row => ({person, amount:row.amount, date:row.date, fallbackDay:Number(String(row.date||'').slice(8,10))||undefined, name:row.income?.name, income:row.income, received:row.received})));
   const nextExpenseRows = ['J','C'].flatMap(person => suiviDetailRows(SUIVI_BUDGET_GROUPS, person).map(row => ({person, amount:row.amount, date:row.date, fallbackDay:Number(String(row.date||'').slice(8,10))||undefined, name:row.name, paid:row.paid})));
   suiviDailyCurveMarkup(buildSuiviDailyCurve(monthKey, nextIncomeRows, nextExpenseRows, parsedValues), monthKey);
  }); });
  card.querySelector('[data-suivi-opening-total]').textContent = eur(opening.J + opening.C);
  suiviDailyCurveMarkup(buildSuiviDailyCurve(monthKey, incomeRows, expenseRows, opening), monthKey);
  card.querySelectorAll('[data-balance-sign]').forEach(button => button.addEventListener('click', () => { const field = card.querySelector(`[data-suivi-opening="${button.dataset.balanceSign}"]`); if (!field) return; const value = field.value.trim().replace(/[−﹣－]/g, '-'); field.value = value.startsWith('-') ? value.slice(1) : `-${value}`; field.focus(); field.dispatchEvent(new Event('input', {bubbles:true})); }));
  card.addEventListener('click', event => {
   const editButton = event.target.closest('[data-edit-real-balance]');
   if (editButton) { const row=editButton.closest('[data-real-balance-row]'); if(row){const editor=row.querySelector('.suivi-balance-history-edit');if(editor)editor.hidden=false;editButton.hidden=true;row.querySelector('[data-real-balance-date]')?.focus()} return; }
   const cancelButton = event.target.closest('[data-cancel-real-balance]');
   if (cancelButton) { const row=cancelButton.closest('[data-real-balance-row]');if(row){const editor=row.querySelector('.suivi-balance-history-edit');if(editor)editor.hidden=true;const pencil=row.querySelector('[data-edit-real-balance]');if(pencil)pencil.hidden=false}return; }
   const saveButton = event.target.closest('[data-save-real-balance]');
   if (saveButton) { const row = saveButton.closest('[data-real-balance-row]'), oldDate = row?.dataset.date, person = row?.dataset.person, nextDate = row?.querySelector('[data-real-balance-date]')?.value, value = typeof parseSignedBalance === 'function' ? parseSignedBalance(row?.querySelector('[data-real-balance-amount]')?.value) : Number(row?.querySelector('[data-real-balance-amount]')?.value); if (!row || !validDateKey(nextDate) || value === null || !Number.isFinite(value)) { if (typeof toast === 'function') toast('Saisissez une date et un montant valides'); return; } if (!editRealBalanceAnchor(oldDate, person, nextDate, value)) { if (typeof toast === 'function') toast('Impossible de modifier ce solde'); return; } save(); renderHistory(); syncCurveToSavedBalances(); refreshCurve(); if(typeof toast==='function')toast('Solde modifié'); }
   const deleteButton = event.target.closest('[data-delete-real-balance]');
   if (deleteButton) { const row=deleteButton.closest('[data-real-balance-row]'); if (!row || !confirm(`Supprimer le solde ${row.dataset.person==='J'?'de Julien':'de Carla'} du ${row.dataset.date} ?`)) return; if (!deleteRealBalanceAnchor(row.dataset.date,row.dataset.person)) { if(typeof toast==='function')toast('Impossible de supprimer ce solde'); return; } save(); renderHistory(); syncCurveToSavedBalances(); refreshCurve(); if(typeof toast==='function')toast('Solde supprimé'); }
  });
 } catch (error) {
  console.error('Courbe journalière du Suivi :', error);
  const root = card.querySelector('[data-suivi-monthly-curve]');
  if (root) root.innerHTML = '<div class="suivi-curve-empty">Impossible de calculer les flux du mois.</div>';
 }
}

if (typeof module !== 'undefined' && module.exports) module.exports = {suiviOpeningBalanceFromAnchor, suiviCurveEnteredBalanceDays, buildSuiviDailyCurve, suiviCurveOperations, suiviCurveOperationStatusClass, suiviCurveOperationMatchesDate, suiviCurveVisibleOperations, suiviCurveListMode, suiviCurveSetListMode, suiviCurveForecastDate, suiviDailyCurveDay, suiviCurveNearestPoint, suiviCurveFutureStartDay, suiviCurveDefaultDay, suiviCurveSeriesKeys, suiviCurveNoteText, suiviCurveOpeningBalances, suiviCurveOperationsMarkup, suiviCurveFormatOperationAmount};
if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
 const view = document.getElementById('view');
 if (view) {
  const suiviMonthlyCurveObserver = new MutationObserver(mountSuiviMonthlyCurve);
  suiviMonthlyCurveObserver.observe(view, {childList:true, subtree:true});
  mountSuiviMonthlyCurve();
 }
}
