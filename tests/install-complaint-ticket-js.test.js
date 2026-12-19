// Installation complaint-ticket JS batch — 20 pins, pattern-fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as TL from '../ticket-log.js';
import * as CT from '../complaint-tickets.js';
import * as SY from '../complaint-ticket-sync.js';
function ck(name,fn){ test(name,()=>assert.ok(fn())); }
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// ticket-log 1-7
ck('1 urdu date + year0000',()=>TL.validTicketDate('۲۰۲۶-۱۱-۰۵')==='2026-11-05'&&TL.validTicketDate('0000-01-01')===null&&TL.validTicketDate('２０２６-１１-０５')==='2026-11-05');
ck('2 numeric/placeholder customer',()=>TL.normalizeTicket({customerId:101,category:'no_connection'})?.customerId==='101'&&TL.normalizeTicket({customerId:'n/a',category:'no_connection'})===null&&TL.normalizeTicket({customerId:true,category:'no_connection'})===null&&TL.normalizeTicket({customerId:'\u200b',category:'no_connection'})===null);
ck('3 enum variants',()=>{const t=TL.normalizeTicket({customerId:'C1',category:'No Connection',priority:'HIGH',status:'In Progress'});return t.category==='no_connection'&&t.priority==='high'&&t.status==='in_progress';});
ck('4 duplicate id collapse',()=>TL.normalizeTicketList([{id:'T-1',customerId:'C1',category:'slow_speed'},{id:' t-1 ',customerId:'C2',category:'slow_speed'},{id:'',customerId:'C3',category:'slow_speed'},{id:'',customerId:'C4',category:'slow_speed'}]).length===3);
ck('5 forge/placeholder text',()=>{const t=TL.normalizeTicket({customerId:'C1',category:'slow_speed',customerName:'A\nB\u202eC',assignee:'unknown',note:'-'});return t.customerName==='A B C'&&t.assignee===''&&t.note==='';});
ck('6 filter variants + update variant id/status',()=>{const l=[{id:'T-1',customerId:'C1',category:'slow_speed',status:'open'}];return TL.filterTicketList(l,{status:'Open',category:'Slow Speed'}).length===1&&TL.updateTicketStatus(l,' t-1 ','Closed')[0].status==='closed'&&TL.updateTicketAssignee(l,'T-1',' Saad  Khan ')[0].assignee==='Saad Khan';});
ck('7 csv formula + summary strict',()=>TL.ticketCsv([{id:'T1',customerId:'C1',category:'slow_speed',customerName:'=2+2',note:'\rX'}]).includes("'=2+2")&&!TL.ticketCsv([{id:'T1',customerId:'C1',category:'slow_speed',note:'a\rb'}]).includes('\r')&&TL.ticketSummaryText({open:true,total:'5'})==='0 open of 0 tickets'&&TL.ticketSummaryText({open:-2,total:Infinity})==='0 open of 0 tickets');
// complaint-tickets 8-14
ck('8 material variant/urdu/bool',()=>eq(CT.sanitizeTicketMaterial({key:'Patch_Cord',qty:'۲',amount:'۱٬۵۰۰'}),{key:'patch-cord',qty:2,amount:1500})&&CT.sanitizeTicketMaterial({key:'fiber',qty:true,amount:0})===null&&CT.sanitizeTicketMaterial({key:'fiber',qty:'0x10',amount:0})===null);
ck('9 id/customer/complaint canonical+dup',()=>{const l=CT.sanitizeTickets([{id:'tkt-0101',customerId:55,complaintId:'cmp-0102',faultPreset:'Fiber Cut / Splice Loss'},{id:'TKT-101',customerId:'C2'}]);return l.length===1&&l[0].id==='TKT-101'&&l[0].customerId==='55'&&l[0].complaintId==='CMP-102';});
ck('10 status/priority/preset/datetime variants',()=>{const t=CT.sanitizeTickets([{id:'TKT-101',customerId:'C1',status:'in_progress',priority:'urgent',faultPreset:'fiber cut / splice loss',createdAt:'۲۰۲۶-۱۱-۰۵T۱۰:۳۰',resolvedAt:'2026-02-30T10:00'}])[0];return t.status==='In Progress'&&t.priority==='Urgent'&&t.faultPreset==='Fiber Cut / Splice Loss'&&t.createdAt==='2026-11-05T10:30';});
ck('11 signal bool/hex/urdu',()=>{const t=CT.sanitizeTickets([{id:'TKT-101',customerId:'C1',signalBeforeDbm:true,signalAfterDbm:'-۲۰.۵'}])[0];return t.signalBeforeDbm===null&&t.signalAfterDbm===-20.5;});
ck('12 next id variant + counter urdu',()=>CT.nextTicketId([{id:'tkt-0150'}])==='TKT-151'&&CT.readTicketCounter({getItem:()=>'۱۵۱',setItem:()=>{}})===151&&CT.readTicketCounter({getItem:()=>'0x10',setItem:()=>{}})===null);
ck('13 create placeholder/variant',()=>{let threw=false;try{CT.createTicket({customerId:'C1',technician:'unknown',customFault:'x'},[]);}catch{threw=true;}const t=CT.createTicket({customerId:9,technician:' Saad  Khan ',customFault:'a\nb',priority:'urgent',complaintId:'cmp-0101'},[],new Date('2026-11-05T00:00:00Z'));return threw&&t.customerId==='9'&&t.technician==='Saad Khan'&&t.customFault==='a b'&&t.priority==='Urgent'&&t.complaintId==='CMP-101';});
ck('14 charge/stock variants',()=>{const t=CT.sanitizeTickets([{id:'TKT-101',customerId:'C1',status:'Resolved',chargePaid:true,chargePaidAt:'2026-02-30T10:00',chargePaymentId:' n/a ',stockSource:'Bag'}])[0];return t.chargePaidAt===''&&t.chargePaymentId===''&&t.stockSource==='bag';});
// sync 15-20
const tk=(o)=>({id:'TKT-101',customerId:'C1',complaintId:'CMP-101',technician:'Saad',status:'Open',createdAt:'2026-11-01T10:00',...o});
const cp=(o)=>({id:'CMP-101',customerId:'C1',customerName:'Fake One',issueCategory:'Fiber Cut',status:'Open',reportedAt:'2026-11-01T09:00',...o});
ck('15 linked variant complaint id',()=>SY.linkedTicketsForComplaint([tk({})],' cmp-0101 ').length===1);
ck('16 assign variant id no duplicate',()=>{const r=SY.assignTicketForComplaint([cp({})],[tk({})],'CMP-0101',{technician:'Saad'});return r.created===false&&r.tickets.length===1;});
ck('17 open unlinked variant link',()=>SY.openUnlinkedComplaints([cp({})],[tk({complaintId:'cmp-0101'})]).length===0);
ck('18 bulk technician placeholder/forge',()=>{let threw=false;try{SY.bulkAssignTicketsForComplaints([cp({})],[],' unknown ');}catch{threw=true;}const r=SY.bulkAssignTicketsForComplaints([cp({})],[],' Saad\nKhan ');return threw&&r.assigned[0].ticket.technician==='Saad Khan'&&eq(SY.collectTechnicianNames([tk({technician:'unknown'})]),[]);});
ck('19 material badge duplicate lines collapse',()=>{const r=SY.linkedTicketSummary([tk({status:'Resolved',stockDeducted:true,materialsUsed:[{key:'rj45',qty:2,amount:100},{key:'rj45',qty:2,amount:100}]})],'CMP-101');return r.materialBadge.items.length===1;});
ck('20 sync trigger variant + stamp variant',()=>{const r=SY.syncComplaintTicketLinks([cp({status:'Resolved',resolvedAt:'2026-11-02T10:00'})],[tk({})],{trigger:' Ticket '});const r2=SY.syncComplaintTicketLinks([cp({status:'Resolved',resolvedAt:'2026-11-02T10:00',resolvedViaTicketId:'tkt-0101'})],[tk({})],{trigger:'ticket'});return r.tickets[0].status==='Open'&&r2.complaints[0].status==='Open';});
