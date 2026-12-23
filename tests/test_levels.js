/* The level files (levels/) and the reader that turns them into something the game can run. Fast: no level is played to the end
 * here (tests/test_sim.js does that, with each level's own plan). Run: node tests/test_levels.js */
'use strict';
const fs = require('fs'), path = require('path');
const files = require('../levels/index.js'), G = require('../src/grammar/play.js'); require('../src/grammar/route.js'); require('../src/grammar/sample.js');
const S = require('../src/sim.js'), levels = require('../src/levels.js');
let failed = 0;
const ok = (cond, msg) => { if (cond) console.log('  ok   ' + msg); else { failed++; console.log('  FAIL ' + msg); } };
const finite = (sim) => sim.parts.every((p) => [p.x, p.y, p.vx, p.vy].every(Number.isFinite));

console.log('level files');
const dir = path.join(__dirname, '../levels'), listed = files.zones.flatMap((z) => z.levels);
ok(new Set(listed).size === listed.length, 'no level is listed twice');
for (const f of fs.readdirSync(dir).filter((x) => x !== 'index.js')) ok(listed.includes(f.replace(/\.js$/, '')), f + ' is listed in levels/index.js');
for (const id of listed) {
  const src = fs.readFileSync(path.join(dir, id + '.js'), 'utf8').replace(/\r\n/g, '\n').trimEnd() + '\n', lv = G.play.parse(src), clean = Object.assign({}, lv); delete clean.id;
  ok(lv.id === id && G.play.text(id, clean) === src, id + ': written the way the editor writes it');
  const L = G.play.read(lv), route = G.route.check(lv), gates = new Set(L.walls.filter((w) => w.gate).map((w) => w.gate));
  ok(L.zones.some((z) => z.kind === 'goal') && !L.unplayed.length, id + ': has an exit, and nothing the game cannot play' + (L.unplayed.length ? ' (' + L.unplayed.join(', ') + ')' : ''));
  ok(route && route.ok, id + ': ' + (route ? route.msg : 'no exit to reach'));
  ok(L.zones.every((z) => (!z.gate || gates.has(z.gate)) && (z.acts || []).every((a) => gates.has(a.gate))), id + ': every gate that something refers to is there');
}
ok(levels.length === files.zones[0].levels.length && levels.zones.length === files.zones.length, 'the game has them all');

console.log('from grid units to the game');
{
  const lv = (floor, play) => ({ format: 'quanta-grammar/1', name: 't', box: [0, 0, 32, 40], play, floors: [Object.assign({ id: 'F1', walls: [], flows: [], items: [] }, floor)] });
  const wall = (o) => Object.assign({ id: 'w', pts: [[4, 6], [14, 6]], weight: 'std', side: 1, corners: [] }, o), own = (L) => L.walls.slice(4);
  const a = own(G.play.read(lv({ walls: [wall()] }))); ok(a.length === 1 && !a[0].poly && [a[0].x, a[0].y, a[0].w, a[0].h].join() === '80,120,200,20', 'a straight wall is a rectangle, 20 px to a g');
  const b = own(G.play.read(lv({ walls: [wall({ pts: [[4, 6], [14, 6], [14, 18]], corners: [{ R: 2, face: 'R', back: 'S' }] })] })));
  ok(b.length === 1 && b[0].poly && S.wallHit(200, 130, 5, b[0]) && !S.wallHit(200, 200, 5, b[0]), 'a wall with a corner keeps its outline: solid on the wall, open inside the bend');
  ok(!S.wallHit(278, 122, 1, b[0]) && S.wallHit(268, 132, 4, b[0]), 'its round corner is round for a particle too');
  const c = own(G.play.read(lv({ walls: [wall({ charge: 'M', flips: 2 })] })))[0]; ok(c.plate === -1 && c.beat === 2, 'a charged wall pushes, and may flip');
  const e = G.play.read(lv({ items: [{ id: 's', type: 'start', x: 16, y: 36 }, { id: 'e', type: 'end', x: 16, y: 6 }] })); const z = e.zones.find((q) => q.kind === 'goal'); ok(e.start.x === 320 && e.start.y === 720 && z.x < 320 && z.x + z.w > 320 && z.y < 120 && z.y + z.h > 120, 'Start and End make a playable level');
  // a stream carries a swarm along a 45° wall and round a corner without anything getting through
  const chan = lv({ walls: [wall({ id: 'l', pts: [[6, 40], [6, 24], [16, 14], [16, 2]], corners: [{ R: 4, face: 'R', back: 'S' }, { R: 4, face: 'R', back: 'S' }], side: -1 }), wall({ id: 'r', pts: [[14, 40], [14, 27], [24, 17], [24, 2]], corners: [{ R: 4, face: 'R', back: 'S' }, { R: 4, face: 'R', back: 'S' }], side: 1 })],
    currents: [{ id: 'c', pts: [[10, 40], [10, 25], [20, 15], [20, 1]], width: 9, speed: 8, round: 6 }], items: [{ id: 's', type: 'start', x: 10, y: 37 }, { id: 'e', type: 'end', x: 20, y: 4 }] }, { needMass: 18 });
  const L = G.play.read(chan), sim = S.createSim(L, 3); let through = 0;
  for (let i = 0; i < 60 * 20 && sim.status === 'play'; i++) { S.step(sim, 1 / 60); for (const p of sim.parts) if (own(L).some((w) => S.inWall(w, p.x, p.y))) through++; }
  ok(finite(sim) && sim.status === 'won' && through === 0, `a swarm rides through a slanted channel and never enters a wall (${sim.status}, ${sim.t.toFixed(1)} s)`);
  const smp = G.play.read(G.sampleLevel()), ss = S.createSim(smp, 1); for (let i = 0; i < 120; i++) S.step(ss, 1 / 60);
  ok(finite(ss) && smp.unplayed.includes('observer'), 'the composed screen loads, and says what is not played yet: ' + smp.unplayed.join(', '));
}
console.log(failed ? `\n${failed} FAILED` : '\nall level tests passed');
process.exit(failed ? 1 : 0);
