// =====================================================================
// sw.js — the "service worker": what makes the app work offline.
// =====================================================================
//
// WHAT IS A SERVICE WORKER?
// It's a small script that Chrome keeps installed alongside the app and
// that sits between the app and the internet. Every time the app asks for
// a file (a page, a stylesheet, an icon), the request goes through here
// first, and we can answer it from a local "cache" (a saved copy) instead
// of the network. So once the app has been opened once, it opens even in
// airplane mode or a garage with no signal.
//
// Note: your logbook DATA is not in this cache — that lives in IndexedDB
// (see db.js). This cache only holds the app's own files (the "app shell").
//
// UPDATING THE APP: when you change any file, bump the version number in
// CACHE_NAME (e.g. v1 -> v2). Chrome sees sw.js has changed, installs the
// new version, downloads fresh copies of all files, and deletes the old cache.

// v2 = the Hearthbook redesign (new look, dashboard, charts, dark mode).
// v3 = scan receipts/bills, swipeable chart detail cards.
// v4 = optional Google Drive sync.
// v5 = real Google IDs.
// v6 = sync: one shared file (easier joining), sync details.
// v7 = Insurance section, unit rates & standing charge, year-on-year charts, no backup nag while synced.
// v8 = scanner: foreign receipts (EUR), auto-rotate and crop.
// v9 = neutral sharing wording, "Electricity bills" section, home tiles follow the year picker, quiet Google sign-in refresh.
// v10 = house picture, Ask Hearthbook, reminders, tour, customisable sections, app shortcuts, share target.
// v11 = no cheap-rate chip/setting (night sky by the clock), shorter house, tiles + Coming up under it, smaller spending card.
// v12 = simple front-on house, phone reminders bridge (Android app), scan auto-sort, tappable chips, Manuals.
// v13 = safer sync (restore, deletes during sync, resumable upload), sharper manuals + open in another app,
//       your own manuals, rooms, year in review; updates fetch fresh files and reload once.
// v13.1 = Beldray bedroom radiator manual (tagged Bedroom).
// v13.2 = Ecostrad iQ Ceramic 1800W bedroom radiator manual (tagged Bedroom).
// v13.3 = Ecostrad iQ WiFi Heating Element 600W towel rail manual (tagged Bathroom).
// v13.4 = electriQ VSTR9-650-0.6 600W smart towel rail manual (tagged Bathroom).
// v13.5 = Electricity years newest first + "Last 12 months", clearer home tiles heading,
//         receipt scanner fixes (European totals, supplier, contact email, DVLA tax),
//         and only Hearthbook's own caches are cleared on update.
// v13.6 = EGLO Andreas-Z pendant manuals. v13.7 = photos as separate Drive files.
// v13.8 = photo move to Drive resumes after an interruption (no duplicates or
//         empty files), checked uploads, sync file rewritten every 10 photos,
//         one sync at a time, "Moving photos to Drive: 12 of 38" progress.
// v13.9 = no stray word "null" on entry pages, rooms, tagging or year in review.
// v14.0 = tidy home (This month card), house follows the weather, Aug/Sep chart labels, KB size, manual lookup from a label.
// v15.0 = wide layout on computers (sidebar, columns), EDF usage file import + month-by-month year-on-year, security fixes (mortgage chart dates, Content-Security-Policy).
// v14.1 = shown as "Hearth" (cache prefix stays hearthbook-), "Money & energy" card, Weather card on More, electricity months by midpoint, latest-period daily use, "so far" bars, VAT wording (0% 1 Oct 2026 – 31 Mar 2027).
// (Only caches named 'hearthbook-…' are deleted on activate; other apps on the
// same github.io origin keep theirs.)
// v15.1 = Add reminder: standalone one-off or repeating reminders (stored as jobs with a reminder object).
// v15.2 = tap-to-explain words + Words explained page, tap lists instead of drop-downs, green/red result boxes, More info folds, Undo after edits/deletes.
// v15.19 = Home doesn't redraw mid tile-drag (sync waits), tile drag auto-scrolls, More folds stay open, joined phone reuses the owner's Drive folders, bill photos named by bill month, 12 months of Drive backups, Drive tidy result in Sync details, wording/contrast fixes.
// v15.20 = Scan on Home + bill shortcut opens the scanner, Manuals search and one-line list (a page per manual), shorter More with a Settings page, phone reminders on Coming up, More details fold on forms, warranty 1/2/3/5 yr, Electricity this year first + Import usage on top, bill titles made for you, mortgage dates first, bills tile wording.
// v15.21 = Mac/wide Electricity list: bills use the full left column again (they were squashed into a narrow two-column grid when no usage was imported); bill cards say "Meter reading" before the kWh figure.
// v15.22 = the 10 Nov list: bill titles without the amount; Overdue on Home with Done/Dismiss/Renewed; renewed and ended insurance policies; one rule for bills (the month they cover) on Electricity, Year in review and Ask; restore keeps newer edits; same-bill-twice warning; far-future date warning; long lists show 60 at a time.
// v15.23 = Home Spending card: All / Electricity / Receipts (Receipts = everything except electricity bills); "Bills" button renamed Electricity.
// v15.24 = "Bills" shown as "Electricity" everywhere it named the section (Spent card chip, Electricity page boxes, year-on-year line, notes). Display text only.
// v16.0 = the 19 Nov audit fixed: report counts current policies only, mortgage what-if from today's estimated balance + real lender name, one "soon" (30 days), newest-first years, tile wording, minus signs, plain-PDF bills, renewal price, running cost, remortgage checklist, reminder presets, optional Paid by.
// v16.1 = Audit 2: Ask Hearth answers what's due/overdue/renewals/deal end/who paid and uses Year in review's totals; renewed policies never red; one bill-month rule everywhere; mortgage headline = today's estimate; Who paid bars + evens up + Paid by filter; report adds Paid by, kWh, p/kWh, running cost; remortgage ticks saved with the mortgage; lighter install (revalidate instead of re-download, big icons not precached, scanner on Wi-Fi or first use, woff2, smaller manuals).
const CACHE_NAME = 'hearthbook-v16.4';
// Where a shared photo/PDF waits for the app to pick it up (share target).
const SHARE_CACHE = 'hearthbook-share';

