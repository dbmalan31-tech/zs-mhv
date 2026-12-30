import { state, save, uid, todayISO, monthKey, pref } from './store.js';
import { fileDel } from './db.js';
import * as C from './calc.js';
import { vatBoth, vatSel, bindVatHint, vatBasis, h, money, moneyShort, fmtDate, fmtMonth, fmtDuration, toast, openModal, confirmBox, formData, storeFile, viewFile, thumbHTML, icon, progress, emptyState } from './ui.js';
import { readSlip, parseSlip } from './ocr.js';
import { bannerSVG } from './banner.js';
import { yearChart, projectionChart, bindCharts } from './charts.js';
import { snagForm, backupReminderHTML, bindBackupReminder } from './views-extra.js';
import { completeItem, uncompleteByExpense, taskForExpense, guessItem } from './maint.js';
import { mntForm } from './views-ops.js';

const cat = id => state.categories.find(c => c.id === id);
const partner = id => state.partners.find(p => p.id === id);
const catOptions = sel => state.categories.map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${h(c.name)}</option>`).join('');
const partnerOptions = (sel, extra = '') => extra + state.partners.map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${h(p.name)}</option>`).join('');

// ======================================================= HOME
export const home = {
  title: 'Overview',
  render() {
    const s = state, b = C.balances(s), key = monthKey(), ms = C.monthSummary(s, key);
    const warns = C.warnings(s);
    const goals = C.goalCalcs(s).slice().sort((a, b) => a.monthsLeft - b.monthsLeft).slice(0, 3);
    const contrib = C.contributionStatus(s);
    const unpaid = contrib.filter(c => !c.thisMonthPaid);
    const recent = s.expenses.slice().sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 5);
    return `
    <section class="home-banner">${bannerSVG()}<p>8KCAB Super Decathlon · Aerobatic</p></section>
    <section class="hero">
      <div class="hero-label">Money in the account</div>
      <div class="hero-amount ${b.total < 0 ? 'neg' : ''}">${money(b.total)}</div>
      <div class="hero-split">
        <a href="#/account" class="pill-stat"><span>Ownership fund</span><b>${moneyShort(b.ownership)}</b></a>
        <a href="#/account" class="pill-stat"><span>Flying fund</span><b>${moneyShort(b.flying)}</b></a>
      </div>
      <div class="hero-foot"><p class="hero-note">${b.check ? `Bank balance ${money(b.check.amount)} on ${fmtDate(b.check.date)}${b.total !== Number(b.check.amount) ? ', plus what was recorded since' : ''}.` : 'Not linked to the bank. Type in the balance from your banking app.'}</p>
      <button class="hero-btn" data-act="balance">${icon('edit')}<span>Update balance</span></button></div>
    </section>

    ${warns.length ? `<section class="card warn-panel ${warns.some(w => w.level === 'bad') ? 'bad' : ''}">
      <header class="card-head"><h3>${icon('alert')} ${warns.filter(w => w.level === 'bad').length ? `${warns.filter(w => w.level === 'bad').length} past the limit` : ''}${warns.some(w => w.level === 'bad') && warns.some(w => w.level === 'warn') ? ' · ' : ''}${warns.filter(w => w.level === 'warn').length ? `${warns.filter(w => w.level === 'warn').length} close to the limit` : ''}</h3></header>
      <ul class="list compact">${warns.map(w => `<li><a href="${w.href}" class="row"><span class="dot ${w.level === 'bad' ? 'expired' : 'soon'}"></span><span class="grow"><b>${h(w.title)}</b><span class="muted small">${w.kind === 'doc' ? 'Document' : w.kind === 'snag' ? 'Snag list' : w.kind === 'hours' ? 'Maintenance · hours' : 'Maintenance · date'}</span></span><span class="chip ${w.level === 'bad' ? 'expired' : 'soon'}">${h(w.detail)}</span></a></li>`).join('')}</ul>
    </section>` : `<div class="notice ok warn-ok">${icon('check')}<div>All documents and maintenance are within their limits.</div></div>`}

    ${statementNudgeHTML(s)}
    <div class="quick">
      <button class="quick-btn primary" data-act="home-flight">${icon('plane')}<span>Log flight</span></button>
      <button class="quick-btn" data-act="scan">${icon('scan')}<span>Scan slip</span></button>
      <button class="quick-btn" data-act="add-expense">${icon('plus')}<span>Add expense</span></button>
      <a class="quick-btn em" href="#/reference?tab=emergency">${icon('alert')}<span>Emergency</span></a>
    </div>
    ${backupReminderHTML()}
    <nav class="tiles" aria-label="Sections">${(() => {
      const nDoc = s.documents.filter(d => ['expired', 'soon'].includes(C.docStatus(d, s).code)).length, nSnag = C.openSnags(s).length;
      const nextB = (s.bookings || []).filter(b => b.date >= todayISO()).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0];
      const t = (href, ic, label, sub, badge = '') => `<a class="tile" href="${href}">${icon(ic)}<b>${label}</b><span class="muted small">${sub}</span>${badge ? `<i class="badge">${badge}</i>` : ''}</a>`;
      return [
        t('#/bookings', 'clock', 'Bookings', nextB ? `Next ${fmtDate(nextB.date, { day: 'numeric', month: 'short' })}` : 'Aircraft free'),
        t('#/snags', 'alert', 'Snags', nSnag ? `${nSnag} open` : 'None open', nSnag),
        t('#/wb', 'wbenv', 'Weight & CG', 'Loading check'),
        t('#/convert', 'swap', 'Converter', 'Units, DA, wind'),
        t('#/documents', 'doc', 'Documents', nDoc ? `${nDoc} need attention` : 'All valid', nDoc),
        t('#/maintenance', 'wrench', 'Maintenance', 'Plan & limits'),
        t('#/account', 'wallet', 'Account', 'Contributions'),
        t('#/budget', 'chart', 'Budget', 'Monthly costs'),
        t('#/running', 'gauge', 'Cost / hour', 'Fuel, oil, reserves')
      ].join(''); })()}</nav>

    <div class="grid">
      ${(() => { const fl = s.flights.slice().sort((a, b) => b.date.localeCompare(a.date) || (b._u || 0) - (a._u || 0)).slice(0, 3); return fl.length ? `<section class="card span2">
        <header class="card-head"><h3>Recent flights</h3><a href="#/flights" class="link">All flights ${icon('chevron')}</a></header>
        <ul class="list">${fl.map(flightRow).join('')}</ul>
        <p class="muted small">Tap a flight to correct it or delete it.</p>
      </section>` : ''; })()}
      <section class="card span2">
        <header class="card-head"><h3>Coming up <span class="muted small">next 365 days</span></h3><a href="#/maintenance" class="link">Maintenance plan ${icon('chevron')}</a></header>
        ${(() => { const ev = C.upcoming(s).filter(e => e.kind !== 'loan'); return ev.length ? `<ol class="timeline">${ev.map(e => {
          const d = new Date(e.date.length === 7 ? e.date + '-01' : e.date);
          const top = e.month ? d.toLocaleDateString('en-ZA', { month: 'short' }) : String(d.getDate()).padStart(2, '0');
          const bot = e.month ? d.getFullYear() : d.toLocaleDateString('en-ZA', { month: 'short' }) + (d.getFullYear() !== new Date().getFullYear() ? ' ' + String(d.getFullYear()).slice(2) : '');
          return `<li><a href="${e.href}" class="tl-row"><span class="tl-date"><b>${top}</b><span>${bot}</span></span><i class="tl-bar ${e.kind}"></i><span class="grow"><b>${h(e.title)}</b><span class="muted small">${h(e.sub)}</span></span>${icon('chevron')}</a></li>`; }).join('')}</ol>` : '<p class="muted">Nothing due in the next 365 days.</p>'; })()}
      </section>

      <section class="card">
        <header class="card-head"><h3>${fmtMonth(key)}</h3><a href="#/expenses" class="link">All expenses ${icon('chevron')}</a></header>
        <div class="stat-row">
          <div><span class="muted">Received</span><b class="pos">${moneyShort(ms.received)}</b></div>
          <div><span class="muted">Spent</span><b>${moneyShort(ms.spent)}</b></div>
          <div><span class="muted">Net</span><b class="${ms.received - ms.spent < 0 ? 'neg' : 'pos'}">${moneyShort(ms.received - ms.spent)}</b></div>
        </div>
        ${unpaid.length ? `<div class="notice warn">${icon('users')}<div><b>${unpaid.length} of ${s.partners.length} partners</b> not yet recorded as paid this month.<br><a href="#/account" class="link">Record contributions</a></div></div>` : `<div class="notice ok">${icon('check')}<div>All partner contributions recorded for this month.</div></div>`}
      </section>


      <section class="card">
        <header class="card-head"><h3>Savings & upcoming costs</h3><a href="#/goals" class="link">Plan ${icon('chevron')}</a></header>
        ${goals.length ? goals.map(g => `<div class="goal-mini"><div class="row"><span class="grow">${h(g.name)}</span><b>${money(g.saved, { dec: 0 })}</b></div>${progress(Math.max(g.pct, g.saved > 0 ? 1 : 0))}<div class="muted small">${g.pct >= 1 ? Math.round(g.pct) + '% · ' : ''}${money(g.remaining, { dec: 0 })} to go · ${fmtDuration(g.monthsLeft)} left · save ${moneyShort(g.perMonth)}/mo</div></div>`).join('') : '<p class="muted">No goals yet.</p>'}
      </section>


      <section class="card span2">
        <header class="card-head"><h3>Recent expenses</h3><a href="#/expenses" class="link">All ${icon('chevron')}</a></header>
        ${recent.length ? `<ul class="list">${recent.map(expenseRow).join('')}</ul>` : emptyState('No expenses yet', 'Scan a slip or add an expense to get started.')}
      </section>
    </div>`;
  },
  mount(root, rerender, params = {}) {
    bindExpenseRows(root);
    bindBackupReminder(root, rerender);
    if (params.do) { history.replaceState(null, '', '#/home'); if (params.do === 'flight') flightForm(); else if (params.do === 'scan') expenseForm(null, { scan: true }); }
    root.querySelector('[data-act="balance"]')?.addEventListener('click', () => balanceForm());
    root.querySelector('[data-act="home-flight"]')?.addEventListener('click', () => flightForm());
    root.querySelectorAll('[data-flight]').forEach(b => b.onclick = () => flightForm(state.flights.find(f => f.id === b.dataset.flight)));
  }
};

function flightRow(f) {
  return `<li><button class="row" data-flight="${f.id}">${icon('plane')}<span class="grow"><b>${h(partner(f.partnerId)?.name || '—')}</b><span class="muted small">${fmtDate(f.date)}${f.route ? ' · ' + h(f.route) : ''}${f.notes ? ' · ' + h(f.notes) : ''}${f.tachEnd !== '' && f.tachEnd != null ? ' · tach ' + Number(f.tachEnd).toFixed(1) : ''}</span></span><span class="amt">${Number(f.hours).toFixed(1)} h</span>${icon('edit', 'tiny')}</button></li>`;
}
function expenseRow(e) {
  const c = cat(e.categoryId);
  return `<li><button class="row exp-row" data-exp="${e.id}">
    <span class="cat-dot" style="background:${c ? c.color : '#888'}"></span>
    <span class="grow"><b>${h(e.vendor || e.description || (c ? c.name : 'Expense'))}</b><span class="muted small">${fmtDate(e.date)} · ${h(c ? c.name : 'Uncategorised')}${e.fileIds && e.fileIds.length ? ' · ' + icon('receipt', 'tiny') : ''}</span></span>
    <span class="amt">${money(e.amount)}${(() => { const v = C.expenseSplit(state, e); return v.vat ? `<small class="muted">${money(v.excl)} excl</small>` : (e.vatMode === 'none' ? '<small class="muted">no VAT</small>' : ''); })()}</span></button></li>`;
}
function bindExpenseRows(root) {
  root.querySelectorAll('[data-exp]').forEach(b => b.onclick = () => expenseForm(state.expenses.find(e => e.id === b.dataset.exp)));
  root.querySelectorAll('[data-act="add-expense"]').forEach(b => b.onclick = () => expenseForm());
  root.querySelectorAll('[data-act="scan"]').forEach(b => b.onclick = () => expenseForm(null, { scan: true }));
}

// ======================================================= EXPENSES
function periodRange(p) {
  const t = new Date(), y = t.getFullYear(), m = t.getMonth();
  const iso = d => d.toISOString().slice(0, 10);
  const taxStart = m >= 2 ? y : y - 1; // SA tax year: 1 March – end Feb
  switch (p) {
    case 'month': return [monthKey() + '-01', monthKey() + '-31'];
    case 'last': { const d = new Date(y, m - 1, 15); const k = iso(d).slice(0, 7); return [k + '-01', k + '-31']; }
    case 'tax': return [`${taxStart}-03-01`, `${taxStart + 1}-02-29`];
    case 'lasttax': return [`${taxStart - 1}-03-01`, `${taxStart}-02-29`];
    case 'year': return [`${y}-01-01`, `${y}-12-31`];
    default: return ['0000-01-01', '9999-12-31'];
  }
}
const ui = { period: 'all', cat: '', q: '' };

