// Installation field-work JS batch — pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDispatchTicket, dispatchQueueList, buildDispatchQueue,
  completeVisitFromQueue, dispatchQueueCsv, dispatchQueueSummaryText,
  attachConnectionRecords, attachPartsNotes, groupQueueByMohalla,
  dispatchQueueHtml, validDispatchDate, daysDispatchWaiting,
} from '../dispatch-queue.js';
import {
  buildFieldDispatchBoard, buildZoneDispatchSummary, buildZoneDispatchUrl,
} from '../field-dispatch-board.js';
import {
  normalizeJobChecklistVisit, normalizeJobChecklistTemplate,
  normalizeJobChecklistTemplateList, upsertJobChecklistVisit,
  tickJobChecklistVisit, untickJobChecklistVisit, jobChecklistCsv,
  jobChecklistHtml, validJobChecklistDate,
} from '../job-checklist.js';
import {
  normalizeContractorVisitList, recordContractorVisit,
  addContractorVisitCorrection, contractorVisitCsv,
  contractorVisitContractors, validContractorVisitDate,
} from '../contractor-visit.js';

const job = (o = {}) => ({
  id: 'T1', customerId: 'C1', customerName: 'Fake One', mohalla: 'Barrian',
  category: 'no_connection', priority: 'urgent', status: 'open',
  reportedDate: '2026-12-01', assignee: 'Saad', note: '', ...o,
});
const visit = (o = {}) => ({
  id: 'V1', jobType: 'new-connection', visit: 'Fake visit',
  date: '2026-12-01', ticks: [], ...o,
});
const cvisit = (o = {}) => ({
  id: 'CV1', contractor: 'Fake Tech', date: '2026-12-01', job: 'Splice',
  customer: 'Fake One', segment: '', workDone: 'Done', charge: 1000,
  corrections: [], ...o,
});

test('1 numeric ticket/customer ids survive; numeric connection/parts attach', () => {
  const clean = normalizeDispatchTicket(job({ id: 7, customerId: 42 }));
  assert.equal(clean.id, '7');
  assert.equal(clean.customerId, '42');
  assert.equal(normalizeDispatchTicket(job({ customerId: 0 })).customerId, '0');
  assert.equal(normalizeDispatchTicket(job({ customerId: true })), null);
  const withConn = attachConnectionRecords([{ ...job(), customerId: '1' }],
    [{ customerId: 1, oltId: 'OLT-1' }]);
  assert.equal(withConn[0].connection.oltId, 'OLT-1');
  assert.equal(attachPartsNotes([job({ id: '7' })], [{ ticketId: 7, note: 'Ladder' }])[0].partsNote, 'Ladder');
});

test('2 category/priority/status spelling variants canonicalise', () => {
  const clean = normalizeDispatchTicket(job({
    category: 'No-Connection', priority: 'URGENT', status: 'Resolved',
  }));
  assert.deepEqual([clean.category, clean.priority, clean.status],
    ['no_connection', 'urgent', 'resolved']);
  assert.equal(dispatchQueueList([job({ status: 'RESOLVED' })]).length, 0);
  assert.equal(dispatchQueueList([job()], { statuses: ['OPEN'], category: 'NO_CONNECTION' }).length, 1);
  assert.equal(dispatchQueueList([job()], { category: 'bogus' }).length, 0);
});

test('3 Urdu-digit reported date and today read as ASCII', () => {
  assert.equal(validDispatchDate('۲۰۲۶-۱۲-۰۱'), '2026-12-01');
  assert.equal(daysDispatchWaiting(job({ reportedDate: '۲۰۲۶-۱۲-۰۱' }), '۲۰۲۶-۱۲-۱۱'), 10);
});

test('4 duplicate ticket id is one assignment in the queue', () => {
  assert.equal(buildDispatchQueue([job(), job()]).length, 1);
  assert.equal(buildDispatchQueue([job(), job({ id: 't1' })]).length, 1);
  assert.equal(buildDispatchQueue([job({ id: '' }), job({ id: '', customerId: 'C2' })]).length, 2);
});

test('5 complete: blank id no-op, terminal status cannot resurrect', () => {
  const blanks = [job({ id: '' }), job({ id: '', customerId: 'C2' })];
  assert.deepEqual(completeVisitFromQueue(blanks, '').map((j) => j.status), ['open', 'open']);
  assert.equal(completeVisitFromQueue([job({ status: 'closed' })], 'T1', 'open')[0].status, 'closed');
  assert.equal(completeVisitFromQueue([job({ status: 'resolved' })], 'T1', 'assigned')[0].status, 'resolved');
  assert.equal(completeVisitFromQueue([job({ status: 'resolved' })], 'T1', 'closed')[0].status, 'closed');
  assert.equal(completeVisitFromQueue([job({ id: 7 })], 7)[0].status, 'resolved');
});