// The scanner's libraries (OCR engine + English model + PDF reader) are big
// (~5 MB to download, ~8 MB once saved), so they get their OWN cache with its own version.
// That way an ordinary app update doesn't download them all again, and the
// first install isn't slowed down: they're fetched quietly in the background
// after the app has loaded on Wi-Fi, or when the scanner is first opened
// (v16.1; see "warm-ocr" below). Bump this only when the
// files in vendor/ change.
const OCR_CACHE = 'hearthbook-ocr-v1';
const OCR_FILES = [
  './vendor/tesseract/tesseract.min.js',
  './vendor/tesseract/worker.min.js',
  './vendor/tesseract/eng.traineddata.gz',
  './vendor/pdfjs/pdf.min.mjs',
  './vendor/pdfjs/pdf.worker.min.mjs',
];
// The appliance manuals (about 38 MB of PDFs) get their own cache too, filled
// only when you tap "Save all for offline" in Manuals ("warm-manuals"), not at install.
// The list is in js/manuals.js. v16.1: the PDFs were re-saved smaller with the
// same names; the name stays v1 so manuals already saved for offline aren't
// deleted (they're the same documents, just bigger copies).
const MANUALS_CACHE = 'hearthbook-manuals-v1';
const isManual = (url) => new URL(url).pathname.includes('/manuals/') && /\.pdf$/i.test(new URL(url).pathname);

// Tesseract comes in two builds; only download the one this phone will use.
function ocrCoreFiles() {
  let simd = false;
  try {
    simd = WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
  } catch {}
  const core = simd ? 'tesseract-core-simd-lstm' : 'tesseract-core-lstm';
  return [`./vendor/tesseract/${core}.js`, `./vendor/tesseract/${core}.wasm`];
}