export const expenses = {
  title: 'Expenses',
  action: `<button class="btn primary" data-act="scan">${icon('scan')}<span>Scan slip</span></button><button class="btn" data-act="add-expense">${icon('plus')}<span>Add</span></button>`,
  render() {
    const [from, to] = periodRange(ui.period);
    const q = ui.q.toLowerCase();
    const list = state.expenses.filter(e => e.date >= from && e.date <= to && (!ui.cat || e.categoryId === ui.cat) &&
      (!q || [e.vendor, e.description, e.notes, cat(e.categoryId)?.name, String(e.amount)].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => b.date.localeCompare(a.date));
    const total = list.reduce((a, e) => a + Number(e.amount || 0), 0);
    const vatTotal = list.reduce((a, e) => a + C.expenseSplit(state, e).vat, 0);
    const byCat = {};
    list.forEach(e => byCat[e.categoryId] = (byCat[e.categoryId] || 0) + Number(e.amount || 0));
    const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    const groups = {};
    list.forEach(e => (groups[monthKey(e.date)] ||= []).push(e));
    return `
    <div class="filters">
      <label class="search">${icon('search')}<input type="search" placeholder="Search vendor, note, amount" value="${h(ui.q)}" data-f="q"></label>
      <select data-f="period" aria-label="Period">
        ${[['all', 'All time'], ['month', 'This month'], ['last', 'Last month'], ['tax', 'This tax year (Mar–Feb)'], ['lasttax', 'Last tax year'], ['year', 'This calendar year']].map(([v, l]) => `<option value="${v}" ${ui.period === v ? 'selected' : ''}>${l}</option>`).join('')}
      </select>
      <select data-f="cat" aria-label="Category"><option value="">All categories</option>${catOptions(ui.cat)}</select>
    </div>
    <section class="card">
      <div class="row between"><div><span class="muted">${list.length} expense${list.length === 1 ? '' : 's'}</span><div class="big-num">${money(total)}</div><div class="muted small">incl VAT · ${money(total - vatTotal)} excl · VAT ${money(vatTotal)}${state.settings.vatRegistered ? ' (claimable)' : ''}</div></div>
      <a class="btn ghost small" href="#/export">${icon('download')}<span>Export</span></a></div>
      ${cats.length ? `<div class="stack-bar">${cats.map(([id, v]) => `<span style="width:${(v / total * 100).toFixed(2)}%;background:${cat(id)?.color || '#888'}" title="${h(cat(id)?.name)}"></span>`).join('')}</div>
      <ul class="legend">${cats.map(([id, v]) => `<li><span class="cat-dot" style="background:${cat(id)?.color || '#888'}"></span>${h(cat(id)?.name || 'Uncategorised')}<b>${moneyShort(v)}</b></li>`).join('')}</ul>` : ''}
    </section>
    ${list.length ? Object.entries(groups).map(([k, arr]) => `<h4 class="group-title">${fmtMonth(k)}<span>${money(arr.reduce((a, e) => a + Number(e.amount || 0), 0))}</span></h4><ul class="list card flush">${arr.map(expenseRow).join('')}</ul>`).join('')
      : emptyState('No expenses found', state.expenses.length ? 'Try a different filter.' : 'Scan a slip and the app will read the amount, date and category for you.', `<button class="btn primary" data-act="scan">${icon('scan')}<span>Scan first slip</span></button>`)}`;
  },
  mount(root, rerender) {
    bindExpenseRows(document);
    root.querySelectorAll('[data-f]').forEach(el => {
      const ev = el.tagName === 'INPUT' ? 'input' : 'change';
      el.addEventListener(ev, () => {
        ui[el.dataset.f] = el.value;
        if (ev === 'input') { clearTimeout(el._t); el._t = setTimeout(() => { rerender(); const i = document.querySelector('[data-f="q"]'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); }
        else rerender();
      });
    });
  }
};


// ---------- expense form (add / edit / scan) ----------
export function expenseForm(existing, { scan } = {}) {
  const isNew = !existing;
  const e = existing ? { ...existing, fileIds: [...(existing.fileIds || [])] } : { id: uid(), date: todayISO(), amount: '', categoryId: '', vendor: '', description: '', vat: '', notes: '', fileIds: [] };
  const added = [];
  let saved = false;
  const { root, close, wrap } = openModal(isNew ? 'New expense' : 'Edit expense', `
    <div class="scan-box">
      <div class="scan-actions">
        <label class="btn primary">${icon('camera')}<span>Photograph slip</span><input type="file" accept="image/*" capture="environment" hidden data-scan></label>
        <label class="btn">${icon('upload')}<span>Upload slip / PDF</span><input type="file" accept="image/*,application/pdf" multiple hidden data-upload></label>
      </div>
      <div class="ocr-status" hidden></div>
      <div class="attach" data-attach></div>
    </div>
    <form class="form" autocomplete="off">
      <div class="two">
        <label>Amount (${h(state.settings.currency)})<input name="amount" type="number" step="0.01" min="0" inputmode="decimal" required value="${h(e.amount)}"></label>
        <label>VAT${vatSel('vatMode', e.vatMode === 'none' ? 'none' : 'incl')}</label>
      </div>
      <div class="two">
        <label>Date<input name="date" type="date" required value="${h(e.date)}"></label>
      </div>
      <label>Category<select name="categoryId" required><option value="">Choose…</option>${catOptions(e.categoryId)}</select></label>
      <label data-mntwrap hidden>Is this for an item in the maintenance plan?<select name="mntId"><option value="">No / not in the plan</option>${(() => { const occ = C.schedule(state), lk = taskForExpense(e.id); return state.maintenance.filter(m => !m.done || m === lk).map(m => ({ m, nx: occ.find(o => o.taskId === m.id) })).sort((a, b) => (a.nx?.due || '9999').localeCompare(b.nx?.due || '9999')).map(({ m, nx }) => `<option value="${m.id}" ${m === lk ? 'selected' : ''}>${h(m.item.split(':')[0])}${nx ? ' · next ' + fmtMonth(nx.due) : ''}</option>`).join(''); })()}</select><span class="muted small">Choosing one records it as done on the expense date. Its next due date and hours left then update automatically.</span></label>
      <label>Vendor / supplier<input name="vendor" value="${h(e.vendor)}" placeholder="e.g. Sasol Aviation, AMO name"></label>
      <label>Description<input name="description" value="${h(e.description)}" placeholder="e.g. 80 L Avgas"></label>
      <div class="two">
        <label>VAT amount<input name="vat" type="number" step="0.01" min="0" inputmode="decimal" value="${h(e.vat)}" placeholder="worked out"></label>
        <label class="fund-note"><span>Fund</span><output data-fund>—</output></label>
      </div>
      <label>Notes<textarea name="notes" rows="2">${h(e.notes)}</textarea></label>
      <details class="ocr-text" hidden><summary>Text read from slip</summary><pre></pre></details>
      <div class="form-actions">
        ${isNew ? '' : `<button type="button" class="btn danger ghost" data-del>${icon('trash')}<span>Delete</span></button>`}
        <span class="grow"></span>
        <button type="button" class="btn ghost" data-close>Cancel</button>
        <button type="submit" class="btn primary">${isNew ? 'Save expense' : 'Save changes'}</button>
      </div>
    </form>`);

  const form = root.querySelector('form');
  const fundOut = root.querySelector('[data-fund]');
  const status = root.querySelector('.ocr-status');
  const updFund = () => { const c = cat(form.categoryId.value); fundOut.textContent = c ? (c.fund === 'flying' ? 'Flying fund' : 'Ownership fund') : '—'; };
  const mntWrap = root.querySelector('[data-mntwrap]');
  const linked = taskForExpense(e.id);
  const updMnt = () => {
    const c = cat(form.categoryId.value);
    mntWrap.hidden = !(linked || (c && /maint|avionic|equip/i.test(c.name)));
    if (!mntWrap.hidden && !form.mntId.value && !linked && !form.mntId.dataset.touched) {
      const g = guessItem([form.description.value, form.vendor.value, form.notes.value, root.querySelector('.ocr-text pre')?.textContent].join(' '));
      if (g) { form.mntId.value = g; form.mntId.classList.add('autofilled'); }
    }
  };
  form.mntId.onchange = () => { form.mntId.dataset.touched = '1'; };
  form.categoryId.onchange = () => { updFund(); updMnt(); }; updFund(); updMnt();
  bindVatHint(root, '[name="amount"]', '[name="vatMode"]');
  const vatTouched = () => form.vat.dataset.touched = '1';
  form.vat.addEventListener('input', vatTouched);
  const autoVat = () => { if (form.vat.dataset.touched) return; const v = C.vatSplit(state, form.amount.value, form.vatMode.value); form.vat.placeholder = form.amount.value === '' ? 'worked out' : v.vat.toFixed(2); if (form.vatMode.value === 'none') form.vat.value = ''; };
  form.amount.addEventListener('input', autoVat); form.vatMode.addEventListener('change', autoVat); autoVat();
  form.description.addEventListener('change', updMnt);

  const renderAttach = async () => {
    const box = root.querySelector('[data-attach]');
    if (!e.fileIds.length) { box.innerHTML = ''; return; }
    const thumbs = await Promise.all(e.fileIds.map(async id => `<div class="thumb"><button type="button" class="thumb-btn" data-view="${id}">${await thumbHTML(id)}</button><button type="button" class="thumb-x" data-rm="${id}" aria-label="Remove">${icon('x')}</button></div>`));
    box.innerHTML = thumbs.join('');
    box.querySelectorAll('[data-view]').forEach(b => b.onclick = () => viewFile(b.dataset.view));
    box.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => {
      if (!(await confirmBox('Remove this slip from the expense? The file will be deleted.', 'Remove'))) return;
      e.fileIds = e.fileIds.filter(x => x !== b.dataset.rm);
      if (added.includes(b.dataset.rm)) await fileDel(b.dataset.rm); else e._removed = [...(e._removed || []), b.dataset.rm];
      renderAttach();
    });
  };
  renderAttach();

  const handleFiles = async (files, doOcr) => {
    for (const f of files) {
      const rec = await storeFile(f, 'slip', { type: 'expense', id: e.id });
      added.push(rec.id); e.fileIds.push(rec.id);
      await renderAttach();
      if (doOcr && rec.type.startsWith('image/')) await runOcr(rec.blob);
      else if (doOcr) { status.hidden = false; status.className = 'ocr-status'; status.textContent = 'PDF attached. Reading is only available for photos, so please enter the details below.'; }
    }
  };
  const runOcr = async blob => {
    status.hidden = false; status.className = 'ocr-status busy';
    status.innerHTML = `<span class="spinner"></span><span data-msg>Reading slip… first time can take ~20 s</span>`;
    const msg = status.querySelector('[data-msg]');
    try {
      const text = await readSlip(blob, m => { if (m.status === 'recognizing text') msg.textContent = `Reading slip… ${Math.round(m.progress * 100)}%`; });
      const r = parseSlip(text, state.categories);
      const filled = [];
      if (r.amount && !form.amount.value) { form.amount.value = r.amount.toFixed(2); filled.push('amount'); }
      if (r.date && (isNew || !form.date.value)) { form.date.value = r.date; filled.push('date'); }
      if (r.vendor && !form.vendor.value) { form.vendor.value = r.vendor; filled.push('vendor'); }
      if (r.categoryId && !form.categoryId.value) { form.categoryId.value = r.categoryId; filled.push('category'); updFund(); }
      if (r.vat && !form.vat.value && r.amount && r.vat < r.amount) { form.vat.value = r.vat.toFixed(2); form.vat.dataset.touched = '1'; filled.push('VAT'); }
      const det = root.querySelector('.ocr-text'); det.hidden = false; det.querySelector('pre').textContent = text; updMnt();
      status.className = 'ocr-status ' + (filled.length ? 'ok' : 'warn');
      status.innerHTML = filled.length ? `${icon('check')}<span>Filled in ${filled.join(', ')}. Please check before saving.</span>` : `${icon('alert')}<span>Couldn't read the slip clearly. Please enter the details.</span>`;
      form.querySelectorAll('input,select').forEach(i => { if (filled.some(f => i.name === ({ amount: 'amount', date: 'date', vendor: 'vendor', category: 'categoryId', VAT: 'vat' })[f])) i.classList.add('autofilled'); });
    } catch (err) {
      console.error(err);
      status.className = 'ocr-status warn';
      status.innerHTML = `${icon('alert')}<span>Slip saved, but it could not be read automatically (${h(err.message || 'OCR error')}). Please enter the details.</span>`;
    }
  };
  root.querySelector('[data-scan]').onchange = ev => handleFiles([...ev.target.files], true);
  root.querySelector('[data-upload]').onchange = ev => handleFiles([...ev.target.files], true);
  if (scan) root.querySelector('[data-scan]').click();

  form.onsubmit = async ev => {
    ev.preventDefault();
    const { mntId, ...d } = formData(form);
    if (!d.amount || d.amount <= 0) return toast('Enter an amount', 'bad');
    if (!d.categoryId) return toast('Choose a category', 'bad');
    // store the amount paid (incl VAT) and the VAT in it, whichever way it was entered
    const v = C.vatSplit(state, d.amount, d.vatMode);
    const vat = d.vatMode === 'none' ? 0 : (d.vat === '' ? Math.round(v.vat * 100) / 100 : Number(d.vat));
    const amount = d.vatMode === 'excl' ? Math.round((Number(d.amount) + vat) * 100) / 100 : Number(d.amount);
    const rec = { ...e, ...d, amount, vat, vatMode: d.vatMode === 'none' ? 'none' : 'incl', updatedAt: new Date().toISOString() };
    for (const id of rec._removed || []) await fileDel(id);
    delete rec._removed;
    if (isNew) { rec.createdAt = new Date().toISOString(); state.expenses.push(rec); }
    else state.expenses[state.expenses.findIndex(x => x.id === e.id)] = rec;
    let msgs = [];
    if (linked && (linked.id !== mntId || !isNew)) uncompleteByExpense(rec.id);
    const item = mntId && state.maintenance.find(m => m.id === mntId);
    if (item) msgs = [`${item.item.split(':')[0]} done`, ...completeItem(item, rec.date, { cost: rec.amount, expenseId: rec.id })];
    saved = true;
    await save();
    close();
    toast((isNew ? 'Expense saved' : 'Expense updated') + (msgs.length ? ' · ' + msgs.join(' · ') : ''), 'good');
  };
  root.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (!(await confirmBox(`Delete this ${money(e.amount)} expense and its slips?`))) return;
    for (const id of existing.fileIds || []) await fileDel(id);
    for (const id of added) await fileDel(id);
    state.expenses = state.expenses.filter(x => x.id !== e.id);
    if (linked) uncompleteByExpense(e.id);
    saved = true; await save(); close(); toast(linked ? `Expense deleted · ${linked.item.split(':')[0]} back to its previous dates` : 'Expense deleted');
  });
  wrap.addEventListener('closed', async () => { if (!saved) for (const id of added) await fileDel(id); });
}

