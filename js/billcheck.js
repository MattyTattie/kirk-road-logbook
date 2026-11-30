// =====================================================================
// billcheck.js (v16.2) — do the bills and the imported usage file agree?
// =====================================================================
// Each bill's kWh comes from its meter reading minus the reading before.
// The usage file (usage.js) gives kWh per calendar month. For each bill we
// share the file's months out over the bill's dates (a month's kWh spread
// evenly over its days) and compare. Only bills whose dates the file fully
// covers with whole months are checked. A bill is flagged when it's off by
// more than BOTH 15% and 25 kWh (small gaps are normal: readings on the day,
// rounding, a month shared over a bill's dates). Pure functions, no DOM.
// =====================================================================

export const TOLERANCE = { pct: 0.15, kwh: 25 };
const DAY = 86400000;
const dayNum = (iso) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / DAY;
const keyOf = (n) => { const d = new Date(n * DAY); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
const daysIn = (key) => new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 0)).getUTCDate();
const kwhUnit = (u) => !u || /kwh/i.test(u);

// What the file says for the days from → to (reading days; the "to" day not
// included, like the bill's own reading-to-reading gap). null if the file
// doesn't cover every one of those days with a whole month.
export function fileKwhBetween(months, fromIso, toIso) {
  const a = dayNum(fromIso), b = dayNum(toIso);
  if (!(b > a)) return null;
  let sum = 0;
  for (let n = a; n < b; n++) {
    const k = keyOf(n), m = months && months[k];
    if (!m || m.partial || !Number.isFinite(Number(m.kwh))) return null;
    sum += Number(m.kwh) / daysIn(k);
  }
  return Math.round(sum * 10) / 10;
}

// intervals: stats.usageIntervals(entries); months: usage.savedMonths(entry);
// monthOf(bill) → "YYYY-MM" the bill is for (billmonth.js rule).
// → [{ id, title, month, from, to, billKwh, fileKwh, diff, pct, flagged }], oldest first.
export function checkBills(intervals, months, monthOf = (e) => (e.date || '').slice(0, 7), tol = TOLERANCE) {
  const out = [];
  if (!months || !Object.keys(months).length) return out;
  for (const iv of intervals || []) {
    const bill = iv.to;
    if (!bill || bill.type !== 'meter' || !(Number(bill.cost) > 0) || !kwhUnit(iv.unit)) continue;
    const from = String(iv.from.date || '').slice(0, 10), to = String(bill.date || '').slice(0, 10);
    if (!/^\d{4}-\d\d-\d\d$/.test(from) || !/^\d{4}-\d\d-\d\d$/.test(to)) continue;
    const fileKwh = fileKwhBetween(months, from, to);
    if (fileKwh === null) continue;
    const billKwh = Math.round(iv.used * 10) / 10;
    const diff = Math.round((billKwh - fileKwh) * 10) / 10;
    const pct = fileKwh > 0 ? diff / fileKwh : (billKwh > 0 ? 1 : 0);
    out.push({ id: bill.id, title: bill.title || '', month: monthOf(bill) || to.slice(0, 7), from, to, billKwh, fileKwh, diff, pct,
      flagged: Math.abs(diff) > tol.kwh && Math.abs(pct) > tol.pct });
  }
  return out.sort((x, y) => x.to.localeCompare(y.to));
}

// Plain words for one flagged bill (month label passed in, e.g. "Oct 2026").
export function mismatchText(r, monthLabel) {
  const more = r.diff > 0;
  const p = Math.round(Math.abs(r.pct) * 100);
  return `${monthLabel} bill: the meter readings give ${fmt(r.billKwh)} kWh, the usage file about ${fmt(r.fileKwh)} kWh for the same dates (${fmt(Math.abs(r.diff))} kWh, ${p}% ${more ? 'more' : 'less'} on the bill).`;
}
export const mismatchHint = 'Worth a look: one of the readings may be an estimate or typed in wrong, or the bill is for different dates.';
const fmt = (v) => Math.round(v).toLocaleString('en-GB');
