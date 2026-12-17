// Script options: one flowing paper stage, four printed descendants, tDR-style usage.
const fs = require('fs');

const INK = '#16130F', PAPER = '#EEE5D3', PANEL = '#E5DAC4', CLAY = '#D2BC96', CLAYDK = '#4A3B2B', CLAYHI = '#EFE3C9';
const PLUS = '#1F4FD8', MINUS = '#E2571E', DENSE = '#5B544C', MUTED = '#5E554A', GOLD = '#A9822F';

// ---------- skeletons: strokes as M/L/Q segment lists in a 100 box ----------
const P = (s) => s.trim().split(/(?=[MLQ])/).map((c) => [c[0], ...c.slice(1).split(/[ ,]+/).filter(Boolean).map(Number)]);
const G = {
  plus: ['M12,40 L88,40', 'M50,12 L50,70 Q50,86 66,86 L80,86'],
  minus: ['M12,52 L74,52 Q88,52 88,38'],
  dense: ['M82,14 Q30,44 30,50 Q30,56 82,86', 'M82,36 Q58,48 58,50 Q58,52 82,64'],
  ion: ['M14,32 L80,32', 'M46,12 L46,62 Q46,76 60,76 L72,76', 'M34,62 Q14,72 14,76 Q14,80 34,90'],
  third: ['M10,30 L46,30 Q56,30 56,42 L56,58 Q56,70 66,70 L90,70'],
  comb: ['M12,22 L88,22', 'M28,22 L28,54', 'M52,22 L52,70', 'M76,22 L76,86'],
  ba: ['M22,12 L22,88', 'M22,34 L80,34', 'M22,62 L66,62 Q80,62 80,74 L80,88'],
  na: ['M44,14 Q18,42 18,48 Q18,54 44,82', 'M30,48 L88,48', 'M70,28 L70,68'],
  ma: ['M10,24 L90,24', 'M28,24 Q32,60 50,86', 'M72,24 Q68,60 50,86'],
  ku: ['M12,24 L60,24', 'M30,48 L84,48', 'M12,72 L66,72'],
  ri: ['M24,12 L24,88', 'M46,22 Q84,46 84,50 Q84,54 46,78'],
  ti: ['M16,14 L44,44', 'M44,14 L72,44', 'M12,70 L76,70 Q88,70 88,82'],
  lu: ['M14,22 L86,22', 'M30,22 L30,84', 'M70,22 L70,68 Q70,86 52,86'],
  gi: ['M50,10 L50,90', 'M38,26 Q16,40 16,42 Q16,44 38,58', 'M62,44 Q84,58 84,60 Q84,62 62,76'],
  sa: ['M14,14 Q48,44 88,86', 'M12,40 L70,40', 'M38,64 Q18,74 18,76 Q18,78 38,90'],
  ud: ['M20,86 L20,52 Q20,20 52,20 Q82,20 82,52 L82,86', 'M20,62 L66,62'],
};
const ORDER = ['plus', 'minus', 'dense', 'ion', 'third', 'comb', 'ba', 'na', 'ma', 'ku', 'ri', 'ti', 'lu', 'gi', 'sa', 'ud'];

function sample(segs) {
  const pts = []; let cur = null;
  for (const s of segs) {
    if (s[0] === 'M') { cur = [s[1], s[2]]; pts.push(cur); continue; }
    if (s[0] === 'L') { const [x, y] = [s[1], s[2]], n = Math.max(2, Math.ceil(Math.hypot(x - cur[0], y - cur[1]) / 2)); for (let i = 1; i <= n; i++) pts.push([cur[0] + (x - cur[0]) * i / n, cur[1] + (y - cur[1]) * i / n]); cur = [x, y]; }
    if (s[0] === 'Q') { const [cx, cy, x, y] = s.slice(1), n = 24; for (let i = 1; i <= n; i++) { const t = i / n, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t; pts.push([a * cur[0] + b * cx + c * x, a * cur[1] + b * cy + c * y]); } cur = [x, y]; }
  }
  // arc length + tangent angle
  let s = 0; const out = [];
  for (let i = 0; i < pts.length; i++) {
    if (i) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    out.push({ x: pts[i][0], y: pts[i][1], s, th: Math.atan2(b[1] - a[1], b[0] - a[0]) });
  }
  return out.filter((p, i) => i === 0 || p.s - out[i - 1].s > 1e-6);
}
// outline with separate left/right half-widths
function outline(pts, wl, wr) {
  const L = pts[pts.length - 1].s, left = [], right = [];
  for (const p of pts) { const nx = -Math.sin(p.th), ny = Math.cos(p.th), t = p.s / L; const a = wl(p, t, L), b = wr(p, t, L); left.push([p.x + nx * a, p.y + ny * a]); right.push([p.x - nx * b, p.y - ny * b]); }
  const f = (v) => v.toFixed(1);
  return 'M' + left.map(([x, y]) => f(x) + ',' + f(y)).join(' L') + ' L' + right.reverse().map(([x, y]) => f(x) + ',' + f(y)).join(' L') + ' Z';
}
const sym = (w) => [w, w];

