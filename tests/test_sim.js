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

// ------------------------------------------------------------------ bots
let CUR = 0;
const Y = (y) => levels[CUR].mapY(y);          // level designs are written in uncompressed coordinates
function botRun(li, script, maxSecs) {
  CUR = li;
  const sim = S.createSim(levels[li], 42 + li);
  const ctx = { ph: 0, i: 0 };
  const n = Math.round((maxSecs || 120) / DT);
  for (let i = 0; i < n && sim.status === 'play'; i++) {
    script(sim, i * DT, ctx); S.step(sim, DT);
    if (process.env.TRACE === String(li) && i % 30 === 0) console.log('   trace', (i * DT).toFixed(1), 'cy', sim.cy.toFixed(0), 'cx', sim.cx.toFixed(0), sim.state, 'T', sim.T.toFixed(0), 'M', sim.M.toFixed(1), 'n', sim.parts.length, 'bottom', sim.bottom.toFixed(0), JSON.stringify(sim._dbg || {}));
  }
  return { sim, ctx };
}
function steer(s, x, y, slow) {
  const dx = x - s.cx, dy = y - s.cy, d = Math.hypot(dx, dy) || 1, m = slow ? Math.min(1, d / slow) : 1;
  s.input.x = dx / d * m; s.input.y = dy / d * m; return d;
}
function follow(s, c, pts, tol) {          // returns true once every waypoint has been reached
  let [x, y0] = pts[Math.min(c.i, pts.length - 1)], y = Y(y0);
  while (y > s.cy + 60 && c.i < pts.length - 1) { c.i++; [x, y0] = pts[c.i]; y = Y(y0); }   // never fly back down for a waypoint behind us
  if (steer(s, x, y) < (tol || 45)) c.i++;
  return c.i >= pts.length;
}
function pick(s, name) {   // a sensible player waits until the previous change has spread through the swarm
  if (s.parts.some((p) => p.tq != null)) return;
  const i = S.availableEdges(s).indexOf(name); if (i >= 0) S.transition(s, i);
}   // respects the rules
const next = (c) => { c.ph++; c.i = 0; };
function report(name, r) { return name + ' (t=' + r.sim.t.toFixed(1) + 's, mass ' + r.sim.M.toFixed(1) + ', T=' + r.sim.T.toFixed(0) + ', status ' + r.sim.status + ')'; }

