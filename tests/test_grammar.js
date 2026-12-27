/* The visual grammar: geometry and the rule checker. Each forbidden cell of the specimen (docs/specimen) is a case here.
 * Run: node tests/test_grammar.js */
'use strict';
const G = require('../src/grammar/geometry.js'); require('../src/grammar/rules.js'); require('../src/grammar/render.js'); require('../src/grammar/sample.js'); require('../src/grammar/edit.js'); require('../src/grammar/route.js');

const C = G.C;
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

console.log('a flow comes from somewhere and goes somewhere');
{
  const flow = { id: 'f', colour: 'M', side: 1, pts: [[4, 10], [16, 10]], widths: [1] }, via = (id, x) => ({ id, type: 'via', x, y: 10.5, to: 'F2' });
  const ends = (f, items = []) => G.rules.check(Object.assign(lvl({ flows: [f], items }), { box: [0, 0, 20, 20] })).filter((x) => x.rule === 'flow-end').length;
  ok(ends(flow) === 2, 'a flow that begins and ends in the open is found, at both ends');
  ok(ends(flow, [via('a', 4), via('b', 16)]) === 0, 'vias to another floor feed it and take it');
  ok(ends(Object.assign({}, flow, { pts: [[0, 10], [20, 10]] })) === 0, 'so does the edge of the picture');
  ok(ends(flow, [{ id: 's', type: 'source', x: 4, y: 10.5, d: 3, colour: 'M' }, { id: 'd', type: 'drain', x: 16, y: 10.5, d: 3, colour: 'P' }]) === 1, 'a source of its colour counts, a drain of the other does not');
  const one = (items) => G.render.floorSvg({ id: 'F1', walls: [], flows: [flow], items }); ok(!/F2/.test(one([via('a', 4)])) && /F2/.test(one([via('a', 10)])), 'a via at the end of a flow has no floor name beside it');
}

