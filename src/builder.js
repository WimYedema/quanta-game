/* Quanta — level building blocks, shared by the built-in levels and the level editor.
 * compile(spec) turns a simple editable description (a list of items) into a level the game can run. */
(function (root) {
  'use strict';
  const W = 640;                       // width of every scrolling level

  function box(w, h) {
    return [
      { x: -40, y: -40, w: w + 80, h: 40 }, { x: -40, y: h, w: w + 80, h: 40 },
      { x: -40, y: 0, w: 40, h: h, side: true }, { x: w, y: 0, w: 40, h: h, side: true },
    ];
  }
  // a horizontal wall across the whole width with gaps; a gap may carry a membrane filter
  function row(y, gaps, opts) {
    const h = (opts && opts.h) || 30, kind = opts && opts.kind, Wd = (opts && opts.width) || W, out = [];
    let x = 0;
    for (const g of gaps) {
      if (g.x0 > x) out.push({ x, y, w: g.x0 - x, h, kind });
      if (g.filter) out.push({ x: g.x0, y, w: g.x1 - g.x0, h, kind: 'membrane', filter: g.filter, shootable: g.shootable });
      x = g.x1;
    }
    if (x < Wd) out.push({ x, y, w: Wd - x, h, kind });
    return out;
  }
  // a row whose gap slides sideways: two bars (and an optional membrane in the gap) that share one track
  function movingRow(y, c0, gap, amp, period, phase, filter) {
    const tr = { kind: 'sine', amp, period, phase }, out = [];
    out.push({ x: c0 - gap / 2 - 700, y, w: 700, h: 30, track: tr, row: y }, { x: c0 + gap / 2, y, w: 700, h: 30, track: tr, row: y });
    if (filter) out.push({ x: c0 - gap / 2, y, w: gap, h: 30, kind: 'membrane', filter, track: tr, row: y });
    return out;
  }
  const goalTop = { kind: 'goal', x: 0, y: 0, w: W, h: 120 };

  // ---------------------------------------------------------------- editable items
  const STATES_ALL = ['N', 'P', 'M', 'D', 'I', 'H'];
  const FILTERS = {
    none: null, plus: { kind: 'plus' }, plusblock: { kind: 'plus', mode: 'block' }, minus: { kind: 'minus' },
    heavy: { kind: 'heavy', value: 2.5 }, charged: { kind: 'charged' }, sieve: { kind: 'fits', value: 9 },
  };
  const FILTER_OPTIONS = [['none', 'open'], ['plus', 'Plus only'], ['minus', 'Minus only'], ['heavy', 'Dense only'], ['plusblock', 'anything but Plus'], ['charged', 'charged only (Plus or Minus)'], ['sieve', 'a sieve: only small particles (not Dense, not Ion)']];
  const DIRS = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1] };
  const DIR_OPTIONS = [['right', 'right →'], ['left', 'left ←'], ['up', 'up ↑'], ['down', 'down ↓']];

  // schema: what the editor shows for every item type (key, label, kind, default, extras)
  const ITEMS = {
    row: { label: 'Wall row with gap(s)', fields: [
      { k: 'y', l: 'y', t: 'num', d: 1000 }, { k: 'x0', l: 'gap from x', t: 'num', d: 200 }, { k: 'x1', l: 'gap to x', t: 'num', d: 440 },
      { k: 'filter', l: 'gap is', t: 'sel', d: 'none', o: FILTER_OPTIONS },
      { k: 'sx0', l: 'wall spans from x', t: 'num', d: 0 }, { k: 'sx1', l: 'wall spans to x', t: 'num', d: 640 },
      { k: 'x0b', l: '2nd gap from x (0 = none)', t: 'num', d: 0 }, { k: 'x1b', l: '2nd gap to x', t: 'num', d: 0 }, { k: 'filterb', l: '2nd gap is', t: 'sel', d: 'none', o: FILTER_OPTIONS },
      { k: 'charge', l: 'wall charge (a plate)', t: 'sel', d: 'none', o: [['none', 'none'], ['plus', '+ (pushes Plus away)'], ['minus', '− (pushes Minus away)']] }, { k: 'flips', l: 'flips charge every (s), 0 = never', t: 'num', d: 0 }] },
    vwall: { label: 'Vertical wall (tunnel side)', fields: [
      { k: 'x', l: 'x', t: 'num', d: 320 }, { k: 'y', l: 'y (top)', t: 'num', d: 1000 }, { k: 'h', l: 'height', t: 'num', d: 400 }, { k: 'w', l: 'thickness', t: 'num', d: 30 }, { k: 'q', l: 'charge (+ repels Plus, − repels Minus)', t: 'num', d: 0 },
      { k: 'filter', l: 'wall is', t: 'sel', d: 'none', o: [['none', 'solid'], ['plus', 'door: Plus only'], ['minus', 'door: Minus only'], ['heavy', 'door: Dense only'], ['sieve', 'a sieve: only small particles']] },
      { k: 'charge', l: 'wall charge (a plate)', t: 'sel', d: 'none', o: [['none', 'none'], ['plus', '+ (pushes Plus away)'], ['minus', '− (pushes Minus away)']] }, { k: 'flips', l: 'flips charge every (s), 0 = never', t: 'num', d: 0 }] },
    movingrow: { label: 'Moving gap', fields: [
      { k: 'y', l: 'y', t: 'num', d: 1000 }, { k: 'center', l: 'centre x', t: 'num', d: 320 }, { k: 'gap', l: 'gap width', t: 'num', d: 200 }, { k: 'amp', l: 'swing', t: 'num', d: 150 },
      { k: 'period', l: 'period (s)', t: 'num', d: 5 }, { k: 'phase', l: 'phase', t: 'num', d: 0 }, { k: 'filter', l: 'gap is', t: 'sel', d: 'none', o: FILTER_OPTIONS }] },
    field: { label: 'Field (pushes Plus, pulls Minus)', fields: [
      { k: 'x', l: 'from x', t: 'num', d: 0 }, { k: 'y', l: 'y (top)', t: 'num', d: 1000 }, { k: 'w', l: 'width', t: 'num', d: 640 }, { k: 'h', l: 'height', t: 'num', d: 300 },
      { k: 'dir', l: 'Plus is pushed', t: 'sel', d: 'right', o: DIR_OPTIONS }, { k: 'strength', l: 'strength (0.2 gentle, 0.6 strong)', t: 'num', d: 0.5 },
      { k: 'gate', l: 'on depending on gate', t: 'sel', d: '', o: [['', '(always)'], ['a', 'A (amber)'], ['b', 'B (green)'], ['c', 'C (cyan)'], ['d', 'D (pink)']] }, { k: 'when', l: '...while that gate is', t: 'sel', d: 'closed', o: [['closed', 'closed'], ['open', 'open']] }] },
    drain: { label: 'Drain (swallows particles until it is full)', fields: [
      { k: 'x', l: 'from x', t: 'num', d: 320 }, { k: 'y', l: 'y (top)', t: 'num', d: 360 }, { k: 'w', l: 'width', t: 'num', d: 40 }, { k: 'h', l: 'height', t: 'num', d: 60 },
      { k: 'cap', l: 'holds (mass) before it is full, 0 = bottomless', t: 'num', d: 6 }, { k: 'leak', l: 'empties at (per s)', t: 'num', d: 0.25 },
      { k: 'eats', l: 'swallows', t: 'sel', d: 'small', o: [['small', 'small particles (Dense passes)'], ['plus', 'Plus only'], ['minus', 'Minus only'], ['charged', 'Plus and Minus'], ['all', 'everything']] }] },
    exit: { label: 'Exit', fields: [
      { k: 'x', l: 'from x', t: 'num', d: 0 }, { k: 'y', l: 'y (top)', t: 'num', d: 0 }, { k: 'w', l: 'width', t: 'num', d: 640 }, { k: 'h', l: 'height', t: 'num', d: 120 },
      { k: 'to', l: 'in a run: leads to chamber (name; empty = the next one)', t: 'text', d: '' }, { k: 'label', l: 'name of this exit', t: 'text', d: '' }] },
  };
  const GATE_IDS = [['a', 'A (amber)'], ['b', 'B (green)'], ['c', 'C (cyan)'], ['d', 'D (pink)']];
  const GATE_COLORS = { a: '#ffd36b', b: '#6dffb0', c: '#6fe0ff', d: '#ff8ad8' };
  ITEMS.gate = { label: 'Gate (a wall a switch can open)', fields: [
    { k: 'x', l: 'from x', t: 'num', d: 300 }, { k: 'y', l: 'y (top)', t: 'num', d: 1000 }, { k: 'w', l: 'width', t: 'num', d: 30 }, { k: 'h', l: 'height', t: 'num', d: 250 },
    { k: 'id', l: 'gate', t: 'sel', d: 'a', o: GATE_IDS }, { k: 'open', l: 'starts', t: 'sel', d: 'closed', o: [['closed', 'closed'], ['open', 'open']] },
    { k: 'flow', l: 'while shut, a current pushes you', t: 'sel', d: 'none', o: [['none', 'nowhere'], ['left', 'left'], ['right', 'right'], ['up', 'up'], ['down', 'down']] },
    { k: 'reach', l: 'current reaches (px)', t: 'num', d: 220 }, { k: 'fstrength', l: 'current strength', t: 'num', d: 0.8 },
    { k: 'closeAfter', l: 'swings back after (s), 0 = stays', t: 'num', d: 0 }] };
  ITEMS.stream = { label: 'Stream (a river: carries you along, you steer inside it)', fields: [
    { k: 'x1', l: 'from x', t: 'num', d: 320 }, { k: 'y1', l: 'from y', t: 'num', d: 1900 }, { k: 'x2', l: 'to x', t: 'num', d: 320 }, { k: 'y2', l: 'to y', t: 'num', d: 1500 },
    { k: 'via', l: 'bends through (x,y x,y ...)', t: 'text', d: '' }, { k: 'round', l: 'corner radius', t: 'num', d: 120 },
    { k: 'width', l: 'width', t: 'num', d: 180 }, { k: 'speed', l: 'speed (px/s)', t: 'num', d: 130 },
    { k: 'for', l: 'lane for', t: 'sel', d: 'all', o: [['all', 'everything'], ['heavy', 'heavy (Dense) particles: they prefer it at a fork'], ['light', 'light particles: they prefer it at a fork']] },
    { k: 'other', l: 'the other kind still gets (0..1)', t: 'num', d: 0.4 },
    { k: 'gate', l: 'runs depending on gate', t: 'sel', d: '', o: [['', '(always)']].concat(GATE_IDS) }, { k: 'when', l: '...while that gate is', t: 'sel', d: 'closed', o: [['closed', 'closed'], ['open', 'open']] }] };
  ITEMS.current = { label: 'Current (drags everything, heavy ones resist)', fields: [
    { k: 'x', l: 'from x', t: 'num', d: 0 }, { k: 'y', l: 'y (top)', t: 'num', d: 1000 }, { k: 'w', l: 'width', t: 'num', d: 640 }, { k: 'h', l: 'height', t: 'num', d: 300 },
    { k: 'dir', l: 'flows', t: 'sel', d: 'right', o: [['right', 'right'], ['left', 'left'], ['up', 'up'], ['down', 'down']] }, { k: 'strength', l: 'strength', t: 'num', d: 0.25 }] };
  ITEMS.switch = { label: 'Switch pad (touch it with the right charge)', fields: [
    { k: 'x', l: 'from x', t: 'num', d: 0 }, { k: 'y', l: 'y (top)', t: 'num', d: 1000 }, { k: 'w', l: 'width', t: 'num', d: 44 }, { k: 'h', l: 'height', t: 'num', d: 250 },
    { k: 'needs', l: 'reacts to', t: 'sel', d: 'M', o: [['M', 'Minus particles'], ['P', 'Plus particles'], ['D', 'Dense particles'], ['any', 'any particles'], ['cargo', 'a cargo (a socket)']] },
    { k: 'need', l: 'how many particles', t: 'num', d: 4 }, { k: 'ncargo', l: 'socket: how many cargo', t: 'num', d: 1 }, { k: 'cargo', l: 'socket: only cargo tagged (empty = any)', t: 'text', d: '' },
    { k: 'hold', l: 'works', t: 'sel', d: 'latch', o: [['latch', 'once (it stays moved)'], ['hold', 'only while held (moves back when left)']] },
    { k: 'id', l: 'moves gate', t: 'sel', d: 'a', o: GATE_IDS }, { k: 'id2', l: 'and also gate', t: 'sel', d: '', o: [['', '(none)']].concat(GATE_IDS) },
    { k: 'act', l: 'it', t: 'sel', d: 'open', o: [['open', 'opens them'], ['close', 'closes them'], ['toggle', 'flips them (railway points)']] }] };
  ITEMS.magnet = { label: 'Magnet (moving charges curve: Plus one way, Minus the other)', fields: [
    { k: 'x', l: 'from x', t: 'num', d: 0 }, { k: 'y', l: 'y (top)', t: 'num', d: 1000 }, { k: 'w', l: 'width', t: 'num', d: 640 }, { k: 'h', l: 'height', t: 'num', d: 300 },
    { k: 'strength', l: 'strength (+: Plus curves clockwise, -: anticlockwise)', t: 'num', d: 1 },
    { k: 'gate', l: 'on depending on gate', t: 'sel', d: '', o: [['', '(always)']].concat(GATE_IDS) }, { k: 'when', l: '...while that gate is', t: 'sel', d: 'closed', o: [['closed', 'closed'], ['open', 'open']] }] };
  ITEMS.source = { label: 'Source (feeds you while you pass it in one state)', fields: [
    { k: 'x', l: 'from x', t: 'num', d: 0 }, { k: 'y', l: 'y (top)', t: 'num', d: 1000 }, { k: 'w', l: 'width', t: 'num', d: 120 }, { k: 'h', l: 'height', t: 'num', d: 120 },
    { k: 'feeds', l: 'feeds', t: 'sel', d: 'M', o: [['M', 'Minus'], ['P', 'Plus'], ['D', 'Dense']] },
    { k: 'amount', l: 'holds (mass)', t: 'num', d: 8 }, { k: 'rate', l: 'gives (mass per s)', t: 'num', d: 4 }, { k: 'regen', l: 'refills (mass per s)', t: 'num', d: 0 }] };
  ITEMS.resonator = { label: 'Resonator (swipe Plus/Minus on its beat to open a gate)', fields: [
    { k: 'x', l: 'from x', t: 'num', d: 0 }, { k: 'y', l: 'y (top)', t: 'num', d: 1000 }, { k: 'w', l: 'width', t: 'num', d: 640 }, { k: 'h', l: 'height', t: 'num', d: 500 },
    { k: 'beat', l: 'beat (s)', t: 'num', d: 1.5 }, { k: 'need', l: 'swipes on the beat in a row', t: 'num', d: 4 }, { k: 'tol', l: 'how close to the beat (s)', t: 'num', d: 0.3 },
    { k: 'maxGap', l: 'may skip beats (1 = every beat)', t: 'num', d: 2 },
    { k: 'id', l: 'moves gate', t: 'sel', d: 'a', o: GATE_IDS }, { k: 'act', l: 'it', t: 'sel', d: 'open', o: [['open', 'opens it'], ['close', 'closes it'], ['toggle', 'flips it']] }] };
  ITEMS.radiation = { label: 'Radiation (flips the charge of a few particles)', fields: [
    { k: 'x', l: 'from x', t: 'num', d: 0 }, { k: 'y', l: 'y (top)', t: 'num', d: 1000 }, { k: 'w', l: 'width', t: 'num', d: 640 }, { k: 'h', l: 'height', t: 'num', d: 300 },
    { k: 'rate', l: 'hits per second', t: 'num', d: 3 },
    { k: 'gate', l: 'on depending on gate', t: 'sel', d: '', o: [['', '(always)']].concat(GATE_IDS) }, { k: 'when', l: '...while that gate is', t: 'sel', d: 'closed', o: [['closed', 'closed'], ['open', 'open']] }] };
  ITEMS.cargo = { label: 'Cargo (a body you push with your charge or weight)', fields: [
    { k: 'x', l: 'x', t: 'num', d: 320 }, { k: 'y', l: 'y', t: 'num', d: 1000 },
    { k: 'q', l: 'charge (+ is pushed by Plus, pulled by Minus)', t: 'num', d: 2 }, { k: 'm', l: 'mass', t: 'num', d: 3 }, { k: 'r', l: 'radius', t: 'num', d: 16 },
    { k: 'chargeable', l: 'takes charge from what touches it', t: 'sel', d: 'no', o: [['no', 'no (keeps its charge)'], ['yes', 'yes']] },
    { k: 'tag', l: 'tag (for sockets)', t: 'text', d: '' },
    { k: 'floats', l: 'over a drain it', t: 'sel', d: 'sinks', o: [['sinks', 'sinks in and plugs it (a stone)'], ['floats', 'floats over it (a buoy)']] },
    { k: 'sail', l: 'rides the water (1 = like you, up to 2 = runs ahead of you)', t: 'num', d: 1 },
    { k: 'grants', l: 'while it is near your cloud, it opens', t: 'sel', d: '', o: [['', '(nothing)'], ['I', 'Ion (heavy and Plus)'], ['D', 'Dense'], ['P', 'Plus'], ['M', 'Minus']] }] };
  ITEMS.core = { label: 'Core (absorb it: it opens a state while you carry it)', fields: [
    { k: 'x', l: 'x', t: 'num', d: 320 }, { k: 'y', l: 'y', t: 'num', d: 1000 },
    { k: 'grants', l: 'opens', t: 'sel', d: 'I', o: [['I', 'Ion (heavy and Plus)'], ['D', 'Dense'], ['P', 'Plus'], ['M', 'Minus']] }] };
  const SETTINGS = [
    { k: 'name', l: 'name', t: 'text', d: 'My level' }, { k: 'hint', l: 'hint (shown at the start)', t: 'area', d: '' },
    { k: 'length', l: 'length (px)', t: 'num', d: 2000 }, { k: 'width', l: 'width (px; wider than 640 scrolls sideways)', t: 'num', d: 640 },
    { k: 'head', l: 'start height above the bottom', t: 'num', d: 80 }, { k: 'startX', l: 'start x', t: 'num', d: 70 }, { k: 'startY', l: 'start y (0 = use the height above the bottom)', t: 'num', d: 0 },
    { k: 'startMass', l: 'start mass', t: 'num', d: 22 }, { k: 'needMass', l: 'mass to save at the exit', t: 'num', d: 10 },
  ];
  const defaults = (type) => { const o = { type }; for (const f of ITEMS[type].fields) o[f.k] = f.d; return o; };
  const newSpec = () => { const sp = { states: ['P', 'M', 'D'], items: [] }; for (const f of SETTINGS) sp[f.k] = f.d; return sp; };

  // "x,y x,y" (or an array of [x, y]) -> [[x, y], ...]
  function parsePts(v) {
    if (Array.isArray(v)) return v.filter((p) => Array.isArray(p) && Number.isFinite(+p[0]) && Number.isFinite(+p[1])).map((p) => [+p[0], +p[1]]);
    if (!v) return [];
    const n = String(v).match(/-?\d+(\.\d+)?/g) || [], out = [];
    for (let i = 0; i + 1 < n.length; i += 2) out.push([+n[i], +n[i + 1]]);
    return out;
  }
  // round the corners of a polyline: each inner corner becomes a curve of short pieces (radius r, at most half of either leg)
  function rounded(pts, r) {
    if (pts.length < 3 || r <= 0) return pts;
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1], b = pts[i], c = pts[i + 1], l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
      const rr = Math.min(r, l1 / 2, l2 / 2); if (rr < 1) { out.push(b); continue; }
      const p0 = [b[0] + (a[0] - b[0]) * rr / l1, b[1] + (a[1] - b[1]) * rr / l1], p2 = [b[0] + (c[0] - b[0]) * rr / l2, b[1] + (c[1] - b[1]) * rr / l2];
      for (let k = 0; k <= 8; k++) { const t = k / 8, u = 1 - t; out.push([u * u * p0[0] + 2 * u * t * b[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * b[1] + t * t * p2[1]]); }
    }
    out.push(pts[pts.length - 1]);
    return out.map((p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]);
  }

  // a wall's plate charge, from the editor's fields: { plate: +1 or -1, beat: s (flips every beat), mu: slippery }
  function plate(v) { const c = v.charge === 'plus' ? 1 : v.charge === 'minus' ? -1 : 0; if (!c) return {}; const o = { plate: c, mu: 0.05 }; const fl = Number(v.flips); if (Number.isFinite(fl) && fl > 0) o.beat = Math.max(0.5, fl); return o; }
  function compile(spec) {
    const num = (v, d) => (Number.isFinite(+v) ? +v : d);
    const H = Math.max(num(spec.minLength, 900), Math.min(8000, num(spec.length, 2000))), W = Math.max(480, Math.min(4000, num(spec.width, 640)));   // a chamber can be wide: the camera scrolls both ways
    const walls = box(W, H), zones = [], objs = [];
    let hasExit = false;
    for (const it of spec.items || []) {
      const t = ITEMS[it.type]; if (!t) continue;
      const v = Object.assign({}, defaults(it.type), it);
      const y = num(v.y, 1000);
      if (it.type === 'row') {
        const gaps = [];
        const add = (x0, x1, f) => { x0 = Math.max(0, Math.min(W, x0)); x1 = Math.max(0, Math.min(W, x1)); if (x1 - x0 > 4) gaps.push({ x0, x1, filter: FILTERS[f] ? Object.assign({}, FILTERS[f]) : null }); };
        add(num(v.x0, 200), num(v.x1, 440), v.filter);
        if (num(v.x1b, 0) - num(v.x0b, 0) > 4) add(num(v.x0b, 0), num(v.x1b, 0), v.filterb);
        gaps.sort((a, b) => a.x0 - b.x0);
        for (let i = 1; i < gaps.length; i++) if (gaps[i].x0 < gaps[i - 1].x1) gaps[i].x0 = gaps[i - 1].x1;
        const sx0 = Math.max(0, num(v.sx0, 0)), sx1 = Math.min(W, num(v.sx1, W));
        for (const wl of row(y, gaps.filter((g) => g.x1 - g.x0 > 4), { width: W })) {          // a row may span only part of the width (tunnel mouths)
          const a = Math.max(wl.x, sx0), b = Math.min(wl.x + wl.w, sx1);
          if (b - a > 1) walls.push(Object.assign(wl, { x: a, w: b - a }, wl.kind === 'membrane' ? {} : plate(v)));
        }
      } else if (it.type === 'vwall') {
        const x = num(v.x, 320), w = Math.max(8, num(v.w, 30)), h = Math.max(20, num(v.h, 400)), f = FILTERS[v.filter];
        const wq = Math.max(-8, Math.min(8, num(v.q, 0)));
        walls.push(f ? { x: x - w / 2, y, w, h, kind: 'membrane', filter: Object.assign({}, f) } : Object.assign({ x: x - w / 2, y, w, h }, wq ? { q: wq } : {}, plate(v)));
      } else if (it.type === 'movingrow') {
        const f = FILTERS[v.filter];
        walls.push(...movingRow(y, num(v.center, 320), Math.max(60, num(v.gap, 200)), num(v.amp, 150), Math.max(1, num(v.period, 5)), num(v.phase, 0), f ? Object.assign({}, f) : null));
      } else if (it.type === 'stream') {
        const x1 = num(v.x1, 320), y1 = num(v.y1, 1900), x2 = num(v.x2, 320), y2 = num(v.y2, 1500), wd = Math.max(40, num(v.width, 180));
        const via = parsePts(v.via), z = { kind: 'stream', x1, y1, x2, y2, width: wd, speed: num(v.speed, 130) };
        if (via.length) z.pts = rounded([[x1, y1]].concat(via, [[x2, y2]]), Math.max(0, num(v.round, 120)));   // a bent river: corners rounded, pieces joined
        const xs = (z.pts || [[x1, y1], [x2, y2]]).map((p) => p[0]), ys = (z.pts || [[x1, y1], [x2, y2]]).map((p) => p[1]);
        Object.assign(z, { x: Math.min(...xs) - wd / 2, y: Math.min(...ys) - wd / 2, w: Math.max(...xs) - Math.min(...xs) + wd, h: Math.max(...ys) - Math.min(...ys) + wd });
        if (v.for === 'heavy' || v.for === 'light') { z.for = v.for; if (v.other != null && Number.isFinite(+v.other) && +v.other !== 0.4) z.other = Math.max(0, Math.min(1, +v.other)); }
        if (v.gate) { z.gate = String(v.gate); z.when = v.when === 'open' ? 'open' : 'closed'; }
        zones.push(z);
      } else if (it.type === 'gate') {
        const gx = num(v.x, 300), gw = Math.max(8, num(v.w, 30)), gh = Math.max(8, num(v.h, 250)), id = String(v.id || 'a');
        walls.push(Object.assign({ x: gx, y, w: gw, h: gh, gate: id, startOpen: v.open === 'open' }, num(v.closeAfter, 0) > 0 ? { closeAfter: num(v.closeAfter, 0) } : {}));
        const fd = DIRS[v.flow];
        if (fd && v.flow !== 'none') {                                          // while shut: a current on the side it pushes towards, so the swarm is carried back
          const r = Math.max(40, num(v.reach, 220)), st = Math.max(0.05, Math.min(1.5, num(v.fstrength, 0.8)));
          const zx = fd[0] > 0 ? gx + gw : fd[0] < 0 ? gx - r : gx, zy = fd[1] > 0 ? y + gh : fd[1] < 0 ? y - r : y;
          const zw = fd[0] !== 0 ? r : gw, zh = fd[1] !== 0 ? r : gh;
          const cx0 = Math.max(0, zx), cx1 = Math.min(W, zx + zw);
          if (cx1 - cx0 > 8) zones.push({ kind: 'current', x: cx0, y: zy, w: cx1 - cx0, h: zh, fx: fd[0], fy: fd[1], strength: st, gate: id, when: 'closed' });
        }
      } else if (it.type === 'switch') {
        const sz = { kind: 'switch', x: num(v.x, 0), y, w: Math.max(10, num(v.w, 44)), h: Math.max(10, num(v.h, 250)), needs: v.needs || 'M', need: Math.max(1, v.needs === 'cargo' ? num(v.ncargo, 1) : num(v.need, 4)), acts: [{ gate: String(v.id || 'a'), to: v.act || 'open' }].concat(v.id2 ? [{ gate: String(v.id2), to: v.act || 'open' }] : []) };
        if (v.hold === 'hold') sz.hold = true;
        if (v.needs === 'cargo' && v.cargo) sz.cargo = String(v.cargo);
        zones.push(sz);
      } else if (it.type === 'cargo') {
        const o = { kind: 'cargo', x: Math.max(20, Math.min(W - 20, num(v.x, 320))), y, m: Math.max(0.5, num(v.m, 3)), q: Math.max(-6, Math.min(6, num(v.q, 2))), r: Math.max(6, Math.min(60, num(v.r, 16))) };
        if (v.chargeable === 'yes') o.chargeable = true;
        if (v.tag) o.tag = String(v.tag);
        if (v.grants) o.grants = [String(v.grants)];
        if (v.floats === 'floats') o.floats = true;
        if (num(v.sail, 1) > 1) o.sail = Math.min(2, num(v.sail, 1));
        objs.push(o);
      } else if (it.type === 'core') {
        objs.push({ kind: 'core', x: Math.max(12, Math.min(W - 12, num(v.x, 320))), y, grants: [String(v.grants || 'I')] });
      } else if (it.type === 'resonator' || it.type === 'radiation') {
        const zx = Math.max(0, Math.min(W - 20, num(v.x, 0))), z = { kind: it.type, x: zx, y, w: Math.max(20, Math.min(W - zx, num(v.w, 640))), h: Math.max(20, num(v.h, 300)) };
        if (it.type === 'resonator') Object.assign(z, { beat: Math.max(0.8, num(v.beat, 1.5)), need: Math.max(1, Math.round(num(v.need, 4))), tol: Math.max(0.05, num(v.tol, 0.3)), maxGap: Math.max(1, Math.round(num(v.maxGap, 2))), acts: [{ gate: String(v.id || 'a'), to: v.act || 'open' }] });
        else { z.rate = Math.max(0, num(v.rate, 3)); if (v.gate) { z.gate = String(v.gate); z.when = v.when === 'open' ? 'open' : 'closed'; } }
        zones.push(z);
      } else if (it.type === 'magnet' || it.type === 'source') {
        const zx = Math.max(0, Math.min(W - 20, num(v.x, 0))), z = { kind: it.type, x: zx, y, w: Math.max(20, Math.min(W - zx, num(v.w, 200))), h: Math.max(20, num(v.h, 200)) };
        if (it.type === 'magnet') { z.strength = Math.max(-4, Math.min(4, num(v.strength, 1))); if (v.gate) { z.gate = String(v.gate); z.when = v.when === 'open' ? 'open' : 'closed'; } }
        else { z.feeds = ['P', 'M', 'D'].includes(v.feeds) ? v.feeds : 'M'; z.amount = Math.max(0, num(v.amount, 8)); z.rate = Math.max(0.1, num(v.rate, 4)); const rg = num(v.regen, 0); if (rg > 0) z.regen = rg; }
        zones.push(z);
      } else if (it.type === 'field' || it.type === 'exit' || it.type === 'current' || it.type === 'drain') {
        const mn = it.type === 'drain' ? 12 : 40;                               // drains may be small pockets
        const zx = Math.max(0, Math.min(W - mn, num(v.x, 0)));
        const z = { x: zx, y, w: Math.max(mn, Math.min(W - zx, num(v.w, W))), h: Math.max(mn, num(v.h, 300)) };
        if (it.type === 'exit') { z.kind = 'goal'; hasExit = true; if (v.to) z.to = String(v.to); if (v.label) z.label = String(v.label); }
        else if (it.type === 'drain') { z.kind = 'drain'; z.cap = Math.max(0, num(v.cap, 6)); z.leak = Math.max(0, num(v.leak, 0.25)); if (v.eats && v.eats !== 'small') z.eats = String(v.eats); }
        else {
          const d = DIRS[v.dir] || DIRS.right; z.kind = it.type === 'current' ? 'current' : 'field'; z.fx = d[0]; z.fy = d[1]; z.strength = Math.max(0.05, Math.min(1.5, num(v.strength, 0.5)));
          if (v.gate) { z.gate = String(v.gate); z.when = v.when === 'open' ? 'open' : 'closed'; }   // a field can come and go with a gate, like a stream
        }
        zones.push(z);
      }
    }
    if (!hasExit) zones.push(goalTop);
    const states = STATES_ALL.filter((s) => s !== 'H' && (spec.states || []).includes(s)), startState = (spec.startState && states.includes(spec.startState)) ? spec.startState : (states[0] || 'N');
    return {
      name: String(spec.name || 'Custom level'), hint: String(spec.hint || ''), states, startState, custom: true, coast: true, heatless: true,
      needMass: Math.max(0, num(spec.needMass, 10)),
      size: { w: W, h: H }, start: { x: Math.max(40, Math.min(W - 40, num(spec.startX, 70))), y: num(spec.startY, 0) > 0 ? Math.max(40, Math.min(H - 40, num(spec.startY, 0))) : H - Math.max(50, num(spec.head, 80)), mass: Math.max(6, num(spec.startMass, 22)) },
      walls, zones, objs, lines: Array.isArray(spec.lines) ? spec.lines.filter((l) => l && l.text).map((l) => ({ t: l.t != null ? +l.t : null, at: l.at || null, text: String(l.text) })) : [],   // what the Conductor says, and when
    };
  }

  const api = { W, box, row, movingRow, goalTop, plate, compile, parsePts, rounded, GATE_COLORS, ITEMS, SETTINGS, FILTER_OPTIONS, defaults, newSpec, STATES_ALL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Quanta = Object.assign(root.Quanta || {}, { builder: api });
})(typeof window !== 'undefined' ? window : globalThis);