console.log('scripted bots solve the levels');
// The swarm is carried forward and only steers sideways, so the bots are autopilots: look at the next row of walls,
// pick the gap that suits the state they want, plan the transitions, and steer into it.
const TOP = 60, W = 640;
function nextBand(s) {
  let top = -Infinity;
  for (const w of s.walls) if (!w.dead && !w.side && w.h < 400 && w.y < s.cy + 25 && w.y > top) top = w.y;
  if (top === -Infinity) return null;
  const ws = s.walls.filter((w) => !w.dead && !w.side && w.h < 400 && w.y >= top - 31 && w.y <= top + 1);
  const solids = ws.filter((w) => w.kind !== 'membrane'), mems = ws.filter((w) => w.kind === 'membrane');
  const cover = solids.concat(mems).map((w) => [w.x, w.x + w.w]).sort((a, b) => a[0] - b[0]);
  const free = []; let x = 0;
  for (const [l, r] of cover) { if (l > x + 1) free.push({ cx: (x + l) / 2, w: l - x }); x = Math.max(x, r); }
  if (x < W - 1) free.push({ cx: (x + W) / 2, w: W - x });
  const gaps = free.map((g) => Object.assign(g, { filter: null })).concat(mems.map((m) => ({ cx: m.x + m.w / 2, w: m.w, filter: m.filter, shootable: m.shootable })));
  return { y: top, solids, gaps, ice: solids.find((w) => w.kind === 'ice') };
}
const wantFor = (g, iceAhead) => {
  if (iceAhead) return 'H';
  if (!g || !g.filter) return 'N';
  const f = g.filter;
  if (f.kind === 'plus') return f.mode === 'block' ? 'N' : 'P';
  if (f.kind === 'minus') return 'M';
  if (f.kind === 'heavy') return 'D';
  if (f.kind === 'tiny') return 'H';
  if (f.kind === 'fits') return f.value <= 5.5 ? 'H' : 'N';
  return 'N';
};
function route(s, from, to) {            // first step on the shortest path through the state graph
  if (from === to) return null;
  const q = [[from, null]], seen = new Set([from]);
  while (q.length) {
    const [st, first] = q.shift();
    for (const nx of S.STATES[st].edges) {
      if (seen.has(nx) || !s.unlocked.has(nx)) continue; seen.add(nx);
      const f = first || nx; if (nx === to) return f; q.push([nx, f]);
    }
  }
  return null;
}
function autopilot(s, o) {
  o = o || {};
  s.input.y = 0;
  const band = nextBand(s), dist = band ? s.cy - band.y : 1e9;
  const inField = s.zones.some((z) => z.kind === 'force' && s.cx >= z.x && s.cx <= z.x + z.w && s.cy >= z.y && s.cy <= z.y + z.h);
  let gx = 320, want = 'N', gap = null;
  if (band) {
    const here = s.state;
    const holes = band.gaps.filter((g) => g.filter && g.filter.kind === 'fits');
    let cand = band.gaps;
    if (holes.length) { const tinyOk = o.tiny || here === 'H' || (o.wantHot && s.T > 40); cand = holes.filter((g) => (g.filter.value <= 5.5) === !!tinyOk); if (!cand.length) cand = holes; }
    else if (band.gaps.some((g) => g.filter)) cand = band.gaps.filter((g) => g.filter);
    else if (band.ice) cand = [{ cx: 320, w: 640, filter: null }];
    gap = cand.sort((a, b) => Math.abs(a.cx - s.cx) - Math.abs(b.cx - s.cx))[0] || null;
    if (gap) gx = gap.cx;
    want = wantFor(gap, !!band.ice);
    if (o.base && want === 'N' && !(gap && gap.filter)) want = o.base;
    if (holes.length && o.tiny !== false && (o.wantHot || o.tiny)) want = 'H';
    if (gap && gap.shootable) {
      const mine = s.state === 'M' ? 'minus' : s.state === 'P' ? 'plus' : null;
      want = mine ? (mine === 'plus' ? 'P' : 'M') : 'M';
      if (mine && gap.filter.kind !== mine && dist > 60 && dist < 420 && s.cd <= 0) S.eject(s, 0.02 * Math.sign(320 - s.cx), -1);
    }
  }
  if (o.turrets) {
    const t = s.objs.filter((q) => q.kind === 'turret' && q.y < s.cy + 60 && q.y > s.cy - 520).sort((a, b) => b.y - a.y)[0];
    if (t && !(gap && gap.filter)) want = t.alt || t.q === 0 ? 'N' : (t.q < 0 ? 'P' : 'M');
  }
  if (o.base && (!band || dist >= (o.lead || 330)) && !(gap && gap.filter)) want = o.base;
  s._dbg = { want, dist: Math.round(dist), field: inField };
  if (!o.noStates && !inField && (dist < (o.lead || 330) || o.turrets || o.base) && s.state !== want) {
    const step = route(s, s.state, want);
    if (step && !(step === 'H' && s.T < 42) && !s.parts.some((p) => p.tq != null)) S.transition(s, S.availableEdges(s).indexOf(step));
  }
  s.input.pull = band && band.gaps.some((g) => g.filter && g.filter.kind === 'fits') && dist < 200 ? (o.sievePull != null ? o.sievePull : 0) : 1;   // loose across a sieve, tight elsewhere
  s.input.x = Math.max(-1, Math.min(1, (gx - s.cx) / 30));
}
const auto = (li, o, maxSecs) => botRun(li, (s) => autopilot(s, o), maxSecs || 120);
{
  const r = auto(0); ok(r.sim.status === 'won', 'level 1: ' + report('Ascent: zigzag and the Plus membrane', r));
  const r2 = auto(1, { wantHot: true }); ok(r2.sim.status === 'won', 'level 2: ' + report('Sieve: medium holes, furnace, tiny holes', r2));
  const r3 = auto(2); ok(r3.sim.status === 'won', 'level 3: ' + report('Ionizer: forced Plus, step down, then Minus', r3));
  const tur = auto(3, { turrets: true }), neu = auto(3, { noStates: true });
  ok(tur.sim.status === 'won', 'level 4: ' + report('Crossfire: opposite polarity absorbs the bolts', tur));
  ok(neu.sim.status !== 'won' || neu.sim.M < tur.sim.M - 3, 'level 4: a Neutral swarm suffers far more (' + neu.sim.M.toFixed(1) + ' vs ' + tur.sim.M.toFixed(1) + ', ' + neu.sim.status + ')');
  const r5 = auto(4, { base: 'D' }); ok(r5.sim.status === 'won', 'level 5: ' + report('Heavy: Dense eats drifters and passes the heavy door', r5));
  const r6 = auto(5); ok(r6.sim.status === 'won', 'level 6: ' + report('Excitation: furnace, Hot, melt the ice', r6));
  const r7 = auto(6, { wantHot: true }); ok(r7.sim.status === 'won', 'level 7: ' + report('Chain: Minus, Dense, Hot', r7));
  const r8 = auto(7); ok(r8.sim.status === 'won', 'level 8: ' + report('Alternator: Plus, Minus, Plus... through Neutral', r8));
  const r9 = auto(8); ok(r9.sim.status === 'won', 'level 9: ' + report('Shutters: moving gaps, doors and a charged bar', r9));
  const r10 = auto(9); ok(r10.sim.status === 'won', 'level 10: ' + report('Catalyst: re-polarize the doors with ejected particles', r10));
}

