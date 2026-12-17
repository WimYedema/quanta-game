// Visual grammar specimen: channels, walls, corners (one round edge, one slanted), flows, forks, chambers, on a functional grid.
const fs = require('fs');
const L2 = require('./lib.js');
const S2 = require('./syll.js');
const { INK, PAPER, PLUS, MINUS, MUTED, F, kicker, h1, lede, cap, small, board } = L2;
const g = 12;                  // grid unit
const WHITE = 'none', HELP = '#8C95A3', ARCH = '#2F2A24';
const WALL = { razor: 1.2, thin: 4, std: 12, heavy: 24 };
const GAP = 4;                 // the gap between wall and flow
const CTW = 4;                 // a conduit's thin wall
let CONDUIT_ON = true;         // specimen cells draw conduits inside memb(); the composed screen draws its own

// ---------- geometry ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, k) => [a[0] * k, a[1] * k];
const len = (a) => Math.hypot(a[0], a[1]), unit = (a) => mul(a, 1 / (len(a) || 1));
const rnorm = (u) => [-u[1], u[0]];     // right-hand normal on screen (y down)
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
function offsetVerts(V, d) { // miter offset of a corner polyline, d > 0 = right side
  return V.map((p, i) => { const a = i > 0 ? unit(sub(p, V[i - 1])) : null, b = i < V.length - 1 ? unit(sub(V[i + 1], p)) : null;
    if (!a) return add(p, mul(rnorm(b), d)); if (!b) return add(p, mul(rnorm(a), d));
    const n1 = rnorm(a), n2 = rnorm(b), m = add(n1, n2), k = d / (1 + n1[0] * n2[0] + n1[1] * n2[1]); return add(p, mul(m, k)); }); }
function treat(E, corners, side, half) { // apply round / slanted corners to one offset edge, returns dense points
  const out = [E[0]];
  for (let i = 1; i < E.length - 1; i++) {
    const c = corners[i - 1] || { R: 4 * g, style: 'IR' }, a = unit(sub(E[i], E[i - 1])), b = unit(sub(E[i + 1], E[i])), turn = Math.atan2(cross(a, b), a[0] * b[0] + a[1] * b[1]);
    const inner = Math.sign(turn) === side, r = Math.max(0, inner ? c.R - half : c.R + half), t = r * Math.tan(Math.abs(turn) / 2);
    const round = c.style === 'IR' ? inner : !inner;
    if (c.style === 'SQ' || r === 0) { out.push(E[i]); continue; }
    const A = sub(E[i], mul(a, t)), B = add(E[i], mul(b, t));
    if (c.style === 'RR' || round) { const nrm = mul(rnorm(a), Math.sign(turn)), C = add(A, mul(nrm, r)), a0 = Math.atan2(A[1] - C[1], A[0] - C[0]), n = Math.max(4, Math.round(Math.abs(turn) * r / 3));
      for (let k = 0; k <= n; k++) { const ang = a0 + turn * k / n; out.push([C[0] + r * Math.cos(ang), C[1] + r * Math.sin(ang)]); } }
    else { out.push(A, B); }
  }
  out.push(E[E.length - 1]); return out;
}
function offsetDense(P, d) { return P.map((p, i) => { const a = i > 0 ? unit(sub(p, P[i - 1])) : null, b = i < P.length - 1 ? unit(sub(P[i + 1], p)) : null;
  if (!a) return add(p, mul(rnorm(b), d)); if (!b) return add(p, mul(rnorm(a), d)); const n1 = rnorm(a), n2 = rnorm(b), m = add(n1, n2), k = d / (1 + n1[0] * n2[0] + n1[1] * n2[1]); return add(p, mul(m, k)); }); }
const poly = (A, B, fill) => `<path d="M${[...A, ...B.slice().reverse()].map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' L')} Z" fill="${fill}"/>`;
// a channel: centreline corners V, width w (in px), walls {l, r} weights, corners [{R, style}], flows [{side: 1|-1, col, w}]
function channel(V, o) {
  const half = o.w / 2, cs = o.corners || [], res = { walls: '', floor: '', flows: '', help: '' };
  const edge = (side) => treat(offsetVerts(V, side * half), cs, side, half);
  const R = edge(1), Lft = edge(-1);
  for (const [side, E] of [[1, R], [-1, Lft]]) {
    const wk = side === 1 ? o.r : o.l; const ww = wk == null ? WALL.std : (typeof wk === 'number' ? wk : WALL[wk]);
    if (ww > 0) res.walls += poly(E, offsetDense(E, side * ww), INK);
    for (const f of (o.flows || []).filter((f) => f.side === side)) { const d0 = ww + GAP, d1 = d0 + f.w; res.flows += poly(offsetDense(E, side * ww), offsetDense(E, side * d0), WHITE) + poly(offsetDense(E, side * d0), offsetDense(E, side * d1), f.col); }
  }
  res.floor = poly(R, Lft, PAPER);
  if (o.help) { res.help = `<polyline points="${V.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${HELP}" stroke-width="0.8" stroke-dasharray="4 3"/>`; }
  return res;
}

// per corner and wall side a spec of three letters: face, back, flow's outer edge.
// R = round (centre inside the turn), S = 45° slant, C = round the wrong way (a cove, centred on the corner), N = plain mitre
// legacy: FR = face round, back slanted; FS = face slanted, back round
const CH = 2 * g; // chamfer leg
const SPEC = { FR: 'RSR', FS: 'SRS' };
const spec = (st) => { const v = SPEC[st] || st; return v.length === 3 ? v : v + (v[1] === 'S' || v[1] === 'C' ? 'R' : 'S'); };
function offsetVar(V, ds) { // one offset per segment
  const n = V.length - 1, seg = (i) => unit(sub(V[i + 1], V[i]));
  return V.map((p, i) => { if (i === 0) return add(p, mul(rnorm(seg(0)), ds[0])); if (i === n) return add(p, mul(rnorm(seg(n - 1)), ds[n - 1]));
    const a = seg(i - 1), b = seg(i), P1 = add(p, mul(rnorm(a), ds[i - 1])), P2 = add(p, mul(rnorm(b), ds[i])), cr = cross(a, b);
    if (Math.abs(cr) < 1e-6) return P1; return add(P1, mul(a, cross(sub(P2, P1), b) / cr)); }); }
function edgeAt(V, corners, side, d0, part) { // part: 'face' | 'back' | 'flow'
  const ds = Array.isArray(d0) ? d0 : V.slice(1).map(() => d0);
  const E = offsetVar(V, ds.map((x) => side * x)), out = [E[0]], idx = { face: 0, back: 1, flow: 2 }[part];
  for (let i = 1; i < E.length - 1; i++) {
    const c = corners[i - 1] || { R: 4 * g, l: 'FR', r: 'FR' }, a = unit(sub(E[i], E[i - 1])), b = unit(sub(E[i + 1], E[i])), turn = Math.atan2(cross(a, b), a[0] * b[0] + a[1] * b[1]);
    const inner = Math.sign(turn) === side; let L = spec(side === 1 ? c.r : c.l)[idx];
    if (L === 'N' || Math.abs(turn) < 1e-3) { out.push(E[i]); continue; }
    if (L === 'C') { const rc = c.C || 2 * g, a0 = Math.atan2(-a[1], -a[0]); let dl = Math.atan2(b[1], b[0]) - a0; while (dl > Math.PI) dl -= 2 * Math.PI; while (dl < -Math.PI) dl += 2 * Math.PI;
      const n = 12; for (let k = 0; k <= n; k++) { const ang = a0 + dl * k / n; out.push([E[i][0] + rc * Math.cos(ang), E[i][1] + rc * Math.sin(ang)]); } continue; }
    const d = (ds[i - 1] + ds[i]) / 2; let round = L === 'R', r = inner ? c.R - d : c.R + d;
    if (round && r <= 0.5) round = false; // a round that collapses becomes a slant: never a square corner
    const t = round ? r * Math.tan(Math.abs(turn) / 2) : CH * Math.tan(Math.abs(turn) / 2);
    const A = sub(E[i], mul(a, t)), B = add(E[i], mul(b, t));
    if (round) { const nrm = mul(rnorm(a), Math.sign(turn)), C = add(A, mul(nrm, r)), a0 = Math.atan2(A[1] - C[1], A[0] - C[0]), n = Math.max(4, Math.round(Math.abs(turn) * r / 3)); for (let k = 0; k <= n; k++) { const ang = a0 + turn * k / n; out.push([C[0] + r * Math.cos(ang), C[1] + r * Math.sin(ang)]); } }
    else out.push(A, B);
  }
  out.push(E[E.length - 1]); return out;
}
function wallCh(V, o) {
  const half = o.w / 2, cs = o.corners || [], res = { walls: '', floor: '', flows: '', help: '' };
  const face = { 1: edgeAt(V, cs, 1, half, 'face'), [-1]: edgeAt(V, cs, -1, half, 'face') };
  for (const side of [1, -1]) {
    const wk = side === 1 ? o.r : o.l, ww = wk == null ? WALL.std : (typeof wk === 'number' ? wk : WALL[wk]);
    if (ww <= 0) continue;
    const back = edgeAt(V, cs, side, half + ww, 'back');
    res.walls += poly(face[side], back, INK);
    for (const f of (o.flows || []).filter((f) => f.side === side)) { const e0 = edgeAt(V, cs, side, half + ww, 'back'), e1 = edgeAt(V, cs, side, half + ww + GAP, 'back'), e2 = edgeAt(V, cs, side, f.ws ? f.ws.map((w) => half + ww + GAP + w) : half + ww + GAP + f.w, 'flow');
      const dOut = (k) => f.ws ? f.ws.map((w) => half + ww + GAP + w + k) : half + ww + GAP + f.w + k, e3 = edgeAt(V, cs, side, dOut(GAP), 'flow'), e4 = edgeAt(V, cs, side, dOut(GAP + CTW), 'flow');
      res.flows += poly(e0, e1, WHITE) + poly(e1, e2, f.col) + poly(e3, e4, INK); }
  }
  res.floor = poly(face[1], face[-1], PAPER);
  if (o.help) res.help = `<polyline points="${V.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${HELP}" stroke-width="0.8" stroke-dasharray="4 3"/>`;
  return res;
}

const draw = (chs, extra = '', under = '') => under + chs.map((c) => c.walls).join('') + chs.map((c) => c.flows).join('') + chs.map((c) => c.floor).join('') + chs.map((c) => c.help).join('') + extra;
const S = 216;
const grid = () => { let s = `<rect width="${S}" height="${S}" fill="${PAPER}"/>`; for (let x = 0; x <= S; x += g) s += `<line x1="${x}" y1="0" x2="${x}" y2="${S}" stroke="${INK}" stroke-width="${x % (4 * g) === 0 ? 0.6 : 0.3}" opacity="${x % (4 * g) === 0 ? 0.18 : 0.09}"/><line x1="0" y1="${x}" x2="${S}" y2="${x}" stroke="${INK}" stroke-width="${x % (4 * g) === 0 ? 0.6 : 0.3}" opacity="${x % (4 * g) === 0 ? 0.18 : 0.09}"/>`; return s; };
const T = (x, y, t, o = {}) => `<text x="${x}" y="${y}" font-family="Archivo, sans-serif" font-stretch="125%" font-size="${o.s || 7}" font-weight="700" letter-spacing="${o.ls ?? 1.2}" fill="${o.c || HELP}" ${o.a ? `text-anchor="${o.a}"` : ''}>${t}</text>`;
const cross_ = (x, y) => `<path d="M${x - 4},${y} L${x + 4},${y} M${x},${y - 4} L${x},${y + 4}" stroke="${HELP}" stroke-width="0.9"/>`;
const badge = (ok) => ok ? '' : `<g transform="translate(${S - 16} 16)"><circle r="10" fill="${MINUS}"/><path d="M-4,-4 L4,4 M4,-4 L-4,4" stroke="${PAPER}" stroke-width="2.4"/></g>`;
const cell = (inner, ok = true) => `<svg width="${S}" height="${S}" viewBox="0 0 ${S} ${S}" style="display: block" aria-hidden="true">${grid()}${inner}${badge(ok)}</svg>`;
const ledger = (x, y, cols, rows, size) => { const toks = ['ka', 're', 'N', 'to', 'su', 'ma', 'ri', 'bo', 'ne', 'ta']; let s = '', k = 3; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { k = (k * 7 + 3) % toks.length; s += `<g transform="translate(${x + c * size * 0.92} ${y + r * size * 1.08})">${S2.cellSvg(toks[k], size, 'dense', ARCH, 1, 'mincho')}</g>`; } return s; };

// one sweeping ray, and the arc it sweeps
const oneRay = (cx, cy, ang, yStop) => { const dx = Math.cos(ang), dy = Math.sin(ang), L = (yStop - cy) / dy; return `<line x1="${cx}" y1="${cy}" x2="${(cx + dx * L).toFixed(1)}" y2="${yStop}" stroke="#7B2D9B" stroke-width="1.8"/>`; };
const sweepArc = (cx, cy, r, a0, a1) => `<path d="M${(cx + r * Math.cos(a0)).toFixed(1)},${(cy + r * Math.sin(a0)).toFixed(1)} A${r},${r} 0 0 1 ${(cx + r * Math.cos(a1)).toFixed(1)},${(cy + r * Math.sin(a1)).toFixed(1)}" fill="none" stroke="#7B2D9B" stroke-width="1" stroke-dasharray="2 3"/>`;
// the current's scanline: one thin straight line across the tunnel, short of both walls; two or three on screen at most
const SCAN_IN = 0.45 * g;
const scan = (P, dir, w, o = {}) => { const L = Math.hypot(dir[0], dir[1]), u = [dir[0] / L, dir[1] / L], n = [-u[1], u[0]], h = w / 2 - SCAN_IN;
  let t = `<line x1="${(P[0] + n[0] * h).toFixed(1)}" y1="${(P[1] + n[1] * h).toFixed(1)}" x2="${(P[0] - n[0] * h).toFixed(1)}" y2="${(P[1] - n[1] * h).toFixed(1)}" stroke="${INK}" stroke-width="${o.w || 1}"/>`;
  if (o.count) t += T(P[0] + n[0] * h + u[0] * 4 + (o.dx || 0), P[1] + n[1] * h + u[1] * 4 + (o.dy || 0), o.count, { c: INK, s: 7.5 });
  return t; };
// a tick on a steady flow: very thin, with the gap either side
const tickAcross = (x0, y0, x1, y1) => { const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), u = [dx / L, dy / L];
  const line = (w, col) => `<line x1="${x0 - u[0] * 1}" y1="${y0 - u[1] * 1}" x2="${x1 + u[0] * 1}" y2="${y1 + u[1] * 1}" stroke="${col}" stroke-width="${w}"/>`; return line(1.4 + 2 * GAP, PAPER) + line(1.4, INK); };
