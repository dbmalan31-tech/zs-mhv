// Unit converter: aviation units plus a few flight-prep calculators (pressure/density altitude, wind).
import { pref } from './store.js';
import { h, toast } from './ui.js';
import { parsePosition, formats } from './geo.js';

// Linear groups: factor converts the unit to the group's base unit.
const GROUPS = {
  speed: { label: 'Speed', units: [['kt', 'knots', 0.514444], ['km/h', 'km per hour', 1 / 3.6], ['mph', 'miles per hour', 0.44704], ['m/s', 'metres per second', 1]] },
  dist: { label: 'Distance', units: [['nm', 'nautical miles', 1852], ['km', 'kilometres', 1000], ['sm', 'statute miles', 1609.344], ['m', 'metres', 1]] },
  len: { label: 'Altitude & length', units: [['ft', 'feet', 0.3048], ['m', 'metres', 1], ['in', 'inches', 0.0254], ['cm', 'centimetres', 0.01], ['mm', 'millimetres', 0.001]] },
  vs: { label: 'Climb rate', units: [['ft/min', 'feet per minute', 0.00508], ['m/s', 'metres per second', 1], ['kt', 'knots (vertical)', 0.514444]] },
  mass: { label: 'Weight', units: [['kg', 'kilograms', 1], ['lb', 'pounds', 0.45359237], ['oz', 'ounces', 0.0283495], ['g', 'grams', 0.001]] },
  vol: { label: 'Volume', units: [['L', 'litres', 1], ['US gal', 'US gallons', 3.785411784], ['Imp gal', 'imperial gallons', 4.54609], ['US qt', 'US quarts (oil)', 0.946352946], ['mL', 'millilitres', 0.001]] },
  fuel: { label: 'Fuel', fuel: true, units: [['L', 'litres', 1], ['US gal', 'US gallons', 3.785411784], ['Imp gal', 'imperial gallons', 4.54609], ['kg', 'kilograms', 0], ['lb', 'pounds', 0]] },
  press: { label: 'Pressure', units: [['hPa', 'hectopascals (mb)', 1], ['inHg', 'inches of mercury', 33.8639], ['psi', 'pounds per sq inch', 68.9476], ['bar', 'bar', 1000], ['kPa', 'kilopascals', 10], ['mmHg', 'millimetres of mercury', 1.33322]] },
  torque: { label: 'Torque', units: [['in-lb', 'inch-pounds', 0.112985], ['ft-lb', 'foot-pounds', 1.355818], ['Nm', 'newton-metres', 1]] },
  temp: { label: 'Temperature', temp: true, units: [['°C', 'Celsius'], ['°F', 'Fahrenheit'], ['K', 'Kelvin']] }
};
const TOOLS = { pos: 'GPS position', time: 'Time', alt: 'Density altitude', wind: 'Crosswind' };
const DENS = [['avgas', 'Avgas 100LL', 0.72], ['mogas', 'Mogas', 0.74], ['jet', 'Jet A-1', 0.80]];

const num = v => { const n = parseFloat(String(v).replace(',', '.').replace(/\s/g, '')); return Number.isFinite(n) ? n : null; };
// readable numbers: about 4 significant figures, never scientific, thousands spaced
function fmt(n) {
  if (n === null || !Number.isFinite(n)) return '—';
  const a = Math.abs(n), d = a >= 1000 ? 0 : a >= 100 ? 1 : a >= 10 ? 2 : a >= 1 ? 3 : a >= 0.01 ? 4 : 6;
  return Number(n.toFixed(d)).toLocaleString('en-US', { maximumFractionDigits: d }).replace(/,/g, ' ');
}
const load = () => { try { return JSON.parse(pref('conv') || '{}'); } catch { return {}; } };
const keep = patch => pref('conv', JSON.stringify({ ...load(), ...patch }));

function convert(gk, val, from, density) {
  const g = GROUPS[gk];
  if (g.temp) {
    const c = from === '°C' ? val : from === '°F' ? (val - 32) * 5 / 9 : val - 273.15;
    return { '°C': c, '°F': c * 9 / 5 + 32, 'K': c + 273.15 };
  }
  const f = u => { if (g.fuel && (u === 'kg' || u === 'lb')) return (u === 'kg' ? 1 : 0.45359237) / density; return g.units.find(x => x[0] === u)[2]; };
  const base = val * f(from), out = {};
  g.units.forEach(([u]) => { out[u] = base / f(u); });
  return out;
}