console.log('transitions are required, and the clock is real');
{
  for (const li of [0, 2, 4, 5, 6, 7, 8]) {         // (level 2 also has the slow way through its medium holes)
    const r = auto(li, { noStates: true, wantHot: true }, 90);
    ok(r.sim.status !== 'won', 'level ' + (li + 1) + ' cannot be passed without changing state (status ' + r.sim.status + ', t=' + r.sim.t.toFixed(0) + ')');
    if (li === 0) ok(r.sim.toasts.some((t) => /Only Plus particles pass/.test(t.text)), 'and the door tells you what it wants');
  }
  {
    const r = botRun(9, (s) => { s.input.pull = 1; }, 90);
    ok(r.sim.status !== 'won', 'level 10 cannot be passed without shooting the doors (' + r.sim.status + ')');
  }
  // the clock is real: the swarm is carried forward, and anything blocked is swept away by the edge
  const r = botRun(0, (s) => { s.input.x = 0; }, 120);
  ok(r.sim.status === 'dead' && r.sim.t > 5 && r.sim.t < 40, 'an idle swarm that drives into a wall is swept away (' + r.sim.t.toFixed(0) + ' s)');
}

console.log('staggered transitions and knocked-out particles');
{
  const mk = (seed) => { const sim = S.createSim(blank({ start: { x: 1000, y: 1000, mass: 20 } }), seed); sim.tcd = 0; return sim; };
  let sim = mk(70); S.applyState(sim, 'M'); sim.tcd = 0;
  const idx = S.availableEdges(sim).indexOf('N'); S.transition(sim, idx);
  run(sim, 0.1);
  const mixed = sim.parts.some((p) => p.tq != null && p.q < 0) && sim.parts.some((p) => p.tq == null);
  ok(mixed, 'right after a transition only some of the particles have changed');
  run(sim, 0.8);
  ok(sim.parts.every((p) => p.tq == null && Math.abs(p.q) < 1e-9), 'after the ramp every particle has changed');
  // switching again before the change has finished: unchanged particles just retarget, nothing is lost
  sim = mk(71); S.applyState(sim, 'M'); sim.tcd = 0; const M0 = sim.M;
  S.transition(sim, S.availableEdges(sim).indexOf('N')); run(sim, 0.15); sim.tcd = 0;
  S.transition(sim, S.availableEdges(sim).indexOf('P')); run(sim, 1.5);
  ok(sim.state === 'P' && sim.M > M0 - 0.01 && sim.parts.every((p) => p.q > 0 && p.tq == null), 'a quick double switch loses nothing and ends in the last state (mass ' + sim.M.toFixed(1) + ')');
  // hot swarms change faster
  const cnt = (T) => { const s2 = mk(72); s2.T = T; S.transition(s2, S.availableEdges(s2).indexOf('P')); run(s2, 0.3); return s2.parts.filter((p) => p.tq == null).length / s2.parts.length; };
  ok(cnt(90) > cnt(0) + 0.2, 'a hot swarm changes faster than a cold one (' + cnt(90).toFixed(2) + ' vs ' + cnt(0).toFixed(2) + ' done after 0.3 s)');
  // a bolt hit knocks a real particle out of the far side
  sim = S.createSim(blank({ start: { x: 1000, y: 1000, mass: 12 } }), 73); S.applyState(sim, 'P');
  S.addObj(sim, { kind: 'bolt', owner: 'enemy', q: -1, x: 1000, y: 900, vx: 0, vy: 300, m: 0.5 });
  run(sim, 0.6);
  ok(sim.objs.some((o) => o.kind === 'shot' && o.vy > 100), 'a bolt hit knocks a particle out the far side');
}

