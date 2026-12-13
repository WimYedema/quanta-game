/* Headless tests: conservation laws, interaction rules, and scripted bots that solve the levels.
 * Run: node tests/test_sim.js
 */
'use strict';
const S = require('../src/sim.js');
const levels = require('../src/levels.js');

let failed = 0;
function ok(cond, msg) { if (cond) console.log('  ok   ' + msg); else { failed++; console.log('  FAIL ' + msg); } }
const near = (a, b, eps) => Math.abs(a - b) <= (eps || 1e-6);
const DT = 1 / 60;

function mom(sim) {
  let x = 0, y = 0;
  for (const p of sim.parts) { x += p.m * p.vx; y += p.m * p.vy; }
  return [x, y];
}
function blank(extra) {
  return Object.assign({ name: 't', states: ['N', 'P', 'M', 'D', 'H'], size: { w: 2000, h: 2000 }, start: { x: 1000, y: 1000, mass: 20 }, walls: [], zones: [], objs: [] }, extra || {});
}
function run(sim, secs, fn) { const n = Math.round(secs / DT); for (let i = 0; i < n && sim.status === 'play'; i++) { if (fn) fn(sim, i * DT); S.step(sim, DT); } }
function finite(sim) {
  return sim.parts.every((p) => Number.isFinite(p.x + p.y + p.vx + p.vy + p.m + p.q)) &&
    sim.objs.every((o) => Number.isFinite(o.x + o.y + o.vx + o.vy + o.m + o.q)) && Number.isFinite(sim.T);
}

// ------------------------------------------------------------------ conservation
console.log('state transitions conserve mass and momentum');
{
  const sim = S.createSim(blank(), 3);
  for (const p of sim.parts) { p.vx = 50 + Math.random() * 30; p.vy = -20; }
  const m0 = sim.M, p0 = mom(sim);
  for (const path of [['D'], ['N'], ['P'], ['H'], ['N']]) {
    S.applyState(sim, path[0]);
    const m1 = sim.parts.reduce((s, p) => s + p.m, 0), p1 = mom(sim);
    ok(near(m1, m0, 1e-9), 'mass conserved entering ' + path[0] + ' (' + m1.toFixed(3) + ', ' + sim.parts.length + ' particles)');
    ok(near(p1[0], p0[0], 1e-6) && near(p1[1], p0[1], 1e-6), 'momentum conserved entering ' + path[0]);
  }
}

console.log('ejection conserves total mass and momentum, and recoils');
{
  const sim = S.createSim(blank(), 4);
  for (const p of sim.parts) { p.vx = 30; p.vy = 10; }
  S.step(sim, 0.0001);
  const mBefore = sim.M + 0, pBefore = mom(sim);
  ok(S.eject(sim, 1, 0), 'eject succeeds');
  const shot = sim.objs.find((o) => o.kind === 'shot');
  const mAfter = sim.parts.reduce((s, p) => s + p.m, 0) + shot.m;
  const pAfter = [mom(sim)[0] + shot.m * shot.vx, mom(sim)[1] + shot.m * shot.vy];
  ok(near(mAfter, mBefore, 1e-9), 'mass conserved by ejection');
  ok(near(pAfter[0], pBefore[0], 1e-6) && near(pAfter[1], pBefore[1], 1e-6), 'momentum conserved by ejection');
  ok(sim.parts[0].vx < 30, 'swarm recoils opposite to the shot');
}

// ------------------------------------------------------------------ interaction rules
console.log('collision rules');
{
  // heavier neutral drifter absorbs a gently arriving light neutral particle; opposite charges release heat
  const sim = S.createSim(blank({ start: { x: 100, y: 100, mass: 2 } }), 5);
  sim.parts = [{ id: 900, x: 1000, y: 1000, vx: 0, vy: 0, m: 1, q: -1, ax: 0, ay: 0 }];
  sim.M = 1;
  const d = S.addObj(sim, { kind: 'drifter', x: 1010, y: 1000, m: 3, q: 3, seek: 0 });
  const T0 = sim.T;
  S.step(sim, DT);
  ok(sim.parts.length === 0 && d.m === 4 && near(d.q, 2, 1e-9), 'heavier drifter absorbed the particle (m=4, q=2)');
  ok(sim.T > T0, 'cancelling charge released heat');
}
{
  const sim = S.createSim(blank(), 6);
  const big = { id: 901, x: 1000, y: 1000, vx: 0, vy: 0, m: 5, q: 0, ax: 0, ay: 0 };
  sim.parts = [big]; sim.state = 'D';
  const d = S.addObj(sim, { kind: 'drifter', x: 1015, y: 1000, m: 3, q: 3, seek: 0 });
  S.step(sim, DT);
  ok(sim.parts.length === 1 && sim.parts[0].m === 8 && d.dead !== false, 'dense particle absorbs a lighter drifter');
}
{
  const sim = S.createSim(blank(), 7);
  const p = { id: 902, x: 1000, y: 1000, vx: 200, vy: 0, m: 1, q: 1, ax: 0, ay: 0 };
  sim.parts = [p]; sim.state = 'P';
  S.addObj(sim, { kind: 'drifter', x: 1020, y: 1000, m: 3, q: -3, seek: 0, vx: -200 });
  S.step(sim, DT);
  ok(sim.parts.length === 1 && sim.objs.length === 1, 'too fast: bodies bounce instead of merging');
}
{
  // like charges repel, opposites attract
  const sim = S.createSim(blank(), 8);
  sim.parts = [{ id: 903, x: 1000, y: 1000, vx: 0, vy: 0, m: 1, q: -1, ax: 0, ay: 0 }]; sim.state = 'M';
  const rock = S.addObj(sim, { kind: 'rock', x: 1150, y: 1000, r: 20, m: 30, q: 8 });
  const rock2 = S.addObj(sim, { kind: 'rock', x: 850, y: 1000, r: 20, m: 30, q: -8 });
  run(sim, 0.3);
  ok(sim.parts[0].vx > 0, 'Minus particle accelerates toward + rock and away from - rock (vx=' + sim.parts[0].vx.toFixed(1) + ')');
}
{
  // scraping along a wall heats the swarm; leaving it cools down
  const sim = S.createSim(blank({ start: { x: 1000, y: 1000, mass: 20 }, walls: [{ x: 0, y: 1060, w: 2000, h: 100 }] }), 9);
  run(sim, 3, (s) => { s.input.x = 1; s.input.y = 1; });
  const hot = sim.T;
  ok(hot > 8, 'scraping a wall for 3 s heats the swarm (T=' + hot.toFixed(1) + ')');
  run(sim, 6, (s) => { s.input.x = 0; s.input.y = -1; });
  ok(sim.T < hot * 0.7, 'heat leaks away (T=' + sim.T.toFixed(1) + ')');
}
{
  // hard impact costs mass
  const sim = S.createSim(blank({ walls: [{ x: 1100, y: 800, w: 40, h: 400 }] }), 10);
  sim.parts = [{ id: 904, x: 1060, y: 1000, vx: 560, vy: 0, m: 1, q: 0, ax: 0, ay: 0 }];
  for (let i = 0; i < 6; i++) sim.parts.push({ id: 910 + i, x: 600, y: 1000 + i * 15, vx: 0, vy: 0, m: 1, q: 0, ax: 0, ay: 0 });
  run(sim, 0.2);
  ok(sim.lost > 0, 'impact above the hard limit damages the particle');
}
{
  // ice melts under hot particles but hardly under neutral ones
  function iceTest(state) {
    const sim = S.createSim(blank({ walls: [{ x: 1100, y: 800, w: 40, h: 400, kind: 'ice', cap: 30 }] }), 11);
    S.applyState(sim, state); sim.T = 60;
    run(sim, 2.5, (s) => { s.input.x = 1; s.T = Math.max(s.T, 55); });
    return sim.walls.every((w) => w.dead !== true) && sim.walls.length > 0 ? sim.walls[0].heat : 'melted';
  }
  const hotRes = iceTest('H'), neuRes = iceTest('N');
  ok(hotRes === 'melted' || hotRes > 25, 'Hot particles melt ice (' + (typeof hotRes === 'number' ? hotRes.toFixed(1) : hotRes) + ')');
  ok(typeof neuRes === 'number' && neuRes < 15, 'Neutral particles barely warm ice (' + (typeof neuRes === 'number' ? neuRes.toFixed(1) : neuRes) + ')');
}
{
  const sim = S.createSim(blank(), 12);
  sim.T = 30;
  ok(!S.transition(sim, 0) || sim.state === 'P', 'N -> P allowed');
  run(sim, 1);                                   // let the change spread through the swarm
  const before = sim.state;
  sim.tcd = 0; sim.T = 10;
  const idx = S.availableEdges(sim).indexOf('H');
  ok(idx >= 0 && !S.transition(sim, idx) && sim.state === before, 'Plus -> Hot refused when too cold');
  sim.T = 50; sim.tcd = 0;
  ok(S.transition(sim, idx) && sim.state === 'H', 'Plus -> Hot allowed when warm');
  run(sim, 6);
  ok(sim.state === 'P', 'Hot decays back to Plus as it cools (state=' + sim.state + ')');
  ok(Object.values(S.STATES).every((s) => s.edges.length <= 4), 'no state has more than 4 transitions (one per key: W A S D)');
}

// ------------------------------------------------------------------ fuzz
console.log('fuzz: no NaN or explosions on any level');
for (let li = 0; li < levels.length; li++) {
  const sim = S.createSim(levels[li], 100 + li);
  let seed = 7 + li, r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 60 * 60 && sim.status === 'play'; i++) {
    if (i % 45 === 0) S.transition(sim, Math.floor(r() * 3));
    S.step(sim, DT);
    if (!finite(sim)) break;
  }
  ok(finite(sim), levels[li].name + ': finite after fuzz (status=' + sim.status + ', M=' + sim.M.toFixed(1) + ')');
}