// ======================================================= ACCOUNT & CONTRIBUTIONS
export const account = {
  title: 'Account & contributions',
  action: `<button class="btn primary" data-act="record-month">${icon('users')}<span>Record this month</span></button><button class="btn" data-act="deposit">${icon('plus')}<span>Deposit</span></button><a class="btn" href="#/export">${icon('download')}<span>Export</span></a>`,
  render() {
    const s = state, b = C.balances(s), st = C.contributionStatus(s), per = C.partnerMonthly(s);
    const deps = s.deposits.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40);
    const typeLabel = { monthly: 'Monthly contribution', 'flying-extra': 'Extra flying', other: 'Other deposit' };
    return `
    <div class="grid">
      <section class="card">
        <h3>Balance</h3>
        <div class="big-num ${b.total < 0 ? 'neg' : ''}">${money(b.total)}</div>
        <dl class="kv">
          <dt>Ownership fund</dt><dd>${money(b.ownership)}</dd>
          ${(s.goals || []).length ? (() => { const held = C.setAside(s); return `<dt class="sub">of which set aside for <a class="link" href="#/goals">savings goals</a></dt><dd class="sub">${money(held)}</dd><dt class="sub">of which free to spend</dt><dd class="sub ${b.ownership - held < 0 ? 'neg' : ''}">${money(b.ownership - held)}</dd>`; })() : ''}
          <dt>Flying fund</dt><dd>${money(b.flying)}</dd>
          <dt>Opening balance</dt><dd>${money(s.settings.openingBalance)}</dd>
          <dt>Total received</dt><dd class="pos">${money(b.totalIn - (Number(s.settings.openingBalance) || 0))}</dd>
          <dt>Total spent</dt><dd>${money(b.totalOut - b.loanOut)}</dd>
          ${s.settings.loanFromAccount ? `<dt>Loan repayments</dt><dd>${money(b.loanOut)}</dd>` : ''}
        </dl>
        <p class="muted small">The ownership fund (${moneyShort(s.settings.ownershipPerPartner)} per partner) pays fixed costs and the loan. The flying fund (${moneyShort(s.settings.flyingPerPartner)} per partner) pays for flying, covering each partner's first ${s.settings.coveredHoursPerMonth} hour(s) a month. You can change these amounts in Settings.</p>
      </section>
      <section class="card">
        <h3>Partners · ${moneyShort(per)} / month each</h3>
        <ul class="list compact">${st.map(x => `<li class="row">
          <span class="dot ${x.thisMonthPaid ? 'ok' : 'soon'}"></span>
          <span class="grow"><b>${h(x.partner.name)}</b><span class="muted small">Paid ${moneyShort(x.paid)} of ${moneyShort(x.expected)} since ${fmtMonth(s.settings.startMonth)}</span></span>
          ${x.owing > 0.5 ? `<span class="chip soon">Owes ${moneyShort(x.owing)}</span>` : x.owing < -0.5 ? `<span class="chip ok">Ahead ${moneyShort(-x.owing)}</span>` : `<span class="chip ok">Up to date</span>`}
          ${x.thisMonthPaid ? '' : `<button class="btn small" data-pay="${x.partner.id}">Paid</button>`}
        </li>`).join('')}</ul>
      </section>
    </div>
    <h4 class="group-title">Deposits</h4>
    ${deps.length ? `<ul class="list card flush">${deps.map(d => `<li><button class="row" data-dep="${d.id}"><span class="grow"><b>${h(partner(d.partnerId)?.name || d.note || 'Deposit')}</b><span class="muted small">${fmtDate(d.date)} · ${typeLabel[d.type] || 'Deposit'}${d.month ? ' · for ' + fmtMonth(d.month) : ''}</span></span><span class="amt pos">+${money((Number(d.ownership) || 0) + (Number(d.flying) || 0))}</span></button></li>`).join('')}</ul>`
      : emptyState('No deposits yet', 'Record partner contributions each month to keep the balance accurate.')}`;
  },
  mount(root) {
    document.querySelector('[data-act="record-month"]')?.addEventListener('click', async () => {
      const key = monthKey();
      const todo = state.partners.filter(p => !state.deposits.some(d => d.partnerId === p.id && d.month === key && d.type === 'monthly'));
      if (!todo.length) return toast('All partners already recorded for ' + fmtMonth(key));
      if (!(await confirmBox(`Record ${money(C.partnerMonthly(state))} each from ${todo.map(p => p.name).join(', ')} for ${fmtMonth(key)}?`, 'Record', false))) return;
      todo.forEach(p => state.deposits.push(monthlyDeposit(p.id, key)));
      await save(); toast('Contributions recorded', 'good');
    });
    document.querySelector('[data-act="deposit"]')?.addEventListener('click', () => depositForm());
    root.querySelectorAll('[data-pay]').forEach(b => b.onclick = async () => { state.deposits.push(monthlyDeposit(b.dataset.pay, monthKey())); await save(); toast('Recorded', 'good'); });
    root.querySelectorAll('[data-dep]').forEach(b => b.onclick = () => depositForm(state.deposits.find(d => d.id === b.dataset.dep)));
  }
};
const monthlyDeposit = (partnerId, month) => ({ id: uid(), date: todayISO(), month, partnerId, type: 'monthly', ownership: Number(state.settings.ownershipPerPartner) || 0, flying: Number(state.settings.flyingPerPartner) || 0, note: '' });

function depositForm(existing, preset = {}) {
  const isNew = !existing;
  const d = existing || { id: uid(), date: todayISO(), month: monthKey(), partnerId: state.partners[0]?.id, type: 'monthly', ownership: state.settings.ownershipPerPartner, flying: state.settings.flyingPerPartner, note: '', ...preset };
  const { root, close } = openModal(isNew ? 'Record deposit' : 'Edit deposit', `
    <form class="form">
      <label>Type<select name="type">${[['monthly', 'Monthly contribution'], ['flying-extra', 'Extra flying (hours over the covered hour)'], ['other', 'Other deposit / refund']].map(([v, l]) => `<option value="${v}" ${d.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>From<select name="partnerId">${partnerOptions(d.partnerId, `<option value="">Not a partner</option>`)}</select></label>
      <div class="two"><label>Date received<input type="date" name="date" value="${h(d.date)}" required></label><label>For month<input type="month" name="month" value="${h(d.month)}"></label></div>
      <div class="two"><label>To ownership fund<input type="number" step="0.01" inputmode="decimal" name="ownership" value="${h(d.ownership)}"></label><label>To flying fund<input type="number" step="0.01" inputmode="decimal" name="flying" value="${h(d.flying)}"></label></div>
      <label>Note<input name="note" value="${h(d.note)}"></label>
      <div class="form-actions">${isNew ? '' : `<button type="button" class="btn danger ghost" data-del>${icon('trash')}<span>Delete</span></button>`}<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save</button></div>
    </form>`);
  const form = root.querySelector('form');
  form.type.onchange = () => {
    if (form.type.value === 'monthly') { form.ownership.value = state.settings.ownershipPerPartner; form.flying.value = state.settings.flyingPerPartner; }
    if (form.type.value === 'flying-extra') { form.ownership.value = 0; }
  };
  form.onsubmit = async ev => {
    ev.preventDefault();
    const v = formData(form);
    const rec = { ...d, ...v, ownership: Number(v.ownership) || 0, flying: Number(v.flying) || 0 };
    if (isNew) state.deposits.push(rec); else state.deposits[state.deposits.findIndex(x => x.id === d.id)] = rec;
    await save(); close(); toast('Deposit saved', 'good');
  };
  root.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (!(await confirmBox('Delete this deposit?'))) return;
    state.deposits = state.deposits.filter(x => x.id !== d.id); await save(); close();
  });
}

// ======================================================= FLIGHTS
const fl = { period: 'month', from: '', to: '', who: '' };
const PERIODS = [['month', 'This month'], ['last', 'Last month'], ['3m', 'Last 3 months'], ['year', 'This year'], ['tax', 'Tax year'], ['12m', 'Last 12 months'], ['custom', 'Custom']];
const me = () => { const id = pref('me'); return state.partners.some(p => p.id === id) ? id : ''; };

export const flights = {
  title: 'Flying hours',
  action: `<a class="btn" href="#/statements">${icon('receipt')}<span>Statements</span></a><a class="btn" href="#/bookings">${icon('clock')}<span>Bookings</span></a><button class="btn primary" data-act="add-flight">${icon('plus')}<span>Log flight</span></button>`,
  render() {
    const s = state, my = me();
    const who = fl.who && s.partners.some(p => p.id === fl.who) ? fl.who : (my || s.partners[0]?.id);
    const [from, to] = C.periodRange(fl.period, fl.from, fl.to);
    const pf = C.periodFlying(s, who, from, to);
    const all = s.partners.map(p => ({ p, ...C.periodFlying(s, p.id, from, to) }));
    const comps = C.componentStatus(s);
    const list = s.flights.filter(f => monthKey(f.date) >= from && monthKey(f.date) <= to && (fl.who === 'all' ? true : f.partnerId === who)).sort((a, b) => b.date.localeCompare(a.date));
    const label = from === to ? fmtMonth(from) : `${fmtMonth(from)} – ${fmtMonth(to)}`;
    const pName = id => h(partner(id)?.name || '—');
    return `
    ${my ? '' : `<section class="card notice-card"><h3>Who uses this phone?</h3><p class="muted small">Pick your name once. Flights you log on this phone go under your name and this page opens on your hours.</p><div class="btn-row">${s.partners.map(p => `<button class="btn" data-me="${p.id}">${h(p.name)}</button>`).join('')}</div></section>`}
    <div class="filters fly-filters">
      <label class="inline">Pilot <select data-who>${s.partners.map(p => `<option value="${p.id}" ${p.id === who && fl.who !== 'all' ? 'selected' : ''}>${h(p.name)}${p.id === my ? ' (me)' : ''}</option>`).join('')}</select></label>
      <label class="inline">Period <select data-period>${PERIODS.map(([k, l]) => `<option value="${k}" ${fl.period === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${fl.period === 'custom' ? `<label class="inline">From <input type="month" data-from value="${from}"></label><label class="inline">To <input type="month" data-to value="${to}"></label>` : ''}
    </div>
    <div class="grid">
      <section class="card">
        <h3>${pName(who)}${who === my ? ' <span class="chip">me</span>' : ''} <span class="muted small">${label}</span></h3>
        <div class="stat-row">
          <div><span class="muted">Hours flown</span><b>${pf.hours.toFixed(1)} h</b></div>
          <div><span class="muted">Flights</span><b>${pf.count}</b></div>
          <div><span class="muted">Extra hours</span><b>${pf.extra.toFixed(1)} h</b></div>
        </div>
        <dl class="kv big">
          <dt>For extra hours (${(() => { const rs = [...new Set(pf.months.filter(m => m.extra).map(m => C.rateFor(s, m.month)))]; return rs.length > 1 ? 'rates changed in this period' : moneyShort(rs[0] ?? C.rateFor(s)) + '/h'; })()})</dt><dd>${money(pf.owed, { dec: 0 })}</dd>
          <dt>Already paid</dt><dd class="pos">${money(pf.paid, { dec: 0 })}</dd>
          <dt class="total">Still to pay</dt><dd class="total ${pf.due > 0 ? 'neg' : 'pos'}">${money(pf.due, { dec: 0 })}</dd>
        </dl>
        <p class="muted small">The first ${s.settings.coveredHoursPerMonth} h each month is covered by the ${moneyShort(s.settings.flyingPerPartner)} monthly flying contribution. Hours beyond that are charged at <b>${moneyShort(C.rateFor(s))} per hour</b>. <button class="link" data-act="rate">Change the extra-hour rate</button></p>
        ${pf.months.length > 1 || pf.due > 0 ? `<div class="table-wrap"><table class="table"><thead><tr><th>Month</th><th>Hours</th><th>Extra</th><th>To pay</th><th></th></tr></thead><tbody>
          ${pf.months.slice().reverse().map(m => `<tr><td>${fmtMonth(m.month)}</td><td>${m.hours.toFixed(1)}</td><td>${m.extra.toFixed(1)}</td><td>${m.owed ? money(m.owed, { dec: 0 }) : '—'}${m.paid ? ` <span class="chip ok">paid ${moneyShort(m.paid)}</span>` : ''}</td><td>${m.due > 0 ? `<button class="btn small" data-extra="${who}" data-month="${m.month}" data-amt="${m.due}">Mark paid</button>` : ''}</td></tr>`).join('')}
        </tbody></table></div>` : ''}
      </section>
      <section class="card">
        <h3>All pilots <span class="muted small">${label}</span></h3>
        <div class="table-wrap"><table class="table"><thead><tr><th>Pilot</th><th>Hours</th><th>Extra</th><th>Still to pay</th></tr></thead><tbody>
          ${all.map(x => `<tr class="${x.p.id === who ? 'hi-soft' : ''}"><td><button class="link" data-pick="${x.p.id}">${h(x.p.name)}</button></td><td>${x.hours.toFixed(1)}</td><td>${x.extra.toFixed(1)}</td><td class="${x.due > 0 ? 'neg' : ''}">${x.due > 0 ? money(x.due, { dec: 0 }) : '—'}</td></tr>`).join('')}
          <tr class="tot"><td>Aircraft</td><td>${all.reduce((a, x) => a + x.hours, 0).toFixed(1)}</td><td>${all.reduce((a, x) => a + x.extra, 0).toFixed(1)}</td><td>${money(all.reduce((a, x) => a + x.due, 0), { dec: 0 })}</td></tr>
        </tbody></table></div>
      </section>
      ${(() => { const tt = C.totalTime(s), eng = C.engineStatus(s), prop = s.maintenance.find(t => t.id === 'mnt-prop'); return `<section class="card span2 tt-card">
        <header class="card-head"><h3>Aircraft total time</h3><button class="btn small" data-act="tach">${icon('edit')}<span>Update total time</span></button></header>
        ${tt ? `<div class="stat-row">
          <div><span class="muted">Total time (tach)</span><b>${tt.tt.toFixed(1)} h</b></div>
          <div><span class="muted">Engine since overhaul</span><b>${eng.smoh.toFixed(1)} h</b></div>
          ${prop ? `<div><span class="muted">Propeller since overhaul</span><b>${C.hoursSince(s, prop).toFixed(1)} h</b></div>` : ''}
        </div>
        <p class="muted small">Tach read ${tt.reading.tt} h on ${fmtDate(tt.reading.date)}${tt.flown ? `, plus ${tt.flown.toFixed(1)} h logged since` : ''}. Every hour limit below is total time now minus the total time when that item was last done.</p>` : `<p class="muted">No tach reading yet.</p>`}
      </section>`; })()}
      <section class="card span2">
        <header class="card-head"><h3>Hours to maintenance limits</h3><span class="muted small">from the aircraft total time</span></header>
        <ul class="list compact comp-list">${comps.map(c => `<li><button class="row" data-comp="${c.id}"><span class="grow"><b>${h(c.name)}</b><span class="muted small">${c.used.toFixed(1)} of ${c.interval} h · ${h(c.freq)}</span>${progress(c.pct, c.code === 'ok' ? 'good' : (c.code === 'soon' ? 'warn' : 'bad'))}</span><span class="comp-left ${c.code}"><b>${c.left <= 0 ? `${Math.abs(c.left).toFixed(1)} h over` : `${c.left.toFixed(1)} h`}</b><span class="muted small">${c.left <= 0 ? 'due now' : (c.nextDue ? (c.byHours ? 'by hours ≈' : 'by date ') + fmtMonth(c.nextDue) : '')}</span></span></button></li>`).join('')}</ul>
        <p class="muted small">Calendar dates come from the <a class="link" href="#/maintenance">maintenance plan</a>. Recording a task done (or loading its invoice as an expense) restarts its hours from the total time on that day. Each line shows whichever limit comes first: the plan's calendar date, or the hours (estimated at ${s.running.hoursPerYear} h a year). Tap a line to correct it from the logbook.</p>
      </section>
    </div>
    <h4 class="group-title">Flights <span>${label}${fl.who === 'all' ? ' · all pilots' : ' · ' + pName(who)}</span> <button class="link small" data-allflights>${fl.who === 'all' ? 'Only ' + pName(who) : 'Show all pilots'}</button></h4>
    ${list.length ? `<ul class="list card flush">${list.map(flightRow).join('')}</ul>`
      : emptyState('No flights in this period', 'Tap “Log flight” after each flight and enter the tach reading. It goes under your name and updates the aircraft total time.')}`;
  },
  mount(root, rerender, params = {}) {
    if (params.new) { history.replaceState(null, '', '#/flights'); flightForm(); }
    root.querySelectorAll('[data-me]').forEach(b => b.onclick = () => { pref('me', b.dataset.me); fl.who = ''; toast('This phone is set to ' + partner(b.dataset.me).name, 'good'); rerender(); });
    root.querySelector('[data-who]').onchange = e => { fl.who = e.target.value; rerender(); };
    root.querySelector('[data-period]').onchange = e => { fl.period = e.target.value; rerender(); };
    root.querySelector('[data-from]')?.addEventListener('change', e => { fl.from = e.target.value; rerender(); });
    root.querySelector('[data-to]')?.addEventListener('change', e => { fl.to = e.target.value; rerender(); });
    root.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { fl.who = b.dataset.pick; rerender(); });
    root.querySelector('[data-allflights]').onclick = () => { fl.who = fl.who === 'all' ? '' : 'all'; rerender(); };
    document.querySelector('[data-act="add-flight"]')?.addEventListener('click', () => flightForm());
    root.querySelectorAll('[data-flight]').forEach(b => b.onclick = () => flightForm(state.flights.find(f => f.id === b.dataset.flight)));
    root.querySelectorAll('[data-comp]').forEach(b => b.onclick = () => mntForm(state.maintenance.find(t => t.id === b.dataset.comp)));
    root.querySelector('[data-act="tach"]')?.addEventListener('click', () => tachForm());
    root.querySelector('[data-act="rate"]')?.addEventListener('click', () => rateForm());
    root.querySelectorAll('[data-extra]').forEach(b => b.onclick = () => depositForm(null, { type: 'flying-extra', partnerId: b.dataset.extra, month: b.dataset.month, ownership: 0, flying: Math.round(Number(b.dataset.amt) * 100) / 100, note: 'Extra flying hours' }));
  }
};
export function flightForm(existing) {
  const isNew = !existing, my = me();
  const lastMine = state.flights.filter(x => x.partnerId === (my || '')).sort((a, b) => b.date.localeCompare(a.date))[0];
  const f = existing || { id: uid(), date: todayISO(), partnerId: my || state.partners[0]?.id, hours: '', route: lastMine?.route || '', notes: '' };
  const routes = [...new Set(state.flights.map(x => x.route).filter(Boolean))].slice(-12);
  const tt = C.totalTime(state)?.tt;
  const { root, close } = openModal(isNew ? 'Log flight' : 'Edit flight', `
    <form class="form quick-flight">
      <div class="field-label">Pilot</div>
      <div class="chip-pick" role="radiogroup">${state.partners.map(p => `<label><input type="radio" name="partnerId" value="${p.id}" ${p.id === f.partnerId ? 'checked' : ''}><span>${h(p.name)}${p.id === my ? ' (me)' : ''}</span></label>`).join('')}</div>
      ${isNew && !my ? `<label class="check"><input type="checkbox" name="setme" checked> This is my phone (remember me as the pilot)</label>` : ''}
      <label class="big-field">Tach after the flight<input type="number" name="tachEnd" step="0.1" inputmode="decimal" value="${h(f.tachEnd ?? '')}" placeholder="${tt != null ? (tt + 1).toFixed(1) : 'e.g. 1601.5'}" ${isNew ? 'autofocus' : ''}></label>
      <div class="flight-sum" data-tachnote></div>
      <div class="two"><label>Hours flown<input type="number" name="hours" step="0.1" min="0.1" inputmode="decimal" value="${h(f.hours)}" required></label><label>Date<input type="date" name="date" value="${h(f.date)}" required></label></div>
      <details ${f.route && !isNew || f.notes ? 'open' : ''}><summary class="link">Route and notes</summary>
        <label>Route<input name="route" value="${h(f.route)}" placeholder="e.g. FAGC – local" list="route-list"><datalist id="route-list">${routes.map(r => `<option value="${h(r)}">`).join('')}</datalist></label>
        <label>Notes<input name="notes" value="${h(f.notes)}"></label>
      </details>
      ${isNew ? `<label class="check report-check"><input type="checkbox" name="report"> Something to report: a defect, over-g, hard landing or overspeed</label>` : ''}
      <div class="form-actions">${isNew ? '' : `<button type="button" class="btn danger ghost" data-del>${icon('trash')}<span>Delete</span></button>`}<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save flight</button></div>
    </form>`);
  const form = root.querySelector('form');
  // Total time before this flight (this flight and its own reading left out)
  const ttBefore = date => C.totalTime({ ...state, flights: state.flights.filter(x => x.id !== f.id), tach: state.tach.filter(r => r.flightId !== f.id) }, date);
  const tachUpd = ev => {
    const b = ttBefore(form.date.value || todayISO()), note = root.querySelector('[data-tachnote]');
    if (form.tachEnd.value !== '' && b) {
      const hrs = Math.round((Number(form.tachEnd.value) - b.tt) * 10) / 10;
      if (ev?.target !== form.hours && hrs > 0) form.hours.value = hrs;
      note.innerHTML = hrs > 0 ? `${icon('check')}<span><b>${hrs.toFixed(1)} h</b> flown · tach was ${b.tt.toFixed(1)} before</span>` : `${icon('alert')}<span>Tach was already ${b.tt.toFixed(1)} h before this flight. Check the reading.</span>`;
      note.className = 'flight-sum ' + (hrs > 0 ? 'ok' : 'bad');
    } else { note.className = 'flight-sum'; note.textContent = b ? `Tach before this flight: ${b.tt.toFixed(1)} h. Type the reading after the flight and the hours fill in.` : ''; }
  };
  form.addEventListener('input', tachUpd); tachUpd();
  form.onsubmit = async ev => {
    ev.preventDefault();
    const { setme, report, ...d } = formData(form);
    if (setme) pref('me', d.partnerId);
    d.hours = Number(d.hours); d.tachEnd = d.tachEnd === '' ? '' : Number(d.tachEnd);
    const rec = { ...f, ...d, loggedBy: f.loggedBy || me() || d.partnerId };
    if (!isNew && !state.flights.some(x => x.id === f.id)) { close(); return toast('This flight was deleted on another phone', 'warn'); }
    if (isNew) state.flights.push(rec); else state.flights[state.flights.findIndex(x => x.id === f.id)] = rec;
    state.tach = state.tach.filter(r => r.flightId !== f.id);
    if (rec.tachEnd !== '') state.tach.push({ id: 'tach-' + f.id, flightId: f.id, date: rec.date, tt: rec.tachEnd, note: 'After flight · ' + (partner(rec.partnerId)?.name || '') });
    await save(); close();
    const pfm = C.periodFlying(state, rec.partnerId, monthKey(rec.date), monthKey(rec.date));
    const soon = C.componentStatus(state).filter(c => c.code !== 'ok').map(c => `${c.name} ${c.left <= 0 ? 'overdue' : c.left.toFixed(1) + ' h left'}`);
    if (report) snagForm(null, { flightId: rec.id, date: rec.date, reportedBy: rec.partnerId });
    toast(`Flight saved · ${pfm.hours.toFixed(1)} h this month${pfm.due ? ` · ${moneyShort(pfm.due)} to pay` : ''}${soon.length ? ' · ' + soon.join(', ') : ''}`, soon.length ? 'warn' : 'good');
  };
  root.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (!(await confirmBox('Delete this flight?'))) return;
    state.flights = state.flights.filter(x => x.id !== f.id); state.tach = state.tach.filter(r => r.flightId !== f.id); await save(); close();
    toast('Flight deleted', 'good');
  });
}
// The real bank balance, typed in from the banking app (no bank link).
export function balanceForm() {
  const st = state.settings, b = C.balances(state);
  const { root, close } = openModal('Money in the account', `
    <form class="form">
      <p class="muted small">Type in the balance your banking app shows. The app then adds contributions and takes off expenses dated after that day, so the home page stays current until the next check.</p>
      <div class="two"><label>Bank balance (R)<input type="number" step="0.01" inputmode="decimal" name="amount" required autofocus value="${h(st.balanceAsAt?.date === todayISO() ? st.balanceAsAt.amount : '')}"></label>
      <label>As at<input type="date" name="date" value="${todayISO()}" required></label></div>
      <div class="muted small" data-diff></div>
      <div class="form-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save balance</button></div>
    </form>
    ${st.balanceAsAt?.date ? `<p class="muted small">Last check: ${money(st.balanceAsAt.amount)} on ${fmtDate(st.balanceAsAt.date)}. The app has ${money(b.total)} now.</p>` : ''}`);
  const form = root.querySelector('form');
  form.addEventListener('input', () => {
    const el = root.querySelector('[data-diff]'); if (form.amount.value === '') { el.textContent = ''; return; }
    const d = Number(form.amount.value) - b.total;
    el.innerHTML = !st.balanceAsAt?.date ? 'This becomes the starting balance.' : Math.abs(d) < 0.01 ? 'Matches the app.' : `${money(Math.abs(d))} ${d > 0 ? 'more' : 'less'} than the app has. ${d > 0 ? 'A contribution may not be recorded yet.' : 'An expense or slip may not be loaded yet.'} The difference goes into the ownership fund.`;
  });
  form.onsubmit = async ev => {
    ev.preventDefault();
    const d = formData(form);
    st.balanceAsAt = { date: d.date, amount: Number(d.amount) };
    await save(); close(); toast(`Balance set to ${money(Number(d.amount))}`, 'good');
  };
}

