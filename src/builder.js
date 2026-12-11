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
    const h = (opts && opts.h) || 30, kind = opts && opts.kind, out = [];
    let x = 0;
    for (const g of gaps) {
      if (g.x0 > x) out.push({ x, y, w: g.x0 - x, h, kind });
      if (g.filter) out.push({ x: g.x0, y, w: g.x1 - g.x0, h, kind: 'membrane', filter: g.filter, shootable: g.shootable });
      x = g.x1;
    }
    if (x < W) out.push({ x, y, w: W - x, h, kind });
    return out;
  }
  // a row whose gap slides sideways: two bars (and an optional membrane in the gap) that share one track
  function movingRow(y, c0, gap, amp, period, phase, filter) {
    const tr = { kind: 'sine', amp, period, phase }, out = [];
    out.push({ x: c0 - gap / 2 - 700, y, w: 700, h: 30, track: tr, row: y }, { x: c0 + gap / 2, y, w: 700, h: 30, track: tr, row: y });
    if (filter) out.push({ x: c0 - gap / 2, y, w: gap, h: 30, kind: 'membrane', filter, track: tr, row: y });
    return out;
  }
  const iceRow = (y, cap) => [{ x: 0, y, w: W, h: 30, kind: 'ice', cap }];
  // a sieve: three thin layers with funnels narrowing upward; the throat admits particles up to radius r
  function sieve(y, holes) {
    holes = holes.slice().sort((a, b) => a.x - b.x);
    const gw = (h) => 2 * h.r + 0.5, out = [];
    for (const [a, b, ex] of [[0, 10, 0], [10, 20, 4], [20, 30, 10]]) {
      out.push(...row(y + a, holes.map((h) => ({ x0: h.x - (gw(h) + ex) / 2, x1: h.x + (gw(h) + ex) / 2 })), { h: b - a }).map((w) => Object.assign(w, { grp: y })));
    }
    for (const h of holes) out.push({ x: h.x - gw(h) / 2, y, w: gw(h), h: 10, kind: 'membrane', hidden: true, filter: { kind: 'fits', value: h.r }, grp: y });
    return out;
  }
  const tiny = (xs) => xs.map((x) => ({ x, r: 5 }));
  const medium = (xs) => xs.map((x) => ({ x, r: 7.5 }));
  const motes = (pts) => pts.map(([x, y]) => ({ kind: 'mote', x, y }));
  const turret = (x, y, q, extra) => Object.assign({ kind: 'turret', x, y, q }, extra || {});
  const goalTop = { kind: 'goal', x: 0, y: 0, w: W, h: 120 };

  // ---------------------------------------------------------------- editable items
  const STATES_ALL = ['N', 'P', 'M', 'D', 'H'];
  const FILTERS = {
    none: null, plus: { kind: 'plus' }, plusblock: { kind: 'plus', mode: 'block' }, minus: { kind: 'minus' },
    heavy: { kind: 'heavy', value: 2.5 }, tiny: { kind: 'tiny' }, charged: { kind: 'charged' },
  };
  const FILTER_OPTIONS = [['none', 'open'], ['plus', 'Plus only'], ['minus', 'Minus only'], ['heavy', 'heavy only'], ['tiny', 'tiny only'], ['plusblock', 'anything but Plus'], ['charged', 'charged only']];
  const SIGN = [['plus', 'Plus'], ['minus', 'Minus'], ['neutral', 'neutral']];
  const sgn = (v, mag) => (v === 'minus' ? -mag : v === 'neutral' ? 0 : mag);

  // schema: what the editor shows for every item type (key, label, kind, default, extras)
  const ITEMS = {
    row: { label: 'Wall row with gap(s)', fields: [
      { k: 'y', l: 'y', t: 'num', d: 1000 }, { k: 'x0', l: 'gap from x', t: 'num', d: 200 }, { k: 'x1', l: 'gap to x', t: 'num', d: 440 },
      { k: 'filter', l: 'gap is', t: 'sel', d: 'none', o: FILTER_OPTIONS }, { k: 'shootable', l: 'door can be re-polarized by shots', t: 'bool', d: false },
      { k: 'sx0', l: 'wall spans from x', t: 'num', d: 0 }, { k: 'sx1', l: 'wall spans to x', t: 'num', d: 640 },
      { k: 'x0b', l: '2nd gap from x (0 = none)', t: 'num', d: 0 }, { k: 'x1b', l: '2nd gap to x', t: 'num', d: 0 }, { k: 'filterb', l: '2nd gap is', t: 'sel', d: 'none', o: FILTER_OPTIONS }] },
    vwall: { label: 'Vertical wall (tunnel side)', fields: [
      { k: 'x', l: 'x', t: 'num', d: 320 }, { k: 'y', l: 'y (top)', t: 'num', d: 1000 }, { k: 'h', l: 'height', t: 'num', d: 400 }, { k: 'w', l: 'thickness', t: 'num', d: 30 },
      { k: 'filter', l: 'wall is', t: 'sel', d: 'none', o: [['none', 'solid'], ['plus', 'door: Plus only'], ['minus', 'door: Minus only'], ['heavy', 'door: heavy only'], ['tiny', 'door: tiny only']] }] },
    sieve: { label: 'Sieve (real holes)', fields: [
      { k: 'y', l: 'y', t: 'num', d: 1000 }, { k: 'holes', l: 'holes', t: 'sel', d: 'medium', o: [['medium', 'medium (Neutral fits)'], ['tiny', 'tiny (Hot fits)'], ['both', 'tiny in the middle, medium at the edges']] },
      { k: 'x0', l: 'from x', t: 'num', d: 56 }, { k: 'x1', l: 'to x', t: 'num', d: 596 }, { k: 'pitch', l: 'spacing', t: 'num', d: 36 }] },
    movingrow: { label: 'Moving gap', fields: [
      { k: 'y', l: 'y', t: 'num', d: 1000 }, { k: 'center', l: 'centre x', t: 'num', d: 320 }, { k: 'gap', l: 'gap width', t: 'num', d: 200 }, { k: 'amp', l: 'swing', t: 'num', d: 150 },
      { k: 'period', l: 'period (s)', t: 'num', d: 5 }, { k: 'phase', l: 'phase', t: 'num', d: 0 }, { k: 'filter', l: 'gap is', t: 'sel', d: 'none', o: FILTER_OPTIONS }] },
    ice: { label: 'Ice wall', fields: [{ k: 'y', l: 'y', t: 'num', d: 1000 }, { k: 'cap', l: 'toughness', t: 'num', d: 90 }] },
    zone: { label: 'Zone (furnace / cold / field)', fields: [
      { k: 'y', l: 'y (top)', t: 'num', d: 1000 }, { k: 'h', l: 'height', t: 'num', d: 300 }, { k: 'x', l: 'from x', t: 'num', d: 0 }, { k: 'w', l: 'width', t: 'num', d: 640 },
      { k: 'kind', l: 'kind', t: 'sel', d: 'hot', o: [['hot', 'furnace'], ['cold', 'cold'], ['force', 'field (forces a state)']] },
      { k: 'to', l: 'field forces', t: 'sel', d: 'P', o: [['P', 'Plus'], ['M', 'Minus'], ['N', 'Neutral'], ['D', 'Dense'], ['H', 'Hot']] }] },
    turret: { label: 'Turret', fields: [
      { k: 'x', l: 'x', t: 'num', d: 28 }, { k: 'y', l: 'y', t: 'num', d: 1000 }, { k: 'q', l: 'charge', t: 'sel', d: 'plus', o: SIGN },
      { k: 'alt', l: 'alternates polarity', t: 'bool', d: false }, { k: 'alpha', l: 'fires uncharged alpha bolts', t: 'bool', d: false },
      { k: 'to', l: 'bolts push you into', t: 'sel', d: '', o: [['', 'nothing (they hurt)'], ['P', 'Plus'], ['M', 'Minus'], ['N', 'Neutral'], ['D', 'Dense'], ['H', 'Hot']] }, { k: 'rate', l: 'seconds between shots', t: 'num', d: 1.6 }] },
    drifter: { label: 'Drifter (heavy hunter)', fields: [
      { k: 'x', l: 'x', t: 'num', d: 320 }, { k: 'y', l: 'y', t: 'num', d: 1000 }, { k: 'q', l: 'charge', t: 'sel', d: 'plus', o: SIGN }, { k: 'm', l: 'mass', t: 'num', d: 3 },
      { k: 'amp', l: 'sweep (0 = none)', t: 'num', d: 110 }, { k: 'period', l: 'sweep period (s)', t: 'num', d: 6 }] },
    motes: { label: 'Line of motes', fields: [{ k: 'y', l: 'y', t: 'num', d: 1000 }, { k: 'count', l: 'count', t: 'num', d: 3 }, { k: 'x0', l: 'from x', t: 'num', d: 160 }, { k: 'x1', l: 'to x', t: 'num', d: 480 }] },
  };
  const SETTINGS = [
    { k: 'name', l: 'name', t: 'text', d: 'My level' }, { k: 'hint', l: 'hint (shown at the start)', t: 'area', d: '' },
    { k: 'length', l: 'length (px)', t: 'num', d: 2000 }, { k: 'scroll', l: 'scroll speed (px/s)', t: 'num', d: 60 }, { k: 'head', l: 'head start (px)', t: 'num', d: 480 }, { k: 'startX', l: 'start x', t: 'num', d: 320 },
    { k: 'startMass', l: 'start mass', t: 'num', d: 22 }, { k: 'startT', l: 'start heat', t: 'num', d: 0 }, { k: 'freezeMin', l: 'freezing below (0 = off)', t: 'num', d: 0 }, { k: 'leakScale', l: 'heat leak scale', t: 'num', d: 1 },
  ];
  const defaults = (type) => { const o = { type }; for (const f of ITEMS[type].fields) o[f.k] = f.d; return o; };
  const newSpec = () => { const sp = { states: ['N', 'P', 'M'], items: [] }; for (const f of SETTINGS) sp[f.k] = f.d; return sp; };

  function compile(spec) {
    const num = (v, d) => (Number.isFinite(+v) ? +v : d);
    const H = Math.max(900, Math.min(8000, num(spec.length, 2000)));
    const walls = box(W, H), zones = [goalTop], objs = [];
    for (const it of spec.items || []) {
      const t = ITEMS[it.type]; if (!t) continue;
      const v = Object.assign({}, defaults(it.type), it);
      const y = num(v.y, 1000);
      if (it.type === 'row') {
        const gaps = [];
        const add = (x0, x1, f) => { x0 = Math.max(0, Math.min(W, x0)); x1 = Math.max(0, Math.min(W, x1)); if (x1 - x0 > 4) gaps.push({ x0, x1, filter: FILTERS[f] ? Object.assign({}, FILTERS[f]) : null, shootable: !!v.shootable && !!FILTERS[f] }); };
        add(num(v.x0, 200), num(v.x1, 440), v.filter);
        if (num(v.x1b, 0) - num(v.x0b, 0) > 4) add(num(v.x0b, 0), num(v.x1b, 0), v.filterb);
        gaps.sort((a, b) => a.x0 - b.x0);
        for (let i = 1; i < gaps.length; i++) if (gaps[i].x0 < gaps[i - 1].x1) gaps[i].x0 = gaps[i - 1].x1;
        const sx0 = Math.max(0, num(v.sx0, 0)), sx1 = Math.min(W, num(v.sx1, W));
        for (const wl of row(y, gaps.filter((g) => g.x1 - g.x0 > 4))) {          // a row may span only part of the width (tunnel mouths)
          const a = Math.max(wl.x, sx0), b = Math.min(wl.x + wl.w, sx1);
          if (b - a > 1) walls.push(Object.assign(wl, { x: a, w: b - a }));
        }
      } else if (it.type === 'vwall') {
        const x = num(v.x, 320), w = Math.max(8, num(v.w, 30)), h = Math.max(20, num(v.h, 400)), f = FILTERS[v.filter];
        walls.push(f ? { x: x - w / 2, y, w, h, kind: 'membrane', filter: Object.assign({}, f) } : { x: x - w / 2, y, w, h });
      } else if (it.type === 'sieve') {
        const pitch = Math.max(20, num(v.pitch, 36)), xs = [];
        for (let x = num(v.x0, 56); x <= num(v.x1, 596) + 0.1; x += pitch) xs.push(Math.round(x));
        let holes;
        if (v.holes === 'tiny') holes = tiny(xs); else if (v.holes === 'both') holes = xs.map((x) => ({ x, r: x > 150 && x < 490 ? 5 : 7.5 })); else holes = medium(xs);
        if (holes.length) walls.push(...sieve(y, holes));
      } else if (it.type === 'movingrow') {
        const f = FILTERS[v.filter];
        walls.push(...movingRow(y, num(v.center, 320), Math.max(60, num(v.gap, 200)), num(v.amp, 150), Math.max(1, num(v.period, 5)), num(v.phase, 0), f ? Object.assign({}, f) : null));
      } else if (it.type === 'ice') {
        walls.push(...iceRow(y, num(v.cap, 90)));
      } else if (it.type === 'zone') {
        const zx = Math.max(0, Math.min(W - 40, num(v.x, 0))), z = { kind: v.kind, x: zx, y, w: Math.max(40, Math.min(W - zx, num(v.w, W))), h: Math.max(60, num(v.h, 300)) };
        if (v.kind === 'force') z.to = v.to; if (v.kind === 'hot') z.temp = 75; if (v.kind === 'cold') z.temp = 0;
        zones.push(z);
      } else if (it.type === 'turret') {
        const ex = { rate: Math.max(0.4, num(v.rate, 1.6)) };
        if (v.alt) ex.alt = true; if (v.alpha) ex.alpha = true; if (v.to) ex.to = v.to;
        objs.push(turret(num(v.x, 28), y, sgn(v.q, 3), ex));
      } else if (it.type === 'drifter') {
        const o = { kind: 'drifter', x: num(v.x, 320), y, q: sgn(v.q, 3), m: Math.max(1, num(v.m, 3)) };
        if (num(v.amp, 0) > 0) o.track = { kind: 'sine', amp: num(v.amp, 110), period: Math.max(1, num(v.period, 6)), vy: 40, phase: 0 };
        objs.push(o);
      } else if (it.type === 'motes') {
        const n = Math.max(1, Math.min(20, Math.round(num(v.count, 3)))), x0 = num(v.x0, 160), x1 = num(v.x1, 480);
        for (let i = 0; i < n; i++) objs.push({ kind: 'mote', x: n === 1 ? (x0 + x1) / 2 : x0 + (x1 - x0) * i / (n - 1), y });
      }
    }
    const states = STATES_ALL.filter((s) => s === 'N' || (spec.states || []).includes(s));
    const L = {
      name: String(spec.name || 'Custom level'), hint: String(spec.hint || ''), states, scroll: Math.max(10, num(spec.scroll, 60)), custom: true,
      size: { w: W, h: H }, start: { x: Math.max(40, Math.min(W - 40, num(spec.startX, 320))), y: H - Math.max(150, num(spec.head, 480)), mass: Math.max(6, num(spec.startMass, 22)) },
      walls, zones, objs, mapY: (y) => y, unmapY: (y) => y, rawH: H,
    };
    if (num(spec.startT, 0) > 0) L.startT = num(spec.startT, 0);
    if (num(spec.freezeMin, 0) > 0) L.freezeMin = num(spec.freezeMin, 0);
    if (num(spec.leakScale, 1) !== 1) L.leakScale = num(spec.leakScale, 1);
    return L;
  }

  const api = { W, box, row, movingRow, iceRow, sieve, tiny, medium, motes, turret, goalTop, compile, ITEMS, SETTINGS, FILTER_OPTIONS, defaults, newSpec, STATES_ALL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Quanta = Object.assign(root.Quanta || {}, { builder: api });
})(typeof window !== 'undefined' ? window : globalThis);
