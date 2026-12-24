import type { Entry, MonthKey, Store } from './types';

export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function monthKey(y: number, m: number): MonthKey {
  return `${y}-${m}`;
}

/** A month's entries in date order. Undated ones (older or imported) come first, in the order they were added. */
export function entriesFor(store: Store, y: number, m: number): Entry[] {
  const list = store.entries[monthKey(y, m)] ?? [];
  return list
    .map((e, i) => ({ e, i }))
    .sort((a, b) => (a.e.date ?? '').localeCompare(b.e.date ?? '') || a.i - b.i)
    .map(({ e }) => e);
}

/** Months since year 0, so months compare and sort as plain numbers. */
export function monthIndex(y: number, m: number): number {
  return y * 12 + m;
}

export function currentMonthIndex(): number {
  const now = new Date();
  return monthIndex(now.getFullYear(), now.getMonth());
}

/** The default starting balance in effect for a month (before any per-month override). */
export function defaultStartFor(store: Store, y: number, m: number): number {
  const idx = monthIndex(y, m);
  const steps = store.startDefaults;
  if (!steps.length) return 0;
  let amount = steps[0].amount;
  for (const step of steps) {
    if (step.from <= idx) amount = step.amount;
    else break;
  }
  return Number(amount) || 0;
}

/** The current default, as shown and edited in Settings. */
export function currentDefaultStart(store: Store): number {
  const idx = currentMonthIndex();
  return defaultStartFor(store, Math.floor(idx / 12), idx % 12);
}

export function hasStartOverride(store: Store, y: number, m: number): boolean {
  return store.starts[monthKey(y, m)] != null;
}

/** Starting balance for a month: per-month override, else the default in effect then. */
export function startFor(store: Store, y: number, m: number): number {
  const own = store.starts[monthKey(y, m)];
  if (own != null) return Number(own) || 0;
  return defaultStartFor(store, y, m);
}

/** The month new entries go to: the calendar month, or next month if it was started early. */
export function activeMonthIndex(store: Store): number {
  const real = currentMonthIndex();
  return Math.max(real, store.earlyStart?.month ?? 0);
}

export function activeMonth(store: Store): { y: number; m: number } {
  const idx = activeMonthIndex(store);
  return { y: Math.floor(idx / 12), m: idx % 12 };
}

/** True while next month has been started early and the calendar hasn't caught up. */
export function isEarlyStart(store: Store): boolean {
  return (store.earlyStart?.month ?? 0) > currentMonthIndex();
}

export function fmt(n: number, currency: string): string {
  return (n < 0 ? '−' : '') + currency + Math.abs(n).toFixed(2);
}

export function parseAmount(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  const amt = parseFloat(cleaned);
  if (isNaN(amt) || amt === 0) return null;
  return amt;
}

export interface MonthStats {
  out: number;
  inn: number;
  net: number;
  count: number;
  exCount: number;
}

// posted = entries where ex !== true; ignores account filter.
export function monthStats(store: Store, y: number, m: number): MonthStats {
  const all = entriesFor(store, y, m);
  const posted = all.filter((e) => !e.ex);
  const out = posted.filter((e) => e.amt > 0).reduce((a, e) => a + e.amt, 0);
  const inn = posted.filter((e) => e.amt < 0).reduce((a, e) => a - e.amt, 0);
  return { out, inn, net: out - inn, count: all.length, exCount: all.filter((e) => e.ex).length };
}

export interface CsvOptions {
  scope: 'month' | 'year';
  y: number;
  m: number;
  includeEx: boolean;
}

// Day-to-day amounts and follow-up amounts sit in separate columns, so each sums on its own in a spreadsheet.
const CSV_HEAD = (cur: string) =>
  ['Month', 'Date', `Amount (${cur})`, `Follow-up (${cur})`, 'Description', 'Paid with', 'Starting balance'].join(',');

function csvRow(store: Store, y: number, mi: number, e: Entry): string {
  const amt = e.amt.toFixed(2);
  return [
    `${SHORT[mi]} ${y}`,
    e.date ?? '',
    e.ex ? '' : amt,
    e.ex ? amt : '',
    `"${e.note.replace(/"/g, '""')}"`,
    e.pay ? `"${e.pay.replace(/"/g, '""')}"` : '',
    startFor(store, y, mi).toFixed(2),
  ].join(',');
}

