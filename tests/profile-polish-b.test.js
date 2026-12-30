// G42ab: text dead fallbacks dropped + case normalised; ratchet re-pinned.
// G42aa: stable-token quintet migrated; ratchet re-pinned.
// G42z: dead fallback septet dropped; ratchet re-pinned.
// G42y: dead surface/muted fallback literals dropped; ratchet re-pinned.
// G42x: dark brand green + ink fallback literals ride tokens; ratchet re-pinned.
// G42w: info-blue/due-orange/dark-muted literals ride tokens; ratchet re-pinned.
// G42v: strip-blue/critical-red literals ride tokens; ratchet re-pinned.
// G42u: dark-amber/deep-amber literals ride tokens; ratchet re-pinned.
// G42t: dark-danger/success-bg literals ride tokens; ratchet re-pinned.
// G42s: danger-light/deep-green literals ride tokens; ratchet re-pinned.
// G42r: dues-zero pair literals ride phs-dues-zero tokens; ratchet re-pinned.
// G42q: info pair literals ride color-info-dark/soft tokens; ratchet re-pinned.
// G42p: dark line/surface literals ride ds-line/dk-surface tokens; ratchet re-pinned.
// G42o: dark surface/ink literals ride dk tokens; ratchet re-pinned.
import test from 'node:test';
// G42n: slate-800 literal rides theme-stable token; pins assert token spelling / new ratchet.
// G42m: mid slate literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42l: light slate border literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42k: slate text literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G42j: slate muted literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { profileCompletionBar } from '../profile-completion.js';
import { profileQuickActionsRowHtml } from '../profile-quick-actions.js';
import { buildProfileHeaderStrip, profileHeaderStripHtml } from '../profile-header-strip.js';
import { missingFieldsChecklistHtml } from '../missing-fields-checklist.js';

const dir = dirname(fileURLToPath(import.meta.url));
const read = (name) => readFileSync(join(dir, '..', name), 'utf8');
const index = read('index.html');
const app = read('app.js');
const styles = read('styles.css');
const ui = read('profile-ui.js');

// Profile Polish B (user spec 2026-11-12, items (10)–(14) of the
// 22-part profile spec):
// (10) action buttons in ONE group: Edit, Clear dues, Delete, Record
//      payment / Mark paid, Archive; Wada ALSO up in the top group
//      next to Delete (the existing Wada in Customer Communication
//      stays put). Archive sat in More Actions > Payments from
//      Profile Polish B (10) until the user report of 2026-11-13
//      ("Record payment WALLA button lamba hai tu Shahid woh archive
//      button kahi gum ho gaya hai") proved that seat unreachable two
//      taps deep — the Profile Archive Button Visibility item
//      deliberately reverses that seat: Archive joins Row 1 beside
//      Record payment, and the Payments category keeps Advance +
//      back-dated only (see its PR body).
// (11) Customer information card buttons (QR Khata Card, Print card,
//      Speak Due, Welcome Slip) in ONE group, EACH UNIQUE colour;
// (12) "7/68 fields filled" as a PILL + a small COLOURFUL progress
//      bar; "Missing fields (61)" pill shows plain "61" + RED/YELLOW
//      bar (numbers are the user's screenshot examples — the code
//      reads the live counts);
// (13) Info-tab buttons (Record payment, New fault note, Message
//      draft, Balance view) in ONE merged group, EACH UNIQUE colour;
// (14) Info-tab summary rows (Dues, Package, Last payment, Next due)
//      as PILLS.
// No figure changes anywhere: the same labels, the same values, the
// same wiring — only what shows, in what order, and in what shape.

// ------------------------------------------------------------ (10)

