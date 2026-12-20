// Recording maintenance as done. Each task repeats by date, by hours, or both (whichever first);
// recording it done restarts both counts from that date, so the next due date and the hours left
// update everywhere automatically. Tasks it includes (an MPI includes the oil change) restart too.
import { state } from './store.js';
import { schedule } from './calc.js';

const KEYWORDS = [
  ['mnt-engine', /engine overhaul/i], ['mnt-prop', /propeller|hartzell/i], ['mnt-gov', /governor|woodward/i],
  ['mnt-mag', /magneto|slick/i], ['mnt-mpi', /\bmpi\b|annual inspection|mandatory periodic|release to service/i],
  ['mnt-cmpchk', /borescope|trend review/i], ['mnt-cmpset', /cmp set|condition monitoring/i],
  ['mnt-acbat', /aircraft battery|concorde|gill/i], ['mnt-elt', /\belt\b/i], ['mnt-oil', /oil (change|analysis|filter)/i]
];

// Best guess of which task an expense is for (from its description, vendor, notes or slip text).
export function guessItem(text) {
  if (!text) return '';
  for (const [id, re] of KEYWORDS) if (re.test(text) && state.maintenance.some(t => t.id === id && !t.done)) return id;
  for (const t of state.maintenance) if (!t.done && t.item.length > 3 && text.toLowerCase().includes(t.item.split(':')[0].toLowerCase())) return t.id;
  return '';
}

const SNAP = ['lastDone', 'doneTT', 'baseHours', 'baseDate', 'firstDue', 'done'];
const snap = t => Object.fromEntries(SNAP.map(k => [k, t[k]]));
const fmt = k => new Date(k + '-01').toLocaleDateString('en-ZA', { month: 'short', year: 'numeric' });

// Caller saves. Returns short messages for a toast.
export function completeItem(task, doneDate, { cost, expenseId } = {}) {
  const prev = { [task.id]: snap(task) };
  const restart = t => { t.lastDone = doneDate; t.doneTT = ''; t.baseDate = doneDate; t.baseHours = 0; t.firstDue = ''; };
  const once = !(Number(task.everyMonths) || Number(task.everyHours) || task.follows);
  restart(task); if (once) task.done = true;
  const also = [];
  for (const id of task.includes || []) { const t = state.maintenance.find(x => x.id === id); if (t) { prev[t.id] = snap(t); restart(t); also.push(t.item.split(':')[0].toLowerCase()); } }
  task.history = [...(task.history || []), { date: doneDate, cost: cost ?? '', expenseId: expenseId || '', prev }];
  const occ = schedule(state);
  const msgs = [];
  const nx = occ.find(o => o.taskId === task.id);
  msgs.push(once ? 'one-off, now closed' : (nx ? `next ${nx.basis === 'hours' ? '≈' : ''}${fmt(nx.due)}${nx.basis === 'hours' ? ' (by hours)' : ''}` : 'next is beyond the 5-year plan'));
  if (also.length) msgs.push(`${also.join(', ')} restarted too`);
  return msgs;
}

// Undo a completion that came from an expense (expense deleted or relinked).
export function uncompleteByExpense(expenseId) {
  for (const t of state.maintenance) {
    const i = (t.history || []).findIndex(h => h.expenseId === expenseId);
    if (i < 0) continue;
    const h = t.history[i];
    for (const [id, p] of Object.entries(h.prev || {})) { const x = state.maintenance.find(m => m.id === id); if (x) Object.assign(x, p); }
    t.history = t.history.filter((_, k) => k !== i);
    return t;
  }
  return null;
}
export const taskForExpense = expenseId => state.maintenance.find(t => (t.history || []).some(h => h.expenseId === expenseId));