console.log('geometry');
{
  const wall = W('w', [[0, 0], [10, 0], [10, 10]]);
  const P = G.wallShape(wall);
  ok(P.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])), 'a wall outline is finite');
  ok(G.inside([5, 0.5], P) && !G.inside([5, -0.5], P), 'the back lies on the wall\'s side, the face on its line');
  const flow = { id: 'f', pts: [[0, 0], [10, 0], [10, 10]], widths: [1, 2], side: -1, corners: [{ R: 2, inner: 'R', outer: 'S' }] };
  ok(G.conduitShapes(flow).length === 4, 'a flow has a conduit wall on each side by default, and a cap at each end');
  ok(G.conduitShapes(Object.assign({}, flow, { conduit: ['none', 'none'] })).length === 0, 'an open conduit has no walls');
  // beside an open stretch the skin wraps the bend and stops where the open straight begins
  const door = G.sampleLevel().floors[0].flows.find((f) => f.id === 'door'), open = Object.assign({}, door, { conduit: ['both', 'none', 'both', 'inner'] });
  const innerEdge = G.edge(door.pts, door.corners, door.side, 0, (c) => c.inner || 'R'), bendEnd = innerEdge[innerEdge.straight[1][0]][1];
  ok(G.conduitShapes(open).every((P) => !P.some((p) => p[1] > bendEnd + 1.2 && p[1] < door.pts[2][1] - 3.2 && Math.abs(p[0] - door.pts[1][0]) < 3)), 'a conduit wall wraps the bend into an open stretch and stops where its longer corner ends');
  // crossing into a tunnel: the skin runs through the wall and ends flush with its face; inside the tunnel the flow is open
  const TW = (id, pts) => ({ id, pts, weight: 'std', side: -1, corners: [] });
  const tunnel = [TW('t', [[-1, 8], [27, 8]]), TW('b', [[27, 14], [-1, 14]])];
  const dip = { id: 'x', colour: 'M', side: 1, pts: [[0, 5], [8, 5], [8, 17], [16, 17]], widths: [1, 2, 1], corners: [{ R: 2, inner: 'R', outer: 'S' }, { R: 2, inner: 'R', outer: 'S' }], conduit: ['both', 'none', 'both'] };
  const inTunnel = (p) => p[1] > 8 + 1e-3 && p[1] < 14 - 1e-3;
  const skins = G.conduitShapes(dip, tunnel);
  ok(skins.length === 6 && skins.every((P) => !P.some(inTunnel)), 'crossing a tunnel wall: the skin stops at the wall\'s face, the flow is open inside');
  ok(skins.some((P) => P.some((p) => Math.abs(p[1] - 8) < 1e-3)) && skins.some((P) => P.some((p) => Math.abs(p[1] - 14) < 1e-3)), 'the skin ends flush with the inner faces of both walls');
  // the end cap closes the conduit: at the sample's drain grate it runs into the wall
  { const fl0 = G.sampleLevel().floors[0], d = fl0.flows.find((f) => f.id === 'door'), cap = G.conduitShapes(d).slice(-1)[0], wallsP = fl0.walls.map((w) => G.wallShape(w));
    ok(cap.some((p) => wallsP.some((W) => G.inside(p, W))), 'the door flow\'s end cap runs into the wall below its grate');
    ok(cap.every((p) => G.distToShape(p, G.flowShape(d)) > C.GAP - 1e-3), 'the end cap keeps a gap from the band'); }
  // a grate with a band of its colour right behind it bridges the gap to the band
  const lv = G.sampleLevel().floors[0], gr = lv.items.find((i) => i.id === 'grate');
  ok(G.grateBridge(gr, lv.flows).join() === '0,1', 'the sample\'s grate joins the door flow behind it');
  ok(G.grateBridge(Object.assign({}, gr, { colour: 'P' }), lv.flows).join() === '0,0', 'a grate does not join a flow of the other colour');
  // through bends and width steps the skin keeps its thickness: no point of the wall comes nearer the flow than the gap
  const all = Object.assign({}, door, { conduit: door.pts.slice(1).map(() => 'both') }), band = G.flowShape(all);
  ok(G.conduitShapes(all).slice(0, -2).every((P) => P.every((p) => G.distToShape(p, band) > C.GAP - 1e-3 && G.distToShape(p, band) < C.GAP + 3 * C.CTW)), 'conduit walls keep a gap from the flow everywhere, and stay thin');
  // at a bend the two sides of a conduit wall differ, as a wall's do: many points on the round side, two on the slanted one
  { const bend = { id: 'b', colour: 'P', side: 1, pts: [[0, 20], [0, 0], [20, 0]], widths: [2, 1], corners: [{ R: 2, inner: 'R', outer: 'S' }] }, band = G.flowShape(bend);
    ok(G.conduitShapes(bend).slice(0, 2).every((P) => Math.max(...P.map((p) => G.distToShape(p, band))) > C.GAP + 1.3 * C.CTW), 'at a bend a conduit wall is round on one side and slanted on the other: the black gathers there');
    ok(G.conduitShapes(Object.assign({}, bend, { conduit: ['inner-open', 'both'] })).length === G.conduitShapes(Object.assign({}, bend, { conduit: ['inner', 'both'] })).length, 'a wall on one side is drawn the same whether the other side acts or not'); }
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

console.log('alternating flows');
{
  const alt = G.sampleLevel().floors[0].flows.find((x) => x.colour === 'A'), area = (P) => Math.abs(P.reduce((a, p, i) => a + G.v.cross(p, P[(i + 1) % P.length]), 0)) / 2;
  const band = area(G.flowShape(alt));
  for (const per of [4, 11, 13]) {
    const { blocks, ticks } = G.flowBlocks(alt, per), sum = blocks.reduce((a, b) => a + area(b.shape), 0);
    ok(Math.abs(sum - band) < band * 0.005 && ticks.length === blocks.length - 1, `blocks of ${per}g tile the band round its corners (${sum.toFixed(2)} of ${band.toFixed(2)} g²)`);
  }
}

