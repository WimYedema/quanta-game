/* Quanta — from a level (docs/LEVEL_FORMAT.md) to what the engine works with. Everything stays in grid units.
 *   Q.world(level) → { box, start, from: the chamber it lies in, goal: { x, y, r }, chambers, solids: [{ P, bb, id }], gates, charges, currents, flows, play, unplayed }
 * charges: every straight piece of flow whose conduit is open (on one side or both), as a line of charge: { flow, a, u, n, w, len, s0 } (it runs from a
 * along u for len, w wide). Which way it runs, or whether a wall is near, is nobody's business here: the rules treat them alike.
 * currents: the middle line of each current, its corners round, in straight pieces: { line, pieces: [{ a, u, len, s0, half, first, last }], to, into } (s0: how far
 *   along; into: the chamber it ends in, to: how far along that begins; null if it ends elsewhere). chambers: every checkpoint, { x, y, r, goal }.
 * gates: the exits of a checkpoint that are closed when the level begins and open once the swarm is out: { stop, way, solids }. Those that stay closed are walls.
 * `unplayed`: elements in the level that the engine does not know yet. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, G = node ? require('../grammar/geometry.js') : root.QuantaGrammar, Q = root.Quanta = root.Quanta || {};
  const { sub, add, mul, unit, rnorm, len } = G.v;
  const SPEED = 14, circle = (x, y, r, n = 20) => Array.from({ length: n }, (_, k) => [x + r * Math.cos(k * 2 * Math.PI / n), y + r * Math.sin(k * 2 * Math.PI / n)]);

  Q.world = (level) => {
    const fl = level.floors.find((f) => f.items.some((i) => i.type === 'start')) || level.floors[0], items = fl.items, solids = [], gates = [], charges = [], flows = [], unplayed = new Set();
    const solid = (P, id, to = solids) => { const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]); to.push({ P, id, bb: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }); };
    for (const [w, shapes] of G.wallOutlines(fl)) for (const P of shapes) solid(P, w.id);

    for (const f of fl.flows || []) if (f.pts.length > 1) {
      for (const P of G.conduitShapes(f, fl.walls, items)) if (P.length > 2) solid(P, f.id);
      if (f.colour === 'A') { unplayed.add('alternating flows'); continue; }
      const ws = G.flowWidths(f), side = f.side || 1, A = G.edge(f.pts, f.corners || [], side, 0, (c) => c.inner || 'R');
      const flow = { id: f.id, q: f.colour === 'M' ? -1 : 1, speed: f.speed || SPEED, pulse: f.pulse || null, dead: !!f.dead }; flows.push(flow);
      f.pts.slice(1).forEach((b, i) => {
        if (!/none|-open$/.test((f.conduit || [])[i] || 'both')) return;
        const a = f.pts[i], u = unit(sub(b, a)), n = mul(rnorm(u), side), w = ws[i], L = len(sub(b, a)); if (L < 1e-6 || flow.dead) return;
        // s0: where this piece begins, measured along the edge the pulses are measured on
        charges.push({ flow, a: add(a, mul(n, w / 2)), u, n, w, len: L, bb: [Math.min(a[0], b[0]) - w, Math.min(a[1], b[1]) - w, Math.max(a[0], b[0]) + w, Math.max(a[1], b[1]) + w], s0: G.plProj(A, mul(add(a, b), 0.5)) - L / 2 });
      });
    }
    const currents = (fl.currents || []).filter((c) => c.pts.length > 1).map((c) => {
      const line = G.currentLine(c), pieces = []; let s0 = 0;
      for (let i = 1; i < line.length; i++) { const a = line[i - 1], d = sub(line[i], a), l = len(d); if (l < 1e-6) continue; pieces.push({ a, u: unit(d), len: l, s0, half: G.currentWidth(c, add(a, mul(d, 0.5))) / 2 + 0.2 }); s0 += l; }
      pieces[0].first = pieces[pieces.length - 1].last = true; return { line, pieces, glide: c.glide || null };
    });
    let start = null, goal = null;
    for (const it of items) {
      if (it.type === 'mass') { if (it.pts.length > 2) solid(it.pts, it.id); }
      else if (it.type === 'pipe') solid(circle(it.x, it.y, (it.d || 2) / 2), it.id);
      else if (it.type === 'checkpoint') { const at = new Map((it.back || []).map((way) => [way, { stop: it.id, way, solids: [] }])); gates.push(...at.values()); for (const { P, way } of ring(it)) if (way == null || (it.shut || []).includes(way)) solid(P, it.id); else if (at.has(way)) solid(P, it.id, at.get(way).solids); }
      else if (it.type === 'start') start = [it.x, it.y];
      else if (it.type === 'end') goal = { x: it.x, y: it.y, r: 2.6 };
      else if (it.type === 'via' && fl.flows.some((f) => G.flowEnds(f).some((p) => Math.hypot(p[0] - it.x, p[1] - it.y) < 1))) continue;      // only a flow goes through it, behind the wall
      else if (!['text', 'poster'].includes(it.type)) unplayed.add(it.type);
    }
    // an End in a checkpoint: the whole chamber is the exit
    if (goal) for (const c of items) if (c.type === 'checkpoint' && Math.hypot(c.x - goal.x, c.y - goal.y) < (c.d || 12) / 2) goal = { x: c.x, y: c.y, r: (c.d || 12) / 2, chamber: true };
    const chambers = items.filter((c) => c.type === 'checkpoint').map((c) => ({ x: c.x, y: c.y, r: (c.d || 12) / 2, goal: !!goal && goal.chamber === true && c.x === goal.x && c.y === goal.y })); if (goal && !goal.chamber) chambers.push({ x: goal.x, y: goal.y, r: goal.r, goal: true });
    for (const c of currents) {                                   // where it takes you, and how far that is
      const all = G.plLen(c.line), far = (s, k) => { const p = G.plAt(c.line, s); return Math.hypot(p[0] - k.x, p[1] - k.y) - k.r; }, into = chambers.find((k) => far(all, k) < 0) || null; let to = all;
      if (into) while (to > 0 && far(to, into) < 0) to -= 0.1; c.into = into; c.to = into ? Math.max(0, to) : null;
    }
    const from = start && items.find((c) => c.type === 'checkpoint' && Math.hypot(c.x - start[0], c.y - start[1]) < (c.d || 12) / 2) || null;      // it starts where the level before ended
    const box = level.box || [0, 0, 32.5, 70];
    const play = Object.assign({ states: ['P', 'M'], startState: 'M', startMass: 18, needMass: 9 }, level.play);
    return { box, start: start || [(box[0] + box[2]) / 2, box[3] - 6], from, goal, chambers, solids, gates, charges, currents, flows, play, unplayed: [...unplayed] };
  };
  // a checkpoint's wall, the ring, in pieces: { P, way: the opening it lies in, if any }
  function ring(it) {
    const r = (it.d || 12) / 2, out = [], n = 48, half = (it.entry || 3) / 2, open = (a) => (it.entries || []).find((e) => { const d = Math.abs(((a * 180 / Math.PI - e) % 360 + 540) % 360 - 180); return d < 90 && r * Math.sin(d * Math.PI / 180) < half - 1e-6; }), p = (R, t) => [it.x + R * Math.cos(t), it.y + R * Math.sin(t)];
    for (let k = 0; k < n; k++) { const a = k * 2 * Math.PI / n, b = (k + 1) * 2 * Math.PI / n; const o = open(a); out.push({ P: [p(r, a), p(r + 2, a), p(r + 2, b), p(r, b)], way: o == null ? open(b) : o }); }
    return out;
  }
  if (node) module.exports = Q;
})(typeof window !== 'undefined' ? window : globalThis);
