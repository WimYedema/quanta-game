/* The rules of play (src/engine) and the levels (levels/): what the game promises, and that every level can be won and lost.
 * Run: node tests/test_engine.js */
'use strict';
const fs = require('fs'), path = require('path'), G = require('../src/grammar/geometry.js'); require('../src/grammar/rules.js'); require('../src/grammar/route.js'); require('../src/grammar/sample.js');
const L = require('../src/levels.js'), S = require('../src/engine/sim.js'); require('../src/engine/world.js'); const Q = globalThis.Quanta, Solver = require('../src/engine/solver.js');
let failed = 0; const ok = (cond, msg) => { if (cond) console.log('  ok   ' + msg); else { failed++; console.log('  FAIL ' + msg); } };
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

console.log('the levels');
const ids = JSON.parse(read('levels/index.json')).levels;
for (const f of fs.readdirSync(path.join(ROOT, 'levels'))) if (f !== 'index.json') ok(ids.includes(f.replace(/\.json$/, '')), f + ' is listed in levels/index.json');
for (const id of ids) {
  const src = read(`levels/${id}.json`).replace(/\r\n/g, '\n').trimEnd() + '\n', lv = L.parse(src), w = Q.world(lv), route = G.route.check(lv), found = G.rules.check(lv), plan = w.play.plan || [];
  ok(L.text(lv) === src, id + ': written the way the editor writes it');
  ok(!found.length, id + ': follows the visual grammar' + (found.length ? ` (${found[0].msg})` : ''));
  ok(!w.unplayed.length, id + ': has nothing the game cannot play' + (w.unplayed.length ? ` (${w.unplayed.join(', ')})` : ''));
  ok(route && route.ok, id + ': ' + (route ? route.msg : 'it has no End'));
  ok(Solver.wins(w, plan) === 4, id + ': its plan wins every time');
  ok(S.replay(w, [], 1, 60).status !== 'won', id + ': doing nothing does not win');
}

console.log('the rules of play');
{
  const lane = (o = {}) => ({ format: 'quanta-grammar/1', name: 't', box: [0, 0, 32, 100], play: Object.assign({ startState: 'M', needMass: 1, startMass: 12 }, o.play), floors: [{ id: 'F1',
    walls: [{ id: 'l', pts: [[12, 100], [12, 0]], weight: 'std', side: -1, corners: [] }, { id: 'r', pts: [[20, 100], [20, 0]], weight: 'std', side: 1, corners: [] }], items: [{ id: 's', type: 'start', x: 16, y: o.y || 90 }], flows: o.flows || [] }] });
  const lining = { id: 'f', colour: 'P', side: 1, pts: [[12 + 1 / 3, 100], [12 + 1 / 3, 0]], widths: [1], corners: [], conduit: ['none'], pulse: { on: 6, off: 3 }, speed: 14 };
  const cross = { id: 'x', colour: 'P', side: 1, pts: [[8, 50], [24, 50]], widths: [2], corners: [], conduit: ['none'], speed: 14 };
  const run = (lv, secs, plan = []) => { const s = S.create(Q.world(lv), 1); let i = 0; for (let k = 0; k < secs * 120; k++) { while (i < plan.length && s.t >= plan[i][0]) S.turn(s, plan[i++][1]); S.step(s, 1 / 120); } return s; };
  const w = Q.world(lane({ flows: [lining, cross] })); ok(w.lanes.length === 1 && w.crossings.length === 1, 'a flow along a wall is a lane, one across the way is a crossing');
  const minus = run(lane({ flows: [lining] }), 4), plus = run(lane({ flows: [lining], play: { startState: 'P' } }), 4);
  ok(minus.cy < 60 && Math.abs(-minus.vy - 14) < 3, `the opposite charge is carried along at the flow's speed (${(-minus.vy).toFixed(1)} g/s)`); ok(Math.abs(plus.cy - 90) < 3, 'its own charge is not');
  const flying = (q, y, v) => { const s = S.create(Q.world(lane({ flows: [cross], y, play: { startState: q } })), 1); for (const p of s.parts) p.vy = v; return s; }, go = (s, secs) => { S.step(s, secs); return s; };
  ok(go(flying('P', 62, -14), 3).cy > 51, 'a crossing turns its own charge back'); const held = go(flying('M', 58, -10), 1.4); ok(Math.abs(held.cy - 51) < 1.5, 'the opposite charge it holds');
  const t = flying('M', 58, -12); while (t.cy > 50.5) S.step(t, 1 / 120); S.turn(t); const v0 = -t.vy; S.step(t, 0.5); ok(-t.vy > v0 && t.cy < 45, `change as you pass and it throws you on (${v0.toFixed(0)} → ${(-t.vy).toFixed(0)} g/s)`);
  ok(t.tally[0].P + t.tally[0].M >= 10, 'it counts what passes'); const gone = go(flying('M', 54, -4), 6); ok(gone.taken > 0, 'stay, and it takes you');
  const st = run(lane(), 1); st.parts[0].y -= 8; S.step(st, 4); ok(st.lost === 1 && st.parts.length === 11, 'a particle that gets too far away fades');
  const a = run(lane({ flows: [lining, cross] }), 5, [[3, 1]]), b = run(lane({ flows: [lining, cross] }), 5, [[3, 1]]); ok(JSON.stringify(a.parts) === JSON.stringify(b.parts), 'the same moves give the same run');
  // no way through a wall, however fast: throw swarms about in the sample and in the first level
  let inside = 0, bad = 0; for (const lv of [G.sampleLevel(), L.parse(read(`levels/${ids[0]}.json`))]) { const W = Q.world(lv); for (let k = 0; k < 6; k++) { const s = S.create(W, k + 1); for (const p of s.parts) { p.vx = 40 * Math.cos(k); p.vy = 40 * Math.sin(k); } for (let i = 0; i < 40; i++) { S.step(s, 0.1); if (i % 7 === k) S.turn(s); for (const p of s.parts) { if (![p.x, p.y, p.vx, p.vy].every(Number.isFinite)) bad++; if (W.solids.some((x) => G.inside([p.x, p.y], x.P))) inside++; } } } }
  ok(!bad && inside === 0, `swarms thrown about at 40 g/s stay finite and out of the walls (${inside} inside)`);
}
console.log('files');
{
  for (const [bad, why] of [['{}', 'something else'], ['{"format":"quanta-grammar/1"}', 'a level without floors']]) { let e = null; try { L.parse(bad); } catch (x) { e = x; } ok(!!e, why + ' is refused'); }
  const v = /version: '([^']+)'/.exec(read('src/version.js'))[1]; for (const f of ['index.html', 'editor.html']) { const tags = read(f).match(/<script src="[^"]+"/g) || []; ok(tags.length && tags.every((t) => t.endsWith('?v=' + v + '"')) && tags.every((t) => fs.existsSync(path.join(ROOT, /src="([^?]+)/.exec(t)[1]))), `${f} loads scripts that exist, all with ?v=${v}`); }
}
console.log(failed ? `\n${failed} FAILED` : '\nall engine tests passed'); process.exit(failed ? 1 : 0);
