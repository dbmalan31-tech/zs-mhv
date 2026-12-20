// Offline slip reading with the bundled Tesseract.js (free, open source, runs on the device).
let workerP = null;

function loadScript(src) {
  return new Promise((res, rej) => {
    if (window.Tesseract) return res();
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load OCR engine'));
    document.head.appendChild(s);
  });
}

async function getWorker(onProgress) {
  if (!workerP) {
    workerP = (async () => {
      await loadScript('vendor/tesseract/tesseract.min.js');
      const base = new URL('vendor/tesseract/', location.href).href;
      return window.Tesseract.createWorker('eng', 1, {
        workerPath: base + 'worker.min.js',
        corePath: base,
        langPath: base,
        gzip: true,
        workerBlobURL: false,
        logger: m => onProgress && onProgress(m)
      });
    })().catch(e => { workerP = null; throw e; });
  }
  return workerP;
}

export async function readSlip(blob, onProgress) {
  const worker = await getWorker(onProgress);
  const { data } = await worker.recognize(blob);
  return data.text || '';
}

// Downscale large phone photos so they store compactly but stay legible for tax records.
export function compressImage(file, maxDim = 2000, quality = 0.85) {
  return new Promise(resolve => {
    if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.type === 'image/svg+xml') return resolve(file);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      if (scale === 1 && file.size < 1.5e6) { URL.revokeObjectURL(url); return resolve(file); }
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob(b => resolve(b && b.size < file.size ? b : file), 'image/jpeg', quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const pad = n => String(n).padStart(2, '0');

function parseAmount(str) {
  // handles "1 234.56", "1,234.56", "1234,56", "R 1 234,56"
  let s = str.replace(/[R\s]/gi, '');
  if (/,\d{2}$/.test(s) && !/\.\d{2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = parseFloat(s);
  return isFinite(n) ? n : null;
}

const AMOUNT_RE = /R?\s?\d{1,3}(?:[ ,]\d{3})*(?:[.,]\d{2})|R?\s?\d+[.,]\d{2}/gi;

export function parseSlip(text, categories) {
  const lines = text.split(/\n/).map(l => l.trim()).filter(Boolean);
  const lower = text.toLowerCase();

  // ---- total ----
  let amount = null;
  const priority = [/amount\s*due|balance\s*due|total\s*due|grand\s*total|amount\s*paid|total\s*incl|total\s*\(incl/i, /\btotal\b/i, /\bamount\b|\bpaid\b|card|tender/i];
  for (const re of priority) {
    const candidates = [];
    lines.forEach((l, i) => {
      if (!re.test(l) || /sub\s*-?total|vat\s*total|total\s*vat|tax\b|excl/i.test(l) && !/incl/i.test(l)) return;
      let m = l.match(AMOUNT_RE);
      if (!m && lines[i + 1]) m = lines[i + 1].match(AMOUNT_RE);
      if (m) candidates.push(...m.map(parseAmount).filter(n => n !== null));
    });
    if (candidates.length) { amount = Math.max(...candidates); break; }
  }
  if (amount === null) {
    const all = (text.match(AMOUNT_RE) || []).map(parseAmount).filter(n => n !== null && n < 5e6);
    if (all.length) amount = Math.max(...all);
  }

  // ---- date ----
  let date = null;
  const valid = (y, m, d) => y > 2000 && y < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31;
  let m;
  if ((m = text.match(/\b(20\d{2})[\/\-.](\d{1,2})[\/\-.](\d{1,2})\b/)) && valid(+m[1], +m[2], +m[3])) date = `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  else if ((m = text.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](20\d{2}|\d{2})\b/))) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    if (valid(y, +m[2], +m[1])) date = `${y}-${pad(m[2])}-${pad(m[1])}`; // SA format dd/mm/yyyy
  } else if ((m = text.match(/\b(\d{1,2})[\s\-]*(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*[\s\-,]*(20\d{2})\b/i))) {
    date = `${m[3]}-${pad(MONTHS[m[2].toLowerCase()])}-${pad(m[1])}`;
  } else if ((m = text.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\s+(\d{1,2}),?\s+(20\d{2})\b/i))) {
    date = `${m[3]}-${pad(MONTHS[m[1].toLowerCase()])}-${pad(m[2])}`;
  }

  // ---- vendor: first line with real letters that is not boilerplate ----
  const vendor = (lines.find(l => /[a-z]{3,}/i.test(l) && !/tax\s*invoice|invoice|receipt|vat\s*no|tel|phone|www|@|date|slip/i.test(l)) || '').replace(/[^\w\s&'().,-]/g, '').trim().slice(0, 60);

  // ---- category by keyword score ----
  let best = null, bestScore = 0;
  for (const c of categories) {
    let score = 0;
    for (const k of c.keywords || []) {
      const kk = k.toLowerCase().trim(); if (!kk) continue;
      const hits = lower.split(kk).length - 1;
      score += hits * (kk.length > 4 ? 2 : 1);
    }
    if (score > bestScore) { bestScore = score; best = c; }
  }

  // ---- VAT ----
  let vat = null;
  const hasAmt = new RegExp(AMOUNT_RE.source, 'i');
  const vatLine = lines.find(l => /vat|tax/i.test(l) && hasAmt.test(l));
  if (vatLine) { const vm = vatLine.match(AMOUNT_RE); if (vm) vat = parseAmount(vm[vm.length - 1]); }

  return { amount, date, vendor, categoryId: best ? best.id : null, vat };
}
