import { state, save, uid, todayISO } from './store.js';
import * as C from './calc.js';
import { OUTSIDE_FORECAST, PRICE_DATE } from './forecast.js';
import { completeItem } from './maint.js';
import { rateForm } from './views-money.js';
import { vatBoth, vatSel, bindVatHint, vatBasis, h, money, moneyShort, fmtDate, fmtMonth, fmtDuration, toast, openModal, confirmBox, formData, icon, emptyState } from './ui.js';

const n2 = v => Number(v) || 0;
const partners = () => Math.max(1, state.partners.length);

// ======================================================= MAINTENANCE PLAN
const inflate = false;   // prices are reviewed every year; no inflation is added
const basisChip = o => o.basis === 'hours' ? `<span class="chip soon">By hours${o.hoursLeft != null ? ` · ${o.hoursLeft} h left` : ''}</span>` : '<span class="chip">By date</span>';
export const maintenance = {
  title: 'Maintenance plan',
  action: `<button class="btn primary" data-act="add-mnt">${icon('plus')}<span>Add task</span></button>`,
  render() {
    const s = state;
    if (!s.maintenance.length) return emptyState('No maintenance tasks', 'Add a task and how often it repeats: by date, by hours, or both.', `<button class="btn primary" data-act="add-mnt">Add task</button>`);
    const p = C.maintenancePlan(s, { inflate }), today = C.maintenancePlan(s), bs = C.budgetSummary(s);
    const occ = C.schedule(s), hpy = n2(s.running.hoursPerYear);
    const tasks = s.maintenance.slice().sort((a, b) => ((occ.find(o => o.taskId === a.id)?.due) || '9999').localeCompare((occ.find(o => o.taskId === b.id)?.due) || '9999'));
    return `
    <div class="grid">
      <section class="card">
        <h3>Save each month for maintenance <span class="muted small">(${vatBasis()})</span></h3>
        <div class="big-num">${money(p.perMonth, { dec: 0 })}</div>
        <p class="muted small">${moneyShort(p.perMonth / partners())} per partner. Saving this every month from now on pays for everything in the next 5 years on its due date${p.reserve ? `, on top of the ${moneyShort(p.reserve)} already set aside` : ''}.${p.binding ? ` The tightest point is <b>${h(p.binding.item.split(':')[0])}</b> in ${fmtMonth(p.binding.due)}.` : ''}</p>
        <dl class="kv">
          <dt>Set aside for maintenance so far</dt><dd><button class="btn small ghost" data-act="reserve">${moneyShort(p.reserve)} ${icon('edit')}</button></dd>
          <dt>Next due</dt><dd>${p.next ? `${h(p.next.item.split(':')[0])} · ${fmtMonth(p.next.due)}` : '—'}</dd>
          <dt>Ownership money left after fixed costs${s.settings.loanFromAccount ? ', loan' : ''} & this saving</dt><dd class="${bs.surplus < 0 ? 'neg' : 'pos'}"><b>${money(bs.surplus, { dec: 0 })}</b> / month</dd>
        </dl>
        ${bs.surplus < 0 ? `<div class="notice warn">${icon('alert')}<div>Ownership contributions don't cover fixed costs${s.settings.loanFromAccount ? ', the loan' : ''} and this saving: short <b>${money(-bs.surplus, { dec: 0 })}</b> a month (<b>${money(-bs.surplus / partners(), { dec: 0 })}</b> per partner). <a class="link" href="#/budget">See the budget</a>.</div></div>` : ''}
      </section>
      <section class="card">
        <h3>Next 5 years · ${vatBasis()} <span class="muted small">(today's prices)</span></h3>
        <div class="stat-row">
          <div><span class="muted">Total</span><b>${moneyShort(p.total)}</b></div>
          <div><span class="muted">Average a year</span><b>${moneyShort(p.avgYear)}</b></div>
          <div><span class="muted">Per partner / yr</span><b>${moneyShort(p.avgYear / partners())}</b></div>
        </div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Year</th><th>Items</th><th>Cost</th><th>Per partner</th></tr></thead><tbody>
          ${p.yearList.map(y => `<tr class="${p.biggest === y ? 'hi' : ''}"><td>${y.year}</td><td>${y.count}</td><td>${moneyShort(y.total)}</td><td>${moneyShort(y.total / partners())}</td></tr>`).join('')}
          <tr class="tot"><td>Total</td><td>${p.items.length}</td><td>${moneyShort(p.total)}</td><td>${moneyShort(p.total / partners())}</td></tr>
        </tbody></table></div>
        <p class="muted small">Hour-based dates assume ${hpy} h a year (change it under <a class="link" href="#/running">Cost per hour</a>).${(() => { const a = C.actualRate(s); return a ? ` You have actually flown at <b>${a.perYear} h a year</b>${a.rough ? ' so far (too few weeks to rely on)' : ''}.` : ''; })()} No inflation is added: review the prices once a year.</p>
      </section>
    </div>
    <h4 class="group-title">Tasks <span>how often each one repeats · tap to change</span></h4>
    <ul class="list card flush">${tasks.map(t => {
      const nx = occ.find(o => o.taskId === t.id), hl = n2(t.everyHours) ? C.hoursSince(s, t) : null;
      return `<li><button class="row" data-mnt="${t.id}"><span class="grow"><b>${h(t.item)}</b>
        <span class="muted small">${C.freqText(t, s)}${t.lastDone ? ` · last done ${fmtDate(t.lastDone, { month: 'short', year: 'numeric' })}` : ''}${hl != null ? ` · ${hl} h since` : ''}</span>
        <span class="mnt-tags">${t.done ? '<span class="chip ok">Done</span>' : (nx ? `<span class="chip ${nx.overdue ? 'expired' : 'ok'}">Next ${fmtMonth(nx.due)}</span>${basisChip(nx)}` : '<span class="chip">Not due in 5 years</span>')}${t.reserve ? '<span class="chip">From hourly reserve</span>' : ''}</span></span>
        <span class="amt">${moneyShort(C.eff(s, t.cost, t.vatMode))}<small class="muted">${vatBoth(t.cost, t.vatMode)}</small></span></button></li>`;
    }).join('')}</ul>
    ${p.yearList.map(y => `
      <h4 class="group-title">${y.year}<span>${moneyShort(y.total)}</span></h4>
      <ul class="list card flush">${y.items.map(it => `<li><button class="row" data-mnt="${it.taskId}">
        <span class="grow"><b>${h(it.item)}</b><span class="muted small">${fmtMonth(it.due)} · ${h(it.category)}</span>
          <span class="mnt-tags">${it.overdue ? '<span class="chip expired">Overdue</span>' : ''}${basisChip(it)}${it.costBasis === 'INPUT' ? '<span class="chip ok">Partners’ figure</span>' : '<span class="chip soon">Estimate</span>'}</span></span>
        <span class="amt">${moneyShort(it.costDue)}<small class="muted">${it.vatMode === 'none' ? 'no VAT' : `${moneyShort(it.costDueIncl)} incl · ${moneyShort(it.costDueExcl)} excl`}</small>${inflate && Math.round(it.costDue) !== Math.round(it.cost) ? `<small class="muted">${moneyShort(it.cost)} today</small>` : ''}</span></button></li>`).join('')}</ul>`).join('')}
    <section class="card">
      <h3>Not in this plan</h3>
      <dl class="kv">${OUTSIDE_FORECAST.map(([a, b, c]) => `<dt>${h(a)}<span class="muted small block">${h(c)}</span></dt><dd>${h(b)}</dd>`).join('')}</dl>
      <div class="notice warn">${icon('alert')}<div><b>The plan assumes a CMP from 2030.</b> Without an adopted engine condition monitoring programme, the 12-year limit makes the engine overhaul (R700,000) due in 2030. That's an airworthiness requirement, not a financial choice.</div></div>
      <p class="muted small">Based on the ZS-MHV Maintenance Forecast (20 Dec 2026). Prices are Dec 2026 estimates excl VAT, not quotes, with no inflation added. Review them once a year. Oil changes are counted here, so the hourly running cost only includes oil top-ups.</p>
    </section>`;
  },
  mount(root, rerender) {
    document.querySelectorAll('[data-act="add-mnt"]').forEach(b => b.onclick = () => mntForm());
    root.querySelectorAll('[data-mnt]').forEach(b => b.onclick = () => mntForm(state.maintenance.find(x => x.id === b.dataset.mnt)));
    root.querySelector('[data-act="reserve"]')?.addEventListener('click', reserveForm);
  }
};

function reserveForm() {
  const { root, close } = openModal('Set aside for maintenance', `
    <form class="form">
      <label>Amount already saved for the maintenance plan<input type="number" inputmode="decimal" step="0.01" name="v" value="${h(state.running.maintenanceReserve)}"></label>
      <p class="muted small">This is the part of the ownership fund that is earmarked for maintenance. The monthly saving is worked out on top of it.</p>
      <div class="form-actions"><span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save</button></div>
    </form>`);
  const f = root.querySelector('form');
  f.onsubmit = async ev => { ev.preventDefault(); state.running.maintenanceReserve = n2(f.v.value); await save(); close(); };
}

export function mntForm(existing) {
  const isNew = !existing;
  const m = existing || { id: uid(), item: '', category: 'Component', cost: '', costBasis: 'EST', dateBasis: 'ASSUM', everyMonths: 12, everyHours: '', lastDone: '', baseHours: 0, baseDate: '', firstDue: '', startFrom: '', follows: '', includes: [], reserve: false, done: false, history: [], notes: '' };
  const freq = m.follows ? 'with' : (n2(m.everyMonths) && n2(m.everyHours) ? 'both' : n2(m.everyHours) ? 'hours' : n2(m.everyMonths) ? 'date' : 'once');
  const others = state.maintenance.filter(x => x.id !== m.id);
  const cats = ['MPI', 'Oil', 'CMP', 'Overhaul', 'Component', 'Compliance', 'Other'];
  const hist = (m.history || []).slice().reverse();
  const { root, close } = openModal(isNew ? 'Add maintenance task' : m.item.split(':')[0], `
    <form class="form">
      <label>Task<input name="item" value="${h(m.item)}" required placeholder="e.g. Oil change"></label>
      <div class="two">
        <label>Cost (today's price)<input type="number" inputmode="decimal" step="0.01" name="cost" value="${h(m.cost)}" required></label>
        <label>VAT${vatSel('vatMode', m.vatMode)}</label>
      </div>
      <label>Category<select name="category">${cats.map(c => `<option ${m.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      <div class="field-label">How often</div>
      <div class="seg freq-seg">${[['date', 'By date'], ['hours', 'By hours'], ['both', 'Both'], ['once', 'Once'], ['with', 'With another']].map(([v, l]) => `<button type="button" data-freq="${v}" class="${freq === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      <input type="hidden" name="freq" value="${freq}">
      <div class="two" data-show="date both"><label>Every (months)<input type="number" inputmode="numeric" min="1" name="everyMonths" value="${h(m.everyMonths)}"></label><span></span></div>
      <div class="two" data-show="hours both"><label>Every (flying hours)<input type="number" inputmode="decimal" min="1" name="everyHours" value="${h(m.everyHours)}"></label><span></span></div>
      <p class="muted small" data-show="both">Due at whichever comes first.</p>
      <label data-show="with">Done at the same time as<select name="follows"><option value="">Choose…</option>${others.map(o => `<option value="${o.id}" ${m.follows === o.id ? 'selected' : ''}>${h(o.item)}</option>`).join('')}</select></label>
      <div class="two" data-show="date hours both">
        <label>Last done<input type="date" name="lastDone" value="${h(m.lastDone)}"></label>
        <label>Next due by (optional)<input type="month" name="firstDue" value="${h(m.firstDue)}"></label>
      </div>
      <label data-show="once">Due<input type="month" name="firstDueOnce" value="${h(m.firstDue)}"></label>
      <div data-show="hours both">
        <label>Total time (tach) when last done<input type="number" inputmode="decimal" step="0.1" name="doneTT" value="${h(m.doneTT ?? '')}" placeholder="${(() => { const v = m.lastDone && C.totalTime(state, m.lastDone); return v ? v.tt + ' (from the last-done date)' : 'e.g. 1407.6'; })()}"></label>
        <div class="muted small" data-ttnote></div>
      </div>
      <label data-show="date hours both with">Doesn't start before (optional)<input type="month" name="startFrom" value="${h(m.startFrom)}"></label>
      <div data-show="date hours both"><div class="field-label">Doing this also counts as</div>
        <div class="check-list">${others.filter(o => !o.follows).map(o => `<label class="check"><input type="checkbox" name="inc-${o.id}" ${(m.includes || []).includes(o.id) ? 'checked' : ''}> ${h(o.item)}</label>`).join('')}</div></div>
      <label class="check"><input type="checkbox" name="reserve" ${m.reserve ? 'checked' : ''}> Paid from the hourly reserve (leave out of the monthly maintenance saving)</label>
      <div class="two">
        <label>Cost is<select name="costBasis"><option value="EST" ${m.costBasis !== 'INPUT' ? 'selected' : ''}>An estimate</option><option value="INPUT" ${m.costBasis === 'INPUT' ? 'selected' : ''}>Partners’ figure / quote</option></select></label>
        <label>Dates are<select name="dateBasis"><option value="ASSUM" ${m.dateBasis !== 'FACT' ? 'selected' : ''}>Assumed</option><option value="FACT" ${m.dateBasis === 'FACT' ? 'selected' : ''}>From the logbook</option></select></label>
      </div>
      <label>Notes<textarea name="notes" rows="2">${h(m.notes)}</textarea></label>
      ${isNew ? '' : `<div class="done-box"><div class="field-label">Record it as done</div><div class="two"><label>Date done<input type="date" data-donedate value="${todayISO()}"></label><label>Actual cost (optional)<input type="number" inputmode="decimal" data-donecost></label></div>
        <button type="button" class="btn" data-markdone>${icon('check')}<span>Mark done, restart the count</span></button>
        <p class="muted small">If you load the invoice as an expense, choose this task there and it's recorded automatically.</p>
        ${hist.length ? `<ul class="list compact">${hist.map(x => `<li class="row"><span class="grow">${fmtDate(x.date)}</span>${x.cost !== '' ? `<span class="amt">${moneyShort(x.cost)}</span>` : ''}</li>`).join('')}</ul>` : ''}</div>`}
      <div class="form-actions">${isNew ? '' : `<button type="button" class="btn danger ghost" data-del>${icon('trash')}<span>Delete</span></button>`}<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save</button></div>
    </form>`, { wide: true });
  const f = root.querySelector('form');
  bindVatHint(root, '[name="cost"]', '[name="vatMode"]');
  const ttNote = () => {
    const el = root.querySelector('[data-ttnote]'), now = C.totalTime(state); if (!el) return;
    const f = root.querySelector('form'), v = f.doneTT.value, at = v !== '' ? n2(v) : (f.lastDone.value && now ? C.totalTime(state, f.lastDone.value).tt : null);
    el.innerHTML = now && at != null ? `Aircraft is at <b>${now.tt} h</b> now, so <b>${Math.max(0, Math.round((now.tt - at) * 10) / 10)} h</b> flown since this was done. Leave blank to work it out from the last-done date.` : 'Enter the tach reading when it was done.';
  };
  root.querySelector('form').addEventListener('input', ttNote); ttNote();
  const show = () => root.querySelectorAll('[data-show]').forEach(el => { el.hidden = !el.dataset.show.split(' ').includes(f.freq.value); });
  root.querySelectorAll('[data-freq]').forEach(b => b.onclick = () => { f.freq.value = b.dataset.freq; root.querySelectorAll('[data-freq]').forEach(x => x.classList.toggle('on', x === b)); show(); });
  show();
  const collect = () => {
    const d = formData(f), fr = d.freq;
    const rec = { ...m, item: d.item, cost: n2(d.cost), vatMode: d.vatMode, category: d.category, costBasis: d.costBasis, dateBasis: d.dateBasis, notes: d.notes, reserve: !!d.reserve,
      everyMonths: ['date', 'both'].includes(fr) ? n2(d.everyMonths) || '' : '', everyHours: ['hours', 'both'].includes(fr) ? n2(d.everyHours) || '' : '',
      follows: fr === 'with' ? d.follows : '', firstDue: fr === 'once' ? d.firstDueOnce : (fr === 'with' ? '' : d.firstDue),
      lastDone: fr === 'once' || fr === 'with' ? m.lastDone : d.lastDone, startFrom: fr === 'once' ? '' : d.startFrom,
      doneTT: ['hours', 'both'].includes(fr) && d.doneTT !== '' ? n2(d.doneTT) : '', baseHours: 0, baseDate: d.lastDone || '',
      includes: ['date', 'hours', 'both'].includes(fr) ? others.filter(o => d['inc-' + o.id]).map(o => o.id) : [] };
    if (fr === 'once' && !rec.firstDue) { toast('Choose when it is due', 'bad'); return null; }
    if (fr === 'with' && !rec.follows) { toast('Choose the task it is done with', 'bad'); return null; }
    if (['date', 'both'].includes(fr) && !rec.everyMonths) { toast('Enter how many months', 'bad'); return null; }
    if (['hours', 'both'].includes(fr) && !rec.everyHours) { toast('Enter how many hours', 'bad'); return null; }
    return rec;
  };
  const put = rec => { const i = state.maintenance.findIndex(x => x.id === rec.id); if (i < 0) state.maintenance.push(rec); else state.maintenance[i] = rec; };
  f.onsubmit = async ev => { ev.preventDefault(); const rec = collect(); if (!rec) return; put(rec); await save(); close(); toast('Saved · plan updated', 'good'); };
  root.querySelector('[data-markdone]')?.addEventListener('click', async () => {
    const rec = collect(); if (!rec) return;
    const date = root.querySelector('[data-donedate]').value || todayISO(), cost = root.querySelector('[data-donecost]').value;
    put(rec);
    const msgs = completeItem(rec, date, { cost: cost === '' ? '' : n2(cost) });
    await save(); close(); toast(`${rec.item.split(':')[0]} done · ${msgs.join(' · ')}`, 'good');
  });
  root.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (!(await confirmBox(`Delete “${m.item}” from the plan?`))) return;
    state.maintenance = state.maintenance.filter(x => x.id !== m.id);
    for (const x of state.maintenance) { if (x.follows === m.id) x.follows = ''; x.includes = (x.includes || []).filter(id => id !== m.id); }
    await save(); close();
  });
}

// ======================================================= COST PER FLYING HOUR
export const running = {
  title: 'Cost per flying hour',
  action: `<button class="btn primary" data-act="prices">${icon('edit')}<span>Update prices</span></button>`,
  render() {
    const s = state, r = s.running, rc = C.runningCost(s), eng = C.engineStatus(s);
    const flyingPerHour = n2(s.settings.coveredHoursPerMonth) ? n2(s.settings.flyingPerPartner) / n2(s.settings.coveredHoursPerMonth) : 0;
    const gap = rc.rate - rc.direct;
    return `
    <div class="grid">
      <section class="card">
        <h3>Running cost per hour <span class="muted small">(${vatBasis()})</span></h3>
        <div class="big-num">${money(rc.direct, { dec: 0 })}<small class="muted"> / hour</small></div>
        <p class="muted small">Fuel, oil and the engine overhaul reserve. These costs come from flying the aircraft.</p>
        <dl class="kv">
          <dt>Fuel <span class="muted small block">${n2(r.fuelBurnLph)} L/h × avgas ${vatBoth(r.avgasPerL, r.avgasVat, { dec: 2 })} per litre</span></dt><dd>${money(rc.fuel, { dec: 0 })}</dd>
          <dt>Oil top-ups <span class="muted small block">${n2(r.oilLph)} L/h × oil ${vatBoth(r.oilPerL, r.oilVat, { dec: 2 })} per litre</span></dt><dd>${money(rc.oil, { dec: 0 })}</dd>
          ${rc.reserves.map(x => `<dt>${h(x.name)} <span class="muted small block">${vatBoth(x.cost, x.vatMode)} ÷ ${Math.round(x.hours).toLocaleString('en-ZA')} h${x.id === 'res-engine' && x.hours !== n2(x.intervalHours) ? ' left on the engine' : ''}</span></dt><dd>${money(x.perHour, { dec: 0 })}</dd>`).join('')}
          <dt class="total">Running cost per hour</dt><dd class="total">${money(rc.direct, { dec: 0 })}</dd>
          <dt>+ Maintenance plan <span class="muted small block">${moneyShort(rc.maintYear)} a year ÷ ${rc.hpy} h</span></dt><dd>${money(rc.maintPerHour, { dec: 0 })}</dd>
          <dt>+ Fixed costs <span class="muted small block">insurance, hangar etc. ${moneyShort(rc.fixedYear)} a year ÷ ${rc.hpy} h</span></dt><dd>${money(rc.fixedPerHour, { dec: 0 })}</dd>
          <dt class="total">Full cost per hour (excl. loan, ${vatBasis()})</dt><dd class="total">${money(rc.allIn, { dec: 0 })}</dd>
        </dl>
        <p class="muted small">Prices last updated ${fmtDate(r.pricesUpdated)}. Based on ${rc.hpy} hours a year${(() => { const a = C.actualRate(state); return a ? `; actually flown so far: ${a.perYear} h a year${a.rough ? ' (too early to rely on)' : ''}` : ''; })()}.</p>
      </section>
      <section class="card">
        <h3>Compared with what partners pay</h3>
        <dl class="kv big">
          <dt>Extra-hour rate charged</dt><dd>${money(rc.rate, { dec: 0 })} / h</dd>
          <dt>Running cost</dt><dd>${money(rc.direct, { dec: 0 })} / h</dd>
          <dt class="total">${gap >= 0 ? 'Margin per hour' : 'Shortfall per hour'}</dt><dd class="total ${gap >= 0 ? 'pos' : 'neg'}">${money(Math.abs(gap), { dec: 0 })}</dd>
        </dl>
        <p class="muted small">Each partner's ${moneyShort(s.settings.flyingPerPartner)} flying contribution covers ${n2(s.settings.coveredHoursPerMonth)} h a month, which is ${moneyShort(flyingPerHour)} per hour.${flyingPerHour < rc.direct ? ` That is <b class="neg">${moneyShort(rc.direct - flyingPerHour)} less</b> than the running cost.` : ''}</p>
        <div class="btn-row"><button class="btn primary" data-act="editrate">${icon('edit')}<span>Change extra-hour rate</span></button>${Math.abs(gap) >= 1 ? `<button class="btn" data-act="setrate">Use running cost: ${moneyShort(Math.ceil(rc.direct / 50) * 50)}</button>` : ''}</div>
      </section>
      <section class="card">
        <h3>Engine hours</h3>
        <div class="stat-row">
          <div><span class="muted">Since overhaul</span><b>${eng.smoh.toLocaleString('en-ZA')} h</b></div>
          <div><span class="muted">To ${eng.tbo.toLocaleString('en-ZA')} h TBO</span><b>${eng.left.toLocaleString('en-ZA')} h</b></div>
          <div><span class="muted">Overhaul about</span><b>${eng.dueDate ? new Date(eng.dueDate).getFullYear() : '—'}</b></div>
        </div>
        <p class="muted small">${eng.tt ? `Total time ${eng.tt.tt} h now, minus ${eng.doneTT} h at the last overhaul.` : ''} At ${rc.hpy} h a year that is ${isFinite(eng.yearsLeft) ? fmtDuration(eng.yearsLeft * 12) : '—'} away. TBO assumes a CMP is in place.</p>
        <button class="btn small ghost" data-act="engine">${icon('edit')}<span>Edit engine overhaul</span></button>
      </section>
      <section class="card">
        <h3>Yearly price review</h3>
        <p class="muted small">All costs use today's estimates. No inflation is added. Once a year, update each price with new estimates (avgas, oil, the maintenance tasks, the engine reserve), or raise them all by one percentage. Last updated ${fmtDate(r.pricesUpdated)}.</p>
        <div class="btn-row">
          <button class="btn primary" data-act="prices">${icon('edit')}<span>Update prices</span></button>
          <button class="btn" data-act="inflate">Raise all prices by a %</button>
          <a class="btn" href="#/maintenance">Maintenance task prices</a>
        </div>
      </section>
    </div>`;
  },
  mount(root) {
    document.querySelectorAll('[data-act="prices"]').forEach(b => b.onclick = pricesForm);
    root.querySelector('[data-act="engine"]')?.addEventListener('click', () => mntForm(state.maintenance.find(t => t.id === 'mnt-engine')));
    root.querySelector('[data-act="editrate"]')?.addEventListener('click', () => rateForm());
    root.querySelector('[data-act="setrate"]')?.addEventListener('click', () => rateForm(Math.ceil(C.runningCost(state).direct / 50) * 50));
    root.querySelector('[data-act="inflate"]')?.addEventListener('click', inflateAll);
  }
};

function pricesForm() {
  const r = state.running;
  const res = r.reserves.map(x => ({ ...x }));
  const resRow = x => `<div class="res-row" data-res="${x.id}"><input data-n value="${h(x.name)}" placeholder="Reserve (e.g. Engine overhaul)"><input data-c type="number" inputmode="decimal" value="${h(x.cost)}" placeholder="Cost R"><input data-i type="number" inputmode="decimal" value="${h(x.intervalHours)}" placeholder="Every h"><select data-v class="vat-sel">${C.VAT_MODES.map(([v, l]) => `<option value="${v}" ${(x.vatMode || 'incl') === v ? 'selected' : ''}>${l}</option>`).join('')}</select><button type="button" class="icon-btn" data-rm aria-label="Remove">${icon('trash')}</button></div>`;
  const { root, close } = openModal('Update prices', `
    <form class="form">
      <div class="two">
        <label>Avgas price (R per litre)<input type="number" inputmode="decimal" step="0.01" name="avgasPerL" value="${h(r.avgasPerL)}" required></label>
        <label>Avgas price is${vatSel('avgasVat', r.avgasVat)}</label>
      </div>
      <div class="two">
        <label>Fuel burn (litres per hour)<input type="number" inputmode="decimal" step="0.1" name="fuelBurnLph" value="${h(r.fuelBurnLph)}" required></label>
      </div>
      <p class="muted small">The POH's 75% cruise is about 9.5 US gal/h (36 L/h). Aerobatic flying usually burns more, so use your own average from the fuel slips.</p>
      <div class="two">
        <label>Oil price (R per litre)<input type="number" inputmode="decimal" step="0.01" name="oilPerL" value="${h(r.oilPerL)}"></label>
        <label>Oil price is${vatSel('oilVat', r.oilVat)}</label>
      </div>
      <div class="two">
        <label>Oil top-up (litres per hour)<input type="number" inputmode="decimal" step="0.01" name="oilLph" value="${h(r.oilLph)}"></label>
      </div>
      <div class="field-label">Reserves set aside per flying hour (cost ÷ hours between)</div>
      <div data-reslist>${res.map(resRow).join('')}</div>
      <button type="button" class="btn small" data-addres>${icon('plus')}<span>Add reserve</span></button>
      <div class="two">
        <label>Hours flown a year<input type="number" inputmode="decimal" name="hoursPerYear" value="${h(r.hoursPerYear)}" required></label>
        <div class="rate-actual"><p class="muted small">${(() => { const a = C.actualRate(state); return a ? `Actually flown: <b>${a.perYear} h a year</b> (${a.hours} h since ${fmtDate(a.since)}${a.rough ? ', too short to be reliable yet' : ''}).` : 'No flights logged in the last 12 months yet.'; })()}</p>${C.actualRate(state) ? `<button type="button" class="btn small" data-userate="${C.actualRate(state).perYear}">Use ${C.actualRate(state).perYear} h</button>` : ''}</div>
      </div>
      <div class="form-actions"><span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save</button></div>
    </form>`, { wide: true });
  root.querySelector('[data-userate]')?.addEventListener('click', ev => { root.querySelector('[name="hoursPerYear"]').value = ev.currentTarget.dataset.userate; });
  bindVatHint(root, '[name="avgasPerL"]', '[name="avgasVat"]'); bindVatHint(root, '[name="oilPerL"]', '[name="oilVat"]');
  const list = root.querySelector('[data-reslist]');
  const bind = () => list.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => b.closest('.res-row').remove());
  bind();
  root.querySelector('[data-addres]').onclick = () => { list.insertAdjacentHTML('beforeend', resRow({ id: uid(), name: '', cost: '', intervalHours: '' })); bind(); };
  const f = root.querySelector('form');
  f.onsubmit = async ev => {
    ev.preventDefault();
    const d = formData(f);
    const reserves = [...list.querySelectorAll('.res-row')].map(el => ({ id: el.dataset.res, name: el.querySelector('[data-n]').value.trim(), cost: n2(el.querySelector('[data-c]').value), intervalHours: n2(el.querySelector('[data-i]').value), vatMode: el.querySelector('[data-v]').value })).filter(x => x.name || x.cost);
    for (const k of ['avgasPerL', 'fuelBurnLph', 'oilPerL', 'oilLph', 'hoursPerYear']) r[k] = n2(d[k]);
    r.avgasVat = d.avgasVat; r.oilVat = d.oilVat;
    r.reserves = reserves; r.pricesUpdated = todayISO();
    await save(); close(); toast('Prices updated', 'good');
  };
}

function inflateAll() {
  const r = state.running;
  const { root, close } = openModal('Raise all prices', `<form class="form">
    <p class="muted small">For the yearly review: raises the avgas and oil prices, the reserve costs and every open maintenance task by the same percentage. Prices you have new estimates for are better updated one by one.</p>
    <label>Increase (%)<input type="number" inputmode="decimal" step="0.1" name="pct" value="${h(r.inflationPct ?? 6)}" required></label>
    <div class="form-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Raise prices</button></div></form>`);
  root.querySelector('form').onsubmit = async ev => {
    ev.preventDefault();
    const pct = n2(ev.target.pct.value), f = 1 + pct / 100, r2 = v => Math.round(n2(v) * f * 100) / 100;
    r.inflationPct = pct;
    r.avgasPerL = r2(r.avgasPerL); r.oilPerL = r2(r.oilPerL);
    r.reserves.forEach(x => x.cost = Math.round(n2(x.cost) * f));
    state.maintenance.forEach(m => { if (!m.done) m.cost = Math.round(n2(m.cost) * f); });
    r.pricesUpdated = todayISO();
    await save(); close(); toast(`Prices up ${pct}%`, 'good');
  };
}
