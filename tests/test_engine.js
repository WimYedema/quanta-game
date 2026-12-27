/* The rules of play (src/engine) and the levels (levels/): what the game promises, and that every level can be won and lost.
 * Run: node tests/test_engine.js */
'use strict';
const fs = require('fs'), path = require('path'), G = require('../src/grammar/geometry.js'); require('../src/grammar/rules.js'); require('../src/grammar/route.js'); require('../src/grammar/edit.js'); require('../src/grammar/sample.js');
const L = require('../src/levels.js'), S = require('../src/engine/sim.js'); require('../src/engine/world.js'); const Q = globalThis.Quanta, Solver = require('../src/engine/solver.js');
let failed = 0; const ok = (cond, msg) => { if (cond) console.log('  ok   ' + msg); else { failed++; console.log('  FAIL ' + msg); } };
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

console.log('the levels');
const src = read('levels/world.json').replace(/\r\n/g, '\n').trimEnd() + '\n', world = L.world(src), ids = world.levels.map((l) => l.id), view = (id) => L.view(world, id);
ok(L.worldText(world) === src, 'the world: written the way the editor writes it');
{ const all = world.floors.flatMap((f) => ['walls', 'flows', 'currents', 'items'].flatMap((k) => f[k])), stops = new Map(all.filter((e) => e.type === 'checkpoint').map((s) => [s.id, s])), ends = world.levels.flatMap((l) => [l.from, l.to].concat(l.back || [])).filter((e) => e && e.stop);
  ok(new Set(all.map((e) => e.id)).size === all.length, 'every element has a name of its own'); ok(all.every((e) => !e.in && !e.quiet && e.type !== 'start' && e.type !== 'end'), 'and belongs to no level');
  ok(ends.every((e) => stops.has(e.stop) && [].concat(e.way).every((a) => stops.get(e.stop).entries.includes(a))), 'every level goes from stop to stop by exits that are there'); }
for (const id of ids) {
  const lv = view(id), w = Q.world(lv), route = G.route.check(lv), found = G.rules.check(lv), plan = w.play.plan || [];
  ok(L.worldText(L.put(world, id, view(id))) === src, id + ': seen and put back, nothing changes');
  ok(!found.length, id + ': follows the visual grammar' + (found.length ? ` (${found[0].msg})` : ''));
  ok(!w.unplayed.length, id + ': has nothing the game cannot play' + (w.unplayed.length ? ` (${w.unplayed.join(', ')})` : ''));
  ok(route && route.ok, id + ': ' + (route ? route.msg : 'it has no End'));
  ok(Solver.wins(w, plan) === 4, id + ': its plan wins every time');
  if (id !== ids[0]) ok([1, 2].every((bars) => [1, 2, 3, 4].every((k) => S.replay(w, plan, k, 60, bars * S.C.BAR * S.beat()).status === 'won')), id + ': also when the clock has run a bar or two longer');
  ok([1, 2, 3, 4, 5, 6].every((k) => S.replay(w, [], k, 60).status === 'lost'), id + ': doing nothing loses, every time');
  if (id === ids[0]) for (const d of [-1, 1, 2]) ok(Solver.wins(w, plan.map(([t, q]) => [t + d, q])) === 4, `${id}: the first level forgives a change ${Math.abs(d)} s ${d < 0 ? 'earlier' : 'later'}`);
}

console.log('from one level to the next');
{
  const load = (id) => Q.world(view(id)), W = ids.map(load);
  W.slice(1).forEach((w, i) => {
    const g = W[i].goal; ok(w.from && g.chamber && w.play.needMass <= W[i].play.needMass, `${ids[i + 1]}: starts in the chamber ${ids[i]} ends in, and can be won by whoever gets there`);
    const s = S.replay(W[i], W[i].play.plan, 1), P = s.parts.filter((p) => p.home).slice(0, W[i].play.needMass).map((p) => ({ x: p.x - g.x + w.from.x, y: p.y - g.y + w.from.y, m: p.m }));
    const n = S.create(w, 1, P); ok(n.parts.length === P.length && n.parts.every((p, k) => p.x === P[k].x && p.y === P[k].y && !p.home), 'those who arrived carry on, from where they lay');
    let won = 0; for (const seed of [1, 2, 3, 4]) { const t = S.create(w, seed, P); let k = 0; while (t.status === 'play' && t.t < 60) { while (k < w.play.plan.length && t.t >= w.play.plan[k][0]) S.turn(t, w.play.plan[k++][1] === 'P' ? 1 : -1); S.step(t, 1 / 60); } won += t.status === 'won'; }
    ok(won === 4, `${ids[i + 1]}: its plan also wins with the fewest who can arrive (${P.length}; ${won} of 4)`);
  });
}

