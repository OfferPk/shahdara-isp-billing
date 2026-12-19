import test from 'node:test';
import assert from 'node:assert/strict';
import { validSecondVisitDate, normalizeSecondVisit, normalizeSecondVisitList, upsertSecondVisit, markSecondVisitOutcome, secondVisitCsv } from '../second-visit.js';
import { normalizeVisitFeedback, normalizeVisitFeedbackList, upsertVisitFeedback, feedbackForCustomer, feedbackCsv } from '../visit-feedback.js';
import { normalizeVisitOutcome, normalizeVisitRecord, validatePaidVisit, buildNextActionQueue, deriveNextActionDate } from '../visit-outcomes.js';
const sv=(o={})=>({id:'SV-1',ticket:'T-100',dueDate:'2026-11-10',outcome:'pending',note:'',...o});
const fb=(o={})=>({id:'FB-1',visitId:'VIS-1',customer:'Ahmed Raza',date:'2026-11-04',rating:'satisfied',comment:'',...o});
const vo=(o={})=>({customerId:'C-1',customerName:'Fake Customer',mohalla:'Testpoint',outcome:'not_home',visitDate:'2026-11-03',...o});

test('1 second Urdu/fullwidth date fold',()=>{assert.equal(validSecondVisitDate('۲۰۲۶-۱۱-۱۰'),'2026-11-10');assert.equal(validSecondVisitDate('２０２６－１１－１０'),'2026-11-10');});
test('2 second year0000 refused',()=>{assert.equal(validSecondVisitDate('0000-01-01'),null);assert.equal(validSecondVisitDate('0001-01-01'),'0001-01-01');});
test('3 second numeric id/ticket, placeholder refused',()=>{assert.deepEqual([normalizeSecondVisit(sv({id:7,ticket:100})).id,normalizeSecondVisit(sv({id:7,ticket:100})).ticket],['7','100']);assert.equal(normalizeSecondVisit(sv({id:'null'})),null);assert.equal(normalizeSecondVisit(sv({id:true})),null);});
test('4 second duplicate variant collapse',()=>{assert.equal(normalizeSecondVisitList([sv(),sv({id:' sv-1 '})]).length,1);assert.equal(upsertSecondVisit([sv()],sv({id:'SV-2',ticket:' t-100 '})).length,1);});
test('5 second outcome variant canonical',()=>{assert.equal(normalizeSecondVisit(sv({outcome:'Still Open'})).outcome,'still-open');assert.equal(markSecondVisitOutcome([sv()],'SV-1','CLOSED')[0].outcome,'closed');assert.equal(normalizeSecondVisit(sv({outcome:'done'})).outcome,'pending');});
test('6 second note forge collapse',()=>{assert.equal(normalizeSecondVisit(sv({note:'ok\nSV-9,T-999\r\nnext\tline'})).note,'ok SV-9,T-999 next line');});
test('7 second csv formula defused',()=>{assert.match(secondVisitCsv([sv({note:'=SUM(A1:A2)'})]),/'=SUM/);assert.doesNotMatch(secondVisitCsv([sv({note:'a\rb'})]),/\r/);});

test('8 feedback Urdu/fullwidth date fold',()=>{assert.equal(normalizeVisitFeedback(fb({date:'۲۰۲۶-۱۱-۰۴'})).date,'2026-11-04');assert.equal(normalizeVisitFeedback(fb({date:'２０２６－１１－０４'})).date,'2026-11-04');});
test('9 feedback year0000 refused',()=>{assert.equal(normalizeVisitFeedback(fb({date:'0000-02-29'})),null);});
test('10 feedback numeric id/visit, placeholder refused',()=>{const r=normalizeVisitFeedback(fb({id:7,visitId:42}));assert.deepEqual([r.id,r.visitId],['7','42']);assert.equal(normalizeVisitFeedback(fb({id:'N/A'})),null);assert.equal(normalizeVisitFeedback(fb({visitId:'\u200b'})),null);});
test('11 feedback duplicate variant collapse',()=>{assert.equal(normalizeVisitFeedbackList([fb(),fb({id:' fb-1 ',visitId:'VIS-2'})]).length,1);assert.equal(upsertVisitFeedback([fb()],fb({id:'FB-2',visitId:' vis-1 '})).length,1);});
test('12 feedback customer forge fold',()=>{assert.equal(normalizeVisitFeedback(fb({customer:'Ahmed  Raza'})).customer,'Ahmed Raza');assert.equal(feedbackForCustomer([fb()],'Ahmed  Raza').length,1);assert.equal(normalizeVisitFeedback(fb({customer:'N/A'})),null);});
test('13 feedback comment forge collapse',()=>{assert.equal(normalizeVisitFeedback(fb({comment:'a\u0007b\u202ec\nd'})).comment,'abc d');});
test('14 feedback csv formula + rating variant',()=>{assert.match(feedbackCsv([fb({customer:'=2+5'})]),/'=2\+5/);assert.equal(normalizeVisitFeedback(fb({rating:'partlysatisfied'})).rating,'partly-satisfied');assert.equal(normalizeVisitFeedback(fb({rating:'unhappy'})),null);});

test('15 outcomes Urdu date fold + year0000',()=>{assert.equal(deriveNextActionDate('not_home',{visitDate:'۲۰۲۶-۱۱-۰۳'}),'2026-11-04');assert.equal(deriveNextActionDate('not_home',{visitDate:'0000-11-03'}),null);});
test('16 outcomes customerId canonical',()=>{assert.equal(normalizeVisitRecord(vo({customerId:'007'})).customerId,'7');assert.equal(normalizeVisitRecord(vo({customerId:true})),null);assert.equal(normalizeVisitRecord(vo({customerId:'null'})),null);});
test('17 outcomes variant canonical',()=>{assert.equal(normalizeVisitOutcome('not  home'),'not_home');assert.equal(normalizeVisitOutcome('call___later'),'call_later');assert.equal(normalizeVisitOutcome('partial'),null);});
test('18 outcomes text forge/placeholder blank',()=>{const r=normalizeVisitRecord(vo({customerName:'Fake\u202e  Customer',mohalla:'-',note:'a\nb'}));assert.equal(r.customerName,'Fake Customer');assert.equal(r.mohalla,'');assert.equal(r.note,'a b');});
test('19 outcomes fake payment evidence refused',()=>{assert.ok(validatePaidVisit({outcome:'paid',paymentId:true}));assert.ok(validatePaidVisit({outcome:'paid',paymentId:'n/a'}));assert.equal(validatePaidVisit({outcome:'paid',paymentId:'TID-1'}),null);});
test('20 outcomes queue duplicate collapse + deleted out',()=>{const q=buildNextActionQueue([vo(),vo({customerId:'C-1',outcome:'not  home'}),vo({customerId:'C-2',deleted:true}),vo({customerId:'C-3',status:'archived'})],{today:'2026-11-10'});assert.equal(q.length,1);assert.equal(q[0].overdue,true);});
