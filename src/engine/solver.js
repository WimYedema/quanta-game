/* Quanta — looks for a way to win: a beam search over when to change charge, on copies of the simulation, led by the route
 * from Start to End (G.route). const job = Q.solver.start(level, world); while (!job.done) job.step(30); job.plan: [[s, 'P'], …] or null */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, Q = root.Quanta = root.Quanta || {}, G = node ? require('../grammar/route.js') : root.QuantaGrammar, S = node ? require('./sim.js') : Q.sim;
  const TICK = 0.25, WIDTH = 40, MAX = 60;
  // the plans the tests accept win whatever the seed
  const wins = (world, plan) => [1, 2, 3, 4].filter((s) => S.replay(world, plan, s).status === 'won').length;
  function start(level, world) {
    const r = G.route.check(level), way = r && r.ok && r.legs.length ? r.legs[0].pts : null, L = way ? G.plLen(way) : 0;
    const left = (s) => { const p = [s.cx, s.cy], at = G.plProj(way, p), q = G.plAt(way, at); return L - at + Math.hypot(p[0] - q[0], p[1] - q[1]); };
    const job = { done: !way, plan: null, t: 0 }, seen = new Set(); let beam = [{ sim: S.create(world, 1), plan: [] }], fallback = null, first = null;
    job.step = (ms) => {
      const until = Date.now() + ms;
      while (!job.done && Date.now() < until) {
        const next = []; job.t += TICK;
        for (const b of beam) for (const turn of [false, true]) {
          const s = S.copy(b.sim), plan = turn ? b.plan.concat([[+(job.t - TICK).toFixed(2), s.q > 0 ? 'M' : 'P']]) : b.plan; if (turn) S.turn(s);
          S.step(s, TICK);
          if (s.status === 'won') { if (job.plan && plan.length >= job.plan.length) continue; const n = wins(world, plan); if (n === 4) { job.plan = plan; if (first == null) first = job.t; } else if (!fallback || n > fallback.n) fallback = { n, plan }; continue; }
          if (s.status === 'lost') continue;
          const key = [s.q, Math.round(s.cx), Math.round(s.cy), Math.round(s.vy / 3), Math.round(s.vx / 3), s.home, s.parts.length].join(); if (seen.has(key)) continue; seen.add(key);
          next.push({ sim: s, plan, score: left(s) + 14 * plan.length - 6 * s.home + 4 * (s.taken + s.lost + s.broken) - 0.4 * Math.hypot(s.vx, s.vy) });
        }
        beam = next.sort((a, b) => a.score - b.score).slice(0, WIDTH);
        if (!beam.length || job.t >= MAX || (first != null && job.t > first + 2)) { job.done = true; job.plan = job.plan || (fallback && fallback.plan); }   // a little longer, for a simpler plan
      }
      return job;
    };
    return job;
  }
  Q.solver = { start, wins };
  if (node) module.exports = Q.solver;
})(typeof window !== 'undefined' ? window : globalThis);
