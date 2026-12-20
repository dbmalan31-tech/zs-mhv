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
let uid = 0;
// a wedge ray from (ox,oy): narrow at the origin, widening outward, between two angles (degrees)
function wedge(ox, oy, a0, a1, len, fill, start = 0) {
  const r = d => d * Math.PI / 180, p = (ang, l) => `${(ox + l * Math.cos(r(ang))).toFixed(1)},${(oy + l * Math.sin(r(ang))).toFixed(1)}`;
  return `<path d="M${p(a0, start)} L${p(a0, len)} L${p(a1, len)} L${p(a1, start)} Z" fill="${fill}"/>`;
}
// starburst: alternating rays fanning out from a cluster of stars of different sizes (like the factory wing livery)
export function starburst(ox, oy, dir, { rays = [], width = 5, gap = 3, len = 200, stars = [], outline } = {}) {
  const n = rays.length, total = n * width + (n - 1) * gap;
  let a = dir - total / 2, out = '';
  rays.forEach(c => { out += wedge(ox, oy, a, a + width, len, c, 2); a += width + gap; });
  out += stars.map(([dx, dy, r, c]) => star(ox + dx, oy + dy, r, c).replace('/>', outline ? ` stroke="${outline}" stroke-width="${(r / 7).toFixed(1)}" stroke-linejoin="round"/>` : '/>')).join('');
  return out;
}
// the aircraft from above, nose to the right, with the starburst painted on both wings and the tailplane
function plane(cx, cy, span, rot, fill, hole, paint) {
  const k = (span / 320).toFixed(4), id = 'mhvw' + (++uid);
  let livery = '';
  if (paint) {
    const [c1, c2] = paint, rays = [c1, c2, c1, c2];
    const st = (sx) => [[0, 0, 11, c2], [-12 * sx, -9 * sx, 7, c1], [10 * sx, -14 * sx, 6, c1], [-4 * sx, -24 * sx, 5, c2]];
    livery = `<clipPath id="${id}"><path d="${TV.wing}"/><path d="${TV.tail}"/></clipPath><g clip-path="url(#${id})">
      ${starburst(170, 146, -97, { rays, width: 4.2, gap: 2.6, len: 175, stars: st(1).map(([x, y, r, c]) => [x, y, r, c]), outline: fill })}
      ${starburst(170, 174, 97, { rays, width: 4.2, gap: 2.6, len: 175, stars: st(-1), outline: fill })}
      ${starburst(40, 150, -104, { rays: [c1, c2, c1], width: 9, gap: 6, len: 60, stars: [[0, 0, 6, c2]], outline: fill })}
      ${starburst(40, 170, 104, { rays: [c1, c2, c1], width: 9, gap: 6, len: 60, stars: [[0, 0, 6, c2]], outline: fill })}
    </g>`;
  }
  return `<g transform="translate(${cx} ${cy}) rotate(${rot}) scale(${k}) translate(-125 -160)"><g fill="${fill}">${['tail', 'fin', 'fus', 'wing', 'prop', 'spin'].map(k => `<path d="${TV[k]}"/>`).join('')}</g>${livery}<g fill="${hole}"><path d="${TV.sky}"/><path d="${TV.slits}"/></g></g>`;
}
// fixed sprinkle of small background stars (same every time)
const SKY = [[214, 12, 1.4], [246, 30, 1], [292, 14, 1.6], [372, 70, 1.2], [384, 16, 1], [330, 104, 1.1], [262, 8, 1], [356, 120, 1.3], [230, 46, 1], [396, 44, 1.2]];

export function bannerSVG({ variant = 'burst', cream = '#efe6d2', red = '#c8102e', navy = '#1b2448', hole = '#26336e' } = {}) {
  const sky = SKY.map(([x, y, r]) => star(x, y, r * 1.6, cream).replace('/>', ' opacity=".55"/>')).join('');
  let art = '';
  if (variant === 'burst') {
    // rays fan out of one cluster of stars in the bottom-left corner; painted aircraft climbs away on the right
    art = starburst(26, 128, -13, { rays: [red, cream, red, cream, red], width: 3.2, gap: 2.6, len: 236, stars: [[0, 0, 15, cream], [20, -14, 9, red], [-4, -26, 7, cream], [24, 10, 6, red], [8, -36, 4.5, red]], outline: navy })
      + plane(336, 74, 110, -30, cream, hole, [red, navy]);
  } else if (variant === 'plane') {
    art = plane(300, 78, 150, -28, cream, hole, [red, navy]);
  } else {
    const O = [-4, 152];
    const fan = [[[O, [90, 150], [190, 126], [250, 52]], 9, red], [[O, [100, 152], [214, 136], [282, 70]], 6, cream], [[O, [112, 154], [236, 146], [312, 88]], 9, red]];
    art = fan.map(([p, w, c]) => ribbon(p, .4, w, c)).join('')
      + [[250, 52, 9, red], [282, 70, 8, cream], [312, 88, 9, red], [262, 38, 5, cream], [298, 58, 4.5, red]].map(([x, y, r, c]) => star(x, y, r, c).replace('/>', ` stroke="${navy}" stroke-width="1.4"/>`)).join('')
      + plane(356, 30, 74, -55, cream, hole, [red, navy]);
  }
  return `<svg class="banner-art" viewBox="0 0 400 150" preserveAspectRatio="xMaxYMax meet" aria-hidden="true" focusable="false">${sky}${art}</svg>`;
}
