import { state, uid } from './store.js';
import { vatSplit, VAT_MODES } from './calc.js';
import { filePut, fileGet } from './db.js';
import { compressImage } from './ocr.js';

export const h = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function money(n, opts = {}) {
  const cur = state?.settings?.currency || 'R';
  const v = Number(n) || 0;
  const dec = opts.dec ?? (Math.abs(Math.round(v * 100)) % 100 === 0 ? 0 : 2);
  const s = Math.abs(v).toLocaleString('en-ZA', { minimumFractionDigits: dec, maximumFractionDigits: dec }).replace(/ /g, ' ');
  return (v < 0 ? '−' : '') + cur + ' ' + s;
}
export const vatBasis = () => state?.settings?.vatRegistered ? 'excl VAT' : 'incl VAT';
export const vatSel = (name, mode = 'incl') => `<select name="${name}" class="vat-sel" aria-label="VAT">${VAT_MODES.map(([v, l]) => `<option value="${v}" ${(mode || 'incl') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
// Both amounts, with the one used for costs (excl when VAT registered) emphasised.
export function vatBoth(amount, mode = 'incl', { dec = 0 } = {}) {
  const v = vatSplit(state, amount, mode || 'incl'), f = x => money(x, { dec });
  if (mode === 'none') return `<span class="vat-both">${f(v.incl)} · no VAT</span>`;
  const reg = state.settings.vatRegistered;
  return `<span class="vat-both"><span class="${reg ? '' : 'on'}">${f(v.incl)} incl</span> · <span class="${reg ? 'on' : ''}">${f(v.excl)} excl</span></span>`;
}
// Live line under an amount field showing the other figure.
export function bindVatHint(root, amountSel, modeSel) {
  const a = root.querySelector(amountSel), m = root.querySelector(modeSel);
  if (!a || !m) return;
  let out = a.closest('label').parentElement.querySelector('.vat-hint');
  if (!out) { out = document.createElement('div'); out.className = 'vat-hint muted small'; a.closest('label').parentElement.after(out); }
  const upd = () => { out.innerHTML = a.value === '' ? '' : '= ' + vatBoth(a.value, m.value, { dec: 2 }) + (state.settings.vatRegistered ? ' · costs use excl' : ''); };
  a.addEventListener('input', upd); m.addEventListener('change', upd); upd();
}
export const moneyShort = n => money(Math.round(Number(n) || 0), { dec: 0 });

export function fmtDate(iso, opts = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!iso) return '—';
  const d = new Date(iso.length === 7 ? iso + '-01' : iso);
  return isNaN(d) ? iso : d.toLocaleDateString('en-ZA', opts);
}
export const fmtMonth = key => fmtDate(key + '-01', { month: 'long', year: 'numeric' });

export function fmtDuration(months) {
  if (!isFinite(months)) return 'never at this rate';
  const m = Math.round(months);
  if (m <= 0) return 'now';
  const y = Math.floor(m / 12), r = m % 12;
  return [y ? `${y} yr${y > 1 ? 's' : ''}` : '', r ? `${r} mo${r > 1 ? 's' : ''}` : ''].filter(Boolean).join(' ');
}

// ---------- toast ----------
export function toast(msg, kind = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + kind; t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, msg.length > 60 ? 5000 : 2600);
}