// ------------------------------------------------------------------ membranes, fields, freezing, loss feedback
console.log('membranes, force fields, freezing and loss feedback');
{
  // push a swarm of one state at a membrane; report the fraction that ended up on the far side
  function cross(state, filter, T) {
    const sim = S.createSim(blank({ walls: [{ x: 1100, y: 800, w: 40, h: 400, kind: 'membrane', filter }] }), 21);
    if (state !== 'N') S.applyState(sim, state);
    for (const p of sim.parts) { p.x = 900 + (p.x - sim.cx); p.y = 1000 + (p.y - sim.cy); p.vx = 0; p.vy = 0; }
    run(sim, 4, (s) => { s.input.x = 1; s.input.y = 0; if (T) s.T = T; });
    return sim.parts.filter((p) => p.x > 1140).length / Math.max(1, sim.parts.length);
  }
  ok(cross('P', { kind: 'plus' }) > 0.8, 'a Plus swarm passes a Plus-only membrane');
  ok(cross('N', { kind: 'plus' }) < 0.05, 'a Neutral swarm is stopped by it (neutral gets no free pass)');
  ok(cross('M', { kind: 'plus' }) < 0.05, 'and so is a Minus swarm');
  ok(cross('M', { kind: 'minus' }) > 0.8, 'a Minus swarm passes a Minus-only membrane');
  ok(cross('N', { kind: 'plus', mode: 'block' }) > 0.8, 'a Neutral swarm passes a "no Plus" membrane');
  ok(cross('P', { kind: 'plus', mode: 'block' }) < 0.05, 'a Plus swarm cannot enter a "no Plus" membrane');
  ok(cross('D', { kind: 'heavy', value: 2.5 }) > 0.7, 'a Dense swarm passes a heavy-only membrane');
  ok(cross('N', { kind: 'heavy', value: 2.5 }) < 0.05, 'a Neutral swarm does not');
  ok(cross('H', { kind: 'tiny' }, 60) > 0.8, 'a Hot swarm (tiny particles) passes a tiny-only membrane');
  ok(cross('N', { kind: 'tiny' }) < 0.05, 'a Neutral swarm does not');
}
{
  // blocked contact warns and flashes
  const sim = S.createSim(blank({ walls: [{ x: 1100, y: 800, w: 40, h: 400, kind: 'membrane', filter: { kind: 'plus' } }] }), 22);
  for (const p of sim.parts) { p.x = 900 + (p.x - sim.cx); p.y = 1000 + (p.y - sim.cy); }
  let flashed = false;
  run(sim, 3, (s) => { s.input.x = 1; if (s.walls[0].flash > 0.5) flashed = true; });
  ok(flashed && sim.toasts.some((t) => /Only Plus particles pass/.test(t.text)), 'a blocked swarm sees the door flash and is told what it wants');
}
{
  // force zone: you cannot stay Neutral inside, and cannot leave while inside
  const sim = S.createSim(blank({ zones: [{ kind: 'force', to: 'P', x: 1050, y: 900, w: 400, h: 200 }] }), 23);
  for (const p of sim.parts) { p.x = 800 + (p.x - sim.cx); p.y = 1000 + (p.y - sim.cy); }
  run(sim, 1.6, (s) => { s.input.x = 1; });
  ok(sim.state === 'P', 'a force zone ionizes a Neutral swarm into Plus (state ' + sim.state + ')');
  sim.tcd = 0; sim.input.x = 0;
  const refused = !S.transition(sim, 0);
  ok(refused && sim.state === 'P', 'inside the field the state cannot be changed');
  run(sim, 4, (s) => { s.input.x = 1; });
  sim.tcd = 0; sim.input.x = 0;
  ok(S.transition(sim, 0) && sim.state === 'M', 'after leaving the field it can');
}
{
  // freezing
  const lvl = (extra) => blank(Object.assign({ start: { x: 1000, y: 1000, mass: 20 }, startT: 40, leakScale: 0.6 }, extra));
  let a = S.createSim(lvl({ freezeMin: 15 }), 31); let sawRing = false;
  run(a, 60, (s) => { if (s.fx.some((f) => f.ring)) sawRing = true; });
  let b = S.createSim(lvl({}), 31); run(b, 60);
  ok(a.M < 17 && b.M > 19.9, 'in a freezing level an idle swarm loses mass (' + a.M.toFixed(1) + ') but not elsewhere (' + b.M.toFixed(1) + ')');
  ok(sawRing, 'continuous losses show up as pop rings');
  a = S.createSim(lvl({ freezeMin: 15, zones: [{ kind: 'hot', x: 900, y: 900, w: 200, h: 200, temp: 70 }] }), 32); run(a, 60);
  ok(a.M > 19.5, 'a furnace keeps a freezing swarm alive (' + a.M.toFixed(1) + ')');
  a = S.createSim(lvl({ freezeMin: 15, walls: [{ x: 0, y: 1060, w: 2000, h: 100 }] }), 33);
  run(a, 60, (s, t) => { s.input.x = 0.5 * Math.sin(t * 0.8); s.input.y = 0.5; });
  ok(a.M > 17, 'scraping walls keeps a freezing swarm warm enough (' + a.M.toFixed(1) + ', T=' + a.T.toFixed(0) + ')');
}
{
  // a hard impact pops visibly
  const sim = S.createSim(blank({ walls: [{ x: 1100, y: 800, w: 40, h: 400 }] }), 34);
  sim.parts = [{ id: 1, x: 1060, y: 1000, vx: 560, vy: 0, m: 1, q: 0, ax: 0, ay: 0 }];
  for (let i = 0; i < 6; i++) sim.parts.push({ id: 2 + i, x: 600, y: 1000 + i * 15, vx: 0, vy: 0, m: 1, q: 0, ax: 0, ay: 0 });
  let ring = false, text = false, flash = 0;
  run(sim, 0.3, (s) => { if (s.fx.some((f) => f.ring)) ring = true; if (s.fx.some((f) => f.text)) text = true; flash = Math.max(flash, s.lossFlash || 0); });
  ok(ring && text && flash > 0.1, 'a hard impact produces a ring, a floating number and a flash');
}

// ------------------------------------------------------------------ coast mechanics
console.log('coast mode: no steering, fields push charge, momentum persists');
const coastLevel = (zones, extra) => blank(Object.assign({ coast: true, heatless: true, states: ['N', 'P', 'M', 'D'], size: { w: 2000, h: 2000 }, start: { x: 200, y: 1000, mass: 22 }, zones: zones || [] }, extra || {}));
const FIELD_RIGHT = { kind: 'field', x: 0, y: 0, w: 2000, h: 2000, fx: 1, fy: 0, strength: 0.5 };
function toState(sim, st) { const e = S.availableEdges(sim).indexOf(st); if (e >= 0) S.transition(sim, e, true); }
{
  const sim = S.createSim(coastLevel(), 1);
  run(sim, 2, (s) => { s.input.x = 1; s.input.y = -1; });
  ok(Math.abs(sim.cx - 200) < 10 && Math.abs(sim.cy - 1000) < 10, 'input does not steer the swarm (' + (sim.cx - 200).toFixed(1) + ', ' + (sim.cy - 1000).toFixed(1) + ')');
}
{
  const out = {};
  for (const st of ['N', 'P', 'M', 'D']) {
    const sim = S.createSim(coastLevel([FIELD_RIGHT]), 1); toState(sim, st); run(sim, 1.5); out[st] = sim.cx - 200;
  }
  ok(Math.abs(out.N) < 10 && Math.abs(out.D) < 10, 'Neutral and Dense are not pushed by a field (' + out.N.toFixed(1) + ', ' + out.D.toFixed(1) + ')');
  ok(out.P > 60 && out.M < -60 && Math.abs(out.P + out.M) < 18, 'Plus goes with the field, Minus against it, equally (' + out.P.toFixed(0) + ', ' + out.M.toFixed(0) + ')');
}
{
  const sim = S.createSim(coastLevel([Object.assign({}, FIELD_RIGHT, { w: 600 })]), 1); toState(sim, 'P'); run(sim, 1.5);
  const v0 = sim.vx; ok(v0 > 60, 'Plus builds up speed (' + v0.toFixed(0) + ')');
  toState(sim, 'N'); run(sim, 0.5); const v1 = sim.vx; run(sim, 1.0);
  ok(sim.vx > 0.7 * v1 && sim.vx > 40, 'Neutral keeps its momentum (' + v1.toFixed(0) + ' -> ' + sim.vx.toFixed(0) + ' after 1 s)');
  const d = S.createSim(coastLevel([Object.assign({}, FIELD_RIGHT, { w: 600 })]), 1); toState(d, 'P'); run(d, 1.5);
  toState(d, 'N'); run(d, 0.5); const w1 = d.vx; toState(d, 'D'); run(d, 1.0);
  ok(d.vx > 0.8 * w1, 'Dense is heavy: still water hardly slows it (' + w1.toFixed(0) + ' -> ' + d.vx.toFixed(0) + ')');
}
{
  const sim = S.createSim(coastLevel([FIELD_RIGHT]), 1);
  ok(S.transition(sim, 0, false) === true, 'a transition is accepted'); ok(S.transition(sim, 0, false) === false, 'a second one right away is refused (commit cost)');
  run(sim, S.CFG.COAST_TCD + 0.1); ok(S.availableEdges(sim).length > 0 && S.transition(sim, 0, false) === true, 'and allowed again after the cool-down');
}
{
  const wall = { x: 400, y: 900, w: 40, h: 200 };
  const sim = S.createSim(coastLevel([FIELD_RIGHT], { walls: [wall] }), 1); toState(sim, 'P'); run(sim, 6);
  ok(sim.T === 0 && sim.status === 'play', 'heatless levels stay cold after hitting walls (T=' + sim.T + ')');
}
{
  const sim = S.createSim(coastLevel([FIELD_RIGHT]), 1); toState(sim, 'P'); run(sim, 0.5);
  const path = S.predict(sim, 3), real = S.cloneSim(sim); run(real, 3);
  const e = path[path.length - 1];
  ok(Math.hypot(e.x - real.cx, e.y - real.cy) < 20, 'predicted path ends where the real run does (' + e.x.toFixed(0) + ' vs ' + real.cx.toFixed(0) + ')');
  ok(sim.t === 0.5 || Math.abs(sim.t - 0.5) < 0.02, 'predicting does not move the real simulation');
}

