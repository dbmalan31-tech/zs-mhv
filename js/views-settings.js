import { state, save, uid, replaceState, freshDefaults, todayISO, pref } from './store.js';
import { getConfig, connect, disconnect, syncNow, makeCode, readCode, syncStatus } from './sync.js';
import { fileAll, filePut, fileClear } from './db.js';
import { h, toast, openModal, confirmBox, formData, icon, fileSize } from './ui.js';
import * as C from './calc.js';
import { phonesHTML, bindPhones } from './views-activity.js';

export const more = {
  title: 'More',
  render() {
    const item = (href, ic, title, sub) => `<li><a class="row" href="${href}">${icon(ic)}<span class="grow"><b>${title}</b><span class="muted small">${sub}</span></span>${icon('chevron')}</a></li>`;
    return `<ul class="list card flush menu">
      ${item('#/account', 'wallet', 'Account & contributions', 'Balance, partner payments, deposits')}
      ${item('#/statements', 'receipt', 'Monthly statements', 'Extra hours each partner owes, ready to send')}
      ${item('#/documents', 'doc', 'Documents', 'Certificates, licences, expiry dates')}
      ${item('#/bookings', 'clock', 'Bookings', 'Reserve the aircraft, see who has it')}
      ${item('#/snags', 'alert', 'Snag list', 'Defects, over-g and hard landings')}
      ${item('#/wb', 'wbenv', 'Weight & balance', 'Loading and CG envelope check')}
      ${item('#/convert', 'swap', 'Converter', 'Units, GPS positions, density altitude, crosswind')}
      ${item('#/budget', 'chart', 'Monthly budget', 'Fixed costs, edit names & amounts')}
      ${item('#/goals', 'target', 'Savings & future costs', 'Medium-term savings & big expenses ahead')}
      ${item('#/maintenance', 'wrench', 'Maintenance plan', '5-year forecast, what to save each month')}
      ${item('#/running', 'gauge', 'Cost per flying hour', 'Fuel, oil, engine reserve, prices')}
      ${item('#/loan', 'bank', 'Loans', 'Add, edit and track each loan')}
      ${item('#/export', 'download', 'Accounting export', 'Money in and out as Excel, CSV, PDF or slips')}
      ${item('#/files', 'folder', 'All files', 'Every slip & document uploaded')}
      ${item('#/activity', 'sync', 'Recent changes', 'Who changed what, and phones that sync')}
      ${item('#/settings', 'gear', 'Settings & backup', 'Partners, categories, contributions, backup')}
    </ul>`;
  },
  mount() {}
};