console.log('pulsed flows, posters and the script');
{
  const f = { id: 'f', colour: 'P', side: 1, pts: [[0, 0], [30, 0], [30, 20]], widths: [1, 2], corners: [{ R: 2, inner: 'R', outer: 'S' }], pulse: { on: 6, off: 3 } }, at = (x) => G.pulses(f, x).blocks;
  ok(at(0).length === 6 && at(0).flat(2).every(Number.isFinite), 'pulses fill a flow, one every on + off'); ok(G.inside([5, 0.5], at(0)[0]) && !G.inside([8, 0.5], at(0)[0]), 'a pulse is as long as it says');
  ok(at(2).some((P) => G.inside([7.5, 0.5], P)) && Math.max(...at(0)[0].map((p) => p[0])) > 5.9, 'they travel the way the flow is drawn');
  { // heads and tails: dots that stay in place, and only grow or shrink
    const w = Object.assign({}, f, { pulse: { on: 12, off: 30 } }), D = (x, fl = w) => G.pulses(fl, x).dots, near = (d, y0, y1, x0, x1) => d.filter((p) => p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1);
    const row = D(8).filter((p) => p[1] < 0.5 && p[0] < 28), head = row.filter((p) => p[0] > 20.01).map((p) => p[2]), tail = row.filter((p) => p[0] < 7.99).map((p) => p[2]);
    ok(head.length === 3 && head.every((r, i) => !i || r < head[i - 1]), 'a head: dots that get smaller ahead of the charge, 2g long on a 1g band'); ok(tail.length === 7 && tail.every((r, i) => !i || r > tail[i - 1]), 'a tail twice as long');
    const places = new Set(G.pulseBand(w).dots.map((d) => d.p.join())); let still = true, smooth = true, was = null;
    for (let x = 0; x < 84; x += 0.05) { const m = new Map(D(x).map((p) => [p[0] + ',' + p[1], p[2]])); for (const [k, r] of m) { if (!places.has(k)) still = false; if (was && r < 0.4 && Math.abs(r - (was.get(k) || 0)) > 0.05) smooth = false; } was = m; }
    ok(still && smooth, 'the dots never move, and never jump in size, round a bend and a change of width too');
    ok(near(D(8), 0, 1, 19.2, 20.01).every((p) => p[2] === 0.4) && near(D(8), 0, 1, 19.2, 20.01).length >= 2, 'the edge of the charge is a row of whole dots');
    const thin = { id: 't', colour: 'P', side: 1, pts: [[0, 0], [30, 0]], widths: [0.5], pulse: { on: 12, off: 30 } }; ok(D(8, thin).length === 1 && D(8, thin)[0].join() === '20,0.25,0.25', 'a ½g band has a round head and a flat tail');
  }
  { // holes in a steady flow
    const places = (fl) => new Map(G.pulseBand(fl).dots.map((d) => [d.p[0] + ',' + d.p[1], d])), run = (fl) => { const P = places(fl); let most = 0, still = true, smooth = true, seen = 0, was = new Map(); for (let x = 0; x < 300; x += 0.1) { const m = new Map(G.holes(fl, x).map((h) => [h[0] + ',' + h[1], h[2]])); for (const [k, r] of m) { if (!P.has(k)) still = false; most = Math.max(most, r); if (x && Math.abs(r - (was.get(k) || 0)) > 0.03) smooth = false; } seen += m.size ? 1 : 0; was = m; } return { most, still, smooth, seen: seen / 3000 }; };
    const s = Object.assign({}, f, { pulse: undefined }), a = run(s); ok(a.still && a.smooth && a.most <= 0.2 && a.most > 0.19, 'holes stay in place, open and close smoothly, and never merge'); ok(a.seen > 0.7, 'a steady flow is seldom without them');
    const thin = { id: 't', colour: 'P', side: 1, pts: [[0, 0], [60, 0]], widths: [0.5] }; let edge = true, n = 0; for (let x = 0; x < 60; x++) for (const h of G.holes(thin, x)) { n++; if (Math.abs(h[1]) > 1e-6 && Math.abs(h[1] - 0.5) > 1e-6) edge = false; } ok(n && edge, 'on a ½g band they are half circles, on its edges');
    const svg = (o, at) => G.render.floorSvg({ walls: [], items: [], flows: [Object.assign({}, s, o)] }, { grid: false, pulses: at }); ok(/fhf/.test(svg({}, 12)) && !/fhf/.test(svg({ dead: true }, 12)) && !/fhf/.test(svg({}, null)), 'a dead flow has none');
  }
  ok(has({ flows: [Object.assign({}, f, { pulse: { on: 2, off: 3 } })] }, 'pulse') && !has({ flows: [f] }, 'pulse'), 'pulses too short to read are forbidden');
  const T = (t) => G.script.svg(t, 0, 0, 2, '#000', 'P'); ok(!/NaN/.test(T('KA RE · SU GO PI N')) && T('KA') !== T('GA') && T('KA') !== T('KI'), 'the script: consonant, vowel and voicing each show');
  ok(!/NaN/.test(G.render.ITEM.poster({ x: 5, y: 5, size: 8, charge: 'M' })), 'a halftone poster draws');
}

