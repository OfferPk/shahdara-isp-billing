// Customers JS batch: profile-error-jump + profile-field-save +
// profile-header-strip second-pass guards. Pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../profile-field-save.js';
import * as H from '../profile-header-strip.js';
import * as E from '../profile-error-jump.js';
function check(n,name,fn){ test(`${n}. ${name}`,()=>{ assert.ok(fn()); }); }
// Field-save 1-7
check(1,'bad grouping money refused, valid grouping kept',()=>
  H.buildProfileHeaderStrip({outstanding:'1,2,3'})===null
  && H.buildProfileHeaderStrip({outstanding:'12,34'})===null
  && H.buildProfileHeaderStrip({outstanding:'1,000'}).duesCents===100000
  && H.buildProfileHeaderStrip({outstanding:'12,345.50'}).duesCents===1234550);
check(2,'control type forge strip: checkbox + password byte-exact',()=>
  F.profileFieldSaveEntry('prefersSmsCheckbox',{type:'check\u202ebox',checked:true}).value===true
  && F.profileFieldSaveEntry('wifiPasswordInput',{type:'pass\u202eword',value:'a\u202eb'}).value==='a\u202eb');
check(3,'dirty stored checkbox yes/on reads true',()=>
  F.dirtyProfileFieldKeys({prefersSms:'yes'},[{id:'prefersSmsCheckbox',type:'checkbox',checked:true}],null).length===0
  && F.dirtyProfileFieldKeys({prefersSms:'on'},[{id:'prefersSmsCheckbox',type:'checkbox',checked:true}],null).length===0);
check(4,'dirty invalid calendar date never equals its datetime',()=>
  F.dirtyProfileFieldKeys({connectionDate:'2026-02-30T10:00'},[{id:'connectionDateInput',type:'date',value:'2026-02-30'}],null).includes('connectionDate')
  && F.dirtyProfileFieldKeys({connectionDate:'2026-02-28T10:00'},[{id:'connectionDateInput',type:'date',value:'2026-02-28'}],null).length===0);
check(5,'dirty openValues Map snapshot honoured',()=>
  F.dirtyProfileFieldKeys({name:'A'},[{id:'profileNameInput',type:'text',value:'B'}],
    new Map([['profileNameInput',{id:'profileNameInput',type:'text',value:'B'}]])).length===0
  && F.dirtyProfileFieldKeys({name:'A'},[{id:'profileNameInput',type:'text',value:'B'}],null).includes('name'));
check(6,'canonical id separator variant folds, proto never',()=>
  F.canonicalProfileFieldId('phone_input')==='phoneInput'
  && F.canonicalProfileFieldId('phone-input')==='phoneInput'
  && F.canonicalProfileFieldId('constructor')===null
  && F.canonicalProfileFieldId('__proto__')===null);
check(7,'dirty openValues separator-variant key honoured',()=>
  F.dirtyProfileFieldKeys({name:'A'},[{id:'profileNameInput',type:'text',value:'B'}],
    {profile_name_input:{id:'profileNameInput',type:'text',value:'B'}}).length===0
  && F.dirtyProfileFieldKeys({name:'A'},[{id:'profileNameInput',type:'text',value:'B'}],
    {mohalla_input:{id:'mohallaInput',type:'text',value:'B'}}).includes('name'));
// Header 8-15
const forged=(over)=>({duesCents:0,dues:0,packageLabel:'Fiber 20',packagePriceCents:null,packagePrice:null,lastPayment:null,nextDueDate:null,...over});
check(8,'forged dues cents/amount mismatch unavailable',()=>
  H.profileHeaderStripText(forged({duesCents:500000,dues:0})).includes('unavailable')
  && H.profileHeaderStripHtml(forged({duesCents:500000,dues:0}))==='');
check(9,'forged package price mismatch unavailable',()=>
  H.profileHeaderStripText(forged({packagePriceCents:50000,packagePrice:0})).includes('unavailable'));
check(10,'forged last-payment mismatch unavailable',()=>
  H.profileHeaderStripText(forged({lastPayment:{amountCents:50000,amount:0,date:'2026-01-01'}})).includes('unavailable'));
check(11,'forged placeholder package label reads Not set',()=>
  H.profileHeaderStripText(forged({packageLabel:'unknown'})).includes('Package Not set')
  && !H.profileHeaderStripText(forged({packageLabel:'unknown'})).includes('unknown'));
check(12,'forged bidi package label cleaned in html',()=>
  !H.profileHeaderStripHtml(forged({packageLabel:'a\u202eb'})).includes('\u202e'));
check(13,'numeric id/name/package label stringify',()=>{const s=H.buildProfileHeaderStrip({customerId:123,customerName:456,outstanding:100,packageLabel:789,packagePrice:50});
  return s.customerId==='123'&&s.customerName==='456'&&s.packageLabel==='789';});
check(14,'throwing formatter falls back, never crashes strip',()=>
  H.profileHeaderStripText(H.buildProfileHeaderStrip({outstanding:100}),()=>{throw new Error('x')}).includes('100'));
check(15,'forged next-due datetime prints date part only',()=>
  H.profileHeaderStripText(forged({nextDueDate:'2026-01-05T10:00'})).includes('Next due 2026-01-05.')
  && !H.profileHeaderStripText(forged({nextDueDate:'2026-01-05T10:00'})).includes('T10:00'));
// Error-jump 16-20
check(16,'contributors separator/case variant jumps',()=>
  E.resolveProfileErrorTarget('Contributors ').kind==='contributors'
  && E.resolveProfileErrorTarget('contributors-editor').kind==='contributors');
check(17,'throwing date formatter falls back to plain day',()=>{const html=
  H.profileHeaderStripHtml(H.buildProfileHeaderStrip({outstanding:100,nextDueDate:'2026-01-05'}),
    undefined,{},()=>{throw new Error('x')});
  return html.includes('2026-01-05') && !html.includes('PKR 2026');});
check(18,'banner field separator-variant input clears only own field',()=>
  E.profileErrorBannerClearsOnInput('phoneInput',{id:'phone_input'})===true
  && E.profileErrorBannerClearsOnInput('phoneInput',{id:'mohallaInput'})===false);
check(19,'banner separator-variant error field clears on own input',()=>
  E.profileErrorBannerClearsOnInput('phone_input',{id:'phoneInput'})===true
  && E.resolveProfileErrorTarget(123).kind==='form');
check(20,'package label not-set separator variant reads Not set',()=>
  H.buildProfileHeaderStrip({outstanding:0,packageLabel:'not-set'}).packageLabel==='Not set'
  && H.buildProfileHeaderStrip({outstanding:0,packageLabel:'NOT_SET'}).packageLabel==='Not set');