function groupHTML(gk, st) {
  const g = GROUPS[gk], from = g.units.some(u => u[0] === st.from) ? st.from : g.units[0][0];
  return `
    <div class="conv-in">
      <input type="text" inputmode="decimal" autocomplete="off" data-cv-val value="${h(st.val ?? '1')}" aria-label="Value">
      <select data-cv-from aria-label="From unit">${g.units.map(([u, n]) => `<option value="${h(u)}" ${u === from ? 'selected' : ''}>${h(u)} · ${h(n)}</option>`).join('')}</select>
    </div>
    ${g.fuel ? `<div class="seg small" data-cv-dens>${DENS.map(([k, l, d]) => `<button type="button" data-d="${k}" class="${(st.dens || 'avgas') === k ? 'on' : ''}">${l} <span class="muted">${d}</span></button>`).join('')}</div>` : ''}
    <ul class="conv-out" data-cv-out></ul>
    <p class="muted small">${g.fuel ? 'Weight depends on the fuel’s density in kg per litre (avgas about 0.72, which is the POH’s 6 lb per US gallon). Works per hour too: gallons per hour to litres per hour or lb per hour. ' : ''}Tap a result to convert from it.</p>`;
}

function toolHTML(tk, st) {
  if (tk === 'pos') return `
    <label class="pos-in">Position<input type="text" data-p value="${h(st.p ?? '')}" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="S25 45.300 E028 13.500"></label>
    <div class="btn-row"><button type="button" class="btn small" data-here>${'⌖'} Use my position</button><a class="btn small ghost" data-map target="_blank" rel="noopener" hidden>Open in Maps</a></div>
    <p class="muted small" data-p-read></p>
    <ul class="conv-out pos" data-p-out></ul>
    <p class="muted small">Type it any way: <b>-25.755, 28.225</b> · <b>S25 45.3 E028 13.5</b> · <b>25°45′18″S 28°13′30″E</b> · <b>2545S02814E</b> · UTM <b>35J 622600 7150800</b> · MGRS <b>35J PM 22600 50800</b>. Tap a result to copy it. All on WGS84, which matches South Africa’s Hartebeesthoek94 datum.</p>`;
  if (tk === 'time') return `
    <h4 class="group-title">Hours</h4>
    <div class="conv-in"><input type="text" inputmode="decimal" data-t-hrs value="${h(st.hrs ?? '1.5')}" aria-label="Hours"><span class="conv-hint">decimal (1.7) or h:mm (1:42)</span></div>
    <ul class="conv-out" data-t-out></ul>
    <h4 class="group-title">Time of day</h4>
    <div class="conv-in"><input type="time" data-t-clock value="${h(st.clock ?? '')}" aria-label="Time"><select data-t-zone><option value="sast" ${st.zone !== 'utc' ? 'selected' : ''}>SAST (local)</option><option value="utc" ${st.zone === 'utc' ? 'selected' : ''}>UTC (Zulu)</option></select></div>
    <ul class="conv-out" data-t-zout></ul>
    <p class="muted small">South Africa is UTC+2 all year (no daylight saving). Tacho and Hobbs read in decimal hours: 0.1 h is 6 minutes.</p>`;
  if (tk === 'alt') return `
    <form class="form" data-a>
      <div class="two"><label>Elevation (ft)<input type="text" inputmode="decimal" name="elev" value="${h(st.elev ?? '')}" placeholder="e.g. 5 500"></label>
      <label>QNH (hPa)<input type="text" inputmode="decimal" name="qnh" value="${h(st.qnh ?? '1013')}"></label></div>
      <label>Outside air temperature (°C)<input type="text" inputmode="decimal" name="oat" value="${h(st.oat ?? '25')}"></label>
    </form>
    <div data-a-out></div>
    <p class="muted small">Pressure altitude = elevation + (1013 − QNH) × 30 ft. Density altitude ≈ pressure altitude + 120 ft for every °C above ISA (ISA is 15 °C at sea level, 2 °C cooler per 1 000 ft). A rule-of-thumb estimate: take performance from the POH charts.</p>`;
  return `
    <form class="form" data-w>
      <div class="two"><label>Runway (e.g. 03 or 030°)<input type="text" inputmode="numeric" name="rwy" value="${h(st.rwy ?? '')}" placeholder="03"></label>
      <label>Wind from (°)<input type="text" inputmode="numeric" name="wdir" value="${h(st.wdir ?? '')}" placeholder="060"></label></div>
      <div class="two"><label>Wind speed (kt)<input type="text" inputmode="decimal" name="wspd" value="${h(st.wspd ?? '')}" placeholder="15"></label>
      <label>Gust (kt, optional)<input type="text" inputmode="decimal" name="gust" value="${h(st.gust ?? '')}"></label></div>
    </form>
    <div data-w-out></div>
    <p class="muted small">Magnetic runway against a magnetic wind (ATIS and tower give magnetic; a METAR/TAF gives true, about 20° off in much of South Africa). Check the result against the POH’s demonstrated crosswind and your own limits.</p>`;
}

