import { todayISO, monthKey } from './store.js';
import { PRICE_DATE } from './forecast.js';

const sum = (arr, f) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);

// ---------- VAT ----------
// Every price is entered incl VAT, excl VAT or with no VAT. While the partnership is VAT registered,
// costs are worked out excl VAT (VAT is claimed back); otherwise incl VAT.
export const VAT_MODES = [['incl', 'Incl VAT'], ['excl', 'Excl VAT'], ['none', 'No VAT']];
export const vatRate = s => (s.settings.vatRate === '' || s.settings.vatRate == null ? 15 : Number(s.settings.vatRate) || 0) / 100;
export function vatSplit(s, amount, mode = 'incl') {
  const a = Number(amount) || 0, r = vatRate(s);
  if (mode === 'none') return { incl: a, excl: a, vat: 0 };
  if (mode === 'excl') return { incl: a * (1 + r), excl: a, vat: a * r };
  return { incl: a, excl: a / (1 + r), vat: a - a / (1 + r) };
}
export const eff = (s, amount, mode) => { const v = vatSplit(s, amount, mode); return s.settings.vatRegistered ? v.excl : v.incl; };
// Expenses store the amount paid (incl VAT) and the VAT in it.
export function expenseSplit(s, e) {
  const a = Number(e.amount) || 0;
  if (e.vatMode === 'none') return { incl: a, excl: a, vat: 0 };
  const vat = e.vat === '' || e.vat == null ? a - a / (1 + vatRate(s)) : Number(e.vat) || 0;
  return { incl: a, excl: a - vat, vat };
}
export const expenseEff = (s, e) => { const v = expenseSplit(s, e); return s.settings.vatRegistered ? v.excl : v.incl; };
export const round2 = n => Math.round(n * 100) / 100;

export function monthsBetween(fromISO, toISO) {
  const a = new Date(fromISO), b = new Date(toISO);
  return (b - a) / (1000 * 60 * 60 * 24 * 30.4375);
}

export function monthList(fromKey, toKey) {
  const out = [];
  let [y, m] = fromKey.split('-').map(Number);
  const [ty, tm] = toKey.split('-').map(Number);
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m++; if (m > 12) { m = 1; y++; }
    if (out.length > 600) break;
  }
  return out;
}

export function categoryFund(s, categoryId) {
  const c = s.categories.find(c => c.id === categoryId);
  return c ? c.fund : 'ownership';
}

// ---------- Account balance ----------
function rawBalances(s, upTo = '9999-12-31') {
  const own = { in: Number(s.settings.openingBalance) || 0, out: 0 };
  const fly = { in: 0, out: 0 };
  const dDate = d => d.date || ((d.month || '') + '-01');
  for (const d of s.deposits) if (dDate(d) <= upTo) { own.in += Number(d.ownership) || 0; fly.in += Number(d.flying) || 0; }
  for (const e of s.expenses) if (e.date <= upTo) {
    if (categoryFund(s, e.categoryId) === 'flying') fly.out += Number(e.amount) || 0; else own.out += Number(e.amount) || 0;
  }
  const loanOut = s.settings.loanFromAccount ? sum(s.loanPayments.filter(p => p.date <= upTo && fromAccount(p)), p => p.amount) : 0;
  own.out += loanOut;
  return { own, fly, loanOut };
}
// Money in the account. With no bank link, the real balance is typed in now and then (balanceAsAt);
// the app then adds deposits and takes off expenses dated after it. Any difference at that date is put
// in the ownership fund.
export function balances(s) {
  const { own, fly, loanOut } = rawBalances(s);
  let ownership = own.in - own.out, flying = fly.in - fly.out, adjust = 0;
  const ck = s.settings.balanceAsAt;
  if (ck && ck.date && ck.amount !== '' && ck.amount != null) {
    const r = rawBalances(s, ck.date);
    adjust = Number(ck.amount) - ((r.own.in - r.own.out) + (r.fly.in - r.fly.out));
    ownership += adjust;
  }
  return { ownership, flying, total: ownership + flying, totalIn: own.in + fly.in, totalOut: own.out + fly.out, loanOut, check: ck && ck.date ? ck : null, adjust };
}

export function monthSummary(s, key) {
  const exp = s.expenses.filter(e => monthKey(e.date) === key);
  const dep = s.deposits.filter(d => (d.month || monthKey(d.date)) === key);
  const loan = s.settings.loanFromAccount ? s.loanPayments.filter(p => monthKey(p.date) === key && fromAccount(p)) : [];
  return {
    spent: sum(exp, e => e.amount) + sum(loan, p => p.amount),
    received: sum(dep, d => (Number(d.ownership) || 0) + (Number(d.flying) || 0)),
    count: exp.length
  };
}

// ---------- Contributions ----------
export function partnerMonthly(s) { return (Number(s.settings.ownershipPerPartner) || 0) + (Number(s.settings.flyingPerPartner) || 0); }

export function contributionStatus(s) {
  const months = monthList(s.settings.startMonth, monthKey());
  const per = partnerMonthly(s);
  return s.partners.map(p => {
    const paid = sum(s.deposits.filter(d => d.partnerId === p.id && d.type !== 'flying-extra' && d.type !== 'other'), d => (Number(d.ownership) || 0) + (Number(d.flying) || 0));
    const expected = months.length * per;
    const thisMonthPaid = s.deposits.some(d => d.partnerId === p.id && d.month === monthKey() && d.type === 'monthly');
    return { partner: p, paid, expected, owing: expected - paid, thisMonthPaid };
  });
}

// ---------- Flights ----------
// The extra-hour rate can change; each change applies from a month on, so earlier months keep the old rate.
export function rateFor(s, key = monthKey()) {
  const hist = (s.settings.rateHistory || []).filter(r => r.from <= key).sort((a, b) => b.from.localeCompare(a.from));
  return Number(hist.length ? hist[0].rate : s.settings.hourlyRate) || 0;
}
export function flightSummary(s, key) {
  const covered = Number(s.settings.coveredHoursPerMonth) || 0;
  const rate = rateFor(s, key);
  return s.partners.map(p => {
    const hours = sum(s.flights.filter(f => f.partnerId === p.id && monthKey(f.date) === key), f => f.hours);
    const extra = Math.max(0, hours - covered);
    const extraPaid = sum(s.deposits.filter(d => d.partnerId === p.id && d.type === 'flying-extra' && d.month === key), d => d.flying);
    return { partner: p, hours: round2(hours), extra: round2(extra), owed: round2(extra * rate), extraPaid, unusedCovered: Math.max(0, covered - hours) };
  });
}

