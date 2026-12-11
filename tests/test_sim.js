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
  sim.parts = [{ id: 904, x: 1060, y: 1000, vx: 450, vy: 0, m: 1, q: 0, ax: 0, ay: 0 }];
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
  let dx = 0, dy = 0;
  for (let i = 0; i < 60 * 40 && sim.status === 'play'; i++) {
    if (i % 40 === 0) { dx = r() * 2 - 1; dy = r() * 2 - 1; }
    if (i % 170 === 0) S.transition(sim, Math.floor(r() * 3));
    if (i % 90 === 0) S.eject(sim, dx || 1, dy);
    sim.input.x = dx; sim.input.y = dy;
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
  ok(S.transition(sim, 0) && sim.state === 'N', 'after leaving the field it can');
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
  run(a, 60, (s, t) => { s.input.x = Math.sin(t * 0.8); s.input.y = 1; });
  ok(a.M > 17, 'scraping walls keeps a freezing swarm warm enough (' + a.M.toFixed(1) + ', T=' + a.T.toFixed(0) + ')');
}
{
  // a hard impact pops visibly
  const sim = S.createSim(blank({ walls: [{ x: 1100, y: 800, w: 40, h: 400 }] }), 34);
  sim.parts = [{ id: 1, x: 1060, y: 1000, vx: 450, vy: 0, m: 1, q: 0, ax: 0, ay: 0 }];
  for (let i = 0; i < 6; i++) sim.parts.push({ id: 2 + i, x: 600, y: 1000 + i * 15, vx: 0, vy: 0, m: 1, q: 0, ax: 0, ay: 0 });
  let ring = false, text = false, flash = 0;
  run(sim, 0.3, (s) => { if (s.fx.some((f) => f.ring)) ring = true; if (s.fx.some((f) => f.text)) text = true; flash = Math.max(flash, s.lossFlash || 0); });
  ok(ring && text && flash > 0.1, 'a hard impact produces a ring, a floating number and a flash');
}

// ------------------------------------------------------------------ bots
function botRun(li, script, maxSecs) {
  const sim = S.createSim(levels[li], 42 + li);
  const ctx = { ph: 0, i: 0 };
  const n = Math.round((maxSecs || 120) / DT);
  for (let i = 0; i < n && sim.status === 'play'; i++) { script(sim, i * DT, ctx); S.step(sim, DT); }
  return { sim, ctx };
}
function steer(s, x, y, slow) {
  const dx = x - s.cx, dy = y - s.cy, d = Math.hypot(dx, dy) || 1, m = slow ? Math.min(1, d / slow) : 1;
  s.input.x = dx / d * m; s.input.y = dy / d * m; return d;
}
function follow(s, c, pts, tol) {          // returns true once every waypoint has been reached
  const [x, y] = pts[Math.min(c.i, pts.length - 1)];
  if (steer(s, x, y) < (tol || 45)) c.i++;
  return c.i >= pts.length;
}
function pick(s, name) { const i = S.availableEdges(s).indexOf(name); if (i >= 0) S.transition(s, i); }   // respects the rules
const next = (c) => { c.ph++; c.i = 0; };
function report(name, r) { return name + ' (t=' + r.sim.t.toFixed(1) + 's, mass ' + r.sim.M.toFixed(1) + ', T=' + r.sim.T.toFixed(0) + ', status ' + r.sim.status + ')'; }

