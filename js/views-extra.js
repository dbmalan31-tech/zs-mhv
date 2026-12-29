// Snag list, bookings, weight & balance, search, sync status sheet and the backup reminder.
import { state, save, uid, todayISO, pref, isPristine } from './store.js';
import * as C from './calc.js';
import { h, money, fmtDate, toast, openModal, confirmBox, formData, storeFile, viewFile, thumbHTML, icon, emptyState } from './ui.js';
import { fileDel } from './db.js';
import { syncStatus, syncNow } from './sync.js';
import { backup } from './views-settings.js';
import { expenseForm, flightForm } from './views-money.js';

const partnerName = id => state.partners.find(p => p.id === id)?.name || '—';
const me = () => { const id = pref('me'); return state.partners.some(p => p.id === id) ? id : ''; };
const typeLabel = t => (C.SNAG_TYPES.find(x => x[0] === t) || [, 'Snag'])[1];
const sevLabel = s => (C.SNAG_SEV.find(x => x[0] === s) || [, ''])[1];
const sevChip = s => s === 'ground' ? 'expired' : s === 'soon' ? 'soon' : 'none';

// ======================================================= SNAG LIST
export const snags = {
  title: 'Snag list',
  action: `<button class="btn primary" data-act="snag-add">${icon('plus')}<span>Report snag</span></button>`,
  render() {
    const open = C.openSnags(state), fixed = (state.snags || []).filter(g => g.fixedDate).sort((a, b) => b.fixedDate.localeCompare(a.fixedDate));
    const row = g => `<li><button class="row" data-snag="${g.id}"><span class="dot ${g.fixedDate ? 'ok' : sevChip(g.severity)}"></span><span class="grow"><b>${h(g.title)}</b><span class="muted small">${typeLabel(g.type)} · ${fmtDate(g.date)} · ${h(partnerName(g.reportedBy))}${g.fileIds?.length ? ' · ' + icon('camera', 'tiny') : ''}${g.fixedDate ? ` · fixed ${fmtDate(g.fixedDate)}` : ''}</span></span>${g.fixedDate ? '<span class="chip ok">Fixed</span>' : `<span class="chip ${sevChip(g.severity)}">${g.severity === 'ground' ? 'Do not fly' : g.severity === 'soon' ? 'Fix soon' : 'Note'}</span>`}</button></li>`;
    return `
    ${open.some(g => g.severity === 'ground') ? `<div class="notice bad">${icon('alert')}<div><b>Aircraft not to be flown.</b> ${open.filter(g => g.severity === 'ground').length} snag${open.filter(g => g.severity === 'ground').length > 1 ? 's need' : ' needs'} fixing or inspecting first.</div></div>` : ''}
    <p class="muted small">Report anything wrong with the aircraft, and any over-g, hard landing, overspeed or engine over-limit so it gets inspected. Open snags show as warnings on the home page until they're marked fixed.</p>
    <h4 class="group-title">Open <span>${open.length}</span></h4>
    ${open.length ? `<ul class="list card flush">${open.map(row).join('')}</ul>` : `<div class="notice ok">${icon('check')}<div>No open snags.</div></div>`}
    ${fixed.length ? `<details class="card"><summary><b>Fixed</b> <span class="muted small">${fixed.length}</span></summary><ul class="list flush">${fixed.map(row).join('')}</ul></details>` : ''}`;
  },
  mount(root, rerender, params = {}) {
    document.querySelector('[data-act="snag-add"]')?.addEventListener('click', () => snagForm());
    root.querySelectorAll('[data-snag]').forEach(b => b.onclick = () => snagForm(state.snags.find(g => g.id === b.dataset.snag)));
    if (params.open) { history.replaceState(null, '', '#/snags'); const g = state.snags.find(x => x.id === params.open); if (g) snagForm(g); }
    if (params.new) { history.replaceState(null, '', '#/snags'); snagForm(); }
  }
};