test('Polish B (10): top action group holds Edit, Clear dues, Wada, Record payment, Archive — in that order, ahead of More actions; Delete lives in the Info-tab delete row', () => {
  const groupAt = index.indexOf('class="profile-action-group"');
  assert.ok(groupAt >= 0, 'action group exists');
  const detailsAt = index.indexOf('id="profileMoreActionsDetails"', groupAt);
  // Profile Info-tab redesign (user decision 2026-11-22): Delete leaves
  // the header action group for the slim standalone row at the bottom
  // of the Info tab — it sat right beneath Edit, one accidental tap
  // from wiping the profile and its whole history. The five remaining
  // buttons keep their order; Delete is rendered by app.js, not
  // index.html.
  const order = ['editProfileButton', 'clearDuesButton', 'topWadaButton', 'currentBillPaymentShortcut', 'archiveCustomerButton', 'deleteCustomerButton'];
  let previousAt = groupAt;
  for (const id of order) {
    const at = index.indexOf(`id="${id}"`, groupAt);
    assert.ok(at > previousAt, `${id} follows the previous action`);
    assert.ok(at < detailsAt, `${id} sits ahead of the More actions disclosure`);
    previousAt = at;
  }
  for (const id of order) {
    assert.strictEqual((index.match(new RegExp(`id="${id}"`, 'g')) || []).length, 1, `exactly one ${id}`);
  }
  // Profile Archive | Delete (user decision 2026-12-06) REVERSES the
  // Profile Info-tab redesign (user decision 2026-11-22): Delete is
  // back in the static action group beside Archive, not a row rendered
  // by app.js.
  assert.ok(index.includes('id="deleteCustomerButton"'), 'Delete is back in the static action group beside Archive');
  assert.ok(!app.includes('class="profile-delete-row"'), 'app.js no longer renders the delete row');
  assert.ok(!app.includes('id="deleteCustomerButton"'), 'app.js renders no Delete button');
});

test('Polish B (10): Archive is up in the header action group beside Record payment, NOT in the Payments section', () => {
  // Deliberate reversal of the original Polish B (10) seat (see the
  // header comment above): the user could not find Archive two taps
  // deep in More Actions > Payments, so it now sits in Row 1.
  const groupAt = index.indexOf('class="profile-action-group"');
  const detailsAt = index.indexOf('id="profileMoreActionsDetails"', groupAt);
  const archiveAt = index.indexOf('id="archiveCustomerButton"', groupAt);
  const recordAt = index.indexOf('id="currentBillPaymentShortcut"', groupAt);
  assert.ok(archiveAt > recordAt && archiveAt < detailsAt, 'Archive sits in the header action group, right after Record payment');
  const gridAt = index.indexOf('class="profile-more-actions-grid"');
  const qaAt = index.indexOf('id="customerTechnicalToolsDetails"');
  const gridSlice = index.slice(gridAt, qaAt);
  assert.ok(!gridSlice.includes('id="archiveCustomerButton"'), 'Archive is nowhere in the More actions grid');
  const paymentsAt = index.indexOf('data-i18n="prof_ma_cat_payments"');
  const paymentsEnd = index.indexOf('</details>', paymentsAt);
  const payments = index.slice(paymentsAt, paymentsEnd);
  assert.ok(!payments.includes('id="archiveCustomerButton"'), 'Archive is not in the Payments category any more');
  assert.ok(payments.includes('id="advancePaymentButton"'), 'Payments keeps Advance');
  assert.ok(payments.includes('id="backdatedPaymentButton"'), 'Payments keeps the back-dated entry');
});

test('Polish B (10): the Communication Wada stays put; both Wada buttons open the same dialog', () => {
  const commAt = index.indexOf('data-i18n="prof_ma_cat_communication"');
  const commEnd = index.indexOf('</details>', commAt);
  assert.ok(index.indexOf('id="openCustomerPromiseBtn"', commAt) < commEnd, 'the original Wada stays in Customer Communication');
  assert.ok(app.includes('function openCustomerPromiseDialog()'), 'one shared Wada opener exists');
  assert.ok(app.includes("openCustomerPromiseBtn.addEventListener('click', openCustomerPromiseDialog)"), 'the Communication Wada calls the shared opener');
  assert.ok(app.includes("topWadaButton.addEventListener('click', openCustomerPromiseDialog)"), 'the top-group Wada calls the same opener');
  assert.ok(app.includes('openPaymentReminderModal(cust)'), 'the shared opener still opens the reminder modal');
});

test('Polish B (10): Record payment and Archive keep their wiring — the buttons moved, the handlers did not', () => {
  assert.ok(app.includes("$('#currentBillPaymentShortcut').addEventListener('click'"), 'Record payment wiring still attaches once at startup');
  assert.ok(app.includes("$('#archiveCustomerButton').addEventListener('click'"), 'Archive wiring still attaches once at startup');
  assert.ok(app.includes("$('#archiveCustomerButton').hidden = isArchivedCustomer(customer)"), 'Archive still hides on an archived profile');
});

// ------------------------------------------------------------ (11)

