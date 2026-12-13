/* Quanta — levels. You are part of a river: it carries you, and the state you are in decides what the world does to you:
 * charge picks a branch, a magnet bends you, a drain swallows you unless you are Dense, a source feeds one state, mass makes you slow to turn,
 * a resonator answers swipes on its beat, radiation knocks a few particles loose into a state of their own, and a core you carry opens a state (Ion).
 * Every wrong branch loops back to the start, so a mistake costs a lap (and a few particles), not the level.
 * (The square levels Sluice, Fork, Sort and Delta, and the shooter and Coast levels before them, are in git history.) */
(function (root) {
  'use strict';
  const B = typeof module !== 'undefined' && module.exports ? require('./builder.js') : root.Quanta.builder;
  const D = B.defaults, it = (t, o) => Object.assign(D(t), o);
  const levels = [];

  // Level 1: the river. Charge picks the branch: a field at the fork sends Plus to the exit and Minus round the loop (back to the start, past two small drains).
  const river = B.compile({
  name: 'River', length: 2400, head: 60, startX: 320, startMass: 22, needMass: 10, states: ['P', 'M', 'D'], startState: 'M',
  hint: 'You are part of the river. At the fork a field pushes Plus left, towards the exit, and Minus right, round the loop and back. Swipe up to become Plus before the fork.',
  items: [
    it('stream', { x1: 320, y1: 2390, x2: 320, y2: 1440, via: '320,2150 230,1900 320,1680', round: 140, width: 200, speed: 160 }),
    it('stream', { x1: 320, y1: 1440, x2: 150, y2: 430, via: '150,1230', round: 140, width: 190, speed: 160, for: 'light' }),                 // the way out
    it('stream', { x1: 320, y1: 1440, x2: 340, y2: 2320, via: '500,1230 520,2250', round: 140, width: 170, speed: 160, for: 'heavy', other: 0.85 }),       // the loop back
    it('field', { x: 150, y: 1350, w: 320, h: 200, dir: 'left', strength: 0.45 }),
    it('vwall', { x: 330, y: 0, w: 60, h: 1300 }),
    it('vwall', { x: 428, y: 1650, w: 14, h: 560 }),
    it('drain', { x: 500, y: 1700, w: 40, h: 40, cap: 3 }), it('drain', { x: 480, y: 2000, w: 40, h: 40, cap: 3 }),
    it('exit', { x: 0, y: 360, w: 300, h: 200 }),
  ],
});
  river.hintPlan = [[0.5, 'P']];
  river.custom = false; levels.push(river);

  // Level 2: the gauntlet. Drains only swallow small particles, so Dense passes over them; but Dense is heavy and cannot take the sharp bend after them (it swings wide, round the loop).
  const gauntlet = B.compile({
  name: 'Gauntlet', length: 2600, head: 60, startX: 320, startMass: 22, needMass: 9, states: ['P', 'M', 'D'], startState: 'P',
  hint: 'Drains only swallow small particles: Dense passes over them. But Dense is heavy and cannot take the sharp bend after them; it swings wide, round the loop. Dense through the drains, then light again before the bend.',
  items: [
    it('stream', { x1: 320, y1: 2590, x2: 320, y2: 1330, via: '320,2250', width: 170, speed: 160 }),                                  // up through the gauntlet
    it('stream', { x1: 320, y1: 1330, x2: 140, y2: 430, via: '320,1180 140,1050', round: 110, width: 170, speed: 160, for: 'light' }),   // the sharp bend to the exit
    it('stream', { x1: 320, y1: 1330, x2: 330, y2: 2480, via: '330,1050 540,1050 540,2400', round: 170, width: 170, speed: 160, for: 'heavy', other: 0.85 }),   // wide: the loop back
    it('vwall', { x: 230, y: 1450, w: 14, h: 1000 }), it('vwall', { x: 410, y: 1450, w: 14, h: 1000 }),
    it('vwall', { x: 240, y: 0, w: 40, h: 960 }),
    it('row', { y: 930, x0: 0, x1: 260, sx0: 260, sx1: 640 }),                              // roof over the loop: heavy particles that fly wide bounce back into it
    it('drain', { x: 300, y: 2050, w: 40, h: 40, cap: 5 }), it('drain', { x: 300, y: 1850, w: 40, h: 40, cap: 5 }), it('drain', { x: 300, y: 1650, w: 40, h: 40, cap: 5 }),
    it('exit', { x: 0, y: 360, w: 220, h: 200 }),
  ],
});
  gauntlet.hintPlan = [[1, 'D'], [9, 'P']];
  gauntlet.custom = false; levels.push(gauntlet);

  // Level 3: the tug. A cargo: a body that obeys the same rules as you. Minus tows the + cargo out of its bay, Plus shoves it into the socket, and the socket
  // holds the gate open only while the cargo sits in it. The right branch loops back to the start (a miss costs a lap, and the drains on the loop a few particles);
  // once the gate is open, Dense takes the heavy lane out. All the water is bent streams: no square corners.
  const tug = B.compile({
    name: 'Tug', length: 2800, head: 60, startX: 320, startMass: 22, needMass: 9, states: ['P', 'M', 'D'], startState: 'P',
    hint: 'A + cargo floats in the bay on the left. Minus pulls it along, Plus pushes it away. Past the fork, shove it into the still water on the right (the socket): the gate stays open only while it sits there. The loop brings you round again; then be Dense, and the heavy lane takes you out.',
    items: [
      it('stream', { x1: 320, y1: 2790, x2: 330, y2: 1360, via: '320,2400 170,2150 170,1650', round: 160, width: 210, speed: 160 }),          // up from the start, round the bay, to the junction
      it('stream', { x1: 330, y1: 1360, x2: 340, y2: 2690, via: '520,1130 465,1600 520,2560', round: 160, width: 170, speed: 160, gate: 'a', when: 'closed' }),   // the loop: up and right, down the right side, back into the river
      it('stream', { x1: 330, y1: 1360, x2: 340, y2: 2690, via: '520,1130 465,1600 520,2560', round: 160, width: 170, speed: 160, gate: 'a', when: 'open', for: 'light' }),
      it('stream', { x1: 330, y1: 1360, x2: 170, y2: 420, via: '170,1150', round: 140, width: 190, speed: 160, gate: 'a', when: 'open', for: 'heavy' }),   // the way out, only while the gate is open
      it('field', { x: 330, y: 1150, w: 200, h: 260, dir: 'right', strength: 0.3 }),          // past the junction: Plus (and the + cargo) are pushed right, out towards the socket
      it('vwall', { x: 360, y: 0, w: 120, h: 1250 }),                                       // the island
      it('row', { y: 970, x0: 0, x1: 300, sx0: 420, sx1: 640 }),                           // roof over the right side
      it('gate', { x: 0, y: 950, w: 300, h: 30, id: 'a', open: 'closed' }),
      it('switch', { x: 570, y: 1000, w: 70, h: 720, needs: 'cargo', hold: 'hold', id: 'a', act: 'open' }),   // the socket: the still water by the right wall, where the loop bends away from it
      it('vwall', { x: 420, y: 1700, w: 24, h: 930 }),                                     // between the river and the way back
      it('cargo', { x: 90, y: 2500, q: 2, m: 2, r: 16, floats: 'floats' }),   // a buoy: it floats over the drains on the loop
      it('row', { y: 2380, x0: 200, x1: 640, sx0: 0, sx1: 200 }),                          // the bay's roof: the cargo stays put until something pulls it
      it('drain', { x: 500, y: 1850, w: 40, h: 40, cap: 2 }), it('drain', { x: 470, y: 2250, w: 40, h: 40, cap: 2 }),   // each lap round the loop costs a few particles (drains fill up, so never the lot)
      it('exit', { x: 0, y: 360, w: 300, h: 200 }),
    ],
  });
  tug.hintPlan = [[0.5, 'M'], [13, 'P'], [32, 'D']];   // tow, shove, (a lap), Dense out. The solver only finds fragile ways through cargo levels, so the flow follows this one
  tug.custom = false; levels.push(tug);

  // Level 4: the spring. You start too small; the source feeds only Minus. Then drains that only Dense passes, then a fork only Plus takes to the exit. Three changes, each for a reason.
  const spring = B.compile({
  name: 'Spring', length: 2900, head: 60, startX: 320, startMass: 14, needMass: 16, states: ['P', 'M', 'D'], startState: 'P',
  hint: 'You are too small to finish (save 16). The spring feeds you, but only while you are Minus. Then the drains: Dense passes over them. At the fork the field sends Plus left to the exit; anything else goes round again, past the spring.',
  items: [
    it('stream', { x1: 320, y1: 2890, x2: 320, y2: 1330, via: '320,2600', width: 180, speed: 160 }),
    it('source', { x: 230, y: 2150, w: 180, h: 380, feeds: 'M', amount: 14, rate: 5, regen: 0.4 }),
    it('vwall', { x: 220, y: 1450, w: 14, h: 1350 }), it('vwall', { x: 420, y: 1450, w: 14, h: 1350 }),
    it('drain', { x: 300, y: 1950, w: 40, h: 40, cap: 5 }), it('drain', { x: 300, y: 1750, w: 40, h: 40, cap: 5 }), it('drain', { x: 300, y: 1550, w: 40, h: 40, cap: 5 }),
    it('stream', { x1: 320, y1: 1330, x2: 140, y2: 430, via: '140,1120', round: 140, width: 180, speed: 160, for: 'light' }),
    it('stream', { x1: 320, y1: 1330, x2: 330, y2: 2780, via: '510,1120 530,2700', round: 150, width: 160, speed: 160, for: 'heavy', other: 0.85 }),
    it('field', { x: 140, y: 1230, w: 340, h: 200, dir: 'left', strength: 0.45 }),
    it('vwall', { x: 330, y: 0, w: 60, h: 1180 }),
    it('row', { y: 1000, x0: 0, x1: 300, sx0: 360, sx1: 640 }),
    it('exit', { x: 0, y: 360, w: 300, h: 200 }),
  ],
});
  spring.hintPlan = [[0.5, 'M'], [5, 'D'], [9.5, 'P']];
  spring.custom = false; levels.push(spring);

  // Level 5: the magnet. Moving charges curve: Plus clockwise, Minus anticlockwise, Dense straight on. Rising into the first basin, Plus turns right (out); falling into the second, Minus turns east (out).
  const magnet = B.compile({
  name: 'Magnet', length: 2600, head: 60, startX: 320, startMass: 22, needMass: 10, states: ['P', 'M', 'D'], startState: 'M',
  hint: 'In a magnetic field a moving charge curves: Plus turns clockwise, Minus anticlockwise, Dense goes straight on. In the first basin you rise, and Plus turns right, out. The second you fall into: which way out is it now?',
  items: [
    // basin 1: you rise into it; Plus turns right (clockwise), out
    it('stream', { x1: 320, y1: 2590, x2: 320, y2: 2010, width: 180, speed: 170 }),
    it('vwall', { x: 220, y: 2010, w: 14, h: 440 }), it('vwall', { x: 420, y: 2010, w: 14, h: 440 }),
    it('magnet', { x: 100, y: 1760, w: 400, h: 250, strength: 1 }),
    it('stream', { x1: 440, y1: 1890, x2: 320, y2: 820, via: '600,1890 600,520 320,520', round: 110, width: 110, speed: 170 }),   // right: up the side, over the top, and down into basin 2
    it('stream', { x1: 200, y1: 1890, x2: 300, y2: 2560, via: '60,1890 60,2480', round: 90, width: 120, speed: 160 }),   // left: round again
    it('stream', { x1: 320, y1: 1780, x2: 60, y2: 1820, via: '320,1640 60,1640', round: 90, width: 140, speed: 160 }),   // straight on: round again
    it('row', { y: 1540, x0: 0, x1: 130, sx0: 0, sx1: 520 }),                                // roof over basin 1 (open on the far left, where basin 2's misses fall back)
    it('vwall', { x: 530, y: 650, w: 20, h: 1150 }),                                           // the right channel's inner wall
    // basin 2: you fall into it; now Minus (anticlockwise) turns east, out
    it('vwall', { x: 230, y: 430, w: 14, h: 350 }), it('vwall', { x: 410, y: 600, w: 14, h: 180 }),   // the chute down into basin 2
    it('row', { y: 400, x0: 0, x1: 0, sx0: 220, sx1: 640 }),                                 // roof over the top: the turn into the chute
    it('magnet', { x: 100, y: 780, w: 410, h: 300, strength: 1 }),
    it('stream', { x1: 420, y1: 850, x2: 480, y2: 1060, via: '480,850', round: 50, width: 120, speed: 140 }),           // east: into the exit
    it('stream', { x1: 220, y1: 850, x2: 60, y2: 1700, via: '70,850', round: 90, width: 120, speed: 160 }),             // west: down the left, back to basin 1's loop
    it('stream', { x1: 320, y1: 1080, x2: 70, y2: 1430, via: '320,1430', round: 90, width: 130, speed: 160 }),          // straight down: the same
    it('drain', { x: 40, y: 2150, w: 40, h: 40, cap: 3 }),                                    // a lap round costs a few particles
    it('exit', { x: 440, y: 960, w: 80, h: 160 }),
  ],
});
  magnet.hintPlan = [[0.5, 'P'], [14, 'M']];
  magnet.custom = false; levels.push(magnet);

  // Level 6: the chorus. A slow pool that is a resonator: swipe between Plus and Minus on its beat while you drift through, and the gate at the top opens; miss, and the water takes you round.
  const chorus = B.compile({
  name: 'Chorus', length: 2800, head: 60, startX: 320, startMass: 22, needMass: 10, states: ['P', 'M', 'D'], startState: 'P',
  hint: 'The pool is a resonator. While you drift through it, swipe between Plus and Minus on its beat (the ring round you closes on the beat): four in a row and the gate opens. Miss, and the water takes you round again.',
  items: [
    it('stream', { x1: 320, y1: 2790, x2: 320, y2: 2250, width: 200, speed: 160 }),                            // the run in
    it('stream', { x1: 320, y1: 2250, x2: 320, y2: 1330, width: 270, speed: 65 }),                             // the pool: slow
    it('resonator', { x: 175, y: 1340, w: 290, h: 910, beat: 1.5, need: 4, tol: 0.3, maxGap: 2, id: 'a', act: 'open' }),
    it('vwall', { x: 168, y: 1340, w: 14, h: 1360 }), it('vwall', { x: 472, y: 1450, w: 14, h: 1250 }),
    it('gate', { x: 182, y: 1250, w: 284, h: 30, id: 'a', open: 'closed' }),
    it('row', { y: 1250, x0: 182, x1: 466, sx0: 0, sx1: 640 }),
    it('stream', { x1: 320, y1: 1330, x2: 340, y2: 2720, via: '540,1350 560,2640', round: 120, width: 150, speed: 160, gate: 'a', when: 'closed' }),   // shut: round again
    it('stream', { x1: 320, y1: 1330, x2: 320, y2: 430, width: 220, speed: 160, gate: 'a', when: 'open' }),                                         // open: up and out
    it('drain', { x: 540, y: 1900, w: 40, h: 40, cap: 3 }),
    it('exit', { x: 0, y: 360, w: 640, h: 200 }),
  ],
});
  chorus.hintPlan = [[4.5, 'M'], [6, 'P'], [7.5, 'M'], [9, 'P']];
  chorus.custom = false; levels.push(chorus);

  // Level 7: the halo. Radiation flips the charge of a few particles, which then go their own way until you take on their state. Only Plus leaves at the fork, and you need 18 of 22:
  // cross as Minus (the hit particles turn Plus, and are yours again when you switch at the fork) or shield yourself as Dense. The radiation reaches the fork, so crossing as Plus and fixing it afterwards does not work.
  const halo = B.compile({
  name: 'Halo', length: 2800, head: 60, startX: 320, startMass: 22, needMass: 17, states: ['P', 'M', 'D'], startState: 'P',
  hint: 'Radiation flips the charge of a few particles: they go their own way until you take on their state. Only Plus reaches the exit at the fork, and you must bring 17. Dense is immune, but what if you cross it as Minus?',
  items: [
    it('stream', { x1: 320, y1: 2790, x2: 320, y2: 1410, width: 200, speed: 160 }),
    it('vwall', { x: 210, y: 1600, w: 14, h: 1080 }), it('vwall', { x: 430, y: 1600, w: 14, h: 1080 }),
    it('radiation', { x: 217, y: 1470, w: 206, h: 880, rate: 2.5 }),   // right up to the fork: there is no 'afterwards' to fix your cloud in
    it('stream', { x1: 320, y1: 1410, x2: 150, y2: 430, via: '150,1200', round: 140, width: 190, speed: 160 }),
    it('stream', { x1: 320, y1: 1410, x2: 340, y2: 2740, via: '510,1200 525,2670', round: 140, width: 170, speed: 160 }),
    it('field', { x: 150, y: 1300, w: 320, h: 200, dir: 'left', strength: 0.6 }),
    it('vwall', { x: 330, y: 0, w: 60, h: 1260 }),
    it('drain', { x: 505, y: 1900, w: 40, h: 40, cap: 3 }),
    it('exit', { x: 0, y: 360, w: 300, h: 200 }),
  ],
});
  halo.hintPlan = [[0.5, 'M'], [8.5, 'P']];
  halo.custom = false; levels.push(halo);

  // Level 8: the core. A body that carries a trait: touch the core and Ion opens (heavy and Plus at once) while you carry it. The drains run into the fork:
  // Plus is eaten, Dense is not steered, Ion is neither. The drains line the edges, so the core is safe in the middle of an Ion cloud; lose it and you drop to Dense (it goes home).
  const core = B.compile({
  name: 'Core', length: 2900, head: 60, startX: 320, startMass: 22, needMass: 16, states: ['P', 'M', 'D'], startState: 'P',
  hint: 'Touch the core: while you carry it, Ion is open, heavy and Plus at once. The drains run right into the fork: Plus is eaten, Dense is not steered. Ion is neither. Lose the core and you drop to Dense; it goes back home.',
  items: [
    it('stream', { x1: 320, y1: 2890, x2: 320, y2: 1440, via: '320,2150', round: 140, width: 190, speed: 160 }),
    it('core', { x: 320, y: 2450, grants: 'I' }),
    it('vwall', { x: 220, y: 1560, w: 14, h: 560 }), it('vwall', { x: 420, y: 1560, w: 14, h: 560 }),
    it('drain', { x: 232, y: 1950, w: 50, h: 40, cap: 5 }), it('drain', { x: 358, y: 1800, w: 50, h: 40, cap: 5 }), it('drain', { x: 232, y: 1650, w: 50, h: 40, cap: 5 }), it('drain', { x: 358, y: 1500, w: 50, h: 40, cap: 5 }), it('drain', { x: 232, y: 1400, w: 50, h: 40, cap: 5 }), it('drain', { x: 205, y: 1300, w: 50, h: 40, cap: 5 }),   // one more inside the fork: even a nimble Dense-then-Plus meets it   // along the edges: a wide light cloud brushes them, the core in the middle of an Ion cloud is safe
    it('stream', { x1: 320, y1: 1440, x2: 150, y2: 430, via: '150,1230', round: 140, width: 190, speed: 160, for: 'light', other: 0.85 }),
    it('stream', { x1: 320, y1: 1440, x2: 340, y2: 2800, via: '500,1230 520,2700', round: 140, width: 170, speed: 160, for: 'heavy', other: 0.85 }),
    it('field', { x: 150, y: 1330, w: 320, h: 230, dir: 'left', strength: 0.6 }),
    it('vwall', { x: 330, y: 0, w: 60, h: 1300 }),
    it('row', { y: 1060, x0: 0, x1: 0, sx0: 360, sx1: 640 }),                                 // roof over the loop: heavy particles that fly wide bounce back into it
    it('exit', { x: 0, y: 360, w: 300, h: 200 }),
  ],
});
  core.hintPlan = [[3.5, 'I']];
  core.custom = false; levels.push(core);

  if (typeof module !== 'undefined' && module.exports) module.exports = levels; else root.Quanta = Object.assign(root.Quanta || {}, { levels });
})(typeof window !== 'undefined' ? window : globalThis);
