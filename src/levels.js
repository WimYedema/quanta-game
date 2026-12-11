/* Quanta — level data. States unlock progressively; the state graph itself never changes.
 *
 * Most levels scroll upward (level.scroll px/s): the player starts near the bottom, anything that falls off the
 * bottom edge is lost, the top edge holds you in, and the goal is at the top (y = 0).
 * Levels without `scroll` are free-roaming (the camera follows the swarm).
 *
 * Membranes (wall kind 'membrane', with a filter) react to the particles themselves: each particle passes or
 * bounces. filter.kind: plus | minus | charged | heavy | tiny | fits (radius), filter.mode: 'pass' or 'block'.
 * Sieves are walls with funnelled holes whose throat only admits particles up to a given radius:
 * tiny holes (r 5) admit Hot's tiny circles, medium holes (r 7.5) admit normal circles, Dense fits neither.
 * Force zones (zone kind 'force', to: state) put the swarm in a state while it stands in them.
 * Freezing levels (freezeMin) drain heat: below the minimum the swarm slowly loses mass.
 * Enemies: turrets (fixed, fire polarity bolts), drifters (heavy, charged, may carry a `track`, a path they
 * follow like a soft spring: forces can push them off it and they drift back).
 */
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

  const levels = [
    {
      name: '1 · Ascent',
      hint: 'You fly forward by yourself: steer with the left and right arrows, and the bottom edge sweeps away anything that gets stuck. Up pulls the swarm together, down lets it spread. The shimmering door only lets Plus particles through: press the key shown on the graph (top right).',
      states: ['N', 'P'], scroll: 60,
      size: { w: W, h: 2400 },
      start: { x: 320, y: 1920, mass: 20 },
      walls: box(W, 2400).concat(
        row(1950, [{ x0: 40, x1: 260 }]), row(1650, [{ x0: 380, x1: 600 }]), row(1350, [{ x0: 40, x1: 260 }]),
        row(1050, [{ x0: 200, x1: 440, filter: { kind: 'plus' } }]), row(700, [{ x0: 380, x1: 600 }])),
      zones: [goalTop],
      objs: motes([[150, 2010], [470, 1710], [150, 1410], [320, 1150], [490, 760], [320, 400], [320, 250], [120, 1800], [500, 1500]]),
    },
    {
      name: '2 · Sieve',
      hint: 'Real holes. Normal circles fit the medium holes, Hot circles are tiny and fit everywhere, Dense fits nowhere. Warm up in the furnace and excite to Hot (Neutral → Plus → Hot) to use the many tiny holes, or squeeze through the two medium ones. Hot does not last.',
      states: ['N', 'P', 'M', 'D', 'H'], scroll: 64,
      size: { w: W, h: 3000 },
      start: { x: 320, y: 2400, mass: 22 },
      walls: box(W, 3000).concat(
        sieve(2300, medium([56, 92, 128, 164, 200, 236, 272, 308, 344, 380, 416, 452, 488, 524, 560, 596])),
        sieve(1500, tiny([128, 164, 200, 236, 272, 308, 344, 380, 416, 452, 488, 524]).concat(medium([40, 600])))),
      zones: [{ kind: 'hot', x: 140, y: 1540, w: 360, h: 560, temp: 75 }, goalTop],
      objs: motes([[320, 2500], [150, 2400], [490, 2400], [320, 2150], [250, 1950], [400, 1950], [320, 1700], [320, 1300], [320, 1000]]),
    },
    {
      name: '3 · Ionizer',
      hint: 'The field forces you into Plus, and the first door refuses Plus. You have a moment after leaving the field: step down the graph. The second door wants Minus.',
      states: ['N', 'P', 'M'], scroll: 64,
      size: { w: W, h: 2600 },
      start: { x: 320, y: 2180, mass: 20 },
      walls: box(W, 2600).concat(
        row(1650, [{ x0: 160, x1: 480, filter: { kind: 'plus', mode: 'block' } }]),
        row(1150, [{ x0: 160, x1: 480, filter: { kind: 'minus' } }])),
      zones: [{ kind: 'force', to: 'P', x: 0, y: 1850, w: W, h: 400, msg: 'The field ionizes you into Plus' }, goalTop],
      objs: motes([[320, 2200], [200, 2050], [440, 2050], [320, 1500], [320, 1300], [320, 900], [320, 500]]),
    },
    {
      name: '4 · Crossfire',
      hint: 'Turrets fire charged bolts: opposite charge absorbs them (and makes you heavier and slower), the same charge deflects them. Flashing turrets alternate polarity. White alpha bolts are uncharged: only dodge them.',
      states: ['N', 'P', 'M'], scroll: 68,
      size: { w: W, h: 3000 },
      start: { x: 320, y: 2520, mass: 20 },
      walls: box(W, 3000),
      zones: [goalTop],
      objs: [
        turret(28, 2250, -3), turret(612, 2000, -3),
        turret(28, 1500, 3, { alt: true }), turret(612, 1250, 3, { alt: true }), turret(612, 1700, 3),
        turret(28, 900, 3, { alpha: true, rate: 1.3 }), turret(612, 700, -3, { alpha: true, rate: 1.3 }), turret(320, 450, 3, { alt: true, rate: 1.2 }),
      ].concat(motes([[320, 2550], [320, 2350], [320, 2100], [320, 1800], [320, 1500], [320, 1000], [320, 800], [320, 500]])),
    },
    {
      name: '5 · Heavy',
      hint: 'Charged drifters sweep down the screen. They swallow anything lighter, but Dense is heavier than they are: slow down and it eats them instead. The exit only passes heavy particles.',
      states: ['N', 'P', 'M', 'D'], scroll: 64,
      size: { w: W, h: 3000 },
      start: { x: 320, y: 2520, mass: 18 },
      walls: box(W, 3000).concat(row(700, [{ x0: 160, x1: 480, filter: { kind: 'heavy', value: 2.5 } }])),
      zones: [goalTop],
      objs: [
        { kind: 'drifter', x: 160, y: 1900, q: 3, m: 3, track: { kind: 'sine', amp: 110, period: 6, vy: 40, phase: 0 } },
        { kind: 'drifter', x: 320, y: 1800, q: -3, m: 3, track: { kind: 'sine', amp: 110, period: 6, vy: 40, phase: 2 } },
        { kind: 'drifter', x: 480, y: 1700, q: 3, m: 3, track: { kind: 'sine', amp: 110, period: 6, vy: 40, phase: 4 } },
        { kind: 'drifter', x: 240, y: 1200, q: -3, m: 3, track: { kind: 'sine', amp: 150, period: 5, vy: 35, phase: 1 } },
        { kind: 'drifter', x: 400, y: 1100, q: 3, m: 3, track: { kind: 'sine', amp: 150, period: 5, vy: 35, phase: 3 } },
      ].concat(motes([[320, 2450], [200, 2300], [440, 2300], [320, 2000], [320, 1500], [320, 1000]])),
    },
    {
      name: '6 · Excitation',
      hint: 'Cold, and ice blocks the way: only Hot particles melt it. Warm up in the furnace, then Neutral → Plus → Hot. Hot decays quickly, so be close to the ice before it does.',
      states: ['N', 'P', 'M', 'D', 'H'], scroll: 55,
      size: { w: W, h: 2600 },
      start: { x: 320, y: 2180, mass: 20 },
      startT: 45, leakScale: 0.6, freezeMin: 15,
      walls: box(W, 2600).concat(iceRow(1450, 90)),
      zones: [{ kind: 'hot', x: 100, y: 1500, w: 440, h: 560, temp: 75 }, { kind: 'hot', x: 100, y: 700, w: 440, h: 400, temp: 75 }, goalTop],
      objs: motes([[320, 2200], [180, 2000], [460, 2000], [320, 1700], [320, 1250], [320, 900], [320, 500]]),
    },
    {
      name: '7 · Chain',
      hint: 'Three gates: Minus only, then heavy only, then a sieve of tiny holes. Follow the graph: Minus → Dense → Hot. The furnace is your only way to get hot enough, and Hot does not last.',
      states: ['N', 'P', 'M', 'D', 'H'], scroll: 64,
      size: { w: W, h: 3600 },
      start: { x: 320, y: 3120, mass: 22 },
      startT: 45, leakScale: 0.6, freezeMin: 15,
      walls: box(W, 3600).concat(
        row(2950, [{ x0: 160, x1: 480, filter: { kind: 'minus' } }]),
        row(2450, [{ x0: 160, x1: 480, filter: { kind: 'heavy', value: 1.8 } }]),
        sieve(1500, tiny([128, 164, 200, 236, 272, 308, 344, 380, 416, 452, 488, 524]))),
      zones: [{ kind: 'hot', x: 100, y: 1540, w: 440, h: 560, temp: 75 }, { kind: 'hot', x: 100, y: 700, w: 440, h: 400, temp: 75 }, goalTop],
      objs: motes([[320, 3100], [320, 2800], [200, 2650], [440, 2650], [320, 2300], [320, 1750], [320, 1200], [320, 800]]),
    },
    {
      name: '8 · Alternator',
      hint: 'Doors alternate: Plus only, Minus only, Plus only... Plus and Minus are not neighbours on the graph: go through Neutral in the gaps between doors.',
      states: ['N', 'P', 'M'], scroll: 60,
      size: { w: W, h: 3000 },
      start: { x: 320, y: 2520, mass: 20 },
      walls: box(W, 3000).concat(
        row(2300, [{ x0: 120, x1: 520, filter: { kind: 'plus' } }]), row(1960, [{ x0: 120, x1: 520, filter: { kind: 'minus' } }]),
        row(1620, [{ x0: 120, x1: 520, filter: { kind: 'plus' } }]), row(1280, [{ x0: 120, x1: 520, filter: { kind: 'minus' } }]),
        row(940, [{ x0: 120, x1: 520, filter: { kind: 'plus' } }]), row(600, [{ x0: 120, x1: 520, filter: { kind: 'minus' } }])),
      zones: [goalTop],
      objs: motes([[320, 2500], [320, 2130], [320, 1790], [320, 1450], [320, 1110], [320, 770], [320, 400]]),
    },
    {
      name: '9 · Shutters',
      hint: 'Walls move, and they carry their traits with them: a sliding gap, a sliding Plus-only door, a charged bar sweeping across, and a sliding Minus-only door. Time your switches (heat makes them faster).',
      states: ['N', 'P', 'M'], scroll: 56,
      size: { w: W, h: 2800 },
      start: { x: 320, y: 2400, mass: 22 },
      walls: box(W, 2800).concat(
        movingRow(2150, 320, 200, 150, 5, 0),
        movingRow(1750, 320, 220, 140, 6, 1.5, { kind: 'plus' }),
        [{ x: 280, y: 1370, grp: 1330, w: 80, h: 28, q: 6, track: { kind: 'sine', amp: 230, period: 4.5, phase: 0 } }, { x: 280, y: 1330, grp: 1330, w: 80, h: 28, q: -6, track: { kind: 'sine', amp: 230, period: 4.5, phase: 3.14 } }],
        movingRow(1000, 320, 220, 140, 6, 3, { kind: 'minus' }),
        movingRow(600, 320, 200, 150, 4.5, 1)),
      zones: [goalTop],
      objs: motes([[320, 2400], [320, 2050], [320, 1650], [320, 1450], [320, 1250], [320, 900], [320, 500]]),
    },
    {
      name: '10 · Catalyst',
      hint: 'A field holds you in one state right up to the door, and the door wants the other. Eject a particle (Space, Q/E rotate your aim) at the door: its charge sets which polarity the door lets through.',
      states: ['N', 'P', 'M'], scroll: 52,
      size: { w: W, h: 3000 },
      start: { x: 320, y: 2600, mass: 24 },
      walls: box(W, 3000).concat(
        row(1850, [{ x0: 100, x1: 540, filter: { kind: 'plus' }, shootable: true }]),
        row(1050, [{ x0: 100, x1: 540, filter: { kind: 'minus' }, shootable: true }])),
      zones: [
        { kind: 'force', to: 'M', x: 0, y: 1880, w: W, h: 420, msg: 'The field holds you in Minus' },
        { kind: 'force', to: 'P', x: 0, y: 1080, w: W, h: 380, msg: 'The field holds you in Plus' },
        goalTop],
      objs: motes([[320, 2450], [320, 2150], [320, 1700], [320, 1500], [320, 1300], [320, 900], [320, 450]]),
    },
    {
      name: '11 · Playground',
      hint: 'Free roaming, no scrolling: wells, charged walls, drifters, rocks, ice, furnaces, fields and membranes. Eject a particle with Space or click. Try feeding a drifter until it goes neutral.',
      states: ['N', 'P', 'M', 'D', 'H'],
      size: { w: 2400, h: 1400 },
      start: { x: 200, y: 700, mass: 26 },
      walls: box(2400, 1400).concat([
        { x: 500, y: 0, w: 40, h: 560 }, { x: 500, y: 840, w: 40, h: 560 },
        { x: 900, y: 300, w: 40, h: 800, q: 6 },
        { x: 1300, y: 0, w: 40, h: 700, kind: 'ice', cap: 40 }, { x: 1300, y: 900, w: 40, h: 500 },
        { x: 1700, y: 400, w: 300, h: 40, q: -6 }, { x: 1700, y: 960, w: 300, h: 40, q: 6 },
        { x: 2130, y: 0, w: 40, h: 560 }, { x: 2130, y: 840, w: 40, h: 560 },
        { x: 2130, y: 560, w: 40, h: 280, kind: 'membrane', filter: { kind: 'plus', mode: 'block' } },
      ]),
      wells: [{ x: 1550, y: 700, gm: 2.2e6 }],
      zones: [
        { kind: 'hot', x: 560, y: 120, w: 300, h: 260, temp: 80 },
        { kind: 'cold', x: 560, y: 1020, w: 300, h: 260, temp: 0 },
        { kind: 'force', to: 'P', x: 1960, y: 560, w: 100, h: 280, msg: 'The field ionizes you into Plus' },
        { kind: 'goal', x: 2240, y: 600, w: 120, h: 200 },
      ],
      objs: [
        { kind: 'drifter', x: 1100, y: 500, q: 3, m: 3 }, { kind: 'drifter', x: 1100, y: 900, q: -3, m: 3 },
        { kind: 'drifter', x: 1950, y: 300, q: 4, m: 4, track: { kind: 'path', pts: [[0, 300], [0, 0]], speed: 90, loop: true } },
        { kind: 'rock', x: 760, y: 700, r: 40, m: 20, q: -6 },
        turret(1760, 200, 3, { rate: 2.2 }),
      ].concat(motes([[300, 400], [300, 1000], [700, 250], [700, 1150], [1200, 700], [1500, 300], [1500, 1100], [1850, 250], [1850, 1150], [2100, 700]])),
    },
  ];

  // Challenges sit closer together: the vertical distances between features of scrolling levels are compressed.
  // Thickness stays the same, sieve layers move together, and zones keep their edges (a field still ends at its door).
  const TIGHT = 0.62;
  levels.forEach((L) => {
    L.rawH = L.size.h;
    if (!L.scroll) { L.mapY = (y) => y; L.unmapY = (y) => y; return; }
    const k = L.tight || TIGHT, f = (y) => (y < 120 ? y : 120 + (y - 120) * k), H0 = L.size.h, PAD = 180, H1 = Math.round(f(H0)) + PAD;
    L.mapY = f; L.unmapY = (y) => (y < 120 ? y : 120 + (y - 120) / k);
    for (const w of L.walls) {
      if (w.side) { w.h = H1; continue; }
      const g = w.grp != null ? w.grp : w.y; w.y = f(g) + (w.y - g) + (g >= H0 ? PAD : 0); if (w.row != null) w.row = w.y;
    }
    for (const z of L.zones) {
      if (z.kind === 'goal') continue;
      const y0 = f(z.y), y1 = f(z.y + z.h), min = z.kind === 'hot' ? 170 : 150;
      z.y = y0; z.h = Math.max(min, y1 - y0);
    }
    for (const o of L.objs) o.y = f(o.y);
    L.start.y = f(L.start.y); L.size.h = H1;
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = levels; else root.Quanta = Object.assign(root.Quanta || {}, { levels });
})(typeof window !== 'undefined' ? window : globalThis);
