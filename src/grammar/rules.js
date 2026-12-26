/* Quanta — the visual grammar's rules, checked on a level. Each finding: { level: 'error' | 'warn', rule, msg, at: [x, y], ref }.
 * The forbidden cells of the specimen (docs/specimen) are the test cases: tests/test_grammar.js. */
(function (root) {
  'use strict';
  const G = root.QuantaGrammar || (typeof require !== 'undefined' ? require('./geometry.js') : null);
  if (!G.script && typeof require !== 'undefined') require('./script.js');
  const C = G.C, v = G.v;
  const deg = (r) => Math.round(r * 180 / Math.PI);
  const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
  const onHalfGrid = (x) => near(x * 2, Math.round(x * 2), 1e-6);

  // do two shapes share ground?
  function overlap(P, Q) {
    if (P.some((p) => G.inside(p, Q)) || Q.some((q) => G.inside(q, P))) return true;
    const side = (a, b, p) => Math.sign(v.cross(v.sub(b, a), v.sub(p, a)));
    return P.some((a, i) => { const b = P[(i + 1) % P.length]; return Q.some((c, j) => { const d = Q[(j + 1) % Q.length]; return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0; }); });
  }

  function checkPolyline(o, kind, out) {
    const V = o.pts, name = { wall: 'Wall', flow: 'Flow', current: 'Current' }[kind];
    if (kind === 'wall') for (const p of V) if (!onHalfGrid(p[0]) || !onHalfGrid(p[1])) { out.push({ level: 'warn', rule: 'grid', msg: `${name} point off the grid`, at: p, ref: o.id }); break; }
    for (let i = 1; i < V.length; i++) {
      const d = v.sub(V[i], V[i - 1]), a = Math.atan2(d[1], d[0]) * 4 / Math.PI;
      if (v.len(d) < 1e-6) out.push({ level: 'error', rule: 'zero', msg: `${name} has a zero-length segment`, at: V[i], ref: o.id });
      else if (!near(a, Math.round(a), 1e-6)) out.push({ level: 'error', rule: 'angle', msg: `${name} runs at a free angle: only 0°, 45° and 90° directions`, at: V[i], ref: o.id });
    }
    for (let i = 1; i < V.length - 1; i++) {
      const t = Math.abs(deg(G.turnAt(V, i)));
      if (t > 91) out.push({ level: 'error', rule: 'turn', msg: `${name} turns ${t}°: corners turn 45° or 90°`, at: V[i], ref: o.id });
    }
  }

  function check(level) {
    const out = [];
    for (const fl of level.floors || []) {
      const walls = fl.walls || [], flows = fl.flows || [], items = fl.items || [];

      for (const w of walls) {
        checkPolyline(w, 'wall', out);
        (w.corners || []).forEach((c, i) => {
          const at = w.pts[i + 1]; if (!at) return;
          if ((c.face || 'R') === (c.back || 'S')) out.push({ level: 'error', rule: 'same-faces', msg: 'Face and back of a wall treated alike at a corner: they must differ', at, ref: w.id });
          if (((c.face || 'R') === 'R' || (c.back || 'S') === 'R') && c.R === 0) out.push({ level: 'error', rule: 'square', msg: 'A square corner: only the frame is square', at, ref: w.id });
          if (c.R != null && c.R !== 0 && !C.RADII.includes(c.R)) out.push({ level: 'warn', rule: 'radius', msg: `Arc radius ${c.R}g: use 2g, 4g or 8g`, at, ref: w.id });
        });
        if (w.weight === 'razor') {
          let L = 0; for (let i = 1; i < w.pts.length; i++) L += v.len(v.sub(w.pts[i], w.pts[i - 1]));
          if (L > C.RAZOR_MAX + 1e-6) out.push({ level: 'error', rule: 'razor', msg: `Razor wall ${L.toFixed(1)}g long: razor stretches are ${C.RAZOR_MAX}g at most`, at: w.pts[0], ref: w.id });
        }
      }

      // channel widths: parallel faces of different walls that face each other
      const faces = [];
      for (const w of walls) for (let i = 1; i < w.pts.length; i++) { const a = w.pts[i - 1], b = w.pts[i], u = v.unit(v.sub(b, a)); faces.push({ w, a, b, u, n: v.mul(v.rnorm(u), -(w.side || 1)) }); } // n: the way the face looks
      for (let i = 0; i < faces.length; i++) for (let j = i + 1; j < faces.length; j++) {
        const A = faces[i], B = faces[j]; if (A.w === B.w || A.w.weight === 'razor' || B.w.weight === 'razor') continue;
        if (Math.abs(v.cross(A.u, B.u)) > 1e-6) continue;                      // not parallel
        const d = v.dot(v.sub(B.a, A.a), A.n); if (d <= 1e-6) continue;          // B must lie in front of A's face
        if (v.dot(B.n, A.n) > -0.99) continue;                                   // and look back at it
        const pa = [v.dot(A.a, A.u), v.dot(A.b, A.u)].sort((x, y) => x - y), pb = [v.dot(B.a, A.u), v.dot(B.b, A.u)].sort((x, y) => x - y);
        const ov = Math.min(pa[1], pb[1]) - Math.max(pa[0], pb[0]); if (ov < 1) continue;
        const mid = v.add(v.add(A.a, v.mul(A.u, (Math.max(pa[0], pb[0]) + ov / 2) - v.dot(A.a, A.u))), v.mul(A.n, d / 2));
        if (d > C.CHANNEL.chamber + 1e-6 && A.w.chamber && A.w.chamber === B.w.chamber) out.push({ level: 'error', rule: 'too-big', msg: `Chamber ${+d.toFixed(2)}g across: over ${C.CHANNEL.chamber}g a room stops reading as a room`, at: mid, ref: A.w.id });
        if (d < C.CHANNEL.min - 1e-6) out.push({ level: 'error', rule: 'narrow', msg: `Channel ${+d.toFixed(2)}g wide: under ${C.CHANNEL.min}g is not a channel`, at: mid, ref: A.w.id });
        else if (d > C.CHANNEL.max + 1e-6 && d <= C.CHANNEL.chamber + 1e-6 && !(A.w.chamber || B.w.chamber)) out.push({ level: 'warn', rule: 'chamber-only', msg: `${+d.toFixed(2)}g between walls: only as a closed chamber`, at: mid, ref: A.w.id });
      }

      for (const f of flows) {
        checkPolyline(f, 'flow', out);
        if (f.pulse && !(f.pulse.on >= 3 && f.pulse.off >= 1)) out.push({ level: 'error', rule: 'pulse', msg: 'Pulses at least 3g long with 1g between them, or they stop reading as pulses', at: f.pts[0], ref: f.id });
        const ws = G.flowWidths(f);
        ws.forEach((w, i) => { if (!C.FLOW_WIDTHS.includes(w)) out.push({ level: 'error', rule: 'flow-width', msg: `Flow ${w}g wide: flows are ½g, 1g or 2g`, at: f.pts[i], ref: f.id }); });
        for (let i = 1; i < f.pts.length - 1; i++) {
          const t = Math.abs(deg(G.turnAt(f.pts, i))), a = ws[i - 1], b = ws[i], steps = Math.abs(Math.log2(b / a));
          if (t === 90 && near(steps, 0)) out.push({ level: 'error', rule: 'flow-bend', msg: 'Flow keeps its width at a 90° bend: it must change one step', at: f.pts[i], ref: f.id });
          if (steps > 1 + 1e-6) out.push({ level: 'error', rule: 'flow-step', msg: 'Flow skips a width step at a bend: one step at a time', at: f.pts[i], ref: f.id });
          const c = (f.corners || [])[i - 1] || {};
          if ((c.inner || 'R') === (c.outer || 'S')) out.push({ level: 'error', rule: 'same-faces', msg: 'Both edges of a flow treated alike at a bend: they must differ', at: f.pts[i], ref: f.id });
        }
      }

      // a flow comes from somewhere and goes somewhere: over the edge of the picture, to another floor, or a source, drain or grate of its colour
      if (level.box) {
        const e = 0.01, sheets = level.sheets || [level.box], onIt = (p) => sheets.some(([x0, y0, x1, y1]) => p[0] > x0 + e && p[0] < x1 - e && p[1] > y0 + e && p[1] < y1 - e);      // the world's paper is the frames of all its levels together
        const joins = (it, p, f) => (it.type === 'via' ? Math.hypot(it.x - p[0], it.y - p[1]) < 1 : it.colour !== f.colour && f.colour !== 'A' ? false
          : it.type === 'source' || it.type === 'drain' ? Math.hypot(it.x - p[0], it.y - p[1]) < (it.d || 3) / 2 + 1
            : it.type === 'grate' ? ((r) => Math.hypot(Math.max(r[0] - p[0], 0, p[0] - r[2]), Math.max(r[1] - p[1], 0, p[1] - r[3])) < 1.5)(G.grateRect(it)) : false);
        for (const f of flows) G.flowEnds(f).forEach((p, i) => {
          if (!onIt(p) || items.some((it) => joins(it, p, f))) return;
          out.push({ level: 'warn', rule: 'flow-end', msg: i ? 'Flow goes nowhere: it needs a drain, a via or the edge of the picture' : 'Flow comes from nowhere: it needs a source, a via or the edge of the picture', at: p, ref: f.id });
        });
      }

      // a flow runs a gap (⅓g) from the walls and grates beside it, never closer
      const guides = G.guides(fl);
      for (const f of flows) {
        const ws = G.flowWidths(f);
        for (let i = 1; i < f.pts.length; i++) {
          const seg = { a: f.pts[i - 1], b: f.pts[i], side: f.side || 1, w: ws[i - 1] }, s = G.flowSnapAcross(seg, guides, C.GAP - 0.01);
          if (s && s.gap > 0.01 && s.gap < C.GAP - 0.01) out.push({ level: 'error', rule: 'flow-gap', msg: `Flow ${+s.gap.toFixed(2)}g from a wall: a flow keeps a ⅓g gap`, at: v.mul(v.add(seg.a, seg.b), 0.5), ref: f.id });
        }
      }

      // pipes and rings stand clear of walls
      const wallShapes = [...G.wallOutlines(fl).values()].flat().map((P) => ({ P }));
      // a current keeps to the open: its middle line meets no wall and no mass
      for (const c of fl.currents || []) {
        checkPolyline(c, 'current', out); const L = G.currentLine(c), solid = wallShapes.map((s) => s.P).concat(items.filter((i) => i.type === 'mass').map((i) => i.pts)), n = Math.ceil(G.plLen(L));
        for (let k = 0; k <= n; k++) { const p = G.plAt(L, k * G.plLen(L) / n); if (solid.some((P) => G.inside(p, P))) { out.push({ level: 'error', rule: 'current-wall', msg: 'The current runs into a wall: its line follows the middle of the tunnel', at: p, ref: c.id }); break; } }
      }
      for (const it of items) {
        const r = it.type === 'pipe' ? (it.d || 2) / 2 : it.type === 'drain' || it.type === 'source' ? (it.d || 3) / 2 : it.type === 'via' ? 1.25 : null;
        if (r == null) continue;
        for (const { P } of wallShapes) if (G.distToShape([it.x, it.y], P) < r + C.GAP - 1e-6) { out.push({ level: 'error', rule: 'pipe-wall', msg: 'A pipe touches a wall: it needs its paper ring', at: [it.x, it.y], ref: it.id }); break; }
      }
      // a banner lies on open ground, clear of walls and flows
      const bands = flows.filter((f) => f.pts.length > 1).map((f) => G.flowShape(f)).concat(wallShapes.map((s) => s.P));
      for (const it of items) if (it.type === 'text' && it.banner) { const B = G.script.box(it); if (bands.some((P) => overlap(B, P))) out.push({ level: 'warn', rule: 'banner', msg: 'A banner stands on open ground, clear of walls and flows', at: [(B[0][0] + B[3][0]) / 2, (B[0][1] + B[3][1]) / 2], ref: it.id }); }
      for (const it of items) if (it.type === 'checkpoint' && it.d && it.d !== 12) out.push({ level: 'warn', rule: 'checkpoint', msg: 'Checkpoints are round chambers, Ø 12g', at: [it.x, it.y], ref: it.id });

      // three elements per anchor at most
      const pts = items.filter((it) => it.x != null && it.type !== 'text' && it.type !== 'poster' && it.type !== 'start' && it.type !== 'end' && it.type !== 'checkpoint');
      const seen = new Set();
      for (const a of pts) {
        if (seen.has(a.id)) continue;
        const group = pts.filter((b) => Math.hypot(b.x - a.x, b.y - a.y) < C.ANCHOR);
        if (group.length > C.PER_ANCHOR) { group.forEach((b) => seen.add(b.id)); out.push({ level: 'error', rule: 'anchor', msg: `${group.length} elements on one anchor point: three at most`, at: [a.x, a.y], ref: a.id }); }
      }
    }
    return out;
  }

  G.rules = { check };
  if (typeof module !== 'undefined' && module.exports) module.exports = G;
})(typeof window !== 'undefined' ? window : globalThis);
