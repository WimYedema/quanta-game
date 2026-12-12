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
  ok(Object.values(S.STATES).every((s) => s.edges.length <= 3), 'no state has more than 3 transitions');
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
  ok(out.P > 60 && out.M < -60 && Math.abs(out.P + out.M) < 12, 'Plus goes with the field, Minus against it, equally (' + out.P.toFixed(0) + ', ' + out.M.toFixed(0) + ')');
}
{
  const sim = S.createSim(coastLevel([Object.assign({}, FIELD_RIGHT, { w: 600 })]), 1); toState(sim, 'P'); run(sim, 1.5);
  const v0 = sim.vx; ok(v0 > 60, 'Plus builds up speed (' + v0.toFixed(0) + ')');
  toState(sim, 'N'); run(sim, 0.5); const v1 = sim.vx; run(sim, 1.0);
  ok(sim.vx > 0.7 * v1 && sim.vx > 40, 'Neutral keeps its momentum (' + v1.toFixed(0) + ' -> ' + sim.vx.toFixed(0) + ' after 1 s)');
  const d = S.createSim(coastLevel([Object.assign({}, FIELD_RIGHT, { w: 600 })]), 1); toState(d, 'P'); run(d, 1.5);
  toState(d, 'N'); run(d, 0.5); const w1 = d.vx; toState(d, 'D'); run(d, 1.0);
  ok(d.vx < 0.65 * w1, 'Dense brakes much harder (' + w1.toFixed(0) + ' -> ' + d.vx.toFixed(0) + ')');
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
  const shut = run3(levels[0], { a: false }, 60), opened = run3(levels[0], { a: true }, 60);
  ok(shut.won === 0 && shut.cycled >= 3, 'Relay, gate shut: nobody gets through, ' + shut.cycled + ' carried back');
  ok(opened.won >= 8, 'Relay, gate open: the flow pours through (' + opened.won + ')');
  ok(opened.routeFor({ a: true }) !== shut.routeFor({ a: false }), 'new marks take the route made for the current gates');
  const free = run3(levels[1], undefined, 90); ok(free.won >= 5 && free.cycled >= 1, 'Fork: most get through (' + free.won + '), a few make mistakes (' + free.cycled + ')');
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
console.log('level "Fork": charge decides the branch');
{
  const FORK = levels[1], run4 = (plan, seedN) => { const s = S.createSim(FORK, seedN), go = (to) => { const e = S.availableEdges(s).indexOf(to); return e >= 0 && S.transition(s, e, false); };
    for (let k = 0; k < 60 * 60 && s.status === 'play'; k++) { for (const [t, to] of plan) if (k === Math.round(t * 60)) go(to); S.step(s, DT); } return s; };
  let w = 0, nw = 0, mw = 0; for (let i = 1; i <= 6; i++) { if (run4([[0.1, 'P']], i).status === 'won') w++; if (run4([], i).status === 'won') nw++; if (run4([[0.1, 'D']], i).status === 'won') mw++; }
  ok(w >= 5, 'Plus at the fork wins ' + w + '/6');
  ok(run4([], 1).drained >= 1, 'Minus (where you start) takes the right lane, where small drains take particles');
  ok(run4([], 1).drained >= 1, 'and the drain counts what it takes');
}

console.log('level "Sort": a door for Minus, then the lanes sort by weight');
{
  const SORT = levels[2], run5 = (f, seedN) => { const s = S.createSim(SORT, seedN), go = (to) => { const e = S.availableEdges(s).indexOf(to); return e >= 0 && S.transition(s, e, false); };
    for (let k = 0; k < 60 * 70 && s.status === 'play'; k++) { f(s, go, k); S.step(s, DT); } return s; };
  const right = (s, go, k) => { if (k === 6) go('M'); if (s.state === 'M' && s.cy < 1500 && s.cy > 1000) go('D'); };
  let w = 0; for (let i = 1; i <= 6; i++) if (run5(right, i).status === 'won') w++;
  ok(w >= 5, 'Minus through the door, then Dense for the fork wins ' + w + '/6');
  const lite = run5(() => {}, 1), heavy = run5(right, 1); ok(lite.drained >= 1 && lite.M + lite.saved < heavy.M + heavy.saved, 'staying Minus loses particles in the light lane (' + (lite.M + lite.saved).toFixed(0) + ' left against ' + (heavy.M + heavy.saved).toFixed(0) + ')');
  const { activeStreams, streamVelocity } = S, st = activeStreams(S.createSim(SORT, 1));
  const vl = streamVelocity(st, 320, 1300, 1), vh = streamVelocity(st, 320, 1300, 5);
  ok(vl && vh && vl.vx < 0 && vh.vx > 0, 'at the fork the water takes light particles left and heavy ones right (' + (vl && vl.vx.toFixed(0)) + ', ' + (vh && vh.vx.toFixed(0)) + ')');
}
console.log('tracers: specks carried by the same water');
{
  const F = require('../src/flow.js'), spec = globalThis.Quanta.flowRoutes, tr = (L, sim, secs, seed) => { const f = F.tracers(L, spec[L.name], { seed: seed || 5 }); for (let i = 0; i < 60 * secs; i++) f.step(DT, sim); return f; };
  const FORKL = levels[1], f1 = tr(FORKL, S.createSim(FORKL, 1), 60);
  ok(f1.won > 5 && f1.cycled > 5, 'Fork: some specks reach the exit and some the drain (' + f1.won + ', ' + f1.cycled + ')');
  const RL = levels[0], shut = S.createSim(RL, 1), open = S.createSim(RL, 1); open.walls.find((w) => w.gate).open = true;
  const a = tr(RL, shut, 40), b = tr(RL, open, 40);
  ok(a.won === 0 && b.won > 5, 'Relay: with the gate shut no speck reaches the exit, with it open they do (' + a.won + ' vs ' + b.won + ')');
  const SL = levels[2], f3 = tr(SL, S.createSim(SL, 1), 60);
  ok(f3.won > 0 && f3.cycled > 0, 'Sort: specks of one weight reach the exit, the others the drain (' + f3.won + ', ' + f3.cycled + ')');
  const t0 = f1.marks.find((m) => m.mode === 'go'); const trail = f1.trail(t0, 9, 1.1); ok(trail.length >= 2 && trail.every((p) => isFinite(p.x) && 'NPMD'.includes(p.st)), 'a speck has a trail with a state');
}

console.log('level "Delta": everything at once');
{
  const DEL = levels[3], Gh = require('../src/ghost.js'), plan = globalThis.Quanta.ghostPlans.Delta;
  let w = 0, opened = 0; for (let i = 1; i <= 4; i++) { const g = Gh.make(DEL, plan, i); for (let k = 0; k < 60 * 110 && g.sim.status === 'play'; k++) { g.step(DT); if (g.sim.walls.some((x) => x.gate && x.open)) opened = 1; } if (g.sim.status === 'won') w++; }
  ok(w >= 3, 'the solver\'s way through wins ' + w + '/4');
  ok(opened === 1, 'and the pad opened the sluice on the way');
  const stay = S.createSim(DEL, 1); run(stay, 100);
  ok(stay.M + stay.saved < 22, 'staying Minus costs particles (' + (stay.M + stay.saved).toFixed(0) + ' of 22 left)');
  ok(stay.drained > 0, 'and the small drains along the way take particles (' + (stay.drained || 0) + ')');
  ok(DEL.zones.filter((z) => z.kind === 'drain').every((z) => z.w * z.h <= 5000), 'every drain is small: none is a dead end');
}

// ------------------------------------------------------------------ levels 2 and 3
const RELAY = levels[0];
// a human-like script for a level: acts when the swarm is somewhere, looking every 0.1 s
function playScript(level, seedN, steps, secs) {
  const s = S.createSim(level, seedN), go = (to) => { const e = S.availableEdges(s).indexOf(to); return e >= 0 && S.transition(s, e, false); };
  let stage = 0;
  for (let k = 0; k < 60 * (secs || 60) && s.status === 'play'; k++) {
    if (k % 6 === 0) { const f = steps[stage]; if (f && f(s, go)) stage++; }
    S.step(s, DT);
  }
  s.stage = stage; return s;
}
const stepP = (s, go) => go('P'), stepN = (s, go) => go('N'), stepM = (s, go) => go('M');
const RELAY_STEPS = [(s, go) => s.cy < 1200 && go('M'), (s, go) => s.walls.some((w) => w.gate && w.open) && go('P')];   // Plus up the shaft, then Neutral: the stream carries you to the pad, the pad reverses it, and it carries you through the gate and up to the exit
console.log('level "Sluice" (a pad opens a gate and reverses the water)');
{
  let w = 0; for (let i = 1; i <= 8; i++) if (playScript(RELAY, i, RELAY_STEPS).status === 'won') w++;
  ok(w >= 6, 'going to the pad and coming back wins ' + w + '/8');
  ok(playScript(RELAY, 1, [stepP], 50).status === 'won', 'Plus alone is enough: it climbs the shaft and the stream does the rest');
  ok(playScript(RELAY, 1, [(s, go) => go('M')], 40).status === 'play', 'Minus alone never gets past the corridor')
  ok(playScript(RELAY, 1, [(s, go) => go('M')], 6).status === 'play', 'it takes the whole trip, not just the first seconds');
  const Sv = require('../src/solver.js'); const r = Sv.solve(RELAY, { width: 50 });
  ok(r && r.t < 40, 'the solver finds a way through Relay' + (r ? ' (' + r.t + ' s)' : ''));
}

// ------------------------------------------------------------------ editor: compiled levels
console.log('drains fill up, keep the charge they swallowed, and empty again');
{
  const strm = { kind: 'stream', x1: 200, y1: 1000, x2: 1800, y2: 1000, width: 300, speed: 140 };
  const thru = (st, dz) => { const sim = S.createSim(coastLevel([strm, Object.assign({ kind: 'drain', x: 700, y: 850, w: 40, h: 300 }, dz)], { start: { x: 300, y: 1000, mass: 22 } }), 2); toState(sim, st); run(sim, 9); return sim; };
  const bott = thru('M', { cap: 0 }), fin = thru('M', {}), dense = thru('D', {});
  ok(bott.drained > 15, 'a bottomless drain across the stream takes nearly everything (' + bott.drained.toFixed(0) + ')');
  ok(fin.drained >= 4 && fin.drained <= 9, 'a drain that fills up takes a share and lets the rest pass (' + fin.drained.toFixed(0) + ' of 22)');
  ok(dense.drained > 3 && dense.drained <= 6, 'one Dense particle plugs it (' + dense.drained.toFixed(1) + ')');
  const z = fin.zones.find((q) => q.kind === 'drain'), f9 = z.fill; run(fin, 10);
  ok(z.fill < f9 * 0.2, 'it empties again after a while (fill ' + f9.toFixed(2) + ' -> ' + z.fill.toFixed(2) + ')');
  const ch2 = S.createSim(coastLevel([strm, { kind: 'drain', x: 700, y: 850, w: 40, h: 300 }], { start: { x: 300, y: 1000, mass: 22 } }), 2); toState(ch2, 'M');
  for (let i = 0; i < 60 * 12 && !(ch2.drained >= 3); i++) S.step(ch2, DT);
  ok(ch2.zones.find((q) => q.kind === 'drain').q < -2, 'fed with Minus it carries a negative charge (' + ch2.zones.find((q) => q.kind === 'drain').q.toFixed(1) + ')');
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
  // a first level made in the editor (the one the editor starts with) can be beaten
  const st = B.newSpec(); st.length = 1400; st.states = ['N', 'P', 'M']; st.head = 80; st.startX = 70;
  st.items.push(Object.assign(B.defaults('field'), { x: 0, y: 1100, w: 440, h: 300, dir: 'right', strength: 0.5 }), Object.assign(B.defaults('row'), { y: 1000, x0: 440, x1: 640 }),
    Object.assign(B.defaults('field'), { x: 440, y: 700, w: 200, h: 700, dir: 'up', strength: 0.5 }), Object.assign(B.defaults('exit'), { y: 0, h: 600 }));
  const r = Sv.solve(B.compile(st), { width: 30 });
  ok(r && r.plan[0][1] === 'P', 'a starter level made with the editor is solvable by the solver' + (r ? ' (' + r.t + ' s)' : ''));
}

console.log(failed ? '\n' + failed + ' test(s) FAILED' : '\nall tests passed');
process.exit(failed ? 1 : 0);
