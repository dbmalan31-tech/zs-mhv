// Home banner: the Super Decathlon from above, climbing away from three shooting-star stripes
// that fan out of one point and burst into stars. Navy, red and cream as the icon.
const TV = { tail: 'M16 112 Q16 106 23 106 L34 106 Q42 107 45 118 L48 150 L48 170 L45 202 Q42 213 34 214 L23 214 Q16 214 16 208 Z', fin: 'M3 158.5 L46 157.5 L46 162.5 L3 161.5 Z', fus: 'M10,158.5 L60,155 L100,151 L135,145.5 L160,143.5 L192,143.5 L206,145.5 L220,150 L228,154 L232,157.5 L236,160 L232,162.5 L228,166 L220,170 L206,174.5 L192,176.5 L160,176.5 L135,174.5 L100,169 L60,165 L10,161.5 Z', wing: 'M128 6 Q128 2 132 2 L178 2 Q183 2 183 7 L183 313 Q183 318 178 318 L132 318 Q128 318 128 314 Z', prop: 'M234 124 Q238 126 238 160 Q238 194 234 196 L231 196 Q234 194 234 160 Q234 126 231 124 Z', spin: 'M232 152 Q244 156 246 160 Q244 164 232 168 Z', sky: 'M142 148 L172 148 Q175 148 175 151 L175 169 Q175 172 172 172 L142 172 Q139 172 139 169 L139 151 Q139 148 142 148 Z', slits: 'M136 10 L137.6 10 L137.6 96 L136 96 Z M136 224 L137.6 224 L137.6 310 L136 310 Z M27 114 L28.4 114 L28.4 152 L27 152 Z M27 168 L28.4 168 L28.4 206 L27 206 Z' };

function star(x, y, r, fill) {
  const p = [];
  for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * .42 : r, a = -Math.PI / 2 + i * Math.PI / 5; p.push(`${(x + rr * Math.cos(a)).toFixed(1)},${(y + rr * Math.sin(a)).toFixed(1)}`); }
  return `<polygon points="${p.join(' ')}" fill="${fill}"/>`;
}
const bez = (p, t) => { const u = 1 - t; return [0, 1].map(k => u ** 3 * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t ** 3 * p[3][k]); };
// tapered stripe along a cubic curve: a point at the start, w wide at the head
function ribbon(p, w0, w1, fill, n = 40) {
  const pts = Array.from({ length: n + 1 }, (_, i) => bez(p, i / n)), L = [], R = [];
  pts.forEach(([x, y], i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
    const w = (w0 + (w1 - w0) * (i / n) ** 0.8) / 2;
    L.push([x - dy / d * w, y + dx / d * w]); R.push([x + dy / d * w, y - dx / d * w]);
  });
  return `<path d="M${[...L, ...R.reverse()].map(q => q.map(v => v.toFixed(1)).join(',')).join(' L')} Z" fill="${fill}"/>`;
}
function plane(cx, cy, span, rot, fill, hole) {
  const k = (span / 320).toFixed(4);
  return `<g transform="translate(${cx} ${cy}) rotate(${rot}) scale(${k}) translate(-125 -160)"><g fill="${fill}">${['tail', 'fin', 'fus', 'wing', 'prop', 'spin'].map(k => `<path d="${TV[k]}"/>`).join('')}</g><g fill="${hole}"><path d="${TV.sky}"/><path d="${TV.slits}"/></g></g>`;
}
// fixed sprinkle of small background stars (same every time)
const SKY = [[214, 12, 1.4], [246, 30, 1], [292, 14, 1.6], [372, 70, 1.2], [384, 16, 1], [330, 104, 1.1], [262, 8, 1], [356, 120, 1.3], [230, 46, 1], [396, 44, 1.2]];

export function bannerSVG({ cream = '#efe6d2', red = '#c8102e', hole = '#26336e' } = {}) {
  const O = [-4, 152];
  const fan = [
    [[O, [90, 150], [190, 126], [250, 52]], 9, red, 9],
    [[O, [100, 152], [214, 136], [282, 70]], 6, cream, 8],
    [[O, [112, 154], [236, 146], [312, 88]], 9, red, 9]
  ];
  return `<svg class="banner-art" viewBox="0 0 400 150" preserveAspectRatio="xMaxYMax meet" aria-hidden="true" focusable="false">
    ${SKY.map(([x, y, r]) => star(x, y, r * 1.6, cream).replace('/>', ' opacity=".55"/>')).join('')}
    ${fan.map(([p, w, c, r]) => ribbon(p, .4, w, c) + star(p[3][0], p[3][1], r, c)).join('')}
    ${plane(352, 34, 60, -55, cream, hole)}
  </svg>`;
}
