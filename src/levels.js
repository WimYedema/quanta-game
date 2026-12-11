/* Quanta — level data. States unlock progressively; the state graph itself never changes. */
(function (root) {
  'use strict';

  function box(w, h) {
    return [
      { x: -40, y: -40, w: w + 80, h: 40 }, { x: -40, y: h, w: w + 80, h: 40 },
      { x: -40, y: 0, w: 40, h: h }, { x: w, y: 0, w: 40, h: h },
    ];
  }
  const motes = (pts) => pts.map(([x, y]) => ({ kind: 'mote', x, y }));

  const levels = [
    {
      name: '1 · Warm-up',
      hint: 'Move: arrows / WASD. Scraping walls makes heat; it leaks away again. Collect the grey motes to grow. Reach the green exit.',
      states: ['N'],
      size: { w: 1600, h: 700 },
      start: { x: 130, y: 350, mass: 20 },
      walls: box(1600, 700).concat([
        { x: 400, y: 0, w: 40, h: 480 }, { x: 800, y: 220, w: 40, h: 480 }, { x: 1200, y: 0, w: 40, h: 480 },
      ]),
      zones: [{ kind: 'goal', x: 1480, y: 250, w: 100, h: 200 }],
      objs: motes([[300, 540], [420, 600], [620, 300], [820, 110], [1000, 330], [1220, 600], [1380, 360]]),
    },
    {
      name: '2 · Opposites attract',
      hint: 'A charged rock plugs the doorway. Switch to Minus (it is Plus) to pull it out, then back to Neutral to let go. Or just shove it.',
      states: ['N', 'P', 'M'],
      size: { w: 1600, h: 700 },
      start: { x: 200, y: 350, mass: 20 },
      walls: box(1600, 700).concat([
        { x: 680, y: 0, w: 40, h: 290 }, { x: 680, y: 410, w: 40, h: 290 },
      ]),
      zones: [{ kind: 'goal', x: 1480, y: 250, w: 100, h: 200 }],
      objs: [{ kind: 'rock', x: 700, y: 350, r: 55, m: 30, q: 8 }]
        .concat(motes([[360, 140], [360, 560], [960, 200], [1000, 520], [1280, 350]])),
    },
    {
      name: '3 · Heavy',
      hint: 'Charged drifters hunt you and absorb anything lighter. Dense particles are heavier than they are. The exit needs mass 22.',
      states: ['N', 'P', 'M', 'D'],
      size: { w: 1500, h: 800 },
      start: { x: 120, y: 400, mass: 18 },
      needMass: 22,
      walls: box(1500, 800).concat([
        { x: 520, y: 250, w: 50, h: 120 }, { x: 760, y: 430, w: 50, h: 140 }, { x: 1020, y: 200, w: 50, h: 140 },
      ]),
      zones: [{ kind: 'goal', x: 1380, y: 300, w: 100, h: 200 }],
      objs: [
        { kind: 'drifter', x: 700, y: 240, q: 3, m: 3 },
        { kind: 'drifter', x: 900, y: 600, q: -3, m: 3 },
      ].concat(motes([[300, 200], [300, 620], [640, 400], [880, 360], [1150, 560], [1180, 220]])),
    },
    {
      name: '4 · Excitation',
      hint: 'Ice blocks the way and only Hot particles melt it. Charge up in the furnace, then Neutral → Plus → Hot. Hot decays fast and is small and quick.',
      states: ['N', 'P', 'M', 'D', 'H'],
      size: { w: 1700, h: 700 },
      start: { x: 130, y: 350, mass: 20 },
      walls: box(1700, 700).concat([
        { x: 1100, y: 0, w: 40, h: 700, kind: 'ice', cap: 30 },
        { x: 380, y: 0, w: 40, h: 250 }, { x: 380, y: 450, w: 40, h: 250 },
      ]),
      zones: [
        { kind: 'hot', x: 520, y: 180, w: 280, h: 340, temp: 75 },
        { kind: 'goal', x: 1520, y: 250, w: 100, h: 200 },
      ],
      objs: motes([[250, 150], [250, 550], [650, 120], [650, 580], [950, 350], [1300, 200], [1300, 500]]),
    },
    {
      name: '5 · Playground',
      hint: 'Everything at once: wells, charged walls, drifters, ice, furnaces. Eject a particle with Space or click. Try feeding a drifter until it goes neutral.',
      states: ['N', 'P', 'M', 'D', 'H'],
      size: { w: 2400, h: 1400 },
      start: { x: 200, y: 700, mass: 26 },
      walls: box(2400, 1400).concat([
        { x: 500, y: 0, w: 40, h: 560 }, { x: 500, y: 840, w: 40, h: 560 },
        { x: 900, y: 300, w: 40, h: 800, q: 6 },
        { x: 1300, y: 0, w: 40, h: 700, kind: 'ice', cap: 40 }, { x: 1300, y: 900, w: 40, h: 500 },
        { x: 1700, y: 400, w: 300, h: 40, q: -6 }, { x: 1700, y: 960, w: 300, h: 40, q: 6 },
      ]),
      wells: [{ x: 1550, y: 700, gm: 2.2e6 }],
      zones: [
        { kind: 'hot', x: 560, y: 120, w: 300, h: 260, temp: 80 },
        { kind: 'cold', x: 560, y: 1020, w: 300, h: 260, temp: 0 },
        { kind: 'goal', x: 2240, y: 600, w: 120, h: 200 },
      ],
      objs: [
        { kind: 'drifter', x: 1100, y: 500, q: 3, m: 3 }, { kind: 'drifter', x: 1100, y: 900, q: -3, m: 3 },
        { kind: 'drifter', x: 1950, y: 700, q: 4, m: 4 },
        { kind: 'rock', x: 760, y: 700, r: 40, m: 20, q: -6 },
      ].concat(motes([[300, 400], [300, 1000], [700, 250], [700, 1150], [1200, 700], [1500, 300], [1500, 1100], [1850, 250], [1850, 1150], [2100, 700]])),
    },
  ];

  if (typeof module !== 'undefined' && module.exports) module.exports = levels; else root.Quanta = Object.assign(root.Quanta || {}, { levels });
})(typeof window !== 'undefined' ? window : globalThis);
