// Accounting export: money in (partner deposits), money out (expenses) and loan repayments for a period,
// as Excel, CSV, an import file for accounting software, a printable PDF report, JSON, or a zip of the slips.
// Everything is built on the phone: nothing is sent anywhere except where the person shares it.
import { state, todayISO } from './store.js';
import { fileGet } from './db.js';
import * as C from './calc.js';
import { h, money, fmtDate, toast, icon } from './ui.js';

const ex = { period: 'lasttax', from: '', to: '', inc: { in: true, out: true, loan: true } };
const pad = n => String(n).padStart(2, '0');
const lastDay = (y, m) => new Date(y, m, 0).getDate(); // m is 1-12
function range(p) {
  const t = new Date(), y = t.getFullYear(), m = t.getMonth() + 1;
  const ty = m >= 3 ? y : y - 1; // SA tax year: 1 March – end February
  const mon = (yy, mm) => [`${yy}-${pad(mm)}-01`, `${yy}-${pad(mm)}-${pad(lastDay(yy, mm))}`];
  switch (p) {
    case 'month': return mon(y, m);
    case 'last': return m === 1 ? mon(y - 1, 12) : mon(y, m - 1);
    case 'tax': return [`${ty}-03-01`, `${ty + 1}-02-${pad(lastDay(ty + 1, 2))}`];
    case 'lasttax': return [`${ty - 1}-03-01`, `${ty}-02-${pad(lastDay(ty, 2))}`];
    case 'year': return [`${y}-01-01`, `${y}-12-31`];
    case 'lastyear': return [`${y - 1}-01-01`, `${y - 1}-12-31`];
    case 'custom': return [ex.from || `${y}-01-01`, ex.to || todayISO()];
    default: return ['0000-01-01', '9999-12-31'];
  }
}
const PERIODS = [['month', 'This month'], ['last', 'Last month'], ['tax', 'This tax year (Mar–Feb)'], ['lasttax', 'Last tax year (Mar–Feb)'], ['year', 'This calendar year'], ['lastyear', 'Last calendar year'], ['all', 'Everything'], ['custom', 'Choose dates…']];
const TYPE = { monthly: 'Monthly contribution', 'flying-extra': 'Extra flying', other: 'Other deposit' };
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const pName = id => state.partners.find(p => p.id === id)?.name || '';
const catOf = id => state.categories.find(c => c.id === id);
const fundName = f => f === 'flying' ? 'Flying fund' : f === 'ownership' ? 'Ownership fund' : (f || '');

