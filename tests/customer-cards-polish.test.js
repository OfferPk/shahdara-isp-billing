// G42aa: stable-token quintet migrated; ratchet re-pinned.
// Customer Cards Compact (item B, user request 2026-11-14): this
// file's pins moved with the card. The Customer N pill and the two
// metrics boxes are GONE — the header is a [#N] badge + bold name,
// the figures live in condensed pills (Lifetime / tenure / health),
// and the card gains ONE new control set, the §3 action row
// [Call | Collect | Full Profile]. The geometry the polish must
// NOT move now lives in the pill rules (shared padding/radius,
// flex-start rows, no dead middle). The avatar removal below and
// the no-service-toggle rule are unchanged.
//
// Customer Card Polish (user request 2026-11-12): the 44px avatar is
// REMOVED from the card — the user asked for no DP, "abhi k lye" (for
// now). The avatar CSS rule stays only because its #245e4c is counted
// in the §8.9 610-hex pin; the markup must carry no avatar at all.
//
// Fixtures are generic placeholders only — no real customer data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = (file) => readFileSync(path.join(__dirname, '..', file), 'utf8');
const app = read('app.js');
const styles = read('styles.css');
const tokens = read('tokens.css');

const cardStart = app.indexOf('function customerCardMarkup(');
assert.ok(cardStart > -1, 'customerCardMarkup exists');
const cardEnd = app.indexOf('\n}\n', cardStart);
const card = app.slice(cardStart, cardEnd);

test('polish: card avatar is removed — no DP tile in the card markup', () => {
  // Customer Card Polish (user decision 2026-11-12): no DP on the
  // Customers list cards (and none in the profile header either).
  assert.ok(!card.includes('<span class="avatar"'), 'no avatar tile in the card template');
  assert.ok(!card.includes('initials(customer.name)'), 'no initials rendered on the card');
});

test('polish: card name is 15px via the --text-card-name token', () => {
  // Customers List Cards polish: the name drops 14.5px -> 15px (spec
  // text-[15px], parent D2). Same token, same bold weight, no
  // input-box look.
  assert.match(tokens, /--text-card-name: 15px;/, 'token is 15px');
  // Customers Cards Compact retired the name PILL with the Customer N
  // pill: the name is a plain bold span (flex:1) — same token,
  // same bold weight, no input-box look.
  assert.match(
    styles,
    /\.customer-card-name \{[^}]*font-size: var\(--text-card-name\);/s,
    'card name uses the token, not a literal size'
  );
  assert.ok(!styles.includes('.customer-name-pill'), 'no name-pill rule left');
});

test('polish: [#N] badge keeps the ID-pill rotation (Customer N pill removed)', () => {
  // Customers Cards Compact (B §1): the `Customer N` pill is gone —
  // the header carries a compact [#N] badge in the SAME .customer-id-pill
  // span (same rotation class from customerIdPillClass, '' when the
  // record has no number). The cust_card_customer_number key is deleted.
  assert.ok(!card.includes("t('cust_card_customer_number'"), 'Customer N key is gone from the card');
  assert.match(
    card,
    /<span class="customer-id-pill(\$\{idPillClass \? ` \$\{idPillClass\}` : ''\})?">#\$\{escapeHtml\(String\(customer\.customerNumber\)\)\}<\/span>/,
    'number text wrapped in the [#N] badge span'
  );
  assert.match(styles, /\.customer-id-pill \{[^}]*border: 1px solid var\(--ds-line\);/s, 'pill border token');
  assert.match(styles, /\.customer-id-pill \{[^}]*background: var\(--ds-nested\);/s, 'pill background token');
  assert.match(styles, /\.customer-id-pill \{[^}]*border-radius: var\(--radius-pill\);/s, 'pill is round');
});

test('polish: condensed pills replace the metrics boxes (same figures, pill geometry)', () => {
  // Customers Cards Compact (B1) deleted the two stat boxes with the
  // whole .customer-card-stat rule set. Lifetime + tenure + health now
  // live in condensed pills in one flex-start row (B2 — no dead
  // middle). The pills reuse the palette already in the file: the
  // neutral meta/health pills take the ds tokens, the coloured pills
  // take the health/status hex already present (no new hex — the 610
  // ratchet is the backstop). Round 2: the meta-pills become ONE
  // muted text line (.customer-card-meta-line) — the meta-pill rule
  // is deleted, and the line carries the muted #475569 text.
  assert.ok(!styles.includes('.customer-card-stat'), 'stat-box rules are gone with the boxes');
  assert.match(styles, /\.customer-card-pill-row \{[^}]*justify-content: flex-start;/s, 'pill rows are adjacent, never space-between');
  assert.ok(!styles.includes('.customer-card-meta-pill'), 'meta-pill rule is gone from styles.css (Round 2 D7/D8)');
  assert.match(styles, /\.customer-card-meta-line \{[^}]*color: var\(--color-slate-600\);/s, 'muted line uses the existing muted grey (G42k token)');
  assert.match(styles, /\.customer-card-lifetime-pill \{[^}]*background: var\(--color-paid-bg\);/s, 'lifetime pill reuses the received green');
  assert.match(styles, /\.customer-card-tenure-pill \{[^}]*background: var\(--color-partial-bg\);/s, 'tenure pill reuses the status blue (G14i6 partial name)');
  assert.match(
    styles,
    /\.customer-card-health-pill\.health-score-high \{[^}]*background: var\(--color-paid-bg\);/s,
    'health pill takes the score-band colours'
  );
});

