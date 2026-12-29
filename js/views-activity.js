// Phones that sync, and who changed what. Every record carries _u (when), _by (the partner set on
// the phone that changed it) and _dev (that phone's id), so the change list is read straight from the data.
import { state, save, deviceId } from './store.js';
import { h, icon, money, fmtDate, fmtMonth, confirmBox, toast, emptyState } from './ui.js';

const partnerName = id => state.partners.find(p => p.id === id)?.name || '';
const devOf = id => (state.devices || []).find(d => d.id === id);
export const ago = ts => {
  if (!ts) return 'never';
  const m = Math.round((Date.now() - ts) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : m < 2880 ? 'yesterday' : `${Math.round(m / 1440)} days ago`;
};
const when = ts => new Date(ts).toLocaleString('en-ZA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export function whoLabel(by, dev) {
  const name = partnerName(by) || partnerName(devOf(dev)?.partnerId);
  if (name) return name;
  return dev ? (dev === deviceId() ? 'This phone (no name set)' : `${devOf(dev)?.model || 'A phone'} (no name set)`) : 'Unknown';
}

// ---------- phones ----------
export function phonesHTML() {
  const list = (state.devices || []).slice().sort((a, b) => (b.lastSync || 0) - (a.lastSync || 0));
  const me = deviceId();
  const stale = d => Date.now() - (d.lastSync || 0) > 14 * 864e5;
  return `<section class="card" id="phones">
    <header class="card-head"><h3>${icon('users')} Phones that sync</h3><a class="link" href="#/activity">Recent changes ${icon('chevron')}</a></header>
    ${list.length ? `<ul class="list compact">${list.map(d => `<li class="row">
      <span class="dot ${stale(d) ? 'soon' : 'ok'}"></span>
      <span class="grow"><b>${h(partnerName(d.partnerId) || 'No name set')}</b>${d.id === me ? ' <span class="chip">this phone</span>' : ''}<span class="muted small block">${h(d.model || 'Phone')} · first synced ${d.firstSeen ? fmtDate(new Date(d.firstSeen).toISOString().slice(0, 10)) : '—'}</span></span>
      <span class="phone-when"><b class="${stale(d) ? 'neg' : ''}">${ago(d.lastSync)}</b><span class="muted small">last sync</span></span>
      ${d.id === me ? '' : `<button class="icon-btn" data-rm-phone="${d.id}" aria-label="Remove ${h(partnerName(d.partnerId) || 'phone')} from the list">${icon('trash')}</button>`}
    </li>`).join('')}</ul>` : '<p class="muted">No phone has checked in yet. Each phone appears here after its next sync.</p>'}
    <p class="muted small">Each phone appears here after it syncs with this version of the app. The name is the one picked under “This phone belongs to”. A phone that has not synced for 2 weeks is marked. Removing an old phone only takes it off this list.</p>
  </section>`;
}
export function bindPhones(root) {
  root.querySelectorAll('[data-rm-phone]').forEach(b => b.onclick = async () => {
    if (!(await confirmBox('Remove this phone from the list? If it syncs again it comes back.', 'Remove'))) return;
    state.devices = state.devices.filter(d => d.id !== b.dataset.rmPhone); await save(); toast('Removed from the list');
  });
}

// ---------- what changed ----------
const p = id => partnerName(id) || '—';
const R = n => money(n, { dec: 0 });
const LABEL = {
  expenses: ['receipt', 'Expense', r => `${r.vendor || r.description || 'Expense'} · ${R(r.amount)} · ${fmtDate(r.date)}`, () => '#/expenses'],
  flights: ['plane', 'Flight', r => `${p(r.partnerId)} · ${Number(r.hours || 0).toFixed(1)} h · ${fmtDate(r.date)}${r.route ? ' · ' + r.route : ''}`, () => '#/flights'],
  deposits: ['wallet', 'Deposit', r => `${p(r.partnerId)} · ${R((Number(r.ownership) || 0) + (Number(r.flying) || 0))} · ${fmtDate(r.date)}`, () => '#/account'],
  bookings: ['clock', 'Booking', r => `${p(r.partnerId)} · ${fmtDate(r.date)}${r.start ? ' ' + r.start + '–' + (r.end || '') : ''}`, () => '#/bookings'],
  snags: ['alert', 'Snag', r => `${r.title || 'Snag'}${r.fixedDate ? ' · fixed' : ''}`, r => `#/snags?open=${r.id}`],
  documents: ['doc', 'Document', r => r.name, r => `#/documents?open=${r.id}`],
  maintenance: ['wrench', 'Maintenance item', r => r.item, () => '#/maintenance'],
  tach: ['gauge', 'Total time', r => `${r.tt} h · ${fmtDate(r.date)}`, () => '#/flights'],
  budget: ['chart', 'Budget item', r => `${r.name} · ${R(r.amount)}`, () => '#/budget'],
  goals: ['target', 'Savings goal', r => r.name, () => '#/goals'],
  loans: ['bank', 'Loan', r => r.name || r.lender || 'Loan', () => '#/loan'],
  loanShares: ['bank', 'Loan share paid', r => `${r.name || p(r.partnerId)} · ${R(r.amount)} · ${fmtMonth(r.month)}`, () => '#/loan'],
  loanPayments: ['bank', 'Loan payment', r => `${R(r.amount)} · ${fmtDate(r.date)}`, () => '#/loan'],
  partners: ['users', 'Partner', r => r.name, () => '#/settings'],
  categories: ['folder', 'Category', r => r.name, () => '#/settings'],
  refs: ['book', 'Quick reference', r => r.title, () => '#/reference']
};
const SINGLE = { settings: ['gear', 'Settings', '#/settings'], running: ['gauge', 'Prices & running costs', '#/running'], loan: ['bank', 'Loan details', '#/loan'] };

export function changes(s) {
  const out = [];
  for (const [c, [ic, kind, text, href]] of Object.entries(LABEL)) for (const r of s[c] || []) if (r._u) out.push({ u: r._u, by: r._by, dev: r._dev, ic, kind, text: text(r) || kind, href: href(r) });
  for (const [k, [ic, kind, href]] of Object.entries(SINGLE)) { const r = s[k]; if (r?._u) out.push({ u: r._u, by: r._by, dev: r._dev, ic, kind, text: kind, href }); }
  out.sort((a, b) => b.u - a.u);
  // many records changed in the same save (first set-up, an update of the app, a restore) show as one line
  const groups = [];
  for (const x of out) {
    const g = groups[groups.length - 1];
    if (g && g.u === x.u && g.by === x.by && g.dev === x.dev) g.items.push(x); else groups.push({ u: x.u, by: x.by, dev: x.dev, items: [x] });
  }
  return groups;
}

let shown = 60, filterBy = '';
export const activity = {
  title: 'Recent changes',
  render() {
    const s = state;
    let groups = changes(s);
    if (filterBy) groups = groups.filter(g => (g.by || devOf(g.dev)?.partnerId || '') === filterBy);
    const recorded = groups.filter(g => g.by || g.dev);
    const row = g => {
      const who = g.by || g.dev ? whoLabel(g.by, g.dev) : 'Before names were recorded';
      if (g.items.length > 3) {
        const kinds = [...new Set(g.items.map(i => i.kind))], one = kinds.length === 1;
        const title = `${g.items.length} ${one ? kinds[0].toLowerCase() + 's' : 'items'} changed together`;
        const sub = g.items.length > 15 ? 'In one go, for example the app set-up, an app update or a restore' : (one ? g.items.slice(0, 3).map(i => i.text).join(' · ') + (g.items.length > 3 ? ' …' : '') : kinds.slice(0, 4).join(', ') + (kinds.length > 4 ? '…' : ''));
        return `<li class="row"><span class="act-ic">${icon(one ? g.items[0].ic : 'sync')}</span><span class="grow"><b>${h(title)}</b><span class="muted small block">${h(sub)}</span></span><span class="act-who"><b>${h(who)}</b><span class="muted small">${when(g.u)}</span></span></li>`;
      }
      return g.items.map(i => `<li><a class="row" href="${i.href}"><span class="act-ic">${icon(i.ic)}</span><span class="grow"><b>${h(i.kind)}</b><span class="muted small block">${h(i.text)}</span></span><span class="act-who"><b>${h(who)}</b><span class="muted small">${when(i.u)}</span></span></a></li>`).join('');
    };
    return `
    <div class="filters"><label class="inline">Changed by <select data-by><option value="">Everyone</option>${s.partners.map(x => `<option value="${x.id}" ${filterBy === x.id ? 'selected' : ''}>${h(x.name)}</option>`).join('')}</select></label></div>
    ${groups.length ? `<ul class="list card flush act-list">${groups.slice(0, shown).map(row).join('')}</ul>
      ${groups.length > shown ? `<div class="form-actions"><button class="btn" data-more>Show more</button></div>` : ''}`
      : emptyState('No changes yet', filterBy ? 'Nothing changed by this partner yet.' : 'Changes appear here as partners add and edit things.')}
    <p class="muted small">Each line is the latest change to that item and who made it, by the name picked on their phone under “This phone belongs to”. Changes made before this version of the app show “Before names were recorded”. Deleted items are not listed.${recorded.length ? '' : ' Names start appearing from the next change on each phone.'}</p>`;
  },
  mount(root, rerender) {
    root.querySelector('[data-by]').onchange = e => { filterBy = e.target.value; shown = 60; rerender(); };
    root.querySelector('[data-more]')?.addEventListener('click', () => { shown += 60; rerender(); });
  }
};
