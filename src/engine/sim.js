/* Quanta — the rules, without drawing. Grid units and seconds; no DOM, so tests and the solver run it in node.
 *
 * You are a swarm of charges and you do not steer: you choose what you are, Plus or Minus. What happens to you follows from what is
 * around you, and only from that. The rules:
 *  1. Charge: every bit of open flow pulls the opposite charge and pushes its own, less with distance. One law for all of it.
 *  2. Touch: a particle that touches the opposite charge is taken, at once. Paper between two pulses has no charge and takes nothing.
 *  3. The swarm: neighbours hold together loosely and keep some air between them, more between equal charges. It spreads, and it can tear.
 *  4. Walls are slippery: they stop what comes straight at them, turn what comes in at an angle, and break what hits them too hard.
 *     Nothing else slows you down much.
 *  5. The current, where a level has one, takes all charges alike. It is not steady: on every beat it kicks, hardest just in front of its lines, like
 *     waves on a shore. It turns you along where its bed bends, but not all the way: who comes in fast still swings wide, into the wall.
 *  6. The clock, where a level has a window (so many bars): each particle knows how far it still has to go to the chamber its current ends in, and how
 *     much time is left. Who falls behind gets emptier, and fills up again when it catches up. Too late: on the next beat it goes nova.
 *     A chamber is safe. Enough in the stop, and you go on; a chamber further back gives those who come back to it a new window.
 *  7. Gates: the exits of a chamber are closed but for the one the level goes through. A way back into the chamber you began in opens when most of
 *     you are out. The clock never starts again: the next level goes on at the time where the last one ended.
 * There is no code for a situation (a tunnel, a crossing, a way in or out): if one plays badly, change the level or a constant below.
 * The swarm comes from the proof of concept (branch legacy-poc, src/sim.js; 20 px there is 1g here). Wim tuned charge, hold and
 * drag in developer mode, for waves you can surf.
 *
 *   const sim = S.create(world, seed, carry, t); S.step(sim, dt); S.turn(sim)  // the other charge
 *   sim.status: 'play' | 'won' | 'lost'; sim.events: what happened, for sound and drawing (whoever reads them empties the list) */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, Q = root.Quanta = root.Quanta || {};
  const C = {
    H: 1 / 120, R: 0.25,                      // the step; a particle is ½g across
    CHARGE: 8, DECAY: 1.3, SOFT: 5, RANGE: 28,   // 1: how strong 1g² of flow is; it fades with distance to this power; what keeps it finite close by, how far it is felt (g)
    MAX: 55,                                  // no force is stronger than this (g/s²)
    HOLD: 1.05, NEAR: 3.5, LOCAL: 5, WHOLE: 0.5,  // 3: how loosely it holds, who is a neighbour (g), the pull of neighbours and of the whole
    AIR: 0.45, AIR_LIKE: 0.45, SPREAD: 30,    //    air between neighbours, extra between equal charges (g), and how hard they insist
    FRAY: 5.5, STRAY: 10,                     //    beyond the first the whole lets go of a particle, beyond the second it is on its own (g)
    FADE: 3, DRIFT: 10, STILL: 1.5,           //    a stray that lies still fades in this time (s), one that moves lasts so much longer; what counts as still (g/s)
    DRAG: 0.2,                                // coasting slows down, 1/s
    KEEP: 0.9, BOUNCE: 0.25, HARD: 19,        // 4: walls: how much of the speed a glancing hit keeps by turning along the wall, bounce, and the speed that breaks off a quarter (g/s)
    TEMPO: 320 / 3,                           // beats a minute: the one clock. Levels give the speed of their flows at 320 / 3, and all of it speeds up along
    CUR: 8, GAIN: 0.45, RUSH: 11,             // 5: the glide the current brings you to (g/s; a current can have its own), how much of what is missing a kick gives, the rush on top of it that is gone in a moment (g/s)
    HIT: 0.05, EBB: 0.11,                     //    how long a kick takes, how fast the rush ebbs away (s)
    STEP: 6, GAP: 12, REACH: 7, FAR: 0.25,    //    the lines: how far they go in a beat, how far they are apart, how far in front of one the kick is strong (g), and what is left of it far away
    STEER: 0.65, MID: 4,                      //    how much of a bend it turns you along, and the pull back from its edge to the middle (g/s²)
    TURN: 0.35,                               // changing sides runs through the swarm particle by particle, within this time (s)
    BAR: 4, HEAD: 2, FULL: 1.5, LATE: -1,     // 6: beats in a bar; the pace that is in time does the whole way in the window less this many beats; with so many beats to spare a particle is full, with so many it is too late
    LINGER: 2.5, REST: 2.2,                   // without a window: the exit waits this long for stragglers; those who are in come to rest
  };
  const rng = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), hyp = Math.hypot;

  // t: the time on the clock when it begins, on a bar. carry: those who come from the level before, as they lay in its last chamber ([{ x, y, m }, …]); without it the level's own number starts
  function create(world, seed = 1, carry = null, t = 0) {
    const r = rng(seed), q = world.play.startState === 'P' ? 1 : -1, parts = [], one = (i, x, y, m) => parts.push({ id: i, x, y, vx: 0, vy: 0, m, q, to: q, wait: 0, away: 0, home: false, back: false, out: false, on: null, left: 0, risk: 0, bed: null, rush: 0, kick: 0, gain: 0, push: 0 });
    if (carry) carry.forEach((p, i) => one(i, p.x, p.y, p.m || 1));
    else for (let i = 0; i < world.play.startMass; i++) { const a = i * 2.39996, d = 0.5 * Math.sqrt(i); one(i, world.start[0] + Math.cos(a) * d + (r() - 0.5) * 0.1, world.start[1] + Math.sin(a) * d + (r() - 0.5) * 0.1, 1); }
    const sim = { world, t, began: t, acc: 0, status: 'play', parts, q, r, home: 0, back: 0, t0: t, again: null, rounds: 1, over: false, late: 0, lost: 0, taken: 0, broken: 0, turns: 0, enough: null, cx: null, cy: null, vx: 0, vy: 0, rx: 0, ry: 0, tally: world.charges.map(() => ({ P: 0, M: 0 })), events: [] };
    centre(sim); return sim;
  }
  const copy = (sim) => Object.assign({}, sim, { parts: sim.parts.map((p) => Object.assign({}, p)), tally: sim.tally.map((t) => Object.assign({}, t)), events: [], r: rng((sim.t * 1000 + sim.turns) | 0) });
  // the middle of the main cloud: what is far from it hardly counts, so strays do not drag it along. In a chamber further back you are still a swarm
  function centre(sim) {
    const P = sim.parts.filter((p) => !p.home || p.back); if (!P.length) return; const mean = (k) => P.reduce((a, p) => a + p[k], 0) / P.length;
    let x = sim.cx == null ? mean('x') : sim.cx, y = sim.cy == null ? mean('y') : sim.cy;
    for (let i = 0; i < 3; i++) { let w = 0, sx = 0, sy = 0; for (const p of P) { const d = hyp(p.x - x, p.y - y) / 7.5, k = 1 / (1 + d * d * d * d); w += k; sx += p.x * k; sy += p.y * k; } if (w < P.length * 0.05) { x = mean('x'); y = mean('y'); } else { x = sx / w; y = sy / w; } }
    let n = 0, vx = 0, vy = 0, rx = 0, ry = 0; for (const p of P) { p.stray = hyp(p.x - x, p.y - y) > C.STRAY; if (!p.stray) { n++; vx += p.vx; vy += p.vy; if (p.bed) { rx += p.rush * p.bed[0]; ry += p.rush * p.bed[1]; } } }
    sim.cx = x; sim.cy = y; if (n) { sim.vx = vx / n; sim.vy = vy / n; sim.rx = rx / n; sim.ry = ry / n; }      // rx, ry: the part of it that is a rush
  }
  // is there charge at place s along a flow, at time t? (0..1: a pulse's ends are ½g soft for the pull, sharp for the touch)
  function chargeAt(f, s, t, soft = 0.5) {
    if (!f.pulse) return 1; const { on, off } = f.pulse, per = on + off, x = (((s - f.speed * pace() * t) % per) + per) % per, d = x < on ? -Math.min(x, on - x) : Math.min(x - on, per - x);
    return soft ? clamp(0.5 - d / (2 * soft), 0, 1) : d < 0 ? 1 : 0;
  }
  const beat = () => 60 / C.TEMPO, pace = () => C.TEMPO * 3 / 320;
  // 5: where (x, y) is in the current: s along it, r off the middle (0..1), u the way it runs, n the way to the middle, glide what it brings you to
  function water(W, x, y) {
    let best = null, bd = Infinity;
    for (const c of W.currents) for (const p of c.pieces) {
      const rx = x - p.a[0], ry = y - p.a[1], al = rx * p.u[0] + ry * p.u[1]; if ((al < 0 && p.first) || (al > p.len && p.last)) continue;      // it is open at its two ends only
      const k = clamp(al, 0, p.len), dx = p.a[0] + p.u[0] * k - x, dy = p.a[1] + p.u[1] * k - y, d = hyp(dx, dy);
      if (d < bd && d < p.half) { bd = d; best = { c, s: p.s0 + k, r: d / p.half, u: p.u, n: d > 1e-6 ? [dx / d, dy / d] : [0, 0], glide: c.glide || C.CUR }; }
    }
    return best;
  }
  // how strong a kick is at s along the current: full just in front of a line, less further ahead of it. n: the beats so far
  function crest(s, n) { const d = (((s - n * C.STEP + 1) % C.GAP) + C.GAP) % C.GAP; return C.FAR + (1 - C.FAR) * (d < 1 ? d : Math.exp(-(((d - 1) / C.REACH) ** 2))); }
  // a step in the current, for one particle. n: the beat that begins now, or null. → the pull to the middle
  function ride(W, p, h, n) {
    const c = W.currents.length && !p.home ? water(W, p.x, p.y) : null; if (!c) { p.bed = null; p.rush = p.kick = p.push = 0; return [0, 0]; }
    if (p.bed) { const a = C.STEER * Math.atan2(p.bed[0] * c.u[1] - p.bed[1] * c.u[0], p.bed[0] * c.u[0] + p.bed[1] * c.u[1]), co = Math.cos(a), si = Math.sin(a), x = p.vx * co - p.vy * si; p.vy = p.vx * si + p.vy * co; p.vx = x; }
    p.bed = c.u; p.on = c.c; p.left = c.c.into ? Math.max(0, c.c.to - c.s) : null; const al = p.vx * c.u[0] + p.vy * c.u[1]; let push = 0;
    if (n != null) { const w = crest(c.s, n); p.kick = w * C.RUSH; p.gain = w * C.GAIN * Math.max(0, c.glide - (al - p.rush)); p.push = 1; }
    if (p.push > 0) { const k = Math.min(p.push, h / C.HIT); p.push -= k; push = k * (p.kick + p.gain); p.rush += k * p.kick; }
    else { const off = p.rush * (1 - Math.exp(-h / C.EBB)); p.rush -= off; push = -Math.min(off, Math.max(0, al)); }      // the rush is taken back; it never turns you round
    p.vx += push * c.u[0]; p.vy += push * c.u[1]; const m = C.MID * c.r * c.r * c.r; return [m * c.n[0], m * c.n[1]];
  }
  // how far the lines of a current have come at time t, for drawing: quick to start, softer to stop, then they wait for the next beat
  function lines(t) { const n = Math.floor(t / beat()), u = Math.min(1, (t / beat() - n) * 1.65), a = 0.3; return (n + (u < a ? u * u / a : 1 - (1 - u) * (1 - u) / (1 - a))) * C.STEP; }
  const apart = (a, b, d) => a[2] < b[0] - d || a[0] > b[2] + d || a[3] < b[1] - d || a[1] > b[3] + d;
  // the open flows as they are now: a grain of charge for every g of them; with bb only those that can be felt in that box
  function grains(W, t, bb = null) {
    const out = []; for (const c of W.charges) { if (bb && apart(c.bb, bb, C.RANGE)) continue; const n = Math.max(1, Math.round(c.len)), l = c.len / n; for (let i = 0; i < n; i++) { const s = (i + 0.5) * l, k = chargeAt(c.flow, c.s0 + s, t); if (k > 0) out.push(c.a[0] + c.u[0] * s, c.a[1] + c.u[1] * s, k * l * c.w * c.flow.q * C.CHARGE); } }
    return out;
  }
  // 1: the push on a Plus charge at (x, y), from all the charge there is (a Minus gets the opposite)
  function field(E, x, y) {
    let ax = 0, ay = 0; const pw = C.DECAY;
    for (let i = 0; i < E.length; i += 3) { const dx = x - E[i], dy = y - E[i + 1], d = hyp(dx, dy); if (d > C.RANGE) continue; const s = d + C.SOFT, f = E[i + 2] / ((pw === 2 ? s * s : pw === 1 ? s : Math.pow(s, pw)) * Math.max(d, 0.05)); ax += f * dx; ay += f * dy; }
    return [ax, ay];
  }
  // 3: what the rest of the swarm does to a particle
  function bond(sim, p) {
    let ax = 0, ay = 0, sx = p.x, sy = p.y, n = 1;
    for (const b of sim.parts) {
      if (b === p || b.home !== p.home) continue; const dx = b.x - p.x, dy = b.y - p.y, d = hyp(dx, dy) || 1e-3; if (d < C.NEAR) { sx += b.x; sy += b.y; n++; }
      const gap = 2 * C.R + C.AIR + (p.q * b.q > 0 ? C.AIR_LIKE : 0); if (d < gap) { const f = C.SPREAD * (gap - d) / gap / d; ax -= f * dx; ay -= f * dy; }
    }
    const dc = hyp(sim.cx - p.x, sim.cy - p.y), g = p.home ? 0 : clamp((C.STRAY - dc) / (C.STRAY - C.FRAY), 0, 1);
    return [ax + C.HOLD * (C.LOCAL * (sx / n - p.x) + g * C.WHOLE * (sim.cx - p.x)), ay + C.HOLD * (C.LOCAL * (sy / n - p.y) + g * C.WHOLE * (sim.cy - p.y))];
  }
  function turn(sim, q) {
    q = q || -sim.q; if (sim.status !== 'play' || q === sim.q) return false;
    sim.q = q; sim.turns++; for (const p of sim.parts) if (!p.home || p.back) { if (p.to === p.q) p.wait = sim.r() * C.TURN; p.to = q; }
    sim.events.push({ k: 'turn', q, x: sim.cx, y: sim.cy }); return true;
  }
  function step(sim, dt) { sim.acc += dt; while (sim.acc >= C.H - 1e-9) { sim.acc -= C.H; tick(sim, C.H); } }

  // the box round all of the swarm: the world outside its reach is left alone, so a large one costs no more than a small one
  function around(P) { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of P) { if (p.x < b[0]) b[0] = p.x; if (p.y < b[1]) b[1] = p.y; if (p.x > b[2]) b[2] = p.x; if (p.y > b[3]) b[3] = p.y; } return b; }

  function tick(sim, h) {
    if (sim.status !== 'play') return;
    const W = sim.world, P = sim.parts, t = sim.t += h, bb = around(P), E = grains(W, t, bb), drag = Math.exp(-C.DRAG * h), n = Math.floor((t - h / 2) / beat()), now = n !== Math.floor((t - h * 1.5) / beat()) ? n : null;
    for (const p of P) {
      if (p.q !== p.to && (p.wait -= h) <= 0) p.q = p.to;
      let [ax, ay] = bond(sim, p); const [ex, ey] = field(E, p.x, p.y); ax += p.q * ex; ay += p.q * ey;
      const [mx, my] = ride(W, p, h, now); ax += mx; ay += my;
      if (p.home) { ax -= C.REST * p.vx; ay -= C.REST * p.vy; }
      const a = hyp(ax, ay); if (a > C.MAX) { ax *= C.MAX / a; ay *= C.MAX / a; }
      p.vx = (p.vx + ax * h) * drag; p.vy = (p.vy + ay * h) * drag; p.x += p.vx * h; p.y += p.vy * h;
    }
    sim.shut = W.gates.length > 0 && W.play.window > 0 && P.filter((p) => !p.out).length * 2 > P.length;
    const near = W.solids.filter((s) => !apart(s.bb, bb, 2)); if (sim.shut) for (const g of W.gates) near.push(...g.solids);
    for (const p of P) for (let k = 0; k < 2; k++) for (const s of near) collide(p, s, sim);
    W.charges.forEach((c, i) => {
      if (apart(c.bb, bb, C.RANGE)) return;
      for (const p of P) {
        const rx = p.x - c.a[0], ry = p.y - c.a[1], al = rx * c.u[0] + ry * c.u[1], ac = rx * c.n[0] + ry * c.n[1]; if (al < 0 || al > c.len) { if (p.side) delete p.side[i]; continue; }
        if (p.q !== c.flow.q && !p.home && Math.abs(ac) < c.w / 2 + C.R && chargeAt(c.flow, c.s0 + al, t, 0)) p.gone = 'taken';   // 2: the touch
        const s = ac < 0 ? -1 : 1; p.side = p.side || {}; if (p.side[i] && p.side[i] !== s) sim.tally[i][p.q > 0 ? 'P' : 'M']++; p.side[i] = s;   // a flow counts what passes it; that changes nothing
      }
    });
    for (const p of P) {
      if (W.goal && !p.home && !p.gone && !p.back && hyp(p.x - W.goal.x, p.y - W.goal.y) < W.goal.r - 0.3) { p.home = true; sim.home++; sim.events.push({ k: 'home', n: sim.home }); }
      if (p.stray && !p.home) { p.away += hyp(p.vx, p.vy) < C.STILL ? h : h / C.DRIFT; if (p.away > C.FADE) p.gone = p.gone || 'lost'; } else p.away = Math.max(0, p.away - 2 * h);
    }
    if (W.play.window && !sim.over) clock(sim, now);
    if (P.some((p) => p.gone)) { for (const p of P) if (p.gone) { sim[p.gone]++; sim.events.push({ k: p.gone, x: p.x, y: p.y, q: p.q }); } sim.parts = P.filter((p) => !p.gone); }
    centre(sim);
    settle(sim);
  }
  // 6: the window, in beats; the pace that is in time, in g a beat; the time that is left
  const beats = (W) => W.play.window * C.BAR, pacer = (W) => { const c = W.currents.find((x) => x.into && x.into.goal); return c ? c.to / Math.max(1, beats(W) - C.HEAD) : null; }, left = (sim) => beats(sim.world) - (sim.t - sim.t0) / beat();
  // how much a particle is at risk, 0..1, and what happens to those who are too late, or in a chamber. n: the beat that begins now, or null
  function clock(sim, n) {
    const W = sim.world, time = left(sim), g = pacer(W), shut = time <= 1e-6;
    for (const p of sim.parts) if (!p.home && !p.gone) {
      const room = W.chambers.find((k) => !k.goal && hyp(p.x - k.x, p.y - k.y) < k.r - 0.3);
      if (room) { p.risk = 0; if (p.out || shut) { p.home = p.back = true; sim.back++; sim.events.push({ k: 'home', n: sim.back }); } continue; }
      if (!p.out && W.chambers.some((k) => !k.goal && hyp(p.x - k.x, p.y - k.y) < k.r + 1.5)) continue; p.out = true;      // against the wall of its chamber, or in the opening, it has not left yet
      if (g && p.on && p.left != null && time < beats(W)) p.risk = clamp((C.FULL - (time - p.left / g)) / (C.FULL - C.LATE), 0, 1);
      if (shut || (p.risk >= 1 && n != null)) p.gone = 'late';
    }
  }
  /* Is it decided? With a window, who is where decides: enough in the stop and nobody on the way there, and you go on; who went back is left behind.
   * Not enough: those in a chamber further back get a new window on the next bar, those in the stop wait there and count. Together too few: lost. */
  function settle(sim) {
    if (sim.over) return; const W = sim.world, P = sim.parts, need = W.play.needMass, end = (st, k) => { sim.status = st; sim.over = true; sim.events.push({ k }); };
    if (!W.play.window) {
      if (sim.home >= need && sim.enough == null) sim.enough = sim.t;
      if (sim.enough != null && (sim.home === P.length || sim.t - sim.enough > C.LINGER)) end('won', 'won'); else if (P.length < need) end('lost', 'over'); return;
    }
    const coming = P.some((p) => !p.home && !(p.on && p.on.into && !p.on.into.goal)), bar = C.BAR * beat();
    if (P.length < need) return end('lost', 'over'); if (sim.home >= need && !coming) return end('won', 'won'); if (P.some((p) => !p.home)) return;
    if (sim.again == null) { sim.again = Math.ceil((sim.t + 0.35) / bar) * bar; turn(sim, W.play.startState === 'P' ? 1 : -1); }      // you leave it as you did the first time
    if (sim.t >= sim.again - 1e-6) { sim.t0 = sim.again; sim.again = null; sim.back = 0; sim.rounds++; for (const p of P) if (p.back) { p.home = p.back = p.out = false; p.on = null; p.away = 0; } }
  }
  function collide(p, s, sim) {
    const r = C.R, b = s.bb; if (p.x < b[0] - r || p.x > b[2] + r || p.y < b[1] - r || p.y > b[3] + r) return;
    const P = s.P; let bd = Infinity, qx = 0, qy = 0, inside = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const ax = P[j][0], ay = P[j][1], bx = P[i][0], by = P[i][1], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? clamp(((p.x - ax) * dx + (p.y - ay) * dy) / L, 0, 1) : 0, x = ax + dx * t, y = ay + dy * t, d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < bd) { bd = d; qx = x; qy = y; } if ((by > p.y) !== (ay > p.y) && p.x < (ax - bx) * (p.y - by) / (ay - by) + bx) inside = !inside;
    }
    const d = Math.sqrt(bd); if ((!inside && d >= r) || d < 1e-9) return;
    const k = inside ? -1 : 1, nx = k * (p.x - qx) / d, ny = k * (p.y - qy) / d, pen = inside ? r + d : r - d; p.x += nx * pen; p.y += ny * pen;
    const v = hyp(p.vx, p.vy), vn = p.vx * nx + p.vy * ny; if (vn >= 0) return; const e = -vn < 1.25 ? 0 : C.BOUNCE; p.vx -= (1 + e) * vn * nx; p.vy -= (1 + e) * vn * ny;
    // what the bounce took comes back along the wall: all of KEEP for a glancing hit (up to some 50°), nothing for one nearly straight on
    const vt = p.vy * nx - p.vx * ny, al = Math.abs(vt), turned = C.KEEP * clamp((al / v - 0.2) / 0.4, 0, 1), more = Math.sign(vt) * turned * (Math.sqrt(Math.max(0, v * v - e * e * vn * vn)) - al); p.vx -= more * ny; p.vy += more * nx;
    if (-vn > 6) sim.events.push({ k: 'hit', x: p.x, y: p.y, v: -vn }); if (-vn > C.HARD && (p.m *= 0.75) < 0.4) p.gone = 'broken';
  }

  // play a plan ([[seconds since the level began, 'P'], …]) to its end
  function replay(world, plan, seed = 1, maxT = 90, t = 0) { const sim = create(world, seed, null, t); let i = 0; while (sim.status === 'play' && sim.t - t < maxT) { while (i < plan.length && sim.t - t >= plan[i][0] - 1e-6) turn(sim, plan[i++][1] === 'P' ? 1 : -1); tick(sim, C.H); sim.events.length = 0; } return sim; }

  Q.sim = { C, left, create, copy, step, turn, beat, pace, lines, chargeAt, grains, field, bond, replay };
  if (node) module.exports = Q.sim;
})(typeof window !== 'undefined' ? window : globalThis);