export const settings = {
  title: 'Settings & backup',
  async render() {
    const s = state.settings;
    const files = await fileAll();
    const size = files.reduce((a, f) => a + (f.size || 0), 0);
    let quota = '';
    try { const est = await navigator.storage.estimate(); quota = `${fileSize(est.usage || 0)} used of ~${fileSize(est.quota || 0)} available`; } catch { }
    const persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : false;
    return `
    <div class="grid">
    <section class="card">
      <h3>Aircraft & contributions</h3>
      <form class="form" data-form="settings">
        <div class="two"><label>Registration<input name="aircraft" value="${h(s.aircraft)}"></label><label>Currency symbol<input name="currency" value="${h(s.currency)}"></label></div>
        <div class="two"><label>Ownership amount per partner / month<input type="number" name="ownershipPerPartner" value="${h(s.ownershipPerPartner)}"></label><label>Flying amount per partner / month<input type="number" name="flyingPerPartner" value="${h(s.flyingPerPartner)}"></label></div>
        <div class="two"><label>Hours covered per partner / month<input type="number" step="0.1" name="coveredHoursPerMonth" value="${h(s.coveredHoursPerMonth)}"></label><label>Cost per extra hour (from this month)<input type="number" name="hourlyRate" value="${h(C.rateFor(state))}"></label></div>
        <div class="two"><label>Opening account balance<input type="number" step="0.01" name="openingBalance" value="${h(s.openingBalance)}"></label><label>Contributions started (month)<input type="month" name="startMonth" value="${h(s.startMonth)}"></label></div>
        <label class="check"><input type="checkbox" name="loanFromAccount" ${s.loanFromAccount ? 'checked' : ''}> Loan repayments are paid from this account</label>
        <div class="vat-setting">
          <label class="check"><input type="checkbox" name="vatRegistered" ${s.vatRegistered ? 'checked' : ''}> We are VAT registered</label>
          <label class="inline">VAT rate % <input type="number" step="0.1" name="vatRate" value="${h(s.vatRate ?? 15)}" style="width:80px"></label>
          <p class="muted small">While registered, the budget, maintenance plan, savings goals and cost per hour use prices <b>excl VAT</b>, because the VAT is claimed back. Untick this if the registration ends, and everything switches to incl VAT. Every price still shows both amounts.</p>
        </div>
        <div class="form-actions"><button class="btn primary">Save settings</button></div>
      </form>
    </section>
    <section class="card">
      <h3>Appearance <span class="muted small">(this phone only)</span></h3>
      <div class="seg" data-theme-seg>${[['auto', 'Match phone'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => `<button class="${(pref('theme') || 'auto') === v ? 'on' : ''}" data-th="${v}">${l}</button>`).join('')}</div>
      <label class="field-label" style="margin-top:12px">This phone belongs to (flights you log go under this name)</label>
      <select data-me-select><option value="">Not set</option>${state.partners.map(p => `<option value="${p.id}" ${pref('me') === p.id ? 'selected' : ''}>${h(p.name)}</option>`).join('')}</select>
      <h3>Partners</h3>
      <form class="form" data-form="partners">
        ${state.partners.map((p, i) => `<label>Partner ${i + 1}<div class="input-row"><input data-pid="${p.id}" value="${h(p.name)}" required>${state.partners.length > 1 ? `<button type="button" class="icon-btn" data-rmp="${p.id}" aria-label="Remove">${icon('trash')}</button>` : ''}</div></label>`).join('')}
        <div class="form-actions"><button type="button" class="btn ghost" data-addp>${icon('plus')}<span>Add partner</span></button><span class="grow"></span><button class="btn primary">Save partners</button></div>
      </form>
    </section>
    </div>
    <section class="card">
      <h3>Expense categories</h3>
      <p class="muted small">Keywords help the slip reader choose the category. Separate them with commas. The fund setting decides whether the category is paid from the ownership or the flying money.</p>
      <form class="form" data-form="cats">
        <div class="cat-edit-list">${state.categories.map(catRow).join('')}</div>
        <div class="form-actions"><button type="button" class="btn ghost" data-addc>${icon('plus')}<span>Add category</span></button><span class="grow"></span><button class="btn primary">Save categories</button></div>
      </form>
    </section>
    ${await syncSection()}
    <section class="card">
      <h3>Backup</h3>
      <p>Every phone keeps a full copy of the data, so the app works with no signal. With sync switched on, Google Drive also keeps a daily copy. You can download a backup file here as well.</p>
      <p class="muted small">${files.length} files (${fileSize(size)}) · ${quota}${persisted ? ' · storage protected from automatic clean-up' : ''}</p>
      <div class="form-actions wrap">
        <button class="btn primary" data-backup>${icon('download')}<span>Download full backup</span></button>
        <label class="btn">${icon('upload')}<span>Restore from backup</span><input type="file" accept="application/json,.json" hidden data-restore></label>
        <label class="btn">${icon('upload')}<span>Import documents</span><input type="file" accept="application/json,.json" hidden data-docpack></label>
        <button class="btn danger ghost" data-reset>${icon('trash')}<span>Erase everything</span></button>
      </div>
      ${state.lastBackup ? `<p class="muted small">Last backup: ${new Date(state.lastBackup).toLocaleString('en-ZA')}</p>` : '<p class="muted small">No backup downloaded yet.</p>'}
    </section>
    <section class="card">
      <h3>Install on iPhone</h3>
      <ol class="steps"><li>Open this app in <b>Safari</b>.</li><li>Tap the <b>Share</b> button.</li><li>Choose <b>Add to Home Screen</b>.</li><li>Open it from the home screen icon. Once opened, it works with no signal at all.</li></ol>
    </section>`;
  },
  mount(root, rerender) {
    root.querySelector('[data-form="settings"]').onsubmit = async ev => {
      ev.preventDefault();
      const before = C.rateFor(state), d = formData(ev.target);
      Object.assign(state.settings, d);
      if (Number(d.hourlyRate) !== before) {   // a change in Settings applies from this month on
        const mk = new Date().toISOString().slice(0, 7);
        let hist = state.settings.rateHistory?.length ? state.settings.rateHistory : [{ from: '2000-01', rate: before }];
        state.settings.rateHistory = hist.filter(r => r.from !== mk).concat({ from: mk, rate: Number(d.hourlyRate) });
      }
      await save(); toast('Settings saved', 'good');
    };
    root.querySelector('[data-me-select]')?.addEventListener('change', e => { pref('me', e.target.value); toast(e.target.value ? 'Saved for this phone' : 'Cleared', 'good'); });
    root.querySelectorAll('[data-th]').forEach(b => b.onclick = () => { pref('theme', b.dataset.th); applyTheme(); rerender(); });
    mountSync(root, rerender);
    const pf = root.querySelector('[data-form="partners"]');
    pf.onsubmit = async ev => {
      ev.preventDefault();
      pf.querySelectorAll('[data-pid]').forEach(i => {
        const p = state.partners.find(x => x.id === i.dataset.pid);
        if (p) {
          const old = p.name; p.name = i.value.trim() || old;
          if (old !== p.name) state.documents.forEach(d => { if (d.partnerId === p.id) d.name = d.name.replace(old, p.name); });
        } else state.partners.push({ id: i.dataset.pid, name: i.value.trim() });
      });
      await save(); toast('Partners saved', 'good');
    };
    root.querySelector('[data-addp]').onclick = () => {
      const id = uid();
      pf.querySelector('.form-actions').insertAdjacentHTML('beforebegin', `<label>New partner<div class="input-row"><input data-pid="${id}" required placeholder="Name"></div></label>`);
    };
    root.querySelectorAll('[data-rmp]').forEach(b => b.onclick = async () => {
      const p = state.partners.find(x => x.id === b.dataset.rmp);
      if (!(await confirmBox(`Remove ${p.name}? Their past deposits and flights stay in the records.`, 'Remove'))) return;
      state.partners = state.partners.filter(x => x.id !== p.id); await save();
    });
    const cf = root.querySelector('[data-form="cats"]');
    root.querySelector('[data-addc]').onclick = () => cf.querySelector('.cat-edit-list').insertAdjacentHTML('beforeend', catRow({ id: uid(), name: '', fund: 'ownership', color: '#6b7785', keywords: [] }));
    cf.addEventListener('click', async e => {
      const b = e.target.closest('[data-rmc]'); if (!b) return;
      const id = b.dataset.rmc, used = state.expenses.filter(x => x.categoryId === id).length;
      if (used) return toast(`In use by ${used} expense(s). Reassign them first.`, 'bad');
      b.closest('.cat-edit').remove();
    });
    cf.onsubmit = async ev => {
      ev.preventDefault();
      state.categories = [...cf.querySelectorAll('.cat-edit')].map(el => ({
        id: el.dataset.cid, name: el.querySelector('[data-cn]').value.trim(), fund: el.querySelector('[data-cf]').value,
        color: el.querySelector('[data-cc]').value, keywords: el.querySelector('[data-ck]').value.split(',').map(k => k.trim().toLowerCase()).filter(Boolean)
      })).filter(c => c.name);
      await save(); toast('Categories saved', 'good');
    };
    root.querySelector('[data-backup]').onclick = backup;
    root.querySelector('[data-restore]').onchange = e => restore(e.target.files[0]);
    root.querySelector('[data-docpack]').onchange = e => importDocPack(e.target.files[0]);
    root.querySelector('[data-reset]').onclick = async () => {
      if (!(await confirmBox('Erase ALL expenses, documents, files and settings on this device? This cannot be undone. Download a backup first.', 'Erase everything'))) return;
      await fileClear(); await replaceState(freshDefaults()); toast('All data erased');
    };
  }
};
const catRow = c => `<div class="cat-edit" data-cid="${c.id}">
  <input type="color" value="${h(c.color)}" data-cc aria-label="Colour">
  <input value="${h(c.name)}" data-cn placeholder="Category name" aria-label="Name">
  <select data-cf aria-label="Fund"><option value="ownership" ${c.fund === 'ownership' ? 'selected' : ''}>Ownership fund</option><option value="flying" ${c.fund === 'flying' ? 'selected' : ''}>Flying fund</option></select>
  <input value="${h((c.keywords || []).join(', '))}" data-ck placeholder="keywords, for, slip, reading" aria-label="Keywords" class="kw">
  <button type="button" class="icon-btn" data-rmc="${c.id}" aria-label="Delete category">${icon('trash')}</button></div>`;