// Every file the app needs to run. If you add a new file, add it here too.
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './report.html',
  './report.css',
  './manifest.json',
  './js/app.js',
  './js/db.js',
  './js/sections.js',
  './js/photos.js',
  './js/backup.js',
  './js/utils.js',
  './js/report.js',
  './js/config.js',
  './js/icons.js',
  './js/charts.js',
  './js/stats.js',
  './js/theme.js',
  './js/periodcard.js',
  './js/scan.js',
  './js/parse.js',
  './js/tariff.js',
  './js/sync.js',
  './js/gdrive.js',
  './js/prefs.js',
  './js/reminders.js',
  './js/mortgage.js',
  './js/mortgageui.js',
  './js/usage.js',
  './js/reminderlogic.js',
  './js/search.js',
  './js/house.js',
  './js/motion.js',
  './js/homeui.js',
  './js/manuals.js',
  './js/native.js',
  './js/autosort.js',
  './js/pdfview.js',
  './js/rooms.js',
  './js/usermanuals.js', './js/sharedmanuals.js', './js/drivebackup.js', './js/drivetidy.js',
  './js/review.js',
  './js/weather.js',
  './js/manuallookup.js',
  './js/homelogic.js',
  './js/vat.js',
  './js/glossary.js',
  './js/tapselect.js',
  './js/outcomes.js',
  './js/formhelp.js',
  './js/duestate.js',
  './js/billmonth.js',
  './js/paidby.js', './js/billcheck.js', // v16.2
  './fonts/inter-latin.woff2',
  './icons/icon.svg',
  './icons/icon-192.png',
  // v16.1: icon-512.png and icon-maskable-512.png are no longer saved here: the
  // app never shows them (the browser fetches them when installing, and the
  // Android app has its own copies built in).
];

// 1) INSTALL: runs once when this version of the service worker is new.
//    We download every app file into the cache.
self.addEventListener('install', (event) => {
  event.waitUntil(
    // v13 used cache: 'reload' (never keep a copy of the previous version's
    // files: GitHub Pages lets browsers keep files for 10 minutes), which
    // downloaded the whole app a second time on the first visit. v16.1:
    // cache: 'no-cache' asks GitHub "has this changed?" for every file: a
    // changed file comes back new (so still never an old copy), an unchanged
    // one is a tiny "not modified" reply and the copy the page just loaded is used.
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL.map((u) => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting())
  );
});

// 2) ACTIVATE: runs after install. We delete caches from older versions.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      // v13.5: only OUR old caches (names starting "hearthbook-"). Other apps on
      // mattytattie.github.io (e.g. Fault Log) share this origin's cache storage,
      // so never touch theirs.
      .then((names) => Promise.all(names.filter((n) => n.startsWith('hearthbook-') && n !== CACHE_NAME && n !== OCR_CACHE && n !== SHARE_CACHE && n !== MANUALS_CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()) // start controlling open pages straight away
  );
});

// 2b) The page sends 'warm-ocr' once it has loaded and gone quiet. We then
//     download the scanner files (only the ones not already saved), so
//     scanning works offline later. If the phone is offline right now it
//     simply tries again next time the app opens.
let warming = null;
async function warmOcr() {
  const cache = await caches.open(OCR_CACHE);
  for (const url of [...OCR_FILES, ...ocrCoreFiles()]) {
    if (await cache.match(url)) continue;
    const response = await fetch(url);
    if (response.ok) await cache.put(url, response);
  }
}
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'warm-ocr') {
    warming = warming || warmOcr().catch(() => {}).finally(() => { warming = null; });
    event.waitUntil(warming);
  }
  if (event.data && event.data.type === 'warm-manuals' && Array.isArray(event.data.files)) {
    manualsWarming = manualsWarming || warmManuals(event.data.files).finally(() => { manualsWarming = null; });
    event.waitUntil(manualsWarming);
  }
});

