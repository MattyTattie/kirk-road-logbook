# Hearth — how it works

(The app was called **Hearthbook** until v14.1. Only the name on screen
changed: the Drive folders, `hearthbook-sync.json`, the cache names, the
backup format and the web address still say hearthbook / kirk-road-logbook.)

*(Formerly "Kirk Road Logbook". Only the look and name changed: your data,
the database and the backup file format are exactly the same, so old
backups restore as before.)*

A beginner's guide to this little app: what each file does, how your data
moves around, and how to change things.

> ⚠️ **The most important bit first: BACK UP.**
> Your logbook lives **only on your phone**, inside Chrome's storage. If you
> clear Chrome's *site data* / *storage* for this app (Settings → Apps →
> Chrome → Storage → Clear, or Chrome → Settings → Site settings → All sites →
> Clear & reset), uninstall Chrome, or lose the phone, **the logbook is gone**.
> Tap **Backup** (bottom bar) **→ Download backup file** regularly (the app nags you after
> 30 days) and copy that file somewhere else — email it to yourself or put it
> on Google Drive. "Clear cache" alone is usually safe; "Clear storage/data" is not.

---

## 1. What kind of app is this?

It's a **Progressive Web App (PWA)**: an ordinary website (HTML, CSS and
JavaScript) that Chrome lets you *install* like an app. Once installed it
gets its own icon, opens full-screen without the address bar, and works
with no internet connection. There's no server, no account and no cloud —
nothing you type ever leaves the phone (unless you send a backup file yourself).

No frameworks, no "build step": the files you see are exactly the files
the browser runs. Change a file, reload, and you see the change.

## 2. The files

| File | What it does |
|------|--------------|
| `index.html` | The single page of the app. Nearly empty: a slim top bar, a `<main>` box that the JavaScript fills in, and the bottom navigation bar. |
| `styles.css` | All the looks: colours (light **and** dark), type, cards, tap-friendly buttons, animations. Colours are variables at the top (`--brand`, `--bg` …). |
| `js/config.js` | **The app's name and your home's label** (`APP_NAME`, `ADDRESS` = `'My home'` by default). Rename the app here. |
| `js/sections.js` | **The list of sections** (Jobs, Receipts, Warranties, Electricity bills, Insurance) with their icon and colour, plus settings like "60 days counts as soon". Start here when you want to change things. |
| `js/app.js` | The main program. Draws each screen (welcome, dashboard, list, add/edit form, detail, backup & settings) and reacts to taps. |
| `js/stats.js` | The sums behind the dashboard: spend this year, monthly spend, next due item, meter usage per day, energy bills. |
| `js/charts.js` | Tiny SVG bar charts and sparklines, drawn by our own code (no chart library, nothing downloaded, works offline). |
| `js/periodcard.js` | The swipeable detail card under the meter chart and the dashboard spending chart (see section 4b). |
| `js/scan.js` | **Scan receipt or bill**: opens a PDF (pdf.js) or reads a photo with OCR (Tesseract). Only loaded when you open the scanner. |
| `js/tariff.js` | Unit rates (pence per kWh) and standing charges (pence a day): reads them from bill notes and from what you type in the meter form. Small, so the main screens use it without loading the scanner. |
| `js/parse.js` | Turns the scanned text into title, date, total, supplier and, for energy bills, the period and meter readings. Plain JavaScript, no browser needed (so it can be tested with Node). |
| `js/sync.js` | **Optional Google Drive sync**: merges this phone's entries with the shared folder, entry by entry (section 9). Does nothing while sync is off. |
| `js/gdrive.js` | Google sign-in, Drive file calls and the Google file picker. Google's scripts are only loaded once you tap Connect. |
| `vendor/` | The two bundled libraries for the scanner, with their licences (see section 4c). Nothing is fetched from the internet. |
| `js/icons.js` | The line icons, as plain SVG path strings. |
| `js/prefs.js` | **Settings for this phone only** (in `localStorage`, never in backups or sync): which sections are hidden and their order, reminders on/off and which reminders were already shown, and whether the quick tour was seen. |
| `js/house.js` | The **house picture** on the home screen: an SVG drawing whose sky, window glow and roof flag follow your data. |
| `js/homeui.js` | Home-screen parts: the house card, *Ask Hearth*, the quick tour, the editable section tiles, and the Settings cards for sections and reminders. |
| `js/search.js` | **Ask Hearth**: searching every entry on the phone, with small typos allowed and simple questions ("when does the car insurance renew?"). Plain JavaScript, tested with Node. |
| `js/reminders.js` | Reminder notifications for renewals, warranties and jobs due within 30 days. |
| `js/motion.js` | Small animations: totals counting up, screen transitions, light vibration on taps. All switched off when the phone asks for reduced motion. |
| `js/theme.js` | Light / Dark / Auto appearance (remembered in `localStorage`). |
| `fonts/inter-latin.woff2` | The Inter typeface (Latin letters only, ~31 KB, WOFF2 since v16.1; the older `inter-latin.woff` is kept in the folder but no longer used or precached), stored with the app so it works offline. Licence: SIL Open Font License, see `fonts/LICENSE-Inter.txt`. |
| `js/db.js` | Saves and loads entries in **IndexedDB**, the phone's built-in browser database. |
| `js/photos.js` | Shrinks photos to max 1600 px JPEG before saving, and converts photos to/from text for backups. |
| `js/backup.js` | Creates the backup `.json` file and restores from one. |
| `js/utils.js` | Small helpers: building page elements safely, £ formatting, dates, "expires in X days". |
| `report.html`, `report.css`, `js/report.js` | The printable report. The Print button calls `window.print()`; choose **Save as PDF** as the printer. |
| `manifest.json` | The **web app manifest**: name, icons, colours, start page. This is what makes Chrome offer "Install app". |
| `sw.js` | The **service worker**: keeps a copy of the app's files so it opens offline. |
| `icons/` | App icon: `icon.svg` (master + favicon) and PNGs (192 px, 512 px, and a "maskable" one Android can crop into a circle). All made by `make_icons.py` from the SVG. |
| `tests/` | `test_app.py` (end-to-end test), `test_upgrade.py` (old app's data → new app), `scan_accuracy.mjs` (how well the scanner reads real bills), `test_sync.py` + `fake_drive.py` (two phones syncing through a pretend Google Drive), `sync_plan.mjs` (the merge rules), `test_insurance.py` (Insurance, unit rates, year pickers, the EDF gap-fill backup, older app versions), `tariff_parse.mjs` (reading rate lines), `test_foreign_receipt.py` + `lpa-airport-receipt.jpg` (a holiday receipt in euros), `v14_2_units.mjs` + `samples/scs-sofa-order-redacted.txt` (a real order form with the customer details made up), `test_v10.py` (house picture, Ask, tour, customising sections, reminders, share target, motion), `search.mjs` and `reminders_house.mjs` (search, reminder and house-picture rules), `screenshots.py`, `screenshots_cards.py` and `make_comparison.py` (phone screenshots), plus made-up sample documents `demo-receipt.png`, `demo-bill.pdf` and `demo-bill-e7.pdf` (a day/night bill with a price change; `make_e7_bill.py` makes it). See section 7. |

## 3. The three magic ingredients

**IndexedDB (your data).** Every website gets its own small private
database inside the browser. We keep two "stores" (like spreadsheet tabs):
`entries` (one record per job/receipt/etc., photos included as image
"Blobs") and `meta` (little settings, like when you last backed up). It
survives restarts, but belongs to *this Chrome on this phone* and *this web
address* — open the app from a different address and you get a different,
empty database.

**The manifest (installable).** `index.html` links to `manifest.json`. When
Chrome sees a manifest with a name, icons and a start page, *and* a service
worker, *and* the page is served securely (HTTPS or `localhost`), it offers
**Install app / Add to Home screen**.

**The service worker (offline).** `sw.js` is a script Chrome keeps running
in the background for this app. Every time the app asks for one of its
files, the service worker answers from its saved copy (the "cache") first.
So after the first visit, the app opens even with no signal. It caches the
app's *code*, not your data (that's in IndexedDB).

## 4. How data flows

```
 You tap Save on the form
        │
        ▼
 app.js  ── reads the boxes, checks them (title? valid £?)
        │   photos were already shrunk by photos.js when you picked them
        ▼
 db.js   ── saveEntry(entry)  →  IndexedDB on the phone
        │
        ▼
 app.js  ── changes the address to #/view/<id> → draws the detail screen
```

An entry looks like this (photos are image Blobs):

```js
{
  id: "6f1c…", type: "warranty", title: "Worcester boiler",
  date: "2024-11-01", cost: 2400, supplier: "Screwfix", notes: "Serial 12345",
  dueDate: "2026-11-01", meterValue: null, meterUnit: "",
  photos: [{ id: "…", blob: <JPEG> }],
  createdAt: "…", updatedAt: "…"
}
```

**Screens** are chosen by the part of the address after `#`
(`#/home`, `#/list/all`, `#/new/receipt`, `#/edit/<id>`, `#/export`…).
The very first time the app opens with an empty logbook it shows a
**welcome screen**; once dismissed it's remembered (in `localStorage`, not
in your logbook data). If the phone already has entries it's skipped. When it
changes, `render()` in `app.js` draws the matching screen. That's also why
the phone's Back button works.

**Backup** (`backup.js`): reads every entry, turns each photo into base64
text, writes it all into one JSON file and downloads it. **Restore** reads
such a file, checks it, turns the text back into photos and saves the
entries. Entries with the same id are replaced; nothing else is deleted, so
restoring twice doesn't make duplicates.

## 4b. Chart detail cards

On the **Electricity** screen, tap a bar in *Daily use between readings* (or
Tab to it and press Enter/Space; the arrow keys, Home and End move along the
bars). The bar is highlighted and a card opens with that period's dates,
kWh used, average kWh a day, the bill, the **unit rate** and **standing
charge** from the bill (as billed, which for EDF is BEFORE VAT, with
what the standing charge cost for the period), the **all-in cost per kWh**
(v14.3: unit rate + standing charge ÷ kWh, plus 5% VAT for the days it
applied; for a day/night or mid-period price change, bill ÷ kWh instead), a
**VAT** line (`js/vat.js`, v14.3 wording: "Rates plus 5% VAT." before 1 Oct
2026, "No VAT (0% until 31 Mar 2027)." from 1 Oct 2026 to 31 Mar 2027, "5%
VAT added up to 30 Sep, then no VAT from 1 Oct 2026." for a period that
crosses 1 Oct), and the change from the period
before (kWh and £). The bars are named after the month each period mostly
covers (its middle day), so the 3 Sep – 3 Oct bill is "Sep". The latest
period's kWh a day is the line under the summary boxes (v14.4).