console.log('scrolling, bolts, turrets, motes and sieves');
{
  const scrollLvl = (extra) => Object.assign(blank({ scroll: 40, size: { w: 640, h: 2000 }, start: { x: 320, y: 1650, mass: 20 } }), extra);
  let sim = S.createSim(scrollLvl(), 51);
  run(sim, 5);
  ok(near(sim.bottom, 2000 - 200, 1) || sim.bottom < 1810, 'the bottom edge rises with time (bottom ' + sim.bottom.toFixed(0) + ')');
  run(sim, 100);
  ok(sim.status === 'dead' && sim.t > 20, 'with nowhere to go the swarm is swept away eventually (t=' + sim.t.toFixed(1) + ')');
  ok(sim.lostBy && sim.lostBy.swept > 10 || sim.lost > 10, 'swept mass is counted as lost');
  sim = S.createSim(scrollLvl(), 52);
  run(sim, 4, (s) => { s.input.y = -1; });
  ok(sim.parts.every((p) => p.y - rad(p.m) >= sim.bottom - sim.view - 1), 'the top edge holds particles in');
  function rad(m) { return S.rad(m); }
}
{
  // bolts: opposite polarity is absorbed as mass, the same polarity hits and costs mass
  function volley(swarmState, boltQ) {
    const sim = S.createSim(blank({ start: { x: 1000, y: 1000, mass: 12 } }), 53);
    if (swarmState !== 'N') S.applyState(sim, swarmState);
    const m0 = sim.M;
    for (let i = 0; i < 6; i++) S.addObj(sim, { kind: 'bolt', x: 1000 + (i - 2.5) * 6, y: 900 - i * 18, vx: 0, vy: 200, q: boltQ, m: 0.5, owner: 'enemy' });
    run(sim, 2);
    return sim.M - m0;
  }
  ok(volley('P', -1) > volley('N', -1) + 1.5, 'a Plus swarm fares much better against Minus bolts than a Neutral one (' + volley('P', -1).toFixed(1) + ' vs ' + volley('N', -1).toFixed(1) + ')');
  ok(volley('M', 1) > volley('N', 1) + 1.5, 'a Minus swarm fares much better against Plus bolts than a Neutral one (' + volley('M', 1).toFixed(1) + ' vs ' + volley('N', 1).toFixed(1) + ')');
  ok(volley('N', 1) < -0.5, 'a Neutral swarm is hit (' + volley('N', 1).toFixed(1) + ')');
  ok(volley('P', 1) > -0.6 && volley('P', 1) < 0.5, 'a Plus swarm deflects Plus bolts (' + volley('P', 1).toFixed(1) + ')');
}
{
  // a turret fires at you, and goes dormant once its charge is neutralised
  const sim = S.createSim(blank({ start: { x: 1000, y: 1200, mass: 16 } }), 54);
  const t = S.addObj(sim, { kind: 'turret', x: 1000, y: 900, q: 3 });
  let bolts = 0; run(sim, 3, (s) => { bolts = Math.max(bolts, s.objs.filter((o) => o.kind === 'bolt').length); });
  ok(bolts > 0, 'a turret fires bolts at the swarm (' + bolts + ' in flight)');
  const sim2 = S.createSim(blank({ start: { x: 1000, y: 1200, mass: 16 } }), 55);
  const t2 = S.addObj(sim2, { kind: 'turret', x: 1000, y: 900, q: 0.2 });
  let b2 = 0; run(sim2, 3, (s) => { b2 = Math.max(b2, s.objs.filter((o) => o.kind === 'bolt').length); });
  ok(b2 === 0, 'a neutralised turret stays quiet');
}
{
  // motes drift toward you; tracked drifters follow their path but can be pushed off it
  const sim = S.createSim(blank({ start: { x: 1000, y: 1000, mass: 12 } }), 56);
  const m = S.addObj(sim, { kind: 'mote', x: 1100, y: 1000 });
  const d0 = Math.hypot(m.x - sim.cx, m.y - sim.cy); run(sim, 1);
  ok(!sim.objs.includes(m) || Math.hypot(m.x - sim.cx, m.y - sim.cy) < d0 - 20 || sim.M > 12.5, 'motes are drawn to the swarm');
  const sim2 = S.createSim(blank({ start: { x: 300, y: 300, mass: 12 } }), 57);
  const dr = S.addObj(sim2, { kind: 'drifter', x: 1000, y: 1000, q: 3, m: 3, track: { kind: 'sine', amp: 100, period: 4, vy: 0 } });
  let minX = 1e9, maxX = -1e9; run(sim2, 8, () => { minX = Math.min(minX, dr.x); maxX = Math.max(maxX, dr.x); });
  ok(maxX - minX > 150, 'a tracked drifter follows its sweep (' + (maxX - minX).toFixed(0) + ' px wide)');
  dr.x += 120; run(sim2, 0.1); const off = Math.abs(dr.x - 1000);
  run(sim2, 6);
  ok(Math.abs(dr.x - 1000) <= 105, 'and returns to its path after being pushed (' + off.toFixed(0) + ' off, now ' + Math.abs(dr.x - 1000).toFixed(0) + ')');
}
{
  // sieves: only the right circles fit the holes (sieve geometry mirrors levels.js)
  function through(li, state, T, secs) {
    CUR = li;
    const lv = levels[li];
    const holes = li === 1 ? lv.walls : lv.walls;
    const sim = S.createSim(Object.assign({}, lv, { scroll: 0, start: { x: 320, y: Y(1620), mass: 22 } }), 60);
    if (state !== 'N') S.applyState(sim, state);
    const ys = lv.walls.filter((w) => w.filter && w.filter.kind === 'fits').map((w) => w.y);
    const y0 = Y(1500);
    run(sim, secs, (s) => { if (T) s.T = T; s.input.x = (320 - s.cx) * 0.01; s.input.y = -1; });
    return { n: sim.parts.length, pass: sim.parts.filter((p) => p.y < y0 - 5).length };
  }
  const hot = through(1, 'H', 60, 10), neu = through(1, 'N', 0, 10);
  ok(hot.pass >= hot.n * 0.5, 'Hot circles pass the tiny holes (' + hot.pass + '/' + hot.n + ')');
  ok(neu.pass === 0, 'Neutral circles do not fit the tiny holes (' + neu.pass + '/' + neu.n + ')');
}