// ---------- the treatments ----------
const NIB = -40 * Math.PI / 180;
const entry = (p, base, len = 12, add = 9) => (p.s < len ? base + (len - p.s) / len * add : base);
const STYLES = {
  reed: { name: 'Paper · reed pen', render(strokes, col) {
    return strokes.map((pts) => { const w = (p, t) => { let h = (2.4 + 12 * Math.abs(Math.sin(p.th - NIB))) / 2; if (p.s < 12) h += (12 - p.s) * 0.8; if (t > 0.92) h *= 1 - (t - 0.92) / 0.08 * 0.6; return h; }; return `<path d="${outline(pts, w, w)}" fill="${col}"/>`; }).join('');
  } },
  sweep: { name: 'A · Sweep', note: 'Printing keeps the reed’s flow but evens the weight. The wedge head stays as a flared entry; every stroke runs out to a point.', render(strokes, col) {
    return strokes.map((pts) => { const w = (p, t) => { let h = entry(p, 5.5, 14, 8); if (t > 0.78) h *= Math.max(0.06, 1 - (t - 0.78) / 0.22); return h; }; return `<path d="${outline(pts, w, w)}" fill="${col}"/>`; }).join('');
  } },
  ribbon: { name: 'B · Deco ribbon', note: 'Machined into an even ribbon with an inline groove, like a 1920s marquee. The wedge survives as a small triangular spur.', render(strokes, col, bg = PAPER) {
    return strokes.map((pts) => { const w = () => 6.5; const p0 = pts[0], nx = -Math.sin(p0.th), ny = Math.cos(p0.th), tx = Math.cos(p0.th), ty = Math.sin(p0.th);
      const spur = `<path d="M${p0.x - nx * 6.5},${p0.y - ny * 6.5} L${p0.x - nx * 15 - tx * 3},${p0.y - ny * 15 - ty * 3} L${p0.x - nx * 6.5 + tx * 11},${p0.y - ny * 6.5 + ty * 11} Z" fill="${col}"/>`;
      const L = pts[pts.length - 1].s; const inl = L > 26 ? `<path d="${outline(pts.filter((p) => p.s > 7 && p.s < L - 5), () => 0.9, () => 0.9)}" fill="${bg}"/>` : '';
      return `<path d="${outline(pts, w, w)}" fill="${col}"/>${spur}${inl}`; }).join('');
  } },
  stencil: { name: 'C · Stencil', note: 'Cut for mechanical reproduction: strokes never touch, every crossing leaves a gap, ends are cut on the slant. Closest to tDR.', render(strokes, col, bg = PAPER) {
    return strokes.map((pts) => { const wl = (p, t, L) => (L - p.s < 9 ? 6 * (L - p.s) / 9 : entry(p, 6, 8, 3)); const wr = (p) => entry(p, 6, 8, 3); return `<path d="${outline(pts, wl, wr)}" fill="${col}" stroke="${bg}" stroke-width="7" paint-order="stroke"/>`; }).join('');
  } },
  contrast: { name: 'D · Press contrast', note: 'Set in metal like a display face: down-strokes heavy, cross-strokes hairline, a sharp wedge at each entry. The most deco, the most legible small.', render(strokes, col) {
    return strokes.map((pts) => { const w = (p) => entry(p, (1.6 + 13 * Math.abs(Math.sin(p.th))) / 2, 12, 8); return `<path d="${outline(pts, w, w)}" fill="${col}"/>`; }).join('');
  } },
};
const strokesOf = (name) => G[name].map((d) => sample(P(d)));
const glyph = (style, name, size, col = INK, bg = PAPER) => `<svg width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">${STYLES[style].render(strokesOf(name), col, bg)}</svg>`;

