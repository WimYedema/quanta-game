/* Quanta — levels. One level, built to show the game: you do not steer. Fields push charged particles,
 * momentum carries you, and the only decision is which state to be in. (The old shooter levels are in git history.) */
(function (root) {
  'use strict';
  const B = typeof module !== 'undefined' && module.exports ? require('./builder.js') : root.Quanta.builder;
  const { W, box, row } = B;
  const H = 2400;

  const field = (x, y, w, h, fx, fy, strength) => ({ kind: 'field', x, y, w, h, fx, fy, strength });
  const door = (x, y, w, h, kind) => ({ x, y, w, h, kind: 'membrane', filter: { kind } });

  const levels = [
    {
      name: 'Coast',
      hint: 'You cannot steer. Swipe up (or press W) to become Plus: the field pushes Plus along its arrows. Minus goes the other way. Neutral is not pushed, and keeps its speed. Dense is heavy and stops quickly. Hold the pointer or Shift to slow time while you choose.',
      coast: true, heatless: true, states: ['N', 'P', 'M', 'D'], needMass: 12,
      size: { w: W, h: H }, start: { x: 70, y: 2330, mass: 22 },
      walls: box(W, H).concat(
        row(2100, [{ x0: 470, x1: 640 }]),                       // roof of the first corridor, open into the shaft
        [{ x: 440, y: 1160, w: 30, h: 940 }],                    // shaft wall
        row(1130, [{ x0: 470, x1: 640 }]),                       // floor of the long corridor
        [door(470, 1400, 170, 30, 'minus')],                     // only Minus passes
        row(910, [{ x0: 200, x1: 400 }]),                        // roof of the long corridor: one gap, leading into a chimney
        [{ x: 170, y: 560, w: 30, h: 350 }, { x: 400, y: 560, w: 30, h: 350 }],   // chimney walls
        [door(200, 560, 200, 30, 'heavy')],                      // at the top of the chimney: only Dense passes
        row(330, [])),                                           // ceiling of the exit room
      zones: [
        field(0, 2130, 440, 270, 1, 0, 0.8),                     // 1  pushes Plus right
        field(440, 1830, 200, 570, 0, -1, 0.7),                  // 2  pushes Plus up the shaft
        field(470, 1430, 170, 400, 0, -1, 0.15),                 //    a faint tail of the shaft field below the door: coasting still works, but a stalled swarm always drifts somewhere
        field(470, 1130, 170, 270, 0, 1, 0.5),                   // 3  above the door: pushes Minus up
        field(400, 940, 240, 190, 1, 0, 0.4),                    // 4  the long corridor pushes Minus left
        field(0, 940, 200, 190, 1, 0, 0.4),
        field(200, 590, 200, 540, 0, 1, 0.5),                    // 5  column and chimney: pushes Minus up
        { kind: 'goal', x: 0, y: 360, w: W, h: 200 },
      ],
      objs: [],
    },
  ];

  if (typeof module !== 'undefined' && module.exports) module.exports = levels; else root.Quanta = Object.assign(root.Quanta || {}, { levels });
})(typeof window !== 'undefined' ? window : globalThis);