// ------------------------------------------------------------------ switches and gates
console.log('switches: pads react to one charge, gates open, close and flip');
{
  const gate = (id, x, open) => ({ x, y: 900, w: 30, h: 200, gate: id, startOpen: !!open });
  const pad = (needs, acts, extra) => Object.assign({ kind: 'switch', x: 1940, y: 900, w: 60, h: 200, needs, need: 4, acts }, extra || {});
  const lvl = (zones, walls, st) => coastLevel([Object.assign({}, FIELD_RIGHT)].concat(zones), { walls, start: { x: 1700, y: 1000, mass: 22 } });
  const gates = (sim) => sim.walls.filter((w) => w.gate).map((w) => (w.open ? 'o' : 'c')).join('');
  let sim = S.createSim(lvl([pad('P', [{ gate: 'a', to: 'open' }])], [gate('a', 100)]), 1); toState(sim, 'P'); run(sim, 8);
  ok(gates(sim) === 'o', 'a Plus pad opens its gate when Plus particles reach it');
  sim = S.createSim(lvl([pad('M', [{ gate: 'a', to: 'open' }])], [gate('a', 100)]), 1); toState(sim, 'P'); run(sim, 8);
  ok(gates(sim) === 'c', 'but a Minus pad ignores Plus particles');
  sim = S.createSim(lvl([pad('any', [{ gate: 'a', to: 'toggle' }, { gate: 'b', to: 'toggle' }])], [gate('a', 100, true), gate('b', 200, false)]), 1);
  ok(gates(sim) === 'oc', 'railway points start with one branch open and the other shut'); toState(sim, 'P'); run(sim, 8);
  ok(gates(sim) === 'co', 'touching the pad flips both gates, once, however long you stay on it (' + gates(sim) + ')');
  { const d = sim.cx - 1500; for (const q of sim.parts) { q.x -= d; q.vx = 0; q.vy = 0; } } run(sim, 1.2);   // step off the pad (it re-arms), then step back on
  { const d = 1970 - sim.cx; for (const q of sim.parts) { q.x += d; q.vx = 0; q.vy = 0; } } run(sim, 0.2);
  ok(gates(sim) === 'oc', 'leaving the pad and coming back flips them again (' + gates(sim) + ')');
  const shut = S.createSim(coastLevel([FIELD_RIGHT], { walls: [{ x: 1800, y: 900, w: 30, h: 200, gate: 'a' }], start: { x: 1500, y: 1000, mass: 22 } }), 1); toState(shut, 'P'); run(shut, 6);
  const open = S.createSim(coastLevel([FIELD_RIGHT], { walls: [{ x: 1800, y: 900, w: 30, h: 200, gate: 'a', startOpen: true }], start: { x: 1500, y: 1000, mass: 22 } }), 1); toState(open, 'P'); run(open, 6);
  ok(shut.cx < 1800 && open.cx > 1850, 'a shut gate stops the swarm, an open one does not (' + shut.cx.toFixed(0) + ' vs ' + open.cx.toFixed(0) + ')');
  const c = S.cloneSim(sim); const z0 = sim.zones.find((z) => z.kind === 'switch'); c.zones.find((z) => z.kind === 'switch').armed = !z0.armed;
  ok(z0.armed !== c.zones.find((z) => z.kind === 'switch').armed, 'a cloned sim has its own switches');
}

// ------------------------------------------------------------------ currents and gate flow
console.log('currents: drag everything, heavy particles resist, a shut gate carries you back');
{
  const cur = (extra) => Object.assign({ kind: 'current', x: 0, y: 0, w: 2000, h: 2000, fx: 1, fy: 0, strength: 0.5 }, extra || {});
  const drift = (st, extra) => { const sim = S.createSim(coastLevel([cur(extra)]), 1); toState(sim, st); run(sim, 1.5); return sim.cx - 200; };
  const n = drift('N'), pl = drift('P'), mi = drift('M'), de = drift('D');
  ok(n > 30 && Math.abs(pl - n) < 8 && Math.abs(mi - n) < 8, 'a current moves a neutral swarm and charge does not matter (' + [n, pl, mi].map((x) => x.toFixed(0)).join(', ') + ')');
  ok(de < n * 0.6 && de > 0, 'Dense particles resist it (' + de.toFixed(0) + ' vs ' + n.toFixed(0) + ')');
  const shut = S.createSim(coastLevel([cur({ gate: 'a', when: 'closed' })], { walls: [{ x: 900, y: 0, w: 20, h: 20, gate: 'a' }] }), 1); run(shut, 1.5);
  const open = S.createSim(coastLevel([cur({ gate: 'a', when: 'closed' })], { walls: [{ x: 900, y: 0, w: 20, h: 20, gate: 'a', startOpen: true }] }), 1); run(open, 1.5);
  ok(shut.cx - 200 > 30 && Math.abs(open.cx - 200) < 15, 'a gated current only runs while its gate is shut (' + (shut.cx - 200).toFixed(0) + ' vs ' + (open.cx - 200).toFixed(0) + ')');
  const B2 = require('../src/builder.js'), sp = B2.newSpec(); sp.items = [Object.assign(B2.defaults('gate'), { x: 200, y: 1000, w: 30, h: 250, id: 'b', flow: 'left', reach: 150, fstrength: 0.6 })];
  const cz = B2.compile(sp).zones.find((z) => z.kind === 'current');
  ok(cz && cz.fx === -1 && cz.x === 50 && cz.w === 150 && cz.gate === 'b' && cz.when === 'closed', 'a gate with a flow compiles to a current on the side it pushes towards');
}

// ------------------------------------------------------------------ ghosts
console.log('ghosts: the stored plans replay to a win');
{
  const Gh = require('../src/ghost.js'); require('../src/ghosts.js'); const plans = globalThis.Quanta.ghostPlans || {};
  for (const L of levels.filter((l) => !l.custom)) {
    ok(!!plans[L.name], 'level ' + L.name + ' has a ghost plan');
    if (plans[L.name]) { const r = Gh.check(L, plans[L.name], 1); ok(r.status === 'won', 'the ghost swarm of ' + L.name + ' reaches the exit (' + r.status + ' at ' + r.t.toFixed(1) + ' s)'); }
  }
}

console.log('flow: routes are precomputed; marks follow the state of the gates');
{
  const F = require('../src/flow.js'), spec = globalThis.Quanta.flowRoutes;
  for (const L of levels.filter((l) => !l.custom)) {
    ok(!!spec[L.name], L.name + ' has flow routes');
    for (const [cfg, r] of Object.entries(spec[L.name].routes)) {
      const last = r.pts[r.pts.length - 1], goal = L.zones.find((z) => z.kind === 'goal');
      ok(last[0] >= goal.x && last[0] <= goal.x + goal.w && last[1] >= goal.y - 20 && last[1] <= goal.y + goal.h + 100, L.name + ' route ' + cfg + ' ends at the exit (the run is won once most of the swarm is in)');
    }
  }
  const run3 = (L, gates, secs) => { const f = F.create(L, spec[L.name], { seed: 5 }); for (let i = 0; i < 60 * secs; i++) f.step(DT, gates); return f; };
  const RIV = levels.find((l) => l.name === 'River'), free = run3(RIV, undefined, 90);
  ok(free.won >= 5, 'River: the flow gets through (' + free.won + ' got through, ' + free.cycled + ' made a mistake)');
  ok(free.marks.length <= 150, 'the flow stays within its size');
  const tr = free.trail(free.marks[0], 9, 1.1); ok(tr.length === 9 && tr.every((p) => isFinite(p.x) && isFinite(p.y) && 'NPMD'.includes(p.st)), 'a ribbon is a list of points with a state');
}

// ------------------------------------------------------------------ streams
console.log('streams: a river carries everything, heavy particles lag, the nearest stream wins at a fork, a gate can re-route it');
{
  const strm = (o) => Object.assign({ kind: 'stream', x1: 200, y1: 1000, x2: 1800, y2: 1000, width: 300, speed: 120 }, o || {});
  const drift = (st, o) => { const sim = S.createSim(coastLevel([strm(o)], { start: { x: 300, y: 1000, mass: 22 } }), 1); toState(sim, st); run(sim, 3); return sim.cx - 300; };
  const n = drift('N'), p = drift('P'), d = drift('D');
  ok(n > 120 && Math.abs(p - n) < 20, 'a stream carries a neutral swarm and charge does not matter (' + n.toFixed(0) + ', ' + p.toFixed(0) + ')');
  ok(d > 40 && d < n * 0.85, 'a Dense swarm is carried too, but lags (' + d.toFixed(0) + ' vs ' + n.toFixed(0) + ')');
  const sh = S.createSim(coastLevel([strm({ gate: 'a', when: 'closed' }), strm({ x1: 1800, y1: 1000, x2: 200, y2: 1000, gate: 'a', when: 'open' })], { walls: [{ x: 1500, y: 0, w: 20, h: 20, gate: 'a' }], start: { x: 1000, y: 1000, mass: 22 } }), 1); run(sh, 3);
  const op = S.createSim(coastLevel([strm({ gate: 'a', when: 'closed' }), strm({ x1: 1800, y1: 1000, x2: 200, y2: 1000, gate: 'a', when: 'open' })], { walls: [{ x: 1500, y: 0, w: 20, h: 20, gate: 'a', startOpen: true }], start: { x: 1000, y: 1000, mass: 22 } }), 1); run(op, 3);
  ok(sh.cx > 1150 && op.cx < 850, 'a gate re-routes the water: shut runs one way, open the other (' + sh.cx.toFixed(0) + ' vs ' + op.cx.toFixed(0) + ')');
  const dr = S.createSim(coastLevel([strm(), { kind: 'drain', x: 500, y: 800, w: 200, h: 400, cap: 0 }], { start: { x: 300, y: 1000, mass: 22 } }), 1); run(dr, 5);
  ok(dr.drained > 10 && dr.parts.length < 10, 'a bottomless drain (cap 0) removes whatever reaches it (' + (dr.drained || 0).toFixed(0) + ' drained)');
}
console.log('tracers: specks carried by the same water');
{
  const F = require('../src/flow.js'), spec = globalThis.Quanta.flowRoutes, tr = (L, sim, secs, seed) => { const f = F.tracers(L, spec[L.name], { seed: seed || 5 }); for (let i = 0; i < 60 * secs; i++) f.step(DT, sim); return f; };
  const RIV = levels.find((l) => l.name === 'River'), f1 = tr(RIV, S.createSim(RIV, 1), 60);
  ok(f1.won > 5, 'River: specks reach the exit (' + f1.won + ')');
  const TUG = levels.find((l) => l.name === 'Tug'), shut = S.createSim(TUG, 1), open = S.createSim(TUG, 1); open.walls.find((w) => w.gate).open = true;
  const a = tr(TUG, shut, 50), b = tr(TUG, open, 50);
  ok(a.won === 0 && b.won > 5, 'Tug: with the gate shut no speck reaches the exit, with it open they do (' + a.won + ' vs ' + b.won + ')');
  const t0 = f1.marks.find((m) => m.mode === 'go'); const trail = f1.trail(t0, 9, 1.1); ok(trail.length >= 2 && trail.every((p) => isFinite(p.x) && 'NPMD'.includes(p.st)), 'a speck has a trail with a state');
}

