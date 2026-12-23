/* Quanta — "can this level be beaten?" A beam search over state changes, run on copies of the real simulation.
 * It needs no hand-made waypoints: a grid of walking distance to the exit guides it. Used by the editor and the tests.
 *   const job = Solver.start(level, { width: 60 });  while (!job.done) job.step(30);   // step(ms) works in slices so a page stays responsive
 *   job.result -> { t, plan: [[time, 'P'], ...] }  or null (no solution found)
 */
(function (root) {
  'use strict';
  const S = typeof module !== 'undefined' && module.exports ? require('./sim.js') : root.Quanta.sim;
  const CELL = 20, PAD = 14, DT = 1 / 60;

  // walking distance (in px) from every cell to a target set. Membranes count as open (the search works out which state passes
  // them); closed gates are walls. `targets(z)` picks the zones to walk to.
  function buildField(level, closed, targets) {
    const gw = Math.ceil(level.size.w / CELL), gh = Math.ceil(level.size.h / CELL), n = gw * gh;
    const solid = new Uint8Array(n), block = new Uint8Array(n), goal = new Uint8Array(n);
    const mark = (w, arr, pad) => {
      pad = pad == null ? PAD : pad;
      const x0 = Math.max(0, Math.floor((w.x - pad) / CELL)), x1 = Math.min(gw - 1, Math.floor((w.x + w.w + pad) / CELL));
      const y0 = Math.max(0, Math.floor((w.y - pad) / CELL)), y1 = Math.min(gh - 1, Math.floor((w.y + w.h + pad) / CELL));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const cx = x * CELL + CELL / 2, cy = y * CELL + CELL / 2;
        if (w.poly ? S.inWall(w, cx, cy, pad) : cx > w.x - pad && cx < w.x + w.w + pad && cy > w.y - pad && cy < w.y + w.h + pad) arr[y * gw + x] = 1;
      }
    };
    for (const w of level.walls) {
      if (w.kind === 'membrane' || w.track) continue;
      if (w.gate) { if (closed.has(w)) mark(w, block); continue; }
      mark(w, solid); mark(w, block, 0);          // the wall itself cannot be crossed; its margin is only costly
    }
    for (const z of level.zones) if (z.kind === 'drain') mark(z, block, 0);                 // a drain is a dead end: the way to the exit does not go through it
    for (const z of level.zones) if (targets(z)) {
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
        const j = y * gw + x; if (block[j]) continue;
        const c = solid[j] ? 400 : CELL; if (bd + c < dist[j]) dist[j] = bd + c;
      }
    }
    return (x, y) => { const cx = Math.max(0, Math.min(gw - 1, Math.floor(x / CELL))), cy = Math.max(0, Math.min(gh - 1, Math.floor(y / CELL))); return dist[cy * gw + cx]; };
  }

  // The guide for a given state of the gates: head for the exit; if closed gates cut it off, head for the nearest switch not yet used.
  function makeGuide(level) {
    const cache = {};
    return function h(sim) {
      const gates = sim.walls.filter((w) => w.gate), sw = sim.zones.filter((z) => z.kind === 'switch');
      const key = gates.map((w) => (w.open ? 1 : 0)).join('') + '|' + sw.map((z) => (z.fired ? 1 : 0)).join('');
      let f = cache[key];
      if (!f) {
        const lg = level.walls.filter((w) => w.gate), closed = new Set();
        gates.forEach((w, i) => { if (!w.open && lg[i]) closed.add(lg[i]); });
        const lsw = level.zones.filter((z) => z.kind === 'switch'), unused = new Set();
        sw.forEach((z, i) => { if (!z.fired && lsw[i]) unused.add(lsw[i]); });
        const pads = new Set([...unused].filter((z) => z.needs !== 'cargo')), socks = new Set([...lsw].filter((z) => z.needs === 'cargo'));   // a socket counts until it is held
        f = cache[key] = { goal: buildField(level, closed, (z) => z.kind === 'goal'), sw: pads.size ? buildField(level, closed, (z) => pads.has(z)) : null,
          sock: socks.size ? buildField(level, closed, (z) => socks.has(z)) : null };
      }
      const dg = f.goal(sim.cx, sim.cy); if (dg < 1e8) return dg;
      if (f.sock) {                                    // a socket that wants a cargo: bring the swarm to the cargo, and the cargo to the socket
        let bc = 1e9;
        for (const o of sim.objs) if (o.kind === 'cargo') { const dc = f.sock(o.x, o.y); if (dc < 1e8) bc = Math.min(bc, 3 * dc + 0.5 * Math.hypot(o.x - sim.cx, o.y - sim.cy)); }
        if (bc < 1e8) return 3000 + bc;
      }
      if (f.sw) { const ds = f.sw(sim.cx, sim.cy); if (ds < 1e8) return 3000 + ds; }
      return 1e9;
    };
  }

  function start(level, opts) {
    opts = opts || {};
    const width = opts.width || 60, tick = opts.tick || 0.25, maxT = opts.maxT || 70, steps = Math.round(tick / DT);
    const cost = opts.changeCost == null ? 40 : opts.changeCost;     // every state change costs a little (in px of walking distance), so plans stay clean: no flicking back and forth unless it pays
    const seen = new Set();
    const key = (s) => [s.state, Math.round(s.cx / 12), Math.round(s.cy / 12), Math.round(s.vx / 25), Math.round(s.vy / 25), s.parts.some((p) => p.tq != null) ? 1 : 0, Math.round(s.M),
      s.walls.filter((w) => w.gate).map((w) => (w.open ? 1 : 0)).join(''), s.objs.filter((o) => o.kind === 'cargo').map((o) => Math.round(o.x / 16) + ':' + Math.round(o.y / 16)).join(' ')].join(',');
    const sim0 = S.createSim(level, opts.seed || 1), h = makeGuide(level), h0 = h(sim0);
    const job = { done: false, result: null, t: 0, best: 1e9, beam: [{ sim: sim0, plan: [], sc: 0 }] };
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
            next.push({ sim: c, plan, sc: -h(c) - cost * plan.length });
          }
        }
        next.sort((a, b) => b.sc - a.sc);
        // keep the beam varied: no single state may take more than half of it, or the states that only pay off later (Dense after a door) are crowded out
        const cap = Math.ceil(width / 2), cnt = {}, keep = [], rest = [];
        for (const b of next) { const k = b.sim.state; cnt[k] = (cnt[k] || 0) + 1; (cnt[k] <= cap ? keep : rest).push(b); }
        job.beam = keep.concat(rest).slice(0, width); job.beam.sort((a, b) => b.sc - a.sc); job.t += tick;
        if (!job.beam.length) { job.done = true; break; }
        job.progress = Math.max(0, Math.min(1, 1 - h(job.beam[0].sim) / (h0 || 1)));
        if (Date.now() > until) break;
      }
      return job;
    };
    return job;
  }
  function solve(level, opts) { const j = start(level, opts); while (!j.done) j.step(1000); return j.result; }

  const api = { start, solve };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Quanta = Object.assign(root.Quanta || {}, { solver: api });
})(typeof window !== 'undefined' ? window : globalThis);
