import { state, save, uid, pref } from './store.js';
import { applyTheme } from './views-settings.js';
import { fileAll, fileDel, fileGet } from './db.js';
import * as C from './calc.js';
import { h, fmtDate, toast, openModal, confirmBox, formData, storeFile, viewFile, thumbHTML, icon, emptyState, fileIcon, fileSize } from './ui.js';

// Cockpit mode keeps the screen on while the quick reference is open (Wake Lock API; ignored where unsupported).
let wakeLock = null, wantAwake = false;
export async function keepAwake(on) {
  wantAwake = on;
  if (!on) { try { await wakeLock?.release(); } catch { } wakeLock = null; return; }
  if (wakeLock || !navigator.wakeLock || document.visibilityState !== 'visible') return;
  try { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } catch { }
}
document.addEventListener('visibilitychange', () => { if (wantAwake && document.visibilityState === 'visible') keepAwake(true); });

// ---------- shared attachment widget ----------
// Renders thumbnails + add buttons for an object with fileIds; new files are deleted again if the form is cancelled.
function attachWidget(root, obj, kind, refType) {
  const added = [], removed = [];
  const box = root.querySelector('[data-attach]');
  const render = async () => {
    const thumbs = await Promise.all(obj.fileIds.map(async id => {
      const f = await fileGet(id);
      return `<div class="file-chip"><button type="button" class="thumb-btn" data-view="${id}">${await thumbHTML(id)}</button><span class="grow small">${h(f?.name || 'file')}</span><button type="button" class="icon-btn" data-rm="${id}" aria-label="Remove">${icon('x')}</button></div>`;
    }));
    box.innerHTML = thumbs.join('') || '<p class="muted small">No files attached.</p>';
    box.querySelectorAll('[data-view]').forEach(b => b.onclick = () => viewFile(b.dataset.view));
    box.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => {
      if (!(await confirmBox('Remove this file?', 'Remove'))) return;
      obj.fileIds = obj.fileIds.filter(x => x !== b.dataset.rm);
      if (added.includes(b.dataset.rm)) await fileDel(b.dataset.rm); else removed.push(b.dataset.rm);
      render();
    });
  };
  root.querySelectorAll('[data-add-file]').forEach(inp => inp.onchange = async ev => {
    for (const f of ev.target.files) { const rec = await storeFile(f, kind, { type: refType, id: obj.id }); added.push(rec.id); obj.fileIds.push(rec.id); }
    ev.target.value = '';
    render();
  });
  render();
  return {
    commit: async () => { for (const id of removed) await fileDel(id); },
    rollback: async () => { for (const id of added) await fileDel(id); }
  };
}
const attachButtons = () => `<div class="scan-actions">
  <label class="btn small">${icon('camera')}<span>Take photo</span><input type="file" accept="image/*" capture="environment" hidden data-add-file></label>
  <label class="btn small">${icon('upload')}<span>Upload file</span><input type="file" accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt" multiple hidden data-add-file></label></div>`;