// ---------- Budget ----------
export const monthlyEquivalent = (b, s) => { const a = s ? eff(s, b.amount, b.vatMode) : Number(b.amount) || 0; return b.frequency === 'annual' ? a / 12 : (b.frequency === 'quarterly' ? a / 3 : a); };

export function budgetSummary(s) {
  const monthlyBudget = sum(s.budget, b => monthlyEquivalent(b, s));
  const ownershipIncome = s.partners.length * (Number(s.settings.ownershipPerPartner) || 0);
  const loanMonthly = s.settings.loanFromAccount ? loansSummary(s).monthly : 0;
  const goalsMonthly = sum(goalCalcs(s), g => g.perMonth);
  const maintMonthly = s.maintenance?.length ? maintenancePlan(s).perMonth : 0;   // today's prices: reviewed every year, no inflation
  const surplus = ownershipIncome - monthlyBudget - loanMonthly - maintMonthly;
  return { monthlyBudget, ownershipIncome, loanMonthly, maintMonthly, goalsMonthly, surplus, afterGoals: surplus - goalsMonthly };
}

export function categorySpend(s, fromISO, toISO) {
  const map = {};
  for (const e of s.expenses) if (e.date >= fromISO && e.date <= toISO) map[e.categoryId] = (map[e.categoryId] || 0) + expenseEff(s, e);
  return map;
}

// ---------- Goals ----------
// Each goal grows by itself: at the start of every month it gets its share, the amount still needed
// spread over the months left (that month up to the target month). `saved` is the amount on hand at
// the start of month `fromMonth` (that month's share not yet in it); typing a new amount or adding to it moves that point to next month,
// so earlier months never change. Goals made before this existed start from December 2026.
export const GOAL_START = '2026-12';
export const nextMonthKey = (k = monthKey()) => keyFromIdx(mIdx(k) + 1);
export function goalSchedule(g, s, untilKey = monthKey()) {
  const target = s ? eff(s, g.target, g.vatMode) : Number(g.target) || 0, base = Number(g.saved) || 0;
  const from = g.fromMonth || g.savedAt || GOAL_START, tgt = g.targetDate ? mIdx(g.targetDate) : null;
  const allocs = []; let saved = base;
  for (let i = mIdx(from); i <= mIdx(untilKey); i++) {
    if (tgt === null || i > tgt) break;
    const left = tgt - i + 1, amt = Math.round(Math.max(0, target - saved) / left * 100) / 100;
    if (amt <= 0) break;
    saved += amt; allocs.push({ key: keyFromIdx(i), amount: amt });
  }
  return { target, base, from, saved, allocs };
}
export function goalCalc(g, s) {
  const sc = goalSchedule(g, s), now = mIdx(monthKey()), target = sc.target, saved = sc.saved;
  const remaining = Math.max(0, target - saved);
  const monthsLeft = g.targetDate ? Math.max(0, monthsBetween(todayISO(), g.targetDate)) : 0;
  const tgt = g.targetDate ? mIdx(g.targetDate) : null;
  // this month's share once it has been added; for a goal started this month, next month's share
  const all = [...(g.autoLog || []).filter(a => !sc.allocs.some(b => b.key === a.key)), ...sc.allocs];
  const thisMonth = all.find(a => a.key === monthKey());
  const perMonth = thisMonth ? thisMonth.amount : remaining <= 0 || tgt === null ? 0 : tgt <= now ? remaining : remaining / (tgt - now);
  const nextMonth = remaining <= 0.005 || tgt === null || tgt <= now ? 0 : remaining / (tgt - now);
  const pct = target > 0 ? Math.min(100, saved / target * 100) : 0;
  return { ...g, saved, base: sc.base, nextMonth, savedAt: sc.from, auto: Math.round(all.reduce((t, a) => t + a.amount, 0) * 100) / 100, allocs: all, remaining, monthsLeft, perMonth, pct,
    overdue: monthsLeft <= 0 && remaining > 0.005, startsNext: !thisMonth, autoSince: all[0]?.key || sc.from };
}
// When the starting amount is moved to now, keep the monthly additions made so far for the history.
export const goalLog = (g, s) => goalCalc(g, s).allocs.map(a => ({ key: a.key, amount: a.amount }));
export const setAside = s => sum(goalCalcs(s), g => g.saved);
export const goalCalcs = s => s.goals.map(g => goalCalc(g, s));

// ---------- Loan ----------
// Interest compounds monthly at rate/12. Balance is rolled forward from the start (or from the
// override balance from a bank statement) through each recorded payment to today.
export const loanPays = (s, L) => s.loanPayments.filter(p => p.loanId === L.id);
// Who paid: empty means from the aircraft account; otherwise a partner id or "name:<name>" for someone else.
export const fromAccount = p => !p.paidBy;
// A capital payment goes straight off the capital. With capFrom 'start' no interest is ever charged on that
// amount: it counts as if it was off the loan from the start (or from the bank statement date, if one is set).
export const isCapital = p => p.kind === 'capital';
const backdated = p => isCapital(p) && p.capFrom === 'start';
export function loanStatus(s, L) {
  const r = (Number(L.rate) || 0) / 100 / 12;
  let bal, from;
  if (L.balanceOverride !== null && L.balanceOverride !== '' && L.balanceOverrideDate) { bal = Number(L.balanceOverride); from = L.balanceOverrideDate; }
  else { bal = Number(L.principal) || 0; from = L.startDate || todayISO(); }
  const all = loanPays(s, L).filter(p => p.date >= from);
  bal -= sum(all.filter(backdated), p => p.amount);
  const pays = all.filter(p => !backdated(p)).sort((a, b) => a.date.localeCompare(b.date));
  let interestPaid = 0, last = from;
  for (const p of pays) {
    const m = Math.max(0, monthsBetween(last, p.date));
    const before = bal;
    bal = bal * Math.pow(1 + r, m);
    interestPaid += bal - before;
    bal -= Number(p.amount) || 0;
    last = p.date;
  }
  // accrued interest since last payment (not yet charged by the bank, shown for info)
  const accrued = Math.max(0, bal) * (Math.pow(1 + r, Math.max(0, monthsBetween(last, todayISO()))) - 1);
  bal = Math.max(0, bal) + accrued; // outstanding today = capital + interest accrued since the last payment
  const pmt = Number(L.monthlyPayment) || 0;
  const totalPaid = sum(loanPays(s, L), p => p.amount), capitalPaid = sum(loanPays(s, L).filter(isCapital), p => p.amount);
  const proj = projectLoan(bal, r, pmt);
  const startBal = (L.balanceOverride !== null && L.balanceOverride !== '' && L.balanceOverrideDate) ? Number(L.balanceOverride) : Number(L.principal) || 0;
  return {
    balance: bal, accrued, totalPaid, capitalPaid, interestPaid: Math.max(0, interestPaid),
    monthsLeft: proj.months, payoffDate: proj.payoffDate, totalInterestLeft: proj.interest, neverPaysOff: proj.never,
    pctPaid: (Number(L.principal) || 0) > 0 ? Math.min(100, Math.max(0, (1 - bal / Number(L.principal)) * 100)) : 0,
    monthlyRate: r, startBal
  };
}