// Extra-hour rate (hours flown beyond the covered hour each month). A change applies from a chosen month.
export function rateForm(suggest) {
  const st = state.settings, hist = [...(st.rateHistory || [])].sort((a, b) => b.from.localeCompare(a.from));
  const rc = C.runningCost(state);
  const { root, close } = openModal('Extra-hour rate', `
    <form class="form">
      <p class="muted small">Charged for every hour a partner flies beyond the ${h(st.coveredHoursPerMonth)} h covered each month by the ${moneyShort(st.flyingPerPartner)} flying contribution.</p>
      <div class="two"><label>Rate per extra hour (R)<input type="number" step="1" min="0" inputmode="decimal" name="rate" value="${h(suggest ?? C.rateFor(state))}" required></label>
      <label>Applies from<input type="month" name="from" value="${monthKey()}" required></label></div>
      <p class="muted small">Months before this keep the rate they had, so what partners already owe doesn't change. For comparison: running cost is ${moneyShort(rc.direct)}/h and the full cost ${moneyShort(rc.allIn)}/h (<a class="link" href="#/running">cost per flying hour</a>).</p>
      <div class="form-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save rate</button></div>
    </form>
    ${hist.length ? `<h4 class="group-title">Rate history</h4><ul class="list compact">${hist.map(r => `<li class="row"><span class="grow">From ${fmtMonth(r.from)}</span><b>${moneyShort(r.rate)}/h</b></li>`).join('')}</ul>` : ''}`);
  root.querySelector('form').onsubmit = async ev => {
    ev.preventDefault();
    const d = formData(ev.target), rate = Number(d.rate);
    let h0 = st.rateHistory || [];
    if (!h0.length) h0 = [{ from: '2000-01', rate: Number(st.hourlyRate) || 0 }];   // what applied until now
    h0 = h0.filter(r => r.from !== d.from).concat({ from: d.from, rate });
    st.rateHistory = h0; st.hourlyRate = C.rateFor(state);
    await save(); close(); toast(`Extra hours: ${moneyShort(rate)}/h from ${fmtMonth(d.from)}`, 'good');
  };
}

// Tach readings: the aircraft total time is the one figure everything else is worked out from.
function tachForm() {
  const now = C.totalTime(state), list = [...state.tach].sort((a, b) => b.date.localeCompare(a.date) || b.tt - a.tt);
  const { root, close } = openModal('Update total time', `
    <form class="form">
      <p class="muted small">Read the hour counter on the tachometer. ${now ? `The app has <b>${now.tt.toFixed(1)} h</b> now.` : ''}</p>
      <div class="two"><label>Tach reading (h)<input type="number" step="0.1" inputmode="decimal" name="tt" required autofocus></label><label>Date<input type="date" name="date" value="${todayISO()}" required></label></div>
      <div class="muted small" data-diff></div>
      <label>Note<input name="note" placeholder="optional"></label>
      <div class="form-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save reading</button></div>
    </form>
    <h4 class="group-title">Readings <span>tap ✕ to remove</span></h4>
    <ul class="list compact">${list.map(r => `<li class="row"><span class="grow"><b>${Number(r.tt).toFixed(1)} h</b><span class="muted small">${fmtDate(r.date)}${r.note ? ' · ' + h(r.note) : ''}</span></span>${r.flightId ? '' : `<button class="btn ghost small" data-rm="${r.id}" aria-label="Remove">✕</button>`}</li>`).join('')}</ul>`);
  const form = root.querySelector('form');
  form.addEventListener('input', () => {
    const at = C.totalTime(state, form.date.value || todayISO()), v = Number(form.tt.value), el = root.querySelector('[data-diff]');
    if (!form.tt.value || !at) { el.textContent = ''; return; }
    const d = Math.round((v - at.tt) * 10) / 10;
    el.innerHTML = d > 0 ? `${d.toFixed(1)} h more than the app had: flights not logged yet. Ask the pilots to log them so the hours go under the right name.` : (d < 0 ? `${Math.abs(d).toFixed(1)} h less than the app had. Check the reading, or check the flights logged after ${fmtDate(at.reading.date)}.` : 'Matches the app.');
  });
  form.onsubmit = async ev => {
    ev.preventDefault();
    const d = formData(form);
    state.tach.push({ id: uid(), date: d.date, tt: Number(d.tt), note: d.note || 'Tach reading' });
    await save(); close();
    const soon = C.componentStatus(state).filter(c => c.code !== 'ok').map(c => `${c.name} ${c.left <= 0 ? 'overdue' : c.left.toFixed(1) + ' h left'}`);
    toast(`Total time ${Number(d.tt).toFixed(1)} h saved${soon.length ? ' · ' + soon.join(', ') : ''}`, soon.length ? 'warn' : 'good');
  };
  root.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => {
    if (!(await confirmBox('Remove this tach reading?'))) return;
    state.tach = state.tach.filter(r => r.id !== b.dataset.rm); await save(); close(); tachForm();
  });
}