console.log('one world');
{
  const [a, b, c] = ids, same = (x, y) => JSON.stringify(x) === JSON.stringify(y), clone = (x) => JSON.parse(JSON.stringify(x)), el = (l, id) => l.floors.flatMap((f) => [...f.walls, ...f.flows, ...(f.currents || []), ...f.items]).find((e) => e.id === id), bare = (l) => l.floors[0].items.filter((i) => i.type !== 'start' && i.type !== 'end').map((i) => i.id);
  ok(ids.every((id) => same(view(id).floors[0].flows, world.floors[0].flows) && same(bare(view(id)), world.floors[0].items.map((i) => i.id))), 'every level has all of the world in it');
  ok(world.levels.slice(1).every((l, i) => l.from && l.from.stop === world.levels[i].to.stop), 'each level begins at the stop where the one before ends');
  // the gates: what a stop shows of its exits
  const [s1, s2] = [world.levels[0].to.stop, world.levels[1].to.stop], gates = (id, stop) => { const s = el(view(id), stop); return [s.shut || [], s.back || []]; };
  ok(same(gates(a, s1), [[270], []]) && same(gates(b, s1), [[90], []]) && same(gates(b, s2), [[270, 180], []]) && same(gates(c, s2), [[135], [180]]), 'an exit that a level does not go through is there, and shut');
  const hit = (w, way) => w.solids.some((x) => x.id === s1 && G.inside([16, -120 + 7 * Math.sin(way * Math.PI / 180)], x.P)); ok(hit(Q.world(view(a)), 270) && !hit(Q.world(view(a)), 90) && !hit(Q.world(view(b)), 270) && hit(Q.world(view(b)), 90), 'a shut gate is a wall');
  { const J = Q.world(view(c)), s = S.create(J, 1), seen = []; for (let i = 0; i < 4 * 120; i++) { S.step(s, 1 / 120); if (seen[seen.length - 1] !== s.shut) seen.push(s.shut); } ok(J.gates.length === 1 && same(seen, [true, false]), 'the way back into a chamber opens once the swarm has left it'); }
  // changing it
  let lv = view(b); el(lv, 'crossing').colour = 'M'; el(lv, 'come').x += 2; let w = L.put(world, b, lv); ok(el(view(a), 'crossing').colour === 'P' && el(L.view(w, a), 'crossing').colour === 'M' && el(L.view(w, c), 'come').x === el(view(c), 'come').x + 2, 'what you change in one level is changed in the world');
  lv = view(b); lv.box[1] -= 10; w = L.put(world, b, lv); ok(same(w.floors, world.floors) && same(L.view(w, a).sheets[1], lv.box), 'a frame that grows leaves everything where it is');
  lv = view(a); for (const i of lv.floors[0].items) if (i.id === s1 || i.type === 'end') i.x += 1; w = L.put(world, a, lv); ok(el(L.view(w, b), 'start').x === el(view(b), 'start').x + 1 && w.levels[0].to.stop === s1, 'a stop that moves, moves for the level that starts there');
  lv = view(a); el(lv, s1).entries = [90, 0]; w = L.put(world, a, lv); ok(w.levels[1].from.way === 0 && w.levels[0].to.way === 90, 'an exit that is turned stays the exit of the level that leaves by it');
  lv = view(b); lv.floors[0].items = lv.floors[0].items.filter((i) => i.id !== s2 && i.type !== 'end'); w = L.put(world, b, lv); ok(!w.levels[1].to && same(Object.keys(w.levels[2].from), ['x', 'y']) && !w.levels[2].back && !!L.view(w, c), 'a stop that is deleted leaves a start in its place');
  ok(L.near(world, a) === L.near(L.put(world, c, (() => { const l = view(c); el(l, 'exit-word').x += 1; return l; })()), a) && L.near(world, b) !== L.near(L.put(world, a, (() => { const l = view(a); el(l, 'crossing').speed = 9; return l; })()), b), 'only what lies near a level can change how it plays');
  // a new level, and one from elsewhere
  const g = L.grow(world, 'Next one'), n = L.view(g.world, g.id), last = world.levels[ids.length - 1].to.stop; ok(g.id === 'next-one' && el(n, 'start').x === el(n, last).x && same(g.world.levels[ids.length].from, { stop: last, way: 270 }) && ids.every((id) => L.near(g.world, id) !== '' && same(L.view(g.world, id).play, view(id).play)), 'a new level begins at the last stop, by a new exit'); ok(same(L.drop(g.world, g.id), world), 'taken out again, the world is as it was');
  n.floors[0].items.push({ id: 'far', type: 'checkpoint', x: el(n, last).x, y: n.box[1] + 12, d: 12, entries: [90] }, { id: 'e', type: 'end', x: el(n, last).x, y: n.box[1] + 12 }); w = L.put(g.world, g.id, n); ok(same(w.levels[ids.length].to, { stop: 'far', way: 90 }) && L.view(w, g.id).floors[0].items.filter((i) => i.type === 'end').length === 1, 'a chamber with the End in it becomes its stop');
  const own = { format: 'quanta-grammar/1', name: 'New', box: [0, 0, 32, 60], play: { shots: [{ y: 30, zoom: 1 }] }, floors: [{ id: 'F1', walls: [{ id: 'right', pts: [[19, 50], [19, 10]], weight: 'std', side: 1, corners: [] }], flows: [], items: [{ id: 's', type: 'start', x: 16, y: 50 }, { id: 'k', type: 'checkpoint', x: 16, y: 50, d: 12, entries: [270], entry: 6 }] }] };
  w = L.add(world, 'new', own); const at = el(world, last); ok(same(w.levels[ids.length].from, { stop: last, way: 270 }) && same(el(w, 'new-right').pts, [[at.x + 3, at.y], [at.x + 3, at.y - 40]]) && w.levels[ids.length].play.shots[0].y === at.y - 20 && same(el(w, last).entries, [90, 270]) && same(el(w, 'right'), el(world, 'right')), 'a level drawn on its own goes on from the last stop');
  // two people, or two days
  const mine = view(a), theirs = view(b); mine.name = 'Mine'; mine.floors[0].walls[0].weight = 'razor'; el(theirs, 'come').x += 2; const M = L.put(world, a, mine), T = L.put(world, b, theirs), m = L.merge(world, M, T);
  ok(!m.both.length && m.world.levels[0].name === 'Mine' && m.world.floors[0].walls[0].weight === 'razor' && el(m.world, 'come').x === el(world, 'come').x + 2, 'changes made here and in the game since come together'); ok(same(L.merge(world, world, T).world, T) && same(L.merge(world, M, world).world, M), 'and a change on one side only comes out as it is');
  const T2 = clone(M); T2.levels[0].name = 'Theirs'; const m2 = L.merge(world, M, T2); ok(m2.both.includes(a) && m2.world.levels[0].name === 'Mine', 'where both changed the same thing, mine stays, and it says so');
  // as it was written until 0.27
  const old = L.world({ format: 'quanta-world/1', levels: [{ id: 'x', name: 'X', box: [0, 0, 32, 60], to: { stop: 'k', way: 90 }, play: {} }, { id: 'y', name: 'Y', box: [0, -60, 32, 10], from: { stop: 'k', way: 270 }, play: {} }], floors: [{ id: 'F1', walls: [], flows: [{ id: 'f', pts: [[0, 0], [9, 0]], in: 'x', quiet: 'y' }], items: [{ id: 'start', type: 'start', x: 16, y: 50, in: 'x' }, { id: 'k', type: 'checkpoint', x: 16, y: 6 }] }] });
  ok(old.format === world.format && same(old.levels[0].from, { x: 16, y: 50 }) && same(el(old, 'k').entries, [90, 270]) && same(Object.keys(el(old, 'f')), ['id', 'pts']) && old.floors[0].items.length === 1, 'a world of an earlier version is read as one of these');
}