// All loans together: each loan's status, plus totals for the ones still being paid.
export function loansSummary(s) {
  const list = (s.loans || []).map(L => ({ L, st: loanStatus(s, L) }));
  const open = list.filter(x => x.st.balance > 0.5);
  return { list, open, balance: sum(open, x => x.st.balance), monthly: sum(open, x => Number(x.L.monthlyPayment) || 0),
    lastPayoff: open.map(x => x.st.payoffDate).filter(Boolean).sort().pop() || null, never: open.some(x => x.st.neverPaysOff) };
}

export function projectLoan(balance, r, pmt, extra = 0) {
  const pay = pmt + extra;
  if (balance <= 0) return { months: 0, payoffDate: todayISO(), interest: 0, never: false, schedule: [] };
  if (pay <= balance * r || pay <= 0) return { months: Infinity, payoffDate: null, interest: Infinity, never: true, schedule: [] };
  let b = balance, n = 0, interest = 0;
  const schedule = [];
  const d = new Date();
  while (b > 0.005 && n < 1200) {
    const i = b * r; interest += i;
    const principal = Math.min(b, pay - i);
    b = b + i - Math.min(pay, b + i);
    n++;
    const dt = new Date(d.getFullYear(), d.getMonth() + n, 1);
    schedule.push({ n, date: dt.toISOString().slice(0, 7), interest: i, principal, balance: Math.max(0, b) });
  }
  const end = new Date(d.getFullYear(), d.getMonth() + n, 1);
  return { months: n, payoffDate: end.toISOString().slice(0, 10), interest, never: false, schedule };
}

// ---------- Documents ----------
// Status by expiry date and, if set, by aircraft total time (e.g. a Release to Service that lapses at
// 1697.1 h or on a date, whichever first). Pass the state (s) so the hour limit can be checked.
export function docStatus(d, s) {
  if (d.applies === 'no' && !d.fileIds?.length) return { code: 'na', label: 'Not applicable', days: null };
  if (d.applies === 'check' && !d.fileIds?.length) return { code: 'none', label: 'Only if issued', days: null };
  const hasTT = d.expiryTT !== '' && d.expiryTT != null && !isNaN(Number(d.expiryTT));
  if (!d.expiryDate && !hasTT) return { code: d.fileIds && d.fileIds.length ? 'ok' : 'none', label: d.fileIds && d.fileIds.length ? 'On file' : 'No expiry set', days: null };
  const rank = { expired: 0, soon: 1, ok: 2 };
  let byDate = null, byHours = null;
  if (d.expiryDate) {
    const days = Math.ceil((new Date(d.expiryDate) - new Date(todayISO())) / 86400000);
    byDate = days < 0 ? { code: 'expired', label: `Expired ${-days} day${days === -1 ? '' : 's'} ago`, days }
      : days <= (Number(d.remindDays) || 30) ? { code: 'soon', label: days === 0 ? 'Expires today' : `Expires in ${days} day${days === 1 ? '' : 's'}`, days }
      : { code: 'ok', label: `Valid · ${days} days left`, days };
  }
  const tt = hasTT && s ? totalTime(s) : null;
  if (tt) {
    const left = round2(Number(d.expiryTT) - tt.tt), warn = d.remindHours === '' || d.remindHours == null ? 10 : Number(d.remindHours);
    byHours = left <= 0 ? { code: 'expired', label: `Expired: ${Math.abs(left).toFixed(1)} h over`, hoursLeft: left }
      : left <= warn ? { code: 'soon', label: `${left.toFixed(1)} h left`, hoursLeft: left }
      : { code: 'ok', label: `Valid · ${left.toFixed(1)} h left`, hoursLeft: left };
  }
  if (!byDate) return byHours ? { ...byHours, days: null } : { code: d.fileIds?.length ? 'ok' : 'none', label: d.fileIds?.length ? 'On file' : 'Hour limit set', days: null };
  if (!byHours) return byDate;
  const worst = rank[byHours.code] < rank[byDate.code] ? byHours : byDate;
  const label = worst.code === 'ok' ? `Valid · ${byDate.days} days / ${byHours.hoursLeft.toFixed(1)} h left` : worst.label;
  return { code: worst.code, label, days: byDate.days, hoursLeft: byHours.hoursLeft };
}

// Hours a year actually flown, from the flights logged over the last 12 months (or since the first one).
export function actualRate(s) {
  const today = new Date(todayISO()), yearAgo = new Date(today); yearAgo.setFullYear(yearAgo.getFullYear() - 1);
  const from = yearAgo.toISOString().slice(0, 10);
  const fl = s.flights.filter(f => f.date > from && f.date <= todayISO());
  if (!fl.length) return null;
  const first = fl.map(f => f.date).sort()[0];
  const days = Math.max(30, Math.round((today - new Date(first)) / 86400000) + 1);
  const hours = sum(fl, f => f.hours);
  return { perYear: Math.round(hours / days * 365), hours: round2(hours), since: first, days, rough: days < 90 };
}

