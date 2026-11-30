// =====================================================================
// paidby.js (v16.2) — the ONE "who paid" split, from the optional Paid by
// field on each entry. Names come only from the user's own entries (nothing
// built in). Used by the Home "Spent in" card, the Logbook total line and
// Year in review's "Who paid", so all three add up the same way.
// Pure functions, no DOM.
// =====================================================================

const pence = (v) => Math.round((Number(v) || 0) * 100);
export const payerKey = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
// "Joint", "Both", "Shared", "Us" are a shared pot, not a person (left out of "evens up").
export const isShared = (name) => /^(joint|both|shared|us)$/i.test(String(name || '').trim());

// split(items, value?) → { rows: [{ name, total, count }] biggest first,
//   unset: { total, count }, total, any }
// value(e) is what each entry adds (default its cost); entries that add 0 are skipped.
export function split(items, value = (e) => Number(e.cost) || 0) {
  const by = new Map();
  const unset = { p: 0, count: 0 };
  let all = 0;
  for (const e of items || []) {
    const p = pence(value(e));
    if (!p) continue;
    all += p;
    const raw = String(e.paidBy || '').replace(/\s+/g, ' ').trim();
    if (!raw) { unset.p += p; unset.count++; continue; }
    const k = payerKey(raw);
    const row = by.get(k) || { name: raw, p: 0, count: 0 };
    row.p += p; row.count++;
    by.set(k, row);
  }
  const rows = [...by.values()].sort((a, b) => b.p - a.p || a.name.localeCompare(b.name)).map((r) => ({ name: r.name, total: r.p / 100, count: r.count }));
  return { rows, unset: { total: unset.p / 100, count: unset.count }, total: all / 100, any: rows.length > 0 };
}

// "To split it evenly, Sam would pay Alex £378.25." — two people only
// (a shared "Joint" pot is left out), and only when the gap is £1 or more.
export function evensUp(rows) {
  const people = (rows || []).filter((r) => !isShared(r.name));
  if (people.length !== 2) return null;
  const gap = pence(people[0].total) - pence(people[1].total);
  if (Math.abs(gap) < 100) return null;
  const [hi, lo] = gap > 0 ? people : [people[1], people[0]];
  return { from: lo.name, to: hi.name, amount: Math.round(Math.abs(gap) / 2) / 100, leftOut: (rows || []).filter((r) => isShared(r.name)).map((r) => r.name) };
}
