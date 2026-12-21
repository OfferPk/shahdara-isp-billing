// Add Customer referral trio re-audit 2 pins (slot4 1207).
// Pattern-fake data only; no real customer data anywhere below.
import test from 'node:test';
import assert from 'node:assert/strict';
const C = await import('../referral-credits.js');
const E = await import('../referral-eligibility.js');
const T = await import('../referral-thanks.js');
const entry=(o={})=>({referralId:'REF-101',referrerCustomerId:'CUST-A',referredCustomerId:'CUST-B',amount:500,appliedAmount:0,applications:[],status:'queued',triggerPaymentId:'PAY-1',triggerMonth:'2026-12',queuedAt:'2026-12-01T00:00:00.000Z',cancelledReason:'',...o});
const elig=(o={})=>({id:'E1',referrer:'Cust A',referralId:'REF-101',rule:'first payment paid',eligible:true,dateChecked:'2026-12-01',note:'',...o});
const thanks=(o={})=>({id:'T1',referrerId:'CUST-A',newCustomerId:'CUST-B',message:'Shukriya',language:'roman',sent:false,sentDate:'',...o});
const cust=(o={})=>({id:'CUST-B',referredByCustomerId:'CUST-A',bills:[{month:'2026-12',payments:[{id:'PAY-1',date:'2026-12-01',amount:1500}]}],...o});
const ck=(n,f)=>test('fix '+n,()=>assert.equal(f(),true));
//1 punct placeholder credits
ck('1 credits punct placeholder',()=>C.sanitizeReferralCredits([entry({referrerCustomerId:'unknown.'})]).length===0
 && C.sanitizeReferralCredits([entry({referredCustomerId:'(none)'})]).length===0
 && C.sanitizeReferralCredits([entry({triggerPaymentId:'n/a:'})])[0].triggerPaymentId===''
 && C.sanitizeReferralCredits([entry({status:'cancelled',cancelledReason:'none.'})])[0].cancelledReason==='');
//2 tatweel/SHY teeno
ck('2 tatweel shy teeno',()=>C.sanitizeReferralCredits([entry({referrerCustomerId:'CUST\u0640-A'}),entry({referralId:'REF-102',referredCustomerId:'CUST\u00ad-B'})]).length===1
 && E.normalizeReferralEligibility(elig({referrer:'Cust\u0640 A'})).referrer==='Cust A'
 && T.normalizeReferralThanks(thanks({message:'Shuk\u00adriya'})).message==='Shukriya');
//3 canonical sanitize/self/query credits
ck('3 credits canonical sanitize query',()=>C.sanitizeReferralCredits([entry({referredCustomerId:'CUST-01'}),entry({referralId:'REF-102',referredCustomerId:'cust 01'})]).length===1
 && C.sanitizeReferralCredits([entry({referrerCustomerId:'CUST-01',referredCustomerId:'cust 01'})]).length===0
 && C.queuedReferralTotalFor([entry()],'cust a')===500
 && C.referralEntriesForReferrer([entry()],'CUST A').length===1);
//4 canonical reconcile credits
ck('4 credits canonical reconcile',()=>{const st={customers:[{id:'cust a',bills:[]},cust({referredByCustomerId:'CUST A'})]};
 const r=C.reconcileReferralCredits(st,[],{now:new Date('2026-12-02T00:00:00Z')});
 const r2=C.reconcileReferralCredits({customers:[{id:'CUST-A',bills:[]},cust()]},[entry({referrerCustomerId:'cust a'})],{now:new Date('2026-12-02T00:00:00Z')});
 return r.created.length===1 && r2.credits[0].status==='queued';});
//5 REF leading zero
ck('5 REF leading zero',()=>C.sanitizeReferralCredits([entry({referralId:'REF-0101'}),entry({referralId:'REF-101',referredCustomerId:'CUST-C'})]).length===1
 && C.applyReferralApplications([entry()],[{referralId:'ref-0101',amount:100}],'2026-12')[0].appliedAmount===100);