export const convert_ = {
  title: 'Converter',
  render() {
    const st = load(), cur = GROUPS[st.cat] || TOOLS[st.cat] ? st.cat : 'speed';
    const chip = (k, l) => `<button type="button" data-cat="${k}" class="${k === cur ? 'on' : ''}">${l}</button>`;
    return `
      <nav class="conv-cats" aria-label="What to convert">${Object.entries(GROUPS).map(([k, g]) => chip(k, g.label)).join('')}<span class="sep"></span>${Object.entries(TOOLS).map(([k, l]) => chip(k, l)).join('')}</nav>
      <section class="card conv" data-cur="${cur}">${GROUPS[cur] ? groupHTML(cur, st[cur] || {}) : toolHTML(cur, st[cur] || {})}</section>`;
  },
  mount(root, rerender) {
    const st = load(), cur = GROUPS[st.cat] || TOOLS[st.cat] ? st.cat : 'speed', card = root.querySelector('.conv');
    root.querySelectorAll('[data-cat]').forEach(b => b.addEventListener('click', () => { keep({ cat: b.dataset.cat }); rerender(); }));
    root.querySelector('.conv-cats .on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
    const save = patch => keep({ [cur]: { ...(load()[cur] || {}), ...patch } });

    if (GROUPS[cur]) {
      const g = GROUPS[cur], inp = card.querySelector('[data-cv-val]'), sel = card.querySelector('[data-cv-from]'), out = card.querySelector('[data-cv-out]');
      let dens = (st[cur] || {}).dens || 'avgas';
      const run = () => {
        const v = num(inp.value), from = sel.value, d = DENS.find(x => x[0] === dens)[2];
        const res = v === null ? null : convert(cur, v, from, d);
        out.innerHTML = g.units.filter(([u]) => u !== from).map(([u, n]) => `<li><button type="button" data-u="${h(u)}"><b>${res ? fmt(res[u]) : '—'}</b> <span class="u">${h(u)}</span><span class="muted small">${h(n)}</span></button></li>`).join('');
        save({ val: inp.value, from, dens });
      };
      inp.addEventListener('input', run); sel.addEventListener('change', run);
      inp.addEventListener('focus', () => inp.select());
      out.addEventListener('click', e => { const b = e.target.closest('[data-u]'); if (!b) return; const v = b.querySelector('b').textContent.replace(/\s/g, ''); if (v === '—') return; inp.value = v; sel.value = b.dataset.u; run(); });
      card.querySelector('[data-cv-dens]')?.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return; dens = b.dataset.d; card.querySelectorAll('[data-d]').forEach(x => x.classList.toggle('on', x === b)); run(); });
      run();
      return;
    }

    if (cur === 'pos') {
      const inp = card.querySelector('[data-p]'), out = card.querySelector('[data-p-out]'), read = card.querySelector('[data-p-read]'), map = card.querySelector('[data-map]');
      const run = () => {
        save({ p: inp.value });
        if (!inp.value.trim()) { out.innerHTML = ''; read.textContent = ''; map.hidden = true; return; }
        const p = parsePosition(inp.value);
        if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon) || Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) { out.innerHTML = ''; read.textContent = 'Can’t read that position yet. See the examples below.'; map.hidden = true; return; }
        read.textContent = `Read as ${p.read}.`;
        out.innerHTML = formats(p.lat, p.lon).map(([l, v, n]) => `<li><button type="button" data-copy="${h(v)}"><span class="pl">${h(l)}</span><b>${h(v)}</b><span class="muted small">${h(n)}</span></button></li>`).join('');
        map.href = `https://www.google.com/maps/search/?api=1&query=${p.lat.toFixed(6)},${p.lon.toFixed(6)}`; map.hidden = false;
      };
      inp.addEventListener('input', run);
      out.addEventListener('click', async e => { const b = e.target.closest('[data-copy]'); if (!b) return; try { await navigator.clipboard.writeText(b.dataset.copy); toast('Copied'); } catch { toast('Copy not allowed here: press and hold to select'); } });
      card.querySelector('[data-here]').addEventListener('click', () => {
        if (!navigator.geolocation) return toast('This device can’t give a position');
        toast('Getting position…');
        navigator.geolocation.getCurrentPosition(pos => { inp.value = `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`; run(); toast(`Position to about ${Math.round(pos.coords.accuracy)} m`); },
          err => toast(err.code === 1 ? 'Location permission was refused' : 'Couldn’t get a position'), { enableHighAccuracy: true, timeout: 15000 });
      });
      run();
      return;
    }

    if (cur === 'time') {
      const hi = card.querySelector('[data-t-hrs]'), ho = card.querySelector('[data-t-out]'), ci = card.querySelector('[data-t-clock]'), zi = card.querySelector('[data-t-zone]'), zo = card.querySelector('[data-t-zout]');
      const run = () => {
        const raw = hi.value.trim(); let hrs = null;
        const m = raw.match(/^(\d+)\s*[:h]\s*(\d{1,2})$/);
        if (m) hrs = Number(m[1]) + Number(m[2]) / 60; else hrs = num(raw);
        if (hrs === null || hrs < 0) ho.innerHTML = '<li class="muted">Type hours like 1.7 or 1:42</li>';
        else { const tm = Math.round(hrs * 60); ho.innerHTML = `<li><span><b>${Math.floor(tm / 60)}:${String(tm % 60).padStart(2, '0')}</b> <span class="u">h:mm</span></span></li><li><span><b>${fmt(Math.round(hrs * 100) / 100)}</b> <span class="u">hours</span></span></li><li><span><b>${fmt(tm)}</b> <span class="u">minutes</span></span></li>`; }
        const t = ci.value || new Date().toTimeString().slice(0, 5), [hh, mm] = t.split(':').map(Number), shift = zi.value === 'sast' ? -2 : 2;
        const o = ((hh + shift) % 24 + 24) % 24;
        zo.innerHTML = `<li><span><b>${String(o).padStart(2, '0')}:${String(mm).padStart(2, '0')}</b> <span class="u">${zi.value === 'sast' ? 'UTC (Z)' : 'SAST'}</span>${ci.value ? '' : '<span class="muted small">now</span>'}</span></li>`;
        save({ hrs: hi.value, clock: ci.value, zone: zi.value });
      };
      [hi, ci].forEach(x => x.addEventListener('input', run)); zi.addEventListener('change', run); run();
      return;
    }

    if (cur === 'alt') {
      const form = card.querySelector('[data-a]'), out = card.querySelector('[data-a-out]');
      const run = () => {
        const v = Object.fromEntries(new FormData(form)), e = num(v.elev), q = num(v.qnh), t = num(v.oat);
        save(v);
        if (e === null || q === null || t === null) { out.innerHTML = '<p class="muted">Enter elevation, QNH and temperature.</p>'; return; }
        const pa = e + (1013.25 - q) * 30, isa = 15 - 2 * pa / 1000, da = pa + 120 * (t - isa);
        out.innerHTML = `<div class="stat-row">
          <div><span class="muted">Pressure altitude</span><b>${fmt(Math.round(pa / 10) * 10)} ft</b></div>
          <div><span class="muted">ISA temp there</span><b>${fmt(Math.round(isa))} °C</b><span class="muted small">${t - isa >= 0 ? 'ISA +' : 'ISA −'}${fmt(Math.abs(Math.round(t - isa)))}</span></div>
          <div><span class="muted">Density altitude</span><b class="${da > 7000 ? 'neg' : ''}">${fmt(Math.round(da / 10) * 10)} ft</b><span class="muted small">${fmt(Math.round(da * 0.3048))} m</span></div></div>`;
      };
      form.addEventListener('input', run); run();
      return;
    }

    const form = card.querySelector('[data-w]'), out = card.querySelector('[data-w-out]');
    const run = () => {
      const v = Object.fromEntries(new FormData(form)); save(v);
      let r = num(v.rwy), d = num(v.wdir), s = num(v.wspd), g = num(v.gust);
      if (r === null || d === null || s === null) { out.innerHTML = '<p class="muted">Enter the runway and the wind.</p>'; return; }
      if (r <= 36 && !/\d{3}/.test(v.rwy)) r *= 10;
      const ang = ((d - r) % 360 + 540) % 360 - 180, rad = ang * Math.PI / 180;
      const comp = sp => ({ head: sp * Math.cos(rad), cross: sp * Math.sin(rad) });
      const c = comp(s), cg = g !== null && g > s ? comp(g) : null;
      const side = c.cross > 0.05 ? 'from the right' : c.cross < -0.05 ? 'from the left' : '';
      out.innerHTML = `<div class="stat-row">
        <div><span class="muted">Crosswind</span><b>${fmt(Math.round(Math.abs(c.cross)))} kt</b><span class="muted small">${side}${cg ? ` · gust ${fmt(Math.round(Math.abs(cg.cross)))} kt` : ''}</span></div>
        <div><span class="muted">${c.head >= 0 ? 'Headwind' : 'Tailwind'}</span><b class="${c.head < -0.5 ? 'neg' : ''}">${fmt(Math.round(Math.abs(c.head)))} kt</b>${cg ? `<span class="muted small">gust ${fmt(Math.round(Math.abs(cg.head)))} kt</span>` : ''}</div>
        <div><span class="muted">Angle off runway</span><b>${fmt(Math.abs(Math.round(ang)))}°</b></div></div>`;
    };
    form.addEventListener('input', run); run();
  }
};
