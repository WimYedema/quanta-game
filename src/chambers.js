/* Quanta — the chambers of zone 1, the Circuit. Built with the builder, like the levels; joined into the run by run.js.
 * They come from the Rapids sketches: charged plates (walls that push and pull by charge, some swapping on the beat), a stone to throw into a sink,
 * a sieve, and chambers that run sideways and downhill as well as up. Every chamber has a hintPlan (a timed plan the tests replay).
 * A chamber marked `hidden` is skipped by the run's normal order: only an exit that names it (`to`) leads there. */
(function (root) {
  'use strict';
  const B = typeof module !== 'undefined' && module.exports ? require('./builder.js') : root.Quanta.builder;
  const D = B.defaults, it = (t, o) => Object.assign(D(t), o);
  const plate = (y, a, b, o) => it('row', Object.assign({ y, x0: 0, x1: 0, sx0: a, sx1: b }, o || {}));   // a solid wall row from a to b (charged if o.charge)
  const chambers = [];
  const add = (spec, plan, extra) => { const l = B.compile(spec); l.hintPlan = plan; l.custom = false; Object.assign(l, extra || {}); chambers.push(l); return l; };

  // 1. Bus: up the left, along the top, down the right, out at the side. The plates face the other way on every leg.
  add({
    name: 'Bus', width: 1100, length: 1500, startX: 160, startY: 1400, startMass: 22, needMass: 12, states: ['P', 'M', 'D', 'I'], startState: 'P',
    lines: [{ t: 0.6, text: 'The Circuit. Bus lines, packet: the walls carry charge, and charge pushes. Red pushes Plus away, blue pushes Minus away.' },
      { t: 7, text: 'Along the top the plates are the other way round. Keep up.' },
      { at: 'ready', text: 'You found the read-out on the side. Read-outs are not always at the top.' }],
    items: [
      it('stream', { x1: 160, y1: 1490, x2: 1060, y2: 1300, via: '160,330 950,330 950,1300', round: 160, width: 250, speed: 190 }),
      // up: + on the left, − on the right, sinks on the right bank: Minus is pushed away from them, Plus into them
      it('vwall', { x: 58, y: 420, w: 16, h: 1080, charge: 'plus' }), it('vwall', { x: 262, y: 480, w: 16, h: 1020, charge: 'minus' }),
      it('drain', { x: 232, y: 1150, w: 22, h: 50, cap: 4 }), it('drain', { x: 232, y: 900, w: 22, h: 50, cap: 4 }), it('drain', { x: 232, y: 650, w: 22, h: 50, cap: 4 }),
      // along the top: + above, − below, sinks along the top: now Plus is the one pushed clear
      plate(222, 270, 870, { charge: 'plus' }), plate(430, 330, 850, { charge: 'minus' }),
      it('drain', { x: 420, y: 240, w: 50, h: 22, cap: 4 }), it('drain', { x: 640, y: 240, w: 50, h: 22, cap: 4 }),
      // down: + on both sides, sinks on both banks: Plus rides the middle
      it('vwall', { x: 848, y: 450, w: 16, h: 760, charge: 'plus' }), it('vwall', { x: 1052, y: 330, w: 16, h: 880, charge: 'plus' }),
      it('drain', { x: 858, y: 800, w: 22, h: 50, cap: 4 }), it('drain', { x: 1022, y: 950, w: 22, h: 50, cap: 4 }),
      it('vwall', { x: 560, y: 450, w: 560, h: 1050 }),
      it('exit', { x: 1000, y: 1230, w: 100, h: 160, label: 'east port' }),
    ],
  }, [[0.25, 'M'], [5.5, 'P']], { checkpoint: true });

  // 2. Throw: a + stone waits in a pocket. Minus pulls it out and tows it; one swipe to Plus throws it ahead, the + plates aim it, and it plugs the sink.
  //    The stone has a sail (the water carries it a little faster than you), so a towed stone rides at the front of the cloud and a swipe throws it forward, not back.
  add({
    name: 'Throw', width: 640, length: 1500, startX: 320, startY: 1420, startMass: 22, needMass: 13, states: ['P', 'M', 'D', 'I'], startState: 'P',
    lines: [{ t: 0.6, text: 'A loose charge in a pocket. Take it with you, packet: Minus holds a Plus stone close.' },
      { t: 4, text: 'Plus pushes it away. The plates aim it. Mind the sink.' },
      { at: 'ready', text: 'Clever. You plugged my sink with my stone. I will have that cleared.' }],
    items: [
      it('stream', { x1: 320, y1: 1490, x2: 320, y2: 20, width: 260, speed: 170 }),
      it('vwall', { x: 180, y: 0, w: 16, h: 1080 }), it('vwall', { x: 180, y: 1260, w: 16, h: 240 }), it('vwall', { x: 460, y: 0, w: 16, h: 1500 }),
      it('vwall', { x: 68, y: 1072, w: 16, h: 204 }), plate(1072, 60, 196), plate(1260, 60, 196),      // the pocket
      it('cargo', { x: 160, y: 1170, q: 2, m: 3, r: 16, sail: 1.5 }),
      it('vwall', { x: 196, y: 560, w: 16, h: 420, charge: 'plus' }), it('vwall', { x: 444, y: 560, w: 16, h: 420, charge: 'plus' }),
      it('drain', { x: 196, y: 470, w: 248, h: 60, cap: 0, eats: 'all' }),                           // the sink: bottomless, wall to wall
      it('exit', { x: 190, y: 40, w: 260, h: 140 }),
    ],
  }, [[0.25, 'P'], [0.5, 'M'], [5, 'P']]);

  // 3. Sieve: downhill, four things in quick succession: a sink bank (Dense rides over it), a sieve (nothing big gets through),
  //    + plates with sinks on both edges (Plus rides the middle), and + | − plates with the way out on the Minus side.
  add({
    name: 'Sieve', width: 640, length: 1600, startX: 320, startY: 90, startMass: 22, needMass: 14, states: ['P', 'M', 'D', 'I'], startState: 'P',
    lines: [{ t: 0.6, text: 'Downhill now. This stretch is quick, packet: the sinks take small things, the sieve takes nothing big.' },
      { t: 4.5, text: 'Between like plates, a like charge rides the middle.' },
      { at: 'ready', text: 'Good. Fast and obedient. That is what the Lattice likes.' }],
    items: [
      it('stream', { x1: 320, y1: 20, x2: 320, y2: 1580, width: 290, speed: 175 }),
      it('vwall', { x: 162, y: 0, w: 16, h: 1600 }), it('vwall', { x: 478, y: 0, w: 16, h: 1600 }),
      it('drain', { x: 170, y: 330, w: 300, h: 50, cap: 0 }),
      it('row', { y: 560, x0: 170, x1: 470, filter: 'sieve' }),
      it('vwall', { x: 178, y: 660, w: 16, h: 320, charge: 'plus' }), it('vwall', { x: 462, y: 660, w: 16, h: 320, charge: 'plus' }),
      it('drain', { x: 194, y: 680, w: 26, h: 280, cap: 0, eats: 'all' }), it('drain', { x: 420, y: 680, w: 26, h: 280, cap: 0, eats: 'all' }),
      it('vwall', { x: 178, y: 1060, w: 16, h: 300, charge: 'plus' }), it('vwall', { x: 462, y: 1060, w: 16, h: 300, charge: 'minus' }),
      it('drain', { x: 330, y: 1300, w: 132, h: 70, cap: 0, eats: 'all' }),
      it('row', { y: 1390, x0: 178, x1: 320 }),
      it('exit', { x: 170, y: 1440, w: 300, h: 150 }),
    ],
  }, [[0.5, 'D'], [3.25, 'P'], [6.75, 'M']], { checkpoint: true });

  // 4. Chute: sideways, only Plus and Minus, under plates that swap charge on the beat, over a sink bank: be whatever the floor pushes away.
  //    Just before the turn up to the read-out there is a crack in the floor: go against the beat there and you fall through it, to Leak.
  add({
    name: 'Chute', width: 1600, length: 900, startX: 90, startY: 420, startMass: 22, needMass: 8, states: ['P', 'M'], startState: 'P',
    lines: [{ t: 0.6, text: 'The chute. Nothing heavy in here: only Plus and Minus. The plates keep my clock and swap on every beat. Stay off the floor.' },
      { t: 6, text: 'Red pushes Plus away. Blue pushes Minus away. Watch which colour is under you.' },
      { at: 'ready', text: 'Read-out reached. Everything ends in a read-out, packet.' }],
    items: [
      it('stream', { x1: 40, y1: 420, x2: 1500, y2: 110, via: '1500,420', round: 120, width: 130, speed: 150 }),
      plate(340, 40, 1400, { charge: 'plus', flips: 1.2 }), plate(500, 40, 1270, { charge: 'minus', flips: 1.2 }), plate(500, 1400, 1600),
      it('vwall', { x: 1400, y: 0, w: 16, h: 348 }), it('vwall', { x: 1592, y: 0, w: 16, h: 500 }),
      it('drain', { x: 240, y: 466, w: 1030, h: 28, cap: 0, eats: 'all' }),
      it('exit', { x: 1416, y: 40, w: 176, h: 150, label: 'read-out' }),
      it('exit', { x: 1272, y: 478, w: 126, h: 140, to: 'Leak', label: 'a crack' }),
    ],
  }, [[0.25, 'M'], [1.25, 'P'], [2.5, 'M'], [3.75, 'P'], [5, 'M'], [6, 'P'], [7.25, 'M'], [8.5, 'P'], [9.75, 'M'], [11, 'P'], [12, 'M'], [13.25, 'P'], [14.5, 'M'], [15.75, 'P'], [17, 'M']]);

  // 5. Leak (hidden): under the Circuit, through the crack. Quiet water and spilt charge that feeds you; the Conductor loses track of you.
  add({
    name: 'Leak', width: 640, length: 1500, startX: 320, startY: 80, startMass: 12, needMass: 6, states: ['P', 'M', 'D', 'I'], startState: 'M',
    lines: [{ t: 0.8, text: 'Packet? You are not on my map. Come back to the line.' },
      { t: 6, text: 'There is nothing for you down there. Spilt charge. Noise.' },
      { at: 'ready', text: '...There you are. I have put you back where you belong. Do not do that again.' }],
    items: [
      it('stream', { x1: 320, y1: 20, x2: 320, y2: 1480, via: '200,500 440,950', round: 200, width: 230, speed: 110 }),
      it('source', { x: 120, y: 380, w: 170, h: 200, feeds: 'M', amount: 8, rate: 3 }),
      it('source', { x: 350, y: 860, w: 170, h: 200, feeds: 'P', amount: 6, rate: 3 }),
      it('exit', { x: 120, y: 1340, w: 400, h: 150, label: 'back to the line' }),
    ],
  }, [[0.25, 'M'], [7, 'P']], { hidden: true });

  if (typeof module !== 'undefined' && module.exports) module.exports = chambers; else root.Quanta = Object.assign(root.Quanta || {}, { chambers });
})(typeof window !== 'undefined' ? window : globalThis);