// ------------------------------------------------------------------ the levels
// a player who looks every 0.1 s and acts on where the swarm is (rules are [condition, state] pairs, first match wins)
function react(level, seedN, rule, secs) {
  const s = S.createSim(level, seedN), go = (to) => { if (s.state === to) return; const e = S.availableEdges(s).indexOf(to); if (e >= 0) S.transition(s, e, false); };
  for (let k = 0; k < 60 * (secs || 120) && s.status === 'play'; k++) { if (k % 6 === 0) { const to = rule(s); if (to) go(to); } S.step(s, DT); }
  return s;
}
const wins = (level, rule, n, secs) => { let w = 0; for (let i = 1; i <= (n || 6); i++) if (react(level, i, rule, secs).status === 'won') w++; return w; };
const LV = (name) => levels.find((l) => l.name === name);

console.log('the level set: five curvy levels, one idea each');
{
  ok(levels.map((l) => l.name).join(',') === 'River,Gauntlet,Tug,Spring,Magnet,Chorus,Halo,Core', 'River, Gauntlet, Tug, Spring, Magnet, Chorus, Halo, Core (' + levels.map((l) => l.name).join(', ') + ')');
  const Gh = require('../src/ghost.js');
  for (const L of levels) {
    let w = 0; for (let i = 1; i <= 4; i++) if (Gh.check(L, L.hintPlan, i, 150).status === 'won') w++;
    ok(w >= 4, L.name + ': its hint plan wins ' + w + '/4');
    ok(Gh.check(L, [], 1, 150).status !== 'won', L.name + ': doing nothing does not');
    ok(L.walls.every((w) => !w.q), L.name + ': no charged walls (the curvy levels steer with water, fields and magnets)');
  }
}
console.log('level "River": charge picks the branch');
{
  const R = LV('River');
  ok(wins(R, () => 'P') >= 6, 'Plus at the fork goes to the exit');
  ok(wins(R, () => null) === 0, 'Minus goes round the loop, again and again, and the drains wear it down');
  ok(wins(R, (s) => (s.t > 14 ? 'P' : null), 6, 150) >= 5, 'a miss costs a lap, not the level: Plus on the second lap still wins');
}
console.log('level "Gauntlet": Dense passes the drains, but cannot take the bend');
{
  const G = LV('Gauntlet'), inG = (s) => s.cy > 1450 && s.cy < 2300 && s.cx > 200 && s.cx < 440;
  const right = (s) => (inG(s) || (s.cy >= 2300 && s.cx > 200 && s.cx < 440) ? 'D' : s.cy < 1450 && s.cx > 200 && s.cx < 440 ? 'P' : null);
  ok(wins(G, right) >= 6, 'Dense through the drains, light again before the bend: wins');
  ok(wins(G, () => 'D', 3, 60) === 0, 'Dense all the way swings wide round the loop, for ever');
  ok(wins(G, () => 'P', 3) === 0, 'light all the way: the drains take too much');
  const d = react(G, 1, right); ok(!(d.drained > 3), 'the right way loses (almost) nothing to the drains (' + (d.drained || 0).toFixed(0) + ')');
}
console.log('level "Spring": the source feeds only Minus; grow, pass the drains as Dense, leave as Plus');
{
  const Sp = LV('Spring'), src = Sp.zones.find((z) => z.kind === 'source');
  const rule = (s) => (s.cy > 2150 ? 'M' : s.cy > 1450 && s.cx > 200 && s.cx < 440 ? 'D' : s.cy > 1250 ? 'P' : null);
  ok(wins(Sp, rule) >= 5, 'Minus at the spring, Dense through the drains, Plus at the fork: wins');
  const g = react(Sp, 1, rule); ok(g.gained >= 3, 'the spring fed the swarm (+' + (g.gained || 0).toFixed(0) + ')');
  ok(wins(Sp, (s) => (s.cy > 1450 && s.cx > 200 && s.cx < 440 ? 'D' : s.cy > 1250 && s.cy <= 1450 ? 'P' : null), 3) === 0, 'skip the spring and you are too small to finish');
  ok(Sp.start.mass < Sp.needMass && src.feeds === 'M', 'you start below what you must save (' + Sp.start.mass + ' < ' + Sp.needMass + ')');
}
console.log('level "Magnet": Plus turns out of the first basin, Minus out of the second');
{
  const Mg = LV('Magnet');
  const rule = (s) => (s.cy > 1950 && s.cx > 200 && s.cx < 440 ? 'P' : s.cx > 540 && s.cy < 1800 ? 'M' : null);
  ok(wins(Mg, rule) >= 6, 'Plus rising into the first basin, Minus on the climb to the second: wins');
  ok(wins(Mg, () => 'P', 3) === 0 && wins(Mg, () => 'D', 3, 80) === 0, 'Plus alone never gets out of the second basin, Dense never out of the first');
}

// ------------------------------------------------------------------ editor: compiled levels
console.log('drains fill up, keep the charge they swallowed, and empty again');
{
  const strm = { kind: 'stream', x1: 200, y1: 1000, x2: 1800, y2: 1000, width: 300, speed: 140 };
  const thru = (st, dz) => { const sim = S.createSim(coastLevel([strm, Object.assign({ kind: 'drain', x: 700, y: 850, w: 40, h: 300 }, dz)], { start: { x: 300, y: 1000, mass: 22 } }), 2); toState(sim, st); run(sim, 9); return sim; };
  const bott = thru('M', { cap: 0 }), fin = thru('M', {}), dense = thru('D', {});
  ok(bott.drained > 15, 'a bottomless drain across the stream takes nearly everything (' + bott.drained.toFixed(0) + ')');
  ok(fin.drained >= 4 && fin.drained <= 9, 'a drain that fills up takes a share and lets the rest pass (' + fin.drained.toFixed(0) + ' of 22)');
  ok(dense.drained === 0 || dense.drained == null, 'Dense passes over a drain: it only swallows small particles (' + (dense.drained || 0).toFixed(1) + ')');
  const plusOnly = thru('M', { eats: 'plus', cap: 0 }), plusIn = thru('P', { eats: 'plus', cap: 0 });
  ok(!(plusOnly.drained > 0) && plusIn.drained > 5, 'a Plus drain ignores Minus and swallows Plus (' + (plusOnly.drained || 0) + ' vs ' + plusIn.drained.toFixed(0) + ')');
  const z = fin.zones.find((q) => q.kind === 'drain'), f9 = z.fill; run(fin, 10);
  ok(z.fill < f9 * 0.2, 'it empties again after a while (fill ' + f9.toFixed(2) + ' -> ' + z.fill.toFixed(2) + ')');
  const ch2 = S.createSim(coastLevel([strm, { kind: 'drain', x: 700, y: 850, w: 40, h: 300 }], { start: { x: 300, y: 1000, mass: 22 } }), 2); toState(ch2, 'M');
  for (let i = 0; i < 60 * 12 && !(ch2.drained >= 3); i++) S.step(ch2, DT);
  ok(ch2.zones.find((q) => q.kind === 'drain').q < -2, 'fed with Minus it carries a negative charge (' + ch2.zones.find((q) => q.kind === 'drain').q.toFixed(1) + ')');
}

console.log('charge shapes the cloud, mass is inertia');
{
  const rms = (s) => Math.sqrt(s.parts.reduce((a, p) => a + (p.x - s.cx) ** 2 + (p.y - s.cy) ** 2, 0) / s.parts.length);
  const calm = (st, mass) => { const sim = S.createSim(coastLevel([], { start: { x: 1000, y: 1000, mass } }), 1); toState(sim, st); run(sim, 15); return sim; };
  const p = calm('P', 22), d = calm('D', 22), n = calm('N', 22), big = calm('P', 70), bigD = calm('D', 70);
  ok(rms(p) > 1.25 * rms(n), 'like charges keep their distance: a Plus cloud is wider than a neutral one (' + rms(p).toFixed(0) + ' vs ' + rms(n).toFixed(0) + ')');
  ok(rms(d) < 0.7 * rms(p), 'Dense is tight (' + rms(d).toFixed(0) + ')');
  const shed = (s) => s.parts.filter((q) => q.stray).length + (s.decayed || 0);   // strays that sat still have faded away by now
  ok(shed(big) > 3 && shed(bigD) === 0, 'a charged swarm grown too big sheds strays at its edge; Dense holds it together (' + shed(big).toFixed(0) + ' strays)');
  const B = require('../src/builder.js');
  const bend = (st) => { const L = B.compile({ length: 1800, startX: 320, head: 60, startState: st, states: ['P', 'M', 'D'], needMass: 1, items: [{ type: 'stream', x1: 320, y1: 1790, x2: 600, y2: 300, via: '320,1000 560,900', round: 120, width: 220, speed: 160 }, { type: 'exit', x: 440, y: 0, w: 200, h: 200 }] });
    const sim = S.createSim(L, 1); let off = 0; run(sim, 20, (s) => { const f = S.streamVelocity(S.activeStreams(s), s.cx, s.cy, 1); if (f) off = Math.max(off, f.off); }); return off; };
  const op = bend('P'), od = bend('D');
  ok(od > op + 0.2, 'a heavy swarm cannot take a bend as sharply: it swings wide (' + od.toFixed(2) + ' vs ' + op.toFixed(2) + ' of the way to the edge)');
}