// ---------- the cells ----------
const X = (n) => n * g; // grid → px
const rows = [];
// A · units and widths
rows.push(['Units and widths', [
  ['Channel widths', 'Narrow 3g, standard 4g, wide 8g. Nothing in between.', cell(draw([channel([[X(-1), X(2.2)], [X(19), X(2.2)]], { w: 3 * g, l: 'thin', r: 'thin' }), channel([[X(-1), X(6.6)], [X(19), X(6.6)]], { w: 4 * g, l: 'thin', r: 'thin' }), channel([[X(-1), X(13.4)], [X(19), X(13.4)]], { w: 8 * g, l: 'thin', r: 'thin' })]) + T(6, X(2.2) + 3, '3g', { c: INK }) + T(6, X(6.6) + 3, '4g', { c: INK }) + T(6, X(13.4) + 3, '8g', { c: INK }))],
  ['Wall weights', 'Razor, thin, standard, heavy: 0.1g, ⅓g, 1g, 2g. One weight per side per stretch.', cell(draw([channel([[X(-1), X(3)], [X(19), X(3)]], { w: 3 * g, l: 'razor', r: 'razor' }), channel([[X(-1), X(7.5)], [X(19), X(7.5)]], { w: 3 * g, l: 'thin', r: 'thin' }), channel([[X(-1), X(12)], [X(19), X(12)]], { w: 3 * g }), channel([[X(-1), X(16.5)], [X(19), X(16.5)]], { w: 2 * g, l: 'heavy', r: 'heavy' })]))],
  ['Funnel', 'Width changes only through a 45° funnel, never a step.', cell((() => { const a = channel([[X(-1), X(9)], [X(7), X(9)]], { w: 4 * g }), b = channel([[X(9), X(9)], [X(19), X(9)]], { w: 8 * g });
    const fz = `<path d="M${X(7)},${X(9) - 2 * g - 12} L${X(9)},${X(9) - 4 * g - 12} L${X(9)},${X(9) + 4 * g + 12} L${X(7)},${X(9) + 2 * g + 12} Z" fill="${INK}"/><path d="M${X(7) - 1},${X(9) - 2 * g} L${X(9) + 1},${X(9) - 4 * g} L${X(9) + 1},${X(9) + 4 * g} L${X(7) - 1},${X(9) + 2 * g} Z" fill="${PAPER}"/>`;
    return a.walls + b.walls + fz + a.floor + b.floor; })())],
  ['Razor partition', 'Two channels may share a razor wall for up to 4g. Longer, and it must thicken.', cell(draw([channel([[X(-1), X(6)], [X(19), X(6)]], { w: 4 * g, r: 0 }), channel([[X(-1), X(11)], [X(19), X(11)]], { w: 4 * g, l: 0 })], `<rect x="${X(7)}" y="${X(8)}" width="${X(4)}" height="${X(1)}" fill="${PAPER}"/><rect x="${X(7)}" y="${X(8.5) - 0.6}" width="${X(4)}" height="1.2" fill="${INK}"/>` + T(X(7.4), X(7.6), '≤ 4g', { c: INK }), `<rect x="0" y="${X(8)}" width="${S}" height="${X(1)}" fill="${INK}"/>`))],
  ['Filled mass', 'Where two channels leave less than 2g between them, the gap fills black: the Archive, with its ledger.', cell(draw([channel([[X(-1), X(5)], [X(19), X(5)]], { w: 4 * g }), channel([[X(-1), X(13)], [X(19), X(13)]], { w: 4 * g })], '', `<rect x="0" y="${X(5)}" width="${S}" height="${X(8)}" fill="${INK}"/>${ledger(6, X(7.3), 9, 3, 22)}`))],
]]);
// B · corners: face and back of one wall get different treatments
const V90 = [[X(-1), X(14)], [X(9), X(14)], [X(9), X(-1)]], V45 = [[X(-1), X(15)], [X(6), X(15)], [X(16), X(5)], [X(19), X(5)]];
const crn2 = (V, l, r, o = {}) => draw([wallCh(V, { w: 4 * g, corners: V.slice(1, -1).map(() => ({ R: 4 * g, l, r })), r: o.wr, l: o.wl, flows: o.flows || [], help: o.help })], o.extra || '');
rows.push(['Corners', [
  ['Face round, back slanted', 'Both walls: the face toward the channel is round, the back is cut at 45°. The black gathers in the corner.', cell(crn2(V90, 'FR', 'FR', { wr: 'heavy', help: true }))],
  ['Face slanted, back round', 'The opposite pairing on both walls: a cut corner in the channel, a round back.', cell(crn2(V90, 'FS', 'FS', { wr: 'heavy' }))],
  ['Mixed per wall', 'Each wall chooses: here the outer wall is face-round, the inner wall face-slanted.', cell(crn2(V90, 'FS', 'FR', { wr: 'heavy' }))],
  ['45°', 'The same pairing at 45°: one face round, its back slanted.', cell(crn2(V45, 'FR', 'FR', { wr: 'heavy' }))],
  ['U-turn', 'Face round inside, back slanted outside; the tongue between the legs is mass.', cell((() => { const c = wallCh([[X(4), X(19)], [X(4), X(5)], [X(14), X(5)], [X(14), X(19)]], { w: 4 * g, corners: [{ R: 2.5 * g, l: 'FS', r: 'FR' }, { R: 2.5 * g, l: 'FS', r: 'FR' }], l: 'heavy' }); return draw([c], '', `<rect x="${X(6)}" y="${X(7)}" width="${X(6)}" height="${X(13)}" fill="${INK}"/>${ledger(X(6.4), X(9), 3, 4, 20)}`); })())],
  ['Round the wrong way', 'A third treatment: the cove, a quarter circle centred on the corner itself. Here on the outer back and the inner face.', cell(crn2(V90, 'CS', 'RC', { wr: 'heavy' }))],
  ['Same on both faces', 'Face and back of one wall treated alike gives an even band: not in the vocabulary.', cell(draw([channel(V90, { w: 4 * g, corners: [{ R: 4 * g, style: 'RR' }] })]), false)],
]]);
// walls as the building element
rows.push(['Walls first', [
  ['A wall alone', 'The wall is the element: a stroke with a face and a back, standing on its own.', cell(draw([wallCh([[X(-1), X(12)], [X(8), X(12)], [X(8), X(3)], [X(19), X(3)]], { w: 0, corners: [{ R: 3 * g, l: 'FR', r: 'FR' }, { R: 3 * g, l: 'FR', r: 'FR' }], l: 0, r: 'heavy', help: true })]) + T(X(1), X(10.6), 'FACE ↓', { c: INK }) + T(X(10), X(15.4), 'BACK ↑', { c: INK }))],
  ['Channel width: allowed', 'Two walls make a channel when they stand 3g to 8g apart.', cell(draw([channel([[X(-1), X(9)], [X(19), X(9)]], { w: 4 * g })]) + `<line x1="${X(14)}" y1="${X(7)}" x2="${X(14)}" y2="${X(11)}" stroke="${HELP}" stroke-width="1"/>` + T(X(14) + 4, X(9) + 3, '4g'))],
  ['Too narrow', 'Under 3g is not a channel.', cell(draw([channel([[X(-1), X(9)], [X(19), X(9)]], { w: 2 * g })]) + T(X(14) + 4, X(9) - 16, '2g'), false)],
  ['Too wide, unless a chamber', 'Over 8g only as a chamber, up to 12g, and only where walls close it.', cell(draw([channel([[X(-1), X(9)], [X(19), X(9)]], { w: 10 * g, l: 'thin', r: 'thin' })]) + T(X(14), X(9) + 3, '10g'), false)],
  ['Razor wall: tunnelling', 'A razor stretch can be crossed: fast, light particles sometimes slam through. Dense never does.', cell((() => { const a = channel([[X(-1), X(6)], [X(19), X(6)]], { w: 4 * g, r: 0 }), b = channel([[X(-1), X(11)], [X(19), X(11)]], { w: 4 * g, l: 0 });
    let dots = ''; [[X(4), X(6.6)], [X(6), X(7.3)], [X(8.2), X(8.1)], [X(10.6), X(9.1)], [X(12.6), X(9.8)]].forEach(([x, y], i) => { dots += `<circle cx="${x}" cy="${y}" r="${i === 3 ? 4.5 : 3.5}" fill="${PLUS}" opacity="${i < 3 ? 0.25 + i * 0.2 : 1}"/>`; });
    return draw([a, b], `<rect x="${X(7)}" y="${X(8)}" width="${X(4)}" height="${X(1)}" fill="${PAPER}"/><rect x="${X(7)}" y="${X(8.5) - 0.6}" width="${X(4)}" height="1.2" fill="${INK}"/>${dots}<circle cx="${X(14)}" cy="${X(6.8)}" r="7" fill="#5B544C" stroke="${INK}" stroke-width="2"/>`, `<rect x="0" y="${X(8)}" width="${S}" height="${X(1)}" fill="${INK}"/>`); })())],
]]);
// wall thickness changes: one side stays straight, the other steps by a slant or a quarter circle
const STEP = (kind, o = {}) => { // top wall of a horizontal channel; face at y=F (straight unless o.faceStep), back steps from thin to heavy
  const F0 = X(9), y1 = F0 - 12, y2 = F0 - 24, x1 = X(8), x2 = X(9), W = S + 12;
  let back;
  if (kind === 'S') back = `L${x1},${y1} L${x2},${y2}`;
  else if (kind === 'R') back = `L${x1},${y1} A12,12 0 0 1 ${x2},${y2}`;      // quarter circle, convex
  else if (kind === 'C') back = `L${x1},${y1} A12,12 0 0 0 ${x2},${y2}`;      // quarter circle, concave
  else back = `L${x2},${y1} L${x2},${y2}`;                                  // square: forbidden
  let wall = `<path d="M-12,${y1} ${back} L${W},${y2} L${W},${F0} L-12,${F0} Z" fill="${INK}"/>`;
  if (o.jog) wall = `<path d="M-12,${y1} L${x1},${y1} L${x2},${y2} L${W},${y2} L${W},${y2 + 12} L${x2},${y2 + 12} L${x1},${F0} L-12,${F0} Z" fill="${INK}"/>`;
  const floor = `<rect x="-12" y="${o.jog ? (F0) : F0}" width="${W + 12}" height="${4 * g}" fill="none"/>`;
  const bottom = `<rect x="-12" y="${F0 + 4 * g}" width="${W + 12}" height="12" fill="${INK}"/>`;
  let flow = '';
  if (o.flow) { const P = (d) => `M-12,${y1 - d} L${x1 - d * 0.414},${y1 - d} L${x2 - d * 0.414},${y2 - d} L${W},${y2 - d}`;
    // inner edge: same slant as the back; outer edge: round (radius 2g) at both bends
    const d0 = GAP, d1 = GAP + g, rr = 2 * g;
    const outer = `L${W},${y2 - d1} L${x2 + 4},${y2 - d1} Q${x2 - d1 * 0.414 - 4},${y2 - d1} ${(x1 + x2) / 2 - d1 * 0.414},${(y1 + y2) / 2 - d1} Q${x1 - d1 * 0.414 - 4},${y1 - d1} ${x1 - rr},${y1 - d1} L-12,${y1 - d1}`;
    flow = `<path d="M-12,${y1} L${x1},${y1} L${x2},${y2} L${W},${y2} L${W},${y2 - d0} L${x2 - d0 * 0.414},${y2 - d0} L${x1 - d0 * 0.414},${y1 - d0} L-12,${y1 - d0} Z" fill="${WHITE}"/>`
      + `<path d="M-12,${y1 - d0} L${x1 - d0 * 0.414},${y1 - d0} L${x2 - d0 * 0.414},${y2 - d0} L${W},${y2 - d0} ${outer} Z" fill="${PLUS}"/>`; }
  const help = o.help ? `<line x1="0" y1="${F0}" x2="${S}" y2="${F0}" stroke="${HELP}" stroke-width="0.8" stroke-dasharray="4 3"/>` + T(X(9.5), F0 + 12, 'FACE ALIGNED', { c: '#5E6675' }) : '';
  return wall + bottom + flow + help + floor;
};
const FACESTEP = () => { // back stays straight, the face steps: the channel narrows 4g → 3g through a quarter circle
  const B = X(6), F1 = X(8), F2 = X(9), x1 = X(8), x2 = X(9), W = S + 12, bot = X(12);
  return `<path d="M-12,${B} L${W},${B} L${W},${F2} L${x2},${F2} A12,12 0 0 1 ${x1},${F1} L-12,${F1} Z" fill="${INK}"/><rect x="-12" y="${bot}" width="${W + 12}" height="12" fill="${INK}"/><rect x="-12" y="${B - GAP}" width="${W + 12}" height="${GAP}" fill="${WHITE}"/><rect x="-12" y="${B - GAP - g}" width="${W + 12}" height="${g}" fill="${MINUS}"/><line x1="0" y1="${B}" x2="${S}" y2="${B}" stroke="${HELP}" stroke-width="0.8" stroke-dasharray="4 3"/>` + T(X(9.5), B + 14, 'BACK ALIGNED', { c: PAPER });
};
rows.push(['Wall thickness', [
  ['Slanted step', 'A wall thickens from 1g to 2g through a 45° step. The face stays on its line.', cell(STEP('S', { help: true }))],
  ['Quarter circle, outer', 'Or a quarter circle bulging out of the wall.', cell(STEP('R'))],
  ['Quarter circle, inner', 'Or the same quarter circle hollowed in.', cell(STEP('C'))],
  ['Back aligned, face steps', 'The other way round: the back holds its line and the face steps, narrowing the channel from 4g to 3g.', cell(FACESTEP())],
  ['Flow over a step', 'A flow on a stepping back: the inner edge takes the slant, the outer edge rounds over it.', cell(STEP('S', { flow: true }))],
  ['Square step', 'A right-angled step: not in the vocabulary.', cell(STEP('Q'), false)],
  ['Both sides move', 'Face and back both shift: nothing is aligned. Not allowed.', cell(STEP('S', { jog: true }), false)],
]]);
// C · flows
rows.push(['Flows', [
  ['Gap', 'Flow, gap, wall, channel. The gap is always ⅓g.', cell(draw([channel([[X(-1), X(9)], [X(19), X(9)]], { w: 4 * g, flows: [{ side: -1, col: PLUS, w: 2 * g }, { side: 1, col: MINUS, w: g }] })]))],
  ['Flow widths', 'Half g, 1g or 2g. A flow is a line along a channel, never a field that floods.', cell(draw([channel([[X(-1), X(4)], [X(19), X(4)]], { w: 3 * g, flows: [{ side: 1, col: PLUS, w: g / 2 }] }), channel([[X(-1), X(10)], [X(19), X(10)]], { w: 3 * g, flows: [{ side: 1, col: PLUS, w: g }] }), channel([[X(-1), X(15.5)], [X(19), X(15.5)]], { w: 3 * g, flows: [{ side: 1, col: PLUS, w: 2 * g }] })]))],
  ['Flow: slanted in, round out', 'A flow is a band with two edges, and they differ like a wall: the inner edge follows the slanted back, the outer edge rounds.', cell(crn2(V90, 'FR', 'FR', { flows: [{ side: 1, col: PLUS, ws: [g, 2 * g] }] }))],
  ['Flow: round in, slanted out', 'Behind a round back the inner edge rounds and the outer edge is cut. The colour thickens at the bend.', cell(crn2(V90, 'FS', 'FS', { flows: [{ side: 1, col: MINUS, ws: [g, 2 * g] }] }))],
  ['Flow on a cove', 'Behind a cove the flow dips into the corner; its outer edge is cut at 45°.', cell(crn2(V90, 'FS', 'RCS', { flows: [{ side: 1, col: PLUS, ws: [g, 2 * g] }] }))],
  ['Leaving a channel', 'A flow may leave the wall on a 45° or an arc and cross open ground, then end on a 45° cut.', cell((() => { const c = channel([[X(-1), X(13)], [X(19), X(13)]], { w: 4 * g }); const P = [[X(-1), X(13) - 2 * g - 12 - GAP - g / 2], [X(6), X(13) - 2 * g - 12 - GAP - g / 2], [X(13), X(4)], [X(16), X(4)]];
    const d = `M${P[0]} L${P[1]} L${P[2]} L${P[3]}`; return draw([c], '', `<path d="M${P[0][0]},${P[0][1] + g / 2 + GAP / 2} L${P[1][0] + 2},${P[1][1] + g / 2 + GAP / 2}" stroke="${WHITE}" stroke-width="${GAP}"/>`) + `<path d="${d}" fill="none" stroke="${PLUS}" stroke-width="${g}" stroke-linejoin="round"/><path d="M${X(16)},${X(4) - g / 2} L${X(16) + g},${X(4) - g / 2} L${X(16)},${X(4) + g / 2} Z" fill="${PLUS}"/>`; })())],
  ['No flood, no square, no contact', 'A flow that fills an area, turns square, or touches the wall without the gap.', cell(draw([channel([[X(-1), X(14)], [X(19), X(14)]], { w: 4 * g })], '', `<rect x="0" y="0" width="${S}" height="${X(9.5)}" fill="${PLUS}" opacity="0.9"/>`), false)],
]]);
// D · forks
// flows change width at bends
const bendFlow = (V, corners, flows, o = {}) => cell(draw([wallCh(V, { w: 4 * g, corners, flows, l: o.l, r: o.r })], o.extra || ''), o.ok !== false);
const C90 = (l, r) => [{ R: 4 * g, l, r }];
const VB = [[X(-1), X(13)], [X(8), X(13)], [X(8), X(-1)]];
rows.push(['Flows at bends', [
  ['Outside widens', 'At a 90° bend a flow must change width, one step. On the outside of the bend it widens: 1g to 2g.', cell(draw([wallCh(VB, { w: 4 * g, corners: C90('FS', 'FR'), flows: [{ side: 1, col: PLUS, ws: [g, 2 * g] }] })]))],
  ['Inside narrows', 'On the inside it narrows: 2g to 1g. The gap and inner edge never move; only the outer edge does.', cell(draw([wallCh([[X(-1), X(10)], [X(12), X(10)], [X(12), X(-1)]], { w: 4 * g, corners: C90('FR', 'FS'), flows: [{ side: -1, col: MINUS, ws: [2 * g, g] }] })]))],
  ['Trading weight', 'Two flows in one channel trade at the corner: the outer one gains what the inner one loses.', cell(draw([wallCh([[X(-1), X(12)], [X(10), X(12)], [X(10), X(-1)]], { w: 4 * g, corners: C90('FR', 'FR'), flows: [{ side: 1, col: PLUS, ws: [g / 2, g] }, { side: -1, col: MINUS, ws: [2 * g, g] }] })]))],
  ['U-turn bulge', 'A U-turn widens into the turn and narrows out of it. The wide stretch is the top; the flow comes back as it went in.', cell(draw([wallCh([[X(6), X(19)], [X(6), X(7)], [X(12), X(7)], [X(12), X(19)]], { w: 4 * g, corners: [{ R: 3 * g, l: 'FR', r: 'FS' }, { R: 3 * g, l: 'FR', r: 'FS' }], flows: [{ side: -1, col: PLUS, ws: [g, 2 * g, g] }] })], '', `<rect x="${X(8)}" y="${X(9)}" width="${X(2)}" height="${X(11)}" fill="${INK}"/>`))],
  ['45° may keep', 'At 45° the change is optional, so a flow can weave calmly.', cell(draw([wallCh([[X(-1), X(14)], [X(5), X(14)], [X(13), X(6)], [X(19), X(6)]], { w: 4 * g, corners: [{ R: 4 * g, l: 'FS', r: 'FR' }, { R: 4 * g, l: 'FR', r: 'FS' }], flows: [{ side: 1, col: MINUS, w: g }] })]))],
  ['Skipped step', '½g straight to 2g: two steps at once. Not allowed.', cell(draw([wallCh(VB, { w: 4 * g, corners: C90('FS', 'FR'), flows: [{ side: 1, col: PLUS, ws: [g / 2, 2 * g] }] })]), false)],
  ['No change at 90°', 'A right-angle bend at constant width reads as a pipe. Not allowed.', cell(draw([wallCh(VB, { w: 4 * g, corners: C90('FS', 'FR'), flows: [{ side: 1, col: PLUS, w: g }] })]), false)],
]]);
// forks, built from walls with the face/back options
const fork = (branches, under = '', extra = '') => draw(branches.map((b) => wallCh(b.V, { w: 4 * g, corners: b.c, flows: b.f || [], l: b.l, r: b.r })), extra, under);
const TR = [[X(9), X(19)], [X(9), X(11)]];
rows.push(['Forks', [
  ['T, one of each', 'A trunk splits left and right. The left branch turns face-round, the right face-slanted: the top wall gets a round back on one side and a cut on the other.', cell(fork([
    { V: [...TR, [X(-1), X(11)]], c: C90('FS', 'FR') },
    { V: [...TR, [X(19), X(11)]], c: C90('FS', 'FS'), r: 'heavy' }]))],
  ['T with coves', 'Where the branches leave, the trunk walls take coves: the corner is bitten out, the back slanted.', cell(fork([
    { V: [...TR, [X(-1), X(11)]], c: C90('CS', 'FR') },
    { V: [...TR, [X(19), X(11)]], c: C90('CS', 'FR'), r: 'heavy' }]))],
  ['Y with mass', 'A 45° split. The wedge between the branches fills black and carries the ledger.', cell(fork([
    { V: [[X(9), X(19)], [X(9), X(13)], [X(3), X(7)], [X(3), X(-1)]], c: [{ R: 4 * g, l: 'FR', r: 'FS' }, { R: 4 * g, l: 'FS', r: 'FR' }] },
    { V: [[X(9), X(19)], [X(9), X(13)], [X(15), X(7)], [X(15), X(-1)]], c: [{ R: 4 * g, l: 'FS', r: 'FR' }, { R: 4 * g, l: 'FR', r: 'FS' }] }],
    `<path d="M${X(9)},${X(11)} L${X(13)},${X(7)} L${X(13)},${X(-1)} L${X(5)},${X(-1)} L${X(5)},${X(7)} Z" fill="${INK}"/>`, ledger(X(6.6), X(4), 3, 3, 18)))],
  ['Y, two pulls part', 'The trunk carries Plus on one wall and Minus on the other. At the split each colour follows its own branch, stepping width at the bends.', cell(fork([
    { V: [[X(9), X(19)], [X(9), X(13)], [X(3), X(7)], [X(3), X(-1)]], c: [{ R: 4 * g, l: 'FS', r: 'FR' }, { R: 4 * g, l: 'FR', r: 'FS' }], f: [{ side: -1, col: PLUS, ws: [2 * g, 2 * g, g] }] },
    { V: [[X(9), X(19)], [X(9), X(13)], [X(15), X(7)], [X(15), X(-1)]], c: [{ R: 4 * g, l: 'FS', r: 'FR' }, { R: 4 * g, l: 'FR', r: 'FS' }], f: [{ side: 1, col: MINUS, ws: [g / 2, g, g] }] }],
    `<path d="M${X(9)},${X(11)} L${X(13)},${X(7)} L${X(13)},${X(-1)} L${X(5)},${X(-1)} L${X(5)},${X(7)} Z" fill="${INK}"/>`))],
  ['Branch off a bend', 'A branch may leave from the outside of a bend; the wall between them is a wedge with a slanted back.', cell(fork([
    { V: [[X(-1), X(14)], [X(7), X(14)], [X(7), X(-1)]], c: C90('FS', 'FR'), f: [{ side: -1, col: MINUS, ws: [2 * g, g] }] },
    { V: [[X(-1), X(14)], [X(7), X(14)], [X(14), X(7)], [X(19), X(7)]], c: [{ R: 4 * g, l: 'FR', r: 'FS' }, { R: 4 * g, l: 'FS', r: 'FR' }], r: 'heavy' }]))],
  ['Contested fork', 'Plus pulls one branch, Minus the other; the trunk carries both, one on each wall.', cell(fork([
    { V: [...TR, [X(-1), X(11)]], c: C90('FR', 'FS'), f: [{ side: -1, col: PLUS, ws: [g, g / 2] }] },
    { V: [...TR, [X(19), X(11)]], c: C90('FS', 'FR'), f: [{ side: 1, col: MINUS, ws: [g, 2 * g] }], r: 'heavy' }]))],
  ['Four-way', 'A crossing is two forks, never one point: branches leave a trunk one at a time.', cell(fork([
    { V: [[X(-1), X(9)], [X(19), X(9)]], c: [] }, { V: [[X(9), X(-1)], [X(9), X(19)]], c: [] }]), false)],
]]);
// beyond walls: drains and sources as gratings, the third's radiation
const THIRD = '#C4A600', DENSE_C = '#5B544C';
let _pid = 0;
const hatch = (x, y, w, h, o = {}) => { const id = 'rad' + (_pid++); return `<defs><pattern id="${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="${o.bg || 'none'}"/><line x1="0" y1="0" x2="0" y2="6" stroke="${THIRD}" stroke-width="2.8"/></pattern></defs>`
  + `<path d="${o.d || `M${x},${y} h${w} v${h} h${-w} Z`}" fill="url(#${id})"/><path d="${o.d || `M${x},${y} h${w} v${h} h${-w} Z`}" fill="none" stroke="${THIRD}" stroke-width="1.4" stroke-dasharray="5 3"/>`; };