// ---------- the rows ----------
function collect() {
  const [from, to] = range(ex.period), inR = d => d >= from && d <= to, s = state;
  const moneyIn = !ex.inc.in ? [] : s.deposits.filter(d => inR(d.date)).sort((a, b) => a.date.localeCompare(b.date)).map(d => ({
    date: d.date, month: d.month || '', from: pName(d.partnerId) || 'Not a partner', type: TYPE[d.type] || 'Deposit',
    ownership: r2(d.ownership), flying: r2(d.flying), total: r2((Number(d.ownership) || 0) + (Number(d.flying) || 0)), note: d.note || '', ref: d.id }));
  const moneyOut = !ex.inc.out ? [] : s.expenses.filter(e => inR(e.date)).sort((a, b) => a.date.localeCompare(b.date)).map(e => {
    const v = C.expenseSplit(s, e), c = catOf(e.categoryId);
    return { date: e.date, vendor: e.vendor || '', description: e.description || '', category: c?.name || 'Uncategorised', fund: fundName(c?.fund),
      excl: r2(v.excl), vat: r2(v.vat), incl: r2(v.incl), slips: (e.fileIds || []).length, notes: e.notes || '', ref: e.id, fileIds: e.fileIds || [] };
  });
  const loans = !ex.inc.loan ? [] : s.loanPayments.filter(p => inR(p.date)).sort((a, b) => a.date.localeCompare(b.date)).map(p => {
    const L = (s.loans || []).find(l => l.id === p.loanId);
    const paidBy = !p.paidBy ? 'Aircraft account' : p.paidBy.startsWith('name:') ? p.paidBy.slice(5) : (s.partners.find(x => x.id === p.paidBy)?.name || 'Partner');
    return { date: p.date, loan: L?.name || 'Loan', lender: L?.lender || '', type: p.kind === 'capital' ? 'Capital payment' : 'Repayment', paidBy, fromAccount: !p.paidBy, amount: r2(p.amount), note: p.note || '', ref: p.id };
  });
  const ledger = [
    ...moneyIn.map(d => ({ date: d.date, dir: 'In', party: d.from, description: `${d.type}${d.month ? ' ' + d.month : ''}${d.note ? ': ' + d.note : ''}`, category: d.type, fund: d.flying && d.ownership ? 'Both funds' : d.flying ? 'Flying fund' : 'Ownership fund', excl: d.total, vat: 0, incl: d.total, signed: d.total, ref: d.ref })),
    ...moneyOut.map(e => ({ date: e.date, dir: 'Out', party: e.vendor, description: e.description || e.category, category: e.category, fund: e.fund, excl: e.excl, vat: e.vat, incl: e.incl, signed: -e.incl, ref: e.ref })),
    ...loans.filter(l => l.fromAccount).map(l => ({ date: l.date, dir: 'Out', party: l.lender || l.loan, description: `Loan ${l.type.toLowerCase()}: ${l.loan}${l.note ? ' (' + l.note + ')' : ''}`, category: 'Loan repayment', fund: 'Ownership fund', excl: l.amount, vat: 0, incl: l.amount, signed: -l.amount, ref: l.ref }))
  ].sort((a, b) => a.date.localeCompare(b.date) || (a.dir === b.dir ? 0 : a.dir === 'In' ? -1 : 1));
  const sum = (a, k) => r2(a.reduce((t, x) => t + (Number(x[k]) || 0), 0));
  const byCat = {};
  for (const e of moneyOut) { const c = byCat[e.category] ||= { category: e.category, fund: e.fund, n: 0, excl: 0, vat: 0, incl: 0 }; c.n++; c.excl += e.excl; c.vat += e.vat; c.incl += e.incl; }
  const cats = Object.values(byCat).map(c => ({ ...c, excl: r2(c.excl), vat: r2(c.vat), incl: r2(c.incl) })).sort((a, b) => b.incl - a.incl);
  const tot = { in: sum(moneyIn, 'total'), inOwn: sum(moneyIn, 'ownership'), inFly: sum(moneyIn, 'flying'), outIncl: sum(moneyOut, 'incl'), outExcl: sum(moneyOut, 'excl'), vat: sum(moneyOut, 'vat'), loans: sum(loans.filter(l => l.fromAccount), 'amount') };
  tot.net = r2(tot.in - tot.outIncl - tot.loans);
  return { from, to, moneyIn, moneyOut, loans, ledger, cats, tot };
}
const fileBase = d => `${state.settings.aircraft || 'ZS-MHV'} accounts ${d.from === '0000-01-01' ? 'all' : `${d.from} to ${d.to}`}`;
const periodLabel = d => d.from === '0000-01-01' ? 'All records' : `${fmtDate(d.from)} to ${fmtDate(d.to)}`;

// ---------- CSV ----------
const csvCell = v => { let t = String(v ?? ''); if (/^[=+\-@]/.test(t) && isNaN(Number(t))) t = "'" + t; return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
const csv = rows => '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');
const LEDGER_HEAD = ['Date', 'In / Out', 'From / paid to', 'Description', 'Category', 'Fund', 'Amount excl VAT', 'VAT', 'Amount incl VAT', 'Amount (+ in, − out)', 'Reference'];
const ledgerRows = d => d.ledger.map(x => [x.date, x.dir, x.party, x.description, x.category, x.fund, x.excl.toFixed(2), x.vat.toFixed(2), x.incl.toFixed(2), x.signed.toFixed(2), x.ref]);
const toCSV = d => csv([LEDGER_HEAD, ...ledgerRows(d)]);
// Bank-statement style file most packages import (Xero, QuickBooks, Sage): day/month/year dates, one signed amount.
const dmy = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const toImportCSV = d => csv([['Date', 'Amount', 'Payee', 'Description', 'Reference'], ...d.ledger.map(x => [dmy(x.date), x.signed.toFixed(2), x.party, x.description.startsWith(x.category) ? x.description : `${x.category}: ${x.description}`, x.ref])]);
const toJSON = d => JSON.stringify({ aircraft: state.settings.aircraft || 'ZS-MHV', from: d.from, to: d.to, generated: new Date().toISOString(), vatRegistered: !!state.settings.vatRegistered,
  totals: d.tot, moneyIn: d.moneyIn, moneyOut: d.moneyOut.map(({ fileIds, ...e }) => e), loanRepayments: d.loans, expensesByCategory: d.cats }, null, 2);