console.log('magnets: moving charges curve, Plus one way and Minus the other; Dense goes straight');
{
  const B = require('../src/builder.js');
  const go = (st, k) => { const L = B.compile({ length: 2000, startX: 320, head: 60, startState: st, states: ['P', 'M', 'D'], needMass: 1, items: [{ type: 'stream', x1: 320, y1: 1990, x2: 320, y2: 1500, width: 200, speed: 180 }, { type: 'magnet', x: 0, y: 200, w: 640, h: 1300, strength: k }, { type: 'exit', x: 0, y: 0, w: 10, h: 10 }] });
    const sim = S.createSim(L, 1); run(sim, 6); return sim; };
  const p = go('P', 1), m = go('M', 1), d = go('D', 1), pr = go('P', -1);
  ok(p.cx > 420 && m.cx < 220, 'Plus curves clockwise (right), Minus anticlockwise (left) (' + p.cx.toFixed(0) + ', ' + m.cx.toFixed(0) + ')');
  ok(Math.abs(d.cx - 320) < 15 && d.cy < 1250, 'Dense goes straight on (' + d.cx.toFixed(0) + ', ' + d.cy.toFixed(0) + ')');
  ok(pr.cx < 220, 'a reversed magnet turns Plus the other way (' + pr.cx.toFixed(0) + ')');
  const slow = (v) => { const sim = S.createSim(coastLevel([{ kind: 'magnet', x: 0, y: 0, w: 2000, h: 2000, strength: 1 }], { start: { x: 1000, y: 1000, mass: 6 } }), 1); toState(sim, 'P'); for (const q of sim.parts) { q.vx = v; q.vy = 0; } run(sim, 0.25); return sim.vy; };
  ok(slow(240) > 1.6 * slow(120), 'the faster you go, the harder it pushes you sideways (' + slow(120).toFixed(0) + ' vs ' + slow(240).toFixed(0) + ')');
}

console.log('sources: a reservoir that feeds one state');
{
  const strm = { kind: 'stream', x1: 200, y1: 1000, x2: 1800, y2: 1000, width: 300, speed: 120 };
  const src = (st, extra) => { const sim = S.createSim(coastLevel([strm, Object.assign({ kind: 'source', x: 600, y: 850, w: 120, h: 300, feeds: 'M', amount: 8, rate: 4 }, extra)], { start: { x: 300, y: 1000, mass: 22 } }), 1); toState(sim, st); const m0 = sim.M; run(sim, 8); return { dm: sim.M - m0, z: sim.zones.find((q) => q.kind === 'source'), sim }; };
  const m = src('M'), p = src('P'), d = src('D', { feeds: 'D' });
  ok(m.dm > 1.5 && m.dm <= 8.01, 'passing as Minus, a Minus source feeds you (+' + m.dm.toFixed(1) + ')');
  ok(Math.abs(p.dm) < 1e-9, 'as Plus it gives nothing');
  ok(Math.abs(m.dm + m.z.res - 8) < 1e-6, 'what it gives comes out of its reservoir: nothing appears from nothing');
  ok(d.dm >= 5 - 1e-9, 'a Dense source feeds a Dense swarm in whole Dense particles (+' + d.dm.toFixed(0) + ')');
  ok(m.sim.parts.every((q) => q.q < 0), 'new particles come out in your state');
}

console.log('strays: the cloud only pulls back what is near it');
{
  const sim = S.createSim(coastLevel([], { start: { x: 1000, y: 1000, mass: 22 } }), 1);
  const far = sim.parts[0], mid = sim.parts[1]; far.x = 1450; far.y = 1000; mid.x = 1130; mid.y = 1000;
  run(sim, 2);
  ok(far.x > 1420, 'a particle far out of the cloud stays out (' + far.x.toFixed(0) + ')');
  ok(mid.x < 1100, 'one just outside it is pulled back (' + mid.x.toFixed(0) + ')');
  ok(Math.abs(sim.cx - 1000) < 20 && sim.parts.filter((p) => p.stray).length === 1, 'the cloud\'s centre ignores the stray (' + sim.cx.toFixed(0) + ')');
}

console.log('cargo: a body that obeys the same rules');
{
  const calm = (st, q) => { const sim = S.createSim(coastLevel([], { start: { x: 1000, y: 1100, mass: 22 }, objs: [{ kind: 'cargo', x: 1000, y: 950, q }] }), 1); toState(sim, st); const m0 = sim.M; run(sim, 3); return { y: sim.objs[0].y, n: sim.objs.length, dm: sim.M - m0 }; };
  const p = calm('P', 2), m = calm('M', 2), d = calm('D', 2);
  ok(p.y < 850, 'Plus pushes a + cargo away (' + p.y.toFixed(0) + ')');
  ok(m.y > 1000, 'Minus pulls it close (' + m.y.toFixed(0) + ')');
  ok(Math.abs(d.y - 950) < 25, 'Dense does not touch it from a distance (' + d.y.toFixed(0) + ')');
  ok(p.n === 1 && m.n === 1 && Math.abs(m.dm) < 1e-9, 'cargo never merges: it is still there and you lost nothing');
  const strm = { kind: 'stream', x1: 200, y1: 1000, x2: 1800, y2: 1000, width: 300, speed: 140 };
  const w = S.createSim(coastLevel([strm], { start: { x: 200, y: 1300, mass: 6 }, objs: [{ kind: 'cargo', x: 400, y: 1000, q: 0 }] }), 1); run(w, 3);
  ok(w.objs[0].x > 600, 'the water carries it (' + w.objs[0].x.toFixed(0) + ')');
  const c = S.createSim(coastLevel([], { start: { x: 1000, y: 1000, mass: 22 }, objs: [{ kind: 'cargo', x: 1000, y: 1000, q: 0, chargeable: true }] }), 1); toState(c, 'M');
  const q0 = c.parts.reduce((a, p) => a + p.q, 0) + c.objs[0].q; run(c, 0.5); const q1 = c.parts.reduce((a, p) => a + p.q, 0) + c.objs[0].q;
  ok(c.objs[0].q < -0.3, 'a chargeable cargo takes on the charge of what touches it (' + c.objs[0].q.toFixed(2) + ')');
}

console.log('sockets, hold pads and timed gates');
{
  const gate = { x: 1500, y: 0, w: 20, h: 20, gate: 'a' };
  const sock = { kind: 'switch', x: 900, y: 900, w: 200, h: 200, needs: 'cargo', need: 1, hold: true, acts: [{ gate: 'a', to: 'open' }] };
  const sim = S.createSim(coastLevel([sock], { walls: [gate], start: { x: 300, y: 300, mass: 6 }, objs: [{ kind: 'cargo', x: 1000, y: 1000, q: 0 }] }), 1);
  run(sim, 0.2); const g = () => sim.walls.find((w) => w.gate === 'a');
  ok(g().open, 'a cargo in a socket opens the gate');
  sim.objs[0].x = 1400; run(sim, 0.6);
  ok(!g().open, 'a hold socket lets it go back when the cargo leaves');
  const pad = { kind: 'switch', x: 0, y: 0, w: 2000, h: 2000, needs: 'any', need: 1, acts: [{ gate: 'a', to: 'open' }] };
  const t = S.createSim(coastLevel([pad], { walls: [Object.assign({ closeAfter: 2 }, gate)] }), 1);
  run(t, 0.2); const open0 = t.walls.find((w) => w.gate === 'a').open; t.zones[0].x = 5000; run(t, 2.3);
  ok(open0 && !t.walls.find((w) => w.gate === 'a').open, 'a timed gate swings back after its time');
}

console.log('bent streams: joined pieces, no still water in a bend, a gentle pull to the centre line');
{
  const B = require('../src/builder.js');
  const L = B.compile({ length: 1600, startX: 320, head: 60, startState: 'D', states: ['P', 'M', 'D'], needMass: 1, items: [
    { type: 'stream', x1: 320, y1: 1590, x2: 560, y2: 200, via: '320,1000 560,800', round: 150, width: 200, speed: 140 }, { type: 'exit', x: 400, y: 0, w: 240, h: 200 }] });
  const z = L.zones.find((q) => q.kind === 'stream');
  ok(z.pts && z.pts.length > 4, 'the corners are rounded into short pieces (' + z.pts.length + ')');
  let still = 0; for (let i = 1; i < z.pts.length; i++) { const a = z.pts[i - 1], b = z.pts[i], f = S.streamVelocity([z], (a[0] + b[0]) / 2 + 60, (a[1] + b[1]) / 2, 1); if (!f) still++; }
  ok(still === 0, 'there is water all along it, beside the centre line too (' + still + ' gaps)');
  const sim = S.createSim(L, 1); run(sim, 25);
  ok(sim.status === 'won', 'a Dense swarm is carried round both bends to the end (' + sim.status + ', ' + sim.cx.toFixed(0) + ',' + sim.cy.toFixed(0) + ')');
  const f = S.streamVelocity([{ kind: 'stream', x1: 0, y1: 0, x2: 1000, y2: 0, width: 200, speed: 100 }], 500, 80, 1);
  ok(f && f.ny < -0.9 && f.off > 0.7, 'off the centre line, the water steers back towards it');
}