const dot = (x, y, col, o = {}) => `<circle cx="${x}" cy="${y}" r="${o.r || 3.6}" fill="${col}" opacity="${o.op ?? 1}"/>` + (o.rogue ? `<circle cx="${x}" cy="${y}" r="${(o.r || 3.6) + 3.5}" fill="none" stroke="${THIRD}" stroke-width="1.6" stroke-dasharray="2 2"/>` : '');
const dense = (x, y) => `<circle cx="${x}" cy="${y}" r="7" fill="#5B544C" stroke="${INK}" stroke-width="1.6"/>`;
// a straight channel whose top wall turns into a grating between gx0 and gx1; the flow on its back changes width across it
const GR = (o) => { const cy = X(11), top = cy - 2 * g, wt = 12, gx0 = X(6), gx1 = X(12), W = S + 12, w0 = o.w0, w1 = o.w1, col = o.col;
  const yb = top - wt, f0 = yb - GAP; // back of wall, inner edge of flow
  let svg = `<rect x="-12" y="${cy + 2 * g}" width="${W + 12}" height="12" fill="${INK}"/>`;
  svg += `<rect x="-12" y="${yb}" width="${gx0 + 12}" height="${wt}" fill="${INK}"/><rect x="${gx1}" y="${yb}" width="${W - gx1}" height="${wt}" fill="${INK}"/>`;
  svg += `<rect x="-12" y="${f0}" width="${gx0 + 12}" height="${GAP}" fill="${WHITE}"/><rect x="${gx1}" y="${f0}" width="${W - gx1}" height="${GAP}" fill="${WHITE}"/>`;
  // flow: w0 before, w1 after; outer edge steps at 45° at the grating's downstream end; colour fills the grating's gaps
  const dw = w1 - w0, sx = gx1;
  svg += `<path d="M-12,${f0} L${W},${f0} L${W},${f0 - w1} L${sx + Math.max(0, dw)},${f0 - w1} L${sx - Math.max(0, -dw)},${f0 - w0} L-12,${f0 - w0} Z" fill="${col}"/>`;
  svg += `<rect x="${gx0}" y="${f0}" width="${gx1 - gx0}" height="${GAP + wt}" fill="${col}"/>`;
  for (let x = gx0; x < gx1; x += 8) svg += `<path d="M${x},${top} L${x + 4},${top} L${x + 4 + wt},${yb} L${x + wt},${yb} Z" fill="${INK}"/>`;
  svg += `<path d="M${gx0},${top} L${gx1},${top}" stroke="${INK}" stroke-width="0.8" stroke-dasharray="1 3"/>`;
  svg += T(X(1), cy + 3, o.dir || 'STREAM →', { c: HELP });
  return svg + (o.extra || ''); };
// horizontal channel helper: walls top/bottom, optional flows on the backs, grates and linings
const HC = { cy: X(10), h: 4 * g, wt: 12 };
const hTop = HC.cy - HC.h / 2, hBot = HC.cy + HC.h / 2;
const hWalls = (o = {}) => { let t = `<rect x="-12" y="${hTop - HC.wt}" width="${S + 24}" height="${HC.wt}" fill="${INK}"/><rect x="-12" y="${hBot}" width="${S + 24}" height="${HC.wt}" fill="${INK}"/>`;
  if (o.top) t += `<rect x="-12" y="${hTop - HC.wt - GAP}" width="${S + 24}" height="${GAP}" fill="${WHITE}"/><rect x="-12" y="${hTop - HC.wt - GAP - o.top.w}" width="${S + 24}" height="${o.top.w}" fill="${o.top.col}"/><rect x="-12" y="${hTop - HC.wt - GAP - o.top.w - GAP - CTW}" width="${S + 24}" height="${CTW}" fill="${INK}"/>`;
  if (o.bot) t += `<rect x="-12" y="${hBot + HC.wt}" width="${S + 24}" height="${GAP}" fill="${WHITE}"/><rect x="-12" y="${hBot + HC.wt + GAP}" width="${S + 24}" height="${o.bot.w}" fill="${o.bot.col}"/><rect x="-12" y="${hBot + HC.wt + GAP + o.bot.w + GAP}" width="${S + 24}" height="${CTW}" fill="${INK}"/>`;
  return t + T(X(0.6), HC.cy + 3, 'STREAM →'); };
// a grate in the top wall: teeth lean the way particles travel. lean +1 ( / ): from the channel into the wall = drain; -1 ( \ ): out of the wall = source
const grate = (x0, x1, lean, col) => { const top = hTop, yb = hTop - HC.wt; let t = `<rect x="${x0}" y="${yb - GAP}" width="${x1 - x0}" height="${HC.wt + GAP}" fill="${col}"/>`;
  for (let x = x0; x < x1; x += 8) t += lean > 0 ? `<path d="M${x},${top} L${x + 4},${top} L${x + 4 + 8},${yb} L${x + 8},${yb} Z" fill="${INK}"/>` : `<path d="M${x + 8},${top} L${x + 12},${top} L${x + 4},${yb} L${x},${yb} Z" fill="${INK}"/>`;
  return t; };
// a pipe standing in the channel: a black circle the water parts around; with a grate ring it drains or feeds
const pipe = (cx, cy, r, o = {}) => { let t = `<circle cx="${cx}" cy="${cy}" r="${r + GAP}" fill="${PAPER}"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="${INK}"/>`;
  if (o.col) { const ri = r * 0.55; t += `<circle cx="${cx}" cy="${cy}" r="${r - 2}" fill="${o.col}"/>`; const n = 14;
    for (let k = 0; k < n; k++) { const a = k * 2 * Math.PI / n, w = Math.PI / n * 0.9, tw = (o.lean || 1) * 0.5, P = (rr, aa) => `${(cx + rr * Math.cos(aa)).toFixed(1)},${(cy + rr * Math.sin(aa)).toFixed(1)}`;
      t += `<path d="M${P(r, a)} L${P(r, a + w)} L${P(ri, a + w + tw)} L${P(ri, a + tw)} Z" fill="${INK}"/>`; }
    t += `<circle cx="${cx}" cy="${cy}" r="${ri}" fill="${INK}"/>`; }
  return t; };
const helpArc = (d) => `<path d="${d}" fill="none" stroke="${HELP}" stroke-width="0.9" stroke-dasharray="3 3"/>`;
// a flow that comes into the channel: it crosses the wall on a 45° and runs along the face, gap all round
const band = (d) => `<path d="${d}" fill="none" stroke="${WHITE}" stroke-width="${GAP * 2}" stroke-linejoin="miter"/><path d="${d}" fill="none" stroke="currentColor" stroke-width="0"/>`;
const bandPoly = (pts, col) => { const d = 'M' + pts.map((p) => p.join(',')).join(' L') + ' Z'; return `<path d="${d}" fill="${PAPER}" stroke="${PAPER}" stroke-width="${GAP * 2}" stroke-linejoin="round"/><path d="${d}" fill="${col}"/>`; };
rows.push(['Pipes and grates', [
  ['Pipe', 'A pipe stands in the channel: a black circle, Ø 2g or 4g, that the water parts around. Paper ring, never touching a wall.', cell(hWalls() + pipe(X(10), HC.cy, X(1)) + helpArc(`M${X(6)},${HC.cy} Q${X(10)},${HC.cy - X(2.6)} ${X(14)},${HC.cy}`) + helpArc(`M${X(6)},${HC.cy} Q${X(10)},${HC.cy + X(2.6)} ${X(14)},${HC.cy}`))],
  ['Drain pipe', 'A pipe with a grate ring goes down out of the level. Its teeth swirl inward: particles that enter are gone.', cell(hWalls() + pipe(X(10), HC.cy, X(1.6), { col: MINUS, lean: 1 }) + dot(X(5), X(9), MINUS) + dot(X(7.3), X(9.6), MINUS, { op: 0.6 }) + dot(X(8.5), X(10.4), MINUS, { op: 0.3 }) + dense(X(14), X(11.6)))],
  ['Drain in a wall', 'The grate\'s teeth lean the way the particles go: / takes them from the channel into the wall, downstream.', cell(hWalls({ top: { col: MINUS, w: g } }) + grate(X(6), X(12), 1, MINUS) + dot(X(5), X(9.4), MINUS) + dot(X(7.5), X(8.6), MINUS, { op: 0.5 }) + dot(X(9), X(8.2), MINUS, { op: 0.25 }) + dense(X(11), X(11)))],
  ['Source: particles hang on', 'A source is a wall with particles clinging in its grate, teeth leaning \\ out into the stream. Hit it and they come loose.', cell(hWalls({ top: { col: PLUS, w: g } }) + grate(X(6), X(12), -1, PLUS) + [6.6, 7.3, 8, 8.7, 9.4, 10.1, 10.8, 11.5].map((x, i) => i === 4 || i === 5 ? '' : dot(X(x), hTop + 4, PLUS, { r: 3 })).join('') + dense(X(10.4), X(10.2)) + dot(X(12), X(9.5), PLUS) + dot(X(13.5), X(10.4), PLUS))],
  ['Source pipe', 'The same in a pipe: teeth swirl outward, particles hang on its rim. Bump it to shake them off.', cell(hWalls() + pipe(X(10), HC.cy, X(1.6), { col: PLUS, lean: -1 }) + Array.from({ length: 10 }, (_, k) => k % 3 === 1 ? '' : dot(X(10) + (X(1.6) + 5) * Math.cos(k * 0.628), HC.cy + (X(1.6) + 5) * Math.sin(k * 0.628), PLUS, { r: 2.8 })).join(''))],
  ['Mixed lean', 'One grate, one lean. A grate that leans both ways says nothing: not allowed. Grates sit on straight stretches only.', cell(hWalls() + `<rect x="${X(5)}" y="${hTop - 12}" width="${X(8)}" height="12" fill="${MINUS}"/>` + Array.from({ length: 12 }, (_, k) => `<path d="M${X(5) + k * 8},${hTop} L${X(5) + k * 8 + 4},${hTop} L${X(5) + k * 8 + 4 + (k < 6 ? 8 : -8)},${hTop - 12} L${X(5) + k * 8 + (k < 6 ? 8 : -8)},${hTop - 12} Z" fill="${INK}"/>`).join('') + T(X(5), hTop - 18, 'MIXED LEAN', { c: INK }), false)],
]]);
// flows that come into the channel: linings and membranes. A band of colour is that charge: like is pushed away.
const ys = hTop - HC.wt - GAP, yi = hTop + GAP; // outside band's inner edge, inside band's top

// membrane: a band along polyline V (its d=0 edge), widths per segment, corner letters (face edge / far edge) per corner
const conduit = (V, ws, cs) => { if (!CONDUIT_ON) return ''; const W = Array.isArray(ws) ? ws : V.slice(1).map(() => ws), id = 'cd' + (_pid++), P = (A, B) => 'M' + [...A, ...B.slice().reverse()].map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' L') + ' Z';
  const o1 = edgeAt(V, cs, -1, W.map((w) => w + GAP), 'flow'), o2 = edgeAt(V, cs, -1, W.map((w) => w + GAP + CTW), 'flow'), i1 = edgeAt(V, cs, -1, -GAP, 'face'), i2 = edgeAt(V, cs, -1, -GAP - CTW, 'face');
  return `<defs><clipPath id="${id}"><path clip-rule="evenodd" d="M-40,-40 H${S + 40} V${S + 40} H-40 Z M-40,${hTop + 0.5} H${S + 40} V${hBot - 0.5} H-40 Z"/></clipPath></defs><g clip-path="url(#${id})" fill="${INK}"><path d="${P(o1, o2)}"/><path d="${P(i1, i2)}"/></g>`; };
const memb = (V, ws, cs, col) => { const A = edgeAt(V, cs, -1, 0, 'face'), B = edgeAt(V, cs, -1, ws, 'flow');
  const d = 'M' + [...A, ...B.slice().reverse()].map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' L') + ' Z';
  return conduit(V, ws, cs) + `<path d="${d}" fill="${PAPER}" stroke="${PAPER}" stroke-width="${GAP * 2}" stroke-linejoin="round"/><path d="${d}" fill="${col}"/>`; };