console.log('a route, cut into levels');
{
  const E = G.edit, same = (a, b) => JSON.stringify(a) === JSON.stringify(b), T = (id, pts, side) => ({ id, pts, weight: 'std', side, corners: [{ R: 4, face: 'R', back: 'S' }] }), copy = (x) => JSON.parse(JSON.stringify(x));
  let w = { format: 'quanta-world/2', levels: [], floors: [{ id: 'F1', walls: [T('a', [[13, 200], [13, 3], [60, 3]], -1), T('b', [[19, 200], [19, 9], [60, 9]], 1)], flows: [], items: [], currents: [{ id: 'c', pts: [[16, 198], [16, 6], [58, 6]], widths: [6], corners: [{ R: 4 }] }] }] };
  for (const [i, p] of [[16, 150], [16, 80], [16, 6], [58, 6]].entries()) { const r = E.cutTunnel(w.floors[0], { id: 'checkpoint-' + i, d: 12 }, p); w = L.cut(w, r.cp.id, r.before && r.before.id, r.after && r.after.id).world; }
  let S4 = L.stretches(w); ok(S4.length === 4 && S4.every((s, i) => !s.level && s.to.stop === `stop-${i + 1}` && (i ? s.from.stop === `stop-${i}` : s.from.x === 16)), 'four chambers on a tunnel give four stretches, in the order of the route');
  for (const k of [1, 0, 3, 2]) w = L.make(w, L.stretches(w)[k].current, 'Part ' + (k + 1)).world;
  ok(same(w.levels.map((l) => l.name), ['Part 1', 'Part 2', 'Part 3', 'Part 4']) && L.stretches(w).every((s, i) => s.level === w.levels[i].id), 'each becomes a level, in that order too, whichever is made first');
  ok(same(L.make(w, L.stretches(w)[0].current).world, w), 'a stretch that has a level gets no second one');
  ok(w.levels.every((l) => { const v = L.view(w, l.id), route = G.route.check(v); return route && route.ok && [1, 2, 3].every((k) => S.replay(Q.world(v), [], k, 60).status === 'won'); }), 'and the current brings the swarm from chamber to chamber, in time');
  const all = L.view(world, null); ok(!all.floors[0].items.some((i) => i.shut || i.type === 'start') && same(L.put(world, null, all), world), 'the world is seen and put back without a level, and nothing changes');
  const v = copy(world), r = E.cutTunnel(v.floors[0], { id: 'checkpoint-x', d: 12 }, [16, -60]), c = L.cut(v, 'checkpoint-x', r.before.id, r.after.id), [a, b] = c.world.levels;
  ok(c.made.length === 1 && c.world.levels.length === ids.length + 1 && a.id === ids[0] && a.to.stop === b.from.stop && a.to.way !== b.from.way && same(b.to, world.levels[0].to), 'a checkpoint in a level: it ends there, and the rest is a level that goes on from it');
  ok(L.stretches(c.world).every((s) => s.level) && [a, b].every((l) => S.replay(Q.world(L.view(c.world, l.id)), l === a ? a.play.plan : [], 1, 60).status === 'won'), 'and both can be won');
}

