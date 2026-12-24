// Builds the styled Excel export (latte theme): a Ledger sheet with summary boxes, totals by
// account and a filterable entries table, plus a Follow-ups sheet. Follow-ups sit in their own
// column, so the main Amount total never includes them.

import { bookList, entriesFor, MAIN_BOOK_ID, MONTHS, monthIndex, SHORT, startFor } from './logic';
import type { Store } from './types';
import { makeZip } from './zip';

export type XlsxScope = 'month' | 'year' | 'all';

export interface XlsxOptions {
  scope: XlsxScope;
  y: number;
  m: number;
  includeEx: boolean;
}

const T = {
  band: '4A3A2C', bandText: 'FBF6EF', bandSub: 'D9CBB8', head: '8C5A3A', ink: '4A3A2C', muted: '7E6A56',
  fuFill: 'FBE9CC', fuText: '8A5A12', fuHead: 'C7822A', green: '4F7A4A', strip: ['8C5A3A', 'D9CBB8'], input: '1F4FA8',
};
const FONT = 'Arial';
const TITLE_FONT = 'Georgia';

// ---------------- styles ----------------

interface StyleSpec {
  font?: { size?: number; bold?: boolean; italic?: boolean; color?: string; name?: string };
  fill?: string;
  border?: { top?: string; bottom?: string };
  numFmt?: 'money' | 'date';
  align?: 'left' | 'right' | 'center';
  indent?: number;
  vcenter?: boolean;
}