const yTB = hTop - HC.wt - GAP, yBB = hBot + HC.wt + GAP; // where a band sits on the top back / bottom back
const MC = (a, b, R = 2 * g) => [{ R, l: a }, { R, l: b }];
rows.push(['Flows in the channel', [
  ['Lining', 'The flow crosses the wall on a 45° and lines the face for a stretch, then leaves again. Like a charged plate: Plus is pushed to the far side.', cell(hWalls() + `<rect x="-12" y="${ys - g - GAP - CTW}" width="${X(5) + 12}" height="${CTW}" fill="${INK}"/><rect x="${X(13)}" y="${ys - g - GAP - CTW}" width="${S - X(13) + 12}" height="${CTW}" fill="${INK}"/>` + bandPoly([[-12, ys - g], [X(5), ys - g], [X(5) + HC.wt + GAP + g, yi + g], [X(13) - HC.wt - GAP - g, yi + g], [X(13), ys - g], [S + 12, ys - g], [S + 12, ys], [X(13) + 0, ys], [X(13) - HC.wt - GAP, yi], [X(5) + HC.wt + GAP, yi], [X(5), ys], [-12, ys]], PLUS) + dot(X(8), X(12.5), PLUS) + dot(X(9.5), X(12.8), PLUS) + dot(X(11), X(12.4), PLUS) + dot(X(4), X(10), PLUS))],
  ['Both faces: abhorred', 'Lined on both faces in one colour, the stretch abhors that state: Minus is squeezed to the middle and slowed; it passes only as Plus or Dense.', cell(hWalls() + `<rect x="-12" y="${ys - g - GAP - CTW}" width="${X(5) + 12}" height="${CTW}" fill="${INK}"/><rect x="${X(13)}" y="${ys - g - GAP - CTW}" width="${S - X(13) + 12}" height="${CTW}" fill="${INK}"/>` + `<rect x="-12" y="${hBot + HC.wt + GAP + g + GAP}" width="${X(5) + 12}" height="${CTW}" fill="${INK}"/><rect x="${X(13)}" y="${hBot + HC.wt + GAP + g + GAP}" width="${S - X(13) + 12}" height="${CTW}" fill="${INK}"/>` + bandPoly([[-12, ys - g], [X(5), ys - g], [X(5) + HC.wt + GAP + g, yi + g], [X(13) - HC.wt - GAP - g, yi + g], [X(13), ys - g], [S + 12, ys - g], [S + 12, ys], [X(13), ys], [X(13) - HC.wt - GAP, yi], [X(5) + HC.wt + GAP, yi], [X(5), ys], [-12, ys]], MINUS) + bandPoly([[-12, hBot + HC.wt + GAP + g], [X(5), hBot + HC.wt + GAP + g], [X(5) + HC.wt + GAP + g, hBot - GAP - g], [X(13) - HC.wt - GAP - g, hBot - GAP - g], [X(13), hBot + HC.wt + GAP + g], [S + 12, hBot + HC.wt + GAP + g], [S + 12, hBot + HC.wt + GAP], [X(13), hBot + HC.wt + GAP], [X(13) - HC.wt - GAP, hBot - GAP], [X(5) + HC.wt + GAP, hBot - GAP], [X(5), hBot + HC.wt + GAP], [-12, hBot + HC.wt + GAP]], MINUS) + dot(X(3), X(9.4), MINUS) + dot(X(3.6), X(10.6), MINUS) + dot(X(5.5), X(10), MINUS) + dot(X(9), X(10), PLUS))],
  ['Membrane', 'A flow leaves its wall, crosses the channel and joins the other wall going back: it does not carry on. Same bends as everywhere: one edge round, one slanted, one width step per 90°.', cell(hWalls() + memb([[-12, yTB], [X(9), yTB], [X(9), yBB + g], [-12, yBB + g]], [g, 2 * g, g], MC('RSS', 'SRR'), PLUS) + dot(X(4), X(9.4), PLUS) + dot(X(5.6), X(10.6), PLUS) + dot(X(14), X(10), MINUS) + dense(X(16), X(10.8)))],
  ['Membrane, crossing on', 'Or it crosses and runs on along the other wall, downstream. Its own colour is pushed back; everything else passes.', cell(hWalls() + memb([[-12, yTB], [X(7), yTB], [X(7), yBB + g], [S + 12, yBB + g]], [g, 2 * g, g], MC('RSS', 'SRR'), MINUS) + dot(X(3.5), X(10.2), MINUS) + dot(X(4.6), X(9.2), MINUS) + dot(X(12), X(10), PLUS))],
  ['At 45°', 'A crossing may lean at 45°; there the width may stay.', cell(hWalls() + memb([[-12, yTB], [X(5), yTB], [X(5) + (yBB + g - yTB), yBB + g], [S + 12, yBB + g]], [g, g, g], MC('RSS', 'SRR', 3 * g), PLUS) + dot(X(2.5), X(10), PLUS) + dot(X(15), X(10.4), MINUS))],
  ['Alternator', 'A Plus membrane, then a Minus one: cross the first as Minus, switch, cross the second as Plus. Or go heavy.', cell(hWalls() + memb([[-12, yTB], [X(5), yTB], [X(5), yBB + g], [-12, yBB + g]], [g, 2 * g, g], MC('RSS', 'SRR'), PLUS) + memb([[S + 12, yBB + g], [X(13), yBB + g], [X(13), yTB], [S + 12, yTB]], [g, 2 * g, g], MC('RSS', 'SRR'), MINUS) + dot(X(9), X(9.6), MINUS) + dot(X(10), X(10.6), MINUS))],
  ['Straight through', 'A band that crosses square and carries on along the same wall: not allowed. A membrane turns.', cell(hWalls({ top: { col: PLUS, w: g }, bot: { col: PLUS, w: g } }) + bandPoly([[X(9), ys], [X(10), ys], [X(10), hBot + HC.wt + GAP], [X(9), hBot + HC.wt + GAP]], PLUS), false)],
  ['Lining without a gap', 'A band touching the face directly: not allowed. The gap goes all the way round, inside the channel too.', cell(hWalls() + `<rect x="${X(4)}" y="${hTop}" width="${X(10)}" height="${g}" fill="${PLUS}"/>`, false)],
]]);
// radiation: the third's waves. Rings, thick at the emitter and thinning out; they ignore walls.
const rings = (cx, cy, o = {}) => { const ws = o.ws || [5, 3.6, 2.6, 1.8, 1.2, 0.8], step = o.step || X(1.6), r0 = o.r0 || X(1.4); let t = '';
  ws.forEach((w, i) => { t += `<circle cx="${cx}" cy="${cy}" r="${r0 + i * step}" fill="none" stroke="${THIRD}" stroke-width="${w}"/>`; }); return t; };
const emitter = (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="${X(0.7)}" fill="${THIRD}" stroke="${INK}" stroke-width="2"/>`;
const clipCell = (inner) => { const id = 'cc' + (_pid++); return `<defs><clipPath id="${id}"><rect width="${S}" height="${S}"/></clipPath></defs><g clip-path="url(#${id})">${inner}</g>`; };
rows.push(['Radiation', [
  ['Emitter', 'The third broadcasts: an emitter set in the mass sends rings, thick at the source and thinning out. Rings ignore walls.', cell(clipCell(hWalls() + `<rect x="${X(7)}" y="0" width="${X(4)}" height="${hTop - HC.wt}" fill="${INK}"/>` + rings(X(9), X(3)) + emitter(X(9), X(3))))],
  ['Waves', 'It pulses: a group of rings travels outward, the leading ring thickest. Between pulses the channel is clear.', cell(clipCell(hWalls() + rings(X(-2), X(10), { r0: X(9), step: X(0.9), ws: [1, 1.8, 3.2, 5.2] }) + dot(X(7.4), X(9.4), MINUS, { rogue: true }) + dot(X(4), X(10.6), PLUS) + dot(X(12), X(10.3), PLUS)))],
  ['Flipped: rogues', 'A light particle hit by a ring changes sides and leaves the cloud as a rogue, ringed and dashed, until you take on its state.', cell(clipCell(hWalls() + rings(X(18), X(2), { r0: X(4), step: X(1.5) }) + dot(X(4), X(10), PLUS) + dot(X(5.2), X(9.2), PLUS) + dot(X(5.4), X(10.8), PLUS) + dot(X(10), X(9.6), MINUS, { rogue: true }) + dot(X(12.5), X(11), MINUS, { rogue: true })))],
  ['Heavy is immune', 'Dense and Ion have nothing to flip: rings pass through them.', cell(clipCell(hWalls() + rings(X(9), X(18), { r0: X(3) }) + dense(X(6), X(10)) + dense(X(10), X(9.6)) + dense(X(14), X(10.4))))],
  ['Activated Ion', 'Ion cannot be flipped, but it can be charged with the third: an Ion that lingers in the field turns radioactive and starts ringing itself, flipping light particles near it, including your own, until it decays to Dense.', cell(clipCell(hWalls() + rings(X(18), X(18), { r0: X(5), step: X(1.6), ws: [2.6, 1.8, 1.2, 0.8] }) + rings(X(9), X(10), { r0: 11, step: 6, ws: [2.2, 1.4, 0.8] }) + `<circle cx="${X(9)}" cy="${X(10)}" r="7.5" fill="${PLUS}" stroke="${INK}" stroke-width="2"/><circle cx="${X(9)}" cy="${X(10)}" r="2.4" fill="${THIRD}"/>` + dot(X(5.5), X(9.4), PLUS) + dot(X(12.4), X(10.8), MINUS, { rogue: true }) + dot(X(4.4), X(10.8), PLUS)))],
  ['Shielded', 'Mass between emitter and channel stops nothing: radiation is the one thing walls cannot hold. Only distance thins it.', cell(clipCell(hWalls() + `<rect x="-12" y="${hBot}" width="${S + 24}" height="${X(4)}" fill="${INK}"/>` + rings(X(9), X(17), { r0: X(1.4), step: X(2) }) + emitter(X(9), X(17))))],
  ['Filled field', 'A flat or hatched area: not the third\'s mark. Radiation is always rings from a point.', cell(hWalls() + `<rect x="${X(5)}" y="${X(3)}" width="${X(8)}" height="${X(13)}" fill="${THIRD}" opacity="0.35"/>`, false)],
]]);
// doors made of flows; the clock
const grateB = (x0, x1, lean, col) => { const top = hBot, yb = hBot + HC.wt; let t = `<rect x="${x0}" y="${top}" width="${x1 - x0}" height="${HC.wt + GAP}" fill="${col}"/>`;
  for (let x = x0; x < x1; x += 8) t += lean > 0 ? `<path d="M${x},${top} L${x + 4},${top} L${x + 12},${yb} L${x + 8},${yb} Z" fill="${INK}"/>` : `<path d="M${x + 8},${top} L${x + 12},${top} L${x + 4},${yb} L${x},${yb} Z" fill="${INK}"/>`; return t; };
const membOut = (V, ws, cs, col, o = {}) => { const A = edgeAt(V, cs, -1, 0, 'face'), B = edgeAt(V, cs, -1, ws, 'flow');
  const d = 'M' + [...A, ...B.slice().reverse()].map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' L') + ' Z';
  return conduit(V, ws, cs) + `<path d="${d}" fill="${PAPER}" stroke="${PAPER}" stroke-width="${GAP * 2}" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="1.6"/>`; };
const DOOR_V = [[-12, yTB], [X(9), yTB], [X(9), yBB + g], [S + 12, yBB + g]];
const door = (o = {}) => { const col = o.col || PLUS; let t = hWalls() + grate(X(1), X(5), -1, col);
  const live = o.dead ? membOut(DOOR_V, [g, 2 * g, g], MC('RSS', 'SRR'), col) : memb(DOOR_V, [g, 2 * g, g], MC('RSS', 'SRR'), col);
  t += live + grateB(X(13), X(17), 1, o.dead ? PAPER : col);
  if (o.plug) t += `<rect x="${X(13)}" y="${hBot}" width="${X(4)}" height="${HC.wt}" fill="${INK}"/><circle cx="${X(15)}" cy="${hBot - 8}" r="8" fill="${DENSE_C}" stroke="${INK}" stroke-width="2"/>`;
  return t + (o.extra || ''); };
rows.push(['Doors', [
  ['A door of flow', 'Source, band, membrane, drain: the flow comes out of the top wall, crosses the channel and goes into the bottom one. While it runs, the membrane holds its colour back.', cell(door({ extra: dot(X(5), X(9.2), PLUS) + dot(X(6.5), X(10.4), PLUS) + dot(X(13), X(9.6), MINUS) }))],
  ['Plugged', 'A stone in the drain clogs it. The flow stops and the membrane is gone; Plus walks through.', cell(door({ dead: true, plug: true, extra: dot(X(10.5), X(9.4), PLUS) + dot(X(12), X(10.2), PLUS) }))],
  ['A dead flow keeps its shape', 'A stopped flow is drawn as an outline in its colour: you can see the door that was, and what would bring it back.', cell(hWalls() + membOut([[-12, yTB], [X(6), yTB], [X(6), yBB + g], [-12, yBB + g]], [g, 2 * g, g], MC('RSS', 'SRR'), MINUS) + T(X(9), X(4), 'DEAD FLOW', { c: MINUS }))],
  ['The stop travels', 'A change does not jump: it travels back up the flow one grid step per tick of the clock, a dark mark at the front. The door closes the moment the front passes it.', cell(hWalls() + memb([[-12, yTB], [X(6), yTB], [X(6), yBB + g], [X(10), yBB + g]], [g, 2 * g, g], MC('RSS', 'SRR'), PLUS) + membOut([[X(10), yBB + g], [S + 12, yBB + g]], [g], [], PLUS) + `<rect x="${X(10) - 2}" y="${yBB - 3}" width="4" height="${g + 6}" fill="${INK}"/>` + T(X(10.6), yBB + g + 14, '← 1G / TICK', { c: INK }) + `<rect x="${X(14)}" y="${hBot}" width="${X(3)}" height="${HC.wt}" fill="${INK}"/><circle cx="${X(15.5)}" cy="${hBot - 8}" r="8" fill="${DENSE_C}" stroke="${INK}" stroke-width="2"/>`)],
  ['Flipped by an Ion', 'A radioactive Ion passing close flips the band: the door now holds Minus back instead of Plus, until its rings fade.', cell(clipCell(door({ col: MINUS, extra: rings(X(5), X(10), { r0: 11, step: 6, ws: [2.2, 1.4, 0.8] }) + `<circle cx="${X(5)}" cy="${X(10)}" r="7.5" fill="${PLUS}" stroke="${INK}" stroke-width="2"/><circle cx="${X(5)}" cy="${X(10)}" r="2.4" fill="${THIRD}"/>` + T(X(10), X(4.5), 'WAS PLUS', { c: INK }) })))],
  ['Vanished without trace', 'A door that simply disappears: not allowed. Every change leaves its outline.', cell(hWalls() + grate(X(1), X(5), -1, PLUS) + grateB(X(13), X(17), 1, PLUS), false)],
]]);
// seen and chosen: observers cast rays, mass hides you, the frame is the only square thing
const eye = (cx, cy, up = false) => { const k = up ? -1 : 1; return `<path d="M${cx - 13},${cy} Q${cx},${cy + 11 * k} ${cx + 13},${cy} Q${cx},${cy - 4 * k} ${cx - 13},${cy} Z" fill="${PAPER}"/><circle cx="${cx}" cy="${cy + 2.5 * k}" r="3.4" fill="${INK}"/>`; };
const ray = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#7B2D9B" stroke-width="1" opacity="0.9"/>`;
const fan = (cx, cy, stop, n = 13, a0 = 0.45, a1 = 2.69) => { let t = ''; for (let k = 0; k < n; k++) { const a = a0 + (a1 - a0) * k / (n - 1), dx = Math.cos(a), dy = Math.sin(a); const L = stop(cx, cy, dx, dy); t += ray(cx, cy, cx + dx * L, cy + dy * L); } return t; };
const toY = (y) => (cx, cy, dx, dy) => (y - cy) / dy;
rows.push(['Seen and chosen', [
  ['Observer', 'An eye set in the wall casts one ray: thin, straight, violet, sweeping on the beat across the arc marked beside it. Rays are the opposite of the third\'s rings: walls stop them.', cell(hWalls() + sweepArc(X(9), hTop + 2, X(1.6), 0.55, 2.6) + oneRay(X(9), hTop + 2, 2.0, hBot) + eye(X(9), hTop - 2) + dot(X(6), X(10.8), PLUS) + dot(X(7.2), X(11.2), PLUS))],
  ['Mass hides you', 'A pipe or any mass throws a shadow. Particles in it are not seen.', cell((() => { const pc = [X(9), X(11)], pr = X(1); const stop = (cx, cy, dx, dy) => { const L0 = (hBot - cy) / dy, fx = pc[0] - cx, fy = pc[1] - cy, b = fx * dx + fy * dy, c = fx * fx + fy * fy - pr * pr, disc = b * b - c; if (disc > 0) { const t = b - Math.sqrt(disc); if (t > 0 && t < L0) return t; } return L0; };
    return hWalls() + fan(X(9), hTop + 2, stop, 17) + pipe(pc[0], pc[1], pr) + eye(X(9), hTop - 2) + dot(X(8.5), X(11.4), MINUS) + dot(X(9.5), X(11.6), MINUS); })())],
  ['Razor hides nothing', 'A razor wall stops particles but not sight: rays pass straight through it into the next channel.', cell((() => { const a = channel([[X(-1), X(5)], [X(19), X(5)]], { w: 3 * g, r: 0 }), b = channel([[X(-1), X(11)], [X(19), X(11)]], { w: 4 * g, l: 0 }); const yp = X(7.5), stop = (cx, cy, dx, dy) => { const L = (yp - cy) / dy, x = cx + dx * L; return x > X(6) && x < X(12) ? (X(13) - cy) / dy : (X(6.5) - cy) / dy; };
    return draw([a, b], fan(X(9), X(3.5) + 2, stop, 15, 0.7, 2.44) + eye(X(9), X(3.5) - 2) + `<rect x="${X(6)}" y="${yp - 0.6}" width="${X(6)}" height="1.2" fill="${INK}"/>` + dot(X(8), X(12), PLUS) + dot(X(10.2), X(11.6), PLUS), `<rect x="0" y="${X(6.5)}" width="${S}" height="${X(2)}" fill="${INK}"/><rect x="${X(6)}" y="${X(6.5)}" width="${X(6)}" height="${X(2)}" fill="${PAPER}"/>`); })())],
  ['Blind spot: checkpoint', 'A closed chamber no ray or ribbon reaches. The grid stops, the paper goes plain; on the wall, the third\'s upright hand. Safe because unseen.', cell((() => { let t = `<rect width="${S}" height="${S}" fill="${INK}"/><rect x="0" y="${X(8.5)}" width="${X(5)}" height="${X(3)}" fill="${PAPER}"/><circle cx="${X(10)}" cy="${X(10)}" r="${X(6)}" fill="${PAPER}"/>`;
    ['ka', 're', 'su', 'ma', 'ri'].forEach((tk, i) => { t += `<g transform="translate(${X(1.4) + i * 18} ${X(1)})">${S2.cellSvg(tk, 18, 'dense', '#8A8070', 1, 'sweep')}</g>`; });
    return t + dot(X(9.2), X(9.6), PLUS) + dot(X(10.6), X(10.4), PLUS) + dot(X(9.8), X(11.2), PLUS) + dot(X(10.8), X(9.2), PLUS); })())],
  ['The frame', 'Being chosen: the only square corners in the grammar. Inside the frame the swarm snaps to the grid in one state, and the run ends.', cell((() => { const x0 = X(4), y0 = X(4), w = X(10), cm = (x, y, sx, sy) => `<path d="M${x + sx * 4},${y} L${x + sx * 22},${y} M${x},${y + sy * 4} L${x},${y + sy * 22}" stroke="${INK}" stroke-width="3"/>`;
    let t = `<rect x="${x0}" y="${y0}" width="${w}" height="${w}" fill="none" stroke="${INK}" stroke-width="6"/>` + cm(x0 - 8, y0 - 8, -1, -1) + cm(x0 + w + 8, y0 - 8, 1, -1) + cm(x0 - 8, y0 + w + 8, -1, 1) + cm(x0 + w + 8, y0 + w + 8, 1, 1);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i * 4 + j) % 5 !== 3) t += dot(X(5.5 + i * 2.3), X(5.5 + j * 2.3), PLUS);
    return t + T(x0, y0 + w + 22, 'CHOSEN · DISTANCE 1 284', { c: INK }); })())],
  ['Square elsewhere', 'A square corner anywhere but the frame: not allowed. The player learns to fear the shape.', cell(draw([channel(VB, { w: 4 * g, corners: [{ R: 0, style: 'SQ' }] })]), false)],
]]);
// control: valves, flips, alternating flows (the scan line travels along the flow)
const membD = (V, ws, cs) => { const A = edgeAt(V, cs, -1, 0, 'face'), B = edgeAt(V, cs, -1, ws, 'flow'); return 'M' + [...A, ...B.slice().reverse()].map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' L') + ' Z'; };
const altBand = (d, period, phase = 0, o = {}) => { const id = 'ab' + (_pid++); let t = `<path d="${d}" fill="${PAPER}" stroke="${PAPER}" stroke-width="${GAP * 2}" stroke-linejoin="round"/><defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs><g clip-path="url(#${id})"><rect x="-20" y="-20" width="${S + 40}" height="${S + 40}" fill="${o.a || PLUS}"/>`;
  for (let x = -period * 2 + phase; x < S + period; x += 2 * period) t += `<rect x="${x}" y="-20" width="${period}" height="${S + 40}" fill="${o.b || MINUS}"/>`;
  if (o.ticks !== false) for (let x = -period * 2 + phase; x < S + period; x += period) t += `<rect x="${x - 0.7 - GAP}" y="-20" width="${1.4 + 2 * GAP}" height="${S + 40}" fill="${PAPER}"/><rect x="${x - 0.7}" y="-20" width="1.4" height="${S + 40}" fill="${INK}"/>`;
  return t + '</g>'; };