console.log('resonators: swipes between Plus and Minus on the beat open a gate');
{
  const B = require('../src/builder.js');
  const L = B.compile({ length: 2000, startX: 320, head: 60, startState: 'P', states: ['P', 'M', 'D'], needMass: 1, items: [{ type: 'stream', x1: 320, y1: 1990, x2: 320, y2: 200, width: 300, speed: 40 }, { type: 'resonator', x: 0, y: 0, w: 640, h: 2000, beat: 1.5, need: 4 }, { type: 'gate', x: 0, y: 100, w: 30, h: 30, id: 'a' }, { type: 'exit', x: 0, y: 0, w: 10, h: 10 }] });
  const play = (swipes, start) => { const sim = S.createSim(L, 1); if (start) toState(sim, start); const go = (to) => { const e = S.availableEdges(sim).indexOf(to); return e >= 0 && S.transition(sim, e, false); };
    let k = 0; for (let i = 0; i < 60 * 14; i++) { if (k < swipes.length && i / 60 >= swipes[k][0] - 1e-9) { go(swipes[k][1]); k++; } S.step(sim, DT); } return sim; };
  const isOpen = (sim) => sim.walls.find((w) => w.gate).open;
  ok(isOpen(play([[1.5, 'M'], [3, 'P'], [4.5, 'M'], [6, 'P']])), 'four swipes on the beat open its gate');
  ok(isOpen(play([[1.5, 'M'], [4.5, 'P'], [7.5, 'M'], [10.5, 'P']])), 'skipping a beat between them is fine');
  ok(!isOpen(play([[2.25, 'M'], [3.75, 'P'], [5.25, 'M'], [6.75, 'P']])), 'off the beat it never opens');
  ok(!isOpen(play([[1.5, 'D'], [3, 'P'], [4.5, 'D'], [6, 'P']])), 'Dense has no charge: Plus-Dense-Plus does not ring it');
  ok(!isOpen(play([[1.5, 'M'], [3, 'P'], [3.9, 'M'], [6, 'P'], [7.5, 'M']])), 'one swipe off the beat starts the count again');
  const ev = play([[1.5, 'M'], [3, 'P'], [4.5, 'M'], [6, 'P']]).events.map((e) => e.k);
  ok(ev.includes('beat') && ev.includes('reso') && ev.includes('open') && ev.includes('switch'), 'it tells the sound what happened (beat, ring, open, switch)');
}

console.log('radiation: a few particles flip and go their own way until you take on their state');
{
  const B = require('../src/builder.js');
  const mk = (st, extra) => B.compile({ length: 2400, startX: 320, head: 60, startState: st, states: ['P', 'M', 'D'], needMass: 1, items: [{ type: 'stream', x1: 320, y1: 2390, x2: 320, y2: 100, width: 260, speed: 150 }, { type: 'radiation', x: 0, y: 1500, w: 640, h: 500, rate: 3 }, { type: 'exit', x: 0, y: 0, w: 10, h: 10 }].concat(extra || []) });
  const p = S.createSim(mk('P'), 1); run(p, 7); const rog = p.parts.filter((q) => q.rogue);
  ok(p.hits > 5 && rog.length >= 3 && rog.every((q) => q.rogue === 'M' && q.q < 0), 'a Plus swarm loses some particles to Minus (' + rog.length + ' rogues after ' + p.hits + ' hits)');
  const d = S.createSim(mk('D'), 1); run(d, 7); ok(!d.hits, 'Dense has no charge to flip: it is immune');
  const go = (sim, to) => { const e = S.availableEdges(sim).indexOf(to); S.transition(sim, e, true); };
  go(p, 'D'); ok(p.parts.filter((q) => q.rogue).every((q) => q.q < 0), 'rogues ignore your swipes');
  const r0 = p.parts.filter((q) => q.rogue).length; go(p, 'M'); run(p, 1);
  ok(p.recaptured >= Math.ceil(r0 / 2) && p.recaptured >= 3, 'take on their state and the ones touching the cloud are yours again (' + p.recaptured + ' of ' + r0 + ' recaptured)');
  const f = S.createSim(mk('P', [{ type: 'field', x: 0, y: 600, w: 640, h: 500, dir: 'left', strength: 0.4 }]), 1); run(f, 14);
  const rx = f.parts.filter((q) => q.rogue), cx = f.parts.filter((q) => !q.rogue);
  ok(rx.length && rx.reduce((a, q) => a + q.x, 0) / rx.length > cx.reduce((a, q) => a + q.x, 0) / cx.length + 40, 'the cloud does not hold them: a field sends them the other way');
  const a = S.createSim(mk('P'), 1), b = S.createSim(mk('P'), 1); run(a, 7); for (let i = 0; i < 7 * 60; i++) { const c = S.cloneSim(b); b.parts = c.parts; b.zones = c.zones; b.rng = c.rng; S.step(b, DT); }
  ok(a.hits === b.hits, 'copies of the sim (preview, replays) get the same hits (' + a.hits + ', ' + b.hits + ')');
}

console.log('level "Chorus": swipe on the beat in the pool');
{
  const C = LV('Chorus'), beat = 1.5;
  const rhythm = (every) => (s) => { const z = s.zones.find((q) => q.kind === 'resonator'); if (z.done || s.cy > z.y + z.h || s.cy < z.y) return null; const ph = (s.t / beat) % 1; return ph < 0.06 && Math.round(s.t / beat) % every === 0 ? (s.state === 'P' ? 'M' : 'P') : null; };
  ok(wins(C, rhythm(1)) >= 6, 'a player who swipes on every beat in the pool opens the gate and wins');
  ok(wins(C, rhythm(2)) >= 6, 'every other beat works too');
  ok(wins(C, (s) => { const ph = (s.t / beat) % 1; return ph > 0.45 && ph < 0.52 && s.cy < 2250 ? (s.state === 'P' ? 'M' : 'P') : null; }, 3) === 0, 'swiping between the beats never opens it');
}

console.log('level "Halo": cross the radiation as Minus (or shielded as Dense), leave as Plus');
{
  const Hl = LV('Halo'), fork = (s) => s.cy < 1550;
  ok(wins(Hl, (s) => (fork(s) ? 'P' : 'M')) >= 6, 'Minus across the radiation, Plus at the fork: the hit particles were already Plus');
  ok(wins(Hl, (s) => (fork(s) ? 'P' : 'D')) >= 3, 'Dense across (immune), Plus at the fork: it works, but the last stretch costs you');
  ok(wins(Hl, () => 'P', 4) === 0, 'Plus all the way: the hit particles go round the loop and too few reach the exit');
  ok(wins(Hl, (s) => (s.cy < 1500 && s.cy > 1440 ? 'M' : s.cy <= 1440 ? 'P' : null), 6) <= 1, 'crossing as Plus and fixing it afterwards does not work: the radiation reaches the fork');
}

console.log('Ion: heavy and Plus at once, next to Plus and Dense only');
{
  const B = require('../src/builder.js');
  const mk = (st, items) => B.compile({ length: 2400, startX: 320, head: 60, startState: st, states: ['P', 'M', 'D', 'I'], needMass: 1, items: [{ type: 'stream', x1: 320, y1: 2390, x2: 320, y2: 100, width: 300, speed: 150 }, { type: 'exit', x: 0, y: 0, w: 10, h: 10 }].concat(items) });
  const fld = (st) => { const f = S.createSim(mk(st, [{ type: 'field', x: 0, y: 1000, w: 640, h: 900, dir: 'left', strength: 0.5 }]), 1); run(f, 8); return f.cx; };
  const drn = (st) => { const d = S.createSim(mk(st, [{ type: 'drain', x: 170, y: 1700, w: 300, h: 40, cap: 0 }]), 1); run(d, 8); return d.drained || 0; };
  const p = fld('P'), d = fld('D'), i = fld('I');
  ok(i < d - 80 && i > p + 20, 'a field steers Ion, less than Plus (' + p.toFixed(0) + ' < ' + i.toFixed(0) + ' < ' + d.toFixed(0) + ')');
  ok(drn('I') === 0 && drn('P') > 15, 'drains pass Ion by, like Dense');
  ok(S.STATES.I.edges.join() === 'P,D' && !S.STATES.M.edges.includes('I'), 'from Minus there is no way straight to Ion');
  const sw = S.createSim(mk('I', [{ type: 'switch', x: 0, y: 0, w: 640, h: 2400, needs: 'P', need: 1, acts: [{ gate: 'a', to: 'open' }] }, { type: 'gate', x: 600, y: 100, w: 20, h: 20, id: 'a' }]), 1); run(sw, 0.5);
  ok(sw.walls.find((w) => w.gate).open, 'Ion counts as Plus on a pad (and, being heavy, as Dense)');
  const rd = S.createSim(mk('I', [{ type: 'radiation', x: 0, y: 1500, w: 640, h: 500, rate: 5 }]), 1); run(rd, 7); ok(!rd.hits, 'radiation only flips light particles: Ion shrugs it off');
}

console.log('cores and other bodies that grant states');
{
  const B = require('../src/builder.js');
  const L = B.compile({ length: 2400, startX: 320, head: 60, startState: 'P', states: ['P', 'M', 'D'], needMass: 1, items: [{ type: 'stream', x1: 320, y1: 2390, x2: 320, y2: 100, width: 240, speed: 150 }, { type: 'core', x: 320, y: 2000 }, { type: 'drain', x: 230, y: 1300, w: 180, h: 40, cap: 0 }, { type: 'exit', x: 600, y: 2300, w: 40, h: 40 }] });
  const sim = S.createSim(L, 1);
  ok(!S.availableEdges(sim).includes('I') && S.grantable(sim).has('I'), 'before: no Ion, but the level could give it (shown as ?)');
  run(sim, 4); ok(sim.parts.some((p) => p.core) && S.availableEdges(sim).includes('I'), 'touch the core and it joins the cloud: Ion is open');
  const go = (to) => { const e = S.availableEdges(sim).indexOf(to); S.transition(sim, e, true); };
  go('I'); run(sim, 1); ok(sim.state === 'I' && sim.parts.find((p) => p.core).q === 0, 'you can become Ion; the core keeps its own nature');
  run(sim, 10, (s) => s.state === 'I');
  ok(!sim.parts.some((p) => p.core) && sim.state === 'D', 'a drain swallowed the core: Ion is gone and you drop to Dense (' + sim.state + ')');
  run(sim, 4); ok(sim.objs.some((o) => o.kind === 'core'), 'the lost core goes back home');
  const C = B.compile({ length: 2000, startX: 320, head: 1000, startState: 'P', states: ['P', 'M', 'D'], needMass: 1, items: [{ type: 'cargo', x: 320, y: 900, q: 0, grants: 'I' }, { type: 'exit', x: 0, y: 0, w: 10, h: 10 }] });
  const cs = S.createSim(C, 1); S.step(cs, DT); ok(S.availableEdges(cs).includes('I'), 'a cargo can grant a state too, while it is near your cloud');
  cs.objs[0].y = 200; S.step(cs, DT); ok(!S.availableEdges(cs).includes('I'), '...and not when it is far away');
}