//6 status alias punct
ck('6 status alias punct',()=>['cancelled.','(cancelled)','canceled','CANCELLED!'].every(s=>C.sanitizeReferralCredits([entry({status:s})])[0].status==='cancelled')
 && C.planReferralApplications([entry({status:'canceled'})],'CUST-A',1000).length===0);
//7 dead/void flag shapes
ck('7 dead void shapes',()=>{const dead=(o)=>C.reconcileReferralCredits({customers:[{id:'CUST-A',bills:[]},cust(o)]},[],{}).created.length===0;
 return dead({deleted:'yes'})&&dead({archived:'true'})&&dead({status:'deleted.'})
 && C.firstValidPayment(cust({bills:[{month:'2026-12',payments:[{id:'PAY-1',date:'2026-12-01',amount:1500,status:'voided.'}]}]}))===null
 && C.firstValidPayment(cust({bills:[{month:'2026-12',payments:[{id:'PAY-1',date:'2026-12-01',amount:1500,voided:'yes.'}]}]}))===null;});
//8 slash/dot date-month credits
ck('8 credits slash dot dates',()=>C.sanitizeReferralCredits([entry({triggerMonth:'2026/12'})])[0].triggerMonth==='2026-12'
 && C.sanitizeReferralCredits([entry({queuedAt:'2026/12/01'})])[0].queuedAt==='2026-12-01'
 && C.firstValidPayment(cust({bills:[{month:'2026/12',payments:[{id:'PAY-1',date:'2026.12.01',amount:1500}]}]}))?.month==='2026-12');
//9 amount shapes
ck('9 amount shapes',()=>['Rs. 500','500/-','+500','500.'].every(a=>C.sanitizeReferralCredits([entry({amount:a})])[0]?.amount===500)
 && C.sanitizeReferralCredits([entry({amount:'.5'})])[0]?.amount===0.5);
//10 queuedAt tz bound
ck('10 tz offset bound',()=>C.sanitizeReferralCredits([entry({queuedAt:'2026-12-01T10:00:00+99:99'})])[0].queuedAt===''
 && C.sanitizeReferralCredits([entry({queuedAt:'2026-12-01T10:00:00-24:60'})])[0].queuedAt===''
 && C.sanitizeReferralCredits([entry({queuedAt:'2026-12-01T10:00:00+05:00'})])[0].queuedAt!=='');
//11 eligibility punct placeholder + canonical id
ck('11 elig punct canonical id',()=>E.normalizeReferralEligibility(elig({referrer:'unknown.'}))===null
 && E.normalizeReferralEligibilityList([elig({id:'E-01'}),elig({id:'e 01',referralId:'REF-102'})]).length===1
 && E.findReferralEligibility([elig({id:'E-01'})],'e 01')?.id==='E-01'
 && E.removeReferralEligibility([elig({id:'E-01'})],'e-01').length===0);
//12 eligibility canonical referral/referrer
ck('12 elig canonical referral referrer',()=>E.normalizeReferralEligibilityList([elig({referralId:'REF-0101'}),elig({id:'E2',referralId:'ref 101'})]).length===1
 && E.recordReferralEligibility([elig({referralId:'REF-0101'})],elig({id:'E2',referralId:'ref 101'})).length===1
 && E.referralEligibilityForReferrer([elig({referrer:'Cust-A'})],'cust a').length===1
 && E.latestReferralEligibility([elig({referralId:'REF-0101'})],'ref 101')?.id==='E1');
//13 foldEligible shapes
ck('13 foldEligible shapes',()=>['(yes)','yes please','haan ji','eligible.'].every(v=>E.foldEligible(v)===true)
 && E.normalizeReferralEligibility(elig({eligible:'haan ji'}))?.eligible===true);
//14 eligibility slash/dot date
ck('14 elig slash dot date',()=>E.normalizeReferralEligibility(elig({dateChecked:'2026/12/01'}))?.dateChecked==='2026-12-01'
 && E.normalizeReferralEligibility(elig({dateChecked:'2026.12.01'}))?.dateChecked==='2026-12-01'
 && E.validReferralEligibilityDate('2026/12/01')===false);