// Everything past or close to a limit: documents (date or hours), hour-limited maintenance and
// calendar maintenance due this month or next. level: 'bad' = passed, 'warn' = close.
export function warnings(s) {
  const out = [];
  for (const d of s.documents) {
    const st = docStatus(d, s);
    if (st.code === 'expired' || st.code === 'soon') out.push({ level: st.code === 'expired' ? 'bad' : 'warn', kind: 'doc', title: d.name, detail: st.label, href: `#/documents?open=${d.id}`, sort: st.hoursLeft ?? st.days ?? 0 });
  }
  const comps = componentStatus(s).filter(c => c.code !== 'ok');
  for (const c of comps) out.push({ level: c.left <= 0 ? 'bad' : 'warn', kind: 'hours', title: c.name, detail: c.left <= 0 ? `${Math.abs(c.left).toFixed(1)} h over the ${c.interval} h limit` : `${c.left.toFixed(1)} h left of ${c.interval} h`, href: '#/flights', sort: c.left });
  const soonKey = keyFromIdx(mIdx(monthKey()) + 1), seen = new Set(comps.map(c => c.id));
  const mon = k => new Date(k + '-01').toLocaleDateString('en-ZA', { month: 'short', year: 'numeric' });
  for (const o of schedule(s)) {
    if (o.n !== 0 || o.task.follows || seen.has(o.taskId) || o.basis === 'hours') continue;
    if (o.overdue) out.push({ level: 'bad', kind: 'date', title: o.item.split(':')[0], detail: `Overdue since ${mon(o.due)}`, href: '#/maintenance', sort: -1 });
    else if (o.due <= soonKey) out.push({ level: 'warn', kind: 'date', title: o.item.split(':')[0], detail: `Due ${mon(o.due)}`, href: '#/maintenance', sort: 1 });
  }
  for (const g of openSnags(s)) out.push({ level: g.severity === 'ground' ? 'bad' : 'warn', kind: 'snag', title: g.title, detail: g.severity === 'ground' ? 'Do not fly until fixed' : g.severity === 'soon' ? 'Fix soon' : 'Open snag', href: `#/snags?open=${g.id}`, sort: g.severity === 'ground' ? -2 : 2 });
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'bad' ? -1 : 1) || a.sort - b.sort);
}

// ---------- Plan vs actual (by calendar year) ----------
// Plan for a year = fixed budget × 12 + the maintenance plan's yearly average (ownership fund), plus
// fuel and oil for the hours actually flown (flying fund). The current year is compared to date: the
// plan for the months gone so far. Spent = expenses dated in the year, on the VAT basis in use.
// Spending is grouped as fixed costs (categories in the budget), fuel & oil (flying fund) and
// maintenance & other (everything else from the ownership fund).
export function planVsActual(s) {
  const bs = budgetSummary(s), rc = runningCost(s), mp = maintenancePlan(s);
  const fixedM = bs.monthlyBudget, maintM = mp.avgYear / 12, flyPerHour = rc.fuel + rc.oil;
  const budgetCats = new Set(s.budget.map(b => b.categoryId).filter(Boolean));
  const today = todayISO(), thisYear = Number(today.slice(0, 4));
  const first = [...s.expenses.map(e => e.date), ...s.flights.map(f => f.date)].sort()[0];
  const y0 = first ? Math.max(thisYear - 5, Number(first.slice(0, 4))) : thisYear;
  const years = [];
  for (let y = y0; y <= thisYear; y++) {
    const cur = y === thisYear;
    // months of the year that count: a whole year, or up to today (with the current month as a fraction)
    const d = new Date(), months = cur ? d.getMonth() + d.getDate() / new Date(y, d.getMonth() + 1, 0).getDate() : 12;
    // the first year only counts from when records began
    const startM = first && y === Number(first.slice(0, 4)) ? Number(first.slice(5, 7)) - 1 : 0;
    const span = Math.max(0, months - startM);
    const exp = s.expenses.filter(e => e.date.slice(0, 4) === String(y) && e.date <= today);
    const fund = e => categoryFund(s, e.categoryId);
    const act = {
      fixed: sum(exp.filter(e => fund(e) !== 'flying' && budgetCats.has(e.categoryId)), e => expenseEff(s, e)),
      fly: sum(exp.filter(e => fund(e) === 'flying'), e => expenseEff(s, e)),
      maint: sum(exp.filter(e => fund(e) !== 'flying' && !budgetCats.has(e.categoryId)), e => expenseEff(s, e))
    };
    const hours = sum(s.flights.filter(f => f.date.slice(0, 4) === String(y) && f.date <= today), f => f.hours);
    const plan = { fixed: fixedM * span, maint: maintM * span, fly: hours * flyPerHour };
    const P = plan.fixed + plan.maint + plan.fly, A = act.fixed + act.fly + act.maint;
    years.push({ year: y, cur, span, hours, plan, act, planTotal: P, actual: A, fullYearPlan: (fixedM + maintM) * 12 + flyPerHour * (Number(s.running.hoursPerYear) || 0) });
  }
  return { years, fixedM, maintM, flyPerHour, hasData: !!first };
}

// Ownership fund, month by month for the next 5 years: today's balance, plus partner ownership
// contributions, less fixed costs, each maintenance item in the month it falls due, and loan repayments
// if they come out of this account. Shows whether contributions keep up.
export function fundProjection(s) {
  const now = mIdx(monthKey()), bs = budgetSummary(s), held0 = setAside(s), start = balances(s).ownership - held0;
  // each goal's monthly share for the next five years, kept apart from the free money
  const gAlloc = {};
  for (const g of s.goals || []) for (const x of goalSchedule(g, s, keyFromIdx(now + PLAN_MONTHS)).allocs) { const k = mIdx(x.key); if (k > now) gAlloc[k] = (gAlloc[k] || 0) + x.amount; }
  let held = held0;
  const due = {};
  for (const o of maintenancePlan(s).items) { const k = Math.max(now, mIdx(o.due)); due[k] = (due[k] || 0) + o.costDue; }
  const loan = s.settings.loanFromAccount ? loansSummary(s).monthly : 0;
  let bal = start, low = { bal: start, key: monthKey() }, firstNeg = null;
  const points = [{ key: monthKey(), bal: start, out: 0, held: held0 }];
  for (let i = 1; i <= PLAN_MONTHS; i++) {
    const idx = now + i, goals = gAlloc[idx] || 0, out = bs.monthlyBudget + loan + (due[idx] || 0) + goals;
    bal += bs.ownershipIncome - out; held += goals;
    const key = keyFromIdx(idx);
    points.push({ key, bal, out, maint: due[idx] || 0, goals, held });
    if (bal < low.bal) low = { bal, key };
    if (bal < 0 && !firstNeg) firstNeg = key;
  }
  // extra per partner per month that keeps the lowest point at zero
  const shortfall = low.bal < 0 ? -low.bal : 0, lowIdx = mIdx(low.key) - now;
  const perPartner = shortfall && lowIdx > 0 ? shortfall / lowIdx / Math.max(1, s.partners.length) : 0;
  return { points, start, held: held0, low, firstNeg, end: bal, perPartner, monthlyIn: bs.ownershipIncome, monthlyFixed: bs.monthlyBudget, loan, goalsMonthly: bs.goalsMonthly };
}

