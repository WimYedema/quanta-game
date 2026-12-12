/* The flow: streams of wavy ribbons that follow precomputed routes. Nothing here is simulated.
   A route is the centroid path of a solved run, sampled every `dt` seconds with the state at each sample (tools/make_ghosts.js makes them, one per gate configuration).
   Marks move along the route in route time. They follow the state of the game: a shut gate on the route stops them (they pile up, then are carried back),
   an open one lets them through, and when the gates change new marks take the route made for the new configuration. */
(function (root) {
  'use strict';
  function mulberry(seed) { return function () { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const inRect = (w, x, y) => x >= w.x && x <= w.x + w.w && y >= w.y && y <= w.y + w.h;

  // a route ready to use: its length in time, when it enters each gate, and when its state changes
  function prepare(level, r) {
    const pts = r.pts, dt = r.dt, n = pts.length, T = (n - 1) * dt, cross = [], changes = [];
    for (const w of level.walls) {
      if (!w.gate) continue;
      let was = inRect(w, pts[0][0], pts[0][1]);
      for (let i = 1; i < n; i++) for (let k = 1; k <= 8; k++) {
        const f = k / 8, x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, y = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f, now = inRect(w, x, y);
        if (now && !was) cross.push({ gate: w.gate, u: (i - 1 + f) * dt });
        was = now;
      }
    }
    for (let i = 1; i < n; i++) if (pts[i][2] !== pts[i - 1][2]) changes.push(i * dt);
    return { pts, dt, n, T, cross, changes };
  }
  // position and state of a route at route time u, shifted sideways by `off` pixels
  function at(rt, u, off, out) {
    out = out || {}; const f = Math.max(0, Math.min(rt.n - 1.001, u / rt.dt)), i = Math.floor(f), t = f - i, a = rt.pts[i], b = rt.pts[i + 1];
    let x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
    if (off) { let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy); if (l > 0.5) { dx /= l; dy /= l; } else { dx = 0; dy = -1; } x += -dy * off; y += dx * off; }
    out.x = x; out.y = y; out.st = (t < 0.5 ? a : b)[2]; return out;
  }

  function create(level, spec, opts) {
    opts = opts || {};
    const rnd = mulberry(opts.seed || 11), max = opts.max || 150, every = opts.every || 0.1;
    const routes = {}; for (const k of Object.keys(spec.routes)) routes[k] = prepare(level, spec.routes[k]);
    const f = { marks: [], won: 0, cycled: 0, timer: 0, spec, routes };
    const cfgOf = (gates) => spec.gates.map((g) => (gates && gates[g] === undefined ? spec.start[g] : gates && gates[g]) ? 'o' : 'c').join('');
    f.routeFor = (gates) => routes[cfgOf(gates)] || routes[spec.main];
    f.step = function (dt, gates) {
      f.timer -= dt;
      if (f.timer <= 0 && f.marks.length < max) {
        const rt = f.routeFor(gates), skill = rnd();
        const fail = rnd() < 0.22 && rt.changes.length ? rt.changes[Math.floor(rnd() * rt.changes.length)] + 0.2 + rnd() * 0.6 : null;
        f.marks.push({ rt, u: 0, rate: 0.9 + 0.2 * rnd(), off: (rnd() - 0.5) * 56, amp: 5 + 9 * rnd(), ph: rnd() * 6.28, fail, mode: 'go', timer: 0, fade: 0, skill, block: null });
        f.timer = every * (0.6 + 0.8 * rnd());
      }
      for (let i = f.marks.length - 1; i >= 0; i--) {
        const m = f.marks[i], rt = m.rt;
        if (m.mode === 'go') {
          let nu = m.u + dt * m.rate;
          for (const c of rt.cross) {
            const bu = c.u - 0.2;
            if (m.u < bu && nu >= bu && gates && gates[c.gate] === false) { nu = bu; m.mode = 'wait'; m.block = c; m.timer = 2.5 + 3 * rnd(); break; }   // a shut gate: stop in front of it
          }
          if (m.mode === 'go' && m.fail != null && m.u < m.fail && nu >= m.fail) { m.mode = 'back'; f.cycled++; }                                      // a mistake: carried back
          if (m.mode === 'go' && nu >= rt.T) { nu = rt.T; m.mode = 'done'; f.won++; }
          m.u = nu;
        } else if (m.mode === 'wait') {
          m.timer -= dt;
          if (gates && gates[m.block.gate] !== false) m.mode = 'go';
          else if (m.timer <= 0) { m.mode = 'back'; f.cycled++; }
        } else if (m.mode === 'back') { m.u = Math.max(0, m.u - dt * 2.4); m.fade += dt; if (m.fade > 1.4) f.marks.splice(i, 1); }
        else if (m.mode === 'done') { m.fade += dt; if (m.fade > 1.2) f.marks.splice(i, 1); }
      }
    };
    // the ribbon of a mark: its recent route, shifted sideways by a slow wave, with the state at each point
    f.trail = function (m, n, span, out) {
      out = out || []; const t = m.mode === 'back' ? -1 : 1;
      for (let k = 0; k < n; k++) {
        const du = (k / (n - 1)) * span * t, u = Math.max(0, m.u - du), wave = m.off + m.amp * Math.sin(m.ph + u * 2.1);
        out[k] = at(m.rt, u, wave, out[k]);
      }
      return out;
    };
    return f;
  }
  const api = { create, prepare, at };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Quanta = Object.assign(root.Quanta || {}, { flow: api });
})(typeof window !== 'undefined' ? window : globalThis);