const wy = hTop + GAP + g / 2, dD = wy - yTB; // the valve's waist: the band's lower edge runs at wy, ½g off the face
const VX = X(9), VALVE = [[-12, yTB], [VX - g - dD, yTB], [VX - g, wy], [VX + g, wy], [VX + g + dD, yTB], [S + 12, yTB]];
const VW = [g, g, g / 2, g, g], VC = [{ R: g, l: 'RSS' }, { R: g, l: 'SRR' }, { R: g, l: 'SRR' }, { R: g, l: 'RSS' }];
const perim = (col, on) => { const cx = X(9), r = X(3); return `<path d="M${cx - r},${hTop} A${r},${r} 0 0 0 ${cx + r},${hTop}" fill="none" stroke="${col}" stroke-width="${on ? 2.4 : 1.4}" ${on ? '' : 'stroke-dasharray="4 3"'}/>` + [-1, 1].map((k) => `<path d="M${cx + k * r},${hTop} l0,6" stroke="${col}" stroke-width="2"/>`).join('') + (on ? `<rect x="${cx - 4}" y="${hTop - HC.wt - GAP - g}" width="8" height="${HC.wt + GAP * 2 + g + g / 2}" fill="${PAPER}"/><path d="M${cx - 4},${wy - g / 2 - 4} v${g / 2 + 8} M${cx + 4},${wy - g / 2 - 4} v${g / 2 + 8}" stroke="${INK}" stroke-width="2"/>` : ''); };
const stopMark = (x, y0, h) => `<rect x="${x - 2}" y="${y0}" width="4" height="${h}" fill="${INK}"/>`;
const valveAt = (cx) => [[-12, yTB], [cx - g - dD, yTB], [cx - g, wy], [cx + g, wy], [cx + g + dD, yTB]];
const perimAt = (cx, col, on) => `<path d="M${cx - X(3)},${hTop} A${X(3)},${X(3)} 0 0 0 ${cx + X(3)},${hTop}" fill="none" stroke="${col}" stroke-width="${on ? 2.6 : 1.3}" ${on ? '' : 'stroke-dasharray="3 3"'}/>`;
const FX = X(4.5), BX = X(12.5); // the flip's valve, and where it forks
// the valve's cusp: the band dips in on two arcs that meet in a sharp point at the wall face, like the middle of a 3.
// local coordinates: s along the wall, d toward the channel; d = 0 is the band's channel-side edge on the straight
const cuspD = (O, u, n, s0, s1, o = {}) => { const w = o.w ?? g, dd = o.dd ?? 26, wt = o.wt ?? g / 2, r0 = o.r ?? 2 * g;
  const edge = (base, depth) => { const r = Math.max(r0, depth), dx = Math.sqrt(Math.max(0, r * r - (depth - r) * (depth - r))), th = Math.asin(Math.max(-1, Math.min(1, (depth - r) / r))), pts = [[s0, base]];
    for (let k = 0; k <= 14; k++) { const a = -Math.PI / 2 + (th + Math.PI / 2) * k / 14; pts.push([-dx + r * Math.cos(a), base + r + r * Math.sin(a)]); }
    for (let k = 0; k <= 14; k++) { const a = Math.PI - th + (th + Math.PI / 2) * k / 14; pts.push([dx + r * Math.cos(a), base + r + r * Math.sin(a)]); }
    pts.push([s1, base]); return pts; };
  const back = edge(-w, dd - wt + w).map(([a, b]) => [a, b]), front = edge(0, dd).reverse();
  return 'M' + [...back, ...front].map(([a, b]) => [O[0] + u[0] * a + n[0] * b, O[1] + u[1] * a + n[1] * b].map((v) => v.toFixed(1)).join(',')).join(' L') + ' Z'; };