console.log('scripted bots solve the levels');
{
  const r = botRun(0, (s, t, c) => {
    if (s.cx > 1250 && s.state === 'N') pick(s, 'P');
    follow(s, c, [[260, 560], [560, 560], [620, 350], [820, 110], [1000, 350], [1220, 600], [1340, 540], [1380, 350], [1540, 350]], 40);
  });
  ok(r.sim.status === 'won', 'level 1: ' + report('Plus membrane', r));
}
{
  const r = botRun(1, (s, t, c) => {
    if (s.cx < 400 && s.state === 'N') pick(s, 'M');
    if (s.cx > 640) { if (s.state === 'M') pick(s, 'N'); else if (s.state === 'N') pick(s, 'P'); }
    follow(s, c, [[400, 350], [700, 350], [1000, 350], [1300, 350], [1610, 350]], 45);
  });
  ok(r.sim.status === 'won', 'level 2: ' + report('Minus, Neutral, Plus', r));
}
{
  const r = botRun(2, (s, t, c) => {
    if (c.ph === 0) { if (follow(s, c, [[400, 350], [820, 350]], 40)) next(c); }
    else if (c.ph === 1) { if (s.state === 'P') pick(s, 'N'); if (follow(s, c, [[1100, 350]], 40)) next(c); }
    else { if (s.state === 'N') pick(s, 'M'); follow(s, c, [[1450, 350], [1610, 350]], 45); }
  });
  ok(r.sim.status === 'won', 'level 3: ' + report('forced Plus, step down, then Minus', r));
}
{
  const r = botRun(3, (s, t, c) => {
    if (s.state === 'N') pick(s, 'D');
    follow(s, c, [[400, 460], [650, 440], [900, 400], [1150, 400], [1340, 400], [1430, 400]], 50);
  });
  ok(r.sim.status === 'won', 'level 4: ' + report('Dense eats drifters and passes the heavy door', r));
}
{
  const r = botRun(4, (s, t, c) => {
    const ice = s.walls.some((w) => w.kind === 'ice');
    if (c.ph === 0) {
      if (follow(s, c, [[300, 350], [650, 350]], 40)) steer(s, 650, 350, 60);   // wait in the furnace
      if (s.cx > 480 && s.state === 'N') pick(s, 'P');
      if (s.state === 'H' && s.T >= 58) next(c);
    } else if (c.ph === 1) { follow(s, c, [[900, 350], [1085, 350]], 20); if (!ice) next(c); }
    else follow(s, c, [[1300, 350], [1570, 350]], 40);
  });
  ok(r.sim.status === 'won', 'level 5: ' + report('furnace, Hot, melt the ice', r));
}
{
  const r = botRun(5, (s, t, c) => {
    if (c.ph === 0) { if (s.state === 'N') pick(s, 'M'); if (follow(s, c, [[400, 350], [700, 350]], 40)) next(c); }
    else if (c.ph === 1) { if (s.state === 'M') pick(s, 'D'); if (follow(s, c, [[900, 350], [1000, 350], [1180, 350], [1250, 160]], 40)) next(c); }
    else if (c.ph === 2) { steer(s, 1250, 160, 60); if (s.T >= 44 && s.state === 'D') pick(s, 'H'); if (s.state === 'H' && s.T >= 52) next(c); }
    else follow(s, c, [[1560, 350], [1700, 350], [2010, 350]], 45);
  });
  ok(r.sim.status === 'won', 'level 6: ' + report('Minus, Dense, Hot chain', r));
}

console.log('transitions are required, and the clock is real');
{
  const routes = [
    [[260, 560], [560, 560], [620, 350], [820, 110], [1000, 350], [1220, 600], [1340, 540], [1380, 350], [1540, 350]],
    [[400, 350], [700, 350], [1000, 350], [1300, 350], [1610, 350]],
    [[400, 350], [820, 350], [1100, 350], [1450, 350], [1610, 350]],
    [[400, 460], [650, 440], [900, 400], [1150, 400], [1340, 400], [1430, 400]],
    [[300, 350], [650, 350], [900, 350], [1085, 350], [1300, 350], [1570, 350]],
    [[400, 350], [780, 350], [1000, 350], [1250, 160], [1535, 565], [1700, 350], [2010, 350]],
  ];
  routes.forEach((route, li) => {
    const r = botRun(li, (s, t, c) => { follow(s, c, route, 40); }, 90);
    ok(r.sim.status !== 'won', 'level ' + (li + 1) + ' cannot be passed without changing state (status ' + r.sim.status + ', reached waypoint ' + r.ctx.i + '/' + route.length + ')');
    if (li === 0) ok(r.sim.toasts.some((t) => /Only Plus particles pass/.test(t.text)), 'and the door tells you what it wants');
  });
  for (const li of [1, 4, 5]) {
    const r = botRun(li, () => {}, 300);
    ok(r.sim.status === 'dead' && r.sim.t > 40, 'level ' + (li + 1) + ': an idle swarm freezes to death, but not instantly (' + r.sim.t.toFixed(0) + ' s)');
  }
}

console.log(failed ? '\n' + failed + ' test(s) FAILED' : '\nall tests passed');
process.exit(failed ? 1 : 0);
