/**
 * morning-digest-bundle.js — LOAD/NAV batch (Chief, 2026-12-21): the
 * single lazy chunk behind lazy-home-today.js.
 *
 * Morning Briefing/Home Today, the Field Day Sheet, the Owner Digest
 * and the Daily Partner Digest all leave the boot graph together, so
 * they share ONE dynamic-import chunk instead of four: four separate
 * dynamic imports split into eight dist chunks and pushed the bundled
 * file set past the 25-request first-load budget pin, although none
 * of them is a first-load file. One bundle keeps the budget honest
 * and the idle load is a single fetch (precached by the service
 * worker, so every surface still works offline). Nothing is deleted:
 * each module keeps its own file, exports and tests; this file only
 * re-exports the entry points app.js wires.
 */
export { setupHomeTodaySection } from './home-today.js';
export { setupFieldDaySheet } from './field-day-sheet.js';
export {
  buildOwnerDigest, dailyDigestRange, weeklyDigestRange,
  digestHtml, digestCsv, digestFilename
} from './owner-digest.js';
export { buildDailyPartnerDigest, dailyPartnerDigestWhatsAppUrl } from './daily-partner-digest.js';