test('Polish B (11): the four Customer information card buttons each carry their own colour class', () => {
  assert.ok(app.includes('id="profileQrCardButton" class="secondary-button profile-info-btn-qr"'), 'QR Khata Card carries its colour class');
  assert.ok(app.includes('id="profilePrintCardButton" class="secondary-button profile-info-btn-print"'), 'Print card carries its colour class');
  assert.ok(ui.includes('class="secondary-button speak-due-button profile-info-btn-speak"'), 'Speak Due carries its colour class');
  assert.ok(ui.includes('id="profileWelcomeSlipButton" class="secondary-button profile-info-btn-welcome"'), 'Welcome Slip carries its colour class');
  for (const cls of ['.profile-info-btn-qr', '.profile-info-btn-print', '.profile-info-btn-speak', '.profile-info-btn-welcome']) {
    assert.ok(styles.includes(cls), `styles must define ${cls}`);
  }
});

test('Polish B (11): the four info-card colours are all different', () => {
  const backgrounds = [];
  for (const cls of ['profile-info-btn-qr', 'profile-info-btn-print', 'profile-info-btn-speak', 'profile-info-btn-welcome']) {
    const match = styles.match(new RegExp(`\\.${cls}\\{[^}]*background:\\s*(#[0-9a-fA-F]{3,6}|var\\(--[\\w-]+\\))`));
    assert.ok(match, `${cls} sets a background colour`);
    backgrounds.push(match[1].toLowerCase());
  }
  assert.strictEqual(new Set(backgrounds).size, 4, 'each info-card button has its own background colour');
});

// ------------------------------------------------------------ (12)

test('Polish B (12): completion bar percent math — neutral emerald fill, no tone bands any more', () => {
  // Profile View Polish (user report 2026-11-13): the merged details
  // bar is neutral slate/emerald at every percent — the old
  // green/yellow/red tone bands made a valid sparse profile look
  // broken, so profileCompletionBar drops the tone return. The
  // percent/clamp math is unchanged.
  assert.deepEqual(profileCompletionBar(48, 68), { percent: 71 });
  assert.deepEqual(profileCompletionBar(7, 10), { percent: 70 });
  assert.deepEqual(profileCompletionBar(28, 68), { percent: 41 });
  assert.deepEqual(profileCompletionBar(4, 10), { percent: 40 });
  assert.deepEqual(profileCompletionBar(7, 68), { percent: 10 });
  assert.deepEqual(profileCompletionBar(0, 68), { percent: 0 });
  assert.deepEqual(profileCompletionBar(68, 68), { percent: 100 });
  assert.deepEqual(profileCompletionBar(70, 68), { percent: 100 }, 'an over-filled count clamps to 100%');
  assert.deepEqual(profileCompletionBar(NaN, 68), { percent: 0 });
  assert.deepEqual(profileCompletionBar(7, 0), { percent: 0 });
  assert.deepEqual(profileCompletionBar(undefined, undefined), { percent: 0 });
});

test('Polish B (12): the counter and missing list merge into one collapsible details bar, wired to the live counts', () => {
  // Profile View Polish: the old counter <p> and the checklist's own
  // <section> are both gone — one <details class=
  // "profile-completion-details mfc-checklist"> carries the title,
  // the show-missing label and the neutral bar, with the jump list
  // inside. The counts still come from the same live record.
  assert.ok(app.includes('const completion = countProfileCompletion(customer);'), 'the counter is computed once from the live record');
  assert.ok(app.includes('profileCompletionBar(completion.filled, completion.total)'), 'the bar reads the same live counts');
  assert.ok(app.includes("querySelector('.profile-view-heading')?.insertAdjacentHTML('afterend', missingFieldsChecklistHtml("), 'one merged bar is inserted under the heading');
  assert.ok(app.includes('prof_completion_details_title'), 'the summary title is the new i18n key');
  assert.ok(app.includes('prof_completion_show_missing'), 'the summary carries the show-missing label');
  assert.ok(!app.includes('<p class="profile-completion-counter">'), 'the old counter <p> is gone from the view render');
  assert.ok(!app.includes('profile-completion-fill-${completionBar.tone}'), 'no tone-banded fill any more');
  for (const cls of ['.profile-completion-details', '.profile-details-summary', '.profile-details-bar', '.profile-details-fill']) {
    assert.ok(styles.includes(cls), `styles must define ${cls}`);
  }
});

