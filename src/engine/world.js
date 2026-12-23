/* Quanta — from a level (docs/LEVEL_FORMAT.md) to what the engine works with. Everything stays in grid units.
 *   Q.world(level) → { box, start, goal: { x, y, r }, solids: [{ P, bb, id }], lanes, crossings, play, unplayed }
 * A flow acts only where its conduit is open. An open stretch along a wall is a lane (a lining: it carries what it attracts),
 * one that crosses open space is a crossing (a membrane). `unplayed`: elements in the level that the engine does not know yet. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, G = node ? require('../grammar/geometry.js') : root.QuantaGrammar, Q = root.Quanta = root.Quanta || {};
  const { sub, add, mul, unit, rnorm, dot, len } = G.v, GAP = G.C.GAP;
  const SPEED = 14, circle = (x, y, r, n = 20) => Array.from({ length: n }, (_, k) => [x + r * Math.cos(k * 2 * Math.PI / n), y + r * Math.sin(k * 2 * Math.PI / n)]);

  Q.world = (level) => {
    const fl = level.floors.find((f) => f.items.some((i) => i.type === 'start')) || level.floors[0], items = fl.items, solids = [], lanes = [], crossings = [], flows = [], unplayed = new Set();
    const solid = (P, id) => { const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]); solids.push({ P, id, bb: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }); };
    for (const [w, shapes] of G.wallOutlines(fl)) for (const P of shapes) solid(P, w.id);
    const walls = solids.slice(), nearWall = (p) => Math.min(...walls.map((s) => G.distToShape(p, s.P)), Infinity);

    for (const f of fl.flows || []) if (f.pts.length > 1) {
      for (const P of G.conduitShapes(f, fl.walls, items)) if (P.length > 2) solid(P, f.id);
      if (f.colour === 'A') { unplayed.add('alternating flows'); continue; }
      const ws = G.flowWidths(f), side = f.side || 1, A = G.edge(f.pts, f.corners || [], side, 0, (c) => c.inner || 'R');
      const flow = { id: f.id, q: f.colour === 'M' ? -1 : 1, speed: f.speed || SPEED, pulse: f.pulse || null, dead: !!f.dead }; flows.push(flow);
      f.pts.slice(1).forEach((b, i) => {
        if ((f.conduit || [])[i] !== 'none') return;
        const a = f.pts[i], u = unit(sub(b, a)), n = mul(rnorm(u), side), w = ws[i], mid = add(mul(add(a, b), 0.5), mul(n, w / 2));
        // s0: where this stretch begins, measured along the edge the pulses are measured on
        const m = mul(add(a, b), 0.5), o = { flow, a: add(a, mul(n, w / 2)), u, n, w, len: len(sub(b, a)), s0: G.plProj(A, m) - len(sub(b, a)) / 2 };
        if (nearWall(mid) < w / 2 + GAP + 0.2) { lanes.push(o); solid([sub(a, mul(n, GAP)), sub(b, mul(n, GAP)), add(b, mul(n, w + GAP)), add(a, mul(n, w + GAP))], f.id); } else crossings.push(Object.assign(o, { tally: { P: 0, M: 0 } }));
      });
    }
    let start = null, goal = null;
    for (const it of items) {
      if (it.type === 'mass') { if (it.pts.length > 2) solid(it.pts, it.id); }
      else if (it.type === 'pipe') solid(circle(it.x, it.y, (it.d || 2) / 2), it.id);
      else if (it.type === 'checkpoint') ring(it).forEach((P) => solid(P, it.id));
      else if (it.type === 'start') start = [it.x, it.y];
      else if (it.type === 'end') goal = { x: it.x, y: it.y, r: 2.6 };
      else if (!['text', 'poster'].includes(it.type)) unplayed.add(it.type);
    }
    // an End in a checkpoint: the whole chamber is the exit
    if (goal) for (const c of items) if (c.type === 'checkpoint' && Math.hypot(c.x - goal.x, c.y - goal.y) < (c.d || 12) / 2) goal = { x: c.x, y: c.y, r: (c.d || 12) / 2, chamber: true };
    const box = level.box || [0, 0, 32.5, 70];
    const play = Object.assign({ states: ['P', 'M'], startState: 'M', startMass: 18, needMass: 9 }, level.play);
    return { box, start: start || [(box[0] + box[2]) / 2, box[3] - 6], goal, solids, lanes, crossings, flows, play, unplayed: [...unplayed] };
  };
  // a checkpoint's wall: the ring between its openings, in pieces
  function ring(it) {
    const r = (it.d || 12) / 2, out = [], n = 48, open = (a) => (it.entries || []).some((e) => { const d = Math.abs(((a * 180 / Math.PI - e) % 360 + 540) % 360 - 180); return d < 90 && r * Math.sin(d * Math.PI / 180) < 1.5; }), p = (R, t) => [it.x + R * Math.cos(t), it.y + R * Math.sin(t)];
    for (let k = 0; k < n; k++) { const a = k * 2 * Math.PI / n, b = (k + 1) * 2 * Math.PI / n; if (!open(a) && !open(b)) out.push([p(r, a), p(r + 2, a), p(r + 2, b), p(r, b)]); }
    return out;
  }
  if (node) module.exports = Q;
})(typeof window !== 'undefined' ? window : globalThis);