// ======================================================= BUDGET
// Plan vs actual, the 5-year ownership fund forecast and the engine reserve (Budget page).
function planSection(s) {
  const pa = C.planVsActual(s), fp = C.fundProjection(s), er = C.engineReserve(s);
  const basis = vatBasis(), cur = pa.years[pa.years.length - 1];
  const yl = r => r.cur ? `${r.year} to date` : String(r.year);
  const rows = pa.years.map(r => ({ label: r.cur ? `${r.year}*` : String(r.year), plan: r.planTotal, actual: r.actual, tip: `<b>${yl(r)}${r.span < 11.9 && !r.cur ? ` (${Math.round(r.span)} months recorded)` : ''}</b><dl><dt>Plan</dt><dd>${moneyShort(r.planTotal)}</dd><dt>Spent</dt><dd>${moneyShort(r.actual)}</dd><dt>${r.actual > r.planTotal ? 'Over' : 'Under'}</dt><dd>${moneyShort(Math.abs(r.actual - r.planTotal))}</dd><dt>Hours flown</dt><dd>${r.hours.toFixed(1)} h</dd></dl>` }));
  const diff = cur.actual - cur.planTotal;
  const dl = (p, a) => `<span class="small ${a - p > 0.5 ? 'neg' : 'pos'}">${a - p > 0.5 ? `${moneyShort(a - p)} over` : `${moneyShort(p - a)} under`}</span>`;
  const line = (label, p, a) => `<tr><td>${label}</td><td>${moneyShort(p)}</td><td>${moneyShort(a)}<br>${dl(p, a)}</td></tr>`;
  const pts = fp.points.map(p => ({ ...p, tip: `<b>${fmtMonth(p.key)}</b><dl><dt>Free to spend</dt><dd>${moneyShort(p.bal)}</dd>${p.held ? `<dt>Set aside for goals</dt><dd>${moneyShort(p.held)}</dd>` : ''}${p.maint ? `<dt>Maintenance due</dt><dd>${moneyShort(p.maint)}</dd>` : ''}</dl>` }));
  const nextBig = fp.points.filter(p => p.maint > 0).sort((a, b) => b.maint - a.maint)[0];
  return `
    <section class="card">
      <header class="card-head"><h3>Plan vs actual <span class="muted small">by year · ${basis}</span></h3></header>
      ${pa.hasData ? `<div class="stat-row">
        <div><span class="muted">${cur.year} plan to date</span><b>${moneyShort(cur.planTotal)}</b></div>
        <div><span class="muted">Spent to date</span><b>${moneyShort(cur.actual)}</b></div>
        <div><span class="muted">${diff > 0 ? 'Over plan' : 'Under plan'}</span><b class="${diff > 0 ? 'neg' : 'pos'}">${moneyShort(Math.abs(diff))}</b><span class="muted small">${cur.planTotal ? Math.round(Math.abs(diff) / cur.planTotal * 100) + '%' : ''}</span></div>
      </div>
      ${yearChart(rows)}
      <div class="table-wrap"><table class="table pva"><thead><tr><th>${cur.year} to date</th><th>Plan</th><th>Spent</th></tr></thead><tbody>
        ${line('Fixed costs', cur.plan.fixed, cur.act.fixed)}
        ${line('Maintenance', cur.plan.maint, cur.act.maint)}
        ${line(`Fuel & oil <span class="muted small">${cur.hours.toFixed(1)} h</span>`, cur.plan.fly, cur.act.fly)}
        <tr class="tot"><td>Total</td><td>${moneyShort(cur.planTotal)}</td><td>${moneyShort(cur.actual)}<br>${dl(cur.planTotal, cur.actual)}</td></tr>
      </tbody></table></div>
      <p class="muted small">* ${cur.year} is compared to date: the plan for the months gone so far. A full year's plan is about ${moneyShort(cur.fullYearPlan)} at ${s.running.hoursPerYear} h. The plan is the fixed budget (${moneyShort(pa.fixedM * 12)} a year), the maintenance plan's yearly average (${moneyShort(pa.maintM * 12)}) and fuel and oil for the hours actually flown (${moneyShort(pa.flyPerHour)}/h). Tap a year for details.</p>
      ${pa.years.length > 1 ? `<details><summary class="link small">All years as a table</summary><div class="table-wrap"><table class="table"><thead><tr><th>Year</th><th>Plan</th><th>Spent</th><th>Hours</th></tr></thead><tbody>${pa.years.slice().reverse().map(r => `<tr><td>${yl(r)}</td><td>${moneyShort(r.planTotal)}</td><td>${moneyShort(r.actual)}</td><td>${r.hours.toFixed(1)}</td></tr>`).join('')}</tbody></table></div></details>` : ''}`
      : `<p class="muted">No expenses or flights recorded yet. This fills in as slips are loaded and flights logged.</p>`}
    </section>
    <section class="card">
      <header class="card-head"><h3>Ownership fund, next 5 years</h3><a class="link" href="#/maintenance">Plan ${icon('chevron')}</a></header>
      ${fp.firstNeg ? `<div class="notice bad">${icon('alert')}<div>The free money runs out in <b>${fmtMonth(fp.firstNeg)}</b> and drops to <b>${money(fp.low.bal, { dec: 0 })}</b> in ${fmtMonth(fp.low.key)}. About <b>${moneyShort(Math.ceil(fp.perPartner / 50) * 50)} more per partner per month</b> from now keeps it above zero, or move some maintenance later.</div></div>`
        : `<div class="notice ok">${icon('check')}<div>Contributions keep up. The lowest point is <b>${moneyShort(fp.low.bal)}</b> in ${fmtMonth(fp.low.key)}${nextBig ? `. The biggest single month is ${h(fmtMonth(nextBig.key))} (${moneyShort(nextBig.maint)} of maintenance)` : ''}.</div></div>`}
      ${projectionChart(pts, fp.low)}
      <p class="muted small">Starts at today's ownership fund less the ${moneyShort(fp.held)} set aside for savings goals (${moneyShort(fp.start)} free). Each month's share for the goals is set aside too, so the line shows money free to spend. Each month adds ${moneyShort(fp.monthlyIn)} in partner contributions and takes off ${moneyShort(fp.monthlyFixed)} fixed costs${fp.loan ? ` and ${moneyShort(fp.loan)} loan repayments` : ''}${fp.goalsMonthly ? `, ${moneyShort(fp.goalsMonthly)} a month for savings goals (this month)` : ''}, plus each item in the maintenance plan in the month it falls due (today's prices). Tap the line for any month.</p>
    </section>
    ${er && er.perHour ? `<section class="card">
      <header class="card-head"><h3>Engine overhaul reserve</h3><a class="link" href="#/running">Cost per hour ${icon('chevron')}</a></header>
      <div class="stat-row">
        <div><span class="muted">Overhaul</span><b>${moneyShort(er.cost)}</b><span class="muted small">at ${er.tbo} h${er.dueDate ? ' · ~' + new Date(er.dueDate).getFullYear() : ''}</span></div>
        <div><span class="muted">Hours left</span><b>${Math.round(er.left).toLocaleString('en-ZA')} h</b><span class="muted small">${er.smoh.toFixed(0)} h since overhaul</span></div>
        <div><span class="muted">Reserve per hour</span><b>${moneyShort(er.perHour)}</b><span class="muted small">${moneyShort(er.cost)} ÷ ${Math.round(er.hours).toLocaleString('en-ZA')} h</span></div>
      </div>
      ${progress(er.cost ? Math.min(100, er.smoh / er.tbo * 100) : 0, 'warn')}
      <p class="muted small">The engine has used ${Math.round(er.smoh / er.tbo * 100)}% of its ${er.tbo} h life. The overhaul cost is spread over the ${Math.round(er.hours).toLocaleString('en-ZA')} hours it has left, so the hourly rate puts ${moneyShort(er.perHour)} aside for every hour flown from now. The flying fund holds ${moneyShort(er.flyingFund)}.</p>
    </section>` : ''}`;
}

export const budget = {
  title: 'Monthly budget',
  action: `<button class="btn primary" data-act="add-budget">${icon('plus')}<span>Add cost</span></button>`,
  render() {
    const s = state, bs = C.budgetSummary(s);
    const y = new Date().getFullYear(), monthsElapsed = new Date().getMonth() + 1;
    const spend = C.categorySpend(s, `${y}-01-01`, `${y}-12-31`);
    const freqLabel = { monthly: '/ month', annual: '/ year', quarterly: '/ quarter' };
    return `
    <section class="card">
      <h3>Ownership costs vs contributions</h3>
      <dl class="kv big">
        <dt>Ownership income (${s.partners.length} × ${moneyShort(s.settings.ownershipPerPartner)})</dt><dd class="pos">${money(bs.ownershipIncome)}</dd>
        <dt>Budgeted fixed costs <span class="muted small">(${vatBasis()})</span></dt><dd>−${money(bs.monthlyBudget)}</dd>
        ${s.settings.loanFromAccount ? `<dt>Loan repayment</dt><dd>−${money(bs.loanMonthly)}</dd>` : ''}
        <dt><a href="#/maintenance">Maintenance schedule saving</a></dt><dd>−${money(bs.maintMonthly)}</dd>
        <dt class="total">Left each month for savings</dt><dd class="total ${bs.surplus < 0 ? 'neg' : 'pos'}">${money(bs.surplus)}</dd>
        <dt>Needed for savings goals</dt><dd>−${money(bs.goalsMonthly)}</dd>
        <dt class="total">After goals</dt><dd class="total ${bs.afterGoals < 0 ? 'neg' : 'pos'}">${money(bs.afterGoals)}</dd>
      </dl>
      ${bs.afterGoals < 0 ? `<div class="notice warn">${icon('alert')}<div>The goals need <b>${money(-bs.afterGoals)}</b> more per month than is available. That works out to about <b>${money(-bs.afterGoals / Math.max(1, s.partners.length))}</b> extra per partner, or you could move some target dates later.</div></div>` : ''}
    </section>
    ${planSection(s)}
    <h4 class="group-title">Budgeted costs <span>tap to edit</span></h4>
    ${s.budget.length ? `<ul class="list card flush">${s.budget.map(b => {
      const c = cat(b.categoryId), actual = spend[b.categoryId] || 0, budgYTD = C.monthlyEquivalent(b, s) * monthsElapsed;
      return `<li><button class="row" data-budget="${b.id}"><span class="cat-dot" style="background:${c?.color || '#888'}"></span><span class="grow"><b>${h(b.name)}</b><span class="muted small">${vatBoth(b.amount, b.vatMode)} ${freqLabel[b.frequency]}${c ? ` · ${y} actual ${moneyShort(actual)} vs ${moneyShort(budgYTD)} budget so far (${vatBasis()})` : ''}</span></span>${c && actual > budgYTD * 1.05 && budgYTD > 0 ? '<span class="chip soon">Over</span>' : ''}<span class="amt">${moneyShort(C.monthlyEquivalent(b, s))}<small class="muted">/mo ${vatBasis()}</small></span></button></li>`;
    }).join('')}</ul>` : emptyState('No budgeted costs', 'Add fixed costs such as insurance, hangarage and the annual inspection.')}`;
  },
  mount(root) {
    bindCharts(root);
    document.querySelector('[data-act="add-budget"]')?.addEventListener('click', () => budgetForm());
    root.querySelectorAll('[data-budget]').forEach(b => b.onclick = () => budgetForm(state.budget.find(x => x.id === b.dataset.budget)));
  }
};
function budgetForm(existing) {
  const isNew = !existing;
  const b = existing || { id: uid(), name: '', amount: '', frequency: 'monthly', categoryId: '' };
  const { root, close } = openModal(isNew ? 'Add budgeted cost' : 'Edit budgeted cost', `
    <form class="form">
      <label>Name<input name="name" value="${h(b.name)}" required></label>
      <div class="two"><label>Amount<input type="number" step="0.01" inputmode="decimal" name="amount" value="${h(b.amount)}" required></label><label>VAT${vatSel('vatMode', b.vatMode)}</label></div>
      <div class="two"><label>Every<select name="frequency">${[['monthly', 'Month'], ['quarterly', 'Quarter'], ['annual', 'Year']].map(([v, l]) => `<option value="${v}" ${b.frequency === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <label>Expense category (to compare actual spend)<select name="categoryId"><option value="">None</option>${catOptions(b.categoryId)}</select></label>
      <div class="form-actions">${isNew ? '' : `<button type="button" class="btn danger ghost" data-del>${icon('trash')}<span>Delete</span></button>`}<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save</button></div>
    </form>`);
  const form = root.querySelector('form');
  bindVatHint(root, '[name="amount"]', '[name="vatMode"]');
  form.onsubmit = async ev => {
    ev.preventDefault();
    const rec = { ...b, ...formData(form) };
    if (isNew) state.budget.push(rec); else state.budget[state.budget.findIndex(x => x.id === b.id)] = rec;
    await save(); close(); toast('Saved', 'good');
  };
  root.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (!(await confirmBox(`Delete “${b.name}”?`))) return;
    state.budget = state.budget.filter(x => x.id !== b.id); await save(); close();
  });
}

// ======================================================= GOALS
export const goals = {
  title: 'Savings & future costs',
  action: `<button class="btn primary" data-act="add-goal">${icon('plus')}<span>Add</span></button>`,
  render() {
    const gs = C.goalCalcs(state), bs = C.budgetSummary(state);
    const section = (kind, title, sub) => {
      const arr = gs.filter(g => g.kind === kind).sort((a, b) => (a.targetDate || '').localeCompare(b.targetDate || ''));
      return `<h4 class="group-title">${title}<span>${sub}</span></h4>${arr.length ? `<div class="goal-grid">${arr.map(goalCard).join('')}</div>` : `<p class="muted">Nothing here yet.</p>`}`;
    };
    return `
    <section class="card">
      <div class="stat-row">
        <div><span class="muted">To save / month</span><b>${moneyShort(bs.goalsMonthly)}</b></div>
        <div><span class="muted">Available / month</span><b class="${bs.surplus < 0 ? 'neg' : 'pos'}">${moneyShort(bs.surplus)}</b></div>
        <div><span class="muted">${bs.afterGoals < 0 ? 'Shortfall' : 'Spare'}</span><b class="${bs.afterGoals < 0 ? 'neg' : 'pos'}">${moneyShort(Math.abs(bs.afterGoals))}</b></div>
      </div>
      <p class="muted small">On the 1st of every month each goal gets its share of the ownership contributions automatically: the amount still needed, spread over the months left until its target date. The money stays in the account and is shown on the <a href="#/account" class="link">Account</a> page as set aside. You can change your fixed costs on the <a href="#/budget" class="link">Budget</a> page.</p>
      ${gs.length ? `<p class="small">Set aside so far: <b>${money(C.setAside(state))}</b></p>` : ''}
    </section>
    ${section('saving', 'Medium-term savings', 'what we are saving towards')}
    ${section('horizon', 'Major expenses on the horizon', 'amount & date needed')}`;
  },
  mount(root) {
    document.querySelector('[data-act="add-goal"]')?.addEventListener('click', () => goalForm());
    root.querySelectorAll('[data-goal]').forEach(b => b.onclick = () => goalForm(state.goals.find(g => g.id === b.dataset.goal)));
    root.querySelectorAll('[data-addsaved]').forEach(b => b.onclick = ev => { ev.stopPropagation(); addSaved(state.goals.find(g => g.id === b.dataset.addsaved)); });
    root.querySelectorAll('.goal-hist').forEach(d => d.onclick = ev => ev.stopPropagation());
  }
};
function goalCard(g) {
  return `<article class="card goal" data-goal="${g.id}" tabindex="0" role="button">
    <div class="row between"><h3>${h(g.name)}</h3>${g.overdue ? '<span class="chip expired">Past date</span>' : g.pct >= 100 ? '<span class="chip ok">Funded</span>' : ''}</div>
    <div class="row between"><span class="big-num sm">${money(g.saved, { dec: 0 })}</span><span class="muted">of ${money(C.eff(state, g.target, g.vatMode), { dec: 0 })} ${g.vatMode === 'none' ? '' : vatBasis()}</span></div>
    <div class="muted small">${vatBoth(g.target, g.vatMode)}</div>
    ${progress(g.pct, g.pct >= 100 ? 'good' : '')}
    <dl class="kv sm">
      <dt>Still needed</dt><dd>${money(g.remaining, { dec: 0 })}</dd>
      <dt>Needed by</dt><dd>${fmtDate(g.targetDate)} · ${fmtDuration(g.monthsLeft)}</dd>
      <dt>${g.startsNext ? 'From next month' : 'This month'}</dt><dd><b>${money(g.perMonth)}</b></dd>
      ${!g.startsNext && Math.abs(g.nextMonth - g.perMonth) > 1 ? `<dt>From next month</dt><dd>${money(g.nextMonth)}</dd>` : ''}
      ${g.auto > 0 ? `<dt>Added automatically</dt><dd>${money(g.auto)} <span class="muted small">since ${fmtMonth(g.autoSince)}</span></dd>` : ''}
      <dt>Per partner / month</dt><dd>${money(g.perMonth / Math.max(1, state.partners.length))}</dd>
    </dl>
    ${g.notes ? `<p class="muted small">${h(g.notes)}</p>` : ''}
    ${g.allocs.length ? `<details class="goal-hist"><summary class="link small">Monthly additions</summary><ul class="list compact">${g.allocs.slice().reverse().map(a => `<li class="row"><span class="grow">${fmtMonth(a.key)}</span><b>${money(a.amount)}</b></li>`).join('')}</ul></details>` : ''}
    <button class="btn small" data-addsaved="${g.id}">${icon('plus')}<span>Add to saved</span></button>
  </article>`;
}
function addSaved(g) {
  const { root, close } = openModal(`Add to “${g.name}”`, `<form class="form"><label>Amount set aside<input type="number" name="amt" step="0.01" inputmode="decimal" required autofocus></label>
    <p class="muted small">Extra money set aside for this goal, on top of the automatic monthly share. It stays in the account balance.</p>
    <div class="form-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Add</button></div></form>`);
  root.querySelector('form').onsubmit = async ev => {
    ev.preventDefault();
    g.autoLog = C.goalLog(g, state); g.saved = Math.round((C.goalCalc(g, state).saved + (Number(ev.target.amt.value) || 0)) * 100) / 100; g.fromMonth = C.nextMonthKey();
    await save(); close(); toast('Saved amount updated', 'good');
  };
}
function goalForm(existing) {
  const isNew = !existing;
  const g = existing ? { ...existing, saved: C.goalCalc(existing, state).saved } : { id: uid(), kind: 'saving', name: '', target: '', saved: 0, targetDate: '', notes: '' };
  const { root, close } = openModal(isNew ? 'Add goal / future expense' : 'Edit', `
    <form class="form">
      <label>Type<select name="kind"><option value="saving" ${g.kind === 'saving' ? 'selected' : ''}>Medium-term saving</option><option value="horizon" ${g.kind === 'horizon' ? 'selected' : ''}>Major expense on the horizon</option></select></label>
      <label>Name<input name="name" value="${h(g.name)}" required placeholder="e.g. Engine overhaul"></label>
      <div class="two"><label>Amount needed<input type="number" step="1" inputmode="decimal" name="target" value="${h(g.target)}" required></label><label>VAT${vatSel('vatMode', g.vatMode)}</label></div>
      <label>Needed by<input type="date" name="targetDate" value="${h(g.targetDate)}" required></label>
      <label>Saved so far${isNew ? '' : ' (including this month)'}<input type="number" step="0.01" inputmode="decimal" name="saved" value="${h(Math.round((Number(g.saved) || 0) * 100) / 100)}"><span class="muted small">${isNew ? 'This month\'s share is added straight away, then a share on the 1st of every month.' : 'The monthly share is added on the 1st of each month. Change this only to correct it.'}</span></label>
      <div class="calc-preview" data-preview></div>
      <label>Notes<textarea name="notes" rows="2">${h(g.notes)}</textarea></label>
      <div class="form-actions">${isNew ? '' : `<button type="button" class="btn danger ghost" data-del>${icon('trash')}<span>Delete</span></button>`}<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save</button></div>
    </form>`);
  const form = root.querySelector('form');
  const upd = () => {
    const v = formData(form), r = C.goalCalc({ ...g, ...v, fromMonth: isNew ? monthKey() : C.nextMonthKey() }, state);
    root.querySelector('[data-preview]').innerHTML = v.target && v.targetDate ? `${icon('target')}<div><b>${fmtDuration(r.monthsLeft)}</b> to go. Save <b>${money(r.perMonth)}</b> per month, which is <b>${money(r.perMonth / Math.max(1, state.partners.length))}</b> per partner.</div>` : '';
  };
  form.addEventListener('input', upd); form.addEventListener('change', upd); upd();
  bindVatHint(root, '[name="target"]', '[name="vatMode"]');
  form.onsubmit = async ev => {
    ev.preventDefault();
    const rec = { ...g, ...formData(form), fromMonth: isNew ? monthKey() : C.nextMonthKey(), autoLog: isNew ? [] : C.goalLog(existing, state) };
    rec.saved = Math.round((Number(rec.saved) || 0) * 100) / 100;
    if (isNew) state.goals.push(rec); else state.goals[state.goals.findIndex(x => x.id === g.id)] = rec;
    await save(); close(); toast('Saved', 'good');
  };
  root.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (!(await confirmBox(`Delete “${g.name}”?`))) return;
    state.goals = state.goals.filter(x => x.id !== g.id); await save(); close();
  });
}