console.log('level "Core": carry the core, cross the drains and the fork as Ion');
{
  const Co = LV('Core'), hasCore = (s) => s.parts.some((p) => p.core);
  ok(wins(Co, (s) => (hasCore(s) ? 'I' : null)) >= 6, 'pick up the core, become Ion: wins');
  ok(wins(Co, () => 'P', 3) === 0, 'Plus is eaten by the drains');
  ok(wins(Co, () => 'D', 3, 60) === 0, 'Dense is not steered at the fork: round the loop');
  ok(wins(Co, (s) => (s.cy < 1500 ? 'P' : 'D'), 3) === 0, 'Dense through the drains and Plus at the fork: the last drain is in the fork');
}

console.log('level "Tug": tow the cargo, shove it into the socket, go round, leave as Dense');
{
  const TUG = levels.find((l) => l.name === 'Tug'), Gh = require('../src/ghost.js');
  let w = 0; for (let sd = 1; sd <= 4; sd++) if (Gh.check(TUG, TUG.hintPlan, sd, 120).status === 'won') w++;
  ok(w >= 3, 'tow, shove, Dense wins ' + w + '/4');
  const idle = Gh.check(TUG, [], 1, 120), tow = Gh.check(TUG, [[0.5, 'M']], 1, 120), push = Gh.check(TUG, [[0.5, 'M'], [13, 'P']], 1, 120);
  ok(idle.status !== 'won' && tow.status !== 'won', 'doing nothing, or towing it round for ever, does not get you out');
  ok(push.status !== 'won', 'the socket alone is not enough: you still have to leave as Dense');
  const g = Gh.make(TUG, TUG.hintPlan, 1); let opened = false; for (let i = 0; i < 60 * 60 && g.sim.status === 'play'; i++) { g.step(1 / 60); if (g.sim.walls.find((x) => x.gate).open) opened = true; }
  ok(opened, 'the cargo in the socket opened the gate');
  // a player who watches: fetch the cargo as Minus, shove it with Plus once it drifts ahead to the right, and leave as Dense once the gate is open
  const react = (seed) => { const s = S.createSim(TUG, seed), go = (to) => { const e = S.availableEdges(s).indexOf(to); return e >= 0 && S.transition(s, e, false); };
    for (let k = 0; k < 60 * 120 && s.status === 'play'; k++) { const o = s.objs[0], open = s.walls.find((x) => x.gate).open;
      if (!open) { if (s.state !== 'M' && o.y > 1760) go('M'); else if (s.state === 'M' && o.y < 1420 && o.x > s.cx + 8) go('P'); }
      else if (s.state !== 'D' && s.cx < 330 && s.cy < 1750 && s.cy > 1400) go('D');
      S.step(s, DT); } return s; };
  let rw = 0, laps = 0; for (let sd = 1; sd <= 8; sd++) { const r = react(sd); if (r.status === 'won') { rw++; if (r.t > 60) laps++; } }
  ok(rw >= 7, 'a player who reacts to where the cargo is wins ' + rw + '/8 (' + laps + ' needed an extra lap: a miss costs a lap, not the level)');
}

console.log('editor: compile');
{
  const B = require('../src/builder.js'), Sv = require('../src/solver.js');
  const sp = B.newSpec(); sp.states = ['N', 'P', 'M', 'D'];
  for (const t of Object.keys(B.ITEMS)) sp.items.push(B.defaults(t));
  const L = B.compile(sp);
  ok(L.coast && L.heatless && L.custom, 'compiled levels run in coast mode');
  ok(L.walls.length > 8 && L.zones.some((z) => z.kind === 'field') && L.zones.some((z) => z.kind === 'goal'), 'compile produces walls, fields and an exit');
  const s = S.createSim(L); run(s, 12);
  ok(finite(s), 'a compiled level simulates without NaN');
  const L2 = B.compile(JSON.parse(JSON.stringify(sp)));
  ok(L2.walls.length === L.walls.length && L2.zones.length === L.zones.length, 'a spec survives a JSON round trip');
  let threw = false; try { B.compile({ items: [{ type: 'row', y: 'abc', x0: NaN }, { type: 'nope' }, { type: 'field', dir: 'sideways' }], length: 'x' }); } catch (e) { threw = true; }
  ok(!threw, 'compile tolerates bad input');
  // the vertical wall, partial row and the field geometry
  const t = B.newSpec(); t.length = 1600; t.items.push(
    Object.assign(B.defaults('vwall'), { x: 320, y: 900, h: 400 }), Object.assign(B.defaults('row'), { y: 800, x0: 0, x1: 640, sx0: 0, sx1: 300 }),
    Object.assign(B.defaults('field'), { x: 320, w: 320, y: 900, h: 400, dir: 'up', strength: 0.4 }));
  const T = B.compile(t);
  ok(T.walls.some((w) => w.h === 400 && w.w === 30 && w.x === 305), 'vertical wall is centred on x');
  ok(T.walls.filter((w) => w.y === 800).every((w) => w.x + w.w <= 300.01), 'a row can span part of the width');
  const f = T.zones.find((z) => z.kind === 'field'); ok(f && f.x === 320 && f.w === 320 && f.fy === -1 && f.fx === 0 && f.strength === 0.4, 'field keeps its place, direction and strength');
  const gs = B.newSpec(); gs.items.push(Object.assign(B.defaults('gate'), { id: 'b', open: 'open' }), Object.assign(B.defaults('gate'), { id: 'a' }),
    Object.assign(B.defaults('switch'), { needs: 'P', id: 'a', id2: 'b', act: 'toggle' }));
  const GL = B.compile(gs), sw = GL.zones.find((z) => z.kind === 'switch');
  ok(GL.walls.filter((w) => w.gate).length === 2 && GL.walls.find((w) => w.gate === 'b').startOpen === true && GL.walls.find((w) => w.gate === 'a').startOpen === false, 'gates compile with their id and starting position');
  ok(sw && sw.needs === 'P' && sw.acts.length === 2 && sw.acts.every((a) => a.to === 'toggle'), 'a switch can flip two gates (railway points)');
  const ns = B.newSpec(); ns.items.push(Object.assign(B.defaults('cargo'), { x: 100, y: 500, q: -2, chargeable: 'yes', tag: 'k' }), Object.assign(B.defaults('switch'), { needs: 'cargo', hold: 'hold', cargo: 'k' }),
    Object.assign(B.defaults('drain'), { w: 20, h: 20, cap: 4 }), Object.assign(B.defaults('gate'), { closeAfter: 3 }), Object.assign(B.defaults('field'), { gate: 'a', when: 'open' }),
    Object.assign(B.defaults('stream'), { via: '320,1700 200,1600', for: 'heavy', other: 0.1 }));
  const NL = B.compile(ns), sk = NL.zones.find((z) => z.kind === 'switch'), dn = NL.zones.find((z) => z.kind === 'drain'), sr = NL.zones.find((z) => z.kind === 'stream');
  ok(NL.objs.length === 1 && NL.objs[0].kind === 'cargo' && NL.objs[0].q === -2 && NL.objs[0].chargeable && NL.objs[0].tag === 'k', 'cargo compiles with its charge, tag and chargeability');
  ok(sk.needs === 'cargo' && sk.need === 1 && sk.hold && sk.cargo === 'k', 'a socket wants one (tagged) cargo and can be a hold pad');
  ok(dn.w === 20 && dn.cap === 4, 'drains can be small and carry a capacity');
  ok(NL.walls.find((w) => w.gate).closeAfter === 3, 'a gate can swing back on a timer');
  ok(NL.zones.find((z) => z.kind === 'field').gate === 'a', 'a field can depend on a gate');
  ok(sr.pts && sr.pts.length > 3 && sr.other === 0.1, 'a stream can bend through points, and a lane sets how much the other kind gets');
  const ms = B.newSpec(); ms.items.push(Object.assign(B.defaults('magnet'), { strength: -2, gate: 'b', when: 'open' }), Object.assign(B.defaults('source'), { feeds: 'D', amount: 12, regen: 1 }), Object.assign(B.defaults('drain'), { eats: 'minus' }));
  const MS = B.compile(ms), mg = MS.zones.find((z) => z.kind === 'magnet'), so = MS.zones.find((z) => z.kind === 'source');
  ok(mg.strength === -2 && mg.gate === 'b' && so.feeds === 'D' && so.amount === 12 && so.regen === 1 && MS.zones.find((z) => z.kind === 'drain').eats === 'minus', 'magnets, sources and choosy drains compile');
  const rs = B.newSpec(); rs.items.push(Object.assign(B.defaults('resonator'), { beat: 2, need: 3, id: 'c' }), Object.assign(B.defaults('radiation'), { rate: 5, gate: 'c', when: 'open' }));
  const RS = B.compile(rs), rz = RS.zones.find((z) => z.kind === 'resonator'), az = RS.zones.find((z) => z.kind === 'radiation');
  ok(rz.beat === 2 && rz.need === 3 && rz.acts[0].gate === 'c' && az.rate === 5 && az.gate === 'c', 'resonators and radiation compile');
  const cs2 = B.newSpec(); cs2.states = ['P', 'D', 'I']; cs2.items.push(Object.assign(B.defaults('core'), { grants: 'I' }), Object.assign(B.defaults('cargo'), { grants: 'D' }));
  const CS = B.compile(cs2);
  ok(CS.states.includes('I') && CS.objs[0].kind === 'core' && CS.objs[0].grants[0] === 'I' && CS.objs[1].grants[0] === 'D', 'Ion can be a level state; cores and granting cargo compile');
  // a first level made in the editor (the one the editor starts with) can be beaten
  const st = B.newSpec(); st.length = 1400; st.states = ['N', 'P', 'M']; st.head = 80; st.startX = 70;
  st.items.push(Object.assign(B.defaults('field'), { x: 0, y: 1100, w: 440, h: 300, dir: 'right', strength: 0.5 }), Object.assign(B.defaults('row'), { y: 1000, x0: 440, x1: 640 }),
    Object.assign(B.defaults('field'), { x: 440, y: 700, w: 200, h: 700, dir: 'up', strength: 0.5 }), Object.assign(B.defaults('exit'), { y: 0, h: 600 }));
  const r = Sv.solve(B.compile(st), { width: 30 });
  ok(r && r.plan[0][1] === 'P', 'a starter level made with the editor is solvable by the solver' + (r ? ' (' + r.t + ' s)' : ''));
}

