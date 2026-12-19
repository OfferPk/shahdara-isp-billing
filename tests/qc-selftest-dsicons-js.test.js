import test from 'node:test';
import assert from 'node:assert/strict';
import { runSelfTests, renderSelfTestResultsHtml, setupInAppSelfTest, SELF_TEST_CHECKS } from '../in-app-self-test.js';
import { dsIcon, isDsIconName } from '../ds-icons.js';
const okCheck=(id,label)=>({id,label,run:()=>true});
test('1 null opts default, non-array checks empty no crash',()=>{
  assert.equal(runSelfTests(null).total,SELF_TEST_CHECKS.length);
  assert.equal(runSelfTests({checks:null}).total,0);
  assert.equal(runSelfTests({checks:'ab'}).total,0);
});
test('2 duplicate check id first wins once',()=>{const r=runSelfTests({checks:[okCheck('a','First'),okCheck('a','Second')]});assert.equal(r.total,1);assert.equal(r.results[0].label,'First');});
test('3 placeholder/null check dropped, missing run failed row',()=>{const r=runSelfTests({checks:[okCheck('N/A','undefined'),null,{id:'x',label:'X'}]});assert.equal(r.total,1);assert.equal(r.failed,1);});
test('4 getter-throw check isolated, others run',()=>{const bad=Object.defineProperty({},'id',{get(){throw new Error('boom')}});const r=runSelfTests({checks:[bad,okCheck('b','B')]});assert.equal(r.total,2);assert.equal(r.passed,1);assert.equal(r.failed,1);});
test('5 label/detail bidi newline collapse',()=>{const r=runSelfTests({checks:[{id:'a',label:'A\n\u202eB',run:()=>{throw new Error('x\u202ey\nz')}}]});assert.equal(r.results[0].label,'A B');assert.equal(r.results[0].detail,'xy z');});
test('6 render counts recomputed from rows, verdict honest',()=>{const h=renderSelfTestResultsHtml({passed:99,total:2,failed:0,durationMs:5,results:[{label:'L',ok:false,detail:'d'}]});assert.ok(h.includes('0/1'));assert.ok(h.includes('self-test-verdict--fail'));assert.ok(!h.includes('99/2'));});
test('7 render non-array/null rows no crash',()=>{assert.ok(renderSelfTestResultsHtml({durationMs:5,results:'x'}).includes('0/0'));assert.ok(renderSelfTestResultsHtml({durationMs:5,results:[null,{label:'L',ok:true}]}).includes('1/2'));});
test('8 render duration strict: NaN/neg 0, Urdu digit folds',()=>{assert.ok(renderSelfTestResultsHtml({durationMs:NaN,results:[{label:'L',ok:true}]}).includes('ran in 0 ms'));assert.ok(renderSelfTestResultsHtml({durationMs:-5,results:[{label:'L',ok:true}]}).includes('ran in 0 ms'));assert.ok(renderSelfTestResultsHtml({durationMs:'۱۲',results:[{label:'L',ok:true}]}).includes('ran in 12 ms'));});
test('9 escape single quote entity',()=>{const h=renderSelfTestResultsHtml({durationMs:1,results:[{label:"a'b",ok:false,detail:"c'd"}]});assert.ok(h.includes('a&#39;b'));assert.ok(h.includes('c&#39;d'));});
test('10 setup querySelector throw -> null',()=>{assert.equal(setupInAppSelfTest({document:{querySelector(){throw new Error('q')}}}),null);});
test('11 setup createElement throw -> null',()=>{assert.equal(setupInAppSelfTest({document:{querySelector(s){return s.includes('SelfTestBtn')?null:{}},createElement(){throw new Error('c')}}}),null);});
test('12 click onToast throw still renders panel',()=>{
  const mk=()=>({children:[],id:'',innerHTML:'',firstElementChild:null,appendChild(c){this.children.push(c)},querySelector(){return this._btn||null},addEventListener(ev,fn){this._click=fn}});
  const actions=mk(),body=mk();let btn=null;
  const doc={querySelector(s){if(s==='#systemHealthSelfTestBtn')return btn;if(s.includes('actions'))return actions;if(s.includes('modal-body'))return body;return null;},
    createElement(tag){const el=mk();if(tag==='span'){Object.defineProperty(el,'innerHTML',{get(){return this._h||''},set(v){this._h=v;btn=mk();btn.id='systemHealthSelfTestBtn';el._btn=btn;el.firstElementChild=btn;}});}return el;}};
  const m=setupInAppSelfTest({document:doc,onToast(){throw new Error('toast')}});
  assert.ok(m&&btn&&btn._click);btn._click();
  assert.equal(body.children.length,1);assert.ok(body.children[0].innerHTML.includes('checks passed'));
});
test('13 ds size bool/array/object default 20',()=>{assert.ok(dsIcon('House',true).includes('width="20"'));assert.ok(dsIcon('House',[24]).includes('width="20"'));assert.ok(dsIcon('House',{}).includes('width="20"'));});
test('14 ds size hex/scientific default, plain string reads',()=>{assert.ok(dsIcon('House','0x10').includes('width="20"'));assert.ok(dsIcon('House','1e2').includes('width="20"'));assert.ok(dsIcon('House','24').includes('width="24"'));});
test('15 ds size Urdu/Arabic/fullwidth digit fold',()=>{assert.ok(dsIcon('House','۲۴').includes('width="24"'));assert.ok(dsIcon('House','٢٤').includes('width="24"'));assert.ok(dsIcon('House','２４').includes('width="24"'));});
test('16 ds size huge clamp 256',()=>{assert.ok(dsIcon('House',1e9).includes('width="256"'));});
test('17 ds size fractional never 0',()=>{assert.ok(dsIcon('House',0.4).includes('width="1"'));});
test('18 ds name whitespace collapse reads',()=>{assert.equal(isDsIconName(' House '),true);assert.ok(dsIcon(' House ').startsWith('<svg '));});
test('19 ds name case variant folds canonical',()=>{assert.equal(isDsIconName('house'),true);assert.equal(dsIcon('HOUSE'),dsIcon('House'));});
test('20 ds name bidi strip reads, prototype/placeholder refused',()=>{assert.ok(dsIcon('\u200fHouse').startsWith('<svg '));assert.equal(dsIcon('constructor'),'');assert.equal(dsIcon('__proto__'),'');assert.equal(dsIcon('N/A'),'');});