// ======================================================= LOANS
// Any number of loans. The page lists them all; ?id= shows one loan with its schedule and payments.
let loanExtra = 0, loanExtraFor = '';
const loanById = id => (state.loans || []).find(l => l.id === id);
export const loan = {
  title: params => (params?.id && loanById(params.id)?.name) || 'Loans',
  action: params => {
    const L = params?.id && loanById(params.id);
    return L ? `<button class="btn primary" data-act="loan-pay">${icon('plus')}<span>Record payment</span></button><button class="btn" data-act="loan-cap">${icon('bank')}<span>Capital payment</span></button><button class="btn" data-act="loan-edit">${icon('edit')}<span>Edit loan</span></button>`
      : `<button class="btn primary" data-act="loan-add">${icon('plus')}<span>Add loan</span></button>${(state.loans || []).length ? `<button class="btn" data-act="loan-pay">${icon('bank')}<span>Record payment</span></button>` : ''}`;
  },
  render(params = {}) {
    const s = state, L = params.id && loanById(params.id);
    if (L) return loanDetail(L);
    const sum = C.loansSummary(s);
    if (!sum.list.length) return emptyState('No loans yet', 'Add each loan with the amount borrowed, interest rate and monthly repayment to track what is left.', `<button class="btn primary" data-act="loan-add">Add loan</button>`);
    return `
    ${sum.list.length > 1 ? `<section class="card">
      <h3>All loans</h3>
      <div class="stat-row"><div><span class="muted">Outstanding</span><b>${moneyShort(sum.balance)}</b></div><div><span class="muted">Repayments a month</span><b>${moneyShort(sum.monthly)}</b></div><div><span class="muted">All paid off</span><b>${sum.never ? '—' : sum.lastPayoff ? fmtDate(sum.lastPayoff, { month: 'short', year: 'numeric' }) : 'Done'}</b></div></div>
    </section>` : ''}
    <div class="grid">${sum.list.map(({ L, st }) => `
      <section class="card loan-card">
        <header class="card-head"><h3>${h(L.name || 'Loan')}${L.lender ? ` <span class="muted small">${h(L.lender)}</span>` : ''}</h3><button class="icon-btn" data-loan-edit="${L.id}" aria-label="Edit ${h(L.name || 'loan')}">${icon('edit')}</button></header>
        <a href="#/loan?id=${L.id}" class="loan-open">
          <div class="big-num">${money(st.balance)}</div>
          ${progress(st.pctPaid, 'good')}
          ${st.accrued > 0.5 ? `<p class="small">${money(st.balance - st.accrued, { dec: 0 })} capital + <b>${money(st.accrued, { dec: 0 })}</b> interest built up since the last payment${C.loanPays(state, L).some(p => p.kind !== 'capital' || p.capFrom !== 'start') ? '' : ' (from the start date)'}, which the next repayment covers first</p>` : ''}
          <p class="muted small">${Math.round(st.pctPaid)}% of ${money(L.principal, { dec: 0 })} paid off · ${Number(L.rate).toFixed(2)}% · ${money(L.monthlyPayment, { dec: 0 })} a month</p>
          ${(L.repayers || []).length ? (() => { const rs = shareRows(L, monthKey()), n = rs.filter(x => x.share).length; return `<p class="small">${fmtMonth(monthKey())}: <b class="${n < rs.length ? '' : 'pos'}">${n} of ${rs.length} paid</b>${n < rs.length ? ` · waiting for ${h(rs.filter(x => !x.share).map(x => x.name).join(', '))}` : ''}</p>`; })() : ''}
          <p class="small"><b>${st.balance <= 0.5 ? 'Paid off' : st.neverPaysOff ? 'Repayment does not cover the interest' : `${fmtDuration(st.monthsLeft)} left · paid off ${fmtDate(st.payoffDate, { month: 'short', year: 'numeric' })}`}</b> <span class="link">Details ${icon('chevron')}</span></p>
        </a>
      </section>`).join('')}
    </div>`;
  },
  mount(root, rerender, params = {}) {
    const L = params.id && loanById(params.id);
    if (params.id && !L) { location.hash = '#/loan'; return; }
    document.querySelectorAll('[data-act="loan-add"]').forEach(b => b.onclick = () => loanSetup());
    document.querySelectorAll('[data-act="loan-edit"]').forEach(b => b.onclick = () => loanSetup(L));
    document.querySelectorAll('[data-act="loan-pay"]').forEach(b => b.onclick = () => loanPayForm(null, L?.id));
    document.querySelectorAll('[data-act="loan-cap"]').forEach(b => b.onclick = () => loanPayForm(null, L?.id, { kind: 'capital', amount: '' }));
    root.querySelectorAll('[data-loan-edit]').forEach(b => b.onclick = () => loanSetup(loanById(b.dataset.loanEdit)));
    root.querySelectorAll('[data-lp]').forEach(b => b.onclick = () => loanPayForm(state.loanPayments.find(p => p.id === b.dataset.lp)));
    if (L) bindRepay(root, L, rerender);
    const r = root.querySelector('[data-extra]');
    if (r && L) r.oninput = () => {
      loanExtra = Number(r.value); loanExtraFor = L.id;
      const st = C.loanStatus(state, L);
      root.querySelector('[data-extra-out]').textContent = money(loanExtra, { dec: 0 });
      root.querySelector('[data-whatif]').innerHTML = whatIfHTML(st, C.projectLoan(st.balance, st.monthlyRate, Number(L.monthlyPayment) || 0, loanExtra));
    };
  }
};
function loanDetail(L) {
  const s = state, st = C.loanStatus(s, L);
  if (loanExtraFor !== L.id) { loanExtra = 0; loanExtraFor = L.id; }
  const what = C.projectLoan(st.balance, st.monthlyRate, Number(L.monthlyPayment) || 0, loanExtra);
  const pays = C.loanPays(s, L).sort((a, b) => b.date.localeCompare(a.date));
  return `
    <p><a href="#/loan" class="link">${icon('back')} All loans</a></p>
    <div class="grid">
      <section class="card">
        <h3>Outstanding balance</h3>
        <div class="big-num">${money(st.balance)}</div>
        ${progress(st.pctPaid, 'good')}
        ${st.accrued > 0.5 ? `<p class="small">${money(st.balance - st.accrued, { dec: 0 })} capital + <b>${money(st.accrued, { dec: 0 })}</b> interest built up since the last payment${C.loanPays(state, L).some(p => p.kind !== 'capital' || p.capFrom !== 'start') ? '' : ' (from the start date)'}, which the next repayment covers first</p>` : ''}
        <p class="muted small">${Math.round(st.pctPaid)}% of ${money(L.principal, { dec: 0 })} paid off${L.lender ? ' · ' + h(L.lender) : ''}</p>
        <dl class="kv">
          <dt>Interest rate</dt><dd>${Number(L.rate).toFixed(2)}% p.a.</dd>
          <dt>Monthly repayment</dt><dd>${money(L.monthlyPayment)}</dd>
          <dt>Started</dt><dd>${L.startDate ? fmtDate(L.startDate) : '—'}</dd>
          <dt>Time left</dt><dd><b>${st.neverPaysOff ? 'Repayment does not cover interest' : fmtDuration(st.monthsLeft)}</b></dd>
          <dt>Paid off by</dt><dd>${st.payoffDate ? fmtDate(st.payoffDate, { month: 'long', year: 'numeric' }) : '—'}</dd>
          <dt>Interest still to pay</dt><dd>${isFinite(st.totalInterestLeft) ? money(st.totalInterestLeft, { dec: 0 }) : '—'}</dd>
          <dt>Total repaid so far</dt><dd>${money(st.totalPaid)}</dd>
          ${st.capitalPaid ? `<dt>of which capital payments</dt><dd>${money(st.capitalPaid)}</dd>` : ''}
          <dt>Interest charged so far</dt><dd>${money(st.interestPaid)}</dd>
          ${st.accrued > 1 ? `<dt>Incl. interest since last payment</dt><dd>${money(st.accrued)}</dd>` : ''}
        </dl>
        ${L.balanceOverrideDate ? `<p class="muted small">Calculated from the bank statement balance of ${money(L.balanceOverride)} on ${fmtDate(L.balanceOverrideDate)}.</p>` : ''}
      </section>
      <section class="card">
        <h3>What if we pay extra?</h3>
        <label class="range-label">Extra per month: <b data-extra-out>${money(loanExtra, { dec: 0 })}</b><input type="range" min="0" max="${Math.max(10000, Math.round((Number(L.monthlyPayment) || 0) / 1000) * 1000)}" step="250" value="${loanExtra}" data-extra></label>
        <dl class="kv" data-whatif>${whatIfHTML(st, what)}</dl>
      </section>
    </div>
    ${repayHTML(L)}
    <details class="card"><summary><b>Repayment schedule</b> <span class="muted small">(projected, ${what.schedule.length} months)</span></summary>
      <div class="table-wrap"><table class="table"><thead><tr><th>Month</th><th>Interest</th><th>Capital</th><th>Balance</th></tr></thead><tbody>
      ${what.schedule.map(r => `<tr><td>${fmtMonth(r.date)}</td><td>${moneyShort(r.interest)}</td><td>${moneyShort(r.principal)}</td><td>${moneyShort(r.balance)}</td></tr>`).join('')}
      </tbody></table></div></details>
    <h4 class="group-title">Payments made <span>${pays.length}</span></h4>
    ${pays.length ? `<ul class="list card flush">${pays.map(p => `<li><button class="row" data-lp="${p.id}">${icon('bank')}<span class="grow"><b>${fmtDate(p.date)}</b><span class="muted small">${payKind(p)} · ${h(payerName(p))}${p.note ? ' · ' + h(p.note) : ''}</span></span><span class="amt">${money(p.amount)}</span></button></li>`).join('')}</ul>` : `<p class="muted">No payments recorded yet.</p>`}
    ${pays.length ? (() => { const by = {}; for (const p of pays) { const k = payerName(p); by[k] = (by[k] || 0) + (Number(p.amount) || 0); } const rows = Object.entries(by).sort((a, b) => b[1] - a[1]); return rows.length > 1 || pays.some(p => p.paidBy) ? `<section class="card"><h3>Paid by each person</h3><dl class="kv">${rows.map(([n, v]) => `<dt>${h(n)}</dt><dd>${money(v)}</dd>`).join('')}</dl><p class="muted small">All payments on this loan, repayments and capital together.</p></section>` : ''; })() : ''}`;
}
function whatIfHTML(st, w) {
  if (w.never) return `<dt>Result</dt><dd class="neg">Repayment does not cover the interest</dd>`;
  return `<dt>Paid off in</dt><dd><b>${fmtDuration(w.months)}</b></dd><dt>Paid off by</dt><dd>${fmtDate(w.payoffDate, { month: 'long', year: 'numeric' })}</dd>
    <dt>Interest to pay</dt><dd>${money(w.interest, { dec: 0 })}</dd>
    ${loanExtra && isFinite(st.totalInterestLeft) ? `<dt>Interest saved</dt><dd class="pos">${money(st.totalInterestLeft - w.interest, { dec: 0 })}</dd><dt>Time saved</dt><dd class="pos">${fmtDuration(st.monthsLeft - w.months)}</dd>` : ''}`;
}
function loanSetup(existing) {
  const isNew = !existing;
  const L = existing || { id: uid(), name: (state.loans || []).length ? '' : 'Aircraft loan', lender: '', principal: '', rate: 11.75, monthlyPayment: '', startDate: todayISO(), balanceOverride: null, balanceOverrideDate: '' };
  const nPays = isNew ? 0 : C.loanPays(state, L).length;
  const { root, close } = openModal(isNew ? 'Add loan' : 'Edit loan', `
    <form class="form">
      <div class="two"><label>Name<input name="name" value="${h(L.name)}" placeholder="e.g. Aircraft loan, Engine loan" required></label><label>Lender<input name="lender" value="${h(L.lender)}" placeholder="e.g. bank name"></label></div>
      <div class="two"><label>Amount borrowed<input type="number" step="0.01" inputmode="decimal" name="principal" value="${h(L.principal || '')}" required></label><label>Loan start date<input type="date" name="startDate" value="${h(L.startDate)}" required></label></div>
      <div class="two"><label>Interest rate (% per year)<input type="number" step="0.01" inputmode="decimal" name="rate" value="${h(L.rate)}" required></label><label>Monthly repayment<input type="number" step="0.01" inputmode="decimal" name="monthlyPayment" value="${h(L.monthlyPayment || '')}" required></label></div>
      <fieldset class="repayers"><legend>Who repays this loan each month</legend>
      <p class="muted small">Tick the partners who pay towards this loan and enter each person's monthly amount. Not every partner has to pay.</p>
      <div data-reps>${(state.partners || []).map(pt => { const r = (L.repayers || []).find(x => x.partnerId === pt.id); return repRow({ id: pt.id, partnerId: pt.id, amount: r?.amount ?? '' }, !!r); }).join('')}${(L.repayers || []).filter(x => !x.partnerId).map(r => repRow(r, true)).join('')}</div>
      <div class="form-actions wrap"><button type="button" class="btn small ghost" data-rep-add>${icon('plus')}<span>Add someone who isn't a partner</span></button><button type="button" class="btn small ghost" data-rep-split>${icon('users')}<span>Split the repayment equally</span></button></div>
      <p class="small" data-rep-total></p></fieldset>
      <fieldset><legend>Optional: balance from a bank statement</legend>
      <p class="muted small">If the bank's figure differs from the app's, enter the statement balance and date here. The app will calculate from that point on.</p>
      <div class="two"><label>Statement balance<input type="number" step="0.01" inputmode="decimal" name="balanceOverride" value="${h(L.balanceOverride ?? '')}"></label><label>Statement date<input type="date" name="balanceOverrideDate" value="${h(L.balanceOverrideDate)}"></label></div></fieldset>
      <div class="calc-preview" data-preview></div>
      <div class="form-actions">${isNew ? '' : `<button type="button" class="btn danger ghost" data-del>${icon('trash')}<span>Delete</span></button>`}<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save</button></div>
    </form>`);
  const form = root.querySelector('form');
  const upd = () => {
    const v = formData(form);
    const r = (Number(v.rate) || 0) / 1200, P = Number(v.principal) || 0;
    if (!P || !v.monthlyPayment) { root.querySelector('[data-preview]').innerHTML = ''; return; }
    const p = C.projectLoan(P, r, Number(v.monthlyPayment));
    root.querySelector('[data-preview]').innerHTML = p.never ? `${icon('alert')}<div>This repayment doesn't cover the monthly interest of ${money(P * r)}.</div>` : `${icon('clock')}<div>From the start, this loan runs about <b>${fmtDuration(p.months)}</b> with <b>${money(p.interest, { dec: 0 })}</b> total interest.</div>`;
  };
  form.addEventListener('input', upd); upd();
  const box = root.querySelector('[data-reps]');
  const readReps = () => [...box.querySelectorAll('.rep-row')].map(el => {
    const amount = Number(el.querySelector('[data-rep-amt]').value) || 0;
    if (el.dataset.pid) return el.querySelector('[data-rep-on]').checked ? { id: el.dataset.pid, partnerId: el.dataset.pid, amount } : null;
    const name = el.querySelector('[data-rep-name]').value.trim();
    return name ? { id: el.dataset.rep, name, amount } : null;
  }).filter(Boolean);
  const total = () => {
    const reps = readReps(), t = reps.reduce((a, r) => a + r.amount, 0), m = Number(form.monthlyPayment.value) || 0;
    root.querySelector('[data-rep-total]').innerHTML = !reps.length ? '<span class="muted">Nobody chosen yet.</span>'
      : `${reps.length} ${reps.length === 1 ? 'person pays' : 'people pay'} <b>${money(t)}</b> a month${m ? Math.abs(t - m) < 0.5 ? ' <span class="pos">= the monthly repayment</span>' : ` <span class="neg">· the monthly repayment is ${money(m)} (${t > m ? 'over' : 'short'} by ${money(Math.abs(t - m))})</span>` : ''}`;
  };
  box.addEventListener('change', e => {
    if (!e.target.matches('[data-rep-on]')) return;
    const amt = e.target.closest('.rep-row').querySelector('[data-rep-amt]');
    if (e.target.checked && !amt.value) { const n = readReps().length, m = Number(form.monthlyPayment.value) || 0; if (m && n) amt.value = (Math.round(m / n * 100) / 100); }
    total();
  });
  box.addEventListener('input', total);
  box.addEventListener('click', e => { const d = e.target.closest('[data-rep-del]'); if (d) { d.closest('.rep-row').remove(); total(); } });
  root.querySelector('[data-rep-add]').onclick = () => { box.insertAdjacentHTML('beforeend', repRow({ id: uid(), name: '', amount: '' }, true)); box.lastElementChild.querySelector('[data-rep-name]').focus(); total(); };
  root.querySelector('[data-rep-split]').onclick = () => {
    const rows = [...box.querySelectorAll('.rep-row')].filter(el => el.dataset.pid ? el.querySelector('[data-rep-on]').checked : el.querySelector('[data-rep-name]').value.trim());
    const m = Number(form.monthlyPayment.value) || 0;
    if (!rows.length) return toast('Tick who repays first', 'warn');
    if (!m) return toast('Enter the monthly repayment first', 'warn');
    const each = Math.floor(m / rows.length * 100) / 100;
    rows.forEach((el, i) => el.querySelector('[data-rep-amt]').value = i === rows.length - 1 ? Math.round((m - each * (rows.length - 1)) * 100) / 100 : each);
    total();
  };
  form.monthlyPayment.addEventListener('input', total); total();
  form.onsubmit = async ev => {
    ev.preventDefault();
    const v = formData(form);
    const rec = { ...L, ...v, balanceOverride: v.balanceOverride === '' ? null : v.balanceOverride, repayers: readReps() };
    state.loans ||= [];
    const i = state.loans.findIndex(x => x.id === L.id);
    if (i < 0) state.loans.push(rec); else state.loans[i] = rec;
    await save(); close(); toast(isNew ? 'Loan added' : 'Loan saved', 'good');
  };
  root.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (!(await confirmBox(`Delete “${L.name || 'this loan'}”${nPays ? ` and its ${nPays} recorded payment${nPays > 1 ? 's' : ''}` : ''}? ${nPays && state.settings.loanFromAccount ? 'The account balance will no longer count those payments.' : ''}`))) return;
    state.loans = state.loans.filter(x => x.id !== L.id);
    state.loanPayments = state.loanPayments.filter(p => p.loanId !== L.id);
    state.loanShares = (state.loanShares || []).filter(p => p.loanId !== L.id);
    await save(); close(); toast('Loan deleted', 'good');
    if (location.hash.includes(L.id)) location.hash = '#/loan';
  });
}
// ---------- who repays the loan: each person's monthly share, ticked off as they pay ----------
const lsh = { month: '' };
const pName = id => state.partners.find(p => p.id === id)?.name || '';
const repName = r => (r.partnerId ? pName(r.partnerId) : r.name) || 'Someone';
function repRow(r, on) {
  return `<div class="rep-row" data-rep="${h(r.id)}" ${r.partnerId ? `data-pid="${h(r.partnerId)}"` : ''}>
    ${r.partnerId ? `<label class="check"><input type="checkbox" data-rep-on ${on ? 'checked' : ''}> ${h(pName(r.partnerId))}</label>`
      : `<input data-rep-name value="${h(r.name || '')}" placeholder="Name" aria-label="Name">`}
    <input type="number" step="0.01" min="0" inputmode="decimal" data-rep-amt value="${h(r.amount ?? '')}" placeholder="Per month" aria-label="Monthly amount">
    ${r.partnerId ? '' : `<button type="button" class="icon-btn" data-rep-del aria-label="Remove">${icon('trash')}</button>`}
  </div>`;
}
export function shareRows(L, key) {
  const shares = (state.loanShares || []).filter(x => x.loanId === L.id && x.month === key);
  return (L.repayers || []).map(r => ({ r, name: repName(r), share: shares.find(x => x.repayerId === r.id) }));
}
function repayHTML(L) {
  const reps = L.repayers || [];
  if (!reps.length) return `<section class="card">
      <h3>Who repays this loan</h3>
      <p class="muted small">Choose which partners repay this loan and how much each pays a month. You can then tick off each person's payment every month and see who paid and when.</p>
      <button class="btn small primary" data-rep-setup>${icon('users')}<span>Choose who repays</span></button>
    </section>`;
  const key = lsh.month || monthKey(), rows = shareRows(L, key);
  const paid = rows.filter(x => x.share), got = paid.reduce((a, x) => a + (Number(x.share.amount) || 0), 0);
  const left = rows.filter(x => !x.share).reduce((a, x) => a + (Number(x.r.amount) || 0), 0);
  return `<section class="card">
      <header class="card-head"><h3>Who repays this loan</h3><button class="btn small ghost" data-rep-setup>${icon('edit')}<span>Change</span></button></header>
      <div class="filters stm-month">
        <button class="icon-btn" data-lm="-1" aria-label="Previous month">${icon('back')}</button>
        <input type="month" data-lmonth value="${key}" aria-label="Month">
        <button class="icon-btn flip" data-lm="1" aria-label="Next month" ${key >= monthKey() ? 'disabled' : ''}>${icon('back')}</button>
      </div>
      <div class="stat-row">
        <div><span class="muted">Paid</span><b class="${paid.length === rows.length ? 'pos' : ''}">${paid.length} of ${rows.length}</b></div>
        <div><span class="muted">Received</span><b>${moneyShort(got)}</b></div>
        <div><span class="muted">Still to come</span><b class="${left > 0 ? 'neg' : ''}">${moneyShort(left)}</b></div>
      </div>
      <ul class="list compact rep-list">${rows.map(({ r, name, share }) => `<li class="row">
        <span class="dot ${share ? 'ok' : key < monthKey() ? 'expired' : 'soon'}"></span>
        <span class="grow"><b>${h(name)}</b><span class="muted small block">${share ? `Paid ${fmtDate(share.paidDate)}${share.markedBy && pName(share.markedBy) ? ` · ticked by ${h(pName(share.markedBy))}` : ''}${share.note ? ` · ${h(share.note)}` : ''}` : 'Not paid yet'}</span></span>
        <span class="amt">${money(share ? share.amount : r.amount)}</span>
        ${share ? `<button class="btn small ghost" data-share-edit="${share.id}" aria-label="Change ${h(name)}'s payment">${icon('edit')}</button>`
          : `<button class="btn small primary" data-share-pay="${h(r.id)}">${icon('check')}<span>Paid</span></button>`}
      </li>`).join('')}</ul>
      ${repHistoryHTML(L)}
    </section>`;
}
// The last 12 months (from the loan start), newest first: one column per person.
function repHistoryHTML(L) {
  const all = (state.loanShares || []).filter(x => x.loanId === L.id);
  const cols = (L.repayers || []).map(r => ({ id: r.id, name: repName(r) }));
  for (const x of all) if (!cols.some(c => c.id === x.repayerId)) cols.push({ id: x.repayerId, name: x.name || pName(x.partnerId) || 'Someone', gone: true });
  const first = [L.startDate ? monthKey(L.startDate) : null, ...all.map(x => x.month)].filter(Boolean).sort()[0] || monthKey();
  const months = [];
  for (let m = monthKey(); m >= first && months.length < 12; m = shiftMonth(m, -1)) months.push(m);
  const cell = (m, c) => { const x = all.find(y => y.month === m && y.repayerId === c.id); return x ? `<span class="pos">✓ ${fmtDate(x.paidDate, { day: 'numeric', month: 'short' })}</span>` : c.gone ? '' : m < monthKey() ? '<span class="neg">Not paid</span>' : '<span class="muted">—</span>'; };
  return `<details class="rep-hist"><summary class="link small">Payment history</summary>
    <div class="table-wrap"><table class="table"><thead><tr><th>Month</th>${cols.map(c => `<th>${h(c.name)}</th>`).join('')}</tr></thead><tbody>
    ${months.map(m => `<tr><td>${fmtDate(m + '-01', { month: 'short', year: 'numeric' })}</td>${cols.map(c => `<td>${cell(m, c)}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div><p class="muted small">The date shows when each payment was ticked off. Tap a payment above to change its date or amount.</p></details>`;
}
function bindRepay(root, L, rerender) {
  const key = () => lsh.month || monthKey();
  root.querySelectorAll('[data-rep-setup]').forEach(b => b.onclick = () => loanSetup(L));
  root.querySelectorAll('[data-lm]').forEach(b => b.onclick = () => { lsh.month = shiftMonth(key(), Number(b.dataset.lm)); rerender(); });
  const mi = root.querySelector('[data-lmonth]');
  if (mi) mi.onchange = e => { if (e.target.value) { lsh.month = e.target.value > monthKey() ? monthKey() : e.target.value; rerender(); } };
  root.querySelectorAll('[data-share-pay]').forEach(b => b.onclick = async () => {
    const r = (L.repayers || []).find(x => x.id === b.dataset.sharePay);
    if (!r || shareRows(L, key()).find(x => x.r.id === r.id)?.share) return;
    const me = pref('me');
    state.loanShares ||= [];
    state.loanShares.push({ id: uid(), loanId: L.id, repayerId: r.id, partnerId: r.partnerId || '', name: repName(r), month: key(), amount: Number(r.amount) || 0, paidDate: todayISO(), markedBy: state.partners.some(p => p.id === me) ? me : '', note: '' });
    await save(); toast(`${repName(r)}: ${fmtMonth(key())} marked as paid`, 'good'); rerender();
  });
  root.querySelectorAll('[data-share-edit]').forEach(b => b.onclick = () => shareForm(state.loanShares.find(x => x.id === b.dataset.shareEdit), rerender));
}
function shareForm(x, rerender) {
  if (!x) return;
  const { root, close } = openModal(`${x.name || pName(x.partnerId)}: ${fmtMonth(x.month)}`, `
    <form class="form">
      <div class="two"><label>Date paid<input type="date" name="paidDate" value="${h(x.paidDate)}" required></label><label>Amount<input type="number" step="0.01" inputmode="decimal" name="amount" value="${h(x.amount)}" required></label></div>
      <label>Note<input name="note" value="${h(x.note || '')}" placeholder="e.g. paid by EFT, paid two months at once"></label>
      <div class="form-actions"><button type="button" class="btn danger ghost" data-del>${icon('x')}<span>Not paid</span></button><span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save</button></div>
    </form>`);
  const form = root.querySelector('form');
  form.onsubmit = async ev => {
    ev.preventDefault();
    const v = formData(form), i = state.loanShares.findIndex(y => y.id === x.id);
    if (i >= 0) state.loanShares[i] = { ...x, ...v, amount: Number(v.amount) || 0 };
    await save(); close(); toast('Payment saved', 'good'); rerender();
  };
  root.querySelector('[data-del]').onclick = async () => {
    if (!(await confirmBox(`Mark ${x.name || 'this person'} as not paid for ${fmtMonth(x.month)}?`, 'Mark not paid'))) return;
    state.loanShares = state.loanShares.filter(y => y.id !== x.id);
    await save(); close(); toast('Marked as not paid', 'good'); rerender();
  };
}
export const payerName = p => !p.paidBy ? 'Aircraft account' : p.paidBy.startsWith('name:') ? p.paidBy.slice(5) : (state.partners.find(x => x.id === p.paidBy)?.name || 'A partner');
const payKind = p => p.kind === 'capital' ? (p.capFrom === 'start' ? 'Capital payment, no interest' : 'Capital payment') : 'Repayment';
function loanPayForm(existing, loanId, preset = {}) {
  const isNew = !existing, loans = state.loans || [];
  if (isNew && !loans.length) return toast('Add a loan first', 'warn');
  const lid = existing?.loanId || loanId || loans[0].id;
  const p = existing || { id: uid(), loanId: lid, date: todayISO(), amount: loanById(lid)?.monthlyPayment || '', note: '', kind: 'regular', capFrom: 'date', paidBy: '', ...preset };
  const others = L => (L?.repayers || []).filter(r => !r.partnerId && r.name).map(r => r.name);
  const payerOpts = (L, cur) => {
    const names = [...new Set([...others(L), ...(cur?.startsWith('name:') ? [cur.slice(5)] : [])])];
    return `<option value="" ${!cur ? 'selected' : ''}>The aircraft account</option>
      <optgroup label="A partner">${state.partners.map(x => `<option value="${x.id}" ${cur === x.id ? 'selected' : ''}>${h(x.name)}</option>`).join('')}</optgroup>
      ${names.length ? `<optgroup label="Someone else">${names.map(n => `<option value="name:${h(n)}" ${cur === 'name:' + n ? 'selected' : ''}>${h(n)}</option>`).join('')}</optgroup>` : ''}
      <option value="other">Someone else (type a name)…</option>`;
  };
  const { root, close } = openModal(isNew ? 'Record loan payment' : 'Edit loan payment', `
    <form class="form">
      ${loans.length > 1 ? `<label>Loan<select name="loanId">${loans.map(l => `<option value="${l.id}" ${l.id === p.loanId ? 'selected' : ''}>${h(l.name || 'Loan')}</option>`).join('')}</select></label>` : ''}
      <label>Type of payment<select name="kind"><option value="regular" ${p.kind !== 'capital' ? 'selected' : ''}>Monthly repayment (interest, then capital)</option><option value="capital" ${p.kind === 'capital' ? 'selected' : ''}>Capital payment (all of it off the capital)</option></select></label>
      <fieldset data-cap ${p.kind === 'capital' ? '' : 'hidden'}><legend>Interest on this amount</legend>
        <label class="check"><input type="radio" name="capFrom" value="date" ${p.capFrom !== 'start' ? 'checked' : ''}> Stops from the payment date <span class="muted small block">How a bank treats an extra payment: interest charged before this date stays.</span></label>
        <label class="check"><input type="radio" name="capFrom" value="start" ${p.capFrom === 'start' ? 'checked' : ''}> None at all <span class="muted small block">Counts as off the loan from the day it started${loanById(lid)?.balanceOverrideDate ? ' (or from the bank statement date)' : ''}, e.g. a lump sum paid at the start.</span></label>
      </fieldset>
      <div class="two"><label>Date<input type="date" name="date" value="${h(p.date)}" required></label><label>Amount<input type="number" step="0.01" inputmode="decimal" name="amount" value="${h(p.amount)}" required></label></div>
      <label>Paid by<select name="paidBy">${payerOpts(loanById(lid), p.paidBy)}</select></label>
      <label data-other hidden>Name<input name="otherName" placeholder="Who paid"></label>
      <label>Note<input name="note" value="${h(p.note)}" placeholder="e.g. Monthly debit order, lump sum from sale"></label>
      <p class="muted small" data-acct></p>
      <div class="form-actions">${isNew ? '' : `<button type="button" class="btn danger ghost" data-del>${icon('trash')}<span>Delete</span></button>`}<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save</button></div>
    </form>`);
  const form = root.querySelector('form');
  const sync = () => {
    root.querySelector('[data-cap]').hidden = form.kind.value !== 'capital';
    root.querySelector('[data-other]').hidden = form.paidBy.value !== 'other';
    const acct = !form.paidBy.value;
    root.querySelector('[data-acct]').textContent = acct ? (state.settings.loanFromAccount ? 'Paid from the aircraft account: it comes off the ownership fund balance.' : 'Loan payments are not counted in the account balance (see Settings).') : 'Paid directly by this person: the aircraft account balance does not change.';
  };
  form.addEventListener('change', sync); sync();
  form.loanId?.addEventListener('change', () => { if (isNew) form.amount.value = loanById(form.loanId.value)?.monthlyPayment || ''; form.paidBy.innerHTML = payerOpts(loanById(form.loanId.value), form.paidBy.value); sync(); });
  form.kind.addEventListener('change', () => { if (isNew && form.kind.value === 'capital' && Number(form.amount.value) === Number(loanById(form.loanId?.value || lid)?.monthlyPayment)) form.amount.value = ''; });
  form.onsubmit = async ev => {
    ev.preventDefault();
    const v = formData(form);
    if (v.paidBy === 'other') { const n = (v.otherName || '').trim(); if (!n) return toast('Type who paid', 'warn'); v.paidBy = 'name:' + n; }
    delete v.otherName;
    if (v.kind !== 'capital') delete v.capFrom;
    const rec = { ...p, ...v };
    if (rec.kind !== 'capital') delete rec.capFrom;
    if (isNew) state.loanPayments.push(rec); else state.loanPayments[state.loanPayments.findIndex(x => x.id === p.id)] = rec;
    await save(); close(); toast('Payment saved', 'good');
  };
  root.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (!(await confirmBox('Delete this payment?'))) return;
    state.loanPayments = state.loanPayments.filter(x => x.id !== p.id); await save(); close();
  });
}

