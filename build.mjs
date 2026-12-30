// Production build for GitHub Pages / Capacitor.
//
// dist/ must contain every file the app loads at runtime. Earlier versions copied a
// hand-maintained list, so every new module imported by app.js (100+) 404'd on the
// live site and the whole ES-module graph failed to start (issue #208).
//
// The build still walks the runtime graph starting from index.html, sw.js and the
// manifest (HTML src/href, JS static/dynamic imports and re-exports, CSS @import/url(),
// and manifest icons) and fails loudly when a referenced file is missing.
//
// Issue #219: the walked graph is no longer copied file-by-file. The JavaScript
// entry points named by index.html are bundled + minified with esbuild (code
// splitting produces one shared chunk set, so the browser loads the entries and
// their shared chunks instead of 154 separate modules), all stylesheets are
// bundled + minified into a single app.bundle.css, and dist/index.html is
// rewritten to reference only those bundles and minified. The service worker
// precaches exactly the bundled dist files, so every feature still works
// offline after the first load.
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, 'dist');

// Entry points plus files that must always ship (kept from the original list).
export const ENTRY_FILES = ['index.html','tokens.css','components.css','styles.css','dashboard.css','nav.css','payments-inbox.css','urdu-font.css','inter-font.css','app.js','home-today.js','dashboard.js','dashboard-charts.js','dashboard-collection-target.js','dashboard-dues-aging.js','nav.js','nav-collection-rounds.js','nav-quick-collect.js','nav-customer-search.js','nav-quick-profile.js','nav-pending-actions.js','reminder-queue.js','waada-queue.js','whatsapp-templates.js','digital-payments-settings.js','payments-inbox.js','easypaisa-parser.js','form-validation.js','profile-labels.js','profile-ui.js','receipt.js','package-catalog.js','core.js','phase3.js','owner-insights.js','owner-ui.js','backup-store.js','branch-guard.js','shop-settlement.js','billing-cycle.js','complaint-register.js','downtime-analytics.js','uptime-tracking.js','monthly-complaint-report.js','roznamcha.js','complaint-tickets.js','complaint-ticket-sync.js','inventory-book.js','loan-ledger.js','outage-impact.js','saad-visits.js','duplicate-detection.js','qa-backup-csv-import.js','pause-billing.js','backup-health.js','install-tracker.js','installation-cost.js','mikrotik-generator.js','qr-card.js','qr-scanner.js','pending-works.js','group-billing.js','suspense-payments.js','qa-khata-doctor.js','recent-payments.js','lineman-scorecard.js','referral-credits.js','default-customers.js','hardware-custody.js','home-budget.js','owner-khata.js','monthly-closing-notes.js','wallet-reconciliation.js','partner-settlement.js','relocation-log.js','concession-helper.js','billing-register.js','advance-payment.js','advance-dashboard.js','voice-payment.js','voice-transcribe-worker.js','sw.js','manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-512.png'];// Performance budget for issue #219: the first load of Home must need no more// than this many requests (HTML + one CSS bundle + JS entries/shared chunks +// manifest + icon + service worker). Enforced by tests/perf-budget-219.test.js// and tests/e2e/perf-budget-219.spec.mjs.
// CSS bundle size budget (G29a measure-and-pin): measured 2026-12-16 at
// 1,321,804 minified / 229,158 gzip-9 bytes for the 16 linked sheets.
// Caps carry ~5% headroom so ordinary CSS slices do not churn the pin,
// while a real weight regression (a new sheet, a base64 asset, a dead
// family doubling) fails loudly and forces a conscious budget decision.
// Enforced by tests/css-bundle-size-budget.test.js.
export const PERF_BUDGET = { maxFirstLoadRequests: 25, maxCssBundleMinBytes: 1469000 /* Batch24 Khooji negative bar + QC proof thumb CSS, cap consciously +1000 */ /* Business Khooji 2026-12-29 measured main 1464719/246622, card CSS +2538 min/+471 gzip = 1467257/247093, cap consciously 1465000->1468000 headroom 743, gzip 248000 unmoved headroom 907 */ /* quick-add 2026-12-27 qa-fields CSS +1000 */ /* install-screen 2026-12-27 Chief spec: 2x2 KPI/pills/sort/area CSS, cap consciously +2000 */ /* slot2-css-0053 16-fix batch 2026-12-21 measured main 03acf624: main alone 1458535/245798, batch +2894 min/+332 gzip = 1461429/246130, cap consciously 1459000->1462000 headroom 571, gzip 246000->247000 headroom 870; prior:  slot2-css-2130 10-fix batch 2026-12-20 measured main 6067c106: main alone 1457241/245554, batch +1294 min/+244 gzip = 1458535/245798, cap consciously 1458000->1459000 headroom 465, gzip 246000 unmoved headroom 202 */ /* slot2-css-1926 13-fix batch 2026-12-20 measured main 7acc2e32: main alone 1456177/245330, batch +1064 min/+181 gzip = 1457241/245511, cap consciously 1457000->1458000 headroom 759, gzip 245500->246000 headroom 489 */ /* slot2-css-1750 12-fix batch 2026-12-20 measured main b8294042: main alone 1454404/245120, batch +1757 min/+256 gzip = 1456161/245376, cap consciously 1455000->1457000 headroom 839, gzip 245500 unmoved headroom 124 */ /* slot2-css-1558 11-fix batch 2026-12-20 synced on main 5b9eee16 (#3187 merged): main alone measured 1453387/244912, batch +1017 min/+208 gzip = 1454404/245120, cap consciously 1454000->1455000 headroom 596, gzip 245500 unmoved headroom 380 */ /* customers-scroll-ship 2026-12-20 measured main a69c867f: main alone 1452827/244768, batch +560 min/+144 gzip = 1453387/244912, cap consciously 1453000->1454000 headroom 613, gzip 245000->245500 headroom 588 (Chief phone scroll fix; parallel 3183/3186 merges ate prior headroom) */ /* slot2-css-1236 10-fix batch 2026-12-20 measured main 86061e9e: main alone 1451216/244505, batch +678 min/+111 gzip = 1451894/244616, cap consciously 1452000->1453000 headroom 1106, gzip 245000 unmoved headroom 384 */ /* slot2-css-1055 12-fix batch 2026-12-20 measured main 4d98346b: main alone 1450897/244449, batch +319 min/+56 gzip = 1451216/244505, cap consciously 1451000->1452000 headroom 784, gzip 244500->245000 headroom 495 */ /* slot2-css-0557 15-fix batch 2026-12-20 measured main 362caea2: main alone 1448775/244083, batch +1224 min/+250 gzip = 1449999/244333, cap consciously 1450000->1451000 headroom 1001, gzip 244500 unmoved headroom 167 */ /* slot2-css-next 14-fix batch 2026-12-20 measured on main e3301b3a: main alone 1446109/243498, batch +2666 min/+585 gzip = 1448775/244083, cap consciously 1447000->1450000 headroom 1225, gzip 244000->244500 headroom 417 */ /* QC CSS refill batch 2026-12-19 measured on main 1f00aafc: main alone 1442784/242789, batch +968 min/+192 gzip = 1443752/242981, cap consciously 1444000 -> 1447000 so parallel CSS PR 3059 (+1221) and PR 3060 (+1129) merges stay inside (combined about 1446102, headroom about 898), gzip cap 244000 unmoved headroom 1019, 2026-12-19 */ /* slot-css-1657 CSS batch 2026-12-19 re-synced on main 44fc592a (#2999/#3001/#2975 merged): main alone 1441110/242488, batch +1674 min/+301 gzip = 1442784/242789, cap consciously 1442000 -> 1444000 headroom 1216, gzip cap 243000 -> 244000 headroom 1211 (211 was too tight with parallel CSS PRs #3059/#3060 open) */ /* Dues+Dashboard CSS batch #3001 synced on main 7d285bcc: main alone 1437599/242071, batch +3238 min/+431 gzip = 1440837/242502, cap consciously min 1439000 -> 1442000 headroom 1163, gzip cap 243000 unmoved headroom 498, 2026-12-19 */ /* QC CSS batch 2026-12-19 (17 fixes) synced on main 5db57b09 combined measured 1437599 (main alone 1436023, batch +1576; gzip 242071/243000 inside), cap consciously min 1437000 -> 1439000 headroom 1401 for parallel merges */ /* Dashboard/Expenses CSS batch 2026-12-19 synced on main f488d38c: main alone 1432192/241172, batch +3831 min/+658 gzip = 1436023/241830, cap consciously 1433000 -> 1437000 headroom 977, gzip cap 242000 -> 243000 headroom 1170 */ /* Add Customer F7 install-details re-synced on main 59741b8b (Customers E merged): combined fresh-measured 1432192 min / 241172 gzip, cap consciously 1432000 -> 1433000 headroom 808, gzip cap 242000 unmoved headroom 828, 2026-12-19 */ /* Customers E health/tap batch (PR #2778) synced on main c142f6a9: main alone fresh-measured 1430421/240873, E batch +956 min/+164 gzip = 1431377/241037, caps consciously min 1431000 -> 1432000 headroom 623 and gzip 241000 -> 242000 headroom 963; original CI fail was census pins (g13p8 profile border 14!=12 from Slot C sync, g13u2 anywhere 428!=427), re-pinned fresh 2026-12-19 */ /* Slot4 Dues dark-contrast batch measured on main cb0136a8: main alone 1429377/240578, batch +1044 min/+295 gzip = 1430421/240873, cap consciously 1430000 -> 1431000 headroom 579, gzip cap 241000 unmoved 2026-12-19 */ /* Customers roster phone scroll row synced on main 2bed7089 combined measured 1429102 locally (main alone 1428133, roster row +969; gzip 240552/241000 inside), cap consciously 1429000 -> 1430000 headroom 898 for parallel merges 2026-12-18 */ /* Customers C3 plus Quick Collect batch synced on main 3ca1e16f combined measured 1428133 (main alone 1427381 after Installation Batch B, batch +752), cap consciously 1428000 -> 1429000 headroom 867; gzip measured 240427, cap 241000 unmoved */ /* Customers compact+stack batch synced on main 848d5fb9 combined measured 1426705 locally (main cap 1426000 measured 1425258, batch about +1447), cap consciously 1426000 -> 1428000 headroom 1295; gzip measured 240146, cap 240000 -> 241000 */ /* Home Budget karyana tracker synced on main d5ea9bef combined measured 1425258 (main alone 1424799, ride +459; gzip 239931/240000 inside), cap consciously 1425000 -> 1426000 headroom 742 for parallel merges 2026-12-18 */ /* Dues filter rows measured 1424146 on main 78e5536b (main alone 1424004, already over prior cap; ride +142), cap consciously headroom 854 */ /* Dues compact synced main 6c1d2e37 merged measured 1422375, cap 1424000 headroom 1625 */ /* QC placeholder+dark labels synced on main 2ba74258, cap 1420000 from scroll-fade sync unmoved if measured under (see bundle test) 2026-12-18 */ /* Slot5 post-December scroll-fade on main f409e15a combined measured 1418615 (main 1417918, this slice +697), cap consciously with about 1385 headroom for parallel merges 2026-12-18; prior cap 1418000 */ /* Slot4 dashboard focus ring synced on main 2d943b6a combined estimated 1417050 (main measured 1416724, ring about +326; cap consciously 1417000 -> 1418000 with about 950 headroom for parallel merges 2026-12-18) */ /* G14i9 nav gap/size repeats synced merged measured 1416724 on main 2cb1a725 (main alone 1416398, ride +326 var spellings; cap 1417000 unmoved from item38 sync, headroom 276) /* Slot5 December item38 synced on main f5445750 combined measured 1416398 (main 1416408 already over prior cap 1416000 after parallel merges, this slice -10), cap consciously with about 602 headroom 2026-12-18; prior cap 1416000 */ /* Slot6 profile-ui RTL ride measured 1414970 on main 955c61d0 (main alone 1414960, headroom only 40; ride +10 logical spellings leaves 30, parallel merges would cross cap; cap consciously 1415000 -> 1416000 with about 1030 headroom 2026-12-18) */ /* G14k16 Naming-B20 ride merged measured 1415553 on main 2f504e41 (main alone 1415037, ride +516 var spellings; cap 1416000 already raised by profile-ui ride, headroom 447) */ /* G14k15 Naming-B19 ride merged measured 1414107 on main 73fb8722 (current main alone 1413669, ride +438 var spellings; cap 1415000 unmoved, headroom 893; on base 16e5696a ride measured 1413173 crossing prior 1413000 cap by 173) */ /* Slot5 December item32 Smart Alerts components lane synced on main 16e5696a combined measured 1413584 (main 1412735, item32 adds 849), cap consciously with about 1416 headroom for parallel merges 2026-12-18; prior cap 1413000 */ /* G14k14 Naming-B18 ride merged measured 1412743 (ride +416 var spellings, cap 1413000 unmoved, headroom 257) */ /* G14k13 Naming-B17 ride merged measured 1412279 on main fe9e6812 (main alone 1411907, headroom 93; ride +372 var spellings, cap 1412000 -> 1413000) */ /* G14k12 Naming-B16 ride merged measured 1411346 on main 2c547b33 (cap already 1412000, no bump) */ /* G14k11 Naming-B ride rebased merged measured 1410982 on main 446497c6 (G14i7 nav shadow merge; item30 cap already 1412000, no bump; ride alone 1410516 on 6e991e88) */ /* Slot5 December item30 WhatsApp Templates components lane measured 1409134 on main 5d535c46 (base 1408408, item30 adds 726), cap consciously with headroom for parallel merges 2026-12-18; prior cap 1410000 */ /* Slot5 December item29 components lane measured 1407658 on main 562551af (base 1405950, item29 adds 1708), cap consciously with about 2000 headroom 2026-12-18; prior cap 1408000 */ /* Slot5 December item26 rebased on 22f7bac0 combined measured 1405950 (main cap 1405000; item26 adds about 1459), cap consciously 2026-12-18 */ /* G14i3-i5 nav px rides+naming combined measured 1404447 on main d4b2e498, var spellings longer than px literals; prior cap 1403000 */ /* Topbar icons uniform (babar 2026-12-18) measured 1402711 combined on G14k7 main (1400300), one shared 44px box for six buttons; prior cap 1401000 */ /* G14k5 Naming-B mist/slate/sage hues ride measured 1399085 (main already 1398787 after nav/components merges), var spellings longer than hex; prior cap 1398000 */ /* Slot5 components mobile chips fix +562 minified bytes over the cfa19f55 bundle; combined with the G14k3 ride under the same 1398000 cap, rebased 2026-12-17 */ /* G14k3 Naming-B five-site hues ride measured 1397077, var spellings longer than hex; prior cap 1397000 from G14k1 */ /* G14k1 Naming-B next hues ride measured 1396399, var spellings longer than hex; prior cap 1396000 from G14j9 */ /* G14j9 Naming-B next hues ride measured 1395402, var spellings longer than hex; prior cap 1395000 from G14j7 */ /* G14j7 Naming-B first hues ride measured 1394346, var spellings longer than hex; prior cap 1394000 from G14j5 */ /* G14j5 pending ink+border ride measured 1393318, var spellings longer than hex; prior cap 1393000 from Top Defaulters card fix */, maxCssBundleGzipBytes: 248000 /* install-screen 2026-12-27 */ };
export const CSS_BUNDLE = 'app.bundle.css';

