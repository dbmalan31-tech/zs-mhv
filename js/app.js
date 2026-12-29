import { load, onChange, state, pref } from './store.js';
import { icon, h, toast } from './ui.js';
import * as M from './views-money.js';
import * as D from './views-docs.js';
import * as S from './views-settings.js';
import * as O from './views-ops.js';
import * as X from './views-extra.js';
import { convert_ } from './views-convert.js';
import { activity } from './views-activity.js';
import { exportView } from './views-export.js';
import { docStatus, openSnags } from './calc.js';
import { initSync, onSyncStatus, syncNow, syncStatus } from './sync.js';

const routes = {
  home: M.home, expenses: M.expenses, account: M.account, flights: M.flights, statements: M.statements, export: exportView, budget: M.budget, goals: M.goals, loan: M.loan, maintenance: O.maintenance, running: O.running,
  documents: D.documents, files: D.files, reference: D.reference, more: S.more, settings: S.settings,
  snags: X.snags, bookings: X.bookings, wb: X.wb, convert: convert_, activity
};

// Sidebar (desktop) and tab bar (phone)
const NAV = [
  ['home', 'home', 'Overview'], ['flights', 'plane', 'Flying hours'], ['statements', 'receipt', 'Statements'], ['bookings', 'clock', 'Bookings'], ['snags', 'alert', 'Snag list'], ['wb', 'wbenv', 'Weight & balance'], ['convert', 'swap', 'Converter'], ['expenses', 'receipt', 'Expenses'], ['account', 'wallet', 'Account'],
  ['budget', 'chart', 'Budget'], ['goals', 'target', 'Savings & future'], ['maintenance', 'wrench', 'Maintenance plan'], ['running', 'gauge', 'Cost per hour'], ['loan', 'bank', 'Loans'],
  ['documents', 'doc', 'Documents'], ['files', 'folder', 'All files'], ['reference', 'book', 'Quick reference'], ['settings', 'gear', 'Settings']
];
const TABS = [['home', 'home', 'Home'], ['flights', 'plane', 'Flying'], ['expenses', 'receipt', 'Expenses'], ['reference', 'book', 'Quick ref'], ['more', 'more', 'More']];
const TAB_NAMES = TABS.map(t => t[0]);
const MORE_CHILDREN = Object.keys(routes).filter(r => !TAB_NAMES.includes(r));

function parseHash() {
  const [path, qs] = (location.hash.replace(/^#\/?/, '') || 'home').split('?');
  return { name: routes[path] ? path : 'home', params: Object.fromEntries(new URLSearchParams(qs || '')) };
}

function shell() {
  document.getElementById('app').innerHTML = `
    <aside class="sidebar">
      <div class="brand"><span class="brand-mark"><img src="icons/icon.svg" alt="" width="40" height="40"></span><div><b data-reg>${h(state.settings.aircraft)}</b><span>Super Decathlon</span></div></div>
      <nav>${NAV.map(([r, ic, l]) => `<a href="#/${r}" data-nav="${r}">${icon(ic)}<span>${l}</span><i class="badge" data-badge="${r}"></i></a>`).join('')}</nav>
      <button class="side-foot" data-sync-pill><span class="net-dot"></span><span data-net>Online</span></button>
    </aside>
    <div class="main">
      <header class="topbar">
        <button class="icon-btn back" data-back aria-label="Back" hidden>${icon('back')}</button>
        <h1 data-title></h1>
        <button class="icon-btn search-btn" data-search aria-label="Search">${icon('search')}</button>
        <button class="sync-pill" data-sync-pill aria-label="Sync status"></button>
        <div class="top-actions" data-actions></div>
      </header>
      <main id="view" tabindex="-1"></main>
    </div>
    <nav class="tabbar">${TABS.map(([r, ic, l]) => `<a href="#/${r}" data-tab="${r}">${icon(ic)}<span>${l}</span><i class="badge" data-badge="${r}"></i></a>`).join('')}</nav>`;
  document.querySelector('[data-back]').onclick = () => { if (history.length > 1 && sessionStorage.getItem('mhv-nav')) history.back(); else location.hash = '#/more'; };
  document.querySelector('[data-search]').onclick = () => X.openSearch();
  document.addEventListener('keydown', e => { if (e.key === '/' && !e.target.closest('input,textarea,select') && !document.body.classList.contains('modal-open')) { e.preventDefault(); X.openSearch(); } });
}

let renderToken = 0;
async function render() {
  const { name, params } = parseHash();
  const view = routes[name];
  const token = ++renderToken;
  const html = await view.render(params);
  if (token !== renderToken) return;
  const scroll = renderToken > 1 && render.lastName === name ? window.scrollY : 0;
  const title = typeof view.title === 'function' ? view.title(params) : view.title;
  document.body.classList.toggle('route-home', name === 'home');
  document.querySelector('[data-title]').textContent = name === 'home' ? `${state.settings.aircraft}` : title;
  document.querySelector('[data-actions]').innerHTML = (typeof view.action === 'function' ? view.action(params) : view.action) || '';
  document.querySelector('[data-back]').hidden = TAB_NAMES.includes(name);
  const root = document.getElementById('view');
  root.className = 'view view-' + name;
  root.innerHTML = html;
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === name));
  document.querySelectorAll('[data-tab]').forEach(a => a.classList.toggle('active', a.dataset.tab === name || (a.dataset.tab === 'more' && MORE_CHILDREN.includes(name))));
  document.body.classList.toggle('cockpit', pref('cockpit') === '1');
  if (render.lastName && render.lastName !== name) sessionStorage.setItem('mhv-nav', '1');
  document.querySelector('[data-reg]').textContent = state.settings.aircraft;
  document.title = `${title} · ${state.settings.aircraft}`;
  view.mount(root, render, params);
  if (name !== 'reference') D.keepAwake(false);
  updateBadges();
  if (render.lastName !== name) { window.scrollTo(0, 0); } else window.scrollTo(0, scroll);
  render.lastName = name;
}