class Styles {
  fonts: string[] = [];
  fills: string[] = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  borders: string[] = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
  xfs: string[] = [];
  private keys = new Map<string, number>();
  constructor(private currency: string) {
    this.get({}); // style 0
  }
  private idx(list: string[], xml: string): number {
    const i = list.indexOf(xml);
    if (i >= 0) return i;
    list.push(xml);
    return list.length - 1;
  }
  get(s: StyleSpec): number {
    const key = JSON.stringify(s);
    const hit = this.keys.get(key);
    if (hit != null) return hit;
    const f = s.font ?? {};
    const fontXml = `<font>${f.bold ? '<b/>' : ''}${f.italic ? '<i/>' : ''}<sz val="${f.size ?? 10}"/><color rgb="FF${f.color ?? T.ink}"/><name val="${f.name ?? FONT}"/></font>`;
    const fontId = this.idx(this.fonts, fontXml);
    const fillId = s.fill ? this.idx(this.fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${s.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
    const b = s.border;
    const borderId = b
      ? this.idx(
          this.borders,
          `<border><left/><right/>${b.top ? `<top style="thin"><color rgb="FF${b.top}"/></top>` : '<top/>'}${b.bottom ? `<bottom style="thin"><color rgb="FF${b.bottom}"/></bottom>` : '<bottom/>'}<diagonal/></border>`,
        )
      : 0;
    const numFmtId = s.numFmt === 'money' ? 164 : s.numFmt === 'date' ? 165 : 0;
    const align =
      s.align || s.indent || s.vcenter
        ? `<alignment${s.align || s.indent ? ` horizontal="${s.align ?? 'left'}"` : ''}${s.vcenter ? ' vertical="center"' : ''}${s.indent ? ` indent="${s.indent}"` : ''}/>`
        : '';
    const xf = `<xf numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}"${numFmtId ? ' applyNumberFormat="1"' : ''} applyFont="1"${fillId ? ' applyFill="1"' : ''}${borderId ? ' applyBorder="1"' : ''}${align ? ' applyAlignment="1">' + align + '</xf>' : '/>'}`;
    this.xfs.push(xf);
    const id = this.xfs.length - 1;
    this.keys.set(key, id);
    return id;
  }
  xml(): string {
    const cur = esc(this.currency).replace(/"/g, '');
    const money = `&quot;${cur}&quot;#,##0.00;-&quot;${cur}&quot;#,##0.00;&quot;&quot;`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="${money}"/><numFmt numFmtId="165" formatCode="mmm d"/></numFmts>
<fonts count="${this.fonts.length}">${this.fonts.join('')}</fonts>
<fills count="${this.fills.length}">${this.fills.join('')}</fills>
<borders count="${this.borders.length}">${this.borders.join('')}</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${this.xfs.length}">${this.xfs.join('')}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
  }
}

// ---------------- sheets ----------------

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function colName(c: number): string {
  let s = '';
  for (c++; c > 0; c = Math.floor((c - 1) / 26)) s = String.fromCharCode(65 + ((c - 1) % 26)) + s;
  return s;
}

type Val = string | number | null | undefined;

class Sheet {
  private rows = new Map<number, Map<number, string>>();
  private heights = new Map<number, number>();
  merges: string[] = [];
  widths: number[] = [];
  freezeRow = 0;
  filter = '';
  constructor(public name: string) {}
  /** Row and column are 1-based / 0-based: (row, col). */
  set(row: number, col: number, value: Val, style = 0, formula?: string) {
    const ref = colName(col) + row;
    let xml: string;
    if (formula) {
      const v = typeof value === 'number' && Number.isFinite(value) ? `<v>${round(value)}</v>` : '';
      xml = `<c r="${ref}" s="${style}"><f>${esc(formula)}</f>${v}</c>`;
    } else if (typeof value === 'number') {
      xml = `<c r="${ref}" s="${style}"><v>${round(value)}</v></c>`;
    } else if (value != null && value !== '') {
      xml = `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${esc(String(value))}</t></is></c>`;
    } else {
      xml = `<c r="${ref}" s="${style}"/>`;
    }
    if (!this.rows.has(row)) this.rows.set(row, new Map());
    this.rows.get(row)!.set(col, xml);
  }
  height(row: number, h: number) {
    this.heights.set(row, h);
  }
  merge(range: string) {
    this.merges.push(range);
  }
  xml(): string {
    const rowNums = [...new Set([...this.rows.keys(), ...this.heights.keys()])].sort((a, b) => a - b);
    const data = rowNums
      .map((r) => {
        const cells = [...(this.rows.get(r) ?? new Map()).entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]).join('');
        const h = this.heights.get(r);
        return `<row r="${r}"${h ? ` ht="${h}" customHeight="1"` : ''}>${cells}</row>`;
      })
      .join('');
    const cols = this.widths.length
      ? `<cols>${this.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
      : '';
    const pane = this.freezeRow
      ? `<pane ySplit="${this.freezeRow}" topLeftCell="A${this.freezeRow + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${this.freezeRow + 1}" sqref="A${this.freezeRow + 1}"/>`
      : '';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<sheetViews><sheetView workbookViewId="0" showGridLines="0">${pane}</sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>${cols}
<sheetData>${data}</sheetData>${this.filter ? `<autoFilter ref="${this.filter}"/>` : ''}${
      this.merges.length ? `<mergeCells count="${this.merges.length}">${this.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''
    }
<printOptions horizontalCentered="1"/>
<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>
<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
  }
}
const round = (n: number) => Math.round(n * 100) / 100;

// ---------------- data ----------------

interface Row {
  date?: string; // YYYY-MM-DD
  month: string; // "Dec 2026"
  note: string;
  pay?: string;
  amt: number;
  ex: boolean;
}

function excelDate(iso: string): number | undefined {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return undefined;
  return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000;
}

function collect(store: Store, opts: XlsxOptions): { rows: Row[]; months: [number, number][] } {
  let months: [number, number][];
  if (opts.scope === 'month') months = [[opts.y, opts.m]];
  else if (opts.scope === 'year') months = MONTHS.map((_, i) => [opts.y, i] as [number, number]);
  else
    months = Object.keys(store.entries)
      .map((k) => k.split('-').map(Number) as [number, number])
      .sort((a, b) => monthIndex(a[0], a[1]) - monthIndex(b[0], b[1]));
  const rows: Row[] = [];
  for (const [y, m] of months) {
    for (const e of entriesFor(store, y, m)) {
      if (e.ex && !opts.includeEx) continue;
      rows.push({ date: e.date, month: `${SHORT[m]} ${y}`, note: e.note, pay: e.pay, amt: e.amt, ex: !!e.ex });
    }
  }
  return { rows, months };
}

/** Every budget is in the one file, so the name doesn't single one out. */
export function xlsxFilename(_store: Store, opts: { scope: XlsxScope; y: number; m: number }): string {
  const slug = '';
  if (opts.scope === 'all') return `ledger${slug}-everything.xlsx`;
  if (opts.scope === 'year') return `ledger${slug}-${opts.y}.xlsx`;
  return `ledger${slug}-${SHORT[opts.m].toLowerCase()}-${opts.y}.xlsx`;
}

// ---------------- workbook ----------------

/** The store as seen from one budget: that budget's balances and entries, everything else shared. */
function viewOf(store: Store, id: string): Store {
  if (id === (store.bookId ?? MAIN_BOOK_ID)) return store;
  const b = (store.otherBooks ?? []).find((x) => x.id === id)!;
  return { ...store, bookId: b.id, bookName: b.name, startDefaults: b.startDefaults, starts: b.starts, entries: b.entries };
}

/** Excel tab names: at most 31 characters, none of : \ / ? * [ ], and no repeats. */
function tabName(text: string, taken: Set<string>): string {
  const base = text.replace(/[:\\/?*\[\]]/g, ' ').replace(/^'+|'+$/g, '').trim().slice(0, 31) || 'Budget';
  let name = base;
  for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${base.slice(0, 28)} ${i}`;
  taken.add(name.toLowerCase());
  return name;
}

/**
 * One workbook for every budget. With a single budget the tabs are "Ledger" and "Follow-ups";
 * with more, each budget gets a tab named after it plus "<name> follow-ups", in the app's budget order.
 */
export function buildXlsx(store: Store, opts: XlsxOptions, now = new Date()): Uint8Array {
  const S = new Styles(store.currency);
  const books = bookList(store);
  const taken = new Set<string>();
  const sheets: { name: string; xml: string; filter?: string }[] = [];
  for (const b of books) {
    const single = books.length === 1;
    const ledgerName = tabName(single ? 'Ledger' : b.name, taken);
    const fuName = tabName(single ? 'Follow-ups' : `${b.name.slice(0, 20)} follow-ups`, taken);
    const built = buildBook(viewOf(store, b.id), opts, now, S, ledgerName, fuName);
    sheets.push({ name: ledgerName, xml: built.ledger, filter: built.filter });
    sheets.push({ name: fuName, xml: built.followUps });
  }

  const enc = new TextEncoder();
  const attr = (t: string) => esc(t).replace(/"/g, '&quot;');
  const quoted = (t: string) => `'${t.replace(/'/g, "''")}'`;
  const overrides = sheets
    .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
    .join('');
  const sheetTags = sheets.map((sh, i) => `<sheet name="${attr(sh.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('');
  const names = sheets
    .map((sh, i) => (sh.filter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${esc(quoted(sh.name))}!${sh.filter}</definedName>` : ''))
    .join('');
  const rels = sheets
    .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
    .join('');
  const files: [string, string][] = [
    [
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${overrides}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    ],
    [
      '_rels/.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      'xl/workbook.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${sheetTags}</sheets><definedNames>${names}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
    ],
    [
      'xl/_rels/workbook.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ],
    ...sheets.map((sh, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, sh.xml]),
    ['xl/styles.xml', S.xml()],
  ];
  return makeZip(files.map(([name, xml]) => ({ name, data: enc.encode(xml) })));
}

