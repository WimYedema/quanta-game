/* Quanta — from a level file (quanta-grammar/1) to a level the game can run, and back to text.
 * The file is in grid units; the game runs in pixels, U to a g. Zones, gates, cargo and currents go through the builder
 * (src/builder.js), whose ITEMS also describe their fields for the editor. Walls and black mass become rectangles where they
 * are rectangles, polygons otherwise.
 *   G.play.read(level)      → a level for sim.js, with `unplayed`: the kinds of elements the engine does not know yet
 *   G.play.text(id, level)  → the contents of levels/<id>.js: one element a line, so a change reads well as a diff
 *   G.play.parse(text)      → the level in such a file (or in plain JSON) */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const G = root.QuantaGrammar || (node ? require('./geometry.js') : null), B = node ? require('../builder.js') : root.Quanta.builder;
  const U = 20, px = (g) => Math.round(g * U * 1000) / 1000;
  const LENGTHS = new Set(['x', 'y', 'w', 'h', 'r', 'reach']);    // the builder's fields that are lengths: in g in a file
  const PAIR = { P: 'plus', M: 'minus' };

  // the kinds of zone, and their fields as the builder has them. A membrane is a door that is part of no wall.
  const ZONES = ['field', 'current', 'magnet', 'radiation', 'drain', 'source', 'switch', 'gate', 'resonator', 'membrane', 'exit'];
  const FILTERS = B.FILTER_OPTIONS.filter((o) => o[0] !== 'none');
  const fieldsOf = (as) => (as === 'membrane' ? [{ k: 'filter', l: 'lets through', t: 'sel', d: 'plus', o: FILTERS }] : B.ITEMS[as].fields.filter((f) => !['x', 'y', 'w', 'h'].includes(f.k)));
  const labelOf = (as) => (as === 'membrane' ? 'Membrane (a door for some particles)' : B.ITEMS[as].label);

  function rectOf(P) {                                             // [x, y, w, h] if a polygon is an upright rectangle
    const Q = P.filter((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length]; return Math.abs(G.v.cross(G.v.sub(p, a), G.v.sub(b, p))) > 1e-9; });
    if (Q.length !== 4 || !Q.every((p, i) => { const b = Q[(i + 1) % 4]; return Math.abs(p[0] - b[0]) < 1e-9 || Math.abs(p[1] - b[1]) < 1e-9; })) return null;
    const xs = Q.map((p) => p[0]), ys = Q.map((p) => p[1]), x = Math.min(...xs), y = Math.min(...ys); return [x, y, Math.max(...xs) - x, Math.max(...ys) - y];
  }
  const circle = (x, y, r, n = 20) => Array.from({ length: n }, (_, k) => [x + r * Math.cos(k * 2 * Math.PI / n), y + r * Math.sin(k * 2 * Math.PI / n)]);

  function read(level) {
    const fl = level.floors.find((f) => (f.items || []).some((i) => i.type === 'start')) || level.floors[0], play = level.play || {};
    const [x0, y0, x1, y1] = level.box || [0, 0, 32.5, 70], items = fl.items || [], unplayed = new Set(), spec = [], solids = [];
    const X = (g) => px(g - x0), Y = (g) => px(g - y0);
    if (level.floors.length > 1) unplayed.add('other floors');
    const solid = (P, extra) => { const q = P.map((p) => [X(p[0]), Y(p[1])]), r = rectOf(q); if (r) solids.push(Object.assign({ x: r[0], y: r[1], w: r[2], h: r[3] }, extra)); else { const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]), x = Math.min(...xs), y = Math.min(...ys); solids.push(Object.assign({ x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, poly: q }, extra)); } };

    for (const [w, shapes] of G.wallOutlines(fl)) for (const P of shapes) solid(P, B.plate({ charge: PAIR[w.charge], flips: w.flips }));
    for (const c of fl.currents || []) if (c.pts.length > 1) {
      const p = c.pts.map((q) => [X(q[0]), Y(q[1])]), n = p.length, s = { type: 'stream', x1: p[0][0], y1: p[0][1], x2: p[n - 1][0], y2: p[n - 1][1], via: p.slice(1, -1), width: px(c.width || 9), speed: px(c.speed || 8), round: px(c.round == null ? 7 : c.round) };
      for (const k of ['for', 'other', 'gate', 'when']) if (c[k] != null) s[k] = c[k];
      spec.push(s);
    }
    for (const f of fl.flows || []) if (f.pts.length > 1) {        // conduits are solid; an open stretch holds back its own charge
      for (const P of G.conduitShapes(f, fl.walls || [], items)) if (P.length > 2) solid(P);
      if (f.colour === 'A') { unplayed.add('alternating flows'); continue; }
      if (!f.dead) f.pts.slice(1).forEach((b, i) => { if ((f.conduit || [])[i] === 'none') { const a = f.pts[i], n = G.v.mul(G.v.rnorm(G.v.unit(G.v.sub(b, a))), (f.side || 1) * G.flowWidths(f)[i]); solid([a, b, G.v.add(b, n), G.v.add(a, n)], { kind: 'membrane', filter: { kind: PAIR[f.colour] || 'plus', mode: 'block' } }); } });
    }
    let start = null, end = null;
    for (const it of items) {
      const at = { x: X(it.x), y: Y(it.y) };
      if (it.type === 'zone') {
        const s = Object.assign({}, it, { type: it.as }); for (const k of LENGTHS) if (typeof s[k] === 'number') s[k] = px(s[k]); Object.assign(s, at);
        if (it.as === 'gate') s.id = it.gate || 'a'; else if (it.as === 'switch' || it.as === 'resonator') s.id = it.moves || 'a';
        if (it.as === 'membrane') { spec.push({ type: 'vwall', x: s.x + s.w / 2, y: s.y, w: s.w, h: s.h, filter: it.filter || 'plus' }); continue; }
        if (ZONES.includes(it.as)) spec.push(s); else unplayed.add(String(it.as));
      } else if (it.type === 'cargo' || it.type === 'core' || it.type === 'stone') {
        const s = Object.assign({}, it, it.r ? { r: px(it.r) } : {}, at); if (it.type === 'stone') { s.type = 'cargo'; s.q = 0; } else if (it.type === 'cargo' && it.q == null) s.q = it.charge === 'M' ? -2 : 2;
        spec.push(s);
      } else if (it.type === 'mass') { if (it.pts && it.pts.length > 2) solid(it.pts, B.plate({ charge: PAIR[it.charge], flips: it.flips })); }
      else if (it.type === 'pipe') solid(circle(it.x, it.y, (it.d || 2) / 2));
      else if (it.type === 'drain' || it.type === 'source') {     // a round grate: the square inside it swallows, the square round it gives
        const k = (it.d || 3) * (it.type === 'drain' ? 0.35 : 1), q = { x: X(it.x - k), y: Y(it.y - k), w: px(2 * k), h: px(2 * k) };
        spec.push(it.type === 'drain' ? Object.assign({ type: 'drain' }, q) : Object.assign({ type: 'source', feeds: it.colour || 'P' }, q));
      } else if (it.type === 'emitter') spec.push({ type: 'radiation', x: X(it.x - 7), y: Y(it.y - 7), w: px(14), h: px(14) });
      else if (it.type === 'checkpoint') ringOf(it).forEach((P) => solid(P));
      else if (it.type === 'start') start = at; else if (it.type === 'end') end = at;
      else if (!['text', 'grate'].includes(it.type)) unplayed.add(it.type);
    }
    if (end && !spec.some((s) => s.type === 'exit')) spec.push({ type: 'exit', x: end.x - 52, y: end.y - 52, w: 104, h: 104 });
    const L = B.compile({
      name: level.name, hint: play.hint, states: play.states || ['P', 'M', 'D'], startState: play.startState || 'P', startMass: play.startMass || 22, needMass: play.needMass != null ? play.needMass : 10,
      width: px(x1 - x0), length: px(y1 - y0), minLength: 480, startX: start ? start.x : px((x1 - x0) / 2), startY: start ? start.y : px(y1 - y0) - 80, lines: play.lines, items: spec,
    });
    L.walls.push(...solids); L.unplayed = [...unplayed];
    if (play.plan) L.hintPlan = play.plan;
    for (const k of ['checkpoint', 'hidden']) if (play[k]) L[k] = true;
    return L;
  }
  // a checkpoint's wall: the ring between its openings, in pieces short enough to be plain shapes
  function ringOf(it) {
    const r = (it.d || 12) / 2, out = [], n = 48, open = (a) => (it.entries || []).some((e) => { const d = Math.abs(((a * 180 / Math.PI - e) % 360 + 540) % 360 - 180); return r * Math.sin(Math.min(90, d) * Math.PI / 180) < 1.5 && d < 90; });
    for (let k = 0; k < n; k++) { const a = k * 2 * Math.PI / n, b = (k + 1) * 2 * Math.PI / n; if (open(a) || open(b)) continue; const p = (R, t) => [it.x + R * Math.cos(t), it.y + R * Math.sin(t)]; out.push([p(r, a), p(r + 2, a), p(r + 2, b), p(r, b)]); }
    return out;
  }

  // ------------------------------------------------------------------ files
  const one = (v) => (v && typeof v === 'object' ? (Array.isArray(v) ? '[' + v.map(one).join(', ') + ']' : '{ ' + Object.keys(v).filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ': ' + one(v[k])).join(', ') + ' }') : typeof v === 'number' ? String(Math.round(v * 1e6) / 1e6) : JSON.stringify(v));
  const list = (a, pad) => (a && a.length ? '[\n' + a.map((x) => pad + '  ' + one(x)).join(',\n') + '\n' + pad + ']' : '[]');
  function text(id, level) {
    const top = [], put = (k, s) => top.push(`  ${JSON.stringify(k)}: ${s}`);
    for (const k of Object.keys(level)) if (!['floors', 'play', 'id'].includes(k) && level[k] !== undefined) put(k, one(level[k]));
    if (level.play) put('play', '{\n' + Object.keys(level.play).filter((k) => level.play[k] !== undefined).map((k) => `    ${JSON.stringify(k)}: ${k === 'lines' ? list(level.play[k], '    ') : one(level.play[k])}`).join(',\n') + '\n  }');
    put('floors', '[\n' + level.floors.map((f) => '    {\n' + Object.keys(f).map((k) => `      ${JSON.stringify(k)}: ${Array.isArray(f[k]) ? list(f[k], '      ') : one(f[k])}`).join(',\n') + '\n    }').join(',\n') + '\n  ]');
    return `QuantaLevels.add(${JSON.stringify(id)}, {\n${top.join(',\n')}\n});\n`;
  }
  function parse(s) {
    const m = /^\s*QuantaLevels\.add\(\s*("(?:[^"\\]|\\.)*")\s*,([\s\S]*)\);?\s*$/.exec(s), j = JSON.parse(m ? m[2] : s);
    if (!j || j.format !== 'quanta-grammar/1' || !Array.isArray(j.floors) || !j.floors.length) throw new Error('not a quanta-grammar/1 level');
    if (m) j.id = JSON.parse(m[1]);
    for (const f of j.floors) for (const k of ['walls', 'flows', 'items']) if (!Array.isArray(f[k])) f[k] = [];
    return j;
  }

  G.play = { U, read, text, parse, ZONES, fieldsOf, labelOf };
  if (node) module.exports = G;
})(typeof window !== 'undefined' ? window : globalThis);