// The engine overhaul is paid from an hourly reserve: what should be set aside by now (hours since
// overhaul × reserve per hour) against what the flying fund actually holds.
// The engine reserve is spread over the hours the engine has left (TBO − hours since overhaul),
// not over the full TBO; any other reserve is spread over its own interval.
export function reserveHours(s, x) {
  if (x.id === 'res-engine') { const e = engineStatus(s); if (e.tbo > 0 && e.left > 0) return e.left; }
  return Number(x.intervalHours) || 0;
}
export function engineReserve(s) {
  const r = (s.running.reserves || []).find(x => x.id === 'res-engine'), eng = engineStatus(s);
  if (!r) return null;
  const hrs = reserveHours(s, r), cost = eff(s, r.cost, r.vatMode);
  const perHour = hrs > 0 ? cost / hrs : 0;
  return { perHour, cost, hours: hrs, left: eng.left, smoh: eng.smoh, tbo: eng.tbo, flyingFund: balances(s).flying, dueDate: eng.dueDate };
}

// ---------- Snag list (defects, over-g, hard landings) ----------
export const SNAG_TYPES = [['defect', 'Defect'], ['overg', 'Over-g'], ['hard', 'Hard landing'], ['overspeed', 'Overspeed'], ['overtemp', 'Engine over-limit'], ['other', 'Other']];
export const SNAG_SEV = [['ground', 'Do not fly until fixed'], ['soon', 'Fix soon (can fly)'], ['note', 'Note for next service']];
export const openSnags = s => (s.snags || []).filter(g => !g.fixedDate).sort((a, b) => SNAG_SEV.findIndex(x => x[0] === a.severity) - SNAG_SEV.findIndex(x => x[0] === b.severity) || b.date.localeCompare(a.date));
// Over-g, hard landing and overspeed need an inspection before the next flight (POH: inspect after exceeding limits).
export const snagNeedsInspection = t => ['overg', 'hard', 'overspeed', 'overtemp'].includes(t);

// ---------- Bookings ----------
export const bookingClash = (s, b) => (s.bookings || []).filter(x => x.id !== b.id && x.date === b.date && x.start < b.end && b.start < x.end);

// ---------- Weight & balance (POH section 5; ZS-MHV M&B 29 Sep 2025) ----------
// Arms in inches aft of datum, read from POH figure 5-2 and the sample loading problem (fig 5-1).
// The aircraft's own figures can be typed in (Weight & balance → Aircraft figures) and are kept in
// settings.wb; anything not filled in falls back to these defaults.
export const WB_DEFAULT = {
  empty: 1389.3, emptyArm: 12.77, maxGross: 1800, fuelLbPerGal: 6, fuelMaxGal: 40, bagMaxLb: 100,
  arms: { pilotFwd: 13.0, pilotAft: 16.0, rear: 44.7, fuel: 26.0, bag: 73.0 },
  // CG limits (POH 1-4): +11.5 to +18.5 at 1550 lb or less, +13.5 to +18.5 at 1800 lb; points are [CG in, weight lb]
  envelope: [[11.5, 1300], [11.5, 1550], [13.5, 1800], [18.5, 1800], [18.5, 1300]],
  source: 'Empty weight from the ZS-MHV mass & balance of 29 Sep 2025. Arms from POH fig. 5-1 and 5-2, CG limits from POH 1-4.'
};
const num = (v, d) => { const n = Number(v); return v === '' || v == null || !isFinite(n) ? d : n; };
export const validEnvelope = env => Array.isArray(env) && env.filter(p => Array.isArray(p) && isFinite(p[0]) && isFinite(p[1]) && p[1] > 0).length >= 3;
export function wbConfig(s) {
  const c = s?.settings?.wb, D = WB_DEFAULT;
  if (!c) return { ...D, arms: { ...D.arms }, custom: false };
  const arms = {}; for (const k of Object.keys(D.arms)) arms[k] = num(c.arms?.[k], D.arms[k]);
  return { empty: num(c.empty, D.empty), emptyArm: num(c.emptyArm, D.emptyArm), maxGross: num(c.maxGross, D.maxGross), fuelLbPerGal: num(c.fuelLbPerGal, D.fuelLbPerGal),
    fuelMaxGal: num(c.fuelMaxGal, D.fuelMaxGal), bagMaxLb: num(c.bagMaxLb, D.bagMaxLb), arms,
    envelope: validEnvelope(c.envelope) ? c.envelope.map(p => [Number(p[0]), Number(p[1])]) : D.envelope.map(p => [...p]),
    source: c.source || '', updated: c.updated || '', custom: true };
}
// Forward and aft CG limits at a weight: where a level line at that weight crosses the envelope outline.
export function cgRange(env, w) {
  const xs = [];
  for (let i = 0; i < env.length; i++) {
    const [c1, w1] = env[i], [c2, w2] = env[(i + 1) % env.length];
    if (w < Math.min(w1, w2) - 1e-9 || w > Math.max(w1, w2) + 1e-9) continue;
    if (Math.abs(w2 - w1) < 1e-9) xs.push(c1, c2); else xs.push(c1 + (w - w1) / (w2 - w1) * (c2 - c1));
  }
  return xs.length ? [Math.min(...xs), Math.max(...xs)] : null;
}
export const LB = 2.20462, L_PER_GAL = 3.78541;
export function wbCalc({ pilotKg = 0, rearKg = 0, fuelL = 0, bagKg = 0, seat = 'aft', landFuelL = 0 }, cfg = wbConfig(null)) {
  const A = cfg.arms, pilotArm = seat === 'fwd' ? A.pilotFwd : A.pilotAft, env = cfg.envelope;
  const ws = env.map(p => p[1]), minW = Math.min(...ws), topW = Math.max(...ws);
  const items = [
    { k: 'empty', label: 'Empty (incl. oil)', lb: cfg.empty, arm: cfg.emptyArm },
    { k: 'pilot', label: 'Front seat', lb: pilotKg * LB, arm: pilotArm },
    { k: 'rear', label: 'Rear seat', lb: rearKg * LB, arm: A.rear },
    { k: 'bag', label: 'Baggage', lb: bagKg * LB, arm: A.bag },
    { k: 'fuel', label: 'Fuel', lb: fuelL / L_PER_GAL * cfg.fuelLbPerGal, arm: A.fuel }
  ].map(i => ({ ...i, mom: i.lb * i.arm }));
  const pt = list => { const w = list.reduce((a, i) => a + i.lb, 0), m = list.reduce((a, i) => a + i.mom, 0); return { w, m, cg: w ? m / w : 0 }; };
  const to = pt(items);
  const landFuelLb = Math.min(fuelL, landFuelL) / L_PER_GAL * cfg.fuelLbPerGal;
  const land = pt([...items.filter(i => i.k !== 'fuel'), { lb: landFuelLb, mom: landFuelLb * A.fuel }]);
  const check = p => {
    const out = [];
    if (p.w > cfg.maxGross + 0.05) out.push(`${Math.max(1, Math.ceil(p.w - cfg.maxGross))} lb over the ${Math.round(cfg.maxGross)} lb maximum`);
    const r = cgRange(env, Math.min(p.w, topW));
    if (p.w > topW + 0.05 && p.w <= cfg.maxGross + 0.05) out.push(`Weight above the top of the envelope (${Math.round(topW)} lb)`);
    if (p.w < minW - 0.05) out.push(`Weight below the bottom of the envelope (${Math.round(minW)} lb)`);
    else if (r) { if (p.cg < r[0] - 0.005) out.push(`CG ${(r[0] - p.cg).toFixed(2)} in forward of the limit`); if (p.cg > r[1] + 0.005) out.push(`CG ${(p.cg - r[1]).toFixed(2)} in aft of the limit`); }
    return out;
  };
  // most fuel that still keeps take-off within weight and CG
  const noFuel = items.filter(i => i.k !== 'fuel');
  let maxFuelL = 0;
  for (let l = 0; l <= cfg.fuelMaxGal * L_PER_GAL + 0.01; l += 1) { const lb = l / L_PER_GAL * cfg.fuelLbPerGal; if (!check(pt([...noFuel, { lb, mom: lb * A.fuel }])).length) maxFuelL = l; }
  return { items, to: { ...to, problems: check(to), range: cgRange(env, Math.min(Math.max(to.w, minW), topW)) }, land: { ...land, problems: check(land) },
    maxFuelL: Math.min(maxFuelL, cfg.fuelMaxGal * L_PER_GAL), payloadLeftLb: cfg.maxGross - to.w, cfg };
}