const toB64 = blob => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });

export async function backup() {
  toast('Preparing backup…');
  const files = await fileAll();
  const out = { app: 'mhv-tracker', version: 1, exportedAt: new Date().toISOString(), state, files: [] };
  for (const f of files) { const { blob, ...meta } = f; out.files.push({ ...meta, data: await toB64(blob) }); }
  state.lastBackup = out.exportedAt;
  await save();
  const blob = new Blob([JSON.stringify(out)], { type: 'application/json' });
  const name = `${state.settings.aircraft}-backup-${todayISO()}.json`;
  const file = new File([blob], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] }) && /iphone|ipad|android/i.test(navigator.userAgent)) {
    try { await navigator.share({ files: [file], title: name }); pref('lastBackup', String(Date.now())); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  pref('lastBackup', String(Date.now()));
}

// A document pack adds scanned documents (with their numbers and dates) to the Documents list.
// Nothing else is touched, and importing the same pack twice doesn't add the files twice.
async function importDocPack(file) {
  if (!file) return;
  let pack;
  try { pack = JSON.parse(await file.text()); } catch { return toast('That file is not a valid document pack', 'bad'); }
  if (pack.app !== 'mhv-tracker' || pack.kind !== 'docpack') return toast('That file is not a document pack for this app', 'bad');
  const nFiles = pack.docs.reduce((a, d) => a + (d.files || []).length, 0);
  if (!(await confirmBox(`Add ${nFiles} files to ${pack.docs.length} documents? Document numbers and dates are filled in from the pack. Nothing else changes.`, 'Import'))) return;
  toast('Importing documents…');
  const existing = new Map((await fileAll()).map(f => [f.id, f]));
  let added = 0, created = 0;
  for (const p of pack.docs) {
    let d = state.documents.find(x => x.id === p.id) || (p.create && state.documents.find(x => x.name === p.create.name));
    if (!d) {
      if (!p.create) continue;
      d = { id: p.id, name: p.create.name, group: p.create.group || 'Aircraft', number: '', issueDate: '', expiryDate: '', remindDays: 0, notes: '', fileIds: [] };
      state.documents.push(d); created++;
    }
    for (const k of ['number', 'issueDate', 'expiryDate', 'remindDays', 'expiryTT', 'remindHours']) if (p.set?.[k] !== undefined && p.set[k] !== '') d[k] = p.set[k];
    if (p.set?.notes && !(d.notes || '').includes(p.set.notes)) d.notes = d.notes ? d.notes + '\n' + p.set.notes : p.set.notes;
    d.fileIds ||= [];
    const have = new Set(d.fileIds.map(id => existing.get(id)?.name).filter(Boolean));
    for (const f of p.files || []) {
      if (have.has(f.name)) continue;
      const blob = await (await fetch(f.data)).blob();
      const rec = { id: uid(), name: f.name, type: f.type, size: blob.size, blob, kind: 'document', ref: { type: 'document', id: d.id }, createdAt: new Date().toISOString() };
      await filePut(rec); d.fileIds.push(rec.id); added++;
    }
    d.updatedAt = new Date().toISOString();
  }
  await save();
  toast(`Imported ${added} files${created ? `, ${created} new documents` : ''}`, 'good');
}

async function restore(file) {
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch { return toast('That file is not a valid backup', 'bad'); }
  if (data.app !== 'mhv-tracker' || !data.state) return toast('That file is not a backup from this app', 'bad');
  if (!(await confirmBox(`Replace everything on this device with the backup from ${new Date(data.exportedAt).toLocaleString('en-ZA')} (${data.files.length} files)?`, 'Restore', true))) return;
  await fileClear();
  for (const f of data.files) {
    const { data: url, ...meta } = f;
    const blob = await (await fetch(url)).blob();
    await filePut({ ...meta, blob });
  }
  await replaceState(data.state);
  applyTheme();
  toast('Backup restored', 'good');
}

export function applyTheme() {
  const t = pref('cockpit') === '1' ? 'dark' : (pref('theme') || 'auto');
  document.documentElement.dataset.theme = t === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', document.documentElement.dataset.theme === 'dark' ? '#0b1020' : '#1b2448');
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme());

// ---------------------------------------------------------------- sync settings
async function syncSection() {
  const cfg = await getConfig();
  const st = syncStatus();
  if (!cfg?.url) return `
    <section class="card" id="sync">
      <h3>${icon('sync')} Share data between partners (free)</h3>
      <p>Sync keeps all 4 phones up to date and saves every slip in a Google Drive folder. It is free and uses one partner's Google account.</p>
      <details class="howto"><summary><b>First partner: set up the sync (about 5 minutes, once)</b></summary>
        <ol class="steps">
          <li>On a computer, go to <b>script.google.com</b> and click <b>New project</b>.</li>
          <li>Delete what's there and paste in the code from <b>sync/Code.gs</b> (in the project folder, next to <b>app</b>).</li>
          <li>On the first line, change <code>CHANGE-ME-to-a-long-secret-phrase</code> to your own secret phrase, then click Save.</li>
          <li>Click <b>Deploy → New deployment</b>, choose type <b>Web app</b>, set <b>Execute as: Me</b> and <b>Who has access: Anyone</b>, then click <b>Deploy</b> and allow access.</li>
          <li>Copy the <b>Web app URL</b> and paste it below together with the secret phrase.</li>
        </ol></details>
      <form class="form" data-form="sync">
        <label>Web app URL<input name="url" type="url" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off"></label>
        <label>Secret phrase<input name="key" type="password" autocomplete="off"></label>
        <div class="form-actions"><button class="btn primary">${icon('sync')}<span>Connect</span></button></div>
      </form>
      <p class="muted small">Other partners: paste the sync code you were sent instead.</p>
      <form class="form" data-form="code">
        <div class="input-row"><input name="code" placeholder="MHV1.…" autocomplete="off" aria-label="Sync code"><button class="btn">Join</button></div>
      </form>
    </section>`;
  const when = cfg.lastSync ? new Date(cfg.lastSync).toLocaleString('en-ZA', { dateStyle: 'medium', timeStyle: 'short' }) : 'never';
  return `
    <section class="card" id="sync">
      <h3>${icon('sync')} Sync between partners</h3>
      <div class="notice ${st.state === 'error' ? 'warn' : 'ok'}">${icon(st.state === 'error' ? 'alert' : 'check')}<div><b>${st.state === 'error' ? 'Sync problem: ' + h(st.text) : st.state === 'offline' ? 'Offline: changes will sync when you have signal' : 'Connected'}</b><br><span class="small">Last synced: ${when}. The app syncs on its own whenever it is opened or something changes.</span></div></div>
      <div class="form-actions wrap">
        <button class="btn primary" data-sync-now>${icon('sync')}<span>Sync now</span></button>
        <button class="btn" data-share-code>${icon('users')}<span>Send sync code to a partner</span></button>
        ${cfg.folderUrl ? `<a class="btn ghost" href="${h(cfg.folderUrl)}" target="_blank" rel="noopener">${icon('folder')}<span>Open Google Drive folder</span></a>` : ''}
        <button class="btn danger ghost" data-disconnect>Disconnect this phone</button>
      </div>
      <p class="muted small">The sync code includes the secret phrase, so only send it to your partners.</p>
    </section>
    ${phonesHTML()}`;
}

function mountSync(root, rerender) {
  bindPhones(root);
  const run = async (url, key, btn) => {
    btn.disabled = true; const old = btn.innerHTML; btn.innerHTML = '<span class="spinner"></span><span>Connecting…</span>';
    try { await connect(url, key); toast('Sync connected', 'good'); rerender(); }
    catch (e) { toast(e.message, 'bad'); btn.disabled = false; btn.innerHTML = old; }
  };
  const f = root.querySelector('[data-form="sync"]');
  if (f) f.onsubmit = ev => { ev.preventDefault(); if (!f.url.value || !f.key.value) return toast('Enter the URL and secret phrase', 'bad'); run(f.url.value, f.key.value, f.querySelector('button')); };
  const c = root.querySelector('[data-form="code"]');
  if (c) c.onsubmit = ev => { ev.preventDefault(); try { const { url, key } = readCode(c.code.value); run(url, key, c.querySelector('button')); } catch (e) { toast(e.message, 'bad'); } };
  root.querySelector('[data-sync-now]')?.addEventListener('click', async () => { await syncNow(); rerender(); });
  root.querySelector('[data-disconnect]')?.addEventListener('click', async () => {
    if (!(await confirmBox('Stop syncing this phone? Its data stays on the phone, and the shared data stays in Google Drive.', 'Disconnect'))) return;
    await disconnect(); rerender();
  });
  root.querySelector('[data-share-code]')?.addEventListener('click', async () => {
    const code = makeCode(await getConfig());
    const text = `Join the ZS-MHV app sync: open the app, go to Settings, and paste this code under "Other partners":\n\n${code}`;
    if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(code); toast('Sync code copied', 'good'); }
    catch { openModal('Sync code', `<p>Copy this code and send it to your partner:</p><textarea rows="4" readonly>${h(code)}</textarea>`); }
  });
}