const fillD = (d, col) => `<path d="${d}" fill="${PAPER}" stroke="${PAPER}" stroke-width="${GAP * 2}" stroke-linejoin="round"/><path d="${d}" fill="${col}"/>`;
const outD = (d, col) => `<path d="${d}" fill="${PAPER}" stroke="${PAPER}" stroke-width="${GAP * 2}" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="1.6"/>`;
const vSkin = (s1 = S + 12) => `<rect x="-12" y="${yTB - g - GAP - CTW}" width="${s1 + 12}" height="${CTW}" fill="${INK}"/>`;
const vD = (cx = VX, s1 = S + 12) => cuspD([cx, yTB], [1, 0], [0, 1], -12 - cx, s1 - cx);
rows.push(['Control', [
  ['Alternating flow', 'A flow can alternate: Plus and Minus in turns along the band. Each change is a dark tick, the scan line, travelling with the flow one grid step per beat.', cell(hWalls() + `<rect x="-12" y="${yTB - g - GAP - CTW}" width="${S + 24}" height="${CTW}" fill="${INK}"/>` + altBand(`M-12,${yTB - g} L${S + 12},${yTB - g} L${S + 12},${yTB} L-12,${yTB} Z`, X(3), X(1)) + `<rect x="-12" y="${yBB + g + GAP}" width="${S + 24}" height="${CTW}" fill="${INK}"/>` + altBand(`M-12,${yBB} L${S + 12},${yBB} L${S + 12},${yBB + g} L-12,${yBB + g} Z`, X(3), X(2.5)) + T(X(17.5), yTB - g - 6, 'TICK → 1G / BEAT', { c: INK, a: 'end' }))],
  ['Valve, open', 'The transistor: the band dips in on two arcs that meet in a sharp point at the face, like the middle of a 3. A lining runs along the face; a valve only touches it. The dashed arc on the floor is its reach: what enters it in the band\'s colour pinches it.', cell(hWalls() + vSkin() + fillD(vD(), PLUS) + perim(PLUS, false) + dot(X(4), X(11.6), MINUS) + dense(X(14), X(11.4)))],
  ['Valve, pinched', 'Plus inside the reach: the arc goes solid and the band is cut at the waist. Downstream it empties, the stop travelling on one step per beat.', cell(hWalls() + (() => { const a = 'cv' + (_pid++), b = 'cv' + (_pid++);
    return `<defs><clipPath id="${a}"><rect x="-20" y="-20" width="${VX - 4 + 20}" height="${S + 40}"/></clipPath><clipPath id="${b}"><rect x="${VX + 4}" y="-20" width="${X(15.5) - VX - 4}" height="${S + 40}"/></clipPath></defs>`
      + `<g clip-path="url(#${b})">${vSkin() + outD(vD(), PLUS)}</g><g clip-path="url(#${a})">${vSkin() + fillD(vD(), PLUS)}</g>`; })()
    + memb([[X(15.5), yTB], [S + 12, yTB]], [g], [], PLUS) + stopMark(X(15.5), yTB - g - 3, g + 6) + perim(PLUS, true)
    + dot(X(8.2), X(9.4), PLUS) + dot(X(9.6), X(9.2), PLUS) + dot(X(9), X(10.2), PLUS) + dot(X(10.4), X(10), PLUS))],
  ['Flip: this way', 'A flow with a valve, then a fork. It runs one branch at a time: here along the wall, so the door below is dead and the way is open. The dashed arc is the flip\'s reach.', cell(hWalls() + membOut([[BX - X(2), yTB], [BX, yTB], [BX, yBB + g], [S + 12, yBB + g]], [g, 2 * g, g], [{ R: 2 * g, l: 'RSS' }, { R: 2 * g, l: 'SRR' }], MINUS) + vSkin() + fillD(vD(FX), MINUS) + perimAt(FX, MINUS, false) + dot(X(14), X(10), MINUS) + dot(X(15.5), X(10.6), MINUS))],
  ['Flip: that way', 'Minus entered the reach and pinched the waist: the arc went solid and the flow jumped to the other branch. It crosses as a membrane now, the wall branch is dead, and it holds until the next pinch.', cell(hWalls() + membOut([[BX, yTB], [S + 12, yTB]], [g], [], MINUS) + vSkin(BX) + fillD(vD(FX, BX), MINUS) + memb([[BX - X(2), yTB], [BX, yTB], [BX, yBB + g], [S + 12, yBB + g]], [g, 2 * g, g], [{ R: 2 * g, l: 'RSS' }, { R: 2 * g, l: 'SRR' }], MINUS) + perimAt(FX, MINUS, true) + dot(X(3.8), X(9.4), MINUS) + T(X(6.6), X(14.4), 'PINCHED → FLIPPED', { c: INK }) + dot(X(5), X(9.2), MINUS) + dot(X(4.4), X(10.2), MINUS))],
  ['Resonator', 'An alternating flow through a valve. To keep it pinched, be the colour at the waist: swap as each tick passes. The rhythm comes from the flow, not from a zone.', cell(hWalls() + vSkin() + altBand(vD(), X(4), X(3)) + perim(PLUS, true) + dot(X(8.6), X(10.4), PLUS) + dot(X(9.8), X(10.2), PLUS) + dot(X(9.2), X(11), PLUS) + T(X(5.5), X(12.7), 'NEXT TICK: MINUS', { c: INK }))],
  ['Colour change without a tick', 'Alternation drawn as a plain change of colour: not allowed. Every change carries its tick, so the beat is always visible.', cell(hWalls() + `<rect x="-12" y="${yTB - g - GAP - CTW}" width="${S + 24}" height="${CTW}" fill="${INK}"/>` + altBand(`M-12,${yTB - g} L${S + 12},${yTB - g} L${S + 12},${yTB} L-12,${yTB} Z`, X(3), X(1), { ticks: false }), false)],
]]);
// capture and combinations
const segArc = (cx, cy, r, a0, a1, n, lit, col) => { let t = ''; const gap = 0.12, span = (a1 - a0) / n;
  for (let k = 0; k < n; k++) { const b0 = a0 + k * span + gap / 2, b1 = a0 + (k + 1) * span - gap / 2, on = k < lit, P = (a) => `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
    t += `<path d="M${P(b0)} A${r},${r} 0 0 1 ${P(b1)}" fill="none" stroke="${col}" stroke-width="${on ? 3 : 1.2}" ${on ? '' : 'stroke-dasharray="2 2"'}/>`; } return t; };
const coveB = (cx, r = 8) => `<path d="M${cx - r},${hBot} A${r},${r} 0 0 0 ${cx + r},${hBot} Z" fill="${PAPER}"/>`;
const coveT = (cx, r = 8) => `<path d="M${cx - r},${hTop} A${r},${r} 0 0 1 ${cx + r},${hTop} Z" fill="${PAPER}"/>`;
const NX = X(8.5), NY = HC.cy;
const node = (o) => { const live = o.open ? 'b' : 'a';
  const trunk = [[-12, yTB], [X(8), yTB], [X(8), NY]], br1 = [[X(8), NY], [X(8), yBB + g], [S + 12, yBB + g]], br2 = [[X(8.5), NY + g / 2], [X(12), NY + g / 2], [X(12) + (NY + g / 2 - yTB), yTB], [S + 12, yTB]];
  const c1 = [{ R: 2 * g, l: 'RSS' }], c2 = [{ R: 2 * g, l: 'SRR' }], c3 = [{ R: 2 * g, l: 'RSS' }, { R: 2 * g, l: 'SRR' }];
  let t = hWalls();
  t += o.open ? membOut(br1, [g, g], c2, o.col) : membOut(br2, [g, g, g], c3, o.col);
  t += memb(trunk, [g, g], c1, o.col) + (o.open ? memb(br2, [g, g, g], c3, o.col) : memb(br1, [g, g], c2, o.col));
  t += `<circle cx="${NX}" cy="${NY}" r="${g + GAP}" fill="${PAPER}"/><circle cx="${NX}" cy="${NY}" r="${g}" fill="${INK}"/><path d="M${NX - 7},${NY + g} A7,7 0 0 1 ${NX + 7},${NY + g} Z" fill="${PAPER}"/>`;
  t += segArc(NX, NY, X(2.6), Math.PI * 0.15, Math.PI * 0.85, 4, o.lit ?? 4, o.col);
  return t; };
rows.push(['Capture and combinations', [
  ['Pocket', 'A cove in the wall face holds particles for a few beats, then lets them go. Its arc is the timer: one segment goes out per beat.', cell(hWalls() + coveB(X(9)) + dot(X(8.6), hBot - 2, PLUS, { r: 3 }) + dot(X(9.4), hBot - 2, PLUS, { r: 3 }) + segArc(X(9), hBot, X(2.2), Math.PI * 1.1, Math.PI * 1.9, 4, 3, PLUS) + dot(X(13), X(9.4), PLUS) + dot(X(14.2), X(10.2), PLUS))],
  ['Latch', 'Pocket at the waist: caught particles keep the valve pinched after the swarm has gone, until the timer runs out. Two beats left.', cell(hWalls() + (() => { const a = 'cv' + (_pid++), b = 'cv' + (_pid++);
    return `<defs><clipPath id="${a}"><rect x="-20" y="-20" width="${VX - 4 + 20}" height="${S + 40}"/></clipPath><clipPath id="${b}"><rect x="${VX + 4}" y="-20" width="${S}" height="${S + 40}"/></clipPath></defs><g clip-path="url(#${b})">${vSkin() + outD(vD(), PLUS)}</g><g clip-path="url(#${a})">${vSkin() + fillD(vD(), PLUS)}</g>`; })()
    + `<path d="M${VX - 9},${hTop} A9,9 0 0 0 ${VX + 9},${hTop} Z" fill="${INK}"/><path d="M${VX - 7},${hTop} A7,7 0 0 0 ${VX + 7},${hTop} Z" fill="${PAPER}"/>` + dot(VX - 2.5, hTop + 3, PLUS, { r: 2.6 }) + dot(VX + 2.5, hTop + 3, PLUS, { r: 2.6 })
    + segArc(VX, hTop, X(3), Math.PI * 0.12, Math.PI * 0.88, 4, 2, PLUS) + dot(X(15), X(10.6), PLUS) + dot(X(16.3), X(11.2), PLUS))],
  ['Flip node: shut', 'The fork happens in the channel. The flow comes down to a node (a pipe) and leaves by one branch: here straight across, a membrane. The channel is shut to Minus.', cell(node({ col: MINUS, lit: 0 }) + dot(X(3), X(9.6), MINUS) + dot(X(4.4), X(10.6), MINUS))],
  ['Flip node: open', 'Particles caught in the node\'s pocket push the flow into the other branch, which lifts back into the wall: the lower half is open. It holds while the timer runs. You pay with the caught particles.', cell(node({ col: MINUS, open: true, lit: 3 }) + dot(NX - 2.5, NY + g - 3, MINUS, { r: 2.6 }) + dot(NX + 2.5, NY + g - 3, MINUS, { r: 2.6 }) + dot(X(13), X(11.6), MINUS) + dot(X(14.6), X(11.2), MINUS))],
  ['Razor latch', 'A sealed pocket with a razor skin beside the waist. Fast particles slam through and can never build the speed to get out: the valve is pinched for good. No timer, only the particles you left.', cell(hWalls() + (() => { const a = 'cv' + (_pid++), b = 'cv' + (_pid++);
    return `<defs><clipPath id="${a}"><rect x="-20" y="-20" width="${VX - 4 + 20}" height="${S + 40}"/></clipPath><clipPath id="${b}"><rect x="${VX + 4}" y="-20" width="${S}" height="${S + 40}"/></clipPath></defs><g clip-path="url(#${b})">${vSkin() + outD(vD(), PLUS)}</g><g clip-path="url(#${a})">${vSkin() + fillD(vD(), PLUS)}</g>`; })()
    + `<rect x="${VX + g + 2}" y="${hTop}" width="${X(2.4)}" height="${X(2)}" fill="${INK}"/><rect x="${VX + g + 4}" y="${hTop}" width="${X(2.4) - 4}" height="${X(2) - 4}" fill="${PAPER}"/><rect x="${VX + g + 2}" y="${hTop + X(2) - 4}" width="${X(2.4)}" height="1.2" fill="${INK}"/><rect x="${VX + g + 2}" y="${hTop + X(2) - 2.8}" width="${X(2.4)}" height="2.8" fill="${PAPER}"/>`
    + dot(VX + g + 10, hTop + 8, PLUS, { r: 3 }) + dot(VX + g + 19, hTop + 13, PLUS, { r: 3 }) + dot(VX + g + 26, hTop + 7, PLUS, { r: 3 })
    + `<path d="M${VX - X(3)},${hTop} A${X(3)},${X(3)} 0 0 0 ${VX + X(3)},${hTop}" fill="none" stroke="${PLUS}" stroke-width="3"/>` + T(VX - 8, hTop + X(3) + 12, '∞', { c: PLUS, s: 12 }) + dot(X(4), X(11.4), PLUS) + dot(X(5.2), X(11.8), PLUS))],
  ['Four on one point', 'Dip, pocket, node and grate stacked on one anchor: unreadable. Three elements per anchor at most.', cell(node({ col: PLUS, lit: 2 }) + grate(X(6.5), X(10.5), 1, PLUS) + coveB(NX) + perimAt(NX, PLUS, false), false)],
]]);
// the current: barcode of slightly circular lines on the channel floor, bowed downstream; spacing = speed
const cWalls = (top = hTop, bot = hBot) => `<rect x="-12" y="${top - 12}" width="${S + 24}" height="12" fill="${INK}"/><rect x="-12" y="${bot}" width="${S + 24}" height="12" fill="${INK}"/>`;
const arcsAt = (xs, o = {}) => { const top = o.top ?? hTop, bot = o.bot ?? hBot, b = o.bow ?? 7, w = o.w ?? ripple(1.1, 0.8), mid = (top + bot) / 2, id = 'cl' + (_pid++);
  let t = `<defs><clipPath id="${id}"><rect x="0" y="${top + 2}" width="${S}" height="${bot - top - 4}"/></clipPath></defs><g clip-path="url(#${id})">`;
  for (const x of xs) t += `<path d="M${(x - b * 0.15).toFixed(1)},${top} Q${(x + 2 * b).toFixed(1)},${mid} ${(x - b * 0.15).toFixed(1)},${bot}" fill="none" stroke="${o.col || INK}" stroke-width="${typeof w === 'function' ? w(x) : w}" opacity="${o.op ?? 0.55}"/>`;
  return t + '</g>'; };
const ripple = (base, amp, lam = 5 * g, ph = 0) => (x) => Math.max(0.3, base + amp * Math.sin(2 * Math.PI * x / lam + ph)).toFixed(2);
const even = (sp, x0 = -10) => { const a = []; for (let x = x0; x < S + 10; x += sp) a.push(x); return a; };
const ramp = (s0, s1) => { const a = []; let x = -10, k = 0; while (x < S + 10) { a.push(x); x += s0 + (s1 - s0) * Math.min(1, Math.max(0, x / S)); } return a; };
rows.push(['Current', [
  ['Scanline', 'The current is a thin straight line across the tunnel, moving with it. It stops short of both walls. Two or three on screen at most.', cell(cWalls() + scan([X(10), HC.cy], [1, 0], 4 * g))],
  ['With a count', 'A scanline can carry a count: beats to the next tick, the next sweep, the next door. Only real counts.', cell(cWalls() + scan([X(10), HC.cy], [1, 0], 4 * g, { count: '03', dy: -2 }))],
  ['Speed', 'Speed is how fast it travels, never how it looks. A strong current sweeps a line past every second or two; a slow one rarely shows one.', cell(cWalls() + scan([X(5), HC.cy], [1, 0], 4 * g) + scan([X(13), HC.cy], [1, 0], 4 * g) + `<line x1="${X(5)}" y1="${hBot + 22}" x2="${X(13)}" y2="${hBot + 22}" stroke="${HELP}" stroke-width="0.8"/>` + T(X(7.6), hBot + 34, '≈ 1 S APART'))],
  ['Round a bend', 'At a bend the line stays square to the tunnel and turns with it, like a hand on a dial.', cell(draw([wallCh(VB, { w: 4 * g, corners: C90('FS', 'FR') })]) + scan([X(4) + X(4) * Math.SQRT1_2, X(9) + X(4) * Math.SQRT1_2], [Math.SQRT1_2, -Math.SQRT1_2], 4 * g))],
  ['Still water', 'Where nothing carries you, no line comes. An empty floor is the sign.', cell(cWalls())],
  ['On a flow', 'Charge flows keep their ticks, but as thin as the scanline, and just as rare.', cell(cWalls() + `<rect x="-12" y="${hTop - 12 - GAP - g}" width="${S + 24}" height="${g}" fill="${MINUS}"/><rect x="-12" y="${hTop - 12 - GAP - g - GAP - CTW}" width="${S + 24}" height="${CTW}" fill="${INK}"/><rect x="-12" y="${hBot + 12 + GAP + g + GAP}" width="${S + 24}" height="${CTW}" fill="${INK}"/>` + tickAcross(X(11), hTop - 12 - GAP - g, X(11), hTop - 12 - GAP) + altBand(`M-12,${hBot + 12 + GAP} L${S + 12},${hBot + 12 + GAP} L${S + 12},${hBot + 12 + GAP + g} L-12,${hBot + 12 + GAP + g} Z`, X(9), X(6)) + scan([X(6), HC.cy], [1, 0], 4 * g))],
  ['Busy floor', 'Many lines at once, or lines that touch the walls: not allowed. The current whispers.', cell(cWalls() + [2, 4, 6, 8, 10, 12, 14, 16].map((x) => `<line x1="${X(x)}" y1="${hTop}" x2="${X(x)}" y2="${hBot}" stroke="${INK}" stroke-width="1"/>`).join(''), false)],
]]);
// the swarm
const ion = (x, y, o = {}) => { const n = o.n || 1, col = o.col || PLUS; let t = `<circle cx="${x}" cy="${y}" r="7" fill="${o.hot ? THIRD : DENSE_C}" stroke="${INK}" stroke-width="1.6"/>`; for (let k = 0; k < n; k++) t += `<circle cx="${x}" cy="${y}" r="${10.6 + k * 3.6}" fill="none" stroke="${col}" stroke-width="1.8"/>`; return t; };
const mis = (x, y, from, to, k) => dot(x + k, y - k * 0.6, from) + dot(x, y, to); // k = offset still to go
const seenX = (x, y) => `<path d="M${x - 7},${y} L${x - 4.5},${y} M${x + 4.5},${y} L${x + 7},${y} M${x},${y - 7} L${x},${y - 4.5} M${x},${y + 4.5} L${x},${y + 7}" stroke="#7B2D9B" stroke-width="1.2"/>`;
const swarm = (cx, cy, n, col, sp = 9, seed = 3) => { let t = '', k = seed; for (let i = 0; i < n; i++) { k = (k * 37 + 11) % 97; const a = i * 2.4, r = sp * Math.sqrt(i + 0.5) * 0.9; t += dot(cx + r * Math.cos(a), cy + r * Math.sin(a), col); } return t; };
const reach = (cx, cy, r, col = HELP) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${col}" stroke-width="1.2" stroke-dasharray="4 4"/>`;
rows.push(['Swarm', [
  ['States', 'Size says mass, colour says charge. Plus and Minus are filled ½g discs. Dense is a 1g grey nucleus. Ion is that nucleus with a gap and a charge shell around it.', cell(dot(X(4), X(5), PLUS) + T(X(6), X(5) + 3, 'PLUS', { c: INK }) + dot(X(4), X(8), MINUS) + T(X(6), X(8) + 3, 'MINUS', { c: INK }) + dense(X(4), X(11.5)) + T(X(6), X(11.5) + 3, 'DENSE', { c: INK }) + ion(X(4), X(15)) + T(X(6), X(15) + 3, 'ION', { c: INK }) + `<line x1="${X(13)}" y1="${X(4)}" x2="${X(13)}" y2="${X(16)}" stroke="${HELP}" stroke-width="0.8" stroke-dasharray="3 3"/>` + T(X(13.6), X(5) + 3, '½G') + T(X(13.6), X(11.5) + 3, '1G'))],
  ['Charge levels', 'Like an atom: the nucleus is mass, each shell one level of charge. Blue shells for +, orange for −. Room for more heavy states later.', cell(ion(X(3.5), X(5)) + T(X(6), X(5) + 3, 'ION +', { c: INK }) + ion(X(3.5), X(10), { n: 2 }) + T(X(6), X(10) + 3, 'ION ++', { c: INK }) + ion(X(3.5), X(15), { col: MINUS }) + T(X(6), X(15) + 3, 'HEAVY −  (LATER)', { c: INK }))],
  ['Energy is vibration', 'Not drawn as a mark: if heat or energy returns, particles tremble, more for more. Shown here as the spread of a particle over a few frames.', cell([0, 1, 2].map((lv) => { const x = X(4 + lv * 5), y = X(9); let t = ''; for (let k = 0; k < 6; k++) { const a = k * 1.9 + lv, r = lv * 2.2; t += `<circle cx="${(x + r * Math.cos(a)).toFixed(1)}" cy="${(y + r * Math.sin(a)).toFixed(1)}" r="3.6" fill="${PLUS}" opacity="${k === 5 ? 1 : 0.18}"/>`; } return t + T(x - 8, y + 22, ['COLD', 'WARM', 'HOT'][lv], { c: INK }); }).join(''))],
  ['Changing', 'A change spreads particle by particle. Mid-change a particle is printed twice, out of register: the old colour slides into the new one and is gone.', cell([0, 1, 2, 3, 4, 5, 6].map((i) => mis(X(2.5 + i * 2.2), X(9), MINUS, PLUS, [6, 5, 4, 3, 1.5, 0.5, 0][i])).join('') + T(X(2), X(12), 'MINUS → PLUS, 0.35 S', { c: INK }))],
  ['The cloud\'s reach', 'The swarm has a reach too, dashed like every other. Inside it you belong; a particle outside is a stray.', cell(swarm(X(8), X(9), 22, PLUS) + reach(X(8), X(9), X(5)) + dot(X(15.5), X(4), PLUS) + T(X(14), X(2.6), 'STRAY'))],
  ['Fading', 'A stray that stops is worn away like print: disc, ring, hairline, gone. Never a soft fade. Back in reach, it fills in again.', cell([[3.6, 'f'], [3.6, 2.2], [3.6, 1.2], [3.6, 0.5], [0, 0]].map(([r, w], i) => w === 'f' ? `<circle cx="${X(3 + i * 3)}" cy="${X(9)}" r="${r}" fill="${PLUS}"/>` : r ? `<circle cx="${X(3 + i * 3)}" cy="${X(9)}" r="${r - w / 2}" fill="none" stroke="${PLUS}" stroke-width="${w}"/>` : T(X(3 + i * 3) - 4, X(9) + 3, '—')).join(''))],
  ['Rogue', 'Flipped by the third: the other state, its own way, the third\'s dashed ring. Take on its state and touch it to bring it back.', cell(swarm(X(6), X(9), 14, PLUS) + reach(X(6), X(9), X(4)) + dot(X(14), X(7), MINUS, { rogue: true }) + dot(X(15), X(11), MINUS, { rogue: true }))],
  ['Seen', 'Particles in an observer\'s rays carry a small violet registration cross: they are being measured. Too many crosses for too long, and you are chosen.', cell(cWalls() + fan(X(9), hTop + 2, toY(hBot), 9, 0.9, 2.24) + eye(X(9), hTop - 2) + [[7.5, 10.4], [9, 11], [10.3, 10.2], [8.6, 9.6]].map(([x, y]) => dot(X(x), X(y), PLUS) + seenX(X(x), X(y))).join('') + dot(X(3), X(10.6), PLUS) + dot(X(15), X(10.4), PLUS))],
  ['Radioactive Ion', 'An Ion charged by the third: yellow core, its own small rings.', cell(clipCell(rings(X(9), X(9), { r0: 11, step: 6, ws: [2.2, 1.4, 0.8] }) + ion(X(9), X(9), { hot: true }) + dot(X(4), X(8), PLUS) + dot(X(5.4), X(10), PLUS) + dot(X(13.4), X(10.4), MINUS, { rogue: true })))],
  ['Things, not you', 'Things are bigger and rimless. A stone is plain grey. Cargo carries its charge inside, as a coloured dot (shells are only for you). A core is an ink ring with a dot; it opens a state while it travels with you.', cell(`<circle cx="${X(4)}" cy="${X(6)}" r="10" fill="${DENSE_C}"/>` + T(X(2), X(9.2), 'STONE', { c: INK }) + `<circle cx="${X(9)}" cy="${X(6)}" r="11" fill="${DENSE_C}"/><circle cx="${X(9)}" cy="${X(6)}" r="3.6" fill="${PLUS}"/>` + T(X(7.2), X(9.2), 'CARGO +', { c: INK }) + `<circle cx="${X(14)}" cy="${X(6)}" r="7" fill="none" stroke="${INK}" stroke-width="2"/><circle cx="${X(14)}" cy="${X(6)}" r="2.4" fill="${INK}"/>` + T(X(12.6), X(9.2), 'CORE', { c: INK }))],
  ['Glow and gradients', 'Soft glows, gradients, blur: not allowed. The swarm is flat print, like everything else.', cell(`<defs><radialGradient id="gl0"><stop offset="0" stop-color="${PLUS}" stop-opacity="0.9"/><stop offset="1" stop-color="${PLUS}" stop-opacity="0"/></radialGradient></defs>` + [[7, 8], [9, 9.5], [10.6, 8.2], [8.4, 11], [11, 11]].map(([x, y]) => `<circle cx="${X(x)}" cy="${X(y)}" r="12" fill="url(#gl0)"/>`).join(''), false)],
]]);
// molecules: nuclei bound by opposite shells; a third nucleus can be either and tips the whole
const nuc = (x, y) => `<circle cx="${x}" cy="${y}" r="7" fill="${DENSE_C}" stroke="${INK}" stroke-width="1.6"/>`;
const SR = 11.5;
const pair = (x1, x2, y, cl, cr) => { const m = (x1 + x2) / 2, R = SR;
  return `<path d="M${m - 1.5},${y - R} L${x1},${y - R} A${R},${R} 0 0 0 ${x1},${y + R} L${m - 1.5},${y + R}" fill="none" stroke="${cl}" stroke-width="2"/><path d="M${m + 1.5},${y - R} L${x2},${y - R} A${R},${R} 0 0 1 ${x2},${y + R} L${m + 1.5},${y + R}" fill="none" stroke="${cr}" stroke-width="2"/>` + nuc(x1, y) + nuc(x2, y); };
const trio = (cx, cy, d, cols, rot = -Math.PI / 2) => { const P = [0, 1, 2].map((i) => [cx + d * Math.cos(rot + i * 2 * Math.PI / 3), cy + d * Math.sin(rot + i * 2 * Math.PI / 3)]), R = SR;
  const nrm = (i) => { const a = P[i], b = P[(i + 1) % 3], ex = b[0] - a[0], ey = b[1] - a[1], L = Math.hypot(ex, ey); return [ey / L, -ex / L]; };
  let t = ''; for (let i = 0; i < 3; i++) { const np = nrm((i + 2) % 3), nn = nrm(i), a = P[i], prev = P[(i + 2) % 3], next = P[(i + 1) % 3];
    const m0 = [(prev[0] + a[0]) / 2 + R * np[0], (prev[1] + a[1]) / 2 + R * np[1]], m1 = [(a[0] + next[0]) / 2 + R * nn[0], (a[1] + next[1]) / 2 + R * nn[1]];
    const s0 = [a[0] + R * np[0], a[1] + R * np[1]], s1 = [a[0] + R * nn[0], a[1] + R * nn[1]], sh = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
    const A = sh(m0, s0, 0.12), B = sh(m1, s1, 0.12), sweep = 1;
    t += `<path d="M${A.map((v) => v.toFixed(1))} L${s0.map((v) => v.toFixed(1))} A${R},${R} 0 0 ${sweep} ${s1.map((v) => v.toFixed(1))} L${B.map((v) => v.toFixed(1))}" fill="none" stroke="${cols[i]}" stroke-width="2"/>`; }
  return t + P.map(([x, y]) => nuc(x, y)).join(''); };
rows.push(['Molecules', [
  ['Opposites bind', 'Two heavy particles with opposite shells share one: a molecule. Plus and Minus have to meet to make anything heavy. The pair is neutral: fields cannot steer it, but it keeps going.', cell(ion(X(3), X(5)) + ion(X(7), X(5), { col: MINUS }) + T(X(9.5), X(5) + 3, '+  →', { c: INK }) + pair(X(8), X(10), X(12), PLUS, MINUS) + T(X(6), X(15.6), 'NEUTRAL PAIR', { c: INK }))],
  ['Like never binds', 'Two shells of one colour push apart: no molecule. Not allowed.', cell(ion(X(6), X(9)) + ion(X(12), X(9)) + `<path d="M${X(7.6)},${X(9)} L${X(10.4)},${X(9)}" stroke="${HELP}" stroke-width="1" stroke-dasharray="2 2"/>` + T(X(7.2), X(12), '← →', { c: INK }), false)],
  ['The third tips it: +', 'A third nucleus may carry either charge. Whatever it is, the molecule is: the least committed member decides which way the whole leans.', cell(trio(X(9), X(9.6), 15.5, [PLUS, MINUS, PLUS]) + T(X(5), X(15.4), 'NET +', { c: PLUS }))],
  ['The third tips it: −', 'The same bloc with its third the other way: now fields pull it the opposite way.', cell(trio(X(9), X(9.6), 15.5, [MINUS, MINUS, PLUS]) + T(X(5), X(15.4), 'NET −', { c: MINUS }))],
  ['Too big to pass', 'A molecule does not fit a sieve, a gap or a pocket. Light particles slip through; the bloc stays behind.', cell(cWalls() + Array.from({ length: 5 }, (_, k) => `<rect x="${X(11)}" y="${hTop + 4 + k * 9.6}" width="4" height="5" fill="${INK}"/>`).join('') + pair(X(7.4), X(9.3), HC.cy, PLUS, MINUS) + dot(X(13.5), X(9.2), PLUS) + dot(X(15), X(10.6), MINUS))],
  ['Radiation breaks bonds', 'The third\'s rings break a molecule apart: the nuclei scatter as Dense, the shells are gone.', cell(clipCell(rings(X(18), X(18), { r0: X(4), step: X(1.6), ws: [2.6, 1.8, 1.2, 0.8] }) + nuc(X(5), X(6)) + nuc(X(8.4), X(8)) + `<path d="M${X(5.6)},${X(6.8)} L${X(7.8)},${X(7.4)}" stroke="${HELP}" stroke-width="1" stroke-dasharray="2 2"/>` + T(X(3), X(11), 'BOND BROKEN', { c: INK })))],
]]);
// floors and records
const via = (x, y, fl) => `<circle cx="${x}" cy="${y}" r="${15 + GAP}" fill="${PAPER}"/><circle cx="${x}" cy="${y}" r="15" fill="${INK}"/><circle cx="${x}" cy="${y}" r="11.5" fill="${PAPER}"/><circle cx="${x}" cy="${y}" r="8" fill="${INK}"/>` + (fl ? T(x + 20, y - 10, fl, { c: INK }) : '');
const mword = (toks, x, y, size = 13, col = INK) => toks.map((tk, i) => `<g transform="translate(${x + i * size * 0.9} ${y})">${S2.cellSvg(tk, size, 'dense', col, 1, 'mincho')}</g>`).join('');
const tally = (x, y, p, m) => mword(['ka', 'zu'], x, y - 11) + T(x + 26, y, `${p} +  ·  ${m} −`, { c: INK, s: 8 });
const lowerFloor = () => `<g opacity="0.16"><rect x="-12" y="${X(13)}" width="${S + 24}" height="12" fill="${INK}"/><rect x="-12" y="${X(17)}" width="${S + 24}" height="12" fill="${INK}"/><rect x="${X(12)}" y="-12" width="12" height="${X(13) + 12}" fill="${INK}"/><rect x="${X(16)}" y="-12" width="12" height="${X(14)}" fill="${INK}"/></g>`;
rows.push(['Floors and records', [
  ['Via', 'A via goes to another floor: a pipe with a plated ring (ink, paper, ink) and no teeth. Teeth take you out; a plated ring takes you somewhere. The floor is named beside it.', cell(cWalls() + scan([X(4), HC.cy], [1, 0], 4 * g) + via(X(9), HC.cy, '↓ F2'))],
  ['The floor below', 'Lower floors show faintly through the paper, like the inner layers of a board. You see where a via leads before you take it.', cell(lowerFloor() + cWalls() + via(X(13), HC.cy) + T(X(1), X(15.4), 'F2', { c: '#9A9184' }) + T(X(1), X(2.6), 'F1', { c: INK }))],
  ['Counted at the gate', 'Every membrane is a read-out. Beside it, a small tally in the record face: how many of each charge passed. Each gate you take adds to your record.', cell(hWalls() + memb([[-12, yTB], [X(9), yTB], [X(9), yBB + g], [-12, yBB + g]], [g, 2 * g, g], MC('RSS', 'SRR'), PLUS) + tally(X(10.5), X(5.4), 12, 4) + dot(X(13), X(10), MINUS) + dot(X(14.6), X(10.8), MINUS))],
  ['Counting sieve', 'A row of charged pipes across the channel: like charges are pushed back, light particles slip between, and every one is counted.', cell(cWalls() + [0, 1, 2].map((k) => pipe(X(9), hTop + 9 + k * 15, 5, {})).join('') + [0, 1, 2].map((k) => `<circle cx="${X(9)}" cy="${hTop + 9 + k * 15}" r="7" fill="none" stroke="${MINUS}" stroke-width="2"/>`).join('') + tally(X(1), X(5.4), 7, 0) + dot(X(12), X(9.6), PLUS) + dot(X(13.5), X(10.6), PLUS) + dot(X(6), X(10.2), MINUS) + dot(X(5), X(9.2), MINUS))],
  ['Off the record', 'Dense has no charge to count: it crosses gates without adding to your record. So do tunnelling and escapes. Staying off the record is a way to play.', cell(hWalls() + memb([[-12, yTB], [X(9), yTB], [X(9), yBB + g], [-12, yBB + g]], [g, 2 * g, g], MC('RSS', 'SRR'), MINUS) + tally(X(10.5), X(5.4), 0, 0) + dense(X(12.5), X(10)) + dense(X(15), X(10.6)))],
  ['Chosen as …', 'The end is a portrait, not a game over: you are filed as what you are when the frame closes, with your distance and your record.', cell((() => { const x0 = X(4), y0 = X(3), w = X(10), cm = (x, y, sx, sy) => `<path d="M${x + sx * 4},${y} L${x + sx * 20},${y} M${x},${y + sy * 4} L${x},${y + sy * 20}" stroke="${INK}" stroke-width="3"/>`;
    let t = `<rect x="${x0}" y="${y0}" width="${w}" height="${w}" fill="none" stroke="${INK}" stroke-width="6"/>` + cm(x0 - 8, y0 - 8, -1, -1) + cm(x0 + w + 8, y0 - 8, 1, -1) + cm(x0 - 8, y0 + w + 8, -1, 1) + cm(x0 + w + 8, y0 + w + 8, 1, 1);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i * 4 + j) % 5 !== 3) t += dot(X(5.5 + i * 2.3), X(4.5 + j * 2.3), MINUS);
    return t + T(x0 + 16, y0 + w + 24, 'CHOSEN AS MINUS', { c: INK }) + T(x0 + 16, y0 + w + 36, '1 284 · REC 212', { c: INK }); })())],
  ['Unresolved', 'Caught mixed, half rogue or radioactive, the frame cannot settle on one state. The hidden ending: the third\'s.', cell((() => { const x0 = X(4), y0 = X(3), w = X(10);
    let t = `<rect x="${x0}" y="${y0}" width="${w}" height="${w}" fill="none" stroke="${INK}" stroke-width="6" stroke-dasharray="14 8"/>`;
    const pts = [[5.6, 4.6], [8, 5.2], [10.4, 4.4], [12.6, 5.6], [6, 7.4], [8.8, 8], [11.4, 7.2], [6.6, 10.4], [9.4, 10.6], [12, 9.8], [7.4, 12.6], [10.6, 12.4]];
    pts.forEach(([x, y], i) => { t += dot(X(x), X(y), i % 3 === 0 ? MINUS : PLUS, { rogue: i % 4 === 1 }); });
    return t + T(x0 - 6, y0 + w + 22, 'CHOSEN AS —', { c: INK }); })())],
]]);
// E · chambers and helpers
rows.push(['Chambers', [
  ['Chamber', 'A room is walls closed on all sides, up to 12g across. Every corner follows the face/back rule; an entry is a channel of 3g to 8g.', cell((() => { const R = [[X(5), X(10.5)], [X(5), X(14)], [X(15), X(14)], [X(15), X(4)], [X(5), X(4)], [X(5), X(7.5)]], cs = [1, 2, 3, 4].map(() => ({ R: 2 * g, l: 'FR', r: 'FR' }));
    return draw([wallCh([[X(-1), X(9)], [X(5) + 2, X(9)]], { w: 3 * g }), wallCh(R, { w: 0, l: 0, r: 'heavy', corners: cs })]) + `<rect x="${X(4)}" y="${X(7.5)}" width="${X(2)}" height="${X(3)}" fill="${PAPER}"/>`; })())],
  ['Checkpoint', 'A round chamber, Ø 12g, closed to rays and ribbons: a blind spot. The grid stops inside; the third has written on the wall.', cell((() => { let t = `<rect x="-12" y="${X(7.5) - 12}" width="${X(5)}" height="12" fill="${INK}"/><rect x="-12" y="${X(10.5)}" width="${X(5)}" height="12" fill="${INK}"/><circle cx="${X(10)}" cy="${X(9)}" r="${X(6) + 24}" fill="${INK}"/><circle cx="${X(10)}" cy="${X(9)}" r="${X(6)}" fill="${PAPER}"/><rect x="0" y="${X(7.5)}" width="${X(5)}" height="${X(3)}" fill="${PAPER}"/>`;
    ['ka', 're', 'su'].forEach((tk, i) => { t += `<g transform="translate(${X(14.3) + 2} ${X(3.6) + i * 18})">${S2.cellSvg(tk, 16, 'dense', '#8A8070', 1, 'sweep')}</g>`; });
    return t; })())],
  ['Hall', 'An 8g stretch: the widest a channel gets. Room for both flows; the camera pulls back here.', cell(draw([wallCh([[X(-1), X(9)], [X(19), X(9)]], { w: 8 * g, flows: [{ side: -1, col: PLUS, w: g }, { side: 1, col: MINUS, w: g / 2 }] })]) + scan([X(12), X(9)], [1, 0], 8 * g, { count: '12' }))],
  ['Ringed chamber', 'A flow can ring a chamber on its back. A ring has no bends, so it keeps one width; it opens where the entry breaks it.', cell((() => { const c = X(10), r = X(5), wr = 12, r0 = r + wr + GAP, r1 = r0 + g;
    const arc = (rr) => `M${c - rr * Math.cos(0.35)},${X(9) - rr * Math.sin(0.35)} A${rr},${rr} 0 1 1 ${c - rr * Math.cos(0.35)},${X(9) + rr * Math.sin(0.35)}`;
    return `<rect x="-12" y="${X(7.5) - 12}" width="${X(6)}" height="12" fill="${INK}"/><rect x="-12" y="${X(10.5)}" width="${X(6)}" height="12" fill="${INK}"/><path d="${arc((r0 + r1) / 2)}" fill="none" stroke="${MINUS}" stroke-width="${g}"/><circle cx="${c}" cy="${X(9)}" r="${r + wr}" fill="${INK}"/><circle cx="${c}" cy="${X(9)}" r="${r}" fill="${PAPER}"/><rect x="0" y="${X(7.5)}" width="${X(6)}" height="${X(3)}" fill="${PAPER}"/>`; })())],
  ['Pillared hall', 'Inside a chamber, pipes stand on the grid: plain, drains, sources or vias.', cell((() => { const R = [[X(2), X(15)], [X(16), X(15)], [X(16), X(3)], [X(2), X(3)], [X(2), X(15)]];
    return draw([wallCh([[X(-1), X(15)], [X(19), X(15)]], { w: 0, l: 0, r: 'std' }), wallCh([[X(19), X(3)], [X(-1), X(3)]], { w: 0, l: 0, r: 'std' })]) + pipe(X(6), X(7), X(1)) + pipe(X(12), X(7), X(1.6), { col: MINUS, lean: 1 }) + pipe(X(6), X(11.5), X(1.6), { col: PLUS, lean: -1 }) + via(X(12), X(11.5)); })())],
  ['Too big', 'Over 12g a room stops reading as a room: split it with pipes or a wall.', cell((() => { const R = [[X(1), X(10)], [X(1), X(17)], [X(17), X(17)], [X(17), X(1)], [X(1), X(1)], [X(1), X(7)]], cs = [1, 2, 3, 4].map(() => ({ R: 2 * g, l: 'FR', r: 'FR' })); return draw([wallCh(R, { w: 0, l: 0, r: 'std', corners: cs })]) + T(X(7), X(9.4), '16G', { c: INK }); })(), false)],
  ['Helper lines', 'The construction behind every piece: centreline, arc centres, widths. Always in the editor; never in play.', cell(draw([wallCh([[X(-1), X(14)], [X(8), X(14)], [X(8), X(5)], [X(19), X(5)]], { w: 4 * g, corners: [{ R: 4 * g, l: 'FR', r: 'FR' }, { R: 4 * g, l: 'FS', r: 'FS' }], help: true })]) + cross_(X(4), X(10)) + T(X(4) + 6, X(10) + 12, 'R 4G') + cross_(X(12), X(9)) + T(X(12) + 6, X(9) + 12, 'R 4G') + `<line x1="${X(14)}" y1="${X(3)}" x2="${X(14)}" y2="${X(7)}" stroke="${HELP}" stroke-width="0.8"/>` + T(X(14) + 4, X(2.6), 'W 4G'))],
]]);