//15 thanks punct placeholder + canonical id/pair
ck('15 thanks punct canonical',()=>T.normalizeReferralThanks(thanks({message:'unknown.'}))===null
 && T.normalizeReferralThanksList([thanks({id:'T-01'}),thanks({id:'t 01',referrerId:'CUST-C',newCustomerId:'CUST-D'})]).length===1
 && T.normalizeReferralThanksList([thanks({referrerId:'CUST-01',newCustomerId:'CUST-B'}),thanks({id:'T2',referrerId:'cust 01',newCustomerId:'cust b'})]).length===1
 && T.findReferralThanks([thanks({id:'T-01'})],'t 01')?.id==='T-01');
//16 thanks sent/language punct
ck('16 thanks sent language punct',()=>{const a=T.normalizeReferralThanks(thanks({sent:'sent.',sentDate:'2026-12-02',language:'urdu.'}));
 const b=T.normalizeReferralThanks(thanks({sent:'done!',sentDate:'2026-12-02'}));
 return a.sent===true&&a.sentDate==='2026-12-02'&&a.language==='urdu'&&b.sent===true&&b.sentDate==='2026-12-02';});
//17 thanks dead link punct/canonical
ck('17 thanks dead link',()=>T.hasStoredReferralLink([{referrerCustomerId:'CUST-A',referredCustomerId:'CUST-B',status:'archived.'}],'CUST-A','CUST-B')===false
 && T.hasStoredReferralLink([{referrerCustomerId:'CUST-A',referredCustomerId:'CUST-B',archived:'yes.'}],'CUST-A','CUST-B')===false
 && T.hasStoredReferralLink([{referrerCustomerId:'CUST-01',referredCustomerId:'CUST-B'}],'cust 01','cust b')===true);
//18 thanks slash/dot sentDate
ck('18 thanks slash dot sentDate',()=>T.normalizeReferralThanks(thanks({sent:true,sentDate:'2026/12/02'}))?.sentDate==='2026-12-02'
 && T.markReferralThanksSent([thanks()],'T1','2026.12.02')[0].sentDate==='2026-12-02');
//19 CSV pipe/percent
ck('19 csv pipe percent',()=>E.referralEligibilityCsv([elig({referrer:'|cmd'})]).includes(`"'|cmd"`)
 && E.referralEligibilityCsv([elig({referrer:'%cmd'})]).includes(`"'%cmd"`)
 && T.referralThanksCsv([thanks({message:'|cmd'})]).includes(`"'|cmd"`)
 && T.referralThanksCsv([thanks({message:'%cmd'})]).includes(`"'%cmd"`));
//20 getter/cyclic
ck('20 getter cyclic',()=>{const badCust={id:'CUST-B',referredByCustomerId:'CUST-A',bills:[]};
 Object.defineProperty(badCust,'id',{get(){throw new Error('x')}});
 const r=C.reconcileReferralCredits({customers:[{id:'CUST-A',bills:[]},badCust]},[],{});
 const badPay={date:'2026-12-01',amount:1500};Object.defineProperty(badPay,'id',{get(){throw new Error('x')}});
 const f=C.firstValidPayment({bills:[{month:'2026-12',payments:[badPay,{id:'PAY-2',date:'2026-12-02',amount:1500}]}]});
 const badEntry={status:'queued',amount:500,applications:[]};Object.defineProperty(badEntry,'appliedAmount',{get(){throw new Error('x')}});
 let rem; try{rem=C.referralRemaining(badEntry)}catch{rem='throw'}
 const cyc=[thanks()];cyc[0].self=cyc;
 let rm; try{rm=T.removeReferralThanks(cyc,'ZZZ')}catch{rm='throw'}
 return r.created.length===0 && f?.paymentId==='PAY-2' && rem===0 && Array.isArray(rm);});