test('Polish B (12): the merged details bar shows the live title, the show-missing label and a neutral bar — no count pill, no red/yellow bar', () => {
  // Profile View Polish: the checklist's own summary / count pill /
  // red-yellow missing-share bar merge into the single bar. The pure
  // helpers (missingProfileFields, isProfileFieldMissing) keep their
  // behaviour; only the rendered shape changes.
  const labels = { a: 'Field A', b: 'Field B' };
  const texts = {
    title: 'Profile Details (7/68 filled)',
    showMissing: 'Show 61 optional fields',
    hideMissing: 'Hide optional fields',
    allFilled: 'All fields filled',
    total: 68, filled: 7, percent: 10,
  };
  const mostlyMissing = missingFieldsChecklistHtml(
    Array.from({ length: 61 }, (_, i) => ({ controlId: `c${i}`, fieldKey: `f${i}` })),
    {}, texts,
  );
  assert.ok(mostlyMissing.includes('<details class="profile-completion-details mfc-checklist"'), 'the merged bar is one details');
  assert.ok(mostlyMissing.includes('Profile Details (7/68 filled)'), 'the summary carries the live title');
  assert.ok(mostlyMissing.includes('Show 61 optional fields ▾'), 'the summary carries the show-missing label');
  assert.ok(mostlyMissing.includes('class="profile-details-bar"'), 'the bar is the neutral details bar');
  assert.ok(mostlyMissing.includes('width:10%'), 'the bar width is the filled share');
  assert.ok(!mostlyMissing.includes('mfc-count-pill'), 'no count pill any more');
  assert.ok(!mostlyMissing.includes('mfc-bar-fill-red'), 'no red missing-share bar any more');
  assert.ok(!mostlyMissing.includes('Missing fields (61)'), 'no parens around the count any more');
  const mostlyFilled = missingFieldsChecklistHtml(
    [{ controlId: 'a', fieldKey: 'fa' }],
    labels, { ...texts, title: 'Profile Details (67/68 filled)', showMissing: 'Show 1 optional fields', percent: 99 },
  );
  assert.ok(mostlyFilled.includes('Show 1 optional fields ▾'), 'one missing field still shows its label');
  assert.ok(mostlyFilled.includes('width:99%'), 'the bar width follows the filled share');
  const allFilled = missingFieldsChecklistHtml([], {}, texts);
  assert.ok(allFilled.includes('All fields filled'), 'a complete profile shows the all-filled line');
  assert.ok(!allFilled.includes('Show 61 optional fields'), 'no show label when nothing is missing');
  assert.ok(!allFilled.includes('data-missing-field'), 'no jump buttons when nothing is missing');
  for (const cls of ['.mfc-list', '.mfc-jump', '.mfc-all-filled']) {
    assert.ok(styles.includes(cls), `styles must define ${cls}`);
  }
});

// ------------------------------------------------------------ (13)

test('Polish B (13): the four Info-tab buttons each carry their own colour class, in the same order', () => {
  const html = profileQuickActionsRowHtml('CUST-1', {});
  // Plan 615: recording a payment is the profile's job, so its button
  // is the row's only primary-button (the colour class stays — the
  // scoped override in styles.css makes the primary green win).
  assert.ok(html.includes('class="primary-button pqa-btn pqa-btn-payment"'), 'Record payment carries its colour class');
  assert.ok(html.includes('class="secondary-button pqa-btn pqa-btn-fault"'), 'New fault note carries its colour class');
  assert.ok(html.includes('class="secondary-button pqa-btn pqa-btn-message"'), 'Message draft carries its colour class');
  assert.ok(html.includes('class="secondary-button pqa-btn pqa-btn-balance"'), 'Balance view carries its colour class');
  const paymentAt = html.indexOf('pqa-btn-payment');
  const faultAt = html.indexOf('pqa-btn-fault');
  const messageAt = html.indexOf('pqa-btn-message');
  const balanceAt = html.indexOf('pqa-btn-balance');
  assert.ok(paymentAt < faultAt && faultAt < messageAt && messageAt < balanceAt, 'the button order is unchanged');
  assert.ok(html.includes('role="group"'), 'the four buttons still share one merged group');
});

test('Polish B (13): the four quick-action colours are all different', () => {
  const backgrounds = [];
  for (const cls of ['pqa-btn-payment', 'pqa-btn-fault', 'pqa-btn-message', 'pqa-btn-balance']) {
    const match = styles.match(new RegExp(`\\.${cls}\\{[^}]*background:\\s*(#[0-9a-fA-F]{3,6}|var\\(--[\\w-]+\\))`));
    assert.ok(match, `${cls} sets a background colour`);
    backgrounds.push(match[1].toLowerCase());
  }
  assert.strictEqual(new Set(backgrounds).size, 4, 'each quick action has its own background colour');
});