function updateBadges() {
  const n = state.documents.filter(d => ['expired', 'soon'].includes(docStatus(d, state).code)).length;
  const sn = openSnags(state).length;
  const set = (k, v) => document.querySelectorAll(`[data-badge="${k}"]`).forEach(b => { b.textContent = v || ''; b.hidden = !v; });
  document.querySelectorAll('.badge').forEach(b => b.hidden = true);
  set('documents', n); set('snags', sn); set('more', n + sn);
}

function ago(ts) {
  if (!ts) return 'never';
  const m = Math.round((Date.now() - ts) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
}
function netStatus() {
  const on = navigator.onLine, st = syncStatus();
  document.body.classList.toggle('offline', !on);
  document.body.dataset.sync = st.state;
  const el = document.querySelector('[data-net]');
  if (el) el.textContent = st.state === 'off' ? (on ? 'Online · works offline too' : 'Offline · all features work')
    : st.state === 'syncing' ? st.text : st.state === 'error' ? 'Sync problem: tap to retry'
    : st.state === 'offline' ? 'Offline · will sync later' : `Synced ${ago(st.lastSync)}`;
  const pill = document.querySelector('.sync-pill');
  if (pill) {
    const lvl = st.state === 'off' ? 'none' : st.state === 'error' ? 'bad' : st.state === 'syncing' ? 'warn busy' : (!on || st.state === 'offline') ? 'warn' : 'ok';
    pill.className = 'sync-pill ' + st.state;
    pill.innerHTML = `<span class="sync-dot ${lvl}"></span>`;
    pill.title = el ? el.textContent : '';
    pill.setAttribute('aria-label', 'Sync: ' + pill.title);
  }
}

async function start() {
  await load();
  S.applyTheme();
  shell();
  onChange(render);
  window.addEventListener('hashchange', render);
  window.addEventListener('online', netStatus); window.addEventListener('offline', netStatus);
  document.querySelectorAll('[data-sync-pill]').forEach(b => b.onclick = () => X.syncSheet());
  onSyncStatus(st => { netStatus(); if (st.filesChanged && ['files', 'documents', 'reference'].includes(parseHash().name)) render(); });
  setInterval(netStatus, 30000);
  netStatus();
  await render();
  initSync();
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => { });
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && !new URLSearchParams(location.search).has('nosw')) {
    // A new version installs in the background and takes over at once (sw.js skipWaiting); reload once
    // when it does, so the new code and its data updates run. Look for updates whenever the app is reopened.
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      reloading = true;
      sessionStorage.setItem('mhv-updated', '1');
      location.reload();
    });
    if (sessionStorage.getItem('mhv-updated')) { sessionStorage.removeItem('mhv-updated'); toast('App updated to the latest version', 'good'); }
    navigator.serviceWorker.register('sw.js').then(reg => {
      reg.waiting?.postMessage?.('skip');
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => { }); });
    }).catch(err => console.warn('SW registration failed', err));
  }
}
start().catch(err => {
  console.error(err);
  document.getElementById('app').innerHTML = `<div class="fatal"><h2>Something went wrong starting the app</h2><p>${h(err.message)}</p><p>If you're using private browsing, switch it off. The app needs on-device storage.</p></div>`;
});
