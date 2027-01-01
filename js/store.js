import { kvGet, kvSet } from './db.js';
import { pohRefs, mhvRefs, aircraftCard, AIRCRAFT_FILL, POH_VERSION, applyPohV3 } from './poh.js';
import { applyPart91, PART91_VERSION } from './part91.js';
import { tachDefaults, TT_DONE, forecastItems, runningDefaults, FORECAST_VERSION } from './forecast.js';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const todayISO = () => new Date().toISOString().slice(0, 10);
export const monthKey = d => (d || todayISO()).slice(0, 7);

const SCHEMA = 2;
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function defaults() {
  const t = todayISO();
  const partners = [1, 2, 3, 4].map(n => ({ id: `p${n}`, name: `Partner ${n}` }));
  const cat = (name, fund, color, keywords) => ({ id: 'cat-' + slug(name), name, fund, color, keywords });
  const categories = [
    cat('Fuel & Oil', 'flying', '#e8a33d', ['avgas', '100ll', 'fuel', 'litre', 'liters', 'litres', 'oil', 'aeroshell', 'sasol', 'engen', 'shell', 'total']),
    cat('Maintenance & Parts', 'ownership', '#4c8bf5', ['amo', 'maintenance', 'service', 'labour', 'labor', 'parts', 'inspection', 'mpi', 'repair', 'filter', 'spark', 'tyre', 'tire']),
    cat('Insurance', 'ownership', '#8e6bd8', ['insurance', 'insurer', 'premium', 'underwriter', 'policy']),
    cat('Hangarage & Parking', 'ownership', '#2bb3a3', ['hangar', 'hangarage', 'parking', 'tie-down', 'rental', 'rent']),
    cat('Landing & Airport Fees', 'flying', '#f06e6e', ['landing', 'atns', 'acsa', 'airport', 'aerodrome', 'navigation', 'approach']),
    cat('Licences & Admin', 'ownership', '#9aa5b1', ['sacaa', 'caa', 'licence', 'license', 'icasa', 'registration', 'admin', 'bank charges', 'fee']),
    cat('Avionics & Equipment', 'ownership', '#5fb760', ['avionics', 'radio', 'transponder', 'headset', 'gps', 'elt', 'battery']),
    cat('Cleaning & Consumables', 'ownership', '#c58b5b', ['cleaning', 'polish', 'wash', 'cover', 'consumable']),
    cat('Other', 'ownership', '#6b7785', [])
  ];
  const catId = n => categories.find(c => c.name === n).id;
  const budget = [
    { id: uid(), name: 'Insurance (hull & liability)', amount: 29655, frequency: 'annual', categoryId: catId('Insurance') },
    { id: uid(), name: 'Licences & admin', amount: 3000, frequency: 'annual', categoryId: catId('Licences & Admin') }
  ];
  const yr = new Date().getFullYear();
  const goals = [
    { id: uid(), kind: 'horizon', name: 'Transponder replacement', target: 82500, vatMode: 'excl', saved: 0, targetDate: '2029-12-31', notes: 'Narco: likely within 5 years, no fixed date (forecast R75,000 – R90,000)' },
    { id: uid(), kind: 'horizon', name: 'Re-cover / paint', target: 150000, saved: 0, targetDate: `${yr + 6}-12-31`, notes: '' }
  ];
  const doc = (name, group, extra = {}) => ({ id: 'doc-' + slug(name), name, group, number: '', issueDate: '', expiryDate: '', remindDays: 60, notes: '', fileIds: [], ...extra });
  const documents = [
    doc('Certificate of Registration', 'Aircraft', { remindDays: 0 }),
    doc('Certificate of Airworthiness', 'Aircraft'),
    doc('Annual inspection / MPI & Certificate of Release to Service', 'Aircraft'),
    doc('Radio station licence (ICASA)', 'Aircraft'),
    doc('Weight & balance report', 'Aircraft', { remindDays: 0 }),
    doc('Insurance certificate (hull & liability)', 'Insurance', { remindDays: 30 }),
    doc('ELT registration / battery', 'Equipment'),
    doc('Fire extinguisher service', 'Equipment', { remindDays: 30 }),
    doc('Compass swing', 'Equipment'),
    doc('Pitot-static / transponder check', 'Equipment'),
    doc('Pilot\'s Operating Handbook (POH)', 'Aircraft', { remindDays: 0 }),
    doc('Partnership agreement', 'Partnership', { remindDays: 0 }),
    doc('Loan agreement', 'Partnership', { remindDays: 0 }),
    doc('Hangar lease agreement', 'Partnership', { remindDays: 30 }),
    ...partners.map(p => doc(`Medical certificate – ${p.name}`, 'Pilots', { partnerId: p.id, remindDays: 45 })),
    ...partners.map(p => doc(`Pilot licence – ${p.name}`, 'Pilots', { partnerId: p.id, remindDays: 45 }))
  ];
  const ref = (title, items, notes = '') => ({ id: 'ref-' + slug(title), section: 'other', kind: 'list', page: '', title, items: items.map(([label, value], i) => ({ id: `ref-${slug(title)}-${i}`, label, value })), notes, fileIds: [] });
  const refs = [
    ...mhvRefs(),
    ...pohRefs(),
    aircraftCard(),
    ref('Frequencies & contacts', [['Home base frequency', ''], ['AMO contact', ''], ['Insurance claims line', ''], ['Hangar contact', '']])
  ];
  const d = {
    schema: SCHEMA,
    settings: {
      aircraft: 'ZS-MHV', type: 'Super Decathlon', currency: 'R',
      openingBalance: 0, startMonth: monthKey(t),
      ownershipPerPartner: 2000, flyingPerPartner: 2000,
      coveredHoursPerMonth: 1, hourlyRate: 2000,
      loanFromAccount: true,
      vatRegistered: true, vatRate: 15
    },
    partners, categories, budget, goals, documents: applyPart91(documents), refs, docsVersion: PART91_VERSION,
    expenses: [], deposits: [], flights: [], tach: [],
    loan: { lender: '', principal: 0, rate: 11.75, monthlyPayment: 0, startDate: t, balanceOverride: null, balanceOverrideDate: '' },
    loans: [], loanPayments: [], loanShares: [], snags: [], bookings: [], devices: [], tombstones: {},
    maintenance: forecastItems(), running: runningDefaults()
  };
  // stable ids so two freshly set-up phones don't duplicate the starter lists when they first sync
  budget.forEach(b => b.id = 'bud-' + slug(b.name));
  goals.forEach(g => g.id = 'goal-' + slug(g.name));
  return d;
}