test('6 dispatch CSV neutralises formulas and quotes CR', () => {
  const csv = dispatchQueueCsv(buildDispatchQueue([job({
    customerName: '=2+5', note: '@SUM(A1)', mohalla: 'Barrian\rX',
  })]));
  assert.ok(csv.includes("'=2+5"));
  assert.ok(csv.includes("'@SUM(A1)"));
  assert.ok(csv.includes('"Barrian\rX"') || csv.includes('Barrian X') || csv.includes('Barrian\rX'));
});

test('7 summary text never prints NaN/Infinity/boolean counts', () => {
  assert.equal(dispatchQueueSummaryText({ total: NaN, byPriority: { urgent: Infinity } }),
    '0 jobs in the dispatch queue');
  assert.equal(dispatchQueueSummaryText({ total: true, byPriority: { urgent: '2' } }),
    '0 jobs in the dispatch queue');
});

test('8 grouping/html tolerate malformed rows and bad numbering', () => {
  assert.equal(groupQueueByMohalla([null, job(), 'x']).length, 1);
  const html = dispatchQueueHtml([{ ...job(), waitingDays: true }], { startAt: -5 });
  assert.ok(html.includes('#1 '));
  assert.ok(html.includes('Waiting: not recorded'));
});

const cust = (o = {}) => ({
  id: 'cust-1', customerNumber: 1, name: 'Fake One', mohalla: 'BARRIAN',
  zone: '', archived: false, bills: [], ...o,
});
const complaint = (o = {}) => ({
  id: 'CMP-1', customerId: 'cust-1', customerName: 'Fake One', zone: 'Barrian',
  issueCategory: 'Fiber Cut', reportedAt: '2026-12-01T09:00', status: 'Open', ...o,
});

test('9 board: duplicate open item boards once', () => {
  const board = buildFieldDispatchBoard({ customers: [cust()] },
    { complaints: [complaint(), complaint()] });
  assert.equal(board.totalOpen, 1);
});

test('10 board: archived customer gets no complaint/ticket/install dispatch', () => {
  const gone = cust({ id: 'cust-2', name: 'Fake Gone', archived: true });
  const board = buildFieldDispatchBoard({ customers: [cust(), gone] }, {
    complaints: [complaint({ id: 'CMP-2', customerId: 'cust-2' })],
    tickets: [{
      id: 'TKT-1', customerId: 'cust-2', customerName: 'Fake Gone',
      faultPreset: 'Fiber Cut', priority: 'Normal', status: 'Open',
      createdAt: '2026-12-01T09:30',
    }],
    installRequests: [{
      id: 'REQ-1', requesterName: 'Fake Gone', customerId: 'cust-2',
      requestDate: '2026-12-01', amountPaid: 0, payMethod: 'cash', installDate: '',
    }],
  });
  assert.equal(board.totalOpen, 0);
});

test('11 board: duplicate customer row cannot replace the routed customer', () => {
  const board = buildFieldDispatchBoard(
    { customers: [cust(), cust({ archived: true, mohalla: 'GANGALL' })] },
    { complaints: [complaint()] });
  assert.equal(board.totalOpen, 1);
  assert.equal(board.zones[0].key, 'barrian');
});

test('12 board summary: newlines/bidi cannot forge worklist lines', () => {
  const summary = buildZoneDispatchSummary({
    label: 'Barrian\nForged',
    items: [null, { type: 'work', title: 'Pole\n• forged', detail: 'a\rb', id: 'PW-9' }],
  });
  assert.ok(!summary.includes('\n• forged'));
  assert.ok(summary.includes('Pole • forged'));
  assert.ok(summary.startsWith('🧰 *Barrian Forged'));
});

test('13 board: Urdu-digit phone routes direct; install phone shown ASCII', () => {
  const board = buildFieldDispatchBoard({ customers: [cust()] }, {
    installRequests: [{
      id: 'REQ-2', requesterName: 'Fake One', customerId: 'cust-1',
      requestDate: '2026-12-01', amountPaid: 0, payMethod: 'cash',
      installDate: '', phone: '۰۳۰۰۱۲۳۴۵۶۷',
    }],
  });
  assert.ok(board.zones[0].summary.includes('03001234567'));
  assert.ok(buildZoneDispatchUrl(board.zones[0], '۰۳۰۰ ۱۲۳۴۵۶۷')
    .startsWith('https://wa.me/923001234567?text='));
});