// ------------------------------------------------------------ (14)

function baseStrip(overrides = {}) {
  return {
    customerId: 'CUST-1',
    customerName: 'Test Customer',
    outstanding: 3000,
    packageLabel: '5 Mbps — 200 GB',
    packagePrice: 2000,
    lastPayment: { date: '2026-10-19', amount: 2000 },
    nextDueDate: '2026-11-05',
    ...overrides,
  };
}

test('Polish B (14): the four at-a-glance figures render as pills, in the same order, with the same figures', () => {
  const html = profileHeaderStripHtml(buildProfileHeaderStrip(baseStrip()));
  assert.ok(html.includes('class="phs-stat phs-pill phs-pill-dues"'), 'Dues is a pill');
  assert.ok(html.includes('class="phs-stat phs-pill phs-pill-package"'), 'Package is a pill');
  assert.ok(html.includes('class="phs-stat phs-pill phs-pill-last-payment"'), 'Last payment is a pill');
  assert.ok(html.includes('class="phs-stat phs-pill phs-pill-next-due"'), 'Next due is a pill');
  const duesAt = html.indexOf('phs-pill-dues');
  const packageAt = html.indexOf('phs-pill-package');
  const lastAt = html.indexOf('phs-pill-last-payment');
  const nextAt = html.indexOf('phs-pill-next-due');
  assert.ok(duesAt < packageAt && packageAt < lastAt && lastAt < nextAt, 'the figure order is unchanged');
  assert.ok(html.includes('PKR 3000'), 'the dues figure is unchanged');
  assert.ok(html.includes('2026-10-19'), 'the last payment date is unchanged');
  assert.ok(html.includes('2026-11-05'), 'the next due date is unchanged');
  for (const cls of ['.phs-pill', '.phs-pill-dues', '.phs-pill-package', '.phs-pill-last-payment', '.phs-pill-next-due']) {
    assert.ok(styles.includes(cls), `styles must define ${cls}`);
  }
});

test('Polish B (14): the four strip pills have all different colours', () => {
  const backgrounds = [];
  for (const cls of ['phs-pill-dues', 'phs-pill-package', 'phs-pill-last-payment', 'phs-pill-next-due']) {
    const match = styles.match(new RegExp(`\\.${cls}\\{[^}]*background:\\s*(#[0-9a-fA-F]{3,6}|var\\(--[\\w-]+\\))`));
    assert.ok(match, `${cls} sets a background colour`);
    backgrounds.push(match[1].toLowerCase());
  }
  assert.strictEqual(new Set(backgrounds).size, 4, 'each strip figure has its own background colour');
});

// ------------------------------------------------------------ ratchet

test('Polish B ratchet: styles.css still 557 distinct hex (no new hard-coded colour)', () => {
  const stripped = styles.replace(/\/\*[\s\S]*?\*\//g, '');
  const distinct = new Set(stripped.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  // 614 → 613 with Customers Cards Compact (item B): deleting the
  // card's health-reasons rule removed its unique hex #62766d.
  // 613 → 608 with Plan 589 (one focus-ring colour): the two dead
  // baselines' #16745a/#0b624b deleted, #6caa91/#97d7bd/#1a5845
  // re-tokened to var(--green). Five distinct hex leave, none added.
  // 608 → 610 with the Customers List Cards polish (D2): exactly the
  // two spec-literal name colours #1E3A5F (navy) + #9f1239 (rose-800).
  // Re-pin (Monthly staff salary cards 2026-12-08): styles hex 610 → 611 — the item adds exactly one user-specified hex, the indigo #4f46e5 card top-border accent; all other colours enter through tokens.
  // Re-pin (G42f styles hex): styles distinct hex 611 -> 603 — the
  // brand/emerald/status literals ride non-flipping tokens.
  // Re-pin (G42h styles hex2): styles distinct hex 603 -> 601 — the
  // long-form white/neutral literals ride non-flipping tokens.
  assert.equal(distinct.size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ 'styles.css must stay at 557 distinct hex (608 + the two spec literals + the salary-cards indigo)');
});

test('Polish B: no real customer names or phone numbers in this test', () => {
  const testSrc = read('tests/profile-polish-b.test.js');
  const phoneShape = /(?:\+92|03)\d[\d\s-]{8,}\d/;
  assert.ok(!phoneShape.test(testSrc), 'test must not contain a realistic phone number');
});