Where the rates come from: the meter form's *Tariff from the bill* fields
(filled in by the scanner, or typed: `21.074`, `Day 30.1, Night 15.2`, or
`24.51 to 13 May, 21.074 from 14 May` when the price changed part way
through). If those are empty, the app reads the bill's notes (e.g. "at
21.074p/kWh … standing 57.972p/day"). A price change shows as
`24.51p → 21.07p` with "new rate from 14 May"; day/night meters show
`Day 30.10p · Night 15.20p`. Notes like "at 20.189/21.074p" (two rates, no
dates) show as `20.19p / 21.07p`, "tariff changed in this period". If a bill is logged for that period, its photo is shown with an
**Open bill** button; if not, the card says so and offers **Add bill**.

The bill for a period is the closing reading itself if it has a cost (the
way bills are usually logged), otherwise any meter entry with a cost dated
inside the period.

Swipe the card left or right (or use the ‹ › buttons, or ←/→ while it has
focus) to move to the next or previous period. The card follows your finger,
then slides across, and the highlighted bar moves with it. It stops at the
first and last period, where that arrow is greyed out. A mostly vertical drag
still scrolls the page.

The dashboard's 12-month **Spending** chart has the same card: month total,
number of entries with a cost, change from the month before, and the three
biggest costs (tap one to open it).

**Year picker / year on year.** Both charts have chips above them:
*12 months* (or *Last 12 months* on the Electricity screen, where the years
are listed newest first: 2026, 2025, 2024) and the last three years
with data (2024, 2025, 2026). Pick a year and you get Jan–Dec bars for that
year with the same months of the year before as slim grey bars behind them.
The heading compares like with like: for this year it's January to the
current month against the same months last year. On the Electricity screen, kWh
are spread evenly over the days between two readings and added up per
calendar month (pale = no readings that month), and the card compares the
month with the same month last year. Months with no logged bill count as
£0, so gaps in the logbook (e.g. early 2025) make a year look cheaper.

## 4c. Scan a receipt or bill

**+ → Scan receipt or bill**: take a photo, or choose a photo, screenshot or
PDF. The app shows *Reading…* with a progress bar, then opens a normal
**New receipt** form (or a **New meter reading** form for an energy bill)
with the details filled in, the fields it filled lightly tinted, and a
**Check these details** note saying what it couldn't find. The picture (or
page 1 of the PDF) is attached as the entry's photo. Nothing is saved until
you press Save.

How it reads the document, all on the phone:

1. **PDF with real text** (most emailed bills): the text is read directly with
   pdf.js. This is exact.
2. **Photo, screenshot or scanned PDF**: Tesseract OCR turns the picture into
   text (about 1–4 seconds a page on a recent phone). For a photo of a
   receipt lying on a table or seat, `scan.js` first crops to the paper (the
   biggest patch of light pixels) because a dark background can make the OCR
   skip whole blocks, like the shop name. Tesseract then straightens tilted
   text itself (`rotateAuto`).
3. `js/parse.js` picks out the supplier (from a list of UK energy companies
   and shops, else the name at the top), the date, the total, and for energy
   bills the charges for the period, the period dates, kWh used and the
   opening and closing readings. A bill is dated on its closing-reading date
   (or the day after the period ends), the same way bills are logged here.

**Holiday receipts (another currency).** When a receipt is mostly in euros
(or dollars), for example "Total EUR 11.90" or "MONEDA DE TRANSACCION: EUR":

- **Total:** the parser takes the amount you actually *paid*, i.e. the card
  line ("PLANET MASTERCARD 11.90") or the card slip ("CANTIDAD TOTAL: 11,90").
  If several lines disagree, it takes the amount the receipt repeats most.
  It never takes a subtotal printed before an offer ("Total 19.00", then
  "2 for 11.90 -7.10").
- **Reading:** "11,90" is read as 11.90, and barcode numbers are ignored. It
  understands the Spanish words Total, Importe, IVA, Fecha, Cantidad and
  Precio, and dates like 14/08/26 or "3 de agosto de 2026".
- **Shop name:** an airport shop is named after the airport, e.g. "Gran
  Canaria Airport shop" (from "LPA (ES) > EDI (GB)" or "AEROPUERTO DE GRAN
  CANARIA"). Other shops come from a company line ending in S.L., S.A.,
  GmbH and so on.
- **Notes:** the items, any discount and the flight go in the notes, e.g.
  "Paid €11.90 (EUR) by Mastercard. Items: 2 × Milka Choco Swi (€9.50
  each). Discount −€7.10. Flight LS0716 LPA → EDI."
- **Currency:** the form's **Currency** box is set to € EUR. The entry
  stores `currency: 'EUR'` as an extra field. The database, the backup
  format and the Drive sync are unchanged, and older app versions show the
  amount with a £. Pound entries have no `currency` field, exactly as before.
- **Totals:** euro amounts count at face value. For exact £ totals, type the
  £ amount from your bank statement and pick £.

UK documents are read exactly as before. The currency and airport rules
only apply when the receipt isn't in pounds.

**Order forms without a £ sign (v14.2).** Some shops (an ScS sofa order, for
example) print "1,450.00" with no £ and never say "Total". The total is then
the figure under an **Amount Incl. VAT** column heading (the same column on
the next line, not the "Excl. VAT" one), or, failing that, the amount printed
most often (at least 3 times). A seller line like "A Share & Sons Ltd T/A ScS"
gives **ScS** as the supplier and "Sold by A Share & Sons Ltd" in the notes.
An email containing the customer's surname (from the "Miss/Mr … Name" lines)
is never used as the shop's contact.

**Limits.** OCR can misread blurry photos, so always check the amounts. The
first page of an EDF bill doesn't show the meter readings (they're on
page 2), so a photo of page 1 fills everything **except the reading**, which
you type in. A PDF bill includes all its pages, so the reading is found. iPhone
HEIC photos can't be decoded by Chrome on Android; you get a friendly message.

**Size and speed.** The scanner adds about 11 MB of files to the app folder:
`vendor/tesseract/` (OCR engine ~2.9 MB in each of two builds, English model
`eng.traineddata.gz` 2.9 MB, loader 0.2 MB) and `vendor/pdfjs/` (1.7 MB).
None of it loads when the app starts. `js/scan.js` and the libraries are only
loaded when you pick a file. A few seconds after the app opens, the service
worker quietly downloads the files the phone needs (about 8 MB, only the
build this phone uses) into a separate cache, `hearthbook-ocr-v1`, so
scanning works offline. This is skipped when Android's *Data saver* is on;
the files are then fetched the first time you scan. The scanner screen tells
you whether it's ready offline. Because that cache has its own version, a
normal app update doesn't download the 8 MB again.

**Licences.** Tesseract.js and tesseract.js-core: Apache 2.0
(`vendor/tesseract/LICENSE.md`, `LICENSE-tesseract-core.txt`); the English
model is from the Tesseract project (Apache 2.0). pdf.js (Mozilla):
Apache 2.0 (`vendor/pdfjs/LICENSE.txt`).

**Accuracy test.** `node tests/scan_accuracy.mjs` runs the parser over text
read from your real bills and receipts (kept in
`/workspace/logbook-scan-samples/`, *outside* the app folder because they
contain personal details) and compares it with what's in your logbook.

## 4d. Insurance

**+ → Insurance policy.** Fields: type (Home / Car / Life / Other), insurer,
policy number, cost and whether it's paid yearly or monthly, start date,
**renewal date**, who's covered, notes, and photos or documents (choose a
PDF and page 1 is kept as a picture). Leave the name empty and it becomes
e.g. "Car insurance – Aviva".

The Insurance list is sorted by renewal date and shows the total yearly cost
(monthly premiums × 12). A renewal within **30 days** is highlighted, always
appears under **Coming up** on the dashboard (even if three other things are
due sooner), and the **Next due** card adds "… renews within 30 days".
Premiums are a running cost, not one-off spending, so they're left out of the
*Spent in* total and the Spending chart; the Insurance tile shows them per
year instead.

How it's stored (so nothing breaks): an ordinary entry with
`type: 'insurance'`, the insurer in `supplier`, the start date in `date` and
the renewal date in `dueDate`, plus `insType`, `policyNumber`, `costFreq`
('annual'/'monthly') and `covered`. Same database, same backup format
(version 1), and Drive sync carries every field. Older copies of the app
(the original one and the published v5–v6) restore and sync these entries
without errors: they show them as a plain "insurance" section with the
renewal as a due date, and editing one there keeps the policy fields
(tested in `tests/test_insurance.py`).

## 5. How to change something simple

### Example: add a new section "Insurance"

1. Open `js/sections.js` and add one more object inside `SECTIONS`:

   ```js
   {
     id: 'insurance',          // stored with each entry – don't change it later
     label: 'Insurance',       // tab name
     single: 'Insurance policy',
     icon: '📑',               // emoji used in the printed report
     glyph: 'file',            // line icon in the app (any name from js/icons.js)
     tone: 'slate',            // colour: indigo, teal, violet, amber, slate or brand
     showDue: true,            // show a date field…
     dueLabel: 'Renewal date', // …called this
     dueWord: 'renews',        // "renews in 20 days"
     showMeter: false,
   },
   ```

   (Insurance is now built in like this. It also has `kind: 'insurance'`,
   which turns on the extra policy fields, and `soonDays: 30`.)

2. Open `sw.js` and change `CACHE_NAME`, e.g. from `'hearthbook-v10'` to
   `'hearthbook-v11'` (do this after **any** change, so phones fetch
   the new files instead of the saved old copy).

3. Reload the app (you may need to close and reopen it once). You'll have a
   new **Insurance** tab, it appears in the "What do you want to add?"
   chooser, in the report, and renewals within 60 days are highlighted —
   all from that one object.

### Other easy tweaks