// ---------- Maintenance plan ----------
const mIdx = key => { const [y, m] = key.slice(0, 7).split('-').map(Number); return y * 12 + m - 1; };
export const keyFromIdx = i => `${Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`;
export const PLAN_MONTHS = 60;

// Cost on the due date: today's price, optionally grown by the inflation rate from the price date.
export function inflated(cost, dueKey, pct) {
  const yrs = Math.max(0, (mIdx(dueKey) - mIdx(PRICE_DATE)) / 12);
  return (Number(cost) || 0) * Math.pow(1 + (Number(pct) || 0) / 100, yrs);
}

// ---------- Aircraft total time (tach) ----------
// The tach reading is the only hour figure we have. Total time on a date = the latest reading on or
// before that date + flights logged after the reading up to that date.
export function totalTime(s, date = todayISO()) {
  const rs = (s.tach || []).filter(r => r.date && r.tt !== '' && r.tt != null).sort((a, b) => a.date.localeCompare(b.date) || a.tt - b.tt);
  if (!rs.length) return null;
  const r = [...rs].reverse().find(x => x.date <= date) || rs[0];
  const fl = s.flights.filter(f => f.date > r.date && f.date <= date);
  const tt = Number(r.tt) + (date >= r.date ? sum(fl, f => f.hours) : -sum(s.flights.filter(f => f.date > date && f.date <= r.date), f => f.hours));
  return { tt: round2(tt), reading: r, flown: round2(sum(fl, f => f.hours)) };
}
export const latestTach = s => [...(s.tach || [])].sort((a, b) => b.date.localeCompare(a.date) || b.tt - a.tt)[0] || null;
// Total time when a task was last done: as entered, or worked out from its last-done date.
export function doneTT(s, t) {
  if (t.doneTT !== '' && t.doneTT != null) return Number(t.doneTT);
  if (t.lastDone && (s.tach || []).length) return totalTime(s, t.lastDone).tt;
  return null;
}
// Hours flown since a task was last done.
export function hoursSince(s, t) {
  const now = totalTime(s), at = doneTT(s, t);
  if (now && at != null) return round2(Math.max(0, now.tt - at));
  const from = t.baseDate || t.lastDone || '';
  return round2((Number(t.baseHours) || 0) + sum(s.flights.filter(f => f.date > from), f => f.hours));
}

export function freqText(t, s) {
  const m = Number(t.everyMonths) || 0, hh = Number(t.everyHours) || 0;
  if (t.follows) return 'At the same time as another task';
  const by = s ? s.maintenance.filter(x => (x.includes || []).includes(t.id)).map(x => x.item.split(':')[0]) : [];
  const after = by.length ? ` (restarts at each ${by.join(' / ')})` : '';
  if (m && hh) return `Every ${m} months or ${hh} h, whichever first${after}`;
  if (m) return `Every ${m} months${after}`;
  if (hh) return `Every ${hh} h${after}`;
  return 'Once';
}