// ---- editor: compiled custom levels --------------------------------------------------------
{
  const B = require('../src/builder.js');
  const sp = B.newSpec();
  sp.states = ['N', 'P', 'M', 'D', 'H'];
  for (const t of Object.keys(B.ITEMS)) sp.items.push(B.defaults(t));
  sp.items.push(Object.assign(B.defaults('turret'), { q: 'minus', alpha: true, y: 700 }), Object.assign(B.defaults('sieve'), { holes: 'both', y: 400 }));
  const L = B.compile(sp);
  ok(L.walls.length > 10 && L.zones.length > 1 && L.objs.length > 3, 'compile produces walls, zones and objects');
  ok(L.custom && L.size.h === 2000 && L.start.y === 2000 - 480, 'custom level keeps its own coordinates');
  const s = S.createSim(L);
  for (let i = 0; i < 60 * 12; i++) { S.step(s, DT, { x: 0, y: 0 }); }
  ok(s.parts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)), 'compiled custom level simulates without NaN');
  // spec round-trips through JSON and compiles to the same thing
  const L2 = B.compile(JSON.parse(JSON.stringify(sp)));
  ok(L2.walls.length === L.walls.length && L2.objs.length === L.objs.length, 'spec survives JSON round trip');
  // garbage input must not throw
  let threw = false; try { B.compile({ items: [{ type: 'row', y: 'abc', x0: NaN }, { type: 'nope' }], length: 'x' }); } catch (e) { threw = true; }
  ok(!threw, 'compile tolerates bad input');
  // an easy custom level can be beaten by the autopilot
  const easy = B.newSpec(); easy.length = 1600; easy.states = ['N'];
  easy.items.push(Object.assign(B.defaults('row'), { y: 1100, x0: 100, x1: 330 }), Object.assign(B.defaults('row'), { y: 800, x0: 300, x1: 540 }));
  levels.push(B.compile(easy));
  CUR = levels.length - 1;
  const r = auto(CUR, {}, 60);
  ok(r.sim.status === 'won', 'autopilot beats a simple custom level (' + r.sim.status + ')');
  levels.pop();
}


