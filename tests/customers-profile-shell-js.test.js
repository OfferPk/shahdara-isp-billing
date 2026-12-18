// Customers profile shell JS batch: header strip + quick actions +
// sections guards. Pattern-fake data only.
import assert from 'node:assert/strict';
const H=await import('../profile-header-strip.js');
const Q=await import('../profile-quick-actions.js');
const S=await import('../profile-sections.js');
import test from 'node:test';
const t=(name,fn)=>test(name,fn);
const base=(o={})=>H.buildProfileHeaderStrip({customerId:'CUST-1',customerName:'Fake One',outstanding:3000,packageLabel:'5 Mbps',packagePrice:2000,lastPayment:{amount:2000,date:'2026-10-19'},nextDueDate:'2026-11-05',...o});
t('urdu/fullwidth date fold',()=>{assert.equal(H.validProfileHeaderStripDay('۲۰۲۶-۱۱-۰۵'),'2026-11-05');assert.equal(H.validProfileHeaderStripDay('２０２６-１１-０５'),'2026-11-05')});
t('year0000 + trailing junk date refuse',()=>{assert.equal(H.validProfileHeaderStripDay('0000-11-05'),null);assert.equal(H.validProfileHeaderStripDay('2026-11-05GARBAGE'),null);assert.equal(H.validProfileHeaderStripDay('2026-11-05T99:99'),null);assert.equal(H.validProfileHeaderStripDay('2026-11-05T10:00:00'),'2026-11-05')});
t('amount urdu/grouped in, hex/exp/array out',()=>{assert.equal(base({outstanding:'۳٬۰۰۰'}).duesCents,300000);assert.equal(base({outstanding:'3,000.50'}).duesCents,300050);assert.equal(base({outstanding:'0x10'}),null);assert.equal(base({outstanding:'1e3'}),null);assert.equal(base({outstanding:[]}),null)});
t('amount sub-cent/unsafe refuse',()=>{assert.equal(base({outstanding:'10.005'}),null);assert.equal(base({outstanding:1e20}),null);assert.equal(base({outstanding:'99999999999999999'}),null)});
t('placeholder id/name/package clean',()=>{const s=base({customerId:' - ',customerName:'N/A',packageLabel:'null'});assert.equal(s.customerId,'');assert.equal(s.customerName,'');assert.equal(s.packageLabel,'Not set')});
t('forge/invisible name+label collapse',()=>{const s=base({customerName:'Fake\u202EOne\nTwo',packageLabel:'5\u200BMbps'});assert.equal(s.customerName,'Fake One Two');assert.ok(!s.packageLabel.includes('\u200B'))});
t('not-set variant canonical sentinel',()=>{assert.equal(base({packageLabel:' NOT  SET '}).packageLabel,'Not set');assert.match(H.profileHeaderStripText(base({packageLabel:'not set'}),undefined,{notSet:'Muqarrar nahi'}),/Muqarrar nahi/)});
t('lastPayment array refuse, urdu amount/date in',()=>{assert.equal(base({lastPayment:[]}).lastPayment,null);assert.deepEqual(base({lastPayment:{amount:'۲٬۰۰۰',date:'۲۰۲۶-۱۰-۱۹'}}).lastPayment,{amountCents:200000,amount:2000,date:'2026-10-19'})});
t('labels whitespace fallback + html label escape',()=>{const html=H.profileHeaderStripHtml(base(),undefined,{dues:'   ',noAmountDue:'<b>x</b>'});assert.match(html,/Total dues/);const z=H.profileHeaderStripHtml(base({outstanding:0}),undefined,{noAmountDue:'<b>x</b>'});assert.ok(!z.includes('<b>x</b>'));assert.ok(z.includes('&lt;b&gt;'))});
t('garbage strip shape unavailable',()=>{assert.equal(H.profileHeaderStripText({duesCents:'x'}),'Profile header strip unavailable.');assert.equal(H.profileHeaderStripHtml({duesCents:100}),'');assert.equal(H.profileHeaderStripText(null),'Profile header strip unavailable.')});
t('quick key variant canonical',()=>{assert.equal(Q.isProfileQuickActionKey(' Payment '),true);assert.deepEqual(Q.profileQuickActionTarget('BALANCE'),{kind:'header-strip',selector:'#phsStrip'});assert.equal(Q.isProfileQuickActionKey(42),false)});
t('quick placeholder/invisible id refuse, forge strip',()=>{assert.equal(Q.profileQuickActionsRowHtml('-',{}),'');assert.equal(Q.profileQuickActionsRowHtml('\u200B',{}),'');const h=Q.profileQuickActionsRowHtml('CUST\u202E-1',{});assert.ok(!h.includes('\u202E'))});
t('quick labels null/array safe + placeholder label fallback',()=>{assert.match(Q.profileQuickActionsRowHtml('CUST-1',null),/Record payment/);assert.match(Q.profileQuickActionsRowHtml('CUST-1',{payment:' - ',heading:'  '}),/Record payment/);assert.match(Q.profileQuickActionsRowHtml('CUST-1',{payment:' - '}),/aria-label="Quick actions"/)});
t('sections proto/placeholder/variant id normalize',()=>{const st={getItem:()=>JSON.stringify({'__proto__':{customer:true},' C1 ':{customer:false},'C1':{history:true},'-':{customer:true}})};const m=S.loadProfileSectionOpen(st);assert.deepEqual(m,{C1:{customer:false,history:true}});assert.equal({}.customer,undefined)});
t('section openFor key variant + numeric id + garbage stored',()=>{assert.equal(S.profileSectionOpenFor('c1',{c1:{history:true}},' History '),true);assert.equal(S.profileSectionOpenFor(42,{'42':{customer:false}},'customer'),false);assert.equal(S.profileSectionOpenFor('c1','junk','customer'),true);assert.equal(S.profileSectionOpenFor('c1',{c1:'junk'},'customer'),true)});
t('withOpen isOpen string false stays closed, bad id no-op',()=>{assert.deepEqual(S.withProfileSectionOpen({},'c1','history','false'),{c1:{history:false}});assert.deepEqual(S.withProfileSectionOpen({},'  ','history',true),{});assert.deepEqual(S.withProfileSectionOpen({},'__proto__','history',true),{})});
t('withOpen key variant canonical',()=>{assert.deepEqual(S.withProfileSectionOpen({},'c1',' History ',true),{c1:{history:true}})});
t('detail html open string false closed, edit whitespace none',()=>{const h=S.profileDetailSectionHtml({key:'history',heading:'H',summary:'S',body:'B',open:'false',editLabel:'  '});assert.ok(!h.includes(' open'));assert.ok(!h.includes('profile-section-edit'))});
t('detail html null arg + unknown key safe',()=>{assert.equal(S.profileDetailSectionHtml(null),'');assert.equal(S.profileDetailSectionHtml({key:'bogus',heading:'H',summary:'S',body:'B'}),'')});
t('detail summaryHtml whitespace fallback + heading forge',()=>{const h=S.profileDetailSectionHtml({key:'customer',heading:'A\u202EB',summary:'S',summaryHtml:'   ',body:'B'});assert.ok(h.includes('>S</span>'));assert.ok(!h.includes('\u202E'))});