export function snagForm(existing, preset = {}) {
  const isNew = !existing;
  const g = existing ? { ...existing, fileIds: [...(existing.fileIds || [])] } : { id: uid(), type: 'defect', title: '', severity: 'soon', details: '', g: '', date: todayISO(), reportedBy: me() || state.partners[0]?.id, fileIds: [], ...preset };
  const added = [], removed = [];
  const exps = state.expenses.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40);
  const { root, close, wrap } = openModal(isNew ? 'Report a snag' : (g.fixedDate ? 'Snag (fixed)' : 'Snag'), `
    <form class="form">
      <div class="two"><label>What happened<select name="type">${C.SNAG_TYPES.map(([k, l]) => `<option value="${k}" ${g.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label data-gfield>G reached<input name="g" type="text" inputmode="decimal" value="${h(g.g)}" placeholder="e.g. +6.5 or −3.5"></label></div>
      <label>Short description<input name="title" value="${h(g.title)}" required placeholder="e.g. Left brake soft, Over-g in loop"></label>
      <label>Can the aircraft fly?<select name="severity">${C.SNAG_SEV.map(([k, l]) => `<option value="${k}" ${g.severity === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <p class="muted small" data-inspect hidden>${icon('alert', 'tiny')} An over-g, hard landing, overspeed or engine over-limit needs an inspection by the AMO before the next flight (POH limitations). Leave this as “Do not fly” until it's been inspected.</p>
      <label>Details<textarea name="details" rows="3" placeholder="What you saw, when, flight phase…">${h(g.details)}</textarea></label>
      <div class="two"><label>Reported by<select name="reportedBy">${state.partners.map(p => `<option value="${p.id}" ${p.id === g.reportedBy ? 'selected' : ''}>${h(p.name)}</option>`).join('')}</select></label><label>Date<input type="date" name="date" value="${h(g.date)}" required></label></div>
      <div class="field-label">Photos</div>
      <div class="snag-photos" data-photos></div>
      <label class="btn small">${icon('camera')}<span>Add photo</span><input type="file" accept="image/*" capture="environment" hidden data-photo></label>
      ${isNew ? '' : `<fieldset class="fix-box"><legend>${g.fixedDate ? 'Fixed' : 'Mark as fixed'}</legend>
        <div class="two"><label>Fixed on<input type="date" name="fixedDate" value="${h(g.fixedDate || '')}"></label><label>Fixed by<input name="fixedBy" value="${h(g.fixedBy || '')}" placeholder="e.g. AMO name"></label></div>
        <label>What was done<input name="fixNote" value="${h(g.fixNote || '')}"></label>
        <label>Invoice / expense<select name="expenseId"><option value="">None</option>${exps.map(e => `<option value="${e.id}" ${e.id === g.expenseId ? 'selected' : ''}>${fmtDate(e.date)} · ${h(e.vendor || e.description || 'Expense')} · ${money(e.amount, { dec: 0 })}</option>`).join('')}</select></label>
      </fieldset>`}
      <div class="form-actions">${isNew ? '' : `<button type="button" class="btn danger ghost" data-del>${icon('trash')}<span>Delete</span></button>`}<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button>${!isNew && !g.fixedDate ? `<button type="button" class="btn" data-fixnow>${icon('check')}<span>Fixed today</span></button>` : ''}<button class="btn primary">Save</button></div>
    </form>`);
  const form = root.querySelector('form');
  let userSev = !isNew;
  const typeUpd = () => {
    const t = form.type.value;
    root.querySelector('[data-gfield]').hidden = t !== 'overg';
    root.querySelector('[data-inspect]').hidden = !C.snagNeedsInspection(t);
    if (!userSev) form.severity.value = C.snagNeedsInspection(t) ? 'ground' : 'soon';
    if (!form.title.value || form.title.dataset.auto) { const gtxt = form.g.value ? ' ' + form.g.value + ' g' : ''; form.title.value = t === 'defect' || t === 'other' ? '' : typeLabel(t) + gtxt; form.title.dataset.auto = form.title.value ? '1' : ''; }
  };
  form.type.onchange = typeUpd; form.g.oninput = typeUpd;
  form.title.oninput = () => { form.title.dataset.auto = ''; };
  form.severity.onchange = () => { userSev = true; };
  typeUpd();
  const drawPhotos = async () => { const el = root.querySelector('[data-photos]'); el.innerHTML = (await Promise.all(g.fileIds.map(async id => `<span class="snag-thumb"><button type="button" data-viewp="${id}">${await thumbHTML(id)}</button><button type="button" class="icon-btn" data-rmp="${id}" aria-label="Remove photo">${icon('x')}</button></span>`))).join('');
    el.querySelectorAll('[data-viewp]').forEach(b => b.onclick = () => viewFile(b.dataset.viewp));
    el.querySelectorAll('[data-rmp]').forEach(b => b.onclick = () => { g.fileIds = g.fileIds.filter(x => x !== b.dataset.rmp); removed.push(b.dataset.rmp); drawPhotos(); }); };
  drawPhotos();
  root.querySelector('[data-photo]').onchange = async e => { for (const f of e.target.files) { const rec = await storeFile(f, 'snag', g.id); g.fileIds.push(rec.id); added.push(rec.id); } e.target.value = ''; drawPhotos(); };
  let done = false;
  const commit = async (extra = {}) => {
    const d = formData(form);
    if (d.fixedDate === '') delete d.fixedDate;
    const rec = { ...g, ...d, ...extra };
    if (!rec.fixedDate) { delete rec.fixedDate; }
    state.snags ||= [];
    const i = state.snags.findIndex(x => x.id === g.id);
    if (i < 0) state.snags.push(rec); else state.snags[i] = rec;
    for (const id of removed) await fileDel(id);
    done = true; await save(); close();
    toast(rec.fixedDate ? 'Snag marked fixed' : isNew ? (rec.severity === 'ground' ? 'Snag reported · aircraft marked do not fly' : 'Snag reported') : 'Snag saved', rec.severity === 'ground' && !rec.fixedDate ? 'warn' : 'good');
  };
  form.onsubmit = ev => { ev.preventDefault(); commit(); };
  root.querySelector('[data-fixnow]')?.addEventListener('click', () => { if (!form.reportValidity()) return; commit({ fixedDate: form.fixedDate.value || todayISO() }); });
  root.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (!(await confirmBox('Delete this snag? If it was fixed, mark it fixed instead so the history is kept.'))) return;
    for (const id of g.fileIds) await fileDel(id);
    state.snags = state.snags.filter(x => x.id !== g.id); done = true; await save(); close();
  });
  wrap.addEventListener('closed', () => { if (!done) added.forEach(id => fileDel(id)); });
}