/** The Ledger and Follow-ups tabs for one budget. */
function buildBook(store: Store, opts: XlsxOptions, now: Date, S: Styles, ledgerName: string, fuName: string): { ledger: string; followUps: string; filter: string } {
  const { rows, months } = collect(store, opts);
  const day = rows.filter((r) => !r.ex);
  const fus = rows.filter((r) => r.ex);
  const sum = (list: Row[], f: (r: Row) => boolean) => list.filter(f).reduce((t, r) => t + r.amt, 0);

  const period =
    opts.scope === 'month' ? `${MONTHS[opts.m]} ${opts.y}` : opts.scope === 'year' ? String(opts.y) : 'All months';
  const budget = `${store.bookName ?? 'Main'} budget`;
  const exported = `exported ${SHORT[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()}`;
  const startTotal = months.reduce((t, [y, m]) => t + startFor(store, y, m), 0);

  // ---- Ledger sheet ----
  const ws = new Sheet(ledgerName);
  ws.widths = [11, 13, 36, 16, 14, 13, 3, 18, 13, 13];
  const lastCol = 9; // J
  const band = (row: number, text: string, size: number, bold: boolean, color: string, h: number, title = false) => {
    ws.merge(`A${row}:J${row}`);
    for (let c = 0; c <= lastCol; c++)
      ws.set(row, c, c === 0 ? text : null, S.get({ fill: T.band, font: { size, bold, color, name: title ? TITLE_FONT : FONT }, vcenter: true, indent: 1 }));
    ws.height(row, h);
  };
  band(1, `${ledgerName === 'Ledger' ? 'Ledger' : store.bookName ?? 'Main'} · ${period}`, 20, true, T.bandText, 36, true);
  band(2, `${budget} · ${exported}`, 10, false, T.bandSub, 20);
  for (let c = 0; c <= lastCol; c++) ws.set(3, c, null, S.get({ fill: T.strip[c % 2] }));
  ws.height(3, 6);

  const label = (r: number, c: number, text: string, opt: { bold?: boolean; color?: string; size?: number; fill?: string } = {}) =>
    ws.set(r, c, text, S.get({ font: { size: opt.size ?? 10, bold: opt.bold, color: opt.color ?? T.muted }, fill: opt.fill }));
  const money = (r: number, c: number, v: number, f?: string, opt: { bold?: boolean; color?: string; size?: number; fill?: string; top?: string } = {}) =>
    ws.set(r, c, v, S.get({ numFmt: 'money', align: 'right', font: { size: opt.size ?? 10.5, bold: opt.bold, color: opt.color ?? T.ink }, fill: opt.fill, border: opt.top ? { top: opt.top } : undefined }), f);
  const underline = (r: number, c0: number, c1: number, color: string, text: string, textColor: string) => {
    for (let c = c0; c <= c1; c++) ws.set(r, c, c === c0 ? text : null, S.get({ font: { bold: true, color: textColor }, border: { bottom: color } }));
  };

  // Entries table position depends on the number of accounts.
  const named = store.payMethods ?? [];
  const extra = [...new Set(rows.map((r) => r.pay).filter((p): p is string => !!p && !named.includes(p)))];
  const accounts = [...named.filter((n) => rows.some((r) => r.pay === n)), ...extra];
  const untagged = rows.some((r) => !r.pay);
  const acctRows = accounts.length + (untagged ? 1 : 0);
  const head = 12 + Math.max(acctRows, 1) + 2; // header row of the entries table
  const first = head + 1;
  const last = first + Math.max(rows.length, 1) - 1;
  const totals = last + 1;
  // Entries table columns: A Date, B Amount, C Description, D Paid with, E Follow-up, F Status.
  const D = `$B$${first}:$B$${last}`; // day-to-day amounts
  const E = `$E$${first}:$E$${last}`; // follow-up amounts
  const C = `$D$${first}:$D$${last}`; // paid with

  const spent = sum(day, (r) => r.amt > 0);
  const moneyIn = -sum(day, (r) => r.amt < 0);
  const fuSpent = sum(fus, (r) => r.amt > 0);
  const fuIn = -sum(fus, (r) => r.amt < 0);

  // Your balance (day-to-day only)
  underline(5, 0, 3, T.head, 'Your balance', T.head);
  label(6, 0, months.length > 1 ? `Starting balances (${months.length} months)` : 'Starting balance');
  money(6, 3, startTotal, undefined, { color: T.input });
  label(6, 4, 'from your Settings', { size: 8.5 });
  label(7, 0, 'Spent');
  money(7, 3, spent, `SUMIFS(${D},${D},">0")`);
  label(8, 0, 'Money in');
  money(8, 3, moneyIn, `-SUMIFS(${D},${D},"<0")`, { color: T.green });
  for (let c = 0; c <= 2; c++) ws.set(9, c, c === 0 ? (months.length > 1 ? 'Left over' : 'Left this month') : null, S.get({ font: { size: 11, bold: true, color: T.ink }, border: { top: T.ink } }));
  money(9, 3, startTotal - spent + moneyIn, 'D6-D7+D8', { bold: true, size: 13, top: T.ink });

  // Follow-ups (separate)
  for (let c = 7; c <= 9; c++) ws.set(5, c, c === 7 ? 'Follow-ups (not in your balance)' : null, S.get({ font: { bold: true, color: T.fuText }, border: { bottom: T.fuHead } }));
  const fuLabel = (r: number, text: string, bold = false) => {
    ws.set(r, 7, text, S.get({ font: { bold, color: T.fuText }, fill: T.fuFill }));
    ws.set(r, 8, null, S.get({ fill: T.fuFill }));
  };
  fuLabel(6, 'Spent');
  money(6, 9, fuSpent, `SUMIFS(${E},${E},">0")`, { color: T.fuText, fill: T.fuFill });
  fuLabel(7, 'Money in');
  money(7, 9, fuIn, `-SUMIFS(${E},${E},"<0")`, { color: T.green, fill: T.fuFill });
  fuLabel(8, 'Net to sort out', true);
  money(8, 9, fuSpent - fuIn, 'J6-J7', { bold: true, color: T.fuText, fill: T.fuFill });

  // By account
  underline(11, 0, 1, T.head, 'By account', T.head);
  ws.set(11, 2, 'Spent', S.get({ font: { bold: true, color: T.head }, border: { bottom: T.head }, align: 'right' }));
  ws.set(11, 3, 'Follow-ups', S.get({ font: { bold: true, color: T.fuText }, border: { bottom: T.head }, align: 'right' }));
  if (!acctRows) label(12, 0, 'Tag entries with a card or account in the app to see totals here.', { size: 9 });
  [...accounts, ...(untagged ? [''] : [])].forEach((a, i) => {
    const r = 12 + i;
    label(r, 0, a || 'Not tagged', { color: a ? T.ink : T.muted });
    const crit = a ? `"${a.replace(/"/g, '""')}"` : '""';
    money(r, 2, sum(day, (x) => (x.pay ?? '') === a && x.amt > 0), `SUMIFS(${D},${C},${crit},${D},">0")`);
    money(r, 3, sum(fus, (x) => (x.pay ?? '') === a && x.amt > 0), `SUMIFS(${E},${C},${crit},${E},">0")`, { color: T.fuText });
  });

  // Entries table
  const hdr = ['Date', 'Amount', 'Description', 'Paid with', 'Follow-up', 'Status'];
  hdr.forEach((h, c) =>
    ws.set(head, c, h, S.get({ font: { bold: true, color: 'FFFFFF' }, fill: h === 'Follow-up' ? T.fuHead : T.head, align: c === 1 || c === 4 ? 'right' : 'left', indent: c === 2 || c === 5 ? 1 : undefined, vcenter: true })),
  );
  ws.height(head, 22);
  if (!rows.length) label(first, 2, 'No entries for this period.');
  rows.forEach((r, i) => {
    const row = first + i;
    const fill = r.ex ? T.fuFill : undefined;
    const color = r.ex ? T.fuText : T.ink;
    const serial = r.date ? excelDate(r.date) : undefined;
    ws.set(row, 0, serial ?? r.month, S.get({ numFmt: serial != null ? 'date' : undefined, font: { color }, fill }));
    const amtStyle = S.get({ numFmt: 'money', align: 'right', font: { color: r.amt < 0 ? T.green : color }, fill });
    ws.set(row, 1, r.ex ? null : r.amt, r.ex ? S.get({ fill }) : amtStyle);
    ws.set(row, 2, r.note === '—' ? '' : r.note, S.get({ font: { color }, fill, indent: 1 }));
    ws.set(row, 3, r.pay ?? null, S.get({ font: { color }, fill }));
    ws.set(row, 4, r.ex ? r.amt : null, r.ex ? amtStyle : S.get({ fill }));
    ws.set(row, 5, r.ex ? 'Follow-up' : 'Day-to-day', S.get({ font: { color }, fill, indent: 1 }));
  });
  for (let c = 0; c <= 5; c++) {
    const st = S.get({ font: { bold: true, color: c === 4 ? T.fuText : T.ink }, border: { top: T.head }, numFmt: c === 1 || c === 4 ? 'money' : undefined, align: c === 1 || c === 4 ? 'right' : undefined });
    if (c === 0) ws.set(totals, 0, 'Totals', st);
    else if (c === 1) ws.set(totals, 1, sum(day, () => true), st, `SUBTOTAL(109,B${first}:B${last})`);
    else if (c === 4) ws.set(totals, 4, sum(fus, () => true), st, `SUBTOTAL(109,E${first}:E${last})`);
    else ws.set(totals, c, null, st);
  }
  label(totals + 2, 0, 'Amount holds day-to-day entries only, so its total never includes follow-ups. Filter Paid with or Status to see one account or one kind; the totals follow the filter.', { size: 8.5 });
  ws.freezeRow = head;
  ws.filter = `A${head}:F${last}`;

  // ---- Follow-ups sheet ----
  const fs = new Sheet(fuName);
  fs.widths = [11, 13, 36, 16];
  fs.merge('A1:D1');
  for (let c = 0; c <= 3; c++)
    fs.set(1, c, c === 0 ? `${ledgerName === 'Ledger' ? 'Follow-ups' : `${store.bookName ?? 'Main'} follow-ups`} · ${period}` : null, S.get({ fill: T.fuFill, font: { size: 16, bold: true, color: T.fuText, name: TITLE_FONT }, vcenter: true, indent: 1 }));
  fs.height(1, 30);
  fs.set(2, 0, 'Held for follow-up. Not counted in your balance.', S.get({ font: { size: 9, italic: true, color: T.muted } }));
  ['Date', 'Amount', 'Description', 'Paid with'].forEach((h, c) =>
    fs.set(4, c, h, S.get({ font: { bold: true, color: 'FFFFFF' }, fill: T.fuHead, align: c === 1 ? 'right' : 'left', indent: c === 2 ? 1 : undefined })),
  );
  if (!fus.length) fs.set(5, 2, opts.includeEx ? 'No follow-ups for this period.' : 'Follow-ups were left out of this export.', S.get({ font: { color: T.muted } }));
  fus.forEach((r, i) => {
    const row = 5 + i;
    const serial = r.date ? excelDate(r.date) : undefined;
    fs.set(row, 0, serial ?? r.month, S.get({ numFmt: serial != null ? 'date' : undefined }));
    fs.set(row, 1, r.amt, S.get({ numFmt: 'money', align: 'right', font: { color: r.amt < 0 ? T.green : T.ink } }));
    fs.set(row, 2, r.note === '—' ? '' : r.note, S.get({ indent: 1 }));
    fs.set(row, 3, r.pay ?? null);
  });
  const fl = 5 + Math.max(fus.length, 1);
  const rng = `B5:B${fl - 1}`;
  const tot = (r: number, text: string, v: number, f: string, color: string) => {
    for (const c of [0, 2, 3]) fs.set(r, c, c === 0 ? text : null, S.get({ font: { bold: true }, border: r === fl ? { top: T.fuHead } : undefined }));
    fs.set(r, 1, v, S.get({ numFmt: 'money', align: 'right', font: { bold: true, color, size: 10.5 }, border: r === fl ? { top: T.fuHead } : undefined }), f);
  };
  tot(fl, 'Spent', fuSpent, `SUMIFS(${rng},${rng},">0")`, T.ink);
  tot(fl + 1, 'Money in', fuIn, `-SUMIFS(${rng},${rng},"<0")`, T.green);
  tot(fl + 2, 'Net', fuSpent - fuIn, `B${fl}-B${fl + 1}`, T.fuText);

  return { ledger: ws.xml(), followUps: fs.xml(), filter: `$A$${head}:$F$${last}` };
}