console.log('flows beside walls and grates');
{
  const fl0 = G.sampleLevel().floors[0], door = fl0.flows.find((f) => f.id === 'door'), n = door.pts.length;
  // the user's case: the door's last stretch open toward its grate, and set on the ⅓g grid, ⅙g from the wall
  const off = JSON.parse(JSON.stringify(door)); off.pts[n - 2][0] = off.pts[n - 1][0] = 22 + 1 / 3; off.conduit[n - 2] = 'inner';
  ok(has({ walls: fl0.walls, flows: [off], items: fl0.items }, 'flow-gap'), 'a flow ⅙g from a wall is too close');
  ok(!has({ walls: fl0.walls, flows: [door], items: fl0.items }, 'flow-gap'), 'the door flow, a gap from its wall, is fine');
  ok(!has({ walls: [W('a', [[0, 0], [20, 0]])], flows: [{ id: 'f', pts: [[0, 3], [20, 3]], side: 1, widths: [1] }] }, 'flow-gap'), 'a flow well clear of a wall is fine');
  // open toward the grate, the end cap runs across the gap into the wall instead of stopping at the band's edge
  const open = Object.assign({}, door, { conduit: door.conduit.slice(0, -1).concat(['inner']) }), wallsP = fl0.walls.map((w) => G.wallShape(w));
  const cap = G.conduitShapes(open, fl0.walls, fl0.items).slice(-1)[0];
  ok(cap.some((p) => wallsP.some((P) => G.inside(p, P))), 'a cap on a side open toward a grate is sealed into the wall');
  const free = Object.assign({}, open, { pts: open.pts.map((p) => [p[0] - 6, p[1]]) });   // the same, nowhere near a wall
  ok(Math.max(...G.conduitShapes(free).slice(-1)[0].map((p) => p[0])) <= free.pts[n - 1][0] + 0.5 + 1e-6, 'with nothing beside it the cap stops at the band\'s edge');
  // snapping: how far to move a stretch across itself, and where its end stops
  const guides = G.guides(fl0), seg = { a: [22 + 1 / 3, 12], b: [22 + 1 / 3, 22 + 2 / 3], side: -1, w: 0.5 };
  const s = G.flowSnapAcross(seg, guides);
  ok(s && Math.abs(seg.a[0] + s.shift - door.pts[n - 1][0]) < 1e-9, 'a stretch ⅙g too close snaps out to the gap');
  ok(G.flowSnapEnd(seg, seg.b, guides) === 22.5, 'its end snaps flush with the grate\'s end');
  ok(G.flowSnapAcross({ a: [0, 0], b: [4, 4], side: 1, w: 1 }, guides) === null, 'a diagonal stretch does not snap');
}

console.log('connections between walls');
{
  const kinds = (walls) => G.connections({ walls }).map((c) => c.kind).join();
  const a = W('a', [[0, 0], [10, 0]]), b = W('b', [[10, 0], [10, 10]]), one = G.wallShape(W('ab', [[0, 0], [10, 0], [10, 10]]));
  const area = (P) => Math.abs(P.reduce((s, p, i) => s + G.v.cross(p, P[(i + 1) % P.length]), 0)) / 2;
  const two = G.wallOutlines({ walls: [a, b] }), halves = [two.get(a)[0], two.get(b)[0]];
  ok(kinds([a, b]) === 'corner' && Math.abs(area(halves[0]) + area(halves[1]) - area(one)) < 1e-6, 'two walls that share an end look exactly like one wall with a corner');
  ok(!halves.some((P) => G.inside([9.9, 0.05], P)), 'the face is round there, not square');
  ok(kinds([a, W('b', [[10, 0], [10, 10]], { side: -1 })]) === 'plain', 'backs on opposite sides: no shared corner');
  ok(kinds([a, W('b', [[10, 0], [20, 0]], { weight: 'heavy' })]) === 'step' && G.connections({ walls: [a, W('b', [[10, 0], [20, 0]], { weight: 'heavy' })] })[0].shape.length === 3, 'a change of weight in line steps by a slant');
  const t = G.connections({ walls: [W('l', [[0, 10], [20, 10]]), W('s', [[8, 0], [8, 10]])] });
  ok(t.length === 1 && t[0].kind === 'tee' && t[0].shapes.length === 2 && t[0].shapes[0].length > 8 && t[0].shapes[1].length < 8, 'a wall ending on another: one inside corner round, one slanted');
  ok(kinds([a, b, W('c', [[10, 0], [20, 0]])]) === '', 'where three ends meet nothing is added');
  ok([...G.wallOutlines(G.sampleLevel().floors[0]).values()].flat(2).every((p) => p.every(Number.isFinite)), 'the sample\'s connections are finite');
}

