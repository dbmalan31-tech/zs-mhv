// Seed data from ZS-MHV_Maintenance_Forecast_2027-2031.pdf (prepared 20 Dec 2026).
// Costs are ZAR incl. VAT at December 2026 prices. M01 (correct AFM) is left out: already verified.
// dateBasis: FACT = from logbooks, ASSUM = assumed.  costBasis: INPUT = partners' figure, EST = estimate.
export const FORECAST_VERSION = 7;
export const PRICE_DATE = '2026-12';

// Each maintenance item is a repeating TASK. It falls due after everyMonths, or everyHours of flying,
// whichever comes first (leave either blank). A task with neither happens once, on firstDue.
//   lastDone   when it was last done (calendar count starts here)
//   baseHours  hours flown since it was last done, as at baseDate (flights after baseDate are added)
//   firstDue   optional: overrides the next calendar due date once (e.g. MPI first due Jan 2028)
//   startFrom  optional: no occurrences before this month (e.g. CMP checks only from 2030)
//   follows    optional: done at the same time as another task (e.g. CMP checks at each MPI)
//   includes   optional: doing this also counts as doing these tasks (an MPI includes the oil change)
//   reserve    true: paid from the hourly reserve, so left out of the monthly maintenance saving
// Costs are ZAR incl. VAT at December 2026 prices (forecast prepared 20 Dec 2026). The AFM item (M01) is
// left out: already verified.
const task = (id, item, category, cost, o = {}) => ({
  id: 'mnt-' + id, item, category, cost, vatMode: 'excl', costBasis: 'EST', dateBasis: 'ASSUM', everyMonths: '', everyHours: '',
  lastDone: '', doneTT: '', baseHours: 0, baseDate: '', firstDue: '', startFrom: '', follows: '', includes: [], reserve: false,
  done: false, history: [], notes: '', ...o
});

export function forecastItems() {
  return [
    task('mpi', 'MPI', 'MPI', 70000, { costBasis: 'INPUT', everyMonths: 12, everyHours: 100, lastDone: '2027-01-01', baseDate: '2027-01-01', includes: ['mnt-oil'],
      notes: 'Last done: new MPI at the Jan 2027 handover (seller). Includes the oil change, wood-spar AD 2000-25-02 R1, pitot-static, transponder & compass checks.' }),
    task('oil', 'Oil change and oil analysis', 'Oil', 6000, { everyHours: 50, lastDone: '2027-01-01', baseDate: '2027-01-01', notes: 'Every 50 h, counted from the last oil change or MPI. Last done with the Jan 2027 handover MPI.' }),
    task('cmpset', 'CMP set-up: engine condition monitoring programme', 'CMP', 12000, { firstDue: '2030-01', notes: 'Needed once the engine reaches 12 years since its 2018 overhaul (2030)' }),
    task('cmpchk', 'CMP checks: borescope, oil analysis, trend review', 'CMP', 5500, { follows: 'mnt-mpi', startFrom: '2030-01', notes: 'At each MPI once the CMP has started (from 2030)' }),
    task('elt', 'ELT battery', 'Component', 8000, { firstDue: '2028-07', notes: "Maker's battery life: set 'every … months' from the label" }),
    task('acbat', 'Aircraft battery', 'Component', 8000, { everyMonths: 48, firstDue: '2028-07', notes: 'About 4 years; age to confirm' }),
    task('prop', 'Propeller overhaul: Hartzell HC-C2YR-4CF', 'Overhaul', 85000, { everyMonths: 72, everyHours: 1000, lastDone: '2024-07-01', doneTT: 1551.1, baseHours: 46, baseDate: '2025-11-30', notes: 'Aerobatic limit 1 000 h or 72 months. 46 h since overhaul at Nov 2025.' }),
    task('mag', 'Magneto overhaul: 2 × Slick 4371', 'Overhaul', 30000, { everyMonths: 96, lastDone: '2022-07-01', notes: '8 years (modelled); no engine overhaul to pair with' }),
    task('gov', 'Governor overhaul: Woodward', 'Overhaul', 30000, { dateBasis: 'FACT', everyMonths: 72, lastDone: '2025-11-01', notes: '6 years from the November 2025 overhaul' }),
    task('engine', 'Engine overhaul: Lycoming AEIO-360-H1A', 'Overhaul', 700000, { vatMode: 'incl', everyHours: 1600, lastDone: '2018-01-01', doneTT: 1407.6, baseHours: 189.5, baseDate: '2025-11-30', reserve: true,
      notes: '1 600 h under a CMP. Paid from the engine reserve in the hourly rate. Without a CMP the 12-year limit makes it due in 2030.' })
  ];
}

// Hour-based running cost inputs (editable in the app). Oil CHANGES are in the maintenance plan,
// so the hourly rate only counts oil top-ups, to avoid counting them twice.
export function runningDefaults() {
  return {
    fuelBurnLph: 36,          // ≈ 9.5 US gal/h, POH 75% cruise (POH 4-12)
    avgasPerL: 34,            // update with the current pump price
    oilLph: 0.25,             // top-up oil used per flight hour
    oilPerL: 220,
    hoursPerYear: 50,
    inflationPct: 6,
    pricesUpdated: '2026-12-20',
    reserves: [
      { id: 'res-engine', name: 'Engine overhaul (Lycoming AEIO-360-H1A)', cost: 700000, intervalHours: 1600, vatMode: 'incl', note: '1 600 h TBO under a CMP; spread over the hours left on the engine' }
    ],
    maintenanceReserve: 0     // money already set aside for the schedule
  };
}

export const OUTSIDE_FORECAST = [
  ['Engine overhaul', 'R700,000', 'About 2055 at 50 h a year under a CMP. Recovered through the hourly engine reserve.'],
  ['Unscheduled repairs', 'About R42,500 a year', "Left out by the partners' choice; paid as they arise."],
  ['Transponder replacement', 'R75,000 – R90,000', 'Likely within five years, no date (the Narco fails when it fails). Listed under future costs.'],
  ['Insurance renewal', 'R29,655 a year', 'Not maintenance. Due 1 February each year. In the monthly budget.']
];

// Aircraft total time (tach) is the only hour figure we can read. Everything with an hour limit
// is worked out as: total time now − total time when it was last done.
export const TT_DONE = { 'mnt-engine': 1407.6, 'mnt-prop': 1551.1 };   // 1597.1 − 189.5 SMOH, 1597.1 − 46.0 TSO (CRMAs, 25 Nov 2025)
export const tachDefaults = () => [
  { id: 'tach-crma-2025', date: '2025-11-25', tt: 1597.1, note: 'CRMAs and Release to Service, 25 Nov 2025' },
  { id: 'tach-photo-2026', date: '2026-12-15', tt: 1600.4, note: 'Tachometer photo, Dec 2026' }
];
