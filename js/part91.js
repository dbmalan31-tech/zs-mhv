// SA Civil Aviation Regulations 2011, Part 91 (as amended to GN R2069/2022): the documents an owner
// must carry on board on every domestic flight (91.03.1(1)(b)) and the records kept at base.
// applies: 'yes' | 'no' (not applicable to ZS-MHV) | 'check' (only if one was issued)
export const PART91_VERSION = 1;
export const ON_BOARD = 'On board every flight · CAR 91.03.1';
export const AT_BASE = 'Kept at base · CAR 91.03';

export const PART91 = [
  { id: 'doc-certificate-of-registration', name: 'Certificate of registration', car: '91.03.1(1)(b)(i)', group: ON_BOARD, onBoard: true, applies: 'yes' },
  { id: 'doc-certificate-of-airworthiness', name: 'Certificate of airworthiness', car: '91.03.1(1)(b)(ii)', group: ON_BOARD, onBoard: true, applies: 'yes', remindDays: 90 },
  { id: 'doc-radio-station-licence-icasa', name: 'Aircraft radio station licence (ICASA)', car: '91.03.1(1)(b)(iv)', group: ON_BOARD, onBoard: true, applies: 'yes', remindDays: 90 },
  { id: 'doc-annual-inspection-mpi-certificate-of-release-to-service', name: 'Certificate of release to service (CRS) & MPI', car: '91.03.1(1)(b)(v), 91.03.7', group: ON_BOARD, onBoard: true, applies: 'yes', remindDays: 60,
    rule: 'One copy on board, a second copy filed at the aircraft\'s base. Keep for 12 months from issue. Only valid while the CofA is valid.' },
  { id: 'doc-airplane-flight-manual-afm', name: 'Airplane Flight Manual (AFM)', car: '91.03.1(1)(b)(vi), 91.03.2', group: ON_BOARD, onBoard: true, applies: 'yes',
    rule: 'The approved AFM, kept current with amendments.' },
  { id: 'doc-pilot-s-operating-handbook-poh', name: 'Pilot\'s Operating Handbook (POH)', car: '91.03.2 (equivalent document)', group: ON_BOARD, onBoard: true, applies: 'yes' },
  { id: 'doc-aircraft-checklists', name: 'Aircraft checklists (normal, abnormal, emergency)', car: '91.03.3', group: ON_BOARD, onBoard: true, applies: 'yes',
    rule: 'A checklist system for all phases of flight. The app\'s Quick ref has them, but carry a printed copy.' },
  { id: 'doc-weight-balance-report', name: 'Mass and balance report', car: '91.03.1(1)(b)(vii)', group: ON_BOARD, onBoard: true, applies: 'yes' },
  { id: 'doc-flight-folio', name: 'Flight folio', car: '91.03.1(1)(b)(viii), 91.03.5, 91.03.6', group: ON_BOARD, onBoard: true, applies: 'yes',
    rule: 'Carried at all times and kept up to date by the PIC, with fuel and oil uplifts. Keep for 5 years after the last entry. Fuel and oil records: 3 months.' },
  { id: 'doc-interception-signals', name: 'Visual signals for intercepting and intercepted aircraft', car: '91.03.1(1)(b)(xi)', group: ON_BOARD, onBoard: true, applies: 'yes',
    rule: 'A card with the interception procedures and visual signals.' },
  { id: 'doc-noise-certificate', name: 'Noise certificate', car: '91.03.1(1)(b)(x)', group: ON_BOARD, onBoard: true, applies: 'check',
    rule: 'Only if a noise certificate has been issued for the aircraft type.' },
  { id: 'doc-mel', name: 'Minimum equipment list (MEL)', car: '91.03.1(1)(b)(ix)', group: ON_BOARD, onBoard: true, applies: 'no',
    rule: 'Only if an MEL has been approved for the aircraft.' },
  { id: 'doc-special-flight-permit', name: 'Special flight permit', car: '91.03.1(1)(b)(xiii)', group: ON_BOARD, onBoard: true, applies: 'no',
    rule: 'Only when one has been issued, for example for a ferry flight.' },
  { id: 'doc-licence-to-operate-air-service', name: 'Licence to operate an air service', car: '91.03.1(1)(b)(xii)', group: ON_BOARD, onBoard: true, applies: 'no',
    rule: 'Commercial operations only. Not needed for private flying.' },
  { id: 'doc-aircraft-logbook', name: 'Aircraft (airframe) logbook', car: '91.03.9', group: AT_BASE, onBoard: false, applies: 'yes',
    rule: 'Not carried in the aircraft unless it is flown somewhere for maintenance. Entries within 48 hours. Keep until 6 months after the airframe is destroyed.' },
  { id: 'doc-engine-logbook', name: 'Engine logbook', car: '91.03.9', group: AT_BASE, onBoard: false, applies: 'yes',
    rule: 'Not carried in the aircraft unless it is flown somewhere for maintenance. Keep until 6 months after the engine is destroyed.' },
  { id: 'doc-propeller-logbook', name: 'Propeller logbook', car: '91.03.9', group: AT_BASE, onBoard: false, applies: 'yes',
    rule: 'Not carried in the aircraft unless it is flown somewhere for maintenance. Keep until 6 months after the propeller is destroyed.' }
];
// Pilot licence and medical certificate of each crew member: 91.03.1(1)(b)(iii)
export const CREW_CAR = '91.03.1(1)(b)(iii)';

// Adds missing Part 91 documents and labels existing ones. Numbers, dates, files and notes the
// partners entered are kept.
export function applyPart91(documents) {
  for (const p of PART91) {
    let d = documents.find(x => x.id === p.id);
    if (!d) { d = { id: p.id, number: '', issueDate: '', expiryDate: '', remindDays: p.remindDays ?? 0, notes: '', fileIds: [] }; documents.push(d); }
    Object.assign(d, { name: p.name, group: p.group, car: p.car, onBoard: p.onBoard, rule: p.rule || '' });
    if (!d.applies) d.applies = p.applies;
  }
  for (const d of documents) if (/^Medical certificate|^Pilot licence/.test(d.name)) { d.car = CREW_CAR; d.onBoard = true; d.applies ||= 'yes'; }
  // keep the on-board list in regulation order
  const rank = id => { const i = PART91.findIndex(p => p.id === id); return i < 0 ? 999 : i; };
  documents.sort((a, b) => rank(a.id) - rank(b.id));
  return documents;
}