const html = rows.map(([title, cells]) => `<div style="display: flex; gap: 24px; border-top: 1px solid rgba(22,19,15,0.2); padding-top: 18px">
<div style="width: 140px; flex-shrink: 0">${cap(title)}</div>
<div style="display: flex; gap: 20px; flex-wrap: wrap">${cells.map(([t, d, svg, ok]) => `<div style="display: flex; flex-direction: column; gap: 8px; width: ${S}px">${svg}<div style="display: flex; flex-direction: column; gap: 4px">${cap(t)}${small(d)}</div></div>`).join('')}</div></div>`).join('\n');
const inner = `<div style="display: flex; flex-direction: column; gap: 14px">${kicker('Quanta · visual grammar · specimen')}${h1('Walls, flows and the grid')}${lede('Every piece sits on the grid, unit g. Walls are black, flows are blue or orange, and every flow runs in a conduit: a gap and a thin wall on each side, open only where it acts on you. Corners turn at 45° or 90°; at every bend each wall has a round face and a slanted back, or the reverse; the black gathers between them. Grid lines here are the real snap grid; the grey dashed lines are helper lines.', 1100)}</div>
${html}`;

// ---------- a composed piece of world: one phone screen, 390 × 844, g = 12 ----------
const PW = 390, PH = 844, Gx = (n) => n * g;
const pgrid = () => { let t = `<rect width="${PW}" height="${PH}" fill="${PAPER}"/>`; for (let x = 0; x <= PW; x += g) t += `<line x1="${x}" y1="0" x2="${x}" y2="${PH}" stroke="${INK}" stroke-width="${x % (4 * g) === 0 ? 0.6 : 0.3}" opacity="${x % (4 * g) === 0 ? 0.16 : 0.08}"/>`; for (let y = 0; y <= PH; y += g) t += `<line x1="0" y1="${y}" x2="${PW}" y2="${y}" stroke="${INK}" stroke-width="${y % (4 * g) === 0 ? 0.6 : 0.3}" opacity="${y % (4 * g) === 0 ? 0.16 : 0.08}"/>`; return t; };
const clipR = (x0, y0, x1, y1, inner) => { const id = 'pc' + (_pid++); return `<defs><clipPath id="${id}"><rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}"/></clipPath></defs><g clip-path="url(#${id})">${inner}</g>`; };
// current lines on a straight stretch: dir r/l/d/u, spacing sp, bow b, rippling weight
const curSeg = (x0, y0, x1, y1, dir, sp = g, b = 6, op = 0.5) => { let t = ''; const rp = ripple(1.1, 0.8);
  if (dir === 'r' || dir === 'l') { const k = dir === 'r' ? 1 : -1, m = (y0 + y1) / 2; for (let x = x0 - 2 * sp; x < x1 + 2 * sp; x += sp) t += `<path d="M${x},${y0} Q${x + 2 * b * k},${m} ${x},${y1}" fill="none" stroke="${INK}" stroke-width="${rp(x)}" opacity="${op}"/>`; }
  else { const k = dir === 'd' ? 1 : -1, m = (x0 + x1) / 2; for (let y = y0 - 2 * sp; y < y1 + 2 * sp; y += sp) t += `<path d="M${x0},${y} Q${m},${y + 2 * b * k} ${x1},${y}" fill="none" stroke="${INK}" stroke-width="${rp(y)}" opacity="${op}"/>`; }
  return clipR(x0, y0 + 1, x1, y1 - 1, t); };
const altBandV = (d, period, phase = 0) => { const id = 'av' + (_pid++); let t = `<path d="${d}" fill="${PAPER}" stroke="${PAPER}" stroke-width="${GAP * 2}" stroke-linejoin="round"/><defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs><g clip-path="url(#${id})"><rect x="-20" y="-20" width="${PW + 40}" height="${PH + 40}" fill="${PLUS}"/>`;
  for (let y = -period * 2 + phase; y < PH + period; y += 2 * period) t += `<rect x="-20" y="${y}" width="${PW + 40}" height="${period}" fill="${MINUS}"/>`;
  for (let y = -period * 2 + phase; y < PH + period; y += period) t += `<rect x="-20" y="${y - 0.7 - GAP}" width="${PW + 40}" height="${1.4 + 2 * GAP}" fill="${PAPER}"/><rect x="-20" y="${y - 0.7}" width="${PW + 40}" height="1.4" fill="${INK}"/>`;
  return t + '</g>'; };

// current lines along any straight stretch, and round a bend
const curLine = (P0, P1, w, sp0 = g, b = 6, op0 = 0.5) => { const sp = sp0 * 2.2, op = op0 * 0.5, dx = P1[0] - P0[0], dy = P1[1] - P0[1], L = Math.hypot(dx, dy), u = [dx / L, dy / L], n = [-u[1], u[0]], rp = ripple(0.8, 0.5, 9 * g), id = 'cq' + (_pid++);
  const q = [[P0[0] + n[0] * w / 2, P0[1] + n[1] * w / 2], [P1[0] + n[0] * w / 2, P1[1] + n[1] * w / 2], [P1[0] - n[0] * w / 2, P1[1] - n[1] * w / 2], [P0[0] - n[0] * w / 2, P0[1] - n[1] * w / 2]];
  let t = `<defs><clipPath id="${id}"><path d="M${q.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' L')} Z"/></clipPath></defs><g clip-path="url(#${id})">`;
  for (let s2 = -sp; s2 < L + sp; s2 += sp) { const c = [P0[0] + u[0] * s2, P0[1] + u[1] * s2]; t += `<path d="M${(c[0] + n[0] * w / 2).toFixed(1)},${(c[1] + n[1] * w / 2).toFixed(1)} Q${(c[0] + u[0] * 2 * b).toFixed(1)},${(c[1] + u[1] * 2 * b).toFixed(1)} ${(c[0] - n[0] * w / 2).toFixed(1)},${(c[1] - n[1] * w / 2).toFixed(1)}" fill="none" stroke="${INK}" stroke-width="${rp(s2)}" opacity="${op}"/>`; }
  return t + '</g>'; };
const curBend = (C, r0, r1, a0, a1, sp0 = g, b = 6, op0 = 0.5) => { const sp = sp0 * 2.2, op = op0 * 0.5, rm = (r0 + r1) / 2, sg = Math.sign(a1 - a0), dA = sp / rm, rp = ripple(0.8, 0.5, 9 * g), id = 'cb' + (_pid++), E = (r, a) => [C[0] + r * Math.cos(a), C[1] + r * Math.sin(a)];
  const poly = []; for (let k = 0; k <= 16; k++) poly.push(E(r1 + 2, a0 + (a1 - a0) * k / 16)); for (let k = 16; k >= 0; k--) poly.push(E(Math.max(0, r0 - 2), a0 + (a1 - a0) * k / 16));
  let t = `<defs><clipPath id="${id}"><path d="M${poly.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' L')} Z"/></clipPath></defs><g clip-path="url(#${id})">`;
  for (let a = a0 - sg * dA; sg * (a - a1) < dA; a += sg * dA) { const p0 = E(r0, a), p1 = E(r1, a), cp = E(rm, a + sg * 2 * b / rm); t += `<path d="M${p0.map((v) => v.toFixed(1))} Q${cp.map((v) => v.toFixed(1))} ${p1.map((v) => v.toFixed(1))}" fill="none" stroke="${INK}" stroke-width="${rp(a * rm)}" opacity="${op}"/>`; }
  return t + '</g>'; };

