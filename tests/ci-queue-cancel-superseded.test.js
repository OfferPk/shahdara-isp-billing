// CI queue fix steps 1+6 — cancel superseded PR runs + timeouts.
// Six parallel PR slots queue behind each other; a finisher rebase
// or pin redo pushes a new head, but the old head's queued/running
// jobs used to stay alive competing with the head that matters.
// The concurrency group is per PR and cancel-in-progress applies
// to pull_request runs only, so push runs on main keep their
// per-merge evidence. Job content and the merge gate are
// untouched: test still runs the full unit gate, e2e still runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ci = fs.readFileSync(
  new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');

test('CI-queue-1: concurrency group is per pull request', () => {
  assert.match(ci, /^concurrency:$/m);
  assert.ok(ci.includes(
    'group: ci-${{ github.event.pull_request.number || github.ref }}'));
});

test('CI-queue-2: superseded PR runs cancel, push runs do not', () => {
  assert.ok(ci.includes(
    "cancel-in-progress: ${{ github.event_name == 'pull_request' }}"));
});

test('CI-queue-3: both jobs carry a timeout instead of the 6h default', () => {
  // test stays 30; e2e is 90 — 169 specs x 2 projects serial
  // outgrew 30 and was cancelled at the limit on main itself.
  assert.equal((ci.match(/^\s+timeout-minutes: 30$/gm) || []).length, 1);
  assert.equal((ci.match(/^\s+timeout-minutes: 90$/gm) || []).length, 1);
});

test('CI-queue-4: test job content unchanged (full unit gate + build)', () => {
  assert.ok(ci.includes('node scripts/test-gate.mjs unit'));
  assert.ok(ci.includes('npm run build'));
  assert.ok(ci.indexOf('npm ci') < ci.indexOf('test-gate'));
});

test('CI-queue-5: e2e job still present with its gate', () => {
  assert.match(ci, /^ {2}e2e:$/m);
  assert.ok(ci.includes('node scripts/test-gate.mjs e2e'));
});

test('CI-queue-6: e2e spec files parallelise across CI workers', () => {
  const config = fs.readFileSync(
    new URL('../playwright.config.mjs', import.meta.url), 'utf8');
  assert.ok(config.includes('workers: process.env.CI ? 4 : 1'),
    'CI runs 4 workers — serial outgrew the 90-minute bound');
  assert.ok(config.includes('fullyParallel: false'),
    'tests inside one file stay serial');
});
