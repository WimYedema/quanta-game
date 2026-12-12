/* Exact replay of a solver plan (used by the tests and by tools/make_ghosts.js to record the routes the flow follows).
   The plan is [[t, 'P'], ...] with t on the solver's 0.25 s grid. The solver clones the sim at every tick, so replaying must clone at every tick too, or the rng would diverge. */
(function (root) {
  'use strict';
  const S = typeof require !== 'undefined' ? require('./sim.js') : root.Quanta.sim;
  const DT = 1 / 60, TICK = 0.25, PER = Math.round(TICK / DT);

  function make(level, plan, seed) {
    const g = { sim: null, k: 0, idle: 0, flash: 0, lastState: level.startState || 'N', plan: plan || [] };
    g.restart = function () { g.sim = S.createSim(level, seed || 1); g.k = 0; g.idle = 0; g.lastState = level.startState || 'N'; };
    g.step = function (dt) {                                           // dt is a fixed 1/60
      const sim = g.sim;
      if (sim.status !== 'play') { g.idle += dt; if (g.idle > 2.5) g.restart(); return; }
      if (g.k % PER === 0) {
        const t = +((g.k / PER) * TICK).toFixed(2);
        g.sim = S.cloneSim(g.sim);
        for (const e of g.plan) if (e[0] === t) { const i = S.availableEdges(g.sim).indexOf(e[1]); if (i >= 0) S.transition(g.sim, i, false); }
      }
      S.step(g.sim, DT); g.k++;
      if (g.sim.state !== g.lastState) { g.lastState = g.sim.state; g.flash = 1; }
      g.flash = Math.max(0, g.flash - dt * 2);
    };
    g.restart(); return g;
  }
  // run a plan to the end without drawing anything: the status and time it ends with
  function check(level, plan, seed, maxT) {
    const g = make(level, plan, seed);
    for (let i = 0; i < 60 * (maxT || 120) && g.sim.status === 'play'; i++) g.step(DT);
    return { status: g.sim.status, t: g.sim.t };
  }
  const api = { make, check };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Quanta = Object.assign(root.Quanta || {}, { ghost: api });
})(typeof window !== 'undefined' ? window : globalThis);
