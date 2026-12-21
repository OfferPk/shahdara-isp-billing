// SISP-13: MikroTik RouterOS PPPoE Script and Defaulter Walled-Garden
// Command Generator.
//
// Pure functions only — this module never reads or writes the ledger, so
// generated scripts can never change bills, payments, or customer records.
// The operator reviews the text and pastes it into WinBox Terminal.
//
// ADAPTATION (disclosed): the spec says customer profiles "store usernames,
// passwords, static IPs, and packages", but on main only packageSpeed exists
// as free text — there are no PPPoE/static-IP/MAC fields. SISP-13 therefore
// adds four OPTIONAL fields to the customer record (pppoeUsername,
// pppoePassword, staticIp, macAddress; see core.js addCustomer /
// updateCustomerProfile / backup merge list, plus the profile edit form).
// When a field is absent the generator still produces a usable script:
// the username is derived deterministically (cust-<customerNumber>), the
// password is the literal placeholder CHANGE-ME with a TODO comment, the
// queue line is commented out until a static IP is set, and the ARP line is
// omitted until both static IP and MAC are set. Nothing is invented silently
// — every fallback is visible in the generated text.
//
// Speed resolution order: package-catalog label match (3/5/15 Mbps plans),
// then a "<number> Mbps" parse of the free-text packageSpeed, else unknown.

import { billPackageByLabel } from './package-catalog.js';
import { sanitizePauseFields, vacationHoldState } from './pause-billing.js';
import { isShielded, sanitizeShieldFields } from './suspension-shield.js';
import { isRandomizedMac } from './mac-oui-lookup.js';

export const DEFAULTER_PROFILE = 'payment-reminder-pool';
export const ACTIVE_PROFILE = 'default';
export const DEFAULTER_RATE_LIMIT = '128k/128k';
export const PASSWORD_PLACEHOLDER = 'CHANGE-ME';

/**
 * Escape a value for use inside a double-quoted RouterOS string.
 * RouterOS: backslash escapes itself and the quote; a newline would end
 * the command, so CR/LF are flattened to spaces first.
 */
const foldDigits = value => String(value ?? '')
  .replace(/[\u06f0-\u06f9]/g, ch => String(ch.charCodeAt(0) - 0x06f0))
  .replace(/[\u0660-\u0669]/g, ch => String(ch.charCodeAt(0) - 0x0660))
  .replace(/[\uff10-\uff19]/g, ch => String(ch.charCodeAt(0) - 0xff10))
  .replace(/[\u066b\uff0e]/g, '.')
  .replace(/\u066c/g, ',');

/** Flatten a value for a `#` comment line: a newline here would turn the
 * rest of a stored name/id into a live RouterOS command when pasted. */