// ---------- zip (stored, no compression: slips are already compressed photos/PDFs) ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const enc = new TextEncoder();
function zip(files, type = 'application/zip') {
  const parts = [], central = []; let off = 0;
  const now = new Date(), dt = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)), dd = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate());
  for (const f of files) {
    const name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, dt, 2], [12, dd, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, name.length, 2], [28, 0, 2]].forEach(([o, v, n]) => n === 4 ? lh.setUint32(o, v, true) : lh.setUint16(o, v, true));
    parts.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, dt, 2], [14, dd, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4], [28, name.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, off, 4]].forEach(([o, v, n]) => n === 4 ? ch.setUint32(o, v, true) : ch.setUint16(o, v, true));
    central.push(new Uint8Array(ch.buffer), name);
    off += 30 + name.length + data.length;
  }
  const cSize = central.reduce((a, b) => a + b.length, 0), end = new DataView(new ArrayBuffer(22));
  [[0, 0x06054b50, 4], [4, 0, 2], [6, 0, 2], [8, files.length, 2], [10, files.length, 2], [12, cSize, 4], [16, off, 4], [20, 0, 2]].forEach(([o, v, n]) => n === 4 ? end.setUint32(o, v, true) : end.setUint16(o, v, true));
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type });
}

// ---------- Excel (.xlsx) ----------
const xml = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const colName = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
const serial = iso => (Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 86400000;
// A cell is {v, t}: t 'd' date (ISO string), 'n' number (2 decimals), 'i' whole number, 'b' bold text, otherwise text.
function sheetXML(rows, widths) {
  const cell = (c, ri, ci) => {
    const ref = colName(ci) + (ri + 1);
    if (c == null || c === '') return '';
    const o = typeof c === 'object' ? c : { v: c };
    if (o.t === 'd' && /^\d{4}-\d{2}-\d{2}$/.test(o.v)) return `<c r="${ref}" s="3"><v>${serial(o.v)}</v></c>`;
    if ((o.t === 'n' || o.t === 'i') && isFinite(o.v)) return `<c r="${ref}" s="${o.t === 'n' ? (o.b ? 4 : 2) : 0}"><v>${Number(o.v)}</v></c>`;
    return `<c r="${ref}" t="inlineStr"${o.t === 'b' || o.b ? ' s="1"' : ''}><is><t xml:space="preserve">${xml(o.v)}</t></is></c>`;
  };
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r, ri) => `<row r="${ri + 1}">${r.map((c, ci) => cell(c, ri, ci)).join('')}</row>`).join('')}</sheetData></worksheet>`;
}
function toXLSX(d) {
  const B = v => ({ v, t: 'b' }), D = v => ({ v, t: 'd' }), N = (v, b) => ({ v, t: 'n', b }), I = v => ({ v, t: 'i' });
  const sheets = [];
  sheets.push(['Summary', [
    [B(`${state.settings.aircraft || 'ZS-MHV'} accounts`), ''], ['Period', periodLabel(d)], ['Created', fmtDate(todayISO())], ['VAT registered', state.settings.vatRegistered ? 'Yes' : 'No'], [],
    [B('Money in'), ''], ['Ownership fund', N(d.tot.inOwn)], ['Flying fund', N(d.tot.inFly)], [B('Total in'), N(d.tot.in, true)], [],
    [B('Money out'), ''], ['Expenses excl VAT', N(d.tot.outExcl)], ['VAT on expenses', N(d.tot.vat)], ['Expenses incl VAT', N(d.tot.outIncl)], ...(ex.inc.loan ? [['Loan payments from the account', N(d.tot.loans)]] : []), [B('Total out'), N(r2(d.tot.outIncl + d.tot.loans), true)], [],
    [B('Net (in − out)'), N(d.tot.net, true)], [],
    [B('Expenses by category'), B('Fund'), B('Count'), B('Excl VAT'), B('VAT'), B('Incl VAT')],
    ...d.cats.map(c => [c.category, c.fund, I(c.n), N(c.excl), N(c.vat), N(c.incl)])
  ], [30, 18, 10, 14, 12, 14]]);
  sheets.push(['Ledger', [LEDGER_HEAD.map(B), ...d.ledger.map(x => [D(x.date), x.dir, x.party, x.description, x.category, x.fund, N(x.excl), N(x.vat), N(x.incl), N(x.signed), x.ref])], [12, 8, 22, 40, 20, 16, 14, 12, 14, 16, 16]]);
  if (ex.inc.in) sheets.push(['Money in', [['Date', 'For month', 'From', 'Type', 'Ownership fund', 'Flying fund', 'Total', 'Note', 'Reference'].map(B), ...d.moneyIn.map(x => [D(x.date), x.month, x.from, x.type, N(x.ownership), N(x.flying), N(x.total), x.note, x.ref])], [12, 10, 20, 22, 15, 13, 13, 30, 16]]);
  if (ex.inc.out) sheets.push(['Money out', [['Date', 'Paid to', 'Description', 'Category', 'Fund', 'Excl VAT', 'VAT', 'Incl VAT', 'Slips', 'Notes', 'Reference'].map(B), ...d.moneyOut.map(x => [D(x.date), x.vendor, x.description, x.category, x.fund, N(x.excl), N(x.vat), N(x.incl), I(x.slips), x.notes, x.ref])], [12, 22, 34, 20, 16, 13, 11, 13, 7, 30, 16]]);
  if (ex.inc.loan) sheets.push(['Loan repayments', [['Date', 'Loan', 'Lender', 'Type', 'Paid by', 'Amount', 'Note', 'Reference'].map(B), ...d.loans.map(x => [D(x.date), x.loan, x.lender, x.type, x.paidBy, N(x.amount), x.note, x.ref])], [12, 22, 22, 16, 20, 14, 30, 16]]);
  const ns = 'http://schemas.openxmlformats.org';
  const files = [
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
    { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${ns}/spreadsheetml/2006/main" xmlns:r="${ns}/officeDocument/2006/relationships"><sheets>${sheets.map(([n], i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${ns}/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${ns}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${ns}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${ns}/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs></styleSheet>` },
    ...sheets.map(([, rows, w], i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXML(rows, w) }))
  ];
  return zip(files, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

// ---------- slips ----------
const safe = t => String(t || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
async function toSlipsZip(d) {
  const files = [], index = [['File', 'Date', 'Paid to', 'Description', 'Category', 'Incl VAT', 'Reference']];
  for (const e of d.moneyOut) {
    let n = 0;
    for (const id of e.fileIds) {
      const f = await fileGet(id); if (!f?.blob) continue;
      const ext = (f.name.match(/\.(\w{2,5})$/) || [, f.type.includes('pdf') ? 'pdf' : 'jpg'])[1].toLowerCase();
      const name = `${e.date} ${safe(e.vendor || e.description || e.category)} R${e.incl.toFixed(2)}${e.fileIds.length > 1 ? ` (${++n})` : ''}.${ext}`;
      files.push({ name, data: new Uint8Array(await f.blob.arrayBuffer()) });
      index.push([name, e.date, e.vendor, e.description, e.category, e.incl.toFixed(2), e.ref]);
    }
  }
  if (!files.length) return null;
  files.unshift({ name: 'Index of slips.csv', data: csv(index) });
  return zip(files);
}

// ---------- PDF: a printable report; the phone's print screen saves it as a PDF ----------
function reportHTML(d) {
  const m = v => money(v, { dec: 2 });
  const tbl = (head, rows, numCols = []) => `<table><thead><tr>${head.map((x, i) => `<th class="${numCols.includes(i) ? 'n' : ''}">${h(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((x, i) => `<td class="${numCols.includes(i) ? 'n' : i === 0 ? 'dt' : ''}">${x}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${head.length}">None in this period</td></tr>`}</tbody></table>`;
  return `<div class="rpt">
    <h1>${h(state.settings.aircraft || 'ZS-MHV')} accounts</h1>
    <p>${h(periodLabel(d))} · created ${h(fmtDate(todayISO()))}${state.settings.vatRegistered ? ' · VAT registered' : ''}</p>
    <h2>Summary</h2>
    <table class="sum"><tbody>
      ${ex.inc.in ? `<tr><td>Money in: ownership fund</td><td class="n">${m(d.tot.inOwn)}</td></tr><tr><td>Money in: flying fund</td><td class="n">${m(d.tot.inFly)}</td></tr><tr class="b"><td>Total money in</td><td class="n">${m(d.tot.in)}</td></tr>` : ''}
      ${ex.inc.out ? `<tr><td>Expenses excl VAT</td><td class="n">${m(d.tot.outExcl)}</td></tr><tr><td>VAT on expenses</td><td class="n">${m(d.tot.vat)}</td></tr><tr class="b"><td>Expenses incl VAT</td><td class="n">${m(d.tot.outIncl)}</td></tr>` : ''}
      ${ex.inc.loan ? `<tr class="b"><td>Loan payments from the account</td><td class="n">${m(d.tot.loans)}</td></tr>` : ''}
      <tr class="b big"><td>Net (in − out)</td><td class="n">${m(d.tot.net)}</td></tr>
    </tbody></table>
    ${ex.inc.out && d.cats.length ? `<h2>Expenses by category</h2>${tbl(['Category', 'Fund', 'Count', 'Excl VAT', 'VAT', 'Incl VAT'], d.cats.map(c => [h(c.category), h(c.fund), c.n, m(c.excl), m(c.vat), m(c.incl)]), [2, 3, 4, 5])}` : ''}
    ${ex.inc.in ? `<h2>Money in</h2>${tbl(['Date', 'From', 'Type', 'Ownership', 'Flying', 'Total'], d.moneyIn.map(x => [h(fmtDate(x.date)), h(x.from), h(x.type + (x.month ? ' ' + x.month : '') + (x.note ? ': ' + x.note : '')), m(x.ownership), m(x.flying), m(x.total)]), [3, 4, 5])}` : ''}
    ${ex.inc.out ? `<h2>Money out</h2>${tbl(['Date', 'Paid to', 'Description', 'Category', 'Excl VAT', 'VAT', 'Incl VAT'], d.moneyOut.map(x => [h(fmtDate(x.date)), h(x.vendor), h(x.description), h(x.category), m(x.excl), m(x.vat), m(x.incl)]), [4, 5, 6])}` : ''}
    ${ex.inc.loan && d.loans.length ? `<h2>Loan repayments</h2>${tbl(['Date', 'Loan', 'Type', 'Paid by', 'Amount'], d.loans.map(x => [h(fmtDate(x.date)), h(x.loan), h(x.type), h(x.paidBy), m(x.amount)]), [4])}` : ''}
  </div>`;
}
function printReport(d) {
  document.getElementById('print-root')?.remove();
  const el = document.createElement('div');
  el.id = 'print-root'; el.innerHTML = reportHTML(d);
  document.body.appendChild(el);
  document.documentElement.classList.add('printing');
  const prevTitle = document.title; document.title = fileBase(d);
  const done = () => { document.documentElement.classList.remove('printing'); el.remove(); document.title = prevTitle; window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => { window.print(); setTimeout(() => { if (!matchMedia('print').matches) done(); }, 1000); }, 50);
}

// ---------- hand the file over: share sheet on a phone, a download on a computer ----------
async function deliver(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  const phone = navigator.maxTouchPoints > 0 && /iPhone|iPad|Android|Mobile/i.test(navigator.userAgent);
  if (phone && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  toast(`Saved ${name}`, 'good');
}

const FORMATS = [
  ['xlsx', 'Excel workbook', 'Summary, ledger, money in, money out and loan sheets (.xlsx)', 'chart'],
  ['csv', 'CSV ledger', 'One table of every entry, for any spreadsheet (.csv)', 'file'],
  ['import', 'Accounting import', 'Bank-statement style file for Xero, QuickBooks or Sage (.csv)', 'bank'],
  ['pdf', 'PDF report', 'Opens the print screen: choose Save as PDF, or share it', 'pdf'],
  ['json', 'JSON', 'Raw data, for other software (.json)', 'doc'],
  ['slips', 'Slips (zip)', 'Every slip photo and PDF in the period, named by date and amount (.zip)', 'image']
];

export const exportView = {
  title: 'Accounting export',
  render() {
    const d = collect(), m = v => money(v);
    return `
    <section class="card">
      <h3>What to export</h3>
      <form class="form" data-exf>
        <label>Period<select name="period">${PERIODS.map(([k, l]) => `<option value="${k}" ${ex.period === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <div class="two" data-custom ${ex.period === 'custom' ? '' : 'hidden'}><label>From<input type="date" name="from" value="${h(ex.period === 'custom' ? d.from : ex.from)}"></label><label>To<input type="date" name="to" value="${h(ex.period === 'custom' ? d.to : ex.to)}"></label></div>
        <div class="ex-inc">
          <label class="check"><input type="checkbox" name="in" ${ex.inc.in ? 'checked' : ''}> Money in (partner deposits)</label>
          <label class="check"><input type="checkbox" name="out" ${ex.inc.out ? 'checked' : ''}> Money out (expenses)</label>
          <label class="check"><input type="checkbox" name="loan" ${ex.inc.loan ? 'checked' : ''}> Loan repayments</label>
        </div>
      </form>
    </section>
    <section class="card" data-exsum>
      <h3>${h(periodLabel(d))}</h3>
      <div class="stat-row">
        <div><span class="muted">Money in</span><b class="pos">${m(d.tot.in)}</b><span class="muted small">${d.moneyIn.length} deposit${d.moneyIn.length === 1 ? '' : 's'}</span></div>
        <div><span class="muted">Money out</span><b class="neg">${m(r2(d.tot.outIncl + d.tot.loans))}</b><span class="muted small">${d.moneyOut.length} expense${d.moneyOut.length === 1 ? '' : 's'}${d.loans.length ? ` · ${d.loans.length} loan` : ''}</span></div>
        <div><span class="muted">Net</span><b>${m(d.tot.net)}</b></div>
      </div>
      ${ex.inc.out ? `<p class="muted small">Expenses ${m(d.tot.outExcl)} excl VAT + ${m(d.tot.vat)} VAT${state.settings.vatRegistered ? ' (claimable)' : ''} = ${m(d.tot.outIncl)}.</p>` : ''}
    </section>
    <section class="card">
      <h3>Choose a format</h3>
      <ul class="list compact ex-formats">${FORMATS.map(([k, t, sub, ic]) => `<li><button class="row" data-fmt="${k}">${icon(ic)}<span class="grow"><b>${t}</b><span class="muted small block">${sub}</span></span>${icon('download')}</button></li>`).join('')}</ul>
      <p class="muted small">Files are made on this phone from its own copy of the data, so sync first if other partners have added entries. On a phone the share sheet opens, so you can save to Files, email it to the accountant or send it on WhatsApp.</p>
    </section>`;
  },
  mount(root, rerender) {
    const f = root.querySelector('[data-exf]');
    f.onchange = () => {
      const v = Object.fromEntries(new FormData(f));
      ex.period = v.period; if (v.period === 'custom') { ex.from = v.from || ex.from; ex.to = v.to || ex.to; }
      ex.inc = { in: !!v.in, out: !!v.out, loan: !!v.loan };
      rerender();
    };
    root.querySelectorAll('[data-fmt]').forEach(b => b.onclick = async () => {
      const d = collect(), k = b.dataset.fmt, base = fileBase(d);
      if (!d.ledger.length && k !== 'slips') return toast('Nothing to export for this period', 'warn');
      b.disabled = true;
      try {
        if (k === 'xlsx') await deliver(toXLSX(d), base + '.xlsx');
        else if (k === 'csv') await deliver(new Blob([toCSV(d)], { type: 'text/csv' }), base + ' ledger.csv');
        else if (k === 'import') await deliver(new Blob([toImportCSV(d)], { type: 'text/csv' }), base + ' import.csv');
        else if (k === 'json') await deliver(new Blob([toJSON(d)], { type: 'application/json' }), base + '.json');
        else if (k === 'pdf') printReport(d);
        else if (k === 'slips') { toast('Gathering slips…'); const z = await toSlipsZip(d); if (!z) toast('No slips attached to expenses in this period', 'warn'); else await deliver(z, base + ' slips.zip'); }
      } catch (e) { console.error(e); toast('Could not make the file: ' + (e.message || e), 'bad'); }
      finally { b.disabled = false; }
    });
  }
};
// for tests
export const _export = { collect, toSlipsZip, toXLSX, toCSV, toImportCSV, toJSON, reportHTML, zip, ex };