// ======================================================= MONTHLY STATEMENTS
// One statement per partner per month: the first covered hour(s) are paid by the monthly flying
// contribution; every hour flown over that is charged at the extra-hour rate for that month.
const stm = { month: '' };
const shiftMonth = (key, n) => { let [y, m] = key.split('-').map(Number); m += n; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return `${y}-${String(m).padStart(2, '0')}`; };
const hrs = n => `${Number(n).toFixed(1)} h`;
export function statementRows(s, key) {
  const covered = Number(s.settings.coveredHoursPerMonth) || 0, rate = C.rateFor(s, key);
  return C.flightSummary(s, key).map(r => {
    const flights = s.flights.filter(f => f.partnerId === r.partner.id && monthKey(f.date) === key).sort((a, b) => a.date.localeCompare(b.date));
    const due = Math.max(0, Math.round((r.owed - r.extraPaid) * 100) / 100);
    return { ...r, flights, covered, rate, due, status: !r.extra ? 'none' : due > 0 ? 'due' : 'paid' };
  });
}
function statementText(r, key) {
  const lines = [`ZS-MHV flying statement: ${fmtMonth(key)}`, `${r.partner.name}`, '',
    `Hours flown: ${hrs(r.hours)} (${r.flights.length} flight${r.flights.length === 1 ? '' : 's'})`,
    `Included in the monthly flying contribution: ${hrs(Math.min(r.hours, r.covered))}`,
    `Extra hours: ${hrs(r.extra)} × ${moneyShort(r.rate)}/h = ${moneyShort(r.owed)}`];
  if (r.extraPaid) lines.push(`Already paid: ${moneyShort(r.extraPaid)}`);
  lines.push(r.extra ? (r.due > 0 ? `To pay: ${moneyShort(r.due)}` : 'Paid in full, thank you') : 'Nothing extra to pay this month');
  if (r.due > 0) lines.push(`Payment reference: MHV ${r.partner.name} ${fmtDate(key + '-01', { month: 'short', year: 'numeric' })}`);
  if (r.flights.length) { lines.push('', 'Flights:'); r.flights.forEach(f => lines.push(`• ${fmtDate(f.date, { day: 'numeric', month: 'short' })}  ${hrs(f.hours)}${f.route ? '  ' + f.route : ''}`)); }
  return lines.join('\n');
}
function summaryText(rows, key) {
  const lines = [`ZS-MHV flying statements: ${fmtMonth(key)}`, `First ${rows[0]?.covered ?? 1} h each month included; extra hours at ${moneyShort(rows[0]?.rate ?? 0)}/h`, ''];
  rows.forEach(r => lines.push(`${r.partner.name}: ${hrs(r.hours)} flown, ${hrs(r.extra)} extra → ${r.extra ? (r.due > 0 ? `${moneyShort(r.due)} to pay` : 'paid') : 'nothing to pay'}`));
  lines.push('', `Total to pay: ${moneyShort(rows.reduce((a, r) => a + r.due, 0))}`);
  return lines.join('\n');
}
async function shareText(text, title) {
  if (navigator.share) { try { await navigator.share({ title, text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); toast('Statement copied: paste it into WhatsApp or an email', 'good'); }
  catch { openModal(title, `<p class="muted small">Copy this text:</p><textarea rows="14" readonly>${h(text)}</textarea>`); }
}
export function statementNudgeHTML(s) {
  if (new Date().getDate() > 15) return '';
  const key = shiftMonth(monthKey(), -1), rows = statementRows(s, key).filter(r => r.due > 0);
  if (!rows.length) return '';
  return `<a class="notice warn stm-nudge" href="#/statements?m=${key}">${icon('receipt')}<div><b>${fmtMonth(key)} statements: ${moneyShort(rows.reduce((a, r) => a + r.due, 0))} for extra hours</b><br><span class="small">${rows.map(r => `${h(r.partner.name)} ${moneyShort(r.due)}`).join(' · ')}. Tap to send the statements.</span></div></a>`;
}
export const statements = {
  title: 'Monthly statements',
  render(params = {}) {
    const s = state;
    if (params.m && /^\d{4}-\d{2}$/.test(params.m)) stm.month = params.m;
    const key = stm.month || shiftMonth(monthKey(), -1), rows = statementRows(s, key);
    const tot = k => rows.reduce((a, r) => a + r[k], 0);
    const chip = r => r.status === 'due' ? `<span class="chip expired">To pay ${moneyShort(r.due)}</span>` : r.status === 'paid' ? '<span class="chip ok">Paid</span>' : '<span class="chip">Nothing extra</span>';
    return `
    <div class="filters stm-month">
      <button class="icon-btn" data-m="-1" aria-label="Previous month">${icon('back')}</button>
      <input type="month" data-month value="${key}" aria-label="Month">
      <button class="icon-btn flip" data-m="1" aria-label="Next month" ${key >= monthKey() ? 'disabled' : ''}>${icon('back')}</button>
    </div>
    <section class="card">
      <header class="card-head"><h3>${fmtMonth(key)}</h3><button class="btn small" data-share-all>${icon('users')}<span>Share summary</span></button></header>
      <div class="stat-row">
        <div><span class="muted">Hours flown</span><b>${hrs(tot('hours'))}</b></div>
        <div><span class="muted">Extra hours</span><b>${hrs(tot('extra'))}</b></div>
        <div><span class="muted">Still to pay</span><b class="${tot('due') > 0 ? 'neg' : ''}">${moneyShort(tot('due'))}</b></div>
      </div>
      <p class="muted small">The first ${rows[0]?.covered ?? 1} h each partner flies in a month is included in the ${moneyShort(s.settings.flyingPerPartner)} monthly flying contribution. Every hour over that is charged at ${moneyShort(C.rateFor(s, key))} per hour (the rate for ${fmtMonth(key)}). ${key === monthKey() ? '<b>This month is not finished yet.</b>' : ''}</p>
    </section>
    <div class="grid">${rows.map(r => `
      <section class="card stm-card">
        <header class="card-head"><h3>${h(r.partner.name)}</h3>${chip(r)}</header>
        <dl class="kv">
          <dt>Hours flown <span class="muted small block">${r.flights.length} flight${r.flights.length === 1 ? '' : 's'}</span></dt><dd>${hrs(r.hours)}</dd>
          <dt>Included in the monthly contribution</dt><dd>${hrs(Math.min(r.hours, r.covered))}</dd>
          <dt>Extra hours <span class="muted small block">${hrs(r.extra)} × ${moneyShort(r.rate)}/h</span></dt><dd>${moneyShort(r.owed)}</dd>
          ${r.extraPaid ? `<dt>Already paid</dt><dd class="pos">−${moneyShort(r.extraPaid)}</dd>` : ''}
          <dt class="total">To pay</dt><dd class="total ${r.due > 0 ? 'neg' : ''}">${moneyShort(r.due)}</dd>
        </dl>
        ${r.flights.length ? `<details><summary class="link small">Flights</summary><ul class="list compact">${r.flights.map(f => `<li class="row"><span class="grow">${fmtDate(f.date, { day: 'numeric', month: 'short' })}${f.route ? ` <span class="muted small">${h(f.route)}</span>` : ''}</span><b>${hrs(f.hours)}</b></li>`).join('')}</ul></details>` : ''}
        <div class="form-actions wrap">
          <button class="btn small" data-share="${r.partner.id}">${icon('users')}<span>Send statement</span></button>
          ${r.due > 0 ? `<button class="btn small primary" data-paid="${r.partner.id}">${icon('check')}<span>Mark paid</span></button>` : ''}
        </div>
      </section>`).join('')}
    </div>`;
  },
  mount(root, rerender, params = {}) {
    if (params.m) history.replaceState(null, '', '#/statements');
    const key = () => stm.month || shiftMonth(monthKey(), -1);
    root.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { stm.month = shiftMonth(key(), Number(b.dataset.m)); rerender(); });
    root.querySelector('[data-month]').onchange = e => { if (e.target.value) { stm.month = e.target.value; rerender(); } };
    const rows = () => statementRows(state, key());
    root.querySelector('[data-share-all]').onclick = () => shareText(summaryText(rows(), key()), `ZS-MHV statements ${fmtMonth(key())}`);
    root.querySelectorAll('[data-share]').forEach(b => b.onclick = () => { const r = rows().find(x => x.partner.id === b.dataset.share); shareText(statementText(r, key()), `ZS-MHV statement ${fmtMonth(key())}`); });
    root.querySelectorAll('[data-paid]').forEach(b => b.onclick = () => { const r = rows().find(x => x.partner.id === b.dataset.paid); depositForm(null, { type: 'flying-extra', partnerId: r.partner.id, month: key(), ownership: 0, flying: r.due, note: `Extra flying hours ${fmtMonth(key())}` }); });
  }
};
