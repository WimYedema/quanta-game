/* Quanta — simulation core. No DOM; runs in the browser and in Node (tests).
 *
 * Design law: everything you have is conserved (mass, charge, momentum) or
 * accounted for (kinetic energy lost in a collision becomes heat). See DESIGN.md.
 */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;

  const CFG = {
    R0: 6,                 // radius of a unit-mass particle (area ~ mass)
    ACCEL: 700,            // input acceleration, px/s^2
    DRAG: 1.8,             // swarm velocity damping, 1/s
    OBJ_DRAG: 0.35,        // free-object damping, 1/s
    COH_LOCAL: 5, COH_GLOBAL: 0.5, COH_R: 70,   // swarm cohesion
    K: 300000, D0: 24, RANGE: 300,              // Coulomb-like force
    MAX_ACC: 1100, MAX_OBJ_ACC: 400,
    RAMP: 0.35,            // seconds over which a transition spreads through the swarm (heavy states take 1.5x); you may swipe again mid-ripple
    COH_BASE: 0.35, COH_MAX: 6,   // default cohesion is loose; Pull tightens, Spread loosens
    SPREAD_GAP: 9, SPREAD_K: 600,   // air kept between neighbours by default
    DRIVE_K: 6,            // how firmly the scroll carries the swarm forward (and pushes it into walls), 1/s
    M_SOFT: 26,            // swarm mass above which the swarm gets sluggish
    V_MERGE: 150,          // max closing speed for two bodies to merge
    V_HARD: 380,           // impact speed that damages a particle
    V_EJECT: 480,          // speed of an expelled particle (relative)
    HEAT_K: 0.0003,        // joules of lost kinetic energy -> temperature per swarm mass
    LEAK: 0.12,            // temperature leak to surroundings, 1/s
    HOT_ENTRY: 40,         // minimum temperature to excite into Hot by choice
    ICE_K: 0.03,           // heat transfer into ice walls per particle per K per s
    COAST_TCD: 0.1,        // coast levels: minimum time between two state changes (only a debounce: fast is fun)
    STREAM_K: 2.2,         // how hard a stream pulls a unit-mass particle towards its own velocity (per second); heavier particles are pulled less, mass^-0.3
    CURRENT_A: 240,        // acceleration a current of strength 1 gives a unit-mass particle of any charge (heavier particles resist it)
    FIELD_A: 240,          // acceleration of a unit charge-to-mass particle in a field of strength 1, px/s^2 (coast levels)
    MIN_MASS: 2,           // below this the swarm is gone
    STRAY_NEAR: 110,       // the swarm's pull on a particle starts to fade beyond this distance from the main cloud...
    STRAY_FAR: 200,        // ...and is gone beyond this one: a particle that far out is a stray and only finds its way back by luck (or the water)
    STRAY_DECAY: 3,        // a stray that sits still (stuck in a corner, pinned to a plate) fades away after this many seconds; one the water still carries lasts STRAY_DRIFT times longer
    STRAY_DRIFT: 10,
    STUCK_V: 30,           // slower than this (px/s) counts as sitting still
    STREAM_CENTER: 45,     // a stream steers what it carries gently back towards its centre line (px/s^2 at the edge), so a swarm no longer hugs the outer wall after every bend
    DRAIN_CAP: 6,          // default mass a drain holds before it is full; a full drain eats nothing
    DRAIN_LEAK: 0.25,      // a drain empties (and loses its charge) at this rate, 1/s
    DRAIN_Q: 0.06,         // a drain carries the charge it swallowed (times this, at most DRAIN_QMAX): fed with Minus it nudges the next Minus particles aside
    DRAIN_QMAX: 0.45,      // kept below what a stream can push through, so a charged drain deflects you but never holds you in front of it
    CARGO_CHARGE: 1.5,
    CHARGE_GAP: 9,
    PLATE_K: 170,          // a charged wall is a plate: it pushes charged things (by charge per mass) this hard right next to it...
    PLATE_R: 190,          // ...fading to nothing this far out. Capped near the wall, so nothing is pinned to it (and plates are slippery)
    MAG_W: 1.1,            // magnetism: a unit charge-to-mass particle in a field of strength 1 turns at this rate (rad/s); the sideways push grows with speed, so fast things curve hard
    SOURCE_RATE: 4,        // default mass per second a source gives while the right state passes it
    SOURCE_AMOUNT: 8,      // default mass a source holds (it is a reservoir, not magic: nothing appears from nothing)        // like-charged neighbours keep this much more air between them, so a Plus or Minus cloud is wide and a Dense one tight
    STREAM_MASS_EXP: 0.5,  // mass is inertia: the water's pull on a particle falls with mass^this, so heavy particles are slow to speed up, slow to stop, and swing wide in a bend
    BIG_M: 30,             // a swarm heavier than this is carried less tightly (it cannot take a bend as sharply) and changes state more slowly     // how fast a chargeable cargo takes up charge from particles touching it, 1/s
  };

  // The state graph. Fixed for the whole game; levels unlock nodes, never rewire them.
  // Max 3 outgoing edges per state.
  const STATES = {
    N: { name: 'Neutral', unit: 1,   q: 0,   accel: 1.0,  band: [0, 70],   over: null, under: null, edges: ['P', 'M', 'D'], color: '#cdd6e4', melt: 0.12, leak: CFG.LEAK, cdrag: 0.25 },
    P: { name: 'Plus',    unit: 1,   q: 1,   accel: 1.0,  band: [0, 55],   over: 'H',  under: null, edges: ['M', 'D', 'I', 'H'], color: '#ff6a55', melt: 0.12, leak: CFG.LEAK, cdrag: 0.25 },
    M: { name: 'Minus',   unit: 1,   q: -1,  accel: 1.0,  band: [0, 55],   over: 'N',  under: null, edges: ['P', 'D', 'N'],      color: '#4aa3ff', melt: 0.12, leak: CFG.LEAK, cdrag: 0.25 },
    D: { name: 'Dense',   unit: 5,   q: 0,   accel: 0.6,  band: [0, 80],   over: 'H',  under: null, edges: ['P', 'M', 'I', 'N'], color: '#b48cff', melt: 0.3, leak: 0.07, cdrag: 0.12 },   // heavy: still water hardly slows it (it was the brake in the old coast levels; now it is the one that keeps going)
    // Ion: two traits at once, heavy (like Dense: drains pass it by, slow to turn) and charged + (fields and magnets act on it, half as hard per mass as on Plus).
    // It is next to Plus (lose the weight) and Dense (lose the charge) only: from Minus you go through one of them. Unlocked by a level, or granted by a core you carry.
    I: { name: 'Ion',     unit: 5,   q: 0.5, accel: 0.6,  band: [0, 80],   over: null, under: null, edges: ['P', 'D'],      color: '#ff8fd0', melt: 0.3, leak: 0.07, cdrag: 0.12, fallback: 'D' },
    H: { name: 'Hot',     unit: 0.5, q: 0.5, accel: 1.15, band: [35, 100], over: null, under: 'P',  edges: ['P', 'N'],      color: '#ffb347', melt: 1.5, leak: 0.25, cdrag: 0.12 },
  };

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rad = (m) => CFG.R0 * Math.sqrt(m);

  // ---------------------------------------------------------------- creation

  // opts (a chamber in a run): { mass, state } carried in from the chamber before; { hold: true } keeps the read-out open once enough is saved
  // (sim.ready), so stragglers can still arrive, until the game closes it with closePort.
  function createSim(level, seed, opts) {
    opts = opts || {};
    const rng = mulberry32(seed || 1);
    const sim = {
      level, rng, t: 0, status: 'play', state: 'N', T: level.startT || 0,
      parts: [], objs: [], walls: [], zones: [], wells: [],
      fx: [], toasts: [], events: [], nextId: 1,
      input: { x: 0, y: 0, pull: 0 }, cd: 0, tcd: 0,
      cx: 0, cy: 0, M: 0, vx: 0, vy: 0,
      lost: 0, saved: 0, goalWarn: 0, overheatFlag: false,
      unlocked: new Set(level.states), coast: !!level.coast,
      scroll: level.scroll || 0, drive: !!level.scroll && level.drive !== false, view: level.view || 760, bottom: level.size.h,
    };
    for (const w of level.walls || []) {
      sim.walls.push(Object.assign({ kind: 'solid', mu: 0.5, e: 0.25, q: 0, heat: 0, cap: 30 }, w, w.gate ? { open: !!w.startOpen } : {},
        w.kind === 'ice' ? { mu: w.mu != null ? w.mu : 0.2, e: w.e != null ? w.e : 0.2 } : {},
        w.filter ? { filter: Object.assign({}, w.filter) } : {}));      // doors can be re-polarized: never share the level's data
    }
    for (const z of level.zones || []) sim.zones.push(Object.assign({}, z, z.kind === 'switch' ? { armed: true, fired: false, flash: 0, cnt: 0, rearm: 0, on: false } : {},
      z.kind === 'drain' ? { fill: 0, q: 0 } : {}));
    for (const w of level.wells || []) sim.wells.push(Object.assign({}, w));
    for (const o of level.objs || []) addObj(sim, o);
    const mass0 = opts.mass != null ? opts.mass : level.start.mass;
    sim.hold = !!opts.hold; sim.entryMass = mass0; sim.savedBy = {};
    sim.need = opts.need != null ? opts.need : Math.max(1, level.needMass || 0);   // a run scales a chamber's target to what you bring in
    const n = Math.max(1, Math.round(mass0 / STATES.N.unit));
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * Math.sqrt(n) * CFG.R0 * 1.3;
      sim.parts.push({ id: sim.nextId++, x: level.start.x + Math.cos(a) * d, y: level.start.y + Math.sin(a) * d, vx: 0, vy: 0, m: 1, q: 0, ax: 0, ay: 0 });
    }
    const st0 = opts.state || level.startState;
    if (st0 && st0 !== 'N') applyState(sim, sim.unlocked.has(st0) ? st0 : (STATES[st0] && STATES[st0].fallback && sim.unlocked.has(STATES[st0].fallback) ? STATES[st0].fallback : level.startState || 'P'), false);
    updateStats(sim);
    return sim;
  }

  function addObj(sim, spec) {
    const kind = spec.kind;
    const defaults = {
      mote:    { m: 0.5, q: 0 },
      drifter: { m: 3, q: 3, seek: 55, sense: 380 },
      rock:    { m: 30, q: 0 },
      shot:    { m: 1, q: 0 },
      bolt:    { m: 0.5, q: 1, r: 4 },
      turret:  { m: 200, q: 3, r: 16, rate: 1.6, speed: 300, fixed: true },
      cargo:   { m: 3, q: 0, r: 16, drag: 1.2 },
      core:    { m: 1, q: 0, r: 10, fixed: true, grants: ['I'] },   // absorb it by touching it: it grants its states while it is in your cloud      // a body you move: carried by the water, pushed by fields and by your charge, bumped by heavy particles; it never merges
    }[kind] || {};
    const o = Object.assign({ id: sim.nextId++, vx: 0, vy: 0, ax: 0, ay: 0, heat: 0, age: 0, owner: null }, defaults, spec);
    if (!o.r) o.r = rad(o.m);
    if (o.track) { o.x0 = o.x; o.y0 = o.y; o.t0 = sim.t; }
    if (kind === 'core') { sim.coreHomes = sim.coreHomes || []; if (!sim.coreHomes.find((q) => q.x === o.x && q.y === o.y)) sim.coreHomes.push({ x: o.x, y: o.y, r: o.r, m: o.m, grants: o.grants.slice(), tag: o.tag, back: null }); }
    sim.objs.push(o);
    return o;
  }

  // The state graph is drawn as a cross, so that every transition has a natural direction: W / A / S / D.
  const LAYOUT = { N: [0, 0], P: [0, -1], M: [0, 1], D: [-1, 0], I: [1, 0], H: [1, 1] };
  const KEY_ANGLE = { w: -90, a: 180, s: 90, d: 0 };
  // assign each available transition the key whose direction is closest (all edges of a state get different keys)
  function edgeKeys(sim) {
    const es = availableEdges(sim), here = LAYOUT[sim.state], keys = Object.keys(KEY_ANGLE), out = {};
    const ang = es.map((t) => Math.atan2(LAYOUT[t][1] - here[1], LAYOUT[t][0] - here[0]) * 180 / Math.PI);
    const dif = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
    let best = Infinity, bp = null;
    const rec = (i, used, cost, pick) => {
      if (i === es.length) { if (cost < best) { best = cost; bp = pick.slice(); } return; }
      for (const k of keys) if (!used.has(k)) { used.add(k); pick.push(k); rec(i + 1, used, cost + dif(ang[i], KEY_ANGLE[k]), pick); pick.pop(); used.delete(k); }
    };
    rec(0, new Set(), 0, []);
    if (bp) bp.forEach((k, i) => { out[k] = i; });
    return out;                                   // { w: edgeIndex, ... }
  }

  // ---------------------------------------------------------------- helpers

  // where a tracked enemy wants to be (and how fast it wants to move) at time t
  function trackTarget(o, t) {
    const k = o.track;
    if (k.kind === 'sine') {
      const w = 6.2832 / k.period, ph = k.phase || 0;
      if (k.axis === 'y') return { x: o.x0, y: o.y0 + k.amp * Math.sin(w * t + ph), vx: 0, vy: k.amp * w * Math.cos(w * t + ph) };
      return { x: o.x0 + k.amp * Math.sin(w * t + ph), y: o.y0 + (k.vy || 0) * t, vx: k.amp * w * Math.cos(w * t + ph), vy: k.vy || 0 };
    }
    // polyline relative to the start, walked at constant speed, optionally looping
    const pts = [[0, 0]].concat(k.pts); if (k.loop) pts.push([0, 0]);
    let len = 0; const seg = [];
    for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); len += d; }
    let dist = k.speed * t; dist = k.loop ? dist % len : Math.min(dist, len);
    for (let i = 0; i < seg.length; i++) {
      if (dist <= seg[i] || i === seg.length - 1) {
        const f = seg[i] ? Math.min(1, dist / seg[i]) : 0, a = pts[i], b = pts[i + 1], dx = (b[0] - a[0]) / (seg[i] || 1), dy = (b[1] - a[1]) / (seg[i] || 1);
        const moving = !(dist >= len && !k.loop);
        return { x: o.x0 + a[0] + (b[0] - a[0]) * f, y: o.y0 + a[1] + (b[1] - a[1]) * f, vx: moving ? dx * k.speed : 0, vy: moving ? dy * k.speed : 0 };
      }
      dist -= seg[i];
    }
    return { x: o.x0, y: o.y0, vx: 0, vy: 0 };
  }

  // Membranes are walls that only some particles feel. A particle either passes or bounces.
  function matches(f, q, m, r) {
    switch (f.kind) {
      case 'plus': return q >= 0.4 * m;
      case 'minus': return q <= -0.4 * m;
      case 'charged': return Math.abs(q) >= 0.4 * m;
      case 'heavy': return m >= (f.value || 3);
      case 'tiny': return m <= (f.value || 0.6);
      case 'fits': return (r != null ? r : rad(m)) <= f.value;   // the hole is only as wide as this radius (a body is judged by its real size)
      default: return false;
    }
  }
  // which particles a drain swallows: 'small' (default: anything but Dense), 'plus', 'minus', 'charged' or 'all'
  // a plate's charge now: its own sign, flipped on every other beat if it has one (the same clock as the resonators: tick k at k * beat)
  function plateSign(sim, w) { return (w.plate > 0 ? 1 : -1) * Math.min(2, Math.abs(w.plate)) * (w.beat ? (Math.floor(sim.t / w.beat + 1e-9) % 2 ? -1 : 1) : 1); }
  function drainEats(z, p) {
    const e = z.eats || 'small';
    if (e === 'all') return true;
    if (e === 'small') return p.m < 2.5;
    if (e === 'plus') return p.q >= 0.4 * p.m;
    if (e === 'minus') return p.q <= -0.4 * p.m;
    if (e === 'charged') return Math.abs(p.q) >= 0.4 * p.m;
    return true;
  }
  function passes(w, q, m, r) { const f = w.filter; return f.mode === 'block' ? !matches(f, q, m, r) : matches(f, q, m, r); }
  const FILTER_NAMES = { plus: 'Plus', minus: 'Minus', charged: 'charged', heavy: 'heavy', tiny: 'tiny', fits: 'small enough' };
  function describeFilter(f) { return f.mode === 'block' ? FILTER_NAMES[f.kind] + ' particles cannot enter here' : 'Only ' + FILTER_NAMES[f.kind] + ' particles pass here'; }
  // an ejected particle changes the state of what it hits: its charge decides
  function reactWall(sim, w, o) {
    o.dead = true; w.flash = 1; spark(sim, o.x, o.y, o.q > 0 ? '#ff6a55' : o.q < 0 ? '#4aa3ff' : '#cdd6e4', 6);
    if (w.shootable && w.filter && Math.abs(o.q) > 0.2) {
      const k = o.q > 0 ? 'plus' : 'minus';
      if (w.filter.kind !== k) { w.filter.kind = k; w.filter.mode = 'pass'; w.warned = false; toast(sim, 'The door is now ' + (o.q > 0 ? 'Plus' : 'Minus') + '-only'); }
    }
    if (w.chargeable) w.q = Math.max(-8, Math.min(8, w.q + o.q * 4));
  }
  function blocked(sim, w, impact) {
    if (impact < 15) return;
    w.flash = 1;
    if (!w.warned) { w.warned = true; toast(sim, describeFilter(w.filter)); }
  }
  function zoneFrac(sim, z) {
    if (!sim.parts.length) return 0; let n = 0;
    for (const p of sim.parts) if (p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h) n++;
    return n / sim.parts.length;
  }
  // a force zone holds you in its state while you stand in it
  function heldBy(sim) { for (const z of sim.zones) if (z.kind === 'force' && sim.state === z.to && zoneFrac(sim, z) >= 0.5) return z; return null; }

  // M is all the mass you still have; (cx, cy) is the centre of the main cloud, not of everything: strays far away do not drag it (or the camera) along.
  // The estimate starts from the last one, so the camera stays with the cloud it was following when the swarm splits.
  function updateStats(sim) {
    let M = 0, cx = 0, cy = 0;
    for (const p of sim.parts) { M += p.m; cx += p.x * p.m; cy += p.y * p.m; }
    sim.M = M;
    if (M <= 0) return;
    let ex = sim.statsInit ? sim.cx : cx / M, ey = sim.statsInit ? sim.cy : cy / M;
    const R = CFG.STRAY_NEAR + 40;
    for (let it = 0; it < 3; it++) {
      let w = 0, sx = 0, sy = 0;
      for (const p of sim.parts) { const d = Math.hypot(p.x - ex, p.y - ey) / R, k = p.m / (1 + d * d * d * d); w += k; sx += p.x * k; sy += p.y * k; }
      if (w < M * 0.05) { ex = cx / M; ey = cy / M; continue; }          // lost track (everything far from the old centre): start again from the mean
      ex = sx / w; ey = sy / w;
    }
    let wm = 0, vx = 0, vy = 0;
    for (const p of sim.parts) {
      const d = Math.hypot(p.x - ex, p.y - ey); p.stray = d > CFG.STRAY_FAR;
      if (!p.stray) { wm += p.m; vx += p.vx * p.m; vy += p.vy * p.m; }
    }
    sim.cx = ex; sim.cy = ey; sim.statsInit = true;
    if (wm > 0) { sim.vx = vx / wm; sim.vy = vy / wm; }
  }

  // things that happened, for the sound (and anything else that listens): the game drains sim.events every frame
  function ev(sim, e) { if (!sim.events) return; e.t = sim.t; sim.events.push(e); if (sim.events.length > 64) sim.events.shift(); }
  // a core swallowed by a drain (or saved) goes back home after a while
  function coreLost(sim, p) { const h = (sim.coreHomes || []).find((q) => p.home && q.x === p.home.x && q.y === p.home.y); if (h) h.back = sim.t + 3; }
  function toast(sim, text) { sim.toasts.push({ text, t: sim.t }); if (sim.toasts.length > 6) sim.toasts.shift(); }

  function spark(sim, x, y, color, n) {
    if (sim.fx.length > 400) return;
    for (let i = 0; i < n; i++) {
      const a = sim.rng() * TAU, s = 40 + sim.rng() * 140;
      sim.fx.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35 + sim.rng() * 0.35, max: 0.7, color });
    }
  }

  // kinetic energy lost in a collision becomes heat (temperature per swarm mass)
  function addHeat(sim, joules) {
    if (joules <= 0) return;
    sim.T = Math.min(150, sim.T + joules * CFG.HEAT_K / Math.max(sim.M, 5));
  }

  // ---- losing mass must be visible: a pop ring, sparks, a floating number and a flash
  const LOSS_COLOR = { impact: '#ff5a4a', eaten: '#b48cff', swept: '#c9a0ff', freeze: '#6fb6ff', burn: '#ffb347', other: '#ff5a4a' };
  function pop(sim, x, y, cause, text) {
    const c = LOSS_COLOR[cause] || LOSS_COLOR.other;
    if (sim.fx.length < 500) {
      sim.fx.push({ ring: true, x, y, r0: 5, r1: 28, life: 0.5, max: 0.5, color: c });
      if (text) sim.fx.push({ text, x: x + 8, y: y - 8, vx: 0, vy: -45, life: 1.1, max: 1.1, color: c });
    }
    spark(sim, x, y, c, 5);
  }
  function noteLoss(sim, amount, cause, x, y) {
    if (amount <= 0) return;
    sim.lossFlash = Math.min(1, (sim.lossFlash || 0) + Math.min(1, 0.3 + amount * 0.5));
    sim.lossCause = cause;
    pop(sim, x, y, cause, '−' + (amount >= 0.95 ? Math.round(amount) : amount.toFixed(1)));
  }
  function bleed(sim, amount, cause) {          // continuous losses surface as periodic pops
    const acc = sim.bleedAcc || (sim.bleedAcc = {});
    acc[cause] = (acc[cause] || 0) + amount;
    sim.lossFlash = Math.min(1, Math.max(sim.lossFlash || 0, 0.35)); sim.lossCause = cause;
    if (acc[cause] >= 0.5 && sim.parts.length) {
      acc[cause] -= 0.5;
      const p = sim.parts[Math.floor(sim.rng() * sim.parts.length)];
      sim.bleedTxt = (sim.bleedTxt || 0) + 0.5;
      const showText = sim.bleedTxt >= 1; if (showText) sim.bleedTxt -= 1;
      pop(sim, p.x, p.y, cause, showText ? '−1' : null);
    }
  }

  function damage(sim, amount, cause) {
    if (amount <= 0 || sim.M <= 0) return;
    const taken = Math.min(amount, sim.M);
    const f = Math.max(0, 1 - amount / sim.M);
    for (const p of sim.parts) { p.m *= f; p.q *= f; }
    sim.lost += taken;
    bleed(sim, taken, cause || 'other');
  }

  // ---------------------------------------------------------------- state graph

  function availableEdges(sim) {
    return STATES[sim.state].edges.filter((s) => sim.unlocked.has(s) || (sim.granted && sim.granted.has(s)));
  }
  // States granted by bodies that are with you: a core in the cloud (not a stray), or a cargo with `grants` within its reach of the cloud's centre.
  function grantedStates(sim) {
    const g = new Set();
    for (const p of sim.parts) if (p.core && !p.stray) for (const s of p.core) g.add(s);
    for (const o of sim.objs) if (o.kind === 'cargo' && o.grants && Math.hypot(o.x - sim.cx, o.y - sim.cy) <= (o.reach || 140)) for (const s of o.grants) g.add(s);
    return g;
  }
  // what this level could grant at all (for the state graph: shown as '?' until you hold it)
  function grantable(sim) {
    const g = new Set();
    for (const o of sim.objs) if (o.grants) for (const s of o.grants) g.add(s);
    for (const p of sim.parts) if (p.core) for (const s of p.core) g.add(s);
    for (const h of sim.coreHomes || []) for (const s of h.grants) g.add(s);
    return g;
  }

  function transition(sim, idx, force) {
    if (sim.status !== 'play') return false;
    const target = availableEdges(sim)[idx];
    if (!target) return false;
    if (!force) {
      if (sim.tcd > 0) return false;
      const hz = heldBy(sim);
      if (hz) { toast(sim, hz.holdMsg || ('The field holds you in ' + STATES[sim.state].name)); return false; }
      if (target === 'H' && sim.T < CFG.HOT_ENTRY) { toast(sim, 'Too cold to excite: need temperature ' + CFG.HOT_ENTRY + '+'); return false; }
    }
    const from = sim.state;
    applyState(sim, target, !force);
    sim.tcd = sim.coast ? CFG.COAST_TCD : 0.15;
    ev(sim, { k: 'switch', from, to: target, forced: !!force });
    if (!force) resonate(sim, from, target);
    return true;
  }

  // Resonators: a zone with a beat. A swipe from Plus to Minus (or back) while the cloud is in it, on the beat, rings it a little more; a swipe off the beat
  // stops it ringing. Enough on the beat in a row (gaps of up to `maxGap` beats are fine) and it opens its gates. The beat is the level's clock: tick k at k * beat.
  function resonate(sim, from, to) {
    const flip = STATES[from].q * STATES[to].q < 0;
    for (const z of sim.zones) {
      if (z.kind !== 'resonator' || sim.cx < z.x || sim.cx > z.x + z.w || sim.cy < z.y || sim.cy > z.y + z.h) continue;
      if (!flip) continue;                                                     // Dense has no charge: it does not ring a resonator (and does not break its rhythm)
      const beat = z.beat || 1.5, tb = sim.t / beat, k = Math.round(tb), off = Math.abs(tb - k) * beat, tol = z.tol == null ? 0.3 : z.tol;
      if (off <= tol) {
        z.streak = z.lastK != null && k - z.lastK >= 1 && k - z.lastK <= (z.maxGap || 2) ? (z.streak || 0) + 1 : 1;
        z.lastK = k; z.flash = 1;
        ev(sim, { k: 'reso', ok: true, streak: z.streak, need: z.need || 4, zone: sim.zones.indexOf(z) });
        if (z.streak >= (z.need || 4) && !z.done) {
          z.done = true;
          for (const a of z.acts || []) for (const w of sim.walls) if (w.gate === a.gate) { w.open = a.to === 'open' ? true : a.to === 'close' ? false : !w.open; w.openT = 0; }
          toast(sim, z.msg || 'It rings: a gate opens'); ev(sim, { k: 'open', zone: sim.zones.indexOf(z) });
        }
      } else {
        if (z.streak) toast(sim, 'Off the beat');
        z.streak = 0; z.lastK = null; ev(sim, { k: 'reso', ok: false, streak: 0, need: z.need || 4, zone: sim.zones.indexOf(z) });
      }
    }
  }

  // ramp: particles change one by one, in random order, over a time that depends on heat (hot swarms change quickly)
  // and on the target (Dense is slow). A particle that has not changed yet simply retargets if you switch again.
  function rampTime(sim, target) { return CFG.RAMP * Math.exp(-sim.T / 70) * (STATES[target].unit >= 2.5 ? 1.5 : 1) * Math.max(1, Math.sqrt(sim.M / CFG.BIG_M)); }   // a big swarm takes longer to change
  function applyState(sim, target, ramp) {
    const old = STATES[sim.state];
    sim.state = target;
    regroup(sim, STATES[target].unit);
    if (ramp) {
      let first = true;
      const rt = rampTime(sim, target);
      for (const p of sim.parts) {
        if (p.rogue || p.core) continue;                  // a particle knocked into a state of its own (or a core) does not listen to the swarm
        p.qd = STATES[target].q;
        if (p.tq != null) continue;                       // still waiting: keeps its colour and time, new target
        p.oc = old.color; p.tq = first ? sim.t : sim.t + sim.rng() * rt; first = false;
      }
    } else for (const p of sim.parts) { if (p.rogue || p.core) continue; p.q = STATES[target].q * p.m; p.tq = null; p.oc = null; }
    updateStats(sim);
    for (const p of sim.parts) spark(sim, p.x, p.y, STATES[target].color, 0);
    spark(sim, sim.cx, sim.cy, STATES[target].color, 14);
  }

  // Change particle size while conserving mass and momentum:
  // small particles agglomerate into big ones; big ones split into rings of small ones.
  function regroup(sim, unit) {
    const P = sim.parts.filter((p) => !p.dead && !p.rogue && !p.core), rogues = sim.parts.filter((p) => !p.dead && (p.rogue || p.core));
    for (;;) {
      let bi = -1, bj = -1, bd = Infinity;
      for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
        if (P[i].m + P[j].m > unit * 1.15) continue;
        const d = (P[i].x - P[j].x) ** 2 + (P[i].y - P[j].y) ** 2;
        if (d > 80 * 80) continue;                         // only neighbours merge: a stray far from the cloud stays as it is
        if (d < bd) { bd = d; bi = i; bj = j; }
      }
      if (bi < 0) break;
      const a = P[bi], b = P[bj], m = a.m + b.m;
      a.x = (a.x * a.m + b.x * b.m) / m; a.y = (a.y * a.m + b.y * b.m) / m;
      a.vx = (a.vx * a.m + b.vx * b.m) / m; a.vy = (a.vy * a.m + b.vy * b.m) / m;
      a.q += b.q; a.m = m;
      P.splice(bj, 1);
    }
    const out = [];
    for (const p of P) {
      const k = Math.max(1, Math.round(p.m / unit));
      if (k <= 1 || p.m <= unit * 1.3) { out.push(p); continue; }
      const mm = p.m / k, qq = p.q / k, rr = rad(p.m) * 0.6, a0 = sim.rng() * TAU;
      for (let i = 0; i < k; i++) {
        const a = a0 + (i / k) * TAU;
        out.push({ id: sim.nextId++, x: p.x + Math.cos(a) * rr, y: p.y + Math.sin(a) * rr,
          vx: p.vx + Math.cos(a) * 40, vy: p.vy + Math.sin(a) * 40, m: mm, q: qq, ax: 0, ay: 0 });
      }
    }
    sim.parts = out.concat(rogues);
  }

  // ---------------------------------------------------------------- ejection

  function eject(sim, dx, dy) {
    if (sim.status !== 'play' || sim.cd > 0) return false;
    if (sim.M < 6) { toast(sim, 'Too small to eject'); return false; }
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return false;
    dx /= len; dy /= len;
    let best = null, bs = -Infinity;
    for (const p of sim.parts) {
      const s = (p.x - sim.cx) * dx + (p.y - sim.cy) * dy;
      if (s > bs) { bs = s; best = p; }
    }
    if (!best) return false;
    let mS, qS;
    if (best.m > 1.05) { mS = 1; qS = best.q / best.m; best.m -= 1; best.q -= qS; }
    else { mS = best.m; qS = best.q; best.dead = true; }
    const rS = rad(mS), Trel = sim.T;
    const o = addObj(sim, {
      kind: 'shot', m: mS, q: qS, r: rS, owner: 'player',
      x: best.x + dx * (rad(Math.max(best.m, 0.01)) + rS + 3), y: best.y + dy * (rad(Math.max(best.m, 0.01)) + rS + 3),
      vx: best.vx + dx * CFG.V_EJECT, vy: best.vy + dy * CFG.V_EJECT,
      heat: 0.2 * Trel * mS,
    });
    sim.T = Math.max(0, sim.T - 0.08 * sim.T);
    // recoil: conserve momentum across the remaining swarm
    const rem = sim.parts.filter((p) => !p.dead);
    const Mrem = rem.reduce((s, p) => s + p.m, 0);
    if (Mrem > 0) for (const p of rem) { p.vx -= dx * mS * CFG.V_EJECT / Mrem; p.vy -= dy * mS * CFG.V_EJECT / Mrem; }
    sim.parts = rem;
    sim.cd = 0.3;
    updateStats(sim);
    spark(sim, o.x, o.y, STATES[sim.state].color, 6);
    return true;
  }

  // ---------------------------------------------------------------- stepping

  function step(sim, dt) {
    sim.t += dt;
    if (sim.status === 'play') {
      const n = Math.max(1, Math.ceil(dt / (1 / 120)));
      const h = dt / n;
      for (let s = 0; s < n; s++) substep(sim, h);
      frameUpdate(sim, dt);
    }
    // visual effects always run
    sim.lossFlash = Math.max(0, (sim.lossFlash || 0) - dt * 1.6);
    for (const w of sim.walls) {
      if (w.flash > 0) w.flash = Math.max(0, w.flash - dt * 3);
      if (w.track) {                                            // moving walls follow their track exactly and carry their traits with them
        if (w.x0 === undefined) { w.x0 = w.x; w.y0 = w.y; }
        const tg = trackTarget(w, sim.t); w.x = tg.x; w.y = tg.y; w.vx = tg.vx; w.vy = tg.vy;
      }
    }
    for (const z of sim.zones) if (z.flash > 0) z.flash = Math.max(0, z.flash - dt * 2.5);
    for (const f of sim.fx) { if (!f.ring) { f.x += f.vx * dt; f.y += f.vy * dt; if (!f.text) { f.vx *= 0.96; f.vy *= 0.96; } } f.life -= dt; }
    sim.fx = sim.fx.filter((f) => f.life > 0);
  }

  function substep(sim, h) {
    sim.dtSub = h;
    updateStats(sim);
    if (sim.scroll) sim.bottom -= sim.scroll * (sim.scrollScale || 1) * h;     // the sweep edge never stops, even when the camera has reached the end of the level
    const P = sim.parts, O = sim.objs, st = STATES[sim.state], inp = sim.input;
    if (!P.length) return;
    const R2 = CFG.COH_R * CFG.COH_R;
    // pull > 0 squeezes the swarm together (to pass narrow gates), pull < 0 lets it spread out
    const spreadK = CFG.SPREAD_K * (inp.pull > 0 ? Math.max(0, 1 - inp.pull * 1.3) : 1 - (inp.pull || 0) * 1.5);
    const pull = Math.max(-1, Math.min(1, inp.pull || 0)), coh = pull > 0 ? CFG.COH_BASE + (CFG.COH_MAX - CFG.COH_BASE) * pull : CFG.COH_BASE * (1 + pull * 0.9);

    for (const p of P) if (p.tq != null && sim.t >= p.tq) { p.q = p.qd * p.m; p.tq = null; p.oc = null; spark(sim, p.x, p.y, STATES[sim.state].color, 2); }
    // --- accelerations on the swarm
    // a fat swarm is a sluggish swarm: acceleration falls off with mass above M_SOFT
    const sluggish = Math.min(1, Math.sqrt(CFG.M_SOFT / Math.max(1, sim.M)));
    // in a scrolling level the swarm is carried forward and only steers sideways; up / down are Pull and Spread
    const iy = sim.drive ? 0 : inp.y;
    const steer = sim.coast ? 0 : 1;                  // coast levels: you do not steer, the state you are in and the fields decide
    for (const p of P) { p.ax = steer * inp.x * CFG.ACCEL * st.accel * sluggish; p.ay = steer * iy * CFG.ACCEL * st.accel * sluggish; }
    for (let i = 0; i < P.length; i++) {
      const a = P[i]; let sx = a.x, sy = a.y, c = 1;
      for (let j = 0; j < P.length; j++) {
        if (i === j) continue;
        const b = P[j], dx = b.x - a.x, dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < R2 && (a.rogue || null) === (b.rogue || null)) { sx += b.x; sy += b.y; c++; }   // a rogue only holds on to rogues like itself
        // loose by default: neighbours keep some air between them; Pull squeezes it out, Spread adds more
        const gap = rad(a.m) + rad(b.m) + CFG.SPREAD_GAP + (a.q * b.q > 0 ? CFG.CHARGE_GAP : 0);   // like charges keep more air between them: a charged cloud is wide, a Dense one tight
        if (d2 < gap * gap && spreadK > 0) { const d = Math.sqrt(d2) || 1e-3, f = spreadK * (gap - d) / gap; a.ax -= f * dx / d; a.ay -= f * dy / d; }
      }
      // the pull back to the cloud fades with distance: neighbours always hold together, but a particle far out of the cloud is on its own
      const dc = Math.hypot(sim.cx - a.x, sim.cy - a.y), g = dc <= CFG.STRAY_NEAR ? 1 : dc >= CFG.STRAY_FAR ? 0 : 1 - (dc - CFG.STRAY_NEAR) / (CFG.STRAY_FAR - CFG.STRAY_NEAR);
      const gg = a.rogue ? 0 : g;                                          // knocked loose: the cloud does not pull a rogue back (taking on its state does)
      a.ax += coh * (CFG.COH_LOCAL * (sx / c - a.x) + gg * CFG.COH_GLOBAL * (sim.cx - a.x));
      a.ay += coh * (CFG.COH_LOCAL * (sy / c - a.y) + gg * CFG.COH_GLOBAL * (sim.cy - a.y));
    }

    // --- forces on and from free objects
    for (const o of O) { o.ax = 0; o.ay = 0; }
    for (const o of O) {
      if (o.kind === 'mote' && sim.M > 0) {          // loose mass drifts toward the swarm
        const dx = sim.cx - o.x, dy = sim.cy - o.y, d = Math.hypot(dx, dy);
        if (d < 140 && d > 1) { const a = 320 * (1 - d / 140); o.ax += a * dx / d; o.ay += a * dy / d; }
      }
      if (o.fixed) continue;
      if (o.track) {
        // scripted path as a soft spring: charge, gravity and shots can push the enemy off it, and it drifts back
        const tg = trackTarget(o, sim.t - o.t0);
        o.ax += 4 * (tg.x - o.x) + 3 * (tg.vx - o.vx); o.ay += 4 * (tg.y - o.y) + 3 * (tg.vy - o.vy);
      }
      if (o.seek && sim.M > 0) {
        const dx = sim.cx - o.x, dy = sim.cy - o.y, d = Math.hypot(dx, dy);
        if (d < o.sense && d > 1) { o.ax += o.seek * dx / d; o.ay += o.seek * dy / d; }
      }
      if (o.q === 0) continue;
      for (const p of P) {
        if (p.q === 0) continue;
        const dx = p.x - o.x, dy = p.y - o.y, d = Math.max(Math.hypot(dx, dy), 1e-3);
        if (d > CFG.RANGE) continue;
        const f = CFG.K * p.q * o.q / ((d + CFG.D0) * (d + CFG.D0));   // >0: repulsive
        const fx = f * dx / d, fy = f * dy / d;
        p.ax += fx / p.m; p.ay += fy / p.m;
        if (!o.fixed) { o.ax -= fx / o.m; o.ay -= fy / o.m; }
      }
    }
    // charged walls act on charged things
    for (const w of sim.walls) {
      if (!w.q) continue;
      for (const p of P) {
        if (p.q === 0) continue;
        const qx = clamp(p.x, w.x, w.x + w.w), qy = clamp(p.y, w.y, w.y + w.h);
        const dx = p.x - qx, dy = p.y - qy, d = Math.max(Math.hypot(dx, dy), 1e-3);
        if (d > CFG.RANGE) continue;
        const f = CFG.K * p.q * w.q / ((d + CFG.D0) * (d + CFG.D0));
        p.ax += f * dx / d / p.m; p.ay += f * dy / d / p.m;
      }
      for (const o of O) {
        if (o.q === 0) continue;
        const qx = clamp(o.x, w.x, w.x + w.w), qy = clamp(o.y, w.y, w.y + w.h);
        const dx = o.x - qx, dy = o.y - qy, d = Math.max(Math.hypot(dx, dy), 1e-3);
        if (d > CFG.RANGE) continue;
        const f = CFG.K * o.q * w.q / ((d + CFG.D0) * (d + CFG.D0));
        o.ax += f * dx / d / o.m; o.ay += f * dy / d / o.m;
      }
    }
    // a drain keeps the charge it swallowed for a while, and acts on charged things like a charged wall: fed with Minus, it pushes the next Minus particles away
    for (const z of sim.zones) {
      if (z.kind !== 'drain' || Math.abs(z.q || 0) < 0.05) continue;
      const zq = Math.max(-CFG.DRAIN_QMAX, Math.min(CFG.DRAIN_QMAX, z.q * CFG.DRAIN_Q));
      const act = (b) => {
        if (b.q === 0) return;
        const qx = clamp(b.x, z.x, z.x + z.w), qy = clamp(b.y, z.y, z.y + z.h), dx = b.x - qx, dy = b.y - qy, d = Math.max(Math.hypot(dx, dy), 1e-3);
        if (d > CFG.RANGE) return;
        const f = CFG.K * b.q * zq / ((d + CFG.D0) * (d + CFG.D0));
        b.ax += f * dx / d / b.m; b.ay += f * dy / d / b.m;
      };
      for (const p of P) act(p);
      for (const o of O) if (o.kind === 'cargo') act(o);
    }
    // charged walls (plates): a push away from a + plate on Plus (towards it on Minus), by charge per mass, fading out over PLATE_R. Two facing plates make the
    // familiar patterns: + facing − pushes across, + facing + squeezes Plus to the middle and draws Minus to both walls. A plate with a `beat` flips on every beat.
    for (const w of sim.walls) {
      if (!w.plate || (w.gate && w.open)) continue;
      const sg = plateSign(sim, w), R = CFG.PLATE_R;
      const push = (b) => {
        if (b.q === 0) return;
        const [qx, qy] = nearest(w, b.x, b.y), dx = b.x - qx, dy = b.y - qy, d = Math.hypot(dx, dy);
        if (d >= R || d < 1e-6) return;
        const a = CFG.PLATE_K * sg * (1 - d / R) * (b.q / b.m);
        b.ax += a * dx / d; b.ay += a * dy / d;
      };
      for (const p of P) push(p);
      for (const o of O) if (o.kind === 'cargo') push(o);
    }
    // uniform fields (coast levels): a charged particle is accelerated along the field by its charge-to-mass ratio
    // a zone with `gate` only works while that gate is shut (when:'closed', the default) or open (when:'open')
    const gateOpen = {}; for (const w of sim.walls) if (w.gate) gateOpen[w.gate] = !!w.open;
    const zoneOn = (z) => !z.gate || (z.when === 'open' ? !!gateOpen[z.gate] : !gateOpen[z.gate]);
    for (const z of sim.zones) {
      if (z.kind !== 'field' && z.kind !== 'current') continue;
      if (!zoneOn(z)) continue;
      const k = (z.kind === 'field' ? CFG.FIELD_A : CFG.CURRENT_A) * (z.strength == null ? 1 : z.strength);
      const push = (p) => {
        if (p.x < z.x || p.x > z.x + z.w || p.y < z.y || p.y > z.y + z.h) return;
        if (z.kind === 'field') { if (p.q === 0) return; const qm = p.q / p.m; p.ax += k * qm * z.fx; p.ay += k * qm * z.fy; }
        else { p.ax += k * z.fx / p.m; p.ay += k * z.fy / p.m; }       // a current drags everything, and heavy particles resist
      };
      for (const p of P) push(p);
      for (const o of O) if (o.kind === 'cargo') push(o);              // cargo obeys the same rules as you
    }
    // magnetic zones: a moving charge is pushed sideways (Lorentz force, a = w * q/m * v turned a quarter): Plus curves one way, Minus the other,
    // Dense (no charge) goes straight, and the faster you go the harder you turn. Strength > 0: Plus curves clockwise on screen.
    for (const z of sim.zones) {
      if (z.kind !== 'magnet' || !zoneOn(z)) continue;
      const w0 = CFG.MAG_W * (z.strength == null ? 1 : z.strength);
      const bend = (p) => { if (p.q === 0 || p.x < z.x || p.x > z.x + z.w || p.y < z.y || p.y > z.y + z.h) return; const k = w0 * p.q / p.m; p.ax += -k * p.vy; p.ay += k * p.vx; };
      for (const p of P) bend(p);
      for (const o of O) if (o.kind === 'cargo') bend(o);
    }
    // streams: see streamVelocity. The pull is towards the water's velocity, so there is a top speed and a swarm is carried round bends;
    // a gentle sideways pull back towards the centre line keeps what it carries off the walls.
    {
      const streams = sim.zones.filter((z) => z.kind === 'stream' && zoneOn(z));
      const big = Math.min(1, Math.sqrt(CFG.BIG_M / Math.max(1, sim.M)));       // a fat swarm is carried less tightly: it swings wide in a bend
      const carry = (p) => {
        const f = streamVelocity(streams, p.x, p.y, p.m); p.wet = !!f; if (!f) return;
        const mk = Math.pow(p.m, CFG.STREAM_MASS_EXP), sl = p.sail || 1, k = CFG.STREAM_K * f.w / mk * big * sl, c = (f.center == null ? CFG.STREAM_CENTER : f.center) * f.off / mk;
        p.ax += k * (f.vx * sl - p.vx) + c * f.nx; p.ay += k * (f.vy * sl - p.vy) + c * f.ny;   // a cargo with a sail rides the water harder and a little faster than the swarm: it runs ahead of you
      };
      if (streams.length) { for (const p of P) carry(p); for (const o of O) if (o.kind === 'cargo') carry(o); } else for (const o of O) o.wet = false;
    }
    // gravity wells: acceleration independent of mass
    for (const g of sim.wells) {
      const soft = (g.soft || 40) * (g.soft || 40);
      for (const p of P) { const dx = g.x - p.x, dy = g.y - p.y, d2 = dx * dx + dy * dy + soft, d = Math.sqrt(d2), a = g.gm / d2; p.ax += a * dx / d; p.ay += a * dy / d; }
      for (const o of O) { if (o.kind === 'mote') continue; const dx = g.x - o.x, dy = g.y - o.y, d2 = dx * dx + dy * dy + soft, d = Math.sqrt(d2), a = g.gm / d2; o.ax += a * dx / d; o.ay += a * dy / d; }
    }

    // --- integrate
    const pd = Math.exp(-(sim.coast ? st.cdrag : CFG.DRAG) * h), od = Math.exp(-CFG.OBJ_DRAG * h);
    for (const p of P) {
      const am = Math.hypot(p.ax, p.ay); if (am > CFG.MAX_ACC) { p.ax *= CFG.MAX_ACC / am; p.ay *= CFG.MAX_ACC / am; }
      p.vx = (p.vx + p.ax * h) * pd;
      if (sim.drive) { const vs = -sim.scroll * (sim.scrollScale || 1); p.vy = vs + (p.vy - vs + p.ay * h) * Math.exp(-CFG.DRIVE_K * h); }   // drag works in the moving frame
      else p.vy = (p.vy + p.ay * h) * pd;
      p.x += p.vx * h; p.y += p.vy * h;
    }
    for (const o of O) {
      if (o.fixed) { o.vx = 0; o.vy = 0; continue; }
      const am = Math.hypot(o.ax, o.ay); if (am > CFG.MAX_OBJ_ACC) { o.ax *= CFG.MAX_OBJ_ACC / am; o.ay *= CFG.MAX_OBJ_ACC / am; }
      const dd = o.kind === 'bolt' ? 1 : o.drag != null && !o.wet ? Math.exp(-o.drag * h) : od;     // a body may have its own drag in still water (cargo is a barge: out of the stream it soon stops)
      o.vx = (o.vx + o.ax * h) * dd; o.vy = (o.vy + o.ay * h) * dd;
      o.x += o.vx * h; o.y += o.vy * h;
    }

    // --- collisions
    // several passes, so that a circle wedged between two corners is stopped instead of squeezing through a slot that is too narrow
    for (let it = 0; it < 4; it++) for (const p of P) for (const w of sim.walls) {
      if (w.dead || w.open) continue;
      if (w.filter && passes(w, p.q, p.m)) continue;
      const hit = wallHit(p.x, p.y, rad(p.m), w); if (!hit) continue;
      const res = bounce(p, hit, w, p.m);
      if (w.filter) blocked(sim, w, res.impact);
      if (res.heat > 0) { addHeat(sim, res.heat); if (res.heat > 1500 && sim.rng() < 0.4) spark(sim, p.x - hit.nx * rad(p.m), p.y - hit.ny * rad(p.m), '#ffd9a0', 1); }
      if (w.kind === 'ice') {
        const q = CFG.ICE_K * st.melt * sim.T * h;
        w.heat += q; sim.T = Math.max(0, sim.T - q * 0.25);
      }
      if (res.impact > CFG.V_HARD && w.kind !== 'ice') {
        const loss = p.m * 0.25; p.m -= loss; p.q *= 0.75; sim.lost += loss;
        noteLoss(sim, loss, 'impact', p.x, p.y); if (!sim.hardWarned) { sim.hardWarned = true; toast(sim, 'Hard impact! Slow down near walls'); }
      }
    }
    for (const o of O) for (const w of sim.walls) {
      if (w.dead || w.open) continue;
      if (o.fixed) continue;
      if (o.kind === 'shot' && (w.shootable || w.chargeable) && wallHit(o.x, o.y, o.r, w)) { reactWall(sim, w, o); continue; }
      if (w.filter && o.kind !== 'bolt' && passes(w, o.q, o.m, o.kind === 'cargo' ? o.r : null)) continue;
      const hit = wallHit(o.x, o.y, o.r, w); if (!hit) continue;
      if (o.kind === 'bolt') { o.dead = true; spark(sim, o.x, o.y, o.q > 0 ? '#ff6a55' : '#4aa3ff', 2); continue; }
      bounce(o, hit, w, o.m, o.kind === 'shot' ? 0.6 : null);
      if (w.kind === 'ice' && o.heat > 0) { w.heat += o.heat; o.heat = 0; spark(sim, o.x, o.y, '#9fe7ff', 5); }
    }
    for (const w of sim.walls) if (w.kind === 'ice' && w.heat >= w.cap && !w.dead) { w.dead = true; spark(sim, w.x + w.w / 2, w.y + w.h / 2, '#9fe7ff', 24); toast(sim, 'The ice melts'); }

    // particles keep apart
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const a = P[i], b = P[j], dx = b.x - a.x, dy = b.y - a.y, rr = rad(a.m) + rad(b.m);
      const d2 = dx * dx + dy * dy; if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2) || 1e-3, ov = (rr - d) * 0.5, nx = dx / d, ny = dy / d;
      a.x -= nx * ov * 0.5; a.y -= ny * ov * 0.5; b.x += nx * ov * 0.5; b.y += ny * ov * 0.5;
    }
    // particles against free objects
    for (const p of P) { if (p.dead) continue; for (const o of O) { if (o.dead || p.dead) continue; contactPO(sim, p, o); } }
    // objects against each other (shots can feed drifters)
    for (let i = 0; i < O.length; i++) for (let j = i + 1; j < O.length; j++) {
      const a = O[i], b = O[j]; if (a.dead || b.dead || a.kind === 'mote' || b.kind === 'mote' || a.kind === 'bolt' || b.kind === 'bolt') continue;
      contactOO(sim, a, b);
    }
    if (sim.scroll) {
      const top = Math.max(0, sim.bottom - sim.view), W = sim.level.size.w;
      for (const p of P) {
        const r = rad(p.m);
        if (p.y < top + r) { p.y = top + r; if (p.vy < 0) p.vy = 0; }           // the top of the screen holds you in
        if (!p.dead && p.y - r > sim.bottom) {                                // the bottom edge sweeps you away
          p.dead = true; sim.lost += p.m; noteLoss(sim, p.m, 'swept', p.x, sim.bottom - 14);
        }
      }
      for (const o of O) {
        if (o.kind === 'bolt') { if (o.y > sim.bottom + 40 || o.y < top - 80 || o.x < -40 || o.x > W + 40) o.dead = true; }
        else if (!o.fixed && o.y - o.r > sim.bottom + 300) o.dead = true;
      }
    }
    sim.parts = P.filter((p) => !p.dead);
    sim.objs = O.filter((o) => !o.dead);
    sim.walls = sim.walls.filter((w) => !w.dead);
  }

  // the nearest point of a wall to (x, y). Most walls are rectangles; one with `poly` has any outline (x, y, w, h are then its bounds)
  function nearest(w, x, y) {
    if (!w.poly) return [clamp(x, w.x, w.x + w.w), clamp(y, w.y, w.y + w.h)];
    if (insidePoly(w.poly, x, y)) return [x, y];
    return edgePoint(w.poly, x, y);
  }
  function edgePoint(P, x, y) {
    let best = null, bd = Infinity;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const ax = P[j][0], ay = P[j][1], dx = P[i][0] - ax, dy = P[i][1] - ay, L2 = dx * dx + dy * dy, t = L2 ? clamp(((x - ax) * dx + (y - ay) * dy) / L2, 0, 1) : 0;
      const qx = ax + dx * t, qy = ay + dy * t, d = (x - qx) * (x - qx) + (y - qy) * (y - qy); if (d < bd) { bd = d; best = [qx, qy]; }
    }
    return best;
  }
  function insidePoly(P, x, y) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  // is (x, y) within pad of a wall?
  function inWall(w, x, y, pad) { pad = pad || 0; if (x < w.x - pad || x > w.x + w.w + pad || y < w.y - pad || y > w.y + w.h + pad) return false; if (!w.poly) return true; const q = nearest(w, x, y); return Math.hypot(x - q[0], y - q[1]) <= pad; }

  function wallHit(x, y, r, w) {
    if (w.poly) {
      if (x < w.x - r || x > w.x + w.w + r || y < w.y - r || y > w.y + w.h + r) return null;
      const q = edgePoint(w.poly, x, y), dx = x - q[0], dy = y - q[1], d = Math.hypot(dx, dy), inside = insidePoly(w.poly, x, y);
      if (!inside && d >= r) return null;
      if (d < 1e-6) return { nx: 0, ny: -1, pen: r };
      return inside ? { nx: -dx / d, ny: -dy / d, pen: r + d } : { nx: dx / d, ny: dy / d, pen: r - d };
    }
    const qx = clamp(x, w.x, w.x + w.w), qy = clamp(y, w.y, w.y + w.h);
    const dx = x - qx, dy = y - qy, d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return null;
    if (d2 > 1e-9) { const d = Math.sqrt(d2); return { nx: dx / d, ny: dy / d, pen: r - d }; }
    const l = x - w.x, rt = w.x + w.w - x, t = y - w.y, b = w.y + w.h - y, m = Math.min(l, rt, t, b);
    if (m === l) return { nx: -1, ny: 0, pen: l + r };
    if (m === rt) return { nx: 1, ny: 0, pen: rt + r };
    if (m === t) return { nx: 0, ny: -1, pen: t + r };
    return { nx: 0, ny: 1, pen: b + r };
  }

  // bounce a body off an immovable wall; returns the heat (lost kinetic energy) and impact speed
  function bounce(c, hit, w, mass, eOverride) {
    c.x += hit.nx * hit.pen; c.y += hit.ny * hit.pen;
    const wvx = w.vx || 0, wvy = w.vy || 0;                    // moving walls: work in the wall's frame
    c.vx -= wvx; c.vy -= wvy;
    const vn = c.vx * hit.nx + c.vy * hit.ny;
    if (vn >= 0) { c.vx += wvx; c.vy += wvy; return { heat: 0, impact: 0 }; }
    const ke0 = 0.5 * mass * (c.vx * c.vx + c.vy * c.vy);
    const e = -vn < 25 ? 0 : (eOverride != null ? eOverride : w.e);
    c.vx -= (1 + e) * vn * hit.nx; c.vy -= (1 + e) * vn * hit.ny;
    const tx = -hit.ny, ty = hit.nx, vt = c.vx * tx + c.vy * ty;
    const maxdv = w.mu * (1 + e) * (-vn), dv = clamp(vt, -maxdv, maxdv);
    c.vx -= dv * tx; c.vy -= dv * ty;
    const ke1 = 0.5 * mass * (c.vx * c.vx + c.vy * c.vy);
    c.vx += wvx; c.vy += wvy;
    return { heat: Math.max(0, ke0 - ke1), impact: -vn };
  }

  function elastic(a, b, nx, ny, e, overlap) {
    const ma = a.m, mb = b.m, tot = ma + mb;
    a.x += nx * overlap * (mb / tot); a.y += ny * overlap * (mb / tot);
    b.x -= nx * overlap * (ma / tot); b.y -= ny * overlap * (ma / tot);
    const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (vn >= 0) return 0;
    const ee = -vn < 25 ? 0 : e;
    const j = -(1 + ee) * vn / (1 / ma + 1 / mb);
    a.vx += j / ma * nx; a.vy += j / ma * ny; b.vx -= j / mb * nx; b.vy -= j / mb * ny;
    const mu = ma * mb / tot;
    return 0.5 * mu * (1 - ee * ee) * vn * vn;     // kinetic energy lost
  }

  // merge rule: a body may absorb another when gentle and charge-compatible; the heavier wins
  function mergeInto(sim, big, small, big_is_particle) {
    const m = big.m + small.m;
    const released = (big.q * small.q < 0) ? Math.min(Math.abs(big.q), Math.abs(small.q)) : 0;
    big.vx = (big.vx * big.m + small.vx * small.m) / m; big.vy = (big.vy * big.m + small.vy * small.m) / m;
    big.q += small.q;
    if (!big_is_particle) big.r = Math.sqrt(big.r * big.r + small.r * small.r);
    big.m = m;
    small.dead = true;
    if (released > 0) { sim.T = Math.min(150, sim.T + 2.5 * released); spark(sim, big.x, big.y, '#fff3b0', Math.min(12, 3 + Math.round(released * 3))); }
  }

  // collider picture: a bolt that hits the swarm leaves a track through it and one of our particles shoots out the far side
  function impactTrace(sim, o) {
    if (sim.fx.length > 380) return;
    const sp = Math.hypot(o.vx, o.vy) || 1, dx = o.vx / sp, dy = o.vy / sp;
    let tmax = 0;
    for (const q of sim.parts) {
      const rx = q.x - o.x, ry = q.y - o.y, t = rx * dx + ry * dy, lat = Math.abs(rx * dy - ry * dx);
      if (lat < rad(q.m) + 2 && t + rad(q.m) > tmax) tmax = t + rad(q.m);
    }
    const ex = o.x + dx * tmax, ey = o.y + dy * tmax, bc = o.q > 0 ? '#ff6a55' : o.q < 0 ? '#4aa3ff' : '#f4f4ff', sc = STATES[sim.state].color;
    sim.fx.push({ track: true, x: o.x, y: o.y, x1: ex, y1: ey, vx: 0, vy: 0, life: 0.3, max: 0.3, color: bc });
    sim.fx.push({ streak: true, x: ex, y: ey, vx: dx * 420, vy: dy * 420, life: 0.55, max: 0.55, color: sc });
    spark(sim, o.x, o.y, bc, 4); spark(sim, ex, ey, sc, 5);
    return { ex, ey, dx, dy, sp };
  }
  // the hit knocks a real particle out of the far side; it can be recaptured like any ejected particle
  function knock(sim, tr, m, dens) {
    if (m < 0.05) return;
    addObj(sim, { kind: 'shot', m, q: dens * m, r: rad(m), owner: 'player', x: tr.ex + tr.dx * 5, y: tr.ey + tr.dy * 5, vx: tr.dx * tr.sp * 0.8, vy: tr.dy * tr.sp * 0.8, heat: 0, noRecap: sim.t + 0.5 });
  }
  function contactPO(sim, p, o) {
    const dx = p.x - o.x, dy = p.y - o.y, rp = rad(p.m), rr = rp + o.r;
    const d2 = dx * dx + dy * dy; if (d2 >= rr * rr) return;
    if (o.kind === 'bolt') {
      if (o.to || o.heat) {                                                   // special bolts change you instead of hurting you
        o.dead = true; spark(sim, o.x, o.y, o.to ? STATES[o.to].color : '#ffb347', 8);
        if (o.heat) sim.T += o.heat;
        if (o.to && o.to !== sim.state) {
          const idx = availableEdges(sim).indexOf(o.to);
          if (idx >= 0 && !heldBy(sim)) { transition(sim, idx, true); toast(sim, 'Struck: you become ' + STATES[o.to].name); }
          else toast(sim, 'The strike cannot push you there from ' + STATES[sim.state].name);
        }
        return;
      }
      const tr = impactTrace(sim, o), dens = p.m > 0 ? p.q / p.m : 0;
      if (p.q * o.q < 0) {                                                    // opposite polarity: absorbed as mass...
        mergeInto(sim, p, o, true);
        const km = o.m * 0.5;                                                 // ...but half of it goes straight through and out
        if (p.m > km + 0.3) { p.m -= km; knock(sim, tr, km, 0); }          // (the bolt's charge was cancelled on absorption, so the knocked particle is neutral)
        return;
      }
      const loss = Math.min(p.m, o.m);                                        // otherwise it hurts
      p.m -= loss; p.q *= p.m / (p.m + loss); o.dead = true; sim.lost += loss * 0.5;
      noteLoss(sim, loss, 'impact', p.x, p.y);
      knock(sim, tr, loss * 0.5, dens);                                       // half of the lost mass is knocked out and can be chased
      return;
    }
    const d = Math.sqrt(d2) || 1e-3, nx = dx / d, ny = dy / d;
    const closing = -((p.vx - o.vx) * nx + (p.vy - o.vy) * ny);
    const own = o.owner === 'player' && o.age > 0.5 && !(o.noRecap > sim.t);
    if (o.kind === 'core') return;                                             // a core is not bumped: touching it picks it up (frameUpdate)
    if (o.kind === 'cargo') {                                                  // cargo is never eaten and never eats: it is bumped, and a chargeable one takes on the charge of what touches it
      addHeat(sim, elastic(p, o, nx, ny, 0.3, rr - d));
      if (o.chargeable) {
        const h = sim.dtSub || 1 / 120, cap = o.qmax == null ? o.m : o.qmax;
        let dq = CFG.CARGO_CHARGE * h * (p.q / p.m - o.q / o.m) * Math.min(p.m, o.m);
        if (o.q + dq > cap) dq = cap - o.q; if (o.q + dq < -cap) dq = -cap - o.q;
        o.q += dq; p.q -= dq;                                                 // charge moves, it is not made: the particle's state then slowly charges it up again
      }
      return;
    }
    const compat = o.kind !== 'rock' && o.kind !== 'turret' && (p.q * o.q <= 0 || own);
    const limit = o.kind === 'mote' ? CFG.V_MERGE * 1.8 : CFG.V_MERGE;
    if (compat && closing < limit) {
      if (o.kind === 'mote' || p.m >= o.m) { mergeInto(sim, p, o, true); }
      else {
        // the object eats the particle
        o.x = (o.x * o.m + p.x * p.m) / (o.m + p.m); o.y = (o.y * o.m + p.y * p.m) / (o.m + p.m);
        const pr = rad(p.m); const tmp = { vx: p.vx, vy: p.vy, m: p.m, q: p.q, r: pr, dead: false };
        mergeInto(sim, o, tmp, false); p.dead = true; sim.lost += tmp.m; noteLoss(sim, tmp.m, 'eaten', p.x, p.y);
        if (!sim.eatenWarned) { sim.eatenWarned = true; toast(sim, 'Something heavier absorbed part of you'); }
      }
      return;
    }
    const lost = elastic(p, o, nx, ny, o.kind === 'rock' || o.kind === 'turret' ? 0.3 : 0.5, rr - d);
    addHeat(sim, lost);
    if (closing > CFG.V_HARD && o.kind !== 'mote') { const loss = p.m * 0.25; p.m -= loss; p.q *= 0.75; sim.lost += loss; noteLoss(sim, loss, 'impact', p.x, p.y); }
  }

  function contactOO(sim, a, b) {
    const dx = a.x - b.x, dy = a.y - b.y, rr = a.r + b.r;
    const d2 = dx * dx + dy * dy; if (d2 >= rr * rr) return;
    const d = Math.sqrt(d2) || 1e-3, nx = dx / d, ny = dy / d;
    const closing = -((a.vx - b.vx) * nx + (a.vy - b.vy) * ny);
    const feedable = (x) => x.kind === 'drifter' || x.kind === 'turret';
    if (((a.kind === 'shot' && feedable(b)) || (b.kind === 'shot' && feedable(a))) && closing < CFG.V_MERGE * 2.5) {
      const shot = a.kind === 'shot' ? a : b, dr = shot === a ? b : a;
      if (shot.q * dr.q <= 0) { dr.heat += shot.heat; mergeInto(sim, dr, shot, false); return; }
    }
    elastic(a, b, nx, ny, 0.5, rr - d);
  }

  function frameUpdate(sim, dt) {
    updateStats(sim);
    sim.cd = Math.max(0, sim.cd - dt); sim.tcd = Math.max(0, sim.tcd - dt);
    for (const o of sim.objs) o.age += dt;
    // strays fade: lost particles do not hang about in corners for ever. Coming back to the cloud undoes it.
    for (let i = sim.parts.length - 1; i >= 0; i--) {
      const p = sim.parts[i]; if (p.core) continue;
      if (!p.stray) { if (p.lost) p.lost = Math.max(0, p.lost - 2 * dt); continue; }
      const still = p.vx * p.vx + p.vy * p.vy < CFG.STUCK_V * CFG.STUCK_V;
      p.lost = (p.lost || 0) + dt * (still ? 1 : 1 / CFG.STRAY_DRIFT) * (p.rogue ? 0.3 : 1);
      if (p.lost >= CFG.STRAY_DECAY) {
        sim.parts.splice(i, 1); sim.decayed = (sim.decayed || 0) + p.m; ev(sim, { k: 'decay' });
        for (let k = 0; k < 4; k++) sim.fx.push({ x: p.x, y: p.y, vx: (sim.rng() - 0.5) * 50, vy: (sim.rng() - 0.5) * 50, life: 0.7, max: 0.7, color: '#8a96ab' });
      }
    }
    const P = sim.parts, st = STATES[sim.state];
    const frac = (z) => { if (!P.length) return 0; let n = 0; for (const p of P) if (p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h) n++; return n / P.length; };

    // temperature: leaks to the surroundings, zones heat or cool
    sim.T -= sim.T * st.leak * (sim.level.leakScale || 1) * dt;
    for (const z of sim.zones) {
      if (z.kind !== 'hot' && z.kind !== 'cold') continue;
      const f = frac(z); if (f <= 0) continue;
      if (z.kind === 'hot' && z.temp > sim.T) sim.T += (z.temp - sim.T) * 0.7 * f * dt;
      if (z.kind === 'cold' && z.temp < sim.T) sim.T += (z.temp - sim.T) * 1.4 * f * dt;
    }
    sim.T = clamp(sim.T, 0, 150);
    if (sim.level.heatless) sim.T = 0;

    // ice slowly re-freezes, so a trickle of heat can never melt it
    for (const w of sim.walls) if (w.kind === 'ice') w.heat *= Math.exp(-0.15 * dt);

    // freezing levels: below the minimum temperature the swarm slowly loses mass
    const fz = sim.level.freezeMin;
    if (fz) {
      if (sim.T < fz) {
        damage(sim, 0.06 * (fz - sim.T) * dt, 'freeze');
        if (!sim.freezeFlag) { sim.freezeFlag = true; toast(sim, 'Freezing! Scrape walls or find a furnace to get warm'); }
      } else if (sim.T > fz + 3) sim.freezeFlag = false;
    }

    // switches: a pad that reacts when enough particles of the right kind are on it, and then opens / closes / flips gates
    for (const z of sim.zones) {
      if (z.kind !== 'switch') continue;
      const nd = z.needs || 'any', need = z.need || (nd === 'cargo' ? 1 : 4); let n = 0;
      const inZ = (b) => b.x >= z.x && b.x <= z.x + z.w && b.y >= z.y && b.y <= z.y + z.h;
      if (nd === 'cargo') { for (const o of sim.objs) if (o.kind === 'cargo' && inZ(o) && (!z.cargo || o.tag === z.cargo)) n++; }   // a socket: it wants a cargo (or one with this tag) to sit in it
      else for (const p of P) {
        if (!inZ(p)) continue;
        if (nd === 'any' || (nd === 'P' && p.q >= 0.4 * p.m) || (nd === 'M' && p.q <= -0.4 * p.m) || (nd === 'D' && p.m >= 2.5)) n++;
      }
      z.cnt = n;
      const move = (back) => {
        for (const a of z.acts || []) for (const w of sim.walls) if (w.gate === a.gate) {
          const to = back ? (a.to === 'open' ? 'close' : a.to === 'close' ? 'open' : 'toggle') : a.to;
          w.open = to === 'open' ? true : to === 'close' ? false : !w.open; w.openT = 0;
        }
      };
      if (z.hold) {                                                        // a hold pad works only while enough is on it: leave it and the gate goes back (after a short grace)
        if (n >= need) { z.lowT = 0; if (!z.on) { z.on = true; z.fired = true; z.flash = 1; move(false); toast(sim, z.msg || 'Held: a gate moves while you stay'); } }
        else if (z.on) { z.lowT = (z.lowT || 0) + dt; if (z.lowT > 0.35) { z.on = false; move(true); toast(sim, z.offMsg || 'Let go: the gate moves back'); } }
        continue;
      }
      if (n >= need && z.armed !== false) {
        z.armed = false; z.fired = true; z.flash = 1; z.rearm = 0;
        move(false); ev(sim, { k: 'gate' });
        toast(sim, z.msg || 'Click: a gate moves');
      }
      if (n === 0) { z.rearm = (z.rearm || 0) + dt; if (z.rearm > 0.5) z.armed = true; } else z.rearm = 0;
    }
    // timed gates: a gate with `closeAfter` swings back to how it started that many seconds after it was moved
    for (const w of sim.walls) {
      if (!w.gate || !w.closeAfter) continue;
      if (!!w.open === !!w.startOpen) { w.openT = 0; continue; }
      w.openT = (w.openT || 0) + dt;
      if (w.openT >= w.closeAfter) { w.open = !!w.startOpen; w.openT = 0; toast(sim, 'A gate swings back'); }
    }

    // force zones push the swarm into a state while it stands in them
    for (const z of sim.zones) {
      if (z.kind !== 'force' || sim.state === z.to || !sim.unlocked.has(z.to)) continue;
      if (z.from && z.from.indexOf(sim.state) < 0) continue;
      if (zoneFrac(sim, z) < 0.5) continue;
      toast(sim, z.msg || ('The field forces you into ' + STATES[z.to].name));
      applyState(sim, z.to);
    }

    // charge relaxes toward the state's native charge, shedding heat
    for (const p of P) {
      const target = p.core ? 0 : (p.rogue ? STATES[p.rogue].q : st.q) * p.m, dq = target - p.q;
      if (Math.abs(dq) > 1e-6) { const ch = dq * (1 - Math.exp(-0.3 * dt)); p.q += ch; sim.T = Math.min(150, sim.T + 0.8 * Math.abs(ch) / Math.max(1, sim.M / 10)); }
    }

    // comfort band: excitation decays, overheating forces a transition or burns mass
    if (sim.T > st.band[1]) {
      if (st.over && sim.unlocked.has(st.over)) { toast(sim, st.name + ' overheats into ' + STATES[st.over].name); applyState(sim, st.over); }
      else { damage(sim, 0.05 * (sim.T - st.band[1]) * dt, 'burn'); if (!sim.overheatFlag) { sim.overheatFlag = true; toast(sim, 'Overheating! You are burning away'); } }
    } else sim.overheatFlag = false;
    if (sim.T < st.band[0] && st.under && sim.unlocked.has(st.under)) { toast(sim, st.name + ' decays into ' + STATES[st.under].name); applyState(sim, st.under); }

    // split particles that grew too big, drop dust
    const out = [];
    for (const p of sim.parts) {
      if (p.m < 0.1 * STATES[sim.state].unit) { sim.lost += p.m; continue; }
      if (p.m > 1.6 * STATES[sim.state].unit) {
        const a = sim.rng() * TAU, o = rad(p.m) * 0.4;
        out.push({ id: sim.nextId++, x: p.x + Math.cos(a) * o, y: p.y + Math.sin(a) * o, vx: p.vx, vy: p.vy, m: p.m / 2, q: p.q / 2, ax: 0, ay: 0, rogue: p.rogue });
        p.x -= Math.cos(a) * o; p.y -= Math.sin(a) * o; p.m /= 2; p.q /= 2;
      }
      out.push(p);
    }
    sim.parts = out;
    updateStats(sim);

    // turrets fire polarity bolts at the swarm while they are on screen; feed one opposite charge to silence it
    for (const o of sim.objs) {
      if (!o.rate) continue;
      o.dormant = Math.abs(o.q) < 0.5;
      if (o.dormant || sim.M <= 0) continue;
      if (sim.scroll && (o.y < sim.bottom - sim.view - 40 || o.y > sim.bottom + 40)) continue;
      if (o.cool == null) o.cool = o.rate * (0.3 + sim.rng() * 0.7);
      o.cool -= dt;
      if (o.cool > 0) continue;
      o.cool = o.rate;
      // alpha bolts are uncharged and fast (charge cannot deflect or absorb them); 'alt' turrets alternate polarity
      const sp = (o.speed || 300) * (o.alpha ? 1.4 : 1), tt = Math.hypot(sim.cx - o.x, sim.cy - o.y) / sp;
      let avx = 0, avy = 0; for (const p of sim.parts) { avx += p.vx; avy += p.vy; } avx /= Math.max(1, sim.parts.length); avy /= Math.max(1, sim.parts.length);
      const dx = sim.cx + avx * tt * 0.7 - o.x, dy = sim.cy + avy * tt * 0.7 - o.y, base = Math.atan2(dy, dx), n = o.fan || 1;
      o.flip = o.alt ? !o.flip : false;
      const bq = o.alpha ? 0 : (o.q > 0 ? 1 : -1) * (o.flip ? -1 : 1);
      for (let k = 0; k < n; k++) {
        const a = base + (k - (n - 1) / 2) * 0.28;
        addObj(sim, { kind: 'bolt', owner: 'enemy', to: o.to, heat: o.boltHeat, q: bq, x: o.x + Math.cos(a) * (o.r + 6), y: o.y + Math.sin(a) * (o.r + 6), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp });
      }
    }

    // goal: every particle that reaches the exit is saved (it leaves the swarm and counts); save enough mass and the level is won. Lose too much and it cannot be won any more
    // radiation: hits a few charged particles at random (rate per second) and flips their charge. A hit particle keeps its new state on its own (a rogue):
    // it ignores your swipes, and fields, magnets and pads treat it by its own charge, so it tends to wander off. Dense has no charge to flip: it is immune.
    for (const z of sim.zones) {
      if (z.kind !== 'radiation') continue;
      const gOpen = z.gate ? !!(sim.walls.find((w) => w.gate === z.gate) || {}).open : false;
      if (z.gate && (z.when === 'open' ? !gOpen : gOpen)) continue;
      z.acc = (z.acc || 0) + (z.rate == null ? 3 : z.rate) * dt;
      while (z.acc >= 1) {
        z.acc -= 1;
        const cand = sim.parts.filter((p) => p.q !== 0 && p.m < 2.5 && !p.core && p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h);   // only light charged particles: heavy ones (Dense, Ion) shrug it off
        if (!cand.length) break;
        z.n = (z.n || 0) + 1;                                                   // its own random numbers (a hash of a hit counter), so copies of the sim (preview, solver, replays) agree with the real one
        const hsh = Math.abs(Math.sin((z.n + 1) * 12.9898 + (z.x + z.y) * 0.0131) * 43758.5453) % 1;
        const p = cand[Math.floor(hsh * cand.length)], to = p.q > 0 ? 'M' : 'P';
        p.q = STATES[to].q * p.m; p.qd = STATES[to].q; p.tq = null; p.oc = null; p.rogue = to === sim.state ? null : to;
        sim.hits = (sim.hits || 0) + 1; z.flash = 1; ev(sim, { k: 'hit', to });
        sim.fx.push({ ring: true, x: p.x, y: p.y, r0: 3, r1: 16, life: 0.35, max: 0.35, color: '#ffe680' });
        if (!z.told) { z.told = true; toast(sim, z.msg || 'Radiation: a hit particle flips its charge and goes its own way'); }
      }
    }
    // rogues come back when the swarm takes on their state while they are near the cloud
    for (const p of sim.parts) {
      if (!p.rogue || p.rogue !== sim.state || p.stray) continue;
      let touch = false;                                                       // ...and it must touch the cloud: a rogue that has drifted off is not won back by a swipe
      for (const b of sim.parts) if (b !== p && !b.rogue && (b.x - p.x) ** 2 + (b.y - p.y) ** 2 < (rad(b.m) + rad(p.m) + 14) ** 2) { touch = true; break; }
      if (touch) { p.rogue = null; p.qd = STATES[sim.state].q; sim.recaptured = (sim.recaptured || 0) + 1; ev(sim, { k: 'recapture' }); }
    }
    // cores: a fixed body you absorb by touching it; it joins the cloud as a particle of its own that grants states while it is with you.
    // Lose it (a drain, or it drifts off as a stray) and the states go: you drop back to the state's fallback. A swallowed core goes home after a while.
    for (let i = sim.objs.length - 1; i >= 0; i--) {
      const o = sim.objs[i]; if (o.kind !== 'core') continue;
      let hit = null; for (const p of sim.parts) if (!p.rogue && !p.core && (p.x - o.x) ** 2 + (p.y - o.y) ** 2 < (rad(p.m) + o.r + 4) ** 2) { hit = p; break; }
      if (!hit) continue;
      sim.objs.splice(i, 1);
      sim.parts.push({ id: sim.nextId++, x: o.x, y: o.y, vx: hit.vx, vy: hit.vy, m: o.m || 1, q: 0, ax: 0, ay: 0, core: o.grants.slice(), home: { x: o.x, y: o.y } });
      toast(sim, o.msg || 'A core: ' + o.grants.map((g) => STATES[g].name).join(', ') + ' is open while you carry it'); ev(sim, { k: 'core' });
    }
    for (const h of sim.coreHomes || []) if (h.back != null && sim.t >= h.back) { h.back = null; addObj(sim, { kind: 'core', x: h.x, y: h.y, r: h.r, m: h.m, grants: h.grants.slice(), tag: h.tag }); ev(sim, { k: 'corehome' }); }
    sim.granted = grantedStates(sim);
    if (!sim.unlocked.has(sim.state) && !sim.granted.has(sim.state) && sim.status === 'play') {   // the body that gave you this state is gone
      const st0 = STATES[sim.state], fb = st0.fallback && (sim.unlocked.has(st0.fallback) || sim.granted.has(st0.fallback)) ? st0.fallback : [...sim.unlocked][0];
      toast(sim, 'Lost the core: back to ' + STATES[fb].name); ev(sim, { k: 'lostcore' });
      applyState(sim, fb, false); ev(sim, { k: 'switch', from: '?', to: fb, forced: true });
    }
    // resonators keep time: a tick every beat (for the sound and the pulse); a streak that has gone too long without an on-beat swipe dies away
    for (const z of sim.zones) {
      if (z.kind !== 'resonator') continue;
      const beat = z.beat || 1.5, k = Math.floor(sim.t / beat + 1e-9);
      if (z.tick !== k) {
        z.tick = k; z.pulse = 1;
        const near = Math.max(0, Math.abs(sim.cx - (z.x + z.w / 2)) - z.w / 2) + Math.max(0, Math.abs(sim.cy - (z.y + z.h / 2)) - z.h / 2);
        if (near < 500) ev(sim, { k: 'beat', zone: sim.zones.indexOf(z), inside: near === 0, streak: z.streak || 0, need: z.need || 4, done: !!z.done });
      }
      z.pulse = Math.max(0, (z.pulse || 0) - dt * 2.5);
      if (z.streak && z.lastK != null && sim.t / beat - z.lastK > (z.maxGap || 2) + 0.5) { z.streak = 0; z.lastK = null; if (!z.done) ev(sim, { k: 'reso', ok: false, streak: 0, need: z.need || 4, zone: sim.zones.indexOf(z), lapsed: true }); }
    }
    // sources: a reservoir that gives particles to a swarm passing it in the right state (only the cloud, not strays). They come out in your state, next to your particles.
    for (const z of sim.zones) {
      if (z.kind !== 'source') continue;
      if (z.res == null) z.res = z.amount == null ? CFG.SOURCE_AMOUNT : z.amount;
      if (z.regen) z.res = Math.min(z.amount == null ? CFG.SOURCE_AMOUNT : z.amount, z.res + z.regen * dt);
      const inside = sim.parts.filter((p) => !p.stray && p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h);
      z.active = inside.length > 0 && sim.state === z.feeds && z.res > 0.05;
      if (!z.active) { z.acc = 0; continue; }
      const unit = STATES[sim.state].unit;
      z.acc = (z.acc || 0) + (z.rate == null ? CFG.SOURCE_RATE : z.rate) * dt;
      while (z.acc >= unit && z.res >= unit * 0.999) {
        const b = inside[Math.floor(sim.rng() * inside.length)], a = sim.rng() * TAU, r = rad(b.m) * 2 + 2;
        sim.parts.push({ id: sim.nextId++, x: b.x + Math.cos(a) * r, y: b.y + Math.sin(a) * r, vx: b.vx, vy: b.vy, m: unit, q: STATES[sim.state].q * unit, ax: 0, ay: 0 });
        z.acc -= unit; z.res -= unit; z.flash = 1; sim.gained = (sim.gained || 0) + unit; ev(sim, { k: 'source', st: sim.state });
        sim.fx.push({ ring: true, x: b.x, y: b.y, r0: 4, r1: 18, life: 0.4, max: 0.4, color: '#6dffb0' });
      }
      if (!z.toldOnce) { z.toldOnce = true; toast(sim, z.msg || 'A source: it feeds you while you pass it as ' + STATES[z.feeds].name); }
    }
    const need = sim.need || Math.max(1, sim.level.needMass || 0);
    for (const z of sim.zones) {
      if (z.kind === 'drain') {
        // a drain swallows what reaches it, but it fills up: a full drain eats nothing until it has emptied a little. It also keeps the charge it swallowed
        // (both drain away over time), so a drain fed with Minus pushes the next Minus particles away, and one big Dense particle plugs it at once.
        // a cargo that drifts into a drain is swallowed and plugs it for good: it eats nothing any more (drop a stone in, and the way is safe)
        if (!z.plugged) for (let i = sim.objs.length - 1; i >= 0; i--) {
          const o = sim.objs[i]; if (o.kind !== 'cargo' || o.floats || o.x < z.x || o.x > z.x + z.w || o.y < z.y || o.y > z.y + z.h) continue;
          sim.objs.splice(i, 1); z.plugged = { q: o.q, r: o.r, tag: o.tag }; z.flash = 1;
          toast(sim, z.plugMsg || 'Plugged: that drain is shut'); ev(sim, { k: 'plug' }); break;
        }
        if (z.plugged) continue;
        const cap = z.cap == null ? CFG.DRAIN_CAP : z.cap, leak = Math.exp(-(z.leak == null ? CFG.DRAIN_LEAK : z.leak) * dt);
        z.fill = (z.fill || 0) * leak; z.q = (z.q || 0) * leak;
        for (let i = sim.parts.length - 1; i >= 0; i--) {
          const p = sim.parts[i]; if (p.x < z.x || p.x > z.x + z.w || p.y < z.y || p.y > z.y + z.h) continue;
          if (!drainEats(z, p)) continue;                                                 // a drain only swallows some states: by default small particles, so Dense passes over it
          if (cap > 0 && z.fill + p.m > cap + 0.5) { z.fullT = sim.t; continue; }           // full (or this particle no longer fits): it passes over
          z.fill += p.m; z.q += p.q; z.flash = 1; ev(sim, { k: 'drain' });
          if (p.core) coreLost(sim, p);
          sim.drained = (sim.drained || 0) + p.m; sim.parts.splice(i, 1);
          for (let k = 0; k < 3; k++) sim.fx.push({ x: p.x, y: p.y, vx: (sim.rng() - 0.5) * 60, vy: 20 + sim.rng() * 40, life: 0.6, max: 0.6, color: '#ff6a55' });
        }
        continue;
      }
      if (z.kind !== 'goal') continue;
      for (let i = sim.parts.length - 1; i >= 0; i--) {
        const p = sim.parts[i];
        if (p.x < z.x || p.x > z.x + z.w || p.y < z.y || p.y > z.y + z.h) continue;
        sim.saved += p.m; sim.parts.splice(i, 1); const zi = sim.zones.indexOf(z); sim.savedBy[zi] = (sim.savedBy[zi] || 0) + p.m;
        for (let k = 0; k < 3; k++) sim.fx.push({ x: p.x, y: p.y, vx: (sim.rng() - 0.5) * 80, vy: -40 - sim.rng() * 60, life: 0.6, max: 0.6, color: '#6dffb0' });
      }
    }
    if (sim.status === 'play') {
      updateStats(sim);
      if (sim.saved >= need && sim.hold) { if (!sim.ready) { sim.ready = true; sim.readyT = sim.t; ev(sim, { k: 'ready' }); } }   // a run: the read-out stays open for stragglers
      else if (sim.saved >= need) { sim.status = 'won'; toast(sim, 'Level complete'); ev(sim, { k: 'won' }); }
      else if (sim.M + sim.saved + sourcesLeft(sim, need) < need) { sim.status = 'dead'; ev(sim, { k: 'lost' }); toast(sim, 'Too few made it: ' + sim.saved.toFixed(0) + ' saved, ' + need + ' needed'); }
    }
  }

  // a run: close the read-out port. You go on through the exit most of you reached (its `to` names the next chamber), with what you saved, in your state.
  function closePort(sim) {
    let best = -1, bm = -1;
    for (const k of Object.keys(sim.savedBy)) if (sim.savedBy[k] > bm) { bm = sim.savedBy[k]; best = +k; }
    const z = sim.zones[best];
    sim.status = 'won'; ev(sim, { k: 'won' });
    return { to: z && z.to != null ? z.to : null, mass: sim.saved, state: sim.state, exit: z ? z.label || null : null };
  }
  // mass the sources can still give you: it counts towards what can still be saved (a source that refills can always give more, while there is a swarm to feed)
  function sourcesLeft(sim, need) {
    let m = 0;
    for (const z of sim.zones) if (z.kind === 'source') { if (z.regen && sim.M >= CFG.MIN_MASS) return need; m += z.res == null ? (z.amount == null ? CFG.SOURCE_AMOUNT : z.amount) : z.res; }
    return sim.M >= CFG.MIN_MASS ? m : 0;
  }
  // ---- look-ahead: copy a sim (cheaply) and run it forward. Used for the path preview and by the solver in the tests.
  // The water at a point: a river runs along a centre line from (x1,y1) to (x2,y2), `width` wide, fastest in the middle (w=1 at the centre, 0.3 at the edge).
  // Where streams overlap the one whose centre line is nearer wins, so a fork really divides a swarm. A stream with `for` is the lane of heavy (Dense) or of light particles: particles of the other kind get weaker water from it, so at a fork they pick the other stream.
  // Returns null outside every stream, else {vx, vy, w}. `streams` are the active stream zones.
  // A stream with `pts` is a bent river: a polyline (the builder rounds its corners into short pieces). Its pieces are joined, so a bend has no pocket of still water.
  // The result also says how far off the centre line the point is (`off`, 0 at the centre, 1 at the edge) and which way the centre is (nx, ny).
  function nearestOnStream(z, x, y) {
    const P = z.pts;
    if (!P) {                                                                // a straight stream ends flat at both ends
      const dx = z.x2 - z.x1, dy = z.y2 - z.y1, L2 = dx * dx + dy * dy; if (!L2) return null;
      const t = ((x - z.x1) * dx + (y - z.y1) * dy) / L2; if (t < 0 || t > 1) return null;
      const L = Math.sqrt(L2); return { d: Math.hypot(x - (z.x1 + dx * t), y - (z.y1 + dy * t)), cx: z.x1 + dx * t, cy: z.y1 + dy * t, tx: dx / L, ty: dy / L };
    }
    // a bent stream: its pieces (and a box around it, widened by its half width) are worked out once and kept on the stream, which never moves
    let G = z._geo;
    if (!G || G.P !== P) {
      const n = P.length, seg = new Float64Array(n * 5), hw = (z.width || 0) / 2 + 1;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < n; i++) { x0 = Math.min(x0, P[i][0]); y0 = Math.min(y0, P[i][1]); x1 = Math.max(x1, P[i][0]); y1 = Math.max(y1, P[i][1]); }
      for (let i = 1; i < n; i++) { const dx = P[i][0] - P[i - 1][0], dy = P[i][1] - P[i - 1][1], L2 = dx * dx + dy * dy; seg.set([P[i - 1][0], P[i - 1][1], dx, dy, L2], i * 5); }
      G = z._geo = { P, seg, x0: x0 - hw, y0: y0 - hw, x1: x1 + hw, y1: y1 + hw };
    }
    if (x < G.x0 || x > G.x1 || y < G.y0 || y > G.y1) return null;          // nowhere near it (callers only care within half the width)
    const sg = G.seg, last = P.length - 1;
    let bd = Infinity, bi = -1, bqx = 0, bqy = 0;
    for (let i = 1; i <= last; i++) {
      const o = i * 5, L2 = sg[o + 4]; if (!L2) continue;
      const ax = sg[o], ay = sg[o + 1], dx = sg[o + 2], dy = sg[o + 3];
      let t = ((x - ax) * dx + (y - ay) * dy) / L2;
      if ((t < 0 && i === 1) || (t > 1 && i === last)) continue;             // ...but a bent one is open only at its two ends
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = ax + dx * t, qy = ay + dy * t, ex = x - qx, ey = y - qy, d2 = ex * ex + ey * ey;
      if (d2 < bd) { bd = d2; bi = i; bqx = qx; bqy = qy; }
    }
    if (bi < 0) return null;
    const o = bi * 5, L = Math.sqrt(sg[o + 4]);
    return { d: Math.sqrt(bd), cx: bqx, cy: bqy, tx: sg[o + 2] / L, ty: sg[o + 3] / L };
  }
  function streamVelocity(streams, x, y, m) {
    let bw = 0, vx = 0, vy = 0, nx = 0, ny = 0, off = 0, center = null;
    for (const z of streams) {
      const n = nearestOnStream(z, x, y), half = z.width / 2; if (!n || n.d >= half) continue;
      const wrong = m != null && (z.for === 'heavy' ? m < 2.5 : z.for === 'light' ? m >= 2.5 : false);
      const r = n.d / half, w = (1 - 0.7 * r * r) * (wrong ? (z.other == null ? 0.4 : z.other) : 1);   // a lane for heavy (or light) particles: others only use it when nothing better is near, so a fork sorts by weight; `other` sets how much they still get
      if (w > bw) {
        bw = w; const sp = (z.speed == null ? 120 : z.speed) * w; vx = sp * n.tx; vy = sp * n.ty;
        off = r; center = z.center == null ? null : z.center;
        if (n.d > 1e-6) { nx = (n.cx - x) / n.d; ny = (n.cy - y) / n.d; } else { nx = 0; ny = 0; }
      }
    }
    return bw > 0 ? { vx, vy, w: bw, nx, ny, off, center } : null;
  }
  // the active streams of a sim right now (gates decide)
  function activeStreams(sim) {
    const open = {}; for (const w of sim.walls) if (w.gate) open[w.gate] = !!w.open;
    return sim.zones.filter((z) => z.kind === 'stream' && (!z.gate || (z.when === 'open' ? !!open[z.gate] : !open[z.gate])));
  }

  function cloneSim(sim) {
    const c = Object.assign({}, sim);
    c.rng = mulberry32(12345);
    c.parts = sim.parts.map((p) => Object.assign({}, p));
    c.objs = sim.objs.map((o) => Object.assign({}, o));
    c.coreHomes = (sim.coreHomes || []).map((h) => Object.assign({}, h)); c.granted = new Set(sim.granted || []);
    c.walls = sim.walls.map((w) => Object.assign({}, w, w.filter ? { filter: Object.assign({}, w.filter) } : {}));
    c.zones = sim.zones.map((z) => (z.kind === 'switch' || z.kind === 'drain' || z.kind === 'source' || z.kind === 'resonator' || z.kind === 'radiation' ? Object.assign({}, z) : z)); c.wells = sim.wells.slice();   // pads and drains change while you play
    c.fx = []; c.toasts = []; c.events = []; c.input = Object.assign({}, sim.input);
    return c;
  }
  // centroid path over the next `secs` seconds; `edge` (index into availableEdges) switches state first, undefined keeps the state
  function predict(sim, secs, edge, every) {
    const c = cloneSim(sim); if (edge != null) transition(c, edge, false);
    const pts = [{ x: c.cx, y: c.cy, t: 0 }], dt = 1 / 30; every = every || 0.2; let nx = every;
    for (let t = 0; t < secs && c.status === 'play'; t += dt) {
      step(c, dt); if (t + dt >= nx) { pts.push({ x: c.cx, y: c.cy, t: t + dt }); nx += every; }
    }
    pts.status = c.status; pts.sim = c;
    return pts;
  }

  const api = { inWall, wallHit, closePort, plateSign, grantedStates, grantable, drainEats, streamVelocity, nearestOnStream, activeStreams, cloneSim, predict, CFG, STATES, createSim, step, transition, eject, availableEdges, edgeKeys, LAYOUT, rad, addObj, applyState, regroup, passes, describeFilter };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Quanta = Object.assign(root.Quanta || {}, { sim: api });
})(typeof window !== 'undefined' ? window : globalThis);
