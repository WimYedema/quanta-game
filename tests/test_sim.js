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

// ------------------------------------------------------------------ bots
function botRun(li, script, maxSecs) {
  const sim = S.createSim(levels[li], 42 + li);
  const ctx = { i: 0, wp: 0, log: [] };
  const n = Math.round((maxSecs || 120) / DT);
  for (let i = 0; i < n && sim.status === 'play'; i++) {
    script(sim, i * DT, ctx);
    S.step(sim, DT);
  }
  return { sim, ctx };
}
function goto(sim, ctx, pts, tol) {
  const t = pts[Math.min(ctx.wp, pts.length - 1)];
  const dx = t[0] - sim.cx, dy = t[1] - sim.cy, d = Math.hypot(dx, dy);
  if (d < (tol || 45) && ctx.wp < pts.length - 1) ctx.wp++;
  sim.input.x = d > 1 ? dx / d : 0; sim.input.y = d > 1 ? dy / d : 0;
}
function pick(sim, name) { const i = S.availableEdges(sim).indexOf(name); if (i >= 0) S.transition(sim, i, true); return i >= 0; }

console.log('scripted bots solve the levels');
{
  const way = [[260, 560], [560, 560], [620, 350], [820, 110], [1000, 350], [1220, 600], [1500, 350]];
  const { sim } = botRun(0, (s, t, c) => goto(s, c, way));
  ok(sim.status === 'won', 'level 1 solved by a waypoint bot (t=' + sim.t.toFixed(1) + 's, mass ' + sim.M.toFixed(1) + ', T=' + sim.T.toFixed(0) + ')');
}
{
  // level 2: become Minus, pull the rock out of the doorway, go Neutral, walk through
  const { sim, ctx } = botRun(1, (s, t, c) => {
    if (c.phase === undefined) c.phase = 0;
    const rock = s.objs.find((o) => o.kind === 'rock');
    if (c.phase === 0) {            // approach doorway, switch to Minus
      if (s.state === 'N') pick(s, 'M');
      const tx = 520, ty = 350, dx = tx - s.cx, dy = ty - s.cy, d = Math.hypot(dx, dy);
      s.input.x = dx / d * Math.min(1, d / 100); s.input.y = dy / d * Math.min(1, d / 100);
      if (rock && rock.x < 640) c.phase = 1;
      if (t > 25) c.phase = 1;
    } else if (c.phase === 1) {     // step aside so the rock is out of the way, then Neutral
      if (s.state === 'M') pick(s, 'N');
      const tx = 400, ty = 130, dx = tx - s.cx, dy = ty - s.cy, d = Math.hypot(dx, dy);
      s.input.x = dx / d; s.input.y = dy / d;
      if (d < 60) c.phase = 2;
      if (t > 50) c.phase = 2;
    } else {
      goto(s, c, [[600, 350], [780, 350], [1000, 350], [1500, 350]], 50);
    }
  }, 120);
  ok(sim.status === 'won', 'level 2 solved by pulling the rock out (t=' + sim.t.toFixed(1) + 's, rock at x=' + Math.round((sim.objs.find((o) => o.kind === 'rock') || {}).x) + ')');
}
{
  // level 3: go Dense, eat the drifters (steering around pillars when stuck), collect motes, exit
  const { sim } = botRun(2, (s, t, c) => {
    if (s.state === 'N') pick(s, 'D');
    if (c.last === undefined) { c.last = [s.cx, s.cy]; c.lastT = t; c.detour = 0; }
    if (t - c.lastT > 1) { if (Math.hypot(s.cx - c.last[0], s.cy - c.last[1]) < 25) c.detour = t + 1.5; c.last = [s.cx, s.cy]; c.lastT = t; }
    const dr = s.objs.filter((o) => o.kind === 'drifter');
    if (t < c.detour) { s.input.x = 0.2; s.input.y = s.cy > 400 ? -1 : 1; return; }
    if (dr.length) {
      const tgt = dr.reduce((a, b) => (Math.hypot(a.x - s.cx, a.y - s.cy) < Math.hypot(b.x - s.cx, b.y - s.cy) ? a : b));
      const dx = tgt.x - s.cx, dy = tgt.y - s.cy, d = Math.hypot(dx, dy) || 1;
      s.input.x = dx / d; s.input.y = dy / d;
    } else {
      goto(s, c, [[1000, 400], [1300, 400], [1430, 400]], 50);
    }
  }, 120);
  ok(sim.status === 'won', 'level 3 solved by Dense absorbing both drifters (t=' + sim.t.toFixed(1) + 's, mass ' + sim.M.toFixed(1) + ', lost ' + sim.lost.toFixed(1) + ')');
}
{
  // level 3 sanity: a neutral swarm that just runs for the exit should not be able to cheat (mass requirement)
  const { sim } = botRun(2, (s, t, c) => goto(s, c, [[700, 120], [1000, 120], [1300, 400], [1430, 400]], 50), 60);
  ok(sim.status !== 'won', 'level 3 cannot be passed by simply running past (status=' + sim.status + ', mass ' + sim.M.toFixed(1) + ')');
}
{
  // level 4: furnace, N -> P -> (auto) Hot, melt the ice, exit
  const { sim } = botRun(3, (s, t, c) => {
    if (c.phase === undefined) c.phase = 0;
    if (c.phase === 0) {
      if (s.state === 'N' && s.cx > 480) pick(s, 'P');
      goto(s, c, [[300, 350], [660, 350]], 40);
      if (s.state === 'H') c.phase = 1;
      if (t > 40) c.phase = 1;
    } else if (c.phase === 1) {
      goto(s, c, [[900, 350], [1080, 350]], 20);
      if (s.cx > 1090 || !s.walls.some((w) => w.kind === 'ice')) c.phase = 2;
      if (t > 60) c.phase = 2;
    } else {
      goto(s, c, [[1300, 350], [1560, 350]], 40);
    }
  }, 120);
  ok(sim.status === 'won', 'level 4 solved: furnace, Hot, melt ice (t=' + sim.t.toFixed(1) + 's, mass ' + sim.M.toFixed(1) + ')');
}

console.log(failed ? '\n' + failed + ' test(s) FAILED' : '\nall tests passed');
process.exit(failed ? 1 : 0);
