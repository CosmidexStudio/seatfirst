// Writes public/media/films/<film id>.svg: a wide still for each of the demo's invented films, the shape of a
// cinema screen (2.39:1), without words. The posters are drawn by components/Poster.tsx.
// Run: node apps/web/scripts/make-film-stills.mjs
import { mkdirSync, writeFileSync } from 'node:fs';

const W = 2390;
const H = 1000;

/** Mulberry32: the same picture every time. */
function rng(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const n = (x) => +x.toFixed(1);
const times = (count, f) => Array.from({ length: count }, (_, i) => f(i)).join('');
const linear = (id, stops, dir = 'x1="0" y1="0" x2="0" y2="1"') =>
  `<linearGradient id="${id}" ${dir}>${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`;
const radial = (id, stops, at = '') =>
  `<radialGradient id="${id}" ${at}>${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</radialGradient>`;
const full = (fill, extra = '') => `<rect width="${W}" height="${H}" fill="${fill}" ${extra}/>`;

/** A ridge line from edge to edge, filled to the bottom. */
function ridge(r, base, rough, step, fill, extra = '') {
  let d = `M0 ${H} L0 ${n(base + (r() - 0.5) * rough)}`;
  for (let x = step; x <= W + step; x += step) d += ` Q${n(x - step / 2)} ${n(base + (r() - 0.5) * rough * 1.6)} ${n(x)} ${n(base + (r() - 0.5) * rough)}`;
  return `<path d="${d} L${W + step} ${H} Z" fill="${fill}" ${extra}/>`;
}

const films = {
  // A river valley at nightfall, the sky full of lanterns and the water full of their light.
  lanternfall() {
    const r = rng(11);
    const lantern = (x, y, s, o = 1) =>
      `<g opacity="${n(o)}" transform="translate(${n(x)} ${n(y)}) scale(${s.toFixed(2)})"><circle r="70" fill="url(#glow)"/><path d="M-13 -20 Q0 -27 13 -20 L10 16 Q0 21 -10 16 Z" fill="url(#paper)"/><rect x="-8" y="16" width="16" height="3" fill="#7a3a12"/></g>`;
    const far = times(120, () => {
      const x = r() * W;
      const y = 90 + r() ** 0.7 * 480;
      return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(1.5 + r() * 3)}" fill="#ffc678" opacity="${(0.35 + r() * 0.55).toFixed(2)}"/>`;
    });
    const mid = times(46, () => lantern(r() * W, 60 + r() * 520, 0.35 + r() * 0.5, 0.75 + r() * 0.25));
    const near = [[210, 330, 2.7], [520, 760, 1.5], [2130, 250, 3.1], [1880, 640, 1.8], [2330, 700, 2.2], [60, 690, 1.7]].map(([x, y, s]) => lantern(x, y, s)).join('');
    const glints = times(150, () => {
      const y = 770 + r() * 220;
      const w = 12 + (y - 770) * 0.35 * r();
      return `<rect x="${n(r() * W)}" y="${n(y)}" width="${n(w)}" height="${n(1.5 + (y - 770) / 90)}" rx="1.5" fill="#ffb45c" opacity="${(0.15 + r() * 0.5).toFixed(2)}"/>`;
    });
    return `<defs>${linear('sky', [[0, '#04121a'], [0.45, '#0e3140'], [0.72, '#3b5a55'], [0.8, '#a06a3c']])}${linear('water', [[0, '#7d5636'], [0.25, '#12323d'], [1, '#030d13']])}${radial('glow', [[0, '#ffb14d', 0.75], [0.35, '#ff9a38', 0.25], [1, '#ff9a38', 0]])}${linear('paper', [[0, '#ffcf7d'], [0.6, '#ffa63d'], [1, '#fff0b8']])}</defs>
${full('url(#sky)')}${far}${ridge(r, 600, 120, 190, '#1d4149', 'opacity="0.75"')}${ridge(r, 670, 110, 160, '#0f2b33')}${ridge(r, 735, 60, 120, '#071a20')}
<rect y="770" width="${W}" height="230" fill="url(#water)"/>${glints}${mid}${near}
<path d="M0 1000 L0 900 Q240 860 470 930 T900 1000 Z" fill="#02080b"/><path d="M${W} 1000 L${W} 880 Q2140 870 1900 950 T1500 1000 Z" fill="#02080b"/>`;
  },

  // The sea has gone out. A car stands on the wet sand under a white moon.
  'low-tide-at-marrow-bay'() {
    const r = rng(23);
    const ripples = times(90, (i) => {
      const t = (i / 90) ** 1.7;
      const y = 590 + t * 420;
      const x = r() * W;
      const w = 90 + t * 700 * r();
      return `<path d="M${n(x - w / 2)} ${n(y)} q${n(w / 4)} ${n(-3 - t * 9)} ${n(w / 2)} 0 t${n(w / 2)} 0" fill="none" stroke="${r() > 0.5 ? '#a9c0cf' : '#0b1722'}" stroke-width="${n(1 + t * 5)}" opacity="${(0.12 + r() * 0.28).toFixed(2)}"/>`;
    });
    const posts = times(9, (i) => {
      const s = 1 - i * 0.085;
      const x = 90 + i * 92 - i * i * 2.2;
      return `<rect x="${n(x)}" y="${n(585 - 190 * s)}" width="${n(17 * s)}" height="${n(230 * s)}" fill="#0a141d"/><rect x="${n(x + 2)}" y="${n(585 + 40 * s)}" width="${n(14 * s)}" height="${n(130 * s)}" fill="#0a141d" opacity="0.28"/>`;
    });
    return `<defs>${linear('sky', [[0, '#0d1a28'], [0.6, '#2b475d'], [1, '#7f98a6']])}${linear('sand', [[0, '#6f8794'], [0.18, '#34506a'], [1, '#0a141e']])}${radial('halo', [[0, '#eef6fa', 0.6], [0.3, '#c6dbe6', 0.22], [1, '#c6dbe6', 0]])}${linear('path', [[0, '#eef6fa', 0.75], [1, '#eef6fa', 0]])}${radial('lamp', [[0, '#ff6a52', 0.9], [0.25, '#e2523f', 0.4], [1, '#e2523f', 0]])}</defs>
<rect width="${W}" height="580" fill="url(#sky)"/><circle cx="720" cy="235" r="430" fill="url(#halo)"/><circle cx="720" cy="235" r="92" fill="#f3f8fa"/><circle cx="694" cy="215" r="17" fill="#d6e2e8"/><circle cx="748" cy="262" r="25" fill="#dbe6eb"/><circle cx="742" cy="199" r="10" fill="#d6e2e8"/>
<rect y="572" width="${W}" height="428" fill="url(#sand)"/><rect y="568" width="${W}" height="7" fill="#dbe8ee" opacity="0.55"/>
<path d="M690 575 L750 575 L980 1000 L460 1000 Z" fill="url(#path)" opacity="0.5"/>${ripples}
<path d="M0 500 L36 476 L770 556 L770 566 L36 494 L0 520 Z" fill="#0a141d"/>${posts}
<g transform="translate(1610 560) rotate(5 240 100)"><ellipse cx="250" cy="196" rx="420" ry="34" fill="#050b11" opacity="0.7"/>
<path d="M-20 178 L-14 112 Q-8 92 40 86 L112 76 Q160 14 208 8 L336 8 Q384 16 430 82 L500 94 Q528 100 528 130 L528 182 Z" fill="#070e15"/><path d="M134 76 Q170 28 212 24 L262 24 L262 78 Z M280 24 L332 24 Q368 32 404 80 L280 78 Z" fill="#2f4a5e"/>
<circle cx="86" cy="180" r="45" fill="#04080c"/><circle cx="426" cy="182" r="45" fill="#04080c"/><circle cx="86" cy="180" r="19" fill="#22384a"/><circle cx="426" cy="182" r="19" fill="#22384a"/><path d="M-20 150 Q200 172 528 146" stroke="#7f98a6" stroke-width="3" fill="none" opacity="0.4"/><circle cx="522" cy="122" r="150" fill="url(#lamp)"/><rect x="510" y="108" width="19" height="28" rx="6" fill="#ffb2a2"/></g>
<path d="M1500 1000 Q1760 730 2390 742 L2390 1000 Z" fill="#0a141e" opacity="0.55"/>`;
  },

  // A listening station, and the signal flowering over it.
  'static-bloom'() {
    const r = rng(37);
    const cx = 1640;
    const cy = 430;
    const rays = times(420, (i) => {
      const a = (i / 420) * Math.PI * 2 + r() * 0.01;
      const petal = 0.55 + 0.45 * Math.abs(Math.cos(a * 4));
      const inner = 60 + r() * 60;
      const outer = inner + 90 + r() ** 1.5 * 560 * petal;
      const c = r() > 0.68 ? '#7ff3ff' : r() > 0.4 ? '#ff4fa3' : '#b04dff';
      return `<path d="M${n(cx + Math.cos(a) * inner)} ${n(cy + Math.sin(a) * inner)} L${n(cx + Math.cos(a) * outer)} ${n(cy + Math.sin(a) * outer)}" stroke="${c}" stroke-width="${n(1.2 + r() * 3.4)}" stroke-linecap="round" opacity="${(0.25 + r() * 0.65).toFixed(2)}"/><circle cx="${n(cx + Math.cos(a) * (outer + 9))}" cy="${n(cy + Math.sin(a) * (outer + 9))}" r="${n(1.5 + r() * 4)}" fill="${c}"/>`;
    });
    const stars = times(260, () => `<circle cx="${n(r() * W)}" cy="${n(r() * 860)}" r="${n(0.7 + r() * 1.9)}" fill="#d9d2ff" opacity="${(0.2 + r() * 0.6).toFixed(2)}"/>`);
    const dish = (x, y, s) =>
      `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-150 -118 Q-52 58 132 -8 Q86 -30 -150 -118 Z" fill="#0b0618"/><path d="M-150 -118 Q-10 -66 132 -8" stroke="#ff4fa3" stroke-width="4" fill="none" opacity="0.75"/><path d="M-9 -63 L54 -164 M-90 -96 L54 -164 M74 -31 L54 -164" stroke="#0b0618" stroke-width="7"/><circle cx="54" cy="-164" r="10" fill="#7ff3ff"/><path d="M-22 6 L18 6 L56 230 L-62 230 Z" fill="#0b0618"/></g>`;
    return `<defs>${radial('space', [[0, '#5a2390'], [0.35, '#2c1558'], [1, '#0a0618']], `gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="1500"`)}${radial('core', [[0, '#ffffff'], [0.12, '#bdf8ff', 0.95], [0.35, '#ff4fa3', 0.5], [1, '#ff4fa3', 0]])}${linear('haze', [[0, '#ff4fa3', 0], [1, '#ff4fa3', 0.35]])}</defs>
${full('url(#space)')}${stars}${rays}<circle cx="${cx}" cy="${cy}" r="260" fill="url(#core)"/>${times(5, (i) => `<circle cx="${cx}" cy="${cy}" r="${150 + i * 105}" fill="none" stroke="#7ff3ff" stroke-width="1.6" stroke-dasharray="${4 + i * 5} ${10 + i * 5}" opacity="${n(0.5 - i * 0.08)}"/>`)}
<rect y="620" width="${W}" height="280" fill="url(#haze)"/>${ridge(r, 880, 40, 210, '#0b0618')}${dish(330, 690, 1.25)}${dish(730, 770, 0.72)}${dish(985, 806, 0.45)}`;
  },

  // A cut-paper planet with folded satellites going round it.
  'paper-satellites'() {
    const r = rng(41);
    const cx = 1195;
    const cy = 1090;
    const shade = '<feDropShadow dx="0" dy="14" stdDeviation="14" flood-color="#5a3a14" flood-opacity="0.35"/>';
    const orbit = (rx, ry, tilt) => `<ellipse cx="${cx}" cy="${cy - 330}" rx="${rx}" ry="${ry}" transform="rotate(${tilt} ${cx} ${cy - 330})" fill="none" stroke="#22305c" stroke-width="5" stroke-dasharray="4 20" stroke-linecap="round" opacity="0.5"/>`;
    const satellite = (x, y, s, a) =>
      `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})" filter="url(#lift)"><path d="M-190 -34 L-50 -14 L-50 34 L-190 22 Z" fill="#f7c85b"/><path d="M-190 -34 L-120 -24 L-120 28 L-190 22 Z" fill="#e8ae35"/><path d="M190 -34 L50 -14 L50 34 L190 22 Z" fill="#e8ae35"/><path d="M190 -34 L120 -24 L120 28 L190 22 Z" fill="#f7c85b"/><path d="M0 -72 L54 -18 L0 76 L-54 -18 Z" fill="#ef6f52"/><path d="M0 -72 L54 -18 L0 -2 Z" fill="#ff9277"/><path d="M0 76 L54 -18 L0 -2 Z" fill="#c94f35"/></g>`;
    const cloud = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" filter="url(#lift)"><path d="M-170 40 Q-180 -20 -110 -22 Q-86 -90 -10 -74 Q50 -112 92 -48 Q176 -46 170 40 Z" fill="#fffaf0"/></g>`;
    const stars = times(34, () => {
      const x = r() * W;
      const y = r() * 640;
      const s = 6 + r() * 11;
      return `<path d="M${n(x)} ${n(y - s)} L${n(x + s * 0.3)} ${n(y - s * 0.3)} L${n(x + s)} ${n(y)} L${n(x + s * 0.3)} ${n(y + s * 0.3)} L${n(x)} ${n(y + s)} L${n(x - s * 0.3)} ${n(y + s * 0.3)} L${n(x - s)} ${n(y)} L${n(x - s * 0.3)} ${n(y - s * 0.3)} Z" fill="${r() > 0.5 ? '#ef6f52' : '#22305c'}" opacity="0.75"/>`;
    });
    return `<defs><filter id="lift" x="-30%" y="-30%" width="160%" height="180%">${shade}</filter>${linear('page', [[0, '#e9cf9c'], [1, '#f7ebd0']])}</defs>
${full('url(#page)')}<path d="M0 0 L900 0 L300 1000 L0 1000 Z" fill="#fff" opacity="0.14"/><path d="M${W} 0 L1700 0 L2130 1000 L${W} 1000 Z" fill="#a8803c" opacity="0.1"/>${stars}
${orbit(1010, 250, -7)}${orbit(820, 150, 6)}
<g filter="url(#lift)"><circle cx="${cx}" cy="${cy}" r="520" fill="#22305c"/></g><circle cx="${cx}" cy="${cy}" r="450" fill="#2f4280"/><circle cx="${cx}" cy="${cy}" r="372" fill="#3b539c"/>
<g filter="url(#lift)"><path d="M860 800 Q940 690 1050 740 Q1120 700 1160 770 Q1110 850 1010 836 Q930 880 860 800 Z" fill="#7fb58a"/><path d="M1290 720 Q1390 660 1480 742 Q1560 800 1500 870 Q1390 900 1350 820 Q1270 800 1290 720 Z" fill="#7fb58a"/></g>
${cloud(700, 905, 1)}${cloud(1690, 930, 1.15)}${satellite(330, 640, 1.15, -16)}${satellite(2010, 520, 1.5, 14)}${satellite(1560, 170, 0.62, -8)}`;
  },

  // One road over the salt flats. The lights in the distance have been there for a while.
  'nine-miles-of-night'() {
    const r = rng(53);
    const hx = 1195;
    const hy = 560;
    const stars = times(420, () => {
      const y = r() ** 1.3 * 520;
      return `<circle cx="${n(r() * W)}" cy="${n(y)}" r="${n(0.6 + r() * 2)}" fill="#fff" opacity="${(0.2 + r() * 0.75).toFixed(2)}"/>`;
    });
    const dashes = times(11, (i) => {
      const y0 = hy + 440 * ((i + 0.15) / 11) ** 2.1;
      const y1 = hy + 440 * ((i + 0.62) / 11) ** 2.1;
      const w = (y) => ((y - hy) / 440) * 19 + 0.6;
      return `<path d="M${n(hx - w(y0))} ${n(y0)} L${n(hx + w(y0))} ${n(y0)} L${n(hx + w(y1))} ${n(y1)} L${n(hx - w(y1))} ${n(y1)} Z" fill="#ffd23f"/>`;
    });
    const cracks = times(130, () => {
      const t = r() ** 1.6;
      const y = hy + 14 + t * 420;
      const x = r() * W;
      const s = 14 + t * 130;
      return `<path d="M${n(x)} ${n(y)} l${n(s * r())} ${n(-s * 0.12)} l${n(s * r())} ${n(s * 0.16)} l${n(s * 0.5)} ${n(-s * 0.05)}" fill="none" stroke="#93a3d8" stroke-width="${n(0.8 + t * 3)}" opacity="${(0.1 + r() * 0.2).toFixed(2)}"/>`;
    });
    return `<defs>${linear('sky', [[0, '#03050d'], [0.7, '#101a3a'], [1, '#33406f']])}${linear('salt', [[0, '#4a578c'], [0.25, '#1f294c'], [1, '#080b18']])}${radial('beam', [[0, '#fff6cf', 1], [0.12, '#ffd97a', 0.7], [1, '#ffc23f', 0]])}${linear('spill', [[0, '#ffe08a', 0.5], [1, '#ffe08a', 0]])}${radial('tail', [[0, '#ff4335', 0.95], [0.3, '#ff2a1c', 0.4], [1, '#ff2a1c', 0]])}</defs>
<rect width="${W}" height="${hy}" fill="url(#sky)"/>${stars}${ridge(r, 545, 34, 260, '#0a1026')}
<rect y="${hy}" width="${W}" height="${H - hy}" fill="url(#salt)"/>${cracks}
<path d="M${hx - 5} ${hy} L${hx + 5} ${hy} L${hx + 690} ${H} L${hx - 690} ${H} Z" fill="#05070f"/><path d="M${hx - 5} ${hy} L${hx + 5} ${hy} L${hx + 270} 830 L${hx - 270} 830 Z" fill="url(#spill)"/>${dashes}
<ellipse cx="${hx}" cy="${hy}" rx="560" ry="62" fill="url(#beam)" opacity="0.55"/><circle cx="${hx - 21}" cy="${hy}" r="120" fill="url(#beam)"/><circle cx="${hx + 21}" cy="${hy}" r="120" fill="url(#beam)"/><circle cx="${hx - 21}" cy="${hy}" r="9" fill="#fff"/><circle cx="${hx + 21}" cy="${hy}" r="9" fill="#fff"/>
<circle cx="700" cy="905" r="190" fill="url(#tail)"/><circle cx="1690" cy="905" r="190" fill="url(#tail)"/><path d="M640 1000 L640 890 Q648 866 690 864 L1700 864 Q1742 866 1750 890 L1750 1000 Z" fill="#020308"/><rect x="655" y="890" width="104" height="26" rx="8" fill="#ff5a48"/><rect x="1631" y="890" width="104" height="26" rx="8" fill="#ff5a48"/>`;
  },

  // The last sun of the year, low behind rows of apple trees.
  'the-quiet-orchard'() {
    const r = rng(67);
    const tree = (x, y, s, leaf, dark) => {
      const blobs = times(15, () => {
        const a = r() * Math.PI * 2;
        const d = r() ** 0.6;
        return `<circle cx="${n(Math.cos(a) * d * 74)}" cy="${n(-150 + Math.sin(a) * d * 56)}" r="${n(34 + r() * 26)}" fill="${r() > 0.45 ? leaf : dark}"/>`;
      });
      const apples = times(9, () => `<circle cx="${n((r() - 0.5) * 170)}" cy="${n(-150 + (r() - 0.5) * 130)}" r="${n(6 + r() * 3)}" fill="#e2513a"/>`);
      return `<g transform="translate(${n(x)} ${n(y)}) scale(${s.toFixed(2)})"><path d="M-300 8 L-6 -4 L10 4 L-250 26 Z" fill="#0d1a0d" opacity="0.28"/><path d="M-10 6 Q-2 -60 -22 -120 L-6 -116 Q0 -90 6 -122 L22 -118 Q6 -60 14 6 Z" fill="#1c140d"/>${blobs}${apples}</g>`;
    };
    const row = (y, s, gap, leaf, dark, shift) => times(Math.ceil(W / gap) + 2, (i) => tree(i * gap - gap / 2 + shift + (r() - 0.5) * gap * 0.12, y + (r() - 0.5) * 10 * s, s * (0.92 + r() * 0.16), leaf, dark));
    return `<defs>${linear('dusk', [[0, '#5b6f8f'], [0.35, '#d99a7c'], [0.62, '#ffd2a0']])}${radial('sun', [[0, '#fff6dc', 1], [0.1, '#ffeec2', 0.95], [0.16, '#ffdc9a', 0.55], [1, '#ffc27a', 0]])}${linear('grass', [[0, '#a78a4c'], [0.3, '#4d6334'], [1, '#14230f']])}${linear('mist', [[0, '#ffdca8', 0], [0.5, '#ffdca8', 0.75], [1, '#ffdca8', 0]])}</defs>
${full('url(#dusk)')}<circle cx="1760" cy="500" r="640" fill="url(#sun)"/>${ridge(r, 545, 60, 240, '#b5876f', 'opacity="0.8"')}${ridge(r, 580, 44, 200, '#8a7355')}
<rect y="600" width="${W}" height="400" fill="url(#grass)"/>${row(640, 0.42, 128, '#6f7a42', '#56642f', 0)}<rect y="520" width="${W}" height="190" fill="url(#mist)"/>${row(745, 0.78, 252, '#44602f', '#314a22', 90)}<rect y="640" width="${W}" height="170" fill="url(#mist)" opacity="0.5"/>${row(945, 1.6, 600, '#26401d', '#182c13', -40)}
<rect y="880" width="${W}" height="120" fill="#0d190b" opacity="0.45"/>`;
  },
};

const out = new URL('../public/media/films/', import.meta.url);
mkdirSync(out, { recursive: true });
for (const [id, draw] of Object.entries(films)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${draw()}</svg>\n`;
  writeFileSync(new URL(`${id}.svg`, out), svg);
  console.log(id, `${Math.round(svg.length / 1024)} KB`);
}