// ======================================================= DOCUMENTS
let docFilter = 'all';
export const documents = {
  title: 'Required documents',
  action: `<button class="btn primary" data-act="add-doc">${icon('plus')}<span>Add document</span></button>`,
  render(params) {
    const all = state.documents.map(d => ({ d, st: C.docStatus(d, state) }));
    const counts = { expired: 0, soon: 0, ok: 0, none: 0, na: 0 };
    all.forEach(x => counts[x.st.code]++);
    const shown = all.filter(x => docFilter === 'all' || (docFilter === 'attention' ? ['expired', 'soon'].includes(x.st.code) : docFilter === 'missing' ? !x.d.fileIds.length && x.st.code !== 'na' : true));
    const groups = {};
    shown.forEach(x => (groups[x.d.group || 'Other'] ||= []).push(x));
    const order = { expired: 0, soon: 1, ok: 2, none: 3, na: 4 };
    const reg = g => g.includes('CAR 91');
    return `
    <div class="status-tiles">
      <button class="tile expired ${docFilter === 'attention' ? 'on' : ''}" data-df="attention"><b>${counts.expired}</b><span>Expired</span></button>
      <button class="tile soon ${docFilter === 'attention' ? 'on' : ''}" data-df="attention"><b>${counts.soon}</b><span>Due soon</span></button>
      <button class="tile ok ${docFilter === 'all' ? 'on' : ''}" data-df="all"><b>${counts.ok}</b><span>Valid</span></button>
      <button class="tile none ${docFilter === 'missing' ? 'on' : ''}" data-df="missing"><b>${all.filter(x => !x.d.fileIds.length && x.st.code !== 'na').length}</b><span>No file</span></button>
    </div>
    ${docFilter !== 'all' ? `<p class="muted small">Filtered: ${docFilter === 'attention' ? 'expired or due soon' : 'no file uploaded'} · <button class="link" data-df="all">Show all</button></p>` : ''}
    ${Object.keys(groups).length ? Object.entries(groups).sort(([a], [b]) => (reg(b) - reg(a)) || (b.startsWith('On board') - a.startsWith('On board'))).map(([g, arr]) => `<h4 class="group-title">${h(g)}</h4>${g.startsWith('On board') ? '<p class="muted small doc-rule">Original or certified true copy in the aircraft on every flight. Pilots also carry their own licence and medical certificate (91.03.1(1)(b)(iii)).</p>' : ''}<ul class="list card flush">${(reg(g) ? arr : arr.sort((a, b) => order[a.st.code] - order[b.st.code] || (a.st.days ?? 1e9) - (b.st.days ?? 1e9))).map(({ d, st }) => `
      <li><button class="row ${st.code === 'na' ? 'na' : ''}" data-doc="${d.id}"><span class="dot ${st.code}"></span><span class="grow"><b>${h(d.name)}</b><span class="muted small">${d.car ? `CAR ${h(d.car)} · ` : ''}${st.code === 'na' ? h(d.rule || '') : `${d.expiryDate ? 'Expires ' + fmtDate(d.expiryDate) : (d.expiryTT !== '' && d.expiryTT != null ? '' : 'No expiry date')}${d.expiryTT !== '' && d.expiryTT != null ? `${d.expiryDate ? ' or' : 'Expires'} at ${Number(d.expiryTT).toFixed(1)} h total time` : ''}${d.number ? ' · ' + h(d.number) : ''} · ${d.fileIds.length ? `${d.fileIds.length} file${d.fileIds.length > 1 ? 's' : ''}` : 'no file yet'}`}</span></span><span class="chip ${st.code}">${h(st.label)}</span></button></li>`).join('')}</ul>`).join('')
      : emptyState('Nothing to show', 'No documents match this filter.')}`;
  },
  mount(root, rerender, params) {
    document.querySelector('[data-act="add-doc"]')?.addEventListener('click', () => docForm());
    root.querySelectorAll('[data-df]').forEach(b => b.onclick = () => { docFilter = b.dataset.df; rerender(); });
    root.querySelectorAll('[data-doc]').forEach(b => b.onclick = () => docForm(state.documents.find(d => d.id === b.dataset.doc)));
    if (params.open) { const d = state.documents.find(x => x.id === params.open); history.replaceState(null, '', '#/documents'); if (d) docForm(d); }
  }
};
function docForm(existing) {
  const isNew = !existing;
  const d = existing ? { ...existing, fileIds: [...existing.fileIds] } : { id: uid(), name: '', group: 'Aircraft', number: '', issueDate: '', expiryDate: '', remindDays: 30, notes: '', fileIds: [] };
  const groups = [...new Set(['Aircraft', 'Insurance', 'Equipment', 'Pilots', 'Partnership', ...state.documents.map(x => x.group)])];
  let done = false;
  const { root, close, wrap } = openModal(isNew ? 'Add document' : d.name, `
    <form class="form">
      <label>Document name<input name="name" value="${h(d.name)}" required></label>
      <div class="two"><label>Group<input name="group" list="doc-groups" value="${h(d.group)}"><datalist id="doc-groups">${groups.map(g => `<option value="${h(g)}">`).join('')}</datalist></label>
      <label>Reference / number<input name="number" value="${h(d.number)}"></label></div>
      <div class="two"><label>Issue date<input type="date" name="issueDate" value="${h(d.issueDate)}"></label><label>Expiry date<input type="date" name="expiryDate" value="${h(d.expiryDate)}"></label></div>
      <label>Warn me this many days before expiry<input type="number" name="remindDays" min="0" value="${h(d.remindDays)}"></label>
      <div class="two"><label>Or expires at total time (h)<input type="number" name="expiryTT" step="0.1" inputmode="decimal" value="${h(d.expiryTT ?? '')}" placeholder="e.g. 1697.1"></label><label>Warn me this many hours before<input type="number" name="remindHours" min="0" step="0.1" inputmode="decimal" value="${h(d.remindHours ?? 10)}"></label></div>
      <p class="muted small" data-ttnote>${(() => { const t = C.totalTime(state); return t ? `Aircraft total time now: ${t.tt.toFixed(1)} h. For a certificate that lapses on hours, such as a Release to Service, it counts down from this.` : 'Add a tach reading on the Flying hours page to track hour limits.'; })()}</p>
      ${d.car ? `<div class="notice">${icon('info')}<div><b>SA CAR ${h(d.car)}</b>${d.onBoard ? ' · carry on board' : ''}${d.rule ? `<br>${h(d.rule)}` : ''}</div></div>
      <label>Applies to this aircraft<select name="applies">${[['yes', 'Yes, required'], ['check', 'Only if one was issued'], ['no', 'Not applicable']].map(([v, l]) => `<option value="${v}" ${(d.applies || 'yes') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
      <label>Notes<textarea name="notes" rows="2">${h(d.notes)}</textarea></label>
      <div class="field-label">Files</div>
      <div class="file-list" data-attach></div>
      ${attachButtons()}
      <div class="form-actions">${isNew ? '' : `<button type="button" class="btn danger ghost" data-del>${icon('trash')}<span>Delete</span></button>`}<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save</button></div>
    </form>`);
  const att = attachWidget(root, d, 'document', 'document');
  const form = root.querySelector('form');
  form.onsubmit = async ev => {
    ev.preventDefault();
    const rec = { ...d, ...formData(form) };
    await att.commit();
    if (isNew) state.documents.push(rec); else state.documents[state.documents.findIndex(x => x.id === d.id)] = rec;
    done = true; await save(); close(); toast('Document saved', 'good');
  };
  root.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (!(await confirmBox(`Delete “${d.name}” and its files?`))) return;
    for (const id of [...existing.fileIds, ...d.fileIds]) await fileDel(id);
    state.documents = state.documents.filter(x => x.id !== d.id); done = true; await save(); close();
  });
  wrap.addEventListener('closed', () => { if (!done) att.rollback(); });
}

