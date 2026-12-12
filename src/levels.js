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
      coast: true, heatless: true, states: ['N', 'P', 'M', 'D'], needMass: 10,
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
        { kind: 'current', x: 200, y: 590, w: 200, h: 200, fx: 0, fy: -1, strength: 0.4 },   //    a slow draught below the heavy door: Dense (which fields cannot move) creeps through instead of stalling
        { kind: 'goal', x: 0, y: 360, w: W, h: 200 },
      ],
      objs: [],
    },
  ];

  // Levels 2 and 3 are written as editor specs, so they are also a check that the editor can express a real level.
  const D = B.defaults, it = (t, o) => Object.assign(D(t), o);
  // Level 2: railway points. The fork is set towards a loop; passing the pad flips it for the way back.
  const points = B.compile({
    name: 'Points', length: 2200, head: 70, startX: 110, startMass: 22, needMass: 12, states: ['N', 'P', 'M', 'D'],
    hint: 'The track forks. The way up is shut (amber) and its current carries you back down the open branch. Cross the pad and the points flip. Then come back. The faint swarm shows one way round (G hides it).',
    items: [
      it('field', { x: 0, y: 1300, w: 200, h: 900, dir: 'up', strength: 0.4 }),                          // shaft one, right at the start: Plus climbs
      it('field', { x: 200, y: 1930, w: 440, h: 270, dir: 'right', strength: 0.7 }),
      it('current', { x: 200, y: 1930, w: 440, h: 270, dir: 'left', strength: 0.3 }),                         // a gentle current back towards the first shaft                     // the bottom: Minus is pushed back to the left
      it('row', { y: 1900, x0: 0, x1: 200, x0b: 490, x1b: 640 }),                                        // roof of the bottom room, two openings
      it('vwall', { x: 345, y: 1270, w: 290, h: 630 }),                                                  // the block in the middle of the loop
      it('row', { y: 1270, x0: 0, x1: 200, x0b: 490, x1b: 640 }),                                        // floor of the corridor, two openings
      it('field', { x: 0, y: 1000, w: 490, h: 270, dir: 'right', strength: 0.55 }),                      // corridor: Plus goes right
      it('field', { x: 490, y: 1000, w: 150, h: 270, dir: 'up', strength: 0.5 }),                        // the fork: Plus is lifted, Minus is pressed down
      it('field', { x: 490, y: 1300, w: 150, h: 900, dir: 'up', strength: 0.3 }),                        // the down branch: Minus falls (gently)
      it('gate', { x: 490, y: 1270, w: 150, h: 30, id: 'a', open: 'open', flow: 'up', reach: 260, fstrength: 0.4 }),   // once shut: carries you back up to the fork                             // down branch: open to start with
      it('gate', { x: 490, y: 970, w: 150, h: 30, id: 'b', open: 'closed', flow: 'down', reach: 260, fstrength: 0.4 }),    // shut: a current carries you back down to the pad                            // up branch: shut to start with
      it('switch', { x: 490, y: 1450, w: 150, h: 60, needs: 'any', need: 6, id: 'a', id2: 'b', act: 'toggle' }),
      it('row', { y: 970, x0: 490, x1: 640 }),
      it('field', { x: 490, y: 500, w: 150, h: 470, dir: 'up', strength: 0.6 }),
      it('vwall', { x: 475, y: 560, h: 410 }),
      it('exit', { x: 0, y: 360, w: 640, h: 200 }),
    ],
  });
  points.custom = false; levels.push(points);

  // Level 3: a pad (a button) opens a gate. The gate is in the way, the pad is the other way.
  const relay = B.compile({
    name: 'Relay', length: 2200, head: 70, startX: 320, startMass: 22, needMass: 12, states: ['N', 'P', 'M', 'D'],
    hint: 'You are in a stream. While the amber gate is shut it flows back along the corridor to the pad on the far wall; touch the pad and it reverses and carries you through the gate. Charge only nudges you across the stream.',
    items: [
      it('field', { x: 240, y: 1300, w: 160, h: 900, dir: 'up', strength: 0.4 }),                       // the shaft is right above the start: Plus climbs
      it('row', { y: 1900, x0: 240, x1: 400 }),
      it('vwall', { x: 225, y: 1270, h: 630 }), it('vwall', { x: 415, y: 1270, h: 630 }),
      it('row', { y: 1270, x0: 240, x1: 400 }),                                                          // floor of the corridor
      it('field', { x: 0, y: 1000, w: 460, h: 270, dir: 'right', strength: 0.55 }),                      // corridor: Plus goes right, Minus goes left
      it('gate', { x: 460, y: 1000, w: 30, h: 270, id: 'a' }),
      it('stream', { x1: 440, y1: 1135, x2: 40, y2: 1135, width: 250, speed: 110, gate: 'a', when: 'closed' }),   // shut: the corridor flows back towards the pad
      it('stream', { x1: 40, y1: 1135, x2: 565, y2: 1135, width: 250, speed: 110, gate: 'a', when: 'open' }),    // open: the same water runs the other way, through the gate
      it('stream', { x1: 565, y1: 1135, x2: 565, y2: 450, width: 140, speed: 110, gate: 'a', when: 'open' }),                             // and up the far shaft to the exit
      it('switch', { x: 0, y: 1000, w: 44, h: 270, needs: 'any', need: 6, id: 'a', act: 'open' }),
      it('row', { y: 970, x0: 490, x1: 640 }),                                                           // roof, open over the far end
      it('field', { x: 490, y: 500, w: 150, h: 770, dir: 'up', strength: 0.6 }),                         // far end: Plus rises
      it('vwall', { x: 475, y: 560, h: 410 }),
      it('exit', { x: 0, y: 360, w: 640, h: 200 }),
    ],
  });
  relay.custom = false; levels.push(relay);

  // Level 4: a fork in the river. The stream splits round a divider; charge decides which way you go, and the wrong branch is a drain.
  const fork = B.compile({
    name: 'Fork', length: 2200, head: 70, startX: 320, startMass: 22, needMass: 14, states: ['N', 'P', 'M', 'D'],
    hint: 'The river splits. The left branch leads to the exit, the right one to a drain. A field in the junction pushes Plus left and Minus right; Neutral just goes where the water takes it, half and half. Plus is the safe choice.',
    items: [
      it('row', { y: 1560, x0: 220, x1: 420 }),
      it('vwall', { x: 320, y: 700, w: 30, h: 650 }),                                                    // the divider
      it('vwall', { x: 55, y: 700, w: 30, h: 860 }), it('vwall', { x: 585, y: 700, w: 30, h: 860 }),
      it('stream', { x1: 320, y1: 2190, x2: 320, y2: 1420, width: 220, speed: 130 }),
      it('stream', { x1: 320, y1: 1420, x2: 190, y2: 1180, width: 240, speed: 130 }), it('stream', { x1: 190, y1: 1180, x2: 190, y2: 450, width: 230, speed: 130 }),
      it('stream', { x1: 320, y1: 1420, x2: 450, y2: 1180, width: 240, speed: 130 }), it('stream', { x1: 450, y1: 1180, x2: 450, y2: 450, width: 230, speed: 130 }),
      it('field', { x: 70, y: 1250, w: 500, h: 270, dir: 'left', strength: 0.25 }),
      it('exit', { x: 0, y: 360, w: 320, h: 200 }), it('drain', { x: 320, y: 360, w: 320, h: 200 }),
    ],
  });
  fork.custom = false; levels.push(fork);

  // Level 5: sorting. A Minus-only door, then a fork whose two lanes are sorted by weight: only Dense particles are carried into the right branch (the exit).
  const sort = B.compile({
    name: 'Sort', length: 2200, head: 70, startX: 320, startMass: 22, needMass: 10, states: ['N', 'P', 'M', 'D'],
    hint: 'First the door: only Minus passes. After it the river splits into two lanes by weight. The left lane is the light particles' and ends in a drain; the right (violet) lane is the heavy ones' and leads to the exit. Become Dense after the door, before the fork.',
    items: [
      it('row', { y: 1750, x0: 220, x1: 420, filter: 'minus' }),
      it('row', { y: 1560, x0: 220, x1: 420 }),
      it('vwall', { x: 320, y: 700, w: 30, h: 650 }),
      it('vwall', { x: 55, y: 700, w: 30, h: 860 }), it('vwall', { x: 585, y: 700, w: 30, h: 860 }),
      it('stream', { x1: 320, y1: 2190, x2: 320, y2: 1420, width: 220, speed: 130 }),
      it('stream', { x1: 320, y1: 1420, x2: 190, y2: 1180, width: 240, speed: 130, for: 'light' }), it('stream', { x1: 190, y1: 1180, x2: 190, y2: 450, width: 230, speed: 130, for: 'light' }),
      it('stream', { x1: 320, y1: 1420, x2: 450, y2: 1180, width: 240, speed: 130, for: 'heavy' }), it('stream', { x1: 450, y1: 1180, x2: 450, y2: 450, width: 230, speed: 130, for: 'heavy' }),
      it('drain', { x: 0, y: 360, w: 320, h: 200 }), it('exit', { x: 320, y: 360, w: 320, h: 200 }),
    ],
  });
  sort.hintPlan = [[0, 'M'], [6, 'D']];      // the solver cannot find this one (the beam loses it behind the door), so the flow follows this hand-made route
  sort.custom = false; levels.push(sort);

  if (typeof module !== 'undefined' && module.exports) module.exports = levels; else root.Quanta = Object.assign(root.Quanta || {}, { levels });
})(typeof window !== 'undefined' ? window : globalThis);