- **App name:** `APP_NAME` / `APP_SHORT_NAME` in `js/config.js`, plus
  `name` / `short_name` in `manifest.json` and the `<title>` in
  `index.html` and `report.html` (those three can't read JavaScript).
- **Home label** on the dashboard and report: `ADDRESS` in `js/config.js`
  (default `'My home'`). Avoid putting your full postal address there if
  you publish the code.
- **Main colour:** `--brand` at the top of `styles.css` (light and dark
  sets), and the colours at the top of `make_icons.py` for the icon.
- **App icon:** edit the SVG in `make_icons.py`, then run
  `python3 make_icons.py` (uses Playwright's Chromium to turn it into PNGs).
- **"Soon" window (60 days; insurance 30 via `soonDays`) / backup reminder (30 days):**
  constants in `js/sections.js`. The backup reminder is hidden while Google
  Drive sync is connected and has synced in the last 7 days without a
  problem (`isHealthy()` in `js/sync.js`), because Drive then holds a full
  copy, photos included. It comes back if sync is switched off, shows an
  error or sign-in prompt, or hasn't synced for a week.
- **Photo size/quality:** `MAX_SIZE` and `QUALITY` in `js/photos.js`.
- **Meter units offered:** the `['kWh', 'm³', …]` list in `js/app.js`.

Remember to bump `CACHE_NAME` in `sw.js` each time.

## 6. Getting it onto your phone

A PWA has to be loaded from a web address, and Chrome only allows
install + offline when that address is **HTTPS** or **localhost**.
(Opening the HTML file directly from the phone's file manager won't work.)
Nothing has been published anywhere — you choose:

- **Option A – free HTTPS hosting of the *code* (e.g. GitHub Pages,
  Netlify, Cloudflare Pages).** Upload this folder, open the address in
  Chrome on the phone, ⋮ menu → **Install app**. Only the app files are
  online; your entries still stay on the phone. (Anyone with the link could
  open their own empty copy of the app, but can't see your data.)
- **Option B – from your PC over USB (stays fully private).** On the PC, in
  this folder run `python -m http.server 8765`. Enable USB debugging on the
  phone, plug it in, then on the PC run `adb reverse tcp:8765 tcp:8765`
  (or use chrome://inspect → Port forwarding). On the phone open
  `http://localhost:8765` in Chrome and install it. After that it runs
  offline from the phone; the PC is only needed again to install updates.

⚠️ Data belongs to the exact address you installed from. If you later
switch addresses (e.g. from Option B to Option A), make a backup first and
restore it in the new copy.

## 7. Testing on a PC

```bash
cd logbook-redesign
python -m http.server 8765        # then open http://localhost:8765 in Chrome
```

Use Chrome DevTools (F12) → toggle device toolbar to see it at phone size;
**Application** tab shows the manifest, service worker and IndexedDB data.
Tip: tick *Application → Service workers → Update on reload* while you're
editing, so you always see your latest changes.

The automatic test (needs `pip install playwright` and
`python -m playwright install chromium`), with the server running:

```bash
python tests/test_app.py
```

It goes through the welcome screen, adds one of each entry type with
photos, checks the dashboard cards and chart, searches, edits, deletes,
checks warranty highlighting, exports a backup (checking the format string
is unchanged) and restores it into a fresh browser profile, checks the
report, offline mode and dark mode, and finally restores the real 44-entry
Gmail backup into another fresh profile. Use another port with
`LOGBOOK_BASE=http://localhost:8766/ python tests/test_app.py`.

It also taps, swipes and arrow-keys through the meter and spending chart
cards, and scans a real EDF PDF bill and a receipt photo (checking the
filled-in fields, the attached picture, a bad file, and scanning offline
after the background download).

`tests/test_sync.py` runs two phones (yours and your partner's) against a fake,
in-memory Google Drive (`tests/fake_drive.py`, which follows the same
"drive.file" rules as the real one). It checks connecting, starting and
joining a shared logbook, edits, photos, deletes, offline, a clash, an
expired sign-in and disconnecting:
`LOGBOOK_BASE=http://localhost:8766/ python tests/test_sync.py`.
`node tests/sync_plan.mjs` checks the merge rules on their own.
`tests/test_v13_8.py` (same server) checks the v13.8 photo move: reloading
half way carries on with no duplicate uploads, a 0-byte upload is retried
then skipped, the sync file shrinks batch by batch, only one sync runs at a
time, leftover copies are binned, and a joined phone doesn't move the shared
photos. `node tests/v13_8_units.mjs` checks the reuse and tidy rules.

`tests/test_insurance.py` checks the Insurance section, unit rates and
standing charges, the year pickers, the EDF gap-fill backup, and that the
original app (`OLD_APP`, default `http://localhost:8770/`) and the published
v5 (`V5_APP`, default `http://localhost:8772/old/`) cope with insurance
entries. `node tests/tariff_parse.mjs` checks the rate parsing.

`tests/test_foreign_receipt.py` scans the Gran Canaria airport receipt photo
(`tests/lpa-airport-receipt.jpg`), as taken and tilted 7° and 5°. It then
checks similar Spanish receipts, and the scan → form → save → backup flow with
the currency.

`tests/test_upgrade.py` serves the original app and this one from the same
address, saves data with the old one and checks the new one shows it all.

## 8. What must never change (or old data/backups break)

- `DB_NAME = 'kirk-road-logbook'`, `DB_VERSION` and the `entries` / `meta`
  stores in `js/db.js`.
- `FORMAT = 'kirk-road-logbook-backup'` and `FORMAT_VERSION` in
  `js/backup.js`. (The backup *file name* now starts `hearthbook-backup-…`;
  that's only a name — restore looks at what's inside.)
- Section `id`s in `js/sections.js`. (Hiding or reordering sections in
  Settings only changes this phone's `localStorage`; the ids and the entries
  stay exactly the same.)
- When you change any app file, bump `CACHE_NAME` in `sw.js` (now
  `hearthbook-v11`). Only bump `OCR_CACHE` (`hearthbook-ocr-v1`) if the files
  in `vendor/` change.

## 9. Sharing one logbook with Google Drive (optional)

Off unless you turn it on. With it off, the app is exactly as before:
everything stays on the phone and nothing is sent anywhere.

### What it does

You and your partner each keep a full copy of the logbook on your own phone, so it
still works with no signal. A folder called **Hearthbook** in Matthew's
Google Drive, shared with your partner, is the meeting point. Each phone swaps
changes with it:

- when the app opens (and when you come back to it),
- about 3 seconds after you save or delete something,
- when you tap **Sync now** (Backup screen) or the status chip at the top
  ("Synced 2 min ago"),
- when the phone gets its signal back.

**Clashes.** Changes are merged entry by entry. Your partner editing the boiler
entry while you add a receipt is not a clash; both arrive. Only if you both
change *the same* entry before either phone syncs does the later save win
(by the phone's clock). Deleting leaves a small "tombstone" note in the
folder, so the delete reaches the other phone instead of the entry coming
back. If both phones already have entries the first time they sync, they
are combined by entry ID. Entries restored from the same backup on both
phones are not duplicated.

**What's in the folder:** `hearthbook-sync.json` (the text of every entry,
tombstones, and a small pointer per photo) plus a `Hearthbook photos/`
subfolder of JPEG files (from v13.7). Don't rename or delete the sync file.
Backups and restore work exactly as before. Sync uses the same database,
plus a few settings in the `meta` store (`sync`, `syncTombstones`,
`syncCache`, `syncDiag`, and optionally `photoFolderId`) that backups don't include.

*Older layouts.* v1 (2 Oct 2026) also made `hearthbook-photos-1.json` … `-8.json`.
v2 put photo bytes inside `hearthbook-sync.json`. v3 (13.7) moves photos to
separate Drive JPEGs and keeps the sync file text-only. Opening the updated
app and syncing once migrates; Sync details show "layout: v3" when done.

*Moving photos safely (v13.8).* The move is done by the phone that owns the
sync file, in batches of 10: the sync file is rewritten after each batch, so
it shrinks as it goes. Every upload is checked (the size Drive stored must
match the photo) and remembered on the phone at once (`syncPhotoUploads` in
the `meta` store), and before uploading the app looks for a file it already
made with the same name and size. So if the app is closed or reloaded half
way, the next sync carries on where it stopped and never uploads a photo
twice. A bad upload is moved to Drive's bin and tried again a couple of
times; if it still fails, that photo stays inside the sync file and the card
says "1 photo will retry next sync". While it runs the card says "Moving
photos to Drive: 12 of 38". Only one sync runs at a time, even with the app
open twice. After a sync the app bins spare copies of photos it uploaded
twice and empty files, but never a file the sync file points at
(`syncPhotoTidy` remembers when).

### Why "drive.file" permission, and why one file

Google offers two sensible levels of Drive permission ("scope"):

| | **drive.file** (what we use) | **drive** (full Drive) |
|---|---|---|
| What the app can touch | Only files it created, or that you hand it in Google's file picker | Everything in your Drive |
| Google's rating | Non-sensitive, no review needed | **Restricted**: to publish it needs Google's verification plus a paid yearly security assessment (CASA). In "Testing" mode it works for up to 100 named test users, with a warning screen |
| Someone joining | The other person taps one file once in Google's picker | The other person just picks the folder |
| File layout | One shared file | Could be one small file per entry and photo |
| Cost | Any change re-uploads the whole file (all photos: about 3 MB today, growing with every photo). Unchanged syncs only check the file's version, so they download nothing | Uploads just what changed |

`drive.file` was chosen because it's the least access that works, and
Google treats it as low risk. With `drive.file`, choosing a *folder* in the
picker does **not** let the app see the files inside it (Google confirms
this: the folder's `canListChildren` is false and listing it comes back
empty). Your partner's phone also can't see any *new* file your phone creates later.
So everything lives in one file that your partner picks once.

If the logbook gets so big that uploads feel slow on mobile data (roughly
30 MB or more, i.e. hundreds of photos), the way out is the full `drive`
permission with one file per photo. That's a one-line change to the scope
plus a different file layout, and it brings Testing-mode warnings.

**Sync details.** Under the sync card, *Sync details (for troubleshooting)*
shows the layout, the shared file's id, what Google's picker last returned
(the action, and each file's name, id, type, and whether it had a resource
key), whether the app could then open each file, and, after **Refresh
details**, every Hearthbook file the app can open. A screenshot of it is
enough to diagnose most problems.

**v15.11: plus `drive.readonly` (look only).** `drive.file` couldn't open
the photo files the other phone uploaded, so photos went missing on the
other phone. Hearth now also asks for `drive.readonly`: it can look at
files, never change or delete anything beyond what `drive.file` already
allows. A fresh Connect asks for both. A phone already connected shows
"Allow photos from the other phone" once; tapping Allow opens Google's
screen. Saying no keeps everything else working. An entry whose photo
hasn't arrived shows "Photo not on this phone yet" with a button to try
again. A new photo's copy also stays inside the sync file until the other
person's phone has synced. `drive.readonly` is a **restricted** scope:
add it in Google Auth Platform → Data Access, keep both people as test
users while in Testing, and each person sees Google's "this app isn't
verified" screen once (tap Advanced → Go to Hearth).

**Verification.** Because `drive.file` is non-sensitive, you never need
Google's app review. In **Testing** mode only the people you add as test
users can sign in (up to 100), and they see a short "this app is being
tested" warning before agreeing. If that warning bothers you, you can press
**Publish app**. With only `drive.file` that needs no review; the consent
screen just won't show a logo. The "unverified app" warning and the
100-user cap only apply to sensitive or restricted scopes, which this app
doesn't use.

**Sign-in.** There's no server, so Google gives the phone an access token
that lasts about an hour. It's kept on the phone (`localStorage`) for that
hour. After that, the next sync shows **Sign in to sync** and one tap fixes
it (usually without typing anything). The app never opens a Google pop-up
by itself.

### One-time setup (about 15 minutes, on a computer)

You need: Matthew's Google account, and your partner's Gmail address.

1. Go to **https://console.cloud.google.com** and sign in as Matthew. If
   asked, agree to the Google Cloud terms (it's free; no billing needed).
2. Top bar → project list → **New project**. Name: `Hearthbook` → **Create**.
   Make sure "Hearthbook" is selected in the top bar afterwards.
3. Menu ☰ → **APIs & Services → Library**. Search **Google Drive API** →
   **Enable**. Back to Library, search **Google Picker API** → **Enable**.
4. Menu ☰ → **Google Auth Platform** (older name: *OAuth consent screen*) →
   **Get started**:
   - App name `Hearthbook`, user support email = your Gmail → Next
   - Audience: **External** → Next
   - Contact email: your Gmail → Next → tick the agreement → **Create**.
5. **Audience** (left menu): leave Publishing status = **Testing**. Under
   **Test users** → **Add users** → type your Gmail and your partner's Gmail →
   **Save**.
6. **Data Access** → **Add or remove scopes** → in the filter type
   `drive.file` → tick **…/auth/drive.file** ("See, edit, create and delete
   only the specific Google Drive files you use with this app") → **Update**
   → **Save**.
7. **Clients** → **Create client**:
   - Application type: **Web application**, name `Hearthbook web`
   - **Authorised JavaScript origins** → Add URI →
     `https://mattytattie.github.io` (exactly that: no path, no slash at
     the end). Optional for testing on a PC: also add
     `http://localhost:8765`.
   - Authorised redirect URIs: leave empty → **Create**.
   - Copy the **Client ID** (ends in `.apps.googleusercontent.com`).
8. Menu ☰ → **APIs & Services → Credentials** → **Create credentials → API
   key**. Then edit the key:
   - Application restrictions: **Websites** → add
     `https://mattytattie.github.io/*`
   - API restrictions: **Restrict key** → tick **Google Picker API** →
     **Save**. Copy the key.
9. Menu ☰ → **Cloud overview → Dashboard** (or **IAM & Admin →
   Settings**): copy the **Project number** (digits only, not the ID).
10. In `js/config.js` paste the three values into `GOOGLE_CLIENT_ID`,
    `GOOGLE_API_KEY` and `GOOGLE_APP_ID`. Bump `CACHE_NAME` in `sw.js` and
    publish the site as usual.

(These values aren't secrets. They only work from your web address, and
only for your test users. The API key only allows the picker.)

### On the phones

**Matthew (first):** Hearth → **More** → *Share with Google Drive* →
**Connect Google account** → choose your account → Google says the app is in
testing → **Continue** → allow the Drive permission → **Start a new shared
logbook**. Then type your partner's Gmail under *Share the folder with* → **Share**.
(Or share the Hearthbook folder from the Drive app as **Editor**.)

**Your partner:** open the email from Google once (so the folder shows in their
"Shared with me"). Then Hearth → **Backup** → **Connect Google account**
→ their account → **Continue** → allow → **Join a logbook shared with me**.
Google's file picker opens, listing the Hearthbook files: tap
**hearthbook-sync.json** (ignore any `hearthbook-photos-…` files) →
**Select**. The app says "1 of 1 linked" and syncs. If it says "0 of 1",
tap Join again. Each try remembers what's already linked.

**Stopping:** Backup → **Disconnect this phone**. Entries stay on the phone
and in Drive. To stop sharing entirely, un-share or delete the Hearthbook
folder in Google Drive.

### Home tiles and the year picker (v9)

The five section tiles on the home screen show how many entries and how
much money for one calendar year: the year picked above the Spending chart,
or this year when it shows *12 months*. *Coming up* always shows what's due
from today. Insurance shows what the policies cost that year, pro rata
(`insurancePaidInYear` in `js/stats.js`): monthly premiums count each
payment made in that year (up to today), and a yearly premium is spread
over its 12 months of cover, so you get the share of those days in that year.

### Staying signed in to Google (v9)

Google's access token lasts an hour. Browsers only let Google's sign-in
window open straight after a tap, so the app never opens it by itself.
Instead, once the token has run out (or has under 10 minutes left), your
next ordinary tap anywhere in the app asks Google quietly for a new one
(`prompt: ''` with your account as the hint; the window closes itself).
If Google needs you to choose or agree again, the chip just says
"Tap to sync" and the Backup screen shows "Continue syncing". Nothing is lost
meanwhile: entries stay on the phone and sync after that tap.

## 10. What's new in v10

**Home heading.** The tiles say *2026 so far* for this year, or *In 2025*
when you pick a past year. (v13.5: while the chart is on *12 months*, a small
line under it says *Calendar year, 1 Jan – 5 Oct*, so it's clear the tiles
are this calendar year, not the chart's last 12 months.)

**House picture.** A drawing of an end-terrace house (generic, with no
address). It changes like this:
- **Sky:** it follows the clock only: dawn (05–08), day (08–17), dusk
  (17–20), evening (20–22), and a deep blue starry night from 22:00 to 05:00.
  (v11 removed v10's "cheap rate" chip and its setting.)
- **Windows:** they glow brighter when the latest electricity bill is above
  your average bill, and dimmer when it's below.
- **Roof flag:** it appears when anything is due within 30 days.
- **Battery:** a gauge on the gable wall, which only appears once you log a
  meter entry with "battery" in its title and the unit `%`.

Tap the flag to jump to *Coming up*, the windows for Electricity bills, or
the door for the Logbook. Animations stop when the phone asks for reduced
motion.

**Ask Hearth.** This is the search box on the home screen, under Search
in the app shortcuts (`#/search`), and in the Logbook. It searches titles,
shops and suppliers, notes (including the details a scan keeps), policy
numbers and cover. It allows small typos and words you haven't finished
typing. It also understands:
- months and years ("January 2025 bill", "receipts this year")
- section words (bill, receipt, warranty, insurance, job)
- "when does X renew/expire/is due". These show an answer card with the date.

It all runs on the phone. The full raw text of a scan isn't stored (that
would change the backup format), only what the scanner puts in the entry.

**Reminders.** Turn them on in the *Phone reminders* card on Coming up
(More → Settings → Reminders goes there too), or with *Remind me* under Coming up. The app only asks Android for permission after you tap one
of those, never by itself. When the app is opened or switched back to, it
looks for renewals, warranty expiries and job dates within 30 days. It
shows one notification per item at 30 days and one at 7 days. Tapping a
notification opens that entry. Phones don't let a web app run in the
background, so reminders only come when you open Hearth.

**Customise sections.** Long-press a tile on the home screen (or tap
*Edit*) to change them: the tiles wiggle, **−** hides a section, you drag
tiles to reorder them, and the **+** chips put hidden sections back.
(Until v15.19 a *Home screen & sections* tick list on More did the same; v15.20
dropped it, More → Settings → *Home screen* just points to *Edit*.) A hidden section leaves the tiles, the add
menu, the Logbook tabs and (for Electricity) the bottom bar. Its entries are
never deleted: they still sync, back up, and show in *All* and in search.
This setting is per phone.

**Shortcuts and sharing.** Long-press the app icon for *Scan receipt*,
*Add electricity bill* and *Search*. Once the app is installed, you can also
share a photo or PDF from the gallery or an email to **Hearth**. The
service worker keeps the file for a moment (cache `hearthbook-share`) and
opens the scanner with it (`#/scan/shared`).

**Polish.** Cards slide in, totals count up, and screens cross-fade with the
View Transitions API when you tap a link (older browsers just switch
screens). Key taps give a light vibration on Android. The logo shows briefly
while the app starts. New phones get a 4-card quick tour, once, which you
can skip and replay from Settings.

## 11. v11 home layout

From top to bottom: greeting, Ask Hearth, the house picture (now
shorter), the five section tiles, *Coming up*, the backup reminder (if any),
a smaller *Spent in …* card, the stat cards, the Spending chart, and Recent.
The spending total is now a plain card, so one big receipt no longer
dominates the screen.

## 12. What's new in v12 (web) / app-v13 (Android)

**House picture.** One simple, generic house seen straight on (`js/house.js`):
a single front wall, pitched roof, chimney, door and four windows, plus a tree
and the battery gauge beside it. Same time-of-day sky and the same short size.

**Phone reminders that work when the app is closed** (Android app-v13+ only).
A web page can't run in the background, so the Android app now has a small
native part (`/workspace/hearthbook-android/project/app/src/main/java/.../`):

- `ReminderWorker` — a WorkManager job at about 08:30 every day. It posts a
  notification 30 days and 7 days before, and on the day of, each insurance
  renewal, warranty expiry or job due date. Tapping one opens that entry.
- `ReminderBridgeActivity` — how the dates get there. The native side can't
  read the page's database, so `js/native.js` opens
  `intent://reminders?d=<short list>#Intent;scheme=hearthbook;package=…;end`
  right after a tap (Chrome only allows it after a tap). The activity saves the
  list (SharedPreferences), books the daily job, asks Android for notification
  permission if needed, and closes. Only dated entries from today to ~13 months
  ahead are sent: id, title, date, and the word (renews/expires/is due).
- When the app starts, `LauncherActivity` adds `?hbv=13&hbn=<hash>&hbp=1` to the
  address so the page knows the app holds the current list (Coming up → Phone reminders
  shows ✓). The page then stops showing its own notifications so you don't get
  each one twice. The in-app "Coming up" list is unchanged.

**Scan auto-sort** (`js/autosort.js`). A scan that isn't an energy bill goes to
Warranty (warranty/guarantee/register/"5 year…"), Job (labour/fitted/installed/
service/work carried out/sweep) or Receipt (receipt/invoice/total/VAT/card…).
Receipts are the safe default. A "File under" switch on the form changes it in
one tap (keeping what you typed and the photo). "5 year warranty" fills in the
expiry date.

**Tappable things.** House "Last bill" chip → that bill. Spending card → the
logbook for that year (`#/list/all/2026`); its Receipts/Bills/… chips → that
section for the year (`#/list/receipt/2026`), with an "All years" button. The
section badge on an entry → that section.

**More → Manuals** (`js/manuals.js`, `js/pdfview.js`, `manuals/`). The bottom
tab is now "More" (Manuals, backup and settings). 18 PDFs grouped by appliance,
each with "Handy notes". They're NOT downloaded at install: the first time
Manuals opens, the service worker saves them all (~40 MB) into their own cache
(`hearthbook-manuals-v1`), so after that they open offline. PDFs open *inside*
Hearth (pages drawn by the bundled pdf.js), because the installed Android
app can't show a PDF itself; "Save a copy / open in another app" is below each.
A warranty whose title/notes/supplier contains a model number (e.g. BPX535061B,
DIS15020) gets a "Manual" button. Ask Hearth finds manuals too
("dishwasher filter", "hive manual").

**Publishing.** Run `./check-private.sh /workspace/logbook-publish` before
committing: it fails on a postal address, postcode, personal email, MPAN,
phone number (code, docs and the PDFs' text) or a keystore file.

## 13. What's new in v13 (web)

- **Sharper manuals.** After you pinch to zoom, the pages on screen are redrawn at the new size, so small print stays crisp. **Open in another app** hands the PDF to your phone's own PDF viewer.
- **Your own manuals.** More → Manuals → *Add a manual*, or share a PDF into Hearth and choose *Keep it as a manual*. Give it a name, notes and rooms, and link it to entries. These are kept **on this phone only**: they are not in the shared sync file or in backups.
- **Rooms.** More → Rooms. You can tag jobs, receipts, warranties and manuals to a room, tag several at once, and filter any list by room. Deleting a room only removes the tag. Room tags on entries sync. The room list itself is per phone.
- **Year in review.** Tap *Year in review ›* on the spending card, or open it from More. It shows what the house cost in a year (bills, insurance pro rata, receipts, jobs), the biggest items, and a comparison with the year before.
- **Sync fixes.** Restoring a backup while sync is on now sticks. Deletes made during a sync stay deleted. Uploads to Drive can resume after a dropped connection. More shows the size of the shared file.
- **Updates.** When a new version arrives, the app reloads once, but never while you're filling in a form.

## v13.5 quick fixes (5 Oct 2026)

- **Electricity:** year chips read *Last 12 months*, 2026, 2025, 2024.
- **Home tiles:** *Calendar year, 1 Jan – today* line while the chart is on 12 months.
- **Scanner:** no stray "null" on the form; European-style totals on pounds
  invoices ("Total incl. VAT GBP 167,65" = £167.65); a "Contact:" label is never
  the supplier; lights.co.uk (Lampenwelt GmbH) invoices fill the Supplier box;
  the seller's contact email goes into Notes; DVLA vehicle tax confirmations
  (emails or screenshots) give the reg, amount, tax period and date.
- **Updates:** the app only clears its own old caches (names starting
  `hearthbook-`), never other apps' on the same github.io site.

## v13.8 photo-move fix (6 Oct 2026)

- **Moving photos to Drive** (the first sync after v13.7) now survives being
  interrupted: it carries on where it stopped, never uploads the same photo
  twice, checks every upload, skips a photo that keeps failing (it stays in
  the sync file and is tried again next sync), rewrites the sync file every
  10 photos so it shrinks as it goes, and shows "Moving photos to Drive:
  12 of 38". One sync at a time. Leftover duplicate or empty photo files the
  app made are moved to Drive's bin. Sync details show the app version.

## v14.0 (8 Oct 2026): tidy home, weather house, manual lookup

- **Home screen** (`renderHome` in app.js): house, tiles, Coming up, the
  backup warning (only when overdue, `backupDue` in `js/homelogic.js`), then
  one "Money & energy" card (called "This month" in v14.0). Its button (`#this-month-toggle`) shows/hides
  `#this-month-body`, which holds the same spending card, stat cards and
  Spending chart as before (same ids). Open/closed is kept in localStorage
  (`hearthbook.monthOpen`). The tour is on More (Recent went in v15.20). The old layout
  comes back with More → Settings → "Tidy home screen" off
  (`prefs.homeTidy()`, localStorage `hearthbook.homeLayout`).
- **Chart labels**: `axisLabel()` in `js/charts.js` prints a bar's `short`
  name ("Sep") when each bar has ≥ 24 units of the 340-wide chart, else its
  one-letter `label`.
- **Shared file size**: `sizeLabel()` in `js/homelogic.js` (KB under 1 MB).
- **Find a manual from a label** (`#/findmanual`, `renderManualLookup`):
  `scan.readFile` (OCR on the phone) → `readLabel` in `js/manuallookup.js`
  → `findExisting` (built-in manuals by model codes, your own by name/notes)
  → open it, or `searchUrl` (a Google search in a new tab) and "Add it to
  Hearth" → `#/addmanual/lookup` (the normal form, pre-filled; saving
  still needs the PDF and the Save tap).
- **Weather house** (`js/weather.js` + `houseSVG` in `js/house.js`): sunrise
  and sunset are calculated on the phone (`sunTimes`, `sunPhase`) for the
  phone's own weather place, and the moon's phase too (`moonPhase`). There is
  **no location in the code**: each phone sets its own through the one-time
  "Show your local weather?" question on the house card or the Weather card on More
  (`placePicker` in `js/homeui.js`): "Use my location" (browser geolocation)
  or a typed town looked up with Open-Meteo's free geocoding
  (`findTown`). It's rounded to one decimal (about 10 km) and kept only in
  that phone's localStorage (`hearthbook.place`), never in the shared sync
  file or backups. Until it's set (or after "No thanks",
  `hearthbook.placeAsk`), the house shows a plain sky with day/night from a
  middle-of-the-UK default (`UK_DEFAULT`) and nothing is fetched. The weather is one request to
  `api.open-meteo.com` (free, no key), kept 45 minutes in localStorage
  `hearthbook.weather`; failures are silent. `houseSVG({ weather: { cond,
  windy }, moon })` adds clouds/rain/snow/fog/storm and windy smoke; the
  weather layer has `pointer-events="none"` so the door/window/flag links
  keep working. CSS for it is under "v14 weather" in styles.css (and stops
  under prefers-reduced-motion). Switch: the Weather card on More (v14.1; it was in Appearance).
- Tests: `node tests/v14_units.mjs`; `LOGBOOK_BASE=http://localhost:8766/
  python3 tests/test_v14.py` (also writes the screenshots to V14_SHOTS).

## v14.1 (Oct 2026)

- **Name on screen: "Hearth"** (`APP_NAME` / `APP_SHORT_NAME` in
  `js/config.js`, manifest `name` / `short_name`, `<title>`s). Not renamed,
  on purpose: the database (`kirk-road-logbook`), backup format, Drive
  folders ("Hearthbook", "Hearthbook photos"), `hearthbook-sync.json`,
  `APP_SLUG`, localStorage keys, the cache prefix (`hearthbook-v14.1`) and
  the repo / web address. The installed Android app keeps its old name
  until it is rebuilt.
- **"Money & energy"** is the folding home card (was "This month"); ids
  are still `#this-month…`.
- **Weather card on More** (`#weather-card`): the switch, "Your area" with
  Set location / Change / Remove, and a privacy line.
- **Charts and months**: `midMonthKey` / `coverMonths` in `js/stats.js`.
  Electricity "Last 12 months" bars and the home Spending chart put an
  energy bill under the month its period mostly covers ("Energy bills show
  under the month they cover."). The "spent in October" summary and the
  yearly totals still count money on the day it was paid.
- **Part months**: in a calendar-year electricity view, a month the
  readings only partly cover is pale and hatched; the latest one says "so
  far" (legend "Oct so far (2 days)"). Year-on-year % compares only months
  fully covered in both years.
- **VAT**: `js/vat.js` (GB domestic electricity 0% from 1 Oct 2026 to 31
  Mar 2027, otherwise 5%, added on top of the before-VAT rates; the rates
  don't change on 1 Oct). Stored bill amounts are never changed (v14.3).
- Dates are written with a fixed month list ("3 Sep 2026", never "Sept").
- Tests: `node tests/v14_1_units.mjs`; `python3 tests/test_v14_1.py`
  (screenshots to V141_SHOTS, default /workspace/v14-1-shots).

## v14.4 (10 Oct 2026): Electricity summary follows the tab

The four boxes at the top of **Electricity** change with the tab under them
(`meterSummary(entries, year)` in `js/stats.js`, drawn by `meterStatsCells`
in `js/app.js`; boxes `#ms-used`, `#ms-avg`, `#ms-bills`, `#ms-reading`,
line `#daily-use-note`). kWh use the same per-day spread as the bars, so
"Used in 2025" is the 2025 bars added up.

- **Last 12 months**: "Used, last 12 months" (since the first reading of the
  12 bars), "Daily average", "Bills, last 12 months" (the bills for the
  periods the bars show) and "Latest reading". Line: "Latest period 3 Sep –
  3 Oct 2026: 9.9 kWh/day".
- **A year**: "Used in 2025" ("from 1 Sep" if the readings start part way
  through; "to 2 Oct, so far" for this year), "Daily average 2025" (over the
  days the readings cover), "Bills 2025" (bills under the month they cover,
  like the charts) and "Reading 31 Dec 2025" — worked out from the readings
  either side and labelled "worked out" — or "Reading so far" for this year.
- Tests: `node tests/v14_4_units.mjs`; `python3 tests/test_v14_4.py`
  (screenshots to V144_SHOTS, default /workspace/v14-4-shots).


## v14.5 (10 Oct 2026): EDF credits on bills
- A bill can list the credits printed on it (Sunday Saver, Weekend Saver, other such as Christmas Day credit) in an optional `credits` list: type, amount, date, note. It is part of the entry, so backups and sync carry it with no format change; older versions keep the field untouched.
- Electricity page: when any bill has credits, an "After EDF credits" switch appears under the year tabs. Each phone remembers its own setting. Off shows what was charged. On shows the Bills total, the period and month cards and the home spending bars after credits, plus "Saved £X in <period> (…)".
- Credits count with the bill they are on (by the month the bill covers). Nothing is estimated from free hours.
- The bill form has "Credits on the bill (optional)" to add, edit or remove credits; scanning an EDF bill fills them in.

## v14.6 (10 Oct 2026): every total says what it counts
- Two ways to count bills: **by date paid** (Home total, Electricity tile, Logbook, Year in review, report) and **for the months used** (the spending chart and the Electricity page, where a bill paid on 3 Oct counts for September). Each total now says which, and whether it is as charged or after EDF credits. Insurance is only in Year in review (pro rata) and the Insurance list.
- The "After EDF credits" switch now also drives the home Last bill card and the Logbook list amounts; with it off, everything is as charged.
- A month on the Electricity page shows all of its bills (a short 2-day bill and the monthly one, for example), each with Open bill.
- A part month is never compared with a whole one ("Too early to compare").
- The meter section is called "Electricity bill" (one) / "Electricity bills" (section). Its id stays `meter`. A meter entry with no cost is just a reading.


## v14.7 (10 Oct 2026): Mortgage
- A new section, **Mortgage** (id `mortgage`, last in the list). Entries of type `mortgage` carry an extra `mortgage` object (additive: same database, same backup format, sync carries it as part of the entry; older versions keep it untouched and show the entries with the fallback section):
  - one **set-up** entry: `{ kind: 'setup', amount, termMonths, firstPayment, firstInterest, payment, rate, rateType, dealEnd, svr }` (svr = the rate after a deal);
  - one entry per **annual statement**: `{ kind: 'statement', year, balance, opening, payment, rate, rateType, dealEnd, ercUntil, erc, termLeft, overpaid, interest, lastOverpay, deals: [{ from, rate, days, payment?, end?, rateType? }] }`. The deal end is also the entry's `dueDate`, so reminders and Coming up see it. Only the latest statement's deal end counts (older statements are "superseded"). A mortgage has no cost and is never counted as spending.
- The sums are in `js/mortgage.js` (pure functions, whole pence): balance over time, the per-year table (a year without a statement is estimated from the balances either side and marked "est."), mortgage-free dates (contractual and at the current overpayment), and the **without overpayments** shadow mortgage: the same amount, term, rates and dates, paying only the contractual payment; at each new deal the payment is worked out again on the shadow balance over the rest of the original term; interest is balance × rate ÷ 12 each month. A day or two charged at another rate between deals is left out. All of it is labelled as an estimate.
- The page (`js/mortgageui.js`): balance at the latest statement with a small chart; a **Without overpayments** switch (per phone, `hearthbook.withoutOverpay`) that shows the shadow balance, its line on the chart and its mortgage-free date, with "You owe £X less and save £Y interest thanks to overpayments"; the current deal (rate, fixed/variable, payment, deal end, ERC and when ERCs end, rate after the deal, reminder dates); overpayments and interest per year; mortgage-free dates; "How these are worked out".
- Reminders: 6, 3 and 1 month before the deal ends (`reminders.mortgageReminder`, keys `id|date|m6` etc.), opening the Mortgage page. In the Android app the native reminders still do 30/7/0 days ("deal ends"); the web page adds the 6- and 3-month ones. Coming up shows the deal end from 6 months before (`soonDays: 183`).
- Scanner: an annual mortgage statement PDF (text PDF) is recognised; its statement pages ("Page 1 of N", at most 8; not the guide after them) are read and kept as pictures, and the form is filled in. The parser ignores the guide's example figures. Or tap + → Mortgage and type the figures in (Annual statement or Mortgage set-up). On a statement entry, one tap on a page opens all pages to scroll through.
- Tests: `tests/v14_7_units.mjs` (the shadow sums against hand calculations, the parser on a redacted sample), `tests/test_v14_7.py`. Test samples have names, address and account number replaced.


## v14.8 — mortgage extras, Coming up page, year round-up
- mortgage.js: lastKnownErc, paymentDates, paidInYear/paidYears, paymentEntries (made-up spending entries for "Include mortgage", never stored), yearRoundup (balance drop + interest saved by overpayments in a year), whatIf (payoff with a monthly overpayment and a one-off on a date; overpayments per year), overAllowance (10% a year of the start-of-year balance while ERCs apply). summary() adds source ('online banking' / 'latest statement') and knownErc; yearsTable rows carry partial + asOf.
- mortgageui.js: newest-first table with "so far"; ERC fallback; Reminders row links to #/upcoming/mortgage; "Mortgage paid" card; whatIfBox() under Mortgage-free (inputs never saved).
- app.js: withMortgage(list) + mortgageSwitch(where) (home hero, Logbook All summary, Year in review); renderUpcoming(focus) at #/upcoming; roundupCard() on Year in review; monthItems() for the month card's "+ N more" toggle.
- review.js: yearReview() adds power {paid, paidNet, hasCredits, kwh, prev} and mortgage (yearRoundup + prev); a "Mortgage payments" category only from made-up entries.
- prefs.js: includeMortgageOn / setIncludeMortgage (hearthbook.includeMortgage). stats.isSpend: mortgage only when mortgagePaid.
- homeui.js: tile drag ends on a document pointerup too (letting go over the bottom bar).


## v14.9 — keep your place, + everywhere
- utils.keepPlace(anchorId, fn): redraw, then scroll so the element is where it was. app.js redrawInPlace(anchorId) = keepPlace + render() without the jump to the top.
- utils.infoNote(text, {id, cls, label}): a small ⓘ button that shows/hides a note.
- tabs(): state.tabsLeft remembers the chip row's scroll; the active chip is scrolled into view.
- Bottom + : section screens go to #/scan/<section> (renderScan hint); a click handler makes + work even on the same address.
- List summary / month heads skip a £0.00 total. Mortgage tile note "mortgage-free <month>".

## v15.1 — reminders

- **Add reminder.** Tap + → Add reminder (or "+ Reminder" on Coming up). Give it a name and a date, and choose whether it repeats (every month, 3 or 6 months, every year, or your own). Quick picks fill in common ones (smoke alarm test, boiler service, stove sweep, dishwasher filter, gutters); nothing is added until you press Save.
- Reminders show in Coming up, on the home Coming up card, in Ask Hearth and in the phone reminders (30 days, 7 days and on the day; optionally an extra alert 1, 3 or 14 days before when you open Hearth).
- **Mark done** on the reminder or in Coming up. A repeating one moves on to its next date and keeps a list of when it was done; a one-off is finished. "Undo last done" puts it back.
- A reminder is saved as a Jobs entry with an extra `reminder` part, so it backs up and syncs like everything else. Older versions show it as a job with a due date. Reminders don't appear in the Logbook lists.

## v15.0 — computer layout, EDF usage import, tighter security

- **On a computer (screen 1024px wide or more)** the bottom bar turns into a menu down the left, with shortcuts to Coming up, Mortgage, Manuals and Year in review. Pages use two columns where it helps. Phones look exactly as before.
- **Electricity use by month.** On EDF's website or app, download your usage as a CSV (monthly, daily or half-hourly all work). In Hearth go to Electricity → Electricity use by month → Import and pick the file (or several). You see what was found before anything is saved: months, total kWh, and which months are new, updated or already saved. Importing the same file twice adds nothing. Then the card compares this year with last year (e.g. Jan–Sep 2026 vs Jan–Sep 2025). The file is read on the phone or computer; nothing is uploaded except your usual sync.
- Usage is kept as one record (`usage-electricity-edf`) that syncs and backs up like everything else; it doesn't show in lists or totals. A phone still on an older version shows it as one blank entry until it updates.
- **Content Security Policy.** index.html has a CSP meta tag that only lets the app load its own files, Google sign-in/Drive, and Open-Meteo weather. It includes a hash of the small inline theme script at the top of index.html: if that script is ever edited, the hash must be recomputed (`openssl dgst -sha256 -binary | base64` of the script text) or dark mode stops applying before load. If something Google-related stops working, removing the meta tag is the rollback.
- The mortgage chart ignores any point without a proper date, so odd data from a backup or sync can't inject anything.

## v15.2 additions
- js/glossary.js: word list + tap-to-explain pop-up + Words explained page.
- js/tapselect.js: turns every select into a tap list (bottom sheet), keeping the real select in the page.
- js/outcomes.js: works out whether a result box is good (green), bad (red) or warn (amber).
- Undo: the old copy of a record is saved again with a newer time, so sync treats it as the latest.

## v15.3: mortgage monthly payments
Add → Mortgage → "Monthly payment": type the capital repayment, interest due and total direct debit from the lender's app. Hearth takes the normal payment for the deal off the total to get the overpayment, and brings the balance down by capital + overpayment from the last statement (or online-banking figure). The Mortgage page, charts, mortgage-free date, "so far" year, Mortgage paid, Include mortgage and Year in review all follow. When the annual statement for that year is added, it takes over and the monthly ones stop counting (no double counting). In the Mortgage list they fold under their year. Sums: mortgage.js (statementsOf / activeMonthly / contractualOn).


## v15.15 — shared uploaded manuals and separate backups
User-added PDFs stay cached in IndexedDB's existing meta store and upload to a
“Hearthbook manuals” subfolder inside the shared Hearthbook folder. Each uploader
owns one small `hearthbook-manuals-<device>.json` manifest in the shared root;
all manifests merge by manual ID and updatedAt, with a delete winning ties.
The main version-3 sync JSON has optional `manualManifests` pointers only.
This companion layout is intentional: old apps rewrite the main sync file and
would erase an unknown top-level manual list. The files remain discoverable
with the already-used drive.readonly scope. Write access remains drive.file:
a joined phone explicitly selects the existing shared folder in Google Picker
before it uploads. Failure never quietly creates a private-root upload.

The PDF, name, notes, rooms and linked entries are shared. Room names and built-in
manual room overrides are now shared/backed up too. Display and location settings
remain per phone. Entry photos (including PDF bill pages), usage imports and all
normal records already sync. Source bill PDFs and source CSV text were not stored;
this release does not invent copies of originals that have already been discarded.

Backups remain `kirk-road-logbook-backup`, version 1. New optional `manuals` contains
PDF data URLs; `roomSettings` contains timestamped household room overrides.
Old backups still load. Imports validate all data first and commit entries,
manuals and metadata atomically. Data URLs decode locally, never via fetch(data:).
Restoring a manual gives it a fresh timestamp and clears its tombstone.

A monthly in-app reminder asks for a separate backup even if sync is healthy.
“Save backup to Drive” builds the same complete backup, writes a dated JSON into
“Hearthbook backups”, verifies it by reading it back, and only then bins stale
files tagged `appProperties.hearthbook=backup-v15`. The newest three manageable
copies remain; untagged user files and another account's files are never binned.
The existing scopes cannot manage another account's private-created files, so
that account may have its own shared backup subfolder/copies. Nothing runs as an
automated external routine; save is an explicit button tap.

The browser is asked for persistent storage at startup. It can say no. Transaction
failures, including full storage, never trigger a Saved toast; a plain error tells
the user to free device storage without clearing Hearth/Chrome data.


## v15.17 — viewing is not saving (current behaviour)
Opening a manual loads its PDF for viewing only. User-added PDFs come from Drive unless an optional offline copy already exists. Built-in guides come from the app's hosted manuals folder, not Drive, and are no longer cached merely by opening. Neither viewing path creates a browser download or new persistent offline copy; Drive blob reads and uncached built-in reads use no-store.

Use **Save on this device** under the Open button to keep a PDF offline. **Remove from this device** drops only that offline copy, leaving the listing and Drive file intact. Existing copies are not removed automatically. **Save all for offline** / **Clear offline guides** concern built-in guides only. Adding or restoring a PDF still saves the PDF you explicitly supplied, as before.

On a Mac the cards flow in independent-height columns with compact gaps. The manual viewer hides the app header/navigation and centres the PDF across the screen; close and zoom stay fixed. No data/sync/backup format changes.


## v15.20 — streamlining (UI only; DB, section ids, record fields and backup/sync formats unchanged)

- **Scan on Home**: `#home-scan` → `#/scan`. `#/new/meter` (the Android/manifest "Add electricity bill" shortcut) now redirects to `#/scan/meter`; the hand-typed bill form is `#/new/meter/form` (`formHash()` in app.js). Manifest shortcut points straight at `#/scan/meter`.
- **Manuals**: list is one-line rows with a search box (`#manuals-search`); each manual has its own page `#/manuals/<id>` (built-in) or `#/manuals/u:<id>` (yours) with Save offline / Remove. Removed guides still listed with Bring back.
- **More**: Manuals, Rooms, Year in review, then Backup & Drive, then Other (Printable report, Settings). **Settings** (`#/export/settings`): appearance, weather place, home screen (tidy toggle), reminders link, words explained, version.
- **Coming up** has the Phone reminders card (`#reminders-card`, `#/upcoming/reminders`).
- **Forms**: Currency, Room, Notes (and a job's Next due) are inside *More details* (`details#more-details`, open when any has a value; £ default). Warranty quick buttons 1/2/3/5 yr (from the purchase date). Bill titles fill in automatically (`js/formhelp.js` `billTitle`, e.g. "EDF bill Oct 2026 – £104.20"); title is optional for bills.
- **Electricity**: Scan a bill / Import usage at the top (`#meter-actions`); this year's bills shown, earlier years folded (`details#bills-year-<y>`, "Show 2025"). Bills tile: "11 bills this year · £1,278".
- **Mortgage**: balance, deal end and mortgage-free key facts first (`#mortgage-keyfacts`); overpayment and what-if folded; statements list folded (`#mortgage-statements`).
- Screens draw in order: a slow earlier screen can no longer paint over a newer one (`drawSeq` guard in `drawScreen`).

## v15.21 — wide-screen Electricity list fix

- On a computer-width window (1024px+) the Electricity page puts the summary/chart (`#meter-insights`, plus `#usage-card` once usage is imported) on the right and the bills in one column on the left. The one-column rule now keys on `#meter-insights` as well, so it no longer depends on the usage card being there.
- Bill cards label the kWh figure as the **Meter reading** (the running total on the bill), so it isn't mistaken for the kWh used that period.

## v15.22 — the 10 Nov list (titles, overdue, renewals, one bill rule)

- **Bill titles** no longer end in the amount ("EDF bill Oct 2026", not "… – £106.76"). Older titles are shown without it (`formhelp.shownTitle`; the saved record isn't changed). A bill's own page shows the amount once (big, under the title); the Cost row only appears for a refund or another currency.
- **Overdue** (`stats.overdue`, `js/duestate.js`): Home has an Overdue strip above Coming up (oldest 3 + "See all", `#overdue`) and a red "N overdue" chip on the house. Each row has its action: a reminder **Done**, an expired warranty **Dismiss**, a job **Done**, a policy **Renewed**. Dismiss/Done on a date saves an extra field `dueDismissed` (the date you dismissed); it only counts while it matches the entry's `dueDate`, so changing the date brings it back. Undo for a few seconds; "Show it again" on the entry.
- **Insurance renewals**: "Renewed: add the new policy" (`#/renew/<id>`) opens a new policy with the details copied and the dates a year on; saving links the old one (`renewedBy`). A newer policy of the same type from the same insurer (or policy number) starting within 60 days of the old renewal date counts as its renewal too. "It ended" saves `policyEnded`. Renewed and ended policies fold under **Past policies** and aren't in the yearly total; a policy past its renewal date with nothing newer stays in (most roll over) and is flagged "to renew".
- **One rule for electricity bills**: a bill counts in the month it covers (between its readings, or the month before for a bill dated 1st–5th), on the Electricity page, Home tiles, Year in review and Ask. The Electricity page for a past year (`#/list/meter/2025`) shows that year's figures. With fewer than two readings the summary counts the last 12 months' bills.
- **Year in review** opens on last year in January. On 1 January (nothing "by this date" last year) it says "Too early to compare. 2025 came to £X". Empty categories aren't listed.
- **Refunds**: a cost can be negative on a receipt, job or warranty ("-20"), shown as a refund. A bill can't go below £0: money off a bill goes under "Credits on the bill"; typing "-5" there says it's saved as £5 off.
- **Warnings before saving** (`#form-warning`, button becomes "Save anyway"): a date more than a month ahead (not insurance or mortgage), and a bill that looks like one already saved (same supplier, amount and month). The Electricity page also flags pairs already saved twice (`#dup-bills`): "Remove the extra copy" (keeps the one with photos, else the first) or "They're different" (remembered on this phone).
- **Jobs and reminders**: logging a job whose name matches a reminder due within 60 days (e.g. "Boiler service done" ↔ "Boiler service") offers "Mark it done".
- **Mortgage**: when the deal has ended with no newer statement, the Mortgage page says so with "Add the new deal" or "I'm on the standard rate: hide this"; Home's Overdue shows "<lender> deal ended <date>". The Home mortgage tile says "as at <date>".
- **Restore** checks the file first (a wrong file is refused before any question), then says how many entries come back and how many on this phone were changed after the backup was made: those keep the phone's newer copy. Backup format unchanged.
- **Long lists** (Logbook All, Receipts…) show 60 at a time with "Show N more".
- Wording: "Bill credits"/"after credits" (not EDF-only); "expired about 3 years ago" (not "1143 days ago"); amounts under £10 keep their pence on tiles; the Jobs tile counts jobs (not reminders); Ask only says "closest matches" when it had to guess.
- New optional fields (`dueDismissed`, `renewedBy`, `policyEnded`) are extra: older copies of Hearth ignore them, and old backups restore as before. DB name, section ids, sync v3 and backup v1 formats are unchanged.

## v15.23 — Spending card: All / Electricity / Receipts

- The Home Spending card's buttons are now **All / Electricity / Receipts**. "Electricity" is the old "Bills" button with a clearer name: it only ever counted electricity bills (type `meter`). Only the label changed; the internal mode value is still `bills`.
- **Receipts** (new, mode `receipts`) shows everyday spending: every cost except electricity bills — receipts, jobs, kit/warranties with a cost. Payments added by the "Include mortgage" switch are left out of Receipts too (they aren't receipts). Insurance was never in the spending totals and still isn't.
- Everything on the card follows the button: the bars, the "Last 12 months · £…" total, the month card (spent, entries, the list) and the "vs last month" pill. The 12 months / year chips work the same in all three modes. The "bills by the month they cover" note is hidden in Receipts, where there are no bills.
- On a phone (under 600px wide) the three buttons sit on their own full-width row under the title, so the title and total stay on one line each.
- The chosen mode is not saved anywhere (in memory only), so no data, DB, section ids, sync or backup format changes.

## v15.24 — "Bills" now reads "Electricity"

- Wherever "Bills" named the electricity section, it now says **Electricity**:
  - Home, Spent-in-year card: the chip is "Electricity £…", and the note reads "Electricity bills by the month they cover, as charged · …".
  - Electricity page boxes: "Electricity, 12 months" (shortened from "Bills, last 12 months" so it fits on one line on a phone) and "Electricity 2026" on a year tab.
  - The year-on-year line: "Electricity up £… on 2025", "Electricity down …" or "Electricity about the same as 2025".
  - The note about bills for months with no readings: "Electricity includes 2 bills for months with no readings…".
  - The credits workings ("Electricity as charged") and the credits explainer ("The Electricity box and the charts…").
  - A month with two or more bills: the box is "Electricity £…, 2 bills".
  - The printed report's total line: "electricity bills as charged".
- Left as "bill(s)" on purpose, where it means the paper bill itself:
  - counts like "11 bills this year" and "13 bills for Nov 2025 – Oct 2026";
  - "Last bill", "Scan a bill", the single-bill "Bill" box and "Bill photo";
  - "Bill credits" in the glossary;
  - duplicate-bill warnings;
  - the section's own name, "Electricity bills".
- The Google Drive photo folder is still called "Bills". Renaming it would change folders in Drive, which is sync territory, not display text.
- Search still understands "bills" as well as "electricity".
- Display text only. Section id `meter`, the Spending card's `bills` mode, DB, sync v3 and backup v1 are unchanged.

## v16.0 — the 19 Nov audit, fixed (published 19 Nov 2026, 21:54 GMT)

Faults
- **Printed report insurance** counts only current policies (and ones whose renewal date has passed with nothing logged, as on the Insurance list). Renewed and ended policies are listed under "Past policies (… not in the total)" with "Ran to <date>", never in red. The grand total's insurance figure says "(current policies)".
- **Mortgage what-if** starts from an estimate of today's balance: the latest statement's balance less the payments (and regular overpayments) due since, at the deal rate (the follow-on rate once a deal has ended, if known). The one-off "Paid in" months start from the next payment. "Now" is worked out from the same starting point, so with today's amount the date matches the key facts, and no answer can be a mortgage-free month in the past. The ERC warning names the lender from your entries (latest statement, else the set-up; "Your lender" if neither has one). Nothing about any lender or deal is in the code. A minus amount, or something that isn't a number, gets "Type an amount of £0 or more…" and no result.
- **Bill scanner, plain PDFs**: reads "Total to pay / Amount due / Total due / Balance to pay", "Period: 1 Sep 2026 to 30 Sep 2026" (so the title gets "Sep 2026"), "Closing read / Opening read" with no date on the line (dated like the bill, the day after the period ends) and "Units used". These are fallbacks only: the EDF/OVO rules run first, unchanged. If the supplier was filled in from the top of the page, the banner says it's a best guess instead of "couldn't find the supplier".
- **Glossary**: APR only matches capitals (APR / APRC), so "6 Apr 2025" is no longer underlined.
- **Home due chip = Home Coming up**: Home's Coming up lists everything due in the next 30 days (the same things the house's "N due within 30 days" chip counts, reminders included), plus the mortgage deal end from 6 months out. With nothing in 30 days it shows just the next thing. Heading: "Coming up · next 30 days".
- "1 photo" / "1 entry" plurals.

Continuity
- **"Soon" = 30 days** everywhere: `SOON_DAYS` 30 (was 60). Home chip, Home Coming up, the Logbook banner ("N due within 30 days", now links to Coming up and counts reminders too) and the orange "soon" colour. Insurance stays 30; the mortgage deal end keeps its 6-month window (labelled "deal ends in about 5 months"). The Coming up page keeps its labelled groups (Overdue, Next 30 days, Next 3 months, Later).
- **Year chips newest first** everywhere (`yearPicker` default). The Home Spending card only offers years with spending in them (a warranty with no cost no longer adds a £0 year).
- **Year in review electricity**: one basis on the page. With the Electricity page's "After EDF credits" switch on, the whole review counts bills after credits; off, as charged. The "at a glance" line, "Where it went" and the ⓘ note all say which.
- **Counts**: tiles read "N things · £X" ("2 jobs · £60", "1 warranty", "10 bills · £1,293", "4 policies · £719"). The insurance tile adds "· 3 current" when the year's count includes replaced policies. Year in review's job/receipt rows say "N with a cost". More says "88 entries + 2 reminders" (same as the Logbook).
- **Money**: refunds show a real minus "−£29.99" everywhere (utils `money()`), like credits. Year in review and the Mortgage "paid" table are in pounds and pence throughout; Home tiles stay whole pounds.
- **Printed report matches the app**: reminders under their own "Reminders" heading (not Jobs); bill titles without "– £amount"; the Mortgage heading shows the balance (and its date), not £0.00; only the latest mortgage entry shows "Deal ends …". Header count: "N entries + N reminders".
- **Coming up**: a mortgage deal end reads "Mortgage · deal ends in …" (was "Mortgage statement · …"). Home's Coming up shows a job's due date ("Job · due 28 Nov 2026"), not the date it was logged.
- **Insurance kinds**: Pet, Travel and Gadget / phone added. Saved as `insType: 'other'` + `insKind: 'pet'` (new optional field), so v15.24 phones show them as Other and keep the kind when they edit them (tested). An old test entry with insType 'pet' still reads as Pet.
- **Layout**: on phones the backup buttons stack (one line each); Home's Ask box is full width on desktop (was 640px over a full-width Scan button); entry titles may wrap to two lines on phones/tablets so "… bill Aug 2026" isn't cut.

Ideas built
- **Renewal price**: a policy that replaced another shows "Renewal price £262.40 a year, was £240.00 (+£22.40, +9%)". A current policy within 30 days of renewal gets a shop-around nudge with last time's price (or this year's).
- **Ask Hearth**: "this month" and "last month" (with their year; "last month" in January is December last year). "last year" already worked.
- **Mortgage**: "About £X today (estimate, after N payments since <statement date>)" under the balance; the Home tile shows "about £X owed · estimate, from <date>". A "Before your deal ends" checklist from 6 months before the deal end (check the ERC end, ask <lender> for a product transfer, compare with a broker, lock in a deal, check the new payment, add the new deal to Hearth). Ticks are kept on this phone only (localStorage `hearthbook.remortgage.<deal end>`), not backed up or synced.
- **Bill page**: Covers (month), Used (kWh from the reading before, with dates) and Cost per kWh (all-in, after credits if the bill has them), alongside the unit rate / standing charge rows that were already there when the bill has a tariff.
- **Running the house** (Year in review, current year): mortgage payment (+ regular overpayment), current insurance per month, average electricity bill over the last 12 months of bills → "£X a month".
- **Reminder presets**: Electrical safety check (EICR) every 5 years, Renew the EPC every 10 years, Change smoke alarm batteries yearly (boiler service and chimney sweep were already there).
- **Paid by** (optional, under More details on any entry except the mortgage): free text with suggestions ("Joint" + names you've used before). No names are in the code. Year in review shows a "Who paid" split once anything has one (insurance and mortgage not included). New optional field `paidBy`; v15.24 keeps it when it restores or edits an entry, and its backups carry it back (tested both ways).

Not built: the battery dashboard (waiting for the January 2027 install).

Unchanged: DB `kirk-road-logbook`, section ids (`meter` etc.), chartMode `bills`, `hearthbook-sync.json` v3, backup `kirk-road-logbook-backup` v1. New fields `paidBy` and `insKind` are optional and additive. sw cache `hearthbook-v16.0`, APP_VERSION 16.0.

## v16.1 — Audit 2 fixed, ideas built, app lighter (published 23 Nov 2026, 22:40 GMT; commit ba4144f)

Faults and continuity
- **Ask Hearth** understands: "what's due/overdue" (only things with a due date: overdue first, oldest first, then this month), "renewals / insurance this month" (renewals in the month plus monthly-paid policies), "when does my mortgage deal end", "how much did <name> pay" / "paid by <name>" (the Paid by field only, never notes or manuals). Curly or straight apostrophes both work. "This year"/"last year" use the Year in review total ("· £X as on Year in review", with a link). The insurance-only heading is "N current policies · M renewed or ended". The "Nothing found" line has no glossary underlines.
- **Renewed / ended policies** read "Renewed <date>" / "Ended" in grey everywhere (Logbook All, Ask, Coming up), never red.
- **One bill-month rule**: `js/billmonth.js` (cover period → month in the title → the YYYY-MM in the title → paid date), used by stats, drivetidy, parse and search. Every list (All, a year, search results) puts a bill under the month it covers, so Logbook month totals = Ask "this month/last month" = Year in review. A month heading has no total when it has only one entry.
- **Mortgage headline = today's estimate** everywhere: Mortgage page "About £107,624 today (est.)" with the statement figure underneath, the chart gets a dashed line to a hollow "today (est.)" point, the report heading says "About £X today (estimate)" with the statement under it. Home: the deal end has its own line under "Coming up · next 30 days" (not in the 30-day list) with the estimate, statement figure and checklist progress.
- **Wording**: insurance kind names ("Car insurance", "Gadget / phone insurance") on Home, Coming up, Logbook and the detail page, without repeating words already in the title; "in about N months" for anything 90+ days off; readings/kWh with no ".0"; Year in review hides "vs" when the earlier year had nothing; Running the house has its ⓘ next to the title and says "as charged"/"after credits"; scanner wording per kind (bill/policy/mortgage) and "about 5 MB".
- **Layout**: Home chips 44px tall; Year in review at a glance full width on desktop; reminder presets grouped (alarm batteries next to smoke alarms); duplicate `notes` key in usage.js removed.

Ideas built
- **Who paid**: bars like "Where it went"; tap a name → that year's Logbook filtered to them; "To split it evenly, Sam would pay Alex £X" (Joint/both/shared left out); "Not set" muted, last.
- **Logbook "Paid by" filter** next to the room filter (only when some entry has Paid by).
- **Renewal nudge on Home** for a current policy renewing within 30 days ("Shop around before it renews: now £390.00 a year").
- **Report**: Running the house section, "Paid by X" per item, bills "Used N kWh · about Xp per kWh all-in".
- **Remortgage checklist ticks sync**: stored on the mortgage set-up entry (or the latest statement if there's no set-up) as optional `remortgageChecklist: { dealEnd, done: [ids] }`, so they go into backups and Drive sync. Old localStorage ticks are read as a fallback and still written. v16.0/v15.24 keep the field when they edit or back up (tested) but don't show the ticks.

Lighter
- Service worker installs with `cache: 'no-cache'` (asks GitHub if each file changed instead of re-downloading the copy the page just loaded). Never an old copy.
- icon-512 / icon-maskable-512 no longer precached (and all icons re-saved losslessly, pixel-identical: 512 94→39 KB, maskable 77→27 KB).
- The scanner (OCR + PDF reader, about 5 MB) downloads only on Wi-Fi/ethernet (and not with Data Saver) or when the scanner is first opened; offline before then it says so and offers "add by hand".
- Font WOFF2 (39→31 KB).
- backup, drivebackup, usage and manuallookup load on demand (still precached). sync and the Drive modules stay at start-up.
- Manuals 61.8 → 39.5 MB (lossless re-save; Beldray's huge photo downscaled; Shelly Pro 4PM V2 re-rendered at 300 dpi). Same file names; cache name `hearthbook-manuals-v1` kept so saved manuals aren't wiped.
- Skipped: minified bundle (tests read the source; no build step on Pages), fast OCR model (less accurate), WebP photos (changes backups).

Unchanged: DB `kirk-road-logbook`, section ids, chartMode `bills`, `hearthbook-sync.json` v3, backup v1. New optional field `remortgageChecklist` only. sw cache `hearthbook-v16.1`, APP_VERSION 16.1.


## v16.2 — who paid, bills vs the usage file, the extra phone reminder (published 30 Nov 2026)

- **Paid by under the totals.** `js/paidby.js` is the one "who paid" split (names come only from the Paid by field on your own entries; nothing is built in). Home's "Spent in" card and the Logbook total line now show "Paid by  Name £… · Name £… · not set £…" once anything has a Paid by; tap a name to see the Logbook for that year filtered to them. Year in review's "Who paid" uses the same split. Insurance and mortgage payments are never in it (as before); with "Include mortgage" on, the line says "mortgage not included". Hidden when the Logbook is already filtered to one payer.
- **Bills vs the usage file.** `js/billcheck.js`: each bill's kWh (its reading minus the one before) is compared with the imported usage file's kWh for the same dates (each month's kWh shared evenly over its days). Only bills whose dates the file fully covers with whole months are checked. A bill is flagged when it's off by more than **both** 15% and 25 kWh. Shown on the Electricity page under "Electricity use by month" (a tick line when they all match, or an orange box naming each bill with both figures), on the usage import preview, and as a "Usage file" row on the bill's own page. Nothing is changed automatically.
- **The extra "N days before" reminder on Android.** The page now sends a reminder's extra early alert (`e: N`, 1–60 days, not 30/7) to the Android app with the other dates. The Android app 16.2 (bridge version 16) posts it in its 08:30 morning check (key `id|date|eN`, the same key the page uses, so never twice). With the older app (bridge 13) the page still shows it when Hearth is opened, as before. Older apps ignore the extra field.
- **Android app 16.2** (versionCode 16, versionName 16.2; release app-v16, Hearth-v16.2.apk): named "Hearth" on the phone (was "Hearthbook"); same package `io.github.mattytattie.hearthbook` and same signing key, so it installs over the top and keeps its data; the "Add bill" shortcut opens the scanner directly.

Unchanged: DB `kirk-road-logbook`, section ids, chartMode `bills`, `hearthbook-sync.json` v3, backup v1. No new saved fields. sw cache `hearthbook-v16.2`, APP_VERSION 16.2.

## v16.3 — Free Electricity Hours on EDF bills (published 7 Dec 2026)
- The scanner now fills in “Free Electricity Hours” credits (EDF’s current name for Flextras slots), and other dated credit lines printed under a Credits heading. Sunday Saver, Weekend Saver, Flextras and Christmas Day credit still work. Referral rewards, payments and refunds are still left out. The bill amount stays as charged; “After bill credits” on the Electricity page shows what was paid after them.
- sw cache `hearthbook-v16.3`, APP_VERSION 16.3. Unchanged: DB `kirk-road-logbook`, section ids, sync v3, backup v1. No new saved fields.

## v16.4 — after-credits switch, form folds, section tabs and the add screen
- The “After bill credits” switch now shows whenever any bill has credits, even if there is only one bill (it used to hide unless a usage chart was on screen). Turning it on takes the Electricity total to the net figure.
- Opening “Credits on the bill” scrolls the type and amount boxes above the Cancel/Save bar.
- Tapping a glossary word in that hint no longer covers those boxes (the pop-up sits above them).
- Section tabs on a narrow phone no longer show a cut-off label (for example “ceipts”). The row scrolls so you only see whole chips.
- On the add screen, the Warranty and Electricity bill tiles sit clear of the bottom bar.
- sw cache `hearthbook-v16.4`, APP_VERSION 16.4. Unchanged: DB `kirk-road-logbook`, section ids, sync v3, backup v1. No new saved fields.

## v16.5 — section tabs stay where you swipe them
- The section tab row still lines up the active chip (with whole labels, not a cut-off “ceipts”) when you open a section. After that it stays where you swipe it, and a sync redraw no longer jumps it back to the end.
- sw cache `hearthbook-v16.5`, APP_VERSION 16.5. Unchanged: DB `kirk-road-logbook`, section ids, sync v3, backup v1. No new saved fields.
