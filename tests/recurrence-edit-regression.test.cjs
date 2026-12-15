const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.join(__dirname, '..');
const modalSource = fs.readFileSync(path.join(root, 'js/views/modals.js'), 'utf8');
const recurrenceBlock = modalSource.slice(modalSource.indexOf('function legacyRecurrence'), modalSource.indexOf('function expenseIndicativeDay'));
const renderSource = fs.readFileSync(path.join(root, 'js/views/render.js'), 'utf8');
const displayBlock = renderSource.slice(renderSource.indexOf('function recurrenceDisplay'), renderSource.indexOf('function ', renderSource.indexOf('function recurrenceDisplay') + 15));
const actionSource = fs.readFileSync(path.join(root, 'js/core/data-actions.js'), 'utf8');
const occursBlock = actionSource.slice(actionSource.indexOf('function recurrenceOccurs'), actionSource.indexOf('function makeRepository'));
const context = vm.createContext({ esc: value => String(value), toast() {}, confirm: () => true, document: { createElement() { throw new Error('DOM stub installed below'); } } });
vm.runInContext(`${recurrenceBlock}\n${occursBlock}\n${displayBlock}`, context);

// Legacy recurring items commonly carry activeMonths: [] alongside the old frequency fields.
const legacy = { id: 'salary', recurrence: 2, recurrenceStart: '2026-10', recurrenceEnd: '2027-06', activeMonths: [] };
const markup = context.recurrenceEditorMarkup('income', legacy);
assert.match(markup, /Tous les 2 mois · depuis 2026-10 · jusqu’à 2027-06/);
assert.match(markup, /name="recurrence" value="2"/);
assert.match(markup, /name="recurrenceStart" value="2026-10"/);
assert.match(markup, /name="recurrencePreserve" value="true"/);
assert.deepEqual(Array.from(context.recurrenceMonthsForForm(legacy)), [2, 4, 6, 8, 10, 12]);
assert.match(context.recurrenceDisplay(legacy), /févr\., avr\., juin, août, oct\., déc\. jusqu’au 2027-06/);

// The editor receives the same selected months as the visible legacy cadence; saving untouched preserves legacy data.
const legacyMonths = Array.from(context.recurrenceMonthsForForm(legacy));
assert.equal(legacyMonths.includes(10), true);
// Exercise the actual modal construction, prechecked months, end-date input, and Apply wiring with a tiny DOM stub.
const modalControls = {}; const overlayListeners = {};
function control(selector){return modalControls[selector]||(modalControls[selector]={value:'',onclick:null,listeners:{},addEventListener(name,fn){this.listeners[name]=fn}})}
const overlay = {
  innerHTML: '', style: {}, className: '', onclick: null, remove() {},
  querySelectorAll(selector) {
    if (selector !== '[data-month]') return [];
    return [...this.innerHTML.matchAll(/<input type="checkbox" data-month="(\d+)"( checked)?/g)].map(match => ({
      dataset: { month: match[1] }, checked: !!match[2], listeners: {},
      addEventListener(name, fn) { this.listeners[name] = fn; },
    }));
  },
  querySelector(selector) { return control(selector); },
};
for (const selector of ['[data-months-all]', '[data-months-none]', '[data-cancel]', '[data-apply]', '[data-end]', '[data-delete-recurrence]']) modalControls[selector] = { value: '', onclick: null, listeners:{}, addEventListener(name,fn){this.listeners[name]=fn} };
modalControls['[data-end]'].value = '2027-06';
const openedRoot = { appendChild(node) { assert.equal(node, overlay); } };
context.document.createElement = () => overlay;
const summaryNode = { textContent: '' };
const legacyForm = { elements: {
  activeMonths: { value: '[]' }, recurrenceEnd: { value: '2027-06' },
  recurrencePreserve: { value: 'true' }, recurrence: { value: '2' }, recurrenceStart: { value: '2026-10' },
}, querySelector(selector) { return selector === '[data-recurrence-summary]' ? summaryNode : null; } };
context.openRecurrenceEditor(openedRoot, legacyForm, 'income');
const checkedLegacyMonths = overlay.querySelectorAll('[data-month]').filter(box => box.checked).map(box => Number(box.dataset.month));
assert.deepEqual(checkedLegacyMonths, [2, 4, 6, 8, 10, 12]);
assert.match(overlay.innerHTML, /Rythme existant : tous les 2 mois · depuis 2026-10/);
modalControls['[data-apply]'].onclick();
assert.equal(legacyForm.elements.activeMonths.value, '[]', 'legacy cadence remains legacy if user leaves months untouched');
assert.equal(legacyForm.elements.recurrencePreserve.value, 'true');
assert.match(summaryNode.textContent, /Tous les 2 mois · depuis 2026-10 · jusqu’à 2027-06/);
const deleteForm={elements:{activeMonths:{value:'[2,8]'},recurrenceEnd:{value:'2027-06'},recurrencePreserve:{value:'false'},recurrence:{value:'0'},recurrenceStart:{value:''}},querySelector(selector){return selector==='[data-recurrence-summary]'?summaryNode:null}};context.openRecurrenceEditor(openedRoot,deleteForm,'expense');assert.match(overlay.innerHTML,/data-delete-recurrence/,'delete appears with an existing explicit rule');modalControls['[data-delete-recurrence]'].listeners.click();assert.equal(deleteForm.elements.activeMonths.value,'[]');assert.equal(deleteForm.elements.recurrenceEnd.value,'');assert.equal(deleteForm.elements.recurrence.value,'0');assert.equal(summaryNode.textContent,'Aucune récurrence');assert.equal(context.recurrenceOccurs({activeMonths:[],recurrence:0,recurrenceStart:'',recurrenceEnd:''},'2027-04','2026-10'),false,'deleted recurrence does not generate future months');assert.equal(context.recurrenceOccurs({activeMonths:[12],recurrenceEnd:'2027-06'},'2026-12'),true,'a separately materialized month remains valid');
const preserveForm = { elements: { recurrencePreserve: { value: 'true' }, recurrence: { value: '2' }, recurrenceStart: { value: '2026-10' } } };
assert.deepEqual(JSON.parse(JSON.stringify(context.recurrenceFieldsForSave(preserveForm, []))), { activeMonths: [], recurrence: 2, recurrenceStart: '2026-10' });
const explicitForm = { elements: { recurrencePreserve: { value: 'false' }, recurrence: { value: '2' }, recurrenceStart: { value: '2026-10' } } };
assert.deepEqual(JSON.parse(JSON.stringify(context.recurrenceFieldsForSave(explicitForm, [2, 10]))), { activeMonths: [2, 10], recurrence: 0, recurrenceStart: '' });