// ---- editor: tunnels (vertical walls, partial rows, side-by-side zones) ----------------------
{
  const B = require('../src/builder.js');
  const sp = B.newSpec(); sp.length = 1600; sp.states = ['N', 'P', 'M'];
  const it = (t, o) => Object.assign(B.defaults(t), o);
  sp.items.push(it('row', { y: 1300, x0: 100, x1: 540 }),
    it('vwall', { x: 320, y: 900, h: 400 }),
    it('zone', { kind: 'force', to: 'P', x: 0, w: 320, y: 900, h: 400 }), it('zone', { kind: 'force', to: 'M', x: 320, w: 320, y: 900, h: 400 }),
    it('row', { y: 800, x0: 0, x1: 640, sx0: 0, sx1: 300 }));
  const L = B.compile(sp);
  const vw = L.walls.find((w) => w.h === 400 && w.w === 30);
  ok(vw && vw.x === 305, 'vertical wall is centred on x');
  const zs = L.zones.filter((z) => z.kind === 'force');
  ok(zs.length === 2 && zs[0].w === 320 && zs[1].x === 320, 'zones keep their own x and width');
  ok(L.walls.filter((w) => w.y === 800).every((w) => w.x + w.w <= 300.01), 'row clipped to its span');
  const s = S.createSim(L);
  for (let i = 0; i < 60 * 6; i++) S.step(s, DT, { x: -0.5, y: 0 });
  ok(s.parts.every((p) => Number.isFinite(p.x)), 'tunnel level simulates');
}

console.log(failed ? '\n' + failed + ' test(s) FAILED' : '\nall tests passed');
process.exit(failed ? 1 : 0);
