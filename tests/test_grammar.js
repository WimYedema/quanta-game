/* The visual grammar: geometry and the rule checker. Each forbidden cell of the specimen (docs/specimen) is a case here.
 * Run: node tests/test_grammar.js */
'use strict';
const G = require('../src/grammar/geometry.js'); require('../src/grammar/rules.js'); require('../src/grammar/render.js'); require('../src/grammar/sample.js');

let failed = 0;
const ok = (cond, msg) => { if (cond) console.log('  ok   ' + msg); else { failed++; console.log('  FAIL ' + msg); } };
const lvl = (floor) => ({ format: 'quanta-grammar/1', floors: [Object.assign({ id: 'F1', walls: [], flows: [], items: [] }, floor)] });
const rules = (floor) => G.rules.check(lvl(floor)).map((f) => f.rule);
const has = (floor, rule) => rules(floor).includes(rule);
const fr = (R = 2) => ({ R, face: 'R', back: 'S' });
const W = (id, pts, o = {}) => Object.assign({ id, pts, weight: 'std', side: 1, corners: pts.slice(2).map(() => fr()) }, o);

console.log('the sample level follows the grammar');
{
  const found = G.rules.check(G.sampleLevel());
  ok(found.length === 0, 'no findings on the sample (' + found.map((f) => f.rule).join(', ') + ')');
  const svg = G.render.floorSvg(G.sampleLevel().floors[0]);
  ok(svg.length > 1000 && !/NaN/.test(svg), 'the sample renders without NaN');
}

console.log('geometry');
{
  const wall = W('w', [[0, 0], [10, 0], [10, 10]]);
  const P = G.wallShape(wall);
  ok(P.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])), 'a wall outline is finite');
  ok(G.inside([5, 0.5], P) && !G.inside([5, -0.5], P), 'the back lies on the wall\'s side, the face on its line');
  const flow = { id: 'f', pts: [[0, 0], [10, 0], [10, 10]], widths: [1, 2], side: -1, corners: [{ R: 2, inner: 'R', outer: 'S' }] };
  ok(G.conduitShapes(flow).length === 2, 'a flow has a conduit wall on each side by default');
  ok(G.conduitShapes(Object.assign({}, flow, { conduit: ['none', 'none'] })).length === 0, 'an open conduit has no walls');
}

console.log('walls');
ok(!rules({ walls: [W('a', [[0, 0], [10, 0], [10, 10]])] }).length, 'a plain 90° wall is fine');
ok(has({ walls: [W('a', [[0, 0], [10, 0], [10, 10]], { corners: [{ R: 2, face: 'R', back: 'R' }] })] }, 'same-faces'), 'same treatment on face and back is forbidden');
ok(has({ walls: [W('a', [[0, 0], [10, 3]])] }, 'angle'), 'a free angle is forbidden');
ok(has({ walls: [W('a', [[0, 0], [10, 0], [5, 5]])] }, 'turn'), 'a 135° turn is forbidden');
ok(has({ walls: [W('a', [[0, 0], [10, 0], [10, 10]], { corners: [{ R: 0, face: 'R', back: 'S' }] })] }, 'square'), 'a square corner is forbidden');
ok(has({ walls: [W('a', [[0, 0], [10, 0], [10, 10]], { corners: [{ R: 3, face: 'R', back: 'S' }] })] }, 'radius'), 'a free radius is flagged');
ok(has({ walls: [W('a', [[0, 0], [6, 0]], { weight: 'razor' })] }, 'razor'), 'a razor wall longer than 4g is forbidden');
ok(!has({ walls: [W('a', [[0, 0], [4, 0]], { weight: 'razor' })] }, 'razor'), 'a 4g razor stretch is fine');
ok(has({ walls: [W('a', [[0.3, 0], [4, 0]])] }, 'grid'), 'a wall point off the half grid is flagged');

console.log('channels');
const chan = (d, o = {}) => ({ walls: [W('top', [[0, 0], [20, 0]], Object.assign({ side: -1 }, o)), W('bot', [[0, d], [20, d]], Object.assign({ side: 1 }, o))] });
ok(!rules(chan(4)).length, 'a 4g channel is fine');
ok(has(chan(2), 'narrow'), 'a 2g channel is too narrow');
ok(has(chan(10), 'chamber-only'), '10g between walls is only allowed as a chamber');
ok(!has(chan(10, { chamber: 'C' }), 'chamber-only'), '…and is fine when the walls close a chamber');
ok(has(chan(16, { chamber: 'C' }), 'too-big'), 'a 16g chamber is too big');
ok(!has({ walls: [W('top', [[0, 0], [20, 0]], { side: 1 }), W('bot', [[0, 2], [20, 2]], { side: -1 })] }, 'narrow'), 'two backs close together are not a channel');

console.log('flows');
const F = (widths, o = {}) => ({ flows: [Object.assign({ id: 'f', pts: [[0, 0], [10, 0], [10, 10]], widths, side: -1, corners: [{ R: 2, inner: 'R', outer: 'S' }] }, o)] });
ok(!rules(F([1, 2])).length, 'a flow that widens one step at a 90° bend is fine');
ok(has(F([1, 1]), 'flow-bend'), 'no change at a 90° bend is forbidden');
ok(has(F([0.5, 2]), 'flow-step'), 'skipping a width step is forbidden');
ok(has(F([1.5, 3]), 'flow-width'), 'widths other than ½g, 1g, 2g are forbidden');
ok(has(F([1, 2], { corners: [{ R: 2, inner: 'R', outer: 'R' }] }), 'same-faces'), 'both edges of a flow alike at a bend is forbidden');
ok(!rules({ flows: [{ id: 'f', pts: [[0, 0], [5, 0], [10, 5]], widths: [1, 1], side: -1, corners: [{ R: 4, inner: 'R', outer: 'S' }] }] }).length, 'a flow may keep its width at 45°');

console.log('elements');
ok(has({ walls: [W('a', [[0, 0], [20, 0]])], items: [{ id: 'p', type: 'pipe', x: 5, y: 1.5, d: 2 }] }, 'pipe-wall'), 'a pipe touching a wall is forbidden');
ok(!has({ walls: [W('a', [[0, 0], [20, 0]])], items: [{ id: 'p', type: 'pipe', x: 5, y: 3, d: 2 }] }, 'pipe-wall'), 'a pipe with its paper ring is fine');
ok(has({ items: [0, 1, 2, 3].map((i) => ({ id: 'i' + i, type: 'stone', x: 5 + i * 0.3, y: 5 })) }, 'anchor'), 'four elements on one anchor point are forbidden');
ok(!has({ items: [0, 1, 2].map((i) => ({ id: 'i' + i, type: 'stone', x: 5 + i * 0.3, y: 5 })) }, 'anchor'), 'three are fine');

console.log(failed ? `\n${failed} FAILED` : '\nall grammar tests passed');
process.exit(failed ? 1 : 0);