// ------------------------------------------------------------------ charged plates, the sieve, plugs, wide chambers
console.log('charged plates, the sieve, plugs, wide chambers');
{
  const B = require('../src/builder.js'), G = require('../src/ghost.js');
  const I = (t, o) => Object.assign(B.defaults(t), o);
  const up = (items, extra) => B.compile(Object.assign({ name: 'plates', length: 1400, startX: 320, startY: 1350, startMass: 20, needMass: 5, states: ['P', 'M', 'D', 'I'], startState: 'P',
    items: [I('stream', { x1: 320, y1: 1390, x2: 320, y2: 20, width: 300, speed: 120 })].concat(items) }, extra || {}));
  const cxAfter = (L, state, secs) => { const sim = S.createSim(L, 1, { state }); run(sim, secs || 7); return sim.cx; };
  const pm = up([I('vwall', { x: 150, y: 100, w: 16, h: 1200, charge: 'plus' }), I('vwall', { x: 490, y: 100, w: 16, h: 1200, charge: 'minus' })]);
  const plus = cxAfter(pm, 'P'), minus = cxAfter(pm, 'M'), dense = cxAfter(pm, 'D');
  ok(plus > dense + 60 && minus < dense - 60, '+ | − plates: Plus is pushed to the − side, Minus to the + side, Dense goes straight (' + [plus, dense, minus].map((v) => v.toFixed(0)).join(' / ') + ')');
  ok(pm.walls.some((w) => w.plate === 1) && pm.walls.some((w) => w.plate === -1), 'plate walls compile with their sign');
  const fl = up([I('vwall', { x: 150, y: 100, w: 16, h: 1200, charge: 'plus', flips: 1.2 })]), fw = fl.walls.find((w) => w.plate);
  const sm = S.createSim(fl, 1); const s0 = S.plateSign(sm, fw); sm.t = 1.3; const s1 = S.plateSign(sm, fw); sm.t = 2.5; const s2 = S.plateSign(sm, fw);
  ok(fw.beat === 1.2 && s0 === 1 && s1 === -1 && s2 === 1, 'a plate with a beat swaps its charge on every beat');
  // the sieve: small particles pass, Dense and Ion do not
  const sv = up([I('row', { y: 700, x0: 0, x1: 640, filter: 'sieve' })]);
  const yAfter = (state) => { const sim = S.createSim(sv, 2, { state }); run(sim, 10); return sim.cy; };
  ok(yAfter('P') < 650 && yAfter('D') > 700 && yAfter('I') > 700, 'a sieve lets Plus through and holds Dense and Ion back');
  // a stone carried into a drain plugs it; a buoy floats over
  const pl = (floats) => up([I('cargo', { x: 320, y: 1250, q: 0, m: 3, r: 16, floats: floats ? 'floats' : 'sinks' }), I('drain', { x: 220, y: 900, w: 200, h: 60, cap: 0, eats: 'all' })]);
  const sp = S.createSim(pl(false), 1, { state: 'D' }); run(sp, 6); const sf = S.createSim(pl(true), 1, { state: 'D' }); run(sf, 6);
  ok(sp.zones.some((z) => z.plugged) && !sf.zones.some((z) => z.plugged) && sf.objs.length === 1, 'cargo plugs a drain for good; floating cargo does not');
  const wide = B.compile({ name: 'w', width: 1500, length: 900, startX: 1400, startY: 700, startMass: 20, needMass: 5, items: [] });
  ok(wide.size.w === 1500 && wide.size.h === 900 && wide.start.x === 1400 && wide.start.y === 700, 'chambers can be wide and start anywhere (width, startY)');
}

// ------------------------------------------------------------------ the run
console.log('the run: chambers in a row');
{
  const RUN = require('../src/run.js'), G = require('../src/ghost.js'), chambers = require('../src/chambers.js');
  ok(RUN.zones.length >= 2 && RUN.zones[1].chambers.length === chambers.length, 'the run has Calibration and the Circuit');
  for (const z of RUN.zones) for (const L of z.chambers) {
    const w = [1, 2, 3].filter((sd) => G.check(L, L.hintPlan || [], sd, 90).status === 'won').length;
    ok(w === 3 && L.lines && L.lines.length, z.name + ' · ' + L.name + ': its plan wins on 3 seeds, and the Conductor has lines (' + w + '/3)');
  }
  // you arrive in whatever state you left the last chamber in: every chamber's plan must still win from each of them
  for (const L of chambers) {
    const bad = [];
    for (const st of L.states) { const s = S.createSim(L, 1, { state: st }), done = new Set();
      run(s, 60, (sim) => L.hintPlan.forEach((e, i) => { if (!done.has(i) && sim.t >= e[0]) { done.add(i); const j = S.availableEdges(sim).indexOf(e[1]); if (j >= 0) S.transition(sim, j, false); } }));
      if (s.status !== 'won') bad.push(st); }
    ok(!bad.length, L.name + ': its plan wins whichever state you arrive in' + (bad.length ? ' (not from ' + bad.join(', ') + ')' : ''));
  }
  const bus = chambers.find((c) => c.name === 'Bus');
  const sim = S.createSim(bus, 1, { mass: 12, state: 'M', hold: true });
  ok(Math.abs(sim.M - 12) < 1e-6 && sim.state === 'M' && sim.hold, 'a chamber starts with the mass and state you came in with');
  const ch = chambers.find((c) => c.name === 'Chute'), lk = chambers.find((c) => c.name === 'Leak');
  ok(lk.hidden && ch.zones.some((z) => z.kind === 'goal' && z.to === 'Leak'), 'Leak is hidden: only the crack in the Chute leads there');
  // through Leak with the read-out held open: it is ready, stragglers still count, and closing the port reports the exit and the mass carried on
  const g = G.make(lk, lk.hintPlan, 1); g.sim.hold = true; let readyAt = null;
  for (let i = 0; i < 60 * 40 && g.sim.status === 'play'; i++) { g.step(1 / 60); if (g.sim.ready && readyAt == null) readyAt = g.sim.saved; }
  const r = S.closePort(g.sim);
  ok(readyAt != null && g.sim.saved >= readyAt && r.mass === g.sim.saved && r.exit === 'back to the line' && g.sim.status === 'won', 'a held read-out waits for stragglers, then closes and carries the mass on (' + r.mass.toFixed(0) + ')');
  // the side exit: going against the beat at the crack sends most of the swarm down it
  const beat = (s) => { const w = s.walls.find((w) => w.plate && w.y > 450); return S.plateSign(s, w) > 0 ? 'P' : 'M'; };
  const cs = S.createSim(ch, 4, { hold: true });
  run(cs, 25, (s) => { const want = s.cx > 1150 ? (beat(s) === 'P' ? 'M' : 'P') : beat(s); if (s.state !== want) { const e = S.availableEdges(s).indexOf(want); if (e >= 0) S.transition(s, e, false); } });
  ok(S.closePort(cs).to === 'Leak', 'off the beat at the crack, most of the swarm falls through to Leak');
}

// ------------------------------------------------------------------ strays fade; a cargo with a sail runs ahead
console.log('strays fade, a stone with a sail rides ahead');
{
  const sim = S.createSim(blank(), 5); toState(sim, 'D'); run(sim, 1);
  const p = sim.parts[0]; p.x += 600; p.vx = 0; p.vy = 0; const before = sim.parts.length;
  run(sim, 5, () => { p.vx = 0; p.vy = 0; });
  ok(!sim.parts.includes(p) && sim.parts.length === before - 1 && sim.decayed > 0, 'a stray that sits still fades away within a few seconds');
  const B = require('../src/builder.js'), I = (t, o) => Object.assign(B.defaults(t), o);
  const lv = (sail) => B.compile({ name: 's', length: 1600, startX: 320, startY: 1500, startMass: 20, needMass: 5, states: ['P', 'M'], startState: 'M',
    items: [I('stream', { x1: 320, y1: 1590, x2: 320, y2: 20, width: 260, speed: 160 }), I('cargo', { x: 320, y: 1420, q: 2, m: 3, r: 16, sail })] });
  const lead = (sail) => { const s = S.createSim(lv(sail), 2); run(s, 5); const o = s.objs[0]; return s.cy - o.y; };   // > 0: the stone is ahead (upstream is up)
  ok(lead(1.5) > 10 && lead(1.5) > lead(1) + 15, 'towed as Minus, a stone with a sail rides at the front of the cloud (' + lead(1).toFixed(0) + ' → ' + lead(1.5).toFixed(0) + ' px ahead)');
}

// ------------------------------------------------------------------ the version
console.log('the version');
{
  const fs = require('fs'), path = require('path'); require('../src/version.js'); const v = globalThis.Quanta.version;
  for (const f of ['index.html', 'editor.html']) {
    const tags = fs.readFileSync(path.join(__dirname, '..', f), 'utf8').match(/<script src="[^"]+"/g) || [];
    ok(tags.length && tags.every((t) => t.endsWith('?v=' + v + '"')) && tags.some((t) => t.includes('version.js')), f + ' loads every script with ?v=' + v + ', version.js included');
  }
}

console.log(failed ? '\n' + failed + ' test(s) FAILED' : '\nall tests passed');
process.exit(failed ? 1 : 0);