const oneLine = value => String(value ?? '')
  .replace(/[\u0000-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const displayName = customer => oneLine(typeof customer?.name === 'string' ? customer.name : '');

const goneFlag = value => value === true
  || (typeof value === 'string' && ['true', 'yes', '1'].includes(value.trim().toLowerCase().replace(/[.]+$/, '')));
const isGone = customer => {
  try {
    return goneFlag(customer?.deleted) || goneFlag(customer?.archived)
      || ['deleted', 'archived', 'cancelled', 'canceled'].includes(String(customer?.status ?? '').trim().toLowerCase().replace(/[.]+$/, ''));
  } catch { return false; }
};

export function escapeRouterOs(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]+/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    // RouterOS interpolates $variables inside double quotes, so a stored
    // password/username containing $ must never reach the terminal raw.
    .replace(/\$/g, '\\$');
}

export function routerOsQuoted(value) {
  return `"${escapeRouterOs(value)}"`;
}

/** Queue / secret name derived from the customer — stable across runs. */
const USERNAME_PLACEHOLDERS = new Set(['n/a', 'na', 'null', 'undefined', 'none', 'unknown', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
export function derivePppoeUsername(customer) {
  const raw = typeof customer?.pppoeUsername === 'string' ? customer.pppoeUsername : '';
  const cleaned = oneLine(raw).replace(/[\u0640\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '');
  const stored = (USERNAME_PLACEHOLDERS.has(cleaned.toLowerCase().replace(/[.]+$/, ''))
    || /^[-\u2014\u2013_\s.]+$/.test(cleaned)
    ? '' : cleaned).replace(/\s+/g, '-').slice(0, 64);
  if (stored) return stored;
  const numText = foldDigits(customer?.customerNumber).trim();
  if (/^\d+$/.test(numText)) {
    const num = Number(numText);
    if (Number.isSafeInteger(num) && num > 0) return `cust-${num}`;
  }
  return 'cust-unknown';
}

export function queueNameFor(customer) {
  return `q-${derivePppoeUsername(customer)}`;
}

/** "3Mbps / 100GB" -> 3; "10 Mbps" -> 10; anything else -> null. */
export function resolvePackageSpeedMbps(customer) {
  const label = foldDigits(typeof customer?.packageSpeed === 'string' ? customer.packageSpeed : '').trim();
  if (!label) return null;
  const preset = billPackageByLabel(label);
  if (preset && Number.isFinite(preset.speedMbps)) return preset.speedMbps;
  // The number must not be the tail of a negative, exponent, grouped or
  // decimal-junk token ("-5 Mbps", "1e3 Mbps", "1,000 Mbps" are not speeds).
  const match = label.match(/(?<![\d.,eE+-])(\d+(?:\.\d+)?)\s*(?:mbps|mb)\b/i);
  if (match) {
    const mbps = Number(match[1]);
    if (Number.isFinite(mbps) && mbps > 0 && mbps <= 10000) return mbps;
  }
  return null;
}

/** 3 -> "3M"; 2.5 -> "2.5M" (RouterOS accepts decimal rates). */
export function formatRateLimitMbps(mbps) {
  const text0 = typeof mbps === 'number' ? String(mbps)
    : typeof mbps === 'string' ? foldDigits(mbps).trim() : '';
  if (!/^\d+(?:\.\d+)?$/.test(text0)) return null;
  const n = Number(text0);
  if (!Number.isFinite(n) || n < 0.001 || n > 10000) return null;
  const text = n.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
  return `${text}M`;
}

/** Strict YYYY-MM-DD calendar validation (leap-aware), no Date parsing. */
export function isValidYmd(dateStr) {
  if (typeof dateStr !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(dateStr).trim());
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (y < 1000 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const daysInMonth = [31, (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  return d <= daysInMonth;
}

/**
 * "Active future Waada" (spec wording): a calendar-valid promiseDate
 * strictly AFTER today. A promise dated today is due, not future, so it
 * does NOT exclude the customer from the lock script. SISP-3 clears the
 * promise on full payment, so a present future date means still unpaid.
 */
function canonicalYmd(value) {
  if (typeof value !== 'string') return '';
  const folded = foldDigits(value).trim();
  const slash = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(folded);
  const canonical = slash ? `${slash[1]}-${slash[2]}-${slash[3]}` : folded;
  return isValidYmd(canonical) ? canonical : '';
}

export function hasFutureWaada(customer, todayStr) {
  const promiseDate = canonicalYmd(customer?.promiseDate);
  const today = canonicalYmd(todayStr);
  if (!promiseDate || !today) return false;
  return promiseDate > today;
}

function customerComment(customer) {
  const name = displayName(customer);
  const id = oneLine(typeof customer?.id === 'string' || typeof customer?.id === 'number' ? customer.id : '');
  const numText = foldDigits(customer?.customerNumber).trim();
  const parts = [`customerId: ${id || 'unknown'}`];
  if (name) parts.push(name);
  if (/^\d+$/.test(numText) && Number(numText) > 0) parts.push(`#${Number(numText)}`);
  return parts.join(' ');
}

/** Strict dotted-quad IPv4, or '' — the value is pasted unquoted. */
function validStaticIp(value) {
  const text = foldDigits(typeof value === 'string' ? value : '').trim();
  const parts = text.split('.');
  if (parts.length !== 4) return '';
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part) || (part.length > 1 && part.startsWith('0')) || Number(part) > 255) return '';
  }
  return text;
}

/** Canonical AA:BB:CC:DD:EE:FF MAC (colon/hyphen/dot input), or ''. */
function validMac(value) {
  const text = (typeof value === 'string' ? value : '').trim();
  const hex = text.replace(/[:\-.]/g, '');
  if (!/^[0-9a-fA-F]{12}$/.test(hex)) return '';
  return hex.toUpperCase().match(/.{2}/g).join(':');
}

/** Strict admin port: integer or plain (Urdu/fullwidth-folded) digits. */
function validAdminPort(value) {
  const text = typeof value === 'number' ? String(value)
    : typeof value === 'string' ? foldDigits(value).trim() : '';
  if (!/^\d+$/.test(text)) return null;
  const port = Number(text);
  return port >= 1 && port <= 65535 ? port : null;
}

/**
 * Per-customer RouterOS snippet: /ppp secret add, /queue simple add
 * (symmetric up/down at the package speed), and /ip arp add when both
 * static IP and MAC are stored. Read-only: returns text only.
 */
export function buildCustomerMikrotikSnippet(customer) {
  const c = customer ?? {};
  const username = derivePppoeUsername(c);
  const password = typeof c.pppoePassword === 'string' ? c.pppoePassword.trim() : '';
  const rawStaticIp = typeof c.staticIp === 'string' ? c.staticIp.trim() : '';
  const rawMac = typeof c.macAddress === 'string' ? c.macAddress.trim() : '';
  const staticIp = validStaticIp(c.staticIp);
  const mac = validMac(c.macAddress);
  const mbps = resolvePackageSpeedMbps(c);
  const rate = mbps === null ? null : formatRateLimitMbps(mbps);
  const comment = customerComment(c);

  const lines = [];
  lines.push(`# MikroTik RouterOS — ${displayName(c) || 'Unnamed subscriber'} (${comment})`);
  lines.push('# Generated by Shahdara ISP billing. Review before pasting into WinBox Terminal.');
  lines.push('# This script never changes bills, payments, or customer records.');
  if (!password || password === PASSWORD_PLACEHOLDER) {
    lines.push(`# TODO: no PPPoE password is stored for this customer — replace ${PASSWORD_PLACEHOLDER} below.`);
  }
  if (rawStaticIp && !staticIp) {
    lines.push('# TODO: the stored static IP is not a valid IPv4 address — fix it in the profile; the queue/ARP lines are omitted until then.');
  }
  if (rawMac && !mac) {
    lines.push('# TODO: the stored MAC address is not a valid MAC — fix it in the profile; the ARP line is omitted until then.');
  }
  if (!(typeof c.pppoeUsername === 'string' && c.pppoeUsername.trim())) {
    lines.push(`# NOTE: no PPPoE username is stored — using derived username ${username}. Save one in the profile to use it instead.`);
  }
  // SISP-94: the customer's own router (CPE) remote-admin port rides as
  // an informational note when recorded — the operator uses it to reach
  // the CPE web admin when servicing this connection. The router ADMIN
  // PASSWORD is never emitted here: this snippet is copied and pasted
  // around, so the vault secret stays in the profile only.
  const adminPort = validAdminPort(c.routerAdminPort);
  if (adminPort !== null) {
    lines.push(`# NOTE: customer router remote admin port ${adminPort} is recorded in the profile vault — for the CPE web admin, not used by this RouterOS script.`);
  }
  lines.push(`/ppp secret add name=${routerOsQuoted(username)} password=${routerOsQuoted(password || PASSWORD_PLACEHOLDER)} service=pppoe profile=${ACTIVE_PROFILE} comment=${routerOsQuoted(comment)}`);
  if (rate && staticIp) {
    lines.push(`/queue simple add name=${routerOsQuoted(queueNameFor(c))} target=${staticIp}/32 max-limit=${rate}/${rate} comment=${routerOsQuoted(comment)}`);
  } else if (!rate && !staticIp && !rawStaticIp) {
    lines.push('# TODO: package speed not recognized and no static IP stored — set both in the profile, then regenerate for the /queue simple line.');
  } else if (!rate) {
    lines.push('# TODO: package speed not recognized — set a 3/5/15 Mbps package (or "<number> Mbps" text) in the profile, then regenerate for the /queue simple line.');
  } else if (rawStaticIp) {
    // Invalid-IP TODO above already explains the omitted queue line.
  } else {
    lines.push(`# TODO: no static IP stored — set one in the profile, then add: /queue simple add name=${routerOsQuoted(queueNameFor(c))} target=<static-ip>/32 max-limit=${rate}/${rate} comment=${routerOsQuoted(comment)}`);
  }
  if (mac && isRandomizedMac(mac)) {
    // SISP-113: warn (never block) — a locally-administered MAC is a
    // phone-style randomized address, so an ARP binding to it would
    // never match the real router.
    lines.push('# NOTE: this MAC looks like a randomized phone MAC (locally administered), not a router MAC — an ARP binding to it will not match the router. Save the real router MAC in the profile if available.');
  }
  if (staticIp && mac) {
    lines.push(`/ip arp add address=${staticIp} mac-address=${mac} comment=${routerOsQuoted(comment)}`);
  } else if ((staticIp || mac) && !(rawStaticIp && !staticIp) && !(rawMac && !mac)) {
    lines.push('# NOTE: ARP/MAC binding omitted — both a static IP and a MAC address are needed.');
  }
  return lines.join('\n');
}

/**
 * SISP-47: vacation-hold DISABLE snippet for ONE customer: switch the
 * PPPoE secret off and drop any live session. This is the router half
 * of the SISP-8 vacation hold — deliberately NOT a defaulter lock: no
 * profile switch, no queue cap, and billing stays paused by the hold
 * itself. Read-only: returns text only; the operator pastes it.
 */
export function buildVacationHoldDisableSnippet(customer, { todayStr = '' } = {}) {
  const c = customer ?? {};
  const username = derivePppoeUsername(c);
  const comment = customerComment(c);
  const { pauseStartDate, autoResumeDate } = sanitizePauseFields(c);
  const state = vacationHoldState(c, todayStr);
  const lines = [];
  lines.push(`# MikroTik RouterOS — Vacation hold DISABLE for ${displayName(c) || 'Unnamed subscriber'} (${comment})`);
  lines.push('# Generated by Shahdara ISP billing (SISP-47). Review before pasting into WinBox Terminal.');
  lines.push('# Vacation hold only — NOT a defaulter lock: no lock profile, no queue cap. Billing is paused by the hold in the app.');
  if (state === 'active') {
    lines.push(`# Hold: paused since ${pauseStartDate}${autoResumeDate ? ` · auto-resumes ${autoResumeDate}` : ' · until resumed'}.`);
  } else if (state === 'scheduled') {
    lines.push(`# Hold: starts ${pauseStartDate}${autoResumeDate ? ` · auto-resumes ${autoResumeDate}` : ''}. Pasting this disables the secret immediately — paste on the start date.`);
  } else if (state === 'expired') {
    lines.push(`# NOTE: the recorded auto-resume date ${autoResumeDate} has already passed — resume this customer in the app and use the ENABLE snippet instead.`);
  } else {
    lines.push('# WARNING: no vacation hold is recorded for this customer in the app — set the hold in the profile first, or do not paste this.');
  }
  lines.push(`/ppp secret disable [find name=${routerOsQuoted(username)}]`);
  lines.push(`/ppp active remove [find name=${routerOsQuoted(username)}]`);
  return lines.join('\n');
}

/**
 * SISP-47: vacation-hold ENABLE snippet for ONE customer — the explicit
 * resume step. The app never touches the router by itself: service
 * comes back only when the operator pastes this. Read-only text.
 */
export function buildVacationHoldEnableSnippet(customer, { todayStr = '' } = {}) {
  const c = customer ?? {};
  const username = derivePppoeUsername(c);
  const comment = customerComment(c);
  const { pauseStartDate, autoResumeDate } = sanitizePauseFields(c);
  const state = vacationHoldState(c, todayStr);
  const lines = [];
  lines.push(`# MikroTik RouterOS — Vacation hold ENABLE (resume) for ${displayName(c) || 'Unnamed subscriber'} (${comment})`);
  lines.push('# Generated by Shahdara ISP billing (SISP-47). Review before pasting into WinBox Terminal.');
  lines.push('# Run this only when the vacation hold is over — it switches the PPPoE secret back on. Nothing in the app changes the router by itself.');
  if (state === 'expired') {
    lines.push(`# Hold: paused since ${pauseStartDate} · auto-resume date ${autoResumeDate} reached. Resume the customer in the app too, so billing restarts cleanly.`);
  } else if (state === 'active' || state === 'scheduled') {
    lines.push(`# NOTE: the app still shows this hold as ${state} (since ${pauseStartDate}${autoResumeDate ? ` · auto-resumes ${autoResumeDate}` : ''}) — resume the customer in the app first, or billing stays paused while the router is on.`);
  }
  lines.push(`/ppp secret enable [find name=${routerOsQuoted(username)}]`);
  return lines.join('\n');
}

/**
 * SISP-186: combined ENABLE script for a batch of expired vacation
 * holds — the router half of the Dashboard bulk resume. Each selected
 * customer's block is composed by buildVacationHoldEnableSnippet
 * itself (the exact single-customer generator), so the batch output
 * can never drift from the profile's per-customer snippet. Defense in
 * depth, mirroring the lock script: a customer whose hold state is not
 * exactly 'expired' at build time never lands in the script body —
 * they are returned in `skipped` instead (a stale selection cannot
 * enable a secret whose hold is still active). Read-only text.
 */
export function buildExpiredHoldResumeScript(customers, { todayStr = '' } = {}) {
  const list = Array.isArray(customers) ? customers : [];
  const resumed = [];
  const skipped = [];
  const seenResume = new Set();
  for (const c of list) {
    const key = oneLine(c?.id) || derivePppoeUsername(c);
    if (seenResume.has(key)) { skipped.push(c); continue; }
    seenResume.add(key);
    if (!isGone(c) && vacationHoldState(c, todayStr) === 'expired') resumed.push(c);
    else skipped.push(c);
  }
  const lines = [];
  lines.push('# MikroTik RouterOS — Expired vacation holds bulk ENABLE (resume) script');
  lines.push('# Generated by Shahdara ISP billing (SISP-186) from the Dashboard Expired Vacation Holds queue.');
  lines.push('# Review before pasting into WinBox Terminal. One block per resumed customer, in queue order.');
  if (skipped.length) {
    lines.push(`# Skipped (hold not expired — resume via the profile instead): ${skipped.map((c) => `${displayName(c) || 'Unnamed'} (${customerComment(c)})`).join('; ')}`);
  }
  if (!resumed.length) {
    lines.push('# No expired vacation holds selected — nothing to enable.');
    return { script: lines.join('\n'), resumed, skipped };
  }
  for (const c of resumed) {
    lines.push('');
    lines.push(buildVacationHoldEnableSnippet(c, { todayStr }));
  }
  return { script: lines.join('\n'), resumed, skipped };
}

/**
 * Bulk defaulter lock script for the CURRENTLY VISIBLE top-defaulters list.
 * Customers with an active future Waada are excluded (returned in
 * skippedWaada), and — SISP-47 — customers with a recorded vacation hold
 * are excluded too (returned in skippedPaused): a hold is not a lock,
 * and a held customer must never be swept into a suspension for owing
 * money from before the hold. SISP-148 adds the third guard: a customer
 * whose do-not-suspend shield is active (exams / medical emergency /
 * owner approved, until date not yet passed) is excluded as well
 * (returned in skippedShielded). The shield guards suspension only —
 * the customer still owes and still appears in defaulter lists.
 * Everyone else gets a profile switch to
 * payment-reminder-pool plus a 128k/128k queue cap on the queue name this
 * module generates (a find that matches nothing errors only on that line;
 * the profile switch still applies — stated in the header).
 */
export function buildDefaulterLockScript(customers, { todayStr = '' } = {}) {
  const list = Array.isArray(customers) ? customers : [];
  const locked = [];
  const skippedWaada = [];
  const skippedPaused = [];
  const skippedShielded = [];
  const lines = [];
  lines.push('# MikroTik RouterOS — Defaulter lock / walled-garden script');
  lines.push('# Generated by Shahdara ISP billing from the visible Top Defaulters list.');
  lines.push('# Review before pasting into WinBox Terminal. Customers with an active future Waada or a vacation hold are excluded below.');
  const skippedDeleted = [];
  const seenLock = new Set();
  for (const c of list) {
    const key = oneLine(c?.id) || derivePppoeUsername(c);
    if (seenLock.has(key)) continue;
    seenLock.add(key);
    if (isGone(c)) {
      skippedDeleted.push(c);
      continue;
    }
    if (vacationHoldState(c, todayStr) !== 'none') {
      skippedPaused.push(c);
      continue;
    }
    if (hasFutureWaada(c, todayStr)) {
      skippedWaada.push(c);
      continue;
    }
    if (isShielded(c, todayStr)) {
      skippedShielded.push(c);
      continue;
    }
    locked.push(c);
  }
  if (skippedDeleted.length) {
    lines.push(`# Excluded (deleted/archived record — never locked): ${skippedDeleted.map((c) => `${displayName(c) || 'Unnamed'} (${customerComment(c)})`).join('; ')}`);
  }
  if (skippedWaada.length) {
    lines.push(`# Excluded (active future Waada): ${skippedWaada.map((c) => `${displayName(c) || 'Unnamed'} (${customerComment(c)})`).join('; ')}`);
  }
  if (skippedPaused.length) {
    lines.push(`# Excluded (vacation hold — resume or hold via the profile, never this lock script): ${skippedPaused.map((c) => `${displayName(c) || 'Unnamed'} (${customerComment(c)})`).join('; ')}`);
  }
  if (skippedShielded.length) {
    lines.push(`# Excluded (do-not-suspend shield — exams / emergency / owner approved, never this lock script): ${skippedShielded.map((c) => `${displayName(c) || 'Unnamed'} (${customerComment(c)}) until ${sanitizeShieldFields(c).doNotSuspendUntil}`).join('; ')}`);
  }
  if (!locked.length) {
    if (skippedShielded.length && skippedPaused.length && skippedWaada.length) {
      lines.push('# No customers to lock — every visible defaulter is excluded (active future Waada, vacation hold, or do-not-suspend shield).');
    } else if (skippedShielded.length && skippedPaused.length) {
      lines.push('# No customers to lock — every visible defaulter is excluded (vacation hold or do-not-suspend shield).');
    } else if (skippedShielded.length && skippedWaada.length) {
      lines.push('# No customers to lock — every visible defaulter is excluded (active future Waada or do-not-suspend shield).');
    } else if (skippedShielded.length) {
      lines.push('# No customers to lock — every visible defaulter is protected by a do-not-suspend shield.');
    } else if (skippedPaused.length && skippedWaada.length) {
      lines.push('# No customers to lock — every visible defaulter is excluded (active future Waada or vacation hold).');
    } else if (skippedPaused.length) {
      lines.push('# No customers to lock — every visible defaulter is on a vacation hold.');
    } else if (skippedDeleted.length && !skippedWaada.length) {
      lines.push('# No customers to lock — every visible defaulter is a deleted/archived record.');
    } else {
      lines.push('# No customers to lock — every visible defaulter has an active future Waada.');
    }
    return { script: lines.join('\n'), locked, skippedWaada, skippedPaused, skippedShielded, skippedDeleted };
  }
  for (const c of locked) {
    const username = derivePppoeUsername(c);
    const comment = customerComment(c);
    lines.push(`# Lock: ${displayName(c) || 'Unnamed'} (${comment})`);
    lines.push(`/ppp secret set [find name=${routerOsQuoted(username)}] profile=${DEFAULTER_PROFILE} comment=${routerOsQuoted(`${comment} locked`)}`);
    lines.push(`/queue simple set [find name=${routerOsQuoted(queueNameFor(c))}] max-limit=${DEFAULTER_RATE_LIMIT} comment=${routerOsQuoted(`${comment} locked`)}`);
  }
  return { script: lines.join('\n'), locked, skippedWaada, skippedPaused, skippedShielded, skippedDeleted };
}

/**
 * SISP-38: suspension script for a pre-filtered Lock Due (15th+) set —
 * the customers the grace-period filter selected in the Top Defaulters
 * modal. The future-Waada guard is re-checked here as defense in depth,
 * so a stale selection can never lock a customer who has since promised
 * a payment date: such customers land in skippedWaada, never in the
 * script body. The SISP-47 vacation-hold guard rides along the same way
 * (skippedPaused), and so does the SISP-148 do-not-suspend shield
 * (skippedShielded). Only the header differs from the general lock script.
 */
export function buildLockDueSuspensionScript(customers, { todayStr = '' } = {}) {
  const { script, locked, skippedWaada, skippedPaused, skippedShielded, skippedDeleted } = buildDefaulterLockScript(customers, { todayStr });
  const header = script
    .replace(
      '# MikroTik RouterOS — Defaulter lock / walled-garden script',
      '# MikroTik RouterOS — Lock Due (15th+) suspension script'
    )
    .replace(
      '# Generated by Shahdara ISP billing from the visible Top Defaulters list.',
      '# Generated by Shahdara ISP billing from the Lock Due (15th+) filter (SISP-38).'
    );
  return { script: header, locked, skippedWaada, skippedPaused, skippedShielded, skippedDeleted };
}

/**
 * Restore script for the same selection, once paid: PPPoE profile back to
 * default and the queue cap back to the package speed. No Waada filter —
 * SISP-3 clears the promise on full payment, so a paid customer has none.
 * Customers with an unrecognized speed get a TODO comment line instead of
 * a queue command (the profile switch still restores full access via the
 * profile, and the operator sets the queue by hand).
 */
export function buildDefaulterRestoreScript(customers) {
  const list = Array.isArray(customers) ? customers : [];
  const lines = [];
  lines.push('# MikroTik RouterOS — Restore active speed script');
  lines.push('# Generated by Shahdara ISP billing. Paste after the customer has paid in full.');
  const seenRestore = new Set();
  const restoreList = list.filter((c) => {
    const key = oneLine(c?.id) || derivePppoeUsername(c);
    if (seenRestore.has(key) || isGone(c)) return false;
    seenRestore.add(key);
    return true;
  });
  if (!restoreList.length) {
    lines.push('# No customers selected.');
    return { script: lines.join('\n'), restored: [] };
  }
  for (const c of restoreList) {
    const username = derivePppoeUsername(c);
    const comment = customerComment(c);
    const mbps = resolvePackageSpeedMbps(c);
    const rate = mbps === null ? null : formatRateLimitMbps(mbps);
    lines.push(`# Restore: ${displayName(c) || 'Unnamed'} (${comment})`);
    lines.push(`/ppp secret set [find name=${routerOsQuoted(username)}] profile=${ACTIVE_PROFILE} comment=${routerOsQuoted(comment)}`);
    if (rate) {
      lines.push(`/queue simple set [find name=${routerOsQuoted(queueNameFor(c))}] max-limit=${rate}/${rate} comment=${routerOsQuoted(comment)}`);
    } else {
      lines.push(`# TODO: package speed not recognized for this customer — set the queue max-limit by hand after restoring the profile.`);
    }
  }
  return { script: lines.join('\n'), restored: restoreList };
}

/**
 * SISP-106: queue boost snippet for ONE logged speed boost — raises
 * the customer's queue to the boost rate until the boost's expiry
 * date. The base package and the PPPoE profile are NOT touched (the
 * boost is an add-on; the package stays what it was). Read-only text:
 * the operator pastes it, and pastes buildSpeedBoostRestoreSnippet
 * after the expiry date to return to the package rate. A queue `set`
 * whose find matches nothing errors only on that line (the header
 * says so), mirroring the defaulter-lock convention.
 */
export function buildSpeedBoostSnippet(customer, boost) {
  const c = customer ?? {};
  const comment = customerComment(c);
  const rate = boost ? formatRateLimitMbps(boost.boostMbps) : null;
  const boostDays = boost && /^\d+$/.test(foldDigits(boost.durationDays).trim())
    ? Number(foldDigits(boost.durationDays).trim()) : 0;
  const boostStart = boost ? canonicalYmd(boost.startDate) : '';
  const boostExpiry = boost ? canonicalYmd(boost.expiryDate) : '';
  const boostDatesOk = !!boostStart && !!boostExpiry && boostExpiry >= boostStart;
  const lines = [];
  lines.push(`# MikroTik RouterOS — Speed boost for ${displayName(c) || 'Unnamed subscriber'} (${comment})`);
  lines.push('# Generated by Shahdara ISP billing (SISP-106). Review before pasting into WinBox Terminal.');
  if (!boost || !rate || boostDays <= 0 || !boostDatesOk) {
    lines.push('# TODO: no valid boost speed is recorded for this customer — log the boost in the profile first, then regenerate.');
    return lines.join('\n');
  }
  lines.push(`# Boost: ${rate.replace(/M$/, '')} Mbps for ${boostDays} days from ${boostStart} · runs through ${boostExpiry}. Paste the boost RESTORE snippet after ${boostExpiry} to return to the package rate.`);
  lines.push('# Queue-only change: the PPPoE profile and the base package stay untouched. If the queue does not exist yet, generate the customer snippet first — a set whose find matches nothing errors only on that line.');
  lines.push(`/queue simple set [find name=${routerOsQuoted(queueNameFor(c))}] max-limit=${rate}/${rate} comment=${routerOsQuoted(`${comment} boost ${rate} until ${boostExpiry}`)}`);
  return lines.join('\n');
}

/**
 * SISP-106: the way back — restore the customer's queue to the base
 * package rate after a speed boost expires. Queue-only, like the
 * boost snippet; an unrecognized package speed gets a TODO line
 * instead of a queue command (the restore-script convention).
 */
export function buildSpeedBoostRestoreSnippet(customer) {
  const c = customer ?? {};
  const comment = customerComment(c);
  const mbps = resolvePackageSpeedMbps(c);
  const rate = mbps === null ? null : formatRateLimitMbps(mbps);
  const lines = [];
  lines.push(`# MikroTik RouterOS — Speed boost RESTORE for ${displayName(c) || 'Unnamed subscriber'} (${comment})`);
  lines.push('# Generated by Shahdara ISP billing (SISP-106). Paste after the boost expiry date to return the queue to the base package rate.');
  lines.push(`# Restore: ${displayName(c) || 'Unnamed subscriber'} (${comment})`);
  if (rate) {
    lines.push(`/queue simple set [find name=${routerOsQuoted(queueNameFor(c))}] max-limit=${rate}/${rate} comment=${routerOsQuoted(comment)}`);
  } else {
    lines.push('# TODO: package speed not recognized for this customer — set the queue max-limit back to the package rate by hand.');
  }
  return lines.join('\n');
}
