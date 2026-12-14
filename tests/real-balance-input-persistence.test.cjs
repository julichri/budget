'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const renderSource = fs.readFileSync(path.join(__dirname, '../js/views/render.js'), 'utf8');
const helperStart = renderSource.indexOf('function bindAccountBalanceInputs()');
const helperEnd = renderSource.indexOf('\n', helperStart);
assert(helperStart >= 0 && helperEnd > helperStart, 'balance input persistence helper exists');
assert(renderSource.includes('bindAccountBalanceInputs();bindChart()'), 'view binds real-balance inputs');

let currentData = {realBalances:{}};
let savedData = null;
let input = {value:'', dataset:{accountBalance:'J'}, listeners:{}, addEventListener(type, fn){this.listeners[type]=fn}};
const context = vm.createContext({
  document:{querySelectorAll(selector){assert.equal(selector, '[data-account-balance]');return [input]}},
  monthKey:'2026-12',
  data:currentData,
  dateInputToday:()=> '2026-12-14',
  parseSignedBalance(value){const text=String(value).trim().replace(/[−﹣－]/g,'-').replace(/,/g,'.');if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text))return null;const amount=Number(text);return Number.isFinite(amount)?Math.round(amount*100)/100:null},
  saveRealBalanceAnchor(date, person, value){currentData.realBalances[date]={...(currentData.realBalances[date]||{}),[person]:Math.round(value*100)/100};return true},
  save(){savedData=JSON.parse(JSON.stringify(currentData))},
  render(){input={value:String(currentData.realBalances['2026-12-14']?.J??''),dataset:{accountBalance:'J'},listeners:{},addEventListener(type,fn){this.listeners[type]=fn}};context.document.querySelectorAll=()=>[input];context.bindAccountBalanceInputs()},
  toast(){},
});
vm.runInContext(renderSource.slice(helperStart, helperEnd), context);
context.bindAccountBalanceInputs();
input.value='96.69';
input.listeners.input();
assert.equal(context.data.realBalances['2026-12-14'].J, 96.69, 'input event commits the signed balance immediately to its date-keyed anchor');
assert.equal(savedData.realBalances['2026-12-14'].J, 96.69, 'input event saves the anchor');

// Switching tabs replaces the view, exactly as render() does, then the page is loaded again from saved state.
context.tab='home';
context.render();
assert.equal(input.value, '96.69', 'switching view and re-rendering retains the entered balance');
const reloadedData=JSON.parse(JSON.stringify(savedData));
assert.equal(reloadedData.realBalances['2026-12-14'].J, 96.69, 'reload state retains the entered balance');
assert.equal(reloadedData.realBalances['2026-12-14'].J, context.data.realBalances['2026-12-14'].J, 'the persisted anchor remains the source used by curve calculations');

// The change/blur path continues to validate and persist as a final commit.
input.value='-12,34';
input.listeners.input();
input.listeners.change();
assert.equal(context.data.realBalances['2026-12-14'].J, -12.34, 'change commits signed comma-decimal values');
assert.equal(savedData.realBalances['2026-12-14'].J, -12.34, 'change saves the final anchor');
console.log('real balance input persistence tests passed');