// ======================================================= BOOKINGS
let calMonth = '', calSel = '', calFromLink = '';
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const localToday = () => ymd(new Date());
const bookRow = b => `<li><button class="row" data-book="${b.id}">${icon('clock')}<span class="grow"><b>${h(partnerName(b.partnerId))}${b.partnerId === me() ? ' <span class="chip">me</span>' : ''}</b><span class="muted small">${fmtDate(b.date, { weekday: 'short', day: 'numeric', month: 'short' })} · ${b.start}–${b.end}${b.note ? ' · ' + h(b.note) : ''}</span></span>${icon('edit', 'tiny')}</button></li>`;
// The calendar card and the selected day's list are drawn on their own, so moving between months
// or days only redraws them (instant, and the page doesn't jump).
function calHTML() {
  const today = localToday(), [y, m] = calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate(), lead = (first.getDay() + 6) % 7;
  const byDay = {}; for (const b of state.bookings || []) (byDay[b.date] ||= []).push(b);
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<span class="cal-cell empty"></span>');
  for (let d = 1; d <= days; d++) {
    const iso = `${calMonth}-${String(d).padStart(2, '0')}`, list = byDay[iso] || [];
    cells.push(`<button class="cal-cell ${iso === today ? 'today' : ''} ${iso === calSel ? 'sel' : ''} ${iso < today ? 'past' : ''}" data-day="${iso}"><b>${d}</b><span class="cal-dots">${list.slice(0, 3).map(b => `<i class="${b.partnerId === me() ? 'mine' : ''}"></i>`).join('')}</span></button>`);
  }
  const onToday = calMonth === today.slice(0, 7) && calSel === today;
  return `<header class="cal-head"><button class="icon-btn" data-mon="-1" aria-label="Previous month">${icon('back')}</button><h3>${first.toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' })}</h3><button class="btn small ghost today-btn" data-today ${onToday ? 'disabled' : ''}>Today</button><button class="icon-btn flip" data-mon="1" aria-label="Next month">${icon('back')}</button></header>
    <div class="cal-grid">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<span class="cal-dow">${d}</span>`).join('')}${cells.join('')}</div>`;
}
function dayHTML() {
  const list = (state.bookings || []).filter(b => b.date === calSel).sort((a, b) => a.start.localeCompare(b.start));
  return `<h4 class="group-title">${fmtDate(calSel, { weekday: 'long', day: 'numeric', month: 'long' })} <button class="link small" data-book-day>${icon('plus', 'tiny')} Book this day</button></h4>
    ${list.length ? `<ul class="list card flush">${list.map(bookRow).join('')}</ul>` : `<p class="muted">Nothing booked. The aircraft is free.</p>`}`;
}
export const bookings = {
  title: 'Bookings',
  action: `<button class="btn primary" data-act="book-add">${icon('plus')}<span>Book</span></button>`,
  render(params = {}) {
    const today = localToday();
    // a link with ?d= (from Coming up or search) opens that day once; after that the arrows are in charge
    if (params.d && params.d !== calFromLink) { calFromLink = params.d; calSel = params.d; calMonth = params.d.slice(0, 7); }
    if (!calSel) calSel = today;
    if (!calMonth) calMonth = calSel.slice(0, 7);
    const upcoming = (state.bookings || []).filter(b => b.date >= today).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).slice(0, 12);
    return `
    <section class="card cal" data-cal>${calHTML()}</section>
    <div data-dayview>${dayHTML()}</div>
    <h4 class="group-title">Coming up <span>${upcoming.length}</span></h4>
    ${upcoming.length ? `<ul class="list card flush">${upcoming.map(bookRow).join('')}</ul>` : emptyState('No bookings yet', 'Tap a day, then “Book this day”, so the other partners know the aircraft is taken.')}`;
  },
  mount(root, rerender, params = {}) {
    const cal = root.querySelector('[data-cal]'), dayView = root.querySelector('[data-dayview]');
    const bindRows = el => el.querySelectorAll('[data-book]').forEach(b => b.onclick = () => bookingForm(state.bookings.find(x => x.id === b.dataset.book)));
    const drawDay = () => { dayView.innerHTML = dayHTML(); dayView.querySelector('[data-book-day]').onclick = () => bookingForm(null, calSel); bindRows(dayView); };
    const drawCal = () => { cal.innerHTML = calHTML(); };
    // one listener on the card handles every redraw
    cal.onclick = e => {
      const day = e.target.closest('[data-day]'), mon = e.target.closest('[data-mon]'), tod = e.target.closest('[data-today]');
      if (day) { calSel = day.dataset.day; drawCal(); drawDay(); }
      else if (mon) { const [y, m] = calMonth.split('-').map(Number); calMonth = ymd(new Date(y, m - 1 + Number(mon.dataset.mon), 1)).slice(0, 7); drawCal(); }
      else if (tod) { calSel = localToday(); calMonth = calSel.slice(0, 7); drawCal(); drawDay(); }
    };
    // swipe left / right on the calendar to change month
    let sx = null;
    cal.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
    cal.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 60) cal.querySelector(`[data-mon="${dx < 0 ? 1 : -1}"]`).click(); }, { passive: true });
    drawDay(); bindRows(root);
    document.querySelector('[data-act="book-add"]')?.addEventListener('click', () => bookingForm(null, calSel));
    if (params.d || params.new) history.replaceState(null, '', '#/bookings');
    if (params.new) bookingForm(null, calSel);
  }
};
function bookingForm(existing, date) {
  const isNew = !existing;
  const b = existing || { id: uid(), partnerId: me() || state.partners[0]?.id, date: date || localToday(), start: '08:00', end: '11:00', note: '' };
  const { root, close } = openModal(isNew ? 'Book the aircraft' : 'Booking', `
    <form class="form">
      <label>Who<select name="partnerId">${state.partners.map(p => `<option value="${p.id}" ${p.id === b.partnerId ? 'selected' : ''}>${h(p.name)}</option>`).join('')}</select></label>
      <label>Date<input type="date" name="date" value="${h(b.date)}" required></label>
      <div class="two"><label>From<input type="time" name="start" value="${h(b.start)}" step="900" required></label><label>Until<input type="time" name="end" value="${h(b.end)}" step="900" required></label></div>
      <div class="seg small" data-presets><button type="button" data-pre="06:00-12:00">Morning</button><button type="button" data-pre="12:00-18:00">Afternoon</button><button type="button" data-pre="06:00-18:00">All day</button></div>
      <label>Note<input name="note" value="${h(b.note)}" placeholder="e.g. Aerobatic practice, trip to FAPY"></label>
      <div data-clash></div>
      <div class="form-actions">${isNew ? '' : `<button type="button" class="btn danger ghost" data-del>${icon('trash')}<span>Cancel booking</span></button>`}<span class="grow"></span><button type="button" class="btn ghost" data-close>Close</button><button class="btn primary">Save</button></div>
    </form>`);
  const form = root.querySelector('form');
  const clashes = () => C.bookingClash(state, { ...b, ...formData(form) });
  const upd = () => {
    const c = clashes(), el = root.querySelector('[data-clash]');
    el.innerHTML = form.start.value >= form.end.value ? `<div class="notice bad">${icon('alert')}<div>The end time must be after the start time.</div></div>`
      : c.length ? `<div class="notice warn">${icon('alert')}<div>Clashes with ${c.map(x => `<b>${h(partnerName(x.partnerId))}</b> ${x.start}–${x.end}`).join(', ')}.</div></div>` : '';
  };
  form.addEventListener('input', upd); upd();
  root.querySelectorAll('[data-pre]').forEach(x => x.onclick = () => { const [s, e] = x.dataset.pre.split('-'); form.start.value = s; form.end.value = e; upd(); });
  form.onsubmit = async ev => {
    ev.preventDefault();
    if (form.start.value >= form.end.value) return toast('The end time must be after the start time', 'bad');
    const c = clashes();
    if (c.length && !(await confirmBox(`This overlaps ${c.map(x => `${partnerName(x.partnerId)} (${x.start}–${x.end})`).join(', ')}. Book anyway?`, 'Book anyway', false))) return;
    const rec = { ...b, ...formData(form) };
    state.bookings ||= [];
    const i = state.bookings.findIndex(x => x.id === b.id);
    if (i < 0) state.bookings.push(rec); else state.bookings[i] = rec;
    calSel = rec.date; calMonth = rec.date.slice(0, 7);
    await save(); close(); toast(`Booked ${fmtDate(rec.date, { weekday: 'short', day: 'numeric', month: 'short' })} ${rec.start}–${rec.end}`, 'good');
  };
  root.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (!(await confirmBox('Cancel this booking?', 'Cancel booking'))) return;
    state.bookings = state.bookings.filter(x => x.id !== b.id); await save(); close(); toast('Booking cancelled', 'good');
  });
}

// ======================================================= WEIGHT & BALANCE
const wbLoad = () => { try { return JSON.parse(pref('wb') || '{}'); } catch { return {}; } };
const kg = lb => lb / C.LB;
// POH section IV cruise performance: 70% power at 2500 rpm burns 9.1 US gal/h (8.9–9.3 across 2400–2600 rpm)
const GPH70 = 9.1;
const endur = L => { const m = Math.round(Math.max(0, L) / C.L_PER_GAL / GPH70 * 60); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
const tanks = cfg => { const full = cfg.fuelMaxGal * C.L_PER_GAL; return [['Full', 1], ['¾', .75], ['½', .5], ['¼', .25]].map(([l, f]) => [l, Math.round(full * f)]); };
const f1 = n => Number(n).toFixed(1).replace(/\.0$/, '');
export const wb = {
  title: 'Weight & balance',
  action: () => `<button class="btn" data-act="wb-figs">${icon('edit')}<span>Aircraft figures</span></button>`,
  render() {
    const cfg = C.wbConfig(state), A = cfg.arms, fullL = Math.round(cfg.fuelMaxGal * C.L_PER_GAL);
    const v = { pilotKg: 85, rearKg: 0, fuelL: 76, bagKg: 0, seat: 'aft', landFuelL: 30, cat: 'aero', ...wbLoad() };
    return `
    <div class="seg" data-cat>${[['aero', 'Aerobatic'], ['normal', 'Normal']].map(([k, l]) => `<button class="${v.cat === k ? 'on' : ''}" data-c="${k}">${l}</button>`).join('')}</div>
    <div class="grid wb">
      <section class="card">
        <h3>Load</h3>
        <form class="form" data-wb>
          <div class="two"><label>Front seat (kg)<input type="number" name="pilotKg" inputmode="decimal" step="0.5" min="0" value="${v.pilotKg}"></label>
          <label>Seat position<select name="seat"><option value="aft" ${v.seat === 'aft' ? 'selected' : ''}>Aft</option><option value="fwd" ${v.seat === 'fwd' ? 'selected' : ''}>Forward</option></select></label></div>
          <label>Rear seat (kg)<input type="number" name="rearKg" inputmode="decimal" step="0.5" min="0" value="${v.rearKg}"></label>
          <label data-bag>Baggage (kg)<input type="number" name="bagKg" inputmode="decimal" step="0.5" min="0" max="45" value="${v.bagKg}"></label>
          <div class="two"><label>Fuel at take-off (litres)<input type="number" name="fuelL" inputmode="decimal" step="1" min="0" max="${fullL}" value="${v.fuelL}"><span class="muted small fuel-end" data-end="fuelL"></span></label>
          <label>Fuel at landing (litres)<input type="number" name="landFuelL" inputmode="decimal" step="1" min="0" value="${v.landFuelL}"><span class="muted small fuel-end" data-end="landFuelL"></span></label></div>
          <div class="tank-btns">${tanks(cfg).map(([l, L]) => `<button type="button" class="btn small" data-fuel="${L}"><b>${l} · ${L} L</b><span>${endur(L)} at 70%</span></button>`).join('')}</div>
          <p class="muted small">Weigh people with parachutes on. ${f1(cfg.fuelMaxGal)} US gal (${fullL} L) usable, ${f1(cfg.fuelLbPerGal)} lb per gal. Endurance is the usable fuel at 70% power, ${GPH70} US gal/h (${(GPH70 * C.L_PER_GAL).toFixed(1)} L/h, POH section IV, 2500 rpm, leaned), with no reserve kept. The POH also allows 1 gal for start, taxi and take-off.</p>
        </form>
      </section>
      <section class="card" data-wb-out></section>
    </div>
    <section class="card"><h3>Envelope</h3><div data-wb-chart></div>
      <p class="muted small">Empty weight ${f1(cfg.empty)} lb at +${cfg.emptyArm} in, oil included. Maximum ${f1(cfg.maxGross)} lb. Arms: front seat ${cfg.arms.pilotFwd} in (forward) or ${cfg.arms.pilotAft} in (aft), rear seat ${cfg.arms.rear} in, fuel ${cfg.arms.fuel} in, baggage ${cfg.arms.bag} in. Envelope: ${cfg.envelope.map(([c, w]) => `${c} in at ${w} lb`).join(' → ')}.</p>
      <p class="muted small">${cfg.custom ? `<b>ZS-MHV's own figures</b>${cfg.updated ? `, entered ${fmtDate(cfg.updated)}` : ''}${cfg.source ? `. Source: ${h(cfg.source)}` : ''}.` : `${h(C.WB_DEFAULT.source)} <b>These are the POH figures, not yet MHV's own:</b> tap “Aircraft figures” to enter them.`} Always check against the official weight and balance in the aircraft file.</p></section>`;
  },
  mount(root, rerender) {
    document.querySelectorAll('[data-act="wb-figs"]').forEach(b => b.onclick = () => wbFigures());
    const cfg = C.wbConfig(state), fullL = cfg.fuelMaxGal * C.L_PER_GAL;
    const form = root.querySelector('[data-wb]');
    let cat = wbLoad().cat || 'aero';
    const run = () => {
      const v = formData(form); const n = k => Number(v[k]) || 0;
      pref('wb', JSON.stringify({ ...v, cat }));
      root.querySelector('[data-bag]').hidden = cat === 'aero';
      const r = C.wbCalc({ pilotKg: n('pilotKg'), rearKg: n('rearKg'), fuelL: n('fuelL'), bagKg: cat === 'aero' ? 0 : n('bagKg'), seat: v.seat, landFuelL: n('landFuelL') }, cfg);
      const probs = [...r.to.problems.map(p => 'Take-off: ' + p), ...r.land.problems.map(p => 'Landing: ' + p)];
      if (cat === 'aero' && n('bagKg') > 0) probs.unshift('No baggage or loose items in aerobatic flight');
      if (cat === 'normal' && n('bagKg') * C.LB > cfg.bagMaxLb + 0.5) probs.push(`Baggage over the ${f1(cfg.bagMaxLb)} lb (${Math.round(kg(cfg.bagMaxLb))} kg) limit`);
      if (n('fuelL') > fullL + 0.5) probs.push(`More fuel than the tanks hold (${Math.round(fullL)} L)`);
      const ok = !probs.length;
      root.querySelectorAll('[data-end]').forEach(el => { el.textContent = `${endur(n(el.dataset.end))} at 70% power`; });
      root.querySelector('[data-wb-out]').innerHTML = `
        <div class="wb-verdict ${ok ? 'ok' : 'bad'}">${icon(ok ? 'check' : 'alert')}<div><b>${ok ? 'Within limits' : 'Outside limits'}</b><span>${cat === 'aero' ? 'Aerobatic' : 'Normal'} category</span></div></div>
        ${probs.length ? `<ul class="wb-probs">${probs.map(p => `<li>${h(p)}</li>`).join('')}</ul>` : ''}
        <div class="stat-row"><div><span class="muted">Take-off weight</span><b>${Math.round(r.to.w)} lb</b><span class="muted small">${Math.round(kg(r.to.w))} kg</span></div><div><span class="muted">Take-off CG</span><b>${r.to.cg.toFixed(2)} in</b><span class="muted small">${r.to.range ? `limits ${r.to.range[0].toFixed(1)}–${r.to.range[1].toFixed(1)}` : 'off the envelope'}</span></div></div>
        <div class="stat-row"><div><span class="muted">Landing weight</span><b>${Math.round(r.land.w)} lb</b></div><div><span class="muted">Landing CG</span><b>${r.land.cg.toFixed(2)} in</b></div></div>
        <dl class="kv"><dt>Still available to ${Math.round(cfg.maxGross)} lb</dt><dd class="${r.payloadLeftLb < 0 ? 'neg' : ''}">${Math.round(r.payloadLeftLb)} lb (${Math.round(kg(r.payloadLeftLb))} kg)</dd>
        <dt>Endurance at 70% power</dt><dd><b>${endur(n('fuelL'))}</b> <span class="muted small">to dry tanks</span></dd>
        <dt>Flying time to reach landing fuel</dt><dd>${endur(n('fuelL') - n('landFuelL'))}</dd>
        <dt>Most fuel with this load</dt><dd><b>${Math.floor(r.maxFuelL)} L</b> (${(r.maxFuelL / C.L_PER_GAL).toFixed(1)} gal)</dd></dl>
        <div class="table-wrap"><table class="table"><thead><tr><th>Item</th><th>lb</th><th>Arm</th><th>Mom/1000</th></tr></thead><tbody>${r.items.filter(i => i.lb).map(i => `<tr><td>${i.label}</td><td>${i.lb.toFixed(1)}</td><td>${i.arm.toFixed(1)}</td><td>${(i.mom / 1000).toFixed(2)}</td></tr>`).join('')}<tr class="tot"><td>Take-off</td><td>${r.to.w.toFixed(1)}</td><td>${r.to.cg.toFixed(2)}</td><td>${(r.to.m / 1000).toFixed(2)}</td></tr></tbody></table></div>`;
      root.querySelector('[data-wb-chart]').innerHTML = envelopeSVG(r);
    };
    form.addEventListener('input', run);
    root.querySelectorAll('[data-fuel]').forEach(b => b.onclick = () => { form.fuelL.value = b.dataset.fuel; run(); });
    root.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { cat = b.dataset.c; root.querySelectorAll('[data-c]').forEach(x => x.classList.toggle('on', x === b)); run(); });
    run();
  }
};
function envelopeSVG(r, cfg = r.cfg, { mini = false } = {}) {
  const env = cfg.envelope, cs = env.map(p => p[0]), ws = env.map(p => p[1]);
  const pts = r ? [r.to, r.land] : [];
  const cMin = Math.floor(Math.min(...cs, ...pts.map(p => p.cg)) - 1), cMax = Math.ceil(Math.max(...cs, ...pts.map(p => p.cg)) + 1);
  const wMin = Math.floor((Math.min(...ws) - 50) / 50) * 50, wMax = Math.max(2000, Math.ceil((Math.max(...ws, cfg.maxGross) + 100) / 100) * 100);
  const W = 340, H = mini ? 200 : 260, L = 40, R = 10, T = 10, B = 30;
  const x = cg => L + (cg - cMin) / (cMax - cMin) * (W - L - R), y = w => T + (wMax - w) / (wMax - wMin) * (H - T - B);
  const poly = env.map(([c, w]) => `${x(c).toFixed(1)},${y(w).toFixed(1)}`).join(' ');
  const grid = [], cStep = cMax - cMin > 14 ? 2 : 1, wStep = wMax - wMin > 900 ? 200 : 100;
  for (let c = Math.ceil(cMin); c <= cMax; c += cStep) grid.push(`<line x1="${x(c)}" x2="${x(c)}" y1="${T}" y2="${H - B}" class="g"/><text x="${x(c)}" y="${H - B + 14}" text-anchor="middle">${c}</text>`);
  for (let w = Math.ceil(wMin / wStep) * wStep; w <= wMax; w += wStep) grid.push(`<line x1="${L}" x2="${W - R}" y1="${y(w)}" y2="${y(w)}" class="g"/><text x="${L - 4}" y="${y(w) + 3}" text-anchor="end">${w}</text>`);
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const pt = (p, cls, lbl) => { const px = x(cl(p.cg, cMin + .1, cMax - .1)), py = y(cl(p.w, wMin + 5, wMax - 5)); return `<circle cx="${px}" cy="${py}" r="5.5" class="${cls}"/><text x="${px + 8}" y="${py + 4}" class="lbl">${lbl}</text>`; };
  const mg = cfg.maxGross < Math.max(...ws) - 0.5 || cfg.maxGross > Math.max(...ws) + 0.5 ? `<line x1="${L}" x2="${W - R}" y1="${y(cfg.maxGross)}" y2="${y(cfg.maxGross)}" class="path" stroke-dasharray="4 4"/><text x="${W - R - 2}" y="${y(cfg.maxGross) - 4}" text-anchor="end" class="lbl">max ${Math.round(cfg.maxGross)} lb</text>` : '';
  return `<svg class="env" viewBox="0 0 ${W} ${H}" role="img" aria-label="CG envelope${r ? ' with take-off and landing points' : ''}">${grid.join('')}
    <polygon points="${poly}" class="envp"/>${mg}
    ${r ? `<line x1="${x(r.to.cg)}" y1="${y(r.to.w)}" x2="${x(r.land.cg)}" y2="${y(r.land.w)}" class="path"/>
    ${pt(r.land, r.land.problems.length ? 'bad' : 'land', 'Landing')}${pt(r.to, r.to.problems.length ? 'bad' : 'to', 'Take-off')}` : ''}
    <text x="${(L + W - R) / 2}" y="${H - 2}" text-anchor="middle">CG (inches aft of datum)</text>
    <text x="10" y="${(T + H - B) / 2}" transform="rotate(-90 10 ${(T + H - B) / 2})" text-anchor="middle">Weight (lb)</text></svg>`;
}

// The aircraft's own weight & balance figures: typed in from the mass & balance report and the AFM.
function wbFigures() {
  const cfg = C.wbConfig(state), D = C.WB_DEFAULT;
  const numIn = (name, val, label, hint = '') => `<label>${label}<input type="number" step="any" inputmode="decimal" name="${name}" value="${h(val)}" required>${hint ? `<span class="muted small">${hint}</span>` : ''}</label>`;
  const ptRow = ([c, w] = ['', '']) => `<div class="env-row"><input type="number" step="any" inputmode="decimal" data-c value="${h(c)}" placeholder="CG (in)" aria-label="CG in inches"><input type="number" step="any" inputmode="decimal" data-w value="${h(w)}" placeholder="Weight (lb)" aria-label="Weight in lb"><button type="button" class="icon-btn" data-rm aria-label="Remove point">${icon('trash')}</button></div>`;
  const { root, close } = openModal('Aircraft weight & balance figures', `
    <form class="form">
      <p class="muted small">Enter ZS-MHV's figures from the latest mass &amp; balance report and the approved flight manual, in <b>pounds and inches aft of the datum</b>. They sync to every partner's phone.</p>
      <fieldset><legend>Empty aircraft</legend>
        <div class="two">${numIn('empty', cfg.empty, 'Empty weight (lb)', 'With full oil and unusable fuel')}${numIn('emptyArm', cfg.emptyArm, 'Empty CG arm (in)')}</div></fieldset>
      <fieldset><legend>Limits</legend>
        <div class="two">${numIn('maxGross', cfg.maxGross, 'Maximum take-off weight (lb)')}${numIn('bagMaxLb', cfg.bagMaxLb, 'Maximum baggage (lb)')}</div>
        <div class="two">${numIn('fuelMaxGal', cfg.fuelMaxGal, 'Usable fuel (US gal)')}${numIn('fuelLbPerGal', cfg.fuelLbPerGal, 'Fuel weight (lb per US gal)')}</div></fieldset>
      <fieldset><legend>Arms (inches aft of datum)</legend>
        <div class="two">${numIn('pilotFwd', cfg.arms.pilotFwd, 'Front seat, forward')}${numIn('pilotAft', cfg.arms.pilotAft, 'Front seat, aft')}</div>
        <div class="two">${numIn('rear', cfg.arms.rear, 'Rear seat')}${numIn('fuel', cfg.arms.fuel, 'Fuel')}</div>
        <div class="two">${numIn('bag', cfg.arms.bag, 'Baggage')}<span></span></div></fieldset>
      <fieldset><legend>CG envelope</legend>
        <p class="muted small">The corners of the envelope, in order around the outline (for example up the forward limit, across the top, down the aft limit). At least 3 points.</p>
        <div class="env-head"><span>CG (in)</span><span>Weight (lb)</span><span></span></div>
        <div data-env>${cfg.envelope.map(ptRow).join('')}</div>
        <button type="button" class="btn small ghost" data-add>${icon('plus')}<span>Add a point</span></button>
        <div class="wb-preview" data-prev></div></fieldset>
      <label>Source<input name="source" value="${h(cfg.custom ? cfg.source : '')}" placeholder="e.g. M&B by Alton Aero, 29 Sep 2025; AFM OM-601 section 6"></label>
      <div class="form-actions">${cfg.custom ? `<button type="button" class="btn danger ghost" data-reset>${icon('back')}<span>Back to POH figures</span></button>` : ''}<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save</button></div>
    </form>`, { wide: true });
  const form = root.querySelector('form'), box = root.querySelector('[data-env]');
  const readEnv = () => [...box.querySelectorAll('.env-row')].map(el => [el.querySelector('[data-c]').value, el.querySelector('[data-w]').value]).filter(([c, w]) => c !== '' && w !== '').map(([c, w]) => [Number(c), Number(w)]);
  const read = () => { const v = formData(form), n = k => Number(v[k]); return { empty: n('empty'), emptyArm: n('emptyArm'), maxGross: n('maxGross'), bagMaxLb: n('bagMaxLb'), fuelMaxGal: n('fuelMaxGal'), fuelLbPerGal: n('fuelLbPerGal'), arms: { pilotFwd: n('pilotFwd'), pilotAft: n('pilotAft'), rear: n('rear'), fuel: n('fuel'), bag: n('bag') }, envelope: readEnv(), source: v.source.trim(), updated: todayISO() }; };
  const prev = () => {
    const env = readEnv(), el = root.querySelector('[data-prev]');
    if (!C.validEnvelope(env)) { el.innerHTML = '<p class="muted small">Enter at least 3 points to see the envelope.</p>'; return; }
    const c = { ...C.wbConfig(null), ...read(), envelope: env };
    const e = C.wbCalc({ pilotKg: 0 }, c);
    el.innerHTML = envelopeSVG(null, c, { mini: true }) + `<p class="muted small">Empty aircraft: ${f1(e.to.w)} lb at ${e.to.cg.toFixed(2)} in.</p>`;
  };
  form.addEventListener('input', prev);
  box.addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (b) { b.closest('.env-row').remove(); prev(); } });
  root.querySelector('[data-add]').onclick = () => { box.insertAdjacentHTML('beforeend', ptRow()); box.lastElementChild.querySelector('[data-c]').focus(); };
  prev();
  form.onsubmit = async ev => {
    ev.preventDefault();
    const v = read();
    if (!C.validEnvelope(v.envelope)) return toast('The envelope needs at least 3 points', 'warn');
    if (!(v.empty > 0 && v.maxGross > v.empty)) return toast('Check the empty and maximum weights', 'warn');
    state.settings.wb = v;
    await save(); close(); toast('Weight & balance figures saved', 'good');
  };
  root.querySelector('[data-reset]')?.addEventListener('click', async () => {
    if (!(await confirmBox('Remove MHV\'s own figures and go back to the POH figures?', 'Use POH figures'))) return;
    delete state.settings.wb; await save(); close(); toast('Using the POH figures', 'good');
  });
}

// ======================================================= SEARCH
export function openSearch() {
  const { root, close } = openModal('Search', `<div class="search-box">${icon('search')}<input type="search" placeholder="Expenses, documents, flights, POH, snags…" data-q autocomplete="off" enterkeyhint="search"></div><div data-res class="search-res"><p class="muted small">Type at least 2 letters.</p></div>`);
  const input = root.querySelector('[data-q]');
  setTimeout(() => input.focus(), 50);
  const has = (q, ...vals) => vals.some(v => v != null && String(v).toLowerCase().includes(q));
  const run = () => {
    const q = input.value.trim().toLowerCase(), el = root.querySelector('[data-res]');
    if (q.length < 2) { el.innerHTML = '<p class="muted small">Type at least 2 letters.</p>'; return; }
    const s = state, cat = id => s.categories.find(c => c.id === id)?.name;
    const groups = [
      ['Expenses', 'receipt', s.expenses.filter(e => has(q, e.vendor, e.description, e.notes, cat(e.categoryId), e.amount, e.date)).sort((a, b) => b.date.localeCompare(a.date)).map(e => ({ t: e.vendor || e.description || cat(e.categoryId) || 'Expense', sub: `${fmtDate(e.date)} · ${money(e.amount)}`, go: () => expenseForm(e) }))],
      ['Documents', 'doc', s.documents.filter(d => has(q, d.name, d.number, d.notes)).map(d => ({ t: d.name, sub: [d.number, C.docStatus(d, s).label].filter(Boolean).join(' · '), href: `#/documents?open=${d.id}` }))],
      ['Snags', 'alert', (s.snags || []).filter(g => has(q, g.title, g.details, typeLabel(g.type), g.fixNote)).map(g => ({ t: g.title, sub: `${typeLabel(g.type)} · ${fmtDate(g.date)}${g.fixedDate ? ' · fixed' : ''}`, href: `#/snags?open=${g.id}` }))],
      ['Flights', 'plane', s.flights.filter(f => has(q, partnerName(f.partnerId), f.route, f.notes, f.date)).sort((a, b) => b.date.localeCompare(a.date)).map(f => ({ t: `${partnerName(f.partnerId)} · ${Number(f.hours).toFixed(1)} h`, sub: `${fmtDate(f.date)}${f.route ? ' · ' + f.route : ''}`, go: () => flightForm(f) }))],
      ['Quick reference & POH', 'book', s.refs.flatMap(r => { const hit = r.items.filter(i => has(q, i.label, i.value)); return has(q, r.title, r.notes) || hit.length ? [{ t: r.title, sub: hit.slice(0, 2).map(i => `${i.label}${i.value ? ': ' + i.value : ''}`).join(' · ') || r.page || '', href: `#/reference?tab=${r.section || 'other'}&card=${r.id}` }] : []; })],
      ['Maintenance', 'wrench', s.maintenance.filter(t => has(q, t.name, t.notes, t.item)).map(t => ({ t: t.name, sub: t.notes || '', href: '#/maintenance' }))],
      ['Bookings', 'clock', (s.bookings || []).filter(b => has(q, partnerName(b.partnerId), b.note, b.date)).map(b => ({ t: `${partnerName(b.partnerId)} · ${b.start}–${b.end}`, sub: fmtDate(b.date), href: `#/bookings?d=${b.date}` }))],
      ['Loans', 'bank', (s.loans || []).filter(l => has(q, l.name, l.lender)).map(l => ({ t: l.name, sub: l.lender || '', href: `#/loan?id=${l.id}` }))]
    ].filter(g => g[2].length);
    const acts = [];
    el.innerHTML = groups.length ? groups.map(([name, ic, list]) => `<h4 class="group-title">${name} <span>${list.length}</span></h4><ul class="list compact">${list.slice(0, 8).map(r => { acts.push(r); return `<li><button class="row" data-r="${acts.length - 1}">${icon(ic)}<span class="grow"><b>${h(r.t)}</b><span class="muted small">${h(r.sub)}</span></span>${icon('chevron')}</button></li>`; }).join('')}</ul>`).join('') : `<p class="muted">Nothing found for “${h(input.value.trim())}”.</p>`;
    el.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { const r = acts[b.dataset.r]; close(); if (r.go) r.go(); else location.hash = r.href; });
  };
  input.addEventListener('input', run);
}

