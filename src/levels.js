/* Quanta — level data. States unlock progressively; the state graph itself never changes.
 *
 * Doors (wall kind 'door', with an id) open permanently when a plate (zone kind 'plate',
 * opens: id) has been satisfied for a moment. Plates test the swarm's properties:
 *   plus / minus (net charge), mass (one heavy particle), heat (temperature), small (tiny particles), rock.
 * Freezing levels (freezeMin) drain heat: below the minimum the swarm slowly loses mass.
 */
(function (root) {
  'use strict';

  function box(w, h) {
    return [
      { x: -40, y: -40, w: w + 80, h: 40 }, { x: -40, y: h, w: w + 80, h: 40 },
      { x: -40, y: 0, w: 40, h: h }, { x: w, y: 0, w: 40, h: h },
    ];
  }
  // a vertical wall with a doorway: solid above and below, a closed door in the gap
  function gate(x, h, gapTop, gapBottom, id) {
    return [
      { x: x - 20, y: 0, w: 40, h: gapTop },
      { x: x - 20, y: gapBottom, w: 40, h: h - gapBottom },
      { x: x - 20, y: gapTop, w: 40, h: gapBottom - gapTop, kind: 'door', id },
    ];
  }
  const motes = (pts) => pts.map(([x, y]) => ({ kind: 'mote', x, y }));

  const levels = [
    {
      name: '1 · Doors',
      hint: 'Move: arrows / WASD. Scraping walls makes heat. The door at the end opens when your swarm is Plus (key 1) and rests on the plate for a moment. Then reach the green exit.',
      states: ['N', 'P'],
      size: { w: 1600, h: 700 },
      start: { x: 130, y: 350, mass: 20 },
      walls: box(1600, 700).concat([
        { x: 400, y: 0, w: 40, h: 480 }, { x: 800, y: 220, w: 40, h: 480 }, { x: 1200, y: 0, w: 40, h: 480 },
      ], gate(1440, 700, 300, 400, 'd1')),
      zones: [
        { kind: 'plate', x: 1270, y: 470, w: 130, h: 130, need: 'plus', opens: 'd1' },
        { kind: 'goal', x: 1490, y: 250, w: 100, h: 200 },
      ],
      objs: motes([[300, 540], [420, 600], [620, 300], [820, 110], [1000, 330], [1220, 600], [1330, 330]]),
    },
    {
      name: '2 · Opposites',
      hint: 'It is cold: keep your heat above the line on the gauge, or you lose mass. Scrape walls or use the furnace. Door 1 wants Minus, door 2 wants Plus, and Minus cannot become Plus directly.',
      states: ['N', 'P', 'M'],
      size: { w: 1700, h: 700 },
      start: { x: 200, y: 450, mass: 20 },
      startT: 45, leakScale: 0.6, freezeMin: 15,
      walls: box(1700, 700).concat(gate(520, 700, 290, 410, 'd1'), gate(1100, 700, 290, 410, 'd2')),
      zones: [
        { kind: 'plate', x: 200, y: 180, w: 150, h: 130, need: 'minus', opens: 'd1' },
        { kind: 'plate', x: 760, y: 500, w: 150, h: 130, need: 'plus', opens: 'd2' },
        { kind: 'hot', x: 700, y: 60, w: 260, h: 200, temp: 70 },
        { kind: 'goal', x: 1560, y: 250, w: 100, h: 200 },
      ],
      objs: motes([[300, 600], [420, 300], [700, 350], [1000, 150], [1000, 600], [1300, 350]]),
    },
    {
      name: '3 · Heavy',
      hint: 'Charged drifters hunt you and swallow anything lighter. The exit door opens for a heavy particle: Dense is heavier than they are, so it can eat them too.',
      states: ['N', 'P', 'M', 'D'],
      size: { w: 1500, h: 800 },
      start: { x: 120, y: 420, mass: 18 },
      walls: box(1500, 800).concat([
        { x: 480, y: 280, w: 50, h: 120 }, { x: 780, y: 480, w: 50, h: 140 },
      ], gate(1260, 800, 300, 500, 'd1')),
      zones: [
        { kind: 'plate', x: 640, y: 60, w: 130, h: 130, need: 'mass', value: 4, opens: 'd1' },
        { kind: 'goal', x: 1380, y: 300, w: 100, h: 200 },
      ],
      objs: [
        { kind: 'drifter', x: 900, y: 300, q: 3, m: 3, seek: 60 },
        { kind: 'drifter', x: 760, y: 680, q: -3, m: 3, seek: 60 },
      ].concat(motes([[300, 200], [300, 640], [640, 420], [1000, 560], [1100, 200], [1100, 650]])),
    },
    {
      name: '4 · Excitation',
      hint: 'Cold again, and ice blocks the way: only Hot particles melt it. Warm up in the furnace, then Neutral → Plus → Hot. Hot decays quickly, so be close to the ice before it does.',
      states: ['N', 'P', 'M', 'D', 'H'],
      size: { w: 1700, h: 700 },
      start: { x: 130, y: 350, mass: 20 },
      startT: 45, leakScale: 0.6, freezeMin: 15,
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
      name: '5 · Chain',
      hint: 'Minus opens the first door, a heavy particle the second, and tiny Hot particles the third. Follow the graph: Minus → Dense → Hot. The furnace is your only way to get hot enough.',
      states: ['N', 'P', 'M', 'D', 'H'],
      size: { w: 2100, h: 700 },
      start: { x: 120, y: 450, mass: 22 },
      startT: 45, leakScale: 0.6, freezeMin: 15,
      walls: box(2100, 700).concat(gate(560, 700, 280, 420, 'd1'), gate(1100, 700, 280, 420, 'd2'), gate(1640, 700, 280, 420, 'd3')),
      zones: [
        { kind: 'plate', x: 180, y: 170, w: 150, h: 130, need: 'minus', opens: 'd1' },
        { kind: 'plate', x: 700, y: 480, w: 150, h: 130, need: 'mass', value: 3, opens: 'd2' },
        { kind: 'hot', x: 1130, y: 60, w: 240, h: 200, temp: 75 },
        { kind: 'plate', x: 1470, y: 500, w: 130, h: 130, need: 'small', opens: 'd3' },
        { kind: 'goal', x: 1960, y: 250, w: 100, h: 200 },
      ],
      objs: motes([[300, 600], [420, 300], [800, 200], [950, 600], [1300, 450], [1800, 200], [1800, 550]]),
    },
    {
      name: '6 · Playground',
      hint: 'Everything at once: wells, charged walls, drifters, rocks, ice, furnaces. Eject a particle with Space or click. Try feeding a drifter until it goes neutral.',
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