// Projected occurrences of every task for the next PLAN_MONTHS months. Hours are projected at the
// planned hours a year; the earlier of the calendar and hour limits wins each time.
export function schedule(s) {
  const now = mIdx(monthKey()), end = now + PLAN_MONTHS - 1;
  const perMonth = (Number(s.running.hoursPerYear) || 0) / 12;
  const byId = Object.fromEntries(s.maintenance.map(t => [t.id, t]));
  const run = (t, resets = []) => {
    const em = Number(t.everyMonths) || 0, eh = Number(t.everyHours) || 0, out = [];
    if (t.done) return out;
    const start = t.startFrom ? mIdx(t.startFrom) : -Infinity;
    if (!em && !eh) { if (t.firstDue) { const d = Math.max(mIdx(t.firstDue), start); if (d <= end) out.push({ idx: d, basis: 'date' }); } return out; }
    let last = t.lastDone ? mIdx(t.lastDone) : (t.baseDate ? mIdx(t.baseDate) : now);
    let ref = Math.max(now, last), hrsAtRef = hoursSince(s, t), first = true, guard = 0;
    while (guard++ < 200) {
      let cal = em ? last + em : Infinity;
      if (first && t.firstDue && (!t.lastDone || t.firstDue > t.lastDone.slice(0, 7))) cal = mIdx(t.firstDue);
      const hrs = eh ? (perMonth > 0 ? ref + Math.max(0, Math.ceil((eh - hrsAtRef) / perMonth - 1e-9)) : Infinity) : Infinity;
      let next = Math.min(cal, hrs); const basis = hrs < cal ? 'hours' : 'date';
      if (!isFinite(next) || next > end) break;
      const prevPoint = first ? now - 1 : last;
      const r = resets.find(p => p > prevPoint && p <= next && p >= now);
      if (r !== undefined) { last = r; ref = r; hrsAtRef = 0; first = false; continue; }
      const overdue = next < now || (first && basis === 'hours' && hrsAtRef >= eh);
      if (next >= start) out.push({ idx: next, basis, overdue, hoursLeft: first ? round2(eh - hrsAtRef) : null });
      const at = Math.max(next, now);
      last = at; ref = at; hrsAtRef = 0; first = false;
    }
    return out;
  };
  const base = {};
  for (const t of s.maintenance) if (!t.follows) base[t.id] = run(t);
  const includedBy = {};
  for (const t of s.maintenance) for (const id of t.includes || []) (includedBy[id] ||= []).push(t.id);
  for (const id of Object.keys(includedBy)) if (byId[id] && !byId[id].follows) base[id] = run(byId[id], includedBy[id].flatMap(pid => (base[pid] || []).map(o => o.idx)).sort((a, b) => a - b));
  for (const t of s.maintenance) if (t.follows && !t.done) {
    const st = t.startFrom ? mIdx(t.startFrom) : -Infinity;
    base[t.id] = (base[t.follows] || []).filter(o => o.idx >= st).map(o => ({ ...o, hoursLeft: null }));
  }
  const occ = [];
  for (const t of s.maintenance) for (const [n, o] of (base[t.id] || []).entries())
    occ.push({ id: `${t.id}#${n}`, taskId: t.id, task: t, n, item: t.item, category: t.category, cost: eff(s, t.cost, t.vatMode), costIncl: vatSplit(s, t.cost, t.vatMode).incl, costExcl: vatSplit(s, t.cost, t.vatMode).excl, vatMode: t.vatMode || 'incl', costBasis: t.costBasis, dateBasis: t.dateBasis, reserve: !!t.reserve, due: keyFromIdx(o.idx), basis: o.basis, overdue: !!o.overdue, hoursLeft: o.hoursLeft });
  return occ.sort((a, b) => a.due.localeCompare(b.due) || a.item.localeCompare(b.item));
}

export function maintenancePlan(s, { inflate = false } = {}) {
  const pct = inflate ? Number(s.running.inflationPct) || 0 : 0;
  const items = schedule(s).filter(o => !o.reserve).map(o => ({ ...o, costDue: inflated(o.cost, o.due, pct), costDueIncl: inflated(o.costIncl, o.due, pct), costDueExcl: inflated(o.costExcl, o.due, pct) }));
  const open = items;
  const years = {};
  for (const it of items) {
    const y = it.due.slice(0, 4);
    (years[y] ||= { year: y, count: 0, total: 0, items: [] });
    years[y].count++; years[y].total += it.costDue; years[y].items.push(it);
  }
  const yearList = Object.values(years).sort((a, b) => a.year.localeCompare(b.year));
  const total = sum(items, i => i.costDue);
  const avgYear = total / (PLAN_MONTHS / 12);
  const biggest = yearList.slice().sort((a, b) => b.total - a.total)[0];
  // Smallest equal monthly saving that has the money there for every item on its due month.
  const now = mIdx(monthKey()), reserve = Number(s.running.maintenanceReserve) || 0;
  let cum = 0, perMonth = 0, binding = null; const overdue = [];
  for (const it of open) {
    cum += it.costDue;
    const n = mIdx(it.due) - now;
    if (n < 0 || it.overdue) overdue.push(it);
    const req = (cum - reserve) / Math.max(1, n);
    if (req > perMonth) { perMonth = req; binding = it; }
  }
  const next = open[0] || null;
  return { items, open, yearList, total, openTotal: total, avgYear, biggest, perMonth: Math.max(0, perMonth), binding, overdue, reserve, next, pct };
}

// Hour-limited tasks for the Flying hours page.
export function componentStatus(s) {
  const occ = schedule(s);
  return s.maintenance.filter(t => Number(t.everyHours) > 0 && !t.done).map(t => {
    const used = hoursSince(s, t), interval = Number(t.everyHours), left = round2(interval - used);
    const nx = occ.find(o => o.taskId === t.id);
    return { id: t.id, name: t.item.split(':')[0], task: t, interval, used, left, pct: Math.min(100, used / interval * 100),
      nextDue: nx?.due || '', byHours: nx?.basis === 'hours', freq: freqText(t, s),
      code: left <= 0 ? 'expired' : (left <= interval * 0.2 ? 'soon' : 'ok') };
  });
}

export function engineStatus(s) {
  const t = s.maintenance.find(x => x.id === 'mnt-engine');
  if (!t) return { smoh: 0, tbo: 0, left: 0, yearsLeft: Infinity, dueDate: '', doneTT: null, tt: null };
  const smoh = hoursSince(s, t), tbo = Number(t.everyHours) || 0, left = Math.max(0, tbo - smoh), hpy = Number(s.running.hoursPerYear) || 0;
  const yearsLeft = hpy ? left / hpy : Infinity, d = new Date(); d.setMonth(d.getMonth() + Math.round(yearsLeft * 12));
  return { smoh, tbo, left: round2(left), yearsLeft, dueDate: isFinite(yearsLeft) ? d.toISOString().slice(0, 10) : '', doneTT: doneTT(s, t), tt: totalTime(s) };
}