// ---------- modal sheet ----------
let modalStack = [];
export function openModal(title, bodyHTML, { onMount, wide } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${h(title)}">
    <header class="modal-head"><h2>${h(title)}</h2><button class="icon-btn" data-close aria-label="Close">${icon('x')}</button></header>
    <div class="modal-body">${bodyHTML}</div></div>`;
  document.body.appendChild(wrap);
  document.body.classList.add('modal-open');
  const close = () => {
    wrap.classList.remove('show');
    setTimeout(() => wrap.remove(), 200);
    modalStack = modalStack.filter(m => m !== close);
    if (!modalStack.length) document.body.classList.remove('modal-open');
    wrap.dispatchEvent(new Event('closed'));
  };
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
  modalStack.push(close);
  requestAnimationFrame(() => wrap.classList.add('show'));
  const root = wrap.querySelector('.modal');
  onMount && onMount(root, close);
  return { root, close, wrap };
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && modalStack.length) modalStack[modalStack.length - 1](); });

export function confirmBox(message, okLabel = 'Delete', danger = true) {
  return new Promise(resolve => {
    let done = false;
    const { root, close, wrap } = openModal('Please confirm', `<p class="confirm-msg">${h(message)}</p>
      <div class="form-actions"><button class="btn ghost" data-no>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-yes>${h(okLabel)}</button></div>`);
    root.querySelector('[data-no]').onclick = () => { done = true; resolve(false); close(); };
    root.querySelector('[data-yes]').onclick = () => { done = true; resolve(true); close(); };
    wrap.addEventListener('closed', () => { if (!done) resolve(false); });
  });
}

// read a <form> into an object; numbers for type=number
export function formData(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
    else if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.type === 'number') o[el.name] = el.value === '' ? '' : Number(el.value);
    else o[el.name] = el.value.trim();
  }
  return o;
}

// ---------- files ----------
export async function storeFile(file, kind, ref) {
  const blob = await compressImage(file);
  const name = file.name || `${kind}-${Date.now()}.jpg`;
  const rec = { id: uid(), name: blob !== file && !/\.jpe?g$/i.test(name) ? name.replace(/\.\w+$/, '') + '.jpg' : name, type: blob.type || file.type, size: blob.size, blob, kind, ref, createdAt: new Date().toISOString() };
  await filePut(rec);
  return rec;
}

export function fileIcon(type) { return type?.startsWith('image/') ? 'image' : type === 'application/pdf' ? 'pdf' : 'file'; }
export const fileSize = b => b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';

export async function viewFile(id) {
  const f = await fileGet(id);
  if (!f) return toast('File not found', 'bad');
  const url = URL.createObjectURL(f.blob);
  const isImg = f.type.startsWith('image/'), isPdf = f.type === 'application/pdf';
  const { wrap } = openModal(f.name, `
    <div class="viewer">${isImg ? `<img src="${url}" alt="${h(f.name)}">` : isPdf ? `<iframe src="${url}" title="${h(f.name)}"></iframe>` : `<p class="muted">Preview not available for this file type.</p>`}</div>
    <div class="form-actions"><a class="btn ghost" href="${url}" target="_blank" rel="noopener">Open full screen</a><a class="btn primary" href="${url}" download="${h(f.name)}">Save / share</a></div>`, { wide: true });
  wrap.addEventListener('closed', () => setTimeout(() => URL.revokeObjectURL(url), 60000));
}

export async function thumbHTML(id) {
  const f = await fileGet(id);
  if (!f) return '';
  if (f.type.startsWith('image/')) return `<img src="${URL.createObjectURL(f.blob)}" alt="">`;
  return `<span class="thumb-icon">${icon(fileIcon(f.type))}</span>`;
}

// ---------- icons (inline SVG, no external assets) ----------
const P = {
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.1L3.5 17.2a1.8 1.8 0 0 0 2.5 2.5l5.8-5.8a4 4 0 0 0 5.1-5.4l-2.6 2.6-2.3-.4-.4-2.3z"/>',
  gauge: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/><circle cx="12" cy="17" r="1.2"/>',
  wbenv: '<path d="M5 19V12L9 5H19V19Z"/><path d="M14.5 8.5L12.4 13"/><circle cx="14.5" cy="8.5" r="1.7" fill="currentColor" stroke="none"/><circle cx="11.5" cy="15" r="1.7" stroke-width="1.5"/>',
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  doc: '<path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5M8 7h7"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  wallet: '<path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2z"/><circle cx="16" cy="14.5" r="1.2"/>',
  plane: '<path d="M2 13l8-2 4-7h2l-2 7 6 1 1-2h1.5l-1 3 1 3H21l-1-2-6 1 2 7h-2l-4-7-8-2z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  bank: '<path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18"/>',
  chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  camera: '<path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.5"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  pdf: '<path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7z"/><path d="M14 3v4h4"/><text x="8" y="17" font-size="5.5" font-weight="700" fill="currentColor" stroke="none">PDF</text>',
  file: '<path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7z"/><path d="M14 3v4h4"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17.5v.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
  moon: '<path d="M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z"/>',
  star: '<path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z"/>',
  sync: '<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5L20 16"/><path d="M20 20v-4h-4"/>',
  cloudoff: '<path d="M3 3l18 18"/><path d="M8 8a5 5 0 0 0-1 9.9h10.5M19.8 16A4 4 0 0 0 17 9h-.3A6 6 0 0 0 11 5"/>',
  swap: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0 1 14 0M16 4.5a3.5 3.5 0 0 1 0 7M22 20a7 7 0 0 0-4-6.3"/>'
};
export const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;

export function progress(pct, cls = '') {
  return `<div class="bar ${cls}" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${Math.max(0, Math.min(100, pct)).toFixed(1)}%"></span></div>`;
}

export function emptyState(title, text, actionHTML = '') {
  return `<div class="empty"><h3>${h(title)}</h3><p>${h(text)}</p>${actionHTML}</div>`;
}