console.log('editing');
{
  const E = G.edit, eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), Z = [[0, 0], [10, 0], [10, 10], [20, 10]], cs = [fr(), fr()];
  ok(eq(E.dragStretch(Z, cs, 1, -3.2, 0.5).pts, [[0, 0], [13, 0], [13, 10], [20, 10]]), 'a part moves across itself, its neighbours stretch');
  ok(eq(E.dragStretch(Z, cs, 1, -30, 0.5).pts, [[0, 0], [18, 0], [18, 10], [20, 10]]), 'it stops where a neighbour would lose room for its corner');
  const diag = E.dragStretch([[0, 0], [10, 0], [15, 5], [25, 5]], cs, 1, 2.2, 0.5).pts;
  ok(diag.flat().every((x) => Number.isInteger(x * 2)) && E.ok45(diag[1], diag[2]), 'a diagonal part keeps its angle and the half grid');
  ok(eq(E.placeEnd(Z, cs, 1, [22, 13]), [[0, 0], [10, 0], [10, 13], [22, 13]]), 'an end goes to a point, moving its last part along');
  ok(E.placeEnd([[0, 0], [10, 0]], [], 1, [12, 3]) === null, 'a single straight wall does not tilt to get there');
  ok(eq(E.removePoint([[0, 0], [10, 0], [10, 10]], 1).pts, [[0, 0], [10, 10]]) && E.removePoint([[0, 0], [10, 0], [10, 6]], 1) === null, 'a corner goes only if what is left keeps to 45°');
  const j = E.joinWalls(W('a', [[10, 0], [0, 0]], { side: -1 }), 0, W('b', [[10, 0], [10, 10]]), 0);
  ok(j.wall && eq(j.wall.pts, [[0, 0], [10, 0], [10, 10]]) && j.wall.corners.length === 1, 'joining turns a wall round if needed');
  ok(!!E.joinWalls(W('a', [[0, 0], [10, 0]]), 1, W('b', [[10, 0], [10, 10]], { weight: 'heavy' }), 0).why, 'walls of different weights do not join');
  // both ends of a wall sit on walls; one of those moves
  const f0 = { walls: [W('l', [[0, 0], [0, 20]]), W('r', [[12, 0], [12, 20]]), W('m', [[0, 10], [12, 10]])], items: [] }, f1 = JSON.parse(JSON.stringify(f0));
  f1.walls[1].pts = [[15, 0], [15, 20]]; E.follow(f1, f0, 'r');
  ok(eq(f1.walls[2].pts, [[0, 10], [15, 10]]) && eq(f1.walls[0].pts, f0.walls[0].pts), 'a wall between two others follows the one that moves');
}

