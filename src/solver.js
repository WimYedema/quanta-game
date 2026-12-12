/* Quanta — "can this level be beaten?" A beam search over state changes, run on copies of the real simulation.
 * It needs no hand-made waypoints: a grid of walking distance to the exit guides it. Used by the editor and the tests.
 *   const job = Solver.start(level, { width: 60 });  while (!job.done) job.step(30);   // step(ms) works in slices so a page stays responsive
 *   job.result -> { t, plan: [[time, 'P'], ...] }  or null (no solution found)
 */
(function (root) {
  'use strict';
  const S = typeof module !== 'undefined' && module.exports ? require('./sim.js') : root.Quanta.sim;
  const CELL = 20, PAD = 14, DT = 1 / 60;

  // walking distance (in px) from every cell to the exit; membranes count as open (the search works out which state passes them)
  function distanceField(level) {
    const gw = Math.ceil(level.size.w / CELL), gh = Math.ceil(level.size.h / CELL), n = gw * gh;
    const solid = new Uint8Array(n), goal = new Uint8Array(n);
    for (const w of level.walls) {
      if (w.kind === 'membrane' || w.track) continue;
      const x0 = Math.max(0, Math.floor((w.x - PAD) / CELL)), x1 = Math.min(gw - 1, Math.floor((w.x + w.w + PAD) / CELL));
      const y0 = Math.max(0, Math.floor((w.y - PAD) / CELL)), y1 = Math.min(gh - 1, Math.floor((w.y + w.h + PAD) / CELL));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const cx = x * CELL + CELL / 2, cy = y * CELL + CELL / 2;
        if (cx > w.x - PAD && cx < w.x + w.w + PAD && cy > w.y - PAD && cy < w.y + w.h + PAD) solid[y * gw + x] = 1;
      }
    }
    for (const z of level.zones) if (z.kind === 'goal') {
      for (let y = Math.max(0, Math.floor(z.y / CELL)); y <= Math.min(gh - 1, Math.floor((z.y + z.h) / CELL)); y++)
        for (let x = Math.max(0, Math.floor(z.x / CELL)); x <= Math.min(gw - 1, Math.floor((z.x + z.w) / CELL)); x++) goal[y * gw + x] = 1;
    }
    const dist = new Float64Array(n).fill(1e9), done = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (goal[i]) dist[i] = 0;
    for (let it = 0; it < n; it++) {                           // small grid: plain Dijkstra is fast enough
      let b = -1, bd = 1e9; for (let i = 0; i < n; i++) if (!done[i] && dist[i] < bd) { bd = dist[i]; b = i; }
      if (b < 0) break; done[b] = 1;
      const bx = b % gw, by = (b / gw) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = bx + dx, y = by + dy; if (x < 0 || y < 0 || x >= gw || y >= gh) continue;
        const j = y * gw + x, c = solid[j] ? 400 : CELL; if (bd + c < dist[j]) dist[j] = bd + c;
      }
    }
    return (x, y) => { const cx = Math.max(0, Math.min(gw - 1, Math.floor(x / CELL))), cy = Math.max(0, Math.min(gh - 1, Math.floor(y / CELL))); return dist[cy * gw + cx]; };
  }

  function start(level, opts) {
    opts = opts || {};
    const width = opts.width || 60, tick = opts.tick || 0.25, maxT = opts.maxT || 70, steps = Math.round(tick / DT);
    const h = distanceField(level), seen = new Set();
    const key = (s) => [s.state, Math.round(s.cx / 12), Math.round(s.cy / 12), Math.round(s.vx / 25), Math.round(s.vy / 25), s.parts.some((p) => p.tq != null) ? 1 : 0, Math.round(s.M)].join(',');
    const job = { done: false, result: null, t: 0, best: 1e9,
      beam: [{ sim: S.createSim(level, opts.seed || 1), plan: [], sc: 0 }] };
    job.step = function (ms) {
      const until = Date.now() + (ms || 25);
      while (!job.done) {
        if (job.t >= maxT) { job.done = true; break; }
        const next = [];
        for (const b of job.beam) {
          const edges = S.availableEdges(b.sim);
          const opts2 = [undefined].concat(edges.map((_, i) => i));
          for (const o of opts2) {
            const c = S.cloneSim(b.sim); if (o !== undefined && !S.transition(c, o, false)) continue;
            for (let k = 0; k < steps && c.status === 'play'; k++) S.step(c, DT);
            const plan = o === undefined ? b.plan : b.plan.concat([[+job.t.toFixed(2), edges[o]]]);
            if (c.status === 'won') { job.result = { t: +(job.t + tick).toFixed(2), plan }; job.done = true; return job; }
            if (c.status !== 'play') continue;
            const k2 = key(c); if (seen.has(k2)) continue; seen.add(k2);
            next.push({ sim: c, plan, sc: -h(c.cx, c.cy) });
          }
        }
        next.sort((a, b) => b.sc - a.sc); job.beam = next.slice(0, width); job.t += tick;
        if (!job.beam.length) { job.done = true; break; }
        job.progress = Math.min(1, 1 - (-job.beam[0].sc) / (h(level.start.x, level.start.y) || 1));
        if (Date.now() > until) break;
      }
      return job;
    };
    return job;
  }
  function solve(level, opts) { const j = start(level, opts); while (!j.done) j.step(1000); return j.result; }

  const api = { start, solve, distanceField };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Quanta = Object.assign(root.Quanta || {}, { solver: api });
})(typeof window !== 'undefined' ? window : globalThis);