export let state = null;
const listeners = new Set();
export const onChange = fn => listeners.add(fn);

// ---- change tracking for sync ----
// Every record in these lists carries _u (last-changed time). Deleting a record leaves a tombstone,
// so a deletion on one phone also removes it on the others.
export const COLLECTIONS = ['partners', 'categories', 'budget', 'goals', 'documents', 'refs', 'expenses', 'deposits', 'flights', 'loans', 'loanPayments', 'loanShares', 'maintenance', 'tach', 'snags', 'bookings', 'devices'];
export const SINGLES = ['settings', 'loan', 'running'];
const snap = new Map();
// _by (partner set on this phone) and _dev (this phone's id) say who made the last change
const body = r => { const { _u, _by, _dev, ...rest } = r; return JSON.stringify(rest); };
export const deviceId = () => { let d = localStorage.getItem('mhv-device'); if (!d) { d = 'd' + Math.random().toString(36).slice(2, 10); localStorage.setItem('mhv-device', d); } return d; };
const who = () => { const me = localStorage.getItem('mhv-me'); return state.partners?.some(p => p.id === me) ? me : ''; };

export function snapshot() {
  snap.clear();
  for (const c of COLLECTIONS) state[c] ||= [];
  for (const c of COLLECTIONS) for (const r of state[c]) snap.set(c + ':' + r.id, body(r));
  for (const k of SINGLES) snap.set('$' + k, body(state[k]));
}