// ======================================================= SYNC STATUS
const ago = ts => { if (!ts) return 'never'; const m = Math.round((Date.now() - ts) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
export function syncSheet() {
  const st = syncStatus(), on = navigator.onLine;
  const msg = st.state === 'off' ? ['none', 'Sync is not set up on this phone', 'Changes stay on this phone only. Set up sync so all partners see the same data.']
    : st.state === 'error' ? ['bad', 'Sync problem', st.text || 'The last sync did not finish. Tap Sync now to try again.']
    : st.state === 'syncing' ? ['warn', 'Syncing…', st.text || '']
    : !on || st.state === 'offline' ? ['warn', 'Offline', 'Changes are saved on this phone and will sync when there is signal.']
    : ['ok', 'Up to date', `Last synced ${ago(st.lastSync)}. Your data matches the other partners' phones as of then.`];
  const { root, close } = openModal('Sync', `<div class="sync-sheet ${msg[0]}"><span class="sync-dot big ${msg[0]}"></span><div><b>${msg[1]}</b><p class="muted">${h(msg[2])}</p></div></div>
    <div class="form-actions">${st.state === 'off' ? `<a class="btn primary" href="#/settings" data-close>Set up sync</a>` : `<button class="btn primary" data-now ${on ? '' : 'disabled'}>${icon('sync')}<span>Sync now</span></button>`}</div>`);
  root.querySelector('[data-now]')?.addEventListener('click', () => { syncNow(); close(); toast('Syncing…'); });
}

// ======================================================= BACKUP REMINDER
const BACKUP_DAYS = 30;
export function backupReminderHTML() {
  if (isPristine()) return '';
  const last = Number(pref('lastBackup')) || (state.lastBackup ? Date.parse(state.lastBackup) : 0);
  const snooze = Number(pref('backupSnooze')) || 0;
  const days = last ? Math.floor((Date.now() - last) / 864e5) : null;
  if ((days !== null && days < BACKUP_DAYS) || Date.now() < snooze) return '';
  return `<div class="notice warn backup-nudge">${icon('download')}<div><b>${days === null ? 'No backup on this phone yet' : `Last backup ${days} days ago`}</b><br><span class="small">A backup file keeps a copy of everything, including slips and documents, in case a phone is lost. Save it to Files or iCloud Drive.</span>
    <div class="btn-row"><button class="btn small primary" data-backup-now>Download backup</button><button class="btn small ghost" data-backup-later>Remind me next week</button></div></div></div>`;
}
export function bindBackupReminder(root, rerender) {
  root.querySelector('[data-backup-now]')?.addEventListener('click', async () => { await backup(); rerender(); });
  root.querySelector('[data-backup-later]')?.addEventListener('click', () => { pref('backupSnooze', String(Date.now() + 7 * 864e5)); rerender(); });
}
