import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDate, normalizeVersion, normalizeChanges, normalizeVersionEntry,
  normalizeVersionList, findVersionEntry, removeVersionEntry,
  versionsForVersion, versionHtml, versionCsv,
} from '../version-log.js';
import {
  PLANS_A_TO_Y, extractVersionPins, checkVersionConsistency,
  plansCompletionReport, evaluateReleaseGate, formatReleaseGateReport,
} from '../release-assurance.js';

const vl = (o = {}) => ({ id: 'VL-1', version: '1.11.0', date: '2026-11-03', changes: ['Faster bill list'], shopNote: 'Nothing new.', ...o });
const ALL = {
  versionConsistent: true, unitGate: 'pass', buildGate: 'pass', e2eGate: 'pass',
  changelogEntry: '1.11.0 changes', backupCompatNote: 'Backups restore cleanly.',
  plansCompleted: [...PLANS_A_TO_Y],
};

test('1 version-log placeholder id refused, numeric id folds', () => {
  assert.equal(normalizeVersionEntry(vl({ id: 'unknown' })), null);
  assert.equal(normalizeVersionEntry(vl({ id: 101 })).id, '101');
});
test('2 version-log year 0000 refused, Urdu-digit date and version fold', () => {
  assert.equal(normalizeDate('0000-11-03'), null);
  assert.equal(normalizeVersionEntry(vl({ date: '۲۰۲۶-۱۱-۰۳' })).date, '2026-11-03');
  assert.equal(normalizeVersion('۱.۱۱.۰'), '1.11.0');
});
test('3 version-log duplicate id case-variant once, find/remove canonical', () => {
  assert.equal(normalizeVersionList([vl(), vl({ id: 'vl-1', changes: ['Other'] })]).length, 1);
  assert.equal(findVersionEntry([vl()], 'vl-1').id, 'VL-1');
  assert.equal(removeVersionEntry([vl()], 'vl-1').length, 0);
});
test('4 version-log leading-zero version canonical, filter matches', () => {
  assert.equal(normalizeVersion('01.11.00'), '1.11.0');
  assert.equal(versionsForVersion([vl()], '01.11.0').length, 1);
});
test('5 version-log forge stripped, placeholder shop note dropped, double-space dedupe', () => {
  const e = normalizeVersionEntry(vl({ changes: ['Faster  bill list', 'Faster bill list'], shopNote: 'n/a' }));
  assert.deepEqual(e.changes, ['Faster bill list']);
  assert.equal(e.shopNote, '');
  assert.equal(normalizeVersionEntry(vl({ changes: ['Clear\u202E receipts\nnow'] })).changes[0], 'Clear receipts now');
});
test('6 version-log CSV formula neutralised, HTML single-quote escaped', () => {
  const csv = versionCsv([vl({ changes: ['=cmd'], shopNote: '@x' })]);
  assert.ok(csv.includes('"\'=cmd"'));
  assert.ok(versionHtml(vl({ shopNote: "it's" })).includes('it&#39;s'));
});
test('7 version-log technical filler plural and forge-split caught', () => {
  assert.equal(normalizeChanges(['Two PRs landed']), null);
  assert.equal(normalizeChanges(['Three commits today']), null);
  assert.equal(normalizeChanges(['mer\u200Bged the thing']), null);
});
test('8 release gate versionConsistent false-spellings never pass', () => {
  for (const v of ['false', 'no', 0, '0', 'off']) {
    const g = evaluateReleaseGate({ ...ALL, versionConsistent: v });
    assert.equal(g.ready, false, String(v));
    assert.ok(g.blockers.includes('version-consistency'), String(v));
  }
});
test('9 release gate status spelling folds', () => {
  assert.equal(evaluateReleaseGate({ ...ALL, unitGate: ' PASS ', buildGate: 'Pass' }).ready, true);
  const g = evaluateReleaseGate({ ...ALL, e2eGate: 'NOT_RUN' });
  assert.equal(g.checks.find((c) => c.id === 'e2e-gate').status, 'not-run');
});
test('10 plans lowercase/trim fold complete', () => {
  const r = plansCompletionReport(PLANS_A_TO_Y.map((l, i) => (i % 2 ? l.toLowerCase() : ` ${l} `)));
  assert.equal(r.complete, true);
});
test('11 pin extraction four-part/two-part/Urdu-digit stale caught', () => {
  assert.deepEqual(extractVersionPins('a.js?v=1.11.0.1'), ['1.11.0.1']);
  assert.deepEqual(extractVersionPins('a.js?v=1.11'), ['1.11']);
  const c = checkVersionConsistency({
    packageVersion: '1.11.0', appVersion: '1.11.0',
    files: [{ name: 'a.js', source: 'x?v=۱.۰.۰' }],
  });
  assert.equal(c.consistent, false);
  assert.equal(c.stalePins.length, 1);
});
test('12 placeholder changelog/backup note blocks READY', () => {
  assert.ok(evaluateReleaseGate({ ...ALL, changelogEntry: 'n/a' }).blockers.includes('changelog-entry'));
  assert.ok(evaluateReleaseGate({ ...ALL, backupCompatNote: 'unknown' }).blockers.includes('backup-compat-note'));
});
test('13 forged READY report refused, forge stripped', () => {
  const forged = formatReleaseGateReport({ ready: true, checks: [{ id: 'unit-gate', status: 'fail' }], blockers: ['unit-gate'] });
  assert.ok(forged.startsWith('Release gate: NOT READY'));
  const forged2 = formatReleaseGateReport({ ready: true, checks: [{ id: 'x\nREADY', status: 'bogus' }], blockers: [] });
  assert.ok(forged2.startsWith('Release gate: NOT READY'));
  assert.ok(!forged2.includes('x\nREADY'));
});
