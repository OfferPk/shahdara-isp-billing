// Installation complaint-ticket re-audit JS batch — 20 pins, pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as TL from '../ticket-log.js';
import * as CT from '../complaint-tickets.js';
import * as SY from '../complaint-ticket-sync.js';
const T = '\u0640';
const tk = (o) => ({ id:'TKT-101', customerId:'C1', complaintId:'CMP-101', technician:'Fake Saad', status:'Open', createdAt:'2026-11-01T10:00', ...o });
const cp = (o) => ({ id:'CMP-101', customerId:'C1', customerName:'Fake One', issueCategory:'Fiber Cut', status:'Open', reportedAt:'2026-11-01T09:00', ...o });
const getter = (base, key) => { const o = { ...base }; Object.defineProperty(o, key, { enumerable:true, get(){ throw new Error('boom'); } }); return o; };
const throws = (fn) => { try { fn(); return false; } catch { return true; } };
const cases = [
// ticket-log 1-7
['1 TL compound placeholder', () => TL.normalizeTicket({customerId:'(unknown)',category:'slow_speed'})===null
  && TL.normalizeTicket({customerId:'unknown customer',category:'slow_speed'})===null
  && TL.normalizeTicket({customerId:'not-set',category:'slow_speed'})===null
  && (()=>{const t=TL.normalizeTicket({customerId:'C1',category:'slow_speed',customerName:'N/A.',assignee:'(unknown)',note:'unknown note'});return t.customerName===''&&t.assignee===''&&t.note==='';})()],
['2 TL tatweel', () => { const t=TL.normalizeTicket({id:`T${T}-1`,customerId:`C${T}1`,category:'slow_speed',customerName:`Fake${T} One`,mohalla:`Ban${T}i`,assignee:`Fake${T} Saad`});
  return t.id==='T-1'&&t.customerId==='C1'&&t.customerName==='Fake One'&&t.mohalla==='Bani'&&t.assignee==='Fake Saad'
  && TL.filterTicketList([{id:'T-2',customerId:'C2',category:'slow_speed',mohalla:'Bani'}],{mohalla:`Ban${T}i`}).length===1; }],
['3 TL slash date', () => TL.validTicketDate('2026/11/05')==='2026-11-05'
  && TL.normalizeTicket({customerId:'C1',category:'slow_speed',reportedDate:'2026/11/05'}).reportedDate==='2026-11-05'
  && TL.wholeDaysBetweenTicketDates('2026/11/01','2026-11-05')===4
  && TL.validTicketDate('05.11.2026')===null],
['4 TL absurd year', () => TL.validTicketDate('9999-01-01')===null && TL.validTicketDate('2101-01-01')===null
  && TL.normalizeTicket({customerId:'C1',category:'slow_speed',reportedDate:'9999-01-01'}).reportedDate===null
  && TL.validTicketDate('2100-01-01')==='2100-01-01'],
['5 TL canonical id', () => TL.normalizeTicketList([{id:'T-001',customerId:'C1',category:'slow_speed'},{id:'t-1',customerId:'C2',category:'slow_speed'}]).length===1
  && TL.updateTicketStatus([{id:'T-001',customerId:'C1',category:'slow_speed',status:'open'}],'t - 1','closed')[0].status==='closed'
  && TL.updateTicketAssignee([{id:'T-1',customerId:'C1',category:'slow_speed'}],'T-001','Fake Saad')[0].assignee==='Fake Saad'],
['6 TL getter record', () => { const bad=getter({id:'T-9',customerId:'C9',category:'slow_speed'},'customerName');
  const l=[{id:'T-1',customerId:'C1',category:'slow_speed'},bad,{id:'T-2',customerId:'C2',category:'slow_speed'}];
  return TL.normalizeTicketList(l).length===2 && TL.ticketSummary(l).total===2 && TL.ticketCsv(l).includes('T-2'); }],
['7 TL punctuated enum', () => { const t=TL.normalizeTicket({customerId:'C1',category:'No connection.',priority:'(high)',status:'(in progress)'});
  return t.category==='no_connection'&&t.priority==='high'&&t.status==='in_progress'
  && TL.normalizeTicket({customerId:'C1',category:'bogus.'})===null
  && TL.filterTicketList([{id:'T-1',customerId:'C1',category:'slow_speed',status:'closed'}],{status:'closed.'}).length===1; }],
// complaint-tickets 8-15
['8 CT compound placeholder', () => CT.sanitizeTickets([{id:'TKT-101',customerId:'(unknown)'}]).length===0
  && CT.sanitizeTickets([{id:'TKT-101',customerId:'unknown customer'}]).length===0
  && (()=>{const t=CT.sanitizeTickets([{id:'TKT-101',customerId:'C1',technician:'(unknown)',note:'N/A.',customFault:'unknown fault',status:'Resolved',chargePaid:true,chargePaymentId:'not-set'}])[0];
     return t.technician===''&&t.note===''&&t.customFault===''&&t.chargePaymentId==='';})()],
['9 CT tatweel', () => { const t=CT.sanitizeTickets([{id:`TKT${T}-101`,customerId:`C${T}1`,customerName:`Fake${T} One`,technician:`Fake${T} Saad`,customFault:`fib${T}er`}])[0];
  return t.id==='TKT-101'&&t.customerId==='C1'&&t.customerName==='Fake One'&&t.technician==='Fake Saad'&&t.customFault==='fiber'
  && CT.ticketsForCustomer([{id:'TKT-101',customerId:'C1'}],`C${T}1`).length===1; }],
['10 CT slash datetime', () => { const t=CT.sanitizeTickets([{id:'TKT-101',customerId:'C1',createdAt:'2026/11/05T10:30',status:'Resolved',resolvedAt:'2026/11/06T11:00'}])[0];
  return t.createdAt==='2026-11-05T10:30'&&t.resolvedAt==='2026-11-06T11:00'; }],
['11 CT absurd year', () => { const t=CT.sanitizeTickets([{id:'TKT-101',customerId:'C1',createdAt:'9999-11-05T10:30',status:'Resolved',resolvedAt:'2101-11-06T11:00',chargePaid:true,chargePaidAt:'9999-11-07T11:00'}])[0];
  return t.createdAt===''&&t.resolvedAt===''&&t.chargePaidAt===''; }],
['12 CT canonical prefixed/customer', () => { const t=CT.sanitizeTickets([{id:'tkt - 0101',customerId:'C-001',complaintId:'cmp - 0101'}])[0];
  return t.id==='TKT-101'&&t.complaintId==='CMP-101'
  && CT.nextTicketId([{id:'tkt - 0150'}])==='TKT-151'
  && CT.ticketsForCustomer([{id:'TKT-101',customerId:'C-001'}],'c-1').length===1
  && CT.setTicketStatus([{id:'TKT-101',customerId:'C1'}],'tkt - 0101','In Progress')[0].status==='In Progress'; }],
['13 CT getter record/material', () => { const bad=getter({id:'TKT-109',customerId:'C9'},'technician');
  const l=CT.sanitizeTickets([{id:'TKT-101',customerId:'C1'},bad,{id:'TKT-102',customerId:'C2'}]);
  const mats=CT.sanitizeTicketMaterials([{key:'rj45',qty:1,amount:10},getter({key:'fiber',qty:1,amount:0},'qty')]);
  return l.length===2&&mats.length===1&&CT.buildTicketSummary([{id:'TKT-101',customerId:'C1'},bad]).total===1; }],
['14 CT punctuated enum/billing/stock', () => { const t=CT.sanitizeTickets([{id:'TKT-101',customerId:'C1',status:'Resolved.',priority:'(Urgent)',faultPreset:'(Fiber Cut / Splice Loss)',billingType:'Billed.',stockSource:'(bag)',materialsUsed:[{key:'rj45',qty:1,amount:100}]}])[0];
  return t.status==='Resolved'&&t.priority==='Urgent'&&t.faultPreset==='Fiber Cut / Splice Loss'&&t.billingType==='billed'&&t.billedAmount===100&&t.stockSource==='bag'
  && CT.sanitizeTickets([{id:'TKT-101',customerId:'C1',status:'bogus.',billingType:'bogus.'}])[0].status==='Open'; }],
['15 CT create/update/set punctuated+compound', () => throws(()=>CT.createTicket({customerId:'C1',technician:'(unknown)',customFault:'x'},[]))
  && (()=>{const t=CT.createTicket({customerId:'C1',technician:'Fake Saad',faultPreset:'(Fiber Cut / Splice Loss)',priority:'urgent.'},[],new Date('2026-11-05T00:00:00Z'));
     return t.faultPreset==='Fiber Cut / Splice Loss'&&t.priority==='Urgent';})()
  && CT.setTicketStatus([{id:'TKT-101',customerId:'C1'}],'TKT-101','in progress.')[0].status==='In Progress'
  && CT.updateTicket([{id:'TKT-101',customerId:'C1',technician:'Fake Saad'}],'TKT-101',{priority:'(urgent)',note:'(unknown)'} )[0].priority==='Urgent'],
// sync 16-20
['16 SY compound placeholder technician', () => throws(()=>SY.bulkAssignTicketsForComplaints([cp({})],[],'(unknown)'))
  && throws(()=>SY.bulkAssignTicketsForComplaints([cp({})],[],'unknown technician'))
  && JSON.stringify(SY.collectTechnicianNames([tk({technician:'(unknown)'}),tk({id:'TKT-102',technician:'unknown technician'})]))==='[]'],
['17 SY tatweel', () => SY.linkedTicketsForComplaint([tk({})],`CMP${T}-101`).length===1
  && JSON.stringify(SY.collectTechnicianNames([tk({technician:`Fake${T} Saad`}),tk({id:'TKT-102',technician:'Fake Saad'})]))==='["Fake Saad"]'],
['18 SY canonical spacing/stamp', () => SY.linkedTicketsForComplaint([tk({complaintId:'cmp - 0101'})],'cmp - 0101').length===1
  && SY.assignTicketForComplaint([cp({})],[tk({})],'cmp - 0101',{technician:'Fake Saad'}).created===false
  && SY.openUnlinkedComplaints([cp({})],[tk({complaintId:'cmp - 0101'})]).length===0],
['19 SY getter ticket/options', () => { const bad=getter(tk({id:'TKT-109'}),'technician');
  const opts={}; Object.defineProperty(opts,'trigger',{get(){throw new Error('boom');}});
  return SY.linkedTicketsForComplaint([tk({}),bad],'CMP-101').length===1
  && SY.collectTechnicianNames([tk({}),bad]).length===1
  && SY.syncComplaintTicketLinks([cp({})],[tk({})],opts).tickets.length===1; }],
['20 SY punctuated trigger/stamp/guard', () => { const r=SY.syncComplaintTicketLinks([cp({status:'Resolved',resolvedAt:'2026-11-02T10:00',resolvedViaTicketId:'(tkt - 0101)'})],[tk({})],{trigger:'ticket.'});
  const r2=SY.syncComplaintTicketLinks([cp({})],[tk({status:'Resolved',resolvedAt:'2026-11-02T10:00'})],{trigger:'(complaint)'});
  return r.complaints[0].status==='Open' && r2.complaints[0].syncReopenGuard==='TKT-101@2026-11-02T10:00'; }],
];
for (const [name, fn] of cases) test(name, () => assert.ok(fn()));