console.log('where the levels meet');
{
  const [f] = world.floors, side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])), cross = (s, t) => side(s.a, s.b, t.a) !== side(s.a, s.b, t.b) && side(t.a, t.b, s.a) !== side(t.a, t.b, s.b);
  const parts = f.flows.flatMap((e) => e.pts.slice(1).map((b, i) => ({ e, a: e.pts[i], b, open: (e.conduit || [])[i] === 'none' }))), hits = parts.flatMap((s, i) => parts.slice(i + 1).filter((t) => s.e !== t.e && cross(s, t)).map((t) => `${s.e.id} and ${t.e.id}`)); ok(!hits.length, 'no flow runs through another' + (hits.length ? `: ${hits[0]}` : ''));
  const walls = f.walls.flatMap((e) => e.pts.slice(1).map((b, i) => ({ e, a: e.pts[i], b }))), shut = walls.flatMap((s) => parts.filter((t) => !t.open && cross(s, t)).map((t) => `${t.e.id} and ${s.e.id}`)); ok(!shut.length, 'and through a tunnel only where it is open' + (shut.length ? `: not ${shut[0]}` : ''));
  const black = f.items.filter((i) => i.type === 'mass'), lies = f.currents.flatMap((c) => { const l = G.currentLine(c), n = Math.ceil(G.plLen(l)); return Array.from({ length: n + 1 }, (_, k) => G.plAt(l, k * G.plLen(l) / n)).filter((p) => black.some((m) => G.inside(p, m.pts))).map(() => c.id); }); ok(!lies.length, 'no black ground lies in a tunnel' + (lies.length ? `: ${lies[0]}` : ''));
}

console.log('open conduits');
{
  const f = (c) => Q.world({ box: [0, 0, 32, 40], floors: [{ id: 'F1', walls: [], items: [], flows: [{ id: 'f', colour: 'P', side: 1, pts: [[5, 40], [5, 0]], widths: [2], corners: [], conduit: [c] }] }] }).charges.length;
  ok(f('none') === 1 && f('inner-open') === 1 && f('outer-open') === 1 && !f('inner') && !f('both'), 'a flow acts where it is open on both sides or on one');
}