console.log('currents and black ground');
{
  const E = G.edit, eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const tunnel = { walls: [W('l', [[10, 60], [10, 20], [20, 10], [40, 10]], { side: -1 }), W('r', [[16, 60], [16, 22.5], [22.5, 16], [40, 16]])], items: [] };
  const c = E.centreCurrent(tunnel, { pts: [[12, 58], [12, 22], [21, 13], [38, 13]] });
  ok(c.pts[0][0] === 13 && c.pts[1][0] === 13 && c.pts[3][1] === 13 && c.pts.slice(1).every((p, i) => E.ok45(c.pts[i], p)) && c.widths.every((w) => w >= 6 && w < 7), 'a current settles in the middle of its tunnel, at its angles, as wide as the tunnel');
  ok(eq(E.centreCurrent({ walls: [], items: [] }, { pts: [[0, 0], [9, 0]], widths: [5] }), { pts: [[0, 0], [9, 0]], widths: [5] }), 'in the open it stays as it is');
  ok(eq(E.currentCorners([[0, 0], [20, 0], [20, 20], [24, 24]]).map((x) => x.R), [8, 8]) && eq(E.currentCorners([[0, 0], [5, 0], [5, 20]]).map((x) => x.R), [4]), 'its corners are as round as there is room for');
  for (const [dir, x, y] of [[90, 16, 14], [270, 16, 50], [0, 14, 30], [135, 20, 20]]) {
    const cp = { id: 'c', type: 'checkpoint', x, y, d: 12, entries: [dir], entry: 6 }, g = E.groundRound([0, 0, 32, 64], cp), a = dir * Math.PI / 180, u = [Math.cos(a), Math.sin(a)], on = (s, t) => g.pieces.some((P) => G.inside([x + u[0] * s - u[1] * t, y + u[1] * s + u[0] * t], P));
    ok(!on(0.1, 0.1) && !on(5.9, 0) && !on(-6.5, 0.2) && !on(8, 0) && on(-7.5, 0.1) && on(0, 7.5) && on(0, -7.5), `black ground closes round a chamber entered from ${dir}°, and leaves its way in open`);
    ok(E.groundOf({ items: g.pieces.map((pts, k) => ({ id: 'g' + k, type: 'mass', pts })).concat([{ id: 'm', type: 'mass', pts: [[0, 0], [4, 0], [4, 4]] }]) }, cp).length === 2, 'and is found again');
  }
  {
    const at = (es, box = [0, 0, 60, 60]) => { const g = E.groundRound(box, { x: 30, y: 30, d: 12, entry: 6, entries: es }); return { n: g.pieces.length, on: (a, s) => g.pieces.some((P) => G.inside([30 + s * Math.cos(a * Math.PI / 180), 30 + s * Math.sin(a * Math.PI / 180)], P)) }; };
    const two = at([90, 270]); ok(two.n === 2 && two.on(1, 7.5) && two.on(179, 20) && ![90, 270].some((a) => two.on(a, 7.5) || two.on(a, 20)) && !two.on(0, 6.5), 'a chamber on a straight tunnel: black on both sides, both ways open');
    const three = at([135, 270, 180]); ok([135, 270, 180].every((a) => !three.on(a, 7.5) && !three.on(a, 12)) && three.on(20, 12) && three.on(338, 9) && !three.on(225, 7.3) && !three.on(157, 7.3), 'one with three exits: black only between them');
  }
  {
    const w = (id, x, side, more) => W(id, [[x, 100], [x, 0]], Object.assign({ side }, more)), fresh = (o) => Object.assign({ walls: [w('l', 13, -1), w('r', 19, 1)], flows: [], items: [], currents: [{ id: 'c', pts: [[16, 98], [16, 2]], widths: [6] }] }, o), cp = () => ({ id: 'k', d: 12 });
    const f = fresh(), r = E.cutTunnel(f, cp(), [17, 50.2]);
    ok(!r.why && r.cp.x === 16 && r.cp.y === 50 && eq(r.cp.entries, [90, 270]) && r.cp.entry === 6, 'a checkpoint on a tunnel: in its middle, an exit on each side, as wide as the tunnel');
    ok(eq(f.walls.map((x) => [x.id, x.pts]), [['l', [[13, 100], [13, 56]]], ['l-2', [[13, 44], [13, 0]]], ['r', [[19, 100], [19, 56]]], ['r-2', [[19, 44], [19, 0]]]]), 'the walls stop at its ring');
    ok(eq(f.currents.map((x) => x.pts), [[[16, 98], [16, 53]], [[16, 55], [16, 2]]]) && r.before === f.currents[0] && r.after === f.currents[1], 'and the current becomes two: one into it, one out of it');
    ok(f.walls.every((x) => E.jambs(r.cp).some((j) => [0, 1].some((e) => G.v.len(G.v.sub(j, G.wallEnd(x, e))) < 1e-6))), 'each wall ends at a side of an opening');
    const bend = { walls: [W('l', [[10, 60], [10, 10], [60, 10]], { side: -1 }), W('r', [[16, 60], [16, 16], [60, 16]])], flows: [], items: [], currents: [{ id: 'c', pts: [[13, 58], [13, 13], [58, 13]], widths: [6], corners: [{ R: 4 }] }] }, b = E.cutTunnel(bend, cp(), [14, 14]);
    ok(!b.why && eq([b.cp.x, b.cp.y, b.cp.entries], [13, 13, [90, 0]]) && eq(bend.walls.map((x) => x.pts), [[[10, 60], [10, 19]], [[19, 10], [60, 10]], [[16, 60], [16, 19]], [[19, 16], [60, 16]]]) && bend.currents.every((x) => !x.corners), 'in a bend: the bend becomes the chamber');
    const end = { walls: [W('u', [[10, 60], [10, 10], [16, 10], [16, 60]], { side: -1 })], flows: [], items: [], currents: [{ id: 'c', pts: [[13, 58], [13, 14]], widths: [6] }] }, e = E.cutTunnel(end, cp(), [13, 13]);
    ok(!e.why && eq(e.cp.entries, [90]) && !e.after && eq(end.walls.map((x) => x.pts), [[[10, 60], [10, 20]], [[16, 20], [16, 60]]]) && eq(end.currents[0].pts, [[13, 58], [13, 17]]), 'at the end of a current: one way in, and the wall behind it goes');
    const hub = { items: [{ id: 's', type: 'checkpoint', x: 16, y: 50, d: 12, entries: [90] }] }; ok(E.openFor(hub, { pts: [[11, 50], [40, 50], [40, 20]] }).length === 1 && eq(hub.items[0].entries, [90, 0]) && !E.openFor(hub, { pts: [[11, 50], [40, 50]] }).length && !E.openFor(hub, { pts: [[60, 50], [40, 50]] }).length, 'a current drawn out of a chamber opens an exit there, once');
    const flow = fresh({ flows: [{ id: 'f', pts: [[0, 50], [40, 50]] }] }), was = JSON.stringify(flow); ok(/flow/.test(E.cutTunnel(flow, cp(), [16, 50]).why) && JSON.stringify(flow) === was, 'not on a crossing flow: it says so, and nothing changes');
    ok(/black/.test(E.cutTunnel(fresh({ items: [{ id: 'm', type: 'mass', pts: [[20, 40], [30, 40], [30, 60], [20, 60]] }] }), cp(), [16, 50]).why) && E.cutTunnel(fresh(), cp(), [40, 50]) === null, 'nor on black ground; and away from a tunnel it is an ordinary checkpoint');
  }
  ok(!!E.groundRound([0, 0, 32, 64], { x: 3, y: 14, entries: [90], entry: 6 }).why, 'too near the edge of the level it says so');
}