// flows as particles in a rigid lattice: rows along the band, pitch ½g, dots ¼g+
const LP = g / 2, LR = 2.1;
const sampleRow = (pts, sp, ph, cb) => { let acc = ph; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); while (acc <= L) { const k = acc / L; cb(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k); acc += sp; } acc -= L; } };
const latticeBand = (V, ws, cs, colFn, o = {}) => { const d = membD(V, ws, cs), id = 'lb' + (_pid++), maxW = Math.max(...ws); let dots = '';
  for (let r = LP / 2; r < maxW; r += LP) sampleRow(edgeAt(V, cs, -1, r, 'face'), LP, o.ph ?? 0, (x, y) => { const c = colFn(x, y); if (c) dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${LR}" fill="${c}"/>`; });
  return `<path d="${d}" fill="${PAPER}" stroke="${PAPER}" stroke-width="${GAP * 2}" stroke-linejoin="round"/><defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs><g clip-path="url(#${id})">${dots}</g>`; };
const latticeGrid = (d, x0, y0, x1, y1, ox, oy, colFn) => { const id = 'lg' + (_pid++); let dots = '';
  for (let x = ox + Math.ceil((x0 - ox) / LP) * LP; x <= x1; x += LP) for (let y = oy + Math.ceil((y0 - oy) / LP) * LP; y <= y1; y += LP) { const c = colFn(x, y); if (c) dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${LR}" fill="${c}"/>`; }
  return `<path d="${d}" fill="${PAPER}" stroke="${PAPER}" stroke-width="${GAP * 2}" stroke-linejoin="round"/><defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs><g clip-path="url(#${id})">${dots}</g>`; };

// conduits: a thin outer wall on the far side of a flow, a gap away; left open where the flow acts
const TW = 4;
const conduitWall = (V, ws, cs, hole) => { const a = edgeAt(V, cs, -1, ws.map((w) => w + GAP), 'flow'), b = edgeAt(V, cs, -1, ws.map((w) => w + GAP + TW), 'flow'), id = 'cw' + (_pid++);
  const d = 'M' + [...a, ...b.slice().reverse()].map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' L') + ' Z';
  const clip = hole ? `<defs><clipPath id="${id}"><path clip-rule="evenodd" d="M-20,-20 H${PW + 20} V${PH + 20} H-20 Z M${hole[0]},${hole[1]} H${hole[2]} V${hole[3]} H${hole[0]} Z"/></clipPath></defs>` : '';
  return clip + `<path d="${d}" fill="${INK}"${hole ? ` clip-path="url(#${id})"` : ''}/>`; };
// propaganda: halftone on the world grid, dots that vary in size to make a picture; it never moves
const halftone = (x0, y0, x1, y1, val, col, P = g / 2) => { let t = ''; for (let x = x0; x <= x1; x += P) for (let y = y0; y <= y1; y += P) { const v = Math.max(0, Math.min(1, val(x, y))); if (v > 0.06) t += `<circle cx="${x}" cy="${y}" r="${(v * P * 0.48).toFixed(2)}" fill="${col}"/>`; } return t; };
const compose = (opt = {}) => {
  CONDUIT_ON = false;
  let t = pgrid();
  // floor 2 showing through, lower left
  t += `<g opacity="0.13"><rect x="${Gx(2)}" y="${Gx(46)}" width="12" height="${Gx(26)}" fill="${INK}"/><rect x="${Gx(7)}" y="${Gx(46)}" width="12" height="${Gx(20)}" fill="${INK}"/><rect x="${Gx(7)}" y="${Gx(65)}" width="${Gx(12)}" height="12" fill="${INK}"/><rect x="${Gx(2)}" y="${Gx(70)}" width="${Gx(17)}" height="12" fill="${INK}"/></g>` + T(Gx(3.2), Gx(47.6), 'F2', { c: '#A39A8C' });
  // mass with the third's emitter and its ledger
  t += `<rect x="${Gx(0)}" y="${Gx(13)}" width="${Gx(7)}" height="${Gx(7)}" fill="${INK}"/>` + ledger(Gx(0.4), Gx(13.6), 4, 3, 18);
  // A: the main channel: in from the left, down the right, into the chamber
  const VA = [[-12, Gx(6)], [Gx(26), Gx(6)], [Gx(26), Gx(33)], [Gx(20) + 2, Gx(33)]];
  const A = wallCh(VA, { w: 4 * g, corners: [{ R: 4 * g, l: 'FS', r: 'FR' }, { R: 2 * g, l: 'FR', r: 'FS' }], l: 'heavy' });
  // C: the chamber, 12g, walls only, open where A comes in and where D leaves
  const VC0 = [[Gx(20), Gx(31)], [Gx(20), Gx(28)], [Gx(8), Gx(28)], [Gx(8), Gx(35)]], VC1 = [[Gx(8), Gx(38)], [Gx(8), Gx(40)], [Gx(10.5), Gx(40)]], VC2 = [[Gx(13.5), Gx(40)], [Gx(20), Gx(40)], [Gx(20), Gx(35)]];
  const cc = (n) => Array.from({ length: n }, () => ({ R: 2 * g, l: 'FR', r: 'FR' }));
  const C0 = wallCh(VC0, { w: 0, l: 0, r: 'std', corners: cc(2) }), C1 = wallCh(VC1, { w: 0, l: 0, r: 'std', corners: cc(1) }), C2 = wallCh(VC2, { w: 0, l: 0, r: 'std', corners: cc(1) });
  // D: out of the chamber, down, 45°, into the checkpoint
  const VD = [[Gx(12), Gx(40) - 2], [Gx(12), Gx(50)], [Gx(20), Gx(58)], [Gx(21), Gx(58)]];
  const D = wallCh(VD, { w: 3 * g, corners: [{ R: 4 * g, l: 'FS', r: 'FR' }, { R: 4 * g, l: 'FR', r: 'FS' }] });
  // E: the escape pocket behind a razor stretch of the chamber's left wall
  const E = wallCh([[Gx(8) + 2, Gx(36.5)], [Gx(3), Gx(36.5)]], { w: 3 * g });
  t += draw([A, C0, C1, C2, D, E]);
  t += `<path d="M${Gx(3)},${Gx(35)} A${Gx(1.5)},${Gx(1.5)} 0 0 0 ${Gx(3)},${Gx(38)} L${Gx(2)},${Gx(38) + 12} A${Gx(1.5) + 12},${Gx(1.5) + 12} 0 0 1 ${Gx(2)},${Gx(35) - 12} Z" fill="${INK}"/>`;
  t += `<rect x="${Gx(8)}" y="${Gx(35)}" width="12" height="${Gx(3)}" fill="${PAPER}"/><rect x="${Gx(8) + 5.4}" y="${Gx(35)}" width="1.2" height="${Gx(3)}" fill="${INK}"/>`;
  // currents on every floor
  const D2R = Math.PI / 180;
  t += scan([Gx(16.5), Gx(6)], [1, 0], 4 * g, { count: '03', dy: -2 }) + scan([Gx(26), Gx(27)], [0, 1], 4 * g) + scan([Gx(16), Gx(54)], [1, 1], 3 * g);
  // the door: a Minus flow off the top wall, a membrane across A, on along the bottom wall, down B's left wall into a drain
  const yT = Gx(3) - GAP, yB = Gx(9) + GAP, xL = Gx(23) - GAP;
  t += opt.lattice ? latticeBand([[-12, yT], [Gx(13), yT], [Gx(13), yB + g], [xL - g / 2, yB + g], [xL - g / 2, Gx(21.5)]], [g, 2 * g, g, g / 2], [{ R: 2 * g, l: 'RSS' }, { R: 2 * g, l: 'SRR' }, { R: 2 * g, l: 'SRR' }], () => MINUS, { ph: 2 }) : memb([[-12, yT], [Gx(13), yT], [Gx(13), yB + g], [xL - g / 2, yB + g], [xL - g / 2, Gx(21.5)]], [g, 2 * g, g, g / 2], [{ R: 2 * g, l: 'RSS' }, { R: 2 * g, l: 'SRR' }, { R: 2 * g, l: 'SRR' }], MINUS);
  t += conduitWall([[-12, yT], [Gx(13), yT], [Gx(13), yB + g], [xL - g / 2, yB + g], [xL - g / 2, Gx(21.5)]], [g, 2 * g, g, g / 2], [{ R: 2 * g, l: 'RSS' }, { R: 2 * g, l: 'SRR' }, { R: 2 * g, l: 'SRR' }], [Gx(12.6), Gx(4) - 1, Gx(16), Gx(8) + 1]);
  t += `<path d="M${xL - g / 2 - 3},${Gx(21.5) - 6} L${xL + 3},${Gx(21.5) + 6} L${xL - g / 2 - 3},${Gx(21.5) + 6} Z" fill="${PAPER}"/>`;
  { const x0 = Gx(23), x1 = Gx(24), ya = Gx(18.5), yb = Gx(22.5); t += `<rect x="${x0 - GAP}" y="${ya}" width="${x1 - x0 + GAP}" height="${yb - ya}" fill="${MINUS}"/>`; for (let y = ya; y < yb; y += 8) t += `<path d="M${x1},${y} L${x1},${y + 4} L${x0},${y + 4 + 12} L${x0},${y + 12} Z" fill="${INK}"/>`; }
  if (!opt.lattice) t += tickAcross(Gx(5), yT - g, Gx(5), yT) + tickAcross(xL - g / 2, Gx(15), xL, Gx(15));
  t += mword(['ka', 'zu'], Gx(14.4), Gx(0.6), 12) + T(Gx(16.6), Gx(1.5), '9 +  ·  0 −', { c: INK, s: 7.5 });
  t += `<circle cx="${Gx(25)}" cy="${Gx(24.4)}" r="10" fill="${DENSE_C}"/>`;
  // the alternating flow down B's right wall, through a valve, then off across open ground
  const xR = Gx(28) + 24 + GAP, dv = xR - (Gx(28) - GAP - g / 2), yv = Gx(14);
  const VR = [[xR, -12], [xR, yv - g - dv], [xR - dv, yv - g], [xR - dv, yv + g], [xR, yv + g + dv], [xR, Gx(24)], [xR + Gx(4), Gx(28)], [xR + Gx(4), PH + 12]];
  const csR = [{ R: g, l: 'RSS' }, { R: g, l: 'SRR' }, { R: g, l: 'SRR' }, { R: g, l: 'RSS' }, { R: 3 * g, l: 'SRR' }, { R: 3 * g, l: 'RSS' }];
  t += altBandV(cuspD([xR, yv], [0, 1], [-1, 0], -yv - 12, Gx(24) - yv, { dd: dv }), Gx(30), Gx(21)) + altBandV(membD([[xR, Gx(22)], [xR, Gx(24)], [xR + Gx(4), Gx(28)], [xR + Gx(4), PH + 12]], [g, g, g], csR.slice(4)), Gx(30), Gx(21));
  t += `<rect x="${xR + g + GAP}" y="-12" width="${TW}" height="${Gx(22) + 12}" fill="${INK}"/>`;
  { const VT = [[xR, Gx(22) - 1], [xR, Gx(24)], [xR + Gx(4), Gx(28)], [xR + Gx(4), PH + 12]], cT = csR.slice(4), id = 'iw' + (_pid++);
    t += conduitWall(VT, [g, g, g], cT);
    const a = edgeAt(VT, cT, -1, -GAP, 'face'), b = edgeAt(VT, cT, -1, -GAP - TW, 'face');
    t += `<defs><clipPath id="${id}"><rect x="${xR + 12 + 4}" y="${Gx(24)}" width="${PW}" height="${PH}"/></clipPath></defs><path clip-path="url(#${id})" fill="${INK}" d="M${[...a, ...b.slice().reverse()].map((q) => q.map((v) => v.toFixed(1)).join(',')).join(' L')} Z"/>`; }
  t += `<path d="M${Gx(28)},${yv - Gx(3)} A${Gx(3)},${Gx(3)} 0 0 0 ${Gx(28)},${yv + Gx(3)}" fill="none" stroke="${INK}" stroke-width="1.3" stroke-dasharray="3 3"/>`;
  // pipes in the chamber: a drain, a plain one, a via down
  t += pipe(Gx(16.5), Gx(31.5), Gx(1.4), { col: MINUS, lean: 1 }) + pipe(Gx(11.5), Gx(33), Gx(1)) + via(Gx(16.5), Gx(36.8), '↓ F2');
  // the hidden via at the end of the escape
  t += via(Gx(4.4), Gx(36.5));
  // the checkpoint: a round chamber, Ø 12g, blind, plain paper, the third's hand on the wall
  t += `<circle cx="${Gx(26.5)}" cy="${Gx(58)}" r="${Gx(6) + 24}" fill="${INK}"/><circle cx="${Gx(26.5)}" cy="${Gx(58)}" r="${Gx(6)}" fill="${PAPER}"/><rect x="${Gx(19)}" y="${Gx(56.5)}" width="${Gx(2.5)}" height="${Gx(3)}" fill="${PAPER}"/>`;
  ['ka', 're', 'su', 'ma'].forEach((tk, i) => { t += `<g transform="translate(${Gx(23.4) + i * 15} ${Gx(53)})">${S2.cellSvg(tk, 15, 'dense', '#8A8070', 1, 'sweep')}</g>`; });
  {
    const plusV = (x, y) => { const cx = Gx(6), cy = Gx(57), ax = Math.abs(x - cx), ay = Math.abs(y - cy), arm = Gx(1.4), len = Gx(5.2); const inArm = (ax < arm && ay < len) || (ay < arm && ax < len); const e = Math.min(len - Math.max(ax, ay), Math.min(arm * 2 - Math.min(ax, ay), arm)); return inArm ? 0.35 + 0.65 * Math.min(1, (len - Math.max(ax, ay)) / Gx(2.5)) : 0.12 * Math.max(0, 1 - Math.hypot(x - cx, y - cy) / Gx(8)); };
    t += halftone(Gx(0.5), Gx(50.5), Gx(11.5), Gx(63.5), plusV, PLUS);
    ['ka', 're', 'su', 'ma'].forEach((tk, i) => { t += `<g transform="translate(${Gx(1) + i * 17} ${Gx(64.4)})">${S2.cellSvg(tk, 17, 'dense', PLUS, 1, 'sweep')}</g>`; });
    const minV = (x, y) => { const cx = Gx(26.5), cy = Gx(44), r = Math.hypot(x - cx, y - cy); const bar = Math.abs(y - cy) < Gx(0.9) && Math.abs(x - cx) < Gx(3.6); return bar ? 0 : Math.max(0, 1 - r / Gx(5.2)) ** 0.7; };
    t += halftone(Gx(21), Gx(38.5), Gx(32), Gx(49.5), minV, MINUS);
    t += mword(['ri', 'bo', 'ne'], Gx(22.4), Gx(36.6), 16, MINUS);
  }
  // the observer in A's top wall, sweeping
  t += sweepArc(Gx(20), Gx(4) + 2, Gx(1.6), 0.55, 2.6) + oneRay(Gx(20), Gx(4) + 2, 2.15, Gx(8)) + eye(Gx(20), Gx(4) - 2);
  // the third's graffiti on open ground
  ['ri', 'bo', 'ne'].forEach((tk, i) => { t += `<g transform="translate(${Gx(1.4)} ${Gx(23) + i * 17})">${S2.cellSvg(tk, 16, 'dense', '#B3A98F', 1, 'sweep')}</g>`; });
  // radiation: rings from the emitter, over everything
  t += clipR(0, 0, PW, PH, rings(Gx(3.5), Gx(16.5), { r0: Gx(1.6), step: Gx(2.4), ws: [2.2, 1.4, 0.8] })) + emitter(Gx(3.5), Gx(16.5));
  // the swarm: Plus, the last few still changing from Minus, its reach dashed
  { let k = 7; const cx = Gx(7), cy = Gx(6); for (let i = 0; i < 18; i++) { const a = i * 2.4, r = 9 * Math.sqrt(i + 0.5) * 0.85, x = cx + r * Math.cos(a), y = cy + r * Math.sin(a) * 0.62; t += i % 6 === 2 ? mis(x, y, MINUS, PLUS, 3) : dot(x, y, PLUS); } t += reach(cx, cy, Gx(3.4)); }
  // a stray rogue in the chamber
  t += dot(Gx(13.5), Gx(37.6), MINUS, { rogue: true });
  // floor label, coordinates: the few technical marks
  t += T(Gx(26.6), Gx(69.4), 'F1 · 26/58', { c: HELP });
  return `<svg width="${PW}" height="${PH}" viewBox="0 0 ${PW} ${PH}" style="display: block" aria-hidden="true">${t}</svg>`;
};
const cb2 = board('ComposedLattice.dc.html', 'The same screen: flows as particle lattices in conduits, propaganda on open ground', PW, PH, `<div style="margin: -56px">${compose({ lattice: true })}</div>`);
const cb = board('Composed.dc.html', 'A piece of world, one phone screen', PW, PH, `<div style="margin: -56px">${compose()}</div>`);
const keyInner = `<div style="display: flex; flex-direction: column; gap: 14px">${kicker('Quanta · visual grammar · composed')}${h1('One screen of world')}${lede('Everything on this screen uses only the specimen. Phone size, g = 12 px, no dashboard.', 520)}</div>
<div style="display: flex; flex-direction: column; gap: 10px">${[
  ['The swarm', 'top left: Plus, the last few particles still changing from Minus, its reach dashed.'],
  ['The door', 'a Minus flow leaves the top wall, crosses the channel as a membrane, runs on and ends in a drain on the left wall below. Its tally counts every crossing. The grey stone could plug the drain.'],
  ['The observer', 'in the top wall, sweeping: the swarm is about to enter its rays.'],
  ['The valve', 'on the right: an alternating flow dips to the wall, its reach dashed. Below, it leaves across open ground.'],
  ['The third', 'its emitter in the mass on the left, rings over everything; its writing on open ground; a rogue in the chamber.'],
  ['The chamber', '12g, a drain pipe, a plain pipe and a via down to F2. F2 shows through the paper, lower left.'],
  ['The escape', 'the chamber\'s left wall turns razor for 3g: behind it a pocket with an unmarked via.'],
  ['The checkpoint', 'bottom right: blind, plain paper, the third\'s hand on its wall.'],
].map(([a, b]) => `<div>${cap(a)}${small(b)}</div>`).join('')}</div>`;
const kb = board('ComposedKey.dc.html', 'What is on the screen', 640, 844, keyInner);
if (process.argv[2] === '--html') {   // standalone pages for docs/specimen
  const out = process.argv[3] || '.';
  fs.writeFileSync(`${out}/specimen.html`, L2.standalone('Quanta · visual grammar · specimen', 2900, 7800, inner));
  fs.writeFileSync(`${out}/composed.html`, L2.standalone('Quanta · one screen of world', PW + 112, PH + 112, `<div style="display: flex; gap: 40px; align-items: flex-start"><div style="flex-shrink: 0">${compose()}</div><div style="width: 520px">${keyInner}</div></div>`));
  console.log('wrote specimen.html, composed.html to', out); process.exit(0);
}
if (process.argv[2]) { for (const x of [cb, kb]) fs.writeFileSync(`${process.argv[2]}/${x.file}`, x.html); }
const b = board('Specimen.dc.html', 'Specimen: walls, flows and the grid', 2900, 7800, inner);
if (process.argv[2]) { fs.writeFileSync(`${process.argv[2]}/${b.file}`, b.html); console.log(b.file, b.html.length); }
else { const svgs = rows.flatMap(([, cells]) => cells.map((c) => c[2])); fs.writeFileSync('/tmp/spec.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="${6 * 226}" height="${5 * 226}">${svgs.map((s2, i) => { const r = rows.findIndex((_, ri) => rows.slice(0, ri + 1).reduce((n, x) => n + x[1].length, 0) > i); const before = rows.slice(0, r).reduce((n, x) => n + x[1].length, 0); return `<g transform="translate(${(i - before) * 226} ${r * 226})">${s2.replace(/<svg[^>]*>/, '').replace(/<\/svg>$/, '')}</g>`; }).join('')}</svg>`); console.log('ok'); }