console.log('the rules of play');
{
  // a tunnel from bottom to top, its faces at x = 13 and 19; the flows are given
  const make = (o = {}) => ({ format: 'quanta-grammar/1', name: 't', box: [0, 0, 32, 100], play: Object.assign({ startState: 'M', needMass: 1, startMass: 12 }, o.play), floors: [{ id: 'F1',
    walls: o.open ? [] : [{ id: 'l', pts: [[13, 100], [13, 0]], weight: 'std', side: -1, corners: [] }, { id: 'r', pts: [[19, 100], [19, 0]], weight: 'std', side: 1, corners: [] }], items: [{ id: 's', type: 'start', x: 16, y: o.y || 90 }], flows: o.flows || [] }] });
  const flow = (pts, side, o = {}) => Object.assign({ id: 'f' + pts, colour: 'P', side, pts, widths: [2], corners: [], conduit: ['none'], speed: 9 }, o), pulse = { on: 10, off: 10 };
  const behind = [flow([[9 + 2 / 3, 100], [9 + 2 / 3, 0]], 1, { pulse }), flow([[22 + 1 / 3, 100], [22 + 1 / 3, 0]], -1, { pulse })], cross = flow([[8, 50], [24, 50]], 1, { widths: [1] });
  const run = (lv, secs, plan = []) => { const s = S.create(Q.world(lv), 1); let i = 0; for (let k = 0; k < secs * 120; k++) { while (i < plan.length && s.t >= plan[i][0]) S.turn(s, plan[i++][1]); S.step(s, 1 / 120); } return s; };
  // one law: the same scene turned a quarter, mirrored, or with the charges swapped gives the same run
  {
    const one = (turned, swap) => { const p = [[10, 40], [22, 40]], P = turned ? p.map(([x, y]) => [-y + 60, x]) : p, at = turned ? [-46 + 60, 16] : [16, 46], lv = make({ open: true, flows: [flow(P, 1, { widths: [1], colour: swap ? 'M' : 'P' })], play: { startState: swap ? 'P' : 'M', startMass: 1 } }); lv.floors[0].items[0].x = at[0]; lv.floors[0].items[0].y = at[1];
      const s = S.create(Q.world(lv), 1); Object.assign(s.parts[0], { x: at[0], y: at[1] }); s.cx = at[0]; s.cy = at[1]; S.step(s, 0.5); const q = s.parts[0]; return Math.hypot(q.vx, q.vy); };
    const a = one(0, 0); ok(a > 1 && Math.abs(one(1, 0) - a) < 1e-6 && Math.abs(one(0, 1) - a) < 1e-6, 'charge acts the same whichever way a flow runs, and for both charges');
    const src = read('src/engine/sim.js').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '') + read('src/engine/world.js').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ''); ok(!/lane|crossing|lining|membrane|tunnel/i.test(src), 'the engine knows no situations, only charge, swarm and walls');
  }
  const m = run(make({ flows: behind }), 6); ok(m.parts.length === 12 && m.cy < 60 && Math.abs(-m.vy - 9) < 4, `pulses behind the walls carry the opposite charge along, and cannot take it (${(90 - m.cy).toFixed(0)} g in 6 s)`);
  const still = run(make({ y: 50, flows: behind.map((f) => Object.assign({}, f, { pulse: undefined })) }), 6); ok(Math.abs(still.cy - 50) < 4, 'charge without pulses carries nobody');
  { // a wave (12g on, 42g off, 16 g/s) in a long tunnel: blue settles ahead of it and stays there. Counted from the pulse behind it to the next, 0..54
    const end = 1400, lv = make({ y: end - 20, play: { startState: 'P' }, flows: [[9 + 2 / 3, 1], [22 + 1 / 3, -1]].map(([x, side]) => flow([[x, end], [x, 0]], side, { pulse: { on: 12, off: 42 }, speed: 16 })) }); lv.box = [0, 0, 32, end]; for (const w of lv.floors[0].walls) w.pts[0][1] = end;
    const s = S.create(Q.world(lv), 1); for (const p of s.parts) p.vy = -16; const at = () => ((((end - s.cy) - 16 * s.t - 6) % 54) + 54) % 54, seen = []; for (let i = 0; i < 70; i++) { S.step(s, 1); if (i > 61) seen.push(at()); }
    ok(Math.min(...seen) > 8 && Math.max(...seen) - Math.min(...seen) < 8 && Math.abs(-s.vy - 16) < 3, `a swarm of the wave's own charge surfs ahead of it, and stays there (${seen.map((x) => x.toFixed(0)).join(', ')} g ahead)`);
  }
  const flying = (q, y, v, w = 1) => { const s = S.create(Q.world(make({ flows: [Object.assign({}, cross, { widths: [w] })], y, play: { startState: q } })), 1); for (const p of s.parts) p.vy = v; return s; }, go = (s, secs) => { S.step(s, secs); return s; };
  ok(go(flying('P', 60, -8, 2), 1.5).cy > 51, 'a flow across the way turns its own charge back'); ok(go(flying('M', 58, -8), 3).taken === 12, 'and takes the opposite charge that touches it');
  const gap = flying('M', 58, -8); gap.world.charges.forEach((c) => { c.flow.pulse = { on: 1, off: 999 }; c.flow.speed = 0; c.s0 = 500; }); ok(go(gap, 3).taken === 0 && gap.cy < 50, 'where there is only paper between pulses it takes nothing');
  const t = flying('M', 58, -10); while (t.cy > 52.5) S.step(t, 1 / 120); S.turn(t); S.step(t, 2); ok(t.taken > 0 && t.parts.length > 0, `changing as it touches costs some of the swarm, not all (${t.taken} of 12)`); ok(t.tally[0].P + t.tally[0].M > 0, 'a flow counts what passes it');
  const wide = (q) => { const s = run(make({ open: true, play: { startState: q, startMass: 18 } }), 4); return s.parts.reduce((a, p) => a + Math.hypot(p.x - s.cx, p.y - s.cy), 0) / 18; }; ok(wide('M') > 0.9 && wide('M') < 3, `left alone the swarm keeps together, loosely (${wide('M').toFixed(1)} g wide)`);
  const mix = S.create(Q.world(make({ open: true })), 1); S.turn(mix); S.step(mix, 0.12); const n = mix.parts.filter((p) => p.q > 0).length; ok(n > 0 && n < 12, 'it changes sides particle by particle');
  const st = run(make({ open: true }), 1); st.parts[0].y -= 14; S.step(st, 4); ok(st.lost === 1 && st.parts.length === 11, 'a particle that is too far away and lies still fades');
  // a wall turns what comes in at an angle, and stops what comes straight at it: one particle against the right wall
  const against = (vx, vy) => { const s = S.create(Q.world(make({ play: { startMass: 1 } })), 1), p = s.parts[0]; p.vx = vx; p.vy = vy; S.step(s, 0.5); return Math.hypot(p.vx, p.vy); };
  ok(against(9, -9) > 10.5 && against(12.7, 0) < 4, `a wall hit at 45° keeps most of the speed, one hit straight on does not (${against(9, -9).toFixed(1)} and ${against(12.7, 0).toFixed(1)} of 12.7)`);
  // a bend without any charge: in at 16 g/s, and still moving well behind it
  const bend = (h, r) => ({ id: 'b' + h, pts: h < 0 ? [[13, 100], [13, 47], [60, 47]] : [[19, 100], [19, 53], [60, 53]], weight: 'std', side: h, corners: [{ R: r, face: 'R', back: 'S' }] }), lb = make({ y: 75, play: { startState: 'P' } }); lb.floors[0].walls = [bend(-1, 8), bend(1, 4)];
  const br = S.create(Q.world(lb), 1); for (const p of br.parts) p.vy = -16; while (br.cx < 40 && br.t < 10) S.step(br, 1 / 60); const out = Math.hypot(br.vx, br.vy); ok(br.cx >= 40 && br.parts.length === 12 && out > 9, `a square bend without charge costs little pace (16 g/s in, ${out.toFixed(1)} out)`);
  {  // the current: a kick on the beat, for both charges, hardest just in front of a line; and it turns you along
    const still = (q, o = {}) => { const lv = make({ y: 100 - (o.at || 6), open: o.open, play: { startState: q, startMass: 1 } }); lv.floors[0].walls = o.walls || lv.floors[0].walls; lv.floors[0].currents = [{ id: 'c', pts: o.pts || [[16, 100], [16, 0]], widths: [6] }]; return S.create(Q.world(lv), 1); };
    const b = S.beat(), up = (s) => -s.parts[0].vy, one = still('P', { at: 3 }), v = []; for (let k = 0; k < b * 120 * 2; k++) { S.step(one, 1 / 120); v.push(up(one)); }
    const top = Math.max(...v), rest = v[Math.floor(b * 118)]; ok(top > 2 * rest && rest > 1, `a kick is a brief rush forwards, and leaves a glide (${top.toFixed(1)} g/s, then ${rest.toFixed(1)})`);
    const kick = (q, at) => { const s = still(q, { at }); S.step(s, 0.06); return up(s); }; ok(Math.abs(kick('P', 3) - kick('M', 3)) < 1e-9, 'it takes both charges alike'); ok(kick('P', 2) > 2.2 * kick('P', 10), `it is strongest just in front of a line (${kick('P', 2).toFixed(1)} against ${kick('P', 10).toFixed(1)} g/s)`);
    // round a square bend at 12 g/s: [seconds, how far the swarm is drawn out, knocks against the wall for each of them], over three runs
    const round = (steer) => { const old = S.C.STEER, sum = [0, 0, 0]; S.C.STEER = steer; const lv = make({ y: 78, play: { startState: 'P' } }); lv.floors[0].walls = [bend(-1, 8), bend(1, 4)]; lv.floors[0].currents = [{ id: 'c', pts: [[16, 100], [16, 50], [60, 50]], widths: [6] }];
      for (const k of [1, 2, 3]) { const s = S.create(Q.world(lv), k); for (const p of s.parts) p.vy = -12; let wide = 0; while (s.cx < 42 && s.t < 12) { const was = s.parts.map((p) => [p.vx, p.vy]); S.step(s, 1 / 120); s.parts.forEach((p, i) => { if (p.push <= 0 && Math.hypot(p.vx - was[i][0], p.vy - was[i][1]) > 3) sum[2] += 1 / 36; wide = Math.max(wide, Math.hypot(p.x - s.cx, p.y - s.cy)); }); } sum[0] += s.t / 3; sum[1] += wide / 3; } S.C.STEER = old; return sum; };
    const w = round(S.C.STEER), f = round(0); ok(w[0] < f[0] && w[1] < f[1], `it takes a swarm round a bend together (${w[0].toFixed(1)} s and ${w[1].toFixed(1)} g wide, ${f[0].toFixed(1)} s and ${f[1].toFixed(1)} g without)`); ok(w[2] > 0.2, `and leaves room to swing into the wall (${w[2].toFixed(1)} knocks each)`);
    const old = S.C.TEMPO, at = (t) => S.chargeAt({ pulse: { on: 9, off: 9 }, speed: 16 }, 0, t, 0), slow = [0.3, 0.7, 1].map(at); S.C.TEMPO = old * 1.25; ok(slow.every((x, i) => at([0.3, 0.7, 1][i] / 1.25) === x) && Math.abs(S.beat() * 1.25 - b) < 1e-9, 'one tempo for everything: the pulses go along with the beat'); S.C.TEMPO = old;
    const glide = (g) => { const s = still('P'); s.world.currents.forEach((c) => { c.glide = g; }); S.step(s, 4 * b - 0.02); return up(s); }; ok(glide(12) > glide(null) + 1, `a current can bring you to a glide of its own (${glide(12).toFixed(1)} against ${glide(null).toFixed(1)} g/s)`);
    for (const id of ids) ok(Q.world(view(id)).currents.length >= 1, id + ': has a current');
  }
  const hard = flying('M', 90, 0); for (const p of hard.parts) p.vx = 40; S.step(hard, 0.3); ok(hard.parts.some((p) => p.m < 1), 'a hard impact breaks something off');
  const a = run(make({ flows: [...behind, cross] }), 5, [[3, 1]]), b = run(make({ flows: [...behind, cross] }), 5, [[3, 1]]); ok(JSON.stringify(a.parts) === JSON.stringify(b.parts), 'the same moves give the same run');
  // no way through a wall, however fast: throw swarms about in the sample and in the first level
  let inside = 0, bad = 0; for (const lv of [G.sampleLevel(), view(ids[0])]) { const W = Q.world(lv); for (let k = 0; k < 6; k++) { const s = S.create(W, k + 1); for (const p of s.parts) { p.vx = 40 * Math.cos(k); p.vy = 40 * Math.sin(k); } for (let i = 0; i < 40; i++) { S.step(s, 0.1); if (i % 7 === k) S.turn(s); for (const p of s.parts) { if (![p.x, p.y, p.vx, p.vy].every(Number.isFinite)) bad++; if (W.solids.some((x) => G.inside([p.x, p.y], x.P))) inside++; } } } }
  ok(!bad && inside === 0, `swarms thrown about at 40 g/s stay finite and out of the walls (${inside} inside)`);
  console.log('the window');
  {
    // a straight tunnel up to the exit, with a current
    const lv = (window, o = {}) => { const l = make({ y: 90, open: true, play: Object.assign({ startState: 'P', window }, o.play) }); l.floors[0].currents = [{ id: 'c', pts: [[16, 94], [16, 10]], widths: [6] }]; l.floors[0].items.push({ id: 'k', type: 'checkpoint', x: 16, y: 10, d: 12, entries: [90], entry: 6 }, { id: 'e', type: 'end', x: 16, y: 10 }); return l; };
    const at = (s, y, v = 0) => { s.parts.forEach((p) => { p.y += y - s.cy; p.vy = v; }); s.cy = y; return s; }, risk = (s) => s.parts.reduce((a, p) => a + p.risk, 0) / s.parts.length;
    const count = (s, secs, k) => { let n = 0; for (let i = 0; i < secs * 60; i++) { S.step(s, 1 / 60); n += s.events.filter((e) => e.k === k).length; s.events.length = 0; } return n; };
    const W = Q.world(lv(4)), c = W.currents[0]; ok(c.into && c.into.goal && W.chambers.length >= 1, 'a current knows the chamber it ends in');
    const slow = S.create(W, 1), b = S.beat(), seen = []; const hold = (s, t) => { while (s.t < t && s.parts.length) { S.step(s, 1 / 120); for (const p of s.parts) { p.vx = p.vy = 0; } } };
    hold(slow, b); seen.push(risk(slow)); hold(slow, 4 * b); seen.push(risk(slow)); ok(seen[0] < 0.4 && seen[1] > seen[0], `who does not move gets emptier (${seen.map((x) => x.toFixed(2)).join(', ')})`);
    const fast = S.create(W, 1); hold(fast, 4 * b); at(fast, 30); S.step(fast, 0.02); ok(risk(fast) === 0, 'and who has caught up is full again');
    const gone = S.create(W, 1), when = []; while (gone.status === 'play' && gone.t < 12) { S.step(gone, 1 / 120); for (const p of gone.parts) p.vx = p.vy = 0; for (const e of gone.events) if (e.k === 'late') when.push(gone.t / b); gone.events.length = 0; }
    ok(when.length === 12 && when.every((x) => Math.abs(x - Math.round(x)) < 0.05) && gone.late === 12 && gone.status === 'lost', `too late, it goes on the beat (${[...new Set(when.map((x) => x.toFixed(1)))].join(', ')})`);
    const calm = S.create(Q.world(lv(undefined)), 1); hold(calm, 12); ok(calm.late === 0 && risk(calm) === 0, 'a level without a window knows no hurry');
    const end = at(S.create(W, 1), 16, -10); ok(count(end, 8, 'won') === 1 && end.status === 'won', 'enough in the stop wins, and it is said once'); end.status = 'play'; ok(count(end, 2, 'won') === 0, 'also when the game runs on behind it');
    // the way back: the third level's own. Who stays orange misses its fork
    const J = Q.world(view('junction')), s = S.create(J, 1), P = J.play.plan; let i = 0, back = 0; while (s.status === 'play' && s.rounds === 1 && s.t < 40) { while (i < 1 && s.t >= P[i][0]) S.turn(s, P[i++][1] === 'P' ? 1 : -1); S.step(s, 1 / 120); back = Math.max(back, s.back); }
    const bars = s.t0 / (S.C.BAR * b); ok(s.rounds === 2 && back >= J.play.needMass && Math.abs(bars - Math.round(bars)) < 1e-6, `who misses the fork comes back to the start (${back} of 18) and begins again on a bar (${bars.toFixed(2)})`);
    ok(s.q === (J.play.startState === 'P' ? 1 : -1) && s.parts.every((p) => !p.back) && S.left(s) > J.play.window * S.C.BAR - 1, 'as it began: the same colour, a whole window');
    for (const id of ids) { const w = Q.world(view(id)); ok(w.play.window > 0 && w.currents.some((x) => x.into && x.into.goal), id + ': has a window, and a current that ends in its stop'); }
  }
}
console.log('files');
{
  for (const [bad, why] of [['{}', 'something else'], ['{"format":"quanta-grammar/1"}', 'a level without floors']]) { let e = null; try { L.parse(bad); } catch (x) { e = x; } ok(!!e, why + ' is refused'); }
  const v = /version: '([^']+)'/.exec(read('src/version.js'))[1]; for (const f of ['index.html', 'editor.html']) { const tags = read(f).match(/<script src="[^"]+"/g) || []; ok(tags.length && tags.every((t) => t.endsWith('?v=' + v + '"')) && tags.every((t) => fs.existsSync(path.join(ROOT, /src="([^?]+)/.exec(t)[1]))), `${f} loads scripts that exist, all with ?v=${v}`); }
}
console.log(failed ? `\n${failed} FAILED` : '\nall engine tests passed'); process.exit(failed ? 1 : 0);