console.log('the route check');
{
  const at = (type, x, y, o) => Object.assign({ id: type, type, x, y }, o), wall = (o = {}) => W('x', [[0, 10], [20, 10]], o);
  const L = (walls, items, more = []) => ({ box: [0, 0, 20, 20], floors: [{ id: 'F1', walls, flows: [], items }, ...more] }), se = [at('start', 10, 4), at('end', 10, 16)];
  ok(G.route.check(L([wall()], [se[0]])) === null, 'without an End there is nothing to check');
  ok(!G.route.check(L([wall()], [se[1]])).ok, 'an End without a Start is reported');
  const shut = G.route.check(L([wall()], se)); ok(!shut.ok && shut.blocks.length === 1 && shut.blocks[0].ref === 'x', 'a closed wall blocks, and is named');
  ok(G.route.check(L([W('x', [[0, 10], [8, 10]]), W('y', [[11, 10], [20, 10]])], se)).ok, 'a 3g gap lets you through');
  ok(!G.route.check(L([W('x', [[0, 10], [9.5, 10]]), W('y', [[10, 10], [20, 10]])], se)).ok, 'a ½g crack does not');
  const rz = G.route.check(L([wall({ weight: 'razor' })], se)); ok(rz.ok && rz.razor, 'a razor wall counts as a way by tunnelling, and says so');
  const f2 = { id: 'F2', walls: [], flows: [], items: [at('via', 15, 16, { to: 'F1' })] }, via = G.route.check(L([wall()], [...se, at('via', 5, 4, { to: 'F2' })], [f2]));
  ok(via.ok && via.legs.map((l) => l.floor).join() === '0,1,0', 'vias lead round by another floor');
}

console.log('elements');
ok(has({ walls: [W('a', [[0, 0], [20, 0]])], items: [{ id: 'p', type: 'pipe', x: 5, y: 1.5, d: 2 }] }, 'pipe-wall'), 'a pipe touching a wall is forbidden');
ok(!has({ walls: [W('a', [[0, 0], [20, 0]])], items: [{ id: 'p', type: 'pipe', x: 5, y: 3, d: 2 }] }, 'pipe-wall'), 'a pipe with its paper ring is fine');
ok(has({ walls: [W('a', [[0, 0], [20, 0]])], currents: [{ id: 'c', pts: [[10, 10], [10, -10]] }] }, 'current-wall') && !has({ walls: [W('a', [[0, 0], [20, 0]])], currents: [{ id: 'c', pts: [[0, 5], [20, 5]] }] }, 'current-wall'), 'a current runs beside a wall, never through one');
ok(has({ items: [0, 1, 2, 3].map((i) => ({ id: 'i' + i, type: 'stone', x: 5 + i * 0.3, y: 5 })) }, 'anchor'), 'four elements on one anchor point are forbidden');
ok(!has({ items: [0, 1, 2].map((i) => ({ id: 'i' + i, type: 'stone', x: 5 + i * 0.3, y: 5 })) }, 'anchor'), 'three are fine');