// Recurrence still generates across year boundaries and respects its end month.
assert.equal(context.recurrenceOccurs(legacy, '2026-12', '2026-10'), true);
assert.equal(context.recurrenceOccurs(legacy, '2027-02', '2026-10'), true);
assert.equal(context.recurrenceOccurs(legacy, '2027-08', '2026-10'), false);
const current = { activeMonths: [1, 6, 12], recurrenceEnd: '2027-01' };
assert.equal(context.recurrenceOccurs(current, '2026-12'), true);
assert.equal(context.recurrenceOccurs(current, '2027-06'), false);

// Confirm edit form/modal wiring is attached for both item kinds.
assert.match(modalSource, /data-open-recurrence[^\n]+openRecurrenceEditor\(root,form,'expense'\)/);
assert.match(modalSource, /data-open-recurrence[^\n]+openRecurrenceEditor\(root,form,'income'\)/);
assert.match(modalSource, /data-delete-recurrence/,'recurrence modal provides deletion when a rule exists');
assert.match(modalSource, /Les mois déjà générés ne seront pas modifiés/,'deletion confirms future-only scope');
assert.match(modalSource, /recurrenceHasRule/,'delete action is conditional on an existing recurrence');
const expenseMarkup=renderSource.slice(renderSource.indexOf('function rowExpense('),renderSource.indexOf('function budgetTypeLabel('));assert.match(expenseMarkup,/recurrenceDisplay\(e\)/,'expense row displays the shared recurrence summary');assert.match(displayBlock,/if\(!months\.length&&Number\(item\?\.recurrence\)>0\)/,'legacy empty activeMonths cadence is shown');
console.log('recurrence edit regression tests passed');

// Sticky daily headers and the floating action must remain above the fixed navigation.
const css = fs.readFileSync(path.join(root, 'css/base.css'), 'utf8');
const mobileCss = fs.readFileSync(path.join(root, 'css/base.css'), 'utf8');
assert.match(css, /--nav-clearance\s*:\s*calc\(var\(--bottom-nav-height\) \+ var\(--safe-b\)\)/, 'merged base stylesheet defines navigation clearance');
assert.match(css, /bottom\s*:\s*calc\(var\(--nav-clearance\) \+ 14px\)/, 'merged base stylesheet offsets the floating button');
assert.match(mobileCss, /chart-ledger-group-head,\.expense-list>\.expense-group>\.breakdown-group-head\{z-index:10\}/);
