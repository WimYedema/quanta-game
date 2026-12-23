/* Quanta — the route check: can something get from the level's Start to its End? For testing levels while the engine cannot
 * play them yet. It looks at space only: a 1g disc (a Dense nucleus) must fit. Charge, currents, observers and things that
 * can be pushed are ignored, and open flows and doors (membranes) let it through, and gates count as open. Vias connect the same spot on two floors, both ways.
 * Without an End marker the level's exit is the end.
 * G.route.check(level) returns null without either, else { ok, msg, legs: [{ floor, pts }], blocks: [{ floor, at, ref, razor }] }. */
(function (root) {
  'use strict';
  const G = root.QuantaGrammar || (typeof require !== 'undefined' ? require('./geometry.js') : null);
  const C = G.C, Q = 0.25, BODY = 0.5;                            // cell size, the disc's radius
  const FREE = 0, SOLID = 1, RAZOR = 2;

  function raster(floor, box) {
    const [x0, y0, x1, y1] = box, nx = Math.max(1, Math.round((x1 - x0) / Q)), ny = Math.max(1, Math.round((y1 - y0) / Q));
    const cell = new Uint8Array(nx * ny), refs = [], who = new Uint16Array(nx * ny);
    const centre = (i) => [x0 + (i % nx + 0.5) * Q, y0 + (Math.floor(i / nx) + 0.5) * Q];
    const put = (bb, test, kind, ref) => {
      refs.push(ref);
      const a0 = Math.max(0, Math.floor((bb[0] - BODY - x0) / Q)), a1 = Math.min(nx - 1, Math.ceil((bb[2] + BODY - x0) / Q)), b0 = Math.max(0, Math.floor((bb[1] - BODY - y0) / Q)), b1 = Math.min(ny - 1, Math.ceil((bb[3] + BODY - y0) / Q));
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const i = b * nx + a; if (cell[i] === SOLID) continue; if (test(centre(i))) { cell[i] = kind; who[i] = refs.length; } }
    };
    const poly = (P, kind, ref) => { const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]); put([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], (p) => G.distToShape(p, P) < BODY - 1e-6, kind, ref); };
    const items = floor.items || [];
    for (const [w, shapes] of G.wallOutlines(floor)) for (const P of shapes) poly(P, w.weight === 'razor' ? RAZOR : SOLID, w.id);
    for (const f of floor.flows || []) if (f.pts.length > 1) for (const P of G.conduitShapes(f, floor.walls || [], items)) if (P.length > 2) poly(P, SOLID, f.id);
    for (const it of items) {
      if (it.type === 'mass' && it.pts && it.pts.length > 2) poly(it.pts, SOLID, it.id);
      const r = it.type === 'pipe' ? (it.d || 2) / 2 : it.type === 'drain' || it.type === 'source' ? (it.d || 3) / 2 : 0;
      if (r) put([it.x - r, it.y - r, it.x + r, it.y + r], (p) => Math.hypot(p[0] - it.x, p[1] - it.y) < r + BODY, SOLID, it.id);
      if (it.type === 'checkpoint') {
        const R = (it.d || 12) / 2, us = (it.entries || []).map((e) => [Math.cos(e * Math.PI / 180), Math.sin(e * Math.PI / 180)]);
        put([it.x - R - 2, it.y - R - 2, it.x + R + 2, it.y + R + 2], (p) => { const d = [p[0] - it.x, p[1] - it.y], L = Math.hypot(d[0], d[1]); return L > R - BODY && L < R + 2 + BODY && !us.some((u) => G.v.dot(d, u) > 0 && Math.abs(G.v.cross(d, u)) < 1.5 - BODY + 1e-6); }, SOLID, it.id);
      }
    }
    const at = (p) => { const a = Math.floor((p[0] - x0) / Q), b = Math.floor((p[1] - y0) / Q); return a < 0 || b < 0 || a >= nx || b >= ny ? -1 : b * nx + a; };
    return { cell, who, refs, nx, ny, centre, at };
  }

  function check(level) {
    const floors = level.floors || [], box = level.box || [0, 0, 32.5, 70], find = (type, is) => { for (let f = 0; f < floors.length; f++) for (const it of floors[f].items || []) if (it.type === type && (!is || is(it))) return { f, it }; return null; };
    const exit = () => { const e = find('zone', (it) => it.as === 'exit' && !it.to) || find('zone', (it) => it.as === 'exit'); return e && { f: e.f, it: { x: e.it.x + e.it.w / 2, y: e.it.y + e.it.h / 2 } }; }, S = find('start'), T = find('end') || exit(); if (!T) return null;
    const bad = (msg, blocks = []) => ({ ok: false, msg, legs: [], blocks });
    if (!S) return bad('There is an End but no Start: place a Start');
    const maps = floors.map((f) => raster(f, box)), N = maps[0].cell.length, nx = maps[0].nx, ny = maps[0].ny;
    const s = maps[0].at([S.it.x, S.it.y]), t = maps[0].at([T.it.x, T.it.y]);
    if (s < 0) return bad('Start lies outside the level', [{ floor: S.f, at: [S.it.x, S.it.y] }]);
    if (t < 0) return bad('End lies outside the level', [{ floor: T.f, at: [T.it.x, T.it.y] }]);
    const jumps = new Map(), jump = (a, b) => { if (!jumps.has(a)) jumps.set(a, []); jumps.get(a).push(b); }, lost = [];
    floors.forEach((f, i) => { for (const it of f.items || []) if (it.type === 'via') { const j = floors.findIndex((x) => x.id === it.to), c = maps[0].at([it.x, it.y]); if (j < 0) lost.push(it.to); else if (c >= 0) { jump(i * N + c, j * N + c); jump(j * N + c, i * N + c); } } });
    // cheapest way, solid cells being very dear: if it has to use some, those are where the level is blocked
    const dist = new Float64Array(N * floors.length).fill(Infinity), from = new Int32Array(N * floors.length).fill(-1), heap = [];
    const push = (d, i) => { let k = heap.length; heap.push([d, i]); while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= d) break; heap[k] = heap[p]; k = p; } heap[k] = [d, i]; };
    const pop = () => { const top = heap[0], x = heap.pop(); if (heap.length) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= x[0]) break; heap[k] = heap[c]; k = c; } heap[k] = x; } return top; };
    const start = S.f * N + s, goal = T.f * N + t, dear = [0, 1e6, 1e3];
    dist[start] = 0; push(0, start);
    while (heap.length) {
      const [d, i] = pop(); if (d > dist[i]) continue; if (i === goal) break;
      const f = Math.floor(i / N), c = i % N, a = c % nx, b = Math.floor(c / nx), cell = maps[f].cell;
      const go = (j, w) => { const nd = d + w + dear[maps[Math.floor(j / N)].cell[j % N]]; if (nd < dist[j]) { dist[j] = nd; from[j] = i; push(nd, j); } };
      for (let db = -1; db <= 1; db++) for (let da = -1; da <= 1; da++) {
        if ((!da && !db) || a + da < 0 || a + da >= nx || b + db < 0 || b + db >= ny) continue;
        if (da && db && (cell[c + da] || cell[c + db * nx])) continue;                      // no cutting corners
        go(i + db * nx + da, da && db ? Math.SQRT2 : 1);
      }
      for (const j of jumps.get(i) || []) go(j, 4);
    }
    const way = []; for (let i = goal; i >= 0; i = from[i]) way.push(i); way.reverse();
    const legs = [], blocks = []; let last = -1, inBlock = 0;
    for (const i of way) {
      const f = Math.floor(i / N), c = i % N, m = maps[f], k = m.cell[c];
      if (f !== last) { legs.push({ floor: f, pts: [] }); last = f; inBlock = 0; }
      legs[legs.length - 1].pts.push(m.centre(c));
      if (k && !inBlock) blocks.push({ floor: f, cells: [], refs: [], razor: true });
      if (k) { const b = blocks[blocks.length - 1]; b.cells.push(m.centre(c)); b.refs.push(m.refs[m.who[c] - 1]); if (k !== RAZOR) b.razor = false; }
      inBlock = k;
    }
    for (const b of blocks) { const k = b.cells.length >> 1; b.at = b.cells[k]; b.ref = b.refs[k]; delete b.cells; delete b.refs; }
    for (const l of legs) l.pts = pull(l.pts, maps[l.floor]);
    const real = blocks.filter((b) => !b.razor), note = lost.length ? ` (a via leads to ${lost[0] || 'nowhere'}, which does not exist)` : '';
    if (real.length) return { ok: false, msg: `No route from Start to End: blocked in ${real.length === 1 ? 'one place' : real.length + ' places'}${note}`, legs, blocks: real };
    if (blocks.length) return { ok: true, razor: true, msg: 'Start reaches End, but only by tunnelling through a razor wall', legs, blocks };
    return { ok: true, msg: 'Start reaches End' + (legs.length > 1 ? ', by way of ' + legs.map((l) => floors[l.floor].id).join(' → ') : ''), legs, blocks: [] };
  }
  // pull the way straight where nothing is in between (for drawing)
  function pull(P, m) {
    const kind = (p) => m.cell[m.at(p)], clear = (a, b) => { const n = Math.ceil(G.v.len(G.v.sub(b, a)) / (Q / 2)); for (let k = 0; k <= n; k++) if (kind([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n])) return false; return true; };
    const out = [P[0]]; let i = 0;
    while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 160); while (j > i + 1 && !clear(P[i], P[j])) j -= j - i > 12 ? 4 : 1; if (j <= i) j = i + 1; out.push(P[j]); i = j; }
    return out;
  }

  G.route = { check };
  if (typeof module !== 'undefined' && module.exports) module.exports = G;
})(typeof window !== 'undefined' ? window : globalThis);