console.log('words on the ground');
{
  require('../src/grammar/script.js'); require('../src/grammar/render.js');
  const box = (o) => { const N = [...G.script.svg('MA I NA SU', 0, 10, 6, '#000', 'M', o).matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]), r = (k) => Math.max(...N.map((p) => p[k])) - Math.min(...N.map((p) => p[k])); return [r(0), r(1)]; };
  const across = box({}), down = box({ down: true }), heavy = box({ down: true, bold: true });
  ok(across[0] > 3 * across[1] && down[1] > 3 * down[0], 'syllables run across, or one under the other'); ok(heavy[0] > down[0], 'heavy strokes are wider');
  const it = { id: 't', type: 'text', x: 0, y: 10, text: 'MA I NA SU', size: 6, colour: 'M', caption: 'MINUS', down: true }, c = G.script.caption(it);
  ok(c.y > 10 + 3 * 6 && c.x < 2, 'the English stands under the last syllable, from the same left edge');
  const lv = { id: 'F1', walls: [], flows: [], items: [it] }; ok(G.render.floorSvg(lv, {}).includes('>MINUS<') && !G.render.floorSvg(lv, { play: true }).includes('>MINUS<'), 'the editor draws it, the game writes it itself');
  for (const banner of ['colour', 'frame', 'black']) { const B = G.script.banner(Object.assign({}, it, { banner })), bb = G.script.svg(it.text, it.x, it.y, it.size, '#000', 'M', it), N = [...bb.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]); ok(N.every((p) => G.inside(p, B.in)) && G.inside([c.x, c.y], B.in), `a ${banner} banner holds the whole word and its English`); }
  const flow = { id: 'f', colour: 'P', side: 1, pts: [[-20, 15], [30, 15]], widths: [1] };
  ok(has({ items: [Object.assign({}, it, { banner: 'colour' })], flows: [flow] }, 'banner') && !has({ items: [it], flows: [flow] }, 'banner') && !has({ items: [Object.assign({}, it, { banner: 'colour', x: 60 })], flows: [flow] }, 'banner'), 'a banner keeps clear of a flow; a word without one may cross it');
  const flat = G.script.box(it), up = G.script.box(Object.assign({}, it, { turn: 90 })); ok(Math.abs((Math.max(...up.map((p) => p[0])) - Math.min(...up.map((p) => p[0]))) - (Math.max(...flat.map((p) => p[1])) - Math.min(...flat.map((p) => p[1])))) < 1e-6, 'a turned word takes up the same ground, turned');
  ok(G.script.WORDS.every(([text, caption]) => { const w = Object.assign({}, it, { text, caption, banner: 'colour' }), c = G.script.caption(w); return G.inside([c.x + 0.94 * c.size * caption.length, c.y], G.script.banner(w).out); }), 'every word in the list fits an upright banner, its English too');
  const cp = { type: 'checkpoint', x: 16, y: 14, d: 12, entries: [90], entry: 6 }, H = G.render.halo(cp, 18); ok(H.length === 18 && H.every(([x, y, r], k) => !(y > 14 && Math.abs(x - 16) < 3 + r) && (!k || Math.hypot(x - H[k - 1][0], y - H[k - 1][1]) > 2 * r)), 'the count: a circle for each, apart, and none in the way in');
  const two = G.render.halo(Object.assign({}, cp, { entries: [270, 180] }), 18); ok(two.length === 18 && two.every(([x, y, r]) => !(y < 14 && Math.abs(x - 16) < 3 + r) && !(x < 16 && Math.abs(y - 14) < 3 + r)), 'with two openings it keeps clear of both');
}

console.log(failed ? `\n${failed} FAILED` : '\nall grammar tests passed');
process.exit(failed ? 1 : 0);
