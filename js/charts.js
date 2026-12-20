// Small SVG charts (no library): plan-vs-actual columns and a single-line projection.
// Colours come from CSS roles (.viz-root in app.css) so light and dark each get their own steps.

const compact = n => { const a = Math.abs(n), sgn = n < 0 ? '−' : ''; return a >= 1e6 ? `${sgn}R${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M` : a >= 1e3 ? `${sgn}R${Math.round(a / 1e3)}K` : `${sgn}R${Math.round(a)}`; };
const R = n => `${n < 0 ? '−' : ''}R ${Math.round(Math.abs(n)).toLocaleString('en-ZA').replace(/,/g, ' ')}`;
const mon = key => new Date(key + '-01').toLocaleDateString('en-ZA', { month: 'short' });
const monY = key => new Date(key + '-01').toLocaleDateString('en-ZA', { month: 'short', year: 'numeric' });
// clean axis ticks: 0 and up to 4 round steps
function ticks(min, max) {
  const span = Math.max(1, max - min), raw = span / 4, mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, out = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v));
  return out;
}

// Grouped columns: plan and spent for each year. rows: [{ label, plan, actual, partial, tip }]
const col = (x0, w, yTop, yBase) => { const rr = Math.min(4, (yBase - yTop) / 2, w / 2); return `M${x0},${yBase} V${yTop + rr} Q${x0},${yTop} ${x0 + rr},${yTop} H${x0 + w - rr} Q${x0 + w},${yTop} ${x0 + w},${yTop + rr} V${yBase} Z`; };
export function yearChart(rows) {
  const W = 360, H = 210, L = 42, Rr = 6, T = 20, B = 24;
  const max = Math.max(1, ...rows.map(r => Math.max(r.actual, r.plan)));
  const tk = ticks(0, max), top = tk[tk.length - 1];
  const band = (W - L - Rr) / rows.length, bw = Math.min(24, band / 3), gap = 2;
  const cx = i => L + (i + .5) * band, y = v => T + (1 - v / top) * (H - T - B);
  const lbl = (x, v) => `<text class="vlbl" x="${x}" y="${y(v) - 6}" text-anchor="middle">${compact(v)}</text>`;
  return `<div class="viz-root viz-wrap" data-viz>
    <div class="viz-legend"><span><i class="sw s2"></i>Plan</span><span><i class="sw s1"></i>Spent</span></div>
    <svg viewBox="0 0 ${W} ${H}" class="viz" role="img" aria-label="Plan against spending for each year">
      ${tk.map(v => `<line class="grid" x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${compact(v)}</text>`).join('')}
      ${rows.map((r, i) => `<text class="ax yr" x="${cx(i)}" y="${H - 9}" text-anchor="middle">${r.label}</text>
        ${r.plan > 0 ? `<path class="bar s2" d="${col(cx(i) - bw - gap / 2, bw, y(r.plan), y(0))}"/>${lbl(cx(i) - bw / 2 - gap / 2, r.plan)}` : ''}
        ${r.actual > 0 ? `<path class="bar" d="${col(cx(i) + gap / 2, bw, y(r.actual), y(0))}"/>${lbl(cx(i) + bw / 2 + gap / 2, r.actual)}` : ''}`).join('')}
      <line class="hair" data-hair x1="0" x2="0" y1="${T}" y2="${H - B}" hidden/>
      ${rows.map((r, i) => `<rect class="hit" data-i="${i}" x="${cx(i) - band / 2}" y="${T}" width="${band}" height="${H - T - B}"/>`).join('')}
    </svg><div class="viz-tip" data-tip hidden></div>
    <script type="application/json" data-tips>${JSON.stringify(rows.map(r => r.tip)).replace(/</g, '\\u003c')}</script></div>`;
}

// points: [{ key, bal, tip }], one line with a zero baseline and the low point marked
export function projectionChart(points, low) {
  const W = 360, H = 200, L = 44, Rr = 8, T = 14, B = 22;
  const vals = points.map(p => p.bal), tk = ticks(Math.min(0, ...vals), Math.max(1, ...vals));
  const lo = tk[0], hi = tk[tk.length - 1];
  const x = i => L + i / (points.length - 1) * (W - L - Rr), y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.bal).toFixed(1)}`).join(' ');
  const li = Math.max(0, points.findIndex(p => p.key === low.key));
  const years = points.map((p, i) => p.key.endsWith('-01') ? `<line class="grid" x1="${x(i)}" x2="${x(i)}" y1="${T}" y2="${H - B}"/><text class="ax" x="${x(i)}" y="${H - 8}" text-anchor="middle">${p.key.slice(0, 4)}</text>` : '').join('');
  return `<div class="viz-root viz-wrap" data-viz>
    <svg viewBox="0 0 ${W} ${H}" class="viz" role="img" aria-label="Projected ownership fund balance over the next five years">
      ${tk.map(v => `<line class="grid ${v === 0 ? 'zero' : ''}" x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${compact(v)}</text>`).join('')}
      ${years}
      <path class="area" d="${d} L${x(points.length - 1)},${y(Math.max(lo, 0))} L${x(0)},${y(Math.max(lo, 0))} Z"/>
      <path class="pline s1" d="${d}"/>
      <circle class="lowdot ${low.bal < 0 ? 'neg' : ''}" cx="${x(li)}" cy="${y(low.bal)}" r="5"/>
      <text class="lbl" x="${Math.min(W - Rr - 4, Math.max(L + 4, x(li)))}" y="${y(low.bal) + (y(low.bal) > H - B - 24 ? -12 : 20)}" text-anchor="${x(li) > W - 70 ? 'end' : x(li) < L + 40 ? 'start' : 'middle'}">Lowest ${R(low.bal)}</text>
      <line class="hair" data-hair x1="0" x2="0" y1="${T}" y2="${H - B}" hidden/>
      ${points.map((p, i) => `<rect class="hit" data-i="${i}" x="${x(i) - (W - L - Rr) / (points.length - 1) / 2}" y="${T}" width="${(W - L - Rr) / (points.length - 1)}" height="${H - T - B}"/>`).join('')}
    </svg><div class="viz-tip" data-tip hidden></div>
    <script type="application/json" data-tips>${JSON.stringify(points.map(p => p.tip)).replace(/</g, '\\u003c')}</script></div>`;
}

// Hover (mouse) and tap (touch) tooltips for every [data-viz] chart inside root.
export function bindCharts(root) {
  root.querySelectorAll('[data-viz]').forEach(wrap => {
    const tips = JSON.parse(wrap.querySelector('[data-tips]').textContent), tip = wrap.querySelector('[data-tip]'), hair = wrap.querySelector('[data-hair]'), svg = wrap.querySelector('svg');
    const show = el => {
      const i = Number(el.dataset.i), bb = el.getBBox(), cx = bb.x + bb.width / 2;
      hair.setAttribute('x1', cx); hair.setAttribute('x2', cx); hair.hidden = false;
      tip.innerHTML = tips[i]; tip.hidden = false;
      const sr = svg.getBoundingClientRect(), wr = wrap.getBoundingClientRect(), px = sr.left - wr.left + cx / svg.viewBox.baseVal.width * sr.width;
      tip.style.left = Math.max(4, Math.min(wr.width - tip.offsetWidth - 4, px - tip.offsetWidth / 2)) + 'px';
    };
    const hide = () => { tip.hidden = true; hair.hidden = true; };
    wrap.querySelectorAll('.hit').forEach(el => { el.addEventListener('pointerenter', () => show(el)); el.addEventListener('click', () => show(el)); });
    svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hide(); });
  });
}
export const fmtR = R, fmtMonY = monY;