/** A month's rows: day-to-day entries first, then follow-ups (when included). */
function monthRows(store: Store, y: number, mi: number, includeEx: boolean): string[] {
  const list = entriesFor(store, y, mi);
  const posted = list.filter((e) => !e.ex);
  const held = includeEx ? list.filter((e) => e.ex) : [];
  return [...posted, ...held].map((e) => csvRow(store, y, mi, e));
}

export function buildCsv(store: Store, opts: CsvOptions): string {
  const lines = [CSV_HEAD(store.currency)];
  const months = opts.scope === 'year' ? MONTHS.map((_, i) => i) : [opts.m];
  months.forEach((mi) => lines.push(...monthRows(store, opts.y, mi, opts.includeEx)));
  return lines.join('\n');
}

/** Every month that has entries, oldest first, follow-ups included. */
export function buildCsvAll(store: Store): string {
  const lines = [CSV_HEAD(store.currency)];
  Object.keys(store.entries)
    .map((key) => key.split('-').map(Number) as [number, number])
    .sort((a, b) => monthIndex(a[0], a[1]) - monthIndex(b[0], b[1]))
    .forEach(([y, mi]) => lines.push(...monthRows(store, y, mi, true)));
  return lines.join('\n');
}

export function csvFilename(opts: { scope: 'month' | 'year'; y: number; m: number; book?: string }): string {
  const slug = opts.book ? '-' + opts.book.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : '';
  return opts.scope === 'year'
    ? `ledger${slug}-${opts.y}.csv`
    : `ledger${slug}-${SHORT[opts.m].toLowerCase()}-${opts.y}.csv`;
}

export const MAIN_BOOK_ID = 'main';

/** Every budget, in display order, with the open one marked. */
export function bookList(store: Store): { id: string; name: string; active: boolean }[] {
  const activeId = store.bookId ?? MAIN_BOOK_ID;
  const all = [
    { id: activeId, name: store.bookName ?? 'Main', active: true },
    ...(store.otherBooks ?? []).map((b) => ({ id: b.id, name: b.name, active: false })),
  ];
  const order = store.bookOrder ?? [];
  return all.sort((a, b) => {
    const ia = order.indexOf(a.id);
    const ib = order.indexOf(b.id);
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
  });
}

/** Name of the open budget, only when there is more than one (for labels and file names). */
export function bookLabel(store: Store): string | undefined {
  return (store.otherBooks ?? []).length ? (store.bookName ?? 'Main') : undefined;
}

export interface ImportedEntry {
  amt: number;
  note: string;
  ex: boolean;
}

/**
 * Reads pasted lines like "12.50	Coffee" (amount first, then the description).
 * A minus sign means money in. Any * next to the amount flags the line as a follow-up.
 * Blank lines are ignored; lines without a readable amount come back in `skipped`.
 */
export function parseImport(text: string): { entries: ImportedEntry[]; skipped: string[] } {
  const entries: ImportedEntry[] = [];
  const skipped: string[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(/^(\**)\s*([-−–]?)\s*\$?\s*(\d[\d,]*(?:\.\d+)?|\.\d+)\s*(\**)\s*(.*)$/);
    if (!match) {
      skipped.push(line);
      continue;
    }
    const [, starsBefore, minus, num, starsAfter, rest] = match;
    // "1,234.50" uses a thousands comma; "12,5" uses a decimal comma.
    const clean = /,\d{1,2}$/.test(num) && !num.includes('.') ? num.replace(',', '.') : num.replace(/,/g, '');
    const value = parseFloat(clean);
    if (!value) {
      skipped.push(line);
      continue;
    }
    entries.push({
      amt: minus ? -value : value,
      note: rest.trim() || '—',
      ex: (starsBefore + starsAfter).length > 0,
    });
  }
  return { entries, skipped };
}

/** Local date as YYYY-MM-DD. */
export function isoDate(d: Date = new Date()): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** First and last day of a month as YYYY-MM-DD, for limiting the date picker. */
export function monthBounds(y: number, m: number): { min: string; max: string } {
  return { min: isoDate(new Date(y, m, 1)), max: isoDate(new Date(y, m + 1, 0)) };
}

/** Today if it falls in this month, otherwise no date. */
export function defaultDateFor(y: number, m: number): string | undefined {
  const now = new Date();
  return now.getFullYear() === y && now.getMonth() === m ? isoDate(now) : undefined;
}

/** "Dec 15" style label. */
export function shortDate(iso?: string): string {
  if (!iso) return '';
  const [yy, mm, dd] = iso.split('-').map(Number);
  if (!yy || !mm || !dd) return '';
  return `${SHORT[mm - 1]} ${dd}`;
}