test('14 checklist: numeric id, case-variant job type/item canonicalise', () => {
  const clean = normalizeJobChecklistVisit(visit({ id: 9, jobType: 'New-Connection' }));
  assert.equal(clean.id, '9');
  assert.equal(clean.jobType, 'new-connection');
  const ticked = tickJobChecklistVisit([visit()], 'V1', 'Survey', 'Saad', '2026-12-01');
  assert.equal(ticked[0].ticks[0].item, 'survey');
  assert.equal(untickJobChecklistVisit(ticked, 'V1', 'SURVEY')[0].ticks.length, 0);
});

test('15 checklist: Urdu-digit dates; tick before visit date drops its date', () => {
  assert.equal(validJobChecklistDate('۲۰۲۶-۱۲-۰۱'), '2026-12-01');
  assert.equal(normalizeJobChecklistVisit(visit({ date: '۲۰۲۶-۱۲-۰۱' })).date, '2026-12-01');
  const ticked = tickJobChecklistVisit([visit()], 'V1', 'survey', 'Saad', '2020-01-01');
  assert.deepEqual(ticked[0].ticks, [{ item: 'survey', by: 'Saad', date: null }]);
});

test('16 checklist: case-duplicate template/items and double-submit refused', () => {
  assert.equal(normalizeJobChecklistTemplate({
    jobType: 'x', items: [{ id: 'Test', label: 'a' }, { id: 'test', label: 'b' }],
  }), null);
  assert.equal(normalizeJobChecklistTemplateList([
    { jobType: 'Custom', items: [{ id: 'a', label: 'A' }] },
    { jobType: 'custom', items: [{ id: 'b', label: 'B' }] },
  ]).length, 1);
  assert.equal(upsertJobChecklistVisit([visit()], visit({ id: 'V2' })).length, 1);
  assert.equal(upsertJobChecklistVisit([visit()], visit({ id: 'V2', visit: 'Other' })).length, 2);
});

test('17 checklist CSV formula/CR neutralised; HTML escapes single quote', () => {
  const csv = jobChecklistCsv([visit({ visit: '=2+5\rX' })]);
  assert.ok(csv.includes("\"'=2+5\rX\""));
  assert.ok(jobChecklistHtml([visit({ visit: "a'b" })]).includes('a&#39;b'));
});

test('18 contractor: numeric id, Urdu date/charge, plain-decimal charge only', () => {
  assert.equal(normalizeContractorVisitList([cvisit({ id: 5 })])[0].id, '5');
  assert.equal(validContractorVisitDate('۲۰۲۶-۱۲-۰۱'), true);
  assert.equal(normalizeContractorVisitList([cvisit({ charge: '۱۰۰۰' })])[0].chargeCents, 100000);
  assert.equal(normalizeContractorVisitList([cvisit({ charge: '0x10' })])[0].chargeCents, null);
  assert.equal(normalizeContractorVisitList([cvisit({ charge: '1e3' })])[0].chargeCents, null);
  assert.equal(normalizeContractorVisitList([cvisit({ charge: '3,000' })])[0].chargeCents, 300000);
  assert.equal(normalizeContractorVisitList([cvisit({ charge: '3000,50' })])[0].chargeCents, 300050);
});

test('19 contractor: unsafe charge never invents cents; double-submit refused', () => {
  assert.equal(normalizeContractorVisitList(
    [cvisit({ chargeCents: 9007199254740993 })])[0].chargeCents, null);
  assert.equal(normalizeContractorVisitList([cvisit({ charge: 1e20 })])[0].chargeCents, null);
  assert.equal(recordContractorVisit([cvisit()], cvisit({ id: 'CV2' })).length, 1);
  assert.equal(recordContractorVisit([cvisit()],
    cvisit({ id: 'CV2', workDone: 'Other work' })).length, 2);
});

test('20 contractor: correction guards, name identity, CSV formula', () => {
  assert.equal(addContractorVisitCorrection([cvisit()], 'CV1', '2020-01-01', 'old')[0]
    .corrections.length, 0);
  const once = addContractorVisitCorrection([cvisit()], 'CV1', '2026-12-02', 'Note');
  assert.equal(addContractorVisitCorrection(once, 'CV1', '2026-12-02', 'note')[0]
    .corrections.length, 1);
  assert.deepEqual(contractorVisitContractors([
    cvisit({ contractor: 'Fake  Tech' }), cvisit({ id: 'CV2', contractor: 'fake tech' }),
  ]), ['Fake Tech']);
  const csv = contractorVisitCsv([cvisit({ contractor: '=2+5', workDone: '@x' })]);
  assert.ok(csv.includes("\"'=2+5\""));
  assert.ok(csv.includes("\"'@x\""));
});