function stamp() {
  const now = Date.now(), seen = new Set(), by = who(), dev = deviceId();
  const mark = r => { r._u = now; r._by = by; r._dev = dev; };
  for (const c of COLLECTIONS) for (const r of state[c]) {
    const k = c + ':' + r.id, b = body(r);
    seen.add(k);
    if (snap.get(k) !== b) { mark(r); snap.set(k, b); delete state.tombstones[r.id]; }
  }
  for (const k of SINGLES) {
    const b = body(state[k]);
    if (snap.get('$' + k) !== b) { mark(state[k]); snap.set('$' + k, b); }
  }
  for (const k of [...snap.keys()]) if (!k.startsWith('$') && !seen.has(k)) { state.tombstones[k.split(':')[1]] = now; snap.delete(k); }
}

// One loan became a list of loans. The old single loan moves to the list as 'loan-1' (the same id on
// every phone, so synced copies merge) and its payments are linked to it. Returns true if it changed.
function migrateLoans(st) {
  st.loans ||= [];
  let changed = false;
  const L = st.loan;
  if (L && Number(L.principal) && !L.movedTo) {
    if (!st.loans.some(x => x.id === 'loan-1')) st.loans.push({ id: 'loan-1', name: 'Aircraft loan', lender: L.lender || '', principal: L.principal, rate: L.rate, monthlyPayment: L.monthlyPayment, startDate: L.startDate, balanceOverride: L.balanceOverride ?? null, balanceOverrideDate: L.balanceOverrideDate || '' });
    st.loan = { ...L, movedTo: 'loan-1' };
    changed = true;
  }
  const first = st.loans[0]?.id;
  if (first) for (const p of st.loanPayments) if (!p.loanId) { p.loanId = first; changed = true; }
  return changed;
}

export async function load() {
  state = await kvGet('state');
  if (!state) { state = defaults(); await kvSet('state', state); }
  // forward-compatible: fill in anything missing from newer defaults
  const d = defaults();
  for (const k of Object.keys(d)) if (state[k] === undefined) state[k] = d[k];
  for (const k of Object.keys(d.settings)) if (state.settings[k] === undefined) state.settings[k] = d.settings[k];
  delete state.settings.theme;
  for (const k of Object.keys(d.running)) if (state.running[k] === undefined) state.running[k] = d.running[k];
  state.tach ||= [];
  for (const t of state.maintenance) { t.history ||= []; t.includes ||= []; }
  snapshot();
  if (migrateLoans(state)) await save({ quiet: true });
  await migratePoh();
  await migrateForecast();
  if ((state.docsVersion || 0) < PART91_VERSION) { applyPart91(state.documents); state.docsVersion = PART91_VERSION; await save({ quiet: true }); }
  // The 2025 Release to Service lapses at 1697.1 tach h or 24 Nov 2026, whichever first: add its hour limit.
  if (!state.docsTT) {
    const crs = state.documents.find(d => d.id === 'doc-annual-inspection-mpi-certificate-of-release-to-service');
    if (crs && crs.expiryDate === '2026-11-24' && (crs.expiryTT === undefined || crs.expiryTT === '')) { crs.expiryTT = 1697.1; crs.remindHours = 10; }
    state.docsTT = 1; await save({ quiet: true });
  }
  return state;
}

