// =====================================================================
// app.js — the main program: draws each screen and reacts to taps.
// =====================================================================
//
// HOW THE SCREENS WORK ("routing")
// The whole app is ONE web page (index.html). Instead of loading new
// pages, we change the part of the address after the "#" (the "hash"):
//
//   #/home            the dashboard (home screen)
//   #/welcome         the first-run welcome screen
//   #/list/all        every entry
//   #/list/warranty   one section's list
//   #/new             "what do you want to add?" chooser
//   #/new/receipt     blank form for a new receipt
//   #/scan            scan a receipt or bill (photo or PDF) and pre-fill a form
//   #/view/<id>       one entry, with its photos
//   #/edit/<id>       the form, filled in, for editing
//   #/export          "More": manuals, rooms, backup / restore, settings
//   #/manuals         manuals (built-in + your own); #/manual/<file> or u:<id> opens one
//   #/addmanual       add your own manual; #/editmanual/<id>
//   #/rooms           rooms; #/room/<name> one room; #/room/<name>/add bulk tagging
//   #/year/<yyyy>     year in review
//
// Whenever the hash changes, the browser fires a "hashchange" event and we
// call render(), which looks at the hash and draws the matching screen
// into the <main id="app"> box. A nice side effect: the phone's Back button
// works, because each screen has its own address in the history.

import { SECTIONS, getSection, SOON_DAYS, BACKUP_REMINDER_DAYS, soonDaysFor, INSURANCE_TYPES, insuranceTypeLabel, insuranceKindText, annualCost, insKindOf, insStore } from './sections.js';
import { APP_NAME, APP_TAGLINE, ADDRESS } from './config.js';
import * as db from './db.js';
import { compressImage } from './photos.js';
// v16.1: backup.js, drivebackup.js, usage.js and manuallookup.js load when
// first needed (they're still saved for offline in sw.js), so start-up has less to read.
const exportBackup = async (...a) => (await import('./backup.js')).exportBackup(...a);
const restoreBackup = async (...a) => (await import('./backup.js')).restoreBackup(...a);
import { el, fill, addTo, addFirst, infoNote, keepPlace, resultBox, moreInfo, money, totalCost, niceDate, todayISO, daysUntil, dueText, newestFirst, CURRENCIES } from './utils.js';
import { icon } from './icons.js';
import { barChart, sparkline } from './charts.js';
import { periodCard } from './periodcard.js';
import { spendYear, sectionYear, spendInYear, monthlySpend, yearSpend, yearsWithData, monthlyUsage, isSpend, yearsWithSpend, runningCost, upcoming, overdue, readings, usageIntervals, bills, monthName, midMonthKey, coverMonths, spendMonthKey, meterSummary, creditsOf, creditTotal, netCost, afterCredits, creditLabel, CREDIT_TYPES } from './stats.js';
import { vatFor, allInNote, allInPence } from './vat.js';
import { ratesFromText, ratesToText } from './tariff.js';
import { getTheme, setTheme, applyTheme } from './theme.js';
import * as sync from './sync.js';
import * as prefs from './prefs.js';
import * as reminders from './reminders.js';
import { countUp, transition, haptic, reducedMotion } from './motion.js';
import { houseCard, askBox, tourCard, tilesSection, remindersBlock, placePicker, openFolds } from './homeui.js';
import { search as askSearch } from './search.js';
import { classify, addYears } from './autosort.js';
import * as fh from './formhelp.js'; // v15.20
import * as manuals from './manuals.js';
import * as native from './native.js';
import * as rooms from './rooms.js';
import * as userManuals from './usermanuals.js';
const saveBackupToDrive = async (...a) => (await import('./drivebackup.js')).saveBackupToDrive(...a);
import { allowSharedFolder, loadBlob as loadManualBlob, saveOnThisPhone } from './sharedmanuals.js';
import { yearReview, reviewYears, defaultReviewYear } from './review.js';
import * as due from './duestate.js'; // v15.22: dismissed dates, renewed policies, duplicate bills, typo dates
import { backupDue, sizeLabel } from './homelogic.js';
import * as weather from './weather.js';
import * as mort from './mortgage.js';
import * as mortUI from './mortgageui.js';
import * as rem from './reminderlogic.js';
import * as gloss from './glossary.js';
import { billsVsLastYear, comingUpState } from './outcomes.js';
import * as pb from './paidby.js'; // v16.2: one Who paid split
import { billMonthKey, shortMonthLabel } from './billmonth.js'; // v16.2
import { checkBills, mismatchText, mismatchHint, TOLERANCE as BILL_TOL } from './billcheck.js'; // v16.2
import { startTapSelect } from './tapselect.js';

const app = document.getElementById('app');
const WELCOME_KEY = 'hearthbook.welcomed';

// Things we remember while the app is open (not saved to the database).
const state = {
  query: '', // what's typed in the search box
  chartMode: 'all', // dashboard chart: 'all' spending, just 'bills' (shown as "Electricity") or 'receipts' (everything but bills, v15.23)
  chartPick: -1, // which bar is tapped
  chartYear: 0, // dashboard chart: 0 = last 12 months, or a calendar year
  meterYear: 0, // meter chart: 0 = "Last 12 months" (the last 12 periods between readings), or a calendar year
  room: '', // list screen: only this room ('' = every room)
  payer: '', // v16.1: list screen: only what this person paid ('' = everyone)
};

// The name comes from config.js, so renaming is a one-line change.
document.title = APP_NAME;
document.querySelectorAll('[data-app-name]').forEach((n) => (n.textContent = APP_NAME));
applyTheme();
// v15.2: tap-to-explain words and tap lists, on every screen.
gloss.startTerms(app);
startTapSelect(document.body);
// v16.4: opening a form fold (Credits, tariff, More details) used to leave
// the new boxes under the sticky Cancel/Save bar. Scroll them into view.
function revealFormFold(d) {
  requestAnimationFrame(() => {
    const sticky = d.closest('form') && d.closest('form').querySelector('.sticky-actions');
    const focus = d.querySelector('.credit-rows, input, select, textarea') || d;
    if (!sticky) { focus.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
    const gap = 16;
    const br = focus.getBoundingClientRect();
    const sr = sticky.getBoundingClientRect();
    const overflow = br.bottom - (sr.top - gap);
    if (overflow > 0) window.scrollBy({ top: overflow, behavior: 'smooth' });
  });
}
document.addEventListener('toggle', (e) => {
  const d = e.target;
  if (d && d.tagName === 'DETAILS' && d.open && d.closest('form')) revealFormFold(d);
}, true);

// ---------------------------------------------------------------------
// Photo previews
// ---------------------------------------------------------------------
// To show a Blob (photo) on screen we make a temporary "object URL" for
// it. Those use memory until released, so we keep a list and release
// them all each time we draw a new screen.
let objectURLs = [];
function photoURL(blob) {
  const url = URL.createObjectURL(blob);
  objectURLs.push(url);
  return url;
}
function releasePhotoURLs() {
  objectURLs.forEach((u) => URL.revokeObjectURL(u));
  objectURLs = [];
}

// Small helpers for the welcome flag (a display preference, so it's kept
// in localStorage rather than in the logbook database).
const welcomed = () => { try { return localStorage.getItem(WELCOME_KEY) === 'yes'; } catch { return true; } };
const markWelcomed = () => { try { localStorage.setItem(WELCOME_KEY, 'yes'); } catch {} };

// ---------------------------------------------------------------------
// The router: pick a screen based on the address hash
// ---------------------------------------------------------------------
// Screens change with a soft View Transition where the browser has one
// (motion.js), or the "slide in" animation below otherwise.
let firstRender = true;
// v14.9: true while a switch redraws the screen in place (no jump to the top).
let holdScroll = false;
const redrawInPlace = (anchorId) => keepPlace(anchorId, async () => { holdScroll = true; try { await render(); } finally { holdScroll = false; } });
let lastDepth = 0;
// v15.5: where each screen was scrolled to, so going back lands in the same place.
const scrollMemory = new Map();
let lastHash = location.hash;
// Only a tap on a link (tabs, back, tiles, cards) gets the transition;
// saves and redirects swap the screen straight away.
let linkTapAt = 0;
document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('a[href^="#"]')) linkTapAt = performance.now(); }, true);
// v14.9: the bottom + always goes somewhere, even when its address is the
// one already showing (a plain link then does nothing).
document.addEventListener('click', (e) => {
  const add = e.target.closest && e.target.closest('#add');
  if (!add) return;
  e.preventDefault();
  const to = add.getAttribute('href') || '#/new';
  if (location.hash === to) render(); else location.hash = to;
});
async function render() {
  const parts = location.hash.replace(/^#\/?/, '').split('/'); // "#/list/all" -> ["list","all"]
  const depth = { renew: 3, home: 0, '': 0, list: 1, search: 1, export: 1, manuals: 2, findmanual: 3, rooms: 2, glossary: 2, year: 2, upcoming: 1, usage: 2, reminder: 3, new: 2, scan: 2, view: 2, manual: 3, room: 3, addmanual: 3, editmanual: 3, edit: 3 }[parts[0]] ?? 1;
  const direction = depth < lastDepth ? 'back' : 'forward';
  lastDepth = depth;
  if (!firstRender) scrollMemory.set(lastHash, window.scrollY);
  const goingBack = !firstRender && direction === 'back';
  lastHash = location.hash;
  const vt = !firstRender && performance.now() - linkTapAt < 600 && typeof document.startViewTransition === 'function' && !reducedMotion();
  if (firstRender) {
    firstRender = false;
    await drawScreen(parts, false);
    document.body.classList.add('ready'); // fades the launch logo away (index.html)
  } else if (vt) await transition(() => drawScreen(parts, true), { direction });
  else await drawScreen(parts, false);
  const y = goingBack ? scrollMemory.get(location.hash) : undefined;
  if (y) requestAnimationFrame(() => window.scrollTo(0, Math.min(y, document.documentElement.scrollHeight)));
}
// v15.20: the bill form by hand is "#/new/meter/form". A bare "#/new/meter"
// (the Android "Add electricity bill" shortcut, old bookmarks) opens the
// bill scanner instead — it has "Add bill by hand instead" if needed.
const formHash = (type) => (type === 'meter' ? '#/new/meter/form' : `#/new/${type}`);
// v15.20: if a slow screen finishes after a newer one has already drawn
// (two quick taps), it would cover it; draw the current screen again.
let drawSeq = 0, drawnSeq = 0;
async function drawScreen(parts, viaTransition) {
  const seq = ++drawSeq;
  releasePhotoURLs();
  const [page, arg] = parts;
  if (page === 'new' && arg === 'meter' && !parts[2] && !pendingScan) { location.replace('#/scan/meter'); return; }
  if (page !== 'manual') { clearPdfChrome(); if (pdfView) { try { pdfView.destroy(); } catch {} pdfView = null; } }
  if (!holdScroll) window.scrollTo(0, 0);
  setChrome(page, arg);
  try {
    if (page === 'new' && arg) await renderForm(arg, null);
    else if (page === 'new') renderChooser();
    else if (page === 'scan') await renderScan(arg);
    else if (page === 'search') renderSearch(arg ? decodeURIComponent(arg) : '');
    else if (page === 'edit') await renderForm(null, arg);
    else if (page === 'renew') await renderForm('insurance', null, { renewOf: arg ? decodeURIComponent(arg) : '' }); // v15.22
    else if (page === 'view') await renderDetail(arg);
    else if (page === 'export' && arg === 'settings') await renderSettings();
    else if (page === 'export') await renderExport();
    else if (page === 'list') await renderList(arg || 'all', /^\d{4}$/.test(parts[2] || '') ? Number(parts[2]) : 0);
    else if (page === 'manuals') await renderManuals(arg ? decodeURIComponent(arg) : '');
    else if (page === 'manual') await renderManualViewer(arg ? decodeURIComponent(arg) : '');
    else if (page === 'addmanual') await renderManualForm(null, arg);
    else if (page === 'findmanual') await renderManualLookup();
    else if (page === 'editmanual') await renderManualForm(arg ? decodeURIComponent(arg) : '');
    else if (page === 'rooms') await renderRooms();
    else if (page === 'room' && parts[2] === 'add') await renderRoomTagger(decodeURIComponent(arg || ''));
    else if (page === 'room') await renderRoom(decodeURIComponent(arg || ''));
    else if (page === 'upcoming') await renderUpcoming(arg || '');
    else if (page === 'usage') await renderUsageImport();
    else if (page === 'reminder') await renderReminderForm(arg ? decodeURIComponent(arg) : '');
    else if (page === 'glossary') renderGlossary(arg || '');
    else if (page === 'year') await renderYearReview(/^\d{4}$/.test(arg || '') ? Number(arg) : defaultReviewYear(await db.getAllEntries())); // v15.22: January → the year just ended
    else if (page === 'welcome') renderWelcome();
    else await renderHome();
  } catch (err) {
    console.error(err);
    fill(app, el('div', { class: 'card error' }, 'Something went wrong: ' + err.message));
  }
  if (seq < drawnSeq) { render(); return; }
  drawnSeq = seq;
  // Replay the gentle "slide in" animation for the new screen.
  app.classList.remove('screen-in');
  if (viaTransition || holdScroll) return;
  void app.offsetWidth;
  app.classList.add('screen-in');
}

// Bottom navigation: highlight the current tab and point "+" at the
// right section. Hidden on the form and welcome screens.
function setChrome(page, arg) {
  const tab =
    (page === 'list' && arg === 'meter') || page === 'usage' ? 'meter'
    : page === 'list' || page === 'view' || page === 'new' ? 'list'
    : ['export', 'manuals', 'manual', 'addmanual', 'editmanual', 'findmanual', 'rooms', 'room', 'year', 'glossary'].includes(page) ? 'export'
    : 'home';
  document.querySelectorAll('.bottom-nav [data-tab]').forEach((a) => {
    const on = a.dataset.tab === tab;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  // v15.0: the sidebar's extra shortcuts (wide screens only) light up too.
  const side = page === 'upcoming' ? 'upcoming' : page === 'list' && arg === 'mortgage' ? 'mortgage' : ['manuals', 'manual', 'addmanual', 'editmanual', 'findmanual'].includes(page) ? 'manuals' : page === 'year' ? 'year' : '';
  document.querySelectorAll('.bottom-nav [data-side]').forEach((a) => {
    const on = a.dataset.side === side;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  document.querySelectorAll('.bottom-nav [data-tab]').forEach((a) => a.classList.toggle('side-dim', Boolean(side) && a.classList.contains('active')));
  applyNavPrefs();
  const add = document.getElementById('add');
  // v14.9: on a section's screen, + opens the scanner set to that section
  // (with "Add by hand instead" on it); everywhere else, the Add chooser.
  if (add) add.href = page === 'list' && arg && arg !== 'all' && getSection(arg).id === arg ? `#/scan/${arg}` : '#/new';
  const bare = page === 'edit' || page === 'renew' || page === 'reminder' || (page === 'new' && arg) || page === 'welcome' || page === 'scan' || page === 'manual';
  document.body.classList.toggle('no-nav', bare);
}

// Sections hidden on this phone also leave the bottom bar (prefs.js).
function applyNavPrefs() {
  const meter = document.getElementById('nav-meter');
  if (meter) meter.hidden = prefs.isHidden('meter');
  const mortgage = document.getElementById('side-mortgage');
  if (mortgage) mortgage.hidden = prefs.isHidden('mortgage');
}
addEventListener('hearthbook:prefs', applyNavPrefs);

// The pill-shaped section filters at the top of the list.
function tabs(current, year = 0) {
  const all = [{ id: 'all', label: 'All', glyph: 'list', tone: 'brand' }, ...prefs.orderedSections()];
  // v14.9: the chip row keeps its scroll position between screens, with the
  // picked chip in view (it used to spring back to "All").
  const nav = el(
    'nav',
    { class: 'tabs', 'aria-label': 'Sections', onscroll: (ev) => { state.tabsLeft = ev.currentTarget.scrollLeft; }, onclick: (ev) => { state.tabsLeft = ev.currentTarget.scrollLeft; } },
    all.map((s) =>
      el(
        'a',
        { href: `#/list/${s.id}${year ? '/' + year : ''}`, class: 'tab' + (s.id === current ? ' active' : ''), 'data-section': s.id, 'data-tone': s.tone, 'aria-current': s.id === current ? 'page' : null },
        icon(s.glyph, 18),
        s.label
      )
    )
  );
  let tries = 0;
  const key = current + ':' + year;
  const place = () => {
    if (!nav.isConnected || nav.clientWidth < 2) { if (tries++ < 30) requestAnimationFrame(place); return; }
    const chips = [...nav.querySelectorAll('.tab')];
    const on = nav.querySelector('.tab.active');
    // v16.5: only snap when this section first opens. After that the row
    // stays where you swipe it. (v16.4 also snapped on scrollend and on a
    // sync redraw, which pinged the row back to the end.)
    const opening = state.tabsSection !== key;
    // v16.4: if a neighbouring chip is half-cut off, hide it, so you
    // never get a cut-off label like "ceipts". The active chip stays in view.
    // Pick one scroll position where every neighbour is fully shown or fully
    // hidden (a leftover sliver used to peek into the gap).
    if (opening && on && chips.length) {
      const items = chips.map((t) => ({ left: t.offsetLeft, right: t.offsetLeft + t.offsetWidth }));
      const view = nav.clientWidth;
      const ai = Math.max(0, chips.indexOf(on));
      const start = (i) => (i === 0 ? 0 : items[i].left);
      const fits = (i, j) => items[j].right - start(i) <= view + 1;
      const maxSl = Math.max(0, nav.scrollWidth - view);
      let bestLen = -1, bestSl = start(ai);
      for (let i0 = 0; i0 <= ai; i0++) {
        for (let i1 = ai; i1 < items.length; i1++) {
          if (!fits(i0, i1)) continue;
          const sl = Math.min(Math.max(0, start(i0)), maxSl);
          if (items[ai].left < sl - 1 || items[ai].right > sl + view + 1) continue;
          const prevOk = i0 === 0 || items[i0 - 1].right <= sl + 1;
          const nextOk = i1 === items.length - 1 || items[i1 + 1].left >= sl + view - 1;
          if (!prevOk || !nextOk) continue;
          const len = i1 - i0;
          if (len > bestLen) { bestLen = len; bestSl = sl; }
        }
      }
      nav.scrollLeft = bestLen >= 0 ? bestSl : Math.min(Math.max(0, items[ai].left), maxSl);
      state.tabsSection = key;
    } else {
      nav.scrollLeft = state.tabsLeft || 0;
    }
    state.tabsLeft = nav.scrollLeft;
  };
  requestAnimationFrame(() => requestAnimationFrame(place));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => requestAnimationFrame(place));
  return nav;
}

// A coloured rounded square with the section's icon.
function sectionBadge(section, size = 'md') {
  return el('span', { class: `badge badge-${size}`, 'data-tone': section.tone || 'slate' }, icon(section.glyph, size === 'lg' ? 28 : size === 'sm' ? 18 : 22));
}

// A little pop-up message at the bottom of the screen, e.g. "Saved".
function toast(message, undo) {
  document.querySelectorAll('.toast').forEach((o) => o.remove());
  const life = undo ? 6000 : 2200;
  let done = false;
  const t = el('div', { class: 'toast' + (undo ? ' has-undo' : ''), role: 'status', id: 'toast' }, icon('check', 18), message,
    undo ? el('button', { type: 'button', class: 'toast-undo', id: 'toast-undo', onclick: async () => { if (done) return; done = true; t.remove(); try { await undo(); } catch (err) { console.error(err); } } }, 'Undo') : null);
  addTo(document.body, t);
  setTimeout(() => t.classList.add('out'), life);
  setTimeout(() => { done = true; t.remove(); }, life + 400);
}
// v15.2: put a record back the way it was (undo after an edit or delete).
// It's saved again as a normal change with a new updatedAt, so on sync it
// beats the delete or the edit on every phone. Same record, same format.
async function restoreEntry(prev, msg = 'Put back') {
  const back = { ...prev, updatedAt: new Date().toISOString() };
  await db.saveEntry(back);
  await sync.recordSave(back.id);
  toast(msg);
  return back;
}
// v15.2: undo adding a brand-new entry = delete it again (normal delete).
async function undoNew(id) {
  await db.deleteEntry(id);
  await sync.recordDelete(id);
}

// Screen header: optional back link, large title, optional subtitle.
function screenHead(title, { back, sub, id, action } = {}) {
  return el(
    'header',
    { class: 'screen-head' },
    back ? el('a', { class: 'back', href: back.href }, icon('back', 20), back.label) : null,
    el('div', { class: 'screen-title-row' },
      el('h1', { class: 'screen-title', id }, title),
      action || null
    ),
    sub ? el('p', { class: 'screen-sub' }, sub) : null
  );
}

// "You haven't made a backup" banner, if it's due.
// v14: only when a backup is actually overdue (homelogic.js backupDue): never
// while Drive sync is working or synced in the last 7 days, not for a logbook
// less than a month old, and otherwise after 30 days without a backup file.
async function backupReminder(everything) {
  const ownManuals = await userManuals.list();
  const count = everything.length + ownManuals.length;
  if (count === 0) return null;
  const lastBackup = await db.getMeta('lastBackup');
  const oldestAdded = [...everything.map((e) => e.createdAt || ''), ...ownManuals.map((m) => m.addedAt || '')].filter(Boolean).sort()[0] || null;
  const { due, days } = backupDue({ count, lastBackup, syncHealthy: await sync.isHealthy(), lastSync: (await sync.getConfig()).lastSync || null, oldestAdded, limitDays: BACKUP_REMINDER_DAYS });
  if (!due) return null;
  return el(
    'div',
    { class: 'banner warn compact', id: 'backup-reminder', role: 'note' },
    el('span', { class: 'banner-icon' }, icon('alert', 20)),
    el('div', { class: 'banner-body' },
      el('p', { class: 'banner-title' }, days === null ? 'No backup yet' : `Last backup was ${days} days ago.`),
      el('p', { class: 'small' }, ['off', 'unconfigured'].includes(sync.getStatus().state) ? 'Your logbook only lives on this phone.' : 'Drive sync shares changes, including deletes. Save a separate backup every month.')
    ),
    el('a', { class: 'btn small-btn', href: '#/export' }, 'Back up')
  );
}

// Short "in 5 months" style text for the small dashboard chips.
function shortDue(days) {
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days >= 730) return `In ${Math.round(days / 365.25)} years`;
  if (days > 90) return `In ${Math.round(days / 30.44)} months`;
  return `In ${days} days`;
}

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

// ---------------------------------------------------------------------
// WELCOME screen (first run)
// ---------------------------------------------------------------------
function renderWelcome() {
  document.body.classList.add('no-nav'); // a clean, full-screen first impression
  const point = (glyph, tone, title, text) =>
    el('li', { class: 'welcome-point' }, el('span', { class: 'badge badge-md', 'data-tone': tone }, icon(glyph)), el('div', {}, el('strong', {}, title), el('span', {}, text)));
  fill(app,
    el(
      'section',
      { class: 'welcome', id: 'welcome', 'aria-labelledby': 'welcome-title' },
      el('img', { class: 'welcome-logo', src: 'icons/icon.svg', alt: '', width: '88', height: '88' }),
      el('h1', { id: 'welcome-title' }, `Welcome to ${APP_NAME}`),
      el('p', { class: 'welcome-lead' }, `${APP_TAGLINE} Receipts, warranties, jobs, electricity bills and insurance for ${ADDRESS.toLowerCase() === 'my home' ? 'your home' : ADDRESS} — in one tidy place.`),
      el(
        'ul',
        { class: 'welcome-points' },
        point('receipt', 'teal', 'Snap it, file it', 'Photograph receipts and labels; they’re shrunk to save space.'),
        point('shield', 'violet', 'Never miss an expiry', `Warranties, renewals and jobs due within ${SOON_DAYS} days are flagged.`),
        point('lock', 'indigo', 'Private by design', 'Everything stays on this phone unless you turn on sharing with your own Google Drive. Works offline.')
      ),
      el('div', { class: 'welcome-actions' },
        el('button', { class: 'btn btn-lg', id: 'welcome-start', type: 'button', onclick: () => { markWelcomed(); location.replace('#/home'); } }, 'Get started'),
        el('button', { class: 'btn btn-lg ghost', id: 'welcome-restore', type: 'button', onclick: () => { markWelcomed(); location.replace('#/export'); } }, icon('upload', 20), 'I have a backup file')
      )
    )
  );
}

// ---------------------------------------------------------------------
// HOME: the dashboard
// ---------------------------------------------------------------------
async function renderHome() {
  const everything = (await db.getAllEntries()).sort(newestFirst);
  if (everything.length === 0 && !welcomed()) return renderWelcome();
  if (everything.length) markWelcomed(); // existing users never see it

  const year = new Date().getFullYear();
  const head = el(
    'header',
    { class: 'dash-head' },
    el('p', { class: 'eyebrow' }, greeting()),
    el('h1', { class: 'screen-title' }, ADDRESS),
    el('p', { class: 'screen-sub' }, new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))
  );

  if (everything.length === 0) {
    fill(app,
      el('div', { class: 'dash', id: 'dashboard' },
        head,
        // polish: an empty home shows just the first step (and the quick tour on first open).
        houseCard([], { ask: false }), // the weather question waits until there's an entry
        el('div', { class: 'empty empty-hero' },
          el('div', { class: 'empty-art' }, icon('home', 44)),
          el('h2', {}, 'Your logbook is empty'),
          el('p', {}, 'Add your first receipt, warranty, job, electricity bill or policy. It takes a few seconds.'),
          el('div', { class: 'stack' },
            el('a', { class: 'btn btn-lg', href: '#/new', id: 'empty-add' }, icon('plus', 20), 'Add first entry'),
            el('a', { class: 'btn link-btn', href: '#/export', id: 'empty-restore' }, 'I have a backup file')
          )
        ),
        tourCard()
      )
    );
    return;
  }

  // v14.8: "Include mortgage" adds the mortgage payments (made-up entries, never saved).
  const spendSrc = withMortgage(everything);
  const mortOn = spendSrc !== everything;
  const homeCover = coverMonths(spendSrc); // v16.2
  const thisYear = spendInYear(spendSrc, year, { cover: homeCover });
  const lastYear = spendInYear(spendSrc, year - 1);
  const countThisYear = everything.filter((e) => (e.date || '').startsWith(String(year))).length;

  // --- Hero: spend this year ---
  // The card opens the logbook filtered to this year; each little chip
  // opens that section for the year (e.g. Receipts 2026, Electricity 2026).
  const heroChip = (s) => {
    const v = spendInYear(spendSrc.filter((e) => e.type === s.id), year);
    const name = s.id === 'meter' ? 'Electricity' : s.label.split(' ')[0]; // v15.24: was 'Bills' (display only; id stays 'meter')
    return v > 0 ? el('a', { class: 'hero-chip', href: `#/list/${s.id}/${year}`, 'data-section': s.id, 'aria-label': `${s.label} in ${year}: ${money(v)}` }, icon(s.glyph, 14), `${name} ${money(Math.round(v)).replace(/\.\d\d$/, '')}`) : null;
  };
  const heroChips = () => prefs.orderedSections().map(heroChip).filter(Boolean);
  const hero = el(
    'div',
    { class: 'hero', id: 'spend-card', 'data-href': `#/list/all/${year}`, onclick: (ev) => { if (!ev.target.closest('a')) location.hash = `#/list/all/${year}`; } },
    el('a', { class: 'hero-label', href: `#/list/all/${year}`, id: 'spend-link' }, `Spent in ${year}`, icon('chevron', 14)),
    el('p', { class: 'hero-value', id: 'spend-year' }, money(thisYear)),
    // v13: "Year in review" is a small link on the summary line, so the card stays compact.
    el('p', { class: 'hero-sub' }, `${countThisYear} entr${countThisYear === 1 ? 'y' : 'ies'} · ${money(lastYear)} in ${year - 1} · `,
      el('a', { class: 'hero-review', href: `#/year/${defaultReviewYear(everything)}`, id: 'year-review-link' }, 'Year in review ›')),
    // v14.6: say what the total counts (Year in review adds insurance; the charts use months used).
    infoNote(`Electricity bills by the month they cover, as charged · insurance not included${mortOn ? ' · incl. mortgage' : ''}`, { id: 'spend-basis', cls: 'hero-sub hero-basis', label: 'What this total counts' }),
    el('div', { class: 'hero-split' }, heroChips()),
    // v16.2: who paid this year's spending (Paid by field), same entries as the total
    paidSplitLine(spendSrc.filter((e) => isSpend(e) && !e.mortgagePaid && e.type !== 'mortgage' && Number(e.cost) && spendYear(e, homeCover) === year),
      { id: 'home-paid-split', year, round: true, note: mortOn ? 'mortgage not included' : '' }),
    mortgageSwitch(everything, 'home')
  );

  // --- Next due / expiring ---
  const next = upcoming(everything)[0];
  const late = overdue(everything);
  const mEnded = mortgageEnded(everything); // v15.22
  // Insurance renewing within its 30-day window is always flagged.
  const renewSoon = upcoming(everything).filter((e) => e.type === 'insurance' && daysUntil(e.dueDate) <= soonDaysFor(e));
  const nextCard = el(
    'a',
    { class: 'stat-card', id: 'next-due', href: next ? `#/view/${next.id}` : '#/list/warranty' },
    el('span', { class: 'stat-label' }, icon('clock', 16), 'Next due'),
    next
      ? [
          el('span', { class: 'stat-value' }, niceDate(next.dueDate)),
          el('span', { class: 'stat-title' }, next.title),
          el('span', { class: 'pill ' + (daysUntil(next.dueDate) <= soonDaysFor(next) ? 'soon' : 'calm'), title: dueText(getSection(next.type).dueWord || 'due', daysUntil(next.dueDate)) }, shortDue(daysUntil(next.dueDate))),
        ]
      : [el('span', { class: 'stat-value muted' }, 'Nothing due'), el('span', { class: 'stat-title' }, 'Add warranty expiry or service dates to see them here.')],
    late.length + (mEnded ? 1 : 0) ? el('span', { class: 'stat-foot' }, `${late.length + (mEnded ? 1 : 0)} expired / overdue`) : null,
    renewSoon.filter((e) => e !== next).length
      ? el('span', { class: 'stat-foot', id: 'next-due-renewal' }, `${renewSoon.length === 1 ? renewSoon[0].title + ' renews' : renewSoon.length + ' policies renew'} within ${getSection('insurance').soonDays} days`)
      : null
  );

  // --- Latest meter reading ---
  const r = readings(everything);
  const latest = r[r.length - 1];
  const intervals = usageIntervals(everything);
  const lastInterval = intervals[intervals.length - 1];
  const meterCard = el(
    'a',
    { class: 'stat-card', id: 'latest-reading', href: '#/list/meter' },
    el('span', { class: 'stat-label' }, icon('gauge', 16), 'Latest reading'),
    latest
      ? [
          el('span', { class: 'stat-value' }, fmtReading(latest.meterValue), el('small', {}, ` ${latest.meterUnit || ''}`)),
          el('span', { class: 'stat-title' }, niceDate(latest.date)),
          lastInterval && lastInterval.to === latest
            ? el('span', { class: 'pill calm' }, `≈ ${lastInterval.perDay.toFixed(1)} ${lastInterval.unit}/day`)
            : null,
        ]
      : [el('span', { class: 'stat-value muted' }, 'No readings'), el('span', { class: 'stat-title' }, 'Log a meter reading to track usage.')]
  );

  // --- Last bill ---
  // v15.22: a bill dated in the future (a typo) isn't the "last bill"
  const bAll = bills(everything);
  const b = bAll.filter((x) => (x.date || '').slice(0, 10) <= todayISO()).length ? bAll.filter((x) => (x.date || '').slice(0, 10) <= todayISO()) : bAll;
  const lastBill = b[b.length - 1];
  const prevBill = b[b.length - 2];
  // v14.6: the Last bill card follows the "After EDF credits" switch, names the
  // month the bill is for (as the charts do) and compares with the bill before.
  const netHome = netOnFor(everything);
  const billCover = coverMonths(everything);
  const lastCost = lastBill ? shownCost(lastBill, netHome) : 0;
  const lastFor = lastBill ? spendMonthKey(lastBill, billCover) : '';
  let billCard = null;
  if (lastBill) {
    const diff = prevBill ? lastCost - shownCost(prevBill, netHome) : null;
    const prevFor = prevBill ? spendMonthKey(prevBill, billCover) : '';
    billCard = el(
      'a',
      { class: 'stat-card wide', id: 'last-bill', href: `#/view/${lastBill.id}` },
      el('div', { class: 'wide-main' },
        el('span', { class: 'stat-label' }, icon('bolt', 16), netHome && creditsOf(lastBill).length ? 'Last bill, after credits' : 'Last bill'),
        el('span', { class: 'stat-value', id: 'last-bill-value' }, money(lastCost)),
        el('span', { class: 'stat-title', id: 'last-bill-for' }, `${lastBill.supplier || 'Bill'} · for ${longMonth(lastFor)} · paid ${niceDate(lastBill.date)}`),
        diff !== null
          ? el('span', { class: 'pill ' + (diff > 0 ? 'up' : diff < 0 ? 'down' : ''), id: 'last-bill-change' }, Math.abs(diff) < 0.005 ? `Same as the ${longMonth(prevFor)} bill` : `${diff > 0 ? '▲' : '▼'} ${money(Math.abs(diff))} vs ${longMonth(prevFor)} bill`)
          : null
      ),
      sparkline(b.slice(-12).map((x) => shownCost(x, netHome)), { width: 112, height: 48 })
    );
  }

  // --- Section tiles: count and £ for the year picked in the chart
  // (the "12 months" view shows this calendar year, "2026 so far", with a
  // "Calendar year, 1 Jan – today" line under it, v13.5). Press and hold
  // (or Edit) to hide / reorder sections on this phone (homeui.js). ---
  const tiles = tilesSection({ everything, sectionTile, thisYear: year, onChange: () => { applyNavPrefs(); redrawHero(); } });
  function drawTiles() { tiles.draw(state.chartYear || year, { rolling: !state.chartYear }); }

  // --- Spending chart ---
  const chartCard = el('section', { class: 'card chart-card', id: 'spend-chart', 'aria-labelledby': 'chart-title' });
  const years = yearsWithSpend(everything); // v16.0: years with spending in them (v15.22: every year with anything)
  if (state.chartYear && !years.includes(state.chartYear)) state.chartYear = 0;
  function drawChart() {
    // v14.5: the Electricity page's "After EDF credits" switch also applies to these bars.
    const netOn = prefs.afterCreditsOn() && everything.some((e) => e.type === 'meter' && creditsOf(e).length);
    const base = withMortgage(netOn ? afterCredits(everything) : everything);
    // v15.23: "Receipts" = everyday spending: everything except electricity bills
    // (and the "Include mortgage" payments, which aren't receipts).
    const source = state.chartMode === 'bills' ? base.filter((e) => e.type === 'meter')
      : state.chartMode === 'receipts' ? base.filter((e) => e.type !== 'meter' && !e.mortgagePaid) : base;
    const yr = state.chartYear;
    // v14.1: energy bills count under the month they cover (3 Sep–3 Oct → Sep),
    // the same month the Electricity page shows them under.
    const cover = coverMonths(everything);
    let months, months13, sub;
    if (yr) {
      // One calendar year, with last year's same months as faded bars.
      const prevYear = yearSpend(source, yr - 1, { cover });
      months = yearSpend(source, yr, { cover }).map((m, i) => ({ ...m, compare: prevYear[i].value, compareTitle: prevYear[i].title }));
      months13 = prevYear; // in this view the "previous" month is the same month last year
      // Compare like with like: this year so far vs the same months last year.
      const upTo = yr === year ? new Date().getMonth() + 1 : 12;
      const now = totalCost(months.slice(0, upTo).map((m) => ({ cost: m.value })));
      const then = totalCost(prevYear.slice(0, upTo).map((m) => ({ cost: m.value })));
      const total = totalCost(months.map((m) => ({ cost: m.value })));
      const d = now - then;
      sub = el('p', { class: 'card-sub', id: 'chart-sub' }, `${yr} · ${money(total)}`,
        then > 0 ? el('span', { class: 'yoy ' + (d > 0 ? 'up' : 'down'), id: 'chart-yoy' }, ` ${d > 0 ? '▲' : '▼'} ${money(Math.abs(d))} vs ${yr - 1}${upTo < 12 ? ' (Jan–' + months[upTo - 1].short + ')' : ''}`) : el('span', { class: 'yoy', id: 'chart-yoy' }, ` · nothing in ${yr - 1} to compare`));
    } else {
      months13 = monthlySpend(source, 13, new Date(), { cover }); // one extra so the first month has a "previous"
      months = months13.slice(1);
      sub = el('p', { class: 'card-sub', id: 'chart-sub' }, `Last 12 months · ${money(totalCost(months.map((m) => ({ cost: m.value }))))}`);
    }
    // Default to the latest month that actually has some spending.
    let pick = state.chartPick;
    if (pick < 0) { pick = yr === year ? new Date().getMonth() : months.length - 1; while (pick > 0 && !months[pick].value) pick--; }
    const seg = (mode, label) =>
      el('button', { type: 'button', class: 'seg-btn' + (state.chartMode === mode ? ' active' : ''), 'aria-pressed': String(state.chartMode === mode), 'data-mode': mode,
        onclick: () => { state.chartMode = mode; state.chartPick = -1; drawChart(); } }, label);
    let chart;
    const card = periodCard({
      id: 'month-card',
      label: 'month',
      count: months.length,
      index: pick,
      render: (i) => monthDetail(months[i], months13[i], source, Boolean(yr), cover),
      onChange: (i) => { state.chartPick = i; chart.select(i); },
    });
    chart = barChart(months, { height: 150, selected: pick, format: (v) => money(Math.round(v)).replace(/\.\d\d$/, ''),
      describe: yr ? (bar, v) => `${bar.title}: ${money(v)}; ${bar.compareTitle}: ${money(bar.compare)}` : undefined,
      onSelect: (i) => { state.chartPick = i; chart.select(i); card.show(i); } });
    fill(chartCard,
      el('div', { class: 'card-head' },
        el('div', {}, el('h2', { class: 'card-title', id: 'chart-title' }, 'Spending'), sub),
        el('div', { class: 'seg', role: 'group', 'aria-label': 'Chart shows' }, seg('all', 'All'), seg('bills', 'Electricity'), seg('receipts', 'Receipts')) // v15.23: 'bills' kept as the internal value
      ),
      yearPicker('chart-years', years, yr, (y) => { state.chartYear = y; state.chartPick = -1; drawChart(); }, '12 months'),
      chart,
      yr ? el('p', { class: 'chart-legend' }, el('i', { class: 'lg-now' }), String(yr), el('i', { class: 'lg-then' }), String(yr - 1)) : null,
      cover.size && state.chartMode !== 'receipts' ? infoNote(`Energy bills count for the months used (the month each bill covers)${netOn ? ', after credits' : ''}. Insurance isn’t included.`, { id: 'chart-cover-note', cls: 'chart-hint', label: 'What the bars count' }) : null,
      card); // fill() skips the null (replaceChildren would print it as "null")
    drawTiles(); // the tiles follow the year picker
  }
  drawChart();

  // --- Coming up & recent ---
  // v16.0: everything due in the next SOON_DAYS (30) days, the same things the
  // house's "N due within 30 days" chip counts (was the first 3 + renewals);
  // with nothing that close, just the next one.
  // v16.1: "next 30 days" means exactly that: a mortgage deal ending further
  // off isn't in the list; it gets its own line below (from 6 months before).
  const within = upcoming(everything).filter((e) => daysUntil(e.dueDate) <= SOON_DAYS);
  const soonList = within.length ? within : upcoming(everything).filter((e) => e.type !== 'mortgage').slice(0, 1);
  // v15.22: overdue things get their own strip above Coming up (they never showed on Home)
  const overdueBox = overdueStrip(everything);
  const dealNotice = mortgageNotice(everything, soonList);
  const recent = everything.filter((e) => !rem.isReminder(e)).slice(0, 4);

  // --- Ask Hearthbook: while you type, the rest of the dashboard steps aside ---
  const dash = el('div', { class: 'dash', id: 'dashboard' });
  const ask = askBox({ getEntries: () => db.getAllEntries(), entryCard, ...askSums, onAsking: (on) => dash.classList.toggle('is-asking', on) });
  // v15.20: one tap from Home to the scanner (was + → Scan receipt or bill).
  const scanBtn = el('a', { class: 'btn home-scan', id: 'home-scan', href: '#/scan' }, icon('scan', 20), 'Scan a receipt or bill');
  function redrawHero() { fill(hero.querySelector('.hero-split'), ...heroChips()); }

  const comingUp = soonList.length || dealNotice
    ? el('section', { class: 'group', id: 'coming-up', 'aria-labelledby': 'coming-up-title' },
        el('div', { class: 'group-head' }, el('h2', { id: 'coming-up-title' }, 'Coming up', within.length ? el('small', { class: 'group-sub', id: 'coming-up-window' }, ` next ${SOON_DAYS} days`) : null), comingUpLink()),
        soonList.length ? el('div', { class: 'list' }, soonList.map((e) => entryCard(e.type === 'mortgage' ? { ...e, title: `${e.supplier || 'Mortgage'} deal ends ${niceDate(e.dueDate)}` } : { ...e, __upcoming: true, __nudge: renewalNudgeText(e, everything) }))) : null,
        dealNotice,
        remindersBlock({ compact: true, getEntries: () => db.getAllEntries(), rerender: () => render() }))
    : null;
  const banner = await backupReminder(everything);
  const statGrid = el('div', { class: 'stat-grid' }, nextCard, meterCard, billCard);

  if (!prefs.homeTidy()) {
    // The v13.9 layout, everything on show (More → "Tidy home screen" off).
    addTo(dash, head, ask, scanBtn, tourCard(), houseCard(everything, { overdue: overdueRows(everything).length }), tiles.element, overdueBox, comingUp, banner, hero, statGrid, chartCard,
      el('section', { class: 'group', id: 'recent' },
        el('div', { class: 'group-head' }, el('h2', {}, 'Recent'), el('a', { href: '#/list/all', class: 'link' }, 'See all')),
        el('div', { class: 'list' }, recent.map(entryCard))));
    fill(app, dash);
    const heroValue = document.getElementById('spend-year');
    if (heroValue) countUp(heroValue, thisYear, (v) => money(v));
    return;
  }

  // v14 tidy home (Option 2): house, tiles, Coming up on top; spending, the
  // meter / bill cards and the chart fold into one "Money & energy" card that
  // opens on a tap and remembers (this phone) whether you left it open.
  // Recent and the tour moved to More. Nothing removed.
  // v14.6: same basis as the chart inside (bills for the months used, after
  // credits when the switch is on), and the last bill names the month it's for.
  const now = new Date();
  const monthSpent = monthlySpend(withMortgage(netHome ? afterCredits(everything) : everything), 1, now, { cover: billCover })[0].value;
  const summaryText = [monthSpent > 0 ? `${money(monthSpent)} spent in ${MONTH_LONG[now.getMonth()]} so far` : null, lastBill ? `last bill ${money(lastCost)} for ${longMonth(lastFor)}` : null].filter(Boolean).join(' · ');
  const summary = summaryText ? summaryText[0].toUpperCase() + summaryText.slice(1) : 'Nothing spent yet';
  const open = prefs.monthOpen();
  const body = el('div', { class: 'month-fold-body', id: 'this-month-body', hidden: !open }, hero, statGrid, chartCard);
  const toggle = el('button', { type: 'button', class: 'month-fold-head', id: 'this-month-toggle', 'aria-expanded': String(open), 'aria-controls': 'this-month-body',
    onclick: () => {
      const on = body.hidden;
      body.hidden = !on;
      toggle.setAttribute('aria-expanded', String(on));
      monthCard.classList.toggle('open', on);
      prefs.setMonthOpen(on);
      if (on) { const v = document.getElementById('spend-year'); if (v) countUp(v, thisYear, (x) => money(x)); }
    } },
    el('span', { class: 'badge badge-md', 'data-tone': 'brand' }, icon('chart')),
    el('span', { class: 'month-fold-text' }, el('strong', { class: 'month-fold-title' }, 'Money & energy'), el('span', { class: 'small muted', id: 'this-month-summary' }, summary)),
    el('span', { class: 'month-fold-chev', 'aria-hidden': 'true' }, icon('chevron', 18)));
  const monthCard = el('section', { class: 'month-fold' + (open ? ' open' : ''), id: 'this-month', 'aria-label': 'Money & energy: spending, meter readings and charts' }, toggle, body);
  addTo(dash, head, ask, scanBtn, houseCard(everything, { overdue: overdueRows(everything).length }), tiles.element, overdueBox, comingUp, banner, monthCard);
  fill(app, dash);
  const heroValue = document.getElementById('spend-year');
  if (heroValue && open) countUp(heroValue, thisYear, (v) => money(v));
}

// v14.8: "See all" opens the Coming up page (every date, soonest first).
// v16.1: a policy's kind and insurer, without repeating what its title says
// ("Car insurance – Demo Motor" needs neither; "Phone cover" gets both).
function notInTitle(e, parts) {
  const t = String(fh.shownTitle(e) || e.title || '').toLowerCase();
  return parts.filter((x) => x && !t.includes(String(x).toLowerCase()));
}
// v16.1: Home's mortgage line: the deal end from 6 months before (its own
// window, so it isn't mixed into "next 30 days"), with today's estimated balance
// and the remortgage checklist's progress.
function mortgageNotice(everything, shownAlready = []) {
  const e = upcoming(everything).find((x) => x.type === 'mortgage' && daysUntil(x.dueDate) <= soonDaysFor(x));
  if (!e || shownAlready.includes(e)) return null;
  const ms = mort.summary(everything);
  const today = ms ? mort.balanceToday(ms, todayISO()) : null;
  const ticks = ms ? mortUI.checklistProgress(everything, ms) : null;
  return el('a', { class: 'card mortgage-notice', id: 'home-mortgage-notice', href: '#/list/mortgage' },
    el('span', { class: 'badge badge-md', 'data-tone': getSection('mortgage').tone }, icon(getSection('mortgage').glyph, 20)),
    el('span', { class: 'mn-text' },
      el('strong', {}, `${e.supplier || 'Mortgage'} deal ends ${niceDate(e.dueDate)}`),
      el('span', { class: 'small muted', id: 'home-mortgage-owed' }, today && today.estimate ? `About ${money(Math.round(today.balance)).replace(/\.00$/, '')} owed today (estimate) · ${money(ms.balance)} at ${niceDate(ms.asAt)}` : ms ? `${money(ms.balance)} owed at ${niceDate(ms.asAt)}` : ''),
      ticks ? el('span', { class: 'small muted', id: 'home-mortgage-checklist' }, `Remortgage checklist: ${ticks.done} of ${ticks.total} done`) : null,
      el('span', { class: 'due soon' }, dueText('deal ends', daysUntil(e.dueDate)))),
    icon('chevron', 18));
}
// v16.1: on Home's Coming up, a policy renewing within 30 days says to shop around.
function renewalNudgeText(e, everything) {
  if (e.type !== 'insurance') return '';
  const d = daysUntil(e.dueDate);
  if (d === null || d < 0 || d > SOON_DAYS) return '';
  if (due.policyStatus(e, everything, todayISO()) !== 'current') return '';
  return `Shop around before it renews: now ${money(annualCost(e))} a year`;
}
function comingUpLink() {
  return el('a', { href: '#/upcoming', class: 'link', id: 'coming-up-link' }, 'See all');
}

// v14.8: "Include mortgage" switch: adds the mortgage payments to spending
// totals on this phone (made-up monthly entries, never saved or synced).
function withMortgage(list) {
  if (!prefs.includeMortgageOn() || !list.some((e) => e.type === 'mortgage' && !e.mortgagePaid)) return list;
  return [...list, ...mort.paymentEntries(list)];
}
function mortgageSwitch(everything, where) {
  if (!everything.some((e) => e.type === 'mortgage')) return null;
  return el('label', { class: 'credit-switch mortgage-switch', id: `include-mortgage-${where}`, onclick: (ev) => ev.stopPropagation() },
    el('input', { type: 'checkbox', role: 'switch', id: `include-mortgage-${where}-input`, checked: prefs.includeMortgageOn(),
      onchange: (ev) => { prefs.setIncludeMortgage(ev.currentTarget.checked); redrawInPlace(`include-mortgage-${where}`); } }),
    el('span', {}, 'Include mortgage'));
}

// v15.22: "£1,278" in whole pounds, but pence below £10 ("£0.66", not "£1").
function roundPounds(v) {
  const n = Number(v) || 0;
  if (n && Math.abs(n) < 10 && Math.round(n) !== n) return money(n);
  return money(Math.round(n)).replace(/\.\d\d$/, '');
}

// One section tile on the home screen: how many and how much in one year.
// Insurance shows what the policies cost that year, pro rata (monthly
// premiums actually paid; a yearly premium spread over its months of cover),
// so far for this year. "Coming up" elsewhere stays about today.
function sectionTile(s, everything, year) {
  const { count, total } = sectionYear(everything, s.id, year);
  const thisYear = year === new Date().getFullYear();
  const pounds = roundPounds(total); // whole pounds, rounded (v15.22: pence under £10)
  const ins = s.kind === 'insurance';
  // v14.7: the mortgage tile shows what's owed (latest statement), not the year
  if (s.kind === 'mortgage') {
    const t = mortUI.tileMeta(everything);
    return el('a', { class: 'section-tile', href: `#/list/${s.id}`, 'data-tone': s.tone, 'data-section': s.id, 'data-year': String(year) },
      sectionBadge(s), el('span', { class: 'tile-label' }, s.label), el('span', { class: 'tile-meta', id: 'mortgage-tile-meta' }, t ? t.meta : 'Nothing yet'),
      t ? el('span', { class: 'tile-note', id: 'mortgage-tile-note' }, t.note) : null,
      // v15.22: how old the balance is (it's the latest statement's figure)
      t && t.asAt && !/^at /.test(t.note || '') ? el('span', { class: 'tile-note tile-asat', id: 'mortgage-tile-asat' }, t.estimate ? `estimate, from ${niceDate(t.asAt)}` : `as at ${niceDate(t.asAt)}`) : null);
  }
  // v16.0: every tile reads "N things · £X" ("3 jobs · £115", "10 bills · £1,293",
  // "2 warranties"); was "3 · £115", "10 bills this year · £1,293", "2 logged".
  const NOUN = { job: ['job', 'jobs'], receipt: ['receipt', 'receipts'], warranty: ['warranty', 'warranties'], meter: ['bill', 'bills'], insurance: ['policy', 'policies'] };
  const [one, many] = NOUN[s.id] || [String(s.single || 'entry').toLowerCase(), `${String(s.single || 'entrie').toLowerCase()}s`];
  const meta = !count ? `None in ${year}` : `${count} ${count === 1 ? one : many}${total ? ` · ${pounds}` : ''}`;
  // insurance: the tile counts every policy paid for in the year (pro rata), so
  // say how many of them are current now when that's different (Insurance list)
  const cur = ins && count ? everything.filter((e) => e.type === 'insurance' && ['current', 'lapsed'].includes(due.policyStatus(e, everything, todayISO()))).length : 0;
  return el('a', { class: 'section-tile', href: `#/list/${s.id}`, 'data-tone': s.tone, 'data-section': s.id, 'data-year': String(year) },
    sectionBadge(s),
    el('span', { class: 'tile-label' }, s.label),
    el('span', { class: 'tile-meta' }, meta),
    ins && count ? el('span', { class: 'tile-note' }, `${thisYear ? 'paid so far' : 'paid'} in ${year}, pro rata${thisYear && cur !== count ? ` · ${cur} current` : ''}`) : null);
}

// ---------------------------------------------------------------------
// LIST screen
// ---------------------------------------------------------------------
const LIST_PAGE = 60; // v15.22: entries drawn at a time on a list (then "Show 60 more")
async function renderList(type, year = 0) {
  // v15.1: reminders aren't logbook items; they live in Coming up.
  const everything = (await db.getAllEntries()).filter((e) => !rem.isReminder(e)).sort(newestFirst);
  // "#/list/receipt/2026": just that year (from the spending card's chips).
  // v15.22: a bill is in the year of the month it covers (Dec bill paid in January → December).
  const cover = coverMonths(everything);
  const inYear = (e) => !year || spendYear(e, cover) === year;
  const inSectionAll = (type === 'all' ? everything : everything.filter((e) => e.type === type)).filter(inYear);
  const section = type === 'all' ? null : getSection(type);
  // v13: rooms as a filter that works together with the search box.
  const roomNames = rooms.roomList(await rooms.getStored(), everything).filter((r) => rooms.inRoom(inSectionAll, r).length || rooms.sameRoom(r, state.room));
  if (state.room && !roomNames.some((r) => rooms.sameRoom(r, state.room))) state.room = '';
  // v16.1: a "Paid by" filter beside the room one (names from the Paid by field)
  const samePayer = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  const payerNames = [...new Map(inSectionAll.filter((e) => String(e.paidBy || '').trim()).map((e) => [String(e.paidBy).trim().toLowerCase(), String(e.paidBy).trim()])).values()].sort((a, b) => a.localeCompare(b));
  if (state.payer && !payerNames.some((n) => samePayer(n, state.payer))) state.payer = '';
  const byRoom = () => (state.room ? rooms.inRoom(inSectionAll, state.room) : inSectionAll).filter((e) => !state.payer || samePayer(e.paidBy, state.payer));
  let inSection = byRoom();

  const screen = [screenHead(section ? section.label : 'Logbook', { id: 'list-title', sub: year ? `${year} only` : null }), tabs(type, year)];
  if (year) {
    screen.push(el('div', { class: 'year-filter', id: 'year-filter', role: 'status' },
      icon('calendar', 16), el('span', {}, `Showing ${year}`),
      el('a', { class: 'year-filter-clear', href: `#/list/${type}`, id: 'year-filter-clear', 'aria-label': 'Show every year' }, icon('x', 14), 'All years')));
  }

  // --- Backup reminder ---
  screen.push(await backupReminder(everything));

  // --- "Coming up" banner on the All screen: things due/expiring soon ---
  if (type === 'all') {
    // v16.0: the same "soon" as Home (due in the next 30 days, not dismissed,
    // replaced or ended); was "due or expiring in the next 60 days".
    const soon = upcoming(await db.getAllEntries()).filter((e) => daysUntil(e.dueDate) <= SOON_DAYS); // reminders too, like Home
    if (soon.length) {
      screen.push(
        el(
          'a',
          { class: 'banner soon', href: '#/upcoming', id: 'soon-banner' },
          el('span', { class: 'banner-icon' }, icon('clock', 20)),
          el('span', { class: 'banner-body' }, `${soon.length} due within ${SOON_DAYS} days`),
          icon('chevron', 18)
        )
      );
    }
  }

  // --- v15.20: Scan a bill / Import usage at the top of Electricity ---
  if (type === 'meter' && !year) screen.push(el('div', { class: 'meter-actions', id: 'meter-actions' },
    el('a', { class: 'btn small-btn secondary', href: '#/scan/meter', id: 'meter-scan-top' }, icon('scan', 16), 'Scan a bill'),
    el('a', { class: 'btn small-btn secondary', href: '#/usage', id: 'usage-import' }, icon('upload', 16), 'Import usage')));
  // --- Meter insights on the meter readings screen ---
  if (type === 'meter') { if (year) state.meterYear = year; screen.push(meterInsights(everything)); } // v15.22: a picked year shows that year's figures
  // v15.22: the same bill saved twice (two phones scanning the same email)
  if (type === 'meter' && !year) screen.push(duplicateBillsBanner(everything));
  // --- v15.0: monthly kWh from the EDF usage file, this year vs last ---
  if (type === 'meter' && !year) screen.push(await usageCard(everything)); // v16.2: + bills vs file check
  // --- v14.7: Mortgage overview above its statements ---
  // v15.8: the overpayment change is saved on the set-up entry (normal save + sync, Undo)
  if (type === 'mortgage' && !year) screen.push(mortUI.overview(everything, { saveSetup: async (entry, msg) => {
    const prevRec = await db.getEntry(entry.id);
    const saved = { ...entry, updatedAt: new Date().toISOString() };
    await db.saveEntry(saved);
    await sync.recordSave(saved.id);
    const y = window.scrollY;
    await render();
    window.scrollTo(0, y);
    toast(msg || 'Saved', prevRec ? async () => { await restoreEntry(prevRec, 'Change undone'); await render(); window.scrollTo(0, y); } : null);
  }, saveQuiet: async (entry) => { // v16.1: the remortgage checklist ticks (no redraw, no toast)
    const saved = { ...entry, updatedAt: new Date().toISOString() };
    await db.saveEntry(saved);
    await sync.recordSave(saved.id);
  } }));

  // --- Search box and total ---
  const search = el('input', {
    type: 'search',
    class: 'search',
    id: 'search',
    placeholder: section && section.kind === 'insurance' ? 'Search insurer, policy number, notes…' : 'Search title, notes, supplier…',
    value: state.query,
    'aria-label': 'Search',
  });
  const summary = el('div', { class: 'summary', id: 'summary' });
  const answerBox = el('div', { class: 'list-answer', id: 'list-answer' });
  const list = el('div', { class: 'list stagger', id: 'list' });
  const roomSelect = roomNames.length
    ? el('select', { class: 'room-filter', id: 'room-filter', 'aria-label': 'Room',
        onchange: (ev) => { state.room = ev.target.value; inSection = byRoom(); list.classList.remove('stagger'); drawList(); ev.target.classList.toggle('on', Boolean(state.room)); } },
        el('option', { value: '' }, 'All rooms'),
        roomNames.map((r) => el('option', { value: r, selected: rooms.sameRoom(r, state.room) }, r)))
    : null;
  if (roomSelect && state.room) roomSelect.classList.add('on');
  const payerSelect = payerNames.length && !(section && section.kind === 'mortgage')
    ? el('select', { class: 'room-filter payer-filter' + (state.payer ? ' on' : ''), id: 'payer-filter', 'aria-label': 'Paid by',
        onchange: (ev) => { state.payer = ev.target.value; inSection = byRoom(); list.classList.remove('stagger'); drawList(); ev.target.classList.toggle('on', Boolean(state.payer)); } },
        el('option', { value: '' }, 'Anyone paid'),
        payerNames.map((n) => el('option', { value: n, selected: samePayer(n, state.payer) }, `Paid by ${n}`)))
    : null;
  screen.push(el('div', { class: 'search-row' + (roomSelect && payerSelect ? ' two-filters' : '') }, el('label', { class: 'search-wrap' }, icon('search', 20), search), roomSelect, payerSelect), answerBox, summary, list);

  // Draw (or redraw) just the list part. We call this on every key press
  // in the search box, instead of redrawing the whole screen, so the
  // keyboard doesn't close while you type.
  function drawList() {
    releasePhotoURLs();
    const q = state.query.trim().toLowerCase();
    // "Ask Hearthbook" matching (search.js): small typos, month / year words,
    // and on All also section words ("bills 2025") and "when does … renew?".
    const found = q ? askSearch(inSection, state.query, { sectionWords: type === 'all', cover }) : null;
    const hits = found ? new Set(found.results.map((x) => x.entry)) : null;
    const shown = hits ? inSection.filter((e) => hits.has(e)) : inSection;
    fill(answerBox, ...(found && found.answer && found.answer.kind === 'date'
      ? [el('a', { class: 'answer-card', id: 'list-answer-card', href: `#/view/${found.answer.entry.id}` },
          el('span', { class: 'badge badge-md', 'data-tone': getSection(found.answer.entry.type).tone }, icon(getSection(found.answer.entry.type).glyph, 22)),
          el('div', { class: 'answer-text' }, el('span', { class: 'answer-title' }, fh.shownTitle(found.answer.entry)),
            el('span', { class: 'answer-date' }, `${found.answer.verb} on ${niceDate(found.answer.date)}`)), icon('chevron', 18))]
      : []));

    // Insurance: soonest renewal first, with the yearly cost of all policies.
    // v15.22: only current policies count in the total; renewed (replaced)
    // and ended ones fold under "Past policies". A policy whose renewal date
    // has passed with nothing logged stays on show and in the total (most
    // policies roll over) and is flagged "to renew" until you say Renewed or Ended.
    if (section && section.kind === 'insurance') {
      const today = todayISO();
      const st = (e) => due.policyStatus(e, everything, today);
      const byRenewal = [...shown].sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
      const live = byRenewal.filter((e) => st(e) === 'current' || st(e) === 'lapsed');
      const past = byRenewal.filter((e) => st(e) === 'renewed' || st(e) === 'ended').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      const lapsed = live.filter((e) => st(e) === 'lapsed').length;
      fill(summary,
        el('span', { id: 'list-count' }, `${live.length} current polic${live.length === 1 ? 'y' : 'ies'}${lapsed ? ` · ${lapsed} to renew` : ''}`),
        el('span', { class: 'total' }, 'Yearly ', el('strong', { id: 'total' }, money(totalCost(live.map((e) => ({ cost: annualCost(e) })))))));
      const pastId = 'past-policies';
      const pastFold = past.length ? el('details', { class: 'card year-fold past-policies', id: pastId, open: q || openFolds.has(pastId) || undefined,
        ontoggle: (ev) => { if (ev.currentTarget.open) openFolds.add(pastId); else openFolds.delete(pastId); } },
        el('summary', { class: 'year-fold-head' }, el('span', { class: 'yf-title' }, 'Past policies'),
          el('span', { class: 'small muted yf-sub' }, `${past.length} renewed or ended · not in the total`)),
        el('div', { class: 'year-fold-list' }, past.map((e) => entryCard({ ...e, __status: policyStatusText(e, st(e)) })))) : null;
      fill(list, ...(byRenewal.length ? [...live.map((e) => entryCard(e)), pastFold]
        : [el('div', { class: 'empty' }, el('div', { class: 'empty-art' }, icon(q ? 'search' : section.glyph, 36)),
            el('p', {}, q ? 'Nothing matches your search.' : 'No insurance policies yet. Tap + to add home, car, pet or other cover and get a reminder before each renewal.'))]));
      return;
    }

    // v14.7: Mortgage: newest statement first, the set-up last; no money total.
    if (section && section.kind === 'mortgage') {
      const order = (e) => (e.mortgage && e.mortgage.kind === 'setup' ? '0000' : String((e.mortgage && e.mortgage.year) || (e.date || '').slice(0, 4)));
      // v15.3: monthly payments fold under their year ("3 monthly payments"), newest first inside
      const isMon = (e) => e.mortgage && e.mortgage.kind === 'monthly';
      const mons = shown.filter(isMon);
      const sorted = [...shown.filter((e) => !isMon(e))].sort((a, b) => order(b).localeCompare(order(a)) || (b.date || '').localeCompare(a.date || ''));
      const monYears = [...new Set(mons.map((e) => (e.date || '').slice(0, 4)))].sort().reverse();
      const fold = (yr) => {
        const items = mons.filter((e) => (e.date || '').slice(0, 4) === yr).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        const over = items.reduce((t, e) => t + Math.round(mort.monthlyOverpaid(e.mortgage) * 100), 0) / 100;
        return el('details', { class: 'card mpay-fold', id: `monthly-fold-${yr}`, 'data-year': yr, open: q ? true : undefined },
          el('summary', { class: 'mpay-fold-head' }, el('span', { class: 'mf-title' }, `${yr}: ${items.length} monthly payment${items.length === 1 ? '' : 's'}`),
            el('span', { class: 'mf-sub small muted' }, `${money(over)} overpaid`)),
          el('div', { class: 'mpay-fold-list' }, items.map(entryCard)));
      };
      const out = [];
      const placed = new Set();
      for (const e of sorted) {
        const yr = order(e);
        for (const y of monYears) if (!placed.has(y) && y >= yr && yr !== '0000') { out.push(fold(y)); placed.add(y); }
        if (yr === '0000') for (const y of monYears) if (!placed.has(y)) { out.push(fold(y)); placed.add(y); }
        out.push(entryCard(e));
      }
      for (const y of monYears) if (!placed.has(y)) out.push(fold(y));
      const nSt = sorted.filter((e) => !(e.mortgage && e.mortgage.kind === 'setup')).length;
      fill(summary, el('span', {}, [`${nSt} statement${nSt === 1 ? '' : 's'}`, mons.length ? `${mons.length} monthly payment${mons.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ')), sorted.length > nSt ? el('span', { class: 'total' }, 'and the set-up') : null);
      // v15.20: the statements fold away under the overview (open while searching).
      const stId = 'mortgage-statements';
      const stFold = out.length && !q && !year ? el('details', { class: 'card year-fold statements-fold', id: stId, open: openFolds.has(stId) || undefined,
        ontoggle: (ev) => { if (ev.currentTarget.open) openFolds.add(stId); else openFolds.delete(stId); } },
        el('summary', { class: 'year-fold-head' }, el('span', { class: 'yf-title' }, 'Statements & payments'),
          el('span', { class: 'small muted yf-sub' }, [`${nSt} statement${nSt === 1 ? '' : 's'}`, mons.length ? `${mons.length} payment${mons.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · '))),
        el('div', { class: 'year-fold-list' }, out)) : null;
      fill(list, ...(stFold ? [stFold] : out.length ? out
        : [el('div', { class: 'empty' }, el('div', { class: 'empty-art' }, icon(q ? 'search' : section.glyph, 36)),
            el('p', {}, q ? 'Nothing matches your search.' : 'No statements yet. Scan your annual mortgage statement, or tap + to add one.'))]));
      return;
    }

    // v14.6: say what the total counts: insurance is never in it (it's a yearly
    // running cost, see Insurance), and bills follow the credits switch.
    const netList = netOnFor(shown);
    const hasIns = shown.some((e) => e.type === 'insurance');
    // v14.8: on the whole Logbook (no search), "Include mortgage" adds the payments.
    const mortPaid = type === 'all' && !q && !state.room && prefs.includeMortgageOn() && everything.some((e) => e.type === 'mortgage')
      ? totalCost(mort.paymentEntries(everything).filter(inYear)) : 0;
    // v15.20: Electricity (no year, no search) only shows this year's bills
    // open, so the header counts and adds up just those, like the Home tile.
    const billsYear = type === 'meter' && !year && !q ? new Date().getFullYear() : 0;
    const billYearOf = (e) => spendYear(e, cover); // v15.22: by the month each bill covers
    const counted = billsYear ? fh.splitByYear(shown, billsYear, billYearOf).current : shown;
    fill(summary,
      el('span', { id: 'list-count' }, billsYear
        // v15.22: no "0 bills in 2028" above "No bills in 2028 yet."
        ? (counted.length ? `${counted.length} bill${counted.length === 1 ? '' : 's'} in ${billsYear}` : `No bills in ${billsYear} yet`)
        : `${shown.length} entr${shown.length === 1 ? 'y' : 'ies'}`),
      (() => { const tot = sumShown(counted.filter(isSpend), netList) + mortPaid; return tot ? el('span', { class: 'total' }, netList ? 'Total after credits ' : 'Total ', el('strong', { id: 'total' }, money(tot)),
        hasIns || mortPaid ? el('small', { id: 'total-basis' }, [mortPaid ? ' incl. mortgage' : '', hasIns ? ' excl. insurance' : ''].filter(Boolean).join(',')) : null) : null; })(), // v14.9: hidden when there's nothing to add up
      type === 'all' && !q ? mortgageSwitch(everything, 'list') : null,
      // v16.2: who paid the total above (not when already filtered to one payer)
      !state.payer ? paidSplitLine(counted.filter((e) => isSpend(e) && !e.mortgagePaid), { id: 'list-paid-split', value: (e) => shownCost(e, netList), year: year || '', note: mortPaid ? 'mortgage not included' : '' }) : null
    );

    if (shown.length === 0) {
      fill(list,
        el(
          'div',
          { class: 'empty' },
          el('div', { class: 'empty-art' }, icon(q ? 'search' : section ? section.glyph : 'list', 36)),
          el('p', {}, q ? 'Nothing matches your search.' : `No ${section ? section.label.toLowerCase() : 'entries'} yet. Tap + to add one.`)
        )
      );
      return;
    }
    // Group by month, with a small heading and that month's total.
    // v15.22: bills under the month they cover ("October 2026"), paid date on the card.
    const monthGroups = (items) => {
      const groups = [];
      // v16.1: on every list (All, a year, search results), not only Electricity,
      // so a month's total here matches Ask, Home and Year in review.
      const keyOf = (e) => (e.type === 'meter' ? spendMonthKey(e, cover) : (e.date || '').slice(0, 7));
      const sorted = items.some((e) => e.type === 'meter') ? [...items].sort((a, b) => keyOf(b).localeCompare(keyOf(a)) || newestFirst(a, b)) : items;
      for (const e of sorted) {
        const key = keyOf(e) || 'undated';
        let g = groups[groups.length - 1];
        if (!g || g.key !== key) groups.push((g = { key, items: [] }));
        g.items.push(e);
      }
      // v15.22: a long logbook draws a page at a time ("Show 60 more" at the end).
      let room = limit, nodesLeft = 0;
      const out = [];
      for (const g of groups) {
        if (room <= 0) { nodesLeft += g.items.length; continue; }
        const take = g.items.slice(0, room);
        nodesLeft += g.items.length - take.length;
        room -= take.length;
        out.push({ ...g, items: take, all: g.items });
      }
      left = nodesLeft;
      return out.flatMap((g) => [
        el('div', { class: 'month-head' },
          el('span', {}, g.key === 'undated' ? 'No date' : monthName(g.key)),
          // v14.9: no "£0.00" when nothing has a cost; v16.1: nor a total that just repeats
          // the month's only costed entry (a bill beside a reminder or a policy, say)
          (() => { const counted = (g.all || g.items).filter((e) => isSpend(e) && shownCost(e, netList)); const t = sumShown(counted, netList); return t && counted.length > 1 ? el('span', {}, money(t)) : null; })()),
        ...g.items.map(entryCard),
      ]);
    };
    let limit = Infinity, left = 0;
    // v15.20: Electricity shows this year's bills; earlier years fold under
    // "Show 2025" (a search still looks through every year).
    if (type === 'meter' && !year && !q) {
      const thisYr = new Date().getFullYear();
      const { current, earlier } = fh.splitByYear(shown, thisYr, billYearOf);
      fill(list,
        current.length ? monthGroups(current) : el('p', { class: 'small muted', id: 'bills-none-this-year' }, earlier.length ? `Earlier bills are below, by year.` : `No bills yet. Scan one, or tap + to add one.`),
        earlier.map(({ year: y, items }) => {
          const tot = sumShown(items.filter(isSpend), netList);
          const id = `bills-year-${y}`;
          return el('details', { class: 'card year-fold', id, 'data-year': String(y), open: openFolds.has(id) || undefined,
            ontoggle: (ev) => { if (ev.currentTarget.open) openFolds.add(id); else openFolds.delete(id); } },
            el('summary', { class: 'year-fold-head' }, el('span', { class: 'yf-title' }, `Show ${y}`),
              el('span', { class: 'small muted yf-sub' }, `${items.length} bill${items.length === 1 ? '' : 's'}${tot ? ` · ${money(tot)}` : ''}`)),
            el('div', { class: 'year-fold-list' }, monthGroups(items)));
        }));
      return;
    }
    limit = pageLimit;
    const nodes = monthGroups(shown);
    fill(list, ...nodes, left > 0 ? el('button', { type: 'button', class: 'btn secondary show-more', id: 'show-more', onclick: () => { pageLimit += LIST_PAGE; list.classList.remove('stagger'); const y = window.scrollY; drawList(); window.scrollTo(0, y); } },
      `Show ${Math.min(LIST_PAGE, left)} more`, el('span', { class: 'small muted' }, ` · ${left} older`)) : null);
  }
  let pageLimit = LIST_PAGE;
  search.addEventListener('input', () => {
    pageLimit = LIST_PAGE;
    state.query = search.value;
    list.classList.remove('stagger'); // cards only slide in when the screen opens
    drawList();
  });
  drawList();

  fill(app, screen);
}

// v14: "Aug", "Sep" under the bars (charts.js falls back to "A", "S" if narrow).
// Written out, because some phones say "Sept" for the short month.
const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Summary card + usage chart at the top of the meter readings list.
function meterInsights(everything) {
  const r = readings(everything);
  const all = usageIntervals(everything);
  const intervals = all.slice(-12);
  const offset = all.length - intervals.length; // so the first shown period still has a "previous"
  const latest = r[r.length - 1];
  if (!latest) return null;
  const unit = latest.meterUnit || '';
  // v14.4: the summary box follows the tab (Last 12 months / a year).
  const stats = el('div', { class: 'meter-stats', id: 'meter-stats' });
  const statsNote = el('p', { class: 'meter-stats-note', id: 'daily-use-note' });
  // v14.5: "After EDF credits" (this phone only): the Bills box, the period /
  // month cards and the home spending bars show what was paid after the
  // credits printed on the bills. Only shown once a bill has credits.
  const hasCredits = everything.some((e) => e.type === 'meter' && creditsOf(e).length);
  const creditNote = el('p', { class: 'meter-stats-note credit-note', id: 'credit-note', hidden: true });
  const creditMore = el('div', { id: 'credit-more-slot' }); // v15.2: workings under the saved line
  const yoyBox = el('div', { id: 'bills-yoy-slot' }); // v15.2: bills up/down on last year
  const drawStats = (yr) => {
    const s = meterSummary(everything, yr);
    if (s && yr) { // v14.6: bills for months with no readings at all
      const mu = monthlyUsage(everything, yr), cv = coverMonths(everything);
      s.uncovered = bills(everything).filter((b) => { const k = spendMonthKey(b, cv); return k.startsWith(`${yr}-`) && mu[Number(k.slice(5, 7)) - 1].days === 0; });
      s.uncoveredMonths = [...new Set(s.uncovered.map((b) => MON3[Number(spendMonthKey(b, cv).slice(5, 7)) - 1]))];
    }
    fill(stats, meterStatsCells(s, unit, statsNote, hasCredits && prefs.afterCreditsOn()));
    savedLine(creditNote, s, hasCredits && prefs.afterCreditsOn());
    const netOn = hasCredits && prefs.afterCreditsOn();
    fill(creditMore, netOn && s && s.credits && s.credits.total ? moreInfo(['Credits are the amounts printed on each bill. The Electricity box and the charts use what was paid after them while the switch is on.'], { id: 'credit-more', rows: [
      ['Electricity as charged', money(s.billsTotal)], ['Credits', `−${money(s.credits.total)}`], ['Paid after credits', money(s.billsNet)]] }) : null);
    const y = billsVsLastYear(everything, yr, netOn);
    fill(yoyBox, y ? resultBox(y.kind, y.kind === 'plain' ? `Electricity about the same as ${yr - 1}` : `Electricity ${y.diff < 0 ? 'down' : 'up'} ${money(Math.abs(y.diff))} on ${yr - 1}${y.pct !== null ? ` (${y.diff < 0 ? '−' : '+'}${Math.abs(y.pct)}%)` : ''}`,
      `${y.months ? y.months + ' ' : ''}${yr}: ${money(y.now)} · same months ${yr - 1}: ${money(y.then)}${netOn ? ' (after credits)' : ''}`, { id: 'bills-yoy', iconNode: icon(y.kind === 'good' ? 'check' : y.kind === 'bad' ? 'alert' : 'chart', 18) }) : null);
  };
  const creditSwitch = () => hasCredits ? el('label', { class: 'credit-switch', id: 'credit-switch-row' },
    el('input', { type: 'checkbox', role: 'switch', id: 'after-credits', checked: prefs.afterCreditsOn(),
      onchange: (ev) => { prefs.setAfterCredits(ev.currentTarget.checked); redrawInPlace('credit-switch-row'); } }),
    el('span', {}, 'After bill credits')) : null; // v15.22: any supplier (was "After EDF credits")

  // Tap (or Enter/Space on) a bar to open the detail card; swipe or use the arrows to move.
  const slot = el('div', { class: 'period-slot' });
  const hint = el('p', { class: 'chart-hint', id: 'meter-hint' }, 'Tap a bar to see that period');
  let card = null;
  let chart = null;
  const pick = (i) => {
    chart.select(i);
    if (card) return card.show(i);
    card = periodCard({
      id: 'period',
      label: 'period',
      count: intervals.length,
      index: i,
      render: (k) => periodDetail(all[offset + k], all[offset + k - 1], everything),
      onChange: (k) => chart.select(k),
    });
    hint.remove();
    fill(slot, card);
  };
  const years = yearsWithData(r); // v15.22: every year with readings (was the last 3)
  if (state.meterYear && !years.includes(state.meterYear)) state.meterYear = 0;
  const box = el('div', { class: 'meter-chart', id: 'meter-chart' });
  function draw() {
    card = null;
    const yr = state.meterYear;
    drawStats(yr);
    if (yr) {
      // Calendar months of one year, with the same months last year faded behind.
      const now = monthlyUsage(everything, yr), then = monthlyUsage(everything, yr - 1);
      // v14.1: a month the readings only partly cover is drawn pale + hatched;
      // the latest such month (readings stop inside it) is marked "so far".
      const fullDays = (m) => new Date(Number(m.key.slice(0, 4)), Number(m.key.slice(5)), 0).getDate();
      const lastCovered = now.reduce((k, m, i) => (m.days > 0 ? i : k), -1);
      const months = now.map((m, i) => {
        const part = m.days > 0 && m.days < fullDays(m);
        return { ...m, value: m.value, compare: then[i].value, compareTitle: then[i].title, muted: m.days === 0, partial: part, partialNote: part ? (i === lastCovered ? 'so far' : 'part') : '' };
      });
      const soFar = months.find((m) => m.partialNote === 'so far');
      const partOnly = months.some((m) => m.partialNote === 'part');
      // v14.1: compare only months the readings cover fully in both years (a
      // part month like "Oct so far" would look like a big drop).
      const isFull = (m) => m.days > 0 && m.days >= fullDays(m);
      const upTo = now.filter((m, i) => isFull(m) && isFull(then[i]));
      const sumNow = upTo.reduce((t, m) => t + m.value, 0);
      const sumThen = upTo.reduce((t, m) => t + then[now.indexOf(m)].value, 0);
      const pickM = (i) => {
        chart.select(i);
        if (card) return card.show(i);
        card = periodCard({ id: 'period', label: 'month', count: 12, index: i, render: (k) => meterMonthDetail(months[k], then[k], unit, everything), onChange: (k) => chart.select(k) });
        hint.remove();
        fill(slot, card);
      };
      chart = barChart(months, { height: 120, selected: -1, format: (v) => Math.round(v).toLocaleString('en-GB'),
        describe: (bar, v) => `${bar.title}${bar.partial ? ` (${bar.partialNote === 'so far' ? 'so far' : 'part of the month'}, ${bar.days} days)` : ''}: ${Math.round(v)} ${unit}; ${bar.compareTitle}: ${Math.round(bar.compare)} ${unit}`, onSelect: pickM });
      const d = sumNow - sumThen;
      fill(box,
        yearPicker('meter-years', years, yr, (y) => { state.meterYear = y; draw(); }, 'Last 12 months', { newestFirst: true }),
        el('p', { class: 'card-sub chart-caption', id: 'meter-caption' }, `${unit} used per month in ${yr}`,
          upTo.length ? el('span', { class: 'yoy ' + (d > 0 ? 'up' : 'down'), id: 'meter-yoy' }, ` · ${d > 0 ? '▲' : '▼'} ${Math.abs(Math.round(sumThen ? (d / sumThen) * 100 : 0))}% vs ${yr - 1} (${upTo.length === 1 ? upTo[0].short + ' only' : `${upTo.length} full months`})`) : el('span', { class: 'yoy', id: 'meter-yoy' }, ` · no full months in ${yr - 1} to compare`)),
        chart,
        el('p', { class: 'chart-legend', id: 'meter-legend' }, el('i', { class: 'lg-now' }), String(yr), el('i', { class: 'lg-then' }), String(yr - 1),
          soFar || partOnly ? el('span', { class: 'lg-part-wrap' }, el('i', { class: 'lg-part' }), soFar ? `${soFar.short} so far (${soFar.days} day${soFar.days === 1 ? '' : 's'})` : 'part month') : null),
        hint, slot);
      hint.textContent = 'Tap a month to compare it with last year';
      slot.replaceChildren();
      return;
    }
    hint.textContent = 'Tap a bar to see that period';
    slot.replaceChildren();
    chart = intervals.length > 1 ? barChart(
      // v14.1: each bar is named after the month it mostly covers (its middle day).
      intervals.map((i) => ({ key: midMonthKey(i.from.date, i.to.date), label: MON3[Number(midMonthKey(i.from.date, i.to.date).slice(5)) - 1].slice(0, 1), short: MON3[Number(midMonthKey(i.from.date, i.to.date).slice(5)) - 1], title: `${niceDate(i.from.date)} to ${niceDate(i.to.date)}`, value: Math.round(i.perDay * 10) / 10 })),
      { height: 120, selected: -1, format: (v) => v.toFixed(1), describe: (bar, v) => `${bar.title}: ${v.toFixed(1)} ${unit} a day`, onSelect: pick }
    ) : null;
    fill(box, chart ? [years.length > 1 ? yearPicker('meter-years', years, 0, (y) => { state.meterYear = y; draw(); }, 'Last 12 months', { newestFirst: true }) : null,
      el('p', { class: 'card-sub chart-caption', id: 'meter-caption' }, `Daily use between readings (${unit}/day)`), chart,
      el('p', { class: 'chart-legend', id: 'meter-legend' }, 'Each bar is named after the month it mostly covers.'), hint, slot] : null);
  }
  draw();
  return el(
    'section',
    { class: 'card meter-card', id: 'meter-insights', 'aria-label': 'Meter summary' },
    stats, statsNote, creditNote, creditMore, yoyBox,
    // v16.4: show the switch whenever a bill has credits, even if there's no usage chart yet
    creditSwitch(),
    box
  );
}

// v14.4: the four boxes at the top of the Electricity page for one tab, plus
// the line under them. Labels name the period ("Used in 2025", "Electricity 2025",
// "Reading 31 Dec 2025"); numbers use the same spread as the bars.
const shortDate = (iso) => niceDate(iso).replace(/ \d{4}$/, '');
const sameYear = (a, b) => a && b && a.slice(0, 4) === b.slice(0, 4);
const span = (a, b) => (sameYear(a, b) ? `${shortDate(a)} – ${niceDate(b)}` : `${niceDate(a)} – ${niceDate(b)}`);
const kwhFmt = (v) => Math.round(v).toLocaleString('en-GB');
const readingFmt = (v) => Number(v).toLocaleString('en-GB', { minimumFractionDigits: 0, maximumFractionDigits: 1 }); // v16.1: "31,714 kWh", not "31,714.0"
function meterStatsCells(s, unit, note, net = false) {
  if (!s) return [];
  const cell = (id, label, value, sub, title = '') => el('div', { id, title }, el('span', { class: 'stat-label' }, label), el('span', { class: 'stat-value' }, value), el('span', { class: 'stat-title' }, sub));
  const pounds = (v) => money(Math.round(v)).replace(/\.\d\d$/, '');
  net = net && Boolean(s.credits && s.credits.total > 0); // v14.6: only when this period has credits
  // v15.22: "12 bills for Dec 2025 – Nov 2026" (was "12 bills for months used")
  const mk = (k) => `${MON3[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`;
  const billSpanText = !s.billsCount || !s.billsFrom ? '' : s.year ? '' : s.billsFrom === s.billsTo ? ` for ${mk(s.billsFrom)}` : ` for ${mk(s.billsFrom)} – ${mk(s.billsTo)}`;
  const billSub = `${s.billsCount} bill${s.billsCount === 1 ? '' : 's'}${billSpanText}${s.year && s.billsCount ? ` for months in ${s.year}` : ''}${net ? ', after credits' : ''}`;
  const billsFig = net ? s.billsNet : s.billsTotal;
  const avg = s.perDay !== null && s.perDay !== undefined ? s.perDay.toFixed(1) : '–';
  if (!s.year) {
    const lp = s.lastPeriod;
    note.replaceChildren(...(lp ? [`Latest period ${span(lp.from, lp.to)}: `, el('strong', {}, `${lp.perDay.toFixed(1)} ${unit}/day`)] : []));
    note.hidden = !lp;
    return [
      cell('ms-used', 'Used, last 12 months', s.days ? kwhFmt(s.used) : '–', s.from ? `${unit} · since ${niceDate(s.from)}` : unit),
      cell('ms-avg', 'Daily average', avg, `${unit}/day, last 12 months`),
      cell('ms-bills', 'Electricity, 12 months', // v15.24: was 'Bills, last 12 months' (shorter so it fits one line at 390px)
      pounds(billsFig), billSub),
      cell('ms-reading', 'Latest reading', readingFmt(s.reading.value), `${unit} · ${niceDate(s.reading.date)}`),
    ];
  }
  const y = s.year;
  // "from 1 Sep" when the readings start part way through the year; "so far" this year.
  const cover = !s.days ? 'no readings' : [s.partialStart ? `from ${shortDate(s.firstCovered)}` : '', s.soFar ? `to ${shortDate(s.lastCovered)}, so far` : ''].filter(Boolean).join(' ');
  const rd = s.reading;
  let rLabel = 'Reading', rSub = unit, rTitle = '';
  if (rd && rd.kind === 'year-end') { rLabel = `Reading 31 Dec ${y}`; if (rd.est) { rSub = `${unit} · worked out`; rTitle = `Worked out from the ${niceDate(rd.est[0])} and ${niceDate(rd.est[1])} readings`; } }
  else if (rd && rd.kind === 'so-far') { rLabel = 'Reading so far'; rSub = `${unit} · ${niceDate(rd.date)}`; }
  else if (rd) { rLabel = `Last reading ${y}`; rSub = `${unit} · ${niceDate(rd.date)}`; }
  const bits = [];
  if (rd && rd.est) bits.push(`Reading at 31 Dec worked out from the ${shortDate(rd.est[0])} and ${niceDate(rd.est[1])} readings.`);
  if (s.missingDays > 0) bits.push(`No readings for ${s.missingDays} day${s.missingDays === 1 ? '' : 's'} in between.`);
  // v14.6: bills for months the readings don't cover are in Bills but not in Used.
  if (s.uncovered && s.uncovered.length) bits.push(`Electricity includes ${s.uncovered.length === 1 ? '1 bill' : s.uncovered.length + ' bills'} for ${s.uncovered.length === 1 ? 'a month' : 'months'} with no readings (${s.uncoveredMonths.join(', ')}), so ${s.uncovered.length === 1 ? 'it isn’t' : 'they aren’t'} in Used.`);
  note.replaceChildren(bits.join(' '));
  note.hidden = !bits.length;
  return [
    cell('ms-used', `Used in ${y}`, s.days ? kwhFmt(s.used) : '–', `${unit}${cover ? ' ' + cover : ''}`),
    cell('ms-avg', `Daily average ${y}`, avg, `${unit}/day`),
    cell('ms-bills', `Electricity ${y}`, pounds(billsFig), billSub),
    cell('ms-reading', rLabel, rd ? readingFmt(rd.value) : '–', rSub, rTitle),
  ];
}

// v14.5: "Saved £48.20 in 2026 (Sunday Saver £48.20)" — only the credit
// types that are there; only credits printed on the bills.
function savedLine(p, s, on) {
  p.hidden = !(on && s);
  if (p.hidden) return p.replaceChildren();
  const c = s.credits;
  const period = s.year ? String(s.year) : 'the last 12 months';
  if (!c.total) return p.replaceChildren(`No credits on the bills for ${period}.`);
  const parts = CREDIT_TYPES.filter((t) => c[t.id] > 0).map((t) => `${t.id === 'other' ? 'other credits' : t.label} ${money(c[t.id])}`);
  p.replaceChildren('Saved ', el('strong', {}, money(c.total)), ` in ${period} (${parts.join(', ')})`);
}
// "Sunday Saver −£12.34 (11 Aug 2026)" lines for a period / month card.
function creditLines(billOrBills) {
  const list = [].concat(billOrBills).flatMap((b) => creditsOf(b));
  if (!list.length) return null;
  return el('ul', { class: 'period-credits', id: 'pd-credits', 'aria-label': 'Credits on this bill' },
    list.map((c) => el('li', {}, el('span', {}, creditLabel(c.type) === 'Other' ? (c.note || 'Other credit') : creditLabel(c.type), c.date ? el('small', {}, ` ${niceDate(c.date)}`) : null), el('span', {}, `−${money(c.amount)}`))));
}
// The Bill box of a period/month card: as charged, or after credits.
function billStat(bill, id = 'pd-cost') {
  const n = creditsOf(bill).length;
  if (n && prefs.afterCreditsOn()) return stat('Paid after credits', money(netCost(bill)), `of ${money(bill.cost)}`, id);
  return stat('Bill', money(bill.cost), n ? `before ${money(creditTotal(bill))} credits` : null, id);
}

// v14.6: a month with more than one bill (e.g. a 2-day bill and a monthly one).
function billsStat(list, id = 'pd-cost') {
  const total = totalCost(list);
  if (prefs.afterCreditsOn() && list.some((b) => creditsOf(b).length)) return stat('Paid after credits', money(sumShown(list, true)), `of ${money(total)}, ${list.length} bills`, id);
  return stat('Electricity', money(total), `${list.length} bills`, id); // v15.24: label was 'Bills'
}
// "EDF bill Aug 2026 – £85.80 / paid 3 Sep 2026  [Open bill]" rows under a month card.
function billRows(list) {
  return list.map((bill, i) => {
    const photo = bill.photos && bill.photos[0] ? bill.photos[0].blob : null;
    const n = i ? `-${i + 1}` : '';
    return el('div', { class: 'period-bill', id: `pd-bill${n}` },
      photo ? el('img', { src: photoURL(photo), alt: 'Bill photo', class: 'pd-bill-thumb' }) : el('span', { class: 'pb-icon' }, icon('file', 20)),
      el('div', { class: 'pb-text' }, el('strong', {}, fh.shownTitle(bill) || 'Bill'), `paid ${niceDate(bill.date)}`),
      el('a', { class: 'btn small', href: `#/view/${bill.id}`, id: `pd-open-bill${n}` }, 'Open bill'));
  });
}
const fullMonthDays = (key) => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 0).getDate();

// One calendar month of energy use, compared with the same month last year.
// v14.6: every bill for the month (listed and added up, each with Open bill);
// a part month isn't compared with a whole one.
function meterMonthDetail(m, prev, unit, everything) {
  const cover = coverMonths(everything);
  const monthBills = everything.filter((e) => e.type === 'meter' && Number(e.cost) > 0 && e.date && spendMonthKey(e, cover) === m.key).sort((a, b) => a.date.localeCompare(b.date));
  const partNow = m.days > 0 && m.days < fullMonthDays(m.key);
  const partThen = prev.days > 0 && prev.days < fullMonthDays(prev.key);
  const d = m.days && prev.days && !partNow && !partThen ? m.value - prev.value : null;
  const noCompare = !m.days || !prev.days ? 'Not enough readings' : m.partialNote === 'so far' ? 'Too early to compare' : 'Not a full month in both years';
  const pct = d !== null && prev.value > 0 ? ` (${d >= 0 ? '+' : '−'}${Math.round(Math.abs(d / prev.value) * 100)}%)` : '';
  const body = el('div', { class: 'period-body' },
    el('div', { class: 'period-stats' },
      m.days ? stat('Used', fmtNum(m.value, 0), unit, 'pd-used') : el('div', { class: 'period-stat', id: 'pd-used' }, el('span', { class: 'stat-label' }, 'Used'), el('span', { class: 'v muted-v' }, 'No readings')),
      m.days ? stat('Average', fmtNum(m.value / m.days), `${unit}/day`, 'pd-perday') : null,
      prev.days ? stat(prev.title, fmtNum(prev.value, 0), unit, 'pd-lastyear') : el('div', { class: 'period-stat', id: 'pd-lastyear' }, el('span', { class: 'stat-label' }, prev.title), el('span', { class: 'v muted-v' }, 'No readings')),
      monthBills.length === 1 ? billStat(monthBills[0]) : monthBills.length ? billsStat(monthBills) : null
    ),
    el('div', { class: 'period-change', id: 'pd-change' }, el('span', {}, `vs ${prev.title}:`),
      d !== null ? changePill(d, (v) => `${fmtNum(v, 0)} ${unit}${pct}`, 'pd-change-use') : el('span', { class: 'pill', id: 'pd-change-use' }, noCompare)),
    partNow
      ? el('p', { class: 'chart-hint', id: 'pd-partial' }, `${m.partialNote === 'so far' ? 'So far: r' : 'R'}eadings cover ${m.days} of this month’s days.`) : null,
    monthBills.length ? creditLines(monthBills) : null,
    monthBills.length ? vatLine(vatFor(`${m.key}-01`, nextMonthStart(m.key))) : null,
    ...billRows(monthBills)
  );
  return { title: m.title, sub: m.days ? `${fmtNum(m.value, 0)} ${unit}${m.partialNote === 'so far' ? ' so far' : ''}` : 'No readings', body };
}
// v14.1: VAT wording for a period (vat.js) — the bill amounts never change.
const nextMonthStart = (key) => { const y = Number(key.slice(0, 4)), m = Number(key.slice(5)); return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`; };
function vatLine(v) {
  return el('p', { class: 'period-vat', id: 'pd-vat', 'data-vat': v.kind }, el('strong', {}, 'VAT: '), v.text);
}

// The bill that belongs to a period between two readings: the closing reading
// itself if it has a cost (that's how bills are usually logged), otherwise any
// meter entry with a cost dated inside the period.
function billFor(interval, everything) {
  if (!interval) return null;
  if (Number(interval.to.cost) > 0) return interval.to;
  return everything.find((e) => e.type === 'meter' && Number(e.cost) > 0 && e.date > interval.from.date && e.date <= interval.to.date) || null;
}

// v14.1: "35,880.9" everywhere (the list used to say "35880.9").
// v14.6: always one decimal place ("12,208.6"), whatever was typed or scanned.
// v16.1: no pointless ".0" ("31,714 kWh", "Used 398 kWh"); a real decimal stays ("31,714.6").
const fmtReading = (v) => (v !== '' && v !== null && isFinite(Number(v)) ? Number(v).toLocaleString('en-GB', { minimumFractionDigits: 0, maximumFractionDigits: 1 }) : String(v));
const fmtNum = (n, dp = 1) => Number(n).toLocaleString('en-GB', { minimumFractionDigits: dp === 1 ? 0 : dp, maximumFractionDigits: dp });
// v14.6: the "After EDF credits" switch is on AND some of these entries have credits.
const netOnFor = (entries) => prefs.afterCreditsOn() && entries.some((e) => e.type === 'meter' && creditsOf(e).length);
// What an entry counts as in a total: after its credits when the switch applies.
const shownCost = (e, net) => (net && e.type === 'meter' && creditsOf(e).length ? netCost(e) : Number(e.cost) || 0);
const sumShown = (list, net) => list.reduce((t, e) => t + Math.round(shownCost(e, net) * 100), 0) / 100;
const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longMonth = (key) => MONTH_LONG[Number(key.slice(5, 7)) - 1];
const monthKeyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

function changePill(delta, fmt, id) {
  if (delta === null || !isFinite(delta)) return el('span', { class: 'pill', id }, '–');
  if (Math.abs(delta) < 0.005) return el('span', { class: 'pill', id }, 'No change');
  const up = delta > 0;
  // More use / more spending shows in red, less in green.
  return el('span', { class: 'pill ' + (up ? 'up' : 'down'), id }, `${up ? '▲' : '▼'} ${fmt(Math.abs(delta))}`);
}

function stat(label, value, small, id) {
  return el('div', { class: 'period-stat', id }, el('span', { class: 'stat-label' }, label), el('span', { class: 'v' }, value, small ? el('small', {}, ` ${small}`) : null));
}

// The unit rate(s) and standing charge of a bill: the Tariff fields if filled
// in, otherwise read from the notes ("… at 21.074p/kWh … standing 57.972p/day").
function tariffOf(bill) {
  const t = bill.tariff && ((bill.tariff.rates || []).length || (bill.tariff.standing || []).length)
    ? bill.tariff
    : ratesFromText(bill.notes || '', { defaultYear: Number((bill.date || '').slice(0, 4)) || new Date().getFullYear() });
  return t && (t.rates.length || t.standing.length) ? t : null;
}
const pence = (p) => `${fmtNum(p, 2)}p`;
const pence1 = (p) => `${Number(p).toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}p`; // v16.1: pence keep their decimal ("22.0p" beside "21.9p"); only readings/kWh drop ".0"
const shortDay = (iso) => { const d = new Date(iso); return `${d.getDate()} ${MON3[d.getMonth()]}`; };
// "21.07p" · "24.51p → 21.07p" (tariff changed, with "from 14 May") · "Day 30.10p · Night 15.20p"
function rateText(list) {
  const one = (r) => `${r.label ? r.label + ' ' : ''}${pence(r.p)}`;
  const froms = [...new Set(list.map((r) => r.from || r.to || ''))].sort();
  if (froms.length > 1 && froms.every(Boolean)) {
    // Price changed part way through: old → new, grouped by when each applied.
    const groups = froms.map((f) => list.filter((r) => (r.from || r.to) === f));
    const last = groups[groups.length - 1].find((r) => r.from);
    return { v: groups.map((g) => g.map(one).join(' · ')).join(' → '), sub: last ? `new rate from ${shortDay(last.from)}` : 'tariff changed', from: last && last.from };
  }
  if (list.some((r) => r.label) || list.length === 1) return { v: list.map(one).join(' · '), sub: '' };
  return { v: list.map(one).join(' / '), sub: 'tariff changed in this period' };
}
function tariffStats(t, days, unit) { // standing charge and unit rates as billed: BEFORE VAT (v14.3)
  if (!t) return [];
  const out = [];
  if (t.rates.length) {
    const r = rateText(t.rates);
    out.push(stat(t.rates.length > 1 && !t.rates.some((x) => x.label) ? 'Unit rates' : 'Unit rate', r.v, r.sub || `per ${unit}`, 'pd-rate'));
  }
  if (t.standing.length) {
    const r = rateText(t.standing);
    const one = t.standing.length === 1 ? t.standing[0].p : null;
    out.push(stat('Standing charge', r.v, one && days ? `a day · ${money((one * Math.round(days)) / 100)} for ${Math.round(days)} days` : r.sub || 'a day', 'pd-standing'));
  }
  return out;
}

function periodDetail(interval, prev, everything) {
  const unit = interval.unit || 'kWh';
  const bill = billFor(interval, everything);
  const prevBill = billFor(prev, everything);
  const cost = bill ? Number(bill.cost) : null;
  const perUnit = cost !== null && interval.used > 0 ? cost / interval.used : null;
  const dUsed = prev ? interval.used - prev.used : null;
  const net = prefs.afterCreditsOn(); // v14.5: compare what was paid after credits
  const dCost = cost !== null && prevBill ? (net ? netCost(bill) - netCost(prevBill) : cost - Number(prevBill.cost)) : null;
  const pct = prev && prev.used > 0 ? ` (${dUsed >= 0 ? '+' : '−'}${Math.round(Math.abs(dUsed / prev.used) * 100)}%)` : '';
  const photo = bill && bill.photos && bill.photos[0] ? bill.photos[0].blob : null;
  const tariff = bill ? tariffOf(bill) : null;
  const vat = vatFor(interval.from.date, interval.to.date);
  // v14.3: all-in = (unit rate + standing ÷ kWh) + VAT where it applied (rates are before VAT);
  // a split or day/night tariff falls back to the bill total ÷ kWh (VAT as charged).
  const allIn = tariff ? allInPence(tariff, interval.used, interval.days, interval.from.date, interval.to.date) : null;
  const body = el('div', { class: 'period-body' },
    el('div', { class: 'period-stats' },
      stat('Used', fmtNum(interval.used), unit, 'pd-used'),
      stat('Average', fmtNum(interval.perDay), `${unit}/day`, 'pd-perday'),
      cost !== null ? billStat(bill) : el('div', { class: 'period-stat', id: 'pd-cost' }, el('span', { class: 'stat-label' }, 'Bill'), el('span', { class: 'v muted-v' }, 'None logged')),
      ...tariffStats(tariff, interval.days, unit),
      perUnit !== null ? stat(tariff ? `All-in per ${unit}` : 'Cost per ' + unit, pence1(allIn !== null ? allIn : perUnit * 100), [tariff ? allInNote(vat) : '', net && creditsOf(bill).length ? 'before credits' : ''].filter(Boolean).join(', ') || null, 'pd-perunit') : el('div', { class: 'period-stat', id: 'pd-perunit' }, el('span', { class: 'stat-label' }, `Cost per ${unit}`), el('span', { class: 'v muted-v' }, '–'))
    ),
    el('div', { class: 'period-change', id: 'pd-change' },
      el('span', {}, 'vs previous:'),
      prev ? changePill(dUsed, (v) => `${fmtNum(v)} ${unit}${pct}`, 'pd-change-use') : el('span', { class: 'pill', id: 'pd-change-use' }, 'First period'),
      prev ? changePill(dCost, (v) => money(v), 'pd-change-cost') : null
    ),
    bill ? creditLines(bill) : null,
    bill ? vatLine(vat) : null,
    bill
      ? el('div', { class: 'period-bill', id: 'pd-bill' },
          photo ? el('img', { src: photoURL(photo), alt: 'Bill photo', id: 'pd-bill-thumb' }) : el('span', { class: 'pb-icon' }, icon('file', 20)),
          el('div', { class: 'pb-text' }, el('strong', {}, fh.shownTitle(bill) || 'Bill'), `paid ${niceDate(bill.date)}${perUnit !== null ? ' · incl. standing charge' : ''}`),
          el('a', { class: 'btn small', href: `#/view/${bill.id}`, id: 'pd-open-bill' }, 'Open bill'))
      : el('div', { class: 'period-bill none', id: 'pd-bill' }, el('div', { class: 'pb-text' }, 'No bill logged for this period.'),
          el('a', { class: 'btn small ghost', href: formHash('meter') }, 'Add bill'))
  );
  return { title: `${niceDate(interval.from.date)} – ${niceDate(interval.to.date)}`, sub: `${Math.round(interval.days)} days`, body };
}

// "12 months | 2024 | 2025 | 2026" chips above a chart. 0 = the default view.
// v13.5: { newestFirst: true } lists the years 2026, 2025, 2024 (Electricity page).
// v16.0: newest year first everywhere (the Spending card was oldest first)
function yearPicker(id, years, current, onPick, defaultLabel, { newestFirst = true } = {}) {
  const chip = (y, label) => el('button', { type: 'button', class: 'year-chip' + (current === y ? ' active' : ''), 'aria-pressed': String(current === y), 'data-year': String(y), onclick: () => onPick(y) }, label);
  const list = newestFirst ? [...years].sort((a, b) => b - a) : years;
  return el('div', { class: 'year-picker', id, role: 'group', 'aria-label': 'Choose year' }, chip(0, defaultLabel), list.map((y) => chip(y, String(y))));
}

function monthDetail(month, prevMonth, source, yearOnYear = false, cover = null) {
  const items = source.filter((e) => e.type !== 'insurance' && spendMonthKey(e, cover) === month.key && Number(e.cost) > 0).sort((a, b) => Number(b.cost) - Number(a.cost));
  const delta = prevMonth ? month.value - prevMonth.value : null;
  const current = month.key === monthKeyOf(new Date()); // v14.6: this month isn't over yet
  const body = el('div', { class: 'period-body' },
    el('div', { class: 'period-stats' },
      stat('Spent', money(month.value), null, 'md-total'),
      stat('Entries', String(items.length), items.length === 1 ? 'with a cost' : 'with costs', 'md-count')
    ),
    el('div', { class: 'period-change', id: 'md-change' }, el('span', {}, `vs ${prevMonth ? (yearOnYear ? prevMonth.title : prevMonth.title.split(' ')[0]) : 'previous'}:`), current ? el('span', { class: 'pill', id: 'md-change-cost' }, 'Too early to compare') : changePill(delta, (v) => money(v), 'md-change-cost')),
    items.length
      ? el('ul', { class: 'period-items', id: 'md-items', 'aria-label': 'Biggest costs' },
          monthItems(items))
      : el('p', { class: 'chart-hint' }, 'Nothing spent this month.')
  );
  return { title: month.title, sub: `${money(month.value)} spent`, body };
}

// v14.8: the month card's list: the 3 biggest, then "+ N more" opens up
// the rest (tap again to fold). Open/closed carries on to the next month.
function monthItems(items) {
  const li = (e) => el('li', {}, el('a', { href: e.mortgagePaid ? '#/list/mortgage' : `#/view/${e.id}` }, el('span', {}, fh.shownTitle(e) || 'Untitled'), el('span', {}, money(e.cost, e.currency))));
  if (items.length <= 3) return items.map(li);
  const extra = items.slice(3).map((e) => { const x = li(e); x.classList.add('md-extra'); x.hidden = !state.monthItemsOpen; return x; });
  const btn = el('button', { type: 'button', class: 'more-toggle', id: 'md-more', 'aria-expanded': String(Boolean(state.monthItemsOpen)) });
  const label = () => { btn.textContent = state.monthItemsOpen ? 'Show fewer' : `+ ${items.length - 3} more`; btn.setAttribute('aria-expanded', String(Boolean(state.monthItemsOpen))); };
  btn.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); state.monthItemsOpen = !state.monthItemsOpen; extra.forEach((x) => { x.hidden = !state.monthItemsOpen; }); label(); });
  label();
  return [...items.slice(0, 3).map(li), ...extra, el('li', { class: 'md-more-row' }, btn)];
}

// One row in the list.
// v16.1: "Renewed 1 Mar 2026" / "Ended 3 Jun 2026" (grey, never red), everywhere.
function policyStatusText(e, st) {
  if (st === 'ended') return `Ended${typeof e.policyEnded === 'string' ? ' ' + niceDate(e.policyEnded) : ''}`;
  return `Renewed${e.dueDate ? ' ' + niceDate(e.dueDate) : ''}`;
}
function entryCard(e) {
  const section = getSection(e.type);
  const days = daysUntil(e.dueDate);
  let dueClass = '';
  if (days !== null && days < 0) dueClass = due.dueDismissed(e) || e.__status ? '' : ' expired';
  else if (days !== null && days <= soonDaysFor(e)) dueClass = ' soon';

  const thumb =
    e.photos && e.photos.length
      ? el('span', { class: 'thumb-wrap' }, el('img', { class: 'thumb', src: photoURL(e.photos[0].blob), alt: '' }), el('span', { class: 'thumb-tag', 'data-tone': section.tone }, icon(section.glyph, 12)))
      : el('div', { class: 'thumb placeholder', 'data-tone': rem.isReminder(e) ? 'amber' : section.tone }, icon(rem.isReminder(e) ? 'bell' : section.glyph, 24));

  const isIns = section.kind === 'insurance';
  // v16.1: a renewed or ended policy is never "renewal was due" in red, wherever
  // it's listed (Logbook, Ask Hearth, rooms…), not just on the Insurance tab.
  if (isIns && !e.__status) {
    const st = due.policyStatus(e, db.lastEntries(), todayISO());
    if (st === 'renewed' || st === 'ended') { e = { ...e, __status: policyStatusText(e, st) }; dueClass = ''; }
  }
  // v14.7: a mortgage statement: balance and rate; a past deal end isn't flagged
  const isMort = section.kind === 'mortgage';
  if (isMort && days !== null && days < 0) dueClass = '';
  const isRem = rem.isReminder(e); // v15.1
  const details = isRem
    ? ['Reminder', rem.repeatText(e.reminder), e.room].filter(Boolean).join(' · ')
    : isIns
    ? notInTitle(e, [insuranceKindText(e), e.supplier, e.policyNumber]).join(' · ') // v16.1: "Car insurance · Demo Motor" as on Coming up (less what the title already says)
    : isMort ? mortUI.cardLine(e)
    // v16.0: in Home's Coming up, the date it's due (as on the Coming up page), not the date logged
    : e.__upcoming && e.dueDate ? [section.single, `${section.dueWord === 'expires' ? 'ends' : 'due'} ${niceDate(e.dueDate)}`, e.supplier].filter(Boolean).join(' · ')
    : [e.type === 'meter' && Number(e.cost) > 0 ? `paid ${niceDate(e.date)}` : niceDate(e.date), e.supplier].filter(Boolean).join(' · ');
  // v14.6: with "After EDF credits" on, a bill with credits shows what was paid after them.
  const netRow = e.type === 'meter' && prefs.afterCreditsOn() && creditsOf(e).length;

  return el(
    'a',
    { class: 'entry' + dueClass, href: `#/view/${e.id}`, 'data-id': e.id },
    thumb,
    el(
      'div',
      { class: 'entry-text' },
      el('div', { class: 'entry-title' }, fh.shownTitle(e)), // v15.22: no "– £x" on bill titles
      el('div', { class: 'entry-sub' }, details),
      e.__status ? el('div', { class: 'due entry-status' }, e.__status) : null, // v15.22: "Renewed" / "Ended" (past policies)
      e.meterValue !== null && e.meterValue !== undefined && e.meterValue !== ''
        // v15.21: it's the meter reading on the bill (a running total), not the
        // kWh used that period, so say so.
        ? el('div', { class: 'entry-meter' }, el('span', { class: 'entry-meter-label' }, 'Meter reading '), `${fmtReading(e.meterValue)} ${e.meterUnit || ''}`)
        : null,
      e.dueDate && !(isMort && days < 0) && !e.__status
        ? el('div', { class: 'due' + (due.dueDismissed(e) ? '' : dueClass) }, due.dueDismissed(e) ? `${dueText(section.dueWord || 'due', days)} · dismissed` : dueText(section.dueWord || 'due', days)) : null,
      // v15.22: a warranty with no end date can't remind you
      e.type === 'warranty' && !e.dueDate ? el('div', { class: 'due soon no-expiry' }, 'No expiry date yet') : null,
      e.__nudge ? el('div', { class: 'entry-nudge small' }, icon('sparkle', 12), e.__nudge) : null // v16.1
    ),
    e.cost ? el('div', { class: 'entry-cost' + (Number(e.cost) < 0 ? ' refund' : '') }, netRow ? money(netCost(e)) : money(e.cost, e.currency), isIns ? el('small', {}, e.costFreq === 'monthly' ? '/mo' : '/yr') : netRow ? el('small', { class: 'entry-cost-note' }, 'after credits') : Number(e.cost) < 0 ? el('small', { class: 'entry-cost-note' }, 'refund') : null) : null
  );
}

// ---------------------------------------------------------------------
// SEARCH: "Ask Hearthbook" on its own screen (app shortcut "Search")
// ---------------------------------------------------------------------
// v16.1: Ask Hearth adds up the same way as the screens it answers for:
// a year = Year in review (same switches), a list = Logbook's month headers.
const reviewOf = (everything, year) => {
  const netOn = prefs.afterCreditsOn() && everything.some((e) => e.type === 'meter' && creditsOf(e).length);
  return yearReview(withMortgage(netOn ? afterCredits(everything) : everything), year);
};
const askSums = { review: reviewOf, spend: (list) => sumShown(list.filter(isSpend), netOnFor(list)) };
function renderSearch(initial = '') {
  fill(app,
    screenHead('Ask Hearth', { back: { href: '#/home', label: 'Home' }, sub: 'Search everything on this phone — or ask “when does … renew?”' }),
    askBox({ getEntries: () => db.getAllEntries(), entryCard, ...askSums, autofocus: true, examples: true, initial }));
}

// ---------------------------------------------------------------------
// CHOOSER: "What do you want to add?"
// ---------------------------------------------------------------------
const BLURB = { job: 'Work done, services, repairs', receipt: 'Things you bought', warranty: 'Cover and expiry dates', meter: 'A bill, or just a meter reading', insurance: 'Home, car, pet, travel and more', mortgage: 'Annual statements, monthly payments, your deal and balance' };
function renderChooser() {
  fill(app,
    screenHead('Add to logbook', { back: { href: '#/home', label: 'Home' }, sub: 'What would you like to record?' }),
    el('div', { class: 'chooser-screen' },
      el('a', { class: 'scan-choice scan-big', href: '#/scan', id: 'scan-choice' },
        el('span', { class: 'scan-choice-icon' }, icon('scan', 26)),
        el('span', { class: 'scan-choice-text' },
          el('span', { class: 'choice-label' }, 'Scan receipt or bill'),
          el('span', { class: 'choice-blurb' }, 'Photo or PDF — fills in the details for you')),
        icon('chevron', 20)),
      el('a', { class: 'scan-choice reminder-choice', href: '#/reminder', id: 'reminder-choice' },
        el('span', { class: 'scan-choice-icon' }, icon('bell', 26)),
        el('span', { class: 'scan-choice-text' },
          el('span', { class: 'choice-label' }, 'Add reminder'),
          el('span', { class: 'choice-blurb' }, 'Smoke alarm test, boiler service… one-off or repeating')),
        icon('chevron', 20)),
      el('p', { class: 'chooser-or' }, 'Or add by hand'),
      el(
        'div',
        { class: 'chooser' },
        prefs.orderedSections().map((s) =>
          el('a', { class: 'choice', href: formHash(s.id), 'data-section': s.id, 'data-tone': s.tone },
            sectionBadge(s, 'lg'),
            el('span', { class: 'choice-label' }, s.single),
            el('span', { class: 'choice-blurb' }, BLURB[s.id] || ''))
        )
      ),
      el('a', { class: 'btn secondary', href: '#/list/all' }, 'Cancel')
    )
  );
}

// ---------------------------------------------------------------------
// SCAN: read a receipt or bill and pre-fill the form
// ---------------------------------------------------------------------
// Everything happens on the phone: PDFs are read with PDF.js (their text
// layer, or OCR if it's a scanned PDF) and photos with Tesseract OCR. Both
// libraries live in vendor/ and are only loaded when you open this screen,
// so the rest of the app stays quick. The service worker keeps a copy so
// scanning works offline too.
let pendingScan = null; // { type, fields, photos, parsed } handed to renderForm
let pendingManualFile = null; // a PDF shared to Hearthbook, on its way to "Add a manual"
let pendingLookup = null; // v14: { brand, model } from "Find a manual from a label", on its way to "Add a manual"

// A photo or PDF shared to Hearthbook from another app arrives through the
// service worker (sw.js "share target"), which parks it in a cache.
async function takeSharedFile() {
  if (!('caches' in window)) return null;
  const cache = await caches.open('hearthbook-share');
  const res = await cache.match('./__shared__');
  if (!res) return null;
  await cache.delete('./__shared__');
  const blob = await res.blob();
  const name = decodeURIComponent(res.headers.get('X-File-Name') || 'shared');
  return new File([blob], name, { type: blob.type || res.headers.get('Content-Type') || '' });
}

async function renderScan(arg) {
  // v14.9: "#/scan/meter" etc. = opened with + on that section: the scan is
  // filed under it, and "Add by hand instead" opens its form.
  const hint = arg && arg !== 'shared' && SECTIONS.some((x) => x.id === arg) ? arg : null;
  const hintSec = hint ? getSection(hint) : null;
  const byHand = () => el('a', { class: 'btn btn-lg ghost', id: 'scan-by-hand', href: hint ? formHash(hint) : '#/new' }, icon('plus', 20), hint ? `Add ${hintSec.single.toLowerCase()} by hand instead` : 'Add by hand instead');
  const cameraInput = el('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, id: 'scan-camera-input' });
  const fileInput = el('input', { type: 'file', accept: 'image/*,application/pdf,.pdf', hidden: true, id: 'scan-file-input' });
  const body = el('div', { class: 'scan-body', id: 'scan-body' });
  const offline = el('p', { class: 'scan-offline', id: 'scan-offline' });
  // v16.1: the reader (about 5 MB) downloads the first time the scanner opens
  // (or earlier on Wi-Fi); offline before that, it says so.
  const showReady = (ready) => fill(offline, icon(ready ? 'check' : 'download', 16), ready ? 'Works offline — nothing leaves this phone'
    : navigator.onLine === false ? 'You’re offline. The reader needs signal once to download (about 5 MB); until then you can add it by hand. Nothing leaves this phone.'
    : 'Nothing leaves this phone. The reader is downloading once (about 5 MB) so scanning works offline next time.');
  ocrReady().then((ready) => {
    showReady(ready);
    if (ready) return;
    if (navigator.onLine !== false) warmScanner();
    let tries = 0;
    const again = setInterval(async () => {
      if (!offline.isConnected || ++tries > 60) return clearInterval(again);
      if (await ocrReady()) { clearInterval(again); showReady(true); }
    }, 3000);
  });

  function picker(error) {
    fill(body,
      error ? el('div', { class: 'banner warn', id: 'scan-error', role: 'alert' }, icon('alert', 20), el('div', {}, el('strong', {}, 'Couldn’t read that'), el('p', {}, error))) : null,
      el('div', { class: 'scan-hero' },
        el('div', { class: 'scan-art', 'aria-hidden': 'true' }, el('span', { class: 'scan-doc' }, el('i'), el('i'), el('i'), el('i')), el('span', { class: 'scan-beam' })),
        el('h2', {}, 'Snap it, we’ll fill it in'),
        // v16.1: says what you're scanning ("Take a photo of the bill" on Electricity)
        el('p', { id: 'scan-lede' }, hint === 'meter' ? 'Take a photo of the bill, or choose the bill PDF or a screenshot. You’ll check everything before it’s saved.'
          : hint === 'insurance' ? 'Take a photo of the policy schedule, or choose its PDF. You’ll check everything before it’s saved.'
          : hint === 'mortgage' ? 'Choose the annual statement PDF, or take a photo of it. You’ll check everything before it’s saved.'
          : hint && hint !== 'receipt' ? `Take a photo of the ${hintSec.single.toLowerCase()} paperwork, or choose a PDF or screenshot. You’ll check everything before it’s saved.`
          : 'Take a photo of a receipt, or choose a bill PDF or screenshot. You’ll check everything before it’s saved.')),
      el('div', { class: 'scan-actions' },
        el('button', { type: 'button', class: 'btn btn-lg', id: 'scan-camera', onclick: () => cameraInput.click() }, icon('camera', 20), 'Take photo'),
        el('button', { type: 'button', class: 'btn btn-lg secondary', id: 'scan-pick', onclick: () => fileInput.click() }, icon('file', 20), 'Choose photo or PDF'),
        byHand()),
      el('p', { class: 'small muted', id: 'scan-by-hand-note' }, 'If the scan misses anything, you can fill it in or change it before saving, and your photo stays with the entry.'),
      offline
    );
  }

  async function go(file) {
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
    const bar = el('span', { class: 'scan-bar-fill' });
    const status = el('p', { class: 'scan-status', id: 'scan-status', 'aria-live': 'polite' }, 'Getting ready…');
    const preview = el('div', { class: 'scan-preview' + (isPdf ? ' is-pdf' : '') }, el('span', { class: 'scan-beam' }));
    if (!isPdf) addFirst(preview, el('img', { src: photoURL(file), alt: '' }));
    else addFirst(preview, el('span', { class: 'scan-pdf-icon' }, icon('file', 40), el('span', {}, file.name || 'PDF')));
    fill(body,
      el('div', { class: 'scan-reading', id: 'scan-reading' },
        preview,
        el('h2', {}, 'Reading…'),
        el('div', { class: 'scan-bar', role: 'progressbar', 'aria-label': 'Reading progress', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', id: 'scan-progress' }, bar),
        status,
        el('button', { type: 'button', class: 'btn ghost', onclick: () => { cancelled = true; picker(); } }, 'Cancel'))
    );
    let cancelled = false;
    const progress = (f, msg) => {
      const pct = Math.round(Math.max(0, Math.min(1, f)) * 100);
      bar.style.width = pct + '%';
      bar.parentElement.setAttribute('aria-valuenow', String(pct));
      if (msg) status.textContent = msg;
    };
    try {
      const [scan, parse] = await Promise.all([import('./scan.js'), import('./parse.js')]);
      const read = await scan.readFile(file, progress);
      if (cancelled) return;
      progress(1, 'Picking out the details…');
      // v14.7: an annual mortgage statement (PDF): every statement page is
      // read and kept as a picture; the figures fill in the Mortgage form.
      if (isPdf && read.source === 'pdf-text' && mort.isMortgageStatement(read.text)) {
        const pages = await scan.readStatementPages(file, { onProgress: (f, msg) => progress(0.2 + f * 0.7, msg) });
        const x = mort.parseMortgageStatement(pages.text);
        if (cancelled) return;
        if (x && x.year) {
          const photos = [];
          for (const c of pages.canvases) photos.push({ id: db.newId(), blob: await compressImage(await canvasToBlob(c)) });
          const fields = { title: `${x.lender || 'Mortgage'}${x.lender ? ' mortgage' : ''} statement ${x.year}`, date: `${x.year}-12-31`, supplier: x.lender || '', dueDate: x.dealEnd || '', mortgage: mort.statementFromParsed(x), cost: null };
          pendingScan = { type: 'mortgage', parsed: { kind: 'mortgage' }, photos, source: read.source, fields, sorted: null, years: 0 };
          location.hash = '#/new/mortgage';
          return;
        }
      }
      const parsed = parse.parseDocument(read.text);
      // Keep a copy of the picture with the entry, like a normal photo.
      // v15.12: a PDF keeps every page (up to 10), not just page 1.
      const photos = [];
      if (isPdf) {
        let canvases = [read.canvas];
        try { canvases = (await scan.renderPdfPages(file, { onProgress: (f, msg) => progress(0.9 + f * 0.1, msg) })).canvases; } catch (err) { console.warn('pages', err); }
        for (const c of canvases) photos.push({ id: db.newId(), blob: await compressImage(await canvasToBlob(c)) });
      } else photos.push({ id: db.newId(), blob: await compressImage(file) });
      scan.releaseOcr(); // free the OCR engine's memory
      if (cancelled) return;
      // Not an energy bill? Sort it into Receipt, Warranty or Job from the
      // words on it (autosort.js); the form lets you switch in one tap.
      let type = 'receipt';
      let sorted = null;
      if (hint && hint !== 'mortgage' && !prefs.isHidden(hint)) type = hint; // + on a section: file it there
      else if (parsed.kind === 'bill') type = 'meter';
      else {
        sorted = classify(read.text);
        type = prefs.isHidden(sorted.type) ? 'receipt' : sorted.type;
      }
      const fields = scanFields(parsed, type);
      if (type === 'warranty' && sorted && sorted.years && fields.date) fields.dueDate = addYears(fields.date, sorted.years);
      pendingScan = { type, parsed, photos, source: read.source, fields, sorted, years: sorted ? sorted.years : 0 };
      location.hash = formHash(type);
    } catch (err) {
      console.warn('scan failed', err);
      if (cancelled) return;
      const heic = /heic|heif/i.test(file.type + file.name);
      picker(heic ? 'iPhone HEIC photos can’t be read here. Take the photo with “Take photo”, or save it as JPEG first.' : 'That file couldn’t be opened. Try a clearer photo, or a PDF.');
    }
  }
  cameraInput.addEventListener('change', () => { go(cameraInput.files[0]); cameraInput.value = ''; });
  fileInput.addEventListener('change', () => { go(fileInput.files[0]); fileInput.value = ''; });

  picker();
  if (arg === 'shared') {
    const file = await takeSharedFile();
    const isPdf = file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name || ''));
    if (isPdf) sharedPdfChoice(file);
    else if (file && /^image\//.test(file.type || '')) setTimeout(() => go(file), 0);
    else picker(file ? 'Hearth can read photos and PDFs. That file was a different kind.' : 'The shared file didn’t arrive. Try sharing it again, or choose it here.');
  }
  // v13: a PDF shared to Hearthbook can be a bill/receipt OR a manual.
  // A name like "…manual…" / "…guide…" (or a long PDF) puts "manual" first.
  async function sharedPdfChoice(file) {
    let pages = 0;
    try { const scan = await import('./scan.js'); pages = (await scan.pdfPageCount(file)) || 0; } catch {}
    const manualFirst = /manual|guide|instruction|handbook|user|install/i.test(file.name || '') || pages >= 6;
    const asScan = el('button', { type: 'button', class: 'btn btn-lg' + (manualFirst ? ' secondary' : ''), id: 'shared-as-scan', onclick: () => go(file) }, icon('scan', 20), 'Read it as a bill or receipt');
    const asManual = el('button', { type: 'button', class: 'btn btn-lg' + (manualFirst ? '' : ' secondary'), id: 'shared-as-manual', onclick: () => { pendingManualFile = file; location.replace('#/addmanual/shared'); } }, icon('book', 20), 'Keep it as a manual');
    fill(body,
      el('div', { class: 'scan-hero', id: 'shared-choice' },
        el('span', { class: 'scan-pdf-icon' }, icon('file', 40), el('span', {}, file.name || 'PDF')),
        el('h2', {}, 'What is this PDF?'),
        el('p', {}, `${userManuals.sizeText(file.size)}${pages ? ` · ${pages} page${pages === 1 ? '' : 's'}` : ''}`)),
      el('div', { class: 'scan-actions' }, ...(manualFirst ? [asManual, asScan] : [asScan, asManual])));
  }
  fill(app,
    el('div', { class: 'scan', id: 'scan' },
      screenHead(hint ? `Scan ${hint === 'meter' ? 'an electricity bill' : hint === 'insurance' ? 'a policy document' : hint === 'mortgage' ? 'a mortgage statement' : `a ${hintSec.single.toLowerCase()}`}` : 'Scan receipt or bill',
        { back: hint ? { href: `#/list/${hint}`, label: hintSec.label } : { href: '#/new', label: 'Add' }, sub: 'Photo, screenshot or PDF' }),
      body, cameraInput, fileInput)
  );
}

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No image'))), 'image/jpeg', 0.9));
}

// Turn what the parser found into form fields.
function scanFields(p, type) {
  const f = { title: p.title || '', date: p.date || todayISO(), cost: p.total != null ? Number(p.total).toFixed(2) : null, supplier: p.supplier || '', notes: p.notes || '' };
  if (p.currency && p.currency !== 'GBP') f.currency = p.currency; // e.g. a holiday receipt in euros
  if (p.room && type !== 'meter') f.room = p.room; // v15.7: only when the item makes it obvious (shelving → Garage)
  if (type === 'meter') {
    f.meterValue = p.meter && p.meter.closing != null ? p.meter.closing : null;
    f.meterUnit = (p.meter && p.meter.unit) || 'kWh';
    if (p.tariff && (p.tariff.rates.length || p.tariff.standing.length)) f.tariff = p.tariff;
    if (p.credits && p.credits.length) f.credits = p.credits; // v14.5: EDF credits printed on the bill
  }
  return f;
}

// The "check these details" banner at the top of a scanned form.
function scanHint(scan, onSwitch) {
  const p = scan.parsed;
  if (scan.type === 'mortgage') { // v14.7
    const m = scan.fields.mortgage || {};
    const missing = [['balance', 'balance'], ['rate', 'interest rate'], ['payment', 'monthly payment']].filter(([k]) => !hasVal(m[k])).map(([, t]) => t);
    if (!scan.fields.dueDate) missing.push('deal end');
    return el('div', { class: 'scan-hint', id: 'scan-hint', role: 'status' }, icon('sparkle', 20),
      el('div', {}, el('strong', {}, 'Check these details'),
        el('p', { id: 'scan-mortgage-note' }, `Read from your ${m.year || ''} mortgage statement — tinted fields were read automatically, and its ${scan.photos.length} page${scan.photos.length === 1 ? ' is' : 's are'} kept with it. ` +
          (missing.length ? `Couldn’t find the ${listText(missing)}, so please add ${missing.length > 1 ? 'them' : 'it'}.` : 'Everything was found, but give it a quick look.'))));
  }
  const choices = ['receipt', 'warranty', 'job'].filter((t) => t === scan.type || !prefs.isHidden(t));
  const why = { receipt: 'it looks like a receipt or invoice', warranty: 'it mentions a warranty or guarantee', job: 'it mentions labour, fitting or a service' }[scan.type];
  const fileUnder = scan.type !== 'meter' && onSwitch
    ? el('div', { class: 'file-under', id: 'scan-file-under' },
        el('p', { class: 'small' }, `Filed under ${getSection(scan.type).single} because ${why}${scan.type === 'warranty' && scan.years ? ` (${scan.years} year${scan.years === 1 ? '' : 's'}, so the expiry is filled in)` : ''}. Not right? Change it:`),
        el('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'File under' },
          choices.map((t) => el('button', { type: 'button', class: 'seg-btn' + (t === scan.type ? ' active' : ''), role: 'radio', 'aria-checked': String(t === scan.type), 'data-file-under': t,
            onclick: () => { if (t !== scan.type) onSwitch(t); } }, icon(getSection(t).glyph, 16), getSection(t).single))))
    : null;
  const want = [['supplier', 'supplier'], ['date', 'date'], ['total', 'total']];
  if (scan.type === 'meter') want.push(['reading', 'meter reading']);
  // v16.0: a supplier filled in from the top of the page is a guess, not missing
  const guessedSupplier = !p.found.supplier && Boolean(scan.fields.supplier);
  const missing = want.filter(([k]) => !p.found[k] && !(k === 'supplier' && guessedSupplier)).map(([, label]) => label);
  return el('div', { class: 'scan-hint', id: 'scan-hint', role: 'status' },
    icon('sparkle', 20),
    el('div', {},
      el('strong', {}, 'Check these details'),
      el('p', {}, `Filled in from your ${scan.source === 'pdf-text' ? 'PDF' : 'scan'} — tinted fields were read automatically. ` +
        (missing.length ? `Couldn’t find the ${listText(missing)}, so please add ${missing.length > 1 ? 'them' : 'it'}.` : 'Everything was found, but give it a quick look.') +
        (guessedSupplier ? ` The supplier (${scan.fields.supplier}) is a best guess from the top of the page.` : '')),
      fileUnder,
      scan.fields.currency ? el('p', { id: 'scan-currency' }, `The amount is in ${scan.fields.currency === 'EUR' ? 'euros' : scan.fields.currency}. Totals count it as it is, so for exact £ totals type the £ amount from your bank statement and pick £.`) : null));
}
const listText = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} or ${a[a.length - 1]}`);

// v16.1: Wi-Fi or wired, as far as the browser can tell (Android Chrome and the
// app can; iPhone and some desktop browsers can't, so they wait for the scanner).
function onUnmetered() {
  const c = navigator.connection;
  if (!c || c.saveData) return false;
  return c.type === 'wifi' || c.type === 'ethernet';
}
function warmScanner() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.ready.then((reg) => reg.active && reg.active.postMessage({ type: 'warm-ocr' })).catch(() => {});
}
// Has the service worker already stored the OCR files (so scanning works offline)?
async function ocrReady() {
  try {
    if (!('caches' in window)) return false;
    return Boolean(await caches.match('vendor/tesseract/eng.traineddata.gz'));
  } catch { return false; }
}

// ---------------------------------------------------------------------
// FORM: add or edit an entry
// v14.5: "Credits on the bill" in the bill form: one row per credit (type +
// amount); a credit's date and note (from the scanner or a restore) are kept.
// ---------------------------------------------------------------------
// v14.7: Mortgage form: an annual statement, or the set-up (amount, term,
// first deal). The figures go in entry.mortgage (mortgage.js).
// ---------------------------------------------------------------------
function mortgageKindField(entry) {
  const kind = (entry.mortgage && entry.mortgage.kind) || 'statement';
  return el('div', { class: 'field' }, el('span', { class: 'label', id: 'm-kind-label' }, 'What is it?'),
    el('div', { class: 'seg seg-full m-kind-seg', role: 'radiogroup', 'aria-labelledby': 'm-kind-label' },
      [['statement', 'Annual statement'], ['monthly', 'Monthly payment'], ['setup', 'Mortgage set-up']].map(([id, label]) => el('label', { class: 'seg-btn radio-seg', id: `m-kind-${id}` },
        el('input', { type: 'radio', name: 'mKind', value: id, checked: kind === id,
          onchange: (ev) => {
            const f = ev.target.form, mon = ev.target.value === 'monthly';
            f.querySelectorAll('[data-mkind]').forEach((g) => { g.hidden = g.dataset.mkind !== ev.target.value; });
            // v15.3: a monthly payment is just the small form (no name, lender, date or deal end)
            f.querySelectorAll('.m-not-monthly').forEach((g) => { g.hidden = mon; });
            if (mon && f.__monthlyUpdate) f.__monthlyUpdate();
            const h = document.getElementById('form-screen-title'); if (h) h.textContent = `${h.dataset.verb} ${mon ? 'monthly payment' : h.dataset.single}`; // v15.4
          } }), label))));
}
function mortgageFields(entry, all = []) {
  const m = entry.mortgage || {};
  const kind = m.kind || 'statement';
  const f = (label, name, value, extra = {}, hint) => el('label', { class: 'field' }, el('span', { class: 'label' }, label),
    el('input', { name, value: value ?? '', autocomplete: 'off', inputmode: extra.type ? null : 'decimal', ...extra }), hint ? el('span', { class: 'hint' }, hint) : null);
  const rateType = (name, v) => el('label', { class: 'field' }, el('span', { class: 'label' }, 'Fixed or variable'),
    el('select', { name }, [['fixed', 'Fixed'], ['variable', 'Variable'], ['tracker', 'Tracker']].map(([id, t]) => el('option', { value: id, selected: (v || 'fixed') === id }, t))));
  const st = kind === 'statement' ? m : {};
  const su = kind === 'setup' ? m : {};
  return el('div', { class: 'mortgage-fields', id: 'mortgage-fields' },
    el('div', { 'data-mkind': 'statement', hidden: kind !== 'statement', id: 'm-statement-fields' },
      el('div', { class: 'row' }, f('Statement year *', 'mYear', st.year || (entry.date || todayISO()).slice(0, 4), { inputmode: 'numeric' }), f('Balance at the end £ *', 'mBalance', st.balance)),
      el('div', { class: 'row' }, f('Interest rate %', 'mRate', st.rate), rateType('mRateType', st.rateType)),
      f('Monthly payment £', 'mPayment', st.payment),
      el('div', { class: 'row' }, f('ERC £', 'mErc', st.erc, {}, 'Early repayment charge'), f('ERCs end', 'mErcUntil', st.ercUntil, { type: 'date' })),
      el('div', { class: 'row' }, f('Overpaid in the year £', 'mOverpaid', st.overpaid), f('Interest in the year £', 'mInterest', st.interest)),
      el('details', { class: 'tariff-fields', open: hasVal(st.opening) || undefined },
        el('summary', {}, 'More from the statement (optional)'),
        el('div', { class: 'row' }, f('Opening balance £', 'mOpening', st.opening), f('Monthly overpayment now £', 'mLastOverpay', st.lastOverpay)),
        f('Term left', 'mTermLeft', st.termLeft, { inputmode: 'text', placeholder: 'e.g. 21 yrs 3 months' }))),
    monthlyFields(entry, all, f),
    el('div', { 'data-mkind': 'setup', hidden: kind !== 'setup', id: 'm-setup-fields' },
      el('div', { class: 'row' }, f('Amount borrowed £ *', 'sAmount', su.amount), f('Term in years *', 'sTermYears', su.termMonths ? Math.round(su.termMonths / 12 * 100) / 100 : '')),
      el('div', { class: 'row' }, f('Interest rate % *', 'sRate', su.rate), rateType('sRateType', su.rateType)),
      el('div', { class: 'row' }, f('Monthly payment £', 'sPayment', su.payment), f('First payment', 'sFirst', su.firstPayment, { type: 'date' })),
      el('div', { class: 'row' }, f('First payment’s interest £', 'sFirstInterest', su.firstInterest, {}, 'Optional, from the first statement.'), f('Rate after a deal %', 'sSvr', su.svr, {}, 'Your lender’s follow-on or standard variable rate.'))));
}
// v15.3: a monthly payment: three boxes from the lender's app, the
// overpayment worked out live (total direct debit − the normal payment).
function monthlyFields(entry, all, f) {
  const m = entry.mortgage && entry.mortgage.kind === 'monthly' ? entry.mortgage : {};
  const day = m.kind ? entry.date : mort.paymentDayIn(all, todayISO().slice(0, 7));
  const dateIn = el('input', { name: 'mDate', type: 'date', value: day || todayISO(), id: 'm-date' });
  const out = el('div', { class: 'monthly-out', id: 'm-monthly-out', 'aria-live': 'polite' });
  const box = el('div', { 'data-mkind': 'monthly', hidden: (entry.mortgage && entry.mortgage.kind) !== 'monthly', id: 'm-monthly-fields' },
    el('label', { class: 'field' }, el('span', { class: 'label' }, 'Payment date *'), dateIn),
    el('div', { class: 'row' }, f('Capital repayment £ *', 'mCapital', m.capital), f('Interest due £ *', 'mInterestDue', m.interest)),
    f('Total direct debit £ *', 'mTotal', m.total, {}, 'The whole payment, with any overpayment in it.'),
    out);
  const num = (n) => { const i = box.querySelector(`[name=${n}]`); const x = Number(String(i.value).replace(/[£,\s]/g, '')); return i.value.trim() && isFinite(x) ? x : null; };
  const update = () => {
    const con = mort.contractualOn(all, dateIn.value || todayISO());
    const total = num('mTotal'), cap = num('mCapital'), int = num('mInterestDue');
    const rows = [];
    if (con) rows.push(el('div', { class: 'mrow', id: 'm-normal' }, el('span', { class: 'mrow-k' }, 'Normal payment'), el('span', { class: 'mrow-v' }, money(con), el('small', {}, 'from your deal'))));
    if (con && total !== null) {
      const over = Math.max(0, Math.round((total - con) * 100) / 100);
      rows.push(el('div', { class: 'mrow', id: 'm-overpay' }, el('span', { class: 'mrow-k' }, 'Overpayment'), el('span', { class: 'mrow-v good' }, money(over))));
      if (total < con - 0.005) rows.push(el('p', { class: 'small muted', id: 'm-under-note' }, `The direct debit is less than the normal ${money(con)}, so no overpayment is counted.`));
    }
    if (con && cap !== null && int !== null && Math.abs(cap + int - con) > 0.01) rows.push(el('p', { class: 'small muted', id: 'm-sum-note' }, `Just a note: capital + interest is ${money(cap + int)}, not the normal ${money(con)}. Worth a quick check, but it still saves.`));
    if (!con) rows.push(el('p', { class: 'small muted', id: 'm-no-deal' }, 'Add a statement or the set-up first, so Hearth knows your normal payment.'));
    fill(out, ...rows);
  };
  box.addEventListener('input', update);
  box.addEventListener('change', update);
  update();
  box.__update = update;
  return box;
}
const hasVal = (v) => v !== null && v !== undefined && v !== '';
function mortgageFromForm(form) {
  const v = (n) => (form.elements[n] ? String(form.elements[n].value).trim() : '');
  const num = (n, label, { required = false } = {}) => {
    const raw = v(n).replace(/[£,%\s]/g, '');
    if (!raw) return required ? { error: `Please enter the ${label}.` } : { value: null };
    const x = Number(raw);
    return isFinite(x) && x >= 0 ? { value: x } : { error: `The ${label} should be a number.` };
  };
  const pick = (spec) => { const out = {}; for (const [k, n, label, opt] of spec) { const r = num(n, label, opt); if (r.error) return { error: r.error }; out[k] = r.value; } return { out }; };
  const old = form.__entry && form.__entry.mortgage ? form.__entry.mortgage : {};
  const kind = (form.querySelector('[name=mKind]:checked') || {}).value || 'statement';
  if (kind === 'monthly') { // v15.3
    const date = v('mDate');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: 'Please choose the payment date.' };
    const r = pick([['capital', 'mCapital', 'capital repayment', { required: true }], ['interest', 'mInterestDue', 'interest due', { required: true }], ['total', 'mTotal', 'total direct debit', { required: true }]]);
    if (r.error) return r;
    const contractual = mort.contractualOn(form.__all || [], date);
    if (!contractual) return { error: 'Add an annual statement or the mortgage set-up first, so Hearth knows your normal payment.' };
    const overpaid = Math.max(0, Math.round((r.out.total - contractual) * 100) / 100);
    return { mortgage: { ...(old.kind === 'monthly' ? old : {}), kind: 'monthly', ...r.out, contractual, overpaid }, date };
  }
  if (kind === 'setup') {
    const r = pick([['amount', 'sAmount', 'amount borrowed', { required: true }], ['termYears', 'sTermYears', 'term', { required: true }], ['rate', 'sRate', 'interest rate', { required: true }],
      ['payment', 'sPayment', 'monthly payment'], ['firstInterest', 'sFirstInterest', 'first payment’s interest'], ['svr', 'sSvr', 'rate after a deal']]);
    if (r.error) return r;
    const { termYears, ...x } = r.out;
    const termMonths = Math.round(termYears * 12);
    if (!(termMonths > 0 && termMonths <= 600)) return { error: 'The term should be in years, like 25.' };
    return { mortgage: { ...(old.kind === 'setup' ? old : {}), kind: 'setup', ...x, termMonths, payment: x.payment ?? mort.payment(x.amount, x.rate, termMonths), firstPayment: v('sFirst') || null, rateType: v('sRateType') || 'fixed' } };
  }
  const year = Number(v('mYear'));
  if (!(year >= 1990 && year <= 2100)) return { error: 'Please enter the statement year, like 2025.' };
  const r = pick([['balance', 'mBalance', 'balance', { required: true }], ['rate', 'mRate', 'interest rate'], ['payment', 'mPayment', 'monthly payment'], ['erc', 'mErc', 'early repayment charge'],
    ['overpaid', 'mOverpaid', 'amount overpaid'], ['interest', 'mInterest', 'interest'], ['opening', 'mOpening', 'opening balance'], ['lastOverpay', 'mLastOverpay', 'monthly overpayment']]);
  if (r.error) return r;
  const m = { ...(old.kind === 'statement' ? old : {}), kind: 'statement', year, ...r.out, rateType: v('mRateType') || 'fixed', ercUntil: v('mErcUntil') || null, termLeft: v('mTermLeft') || null };
  // a scanned statement's current deal follows an edited rate / payment
  if (Array.isArray(m.deals)) {
    const cur = [...m.deals].reverse().find((d) => d.payment);
    if (cur) { if (m.rate !== null) cur.rate = m.rate; if (m.payment !== null) cur.payment = m.payment; cur.rateType = m.rateType; cur.end = v('dueDate') || cur.end || null; }
  }
  return { mortgage: m };
}

function creditFields(list, scanned) {
  const rows = el('div', { class: 'credit-rows', id: 'credit-rows' });
  const addRow = (c = {}) => {
    const row = el('div', { class: 'credit-row', 'data-date': c.date || '', 'data-note': c.note || '' },
      el('select', { name: 'creditType', 'aria-label': 'Credit type', class: scanned && c.amount ? 'prefilled' : null },
        CREDIT_TYPES.map((t) => el('option', { value: t.id, selected: (c.type || 'sunday') === t.id }, t.label))),
      el('input', { name: 'creditAmount', inputmode: 'decimal', 'aria-label': 'Credit amount £', placeholder: '£ 0.00', autocomplete: 'off', value: c.amount != null ? Number(c.amount).toFixed(2) : '', class: scanned && c.amount ? 'prefilled' : null,
        // v15.22: "-5" means £5 off the bill: say so (it used to change to 5 without a word)
        oninput: (ev) => { const raw = ev.currentTarget.value.trim(); const n = parseMoney(raw.replace(/^[-−–]/, '')); note.hidden = !(/^[-−–]/.test(raw) && n > 0); note.textContent = note.hidden ? '' : `Credits always come off the bill: saved as ${money(n)} off.`; } }),
      el('button', { type: 'button', class: 'icon-btn credit-remove', 'aria-label': 'Remove this credit', onclick: () => { row.remove(); if (!rows.children.length) addRow(); } }, '×'));
    const note = el('p', { class: 'hint credit-minus-note', hidden: true });
    row.appendChild(note);
    addTo(rows, row);
    return row;
  };
  for (const c of list) addRow(c);
  if (!list.length) addRow();
  return el('details', { class: 'tariff-fields credit-fields', id: 'credit-fields', open: list.length ? true : undefined },
    el('summary', {}, 'Credits on the bill (optional)'),
    el('p', { class: 'hint' }, 'Sunday Saver, Weekend Saver, Free Electricity Hours or other credits printed on this bill. The bill amount stays as charged.'),
    rows,
    el('button', { type: 'button', class: 'btn small ghost', id: 'credit-add', onclick: () => addRow().querySelector('input').focus() }, '+ Add a credit'));
}

// ---------------------------------------------------------------------
// v15.22: after a new job that sounds like a reminder's task, its page asks
// "mark the reminder done too?" (only once, straight after saving).
let pendingReminderOffer = null;
async function renderForm(type, id, { renewOf = null } = {}) {
  // v15.1: a reminder has its own simpler form.
  if (id) { const r = await db.getEntry(id); if (rem.isReminder(r)) return renderReminderForm(id); }
  // Editing? Load the existing entry. Adding? Start a blank one.
  let entry;
  // v15.22: "Renewed" on a policy: a new policy filled in from the old one,
  // starting on its renewal date for a year. Saving it marks the old one as
  // renewed (renewedBy, an extra field older versions ignore).
  const renewFrom = renewOf ? await db.getEntry(renewOf) : null;
  if (renewOf && (!renewFrom || renewFrom.type !== 'insurance')) throw new Error('That policy no longer exists.');
  if (id) {
    entry = await db.getEntry(id);
    if (!entry) throw new Error('That entry no longer exists.');
  } else if (renewFrom) {
    const start = (renewFrom.dueDate || '').slice(0, 10) || todayISO();
    entry = { id: null, type: 'insurance', title: renewFrom.title || '', date: start, cost: renewFrom.cost ?? null, supplier: renewFrom.supplier || '', notes: '', dueDate: addYears(start, 1), meterValue: null, meterUnit: '', photos: [],
      insType: renewFrom.insType, ...(renewFrom.insKind ? { insKind: renewFrom.insKind } : {}), policyNumber: renewFrom.policyNumber || '', costFreq: renewFrom.costFreq, covered: renewFrom.covered || '' };
  } else {
    entry = { id: null, type, title: '', date: todayISO(), cost: null, supplier: '', notes: '', dueDate: null, meterValue: null, meterUnit: '', photos: [] };
  }
  // Coming from the scanner? Start from what it read (used once).
  const scan = !id && pendingScan && pendingScan.type === type ? pendingScan : null;
  pendingScan = null;
  if (scan) Object.assign(entry, scan.fields, { photos: scan.photos });
  const section = getSection(entry.type);
  const ins = section.kind === 'insurance';
  const mortF = section.kind === 'mortgage'; // v14.7
  const billF = section.id === 'meter'; // v15.20: bills get a title made for them
  const jobF = section.id === 'job';
  // A working copy of the photo list; only saved when you press Save.
  let photos = [...(entry.photos || [])];

  // A labelled input field. "name" is how we find it again on save.
  const field = (label, input, hint) =>
    el('label', { class: 'field' }, el('span', { class: 'label' }, label), input, hint ? el('span', { class: 'hint' }, hint) : null);
  // v15.3: fields a mortgage monthly payment doesn't need (hidden for it)
  const monKind = mortF && entry.mortgage && entry.mortgage.kind === 'monthly';
  const notMon = (n) => { if (mortF) { n.classList.add('m-not-monthly'); if (monKind) n.hidden = true; } return n; };

  const form = el('form', { class: 'form', id: 'entry-form', novalidate: true });
  form.__entry = entry; // v14.7: mortgageFromForm keeps the fields it doesn't show (deals)

  // v13.5: drop the nulls first — Element.append(null) prints the word "null"
  // (it showed above Title/Date on every non-insurance form). v13.9: addTo() does that.
  addTo(form,
    el('header', { class: 'form-head' },
      el('a', { class: 'back', href: id ? `#/view/${id}` : '#/new', onclick: (ev) => { ev.preventDefault(); history.back(); } }, icon('back', 20), 'Back'),
      el('div', { class: 'form-title' }, sectionBadge(section), el('h1', { class: 'screen-title', id: 'form-screen-title', 'data-verb': id ? 'Edit' : 'New', 'data-single': section.single.toLowerCase() }, renewFrom ? 'Renewed policy' : `${id ? 'Edit' : 'New'} ${mortF && entry.mortgage && entry.mortgage.kind === 'monthly' ? 'monthly payment' : section.single.toLowerCase()}`))
    ),
    renewFrom ? el('p', { class: 'hint renew-hint', id: 'renew-hint' }, `Renewing “${renewFrom.title || 'policy'}”. Check the new price, policy number and dates. The old policy moves to Past policies and stops counting in the yearly total.`) : null,
    scan ? scanHint(scan, (t) => {
      // Keep what's been typed so far, then reopen the form in the other section.
      const fd = new FormData(form);
      const keep = {};
      for (const k of ['title', 'date', 'cost', 'currency', 'supplier', 'notes', 'dueDate', 'room']) if (fd.has(k)) keep[k] = String(fd.get(k));
      const fields = { ...scan.fields, ...keep };
      if (t === 'warranty' && !fields.dueDate && scan.years && fields.date) fields.dueDate = addYears(fields.date, scan.years);
      pendingScan = { ...scan, type: t, fields, photos };
      location.replace(formHash(t));
    }) : null,
    ins
      ? el('div', { class: 'field' }, el('span', { class: 'label', id: 'ins-type-label' }, 'Type of cover'),
          el('div', { class: 'seg seg-full ins-types', role: 'radiogroup', 'aria-labelledby': 'ins-type-label' },
            INSURANCE_TYPES.map((t) => el('label', { class: 'seg-btn radio-seg' },
              el('input', { type: 'radio', name: 'insType', value: t.id, checked: (insKindOf(entry) || 'home') === t.id }), t.label))))
      : null,
    mortF ? mortgageKindField(entry) : null,
    notMon(field(ins || mortF ? 'Name (optional)' : billF ? 'Title' : 'Title *', el('input', { name: 'title', required: !ins && !mortF && !billF, value: entry.title, maxlength: '200', autocomplete: 'off', placeholder: ins ? 'e.g. Car insurance – Aviva' : mortF ? 'e.g. Santander mortgage statement 2025' : billF ? 'e.g. EDF bill Oct 2026' : null }), ins ? 'Left blank, it’s made from the type and insurer.' : mortF ? 'Left blank, it’s made from the lender and year.' : billF ? 'Filled in from the supplier and month. Change it if you like.' : null)),
    mortF ? notMon(field('Lender *', el('input', { name: 'supplier', value: entry.supplier || '', autocomplete: 'off', list: 'supplier-list', placeholder: 'e.g. Santander' }))) : null,
    ins ? field('Insurer *', el('input', { name: 'supplier', value: entry.supplier || '', autocomplete: 'off', list: 'supplier-list', placeholder: 'e.g. Aviva' })) : null,
    ins ? field('Policy number', el('input', { name: 'policyNumber', value: entry.policyNumber || '', autocomplete: 'off' })) : null,
    ins
      ? el('div', { class: 'row' },
          field('Cost £', el('input', { name: 'cost', inputmode: 'decimal', value: entry.cost ?? '', placeholder: '0.00', autocomplete: 'off' })),
          field('Paid', el('select', { name: 'costFreq' },
            el('option', { value: 'annual', selected: entry.costFreq !== 'monthly' }, 'Yearly'),
            el('option', { value: 'monthly', selected: entry.costFreq === 'monthly' }, 'Monthly'))))
      : null,
    notMon(field(ins ? 'Start date *' : 'Date *', el('input', { name: 'date', type: 'date', required: true, value: entry.date || todayISO() }), mortF ? 'Statement: its date (usually 31 December). Set-up: the day the mortgage started.' : null)),
    ins || mortF
      ? null
      : el('div', { class: 'row cost-row' },
          field(
            billF ? 'Amount £ (optional)' : 'Cost (optional)',
            // type="text" + inputmode="decimal" shows the number keypad but still
            // lets us accept things like "£12.50" or "1,200".
            el('input', { name: 'cost', inputmode: billF ? 'decimal' : 'text', value: entry.cost ?? '', placeholder: '0.00', autocomplete: 'off' }),
            billF ? null : 'A refund? Put a minus: -20' // v15.22
          )),
    ins || mortF ? null : field('Supplier / who (optional)', el('input', { name: 'supplier', value: entry.supplier || '', autocomplete: 'off', list: 'supplier-list' })));

  // Suggest suppliers you've used before (a "datalist" gives autocomplete).
  const allEntries = await db.getAllEntries();
  const suppliers = [...new Set(allEntries.map((e) => e.supplier).filter(Boolean))].sort();
  addTo(form, el('datalist', { id: 'supplier-list' }, suppliers.map((s) => el('option', { value: s }))));

  if (section.showMeter) {
    addTo(form,
      el(
        'div',
        { class: 'row' },
        field('Reading', el('input', { name: 'meterValue', inputmode: 'decimal', value: entry.meterValue ?? '', autocomplete: 'off' })),
        field('Unit', el('input', { name: 'meterUnit', value: entry.meterUnit || 'kWh', list: 'unit-list', autocomplete: 'off' }))
      ),
      el('datalist', { id: 'unit-list' }, ['kWh', 'm³', 'litres', 'gallons'].map((u) => el('option', { value: u })))
    );
    // Tariff from the bill. Several unit rates when the price changed part way
    // through ("21.074 to 26 Feb, 20.189 from 27 Feb") or for day/night meters.
    const t = entry.tariff || null;
    addTo(form,
      el('details', { class: 'tariff-fields', open: Boolean(t && (t.rates || []).length) || undefined },
        el('summary', {}, 'Tariff from the bill (optional)'),
        field('Unit rate(s), pence per kWh', el('input', { name: 'unitRates', value: t ? ratesToText(t.rates) : '', autocomplete: 'off', placeholder: 'e.g. 21.074  or  Day 30.1, Night 15.2' }),
          'If the price changed in the period: “24.51 to 13 May, 21.074 from 14 May”.'),
        field('Standing charge, pence per day', el('input', { name: 'standingCharge', value: t ? ratesToText(t.standing) : '', inputmode: 'decimal', autocomplete: 'off', placeholder: 'e.g. 57.972' }))),
      creditFields(creditsOf(entry), Boolean(scan))
    );
  }
  const dueField = section.showDue ? notMon(field(ins ? 'Renewal date' : section.dueLabel, el('input', { name: 'dueDate', type: 'date', value: entry.dueDate || '' }), ins ? `Flagged on the dashboard ${section.soonDays} days before.` : mortF ? 'The end of the current deal. Reminders 6, 3 and 1 month before.' : null)) : null;
  if (dueField && !jobF) addTo(form, dueField, section.id === 'warranty' ? warrantyQuick(form) : null);
  if (mortF) {
    form.__all = allEntries; // v15.3: the normal payment for a monthly payment
    const mf = mortgageFields(entry, allEntries);
    addTo(form, mf);
    const mb = mf.querySelector('#m-monthly-fields');
    form.__monthlyUpdate = mb && mb.__update;
    // a new monthly payment: fill in the lender from the last mortgage entry
    if (!entry.supplier && form.elements.supplier) { const last = allEntries.filter((e) => e.type === 'mortgage' && e.supplier).sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0]; if (last) form.elements.supplier.value = last.supplier; }
  }
  if (ins) addTo(form, field('Who’s covered', el('input', { name: 'covered', value: entry.covered || '', autocomplete: 'off', placeholder: 'e.g. Both of us, or named drivers' })));
  // v13: which room it belongs to (optional; jobs, receipts, warranties).
  const roomable = rooms.ROOM_TYPES.includes(entry.type);
  // v15.20: Currency, Room, Notes (and a job's Next due) behind "More
  // details". £ is the default. Opens by itself when one of them has a value.
  const extras = el('details', { class: 'more-details', id: 'more-details', open: fh.moreDetailsOpen(entry, { dueInside: jobF && !!dueField }) || undefined },
    el('summary', {}, 'More details', el('span', { class: 'small muted more-details-what' }, ` ${[jobF && dueField ? 'next due' : null, ins || mortF ? null : 'currency', roomable ? 'room' : null, mortF ? null : 'paid by', 'notes'].filter(Boolean).join(', ')}`)));
  if (jobF && dueField) addTo(extras, dueField);
  if (!ins && !mortF) {
    addTo(extras, field('Currency', el('select', { name: 'currency', 'aria-label': 'Currency' },
      CURRENCIES.map(([code, sym]) => el('option', { value: code, selected: (entry.currency || 'GBP') === code }, `${sym} ${code}`))), 'Pounds unless you bought it abroad.'));
  }
  if (roomable) {
    const names = rooms.roomList(await rooms.getStored(), allEntries);
    if (entry.room && !names.some((r) => rooms.sameRoom(r, entry.room))) names.push(entry.room);
    addTo(extras, field('Room (optional)', el('select', { name: 'room', id: 'room-select' },
      el('option', { value: '' }, 'No room'),
      names.map((r) => el('option', { value: r, selected: Boolean(entry.room) && rooms.sameRoom(r, entry.room) }, r))),
      'Add or rename rooms under More → Rooms.'));
  }
  // v16.0: who paid (optional, any name you like; earlier names are offered).
  // A new optional field: older versions keep it untouched when they edit.
  if (!mortF) {
    const payers = [...new Set(['Joint', ...allEntries.map((x) => String(x.paidBy || '').trim()).filter(Boolean)])];
    addTo(extras, field('Paid by (optional)', el('input', { name: 'paidBy', id: 'paid-by', value: entry.paidBy || '', maxlength: '40', autocomplete: 'off', list: 'paid-by-list', placeholder: 'e.g. a name, or Joint' }),
      'Who paid, if you want to see a split on Year in review.'), el('datalist', { id: 'paid-by-list' }, payers.map((n) => el('option', { value: n }))));
  }
  addTo(extras, field('Notes', el('textarea', { name: 'notes', rows: '4', placeholder: 'Serial numbers, what was done, anything useful…' }, entry.notes || '')));
  addTo(form, extras);
  // v15.20: a bill typed by hand gets its title from supplier, month and
  // amount (kept up to date until you type your own).
  if (billF) {
    const t = form.elements.title;
    if (!id && !scan && !entry.supplier) { const last = allEntries.filter((e) => e.type === 'meter' && e.supplier).sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0]; if (last) form.elements.supplier.value = last.supplier; }
    let auto = fh.isAutoBillTitle(t.value);
    const make = () => { if (auto) t.value = fh.billTitle({ supplier: form.elements.supplier.value, date: form.elements.date.value, cost: parseMoney(form.elements.cost.value) ?? null }); };
    t.addEventListener('input', () => { auto = !t.value.trim(); });
    for (const n of ['supplier', 'date', 'cost']) form.elements[n].addEventListener('input', make);
    form.elements.date.addEventListener('change', make);
    if (!t.value) make();
  }

  // --- Photos ---
  // Two hidden file pickers. capture="environment" opens the back camera
  // straight away; the other opens the gallery and allows several at once.
  const cameraInput = el('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, id: 'camera-input' });
  const galleryInput = el('input', { type: 'file', accept: 'image/*,application/pdf,.pdf', multiple: true, hidden: true, id: 'gallery-input' });
  const photoGrid = el('div', { class: 'photo-grid', id: 'photo-grid' });
  const busy = el('p', { class: 'hint', hidden: true }, 'Shrinking photo…');

  function drawPhotos() {
    fill(photoGrid,
      ...photos.map((p, i) =>
        el(
          'div',
          { class: 'photo' },
          el('img', { src: photoURL(p.blob), alt: `Photo ${i + 1}` }),
          el('button', { type: 'button', class: 'remove-photo', 'aria-label': 'Remove photo', onclick: () => { photos.splice(i, 1); drawPhotos(); } }, icon('x', 18))
        )
      )
    );
  }

  async function addFiles(fileList) {
    busy.hidden = false;
    for (const file of fileList) {
      try {
        let source = file;
        // A PDF (policy document, bill): keep a picture of each page.
        if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '')) {
          busy.textContent = 'Reading PDF…';
          const scan = await import('./scan.js');
          if (mortF) { // v14.7: every page of a statement ("Page 1 of 5"), up to 8
            for (const c of (await scan.readStatementPages(file)).canvases) photos.push({ id: db.newId(), blob: await compressImage(await canvasToBlob(c)) });
            continue;
          }
          // v15.12: every page (up to 10), not just the first.
          for (const c of (await scan.renderPdfPages(file)).canvases) photos.push({ id: db.newId(), blob: await compressImage(await canvasToBlob(c)) });
          continue;
        }
        busy.textContent = 'Shrinking photo…';
        const blob = await compressImage(source);
        photos.push({ id: db.newId(), blob });
      } catch (err) {
        alert(db.storageError(err).message);
      }
    }
    busy.hidden = true;
    drawPhotos();
  }
  cameraInput.addEventListener('change', () => { addFiles([...cameraInput.files]); cameraInput.value = ''; });
  galleryInput.addEventListener('change', () => { addFiles([...galleryInput.files]); galleryInput.value = ''; });

  addTo(form,
    el('div', { class: 'field' }, el('span', { class: 'label' }, ins ? 'Photos & documents' : mortF ? 'Statement pages' : 'Photos'), photoGrid, busy,
      el(
        'div',
        { class: 'row' },
        el('button', { type: 'button', class: 'btn secondary', onclick: () => cameraInput.click() }, icon('camera', 20), 'Take photo'),
        el('button', { type: 'button', class: 'btn secondary', onclick: () => galleryInput.click() }, icon('image', 20), ins || mortF ? 'Gallery / PDF' : 'Gallery')
      ),
      cameraInput,
      galleryInput
    )
  );
  drawPhotos();

  const errorBox = el('p', { class: 'error', id: 'form-error', hidden: true });
  const warnBox = el('div', { class: 'form-warning', id: 'form-warning', role: 'alert', hidden: true }); // v15.22
  let warnedKey = '';
  addTo(form,
    warnBox,
    errorBox,
    el('div', { class: 'row sticky-actions' },
      el('button', { type: 'button', class: 'btn secondary', onclick: () => history.back() }, 'Cancel'),
      el('button', { type: 'submit', class: 'btn', id: 'save' }, 'Save')
    )
  );

  // --- Saving ---
  form.addEventListener('submit', async (event) => {
    event.preventDefault(); // stop the browser doing an old-style page reload
    if (!busy.hidden) return; // still shrinking a photo — wait

    const v = (name) => (form.elements[name] ? form.elements[name].value.trim() : '');
    const showError = (msg) => { errorBox.textContent = msg; errorBox.hidden = false; errorBox.scrollIntoView({ block: 'center' }); };

    let title = v('title');
    // v14.7: the mortgage figures (mortgageFromForm below)
    let mortgage = null, mDate = null;
    if (mortF) {
      const monthly = (form.querySelector('[name=mKind]:checked') || {}).value === 'monthly';
      if (!monthly && !v('supplier')) return showError('Please enter the lender.');
      const r = mortgageFromForm(form);
      if (r.error) return showError(r.error);
      mortgage = r.mortgage;
      if (mortgage.kind === 'monthly') { mDate = r.date; if (!title || (entry.mortgage && entry.mortgage.kind !== 'monthly')) title = `Mortgage payment ${mort.monthText(mDate)}`; else if (/^Mortgage payment [A-Z][a-z]{2} \d{4}$/.test(title)) title = `Mortgage payment ${mort.monthText(mDate)}`; }
      if (!title) title = mortgage.kind === 'setup' ? `${v('supplier')} mortgage` : `${v('supplier')} mortgage statement ${mortgage.year}`;
    }
    if (ins) {
      if (!v('supplier')) return showError('Please enter the insurer.');
      if (!title) title = `${insuranceTypeLabel(form.elements.insType.value)} insurance – ${v('supplier')}`;
    }
    if (!title && billF) title = fh.billTitle({ supplier: v('supplier'), date: v('date'), cost: parseMoney(v('cost')) ?? null }); // v15.20
    if (!title) return showError('Please give it a title.');
    if (!mDate && !v('date')) return showError(ins ? 'Please choose the start date.' : 'Please choose a date.');

    // v15.22: a refund is a negative cost (receipts, jobs, warranties); a bill can't be below £0.
    const cost = parseMoney(v('cost'), { negative: !billF && !ins && !mortF });
    if (cost === undefined) return showError(billF && /^\s*[-−–]/.test(v('cost')) ? 'A bill can’t be below £0. Put money off the bill under “Credits on the bill”.' : ins || mortF ? 'The cost should be a number, like 12.50' : 'The cost should be a number, like 12.50 (or -12.50 for a refund)');
    let meterValue = null;
    if (section.showMeter && v('meterValue') !== '') {
      meterValue = Number(v('meterValue').replace(/,/g, ''));
      if (!isFinite(meterValue)) return showError('The meter reading should be a number.');
    }
    let tariff = entry.tariff;
    if (section.showMeter && form.elements.unitRates) {
      const yr = Number(v('date').slice(0, 4));
      const rates = ratesFromText(v('unitRates'), { bare: true, defaultYear: yr });
      const stand = ratesFromText(v('standingCharge'), { bare: true, defaultYear: yr });
      if (v('unitRates') && !rates) return showError('The unit rate should be a number of pence, like 21.074');
      if (v('standingCharge') && !stand) return showError('The standing charge should be a number of pence, like 57.972');
      tariff = rates || stand ? { rates: rates ? rates.rates : [], standing: stand ? stand.rates.map(({ label, ...r }) => r) : [] } : undefined;
    }
    // v14.5: credits printed on the bill (Sunday Saver, Weekend Saver, other).
    let credits = null;
    if (section.showMeter && form.querySelector('#credit-rows')) {
      credits = [];
      for (const row of form.querySelectorAll('.credit-row')) {
        const raw = row.querySelector('[name=creditAmount]').value.trim();
        if (!raw) continue;
        const amount = parseMoney(raw.replace(/^[-−]/, ''));
        if (amount === undefined || amount === null || !(amount > 0)) return showError('A credit should be an amount of money, like 12.50');
        const c = { type: row.querySelector('[name=creditType]').value, amount };
        if (row.dataset.date) c.date = row.dataset.date;
        if (row.dataset.note) c.note = row.dataset.note;
        credits.push(c);
      }
    }
    const extra = ins
      ? { ...insStore(form.elements.insType.value), policyNumber: v('policyNumber'), costFreq: form.elements.costFreq.value, covered: v('covered') }
      : mortF ? { mortgage } : {};

    const now = new Date().toISOString();
    const saved = {
      ...entry,
      id: entry.id || db.newId(),
      ...extra,
      title,
      date: mDate || v('date'),
      cost,
      supplier: v('supplier'),
      notes: v('notes'),
      dueDate: section.showDue ? v('dueDate') || null : entry.dueDate || null,
      meterValue: section.showMeter ? meterValue : entry.meterValue ?? null,
      meterUnit: section.showMeter ? v('meterUnit') : entry.meterUnit || '',
      ...(tariff ? { tariff } : {}),
      currency: ins ? undefined : v('currency') || entry.currency,
      photos,
      createdAt: entry.createdAt || now,
      updatedAt: now,
    };
    if (roomable) { if (v('room')) saved.room = rooms.cleanName(v('room')); else delete saved.room; }
    if (ins && !extra.insKind) delete saved.insKind; // v16.0: back to home/car/life/other
    if (form.elements.paidBy) { const pb = v('paidBy').replace(/\s+/g, ' ').trim().slice(0, 40); if (pb) saved.paidBy = pb; else delete saved.paidBy; } // v16.0
    if (section.showMeter && !tariff) delete saved.tariff; // tariff fields cleared
    if (credits) { if (credits.length) saved.credits = credits; else delete saved.credits; } // v14.5
    if (mortF && saved.mortgage.kind === 'monthly') saved.dueDate = null; // v15.3
    if (mortF) { saved.cost = null; if (saved.mortgage.kind === 'statement' || saved.mortgage.kind === 'setup') saved.mortgage.dealEnd = saved.dueDate || null; }
    if (!saved.currency || saved.currency === 'GBP' || ins || mortF) delete saved.currency; // pounds = no field (as before)
    // v15.22: check before saving (once; "Save anyway" saves): a date far
    // ahead (a typo'd year) and the same bill saved twice.
    const warns = [];
    const today = todayISO();
    if (!ins && !mortF && due.farFuture(saved.date, today, 31) && (!id || saved.date !== entry.date)) warns.push(`The date is ${niceDate(saved.date)}, ${dueText('', daysUntil(saved.date)).trim().replace(/^in /, '')} from now. Is the year right?`);
    if (billF) { const dup = allEntries.find((o) => o.id !== saved.id && due.sameBill(saved, o)); if (dup) warns.push(`This looks like a bill you already have: “${fh.shownTitle(dup)}”, ${money(dup.cost)}, paid ${niceDate(dup.date)}.`); }
    const wKey = warns.join('|');
    if (warns.length && wKey !== warnedKey) {
      warnedKey = wKey;
      fill(warnBox, ...warns.map((w) => el('p', {}, w)), el('p', { class: 'small' }, 'Fix it above, or tap Save anyway.'));
      warnBox.hidden = false; errorBox.hidden = true;
      form.querySelector('#save').textContent = 'Save anyway';
      warnBox.scrollIntoView({ block: 'center' });
      return;
    }
    const prevRec = id ? await db.getEntry(id) : null; // v15.2: for Undo
    try { await db.saveEntry(saved); } catch (err) { showError(db.storageError(err).message); return; }
    sync.recordSave(saved.id); // tell sync (does nothing if sync is off)
    if (renewFrom) { // v15.22: the old policy is now the renewed one
      const old = await db.getEntry(renewFrom.id);
      if (old) { await db.saveEntry({ ...old, renewedBy: saved.id, updatedAt: new Date().toISOString() }); sync.recordSave(old.id); }
    }
    if (jobF && !id) { const m = due.remindersForJob(saved, allEntries, today); pendingReminderOffer = m.length ? { jobId: saved.id, reminderId: m[0].id } : null; } // v15.22
    toast(renewFrom ? 'Saved · the old policy is now under Past policies' : 'Saved', prevRec ? async () => { await restoreEntry(prevRec, 'Change undone'); if (location.hash === `#/view/${saved.id}`) render(); else location.hash = `#/view/${saved.id}`; } : null);
    // replace() instead of a normal link, so pressing Back afterwards
    // doesn't take you back into the form.
    location.replace(`#/view/${saved.id}`);
  });

  if (scan) {
    // Tint the fields the scanner filled in, so it's clear what to check.
    const filled = Object.keys(scan.fields);
    if (scan.fields.mortgage) filled.push(...['mYear', 'mBalance', 'mRate', 'mPayment', 'mErc', 'mErcUntil', 'mOverpaid', 'mInterest', 'mOpening', 'mLastOverpay', 'mTermLeft']);
    if (scan.fields.tariff) filled.push(...(scan.fields.tariff.rates.length ? ['unitRates'] : []), ...(scan.fields.tariff.standing.length ? ['standingCharge'] : []));
    for (const name of filled) {
      const input = form.elements[name];
      if (input && !(input instanceof RadioNodeList) && String(input.value ?? '') !== '') input.classList.add('prefilled');
    }
  }
  fill(app, form);
  if (!id && !scan) (billF ? form.elements.date : form.elements.title).focus();
}

// v15.20: warranty quick lengths — 1, 2, 3 or 5 years from the purchase
// date fill in the expiry date (typing a date still works).
function warrantyQuick(form) {
  const box = el('div', { class: 'quick-years', id: 'warranty-quick', role: 'group', 'aria-label': 'Warranty length' });
  const sync = () => {
    const n = fh.warrantyYearsOf(form.elements.date?.value || todayISO(), form.elements.dueDate?.value || '');
    box.querySelectorAll('button').forEach((b) => { const on = Number(b.dataset.years) === n; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
  };
  for (const n of fh.WARRANTY_YEARS) {
    addTo(box, el('button', { type: 'button', class: 'seg-btn quick-year', 'data-years': String(n), id: `warranty-${n}y`, 'aria-pressed': 'false', onclick: () => {
      form.elements.dueDate.value = fh.warrantyEnd(form.elements.date.value || todayISO(), n);
      form.elements.dueDate.classList.remove('prefilled');
      haptic(); sync();
    } }, `${n} yr`));
  }
  addTo(box, el('span', { class: 'small muted quick-years-from' }, 'from the purchase date'));
  queueMicrotask(() => { sync(); form.elements.dueDate?.addEventListener('input', sync); form.elements.dueDate?.addEventListener('change', sync); form.elements.date?.addEventListener('change', sync); });
  return box;
}

// ---------------------------------------------------------------------
// SYNC WITH GOOGLE DRIVE (settings card on the Backup screen)
// ---------------------------------------------------------------------
const SYNC_TEXT = {
  idle: 'Up to date',
  syncing: 'Syncing…',
  offline: 'Offline — will sync when you’re back online',
  signin: 'Sync paused — tap below to carry on',
  error: 'Sync problem',
  nofolder: 'Choose a shared logbook',
};

let syncMsg = null; // { text, bad } shown once under the buttons
const SIZE_WARN = 4 * 1048576; // "getting big" note from 4 MB (Google's simple-upload guide is 5 MB)

async function syncCard(cardHead) {
  const st = sync.getStatus();
  const card = el('section', { class: 'card sync-card', id: 'sync-card', 'data-state': st.state });
  const add = (...parts) => addTo(card, parts); // v13.9: addTo skips the nulls
  const head = cardHead('backup', 'violet', 'Share with Google Drive');
  const rerender = async () => { if (card.isConnected) card.replaceWith(await syncCard(cardHead)); };
  const busyBtn = async (btn, label, fn) => {
    btn.disabled = true;
    const old = btn.innerHTML;
    btn.textContent = label;
    try { await fn(); } catch (err) { syncMsg = { text: err.message || String(err), bad: true }; }
    btn.innerHTML = old;
    btn.disabled = false;
    rerender();
  };
  const help = el('details', { class: 'sync-more' }, el('summary', {}, 'How it works ›'), el('ul', { class: 'sync-help' },
    el('li', {}, 'Entries go in a small “hearthbook-sync.json” file in your “Hearthbook” Drive folder (the folder keeps its old name); photos are stored next to it as separate picture files. You share that folder. No other company or server is involved.'),
    el('li', {}, 'Each phone keeps its own full copy, so the app still works with no signal. Changes are swapped when you open the app, a few seconds after you save, and when you tap Sync now.'),
    el('li', {}, 'If two phones change the same entry before syncing, the most recent save wins.'),
    el('li', {}, 'The app can only open its own files, nothing else in your Drive.')));
  const helpLine = el('p', { class: 'sync-oneline' }, 'Keeps one logbook on more than one phone: yours and anyone you want to share it with.');
  // A message stays for 10 seconds, even if the card redraws meanwhile.
  if (syncMsg && !syncMsg.until) syncMsg.until = Date.now() + 10000;
  if (syncMsg && syncMsg.until < Date.now()) syncMsg = null;
  const msg = syncMsg ? el('p', { class: 'sync-msg' + (syncMsg.bad ? ' bad' : ''), id: 'sync-msg', role: 'status' }, syncMsg.text) : null;

  if (st.state === 'unconfigured') {
    add(head, el('p', { class: 'status sync-off', id: 'sync-off-line' }, 'Off. Everything stays on this phone.'), helpLine, help,
      el('p', { class: 'small muted', id: 'sync-unconfigured' }, 'Not set up in this copy of the app yet: it needs a free Google Cloud “client ID” first (HOW-IT-WORKS.md, section 9).'),
      el('button', { type: 'button', class: 'btn secondary', disabled: true }, 'Connect Google account'));
    return card;
  }
  if (st.state === 'off') {
    add(head, el('p', { class: 'status sync-off', id: 'sync-off-line' }, 'Off. Everything stays on this phone.'), helpLine, help,
      el('button', { type: 'button', class: 'btn', id: 'sync-connect', onclick: (ev) => busyBtn(ev.currentTarget, 'Opening Google…', async () => {
        await sync.connect();
        syncMsg = { text: sync.getStatus().state === 'nofolder' ? 'Signed in. Now start a shared logbook, or join one.' : 'Connected.' };
      }) }, 'Connect Google account'), msg);
    return card;
  }
  const who = st.account ? `${st.account.name ? st.account.name + ' · ' : ''}${st.account.email}` : '—';
  if (st.state === 'nofolder') {
    add(head,
      el('ul', { class: 'sync-facts' }, el('li', {}, el('span', {}, 'Signed in as'), el('span', { id: 'sync-account' }, who))),
      el('p', {}, 'Is this the first phone? Start a shared logbook. It creates a folder called “Hearthbook” in your Drive and copies this phone’s entries into it. Then invite anyone you want to share it with.'),
      el('p', {}, 'If someone has already shared their “Hearthbook” folder with you, tap Join. Google’s file picker opens: tap “hearthbook-sync.json” (ignore any other hearthbook files), then tap Select. You only do this once.'),
      el('div', { class: 'sync-actions' },
        el('button', { type: 'button', class: 'btn', id: 'sync-create', onclick: (ev) => busyBtn(ev.currentTarget, 'Creating…', async () => {
          await sync.createShared();
          syncMsg = { text: 'Shared logbook created. Now share it: type their email address below.' };
        }) }, 'Start a new shared logbook'),
        el('button', { type: 'button', class: 'btn secondary', id: 'sync-join', onclick: (ev) => busyBtn(ev.currentTarget, 'Opening picker…', async () => {
          const r = await sync.joinShared();
          if (r.cancelled) return;
          if (r.missing) syncMsg = { text: `${r.have} of ${r.of} linked. ${r.missing.join(', ')} isn’t linked yet: tap Join again, tap that file, then Select. (If it keeps failing, open “Sync details” below and send a screenshot.)`, bad: true };
          else syncMsg = { text: `${r.of} of ${r.of} linked. Joined: both phones now share one logbook.` };
        }) }, 'Join a logbook shared with me'),
        el('button', { type: 'button', class: 'btn link-btn', id: 'sync-disconnect', onclick: async () => { await sync.disconnect(); rerender(); } }, 'Cancel and sign out')),
      msg,
      await syncDetails());
    return card;
  }

  const stateText = st.state === 'error' ? st.message || SYNC_TEXT.error : SYNC_TEXT[st.state] || st.state;
  // v13.8: plain-words progress while photos move to Drive, and a note when
  // some are left for next time.
  const progressText = (s) => (s.state === 'syncing' && s.progress && s.progress.total ? `Moving photos to Drive: ${s.progress.done} of ${s.progress.total}` : '');
  const leftText = (s) => (s.state !== 'syncing' && s.photosLeft > 0 ? `${s.photosLeft} photo${s.photosLeft === 1 ? '' : 's'} will retry next sync.` : '');
  const progressEl = el('p', { class: 'small sync-progress', id: 'sync-progress', role: 'status', 'aria-live': 'polite', hidden: !progressText(st) }, progressText(st));
  const leftEl = el('p', { class: 'small muted sync-left', id: 'sync-photos-left', hidden: !leftText(st) }, leftText(st));
  const inviteInput = el('input', { type: 'email', id: 'sync-invite-email', placeholder: 'name@example.com', autocomplete: 'off', 'aria-label': 'Email address to share with' });
  add(head,
    el('div', { class: 'sync-status', 'data-state': st.state, id: 'sync-status', role: 'status', 'aria-live': 'polite' },
      el('span', { class: 'dot' }),
      el('div', {}, el('strong', {}, stateText), el('span', { id: 'sync-last' }, `Last synced: ${sync.ago(st.lastSync)}`))),
    progressEl, leftEl,
    el('ul', { class: 'sync-facts' },
      el('li', {}, el('span', {}, 'Signed in as'), el('span', { id: 'sync-account' }, who)),
      el('li', {}, el('span', {}, 'Shared folder'), el('span', { id: 'sync-folder' }, `${st.folderName || 'Hearthbook'}${st.owner ? ' (yours)' : ' (shared with you)'}`)),
      st.fileSize ? el('li', {}, el('span', {}, 'Shared file'), el('span', { id: 'sync-size' }, sizeLabel(st.fileSize))) : null,
      driveTidyText(await db.getMeta('driveTidy')) ? el('li', {}, el('span', {}, 'Drive folders tidied'), el('span', { id: 'sync-tidy' }, driveTidyText(await db.getMeta('driveTidy')))) : null),
    // v13: a gentle heads-up as the one shared file (photos included) grows.
    st.fileSize >= SIZE_WARN ? el('p', { class: 'sync-size-warn small', id: 'sync-size-warn', role: 'note' }, icon('alert', 16),
      `The shared file is ${(st.fileSize / 1048576).toFixed(1)} MB. Newer Hearth versions keep photos as separate Drive files so this stays small — tap Sync now to shrink it. It still syncs fine either way.`) : null,
    // v15.11: one-time OK so this phone can open the other phone's photos.
    (await sync.needsPhotoAccess()) ? el('div', { class: 'sync-photo-access', id: 'sync-photo-access', role: 'note' },
      el('p', {}, icon('image', 18), el('strong', {}, 'Allow photos from the other phone')),
      el('p', { class: 'small' }, 'One tap, once. Google asks if Hearth may see your Drive files. Hearth only looks at the photos in your shared Hearthbook folder and never changes anything else.'),
      el('button', { type: 'button', class: 'btn', id: 'sync-photo-allow', onclick: (ev) => busyBtn(ev.currentTarget, 'Opening Google…', async () => {
        await sync.fetchMissingPhotos();
        syncMsg = { text: (await sync.needsPhotoAccess()) ? 'Google didn’t give photo access. Everything else still syncs. You can try again any time.' : 'Done. Photos from the other phone will now come through.' };
      }) }, 'Allow')) : null,
    // v15.16: shared-folder write grant lives next to Drive sync (not on Manuals).
    el('div', { class: 'sync-folder-access', id: 'sync-folder-access', role: 'note' },
      el('p', {}, icon('backup', 18), el('strong', {}, 'Allow saving to the shared Drive folder')),
      el('p', { class: 'small' }, 'Needed once so manuals and Drive backups can write into your existing Hearthbook folder. Pick that folder — don’t make a new one.'),
      (st.state === 'error' && /Allow saving/i.test(st.message || '')
        ? el('p', { class: 'small sync-folder-needed', id: 'sync-folder-needed', role: 'status' }, 'Sync is waiting on this. Your manuals and entries are still safe on this device.')
        : null),
      el('button', { type: 'button', class: 'btn secondary', id: 'sync-folder-allow', onclick: (ev) => busyBtn(ev.currentTarget, 'Opening Google…', async () => {
        await allowSharedFolder(await sync.getConfig());
        syncMsg = { text: 'Shared folder allowed. Tap Sync now to finish uploading.' };
        try { await sync.syncNow({ interactive: true }); } catch {}
      }) }, 'Allow saving to the shared Drive folder')),
    el('div', { class: 'sync-actions' },
      st.state === 'signin'
        ? el('button', { type: 'button', class: 'btn', id: 'sync-signin', onclick: (ev) => busyBtn(ev.currentTarget, 'Connecting…', () => sync.syncNow({ interactive: true })) }, 'Continue syncing')
        : el('button', { type: 'button', class: 'btn', id: 'sync-now', disabled: st.state === 'syncing', onclick: (ev) => busyBtn(ev.currentTarget, 'Syncing…', async () => {
          const r = await sync.syncNow({ interactive: true });
          if (r && r.busy) syncMsg = { text: 'Already syncing in another Hearth window. Give it a moment.' };
        }) }, icon('backup', 20), 'Sync now'),
      st.state === 'signin' ? el('p', { class: 'small muted', id: 'sync-signin-note' }, 'Google asks for a quick check now and then. Nothing is lost: your entries are safe on this phone and will sync as soon as you tap.') : null,
      msg,
      st.owner
        ? el('div', { class: 'field' }, el('span', { class: 'label' }, 'Invite anyone you want to share it with'),
            el('div', { class: 'sync-invite' }, inviteInput,
              el('button', { type: 'button', class: 'btn secondary', id: 'sync-invite', onclick: (ev) => busyBtn(ev.currentTarget, 'Sharing…', async () => {
                const email = inviteInput.value.trim();
                if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Please type a full email address.');
                await sync.invite(email);
                syncMsg = { text: `Shared with ${email}. Google emails them a link. On their phone, open ${APP_NAME} → More → Connect → Join.` };
              }) }, 'Share')),
            el('span', { class: 'hint' }, 'Use the email address of their Google account (it doesn’t have to be Gmail). They get edit access to this one folder only. You can also share it from the Google Drive app.'))
        : null,
      el('button', { type: 'button', class: 'btn link-btn', id: 'sync-disconnect', onclick: async () => {
        if (!confirm('Stop syncing on this phone?\n\nYour entries stay on this phone, and the shared folder stays in Google Drive. You can connect again later.')) return;
        await sync.disconnect();
        rerender();
      } }, 'Disconnect this phone')),
    el('details', { class: 'sync-more' }, el('summary', {}, 'How sync works'), help),
    await syncDetails());
  // Redraw this card when the sync status changes (while it's on screen).
  let off = null;
  setTimeout(() => {
    off = sync.onStatus((s) => {
      if (!card.isConnected) { if (off) off(); return; }
      if (s.state !== card.dataset.state || s.lastSync !== st.lastSync) { if (off) off(); rerender(); return; }
      const pt = progressText(s), lt = leftText(s);
      if (progressEl.textContent !== pt) progressEl.textContent = pt;
      progressEl.hidden = !pt;
      if (leftEl.textContent !== lt) leftEl.textContent = lt;
      leftEl.hidden = !lt;
    });
  }, 0);
  return card;
}

// "Sync details": what Google's picker returned and which Drive files this
// app can open, so a problem can be diagnosed from a screenshot.
// v15.19: the last Drive tidy (js/drivetidy.js) in plain words, e.g.
// "9 Nov 2026, 08:30 · 41 moved, 2 old files binned".
function driveTidyText(t) {
  if (!t || !t.at || !t.last) return '';
  const when = new Date(t.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const { moved = 0, binned = 0, failed = 0, skipped = 0 } = t.last;
  const bits = [moved ? `${moved} moved` : 'nothing to move', binned ? `${binned} old file${binned === 1 ? '' : 's'} binned` : '', skipped ? `${skipped} left where ${skipped === 1 ? 'it is' : 'they are'}` : '', failed ? `${failed} to retry` : ''].filter(Boolean);
  return `${when} · ${bits.join(', ')}`;
}
async function syncDetails() {
  const box = el('pre', { class: 'sync-diag', id: 'sync-diag' });
  const loadDiag = async () => {
    const [c, d, st] = [await sync.getConfig(), await sync.getDiag(), sync.getStatus()];
    const tidyLine = driveTidyText(await db.getMeta('driveTidy'));
    const short = (id) => (!id ? '—' : String(id).length > 16 ? String(id).slice(0, 10) + '…' + String(id).slice(-4) : String(id));
    const lines = [
      `app version: ${sync.APP_VERSION}`,
      `state: ${st.state}${st.message ? ' — ' + st.message : ''}`,
      st.progress && st.progress.total ? `photos: ${st.progress.done} of ${st.progress.total} moved${st.progress.skipped ? `, ${st.progress.skipped} skipped` : ''}` : '',
      st.photosLeft ? `photos waiting to move: ${st.photosLeft}` : '',
      `account: ${(c.account && c.account.email) || '—'}`,
      `layout: ${c.files && c.files.index ? "v" + (c.layout || 1) : "—"} · file: ${short(c.files && c.files.index)}`,
      `old photo files: ${c.files && c.files.buckets ? c.files.buckets.filter(Boolean).length + ' of 8' : 'none'}`,
      `last synced: ${c.lastSync ? new Date(c.lastSync).toLocaleString('en-GB') : 'never'}`,
      `drive folders tidied: ${tidyLine || 'not yet'}`,
      d.picker ? `picker: ${d.picker.error ? 'error ' + d.picker.error : `${d.picker.action}, ${d.picker.count} file(s)`}` : 'picker: not used yet',
      ...((d.picker && d.picker.docs) || []).map((x) => `  · ${x.name || '(no name)'} ${short(x.id)} ${x.mimeType || ''}${x.resourceKey ? ' +key' : ''}`),
      ...((d.checks || []).map((x) => `  check ${x.name || short(x.id)}: ${x.ok ? 'OK' : 'FAILED ' + x.error}`)),
      d.accessible ? `app can open: ${d.accessible.length ? '' : 'nothing'}` : 'app can open: (tap Refresh)',
      ...((d.accessible || []).map((x) => (x.error ? `  error ${x.error}` : `  · ${x.name} ${short(x.id)} v${x.version || '?'}${x.size ? ' ' + Math.round(x.size / 1024) + ' KB' : ''}`))),
      d.lastError ? `last error: ${d.lastError}` : '',
      d.at ? `details from: ${new Date(d.at).toLocaleString('en-GB')}` : '',
    ].filter(Boolean);
    box.textContent = lines.join('\n');
  };
  await loadDiag();
  // v15.19: stays open when the sync card redraws (e.g. a sync finishing).
  const keepOpen = (d) => { if (openFolds.has(d.id)) d.open = true; d.addEventListener('toggle', () => { if (d.open) openFolds.add(d.id); else openFolds.delete(d.id); }); return d; };
  return keepOpen(el('details', { class: 'sync-more', id: 'sync-details' },
    el('summary', {}, 'Sync details (for troubleshooting)'),
    box,
    el('button', { type: 'button', class: 'btn secondary small', id: 'sync-diag-refresh', onclick: async (ev) => {
      const btn = ev.currentTarget;
      btn.disabled = true;
      try { await sync.refreshDiag(); } catch (err) { box.textContent += `\nrefresh failed: ${err.message}`; }
      await loadDiag();
      btn.disabled = false;
    } }, 'Refresh details')));
}

// The little chip in the top bar: "On this phone", or the sync status.
function wireSyncChip() {
  const chip = document.getElementById('sync-chip');
  const text = document.getElementById('sync-chip-text');
  if (!chip || !text) return;
  sync.onStatus((s) => {
    const on = !['off', 'unconfigured'].includes(s.state);
    // Sync just finished OK: the backup reminder no longer applies.
    if (s.state === 'idle') sync.isHealthy().then((ok) => ok && document.getElementById('backup-reminder')?.remove());
    chip.dataset.state = s.state;
    const svg = chip.querySelector('svg');
    if (svg) svg.replaceWith(icon(on ? 'backup' : 'lock', 14));
    chip.dataset.syncs = String(s.count || 0); // how many syncs finished (handy for tests)
    text.textContent = !on ? 'On this phone'
      : s.state === 'idle' ? `Synced ${sync.ago(s.lastSync)}`
      : s.state === 'syncing' ? (s.progress && s.progress.total ? `Photos ${s.progress.done}/${s.progress.total}` : 'Syncing…')
      : s.state === 'offline' ? 'Offline'
      : s.state === 'signin' ? 'Tap to sync'
      : s.state === 'nofolder' ? 'Finish sync setup'
      : 'Sync problem';
    chip.title = !on ? 'Your data stays on this phone' : 'Kept on this phone and in your own Google Drive: tap to sync now';
    chip.setAttribute('aria-label', on ? `Sync status: ${text.textContent}. Tap to sync now.` : 'Data stays on this phone. Open settings.');
  });
  chip.addEventListener('click', () => {
    const s = sync.getStatus();
    if (['off', 'unconfigured', 'nofolder', 'error'].includes(s.state)) location.hash = '#/export';
    else sync.syncNow({ interactive: true });
  });
  // keep "Synced 3 min ago" fresh
  setInterval(() => { const s = sync.getStatus(); if (s.state === 'idle') text.textContent = `Synced ${sync.ago(s.lastSync)}`; }, 30000);
}

// When the other phone's changes arrive, redraw the screen, but never
// while you're in the middle of filling in a form.
// v15.19: not while Home's tiles are being edited or dragged either (that
// cancelled the drag); the redraw waits until you tap Done. The redraw keeps
// your place (no jump to the top and back).
let syncRedrawPending = false;
const redrawBusy = () => document.querySelector('.tiles-group.editing, .section-tile.dragging, .period-card.dragging');
async function syncRedraw() {
  const y = scrollY;
  holdScroll = true;
  try { await render(); } finally { holdScroll = false; }
  scrollTo(0, y);
}
addEventListener('hearthbook:synced', async () => {
  await applyBuiltinHides();
  if (/^#\/(new|edit|scan)/.test(location.hash)) return;
  if (redrawBusy()) { syncRedrawPending = true; return; }
  syncRedrawPending = false;
  await syncRedraw();
});
addEventListener('hearthbook:tiles-idle', () => {
  if (!syncRedrawPending || redrawBusy() || /^#\/(new|edit|scan)/.test(location.hash)) return;
  syncRedrawPending = false;
  syncRedraw();
});

// "£1,200.50" -> 1200.5 ; "" -> null ; "abc" -> undefined (invalid)
// v15.22: { negative: true } also takes a refund, "-20" / "−£20" -> -20
// (otherwise a minus is still invalid).
function parseMoney(text, { negative = false } = {}) {
  let cleaned = String(text).replace(/[£,\s]/g, '').replace(/^[−–]/, '-').replace(/^£?-£?/, '-');
  if (cleaned === '' || cleaned === '-') return null;
  const n = Number(cleaned);
  if (!isFinite(n) || (n < 0 && !negative)) return undefined;
  return Math.round(n * 100) / 100;
}

// ---------------------------------------------------------------------
// DETAIL: look at one entry
// ---------------------------------------------------------------------
// v15.11: a clear box instead of a blank where a photo should be.
function missingPhotosCard(n, needAccess) {
  const msg = el('p', { class: 'small muted', id: 'photo-missing-msg' });
  const btn = el('button', { type: 'button', class: 'btn', id: 'photo-retry', onclick: async () => {
    btn.disabled = true;
    fill(msg, needAccess ? 'Google will ask once. Tap Allow.' : 'Fetching…');
    try {
      await sync.fetchMissingPhotos();
      render();
    } catch (err) {
      btn.disabled = false;
      fill(msg, (err && err.message) || 'That didn’t work. Try again in a minute.');
    }
  } }, icon('download', 18), needAccess ? 'Allow photos and try again' : 'Try again');
  return el('section', { class: 'photos-card photo-missing', id: 'photo-missing' },
    el('h2', { class: 'card-title' }, n === 1 ? 'Photo not on this phone yet' : `${n} photos not on this phone yet`),
    el('div', { class: 'photo-missing-box' }, icon('image', 28),
      el('p', {}, needAccess
        ? 'Hearth needs your OK to open photos added on the other phone. Tap the button and choose Allow on Google’s screen. You only do this once.'
        : 'Tap Sync now on the phone that added it, then tap Try again here.')),
    btn, msg);
}

// v15.22: the boxes under an entry's title that ask you to deal with something:
// a reminder this job might be, a policy past (or near) its renewal, an
// expired warranty, a warranty with no end date, a date far in the future.
async function detailNudges(e, section, days) {
  const out = [];
  const box = (id, kind, text, ...actions) => el('div', { class: `nudge nudge-${kind}`, id, role: 'note' }, el('p', {}, ...[].concat(text)), actions.length ? el('div', { class: 'nudge-actions' }, ...actions) : null);
  const all = await db.getAllEntries();
  // A job that sounds like a reminder's task ("Boiler service done" ↔ "Boiler service")
  if (pendingReminderOffer && pendingReminderOffer.jobId === e.id) {
    const r = all.find((x) => x.id === pendingReminderOffer.reminderId && rem.isReminder(x) && x.dueDate);
    if (r) out.push(box('reminder-offer', 'info', [`Is this the “${r.title}” reminder? It${daysUntil(r.dueDate) < 0 ? '' : '’s'} ${dueText('due', daysUntil(r.dueDate))}.`],
      el('button', { type: 'button', class: 'btn small', id: 'reminder-offer-done', onclick: async () => { pendingReminderOffer = null; await reminderDone(r); await redrawKeep(); } }, icon('check', 16), 'Mark it done'),
      el('button', { type: 'button', class: 'btn small link-btn', id: 'reminder-offer-no', onclick: async () => { pendingReminderOffer = null; await redrawKeep(); } }, 'No')));
    else pendingReminderOffer = null;
  }
  if (e.type === 'insurance') {
    const st = due.policyStatus(e, all, todayISO());
    if (st === 'renewed') {
      const nxt = due.replacementOf(e, all);
      out.push(box('policy-renewed', 'calm', ['Renewed', nxt ? [': the new policy is ', el('a', { href: `#/view/${nxt.id}`, class: 'link', id: 'policy-renewed-link' }, nxt.title || 'the new policy'), '.'] : '.', ' This one is under Past policies and isn’t in the yearly total.'].flat()));
    } else if (st === 'ended') {
      out.push(box('policy-ended', 'calm', `Ended${typeof e.policyEnded === 'string' ? ' on ' + niceDate(e.policyEnded) : ''}. It’s under Past policies and isn’t in the yearly total.`,
        el('button', { type: 'button', class: 'btn small link-btn', id: 'policy-unend', onclick: async () => { const prev = await db.getEntry(e.id); const s2 = { ...prev, updatedAt: new Date().toISOString() }; delete s2.policyEnded; await db.saveEntry(s2); sync.recordSave(s2.id); toast('Back with your current policies'); await redrawKeep(); } }, 'It didn’t end')));
    } else if (e.dueDate && days !== null && days <= soonDaysFor(e)) {
      // v16.0: a nudge to shop around before it rolls over (with last year's price when known)
      const rc = due.renewalChange(e, all, annualCost);
      const shop = days < 0 ? '' : ` Before it rolls over, check the renewal quote against ${rc ? `last time (${money(rc.now)} a year, was ${money(rc.was)})` : (annualCost(e) > 0 ? `this year’s ${money(annualCost(e))}` : 'what you pay now')} and get a couple of other quotes: staying put is often dearer.`;
      out.push(box('policy-renew', days < 0 ? 'warn' : 'info', days < 0 ? `The renewal date has passed (${niceDate(e.dueDate)}). Did it renew?` : `Renews ${niceDate(e.dueDate)}.${shop} Once it has renewed, add the new year’s policy.`,
        el('a', { class: 'btn small', href: `#/renew/${e.id}`, id: 'policy-renewed-btn' }, icon('check', 16), 'Renewed: add the new policy'),
        el('button', { type: 'button', class: 'btn small secondary', id: 'policy-ended-btn', onclick: async () => {
          const prev = await db.getEntry(e.id);
          const s2 = { ...prev, policyEnded: todayISO(), updatedAt: new Date().toISOString() };
          await db.saveEntry(s2); sync.recordSave(s2.id);
          toast('Moved to Past policies', async () => { await restoreEntry(prev, 'Put back'); await redrawKeep(); });
          await redrawKeep();
        } }, 'It ended')));
    }
  }
  if (e.type === 'warranty' && !e.dueDate) out.push(box('no-expiry-nudge', 'info', 'No expiry date yet. Add it and Hearth reminds you before the cover runs out.', el('a', { class: 'btn small', href: `#/edit/${e.id}`, id: 'add-expiry' }, icon('pencil', 16), 'Add expiry date')));
  if (e.dueDate && days !== null && days < 0 && !rem.isReminder(e) && (e.type === 'warranty' || e.type === 'job')) {
    if (due.dueDismissed(e)) out.push(box('due-dismissed', 'calm', 'Hidden from Coming up.', el('button', { type: 'button', class: 'btn small link-btn', id: 'due-undismiss', onclick: async () => { await bringBackDue(e); await redrawKeep(); } }, 'Show it again')));
    else out.push(box('due-past', 'warn', e.type === 'warranty' ? 'This warranty has run out.' : 'This was due a while ago.',
      el('button', { type: 'button', class: 'btn small', id: 'due-dismiss', onclick: async () => { await dismissDue(e, e.type === 'warranty' ? 'Hidden from Coming up' : 'Done'); await redrawKeep(); } }, icon('check', 16), e.type === 'warranty' ? 'Dismiss' : 'Done')));
  }
  if (!['insurance', 'mortgage'].includes(e.type) && due.farFuture(e.date, todayISO(), 31)) out.push(box('future-date', 'warn', `Dated ${niceDate(e.date)}, in the future. Is the year right?`, el('a', { class: 'btn small secondary', href: `#/edit/${e.id}`, id: 'future-fix' }, icon('pencil', 16), 'Fix the date')));
  return out.length ? el('div', { class: 'nudges', id: 'detail-nudges' }, out) : null;
}

async function renderDetail(id) {
  const e = await db.getEntry(id);
  if (!e) {
    fill(app,
      el('div', { class: 'empty' }, el('div', { class: 'empty-art' }, icon('file', 36)), el('p', {}, 'That entry was not found.')),
      el('a', { class: 'btn', href: '#/list/all' }, 'Back to list')
    );
    return;
  }
  if (rem.isReminder(e)) return renderReminderDetail(e); // v15.1
  const section = getSection(e.type);
  const days = daysUntil(e.dueDate);
  let dueClass = '';
  if (days !== null && days < 0) dueClass = 'expired';
  else if (days !== null && days <= soonDaysFor(e)) dueClass = 'soon';

  const ins = section.kind === 'insurance';
  const isMort = section.kind === 'mortgage' && mort.isMortgage(e); // v14.7
  if (isMort && days !== null && days < 0) dueClass = '';
  // v15.22: a renewed or ended policy, or a dismissed date, isn't flagged red
  const allEntries = await db.getAllEntries();
  const polSt = ins ? due.policyStatus(e, allEntries, todayISO()) : null;
  // v16.0: what the renewal cost against the policy it replaced
  const renewal = ins ? due.renewalChange(e, allEntries, annualCost) : null;
  const pastPolicy = polSt === 'renewed' || polSt === 'ended';
  if (pastPolicy || due.dueDismissed(e)) dueClass = '';
  const premium = e.cost ? (e.costFreq === 'monthly' ? `${money(e.cost)} a month (${money(annualCost(e))} a year)` : `${money(e.cost)} a year`) : null;
  const tariff = e.type === 'meter' ? tariffOf(e) : null;
  // v16.0: a bill's month, kWh used (from the reading before) and cost per kWh
  const billIv = e.type === 'meter' ? usageIntervals(allEntries).find((iv) => iv.to.id === e.id) : null;
  const billMonth = e.type === 'meter' && Number(e.cost) > 0 ? coverMonths(allEntries).get(e.id) : null;
  const billPaid = e.type === 'meter' ? (creditsOf(e).length ? netCost(e) : Number(e.cost)) : 0;
  // v16.2: the same bills-vs-usage-file check as the Electricity page, for this bill
  let fileCheck = null;
  if (billIv && Number(e.cost) > 0) {
    const ue = await db.getEntry('usage-electricity-edf');
    if (ue && ue.usage) {
      const usage = await import('./usage.js');
      fileCheck = billChecks(allEntries, usage.savedMonths(ue)).find((r) => r.id === e.id) || null;
    }
  }
  const rows = ins ? [
    ['Cover', insuranceKindText(e), 'umbrella'],
    ['Insurer', e.supplier, 'home'],
    ['Policy number', e.policyNumber, 'file'],
    ['Cost', premium, 'receipt'],
    ['Renewal price', renewal ? `${money(renewal.now)} a year, was ${money(renewal.was)}${renewal.diff ? ` (${renewal.diff > 0 ? '+' : '−'}${money(Math.abs(renewal.diff))}, ${renewal.diff > 0 ? '+' : '−'}${Math.abs(renewal.pct)}%)` : ' (no change)'}` : null, 'receipt'],
    ['Started', niceDate(e.date), 'calendar'],
    [pastPolicy ? 'Ran to' : 'Renews', e.dueDate ? (pastPolicy ? niceDate(e.dueDate) : `${niceDate(e.dueDate)} (${dueText('renews', days)})`) : null, 'clock'],
    ['Covered', e.covered, 'lock'],
  ].filter(([, value]) => value) : isMort ? [
    ['Lender', e.supplier, 'home'],
    ...mortUI.detailRows(e),
    ['Deal ends', e.dueDate ? `${niceDate(e.dueDate)}${days >= 0 ? ` (${dueText('deal ends', days)})` : ''}` : null, 'clock'],
  ].filter(([, value]) => value) : [
    ['Section', section.single, 'list'],
    ['Date', niceDate(e.date), 'calendar'],
    // v15.22: the amount is big at the top already; this row only for a refund or another currency
    [Number(e.cost) < 0 ? 'Refund' : 'Cost', e.cost && (Number(e.cost) < 0 || (e.currency && e.currency !== 'GBP')) ? money(Math.abs(Number(e.cost)), e.currency) + (e.currency && e.currency !== 'GBP' ? ` (${e.currency})` : '') : null, 'receipt'],
    ['Supplier / who', e.supplier, 'home'],
    ['Covers', billMonth ? monthName(billMonth) : null, 'calendar'],
    ['Reading', e.meterValue !== null && e.meterValue !== undefined ? `${fmtReading(e.meterValue)} ${e.meterUnit || ''}` : null, 'gauge'],
    ['Used', billIv ? `${fmtReading(billIv.used)} ${billIv.unit || 'kWh'} (${shortDay(billIv.from.date)} – ${shortDay(billIv.to.date)})` : null, 'bolt'],
    ['Usage file', fileCheck ? el('span', { id: 'detail-file-check', class: fileCheck.flagged ? 'warn-text' : '' },
      `about ${Math.round(fileCheck.fileKwh).toLocaleString('en-GB')} kWh for the same dates · `,
      fileCheck.flagged ? `doesn’t match, check the readings` : 'matches') : null, 'chart'],
    ['Cost per kWh', billIv && billIv.used > 0 && billPaid > 0 && /kwh/i.test(billIv.unit || 'kWh') ? `${(billPaid / billIv.used * 100).toFixed(1)}p all-in${creditsOf(e).length ? ' (after credits)' : ''}` : null, 'receipt'],
    ['Unit rate', tariff && tariff.rates.length ? ((r) => `${r.v} per kWh${r.from ? ` (new rate from ${shortDay(r.from)})` : ''}`)(rateText(tariff.rates)) : null, 'bolt'],
    ['Standing charge', tariff && tariff.standing.length ? rateText(tariff.standing).v + ' a day' : null, 'clock'],
    // v14.5: credits printed on the bill, and what was paid after them.
    ['Credits', e.type === 'meter' && creditsOf(e).length ? `${creditsOf(e).map((c) => `${c.type === 'other' ? (c.note || 'Other') : creditLabel(c.type)} −${money(c.amount)}${c.date ? ` (${shortDay(c.date)})` : ''}`).join(', ')} · ${money(netCost(e))} after credits` : null, 'receipt'],
    [section.dueWord === 'expires' ? 'Expires' : 'Next due', e.dueDate ? `${niceDate(e.dueDate)} (${dueText(section.dueWord || 'due', days)})` : null, 'clock'],
    ['Paid by', e.paidBy || null, 'user'],
    ['Room', e.room ? el('a', { href: `#/room/${encodeURIComponent(e.room)}`, id: 'detail-room', class: 'link' }, e.room) : null, 'door'],
  ].filter(([, value]) => value);

  const photos = e.photos || [];
  // v15.11: photos the other phone added that haven't reached this phone.
  let missing = 0, needAccess = false;
  try { missing = await sync.missingPhotoCount(e); needAccess = missing > 0 && (await sync.needsPhotoAccess()); } catch {}
  // A warranty for one of the bundled appliances links to its manual(s).
  const appliance = e.type === 'warranty' ? manuals.manualFor(e) : null;
  // v13: and any manual you added yourself and linked to this entry.
  const mine = userManuals.forEntry(await userManuals.list(), e.id);
  const manualBtns = appliance || mine.length
    ? el('section', { class: 'card manual-card', id: 'detail-manuals' },
        el('h2', { class: 'card-title' }, icon('book', 18), appliance ? `${appliance.name} manual${appliance.files.length + mine.length > 1 ? 's' : ''}` : `Manual${mine.length > 1 ? 's' : ''}`),
        appliance && appliance.notes ? el('p', { class: 'small muted' }, appliance.notes) : null,
        el('div', { class: 'stack' },
          (appliance ? appliance.files : []).map((f, i) =>
            el('a', { class: 'btn secondary manual-btn', href: `#/manual/${encodeURIComponent(f.file)}`, id: i ? null : 'manual-btn', 'data-file': f.file }, icon('book', 20), appliance.files.length + mine.length > 1 ? f.label : 'Manual')),
          mine.map((m) => el('a', { class: 'btn secondary manual-btn user-manual-btn', href: `#/manual/u:${encodeURIComponent(m.id)}`, 'data-user-manual': m.id }, icon('book', 20), m.name))))
    : null;
  // v13.9: fill() (utils.js) skips the nulls: no manual, no notes or no
  // photos used to print the word "null" here (replaceChildren does that).
  fill(app,
    el('a', { class: 'back', href: `#/list/${e.type}` }, icon('back', 20), section.label),
    el(
      'header',
      { class: 'detail-hero', 'data-tone': section.tone },
      el('div', { class: 'detail-kicker' }, el('a', { class: 'kicker-link', href: `#/list/${e.type}`, 'aria-label': `All ${section.label.toLowerCase()}` }, sectionBadge(section, 'sm'), el('span', {}, section.single)), e.dueDate && !(isMort && days < 0) ? el('span', { class: 'pill ' + (dueClass || 'calm') }, pastPolicy ? (polSt === 'renewed' ? 'Renewed' : 'Ended') : dueText(section.dueWord || 'due', days) + (due.dueDismissed(e) ? ' · dismissed' : '')) : null),
      el('h1', { id: 'detail-title' }, fh.shownTitle(e)), // v15.22: no "– £x" (the amount is just below)
      e.cost ? el('p', { class: 'detail-amount' + (Number(e.cost) < 0 ? ' refund' : '') }, money(e.cost, e.currency), ins ? el('small', {}, e.costFreq === 'monthly' ? ' a month' : ' a year') : Number(e.cost) < 0 ? el('small', {}, ' refund') : null) : null,
      el('p', { class: 'detail-meta' }, (ins ? [e.supplier, e.policyNumber ? `Policy ${e.policyNumber}` : ''] : [niceDate(e.date), e.supplier]).filter(Boolean).join(' · '))
    ),
    await detailNudges(e, section, days),
    el('dl', { class: 'details' }, rows.map(([k, val, g]) => el('div', { class: 'detail-row' }, el('dt', {}, icon(g, 18), k), el('dd', {}, val)))),
    manualBtns,
    e.notes ? el('section', { class: 'notes-card' }, el('h2', { class: 'card-title' }, 'Notes'), el('p', { class: 'notes' }, e.notes)) : null,
    photos.length
      ? el('section', { class: 'photos-card' },
          el('h2', { class: 'card-title' }, `${ins ? 'Documents' : isMort ? 'Statement pages' : 'Photos'} · ${photos.length}`),
          el(
            'div',
            { class: 'photos-large' + (photos.length > 1 ? ' multi' : '') },
            (() => {
              const urls = photos.map((p) => photoURL(p.blob));
              // v14.7: statement pages open together, to scroll through
              return urls.map((url, i) => el('img', { src: url, alt: `${isMort ? 'Page' : 'Photo'} ${i + 1} of ${e.title}`, onclick: () => (isMort && urls.length > 1 ? showPages(urls, i, e.title) : showFullPhoto(urls, i)) }));
            })()
          ))
      : null,
    missing ? missingPhotosCard(missing, needAccess) : null,
    el(
      'div',
      { class: 'row detail-actions' },
      el('a', { class: 'btn', href: `#/edit/${e.id}`, id: 'edit' }, icon('pencil', 20), 'Edit'),
      el(
        'button',
        {
          class: 'btn danger-soft',
          id: 'delete',
          onclick: async () => {
            // Ask first; v15.2: then a few seconds to undo it.
            if (!confirm(`Delete "${fh.shownTitle(e)}"?`)) return;
            const before = await db.getEntry(e.id); // with its photos
            await db.deleteEntry(e.id);
            sync.recordDelete(e.id); // so the delete reaches the other phone too
            toast('Deleted', async () => { await restoreEntry(before); location.hash = `#/view/${e.id}`; });
            location.replace(`#/list/${e.type}`);
          },
        },
        icon('trash', 20),
        'Delete'
      )
    )
  );
}

// v15.5: photo viewers close on the cross, the dark background, Back or Esc
// (tapping the photo itself no longer closes it, so it can be zoomed).
let openViewer = null;
function viewerHistory(overlay, cleanup) {
  let closed = false;
  const close = (fromBack) => {
    if (closed) return; closed = true;
    overlay.remove(); cleanup && cleanup();
    removeEventListener('popstate', onPop); removeEventListener('hashchange', onHash);
    openViewer = null;
    if (!fromBack && history.state && history.state.hearthViewer) history.back();
  };
  const onPop = () => close(true);
  const onHash = () => close(true);
  history.pushState({ hearthViewer: true }, '');
  addEventListener('popstate', onPop);
  addEventListener('hashchange', onHash);
  openViewer = close;
  return close;
}

// v14.7: several pages (a mortgage statement) full screen, one under the
// other, starting at the one tapped. The cross (or Back) closes it.
function showPages(urls, start, title) {
  const pages = urls.map((u, i) => el('img', { src: u, alt: `Page ${i + 1} of ${urls.length}`, 'data-page': String(i + 1) }));
  const overlay = el('div', { class: 'overlay overlay-pages', role: 'dialog', 'aria-label': `${title}: ${urls.length} pages`, id: 'pages-viewer' },
    el('div', { class: 'pages-scroll' }, pages.map((img, i) => el('figure', {}, img, el('figcaption', {}, `Page ${i + 1} of ${urls.length}`)))));
  const close = viewerHistory(overlay);
  overlay.append(el('button', { class: 'overlay-close', type: 'button', 'aria-label': 'Close', onclick: () => close() }, icon('x', 22)));
  addTo(document.body, overlay);
  requestAnimationFrame(() => pages[start] && pages[start].scrollIntoView({ block: 'start' }));
}

// Tap a photo to see it full screen. v15.5: zoom with pinch, double-tap,
// the mouse wheel or the +/− buttons; drag to move around when zoomed.
// v15.13: an entry with several photos: swipe left/right (or the arrows,
// or the arrow keys) to go through them, with "2 / 3" at the top.
function showFullPhoto(urls, start = 0) {
  if (!Array.isArray(urls)) urls = [urls];
  let at = Math.max(0, Math.min(urls.length - 1, start));
  const many = urls.length > 1;
  const img = el('img', { src: urls[at], alt: many ? `Photo ${at + 1} of ${urls.length}` : 'Photo', class: 'zoom-img', draggable: 'false' });
  const stage = el('div', { class: 'zoom-stage' }, img);
  const overlay = el('div', { class: 'overlay overlay-zoom', role: 'dialog', 'aria-label': 'Photo', id: 'photo-viewer' }, stage);
  let scale = 1, x = 0, y = 0;
  const MAX = 6;
  const apply = () => {
    if (scale <= 1.01) { scale = 1; x = 0; y = 0; }
    const w = img.offsetWidth, h = img.offsetHeight; // limit panning to the photo's edges
    const mx = Math.max(0, (w * scale - innerWidth) / 2), my = Math.max(0, (h * scale - innerHeight) / 2);
    x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y));
    img.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    overlay.classList.toggle('zoomed', scale > 1);
    overlay.dataset.scale = scale.toFixed(2);
  };
  // Zoom keeping the point (cx, cy) on the screen still.
  const zoomTo = (next, cx = innerWidth / 2, cy = innerHeight / 2) => {
    next = Math.max(1, Math.min(MAX, next));
    const ox = cx - innerWidth / 2, oy = cy - innerHeight / 2;
    x = ox - (ox - x) * (next / scale); y = oy - (oy - y) * (next / scale);
    scale = next; apply();
  };
  const pointers = new Map();
  let pinch = null, drag = null, moved = false, lastTap = 0, swipe = null, pinched = false;
  const counter = many ? el('div', { class: 'photo-count', id: 'photo-count', 'aria-live': 'polite' }) : null;
  const goTo = (n) => {
    if (!many || n < 0 || n >= urls.length || n === at) return;
    at = n; scale = 1; x = 0; y = 0;
    img.src = urls[at]; img.alt = `Photo ${at + 1} of ${urls.length}`;
    apply(); showAt();
  };
  const showAt = () => {
    if (!many) return;
    counter.textContent = `${at + 1} / ${urls.length}`;
    prevBtn.hidden = at === 0; nextBtn.hidden = at === urls.length - 1;
    overlay.dataset.at = String(at + 1);
  };
  stage.addEventListener('pointerdown', (ev) => {
    if (ev.target !== img) return;
    try { img.setPointerCapture(ev.pointerId); } catch {}
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    moved = false;
    if (pointers.size === 1) { swipe = { x: ev.clientX, y: ev.clientY }; pinched = false; }
    if (pointers.size === 2) {
      pinched = true;
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: scale };
      drag = null;
    } else drag = { x: ev.clientX, y: ev.clientY, ox: x, oy: y };
  });
  stage.addEventListener('pointermove', (ev) => {
    if (!pointers.has(ev.pointerId)) return;
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      moved = true;
      zoomTo(pinch.s * Math.hypot(a.x - b.x, a.y - b.y) / (pinch.d || 1), (a.x + b.x) / 2, (a.y + b.y) / 2);
    } else if (drag && scale > 1) {
      if (Math.abs(ev.clientX - drag.x) + Math.abs(ev.clientY - drag.y) > 4) moved = true;
      x = drag.ox + ev.clientX - drag.x; y = drag.oy + ev.clientY - drag.y; apply();
    }
  });
  const up = (ev) => {
    // A sideways swipe at normal size: next / previous photo.
    if (many && swipe && !pinched && scale <= 1.01 && pointers.size === 1 && ev.type === 'pointerup') {
      const dx = ev.clientX - swipe.x, dy = ev.clientY - swipe.y;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { moved = true; goTo(at + (dx < 0 ? 1 : -1)); }
    }
    if (pointers.size <= 1) swipe = null;
    pointers.delete(ev.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 1) { const [p] = [...pointers.values()]; drag = { x: p.x, y: p.y, ox: x, oy: y }; }
    if (!pointers.size) drag = null;
  };
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', up);
  // Double-tap / double-click: zoom in to that spot, or back out.
  img.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (moved) return;
    const now = Date.now();
    if (now - lastTap < 350) { lastTap = 0; if (scale > 1) zoomTo(1); else zoomTo(2.5, ev.clientX, ev.clientY); }
    else lastTap = now;
  });
  img.addEventListener('dblclick', (ev) => ev.preventDefault());
  overlay.addEventListener('wheel', (ev) => { ev.preventDefault(); zoomTo(scale * Math.exp(-ev.deltaY * 0.0025), ev.clientX, ev.clientY); }, { passive: false });
  const keys = (ev) => {
    if (ev.key === '+' || ev.key === '=') zoomTo(scale * 1.5);
    else if (ev.key === '-' || ev.key === '_') zoomTo(scale / 1.5);
    else if (ev.key === '0') zoomTo(1);
    else if (ev.key === 'ArrowRight') goTo(at + 1);
    else if (ev.key === 'ArrowLeft') goTo(at - 1);
  };
  addEventListener('keydown', keys);
  const close = viewerHistory(overlay, () => removeEventListener('keydown', keys));
  // The dark background closes it; the photo itself doesn't.
  overlay.addEventListener('click', (ev) => { if (ev.target === overlay || ev.target === stage) close(); });
  const prevBtn = el('button', { type: 'button', class: 'photo-nav prev', id: 'photo-prev', 'aria-label': 'Previous photo', onclick: (ev) => { ev.stopPropagation(); goTo(at - 1); } }, '‹');
  const nextBtn = el('button', { type: 'button', class: 'photo-nav next', id: 'photo-next', 'aria-label': 'Next photo', onclick: (ev) => { ev.stopPropagation(); goTo(at + 1); } }, '›');
  if (many) { overlay.append(counter, prevBtn, nextBtn); showAt(); }
  overlay.append(
    el('div', { class: 'zoom-btns', role: 'group', 'aria-label': 'Zoom' },
      el('button', { type: 'button', class: 'zoom-btn', id: 'zoom-out', 'aria-label': 'Zoom out', onclick: (ev) => { ev.stopPropagation(); zoomTo(scale / 1.5); } }, '−'),
      el('button', { type: 'button', class: 'zoom-btn', id: 'zoom-in', 'aria-label': 'Zoom in', onclick: (ev) => { ev.stopPropagation(); zoomTo(scale * 1.5); } }, '+')),
    el('button', { class: 'overlay-close', type: 'button', 'aria-label': 'Close photo', id: 'photo-close', onclick: (ev) => { ev.stopPropagation(); close(); } }, icon('x', 22)));
  addTo(document.body, overlay);
  img.addEventListener('load', apply);
}

// Esc on a computer: close an open photo, or leave a form / bill screen.
addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape' || ev.defaultPrevented) return;
  if (openViewer) { ev.preventDefault(); openViewer(); return; }
  if (document.querySelector('dialog[open], .sheet.open')) return;
  const page = location.hash.replace(/^#\/?/, '').split('/')[0];
  if (['edit', 'new', 'reminder', 'scan', 'addmanual', 'editmanual', 'findmanual'].includes(page)) {
    ev.preventDefault();
    const back = app.querySelector('a.back, .screen-back, a[data-back]');
    if (back && back.getAttribute('href')) location.hash = back.getAttribute('href'); else history.back();
  }
});

// ---------------------------------------------------------------------
// MANUALS (More → Manuals): every appliance guide, plus your own
// ---------------------------------------------------------------------
// v13: the built-in PDFs (about 38 MB since v16.1's smaller copies; was 59) are no longer all downloaded the
// first time this screen opens. Viewing is temporary; only explicit Save
// keeps a copy. "Save all for offline" downloads the lot (it asks
// first, and remembers your answer).
// v15.16: user manuals show from Drive without keeping every PDF locally.
// Opening fetches for this session; "Save on this device" keeps an offline
// copy. Built-in green (offline) copies can be cleared one-by-one or all.
const OFFLINE_KEY = 'hearthbook.manualsOffline';
const BUILTIN_MB = 38; // v16.1: the 24 PDFs add up to 37.6 MB (tests/test_v16_1.py checks it)
const offlineChosen = () => { try { return localStorage.getItem(OFFLINE_KEY) === 'yes'; } catch { return false; } };
const builtinUrl = (file) => new URL(manuals.DIR + file, location.href).href;
async function manualsSaved() {
  const saved = new Set();
  try {
    if ('caches' in window) {
      const cache = await caches.open(manuals.MANUALS_CACHE);
      for (const f of manuals.ALL_FILES) if (await cache.match(new URL(f, location.href).href)) saved.add(f.slice(manuals.DIR.length));
    }
  } catch {}
  return { done: saved.size, total: manuals.ALL_FILES.length, saved };
}
function warmManuals() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.ready.then((reg) => reg.active && reg.active.postMessage({ type: 'warm-manuals', files: manuals.ALL_FILES })).catch(() => {});
}
async function clearBuiltinOffline(file) {
  if (!('caches' in window)) return;
  try {
    const cache = await caches.open(manuals.MANUALS_CACHE);
    // Match both the stored path shape (manuals/…) and the absolute URL.
    await cache.delete(builtinUrl(file));
    await cache.delete(new URL(manuals.DIR + file, location.href).pathname);
    for (const f of manuals.ALL_FILES) {
      if (f.slice(manuals.DIR.length) !== file) continue;
      await cache.delete(new URL(f, location.href).href);
      await cache.delete(f);
    }
  } catch {}
}
// v15.18: built-in guides removed on either phone disappear here too, and
// any offline copy of them is cleared from this device.
async function applyBuiltinHides() {
  try {
    const ids = userManuals.hiddenIds(await userManuals.builtinHides());
    manuals.applyHidden(ids);
    for (const id of ids) { const a = manuals.builtinById(id); if (a) for (const f of a.files) await clearBuiltinOffline(f.file); }
  } catch {}
}
async function clearAllBuiltinOffline() {
  try { localStorage.removeItem(OFFLINE_KEY); } catch {}
  if (!('caches' in window)) return;
  try { await caches.delete(manuals.MANUALS_CACHE); } catch {}
}

// Room chips you can switch on and off (manuals: one or more rooms).
function roomToggles(all, selected, onChange, id) {
  const box = el('div', { class: 'room-toggles', id, role: 'group', 'aria-label': 'Rooms' });
  const draw = () => fill(box, ...all.map((r) => {
    const on = rooms.hasRoom(selected, r);
    return el('button', { type: 'button', class: 'room-chip' + (on ? ' on' : ''), 'aria-pressed': String(on), 'data-room': r,
      onclick: () => {
        if (on) selected.splice(selected.findIndex((x) => rooms.sameRoom(x, r)), 1); else selected.push(r);
        draw(); onChange && onChange(selected);
      } }, on ? icon('check', 14) : null, r);
  }));
  draw();
  return box;
}
const roomChips = (list) => (list && list.length ? el('p', { class: 'room-tags' }, list.map((r) => el('a', { class: 'room-tag', href: `#/room/${encodeURIComponent(r)}` }, icon('door', 12), r))) : null);

async function renderManuals(focus = '') {
  await applyBuiltinHides();
  if (offlineChosen()) warmManuals();
  const [mine, overrides, entries, stored, localFlags] = [
    await userManuals.list(), await rooms.getManualRooms(), await db.getAllEntries(), await rooms.getStored(),
    Object.fromEntries(await Promise.all((await userManuals.list()).map(async (m) => [m.id, await userManuals.hasFile(m.id)]))),
  ];
  const allRooms = rooms.roomList(stored, entries, [...manuals.APPLIANCES.flatMap((a) => rooms.manualRoomsOf(a, overrides)), ...mine.flatMap((m) => m.rooms || [])]);
  const status = el('p', { class: 'manuals-status small', id: 'manuals-status', role: 'status' }, 'Checking what’s saved on this device…');
  const saveAll = el('button', { type: 'button', class: 'btn secondary small', id: 'manuals-save-all', hidden: true, onclick: () => {
    if (!confirm(`Download all ${manuals.ALL_FILES.length} built-in guides now, so they open without signal?\n\nAbout ${BUILTIN_MB} MB, best on Wi-Fi.`)) return;
    try { localStorage.setItem(OFFLINE_KEY, 'yes'); } catch {}
    warmManuals();
    saveAll.hidden = true;
    clearAll.hidden = false;
    poll();
  } }, icon('download', 16), `Save all for offline (about ${BUILTIN_MB} MB)`);
  const clearAll = el('button', { type: 'button', class: 'btn secondary small', id: 'manuals-clear-offline', hidden: true, onclick: async () => {
    if (!confirm('Clear offline copies of the built-in guides on this device?\n\nThey stay in Hearth and open again with signal. Your own manuals are not affected.')) return;
    await clearAllBuiltinOffline();
    toast('Offline guides cleared');
    render();
  } }, icon('trash', 16), 'Clear offline guides');
  const showStatus = async () => {
    const { done, total, saved } = await manualsSaved();
    const all = done === total && total > 0;
    status.classList.toggle('ok', all);
    fill(status, icon(all ? 'check' : 'download', 16),
      all ? `All ${total} guides are saved on this device and open without signal.`
        : offlineChosen() && navigator.onLine !== false ? `Saving for offline use: ${done} of ${total}…`
        : navigator.onLine === false ? `${done} of ${total} guides saved on this device. The others need signal the first time.`
        : done ? `${done} of ${total} guides saved on this device. Opening others does not save them.`
        : `Built-in guides open with signal. Save ones you need offline, or save all (~${BUILTIN_MB} MB).`);
    saveAll.hidden = all || offlineChosen();
    clearAll.hidden = done === 0;
    document.querySelectorAll('.manual-file-row[data-file]').forEach((row) => {
      const on = saved.has(row.dataset.file);
      const a = row.querySelector('.manual-file');
      if (a) {
        a.classList.toggle('saved', on);
        const w = a.querySelector('.manual-where');
        if (w) w.textContent = on ? ' · on this device' : '';
      }
      const rm = row.querySelector('.manual-remove-offline');
      if (rm) rm.hidden = !on;
      const keep = row.querySelector('.manual-save-offline');
      if (keep) keep.hidden = on;
    });
    return all || !offlineChosen();
  };
  let timer = null;
  const poll = () => { clearInterval(timer); timer = setInterval(async () => { if (!status.isConnected || (await showStatus())) clearInterval(timer); }, 2000); };

  const removed = userManuals.hiddenIds(await userManuals.builtinHides()).map(manuals.builtinById).filter(Boolean);
  const removedBox = removed.length ? el('details', { class: 'card manuals-removed', id: 'manuals-removed' },
    el('summary', {}, `Removed guides (${removed.length})`),
    el('ul', { class: 'plain-list' }, removed.map((a) => el('li', {}, el('span', {}, a.name),
      el('button', { type: 'button', class: 'btn link-btn quiet small', id: `manual-restore-${a.id}`, onclick: async () => {
        await userManuals.setBuiltinHidden(a.id, false); await applyBuiltinHides(); toast('Manual back'); render();
      } }, 'Bring back'))))) : null;
  const groups = [];
  for (const a of manuals.APPLIANCES) { let g = groups.find((x) => x.name === a.group); if (!g) groups.push((g = { name: a.group, items: [] })); g.items.push(a); }
  const builtinCard = (a) => {
    const tags = [...rooms.manualRoomsOf(a, overrides)];
    const tagBox = el('div', { class: 'manual-rooms' }, roomChips(tags));
    const editor = el('div', { class: 'manual-room-edit', hidden: true });
    const roomsBtn = el('button', { type: 'button', class: 'btn link-btn quiet small manual-rooms-btn', 'data-appliance': a.id, onclick: () => {
      if (editor.hidden) {
        fill(editor, roomToggles(allRooms, tags, async (sel) => {
          const next = { ...(await rooms.getManualRooms()), [a.id]: [...sel] };
          await rooms.setManualRooms(next);
          fill(tagBox, roomChips(sel));
        }, `manual-rooms-${a.id}`));
      }
      editor.hidden = !editor.hidden;
    } }, icon('door', 14), 'Rooms');
    return el('article', { class: 'card manual-item' + (a.id === focus ? ' focus' : ''), id: `manual-${a.id}`, 'data-appliance': a.id },
      el('div', { class: 'manual-head' },
        el('span', { class: 'badge badge-md', 'data-tone': 'slate' }, icon('book')),
        el('div', {}, el('h3', { class: 'manual-name' }, a.name), el('p', { class: 'manual-model small muted' }, a.model)),
        roomsBtn),
      tagBox, editor,
      a.about ? el('p', { class: 'manual-about small' }, a.about) : null,
      a.notes ? el('p', { class: 'manual-notes small' }, el('strong', {}, 'Handy notes: '), a.notes) : null,
      el('div', { class: 'manual-files' }, a.files.map((f) => el('div', { class: 'manual-file-row', 'data-file': f.file },
        el('a', { class: 'manual-file', href: `#/manual/${encodeURIComponent(f.file)}`, 'data-file': f.file },
          icon('file', 18), el('span', {}, f.label), el('span', { class: 'small muted' }, `${f.pages} page${f.pages === 1 ? '' : 's'}`, el('span', { class: 'manual-where' }, '')), icon('chevron', 16)),
        el('button', { type: 'button', class: 'btn secondary small manual-save-offline', 'data-file': f.file, onclick: async (ev) => {
          const b = ev.currentTarget; b.disabled = true; b.textContent = 'Saving…';
          try {
            const response = await fetch(builtinUrl(f.file), { cache: 'no-store' });
            if (!response.ok) throw new Error('Connect to save this guide on your device.');
            const cache = await caches.open(manuals.MANUALS_CACHE);
            await cache.put(builtinUrl(f.file), response);
            toast('Saved on this device'); await showStatus();
          } catch (err) { alert(db.storageError(err).message); }
          finally { b.disabled = false; b.textContent = 'Save on this device'; }
        } }, 'Save on this device'),
        el('button', { type: 'button', class: 'btn link-btn quiet small manual-remove-offline', hidden: true, 'data-file': f.file, 'aria-label': `Remove ${f.label} from this device`, onclick: async (ev) => {
          ev.preventDefault();
          if (!confirm(`Remove the offline copy of “${f.label}” from this device?\n\nIt stays in Hearth and opens again with signal.`)) return;
          await clearBuiltinOffline(f.file);
          try { localStorage.removeItem(OFFLINE_KEY); } catch {}
          toast('Removed from this device');
          showStatus();
        } }, 'Remove from this device')))),
      el('button', { type: 'button', class: 'btn link-btn quiet small manual-remove-builtin', id: `manual-remove-${a.id}`, 'data-appliance': a.id, onclick: async () => {
        if (!confirm(`Remove the ${a.name} manual from Hearth?\n\nIt goes from both phones. You can bring it back at the bottom of Manuals.`)) return;
        for (const f of a.files) await clearBuiltinOffline(f.file);
        await userManuals.setBuiltinHidden(a.id, true);
        await applyBuiltinHides();
        toast('Manual removed');
        backToManuals();
      } }, icon('trash', 14), 'Remove manual'));
  };
  const linkedTitles = (m) => (m.entryIds || []).map((id) => entries.find((e) => e.id === id)).filter(Boolean);
  const whereLine = (m, local) => {
    if (m.driveId && local) return 'On Drive · on this device';
    if (m.driveId) return 'On Drive · opens with signal';
    if (local) return 'On this device · waiting for Drive sync';
    return 'Waiting for Drive sync';
  };
  const mineCard = (m) => {
    const local = Boolean(localFlags[m.id]);
    return el('article', { class: 'card manual-item user-manual', id: `user-manual-${m.id}`, 'data-user-manual': m.id, 'data-local': local ? '1' : '0', 'data-drive': m.driveId ? '1' : '0' },
      el('div', { class: 'manual-head' },
        el('span', { class: 'badge badge-md', 'data-tone': 'teal' }, icon('book')),
        el('div', {}, el('h3', { class: 'manual-name' }, m.name),
          el('p', { class: 'manual-model small muted', 'data-where': '1' }, [userManuals.sizeText(m.size), m.pages ? `${m.pages} page${m.pages === 1 ? '' : 's'}` : '', whereLine(m, local)].filter(Boolean).join(' · '))),
        el('a', { class: 'btn link-btn quiet small', href: `#/editmanual/${encodeURIComponent(m.id)}`, 'aria-label': `Edit ${m.name}` }, icon('pencil', 14), 'Edit')),
      roomChips(m.rooms),
      m.notes ? el('p', { class: 'manual-notes small' }, m.notes) : null,
      linkedTitles(m).length ? el('p', { class: 'small muted' }, 'For: ', linkedTitles(m).map((e, i) => [i ? ', ' : '', el('a', { href: `#/view/${e.id}` }, e.title)])) : null,
      el('div', { class: 'manual-files' },
        el('a', { class: 'manual-file' + (local ? ' saved' : ''), href: `#/manual/u:${encodeURIComponent(m.id)}`, 'data-user-manual': m.id },
          icon('file', 18), el('span', {}, 'Open'), el('span', { class: 'small muted' }, local ? 'on this device' : (m.driveId ? 'from Drive' : 'waiting for sync')), icon('chevron', 16)),
        local
          ? el('button', { type: 'button', class: 'btn link-btn quiet small', id: `manual-remove-local-${m.id}`, onclick: async () => {
              if (!m.driveId && !confirm(`Remove “${m.name}” from this device?\n\nIt is not on Drive yet, so you would need the PDF again to open it.`)) return;
              else if (m.driveId && !confirm(`Remove the offline copy of “${m.name}” from this device?\n\nIt stays on Drive and still shows in Manuals.`)) return;
              await userManuals.clearFile(m.id);
              toast('Removed from this device');
              render();
            } }, 'Remove from this device')
          : (m.driveId ? el('button', { type: 'button', class: 'btn link-btn quiet small', id: `manual-save-local-${m.id}`, onclick: async (ev) => {
              const b = ev.currentTarget; b.disabled = true; b.textContent = 'Saving…';
              try { await saveOnThisPhone(m.id); toast('Saved on this device'); render(); }
              catch (err) { alert(db.storageError(err).message); b.disabled = false; b.textContent = 'Save on this device'; }
            } }, 'Save on this device') : null),
      el('button', { type: 'button', class: 'btn link-btn quiet small manual-remove-user', id: `manual-remove-${m.id}`, onclick: async () => {
        if (!confirm(`Remove “${m.name}” from Hearth?\n\nIt goes from both phones${m.driveId ? ', and its PDF goes to the Drive bin (you can get it back from there for 30 days)' : ''}.`)) return;
        await userManuals.remove(m.id);
        toast('Manual removed');
        backToManuals();
      } }, icon('trash', 14), 'Remove manual')));
  };

  // v15.20: each manual has its own page (#/manuals/<id>, #/manuals/u:<id>)
  // with its rooms, notes, files, Save on this device and Remove manual.
  const pageOf = focus.startsWith('u:') ? mine.find((m) => m.id === focus.slice(2)) : manuals.APPLIANCES.find((a) => a.id === focus);
  if (focus && pageOf) {
    const builtin = !focus.startsWith('u:');
    fill(app,
      screenHead(pageOf.name, { back: { href: '#/manuals', label: 'Manuals' }, sub: builtin ? pageOf.model : [userManuals.sizeText(pageOf.size), pageOf.pages ? `${pageOf.pages} page${pageOf.pages === 1 ? '' : 's'}` : '', whereLine(pageOf, Boolean(localFlags[pageOf.id]))].filter(Boolean).join(' · ') }),
      el('div', { class: 'manual-page', id: 'manual-page', 'data-manual': focus }, builtin ? builtinCard(pageOf) : mineCard(pageOf)),
      builtin ? el('div', { class: 'manuals-offline' }, status) : null);
    if (builtin && !(await showStatus())) poll();
    return;
  }

  // v15.20: the list is one line per manual, with a search box on top.
  const searchText = (...bits) => bits.flat().filter(Boolean).join(' ').toLowerCase();
  const manualRow = (href, attrs, tone, name, sub, search) => el('a', { class: 'card manual-item manual-row', href, ...attrs, 'data-search': search },
    el('span', { class: 'badge badge-sm', 'data-tone': tone }, icon('book', 16)),
    el('span', { class: 'manual-row-text' }, el('strong', { class: 'manual-name' }, name), el('span', { class: 'small muted manual-model' }, sub)),
    icon('chevron', 16));
  const builtinRow = (a) => manualRow(`#/manuals/${a.id}`, { id: `manual-${a.id}`, 'data-appliance': a.id }, 'slate', a.name, a.model,
    searchText(a.name, a.model, a.group, a.about, a.notes, rooms.manualRoomsOf(a, overrides), a.files.map((f) => f.label)));
  const mineRow = (m) => manualRow(`#/manuals/u:${encodeURIComponent(m.id)}`, { id: `user-manual-${m.id}`, 'data-user-manual': m.id, 'data-local': localFlags[m.id] ? '1' : '0', 'data-drive': m.driveId ? '1' : '0', class: 'card manual-item manual-row user-manual' },
    'teal', m.name, [userManuals.sizeText(m.size), whereLine(m, Boolean(localFlags[m.id]))].filter(Boolean).join(' · '),
    searchText(m.name, m.notes, m.rooms, linkedTitles(m).map((e) => e.title)));
  const noMatch = el('p', { class: 'small muted', id: 'manuals-no-match', hidden: true }, 'No manuals match. Try ', el('a', { href: '#/findmanual' }, 'Find a manual from a label'), '.');
  const search = el('input', { type: 'search', class: 'search manuals-search', id: 'manuals-search', placeholder: 'Search manuals — e.g. oven, Hive, filter', 'aria-label': 'Search manuals', autocomplete: 'off',
    oninput: () => {
      const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
      let any = false;
      app.querySelectorAll('.manual-row').forEach((r) => { const on = words.every((w) => r.dataset.search.includes(w)); r.hidden = !on; any = any || on; });
      app.querySelectorAll('.manuals-group[data-filterable]').forEach((g) => { g.hidden = words.length > 0 && !g.querySelector('.manual-row:not([hidden])'); });
      noMatch.hidden = !words.length || any;
    } });
  fill(app,
    screenHead('Manuals', { back: { href: '#/export', label: 'More' }, sub: 'Your appliances’ guides, shared through your Drive' }),
    el('label', { class: 'search-wrap manuals-search-wrap' }, icon('search', 20), search),
    noMatch,
    el('section', { class: 'group manuals-group', id: 'your-manuals', 'data-filterable': '1' },
      el('div', { class: 'group-head' }, el('h2', {}, 'Your manuals'), el('a', { class: 'link', href: '#/addmanual', id: 'add-manual' }, icon('plus', 14), 'Add a manual')),
      el('a', { class: 'card more-row', href: '#/findmanual', id: 'find-manual' },
        el('span', { class: 'badge badge-md', 'data-tone': 'teal' }, icon('scan')),
        el('span', { class: 'more-row-text' }, el('strong', {}, 'Find a manual from a label'), el('span', { class: 'small muted' }, 'Photograph the model sticker; Hearth checks what it has, or searches the web')),
        icon('chevron', 18)),
      mine.length ? el('div', { class: 'manual-list manual-rows' }, mine.map(mineRow))
        : el('p', { class: 'small muted', id: 'your-manuals-empty' }, 'Add the PDF for anything else: pick it here, or share it to Hearth from your email or browser.')),
    ...groups.map((g) => el('section', { class: 'group manuals-group', 'data-filterable': '1' },
      el('div', { class: 'group-head' }, el('h2', {}, g.name)),
      el('div', { class: 'manual-list manual-rows' }, g.items.map(builtinRow)))),
    el('div', { class: 'manuals-offline' }, status, saveAll, clearAll),
    el('p', { class: 'small muted', id: 'your-manuals-where' }, 'Manuals you add show on both devices through Drive. Opening uses Drive (or a copy saved on this device). Offline copies are optional. Keep Hearth open until syncing finishes.'),
    removedBox
  );
  // Keep the status line up to date while the downloads run.
  if (!(await showStatus())) poll();
}
function backToManuals() { if (location.hash === '#/manuals') render(); else location.replace('#/manuals'); }

// "Open in another app": hand the PDF to Android (Drive PDF viewer, Adobe…)
// through the share sheet. Where sharing files isn't possible, download it
// instead (Android then offers to open it).
async function openElsewhere(getBlob, fileName, title) {
  let blob;
  try { blob = await getBlob(); } catch { blob = null; }
  if (!blob) { alert('This manual isn’t available on this device yet. Open it once while you have signal.'); return; }
  const file = new File([blob], fileName || 'manual.pdf', { type: 'application/pdf' });
  if (navigator.canShare && navigator.share) {
    try {
      if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title }); return 'shared'; }
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled'; // you closed the share sheet
    }
  }
  const url = URL.createObjectURL(file);
  const a = el('a', { href: url, download: file.name, hidden: true });
  addTo(document.body, a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return 'downloaded';
}

let pdfView = null;
let pdfChromeEl = null;
function clearPdfChrome() { if (pdfChromeEl) { try { pdfChromeEl.remove(); } catch {} pdfChromeEl = null; } try { document.body.classList.remove('pdf-open'); } catch {} }
async function renderManualViewer(file) {
  if (pdfView) { try { pdfView.destroy(); } catch {} pdfView = null; }
  let title, label, notes, back, url = null, data = null, fileName, userId = null, localCopy = false;
  if (file.startsWith('u:')) {
    const id = file.slice(2);
    const rec = await userManuals.get(id);
    if (!rec) {
      fill(app, el('a', { class: 'back', href: '#/manuals' }, icon('back', 20), 'Manuals'), el('div', { class: 'empty' }, el('p', {}, 'That manual isn’t in Hearth. Sync, then try again.')));
      return;
    }
    userId = id;
    data = await userManuals.getFile(id);
    localCopy = Boolean(data);
    if (!data) {
      // Session open from Drive — do not auto-save; “Save on this device” keeps it.
      try { data = await loadManualBlob(id); }
      catch (err) {
        fill(app, el('a', { class: 'back', href: '#/manuals' }, icon('back', 20), 'Manuals'), el('div', { class: 'empty' }, el('p', {}, err?.message || 'That manual’s PDF isn’t available yet. Sync, then try again.')));
        return;
      }
    }
    title = rec.name;
    label = `${userManuals.sizeText(rec.size)} · ${localCopy ? 'on this device' : (rec.driveId ? 'from Drive' : 'on this device')}`;
    notes = rec.notes; back = '#/manuals'; fileName = rec.fileName || `${rec.name}.pdf`;
  } else {
    const found = manuals.findFile(file);
    if (!found) {
      fill(app, el('a', { class: 'back', href: '#/manuals' }, icon('back', 20), 'Manuals'), el('div', { class: 'empty' }, el('p', {}, 'That manual isn’t in Hearth.')));
      return;
    }
    title = found.appliance.name; label = found.file.label; notes = found.appliance.notes ? ['Handy notes: ', found.appliance.notes] : null;
    back = `#/manuals/${found.appliance.id}`; url = manuals.fileUrl(found.file.file); fileName = found.file.file;
  }
  const getBlob = async () => data || (await (async () => { const r = await fetch(url); if (!r.ok) throw new Error('offline'); return r.blob(); })());
  const pages = el('div', { class: 'pdf-pages', id: 'pdf-pages' });
  const status = el('p', { class: 'pdf-status', id: 'pdf-status', role: 'status' }, 'Opening…');
  const counter = el('span', { class: 'pdf-counter', id: 'pdf-counter' }, '');
  let zoom = 1;
  const doZoom = (next) => { if (pdfView) zoom = pdfView.zoom(next); };
  const openBtn = el('button', { type: 'button', class: 'btn secondary small-btn', id: 'pdf-open-elsewhere', onclick: async (ev) => {
    const b = ev.currentTarget; b.disabled = true;
    try { await openElsewhere(getBlob, fileName, title); } finally { b.disabled = false; }
  } }, icon('share', 16), 'Open in another app');
  const saveLink = data
    ? el('a', { class: 'btn link-btn quiet', href: photoURL(data), download: fileName, id: 'pdf-download' }, icon('download', 16), 'Save a copy')
    : el('a', { class: 'btn link-btn quiet', href: url, download: fileName, id: 'pdf-download' }, icon('download', 16), 'Save a copy');
  const keepLocal = (userId && !localCopy)
    ? el('button', { type: 'button', class: 'btn secondary small-btn', id: 'pdf-save-local', onclick: async (ev) => {
        const b = ev.currentTarget; b.disabled = true; b.textContent = 'Saving…';
        try { await saveOnThisPhone(userId); toast('Saved on this device'); render(); }
        catch (err) { alert(db.storageError(err).message); b.disabled = false; b.textContent = 'Save on this device'; }
      } }, icon('download', 16), 'Save on this device')
    : null;
  const dropLocal = (userId && localCopy)
    ? el('button', { type: 'button', class: 'btn link-btn quiet', id: 'pdf-remove-local', onclick: async () => {
        if (!confirm('Remove the offline copy from this device?\n\nIt stays on Drive and still shows in Manuals.')) return;
        await userManuals.clearFile(userId);
        toast('Removed from this device');
        render();
      } }, 'Remove from this device')
    : null;
  // Same sticky close + zoom controls as the bill photo viewer (showFullPhoto).
  // Portaled to body so they stay on the viewport while pages scroll.
  clearPdfChrome();
  const goBack = () => { if (history.length > 1) history.back(); else location.hash = back; };
  pdfChromeEl = el('div', { class: 'pdf-chrome', id: 'pdf-chrome', 'aria-label': 'Manual viewer controls' },
    el('div', { class: 'photo-count pdf-title-pill', id: 'pdf-title-pill' }, title),
    el('div', { class: 'zoom-btns', role: 'group', 'aria-label': 'Zoom' },
      el('button', { type: 'button', class: 'zoom-btn', id: 'pdf-zoom-out', 'aria-label': 'Zoom out', onclick: (ev) => { ev.stopPropagation(); doZoom(zoom - 0.5); } }, '−'),
      el('button', { type: 'button', class: 'zoom-btn', id: 'pdf-zoom-in', 'aria-label': 'Zoom in', onclick: (ev) => { ev.stopPropagation(); doZoom(zoom + 0.5); } }, '+')),
    el('button', { class: 'overlay-close', type: 'button', 'aria-label': 'Close manual', id: 'pdf-close', onclick: (ev) => { ev.stopPropagation(); goBack(); } }, icon('x', 22)));
  document.body.appendChild(pdfChromeEl);
  document.body.classList.add('pdf-open');
  fill(app,
    el('div', { class: 'pdf-screen', id: 'manual-viewer', 'data-file': file },
      notes ? el('p', { class: 'pdf-notes small' }, Array.isArray(notes) ? [el('strong', {}, notes[0]), notes[1]] : notes) : null,
      el('div', { class: 'pdf-actions' }, openBtn, saveLink, keepLocal, dropLocal),
      status, pages,
      el('div', { class: 'pdf-foot' }, counter, el('span', { class: 'small muted' }, 'Pinch to zoom: pages sharpen when you stop. Close and zoom stay on screen.')))
  );
  try {
    const { showPdf } = await import('./pdfview.js');
    pdfView = await showPdf(url, pages, {
      data,
      onStatus: (t) => { status.textContent = t; status.hidden = !t; },
      onPage: (n, total) => { counter.textContent = `${total} page${total === 1 ? '' : 's'}`; },
    });
    counter.textContent = `${pdfView.pages} page${pdfView.pages === 1 ? '' : 's'}`;
  } catch (err) {
    console.warn('manual failed', err);
    status.hidden = false;
    status.classList.add('warn');
    status.textContent = navigator.onLine === false || String(err.message) === 'offline'
      ? 'This manual isn’t saved on this device. Connect to view it, or use “Save on this device” in Manuals for offline use.'
      : 'This manual couldn’t be shown here. Try “Open in another app”.';
  }
}

// ---------------------------------------------------------------------
// ADD / EDIT one of your own manuals (v13)
// ---------------------------------------------------------------------
// ---------------------------------------------------------------------
// v14: FIND A MANUAL FROM A LABEL (Manuals → Find a manual from a label)
// Photo of the rating label → the scanner reads it on the phone → brand +
// model (manuallookup.js) → already in Hearthbook? open it : search the web
// for "<brand> <model> manual pdf" in a new tab, then "Add it to Hearthbook"
// opens the usual Add a manual form, filled in, for you to pick the PDF and
// Save. Free (no paid search service); nothing saved without your Save.
// ---------------------------------------------------------------------
async function renderManualLookup() {
  const lookup = await import('./manuallookup.js'); // v16.1: loaded when needed
  const mine = await userManuals.list();
  const photoInput = el('input', { type: 'file', accept: 'image/*', hidden: true, id: 'lookup-photo-input' });
  const status = el('p', { class: 'small muted', id: 'lookup-status', role: 'status' }, 'Works offline: the label is read on this phone.');
  const brandInput = el('input', { id: 'lookup-brand', autocomplete: 'off', placeholder: 'e.g. Bosch', maxlength: '40' });
  const modelInput = el('input', { id: 'lookup-model', autocomplete: 'off', placeholder: 'e.g. WAN28281GB', maxlength: '40', autocapitalize: 'characters' });
  const chips = el('div', { class: 'lookup-chips', id: 'lookup-chips' });
  const result = el('div', { class: 'lookup-result', id: 'lookup-result', 'aria-live': 'polite' });
  const show = () => {
    const brand = brandInput.value.trim(), model = modelInput.value.trim();
    if (!brand && !model) { fill(result); return; }
    const found = lookup.findExisting(brand, model, manuals.APPLIANCES, mine);
    if (found) {
      const a = found.appliance, m = found.manual;
      const href = a ? (a.files.length === 1 ? `#/manual/${encodeURIComponent(a.files[0].file)}` : `#/manuals/${a.id}`) : `#/manual/u:${encodeURIComponent(m.id)}`;
      fill(result, el('div', { class: 'card lookup-found', id: 'lookup-found', 'data-kind': found.kind },
        el('p', { class: 'lookup-head' }, icon('check', 18), el('strong', {}, 'Hearth already has this manual')),
        el('p', {}, a ? `${a.name} · ${a.model}` : m.name),
        el('a', { class: 'btn', href, id: 'lookup-open' }, icon('book', 20), 'Open the manual')));
      return;
    }
    const q = [brand, model, 'manual pdf'].filter(Boolean).join(' ');
    fill(result, el('div', { class: 'card lookup-none', id: 'lookup-none' },
      el('p', { class: 'lookup-head' }, icon('search', 18), el('strong', {}, 'Not in Hearth yet')),
      model ? null : el('p', { class: 'small warn-text' }, 'Tip: add the model number for a better match.'),
      el('a', { class: 'btn', href: lookup.searchUrl(brand, model), target: '_blank', rel: 'noopener noreferrer', id: 'lookup-web' }, icon('search', 20), `Search the web for “${q}”`),
      el('ol', { class: 'lookup-steps small' },
        el('li', {}, 'Pick the maker’s PDF (their own website is best) and download it.'),
        el('li', {}, 'Come back here and tap “Add it to Hearth”.'),
        el('li', {}, 'Choose the PDF, check the name, and tap Save. Nothing is saved before that.')),
      el('button', { type: 'button', class: 'btn secondary', id: 'lookup-add', onclick: () => { pendingLookup = { brand, model }; location.hash = '#/addmanual/lookup'; } }, icon('plus', 20), 'Add it to Hearth')));
  };
  const drawChips = (list) => fill(chips, list.length > 1 ? [el('span', { class: 'small muted' }, 'Other codes on the label: '),
    ...list.slice(1).map((c) => el('button', { type: 'button', class: 'year-chip', 'data-code': c, onclick: () => { modelInput.value = c; show(); } }, c))] : []);
  const pick = el('button', { type: 'button', class: 'btn btn-lg', id: 'lookup-photo', onclick: () => photoInput.click() }, icon('scan', 20), 'Photograph the label');
  photoInput.addEventListener('change', async () => {
    const f = photoInput.files[0]; photoInput.value = '';
    if (!f) return;
    pick.disabled = true;
    status.textContent = 'Reading the label…';
    try {
      const scan = await import('./scan.js');
      const { text } = await scan.readFile(f, (p, msg) => { status.textContent = `${msg || 'Reading the label…'} ${Math.round(p * 100)}%`; });
      const r = lookup.readLabel(text);
      if (r.brand) brandInput.value = r.brand;
      modelInput.value = r.model || '';
      drawChips(r.candidates);
      status.textContent = r.model || r.brand ? 'Check the brand and model below (you can correct them).' : 'Couldn’t read a model number. Try a closer, sharper photo, or type it in.';
      show();
    } catch (err) {
      status.textContent = 'Couldn’t read that photo. Try again, or type the brand and model.';
    } finally { pick.disabled = false; }
  });
  let t = null;
  for (const inp of [brandInput, modelInput]) inp.addEventListener('input', () => { clearTimeout(t); t = setTimeout(show, 250); });
  fill(app,
    screenHead('Find a manual', { back: { href: '#/manuals', label: 'Manuals' }, sub: 'From the label with the model number on it' }),
    el('section', { class: 'card lookup-card', id: 'lookup-card' },
      el('p', {}, 'Take a photo of the appliance’s rating label (the sticker with the model number, often inside the door or on the back).'),
      pick, photoInput, status,
      el('div', { class: 'lookup-fields' },
        el('label', { class: 'field' }, el('span', { class: 'label' }, 'Brand'), brandInput),
        el('label', { class: 'field' }, el('span', { class: 'label' }, 'Model'), modelInput)),
      chips),
    result);
}

async function renderManualForm(id, arg) {
  const lookup = await import('./manuallookup.js'); // v16.1: loaded when needed
  const editing = id ? await userManuals.get(id) : null;
  if (id && !editing) {
    fill(app, el('a', { class: 'back', href: '#/manuals' }, icon('back', 20), 'Manuals'), el('div', { class: 'empty' }, el('p', {}, 'That manual isn’t in Hearth. Sync, then try again.')));
    return;
  }
  const editingLocal = editing ? await userManuals.hasFile(editing.id) : false;
  let file = !id && arg === 'shared' ? pendingManualFile : null;
  pendingManualFile = null;
  const fromLookup = !id && arg === 'lookup' ? pendingLookup : null; // v14
  pendingLookup = null;
  const allEntries = await db.getAllEntries();
  const taggable = allEntries.filter((e) => rooms.ROOM_TYPES.includes(e.type)).sort(newestFirst);
  const mine = await userManuals.list();
  const allRooms = rooms.roomList(await rooms.getStored(), allEntries, mine.flatMap((m) => m.rooms || []));
  const selRooms = [...((editing && editing.rooms) || [])];
  const selEntries = new Set((editing && editing.entryIds) || []);
  const nameInput = el('input', { name: 'name', id: 'manual-name', value: editing ? editing.name : fromLookup ? lookup.suggestedName(fromLookup.brand, fromLookup.model) : file ? userManuals.nameFromFile(file.name) : '', maxlength: '80', autocomplete: 'off', placeholder: 'e.g. Bosch washing machine' });
  const notesInput = el('textarea', { name: 'notes', id: 'manual-notes', rows: '3', placeholder: 'Model number, where it lives, handy tips…' }, editing ? editing.notes || '' : fromLookup && fromLookup.model ? `Model ${fromLookup.model}` : '');
  const fileInput = el('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: true, id: 'manual-file-input' });
  const fileBox = el('div', { class: 'manual-file-box', id: 'manual-file-box' });
  const drawFile = () => fill(fileBox,
    file ? el('p', {}, icon('file', 18), el('strong', {}, file.name || 'PDF'), ` · ${userManuals.sizeText(file.size)}`) : el('p', { class: 'muted' }, 'No PDF chosen yet.'),
    el('button', { type: 'button', class: 'btn secondary', id: 'manual-pick', onclick: () => fileInput.click() }, icon('file', 20), file ? 'Choose a different PDF' : 'Choose PDF'));
  fileInput.addEventListener('change', () => {
    const f = fileInput.files[0]; fileInput.value = '';
    if (!f) return;
    file = f;
    if (!nameInput.value.trim()) nameInput.value = userManuals.nameFromFile(f.name);
    drawFile();
  });
  if (!editing) drawFile();
  // Link to entries: a short searchable list of jobs, receipts and warranties.
  const filter = el('input', { type: 'search', class: 'search', id: 'manual-link-filter', placeholder: 'Find an entry…', 'aria-label': 'Find an entry to link' });
  const linkList = el('div', { class: 'tag-list', id: 'manual-link-list' });
  const drawLinks = () => {
    const q = filter.value.trim().toLowerCase();
    const shown = taggable.filter((e) => selEntries.has(e.id) || !q || [e.title, e.supplier, e.notes].join(' ').toLowerCase().includes(q)).slice(0, q ? 60 : 30);
    fill(linkList, ...(shown.length ? shown.map((e) => el('label', { class: 'tag-row' },
      el('input', { type: 'checkbox', checked: selEntries.has(e.id), 'data-id': e.id, onchange: (ev) => { if (ev.target.checked) selEntries.add(e.id); else selEntries.delete(e.id); } }),
      el('span', { class: 'tag-text' }, el('strong', {}, e.title), el('span', { class: 'small muted' }, [getSection(e.type).single, niceDate(e.date)].filter(Boolean).join(' · ')))))
      : [el('p', { class: 'small muted' }, 'No matching entries.')]));
  };
  filter.addEventListener('input', drawLinks);
  drawLinks();
  const errorBox = el('p', { class: 'error', id: 'manual-error', hidden: true });
  const saveBtn = el('button', { type: 'submit', class: 'btn', id: 'manual-save' }, 'Save manual');
  const form = el('form', { class: 'form', id: 'manual-form', novalidate: true },
    el('header', { class: 'form-head' },
      el('a', { class: 'back', href: '#/manuals', onclick: (ev) => { ev.preventDefault(); history.length > 1 ? history.back() : location.replace('#/manuals'); } }, icon('back', 20), 'Manuals'),
      el('div', { class: 'form-title' }, el('span', { class: 'badge badge-md', 'data-tone': 'teal' }, icon('book')), el('h1', { class: 'screen-title' }, editing ? 'Edit manual' : 'Add a manual'))),
    editing
      ? el('p', { class: 'small muted' }, `${userManuals.sizeText(editing.size)}${editing.pages ? ` · ${editing.pages} pages` : ''} · ${editingLocal ? 'on this device' : (editing.driveId ? 'on Drive' : 'waiting for Drive sync')}`)
      : el('div', { class: 'field' }, el('span', { class: 'label' }, 'PDF'), fileBox, fileInput,
          fromLookup ? el('span', { class: 'hint', id: 'manual-from-lookup' }, 'Choose the PDF you just downloaded (usually in Downloads), check the name, then tap Save manual. Nothing is saved until then.') : null),
    el('label', { class: 'field' }, el('span', { class: 'label' }, 'Name *'), nameInput),
    el('label', { class: 'field' }, el('span', { class: 'label' }, 'Notes (optional)'), notesInput, el('span', { class: 'hint' }, 'Ask Hearth finds manuals by their name and notes.')),
    el('div', { class: 'field' }, el('span', { class: 'label' }, 'Rooms (optional)'), roomToggles(allRooms, selRooms, null, 'manual-room-toggles')),
    taggable.length ? el('div', { class: 'field' }, el('span', { class: 'label' }, 'For which entries? (optional)'), filter, linkList,
      el('span', { class: 'hint' }, 'A linked entry shows a Manual button.')) : null,
    el('p', { class: 'small muted', id: 'manual-where-note' }, 'Saved on this device first. Included in backups. With Drive sync on, the PDF and details are shared — offline copies on each device are optional.'),
    (await sync.getConfig()).enabled ? el('p', { class: 'small muted', id: 'manual-folder-note' }, 'If sync asks to allow the shared Hearthbook folder, that’s under More → Backup & Drive, next to Drive sync. Your PDF stays saved here either way.') : null,
    errorBox,
    el('div', { class: 'row sticky-actions' },
      el('button', { type: 'button', class: 'btn secondary', onclick: () => (history.length > 1 ? history.back() : location.replace('#/manuals')) }, 'Cancel'),
      saveBtn),
    editing ? el('button', { type: 'button', class: 'btn danger-soft', id: 'manual-delete', onclick: async () => {
      if (!confirm(`Delete the manual "${editing.name}" from both phones after syncing? The PDF stays in Drive for recovery. Entries linked to it are not affected.`)) return;
      await userManuals.remove(editing.id);
      toast('Manual deleted');
      location.replace('#/manuals');
    } }, icon('trash', 20), 'Delete manual') : null);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const show = (m) => { errorBox.textContent = m; errorBox.hidden = false; errorBox.scrollIntoView({ block: 'center' }); };
    const name = nameInput.value.trim();
    const fields = { name, notes: notesInput.value.trim(), rooms: [...selRooms], entryIds: [...selEntries] };
    saveBtn.disabled = true;
    try {
      if (editing) {
        if (!name) return show('Please give it a name.');
        await userManuals.update(editing.id, fields);
      } else {
        if (!file) return show('Please choose a PDF first.');
        if (!(await userManuals.looksLikePdf(file))) return show('That file isn’t a PDF.');
        if (!fields.name) fields.name = userManuals.nameFromFile(file.name);
        saveBtn.textContent = 'Saving…';
        let pages = null;
        try { pages = await (await import('./scan.js')).pdfPageCount(file); } catch {}
        await userManuals.add(file, { ...fields, pages });
      }
      toast('Manual saved');
      location.replace('#/manuals');
    } catch (err) {
      show(db.storageError(err).message || String(err));
    } finally { saveBtn.disabled = false; saveBtn.textContent = 'Save manual'; }
  });
  fill(app, form);
}

// ---------------------------------------------------------------------
// ROOMS (More → Rooms, v13)
// ---------------------------------------------------------------------
async function roomData() {
  const [entries, stored, overrides, mine] = [await db.getAllEntries(), await rooms.getStored(), await rooms.getManualRooms(), await userManuals.list()];
  const list = rooms.roomList(stored, entries, [...manuals.APPLIANCES.flatMap((a) => rooms.manualRoomsOf(a, overrides)), ...mine.flatMap((m) => m.rooms || [])]);
  return { entries, stored, overrides, mine, list };
}
// Save tagged / untagged entries and tell sync (one change per entry).
async function saveTagged(changed) {
  if (!changed.length) return;
  await db.saveManyEntries(changed);
  for (const e of changed) await sync.recordSave(e.id);
}

async function renderRooms() {
  const { entries, overrides, mine, list } = await roomData();
  const count = (r) => {
    const n = rooms.inRoom(entries, r).length;
    const m = manuals.APPLIANCES.filter((a) => rooms.hasRoom(rooms.manualRoomsOf(a, overrides), r)).length + mine.filter((x) => rooms.hasRoom(x.rooms, r)).length;
    return [n ? `${n} entr${n === 1 ? 'y' : 'ies'}` : '', m ? `${m} manual${m === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ') || 'Nothing tagged yet';
  };
  const input = el('input', { id: 'room-new', placeholder: 'e.g. Loft, Utility room', maxlength: '40', autocomplete: 'off', 'aria-label': 'New room name' });
  const addRoom = async () => {
    const name = rooms.cleanName(input.value);
    if (!name) return input.focus();
    if (list.some((r) => rooms.sameRoom(r, name))) { toast(`${name} is already there`); return; }
    await rooms.setStored([...list, name]);
    renderRooms();
  };
  input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); addRoom(); } });
  fill(app,
    screenHead('Rooms', { back: { href: '#/export', label: 'More' }, sub: 'Tag manuals, warranties, receipts and jobs to a room' }),
    el('div', { class: 'room-list', id: 'room-list' }, list.map((r) => el('a', { class: 'card more-row room-row', href: `#/room/${encodeURIComponent(r)}`, 'data-room': r },
      el('span', { class: 'badge badge-md', 'data-tone': 'amber' }, icon('door')),
      el('span', { class: 'more-row-text' }, el('strong', {}, r), el('span', { class: 'small muted' }, count(r))),
      icon('chevron', 18)))),
    el('section', { class: 'card' },
      el('div', { class: 'field' }, el('span', { class: 'label' }, 'Add a room'),
        el('div', { class: 'sync-invite' }, input, el('button', { type: 'button', class: 'btn secondary', id: 'room-add', onclick: addRoom }, icon('plus', 18), 'Add')))),
    el('p', { class: 'small muted footnote' }, 'Room names and manual tags are included in Drive sync and backups. Deleting a room only removes the tag: nothing is deleted.')
  );
}

async function renderRoom(name) {
  const { entries, overrides, mine, list } = await roomData();
  const room = list.find((r) => rooms.sameRoom(r, name)) || rooms.cleanName(name);
  const tagged = rooms.inRoom(entries, room).sort(newestFirst);
  const builtIn = manuals.APPLIANCES.filter((a) => rooms.hasRoom(rooms.manualRoomsOf(a, overrides), room));
  const own = mine.filter((m) => rooms.hasRoom(m.rooms, room));
  const rename = async () => {
    const next = rooms.cleanName(prompt(`New name for “${room}”:`, room) || '');
    if (!next || next === room) return;
    if (list.some((r) => rooms.sameRoom(r, next) && !rooms.sameRoom(r, room))) { alert(`There’s already a room called ${next}.`); return; }
    await rooms.setStored(list.map((r) => (rooms.sameRoom(r, room) ? next : r)));
    await saveTagged(rooms.renameOnEntries(entries, room, next));
    await rooms.setManualRooms(rooms.renameInMap(Object.fromEntries(manuals.APPLIANCES.map((a) => [a.id, rooms.manualRoomsOf(a, overrides)])), room, next));
    await userManuals.updateMany(own.map((m) => ({ ...m, rooms: (m.rooms || []).map((r) => (rooms.sameRoom(r, room) ? next : r)) })));
    toast(`Renamed to ${next}`);
    location.replace(`#/room/${encodeURIComponent(next)}`);
  };
  const remove = async () => {
    const what = [tagged.length ? `${tagged.length} entr${tagged.length === 1 ? 'y' : 'ies'}` : '', builtIn.length + own.length ? `${builtIn.length + own.length} manual${builtIn.length + own.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ');
    if (!confirm(`Delete the room “${room}”?${what ? `\n\n${what} lose this room tag. Nothing is deleted.` : ''}`)) return;
    await rooms.setStored(list.filter((r) => !rooms.sameRoom(r, room)));
    await saveTagged(rooms.untagEntries(entries, room));
    await rooms.setManualRooms(rooms.removeFromMap(Object.fromEntries(manuals.APPLIANCES.map((a) => [a.id, rooms.manualRoomsOf(a, overrides)])), room));
    await userManuals.updateMany(own.map((m) => ({ ...m, rooms: (m.rooms || []).filter((r) => !rooms.sameRoom(r, room)) })));
    toast(`${room} deleted`);
    location.replace('#/rooms');
  };
  const manualRows = [
    ...own.map((m) => el('a', { class: 'entry manual-hit', href: `#/manual/u:${encodeURIComponent(m.id)}`, 'data-user-manual': m.id },
      el('div', { class: 'thumb placeholder', 'data-tone': 'teal' }, icon('book', 24)),
      el('div', { class: 'entry-text' }, el('div', { class: 'entry-title' }, m.name), el('div', { class: 'entry-sub' }, 'Your manual')))),
    ...builtIn.map((a) => el('a', { class: 'entry manual-hit', href: a.files.length === 1 ? `#/manual/${encodeURIComponent(a.files[0].file)}` : `#/manuals/${a.id}`, 'data-appliance': a.id },
      el('div', { class: 'thumb placeholder', 'data-tone': 'slate' }, icon('book', 24)),
      el('div', { class: 'entry-text' }, el('div', { class: 'entry-title' }, `${a.name} manual${a.files.length > 1 ? 's' : ''}`), el('div', { class: 'entry-sub' }, a.model)))),
  ];
  fill(app,
    screenHead(room, { back: { href: '#/rooms', label: 'Rooms' }, id: 'room-title', sub: [tagged.length ? `${tagged.length} entr${tagged.length === 1 ? 'y' : 'ies'}` : '', manualRows.length ? `${manualRows.length} manual${manualRows.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ') || 'Nothing tagged yet' }),
    el('div', { class: 'room-actions' },
      el('a', { class: 'btn', href: `#/room/${encodeURIComponent(room)}/add`, id: 'room-tag' }, icon('tag', 18), 'Add or remove things'),
      tagged.length ? el('button', { type: 'button', class: 'btn secondary', id: 'room-search', onclick: () => { state.room = room; state.query = ''; location.hash = '#/list/all'; } }, icon('search', 18), 'Search in this room') : null),
    manualRows.length ? el('section', { class: 'group', id: 'room-manuals' }, el('div', { class: 'group-head' }, el('h2', {}, 'Manuals')), el('div', { class: 'list' }, manualRows)) : null,
    el('section', { class: 'group', id: 'room-entries' }, el('div', { class: 'group-head' }, el('h2', {}, 'Warranties, receipts and jobs')),
      tagged.length ? el('div', { class: 'list' }, tagged.map(entryCard)) : el('p', { class: 'small muted' }, 'Nothing here yet. Tap “Add or remove things” to tag several at once.')),
    el('div', { class: 'row room-manage' },
      el('button', { type: 'button', class: 'btn link-btn quiet', id: 'room-rename', onclick: rename }, icon('pencil', 16), 'Rename'),
      el('button', { type: 'button', class: 'btn link-btn danger-link', id: 'room-delete', onclick: remove }, icon('trash', 16), 'Delete room'))
  );
}

// Tag several things to a room at once (and untag what you switch off).
async function renderRoomTagger(name) {
  const { entries, overrides, mine, list } = await roomData();
  const room = list.find((r) => rooms.sameRoom(r, name)) || rooms.cleanName(name);
  const taggable = entries.filter((e) => rooms.ROOM_TYPES.includes(e.type)).sort(newestFirst);
  const checked = new Set(rooms.inRoom(taggable, room).map((e) => e.id));
  const manualOn = new Set([...manuals.APPLIANCES.filter((a) => rooms.hasRoom(rooms.manualRoomsOf(a, overrides), room)).map((a) => 'b:' + a.id), ...mine.filter((m) => rooms.hasRoom(m.rooms, room)).map((m) => 'u:' + m.id)]);
  let type = 'all';
  const filter = el('input', { type: 'search', class: 'search', id: 'tag-filter', placeholder: 'Find…', 'aria-label': 'Find entries' });
  const listBox = el('div', { class: 'tag-list', id: 'tag-list' });
  const countText = el('span', { id: 'tag-count' });
  const updateCount = () => { countText.textContent = `${checked.size} entr${checked.size === 1 ? 'y' : 'ies'} · ${manualOn.size} manual${manualOn.size === 1 ? '' : 's'}`; };
  const row = (key, set, title, sub) => el('label', { class: 'tag-row' + (set.has(key) ? ' on' : '') },
    el('input', { type: 'checkbox', checked: set.has(key), 'data-key': key, onchange: (ev) => { if (ev.target.checked) set.add(key); else set.delete(key); ev.target.closest('.tag-row').classList.toggle('on', ev.target.checked); updateCount(); } }),
    el('span', { class: 'tag-text' }, el('strong', {}, title), el('span', { class: 'small muted' }, sub)));
  const shownEntries = () => {
    const q = filter.value.trim().toLowerCase();
    return taggable.filter((e) => (type === 'all' || e.type === type) && type !== 'manuals' && (!q || [e.title, e.supplier, e.notes, e.room].join(' ').toLowerCase().includes(q)));
  };
  const draw = () => {
    const q = filter.value.trim().toLowerCase();
    const es = shownEntries();
    const ms = type === 'all' || type === 'manuals'
      ? [...mine.map((m) => ({ key: 'u:' + m.id, title: m.name, sub: 'Your manual', other: (m.rooms || []).filter((r) => !rooms.sameRoom(r, room)) })),
         ...manuals.APPLIANCES.map((a) => ({ key: 'b:' + a.id, title: `${a.name} manual`, sub: a.model, other: rooms.manualRoomsOf(a, overrides).filter((r) => !rooms.sameRoom(r, room)) }))]
          .filter((m) => !q || `${m.title} ${m.sub}`.toLowerCase().includes(q))
      : [];
    fill(listBox,
      ...es.map((e) => row(e.id, checked, e.title, [getSection(e.type).single, niceDate(e.date), e.room && !rooms.sameRoom(e.room, room) ? `now in ${e.room}` : ''].filter(Boolean).join(' · '))),
      ms.length ? el('p', { class: 'tag-sep small muted' }, 'Manuals') : null,
      ...ms.map((m) => row(m.key, manualOn, m.title, [m.sub, m.other.length ? `also ${m.other.join(', ')}` : ''].filter(Boolean).join(' · '))),
      !es.length && !ms.length ? el('p', { class: 'small muted' }, 'Nothing matches.') : null);
    updateCount();
  };
  filter.addEventListener('input', draw);
  const seg = el('div', { class: 'seg seg-full', role: 'group', 'aria-label': 'Show' });
  const drawSeg = () => fill(seg, ...[['all', 'All'], ...rooms.ROOM_TYPES.filter((t) => !prefs.isHidden(t)).map((t) => [t, getSection(t).label]), ['manuals', 'Manuals']].map(([t, l]) =>
    el('button', { type: 'button', class: 'seg-btn' + (type === t ? ' active' : ''), 'aria-pressed': String(type === t), 'data-type': t, onclick: () => { type = t; drawSeg(); draw(); } }, l)));
  drawSeg();
  const selectShown = el('button', { type: 'button', class: 'btn link-btn quiet small', id: 'tag-select-shown', onclick: () => { for (const e of shownEntries()) checked.add(e.id); draw(); } }, 'Tick all shown');
  const save = el('button', { type: 'button', class: 'btn', id: 'tag-save', onclick: async () => {
    save.disabled = true;
    const before = new Set(rooms.inRoom(taggable, room).map((e) => e.id));
    const add = [...checked].filter((id) => !before.has(id));
    const drop = [...before].filter((id) => !checked.has(id));
    const changed = [...rooms.tagMany(taggable, add, room), ...rooms.tagMany(taggable, drop, '')];
    await saveTagged(changed);
    // Manuals: built-in tags (this phone) and your own.
    const next = { ...overrides };
    for (const a of manuals.APPLIANCES) {
      const was = rooms.manualRoomsOf(a, overrides);
      const cur = was.filter((r) => !rooms.sameRoom(r, room));
      const want = manualOn.has('b:' + a.id);
      if (want !== rooms.hasRoom(was, room)) next[a.id] = want ? [...cur, room] : cur; // only what you changed
    }
    await rooms.setManualRooms(next);
    await userManuals.updateMany(mine.map((m) => { const cur = (m.rooms || []).filter((r) => !rooms.sameRoom(r, room)); return { ...m, rooms: manualOn.has('u:' + m.id) ? [...cur, room] : cur }; }));
    if (!list.some((r) => rooms.sameRoom(r, room))) await rooms.setStored([...list, room]);
    toast(`${room}: ${add.length} added, ${drop.length} removed`);
    location.replace(`#/room/${encodeURIComponent(room)}`);
  } }, icon('check', 18), 'Save');
  draw();
  fill(app,
    screenHead(`Tag to ${room}`, { back: { href: `#/room/${encodeURIComponent(room)}`, label: room }, sub: 'Tick everything that belongs in this room' }),
    seg,
    el('div', { class: 'tag-tools' }, el('label', { class: 'search-wrap' }, icon('search', 20), filter), selectShown),
    listBox,
    el('div', { class: 'row sticky-actions tag-actions' }, el('span', { class: 'small muted' }, countText), save)
  );
}

// ---------------------------------------------------------------------
// COMING UP (v14.8): every date ahead, soonest first
// ---------------------------------------------------------------------
// Due dates, renewals, warranty ends and the mortgage deal end, plus the
// mortgage reminders (6, 3 and 1 month before the deal ends). Anything
// overdue sits at the top. "#/upcoming/mortgage" scrolls to the mortgage.
// ---------------------------------------------------------------------
// v15.22: OVERDUE — past dates still to deal with, on Home and Coming up.
// Each row has one button that deals with it: Done (a reminder or a job's
// due date), Dismiss (an expired warranty), Renewed (a lapsed policy).
// Dismiss / Done on a date saves dueDismissed (duestate.js) — an extra field
// older versions ignore; changing the date brings it back.
// ---------------------------------------------------------------------
const UP_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// The mortgage deal that has ended with nothing newer logged (or null).
function mortgageEnded(everything) {
  const ms = mort.summary(everything);
  if (!ms || !ms.deal.end || daysUntil(ms.deal.end) >= 0) return null;
  const e = ms.latest || ms.setup;
  if (!e || String(e.dueDismissed || '').slice(0, 10) === ms.deal.end.slice(0, 10)) return null; // "I'm on the standard rate" (v15.22)
  return { date: ms.deal.end.slice(0, 10), entry: e, mortgage: true, ended: true, title: `${e.supplier || 'Mortgage'} deal ended ${niceDate(ms.deal.end)}`, sub: 'Add your new deal: its statement, or the new rate and end date' };
}
function overdueRows(everything) {
  const rows = overdue(everything).map((e) => ({ date: e.dueDate.slice(0, 10), entry: e }));
  const m = mortgageEnded(everything);
  if (m) rows.push(m);
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}
// v15.22: the same bill saved twice (e.g. scanned on both phones): same
// supplier, same amount, same month. Shown on the Energy bills page with
// "Remove the extra copy" (keeps the one with photos, else the first one;
// a few seconds to undo) or "They're different" (remembered on this phone).
const NOT_DUP_KEY = 'hearthbook.notDup';
const notDupList = () => { try { const v = JSON.parse(localStorage.getItem(NOT_DUP_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
function duplicateBillsBanner(entries) {
  const pairs = due.likelyDuplicateBills(entries, notDupList());
  if (!pairs.length) return null;
  const [a, b] = pairs[0];
  const keep = due.keeperOf([a, b]);
  const extra = keep === a ? b : a;
  return el('div', { class: 'card nudge nudge-warn', id: 'dup-bills', role: 'note' },
    el('p', {}, el('strong', {}, 'These look like the same bill'), pairs.length > 1 ? ` (and ${pairs.length - 1} more pair${pairs.length > 2 ? 's' : ''})` : '', ':'),
    el('ul', { class: 'dup-list' }, [a, b].map((x) => el('li', {}, el('a', { href: `#/view/${x.id}`, class: 'link' }, fh.shownTitle(x)), ` · ${niceDate(x.date)} · ${money(x.cost, x.currency)}${(x.photos || []).length ? ' · has photo' : ''}`))),
    el('div', { class: 'nudge-actions' },
      el('button', { type: 'button', class: 'btn small', id: 'dup-remove', onclick: async () => {
        const before = await db.getEntry(extra.id);
        await db.deleteEntry(extra.id);
        sync.recordDelete(extra.id);
        toast('Extra copy removed', async () => { await restoreEntry(before); await redrawKeep(); });
        await redrawKeep();
      } }, icon('trash', 16), 'Remove the extra copy'),
      el('button', { type: 'button', class: 'btn small secondary', id: 'dup-different', onclick: async () => {
        try { localStorage.setItem(NOT_DUP_KEY, JSON.stringify([...notDupList(), due.pairKey(a, b)].slice(-200))); } catch {}
        await redrawKeep();
      } }, 'They’re different')));
}
async function redrawKeep() { holdScroll = true; try { await render(); } finally { holdScroll = false; } }
// Dismiss / Done on a past date (not a reminder): saved, synced, with Undo.
async function dismissDue(e, msg) {
  const prev = await db.getEntry(e.id);
  if (!prev || !prev.dueDate) return;
  const saved = { ...prev, dueDismissed: prev.dueDate.slice(0, 10), updatedAt: new Date().toISOString() };
  await db.saveEntry(saved);
  sync.recordSave(saved.id);
  toast(msg, async () => { await restoreEntry(prev, 'Back in Coming up'); await redrawKeep(); });
}
async function bringBackDue(e) {
  const prev = await db.getEntry(e.id);
  if (!prev) return;
  const saved = { ...prev, updatedAt: new Date().toISOString() };
  delete saved.dueDismissed;
  await db.saveEntry(saved);
  sync.recordSave(saved.id);
  toast('Back in Coming up');
}
function upAction(r) {
  const e = r.entry;
  if (!e || r.ended) return null;
  const days = daysUntil(r.date);
  const title = e.title || 'Untitled';
  const btn = (label, aria, glyph, fn, cls = '') => el('button', { type: 'button', class: 'btn small up-done' + cls, 'data-done': e.id, 'aria-label': aria,
    onclick: async (ev) => { ev.preventDefault(); ev.stopPropagation(); await fn(); await redrawKeep(); } }, icon(glyph, 16), label);
  if (rem.isReminder(e)) return btn('Done', `Mark ${title} done`, 'check', () => reminderDone(e));
  if (days >= 0) return null;
  if (e.type === 'warranty') return btn('Dismiss', `Dismiss ${title}`, 'x', () => dismissDue(e, 'Hidden from Coming up'), ' up-dismiss');
  if (e.type === 'insurance') return el('button', { type: 'button', class: 'btn small up-done up-renewed', 'data-done': e.id, 'aria-label': `${title}: renewed, add the new policy`, onclick: (ev) => { ev.preventDefault(); ev.stopPropagation(); location.hash = `#/renew/${e.id}`; } }, icon('check', 16), 'Renewed');
  if (e.type === 'job') return btn('Done', `Mark ${title} done`, 'check', () => dismissDue(e, 'Done'));
  return btn('Dismiss', `Dismiss ${title}`, 'x', () => dismissDue(e, 'Hidden from Coming up'), ' up-dismiss');
}
function upRow(r) {
  const e = r.entry;
  const sec = getSection(e ? e.type : 'mortgage');
  const days = daysUntil(r.date);
  const title = r.title || (e ? (e.type === 'mortgage' ? `${e.supplier || 'Mortgage'} deal ends` : e.title || 'Untitled') : 'Mortgage');
  const isRem = rem.isReminder(e); // v15.1
  const sub = r.ended ? r.sub
    : isRem ? ['Reminder', rem.repeatText(e.reminder), dueText('due', days)].join(' · ')
    : e && !r.reminder ? [...(e.type === 'insurance' ? notInTitle(e, [insuranceKindText(e), e.supplier]) : [e.type === 'mortgage' ? 'Mortgage' : sec.single]), dueText(sec.dueWord || 'due', days)].filter(Boolean).join(' · ') // v16.0: was "Mortgage statement · deal ends…"; v16.1: "Car insurance · Demo Motor" as on Home
    : `${r.sub} · ${dueText('', days).trim()}`;
  const action = upAction(r);
  return el('a', { class: 'card up-row' + (r.mortgage ? ' up-mortgage' : '') + (isRem ? ' up-reminder' : '') + (days < 0 ? ' up-late' : ''), href: r.ended ? '#/list/mortgage' : e && !r.reminder ? `#/view/${e.id}` : '#/list/mortgage', 'data-date': r.date, 'data-section': isRem ? 'reminder' : sec.id, 'data-id': e ? e.id : null },
    el('span', { class: 'up-date', 'aria-hidden': 'true' }, el('b', {}, String(Number(r.date.slice(8, 10)))), el('span', {}, UP_MON[Number(r.date.slice(5, 7)) - 1]), el('i', {}, r.date.slice(0, 4))),
    el('span', { class: 'up-text' }, el('strong', {}, title), el('span', { class: 'small muted' }, sub)),
    action || sectionBadge(sec, 'sm'));
}
// Home: the three oldest overdue things, and "See all" (the Coming up page).
function overdueStrip(everything) {
  const rows = overdueRows(everything);
  if (!rows.length) return null;
  return el('section', { class: 'group overdue-group', id: 'overdue', 'aria-labelledby': 'overdue-title' },
    el('div', { class: 'group-head' }, el('h2', { id: 'overdue-title' }, 'Overdue', el('span', { class: 'count-pill', id: 'overdue-count' }, String(rows.length))),
      el('a', { href: '#/upcoming', class: 'link', id: 'overdue-link' }, rows.length > 3 ? `See all ${rows.length}` : 'See all')),
    el('div', { class: 'list up-list' }, rows.slice(0, 3).map(upRow)));
}

// v14.8: the Coming up page: everything with a date, soonest first, plus the
// mortgage reminders (6, 3 and 1 month before the deal ends). Anything
// overdue sits at the top. "#/upcoming/mortgage" scrolls to the mortgage.
async function renderUpcoming(focus) {
  const everything = await db.getAllEntries();
  const rows = upcoming(everything).map((e) => ({ date: e.dueDate, entry: e, mortgage: e.type === 'mortgage' }));
  const ms = mort.summary(everything);
  if (ms && ms.deal.end) {
    const words = { 6: 'Start looking for a new mortgage deal', 3: 'Pick your new mortgage deal', 1: 'Make sure the new mortgage deal is sorted' };
    for (const r of ms.reminders) if (daysUntil(r.date) >= 0) rows.push({ date: r.date, reminder: r, mortgage: true, title: words[r.months] || 'Mortgage reminder', sub: `Reminder · ${r.months} month${r.months === 1 ? '' : 's'} before the deal ends` });
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || (a.reminder ? 1 : 0) - (b.reminder ? 1 : 0));
  const late = overdueRows(everything);
  const groups = [
    ['Overdue', late],
    ['Next 30 days', rows.filter((r) => daysUntil(r.date) <= 30)],
    ['Next 3 months', rows.filter((r) => daysUntil(r.date) > 30 && daysUntil(r.date) <= 92)],
    ['Later', rows.filter((r) => daysUntil(r.date) > 92)],
  ].filter(([, list]) => list.length);
  fill(app,
    screenHead('Coming up', { id: 'upcoming-title', back: { href: '#/', label: 'Home' }, sub: 'Reminders, due dates, renewals, warranty ends and mortgage reminders, soonest first', action: el('a', { class: 'btn small secondary', href: '#/reminder', id: 'upcoming-add-reminder' }, icon('plus', 16), 'Reminder') }),
    (() => { if (!groups.length) return null; const st = comingUpState(late.length, rows.filter((r) => daysUntil(r.date) <= 30).length);
      return resultBox(st.kind, st.head, st.sub, { id: 'upcoming-state', iconNode: icon(st.kind === 'good' ? 'check' : st.kind === 'bad' ? 'alert' : 'clock', 18) }); })(),
    groups.length
      ? el('div', { id: 'upcoming-list' }, groups.map(([name, list]) => el('section', { class: 'group up-group', 'data-group': name },
          el('div', { class: 'group-head' }, el('h2', {}, name), el('span', { class: 'small muted' }, `${list.length}`)),
          el('div', { class: 'list' }, list.map(upRow)))))
      : el('div', { class: 'empty', id: 'upcoming-empty' }, el('div', { class: 'empty-art' }, icon('clock', 36)), el('p', {}, 'Nothing coming up. Add a reminder, a warranty, a policy or a job with a due date and it shows here.')),
    // v15.20: phone reminders live here now (was a card on More).
    el('section', { class: 'card', id: 'reminders-card' },
      el('div', { class: 'card-head' }, el('div', { class: 'card-head-title' }, el('span', { class: 'badge badge-md', 'data-tone': 'rose' }, icon('clock')), el('h2', { class: 'card-title' }, 'Phone reminders'))),
      remindersBlock({ getEntries: () => db.getAllEntries(), rerender: () => keepPlace('reminders-card', () => renderUpcoming('')) })));
  foldCard(document.getElementById('reminders-card'));
  if (focus === 'reminders') { const c = document.getElementById('reminders-card'); if (c) requestAnimationFrame(() => c.scrollIntoView({ block: 'start' })); }
  if (focus === 'mortgage') {
    const first = app.querySelector('.up-mortgage');
    if (first) { app.querySelectorAll('.up-mortgage').forEach((n) => n.classList.add('highlight')); requestAnimationFrame(() => first.scrollIntoView({ block: 'center' })); }
  }
}

// v16.2: "Paid by Alex £799 · Joint £120 · not set £300" under a spending
// total (Home "Spent in", the Logbook total). Names come from the entries'
// own Paid by field; only shown once something has one. Tap a name to see
// what they paid (Logbook for that year, Paid by filter on).
function paidSplitLine(items, { id, value, year = '', round = false, note = '' } = {}) {
  const sp = pb.split(items, value);
  if (!sp.any) return null;
  const amt = (v) => (round ? money(Math.round(v)).replace(/\.\d\d$/, '') : money(v));
  const pick = (name) => (ev) => { ev.preventDefault(); ev.stopPropagation(); state.payer = name; state.room = ''; state.query = ''; location.hash = `#/list/all${year ? '/' + year : ''}`; };
  return el('p', { class: 'paid-split', id, 'aria-label': 'Who paid' },
    el('span', { class: 'ps-label' }, icon('user', 13), 'Paid by'),
    sp.rows.map((r) => el('a', { class: 'ps-chip', href: `#/list/all${year ? '/' + year : ''}`, 'data-payer': r.name, onclick: pick(r.name), 'aria-label': `Paid by ${r.name}: ${money(r.total)}` }, el('span', { class: 'ps-name' }, r.name), ' ', el('strong', {}, amt(r.total)))),
    sp.unset.count ? el('span', { class: 'ps-chip ps-unset', 'data-payer': 'Not set' }, 'not set ', el('strong', {}, amt(sp.unset.total))) : null,
    note ? el('small', { class: 'ps-note' }, note) : null);
}

// v16.0: "Who paid": a split of the year's spending by the optional Paid by
// field. Only shown once something has a Paid by. Insurance and the mortgage
// aren't in it (they're running costs, not one-off payments).
function whoPaidCard(entries, year) {
  const cover = coverMonths(entries);
  const items = entries.filter((e) => isSpend(e) && e.type !== 'mortgage' && !rem.isReminder(e) && Number(e.cost) && spendMonthKey(e, cover).startsWith(String(year)));
  // v16.2: the same split as Home and the Logbook total (paidby.js)
  const sp = pb.split(items);
  if (!sp.any) return null;
  const rows = sp.rows.map((r) => [r.name, r.total]);
  const unset = sp.unset.total, unsetCount = sp.unset.count;
  const max = Math.max(1, ...rows.map((r) => r[1]));
  const open = (name) => (ev) => { ev.preventDefault(); state.payer = name; state.room = ''; state.query = ''; location.hash = `#/list/all/${year}`; };
  const ev2 = pb.evensUp(sp.rows);
  const evens = ev2 ? `To split it evenly, ${ev2.from} would pay ${ev2.to} ${money(ev2.amount)}.` : null;
  const people = rows.filter(([n]) => !pb.isShared(n));
  return el('section', { class: 'card', id: 'who-paid' },
    el('h2', { class: 'card-title' }, 'Who paid'),
    el('div', { class: 'review-cats' }, rows.map(([k, v]) => el('a', { class: 'review-cat', href: `#/list/all/${year}`, 'data-payer': k, onclick: open(k) },
      el('div', { class: 'review-cat-row' }, el('strong', {}, k), el('span', { class: 'review-amt' }, money(v))),
      el('div', { class: 'review-bar' }, el('i', { style: `width:${Math.round((v / max) * 100)}%` }))))),
    evens ? el('p', { class: 'small who-evens', id: 'who-evens' }, icon('sparkle', 14), evens, people.length < rows.length ? el('small', { class: 'muted' }, ` (${rows.filter((r) => !people.includes(r)).map((r) => r[0]).join(', ')} left out)`) : null) : null,
    unsetCount ? el('p', { class: 'small muted who-unset', id: 'who-unset', 'data-payer': 'Not set' }, `Not set: ${unsetCount} entr${unsetCount === 1 ? 'y' : 'ies'}, ${money(unset)}. Add “Paid by” under More details on an entry to count it here.`) : null,
    el('p', { class: 'small muted' }, 'From “Paid by” on each entry. Tap a name to see those entries. Insurance and mortgage payments aren’t included.'));
}

// v16.0: "Running the house": about what it costs each month right now
// (mortgage payment, insurance per month, typical electricity bill).
function runningCostCard(everything, netOn) {
  const today = todayISO();
  const ms = mort.summary(everything);
  const dealLive = ms && (!ms.deal.end || ms.deal.end >= today);
  const mortgage = ms ? { payment: dealLive || !ms.svrPayment ? ms.deal.payment : ms.svrPayment, extra: mort.extraOn(ms.changes || [], today, ms.extra || 0) } : null;
  const policies = everything.filter((e) => e.type === 'insurance' && ['current', 'lapsed'].includes(due.policyStatus(e, everything, today)));
  const rc = runningCost(everything, { mortgage, policies, afterCreditsOn: netOn });
  if (rc.total === null) return null;
  const line = (id, k, v, note) => el('div', { class: 'mrow', id }, el('span', { class: 'mrow-k' }, k), el('span', { class: 'mrow-v' }, v, note ? el('small', {}, note) : null));
  return el('section', { class: 'card', id: 'running-cost' },
    el('div', { class: 'mcard-head' }, el('h2', { class: 'card-title' }, 'Running the house'), // v16.1: the ⓘ beside the title, not alone on a line
      infoNote('Right now, not this year’s total: today’s mortgage payment, what your current policies cost per month, and the average electricity bill over the last 12 months of bills. Jobs and receipts come and go, so they aren’t in it.', { id: 'running-cost-note', cls: 'small muted', label: 'What this counts' })),
    el('p', { class: 'review-value', id: 'running-cost-total' }, money(rc.total), el('small', {}, ' a month')),
    el('div', { class: 'mrows' },
      rc.mortgage !== null ? line('rc-mortgage', 'Mortgage', money(rc.mortgage), rc.overpay ? `incl. ${money(rc.overpay)} overpayment` : 'monthly payment') : null,
      rc.insurance !== null ? line('rc-insurance', 'Insurance', money(rc.insurance), `${policies.length} current polic${policies.length === 1 ? 'y' : 'ies'}, per month`) : null,
      rc.electricity !== null ? line('rc-electricity', 'Electricity', money(rc.electricity), `average bill, last ${rc.electricityMonths} month${rc.electricityMonths === 1 ? '' : 's'}, ${netOn ? 'after credits' : 'as charged'}`) : null));
}

// v14.8: the year at a glance: spending, the biggest item, electricity and
// the mortgage, each with last year next to it.
function roundupCard(r, year, netOn = false) {
  const pounds = money; // v16.0: pounds and pence, like the total at the top of Year in review
  const vs = (now, then, fmt, lowerIsGood = true) => {
    if (then === null || then === undefined || now === null) return null;
    if (!Number(then)) return null; // v16.1: no "▲ £3,005.07 vs 2025" against an empty year
    const d = Math.round((now - then) * 100) / 100;
    if (Math.abs(d) < 0.5) return el('small', { class: 'yoy' }, `same as ${year - 1}`);
    const good = lowerIsGood ? d < 0 : d > 0;
    return el('small', { class: 'yoy ' + (good ? 'down' : 'up') }, `${d > 0 ? '▲' : '▼'} ${fmt(Math.abs(d))} vs ${year - 1}${r.partial ? ' (same dates)' : ''}`);
  };
  const line = (id, k, v, note) => el('div', { class: 'mrow', id }, el('span', { class: 'mrow-k' }, k), el('span', { class: 'mrow-v' }, v, note || null));
  const rows = [];
  const spent = r.categories.filter((c) => c.id !== 'mortgage');
  if (spent.length) {
    const top = spent.slice().sort((a, b) => b.total - a.total)[0];
    const tot = spent.reduce((t, c) => t + c.total, 0), prevTot = r.prevTotal === null ? null : spent.reduce((t, c) => t + (c.prev || 0), 0);
    rows.push(line('ru-spent', 'Spent on the house', pounds(tot), [el('small', {}, `most on ${top.label.toLowerCase()} (${pounds(top.total)})`), vs(tot, prevTot, pounds)]));
  }
  const big = r.biggest.find((b) => !b.insurance && b.entry.type !== 'meter');
  if (big) rows.push(line('ru-biggest', 'Biggest job or buy', pounds(big.amount), el('small', {}, big.entry.title)));
  const pw = r.power;
  if (pw && pw.bills) {
    // v16.0: one electricity figure on the page: as charged, or after credits
    // when the Electricity page's "After EDF credits" switch is on (the whole
    // review then counts bills after credits), and it says which.
    const paid = pw.paid;
    rows.push(line('ru-power', 'Electricity', pw.kwh ? `${pw.kwh.toLocaleString('en-GB')} kWh` : pounds(paid),
      [el('small', {}, `${pw.kwh ? `paid ${money(paid)}` : `${pw.bills} bills`}${netOn ? ' after credits' : pw.hasCredits ? ' as charged' : ''}`),
        pw.prev && pw.prev.kwh && pw.kwh ? vs(pw.kwh, pw.prev.kwh, (v) => `${Math.round(v).toLocaleString('en-GB')} kWh`) : null,
        pw.prev ? vs(paid, pw.prev.paid, money) : null]));
  }
  const m = r.mortgage;
  if (m && m.paidDown !== null) {
    rows.push(line('ru-mortgage', 'Mortgage paid off', pounds(m.paidDown), [el('small', {}, `owed ${pounds(m.balance)} ${m.partial ? `at ${niceDate(m.until)}` : 'at the end of the year'}${m.est ? ' (est.)' : ''}`),
      !m.partial && m.prev && m.prev.paidDown !== null ? vs(m.paidDown, m.prev.paidDown, pounds, false) : null]));
    if (m.overpaid) rows.push(line('ru-overpaid', 'Overpaid', pounds(m.overpaid), [m.interestSaved > 0 ? el('small', {}, `saved about ${money(m.interestSaved)} interest (estimate)`) : null,
      !m.partial && m.prev && m.prev.overpaid !== null ? vs(m.overpaid, m.prev.overpaid, pounds, false) : null]));
    if (m.partial && m.prev && m.prev.paidDown !== null) rows.push(el('p', { class: 'small muted', id: 'ru-mortgage-prev' }, `All of ${year - 1}: ${pounds(m.prev.paidDown)} paid off, ${pounds(m.prev.overpaid || 0)} overpaid.`));
  }
  if (!rows.length) return null;
  return el('section', { class: 'card review-roundup', id: 'review-roundup' },
    el('h2', { class: 'card-title' }, r.partial ? `${year} so far at a glance` : `${year} at a glance`),
    el('div', { class: 'mrows' }, rows));
}

// ---------------------------------------------------------------------
// WORDS EXPLAINED (v15.2): every tap-to-explain word in one list
// ---------------------------------------------------------------------
function renderGlossary(focus) {
  fill(app,
    screenHead('Words explained', { back: { href: '#/export', label: 'More' }, sub: 'Tap a dotted-underlined word anywhere in Hearth to see what it means' }),
    el('div', { class: 'no-terms', id: 'glossary' }, gloss.GROUPS.map((g) => el('section', { class: 'gloss-group', 'data-group': g },
      el('h2', {}, g),
      el('div', { class: 'card' }, gloss.TERMS.filter((t) => t[3] === g).map(([key, name, desc]) => el('div', { class: 'gloss-item' + (key === focus ? ' hl' : ''), id: `gl-${key}`, 'data-term': key },
        el('strong', {}, name), el('p', {}, desc))))))));
  if (focus) { const t = document.getElementById(`gl-${focus}`); if (t) t.scrollIntoView({ block: 'center' }); }
}

// ---------------------------------------------------------------------
// YEAR IN REVIEW (v13): what the house cost in one year
// ---------------------------------------------------------------------
async function renderYearReview(year) {
  const everything = await db.getAllEntries();
  const years = reviewYears(everything);
  if (!years.includes(year)) { years.push(year); years.sort((a, b) => b - a); }
  const mortOn = prefs.includeMortgageOn() && everything.some((e) => e.type === 'mortgage');
  // v16.0: bills after credits when the "After EDF credits" switch is on, as charged when off
  const netOn = prefs.afterCreditsOn() && everything.some((e) => e.type === 'meter' && creditsOf(e).length);
  const r = yearReview(withMortgage(netOn ? afterCredits(everything) : everything), year);
  const short = money; // v16.0: pounds and pence throughout Year in review
  const change = (d, vs, prev = 1) => (d === null || !Number(prev) ? null : el('span', { class: 'yoy ' + (d > 0 ? 'up' : d < 0 ? 'down' : '') }, d === 0 ? `same as ${vs}` : `${d > 0 ? '▲' : '▼'} ${money(Math.abs(d))} vs ${vs}`));
  const max = Math.max(1, ...r.categories.map((c) => c.total));
  const hrefFor = (id) => (id === 'insurance' || id === 'mortgage' ? `#/list/${id}` : `#/list/${id}/${year}`);
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  fill(app,
    screenHead('Year in review', { back: { href: '#/export', label: 'More' }, sub: 'What the house cost, from what’s in Hearth' }),
    el('nav', { class: 'year-picker', 'aria-label': 'Year' }, years.map((y) => el('a', { class: 'year-chip' + (y === year ? ' active' : ''), href: `#/year/${y}`, 'aria-current': y === year ? 'page' : null, onclick: (ev) => { ev.preventDefault(); location.replace(`#/year/${y}`); } }, String(y)))),
    el('section', { class: 'card review-hero', id: 'review-total' },
      el('p', { class: 'eyebrow' }, r.partial ? `${year} so far (to ${niceDate(r.until)})` : `${year}`),
      el('p', { class: 'review-value', id: 'review-value' }, money(r.total)),
      r.prevTotal !== null && r.change !== null ? resultBox(Math.abs(r.change) < 1 ? 'plain' : r.change < 0 ? 'good' : 'warn',
        Math.abs(r.change) < 1 ? `About the same as ${year - 1}` : `${money(Math.abs(r.change))} ${r.change < 0 ? 'less' : 'more'} than ${year - 1}${r.partial ? ' by this date' : ''}`, null, { id: 'review-outcome' }) : null,
      // v15.19: the box above already says how it compares, so this line just
      // gives last year's figure, with the ⓘ on the same line (no lone icon).
      el('div', { class: 'review-compare-row' },
        el('p', { class: 'small', id: 'review-compare' }, r.prevTotal !== null
          ? (r.change !== null ? `${money(r.prevTotal)} in ${year - 1}${r.partial ? ' by the same date' : ''}` : [change(r.change, String(year - 1)), ` ${money(r.prevTotal)} in ${year - 1}`])
          // v15.22: on 1 January there's nothing "by this date" last year, but last year isn't empty
          : r.prevYearTotal !== null ? [`Too early to compare. ${year - 1} came to ${money(r.prevYearTotal)}: `, el('a', { href: `#/year/${year - 1}`, class: 'link', id: 'review-prev-link', onclick: (ev) => { ev.preventDefault(); location.replace(`#/year/${year - 1}`); } }, `see ${year - 1}`), '.']
          : `Nothing logged in ${year - 1} to compare with.`),
        infoNote(`Includes insurance (pro rata)${mortOn ? ' and mortgage payments' : ''}. Energy bills count in the month they cover, ${netOn ? 'after credits (the Electricity page’s “After EDF credits” switch is on)' : 'as charged (before any credits)'}.`, { id: 'review-basis', cls: 'small muted', label: 'What this total counts' })),
      r.categories.length ? moreInfo([`Each section’s total for ${year}${r.partial ? ' so far' : ''}, with ${year - 1}${r.partial ? ' to the same date' : ''} beside it.`], { id: 'review-more', rows: [
        ...r.categories.map((c) => [c.label, `${money(c.total)}${c.prev !== null && c.prev !== undefined ? ` (${money(c.prev)})` : ''}`]),
        ['Total', `${money(r.total)}${r.prevTotal !== null ? ` (${money(r.prevTotal)})` : ''}`]] }) : null,
      mortgageSwitch(everything, 'review')),
    roundupCard(r, year, netOn),
    year === new Date().getFullYear() ? runningCostCard(everything, netOn) : null,
    whoPaidCard(netOn ? afterCredits(everything) : everything, year),
    r.categories.length
      ? el('section', { class: 'card', id: 'review-categories' },
          el('h2', { class: 'card-title' }, 'Where it went'),
          el('div', { class: 'review-cats' }, r.categories.filter((c) => c.total).map((c) => el('a', /* v15.22: no "Jobs £0.00 · 0 items" row */ { class: 'review-cat', href: hrefFor(c.id), 'data-cat': c.id },
            el('div', { class: 'review-cat-row' }, el('strong', {}, c.label), el('span', { class: 'review-amt' }, money(c.total))),
            el('div', { class: 'review-bar' }, el('i', { style: `width:${Math.round((c.total / max) * 100)}%` })),
            el('div', { class: 'small muted' }, [c.id === 'insurance' ? `${c.count} polic${c.count === 1 ? 'y' : 'ies'}, pro rata` : c.id === 'meter' ? `${c.count} bill${c.count === 1 ? '' : 's'}, by month used, ${netOn ? 'after credits' : 'as charged'}` : c.id === 'mortgage' ? `${c.count} month${c.count === 1 ? '' : 's'} of payments` : `${c.count} with a cost`, Number(c.prev) ? `${short(c.prev)} in ${year - 1}` : ''].filter(Boolean).join(' · '), ' ', change(c.change, String(year - 1), c.prev)))))) // v16.1: nothing about an empty year
      : el('div', { class: 'empty' }, el('div', { class: 'empty-art' }, icon('chart', 36)), el('p', {}, `Nothing with a cost in ${year} yet.`)),
    r.biggest.length
      ? el('section', { class: 'group', id: 'review-biggest' }, el('div', { class: 'group-head' }, el('h2', {}, 'Biggest items')),
          el('div', { class: 'list' }, r.biggest.map((b) => el('a', { class: 'entry', href: `#/view/${b.entry.id}`, 'data-id': b.entry.id },
            el('div', { class: 'thumb placeholder', 'data-tone': getSection(b.entry.type).tone }, icon(getSection(b.entry.type).glyph, 24)),
            el('div', { class: 'entry-text' }, el('div', { class: 'entry-title' }, fh.shownTitle(b.entry)),
              el('div', { class: 'entry-sub' }, b.insurance ? [...notInTitle(b.entry, [insuranceKindText(b.entry)]), `paid in ${year}, pro rata`].join(' · ') : [getSection(b.entry.type).single, b.entry.type === 'meter' ? `paid ${niceDate(b.entry.date)}` : niceDate(b.entry.date)].join(' · '))),
            el('div', { class: 'entry-cost' }, money(b.amount))))))
      : null,
    r.busiestMonth || r.kwh
      ? el('section', { class: 'card review-facts', id: 'review-facts' },
          r.busiestMonth ? el('p', {}, icon('calendar', 16), `Busiest month: ${MONTHS[r.busiestMonth.month - 1]} (${money(r.busiestMonth.amount)})`) : null,
          r.kwh ? el('p', {}, icon('bolt', 16), `About ${r.kwh.toLocaleString('en-GB')} kWh of electricity used (from meter readings covering ${r.kwhDays} days)`) : null)
      : null,
    el('p', { class: 'small muted footnote' }, 'Only what’s in Hearth is counted, so missing bills or receipts aren’t included. Insurance is what was paid in the year (monthly payments made, a yearly premium shared over its months).',
      r.otherCurrency ? ` ${r.otherCurrency} item${r.otherCurrency === 1 ? ' is' : 's are'} in another currency and added at face value.` : '')
  );
}

// ---------------------------------------------------------------------
// EXPORT screen: backup, restore, report, appearance
// ---------------------------------------------------------------------
// v14.1: More → Weather card: this phone's weather location (weather.js).
function weatherPlaceBox() {
  const box = el('div', { class: 'place-setting', id: 'weather-place' });
  const draw = (open = false) => {
    const p = weather.getPlace();
    fill(box,
      el('p', { class: 'small', id: 'weather-place-text' }, p ? `Your area: ${p.name || 'set'}` : 'Your area: not set yet, so the house shows a plain sky.'),
      open ? placePicker({ idp: 'more-place', onDone: () => draw(false), onCancel: () => draw(false), cancelText: 'Cancel' })
        : el('div', { class: 'place-row' },
            el('button', { type: 'button', class: 'btn small-btn secondary', id: 'weather-place-set', onclick: () => draw(true) }, p ? 'Change' : 'Set location'),
            p ? el('button', { type: 'button', class: 'btn link-btn', id: 'weather-place-clear', onclick: () => { weather.clearPlace(); draw(false); } }, 'Remove') : null));
  };
  draw();
  return box;
}

async function renderExport() {
  const entries = await db.getAllEntries();
  const lastBackup = await db.getMeta('lastBackup');
  const photoCount = entries.reduce((n, e) => n + (e.photos || []).length, 0);
  const mineManuals = await userManuals.list();
  const roomCount = rooms.roomList(await rooms.getStored(), entries).length;

  // How much space are we using? (Chrome can tell us roughly.)
  let usage = '';
  if (navigator.storage && navigator.storage.estimate) {
    const est = await navigator.storage.estimate();
    usage = `About ${(est.usage / 1048576).toFixed(1)} MB used on this phone.`;
  }
  const persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false;
  const backupOld = !!lastBackup && (Date.now() - new Date(lastBackup).getTime()) > 30 * 86400000;

  const fileInput = el('input', { type: 'file', accept: '.json,application/json', hidden: true, id: 'import-input' });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    const syncing = !['off', 'unconfigured'].includes(sync.getStatus().state);
    // v15.22: the file is checked first (a wrong file says so straight away),
    // then the question says what will happen; entries changed on this
    // phone after the backup was made keep the phone's newer copy.
    try {
      const r = await restoreBackup(file, { confirm: (info) => confirm(
        `Restore from this backup?${info.exportedAt ? ` (made ${niceDate(info.exportedAt.slice(0, 10))})` : ''}\n\n`
        + (info.toAdd ? `${info.toAdd} entr${info.toAdd === 1 ? 'y' : 'ies'} will be added or put back as in the backup.` : 'Nothing in it is missing from this phone.')
        + (info.alreadyHere ? ` ${info.alreadyHere} ${info.alreadyHere === 1 ? 'is' : 'are'} already here, the same.` : '')
        + (info.newerHere ? ` ${info.newerHere} entr${info.newerHere === 1 ? 'y was' : 'ies were'} changed on this phone after the backup was made, so ${info.newerHere === 1 ? 'it keeps its' : 'they keep their'} newer copy.` : '')
        + ' Nothing else is deleted.'
        + (syncing ? '\n\nSync is on: entries you had deleted come back on the other phone too.' : '')) });
      if (r.cancelled) return;
      sync.noteChange();
      markWelcomed();
      toast(r.toAdd ? `Restored ${r.toAdd} entr${r.toAdd === 1 ? 'y' : 'ies'}${r.kept ? ` · kept ${r.kept} newer on this phone` : ''}` : r.kept ? `Kept this phone’s ${r.kept} newer entr${r.kept === 1 ? 'y' : 'ies'}` : 'All already on this phone');
      location.hash = '#/list/all';
    } catch (err) {
      alert(db.storageError(err).message);
    }
  });

  const cardHead = (glyph, tone, title) => el('div', { class: 'card-head' }, el('div', { class: 'card-head-title' }, el('span', { class: 'badge badge-md', 'data-tone': tone }, icon(glyph)), el('h2', { class: 'card-title' }, title)));

  // v15.20: More is shorter. Manuals, Rooms, Year in review and Backup &
  // Drive on top; Appearance, Weather, Home screen, Words explained and the
  // tour are behind one "Settings" row (#/export/settings). Recent went (the
  // Logbook tab has it) and "Home screen & sections" went (Home → Edit does
  // it). Reminders moved to the Coming up page.
  const tidy = prefs.homeTidy();
  const moreRow = (href, id, glyph, tone, title, sub) => el('a', { class: 'card more-row', href, id },
    el('span', { class: 'badge badge-md', 'data-tone': tone }, icon(glyph)),
    el('span', { class: 'more-row-text' }, el('strong', {}, title), el('span', { class: 'small muted' }, sub)),
    icon('chevron', 18));
  fill(app,
    // v16.0: the same entry count as the Logbook (reminders counted apart); "1 photo"
    screenHead('More', { sub: (() => { const rc = entries.filter((x) => rem.isReminder(x)).length, n = entries.length - rc;
      return `Manuals, backup and settings · ${n} entr${n === 1 ? 'y' : 'ies'}${rc ? ` + ${rc} reminder${rc === 1 ? '' : 's'}` : ''} · ${photoCount} photo${photoCount === 1 ? '' : 's'}`; })() }),
    tidy ? tourCard() : null,
    el('h2', { class: 'more-group', id: 'group-home' }, 'Your home'),
    moreRow('#/manuals', 'more-manuals', 'book', 'slate', 'Manuals', `${manuals.APPLIANCES.length} appliances · ${manuals.ALL_FILES.length} guides${mineManuals.length ? ` · ${mineManuals.length} of yours` : ''}`),
    moreRow('#/rooms', 'more-rooms', 'door', 'amber', 'Rooms', `${roomCount} rooms · browse and tag things by room`),
    moreRow(`#/year/${defaultReviewYear(entries)}`, 'more-year', 'chart', 'brand', 'Year in review', 'What the house cost each year'),
    el('h2', { class: 'more-group', id: 'group-backup' }, 'Backup & Drive'),
    el('section', { class: 'card', id: 'backup-card' },
      cardHead('backup', 'brand', 'Backup file'),
      el('p', { id: 'last-backup', class: 'last-backup' + (lastBackup ? ' ok' : '') + (backupOld ? ' old' : '') }, lastBackup ? `Last backup: ${new Date(lastBackup).toLocaleString('en-GB')}${backupOld ? ' · time for a new one' : ''}` : 'Last backup: never'),
      el('p', { class: 'small muted' }, `${entries.length} entr${entries.length === 1 ? 'y' : 'ies'}, ${photoCount} photo${photoCount === 1 ? '' : 's'}, ${mineManuals.length} manual${mineManuals.length === 1 ? '' : 's'}. ${usage}`),
      el('div', { class: 'backup-pair' },
        el('div', { class: 'backup-half' },
          el('button', { class: 'btn', id: 'export-btn', onclick: async (ev) => {
            const btn = ev.currentTarget; btn.disabled = true; btn.textContent = 'Preparing…';
            try { const r = await exportBackup(); toast(`Backup download started: ${r.filename}. Check Downloads.`); } catch (err) { alert('Backup failed: ' + err.message); }
            renderExport();
          } }, icon('download', 20), 'Save a backup'),
          el('p', { class: 'small muted' }, 'One file with entries, photos and your manuals, to Downloads. Check it finished downloading.')),
        el('div', { class: 'backup-half', id: 'restore-card' },
          el('button', { class: 'btn secondary', id: 'import-btn', onclick: () => fileInput.click() }, icon('upload', 20), 'Load a backup'),
          el('p', { class: 'small muted' }, 'Adds a backup file from this app, from any version.'))),
      el('p', { class: 'small muted', id: 'monthly-backup-note' }, 'Save a separate backup every month. Hearth reminds you here and on Home after 30 days, even when Drive sync is working.'),
      el('button', { class: 'btn secondary', id: 'drive-backup-btn', onclick: async (ev) => {
        const btn = ev.currentTarget; btn.disabled = true; btn.textContent = 'Saving to Drive…';
        try {
          const r = await saveBackupToDrive(await sync.getConfig());
          toast(r.warning || `Backup saved to Drive: ${r.filename}`);
        } catch (err) { alert('Backup not saved: ' + db.storageError(err).message); }
        renderExport();
      } }, icon('backup', 20), 'Save backup to Drive'),
      el('p', { class: 'small muted', id: 'drive-backup-note' }, 'Saves a dated file in the Backups folder inside your shared Hearthbook Drive folder. Keeps one from each of the last 12 months, plus every one from the past week. Only old backups Hearth made are removed, never your own files.'),
      (await sync.getConfig()).enabled ? el('p', { class: 'small muted', id: 'backup-folder-hint' }, 'If Drive says it can’t save, use “Allow saving to the shared Drive folder” on the Drive sync card below.') : null,
      fileInput),
    await syncCard(cardHead),
    el('h2', { class: 'more-group', id: 'group-other' }, 'Other'),
    moreRow('report.html', 'report-link', 'printer', 'indigo', 'Printable report', 'Every entry with photos · Print → “Save as PDF”'),
    moreRow('#/export/settings', 'more-settings', 'list', 'slate', 'Settings', 'Appearance, weather, home screen, words explained, quick tour'),
    el(
      'p',
      { class: 'small muted footnote' },
      persisted
        ? '✓ Chrome has agreed to keep this data (persistent storage).'
        : 'Tip: install the app to your home screen so Chrome is less likely to clear its storage.',
      el('br'),
      '⚠️ Clearing Chrome’s site data or "storage" for this app deletes the whole logbook. Keep backups!'
    ),
    el('p', { class: 'small muted footnote' }, `${APP_NAME} · ${sync.getStatus().state === 'off' || sync.getStatus().state === 'unconfigured' ? 'everything stays on this phone' : 'synced through your own Google Drive'}`),
    el('p', { class: 'small muted footnote app-version', id: 'app-version' }, `Version ${sync.APP_VERSION}`)
  );
  foldMoreCards(app);
}

// v15.20: More → Settings (#/export/settings): the things you set once.
async function renderSettings() {
  // Read the logbook first like every other screen, so a slower screen
  // still drawing from just before can't land on top of this one.
  await db.getAllEntries();
  const cardHead = (glyph, tone, title) => el('div', { class: 'card-head' }, el('div', { class: 'card-head-title' }, el('span', { class: 'badge badge-md', 'data-tone': tone }, icon(glyph)), el('h2', { class: 'card-title' }, title)));
  const theme = getTheme();
  const themeBtn = (value, glyph, label) =>
    el('button', { type: 'button', class: 'seg-btn' + (theme === value ? ' active' : ''), 'aria-pressed': String(theme === value), id: `theme-${value}`,
      onclick: () => { setTheme(value); keepPlace('appearance-card', () => renderSettings()); } }, icon(glyph, 16), label);
  const tidy = prefs.homeTidy();
  fill(app,
    screenHead('Settings', { back: { href: '#/export', label: 'More' }, sub: 'Things you set once, on this phone' }),
    el('section', { class: 'card', id: 'appearance-card' },
      cardHead('sun', 'amber', 'Appearance'),
      el('div', { class: 'seg seg-full', role: 'group', 'aria-label': 'Theme' }, themeBtn('system', 'auto', 'Auto'), themeBtn('light', 'sun', 'Light'), themeBtn('dark', 'moon', 'Dark')),
      el('button', { type: 'button', class: 'btn link-btn', id: 'tour-again', onclick: () => { try { localStorage.removeItem('hearthbook.toured'); } catch {} location.hash = prefs.homeTidy() ? '#/export' : '#/home'; } }, 'Show the quick tour again')),
    el('section', { class: 'card', id: 'weather-card' },
      cardHead('cloud', 'indigo', 'Weather'),
      el('p', { id: 'weather-what' }, 'Show the real weather and night sky over the house.'),
      el('label', { class: 'check-row', id: 'weather-row' },
        el('input', { type: 'checkbox', id: 'weather-on', checked: weather.enabled(), onchange: (ev) => { weather.setEnabled(ev.currentTarget.checked); } }),
        el('span', {}, el('strong', {}, 'Weather on the house picture'))),
      weatherPlaceBox(),
      el('p', { class: 'small muted', id: 'weather-privacy' }, 'Your area is set on this phone only. Your address is never sent.')),
    el('section', { class: 'card', id: 'home-screen-card' },
      cardHead('home', 'slate', 'Home screen'),
      el('label', { class: 'check-row', id: 'home-tidy-row' },
        el('input', { type: 'checkbox', id: 'home-tidy', checked: tidy, onchange: (ev) => { prefs.setHomeTidy(ev.currentTarget.checked); keepPlace('home-tidy-row', renderSettings); } }),
        el('span', {}, el('strong', {}, 'Tidy home screen'), el('span', { class: 'small muted' }, ' Spending, readings and charts fold into one “Money & energy” card. Untick to show everything on the home screen like before.'))),
      el('p', { class: 'small', id: 'home-edit-hint' }, 'To show, hide or reorder sections, tap ', el('strong', {}, 'Edit'), ' beside the sections on ', el('a', { href: '#/home' }, 'Home'), '.')),
    el('a', { class: 'card more-row', href: '#/upcoming/reminders', id: 'settings-reminders' },
      el('span', { class: 'badge badge-md', 'data-tone': 'rose' }, icon('clock')),
      el('span', { class: 'more-row-text' }, el('strong', {}, 'Phone reminders'), el('span', { class: 'small muted' }, prefs.remindersOn() ? 'On · set on the Coming up page' : 'Off · turn on from the Coming up page')),
      icon('chevron', 18)),
    el('a', { class: 'card more-row', href: '#/glossary', id: 'more-glossary' },
      el('span', { class: 'badge badge-md', 'data-tone': 'sky' }, icon('book')),
      el('span', { class: 'more-row-text' }, el('strong', {}, 'Words explained'), el('span', { class: 'small muted' }, 'Mortgage, electricity and house words in plain English')),
      icon('chevron', 18)),
    el('p', { class: 'small muted footnote app-version' }, `Version ${sync.APP_VERSION}`));
  foldMoreCards(app);
}

// v15.18: every card on More keeps its status line (green when all is well)
// and its buttons; the explaining goes behind a “How it works” button,
// closed by default. Warnings and errors stay visible. Ids are kept, so
// code that updates a paragraph still finds it.
const KEEP_OPEN = /(^|\s)(ok|old|warn|warning|error|bad|alert|status|last-backup|reminders-status|sync-status)(\s|$)/;
function foldCard(card) {
  if (card.querySelector(':scope > .how-body')) return;
  const notes = [...card.querySelectorAll('p')].filter((p) => !p.closest('.how-body, .reminder-dates, .seg, label, .remind-nudge')
    && !KEEP_OPEN.test(p.className) && !/status|last-backup|sync-msg/.test(p.id || '') && !/sync-msg/.test(p.className) && !['status', 'alert'].includes(p.getAttribute('role')) && !p.closest('.sync-photo-access') && !/place-text/.test(p.id || '') && !p.querySelector('button, a, input, select')
    && p.hidden !== true && (p.textContent || '').trim().length > 0);
  // v15.19: a card's own "How it works ›" drop-down (Drive sync) joins the
  // fold, so there's one "How it works" per card, not two.
  const howDetails = [...card.querySelectorAll('details')].filter((x) => !x.closest('.how-body') && /^How it works/.test((x.querySelector('summary')?.textContent || '').trim()));
  if (!notes.length && !howDetails.length) return;
  // v15.19: a stable id per card (its id, else its title), so an open fold
  // stays open when More redraws (e.g. after a sync).
  const key = card.id || (card.querySelector('.card-title')?.textContent || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'card';
  const id = `how-${key}`;
  const open = openFolds.has(id);
  const body = el('div', { class: 'how-body', id, hidden: !open });
  const btn = el('button', { type: 'button', class: 'btn link-btn quiet small how-toggle how-it-works', 'aria-expanded': String(open), 'aria-controls': id, onclick: () => {
    body.hidden = !body.hidden; if (body.hidden) openFolds.delete(id); else openFolds.add(id);
    btn.setAttribute('aria-expanded', String(!body.hidden)); btn.textContent = body.hidden ? 'How it works' : 'Hide how it works';
  } }, open ? 'Hide how it works' : 'How it works');
  for (const p of notes) body.appendChild(p);
  for (const x of howDetails) { body.append(...[...x.childNodes].filter((n) => n.nodeName !== 'SUMMARY')); x.remove(); }
  card.append(btn, body);
}
function foldMoreCards(root) {
  root.querySelectorAll('section.card').forEach(foldCard);
  // Cards that redraw themselves (Drive sync) fold again after each redraw.
  root.querySelectorAll('section.card').forEach((card) => {
    if (card.__foldObs) return;
    const obs = new MutationObserver(() => { if (!card.isConnected) { obs.disconnect(); return; } if (!card.querySelector(':scope > .how-body')) foldCard(card); });
    obs.observe(card, { childList: true });
    card.__foldObs = obs;
  });
}

// ---------------------------------------------------------------------
// REMINDERS (v15.1): standalone reminders, e.g. "Test smoke alarms" every
// month. Stored as a Jobs entry with a `reminder` object (reminderlogic.js)
// so backups, sync and older versions carry them unchanged.
// #/reminder = new, #/reminder/p:<preset> = new from a quick pick,
// #/reminder/<id> = edit.
// ---------------------------------------------------------------------
async function reminderDone(e) {
  const saved = rem.markDone(e, todayISO());
  await db.saveEntry(saved);
  sync.recordSave(saved.id);
  toast(saved.dueDate ? `Done · next due ${niceDate(saved.dueDate)}` : 'Done', async () => { await restoreEntry(e, 'Undone'); holdScroll = true; try { await render(); } finally { holdScroll = false; } });
  return saved;
}

const REPEAT_CHOICES = [['0', 'One-off (no repeat)'], ['1:month', 'Every month'], ['3:month', 'Every 3 months'], ['6:month', 'Every 6 months'], ['1:year', 'Every year'], ['custom', 'Custom…']];

async function renderReminderForm(arg) {
  const editing = arg && !arg.startsWith('p:') ? await db.getEntry(arg) : null;
  if (arg && !arg.startsWith('p:') && !rem.isReminder(editing)) { location.replace('#/reminder'); return; }
  const pre = arg && arg.startsWith('p:') ? rem.preset(arg.slice(2)) : null;
  const r = editing ? editing.reminder : pre ? { every: pre.every, unit: pre.unit, early: null } : { every: 0, unit: null, early: null };
  const e = editing || { title: pre ? pre.title : '', dueDate: '', notes: pre ? pre.notes : '', room: '' };
  const field = (label, input, hint) => el('label', { class: 'field' }, el('span', { class: 'label' }, label), input, hint ? el('span', { class: 'hint' }, hint) : null);
  const repKey = !rem.repeats(r) ? '0' : REPEAT_CHOICES.some(([k]) => k === `${r.every}:${r.unit}`) ? `${r.every}:${r.unit}` : 'custom';
  const form = el('form', { class: 'form', id: 'reminder-form', novalidate: true });
  const custom = el('div', { class: 'row', id: 'repeat-custom', hidden: repKey !== 'custom' || undefined },
    field('Every', el('input', { name: 'every', type: 'number', min: '1', max: '99', inputmode: 'numeric', value: rem.repeats(r) ? String(r.every) : '2' })),
    field('Unit', el('select', { name: 'unit' }, rem.UNITS.map((u) => el('option', { value: u, selected: (rem.repeats(r) ? r.unit : 'month') === u }, u + 's')))));
  const allEntries = await db.getAllEntries();
  const names = rooms.roomList(await rooms.getStored(), allEntries);
  if (e.room && !names.some((n) => rooms.sameRoom(n, e.room))) names.push(e.room);
  addTo(form,
    el('header', { class: 'form-head' },
      el('a', { class: 'back', href: editing ? `#/view/${editing.id}` : '#/new', onclick: (ev) => { ev.preventDefault(); history.back(); } }, icon('back', 20), 'Back'),
      el('div', { class: 'form-title' }, el('span', { class: 'badge badge-md', 'data-tone': 'amber' }, icon('bell', 22)), el('h1', { class: 'screen-title' }, editing ? 'Edit reminder' : 'New reminder'))),
    !editing ? el('div', { class: 'preset-picks', id: 'reminder-presets' },
      el('span', { class: 'label' }, 'Quick picks (optional)'),
      el('div', { class: 'preset-row' }, rem.PRESETS.map((p) => el('a', { class: 'tab preset' + (pre && pre.key === p.key ? ' active' : ''), href: `#/reminder/p:${p.key}`, 'data-preset': p.key, onclick: (ev) => { ev.preventDefault(); location.replace(`#/reminder/p:${p.key}`); } }, p.title)))) : null,
    field('What', el('input', { name: 'title', value: e.title || '', autocomplete: 'off', placeholder: 'e.g. Test smoke alarms', required: true })),
    field(editing ? 'Next due' : 'First due', el('input', { name: 'dueDate', type: 'date', value: (e.dueDate || '').slice(0, 10) || (editing ? '' : todayISO()) })),
    field('Repeat', el('select', { name: 'repeat', id: 'repeat-select', onchange: (ev) => { custom.hidden = ev.target.value !== 'custom'; } }, REPEAT_CHOICES.map(([k, l]) => el('option', { value: k, selected: k === repKey }, l))),
      'When you mark a repeating reminder done, it moves on to the next date.'),
    custom,
    field('Phone reminder', el('select', { name: 'early', id: 'early-select' },
      rem.EARLY.map((n) => el('option', { value: n ? String(n) : '', selected: (r.early || null) === n }, n ? `Also ${rem.earlyText(n)}` : '30 days, 7 days and on the day'))),
      native.nativeEarly() ? 'The phone reminds you 30 days and 7 days before, and on the day, plus the extra one if you pick it, every morning even when Hearth is closed.'
        : native.active() ? 'The phone reminds you 30 days and 7 days before, and on the day. The extra one shows when you open Hearth (the updated Android app sends it in the morning too).'
        : 'The phone reminds you 30 days and 7 days before, and on the day. An extra early alert shows when you open Hearth.'),
    field('Room (optional)', el('select', { name: 'room', id: 'reminder-room' }, el('option', { value: '' }, 'No room'), names.map((n) => el('option', { value: n, selected: Boolean(e.room) && rooms.sameRoom(n, e.room) }, n)))),
    field('Notes (optional)', el('textarea', { name: 'notes', rows: '3', placeholder: 'Who to call, what to check…' }, e.notes || '')),
    el('p', { class: 'error', id: 'reminder-error', role: 'alert', hidden: true }),
    el('div', { class: 'row form-actions' },
      el('button', { type: 'submit', class: 'btn', id: 'reminder-save' }, icon('check', 20), 'Save reminder')));
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const v = (k) => String(form.elements[k].value || '').trim();
    const err = form.querySelector('#reminder-error');
    if (!v('title')) { err.textContent = 'Give the reminder a name.'; err.hidden = false; form.elements.title.focus(); return; }
    if (!/^\d{4}-\d\d-\d\d$/.test(v('dueDate'))) { err.textContent = 'Pick the date it’s due.'; err.hidden = false; return; }
    const rep = v('repeat');
    const [every, unit] = rep === 'custom' ? [v('every'), v('unit')] : rep === '0' ? [0, null] : rep.split(':');
    const now = new Date().toISOString();
    const saved = {
      photos: [], supplier: '', meterValue: null, meterUnit: '',
      ...(editing || {}),
      id: editing ? editing.id : db.newId(),
      type: 'job',
      title: v('title').slice(0, 120),
      date: editing ? editing.date : todayISO(),
      cost: null,
      dueDate: v('dueDate'),
      notes: v('notes'),
      reminder: rem.buildReminder(editing && editing.reminder, { every, unit, early: v('early') }),
      createdAt: editing ? editing.createdAt || now : now,
      updatedAt: now,
    };
    if (saved.reminder.lastDue) delete saved.reminder.lastDue; // it's active again
    if (v('room')) saved.room = rooms.cleanName(v('room')); else delete saved.room;
    await db.saveEntry(saved);
    sync.recordSave(saved.id);
    toast('Reminder saved');
    location.replace(`#/view/${saved.id}`);
  });
  fill(app, form);
  if (!editing && !pre) form.elements.title.focus();
}

function renderReminderDetail(e) {
  const r = e.reminder;
  const days = daysUntil(e.dueDate);
  const cls = days === null ? 'calm' : days < 0 ? 'expired' : days <= 30 ? 'soon' : 'calm';
  const history = (Array.isArray(r.done) ? r.done : []).slice().reverse();
  const rows = [
    ['Next due', e.dueDate ? `${niceDate(e.dueDate)} (${dueText('due', days)})` : `Done${history[0] ? ` ${niceDate(history[0].on)}` : ''}`, 'clock'],
    ['Repeats', rem.repeatText(r), 'calendar'],
    ['Phone reminder', `30 days, 7 days and on the day${r.early ? ` · also ${rem.earlyText(r.early)}` : ''}`, 'bell'],
    ['Room', e.room ? el('a', { href: `#/room/${encodeURIComponent(e.room)}`, class: 'link' }, e.room) : null, 'door'],
  ].filter(([, val]) => val);
  fill(app,
    el('a', { class: 'back', href: '#/upcoming' }, icon('back', 20), 'Coming up'),
    el('header', { class: 'detail-hero', 'data-tone': 'amber' },
      el('div', { class: 'detail-kicker' }, el('span', { class: 'kicker-link' }, el('span', { class: 'badge badge-sm', 'data-tone': 'amber' }, icon('bell', 18)), el('span', {}, 'Reminder')), e.dueDate ? el('span', { class: 'pill ' + cls }, dueText('due', days)) : el('span', { class: 'pill calm' }, 'Done')),
      el('h1', { id: 'detail-title' }, e.title),
      el('p', { class: 'detail-meta' }, rem.repeatText(r))),
    e.dueDate ? el('button', { type: 'button', class: 'btn btn-lg', id: 'reminder-done', onclick: async () => { const s = await reminderDone(e); renderReminderDetail(s); } }, icon('check', 20), rem.repeats(r) ? 'Mark done · move to next date' : 'Mark done') : null,
    el('dl', { class: 'details' }, rows.map(([k, val, g]) => el('div', { class: 'detail-row' }, el('dt', {}, icon(g, 18), k), el('dd', {}, val)))),
    e.notes ? el('section', { class: 'notes-card' }, el('h2', { class: 'card-title' }, 'Notes'), el('p', { class: 'notes' }, e.notes)) : null,
    history.length ? el('section', { class: 'card reminder-history', id: 'reminder-history' },
      el('h2', { class: 'card-title' }, `Done · ${history.length}`),
      el('ul', { class: 'plain-list' }, history.slice(0, 12).map((h) => el('li', {}, `${niceDate(h.on)}${h.due && h.due !== h.on ? ` (was due ${niceDate(h.due)})` : ''}`))),
      el('button', { type: 'button', class: 'btn link-btn small', id: 'reminder-undo', onclick: async () => { const s = rem.undoDone(e); await db.saveEntry(s); sync.recordSave(s.id); toast('Undone'); renderReminderDetail(s); } }, 'Undo last done')) : null,
    el('div', { class: 'row detail-actions' },
      el('a', { class: 'btn secondary', href: `#/reminder/${encodeURIComponent(e.id)}`, id: 'edit' }, icon('pencil', 20), 'Edit'),
      el('button', { class: 'btn danger-soft', id: 'delete', onclick: async () => {
        if (!confirm(`Delete the reminder "${e.title}"?`)) return;
        await db.deleteEntry(e.id);
        sync.recordDelete(e.id);
        toast('Deleted', async () => { await restoreEntry(e); location.hash = `#/view/${e.id}`; });
        location.replace('#/upcoming');
      } }, icon('trash', 20), 'Delete')));
}

// ---------------------------------------------------------------------
// Start-up

// ---------------------------------------------------------------------
// v15.19: folds (How it works, Show N dates) stay open across redraws of the
// same screen, and start closed again when you go to another screen.
window.addEventListener('hashchange', () => openFolds.clear());
window.addEventListener('hashchange', render);
applyBuiltinHides().finally(render);
addEventListener('hearthbook:manualchange', () => { applyBuiltinHides(); });

// Inside the installed Android app: note what its native reminders hold
// (native.js), and hand over changed dates after a tap.
native.readLaunch();
native.autoSync(() => db.getAllEntries(), () => prefs.notifiedLog());

// Reminders: check when the app opens and whenever you come back to it.
const checkReminders = () => reminders.check(() => db.getAllEntries()).catch(() => {});
setTimeout(checkReminders, 1500);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkReminders(); });
// The service worker asks us to open an entry when a reminder is tapped
// and the app was already open.
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (ev) => {
  if (ev.data && ev.data.type === 'open' && typeof ev.data.hash === 'string' && ev.data.hash.startsWith('#/')) location.hash = ev.data.hash;
});

// A light tap of the vibration motor on the main buttons (Android).
document.addEventListener('click', (ev) => {
  if (ev.target.closest && ev.target.closest('.bottom-nav a, .btn:not(.link-btn), .year-chip, .seg-btn, .section-tile, .choice, .scan-choice, .h-part, #sync-chip, .tray-chip')) haptic();
}, { passive: true });
db.requestPersistentStorage();
wireSyncChip();
sync.init();

// Register the service worker (see sw.js) so the app works offline.
// "serviceWorker in navigator" checks the browser supports it.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('Service worker failed', err));
  // v13: when a new version takes over, reload ONCE so every screen uses
  // the new files together (never half old, half new). Not on the very
  // first install, and never while you're filling in a form: it waits
  // until you leave it.
  let hadController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  const busyHash = () => /^#\/(new|edit|scan|addmanual|editmanual|findmanual|room\/.+\/add)/.test(location.hash);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // The very first install taking over isn't an update: just remember it.
    if (!hadController) { hadController = true; return; }
    if (reloading) return;
    let last = 0;
    try { last = Number(sessionStorage.getItem('hearthbook.updReload') || 0); } catch {}
    if (Date.now() - last < 15000) return; // just reloaded for an update: don't loop
    const go = () => {
      if (reloading) return;
      reloading = true;
      try { sessionStorage.setItem('hearthbook.updReload', String(Date.now())); } catch {}
      location.reload();
    };
    if (!busyHash()) return go();
    const wait = () => { if (!busyHash()) { removeEventListener('hashchange', wait); go(); } };
    addEventListener('hashchange', wait);
  });
  // A little while after start-up, ask the service worker to fetch the
  // scanner files in the background. v16.1: only on Wi-Fi or a wired
  // connection, when the phone says so (never on "data saver"); otherwise
  // the scanner downloads when you first open it (renderScan).
  const warm = () => { if (onUnmetered()) warmScanner(); };
  addEventListener('load', () => setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback(warm, { timeout: 10000 }) : warm()), 4000));
}

// =====================================================================
// v15.0: EDF usage files (usage.js does the reading and the sums).
// =====================================================================
// One card on the Electricity page: kWh per month from the EDF usage
// download, this year against last year, and an Import button. The import
// screen (#/usage) reads the file on the phone, shows what it found and what
// it would change, and only saves when you tap Save.
const kwh0 = (v) => Math.round(v).toLocaleString('en-GB');
const pct = (f) => `${Math.abs(Math.round(f * 100))}%`;
// v16.2: bills vs the usage file. Each bill's kWh (reading minus the one
// before) against the file's kWh for the same dates (billcheck.js). Flags a
// bill off by more than 15% and 25 kWh, in plain words with a link to it.
function billChecks(everything, months) {
  const cover = coverMonths(everything);
  return checkBills(usageIntervals(everything), months, (b) => billMonthKey(b, cover));
}
function billCheckBox(everything, months, { id = 'bill-check' } = {}) {
  const res = billChecks(everything, months);
  if (!res.length) return null;
  const bad = res.filter((r) => r.flagged);
  const tolText = `within ${Math.round(BILL_TOL.pct * 100)}% or ${BILL_TOL.kwh} kWh`;
  if (!bad.length) {
    return el('div', { class: 'bill-check', id },
      el('p', { class: 'small bill-check-ok', id: `${id}-ok` }, icon('check', 16),
        `Your ${res.length === 1 ? 'bill matches' : `${res.length} bills match`} the usage file (${tolText}), ${shortMonthLabel(res[0].month)}${res.length > 1 ? ` – ${shortMonthLabel(res[res.length - 1].month)}` : ''}.`));
  }
  return el('div', { class: 'bill-check', id },
    el('div', { class: 'result-box warn', id: `${id}-warn`, role: 'status' },
      el('div', { class: 'rb-head' }, icon('alert', 18), el('span', {}, `${bad.length === 1 ? '1 bill doesn’t' : `${bad.length} bills don’t`} match the usage file`)),
      el('ul', { id: `${id}-list`, class: 'small' }, bad.slice().reverse().map((r) => el('li', { 'data-bill': r.id, 'data-month': r.month },
        el('a', { href: `#/view/${encodeURIComponent(r.id)}` }, mismatchText(r, shortMonthLabel(r.month)))))),
      el('p', { class: 'rb-sub' }, `${mismatchHint}${res.length - bad.length ? ` The other ${res.length - bad.length} checked ${res.length - bad.length === 1 ? 'is' : 'are'} ${tolText}.` : ''}`)));
}

async function usageCard(everything = []) {
  const usage = await import('./usage.js'); // v16.1: loaded when needed
  const entry = await db.getEntry(usage.USAGE_ID);
  const months = usage.savedMonths(entry);
  const keys = Object.keys(months);
  const card = el('section', { class: 'card usage-card', id: 'usage-card', 'aria-labelledby': 'usage-title' });
  const head = el('div', { class: 'card-head' },
    el('div', { class: 'card-head-title' }, el('span', { class: 'badge badge-md', 'data-tone': 'amber' }, icon('chart')),
      el('div', {}, el('h2', { class: 'card-title', id: 'usage-title' }, 'Electricity use by month'),
        el('p', { class: 'card-sub', id: 'usage-sub' }, keys.length ? `From your usage file · ${usage.monthLabel(keys[0])} – ${usage.monthLabel(keys[keys.length - 1])}` : 'From a usage CSV you download from your electricity supplier'))),
    keys.length ? el('a', { class: 'btn small-btn secondary', href: '#/usage', id: 'usage-import-again' }, icon('upload', 16), 'Import') : null);
  // v15.20: nothing imported yet → no card; "Import usage" is at the top.
  if (!keys.length) return null;
  const years = usage.yearsIn(months);
  if (!state.usageYear || !years.includes(state.usageYear)) state.usageYear = years[years.length - 1];
  const body = el('div', { class: 'usage-body', id: 'usage-body' });
  const draw = () => {
    const yr = state.usageYear;
    const key = (y, m) => `${y}-${String(m).padStart(2, '0')}`;
    const bars = MON3.map((mn, i) => {
      const a = months[key(yr, i + 1)], b = months[key(yr - 1, i + 1)];
      return { key: key(yr, i + 1), label: mn.slice(0, 1), short: mn, title: `${MONTH_LONG[i]} ${yr}`, value: a ? a.kwh : 0, compare: b ? b.kwh : null, compareTitle: `${MONTH_LONG[i]} ${yr - 1}`,
        muted: !a, partial: Boolean(a && a.partial), partialNote: a && a.partial ? 'so far' : '' };
    });
    const yoy = usage.yearOnYear(months, yr);
    const soFar = bars.find((b) => b.partial);
    const yoyLine = yoy
      ? el('p', { class: 'usage-yoy', id: 'usage-yoy' },
          el('strong', {}, `${yoy.label} ${yr}: ${kwh0(yoy.now)} kWh`),
          ' · ',
          el('span', { class: 'yoy ' + (yoy.now > yoy.then ? 'up' : 'down') }, `${yoy.now > yoy.then ? '▲' : '▼'} ${pct(yoy.change)} ${yoy.now > yoy.then ? 'more' : 'less'}`),
          ` than ${yoy.label} ${yr - 1} (${kwh0(yoy.then)} kWh)`,
          yoy.costNow != null ? el('span', { class: 'small muted usage-yoy-cost', id: 'usage-yoy-cost' }, ` · cost ${money(yoy.costNow)} vs ${money(yoy.costThen)}`) : null)
      : el('p', { class: 'usage-yoy small muted', id: 'usage-yoy' }, `No full months in both ${yr} and ${yr - 1} to compare yet.`);
    const rowsK = bars.map((b, i) => i).filter((i) => months[key(yr, i + 1)] || months[key(yr - 1, i + 1)]);
    const hasCost = rowsK.some((i) => (months[key(yr, i + 1)] || {}).cost != null);
    const cell = (m) => (m ? `${kwh0(m.kwh)}${m.partial ? '*' : ''}` : '–');
    const table = el('table', { class: 'mtable usage-table', id: 'usage-table' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Month'), el('th', {}, `${yr} kWh`), el('th', {}, `${yr - 1} kWh`), el('th', {}, 'Change'), hasCost ? el('th', { class: 'usage-cost-col' }, `${yr} cost`) : null)),
      el('tbody', {}, rowsK.map((i) => {
        const a = months[key(yr, i + 1)], b = months[key(yr - 1, i + 1)];
        const ch = a && b && !a.partial && !b.partial && b.kwh ? (a.kwh - b.kwh) / b.kwh : null;
        return el('tr', { class: a && a.partial ? 'est' : '' }, el('td', {}, MONTH_LONG[i]), el('td', {}, cell(a)), el('td', {}, cell(b)),
          el('td', { class: ch == null ? '' : ch > 0 ? 'bad' : 'good' }, ch == null ? '' : `${ch > 0 ? '+' : '−'}${pct(ch)}`),
          hasCost ? el('td', { class: 'usage-cost-col' }, a && a.cost != null ? money(a.cost) : '–') : null);
      })),
      yoy ? el('tfoot', {}, el('tr', { class: 'mtotal' }, el('td', {}, `${yoy.label}`), el('td', {}, kwh0(yoy.now)), el('td', {}, kwh0(yoy.then)), el('td', { class: yoy.now > yoy.then ? 'bad' : 'good' }, `${yoy.now > yoy.then ? '+' : '−'}${pct(yoy.change)}`), hasCost ? el('td', { class: 'usage-cost-col' }, yoy.costNow != null ? money(yoy.costNow) : '') : null)) : null);
    fill(body,
      years.length > 1 ? (() => { const p = yearPicker('usage-years', years, yr, (y) => { state.usageYear = y; keepPlace('usage-years', draw); }, '', { newestFirst: true }); p.querySelector('[data-year="0"]')?.remove(); return p; })() : null,
      yoyLine,
      el('div', { class: 'usage-split' },
        el('div', { class: 'usage-chart-wrap' },
          barChart(bars, { height: 130, format: (v) => kwh0(v), describe: (b, v) => `${b.title}${b.partial ? ' (so far)' : ''}: ${kwh0(v)} kWh; ${b.compareTitle}: ${b.compare == null ? 'no data' : kwh0(b.compare) + ' kWh'}` }),
          el('p', { class: 'chart-legend', id: 'usage-legend' }, el('i', { class: 'lg-now' }), String(yr), el('i', { class: 'lg-then' }), String(yr - 1),
            soFar ? el('span', { class: 'lg-part-wrap' }, el('i', { class: 'lg-part' }), `${soFar.short} so far`) : null)),
        el('div', { class: 'usage-table-wrap' }, table,
          soFar ? el('p', { class: 'small muted' }, '* part of the month so far (not compared)') : null)));
  };
  draw();
  const check = billCheckBox(everything, months);
  const last = entry.usage && Array.isArray(entry.usage.imports) && entry.usage.imports.length ? entry.usage.imports[entry.usage.imports.length - 1] : null;
  return fill(card, head, body, check,
    el('p', { class: 'small muted usage-foot', id: 'usage-foot' },
      last && last.at ? `Last imported ${new Date(last.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}. ` : '',
      'These are figures from the usage file; your bills above stay as they are. ',
      el('button', { type: 'button', class: 'link-btn usage-remove', id: 'usage-remove', onclick: async () => {
        if (!confirm('Remove the imported usage months? Your bills aren’t touched. You can import the file again any time.')) return;
        await db.deleteEntry(usage.USAGE_ID);
        sync.recordDelete(usage.USAGE_ID);
        toast('Usage months removed');
        redrawInPlace('usage-card');
      } }, 'Remove usage data')));
}

async function renderUsageImport() {
  const usage = await import('./usage.js'); // v16.1: loaded when needed
  const everything = await db.getAllEntries();
  const entry = await db.getEntry(usage.USAGE_ID);
  const saved = usage.savedMonths(entry);
  const input = el('input', { type: 'file', id: 'usage-file', accept: '.csv,text/csv,text/plain,application/vnd.ms-excel', multiple: true, hidden: true });
  const out = el('div', { id: 'usage-preview', 'aria-live': 'polite' });
  const pickBtn = el('button', { type: 'button', class: 'btn', id: 'usage-pick', onclick: () => input.click() }, icon('upload', 18), 'Choose usage file');
  input.addEventListener('change', async () => {
    const files = [...input.files];
    input.value = '';
    if (!files.length) return;
    const parsed = [], problems = [];
    for (const f of files) {
      try {
        if (f.size > 25 * 1024 * 1024) throw new usage.UsageFileError('That file is too big to be a usage download.');
        if (/\.(xlsx|xls|pdf|json|zip)$/i.test(f.name)) throw new usage.UsageFileError(`“${f.name}” isn’t a CSV file. When you download your usage, pick CSV (not Excel or PDF).`);
        parsed.push({ name: f.name, p: usage.parseUsageCSV(await f.text()) });
      } catch (err) {
        problems.push({ name: f.name, message: err instanceof usage.UsageFileError ? err.message : 'That file could not be read.' });
      }
    }
    showPreview(parsed, problems);
  });
  const showPreview = (parsed, problems) => {
    const errBox = problems.length ? el('div', { class: 'card usage-error', id: 'usage-error', role: 'alert' },
      el('p', { class: 'error' }, problems.length === 1 && !parsed.length ? 'That file wasn’t recognised' : `${problems.length} file${problems.length === 1 ? '' : 's'} not recognised`),
      problems.map((x) => el('p', { class: 'small' }, el('strong', {}, x.name), ': ', x.message))) : null;
    if (!parsed.length) { fill(out, errBox); return; }
    const all = usage.combineParsed(parsed.map((x) => x.p));
    const plan = usage.planMerge(saved, all.months);
    const keys = Object.keys(all.months);
    const total = keys.reduce((t, k) => t + all.months[k].kwh, 0);
    const costs = keys.filter((k) => all.months[k].cost != null);
    const totalCost = costs.reduce((t, k) => t + all.months[k].cost, 0);
    // Months your bills (meter readings) also cover: nothing on them changes.
    const billMonths = new Set();
    for (const y of new Set(keys.map((k) => Number(k.slice(0, 4))))) for (const m of monthlyUsage(everything, y)) if (m.days > 0) billMonths.add(m.key);
    const alsoBills = keys.filter((k) => billMonths.has(k));
    const partial = keys.filter((k) => all.months[k].partial);
    const status = (k) => (plan.added.includes(k) ? ['new', 'New'] : plan.updated.includes(k) ? ['update', 'Update'] : plan.same.includes(k) ? ['same', 'Already saved'] : ['kept', 'Kept yours']);
    const toSave = plan.added.length + plan.updated.length;
    const kinds = all.kinds.map(usage.kindLabel).join(' + ');
    fill(out, errBox, el('section', { class: 'card usage-preview', id: 'usage-preview-card' },
      el('div', { class: 'card-head' }, el('div', { class: 'card-head-title' }, el('span', { class: 'badge badge-md', 'data-tone': 'amber' }, icon('check')),
        el('div', {}, el('h2', { class: 'card-title' }, 'Check before saving'), el('p', { class: 'card-sub' }, parsed.map((x) => x.name).join(', '))))),
      all.fuel === 'gas' ? el('p', { class: 'warn-text small', id: 'usage-gas' }, 'This looks like a gas file. Hearth will show it as electricity, so only save it if that’s right.') : null,
      el('div', { class: 'usage-facts' },
        el('div', { class: 'stat-card' }, el('span', { class: 'stat-label' }, 'Months found'), el('strong', { class: 'stat-value', id: 'usage-months-found' }, String(keys.length)), el('span', { class: 'small muted' }, `${usage.monthLabel(all.from)} – ${usage.monthLabel(all.to)}`)),
        el('div', { class: 'stat-card' }, el('span', { class: 'stat-label' }, 'Total'), el('strong', { class: 'stat-value', id: 'usage-total' }, `${kwh0(total)} kWh`), el('span', { class: 'small muted' }, costs.length ? `${money(totalCost)} on the file’s figures` : 'no cost in the file')),
        el('div', { class: 'stat-card' }, el('span', { class: 'stat-label' }, 'Will save'), el('strong', { class: 'stat-value', id: 'usage-to-save' }, `${toSave} month${toSave === 1 ? '' : 's'}`),
          el('span', { class: 'small muted', id: 'usage-overlap' }, [plan.added.length ? `${plan.added.length} new` : '', plan.updated.length ? `${plan.updated.length} updated` : '', plan.same.length ? `${plan.same.length} already saved` : '', plan.kept.length ? `${plan.kept.length} kept` : ''].filter(Boolean).join(' · ')))),
      el('ul', { class: 'usage-notes small' },
        el('li', {}, `Read as ${kinds} (${all.rows.toLocaleString('en-GB')} row${all.rows === 1 ? '' : 's'})${all.kinds.includes('halfhourly') || all.kinds.includes('daily') ? ', added up into calendar months' : ''}.`),
        plan.same.length || plan.updated.length || plan.kept.length ? el('li', { id: 'usage-overlap-note' }, `Overlaps what’s saved: ${plan.same.length ? `${plan.same.length} month${plan.same.length === 1 ? '' : 's'} the same (skipped, no duplicates)` : ''}${plan.same.length && (plan.updated.length || plan.kept.length) ? '; ' : ''}${plan.updated.length ? `${plan.updated.map((k) => usage.monthLabel(k)).join(', ')} will be updated from this file` : ''}${plan.kept.length ? `${plan.updated.length ? '; ' : ''}${plan.kept.map((k) => usage.monthLabel(k)).join(', ')} kept (what’s saved covers more of the month)` : ''}.`) : el('li', { id: 'usage-overlap-note' }, 'Nothing saved yet overlaps these months.'),
        partial.length ? el('li', {}, `${partial.map((k) => usage.monthLabel(k)).join(', ')} ${partial.length === 1 ? 'is' : 'are'} only part of the month (so far), so ${partial.length === 1 ? 'it isn’t' : 'they aren’t'} compared with last year.`) : null,
        all.skippedEmpty.length ? el('li', { id: 'usage-skipped' }, `${all.skippedEmpty.length} month${all.skippedEmpty.length === 1 ? '' : 's'} with 0 kWh left out (${usage.monthLabel(all.skippedEmpty[0])}${all.skippedEmpty.length > 1 ? ` – ${usage.monthLabel(all.skippedEmpty[all.skippedEmpty.length - 1])}` : ''}), probably before your supply started.`) : null,
        alsoBills.length ? el('li', { id: 'usage-bills-note' }, `Your bills also cover ${alsoBills.length} of these months. They stay exactly as they are; the file’s figures are shown separately.`) : null,
        all.badRows ? el('li', {}, `${all.badRows} row${all.badRows === 1 ? '' : 's'} without a date or kWh skipped.`) : null),
      billCheckBox(everything, plan.months || all.months, { id: 'usage-preview-check' }), // v16.2
      el('table', { class: 'mtable usage-table', id: 'usage-preview-table' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Month'), el('th', {}, 'kWh'), el('th', {}, 'Cost'), el('th', {}, ''))),
        el('tbody', {}, [...keys].reverse().map((k) => {
          const m = all.months[k], [cls, label] = status(k);
          return el('tr', { class: m.partial ? 'est' : '' }, el('td', {}, usage.monthLabel(k)), el('td', {}, `${kwh0(m.kwh)}${m.partial ? '*' : ''}`), el('td', {}, m.cost != null ? money(m.cost) : '–'), el('td', {}, el('span', { class: `pill usage-pill ${cls}` }, label)));
        }))),
      el('div', { class: 'usage-actions' },
        el('button', { type: 'button', class: 'btn', id: 'usage-save', disabled: !toSave, onclick: async (ev) => {
          ev.currentTarget.disabled = true;
          const fresh = await db.getEntry(usage.USAGE_ID); // in case sync brought months meanwhile
          const merged = usage.planMerge(usage.savedMonths(fresh), all.months);
          const at = new Date().toISOString();
          const saved2 = usage.usageEntry(fresh, merged.months, { at, kind: all.kinds.join('+'), months: keys.length, added: merged.added.length, updated: merged.updated.length }, at);
          await db.saveEntry(saved2);
          sync.recordSave(saved2.id);
          toast(`${merged.added.length + merged.updated.length} month${merged.added.length + merged.updated.length === 1 ? '' : 's'} saved`);
          location.hash = '#/list/meter';
          setTimeout(() => document.getElementById('usage-card')?.scrollIntoView({ block: 'start' }), 400);
        } }, toSave ? `Save ${toSave} month${toSave === 1 ? '' : 's'}` : 'Nothing new to save'),
        el('button', { type: 'button', class: 'btn secondary', id: 'usage-other', onclick: () => input.click() }, 'Pick a different file'))));
  };
  fill(app,
    screenHead('Import usage', { back: { href: '#/list/meter', label: 'Electricity' }, sub: 'Monthly kWh from a usage CSV from your electricity supplier' }),
    el('section', { class: 'card usage-how', id: 'usage-how' },
      el('ol', { class: 'usage-steps small' },
        el('li', {}, 'On your electricity account (website or app), go to your usage and choose to download it.'),
        el('li', {}, 'Pick CSV. Monthly, daily or half-hourly all work (half-hourly is added up into days and months).'),
        el('li', {}, 'Choose the file here. You can pick several files at once, e.g. one per year.')),
      el('p', { class: 'small muted' }, 'The file is read on this device only. Months already saved aren’t duplicated; you’ll see what changes before anything is saved.'),
      pickBtn, input),
    out);
}

// Every save toast follows an awaited committed transaction. Catch quota
// rejections from secondary controls as well, without claiming success.
addEventListener('unhandledrejection', (event) => {
  const err = event.reason;
  if (db.isStorageError(err)) {
    event.preventDefault();
    alert(db.storageError(err).message);
  }
});
