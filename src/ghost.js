/* Ghost swarm: replays a solver plan as a muted swarm that flows alongside the player.
   The plan is [[t, 'P'], ...] with t on the solver's 0.25 s grid. The solver clones the sim at every tick, so replaying must clone at every tick too, or the rng would diverge. */
(function (root) {
  'use strict';
  const S = typeof require !== 'undefined' ? require('./sim.js') : root.Quanta.sim;
  const DT = 1 / 60, TICK = 0.25, PER = Math.round(TICK / DT);

  function make(level, plan, seed) {
    const g = { sim: null, k: 0, idle: 0, flash: 0, lastState: 'N', plan: plan || [] };
    g.restart = function () { g.sim = S.createSim(level, seed || 1); g.k = 0; g.idle = 0; g.lastState = 'N'; };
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
  // A crowd: packs of particles keep setting off from the start and follow the plan with their own mistakes (late or early changes, an occasional missed one).
  // Each pack is a small swarm in a sim of its own, so the gates, currents and pads treat it like the real thing and some get through while others are carried back.
  function crowd(level, plan, opts) {
    opts = opts || {};
    let seed = (opts.seed || 7) >>> 0;
    const rnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const gauss = () => (rnd() + rnd() + rnd() - 1.5) * 2;
    const lvl = Object.assign({}, level, { start: Object.assign({}, level.start, { mass: opts.mass || level.start.mass }) });
    const total = plan.length ? plan[plan.length - 1][0] + 25 : 40, maxAge = opts.maxAge || Math.max(45, total * 1.5);
    const c = { packs: [], won: 0, lost: 0, spawned: 0, timer: 0, every: opts.every || 3, max: opts.max || 7 };
    function spawn() {
      const skill = rnd(), sigma = 0.05 + 0.5 * skill * skill;       // most are decent, a few are poor
      const ev = []; for (const e of plan) if (rnd() > 0.03 + 0.1 * skill) ev.push({ t: Math.max(0, e[0] + gauss() * sigma), to: e[1], done: false });
      ev.sort((a, b) => a.t - b.t);
      c.packs.push({ sim: S.createSim(lvl, (rnd() * 1e9) | 0), ev, fade: 0, out: 0 }); c.spawned++;
    }
    c.step = function (dt) {
      c.timer -= dt;
      if (c.timer <= 0 && c.packs.length < c.max) { spawn(); c.timer = c.every * (0.7 + 0.6 * rnd()); }
      for (let i = c.packs.length - 1; i >= 0; i--) {
        const p = c.packs[i], sim = p.sim;
        if (sim.status === 'play' && sim.t < maxAge) {
          for (const e of p.ev) if (!e.done && sim.t >= e.t) { const k = S.availableEdges(sim).indexOf(e.to); if (k >= 0 && S.transition(sim, k, false)) e.done = true; else if (sim.t > e.t + 1.5) e.done = true; break; }
          S.step(sim, dt);
        } else { if (!p.out) { p.out = 1; if (sim.status === 'won') c.won++; else c.lost++; } p.fade += dt; if (p.fade > 2) c.packs.splice(i, 1); }
      }
    };
    return c;
  }
  const api = { make, check, crowd };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Quanta = Object.assign(root.Quanta || {}, { ghost: api });
})(typeof window !== 'undefined' ? window : globalThis);