// v2: what ZS-MHV's own records say where it differs from the POH. Adds the two ZS-MHV cards, fills blank
// aircraft details and corrects the AFM / weighing entries the document pack set, unless someone edited them.
function applyMhvDetails() {
  const have = new Set(state.refs.map(r => r.id));
  state.refs = [...mhvRefs().filter(r => !have.has(r.id)), ...state.refs];
  const ac = state.refs.find(r => r.id === 'ref-aircraft-details');
  if (ac) {
    const tc = ac.items.findIndex(i => i.label === 'Serial number') + 1;
    ['Approved flight manual', 'Type certificate'].forEach(label => {
      if (!ac.items.some(i => i.label === label)) ac.items.splice(tc || ac.items.length, 0, { id: uid(), label, value: '' });
    });
    ac.items.forEach(i => {
      const old = i.label === 'Engine' && i.value === 'Lycoming AEIO-360-H1A, 180 hp';
      if ((!i.value || old) && AIRCRAFT_FILL[i.label]) i.value = AIRCRAFT_FILL[i.label];
    });
    if (ac.page === 'AFM cover') ac.page = 'Aircraft records';
  }
  const eng = state.refs.find(r => r.id === 'poh-engine')?.items.find(i => i.label === 'Propeller (per POH)');
  if (eng && eng.value === 'Hartzell HC-C2YR-4CF / FC7666A-2, constant speed') eng.value += ' (ZS-MHV hub matches; see ZS-MHV vs this POH)';
  const doc = id => state.documents.find(d => d.id === id);
  const afm = doc('doc-airplane-flight-manual-afm');
  if (afm && (!afm.number || afm.number.startsWith('FAA approved, issued 7 Apr 1977'))) {
    afm.number = 'Bellanca OM-601 (Sept 1979) · SACAA acceptance CAA/FOD/FM 0000000544';
    afm.issueDate = afm.issueDate || '2012-08-22';
    afm.notes = 'SACAA Aircraft Flight Manual Acceptance Certificate issued 22 Aug 2012 for ZS-MHV, S/N 599-80. The scanned cover is the original FAA-approved 8KCAB AFM (Lycoming AEIO-360-H1A, 180 hp). Required equipment: must stay in the aircraft.';
  }
  const wb = doc('doc-weight-balance-report');
  if (wb && (wb.notes || '').startsWith('Empty mass 1388.7 lb (629.9 kg), arm 12.71 in.')) {
    wb.notes = 'Mass & balance 29 Sep 2025 (Alton Aero, AMO 071): empty mass 1389.3 lb (630.2 kg) with full oil and unusable fuel, CG +12.77 in, moment 17 735 lb-in. Max certificated take-off mass 1800 lb (816 kg): useful load 411 lb. Earlier weight report CA 43-C-08 (14 Jul 2025): 1388.7 lb at 12.71 in.';
  }
}

// One-time: load the POH quick reference into phones set up before it existed. Replaces the old empty
// starter cards, keeps anything a partner typed in, and never overwrites existing POH cards.
async function migratePoh() {
  if ((state.pohVersion || 0) >= POH_VERSION) return;
  const blankOld = ['ref-v-speeds', 'ref-limitations', 'ref-emergency-procedures'];
  state.refs = state.refs.filter(r => !(blankOld.includes(r.id) && r.items.every(i => !i.value) && !r.fileIds.length));
  const have = new Set(state.refs.map(r => r.id));
  const add = pohRefs().filter(r => !have.has(r.id));
  state.refs = [...add, ...state.refs];
  const ac = state.refs.find(r => r.id === 'ref-aircraft-details');
  if (ac) {
    const fill = { 'Type': 'Bellanca 8KCAB Super Decathlon', 'Serial number': '599-80', 'Engine': 'Lycoming AEIO-360-H1A, 180 hp' };
    ac.items.forEach(i => { if (!i.value || (i.label === 'Type' && i.value === 'American Champion 8KCAB Super Decathlon')) i.value = fill[i.label] || i.value; });
  }
  state.refs.forEach(r => { r.section ||= 'other'; r.kind ||= 'list'; });
  if ((state.pohVersion || 0) < 2) applyMhvDetails();
  if ((state.pohVersion || 0) < 3) applyPohV3(state.refs);
  state.pohVersion = POH_VERSION;
  await save({ quiet: true });
}

