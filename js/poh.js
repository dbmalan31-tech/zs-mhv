// Quick-reference content transcribed from the American Champion Super Decathlon (8KCAB) Pilot's Operating Manual
// (file 8KCAB-POH.pdf). Page numbers are the POH's own (section-page). All speeds are MPH as printed in the POH.
// ZS-MHV is a Bellanca 8KCAB, S/N 599-80, Lycoming AEIO-360-H1A (180 hp). The aircraft's FAA-approved AFM is the
// authority wherever it differs from the POH.

const C = 'checklist', L = 'list';
const card = (id, section, kind, title, page, items, notes = '') => ({
  id: 'poh-' + id, section, kind, title, page, notes, fileIds: [],
  items: items.map(([label, value], i) => ({ id: `poh-${id}-${i}`, label, value: value ?? '' }))
});

export const POH_VERSION = 1;

export function pohRefs() {
  return [
    // ------------------------------------------------------------------ SPEEDS & LIMITATIONS
    card('airspeeds', 'limits', L, 'Airspeed limitations (MPH CAS)', 'POH 1-2, 4-2', [
      ['Vne: never exceed (red line)', '200 CAS (≈206 IAS)'],
      ['Caution range (yellow arc)', '160 – 200, smooth air only'],
      ['Vno: max structural cruise (end of green)', '160 CAS (≈163 IAS)'],
      ['Normal operating range (green arc)', '54 – 160'],
      ['Va: manoeuvring, Normal category', '121 (placard: 121 mph / 105 kt CAS)'],
      ['Va: manoeuvring, Acrobatic category', '132'],
      ['Severe turbulence: do not exceed', '121 IAS'],
      ['Left window: do not open above', '130'],
      ['Demonstrated crosswind (90°)', '17 kt (20 mph)']
    ], 'Va: no full or abrupt control movements above this speed. CAS→IAS from the calibration table (POH 4-2): 140→141, 160→163, 180→184, 200→206.'),
    card('opspeeds', 'limits', L, 'Operating speeds (MPH IAS)', 'POH 2-4…2-9, 3-10…3-21', [
      ['Lift-off, normal take-off', '55 – 60'],
      ['Obstacle take-off: hold to 50 ft', '58'],
      ['Vx: best angle of climb', '58'],
      ['Vy: best rate of climb', '80'],
      ['Normal climb', '75 – 80'],
      ['Cruise climb (visibility / cooling)', '80 – 90'],
      ['Approach: normal', '70 – 75 (+5 in gusts)'],
      ['Approach: wheel landing, gusty / crosswind', '75 – 80'],
      ['Approach: obstacle / short field', '60'],
      ['Glide / forced landing', '75 (70 minimum)'],
      ['Precautionary landing approach', '75 (70 minimum)'],
      ['Engine air restart', '80 minimum'],
      ['After in-flight overstress', '70 – 80']
    ]),
    card('stall', 'limits', L, 'Stall speeds (MPH CAS, power off, 1800 lb)', 'POH 4-2', [
      ['Wings level (0°)', '53'],
      ['20° bank', '55'],
      ['30° bank', '61'],
      ['40° bank', '75']
    ], 'Stall warning horn sounds 5–10 mph before the stall (POH 2-7). The 40° figure is copied as printed.'),
    card('weights', 'limits', L, 'Weight, balance & load factors', 'POH 1-4, 1-7, 5-1', [
      ['Max gross weight (Normal & Acrobatic)', '1800 lb'],
      ['CG range at 1800 lb', '+13.5 to +18.5 in'],
      ['CG range at 1550 lb or less', '+11.5 to +18.5 in'],
      ['Datum', 'Wing leading edge'],
      ['Load factors: Normal category', '+5 g / −3 g'],
      ['Load factors: Acrobatic category', '+6 g / −5 g'],
      ['Max baggage', '100 lb (Normal category only)'],
      ['Baggage during aerobatics', 'NONE: no baggage or loose articles']
    ], 'Rear CG limit is critical for aerobatic flight. Never exceed the load factors regardless of weight.'),
    card('engine', 'limits', L, 'Powerplant limits & gauge markings', 'POH 1-3', [
      ['Engine', 'Lycoming AEIO-360-H1A, 180 hp'],
      ['Propeller (per POH)', 'Hartzell HC-C2YR-4CF / FC7666A-2, constant speed'],
      ['Fuel, minimum grade', '100/130 (Avgas 100LL)'],
      ['RPM: maximum (red radial)', '2700'],
      ['RPM: green arcs', '500 – 2000 and 2250 – 2700'],
      ['RPM: avoid continuous operation (red arc)', '2000 – 2250'],
      ['RPM: avoid aerobatic operation (red arc)', '2600 – 2700'],
      ['CHT: maximum (red radial)', '500 °F'],
      ['CHT: green arc', 'up to 500 °F (lower figure illegible in POH scan)'],
      ['Oil temp: green / max', '100 – 245 °F / 245 °F'],
      ['Oil pressure: green arc', '60 – 100 psi'],
      ['Oil pressure: yellow arc', '25 – 60 psi'],
      ['Oil pressure: min / max (red)', '25 / 100 psi'],
      ['Fuel pressure: green / min / max', '14 – 45 / 14 / 45 psi']
    ]),
    card('fluids', 'limits', L, 'Fuel, oil & servicing', 'POH 1-5, 1-8, 3-15, 6-7, 6-11, 7-2', [
      ['Fuel capacity', '2 × 20 US gal wing tanks, 40 gal usable'],
      ['Gauge reads "E"', 'Remaining fuel cannot be used safely'],
      ['Header tank', '1.5 gal (about 2 min inverted at full power)'],
      ['Header refill', 'About 1 min upright, positive g'],
      ['Oil sump capacity', '8 qt (dipstick max)'],
      ['Oil: normal level / aerobatic minimum', '6 – 7 qt / 6 qt'],
      ['Oil change', 'Every 25 h'],
      ['Tyres', '6.00 × 6, 4 or 6 ply'],
      ['Brake fluid', 'MIL-H-5606']
    ]),
    card('ops', 'limits', L, 'Kinds of operation & aerobatic limits', 'POH 1-5 … 1-7', [
      ['Approved operations', 'VFR day or night'],
      ['Icing', 'Flight into known icing PROHIBITED'],
      ['Solo', 'From FRONT seat only'],
      ['Normal category', 'No aerobatics, including spins'],
      ['Not approved', 'Tail slides and lomcevaks'],
      ['Inverted: minimum oil pressure', '60 psi (monitor while inverted)'],
      ['Inverted flight', 'About 2 min on header tank; then fuel starvation possible'],
      ['Spin recovery (placard)', 'Full opposite rudder, neutralise elevator']
    ]),
    card('aero', 'limits', L, 'Aerobatic entry speeds (MPH IAS)', 'POH 1-6, 3-17, 3-18', [
      ['Loop (normal or inverted)', '140'],
      ['Immelmann', '145'],
      ['Hammerhead', '140'],
      ['Hammerhead (inverted entry & exit)', '140'],
      ['Snap roll (normal or inverted)', '90'],
      ['English bunt', '70'],
      ['Vertical ½ slow roll up', '160'],
      ['Vertical slow roll up', '180'],
      ['Vertical slow roll down', '60'],
      ['Slow or barrel roll', '130'],
      ['Outside loop (enter from top)', '70'],
      ['Horizontal eight (inside–outside)', '140'],
      ['Spin (normal or inverted)', 'Stall']
    ], 'Above Vno (160 CAS) in smooth air only. No full or abrupt control use above manoeuvring speed.'),

    // ------------------------------------------------------------------ NORMAL PROCEDURES
    card('preflight', 'normal', C, 'Pre-flight inspection', 'POH 3-2 … 3-5', [
      ['CABIN: door & release mechanism', 'CHECK'],
      ['Flight controls', 'FREE'],
      ['Magneto & electrical switches', 'OFF (check lights & stall warning)'],
      ['Fuel quantity gauge', 'CHECK'],
      ['Fuel shut-off valve', 'ON'],
      ['Seat belts', 'CHECK, secure rear if unused'],
      ['ELT', 'ARMED'],
      ['Before aerobatics: loose articles', 'REMOVED'],
      ['RIGHT WING: root fairing & greenhouse', 'SECURE'],
      ['Aileron', 'CONDITION, FREE, SECURE'],
      ['Wing tip & light', 'CHECK'],
      ['Lift struts: straight, no dents, drain holes clear', 'CHECK'],
      ['Tie-down', 'REMOVE'],
      ['Fuel quantity, cap secure', 'CHECK'],
      ['RIGHT MAIN GEAR: chocks', 'REMOVE'],
      ['Tyre, brake, wheel fairing', 'CHECK'],
      ['NOSE: windshield', 'CLEAN'],
      ['Oil quantity, dipstick secure', 'CHECK'],
      ['Gascolator', 'DRAIN & SAMPLE'],
      ['Engine compartment, cowling, inspection door', 'CHECK'],
      ['Propeller & spinner', 'CHECK'],
      ['Air filter, landing light', 'CHECK'],
      ['LEFT MAIN GEAR', 'As right'],
      ['LEFT WING: as right wing, plus fuel vent', 'UNOBSTRUCTED'],
      ['Stall warning vane', 'FREE'],
      ['Pitot tube', 'UNOBSTRUCTED'],
      ['FUSELAGE LEFT: fabric, windows', 'CHECK'],
      ['Fuel belly drain', 'DRAIN & SAMPLE'],
      ['Antennas', 'SECURE'],
      ['EMPENNAGE: stabiliser & brace wires', 'CHECK'],
      ['Fin, tail light, elevator, trim tab, rudder', 'CHECK'],
      ['Tail wheel', 'CHECK'],
      ['Tail tie-down', 'REMOVE'],
      ['FUSELAGE RIGHT', 'As left (no fuel drain)']
    ]),
    card('beforestart', 'normal', C, 'Before starting', 'POH 3-6', [
      ['Seat belts / shoulder harness', 'FASTENED'],
      ['Fuel shut-off valve', 'ON'],
      ['Brakes', 'SET'],
      ['Electrical switches', 'OFF'],
      ['Cabin door', 'CLOSED'],
      ['Flight controls', 'FREE & CORRECT'],
      ['Radios', 'OFF']
    ]),
    card('start', 'normal', C, 'Starting', 'POH 3-7', [
      ['Pre-flight inspection', 'COMPLETE'],
      ['Cabin door', 'SECURED'],
      ['Seat belts & harnesses', 'FASTENED or STOWED'],
      ['Fuel shut-off valve', 'ON'],
      ['Brakes', 'SET'],
      ['Propeller control', 'FULL INCREASE'],
      ['Alternate air', 'COLD'],
      ['Electrical & radio switches', 'OFF'],
      ['Master switch', 'ON'],
      ['Prime (as required): mixture', 'FULL RICH'],
      ['Prime: throttle', '¼ – ½ inch OPEN'],
      ['Prime: electric fuel pump', 'ON until pressure, then OFF'],
      ['Mixture', 'IDLE CUT-OFF'],
      ['Throttle', '½ – 1 inch OPEN'],
      ['Magneto switches', 'BOTH ON'],
      ['Propeller area', 'CLEAR'],
      ['Starter', 'ENGAGE, release when engine fires'],
      ['Mixture', 'FULL RICH after engine fires'],
      ['Throttle', '1000 – 1200 RPM'],
      ['Oil pressure', 'CHECK within 30 seconds'],
      ['Electrical & radio switches', 'AS DESIRED']
    ], 'Do not over-prime (fire hazard). Starter: 30 s maximum, then 2 min cooling.'),
    card('flooded', 'normal', C, 'Flooded engine start', 'POH 3-7', [
      ['Electric fuel pump', 'OFF'],
      ['Mixture', 'IDLE CUT-OFF'],
      ['Throttle', 'FULL OPEN'],
      ['Magneto switches', 'OFF'],
      ['Starter', 'ENGAGE for several revolutions'],
      ['Repeat normal start', 'NO PRIME']
    ]),
    card('beforeto', 'normal', C, 'Before take-off', 'POH 3-9', [
      ['Brakes', 'SET'],
      ['Flight controls', 'FREE & CORRECT'],
      ['Elevator trim', 'TAKE-OFF'],
      ['Flight instruments / radios', 'CHECK & SET'],
      ['Master switch', 'ON'],
      ['Fuel shut-off valve', 'ON'],
      ['Mixture', 'FULL RICH (lean for altitude)'],
      ['Engine instruments', 'NORMAL'],
      ['Run-up', '1800 RPM, stick FULL BACK'],
      ['Magnetos', '175 RPM max drop, 50 RPM max difference'],
      ['Propeller', 'CYCLE (300–500 RPM drop), back to high RPM'],
      ['Alternate air', 'CHECK, then COLD'],
      ['Engine instruments', 'IN THE GREEN'],
      ['Throttle', '1000 RPM'],
      ['Electric fuel pump', 'ON'],
      ['Cabin door & windows', 'CLOSED & LATCHED'],
      ['Seat belts / harness', 'FASTENED']
    ], 'Run up into wind, keep high power to a minimum, stick full aft to prevent nose-over.'),
    card('takeoff', 'normal', C, 'Take-off: normal', 'POH 3-10', [
      ['Throttle', 'FULL, smoothly'],
      ['Engine instruments', 'CHECK take-off power'],
      ['Attitude', 'RAISE TAIL'],
      ['Lift-off', '55 – 60 mph'],
      ['Climb', '75 – 80 mph']
    ], 'Brakes are very sensitive in the level attitude: steer with rudder. Abort if the engine runs rough or accelerates sluggishly.'),
    card('takeoffshort', 'normal', C, 'Take-off: obstacle / soft field', 'POH 3-11', [
      ['OBSTACLE: power', 'FULL, rapidly but smoothly'],
      ['Attitude', 'THREE-POINT (tail down)'],
      ['Speed until clear of 50 ft', '58 mph'],
      ['SOFT FIELD: attitude', 'TAIL LOW, clear of ground'],
      ['Lift-off', 'AS SOON AS POSSIBLE'],
      ['After lift-off', 'LEVEL to build speed before climbing']
    ], 'If power fails in climb-out, pitch forward to a safe power-off speed immediately.'),
    card('climb', 'normal', C, 'Climb', 'POH 3-12', [
      ['Throttle', 'FULL OPEN'],
      ['Propeller', 'FULL INCREASE'],
      ['Mixture', 'Lean only for smooth running'],
      ['Airspeed', '75 – 80 mph (Vy 80, Vx 58)'],
      ['Electric fuel pump', 'OFF at safe altitude, check fuel pressure in green']
    ]),
    card('cruise', 'normal', C, 'Cruise', 'POH 3-13, 4-5', [
      ['Level off', 'TRIM'],
      ['Airspeed', 'ACCELERATE'],
      ['Power', 'SET (max cruise normally 75%)'],
      ['Mixture', 'LEAN below 75% power (peak EGT)'],
      ['Alternate air', 'Only briefly to check for ice'],
      ['Fuel burn guide (US gal/h)', '75% ≈ 9.5–9.7 · 65% ≈ 8.5–8.8 · 55% ≈ 7.6–7.9']
    ]),
    card('aerobatics', 'normal', C, 'Before aerobatics', 'POH 1-5, 3-14, 3-15', [
      ['Weight & CG', 'WITHIN aerobatic envelope, ≤ 1800 lb'],
      ['Baggage & loose articles', 'NONE'],
      ['Parachutes', 'WORN (strongly recommended)'],
      ['Harnesses', 'TIGHT'],
      ['Oil quantity', '6 qt minimum'],
      ['Altitude', 'SUFFICIENT for recovery'],
      ['Clearing turns', '90° each way'],
      ['Air', 'SMOOTH (no aerobatics in turbulence)'],
      ['During: oil pressure', 'MONITOR (min 60 psi inverted)'],
      ['During: inverted time', '≤ 2 min, then ≥ 1 min upright to refill']
    ], 'Derived from the POH aerobatics text and limitations, not a printed POH checklist.'),
    card('descent', 'normal', C, 'Descent', 'POH 3-19', [
      ['Mixture', 'FULL RICH'],
      ['Throttle', 'REDUCE as desired'],
      ['Airspeed', 'AS DESIRED']
    ], 'Keep enough power for CHT and oil temperature in the green. Avoid windmilling the engine.'),
    card('landing', 'normal', C, 'Landing: normal', 'POH 3-20', [
      ['Seat belt & shoulder harness', 'FASTENED'],
      ['Propeller', 'FULL INCREASE'],
      ['Mixture', 'RICH'],
      ['Electric fuel pump', 'ON'],
      ['Brakes', 'FIRM, park brake OFF'],
      ['Approach airspeed', '70 – 75 mph'],
      ['Throttle', 'AS REQUIRED for glide path'],
      ['After touchdown', 'POWER OFF, brake as required'],
      ['Electric fuel pump', 'OFF']
    ], 'Gusty: +5 mph. Wheel landing in gusts/crosswind: approach 75–80 mph. No brakes until tail wheel is down; stick FULL AFT for braking.'),
    card('landingshort', 'normal', C, 'Landing: short / soft field', 'POH 3-21', [
      ['SHORT: approach airspeed', '60 mph'],
      ['Throttle', 'To control rate of descent'],
      ['Slip', 'AS NECESSARY'],
      ['Touchdown', 'FULL STALL three-point, stick full back'],
      ['Brakes', 'AS REQUIRED (moderate as speed drops, risk of nose-over)'],
      ['SOFT: approach', 'Normal or obstacle'],
      ['Flare', 'Three-point attitude + small power'],
      ['Touchdown', 'FULL STALL, stick full back, power to keep tail low']
    ], 'High sink rate possible at gross weight with throttle closed. Below approach speed the flare needs power.'),
    card('shutdown', 'normal', C, 'Shutdown & securing', 'POH 3-22', [
      ['Brakes', 'SET'],
      ['Electrical equipment & radios', 'OFF'],
      ['Mixture', 'IDLE CUT-OFF'],
      ['Magnetos / master', 'OFF after prop stops'],
      ['Controls', 'SECURE (lap belt around front stick)'],
      ['Wheels', 'CHOCKED'],
      ['Wing & tail tie-downs', 'SECURE']
    ], 'Do not push or pull on the wing struts, propeller or tail surfaces to move the aircraft.'),

    // ------------------------------------------------------------------ EMERGENCY PROCEDURES
    card('em-firestart', 'emergency', C, 'Engine fire during start', 'POH 2-2', [
      ['IF IN INTAKE / EXHAUST: continue cranking', 'STARTER'],
      ['Mixture', 'IDLE CUT-OFF'],
      ['Throttle', 'FULL OPEN'],
      ['Before restart', 'INSPECT for damage'],
      ['IF FIRE PERSISTS: mixture', 'IDLE CUT-OFF'],
      ['Fuel shut-off valve', 'OFF'],
      ['Electrical & magneto switches', 'ALL OFF'],
      ['Aircraft', 'EXIT'],
      ['Extinguisher', 'Through bottom of nose cowl or access door']
    ]),
    card('em-fireflight', 'emergency', C, 'Engine fire in flight', 'POH 2-2', [
      ['Mixture', 'IDLE CUT-OFF'],
      ['Fuel shut-off valve', 'OFF'],
      ['Electrical & magneto switches', 'ALL OFF'],
      ['Cabin heat', 'OFF (front & rear)'],
      ['Hand extinguisher', 'USE if available'],
      ['Land', 'IMMEDIATELY (forced landing procedure)']
    ]),
    card('em-elecfire', 'emergency', C, 'Electrical fire', 'POH 2-2', [
      ['Electrical switches', 'ALL OFF (magnetos stay ON)'],
      ['Vents / windows', 'OPEN only if needed for smoke'],
      ['Hand extinguisher', 'USE if necessary'],
      ['If fire continues', 'LAND IMMEDIATELY']
    ], 'If fire stops and power is needed: master ON, then one circuit at a time, a minute apart, to find the faulty circuit.'),
    card('em-alt', 'emergency', C, 'Alternator / electrical failure', 'POH 2-3', [
      ['Master switch', 'CYCLE (reset over-voltage relay)'],
      ['If discharge continues', 'Non-essential electrics OFF'],
      ['Land', 'AS SOON AS PRACTICAL'],
      ['Single circuit dead', 'RESET circuit breaker']
    ], 'The engine keeps running without electrics (only the starter needs them).'),
    card('em-efato', 'emergency', C, 'Engine failure on take-off', 'POH 2-3', [
      ['RUNWAY REMAINING: throttle', 'CLOSED'],
      ['Land', 'Brake as required'],
      ['AIRBORNE: landing area', 'Most favourable AHEAD'],
      ['If altitude permits', 'Restart attempt'],
      ['No restart', 'FORCED LANDING procedure']
    ], 'Maintain flying speed. Do not turn back to the runway without enough altitude.'),
    card('em-restart', 'emergency', C, 'Engine air restart', 'POH 2-4', [
      ['Airspeed', '80 mph minimum'],
      ['Emergency fuel pump', 'ON'],
      ['Alternate air', 'FULL HOT'],
      ['Mixture', 'FULL RICH (lean at high altitude)'],
      ['Fuel shut-off valve', 'CHECK ON'],
      ['Magnetos', 'BOTH ON'],
      ['Propeller', 'FULL INCREASE'],
      ['No restart', 'Vary throttle, mixture, primer'],
      ['Still no restart', 'FORCED LANDING procedure']
    ], 'The starter may be used in flight if the propeller has stopped windmilling.'),
    card('em-partial', 'emergency', C, 'Partial power loss / rough running', 'POH 2-4', [
      ['Engine air restart procedure', 'FOLLOW'],
      ['Land', 'ASAP (precautionary approach)'],
      ['Gradual power loss (blocked intake)', 'Alternate air HOT and leave it']
    ]),
    card('em-oil', 'emergency', C, 'Abnormal oil pressure / temperature', 'POH 2-4', [
      ['Cross-check', 'Other engine instruments & settings'],
      ['HIGH OIL TEMP: power', 'REDUCE, keep cruise speed'],
      ['Mixture', 'FULL RICH'],
      ['Land', 'AS SOON AS PRACTICAL'],
      ['LOW / NO OIL PRESSURE: land', 'ASAP, minimum power'],
      ['Approach', 'PRECAUTIONARY (engine may fail)']
    ]),
    card('em-prop', 'emergency', C, 'Loss of propeller control', 'POH 2-5', [
      ['Prop goes to', 'LOW RPM automatically'],
      ['Throttle', 'Use with caution to climb / hold level'],
      ['Land', 'PRECAUTIONARY, as soon as practical']
    ]),
    card('em-precaution', 'emergency', C, 'Precautionary landing approach', 'POH 2-5', [
      ['Pattern', 'HIGHER & CLOSER than normal'],
      ['Airspeed', '75 mph (70 minimum)'],
      ['Throttle', 'CLOSED when gliding distance assured'],
      ['Propeller', 'FULL INCREASE'],
      ['Slip', 'To increase descent as required']
    ]),
    card('em-forced', 'emergency', C, 'Forced landing (engine failure)', 'POH 2-6', [
      ['Airspeed', '75 mph (trim)'],
      ['Mixture', 'IDLE CUT-OFF'],
      ['Fuel shut-off valve', 'OFF'],
      ['Master switch', 'ON'],
      ['Radio', 'MAYDAY 121.5'],
      ['Position', '1000 ft AGL over field, or 500 ft abeam on downwind'],
      ['Electrical switches', 'ALL OFF'],
      ['Final approach', '75 mph (70 minimum)'],
      ['Touchdown', 'MINIMUM speed, 3-point full stall on rough ground']
    ], 'Lose height by slipping, not diving. After stopping, remove and activate the ELT if needed.'),
    card('em-ditch', 'emergency', C, 'Ditching', 'POH 2-6', [
      ['Forced landing procedure', 'FOLLOW'],
      ['Cabin door', 'JETTISON'],
      ['Direction', 'Into wind (high wind) or along swells (calm)'],
      ['Attitude', 'NOSE HIGH, do NOT stall'],
      ['After stopping', 'EXIT']
    ], 'The aircraft cannot be relied on to float.'),
    card('em-stall', 'emergency', C, 'Stall recovery', 'POH 2-7', [
      ['Nose', 'LOWER'],
      ['Power', 'FULL (at the same time)'],
      ['Lateral control', 'RUDDER (ailerons neutral)']
    ], 'Large aileron inputs near the stall aggravate it.'),
    card('em-spin', 'emergency', C, 'Spin recovery: NORMAL (upright)', 'POH 2-8', [
      ['Throttle', 'CLOSED'],
      ['Ailerons', 'NEUTRAL'],
      ['Elevator', 'POSITIVE FORWARD to neutral'],
      ['Rudder', 'FULL OPPOSITE to rotation'],
      ['When rotation stops', 'RUDDER NEUTRAL'],
      ['Nose', 'RAISE smoothly to level flight'],
      ['Throttle', 'Only after recovery from the dive']
    ], 'Free release of the controls is NOT enough. Speed builds very quickly: recover smoothly, avoid a secondary stall.'),
    card('em-invspin', 'emergency', C, 'Spin recovery: INVERTED', 'POH 2-8', [
      ['Throttle', 'CLOSED'],
      ['Ailerons', 'NEUTRAL'],
      ['Elevator', 'POSITIVE REARWARD to neutral'],
      ['Rudder', 'FULL OPPOSITE to rotation'],
      ['When rotation stops', 'RUDDER NEUTRAL'],
      ['Nose', 'RAISE smoothly to upright level flight'],
      ['Throttle', 'Only after recovery from the dive']
    ]),
    card('em-static', 'emergency', C, 'Static system failure / turbulence', 'POH 2-7', [
      ['Alternate static', 'Break glass of ASI, altimeter or VSI'],
      ['Correction with cabin static', 'Subtract ~65 ft and ~10 mph'],
      ['SEVERE TURBULENCE: speed', '121 mph IAS maximum'],
      ['Fly', 'CONSTANT ATTITUDE (not altitude/speed)']
    ]),
    card('em-overstress', 'emergency', C, 'In-flight overstress', 'POH 2-9', [
      ['Aerobatics', 'STOP'],
      ['Airspeed', '70 – 80 mph'],
      ['Controls / g', 'GENTLE only, no large inputs'],
      ['Land', 'At a suitable point'],
      ['After landing', 'INSPECTION by AME before next flight']
    ]),
    card('em-bailout', 'emergency', C, 'Emergency exit / bail-out', 'POH 2-9, 6-5', [
      ['Throttle', 'CLOSED'],
      ['Door', 'JETTISON (pull red ring pin, pull handle aft & up, kick door)'],
      ['Exit', 'Dive out, slightly aft of the wing struts'],
      ['Alternative', 'LEFT WINDOW (force forward past stop)'],
      ['Parachute', 'OPEN when clear']
    ])
  ];
}

export function aircraftCard() {
  return {
    id: 'ref-aircraft-details', section: 'other', kind: 'list', title: 'Aircraft details', page: 'AFM cover', notes: '', fileIds: [],
    items: [['Registration', 'ZS-MHV'], ['Type', 'Bellanca 8KCAB Super Decathlon'], ['Serial number', '599-80'],
      ['Engine', 'Lycoming AEIO-360-H1A, 180 hp'], ['Propeller', ''], ['Empty weight / CG', ''], ['Home base', '']]
      .map(([label, value], i) => ({ id: `ref-aircraft-details-${i}`, label, value }))
  };
}