// old clay rendering for the lineage
const wedgeD = (len) => `M0,-11 L0,11 L13,2.8 L${len},1.2 L${len},-1.2 L13,-2.8 Z`;
const hookD = 'M0,0 L22,-15 L15,0 L22,15 Z';
const CLAYSIGN = {
  plus: [[wedgeD(64), 'translate(18 34)'], [wedgeD(60), 'translate(46 14) rotate(90)'], [wedgeD(26), 'translate(62 44) rotate(60)']],
  dense: [[hookD, 'translate(30 50) scale(2.2)']],
  third: [[wedgeD(54), 'translate(16 22)'], [wedgeD(52), 'translate(72 30) rotate(135)'], [wedgeD(50), 'translate(34 84)']],
};
const clay = (name) => `<svg width="120" height="120" viewBox="0 0 100 100" aria-hidden="true">${CLAYSIGN[name].map(([d, tf]) => `<path d="${d}" transform="translate(1.6 1.6) ${tf}" fill="${CLAYHI}"/><path d="${d}" transform="${tf}" fill="${CLAYDK}"/>`).join('')}</svg>`;

// ---------- page chrome ----------
const head = (title) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&amp;display=swap">
<style>
body{margin:0}
a{color:${MUTED}}a:hover{color:${INK}}
</style>
</helmet>
`;
const tail = (w, h) => `</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${w},"height":${h}}}'>
class Component extends DCLogic {
renderVals() { return {}; }
}
</script>
</body>
</html>
`;
const F = 'font-family: Archivo, sans-serif;';
const kicker = (t) => `<div style="${F} font-stretch: 125%; font-size: 12px; font-weight: 600; letter-spacing: 0.32em; text-transform: uppercase; color: ${MUTED}">${t}</div>`;
const h1 = (t) => `<h1 style="margin: 0; ${F} font-stretch: 125%; font-weight: 800; font-size: 42px; letter-spacing: 0.04em; text-transform: uppercase; color: ${INK}; line-height: 1.05">${t}</h1>`;
const lede = (t, w = 960) => `<p style="margin: 0; max-width: ${w}px; ${F} font-size: 16px; line-height: 1.5; color: ${MUTED}">${t}</p>`;
const cap = (t, c = INK) => `<div style="${F} font-stretch: 125%; font-size: 11px; font-weight: 700; letter-spacing: 0.26em; text-transform: uppercase; color: ${c}">${t}</div>`;
const small = (t) => `<div style="${F} font-size: 13px; line-height: 1.45; color: ${MUTED}">${t}</div>`;
const board = (file, title, W, H, inner) => ({ file, title, w: W, h: H, html: head(title) + `<div style="width: ${W}px; height: ${H}px; box-sizing: border-box; padding: 56px; background: ${PAPER}; display: flex; flex-direction: column; gap: 32px">\n${inner}\n</div>\n` + tail(W, H) });


// a plain, standalone HTML page (for docs/specimen; board() is for the design canvas)
const standalone = (title, W, H, inner) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,400..900&display=swap" rel="stylesheet">
<style>html, body { margin: 0; background: ${PAPER}; } body { overflow: auto; }</style>
</head>
<body>
<div style="width: ${W}px; min-height: ${H}px; box-sizing: border-box; padding: 56px; background: ${PAPER}; display: flex; flex-direction: column; gap: 32px">
${inner}
</div>
</body>
</html>
`;
module.exports = { G, ORDER, P, sample, outline, INK, PAPER, PANEL, PLUS, MINUS, DENSE, MUTED, GOLD, F, kicker, h1, lede, cap, small, board, standalone };