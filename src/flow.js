/* The flow: streams of wavy ribbons that follow precomputed routes. Nothing here is simulated.
   A route is the centroid path of a solved run, sampled every `dt` seconds with the state at each sample (tools/make_ghosts.js makes them, one per gate configuration).
   Marks move along the route in route time. They follow the state of the game: a shut gate on the route stops them (they pile up, then are carried back),
   an open one lets them through, and when the gates change new marks take the route made for the new configuration. */
(function (root) {
  'use strict';
  const S = typeof module !== 'undefined' && module.exports ? require('./sim.js') : root.Quanta.sim;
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
    if (off) {
      // the sideways direction comes from a wide window, so the jitter of the centroid (and standing still at the exit) cannot flip it; the wave dies out towards the end
      let dx = 0, dy = 0;
      for (let r = 3; r <= 12 && Math.hypot(dx, dy) < 12; r += 3) { const p = rt.pts[Math.max(0, i - r)], q = rt.pts[Math.min(rt.n - 1, i + 1 + r)]; dx = q[0] - p[0]; dy = q[1] - p[1]; }
      const l = Math.hypot(dx, dy); if (l > 1e-6) { dx /= l; dy /= l; } else { dx = 0; dy = -1; }
      const k = Math.max(0, Math.min(1, ((rt.n - 1) * rt.dt - u) / 1.5));
      x += -dy * off * k; y += dx * off * k;
    }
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
  // Tracers: for levels with streams. Specks of dye are carried by the very same water the swarm feels (S.streamVelocity), so the ribbons always agree with the physics:
  // they split at a fork, they run back when a gate re-routes the water, they drain away, and heavy ones take the heavy lane. They are coloured by the state the
  // solver's route has where they are, so the colour is the hint. Nothing is simulated apart from the specks.
  function tracers(level, spec, opts) {
    opts = opts || {};
    const S = typeof require !== 'undefined' ? require('./sim.js') : root.Quanta.sim;
    const rnd = mulberry(opts.seed || 5), max = opts.max || 170, every = opts.every || 0.07;
    const routes = {}; for (const k of Object.keys(spec.routes)) routes[k] = prepare(level, spec.routes[k]);
    const goals = level.zones.filter((z) => z.kind === 'goal'), drains = level.zones.filter((z) => z.kind === 'drain');
    const start = level.start, f = { marks: [], won: 0, cycled: 0, timer: 0 };
    const near = (rt, x, y) => { let b = 1e9, st = null; for (let i = 0; i < rt.n; i += 1) { const p = rt.pts[i], d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y); if (d < b) { b = d; st = p[2]; } } return b < 130 * 130 ? st : 'N'; };
    f.routeFor = (gates) => routes[spec.gates.map((g) => ((gates && gates[g] !== undefined ? gates[g] : spec.start[g]) ? 'o' : 'c')).join('')] || routes[spec.main];
    f.step = function (dt, sim) {
      const gates = {}; for (const w of sim.walls) if (w.gate) gates[w.gate] = !!w.open;
      const st = S.activeStreams(sim), rt = f.routeFor(gates);
      f.timer -= dt;
      if (f.timer <= 0 && f.marks.length < max) {
        const heavy = rnd() < 0.3;
        // new specks appear at the sources: streams that start where no other stream is (a spring), so when a gate re-routes the water they follow
        const srcs = st.filter((z) => !S.streamVelocity(st.filter((o) => o !== z), z.x1, z.y1, null));
        const src = srcs.length ? srcs[Math.floor(rnd() * srcs.length)] : null;
        let sx = start.x + (rnd() - 0.5) * 120, sy = start.y - rnd() * 60;
        if (src) { const dx = src.x2 - src.x1, dy = src.y2 - src.y1, L = Math.hypot(dx, dy) || 1, off = (rnd() - 0.5) * src.width * 0.8; sx = src.x1 + dx / L * rnd() * 40 - dy / L * off; sy = src.y1 + dy / L * rnd() * 40 + dx / L * off; }
        f.marks.push({ x: sx, y: sy, m: heavy ? 5 : 1, age: 0, still: 0, ph: rnd() * 6.28, amp: 6 + 10 * rnd(), rate: 0.9 + 0.2 * rnd(), hist: [], hc: 0, mode: 'go', fade: 0 });
        f.timer = every * (0.6 + 0.8 * rnd());
      }
      for (let i = f.marks.length - 1; i >= 0; i--) {
        const m = f.marks[i];
        if (m.mode !== 'go') { m.fade += dt; if (m.fade > 1.2) f.marks.splice(i, 1); continue; }
        const v = S.streamVelocity(st, m.x, m.y, m.m); m.age += dt;
        let vx = 0, vy = 0; if (v) { vx = v.vx * m.rate; vy = v.vy * m.rate; m.still = 0; } else m.still += dt;
        const sp = Math.hypot(vx, vy) || 1, wob = m.amp * Math.cos(m.ph + m.age * 2.1) * 2.1;        // a slow sideways wave
        const nx = m.x + (vx - vy / sp * wob) * dt, ny = m.y + (vy + vx / sp * wob) * dt;
        const blocked = sim.walls.some((w) => !w.dead && !w.open && w.kind !== 'membrane' && nx > w.x && nx < w.x + w.w && ny > w.y && ny < w.y + w.h && (!w.poly || S.inWall(w, nx, ny)));
        if (blocked) { m.still += dt; } else { m.x = nx; m.y = ny; }
        m.hc += dt; if (m.hc > 0.1) { m.hc = 0; m.hist.push({ x: m.x, y: m.y, st: near(rt, m.x, m.y) }); if (m.hist.length > 12) m.hist.shift(); }
        if (goals.some((z) => m.x > z.x && m.x < z.x + z.w && m.y > z.y && m.y < z.y + z.h)) { m.mode = 'done'; f.won++; }
        else if (drains.some((z) => m.x > z.x && m.x < z.x + z.w && m.y > z.y && m.y < z.y + z.h)) { m.mode = 'drained'; f.cycled++; }
        else if (m.still > 2.5 || m.age > 80) { m.mode = 'stalled'; f.cycled++; }
      }
    };
    f.tracer = true;
    f.trail = function (m, n, span, out) {                              // newest point first
      out = out || []; out.length = 0; const h = m.hist; out.push({ x: m.x, y: m.y, st: h.length ? h[h.length - 1].st : 'N' });
      for (let i = h.length - 1; i >= 0 && out.length < n; i--) out.push(h[i]);
      return out;
    };
    return f;
  }
  const api = { create, prepare, at, tracers };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Quanta = Object.assign(root.Quanta || {}, { flow: api });
})(typeof window !== 'undefined' ? window : globalThis);