test('polish: paid-up cards get ＋ Additional on the health row; free/archived cards get no button at all', () => {
  // ROUND 2 REVERSAL (parent D1/D2, user request 2026-11-17): Sharafat
  // 28's paid-up row is deleted. The ＋ Additional button now rides
  // on the HEALTH row (moved out of the outer <button> into
  // .customer-card-rows, next to the Health pill) as a 24px micro-pill
  // — for paid-up AND owed cards alike, so a paid-up customer can
  // still get an additional amount added from the card. The button
  // reuses additionalButton as-is (same dialog wiring, same
  // additional-pending-btn class), and it is gated on canAddPending
  // so FREE/archived cards render NO button at all.
  assert.ok(!card.includes('canAddPending && outstanding.totalCents === 0'), 'the paid-up row branch is deleted');
  const healthRowAt = card.indexOf('customer-card-pill-row--spread');
  assert.ok(healthRowAt > -1, 'health row exists in the card template');
  const healthRow = card.slice(healthRowAt, card.indexOf('customer-card-actions'));
  assert.ok(healthRow.includes('${additionalButton}'), 'the health row interpolates the Additional button');
  assert.ok(healthRow.includes('customer-card-health-pill'), 'the health row carries the Health pill beside it');
  const outBranch = card.slice(card.indexOf('${outstanding.totalCents > 0 ?'), card.indexOf('customer-card-actions'));
  assert.ok(!outBranch.includes('${additionalButton}'), 'the Outstanding row no longer carries the button');
  // In the paid-up case totalCents === 0 implies manualBaqayaCents is 0
  // (billDuesCents only sums balanceDueCents > 0), so additionalButton
  // always renders the ＋ Additional label here, never the ✎ edit glyph.
  assert.ok(card.includes("outstanding.manualBaqayaCents > 0 ? '✎' : escapeHtml(t('addpend_add'))"), 'the button shows ＋ Additional when no baqaya is owed, ✎ only next to a breakdown');
  // FREE/archived: additionalButton is '' via canAddPending — no
  // button is rendered for them on the health row either.
  assert.ok(card.includes('const canAddPending = !archived && !isFreeCustomer(customer);'), 'canAddPending hides the control for FREE/archived cards'); // Batch32: canonical free
});

test('polish: the action row is the only new control — no service toggle', () => {
  // REVERSAL (Customers Cards Compact §3): the old "no new control"
  // rule is retired on purpose — the card now ends in an action row
  // [Call | Collect | Profile]. The allowlist below is the WHOLE
  // control set: the whole-card open button, the health row's
  // ＋ Additional micro-pill, the archived unarchive button, the Clear-dues
  // seat (now a span with role=button in the header, not a button),
  // and the three action-row controls. No service toggle ever.
  // Pre-existing buttons only: the whole card is one open button (PR
  // #1334 design), the health row keeps its ＋ Additional micro-pill
  // (Round 2: the button moved from the Outstanding row / its own
  // paid-up row onto the health row — same additional-pending-btn,
  // same allowlist), archived cards keep their unarchive button.
  // Card Delete (user decision 2026-12-02) adds the red Delete
  // icon-only button to the same health row — it joins the allowlist
  // deliberately, it is not an unexpected control.
  // Unpaid Cards adds the green Clear dues seat in the header pill's
  // seat (D-B1).
  const buttonClasses = [...card.matchAll(/<button[^>]*class="([^"]*)"/g)].map(m => m[1]);
  assert.ok(buttonClasses.length > 0, 'card buttons found');
  for (const cls of buttonClasses) {
    assert.ok(
      cls.includes('customer-select') || cls.includes('additional-pending-btn') || cls.includes('customer-card-delete-btn') || cls.includes('archived-unarchive-button') || cls.includes('customer-card-action-call') || cls.includes('customer-card-action-collect') || cls.includes('customer-card-action-profile') || cls.includes('customer-card-action-whatsapp'),
      `no new button class on the card: ${cls}`
    );
  }
  // The Call action is the card's ONLY link, and its href is the
  // escaped callHref — which is contactActionTargets(phone)?.tel, so
  // the link is a tel: link by construction (the tel: scheme lives in
  // the runtime value, not in the template text). Clear dues is a span
  // now, not a button, so it is not in the allowlist above.
  assert.ok(!card.includes('customer-card-open-hint'), 'open hint is gone (Full Profile is the action)');
  assert.ok(card.includes("const callHref = contactActionTargets(customer.phone)?.tel ?? null;"), 'Call href comes from the tel: contact target');
  for (const anchor of card.matchAll(/<a [^>]*>/g)) {
    assert.ok(anchor[0].includes('href="${escapeHtml(callHref)}"') || anchor[0].includes('href="${escapeHtml(cardWhatsApp.url)}"'), `card links use the tel: callHref or the validated wa.me WhatsApp url (Chief 2026-12-26): ${anchor[0]}`);
  }
  assert.doesNotMatch(card, /<input|<select/i, 'no input/select in the card');
  assert.doesNotMatch(card, /customer-service-toggle|toggleService|onchange|onclick/i, 'no toggle wiring in the card');
  assert.match(card, /customer-service-badge/, 'read-only service badge still present');
});
