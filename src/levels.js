/* Quanta — levels. You are part of a stream: it carries you, and you steer inside it with charge and weight. Pads work gates, gates re-route the water.
 * (The old shooter levels and the first Coast and Points levels are in git history.) */
(function (root) {
  'use strict';
  const B = typeof module !== 'undefined' && module.exports ? require('./builder.js') : root.Quanta.builder;
  const { W, box, row } = B;
  const H = 2400;

  const field = (x, y, w, h, fx, fy, strength) => ({ kind: 'field', x, y, w, h, fx, fy, strength });
  const door = (x, y, w, h, kind) => ({ x, y, w, h, kind: 'membrane', filter: { kind } });

  const levels = [];
  // charged walls: the tall solid walls (the sides of the tunnels) are split into segments of alternating charge, so Plus and Minus are pushed to one side or the other
  // and you can steer a little inside the tunnel. A positive wall repels Plus and attracts Minus. `phase` shifts the pattern per level.
  function chargeWalls(level, phase, q) {
    const out = []; let n = phase || 0;
    for (const w of level.walls) {
      if (w.gate || (w.kind && w.kind !== 'solid') || w.x < 0 || w.x + w.w > 640 || w.h < w.w * 3 || w.h < 240 || w.q) { out.push(w); continue; }
      const k = Math.max(1, Math.round(w.h / 300)), seg = w.h / k;
      for (let i = 0; i < k; i++) out.push(Object.assign({}, w, { y: w.y + seg * i, h: seg, mu: 0.05, q: ((n + i + Math.round(w.x / 300)) % 2 ? -1 : 1) * (q || 1) }));   // slippery: a particle drawn onto it slides on with the water instead of clinging
      n += k;
    }
    level.walls = out; return level;
  }

  // The levels are written as editor specs, so they are also a check that the editor can express a real level.
  const D = B.defaults, it = (t, o) => Object.assign(D(t), o);
  // Level 1: a sluice. A pad opens a gate, and the gate re-routes the water.
  const relay = B.compile({
    name: 'Sluice', length: 2200, head: 70, startX: 320, startMass: 22, needMass: 12, states: ['P', 'M', 'D'], startState: 'P',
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
  relay.custom = false; chargeWalls(relay, 0); levels.push(relay);

  // Level 2: a fork in the river. The stream splits round a divider; charge decides which way you go, and the wrong branch is a drain.
  const fork = B.compile({
    name: 'Fork', length: 2200, head: 70, startX: 320, startMass: 22, needMass: 14, states: ['P', 'M', 'D'], startState: 'M',
    hint: 'The river splits, and both branches reach the exit. A field in the junction pushes Plus left and Minus right. The right branch has small drains in it, so it costs you particles. You start as Minus: change in time.',
    items: [
      it('row', { y: 1560, x0: 220, x1: 420 }),
      it('vwall', { x: 320, y: 700, w: 30, h: 650 }),                                                    // the divider
      it('vwall', { x: 55, y: 700, w: 30, h: 860 }), it('vwall', { x: 585, y: 700, w: 30, h: 860 }),
      it('stream', { x1: 320, y1: 2190, x2: 320, y2: 1420, width: 220, speed: 130 }),
      it('stream', { x1: 320, y1: 1420, x2: 190, y2: 1180, width: 240, speed: 130 }), it('stream', { x1: 190, y1: 1180, x2: 190, y2: 450, width: 230, speed: 130 }),
      it('stream', { x1: 320, y1: 1420, x2: 450, y2: 1180, width: 240, speed: 130 }), it('stream', { x1: 450, y1: 1180, x2: 450, y2: 450, width: 230, speed: 130 }),
      it('field', { x: 70, y: 1250, w: 500, h: 270, dir: 'left', strength: 0.25 }),
      it('exit', { x: 0, y: 360, w: 640, h: 200 }),
      it('drain', { x: 512, y: 1000, w: 30, h: 60 }), it('drain', { x: 352, y: 750, w: 30, h: 60 }), it('drain', { x: 80, y: 900, w: 35, h: 70 }),   // small drains: the right lane has three in the middle, the left one a single one at the edge
    ],
  });
  fork.custom = false; chargeWalls(fork, 1); levels.push(fork);

  // Level 3: sorting. A Minus-only door, then a fork whose two lanes are sorted by weight: only Dense particles are carried into the right branch (the exit).
  const sort = B.compile({
    name: 'Sort', length: 2200, head: 70, startX: 320, startMass: 22, needMass: 13, states: ['P', 'M', 'D'], startState: 'M',
    hint: 'First the door: only Minus passes. After it the river splits into two lanes by weight. Heavy particles take the right (violet) lane; light ones the left, which has small drains in it. Become Dense after the door, before the fork.',
    items: [
      it('row', { y: 1750, x0: 220, x1: 420, filter: 'minus' }),
      it('row', { y: 1560, x0: 220, x1: 420 }),
      it('vwall', { x: 320, y: 700, w: 30, h: 650 }),
      it('vwall', { x: 55, y: 700, w: 30, h: 860 }), it('vwall', { x: 585, y: 700, w: 30, h: 860 }),
      it('stream', { x1: 320, y1: 2190, x2: 320, y2: 1420, width: 220, speed: 130 }),
      it('stream', { x1: 320, y1: 1420, x2: 190, y2: 1180, width: 240, speed: 130, for: 'light' }), it('stream', { x1: 190, y1: 1180, x2: 190, y2: 450, width: 230, speed: 130, for: 'light' }),
      it('stream', { x1: 320, y1: 1420, x2: 450, y2: 1180, width: 240, speed: 130, for: 'heavy' }), it('stream', { x1: 450, y1: 1180, x2: 450, y2: 450, width: 230, speed: 130, for: 'heavy' }),
      it('exit', { x: 0, y: 360, w: 640, h: 200 }),
      it('drain', { x: 165, y: 900, w: 50, h: 40, cap: 3 }), it('drain', { x: 165, y: 650, w: 50, h: 40, cap: 3 }), it('drain', { x: 535, y: 900, w: 30, h: 70 }),   // drains fill up, so they can sit in the middle of the light lane: each takes a share, never the lot
    ],
  });
  sort.hintPlan = [[6, 'D']];      // the solver cannot find this one (the beam loses it behind the door), so the flow follows this hand-made route
  sort.custom = false; chargeWalls(sort, 0); levels.push(sort);

  const SL = (x1, y1, x2, y2, width, extra) => it('stream', Object.assign({ x1, y1, x2, y2, width, speed: 170 }, extra || {}));

  // Level 4: the delta. Everything at once: a Minus-only door; a fork where charge picks the way; a pad that opens a sluice and reverses the water; lanes sorted by weight.
  const delta = B.compile({
    name: 'Delta', length: 2900, head: 70, startX: 320, startMass: 22, needMass: 8, states: ['P', 'M', 'D'], startState: 'M',
    hint: 'Minus gets you through the door. At the fork the field pushes Plus left, Minus right; each side has a pool with a pad, and either opens the sluice, but the right side has more drains. The water then flushes you back, now straight on. Be Dense for the last fork: heavy particles take the right lane, light ones the left, with drains.',
    items: [

      it('row',{y:2600,x0:220,x1:420,filter:'minus'}),
      it('row',{y:2300,x0:220,x1:420}),
      it('row',{y:1200,x0:245,x1:395}),
      it('vwall',{x:55,y:300,w:30,h:2000}), it('vwall',{x:585,y:300,w:30,h:2000}),
      it('vwall',{x:230,y:1250,w:30,h:900}), it('vwall',{x:410,y:1250,w:30,h:900}),
      it('vwall',{x:320,y:650,w:30,h:300}),
      it('gate',{x:245,y:2130,w:150,h:24,id:'a',open:'closed'}),
      SL(320,2890,320,2220,200),
      SL(320,2220,145,2080,190,{gate:'a',when:'closed'}), SL(145,2080,145,1330,150,{gate:'a',when:'closed'}),
      SL(145,1220,145,2080,150,{gate:'a',when:'open'}), SL(145,2080,320,2220,190,{gate:'a',when:'open'}),
      SL(320,2220,495,2080,190,{gate:'a',when:'closed'}), SL(495,2080,495,1290,150,{gate:'a',when:'closed'}),
      SL(320,2220,320,1300,150,{gate:'a',when:'open'}), SL(320,1300,320,1050,150,{gate:'a',when:'open'}),
      SL(320,1050,190,900,240,{gate:'a',when:'open',for:'light'}), SL(190,900,190,450,230,{gate:'a',when:'open',for:'light'}),
      SL(320,1050,450,900,240,{gate:'a',when:'open',for:'heavy'}), SL(450,900,450,450,230,{gate:'a',when:'open',for:'heavy'}),
      it('field',{x:70,y:2150,w:500,h:150,dir:'left',strength:0.25}),
      it('switch',{x:70,y:1260,w:145,h:60,needs:'any',need:6,id:'a',act:'open'}),
      it('switch',{x:430,y:1260,w:145,h:60,needs:'any',need:6,id:'a',act:'open'}),
      SL(495,1220,495,2080,150,{gate:'a',when:'open'}), SL(495,2080,320,2220,190,{gate:'a',when:'open'}),
      it('drain',{x:425,y:1700,w:40,h:80}), it('drain',{x:525,y:1500,w:40,h:80}), it('drain',{x:85,y:1700,w:35,h:80}),
      it('drain',{x:100,y:800,w:40,h:70}), it('drain',{x:225,y:620,w:40,h:70}),
      it('exit',{x:0,y:360,w:640,h:200}),
    ],
  });
  delta.custom = false; chargeWalls(delta, 1, 0.55); levels.push(delta);


  // Level 5: the tug. A cargo: a body that obeys the same rules as you. Minus tows the + cargo out of its bay, Plus shoves it into the socket, and the socket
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
      it('cargo', { x: 90, y: 2500, q: 2, m: 2, r: 16 }),
      it('row', { y: 2380, x0: 200, x1: 640, sx0: 0, sx1: 200 }),                          // the bay's roof: the cargo stays put until something pulls it
      it('drain', { x: 500, y: 1850, w: 40, h: 40, cap: 2 }), it('drain', { x: 470, y: 2250, w: 40, h: 40, cap: 2 }),   // each lap round the loop costs a few particles (drains fill up, so never the lot)
      it('exit', { x: 0, y: 360, w: 300, h: 200 }),
    ],
  });
  tug.hintPlan = [[0.5, 'M'], [13, 'P'], [32, 'D']];   // tow, shove, (a lap), Dense out. The solver only finds fragile ways through cargo levels, so the flow follows this one
  tug.custom = false; levels.push(tug);

  if (typeof module !== 'undefined' && module.exports) module.exports = levels; else root.Quanta = Object.assign(root.Quanta || {}, { levels });
})(typeof window !== 'undefined' ? window : globalThis);