// Flying for one partner across a range of months: hours, extra hours over the covered hours
// each month, what that costs, what has been paid for it and what is still owed.
export function periodFlying(s, partnerId, fromKey, toKey) {
  const months = monthList(fromKey, toKey).map(k => {
    const x = flightSummary(s, k).find(r => r.partner.id === partnerId) || { hours: 0, extra: 0, owed: 0, extraPaid: 0 };
    const flights = s.flights.filter(f => f.partnerId === partnerId && monthKey(f.date) === k);
    return { month: k, hours: x.hours, extra: x.extra, owed: x.owed, paid: x.extraPaid, due: round2(Math.max(0, x.owed - x.extraPaid)), count: flights.length };
  });
  const t = f => round2(sum(months, f));
  return { months, hours: t(m => m.hours), extra: t(m => m.extra), owed: t(m => m.owed), paid: t(m => m.paid), due: t(m => m.due), count: months.reduce((a, m) => a + m.count, 0) };
}

export function periodRange(code, from, to) {
  const now = monthKey(), [y, m] = now.split('-').map(Number), key = (yy, mm) => { while (mm < 1) { mm += 12; yy--; } while (mm > 12) { mm -= 12; yy++; } return `${yy}-${String(mm).padStart(2, '0')}`; };
  switch (code) {
    case 'last': return [key(y, m - 1), key(y, m - 1)];
    case '3m': return [key(y, m - 2), now];
    case '12m': return [key(y, m - 11), now];
    case 'year': return [`${y}-01`, now];
    case 'tax': { const sy = m >= 3 ? y : y - 1; return [`${sy}-03`, now]; }
    case 'custom': return [from || now, to || now];
    default: return [now, now];
  }
}

export function runningCost(s) {
  const r = s.running, hpy = Number(r.hoursPerYear) || 0;
  const fuel = (Number(r.fuelBurnLph) || 0) * eff(s, r.avgasPerL, r.avgasVat);
  const oil = (Number(r.oilLph) || 0) * eff(s, r.oilPerL, r.oilVat);
  const reserves = r.reserves.map(x => ({ ...x, hours: reserveHours(s, x), perHour: reserveHours(s, x) > 0 ? eff(s, x.cost, x.vatMode) / reserveHours(s, x) : 0 }));
  const direct = fuel + oil + sum(reserves, x => x.perHour);
  const plan = maintenancePlan(s);
  const maintYear = plan.avgYear;
  const fixedYear = sum(s.budget, b => monthlyEquivalent(b, s)) * 12;
  const maintPerHour = hpy ? maintYear / hpy : 0, fixedPerHour = hpy ? fixedYear / hpy : 0;
  const allIn = direct + maintPerHour + fixedPerHour;
  const rate = rateFor(s);
  return { fuel, oil, reserves, direct, maintYear, fixedYear, maintPerHour, fixedPerHour, allIn, rate, hpy,
    yearDirect: direct * hpy, yearAllIn: allIn * hpy };
}

// ---------- What's coming up (home timeline) ----------
// Events in the next 365 days across the app: loan repayment, document expiries, insurance renewal,
// maintenance items and savings-goal dates. kind sets the colour.
export function upcoming(s, limit = 50) {
  const today = todayISO(), horizon = new Date(); horizon.setDate(horizon.getDate() + 365);
  const lim = horizon.toISOString().slice(0, 10), ev = [];
  for (const { L } of loansSummary(s).open) {
    if (!Number(L.monthlyPayment)) continue;
    const lp = loanPays(s, L);
    const last = lp.map(p => p.date).sort().pop() || L.startDate || today;
    const day = Math.min(28, Number(last.slice(8, 10)) || 1), d = new Date(today);
    let next = new Date(d.getFullYear(), d.getMonth(), day);
    const iso = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    if (iso(next) <= today || lp.some(p => monthKey(p.date) === monthKey(today))) next = new Date(d.getFullYear(), d.getMonth() + 1, day);
    ev.push({ date: iso(next), title: `Repayment: ${L.name || 'Loan'}`, sub: `R ${Math.round(L.monthlyPayment).toLocaleString('en-ZA')}`, kind: 'loan', href: `#/loan?id=${L.id}` });
  }
  for (const d of s.documents) if (d.expiryDate && d.expiryDate <= lim) ev.push({ date: d.expiryDate, title: d.name, sub: d.expiryDate < today ? 'Expired' : 'Expires', kind: d.expiryDate < today ? 'bad' : 'doc', href: `#/documents?open=${d.id}` });
  const ins = s.budget.find(b => /insurance/i.test(b.name) && b.frequency === 'annual');
  if (ins && !s.documents.some(d => /insurance/i.test(d.name) && d.expiryDate && d.expiryDate >= today)) {
    const y = today.slice(5) < '02-01' ? Number(today.slice(0, 4)) : Number(today.slice(0, 4)) + 1;
    ev.push({ date: `${y}-02-01`, title: 'Insurance renewal', sub: `R ${Math.round(ins.amount).toLocaleString('en-ZA')} a year`, kind: 'money', href: '#/budget' });
  }
  for (const o of schedule(s)) if (o.due + '-01' <= lim) ev.push({ date: o.due, month: true, title: o.item, sub: `R ${Math.round(o.cost).toLocaleString('en-ZA')}${o.costBasis === 'EST' ? ' · estimate' : ''}${o.basis === 'hours' ? ` · by hours${o.hoursLeft != null ? ` (${o.hoursLeft} h left)` : ''}` : ''}${o.overdue ? ' · overdue' : ''}`, kind: o.overdue ? 'bad' : 'mnt', href: '#/maintenance' });
  for (const c of componentStatus(s)) if (c.code !== 'ok') ev.push({ date: today, title: `${c.name}: ${c.left <= 0 ? `${Math.abs(c.left).toFixed(1)} h over` : `${c.left.toFixed(1)} h left`}`, sub: `${c.interval} h limit · ${c.used.toFixed(1)} h since last done`, kind: c.left <= 0 ? 'bad' : 'doc', href: '#/flights' });
  for (const g of s.goals) if (g.targetDate && g.targetDate <= lim) ev.push({ date: g.targetDate, title: g.name, sub: 'Savings target date', kind: 'goal', href: '#/goals' });
  const wk = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
  for (const b of s.bookings || []) if (b.date >= today && b.date <= wk) ev.push({ date: b.date, title: `Booked: ${(s.partners.find(p => p.id === b.partnerId) || {}).name || 'Partner'}`, sub: `${b.start}–${b.end}${b.note ? ' · ' + b.note : ''}`, kind: 'book', href: `#/bookings?d=${b.date}` });
  return ev.sort((a, b) => a.date.localeCompare(b.date)).slice(0, limit);
}