// ======================================================= FILE LIBRARY
const lib = { kind: '', q: '' };
export const files = {
  title: 'All files',
  async render() {
    const all = (await fileAll()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const owner = f => {
      if (f.ref?.type === 'expense') { const e = state.expenses.find(x => x.id === f.ref.id); return e ? `Slip · ${e.vendor || 'expense'} · ${fmtDate(e.date)}` : 'Slip (unlinked)'; }
      if (f.ref?.type === 'document') { const d = state.documents.find(x => x.id === f.ref.id); return d ? d.name : 'Document (unlinked)'; }
      if (f.ref?.type === 'reference') { const r = state.refs.find(x => x.id === f.ref.id); return r ? 'Quick ref · ' + r.title : 'Reference (unlinked)'; }
      return '';
    };
    const q = lib.q.toLowerCase();
    const shown = all.filter(f => (!lib.kind || f.kind === lib.kind) && (!q || (f.name + ' ' + owner(f)).toLowerCase().includes(q)));
    const total = all.reduce((a, f) => a + (f.size || 0), 0);
    const cards = await Promise.all(shown.map(async f => `<button class="file-card" data-file="${f.id}"><span class="file-thumb">${f.type.startsWith('image/') ? `<img src="${URL.createObjectURL(f.blob)}" alt="" loading="lazy">` : icon(fileIcon(f.type))}</span><span class="file-meta"><b>${h(f.name)}</b><span class="muted small">${h(owner(f))}</span><span class="muted small">${fileSize(f.size || 0)} · ${fmtDate(f.createdAt.slice(0, 10))}</span></span></button>`));
    return `
    <div class="filters">
      <label class="search">${icon('search')}<input type="search" placeholder="Search files" value="${h(lib.q)}" data-lq></label>
      <div class="seg">${[['', 'All'], ['slip', 'Slips'], ['document', 'Documents'], ['reference', 'Reference']].map(([v, l]) => `<button class="${lib.kind === v ? 'on' : ''}" data-lk="${v}">${l}</button>`).join('')}</div>
    </div>
    <p class="muted small">${all.length} files · ${fileSize(total)} stored on this device</p>
    ${shown.length ? `<div class="file-grid">${cards.join('')}</div>` : emptyState('No files', 'Slips, documents and reference files you upload appear here.')}`;
  },
  mount(root, rerender) {
    root.querySelectorAll('[data-lk]').forEach(b => b.onclick = () => { lib.kind = b.dataset.lk; rerender(); });
    const q = root.querySelector('[data-lq]');
    q.oninput = () => { clearTimeout(q._t); q._t = setTimeout(async () => { lib.q = q.value; await rerender(); const i = document.querySelector('[data-lq]'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
    root.querySelectorAll('[data-file]').forEach(b => b.onclick = () => viewFile(b.dataset.file));
  }
};

// ======================================================= QUICK REFERENCE
const SECTIONS = [['limits', 'Limits'], ['normal', 'Normal'], ['emergency', 'Emergency'], ['other', 'Other']];
let refEdit = false, refTab = 'limits';
// Checklist ticks: on this phone only. They all clear 15 minutes after the most recent tick, so the next
// flight starts with a clean checklist. Kept in localStorage so the timer survives closing the app.
const TICK_KEY = 'mhv-ticks', TICK_MS = 15 * 60 * 1000;
const ticks = {};
let tickAt = 0, tickTimer = null, tickRerender = null;
function loadTicks() {
  try {
    const o = JSON.parse(localStorage.getItem(TICK_KEY) || 'null');
    if (o && Date.now() - o.at < TICK_MS) { tickAt = o.at; Object.entries(o.t).forEach(([k, v]) => { ticks[k] = new Set(v); }); armTicks(); return; }
  } catch (e) { /* ignore a damaged entry */ }
  localStorage.removeItem(TICK_KEY);
}
function saveTicks() {
  Object.keys(ticks).forEach(k => { if (!ticks[k].size) delete ticks[k]; });
  if (!Object.keys(ticks).length) { tickAt = 0; localStorage.removeItem(TICK_KEY); clearTimeout(tickTimer); return; }
  tickAt = Date.now();
  localStorage.setItem(TICK_KEY, JSON.stringify({ at: tickAt, t: Object.fromEntries(Object.entries(ticks).map(([k, v]) => [k, [...v]])) }));
  armTicks();
}
function armTicks() { clearTimeout(tickTimer); if (tickAt) tickTimer = setTimeout(clearTicks, Math.max(0, tickAt + TICK_MS - Date.now())); }
function clearTicks() {
  const had = Object.keys(ticks).length;
  Object.keys(ticks).forEach(k => delete ticks[k]);
  tickAt = 0; clearTimeout(tickTimer); localStorage.removeItem(TICK_KEY);
  if (had && document.querySelector('.ref-tabs')) tickRerender?.();
}
// a sleeping phone can delay the timer: check again whenever the app comes back to the front
document.addEventListener('visibilitychange', () => { if (!document.hidden && tickAt && Date.now() - tickAt >= TICK_MS) clearTicks(); });
loadTicks();
// Groups inside each tab. A card can name its own group (set in the card editor); otherwise the built-in
// POH cards go where this map puts them, and anything else lands in "More cards" at the end.
const GROUPS = {
  limits: [['Loading', 'ZS-MHV & loading', ['poh-mhv-diff', 'poh-mhv-loading', 'poh-weights']], ['Speeds', 'Speeds', ['poh-airspeeds', 'poh-opspeeds', 'poh-stall']], ['Engine', 'Engine, fuel & oil', ['poh-engine', 'poh-fluids']], ['Aerobatics', 'Aerobatics', ['poh-ops', 'poh-aero']]],
  normal: [['Before flight', 'Before flight', ['poh-preflight', 'poh-beforestart', 'poh-start', 'poh-flooded', 'poh-beforeto']], ['Take-off', 'Take-off & climb', ['poh-takeoff', 'poh-takeoffshort', 'poh-climb']], ['Cruise', 'Cruise & aerobatics', ['poh-cruise', 'poh-aerobatics']], ['Landing', 'Descent, landing & shutdown', ['poh-descent', 'poh-landing', 'poh-landingshort', 'poh-shutdown']]],
  emergency: [['Fire', 'Fire', ['poh-em-firestart', 'poh-em-fireflight', 'poh-em-elecfire']], ['Engine', 'Engine & propeller', ['poh-em-efato', 'poh-em-restart', 'poh-em-partial', 'poh-em-oil', 'poh-em-prop']], ['Landing', 'Landing & exit', ['poh-em-precaution', 'poh-em-forced', 'poh-em-ditch', 'poh-em-bailout']], ['Spin', 'Spin & stall', ['poh-em-stall', 'poh-em-spin', 'poh-em-invspin']], ['Other', 'Electrical, instruments & overstress', ['poh-em-alt', 'poh-em-static', 'poh-em-overstress']]],
  other: []
};
const groupNames = sec => [...(GROUPS[sec] || []).map(g => g[1]), ...new Set(state.refs.filter(r => (r.section || 'other') === sec && r.group).map(r => r.group))].filter((v, i, a) => a.indexOf(v) === i);
function groupsFor(sec, list) {
  const out = (GROUPS[sec] || []).map(([chip, name, ids]) => ({ chip, name, cards: list.filter(r => r.group ? r.group === name : ids.includes(r.id)) }));
  const placed = new Set(out.flatMap(g => g.cards.map(r => r.id)));
  for (const r of list) if (!placed.has(r.id) && r.group) { let g = out.find(x => x.name === r.group); if (!g) out.push(g = { chip: r.group, name: r.group, cards: [] }); g.cards.push(r); placed.add(r.id); }
  const rest = list.filter(r => !placed.has(r.id));
  if (rest.length) out.push({ chip: out.length ? 'More' : '', name: out.length ? 'More cards' : '', cards: rest });
  return out.filter(g => g.cards.length);
}
let refOpen = '', refQ = '';
const refFiles = {}; // card id → its attached-file buttons, worked out once per render
const SEC_LABEL = Object.fromEntries(SECTIONS);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const mark = (text, q) => { const t = h(text); return q ? t.replace(new RegExp(esc(h(q)), 'gi'), m => `<mark>${m}</mark>`) : t; };
const matches = (q, ...v) => v.some(x => x && String(x).toLowerCase().includes(q));

function cardHTML(r, { open, q = '', only = null, showSec = false } = {}) {
  const isCheck = r.kind === 'checklist', done = ticks[r.id] || new Set(), em = r.section === 'emergency';
  const items = only || r.items;
  const body = isCheck
    ? `<ol class="checklist">${items.map(i => `<li class="${done.has(i.id) ? 'done' : ''}"><button class="ck-row" data-tick="${r.id}" data-item="${i.id}"><span class="ck-box">${icon('check')}</span><span class="ck-n">${r.items.indexOf(i) + 1}</span><span class="ck-label">${mark(i.label, q)}</span><span class="ck-dots"></span><span class="ck-val">${mark(i.value, q)}</span></button></li>`).join('')}</ol>`
    : `<dl class="ref-list">${items.map(i => `<dt>${mark(i.label, q)}</dt><dd class="${i.value ? '' : 'missing'}">${i.value ? mark(i.value, q).replace(/\n/g, '<br>') : 'not set'}</dd>`).join('')}</dl>`;
  const prog = isCheck && done.size ? `<span class="ref-prog">${done.size}/${r.items.length}</span>` : '';
  return `<article class="card ref-card ${em ? 'emergency' : ''} ${isCheck ? 'is-checklist' : ''} ${open ? '' : 'folded'}" id="ref-${r.id}">
    <header class="card-head"><button class="ref-fold" data-fold="${r.id}" aria-expanded="${open ? 'true' : 'false'}"><h3>${showSec ? `<span class="ref-sec">${h(SEC_LABEL[r.section] || '')}</span>` : ''}${mark(r.title, q)}</h3>${prog}<span class="ref-chev">${icon('chevron')}</span></button>
      <span class="ref-actions">${r.page ? `<span class="page-ref">${h(r.page)}</span>` : ''}${isCheck && done.size ? `<button class="btn small ghost" data-reset="${r.id}">Reset ${done.size}/${r.items.length}</button>` : ''}${refEdit ? `<button class="icon-btn" data-ref="${r.id}" aria-label="Edit ${h(r.title)}">${icon('edit')}</button>` : ''}</span></header>
    <div class="ref-body">
      ${body}
      ${only && only.length < r.items.length ? `<button class="btn small ghost" data-whole="${r.id}">Show the whole card (${r.items.length} lines)</button>` : ''}
      ${r.notes && !only ? `<p class="ref-note">${mark(r.notes, q).replace(/\n/g, '<br>')}</p>` : ''}
      ${refFiles[r.id] ? `<div class="ref-files">${refFiles[r.id]}</div>` : ''}
    </div>
  </article>`;
}
function groupsHTML() {
  const list = state.refs.filter(r => (r.section || 'other') === refTab);
  if (!list.length) return emptyState('No cards here yet', 'Tap “Edit”, then “Add card” to add one.');
  const fold = list.length > 3, groups = groupsFor(refTab, list);
  return `${groups.length > 1 ? `<nav class="ref-jump ${refTab === 'emergency' ? 'em' : ''}">${groups.map((g, i) => `<a href="#/reference" data-group="${i}">${h(g.chip)}</a>`).join('')}</nav>` : ''}
    ${groups.map((g, i) => `<section class="ref-group" id="ref-group-${i}">${g.name ? `<h4 class="group-title ${refTab === 'emergency' ? 'em' : ''}">${h(g.name)} <span>${g.cards.length}</span></h4>` : ''}
      <div class="ref-grid">${g.cards.map(r => cardHTML(r, { open: !fold || refOpen === r.id })).join('')}</div></section>`).join('')}`;
}
function resultsHTML(q) {
  const hits = [];
  for (const r of state.refs) {
    const whole = matches(q, r.title, r.notes, r.page);
    const lines = r.items.filter(i => matches(q, i.label, i.value));
    if (whole || lines.length) hits.push({ r, only: whole ? null : lines, score: (matches(q, r.title) ? 2 : 0) + lines.length / 100 });
  }
  if (!hits.length) return `<p class="muted ref-none">Nothing matches “${h(q)}”. Try a shorter word, such as “oil”, “fire” or “Vne”.</p>`;
  const order = SECTIONS.map(s => s[0]);
  hits.sort((a, b) => order.indexOf(a.r.section) - order.indexOf(b.r.section));
  return `<p class="muted small">${hits.length} card${hits.length === 1 ? '' : 's'} across all tabs</p>
    <div class="ref-grid">${hits.map(x => cardHTML(x.r, { open: true, q, only: x.only, showSec: true })).join('')}</div>`;
}
const bodyHTML = () => refQ.trim().length >= 2 ? resultsHTML(refQ.trim().toLowerCase()) : groupsHTML();

export const reference = {
  title: 'Quick reference',
  action: () => `<button class="btn cockpit-btn" data-act="cockpit">${icon('moon')}<span>Cockpit</span></button><button class="btn" data-act="ref-edit">${icon(refEdit ? 'check' : 'edit')}<span data-ref-edit-label>Edit</span></button>${refEdit ? `<button class="btn primary" data-act="add-ref">${icon('plus')}<span>Add card</span></button>` : ''}`,
  async render(params) {
    if (params.tab && SECTIONS.some(([k]) => k === params.tab)) { refTab = params.tab; refQ = ''; }
    if (params.card) { refOpen = params.card; refQ = ''; }
    for (const k of Object.keys(refFiles)) delete refFiles[k];
    await Promise.all(state.refs.filter(r => (r.fileIds || []).length).map(async r => {
      const links = await Promise.all(r.fileIds.map(async id => { const f = await fileGet(id); return f ? `<button class="btn small ghost" data-view="${id}">${icon(fileIcon(f.type))}<span>${h(f.name)}</span></button>` : ''; }));
      refFiles[r.id] = links.join('');
    }));
    const list = state.refs.filter(r => (r.section || 'other') === refTab);
    return `
    <div class="seg ref-tabs" role="tablist">${SECTIONS.map(([k, l]) => `<button role="tab" class="${refTab === k && !refQ.trim() ? 'on' : ''} ${k === 'emergency' ? 'em' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
    <div class="search ref-search">${icon('search')}<input type="search" data-ref-q value="${h(refQ)}" placeholder="Search all cards: oil, restart, Vne…" autocomplete="off" enterkeyhint="search" aria-label="Search the quick reference"></div>
    ${refTab === 'other' ? '' : `<p class="poh-note">${icon('book')}<span>From Bellanca's 1978–1980 Super Decathlon POH (issued Sept 1979), page references shown. Speeds in <b>MPH</b>. The FAA-approved AFM for ZS-MHV (S/N 599-80) takes precedence if it differs.</span></p>`}
    ${list.some(r => r.kind === 'checklist') ? `<p class="muted small tick-note">Tap a card's name to open it. Ticks clear automatically 15 minutes after the last tick.</p>` : ''}
    <div data-ref-body>${bodyHTML()}</div>`;
  },
  mount(root, rerender, params = {}) {
    tickRerender = rerender;
    if (params.tab || params.card) history.replaceState(null, '', '#/reference');
    if (params.card) setTimeout(() => { const el = document.getElementById('ref-' + params.card); if (el) { el.scrollIntoView({ block: 'start' }); el.classList.add('flash'); } }, 60);
    const cb = document.querySelector('[data-act="cockpit"]');
    if (cb) { cb.classList.toggle('on', pref('cockpit') === '1'); cb.onclick = () => { const on = pref('cockpit') !== '1'; pref('cockpit', on ? '1' : '0'); applyTheme(); keepAwake(on); toast(on ? 'Cockpit mode: dark, large text, screen stays on' : 'Cockpit mode off', 'good'); rerender(); }; }
    keepAwake(pref('cockpit') === '1');
    const lbl = document.querySelector('[data-ref-edit-label]'); if (lbl) lbl.textContent = refEdit ? 'Done' : 'Edit';
    document.querySelector('[data-act="ref-edit"]')?.addEventListener('click', () => { refEdit = !refEdit; rerender(); });
    document.querySelector('[data-act="add-ref"]')?.addEventListener('click', () => refForm(null, refTab));
    root.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { refTab = b.dataset.tab; refQ = ''; window.scrollTo(0, 0); rerender(); });
    const box = root.querySelector('[data-ref-body]'), qi = root.querySelector('[data-ref-q]');
    const tabsOn = () => root.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === refTab && !refQ.trim()));
    qi.oninput = () => { clearTimeout(qi._t); qi._t = setTimeout(() => { refQ = qi.value; box.innerHTML = bodyHTML(); tabsOn(); bindBody(); }, 150); };
    qi.onkeydown = e => { if (e.key === 'Enter') qi.blur(); };
    const resetHandler = ev => { delete ticks[ev.currentTarget.dataset.reset]; saveTicks(); box.innerHTML = bodyHTML(); bindBody(); };
    function bindBody() {
      box.querySelectorAll('[data-ref]').forEach(b => b.onclick = () => refForm(state.refs.find(r => r.id === b.dataset.ref)));
      box.querySelectorAll('[data-view]').forEach(b => b.onclick = () => viewFile(b.dataset.view));
      box.querySelectorAll('[data-group]').forEach(a => a.onclick = e => { e.preventDefault(); document.getElementById('ref-group-' + a.dataset.group)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
      box.querySelectorAll('[data-whole]').forEach(b => b.onclick = () => { const r = state.refs.find(x => x.id === b.dataset.whole); refTab = r.section || 'other'; refQ = ''; refOpen = r.id; rerender(); setTimeout(() => document.getElementById('ref-' + r.id)?.scrollIntoView({ block: 'start' }), 60); });
      // tap a card's name: open it and fold the others in the tab (search results stay open)
      box.querySelectorAll('[data-fold]').forEach(b => b.onclick = () => {
        const card = b.closest('.ref-card'), opening = card.classList.contains('folded');
        if (refQ.trim().length >= 2 || box.querySelectorAll('.ref-card').length <= 3) return;
        box.querySelectorAll('.ref-card').forEach(c => { c.classList.add('folded'); c.querySelector('[data-fold]').setAttribute('aria-expanded', 'false'); });
        if (opening) { card.classList.remove('folded'); b.setAttribute('aria-expanded', 'true'); refOpen = b.dataset.fold; card.scrollIntoView({ block: 'nearest' }); const top = card.getBoundingClientRect().top; if (top < 120) card.scrollIntoView({ block: 'start' }); }
        else refOpen = '';
      });
      box.querySelectorAll('[data-tick]').forEach(b => b.onclick = () => {
        const set = ticks[b.dataset.tick] ||= new Set();
        const id = b.dataset.item;
        set.has(id) ? set.delete(id) : set.add(id);
        saveTicks();
        const li = b.closest('li'); li.classList.toggle('done', set.has(id));
        // keep the counters in step without a full re-render (keeps scroll position steady)
        const card = b.closest('.ref-card'), r = state.refs.find(x => x.id === b.dataset.tick), total = r.items.length;
        let rb = card.querySelector('[data-reset]');
        if (!rb && set.size) { card.querySelector('.ref-actions').insertAdjacentHTML('afterbegin', `<button class="btn small ghost" data-reset="${b.dataset.tick}"></button>`); rb = card.querySelector('[data-reset]'); rb.onclick = resetHandler; }
        if (rb) { rb.textContent = `Reset ${set.size}/${total}`; rb.hidden = !set.size; }
        let pg = card.querySelector('.ref-prog');
        if (!pg) { card.querySelector('.ref-chev').insertAdjacentHTML('beforebegin', '<span class="ref-prog"></span>'); pg = card.querySelector('.ref-prog'); }
        pg.textContent = `${set.size}/${total}`; pg.hidden = !set.size;
        if (set.size === total) toast('Checklist complete', 'good');
      });
      box.querySelectorAll('[data-reset]').forEach(b => b.onclick = resetHandler);
    }
    bindBody();
  }
};
function refForm(existing, section = 'other') {
  const isNew = !existing;
  const r = existing ? { ...existing, items: existing.items.map(i => ({ ...i })), fileIds: [...(existing.fileIds || [])] } : { id: uid(), section, kind: section === 'limits' || section === 'other' ? 'list' : 'checklist', page: '', title: '', items: [{ id: uid(), label: '', value: '' }], notes: '', fileIds: [] };
  let done = false;
  const itemRow = i => `<div class="ref-item" data-item="${i.id}"><input placeholder="Item (e.g. Mixture)" value="${h(i.label)}" data-l><textarea rows="1" placeholder="Value / action (e.g. FULL RICH)" data-v>${h(i.value)}</textarea><button type="button" class="icon-btn" data-rmi aria-label="Remove row">${icon('trash')}</button></div>`;
  const { root, close, wrap } = openModal(isNew ? 'New reference card' : 'Edit ' + r.title, `
    <form class="form">
      <label>Card title<input name="title" value="${h(r.title)}" required placeholder="e.g. Before take-off"></label>
      <div class="two">
        <label>Section<select name="section">${SECTIONS.map(([k, l]) => `<option value="${k}" ${r.section === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label>Type<select name="kind"><option value="list" ${r.kind !== 'checklist' ? 'selected' : ''}>Reference list</option><option value="checklist" ${r.kind === 'checklist' ? 'selected' : ''}>Tick-off checklist</option></select></label>
      </div>
      <div class="two"><label>POH / AFM page reference<input name="page" value="${h(r.page)}" placeholder="e.g. POH 3-9"></label>
        <label>Group<input name="group" value="${h(r.group || '')}" list="ref-groups" placeholder="Automatic"><datalist id="ref-groups">${groupNames(r.section || section).map(g => `<option value="${h(g)}">`).join('')}</datalist></label></div>
      <div class="field-label">Items (in order)</div>
      <div class="ref-items" data-items>${r.items.map(itemRow).join('')}</div>
      <button type="button" class="btn small" data-addi>${icon('plus')}<span>Add row</span></button>
      <label>Notes<textarea name="notes" rows="2">${h(r.notes)}</textarea></label>
      <div class="field-label">Attached files (POH pages, photos…)</div>
      <div class="file-list" data-attach></div>
      ${attachButtons()}
      <div class="form-actions">${isNew ? '' : `<button type="button" class="btn danger ghost" data-del>${icon('trash')}<span>Delete card</span></button>`}<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save</button></div>
    </form>`, { wide: true });
  const att = attachWidget(root, r, 'reference', 'reference');
  const items = root.querySelector('[data-items]');
  const bindRm = () => items.querySelectorAll('[data-rmi]').forEach(b => b.onclick = () => b.closest('.ref-item').remove());
  bindRm();
  root.querySelector('[data-addi]').onclick = () => { items.insertAdjacentHTML('beforeend', itemRow({ id: uid(), label: '', value: '' })); bindRm(); items.lastElementChild.querySelector('[data-l]').focus(); };
  const form = root.querySelector('form');
  form.onsubmit = async ev => {
    ev.preventDefault();
    const rec = { ...r, title: form.title.value.trim(), notes: form.notes.value.trim(), page: form.page.value.trim(), group: form.group.value.trim(), section: form.section.value, kind: form.kind.value,
      items: [...items.querySelectorAll('.ref-item')].map(el => ({ id: el.dataset.item, label: el.querySelector('[data-l]').value.trim(), value: el.querySelector('[data-v]').value.trim() })).filter(i => i.label || i.value) };
    await att.commit();
    if (isNew) state.refs.push(rec); else state.refs[state.refs.findIndex(x => x.id === r.id)] = rec;
    refTab = rec.section; refOpen = rec.id; refQ = '';
    done = true; await save(); close(); toast('Saved', 'good');
  };
  root.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (!(await confirmBox(`Delete the “${r.title}” card?`))) return;
    for (const id of [...(existing.fileIds || []), ...r.fileIds]) await fileDel(id);
    state.refs = state.refs.filter(x => x.id !== r.id); done = true; await save(); close();
  });
  wrap.addEventListener('closed', () => { if (!done) att.rollback(); });
}