// One-time: bring phones set up before the maintenance forecast in line with it. Only starter
// entries nobody has touched are changed; the schedule replaces the old MPI budget line and the
// propeller goal, and the engine is funded per flying hour instead of as a goal.
async function migrateForecast() {
  const v = state.forecastVersion || 0;
  if (v >= FORECAST_VERSION) return;
  if (v >= 2) await migrateHandover(v);
  // v6: no hangarage fee (the R2,500 a month was only an example figure)
  state.budget = state.budget.filter(b => !(b.id === 'bud-hangarage' && Number(b.amount) === 2500 && b.frequency === 'monthly'));
  // v5: everything is counted from the aircraft total time (tach)
  if (!state.tach.length) state.tach.push(...tachDefaults());
  for (const t of state.maintenance) if (t.doneTT === undefined) t.doneTT = TT_DONE[t.id] ?? '';
  // v4: the forecast prices are quoted excl VAT
  for (const t of state.maintenance) if (!t.vatMode) t.vatMode = 'excl';
  for (const x of state.running.reserves || []) if (x.id === 'res-engine' && !x.vatMode) x.vatMode = 'excl';
  for (const g of state.goals) if (g.name === 'Transponder replacement' && !g.vatMode) g.vatMode = 'excl';
  // v7: the R700,000 engine overhaul figure includes VAT
  if (v >= 4) {
    for (const x of state.running.reserves || []) if (x.id === 'res-engine' && Number(x.cost) === 700000 && x.vatMode === 'excl') x.vatMode = 'incl';
    for (const t of state.maintenance) if (t.id === 'mnt-engine' && Number(t.cost) === 700000 && t.vatMode === 'excl') t.vatMode = 'incl';
  }
  if (v >= 2) { state.forecastVersion = FORECAST_VERSION; await save({ quiet: true }); return; }
  await migrateOld(v);
}
async function migrateHandover(v) {
  if (v === 2) {
    // v3: the handover MPI (with oil change) is January 2027, so the next MPI is simply 12 months / 100 h on
    for (const t of state.maintenance) if (['mnt-mpi', 'mnt-oil'].includes(t.id) && t.lastDone === '2026-12-01' && !(t.history || []).length) {
      t.lastDone = '2027-01-01'; t.baseDate = '2027-01-01'; if (t.id === 'mnt-mpi') t.firstDue = '';
      t.notes = t.id === 'mnt-mpi' ? 'Last done: new MPI at the Jan 2027 handover (seller). Includes the oil change, wood-spar AD 2000-25-02 R1, pitot-static, transponder & compass checks.' : 'Every 50 h, counted from the last oil change or MPI. Last done with the Jan 2027 handover MPI.';
    }
  }
}
async function migrateOld(v) {
  if (v >= 1) {
    // v2: the dated list of every occurrence becomes repeating tasks (date and/or hours)
    state.maintenance = forecastItems();
    delete state.running.components; delete state.running.smohBase; delete state.running.smohDate;
    state.forecastVersion = FORECAST_VERSION;
    await save({ quiet: true });
    return;
  }
  const yr0 = g => g.saved == 0;
  state.budget = state.budget.filter(b => !(b.id === 'bud-annual-inspection-mpi' && Number(b.amount) === 25000));
  const ins = state.budget.find(b => b.id === 'bud-insurance-hull-liability');
  if (ins && Number(ins.amount) === 3500 && ins.frequency === 'monthly') { ins.amount = 29655; ins.frequency = 'annual'; }
  state.goals = state.goals.filter(g => !((g.id === 'goal-propeller-overhaul' && Number(g.target) === 60000 && yr0(g)) || (g.id === 'goal-engine-overhaul-reserve' && Number(g.target) === 450000 && yr0(g))));
  if (!state.goals.some(g => g.id === 'goal-transponder-replacement'))
    state.goals.unshift({ id: 'goal-transponder-replacement', kind: 'horizon', name: 'Transponder replacement', target: 82500, vatMode: 'excl', saved: 0, targetDate: '2029-12-31', notes: 'Narco: likely within 5 years, no fixed date (forecast R75,000 – R90,000)' });
  state.forecastVersion = FORECAST_VERSION;
  await save({ quiet: true });
}

// quiet: persist without notifying listeners (used by sync to avoid loops)
export async function save({ quiet = false } = {}) {
  stamp();
  await kvSet('state', state);
  if (!quiet) listeners.forEach(fn => fn());
}

// replace the whole state (restore / incoming sync) without marking anything as a local change
export async function replaceState(s, { quiet = false } = {}) {
  state = s;
  if (!state.tombstones) state.tombstones = {};
  state.loans ||= [];
  snapshot();
  if (migrateLoans(state)) { await save({ quiet: true }); }
  await kvSet('state', state);
  if (!quiet) listeners.forEach(fn => fn());
}
export const freshDefaults = defaults;
export const isPristine = () => !['expenses', 'deposits', 'flights', 'loans', 'loanPayments'].some(c => (state[c] || []).length) && !state.loan?.principal;

// device-only preferences (not synced)
export const pref = (k, v) => { if (v === undefined) return localStorage.getItem('mhv-' + k); localStorage.setItem('mhv-' + k, v); };