// Voice payment (Option 1): lazy assets, loaded on the first mic tap, never
// on first load. The model files + WASM runtime are owned by Transformers.js
// (Cache API); the voice entry + worker are cached by the service worker on
// first use (fetchAndCache) — never in the install precache, so the first
// load stays within the 25-request budget and the install stays small.
// build() returns the full dist list; this predicate is what the perf-budget
// test uses to exclude the lazy set from the distFiles-length count and from
// the service-worker precache expectation.
export const VOICE_MODEL_FILES = [
  'models/whisper-tiny/onnx/encoder_model_quantized.onnx',
  'models/whisper-tiny/onnx/decoder_model_merged_quantized.onnx',
  'models/whisper-tiny/tokenizer.json',
  'models/whisper-tiny/vocab.json',
  'models/whisper-tiny/merges.txt',
  'models/whisper-tiny/tokenizer_config.json',
  'models/whisper-tiny/normalizer.json',
  'models/whisper-tiny/added_tokens.json',
  'models/whisper-tiny/special_tokens_map.json',
  'models/whisper-tiny/config.json',
  'models/whisper-tiny/generation_config.json',
  'models/whisper-tiny/preprocessor_config.json',
  'models/whisper-tiny/quantize_config.json',
];
export const VOICE_WASM_FILE = 'node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm';
export const VOICE_WASM_DIST = 'wasm/ort-wasm-simd-threaded.jsep.wasm';
// 2026-12-10 hotfix #2: the JSEP glue module the onnxruntime loader
// dynamically imports at session creation (see the test in
// tests/voice-payment-build.test.js). It is the Emscripten JS glue for the
// .wasm above; without it the import 404s and BOTH backends fail.
export const VOICE_WASM_MJS_FILE = 'node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.mjs';
export const VOICE_WASM_MJS_DIST = 'wasm/ort-wasm-simd-threaded.jsep.mjs';
export const VOICE_LAZY_FILES = ['voice-payment.js', 'voice-transcribe-worker.js'];
export const isVoiceLazyFile = (file) => file.startsWith('models/') || file.startsWith('wasm/') || VOICE_LAZY_FILES.includes(file);
// Final-logo icons (finish-list d): icon-512 is fetched by the browser
// at install time only; icon-192 doubles as the page favicon, so it is
// the one icon request first load already counted for the old icon.svg
// (same request count, #219 budget unchanged). Neither PNG eats the
// service-worker precache (276 KB; the worker caches the favicon on
// first fetch). Same precache treatment as the lazy
// voice files above: shipped in dist/, excluded from first load +
// precache, fetched on demand by the install prompt / home screen.
export const INSTALL_ICON_FILES = ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];
export const isInstallIconFile = (file) => INSTALL_ICON_FILES.includes(file);
// Load phase-4 (babar phone load 13-15s, 2026-12-19): the hidden
// #analyticsView alone is 963,370 B of the 2,914,301 B source index.html
// (33.1%, exact parser span measured 2026-12-20 on main 86061e9e), parsed
// on every open although most opens never leave the dashboard. Views
// marked data-lazy-view in source index.html are extracted at build time
// into dist/views/<name>.html; the shell keeps an empty placeholder with
// the same id/hidden so routing and getElementById keep working, the
// fragment is precached by the service worker (offline unchanged) and
// fetched on first open (screen-router ensureLazyView). Source keeps the
// full view, so dev, tests and census see the whole document. Like the
// voice/icon sets, fragments ship in dist but are NOT first-load files:
// the perf-budget test excludes them from the 25-request count while the
// SW precache expectation still includes them.
export const LAZY_VIEWS = ['analytics'];
// Load phase-5 (babar phone load 5-6s after phase-4, target 2-3s,
// 2026-12-20): after analytics, the shell's weight is dialogs — 256
// dialogs, 1,520,159 B of the 1,951,019 B shell source (78%, parser
// span measured 2026-12-20 on main 33362f39). The 73 dialogs below
// (578,718 B source) belong to controllers that are ALREADY lazy
// (telecom-charts via lazy-telecom, QA setups via lazy-qa), so their
// HTML moves to a precached fragment hydrated before those setups bind.
// Deliberately NOT in the slice: priority dialogs (Quick Collect, Add
// Customer, dues/customer/payment, manual baqaya), the 14 dashboard
// dialogs whose setups bind at boot renderDashboard, and KYC (bound in
// the boot customer-detail block) — extracting those would strand
// wired-once open buttons on empty placeholders.
export const LAZY_DIALOG_IDS = [
  'dashboardMarginSimulatorModal',
  'dashboardOtdrModal',
  'dashboardSolarModal',
  'dashboardAerialModal',
  'dashboardMicrowaveModal',
  'dashboardSpliceModal',
  'dashboardJettingModal',
  'dashboardPonDbaModal',
  'dashboardSplicerModal',
  'dashboardBgpModal',
  'dashboardIptvModal',
  'dashboardDnsModal',
  'dashboardDwdmModal',
  'dashboardOscModal',
  'dashboardQinqModal',
  'dashboardSyncEModal',
  'dashboardRoadmModal',
  'dashboardMicroOtdrModal',
  'dashboardMclagModal',
  'dashboardFlowspecModal',
  'dashboardRamanModal',
  'dashboardSrMplsModal',
  'dashboardPmdModal',
  'dashboardEvpnModal',
  'dashboardKerrModal',
  'dashboardMplsTeModal',
  'dashboardMefEthernetModal',
  'dashboardErpsModal',
  'dashboardY1731Modal',
  'dashboardPseudowireModal',
  'dashboardBfdModal',
  'dashboardVplsModal',
  'dashboardBotdaModal',
  'dashboardCgnatModal',
  'dashboardOltChassisModal',
  'dashboardSrv6Modal',
  'dashboardFlexAlgoModal',
  'dashboardOpticalEvmModal',
  'dashboardOtnModal',
  'dashboardMplsTpModal',
  'dashboardL3VpnModal',
  'dashboardEdfaCascadeModal',
  'dashboardPtpTbcModal',
  'dashboardRpkiModal',
  'dashboardPolarizationModal',
  'dashboardRocev2Modal',
  'dashboardOlpModal',
  'dropSafetyInspectionModal',
  'ethernetCertModal',
  'orlCertModal',
  'ddmiCertModal',
  'dispersionCertModal',
  'bendLossCertModal',
  'bidirectionalOtdrModal',
  'otdrDeadzoneModal',
  'splitterQaModal',
  'ferruleGeometryModal',
  'fusionArcQaModal',
  'stripForceQaModal',
  'spliceMfdOffsetModal',
  'spliceSleeveCureModal',
  'fiberCleaveQualityModal',
  'otdrGhostArtifactModal',
  'ribbonSpliceQaModal',
  'fastConnectorQaModal',
  'adssSagTensionModal',
  'armoredCableCrushModal',
  'cableJettingModal',
  'tubeSlittingAccessModal',
  'conduitPullingModal',
  'spectralAttenuationModal',
  'foscSealModal',
  'thermalCyclingModal',
  // Zero-deletion core boot (2026-12-20): the 19 mobile field-tool
  // dialogs whose setups are ALREADY deferred (18 createLazyModalController
  // + tube-shaving deferLowPriorityInit in app.js). nav-pwa hydrates the
  // fragment before those factories run, so no inner control is stranded.
  // Boot-15 batch (same day): the 15 formerly boot-bound mobile dialogs
  // below the tube entry now also run through createLazyModalController
  // in app.js, so their setups bind only after hydration. Slot B's
  // mobileCustomerSearchModal / mobileQuickProfileModal stay in the shell.
  'mobileOltsModal',
  'mobileFiberIdentifierModal',
  'mobileMpoModal',
  'mobileFastConnectorModal',
  'mobileOtdrLaunchModal',
  'mobileBareFiberAdapterModal',
  'mobileSlsToneModal',
  'mobileFiberTalksetModal',
  'mobileWdmSpectrumModal',
  'mobileMidspanAccessModal',
  'mobilePowerLoggerModal',
  'mobileDropRetentionModal',
  'mobileRefJumpersModal',
  'mobileRibbonSeparatorModal',
  'mobileMechanicalSpliceModal',
  'mobileFiberMicroscopeModal',
  'mobileConnectorCleaningModal',
  'mobileOtdrDeadzoneModal',
  'mobileTubeShavingModal',
  // Boot-15 (app.js-wrapped, hydration before setup):
  'mobileOtdrTraceModal',
  'mobileGpsBreadcrumbsModal',
  'mobileOpmTestingModal',
  'mobileVflModal',
  'mobileFusionSpliceModal',
  'mobileWifiSurveyModal',
  'mobileOpticalBudgetModal',
  'mobileFdtAllocationModal',
  'mobileOntDiagnosticsModal',
  'mobileFiberProbeModal',
  'mobileSplitterTreeModal',
  'mobileMacroBendModal',
  'mobileAttenuatorModal',
  'mobileOrlModal',
  'mobileCleaverModal',
  // Load-15 report batch (2026-12-20): 15 report/field dialogs
  // (140,232 B source) whose setups now wrap in
  // createLazyModalController in app.js, so setup binds only after
  // hydration. Core (quickCollect/addCustomer/search/profile),
  // backup/import/merge/recovery dialogs stay in the shell.
  'dailyClosingModal',
  'topDefaultersModal',
  'fieldRouteModal',
  'spliceInspectionModal',
  'equipmentRetrievalModal',
  'momGrowthModal',
  'opticalAcceptanceModal',
  'pnlModal',
  'installTrackerModal',
  'emergencyRunbookDialog',
  'packageRevenueModal',
  'duesAgingModal',
  'saadVisitsModal',
  'staffPerformanceModal',
  'roznamchaModal'
];
export const LAZY_DIALOGS_FILE = 'views/dialogs.html';
export const isLazyViewFile = (file) => file === LAZY_DIALOGS_FILE
  || LAZY_VIEWS.some((name) => file === `views/${name}.html`);

