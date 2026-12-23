/* Quanta — the rules, without drawing. Grid units and seconds; no DOM, so tests and the solver run it in node.
 * You are a swarm of charges and you do not steer: you choose what you are, Plus or Minus.
 *  - A lane (charge running along a wall) carries what it attracts: each pulse pulls the opposite charge along with it.
 *    Its own charge it leaves alone, so you coast and slow down.
 *  - A crossing (charge running across the way) attracts the opposite charge, holds it, sweeps it along and, in the end, takes it.
 *    Its own charge it pushes away, on whichever side it is: switch as you pass and it throws you on.
 *  - The swarm keeps together; what gets too far from it fades.
 *   const sim = S.create(world, seed); S.step(sim, dt); S.turn(sim)  // the other charge
 *   sim.status: 'play' | 'won' | 'lost'; sim.events: what happened, for sound and drawing (whoever reads them empties the list) */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, Q = root.Quanta = root.Quanta || {};
  const C = {
    R: 0.25,               // a particle: ½g across
    H: 1 / 120,            // the step
    DRAG: 0.22,            // coasting slows down, 1/s
    KEEP: 9, KEEP_D: 1.1,  // how the swarm pulls together (g/s² per g), and evens out its speeds (1/s)
    APART: 0.62,           // how far apart they like to be (g)
    REACH: 5, FADE: 2.5,   // further than this from the swarm for this long, and a particle fades
    LANE_PULL: 16, LANE_DRAG: 2.6, LANE_FAR: 5, LANE_SIDE: 5,   // a pulse: pull to its middle, match its speed; how far it reaches; how much it draws you to its wall
    HOLD: 62, HOLD_L: 3, HOLD_D: 3.2, SWEEP: 2.2, TAKE: 1.5,    // a crossing on the opposite charge: pull, its reach, damping inside, sideways drag, and how long until it takes you
    PUSH: 120, PUSH_L: 2.6,                                      // a crossing on its own charge
    TURN: 0.16,            // a swarm changes charge particle by particle, within this time
    HOME: 2.2, LINGER: 2.5,                                      // the exit: how it slows you, and how long it waits for stragglers
  };
  const rng = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), hyp = Math.hypot;

  function create(world, seed = 1) {
    const r = rng(seed), q = world.play.startState === 'P' ? 1 : -1, parts = [];
    for (let i = 0; i < world.play.startMass; i++) { const a = i * 2.39996, d = 0.36 * Math.sqrt(i); parts.push({ id: i, x: world.start[0] + Math.cos(a) * d + (r() - 0.5) * 0.1, y: world.start[1] + Math.sin(a) * d + (r() - 0.5) * 0.1, vx: 0, vy: 0, q, to: q, wait: 0, held: 0, away: 0, home: false }); }
    const sim = { world, t: 0, acc: 0, status: 'play', parts, q, r, home: 0, lost: 0, taken: 0, turns: 0, enough: null, cx: 0, cy: 0, vx: 0, vy: 0, tally: world.crossings.map(() => ({ P: 0, M: 0 })), events: [] };
    centre(sim); return sim;
  }
  const copy = (sim) => Object.assign({}, sim, { parts: sim.parts.map((p) => Object.assign({}, p)), tally: sim.tally.map((t) => Object.assign({}, t)), events: [], r: rng((sim.t * 1000 + sim.turns) | 0) });
  // the middle of the swarm: the median, so a few strays do not drag it along
  function centre(sim) {
    const P = sim.parts.filter((p) => !p.home); if (!P.length) return; const mid = (k) => { const v = P.map((p) => p[k]).sort((a, b) => a - b), n = v.length >> 1; return v.length % 2 ? v[n] : (v[n - 1] + v[n]) / 2; };
    sim.cx = mid('x'); sim.cy = mid('y'); sim.vx = mid('vx'); sim.vy = mid('vy');
  }
  // how much charge (0..1) a flow has at place s along it, evened out over `soft` g
  function chargeAt(f, s, t, soft) {
    if (f.dead) return 0; if (!f.pulse) return 1;
    const { on, off } = f.pulse, per = on + off, x = (((s - f.speed * t) % per) + per) % per, d = x < on ? -Math.min(x, on - x) : Math.min(x - on, per - x);   // d: how far outside a pulse
    return clamp(0.5 - d / (2 * soft), 0, 1);
  }
  function turn(sim, q) {
    q = q || -sim.q; if (sim.status !== 'play' || q === sim.q) return false;
    sim.q = q; sim.turns++; for (const p of sim.parts) if (!p.home) { p.to = q; p.wait = sim.r() * C.TURN; }
    sim.events.push({ k: 'turn', q, x: sim.cx, y: sim.cy }); return true;
  }
  function step(sim, dt) { sim.acc += dt; while (sim.acc >= C.H - 1e-9) { sim.acc -= C.H; tick(sim, C.H); } }

  function tick(sim, h) {
    if (sim.status !== 'play') return;
    const W = sim.world, P = sim.parts, t = sim.t += h;
    for (const p of P) {
      let ax = -C.DRAG * p.vx, ay = -C.DRAG * p.vy;
      if (p.q !== p.to) { p.wait -= h; if (p.wait <= 0) { p.q = p.to; p.held = 0; } }
      if (p.home) { const g = W.goal, dx = g.x - p.x, dy = g.y - p.y; ax = -C.HOME * p.vx + dx * 1.2 - dy * 0.9; ay = -C.HOME * p.vy + dy * 1.2 + dx * 0.9; }
      else {
        const dx = sim.cx - p.x, dy = sim.cy - p.y, d = hyp(dx, dy);
        if (d < C.REACH) { ax += C.KEEP * dx + C.KEEP_D * (sim.vx - p.vx); ay += C.KEEP * dy + C.KEEP_D * (sim.vy - p.vy); p.away = Math.max(0, p.away - h); } else if ((p.away += h) > C.FADE) { p.gone = 'faded'; continue; }
        for (const L of W.lanes) {
          const rx = p.x - L.a[0], ry = p.y - L.a[1], al = rx * L.u[0] + ry * L.u[1], ac = rx * L.n[0] + ry * L.n[1], far = Math.abs(ac); if (al < -1 || al > L.len + 1 || far > C.LANE_FAR || L.flow.dead) continue;
          const f = L.flow, k = 1 - far / C.LANE_FAR, opp = p.q !== f.q;
          if (opp) {
            let g = 0; if (f.pulse) { const { on, off } = f.pulse, per = on + off, x = ((((L.s0 + al - f.speed * t) - on / 2) % per) + per) % per; g = x > per / 2 ? per - x : -x; }   // how far to the middle of the nearest pulse
            const a = clamp(C.LANE_PULL * g * 0.5, -C.LANE_PULL, C.LANE_PULL) * 0.7 + C.LANE_DRAG * (f.speed - (p.vx * L.u[0] + p.vy * L.u[1])), m = Math.min(1, 1.6 * k);
            ax += a * m * L.u[0]; ay += a * m * L.u[1];
          }
          const s = (opp ? -1 : 1) * Math.sign(ac) * C.LANE_SIDE * k * chargeAt(f, L.s0 + al, t, 1); ax += s * L.n[0]; ay += s * L.n[1];
        }
        let caught = false;
        W.crossings.forEach((X, i) => {
          const rx = p.x - X.a[0], ry = p.y - X.a[1], al = rx * X.u[0] + ry * X.u[1], ac = rx * X.n[0] + ry * X.n[1], f = X.flow; if (al < 0 || al > X.len || Math.abs(ac) > 12 || f.dead) { if (p.side) delete p.side[i]; return; }
          const c = 0.35 + 0.65 * chargeAt(f, X.s0 + al, t, 3), s = ac < 0 ? -1 : 1, far = Math.abs(ac);
          if (p.q !== f.q) {
            const inside = far < X.w / 2 + 0.6, a = -s * Math.min(1, far / 0.5) * C.HOLD * c * Math.exp(-far / C.HOLD_L); ax += a * X.n[0]; ay += a * X.n[1];
            if (inside) { const vn = p.vx * X.n[0] + p.vy * X.n[1], vu = p.vx * X.u[0] + p.vy * X.u[1]; ax += -C.HOLD_D * vn * X.n[0] + C.SWEEP * (f.speed * 0.5 - vu) * X.u[0]; ay += -C.HOLD_D * vn * X.n[1] + C.SWEEP * (f.speed * 0.5 - vu) * X.u[1]; caught = true; if ((p.held += h) > C.TAKE + (p.id % 7) * 0.12) p.gone = 'taken'; }
          } else { const a = s * C.PUSH * c * Math.exp(-far / C.PUSH_L); ax += a * X.n[0]; ay += a * X.n[1]; }
          p.side = p.side || {}; if (p.side[i] && p.side[i] !== s) { sim.tally[i][p.q > 0 ? 'P' : 'M']++; sim.events.push({ k: 'count', i, q: p.q }); } p.side[i] = s;   // every crossing counts what passes
        });
        if (!caught) p.held = Math.max(0, p.held - h * 0.5);
      }
      p.vx += ax * h; p.vy += ay * h; p.x += p.vx * h; p.y += p.vy * h;
    }
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {     // they keep apart
      const a = P[i], b = P[j], dx = b.x - a.x, dy = b.y - a.y, d = hyp(dx, dy); if (d >= C.APART || d < 1e-6) continue;
      const k = (C.APART - d) / d * 0.12; a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k; const m = (C.APART - d) / d * 14 * h; a.vx -= dx * m; a.vy -= dy * m; b.vx += dx * m; b.vy += dy * m;
    }
    for (const p of P) for (let n = 0; n < 2; n++) for (const s of W.solids) collide(p, s, sim);
    if (W.goal) for (const p of P) if (!p.home && hyp(p.x - W.goal.x, p.y - W.goal.y) < W.goal.r - 0.3) { p.home = true; p.q = p.to; sim.home++; sim.events.push({ k: 'home', n: sim.home }); }
    if (P.some((p) => p.gone)) { for (const p of P) if (p.gone) { sim[p.gone === 'taken' ? 'taken' : 'lost']++; sim.events.push({ k: p.gone, x: p.x, y: p.y, q: p.q }); } sim.parts = P.filter((p) => !p.gone); }
    centre(sim);
    const need = W.play.needMass; if (sim.home >= need && sim.enough == null) sim.enough = t;
    if (sim.enough != null && (sim.home === sim.parts.length || t - sim.enough > C.LINGER)) { sim.status = 'won'; sim.events.push({ k: 'won' }); } else if (sim.parts.length < need) { sim.status = 'lost'; sim.events.push({ k: 'lost' }); }
  }
  function collide(p, s, sim) {
    const r = C.R, b = s.bb; if (p.x < b[0] - r || p.x > b[2] + r || p.y < b[1] - r || p.y > b[3] + r) return;
    const P = s.P; let bd = Infinity, qx = 0, qy = 0, inside = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const ax = P[j][0], ay = P[j][1], bx = P[i][0], by = P[i][1], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? clamp(((p.x - ax) * dx + (p.y - ay) * dy) / L, 0, 1) : 0, x = ax + dx * t, y = ay + dy * t, d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < bd) { bd = d; qx = x; qy = y; } if ((by > p.y) !== (ay > p.y) && p.x < (ax - bx) * (p.y - by) / (ay - by) + bx) inside = !inside;
    }
    const d = Math.sqrt(bd); if ((!inside && d >= r) || d < 1e-9) return;
    const k = inside ? -1 : 1, nx = k * (p.x - qx) / d, ny = k * (p.y - qy) / d, pen = inside ? r + d : r - d, vn = p.vx * nx + p.vy * ny;
    p.x += nx * pen; p.y += ny * pen; if (vn < 0) { p.vx -= 1.3 * vn * nx; p.vy -= 1.3 * vn * ny; if (vn < -6) sim.events.push({ k: 'hit', x: p.x, y: p.y, v: -vn }); }
  }

  // play a plan ([[seconds, 'P'], …]) to its end
  function replay(world, plan, seed = 1, maxT = 90) { const sim = create(world, seed); let i = 0; while (sim.status === 'play' && sim.t < maxT) { while (i < plan.length && sim.t >= plan[i][0] - 1e-6) turn(sim, plan[i++][1] === 'P' ? 1 : -1); tick(sim, C.H); sim.events.length = 0; } return sim; }

  Q.sim = { C, create, copy, step, turn, chargeAt, replay };
  if (node) module.exports = Q.sim;
})(typeof window !== 'undefined' ? window : globalThis);