// 2c) When you tap "Save all for offline" in Manuals (v13: it asks first,
//     ~38 MB), the page sends 'warm-manuals' with the list of PDFs; we save
//     the ones not already saved, one at a time. Otherwise viewing is
//     temporary only; serveManual never saves a new offline copy.
//     (The pdf.js reader used to show them comes along too.) If the
//     phone goes offline half way, the rest are fetched next time.
let manualsWarming = null;
async function warmManuals(files) {
  const cache = await caches.open(MANUALS_CACHE);
  for (const f of files) {
    const url = new URL(f, self.registration.scope).href;
    if (!isManual(url) || new URL(url).origin !== self.location.origin) continue;
    try {
      if (await cache.match(url)) continue;
      const response = await fetch(url);
      if (response.status === 200) await cache.put(url, response);
    } catch (err) { /* offline: try again next time */ }
  }
  try { await warmOcr(); } catch {}
}

// 3) FETCH: runs for every file request the app makes.
//    Strategy "cache first": use the saved copy if we have one, otherwise
//    go to the network (and save a copy for next time).
self.addEventListener('fetch', (event) => {
  const request = event.request;
  // A photo or PDF shared to Hearthbook (manifest "share_target"): keep the
  // file in a cache and open the scanner, which picks it up from there.
  if (request.method === 'POST' && new URL(request.url).pathname.endsWith('/share-target')) {
    event.respondWith(receiveShare(request));
    return;
  }
  // Only handle simple GET requests for our own files.
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  // Manuals: from their own cache; a manual opened before the cache was
  // filled is viewed for this session only.
  if (isManual(request.url)) {
    event.respondWith(serveManual(request));
    return;
  }

  event.respondWith(
    // ignoreSearch: treat "index.html?x=1" the same as "index.html"
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response.status === 200 && !request.headers.has('range')) {
            const copy = response.clone();
            const name = request.url.includes('/vendor/') ? OCR_CACHE : CACHE_NAME;
            caches.open(name).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => {
          // Offline and not cached: for page loads, fall back to the app's main page.
          if (request.mode === 'navigate') return caches.match('./index.html');
          return Response.error();
        });
    })
  );
});

async function serveManual(request) {
  const url = new URL(request.url);
  url.search = '';
  const cache = await caches.open(MANUALS_CACHE);
  const cached = await cache.match(url.href);
  if (cached) return cached;
  try {
    // Viewing must never create an offline copy (including HTTP cache).
    return await fetch(url.href, { cache: 'no-store' });
  } catch (err) {
    return new Response('This guide is not saved on this device. Connect to view it, or use Save on this device in Manuals.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

// 4) SHARE TARGET: Android's Share sheet → Hearthbook. The phone POSTs the
//    file here; nothing goes over the internet.
async function receiveShare(request) {
  try {
    const form = await request.formData();
    const file = form.getAll('media').find((f) => f && typeof f === 'object' && f.size > 0);
    if (file) {
      const cache = await caches.open(SHARE_CACHE);
      await cache.put('./__shared__', new Response(file, { headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name || 'shared') } }));
    }
  } catch (err) {
    console.warn('share failed', err);
  }
  return Response.redirect('./index.html#/scan/shared', 303);
}

// 5) REMINDERS: tapping a notification opens that entry, in the app window
//    that's already open if there is one.
async function openFromNotification(url) {
  const target = new URL(url || './index.html#/home', self.location.href);
  if (target.origin !== self.location.origin) return;
  const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const win = wins.find((w) => new URL(w.url).origin === self.location.origin);
  if (win) {
    win.postMessage({ type: 'open', hash: target.hash });
    if (win.focus) await win.focus();
    return;
  }
  await self.clients.openWindow(target.href);
}
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(openFromNotification(event.notification.data && event.notification.data.url));
});
// Tests can't tap a real notification, so they ask the worker to act as if
// the newest one with this tag was tapped (same code path as above).
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'test-notification-click') {
    event.waitUntil(self.registration.getNotifications({ tag: event.data.tag }).then((list) => {
      const n = list[0];
      if (!n) return;
      n.close();
      return openFromNotification(n.data && n.data.url);
    }));
  }
});