const stripComments = (source, ext) => {
  if (ext === '.html') return source.replace(/<!--[\s\S]*?-->/g, '');
  if (ext === '.js' || ext === '.mjs' || ext === '.css') return source.replace(/\/\*[\s\S]*?\*\//g, '');
  return source;
};

// SISP-191 (PR #494 follow-up): mask everything in a JS source that is not
// code — string contents, template-literal text, regex literals and both
// comment kinds — before the import scanner below runs its regexes over it.
// The naive scanner used to start matching at the word "import" inside a
// translation string (e.g. a dictionary value ending in '... import') and pair
// that string's closing quote with the next entry's opening quote, inventing a
// garbage module reference that failed the build. String delimiters are kept
// and each string's raw content is replaced by a \u0001N\u0001 placeholder, so
// a real import specifier is captured as a placeholder and restored verbatim
// by extractReferences; text inside strings/templates can never be captured.
export function maskJsNonCode(source) {
  const strings = [];
  let out = '';
  let i = 0;
  const n = source.length;
  let lastCode = '';   // last significant code character emitted
  let lastWord = '';   // last identifier/keyword emitted in code position
  const WORD_CHAR = /[A-Za-z0-9_$]/;
  const REGEX_PREFIX_KEYWORDS = new Set(['return', 'typeof', 'case', 'delete', 'void', 'in', 'of', 'instanceof', 'new', 'do', 'else', 'yield', 'await', 'throw']);

  const noteCode = ch => {
    if (WORD_CHAR.test(ch)) { lastWord += ch; lastCode = ch; }
    else if (!/\s/.test(ch)) { if (!(ch === '+' && lastCode === '+') && !(ch === '-' && lastCode === '-')) lastWord = ''; lastCode = ch; }
  };
  const noteValue = () => { lastCode = '0'; lastWord = ''; };
  const regexAllowed = () => {
    if (!lastCode) return true;
    if (WORD_CHAR.test(lastCode)) return REGEX_PREFIX_KEYWORDS.has(lastWord);
    return '(,=:[!&|?{;*%~^<>'.includes(lastCode);
  };

  function scanString(quote) {
    const start = i;
    i += 1;
    let closed = false;
    while (i < n) {
      const c = source[i];
      if (c === '\\') { i += 2; continue; }
      if (c === quote) { closed = true; break; }
      if (c === '\n') break; // unterminated literal: resync at the newline
      i += 1;
    }
    strings.push(source.slice(start + 1, i));
    if (closed) i += 1;
    out += `${quote}\u0001${strings.length - 1}\u0001${closed ? quote : ''}`;
    noteValue();
  }

  function scanTemplate() {
    i += 1; // opening backtick
    out += '`';
    while (i < n) {
      const c = source[i];
      if (c === '\\') { out += '  '; i += 2; continue; }
      if (c === '`') { i += 1; out += '`'; noteValue(); return; }
      if (c === '$' && source[i + 1] === '{') {
        out += '${'; i += 2;
        lastCode = '{'; lastWord = '';
        scanCode(true); // the ${ } expression is real code: scan it as such
        continue;
      }
      out += c === '\n' ? '\n' : ' ';
      i += 1;
    }
    noteValue();
  }

  function scanRegex() {
    i += 1; // opening slash
    out += '/';
    let inClass = false;
    while (i < n) {
      const c = source[i];
      if (c === '\\') { out += '  '; i += 2; continue; }
      if (c === '\n') break;
      if (c === '[') inClass = true;
      else if (c === ']') inClass = false;
      else if (c === '/' && !inClass) {
        i += 1;
        out += '/';
        while (i < n && /[a-z]/i.test(source[i])) { out += source[i]; i += 1; }
        noteValue();
        return;
      }
      out += ' ';
      i += 1;
    }
    noteValue();
  }

  function scanCode(stopAtCloseBrace) {
    let depth = 0;
    while (i < n) {
      const c = source[i];
      const next = source[i + 1];
      if (c === '/' && next === '/') {
        while (i < n && source[i] !== '\n') { out += ' '; i += 1; }
        continue;
      }
      if (c === '/' && next === '*') {
        out += '  '; i += 2;
        while (i < n && !(source[i] === '*' && source[i + 1] === '/')) { out += source[i] === '\n' ? '\n' : ' '; i += 1; }
        if (i < n) { out += '  '; i += 2; }
        continue;
      }
      if (c === "'" || c === '"') { scanString(c); continue; }
      if (c === '`') { scanTemplate(); continue; }
      if (c === '/') {
        if (regexAllowed()) scanRegex();
        else { out += c; noteCode(c); i += 1; }
        continue;
      }
      if (c === '{') { depth += 1; out += c; noteCode(c); i += 1; continue; }
      if (c === '}') {
        out += c; noteCode(c); i += 1;
        if (stopAtCloseBrace && depth === 0) return;
        depth -= 1;
        continue;
      }
      out += c; noteCode(c); i += 1;
    }
  }

  scanCode(false);
  return { text: out, strings };
}

export function extractReferences(source, ext, { staticOnly = false } = {}) {
  const refs = [];
  const text = stripComments(source, ext);
  const push = value => { if (value) refs.push(value.trim()); };
  if (ext === '.html') {
    for (const m of text.matchAll(/<(?:script|link|img|source|iframe)\b[^>]*?\s(?:src|href)\s*=\s*["']([^"']+)["']/gi)) push(m[1]);
    for (const m of text.matchAll(/serviceWorker\.register\(\s*["']([^"']+)["']/g)) push(m[1]);
    for (const m of text.matchAll(/<script\b[^>]*type=["']module["'][^>]*>([\s\S]*?)<\/script>/gi)) refs.push(...extractReferences(m[1], '.js', { staticOnly }));
  } else if (ext === '.js' || ext === '.mjs') {
    // SISP-191: run the reference regexes over a masked copy (see
    // maskJsNonCode) so words inside strings, templates and comments can
    // never be misparsed as imports; captured placeholders are restored to
    // the real specifiers here.
    const { text: code, strings } = maskJsNonCode(source);
    const pushRef = value => {
      const token = /^\u0001(\d+)\u0001$/.exec(value);
      push(token ? strings[Number(token[1])] : value);
    };
    for (const m of code.matchAll(/\b(?:import|export)\b[^'"`;]*?\bfrom\s*["']([^"']+)["']/g)) pushRef(m[1]);
    for (const m of code.matchAll(/\bimport\s*["']([^"']+)["']/g)) pushRef(m[1]);
    // Load/Nav 2026-12-21: staticOnly skips dynamic import() — those
    // chunks load on demand (idle/click), so they are not first-load
    // requests. collectRuntimeFiles keeps them (ship + precache).
    if (!staticOnly) for (const m of code.matchAll(/\bimport\s*\(\s*["']([^"']+)["']\s*\)/g)) pushRef(m[1]);
  } else if (ext === '.css') {
    for (const m of text.matchAll(/@import\s+(?:url\()?\s*["']?([^"')\s;]+)/g)) push(m[1]);
    for (const m of text.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) push(m[1]);
  } else if (ext === '.webmanifest' || ext === '.json') {
    const walk = node => {
      if (Array.isArray(node)) node.forEach(walk);
      else if (node && typeof node === 'object') for (const [key, value] of Object.entries(node)) {
        if (key === 'src' && typeof value === 'string') push(value); else walk(value);
      }
    };
    try { walk(JSON.parse(text)); } catch { /* not JSON */ }
  }
  return refs;
}

// Resolve a reference to a repo-relative path, or null when it is not a local file.
export function resolveLocal(ref, fromFile) {
  if (!ref || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref) || ref.includes('${')) return null;
  const clean = ref.split('#')[0].split('?')[0];
  if (!clean || clean.endsWith('/')) return null;
  const base = clean.startsWith('/') ? '.' : path.posix.dirname(fromFile);
  const resolved = path.posix.normalize(path.posix.join(base, clean.replace(/^\//, '')));
  if (resolved.startsWith('..')) return null;
  return resolved;
}

const TEXT_EXTS = new Set(['.html','.js','.mjs','.css','.webmanifest','.json']);

/**
 * Bare npm import (no leading ./ or /): esbuild resolves it from
 * node_modules and bundles it, so it is not a repo runtime file and
 * must not be collected (or copied to dist) — but the build must
 * still fail loudly when it resolves NOWHERE. Photo se Hisaab is
 * the first bare import in shipped code (tesseract.js, lazy-loaded
 * by photo-hisaab-scanner.js); before it, every app import was
 * relative and this check never fired. Resolution follows esbuild's
 * browser order (browser > module > main), then index.js.
 */
export async function resolvesInNodeModules(root, ref) {
  if (!ref || ref.startsWith('.') || ref.startsWith('/') || ref.includes('://')) return false;
  const firstSlash = ref.indexOf('/');
  // Scoped package: the name is '@scope/name'. A bare scoped import has no
  // second slash — the old code sliced to index -1 and dropped the last
  // character ('@huggingface/transformer'), so the package never resolved.
  const secondSlash = ref.startsWith('@') && firstSlash >= 0 ? ref.indexOf('/', firstSlash + 1) : -1;
  const pkgName = ref.startsWith('@') && firstSlash >= 0
    ? (secondSlash >= 0 ? ref.slice(0, secondSlash) : ref)
    : (firstSlash >= 0 ? ref.slice(0, firstSlash) : ref);
  const subpath = firstSlash >= 0 && !ref.startsWith('@')
    ? ref.slice(firstSlash + 1)
    : (ref.startsWith('@') ? ref.slice(pkgName.length + 1) : '');
  const pkgDir = path.join(root, 'node_modules', ...pkgName.split('/'));
  const candidates = [];
  if (subpath) {
    candidates.push(path.join(pkgDir, subpath));
    candidates.push(`${path.join(pkgDir, subpath)}.js`);
    candidates.push(path.join(pkgDir, subpath, 'index.js'));
  } else {
    try {
      const pkgJson = JSON.parse(await readFile(path.join(pkgDir, 'package.json'), 'utf8'));
      const browserField = typeof pkgJson.browser === 'string' ? pkgJson.browser : null;
      for (const field of [browserField, pkgJson.module, pkgJson.main]) {
        if (field) candidates.push(path.join(pkgDir, field));
      }
    } catch {
      // No package.json: fall through to index.js.
    }
    candidates.push(path.join(pkgDir, 'index.js'));
  }
  for (const candidate of candidates) {
    try {
      const info = await stat(candidate);
      if (info.isFile()) return true;
    } catch { /* try the next candidate */ }
  }
  return false;
}

export async function collectRuntimeFiles(root = ROOT) {
  const seen = new Set();
  const missing = [];
  const queue = [...ENTRY_FILES.map(file => ({ file, from: '(entry)' }))];
  while (queue.length) {
    const { file, from } = queue.shift();
    if (seen.has(file)) continue;
    const abs = path.join(root, file);
    let info;
    try { info = await stat(abs); } catch { missing.push(`${file} (referenced from ${from})`); continue; }
    if (!info.isFile()) continue;
    seen.add(file);
    const ext = path.extname(file).toLowerCase();
    if (!TEXT_EXTS.has(ext)) continue;
    const source = await readFile(abs, 'utf8');
    for (const ref of extractReferences(source, ext)) {
      const local = resolveLocal(ref, file);
      if (!local || seen.has(local)) continue;
      // Bare npm import (tesseract.js): esbuild bundles it from
      // node_modules — not a repo runtime file, so it is never
      // collected, copied or precached as one. An unresolvable bare
      // import falls through and is reported missing below, exactly
      // like a missing relative file.
      if (await resolvesInNodeModules(root, ref)) continue;
      queue.push({ file: local, from: file });
    }
  }
  return { files: [...seen].sort(), missing };
}

// Stylesheet and module-script references of index.html, in document order.
export function indexAssetRefs(indexHtml) {
  const css = [];
  for (const m of indexHtml.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi)) {
    const href = m[0].match(/href=["']([^"']+)["']/i)?.[1];
    const local = href && resolveLocal(href, 'index.html');
    if (local) css.push(local);
  }
  const js = [];
  for (const m of indexHtml.matchAll(/<script\b[^>]*type=["']module["'][^>]*\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>/gi)) {
    const local = resolveLocal(m[1], 'index.html');
    if (local) js.push(local);
  }
  return { css, js };
}

// Conservative HTML minifier for dist/index.html: script/style/pre/textarea
// contents are preserved byte-for-byte; elsewhere comments are dropped and
// whitespace runs between tags collapse to a single space (which is exactly
// how the browser already renders them), removing the pretty-printing bytes.
export function minifyHtml(html) {
  const protectedBlocks = [];
  const withPlaceholders = html.replace(/<(script|style|pre|textarea)\b[\s\S]*?<\/\1>/gi, block => {
    protectedBlocks.push(block);
    return `\u0000${protectedBlocks.length - 1}\u0000`;
  });
  const minified = withPlaceholders
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/>\s+</g, '> <')
    .replace(/\s+\n/g, '\n')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
  return minified.replace(/\u0000(\d+)\u0000/g, (_, i) => protectedBlocks[Number(i)]);
}

// Extract each data-lazy-view section from the source index into a
// minified fragment, leaving an empty placeholder section (same opening
// tag) in the shell. The span is found by parser depth
// over <section> tags — never a non-greedy regex, which would stop at the
// first nested </section> and ship a truncated view. Comments and
// script/style/pre/textarea contents cannot fake a section tag. A marked
// view that is missing or unbalanced fails the build loudly: shipping a
// shell whose placeholder can never hydrate would strand the screen.
export function extractLazyViews(indexHtml) {
  const fragments = {};
  let html = indexHtml;
  for (const name of LAZY_VIEWS) {
    const openRe = new RegExp(`<section\\b[^>]*\\bdata-lazy-view="${name}"[^>]*>`);
    const open = openRe.exec(html);
    if (!open) throw new Error(`Build failed: lazy view "${name}" marker not found in index.html`);
    const start = open.index;
    const tagRe = /<!--[\s\S]*?-->|<(script|style|pre|textarea)\b[\s\S]*?<\/\1>|<(\/?)section\b[^>]*>/gi;
    tagRe.lastIndex = start;
    let depth = 0;
    let end = -1;
    let match;
    while ((match = tagRe.exec(html)) !== null) {
      if (match[2] === undefined) continue; // comment or protected block
      depth += match[2] === '/' ? -1 : 1;
      if (depth === 0) { end = tagRe.lastIndex; break; }
    }
    if (end < 0) throw new Error(`Build failed: lazy view "${name}" section is unbalanced in index.html`);
    fragments[name] = minifyHtml(html.slice(start, end));
    // Update-Refresh root fix (2026-12-20): the placeholder must NOT
    // ship aria-busy="true". It is hidden and empty until first open,
    // but the update prompt's busy check reads any [aria-busy="true"]
    // as a mid-entry state — phase-4 therefore made Refresh always
    // answer "Finish the open entry first" until Analytics was opened.
    // The loader sets aria-busy only while a visible fetch is running.
    const placeholder = `${open[0]}</section>`;
    html = html.slice(0, start) + placeholder + html.slice(end);
  }
  return { html, fragments };
}

// Load phase-5: extract every data-lazy-dialog dialog into one minified
// fragment, leaving an empty placeholder dialog (same opening tag, so
// getElementById and captured references keep working; hydration fills
// the placeholder in place). Parser-depth span per dialog, comments and
// script/style/pre/textarea contents masked. A marked dialog that is
// missing or unbalanced fails the build loudly. The id list is pinned
// (LAZY_DIALOG_IDS) and cross-checked against the markers actually in
// the source, so marker/list drift can never ship a stranded dialog.
export function extractLazyDialogs(indexHtml) {
  const marked = [...indexHtml.matchAll(/<dialog\b[^>]*\bid="([^"]+)"[^>]*\bdata-lazy-dialog[^>]*>/g)].map(m => m[1]);
  const missing = LAZY_DIALOG_IDS.filter(id => !marked.includes(id));
  const extra = marked.filter(id => !LAZY_DIALOG_IDS.includes(id));
  if (missing.length || extra.length) {
    throw new Error(`Build failed: lazy-dialog marker drift (missing: ${missing.join(',') || '-'}; extra: ${extra.join(',') || '-'})`);
  }
  let html = indexHtml;
  const parts = [];
  for (const id of LAZY_DIALOG_IDS) {
    const openRe = new RegExp(`<dialog\\b[^>]*\\bid="${id}"[^>]*>`);
    const open = openRe.exec(html);
    if (!open) throw new Error(`Build failed: lazy dialog "${id}" not found in index.html`);
    const start = open.index;
    const tagRe = /<!--[\s\S]*?-->|<(script|style|pre|textarea)\b[\s\S]*?<\/\1>|<(\/?)dialog\b[^>]*>/gi;
    tagRe.lastIndex = start;
    let depth = 0;
    let end = -1;
    let match;
    while ((match = tagRe.exec(html)) !== null) {
      if (match[2] === undefined) continue;
      depth += match[2] === '/' ? -1 : 1;
      if (depth === 0) { end = tagRe.lastIndex; break; }
    }
    if (end < 0) throw new Error(`Build failed: lazy dialog "${id}" is unbalanced in index.html`);
    parts.push(html.slice(start, end));
    html = html.slice(0, start) + `${open[0]}</dialog>` + html.slice(end);
  }
  return { html, fragment: minifyHtml(parts.join('\n')) };
}

// Zero-deletion core boot: the five secondary scripts load one by one at
// idle (never five at once on the first tap), each with catch + one idle
// retry, so a failed chunk is a recorded state + event, never an unhandled
// rejection, and the dashboard work in front of the operator never waits.
export const SECONDARY_SCRIPTS = ['bulk-collect.js', 'customer-plan.js', 'customer-import.js', 'collect-setup.js', 'payments-inbox.js'];
export function secondaryLoaderScript(versionQuery = '') {
  const list = JSON.stringify(SECONDARY_SCRIPTS.map(f => `./${f}${versionQuery}`));
  const loaders = '{' + SECONDARY_SCRIPTS.map(f => `'./${f}${versionQuery}':function(){return import('./${f}${versionQuery}');}`).join(',') + '}';
  return `<script>(function(){var loaders=${loaders};var queue=${list}.slice();var state=window.__secondaryLoadState={pending:queue.slice(),loaded:[],failed:[],loading:null};var started=false;`
    + `function idle(fn){if(window.requestIdleCallback)requestIdleCallback(fn,{timeout:2000});else setTimeout(fn,0);}`
    + `function note(kind,file){try{document.dispatchEvent(new CustomEvent('secondary-script-'+kind,{detail:{file:file}}));}catch(e){}}`
    + `function loadOne(file,retry){state.loading=file;return loaders[file]().then(function(){state.loaded.push(file);note('loaded',file);}).catch(function(err){`
    + `if(!retry){return new Promise(function(res){idle(function(){loadOne(file,true).then(res,res);});});}`
    + `state.failed.push(file);note('failed',file);if(window.console&&console.warn)console.warn('[secondary] load failed',file,err);}).then(function(){state.loading=null;});}`
    + `function next(){var file=queue.shift();if(!file)return;state.pending=queue.slice();loadOne(file,false).then(function(){idle(next);});}`
    + `function load(){if(started)return;started=true;idle(next);}`
    + `idle(load);document.addEventListener('pointerdown',load,{once:true,capture:true});document.addEventListener('keydown',load,{once:true,capture:true});})();<\/script>`;
}

// Rewrite dist/index.html so it loads the CSS bundle instead of every
// stylesheet. Module scripts keep their file names (esbuild writes each
// entry back under the same name, bundled) and their version queries.
export function rewriteIndexHtml(indexHtml, versionQuery = '', chunkFiles = []) {
  let out = indexHtml;
  let replaced = false;
  out = out.replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*>\s*/gi, () => {
    if (replaced) return '';
    replaced = true;
    return `<link rel="stylesheet" href="./${CSS_BUNDLE}${versionQuery}">\n  `;
  });
  let deferred = false;
  for (const file of SECONDARY_SCRIPTS) {
    out = out.replace(new RegExp(`<script\\b[^>]*src=["']\\./${file.replace('.', '\\.')}(\\?[^"']*)?["'][^>]*><\\/script>\\s*`, 'i'), () => { deferred = true; return ''; });
  }
  if (deferred) {
    out = out.replace('</body>', secondaryLoaderScript(versionQuery) + '</body>');
  }
  if (chunkFiles.length) {
    const preloads = chunkFiles.map(f => `<link rel="modulepreload" href="./${f}${versionQuery}">`).join('');
    out = out.replace(/(<link rel="modulepreload" href="\.\/screen-router\.js[^>]*>)/, `$1${preloads}`);
  }
  return minifyHtml(out);
}

async function listDistFiles(dir, prefix = '') {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...await listDistFiles(path.join(dir, entry.name), rel));
    else out.push(rel);
  }
  return out.sort();
}

// Count the requests a cold first load of dist/index.html makes: the document
// itself, its stylesheet/script references, the static chunk imports of those
// scripts, the manifest, the icon and the service-worker script. Dynamic
// import() chunks (lazy-qa, lazy-telecom, Morning/Digest) are NOT counted:
// they are fetched on idle/click after the dashboard is interactive and
// precached by the service worker for offline use (Load/Nav 2026-12-21).
export async function countFirstLoadRequests(dist) {
  const files = new Set(await listDistFiles(dist));
  const requested = new Set(['index.html']);
  const index = await readFile(path.join(dist, 'index.html'), 'utf8');
  for (const ref of extractReferences(index, '.html')) {
    const local = resolveLocal(ref, 'index.html');
    if (local && files.has(local)) requested.add(local);
  }
  const queue = [...requested].filter(f => f.endsWith('.js'));
  const seen = new Set(queue);
  while (queue.length) {
    const file = queue.shift();
    const source = await readFile(path.join(dist, file), 'utf8');
    for (const ref of extractReferences(source, '.js', { staticOnly: true })) {
      const local = resolveLocal(ref, file);
      if (local && files.has(local)) {
        requested.add(local);
        if (local.endsWith('.js') && !seen.has(local)) { seen.add(local); queue.push(local); }
      }
    }
  }
  if (files.has('sw.js')) requested.add('sw.js');
  return [...requested].sort();
}

// Load/Nav 2026-12-21: modulepreload only the chunks the boot entries
// STATICALLY import. Preloading every chunk-*.js (the old behaviour)
// fetched the lazy QA/telecom/Morning chunks on first load too, which
// defeated the lazy split on Chief's phone. Dynamic-only chunks stay
// in dist + SW precache and load on idle/click.
export async function staticChunkPreloads(dist, entryFiles) {
  const chunks = new Set();
  const queue = [...entryFiles];
  const seen = new Set(queue);
  while (queue.length) {
    const file = queue.shift();
    let source;
    try { source = await readFile(path.join(dist, file), 'utf8'); } catch { continue; }
    for (const ref of extractReferences(source, '.js', { staticOnly: true })) {
      const local = resolveLocal(ref, file);
      if (!local || seen.has(local)) continue;
      seen.add(local);
      if (/^chunk-[A-Za-z0-9]+\.js$/.test(local)) chunks.add(local);
      if (local.endsWith('.js')) queue.push(local);
    }
  }
  return [...chunks].sort();
}

export async function build({ root = ROOT, dist = DIST, quiet = false } = {}) {
  const { files, missing } = await collectRuntimeFiles(root);
  if (missing.length) throw new Error(`Build failed: missing runtime files:\n  ${missing.join('\n  ')}`);
  let esbuild;
  try {
    esbuild = await import('esbuild');
  } catch {
    throw new Error('Build failed: esbuild is not installed (run npm ci / npm install) — bundling is required since #219');
  }
  const indexSource = await readFile(path.join(root, 'index.html'), 'utf8');
  const { css: cssFiles, js: jsEntries } = indexAssetRefs(indexSource);
  if (!jsEntries.length) throw new Error('Build failed: index.html names no module script entries to bundle');
  if (!cssFiles.length) throw new Error('Build failed: index.html names no stylesheets to bundle');

  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });

  // 1) Bundle + minify every JS entry with code splitting: entries keep their
  //    names, shared code lands in a small number of chunk-*.js files.
  //    voice-payment.js is an extra entry (it is NOT in index.html, so it is
  //    never fetched on first load): esbuild emits dist/voice-payment.js for
  //    the surfaces' variable dynamic import. The worker is NOT an entry
  //    here — see 1b below (as a main-build entry it dragged transformers
  //    into the shared chunk set and pushed the first load to 26).
  await esbuild.build({
    absWorkingDir: root,
    entryPoints: [...jsEntries, 'voice-payment.js'],
    outdir: dist,
    bundle: true,
    splitting: true,
    format: 'esm',
    minify: true,
    charset: 'utf8',
    legalComments: 'none',
    sourcemap: false,
    logLevel: 'silent',
    chunkNames: 'chunk-[hash]',
  });

  // 1b) Voice transcription worker (Option 1): a SEPARATE esbuild build.
  //     This esbuild does NOT bundle Worker URLs itself (the isolated test
  //     in .voice-payment-option1-impl-scratch/wtest/ proves the URL is left
  //     as-is), so the worker is built as its own entry here, with splitting
  //     off: one self-contained dist/voice-transcribe-worker.js (transformers
  //     inlined, ~2 MB) that the voice entry loads with
  //     `new Worker(new URL('./voice-transcribe-worker.js', import.meta.url))`.
  //     A separate build keeps the main build's partitioning — and the first
  //     load — untouched.
  await esbuild.build({
    absWorkingDir: root,
    entryPoints: ['voice-transcribe-worker.js'],
    outdir: dist,
    bundle: true,
    splitting: false,
    format: 'esm',
    minify: true,
    charset: 'utf8',
    legalComments: 'none',
    sourcemap: false,
    logLevel: 'silent',
  });

  // 2) Bundle + minify all stylesheets, in index.html order, into one file.
  const cssSource = (await Promise.all(cssFiles.map(async file => {
    const source = await readFile(path.join(root, file), 'utf8');
    // The runtime graph already proved every CSS reference resolves; esbuild
    // only minifies here, so strip @import lines whose targets are inlined
    // by this concatenation (there are currently none, kept for safety).
    return source;
  }))).join('\n');
  const cssResult = await esbuild.transform(cssSource, { loader: 'css', minify: true, charset: 'utf8', legalComments: 'none' });
  await writeFile(path.join(dist, CSS_BUNDLE), cssResult.code);

  // 3) Copy the remaining runtime assets (manifest, icon, ...). Stylesheets
  //    named by index.html are in the bundle; standalone stylesheets loaded
  //    on demand (urdu-font.css, #228) are copied as their own files.
  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    if (ext === '.js' || ext === '.mjs' || file === 'index.html' || file === 'sw.js') continue;
    if (ext === '.css' && cssFiles.includes(file)) continue;
    await mkdir(path.dirname(path.join(dist, file)), { recursive: true });
    await cp(path.join(root, file), path.join(dist, file));
  }

  // 3b) Voice payment model + WASM runtime (Option 1): shipped as files,
  //     not bundled — the worker loads them from ./models/whisper-tiny/ and
  //     ./wasm/. The list is explicit so a missing file fails the build
  //     loudly instead of breaking the first mic tap on the phone.
  for (const file of VOICE_MODEL_FILES) {
    await mkdir(path.dirname(path.join(dist, file)), { recursive: true });
    await cp(path.join(root, file), path.join(dist, file));
  }
  await mkdir(path.dirname(path.join(dist, VOICE_WASM_DIST)), { recursive: true });
  await cp(path.join(root, VOICE_WASM_FILE), path.join(dist, VOICE_WASM_DIST));
  // 2026-12-10 hotfix #2: the JSEP glue module the onnxruntime loader
  // dynamically imports at session creation (wasmPaths + filename, resolved
  // against the worker URL). It must sit in wasm/ beside the .wasm it loads
  // (locateFile resolves the .wasm by bare filename from the glue's own
  // dir). Shipping only the .wasm 404d the import and failed BOTH backends.
  await mkdir(path.dirname(path.join(dist, VOICE_WASM_MJS_DIST)), { recursive: true });
  await cp(path.join(root, VOICE_WASM_MJS_FILE), path.join(dist, VOICE_WASM_MJS_DIST));

  // 4) Rewrite + minify index.html to reference the bundles.
  const versionQuery = indexSource.match(/href=["']\.\/styles\.css(\?[^"']*)["']/)?.[1] ?? '';
  const chunkFiles = await staticChunkPreloads(dist, jsEntries.filter(f => !SECONDARY_SCRIPTS.includes(f)));
  // Load phase-4: write lazy-view fragments BEFORE the service-worker step
  // below lists dist, so each fragment is in the precache set (a fragment
  // missing from cache.addAll would 404 offline and strand the screen;
  // a fragment written after would silently miss the precache).
  const { html: lazyHtml, fragments } = extractLazyViews(indexSource);
  for (const [name, fragment] of Object.entries(fragments)) {
    await mkdir(path.join(dist, 'views'), { recursive: true });
    await writeFile(path.join(dist, 'views', `${name}.html`), fragment);
  }
  // Load phase-5: same rule for the dialogs fragment — written before
  // the SW step lists dist, so it lands in the precache set and dialog
  // hydration works offline; a fragment written after would miss it.
  const { html: shellHtml, fragment: dialogsFragment } = extractLazyDialogs(lazyHtml);
  await mkdir(path.join(dist, 'views'), { recursive: true });
  await writeFile(path.join(dist, 'views', 'dialogs.html'), dialogsFragment);
  await writeFile(path.join(dist, 'index.html'), rewriteIndexHtml(shellHtml, versionQuery, chunkFiles));

  // 5) Service worker precaches exactly the bundled dist files (#210 + #219),
  //    EXCEPT the lazy voice assets (isVoiceLazyFile): the ~67 MB model +
  //    WASM would break the all-or-nothing cache.addAll, and the voice
  //    entry + worker are cached on first use instead (fetchAndCache).
  const distFiles = [...await listDistFiles(dist), 'sw.js'].sort();
  if (files.includes('sw.js')) {
    await writeServiceWorker({ root, dist, files: distFiles.filter((f) => !isVoiceLazyFile(f) && !isInstallIconFile(f)) });
  }
  if (!quiet) console.log(`Built static app in dist/ (${distFiles.length} bundled files, ${files.length} source runtime files)`);
  return distFiles;
}

// Generate dist/sw.js: precache exactly the published files and version the cache by their content,
// so every deploy installs a new worker and drops the previous cache (#210).
export async function writeServiceWorker({ root = ROOT, dist = DIST, files }) {
  const hash = createHash('sha256');
  const precached = files.filter(file => file !== 'sw.js');
  for (const file of precached) {
    // Bundled files only exist in dist; fall back to the source tree for
    // callers that still pass source file lists.
    let content;
    try { content = await readFile(path.join(dist, file)); }
    catch { content = await readFile(path.join(root, file)); }
    hash.update(file).update('\0').update(content);
  }
  const source = await readFile(path.join(root, 'sw.js'), 'utf8');
  const cacheMatch = source.match(/const CACHE_NAME = '([^']+)';/);
  const filesMatch = source.match(/const APP_FILES = \[[^\]]*\];/);
  if (!cacheMatch || !filesMatch) throw new Error('Build failed: sw.js must declare CACHE_NAME and APP_FILES');
  const cacheName = `${cacheMatch[1]}-${hash.digest('hex').slice(0, 10)}`;
  const appFiles = ['./', ...precached.map(file => `./${file}`)];
  const output = source
    .replace(cacheMatch[0], `const CACHE_NAME = '${cacheName}';`)
    .replace(filesMatch[0], `const APP_FILES = ${JSON.stringify(appFiles)};`);
  await writeFile(path.join(dist, 'sw.js'), output);
  return { cacheName, appFiles };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await build();
}
