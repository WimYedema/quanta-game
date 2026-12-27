/* Quanta — the world and its levels. levels/world.json (docs/LEVEL_FORMAT.md) holds one world, everything in it, and the levels in the order of play. A
 * level is only a view on it: from which stop to which, its frame, and how it is played. Nothing in the world belongs to a level.
 *   await Q.levels.load() → [{ id, level }]     Q.levels.world(text), .parse(text) → a world, a level, or an error that says what is wrong
 *   Q.levels.view(world, id) → the world as that level sees it       Q.levels.put(world, id, level) → a new world, after the level was changed
 *   Q.levels.add, .grow, .drop, .near, .merge: see below
 *   Q.levels.text(level), .worldText(world) → the file: one element a line, so a change reads well on GitHub */
(function (root) {
  'use strict';
  const Q = root.Quanta = root.Quanta || {}, node = typeof module !== 'undefined' && module.exports;
  const one = (v) => (v && typeof v === 'object' ? (Array.isArray(v) ? '[' + v.map(one).join(', ') + ']' : '{ ' + Object.keys(v).filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ': ' + one(v[k])).join(', ') + ' }') : typeof v === 'number' ? String(Math.round(v * 1e6) / 1e6) : JSON.stringify(v));
  const list = (a, pad) => (a && a.length ? '[\n' + a.map((x) => pad + '  ' + one(x)).join(',\n') + '\n' + pad + ']' : '[]');
  // the settings of play, a field a line
  const playText = (play, pad) => '{\n' + Object.keys(play).filter((k) => play[k] !== undefined).map((k) => `${pad}  ${JSON.stringify(k)}: ${k === 'lines' ? list(play[k], pad + '  ') : one(play[k])}`).join(',\n') + `\n${pad}}`;
  const floorsText = (floors) => '[\n' + floors.map((f) => '    {\n' + Object.keys(f).map((k) => `      ${JSON.stringify(k)}: ${Array.isArray(f[k]) ? list(f[k], '      ') : one(f[k])}`).join(',\n') + '\n    }').join(',\n') + '\n  ]';
  function text(level) {
    const top = [], put = (k, s) => top.push(`  ${JSON.stringify(k)}: ${s}`);
    for (const k of Object.keys(level)) if (!['floors', 'play', 'id'].includes(k) && level[k] !== undefined) put(k, one(level[k]));
    if (level.play) put('play', playText(level.play, '  '));
    put('floors', floorsText(level.floors));
    return `{\n${top.join(',\n')}\n}\n`;
  }
  const worldText = (w) => `{\n  "format": ${one(w.format)},\n  "levels": [\n${w.levels.map((l) => '    {\n' + Object.keys(l).filter((k) => l[k] !== undefined).map((k) => `      ${JSON.stringify(k)}: ${k === 'play' ? playText(l[k], '      ') : one(l[k])}`).join(',\n') + '\n    }').join(',\n')}\n  ],\n  "floors": ${floorsText(w.floors)}\n}\n`;
  function parse(s) {
    const j = typeof s === 'string' ? JSON.parse(s) : s;
    if (!j || j.format !== 'quanta-grammar/1' || !Array.isArray(j.floors) || !j.floors.length) throw new Error('not a quanta-grammar/1 level');
    for (const f of j.floors) for (const k of ['walls', 'flows', 'items']) if (!Array.isArray(f[k])) f[k] = [];
    return j;
  }
  function world(s) {
    const w = typeof s === 'string' ? JSON.parse(s) : s;
    if (!w || !/^quanta-world\/[12]$/.test(w.format) || !Array.isArray(w.floors) || !Array.isArray(w.levels)) throw new Error('not a quanta-world/2 world');
    for (const f of w.floors) for (const k of KINDS) if (!Array.isArray(f[k])) f[k] = [];
    return w.format === 'quanta-world/1' ? upgrade(copy(w)) : w;
  }

  // ------------------------------------------------------------------ the world and the views on it
  const KINDS = ['walls', 'flows', 'currents', 'items'], copy = (x) => JSON.parse(JSON.stringify(x)), many = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
  const r6 = (v) => Math.round(v * 1e6) / 1e6 + 0, level = (w, id) => w.levels.find((l) => l.id === id), away = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);
  const moved = (e, x, y) => { const o = copy(e); if (o.pts) o.pts = o.pts.map((p) => [r6(p[0] + x), r6(p[1] + y)]); if (o.x != null) o.x = r6(o.x + x); if (o.y != null) o.y = r6(o.y + y); return o; };
  const refs = (l) => [l.from, l.to].concat(l.back || []).filter((e) => e && e.stop), isMark = (i) => i.type === 'start' || i.type === 'end';
  const stopOf = (w, id) => { for (const f of w.floors) { const s = f.items.find((i) => i.id === id && i.type === 'checkpoint'); if (s) return s; } return null; };
  const within = (c, p) => c.type === 'checkpoint' && Math.hypot(c.x - p.x, c.y - p.y) < (c.d || 12) / 2;

  /* The whole world as one level sees it: its start and its end are marked, and of every stop `shut` says which exits are closed (all but those
   * the level goes through) and `back` which let you in again once you have left. */
  function view(w, id) {
    const l = level(w, id); if (!l) throw new Error(`no level "${id}" in the world`);
    const floors = w.floors.map((f) => {
      const o = copy(f); if (!o.currents.length) delete o.currents;
      for (const s of o.items) if (s.type === 'checkpoint') { const of = (L) => L.filter((e) => e && e.stop === s.id).flatMap((e) => many(e.way)), open = of([l.from, l.to]), back = of(l.back || []), shut = (s.entries || []).filter((a) => !open.includes(a) && !back.includes(a)); if (shut.length) s.shut = shut; if (back.length) s.back = back; }
      const marks = [['from', 'start'], ['to', 'end']].flatMap(([end, type]) => { const e = l[end]; if (!e) return []; if (!e.stop) return (e.floor || w.floors[0].id) === f.id ? [{ id: type, type, x: e.x, y: e.y }] : []; const s = f.items.find((i) => i.id === e.stop); return s ? [{ id: type, type, x: s.x, y: s.y }] : []; });
      o.items = marks.concat(o.items); return o;
    });
    return parse({ format: 'quanta-grammar/1', name: l.name, box: l.box.slice(), sheets: w.levels.map((x) => x.box.slice()), play: copy(l.play || {}), floors });
  }

  // which exit a level goes through: the one it had, or the nearest to that; a new one takes one that is free
  function wayAt(w, l, s, end) {
    const E = s.entries || [], old = l[end] && l[end].stop === s.id ? l[end].way : null, used = w.levels.filter((x) => x !== l).flatMap(refs).concat(end === 'from' ? l.back || [] : []).filter((e) => e.stop === s.id).flatMap((e) => many(e.way)), want = old != null ? many(old)[0] : end === 'to' ? 90 : 270;
    if (old != null && many(old).every((a) => E.includes(a))) return old; const free = E.filter((a) => !used.includes(a)), of = free.length ? free : E; return of.length ? of.reduce((a, b) => (away(b, want) < away(a, want) ? b : a)) : want;
  }
  // Put a level back after it was changed: the world in it is the world now, and its marks say where it begins and ends.
  function put(w0, id, lv) {
    const w = copy(w0), l = level(w, id); if (!l) throw new Error(`no level "${id}" in the world`);
    const first = lv.floors[0].id, marks = {}; w.floors = lv.floors.map((f) => { const o = copy(f); for (const k of KINDS) o[k] = o[k] || []; for (const i of o.items) if (isMark(i)) marks[i.type] = { i, f: o }; o.items = o.items.filter((i) => !isMark(i)); for (const s of o.items) { delete s.shut; delete s.back; } const { walls, flows, currents, items, ...head } = o; return Object.assign(head, { walls, flows, currents, items }); });
    // a stop that is gone leaves its place behind
    for (const x of w.levels) { for (const end of ['from', 'to']) if (x[end] && x[end].stop && !stopOf(w, x[end].stop)) { const s = stopOf(w0, x[end].stop); if (s) x[end] = { x: s.x, y: s.y }; else delete x[end]; } if (x.back) { x.back = x.back.filter((e) => { const s = stopOf(w, e.stop); return s && many(e.way).every((a) => (s.entries || []).includes(a)); }); if (!x.back.length) delete x.back; } }
    for (const [end, type] of [['from', 'start'], ['to', 'end']]) {
      const m = marks[type]; if (!m) { delete l[end]; continue; } const s = m.f.items.find((c) => within(c, m.i));
      if (s && /^checkpoint-/.test(s.id)) { let n = 1; while (w.floors.some((f) => f.items.some((i) => i.id === 'stop-' + n))) n++; s.id = 'stop-' + n; }      // a chamber gets its name when a level begins or ends there
      l[end] = s ? { stop: s.id, way: wayAt(w, l, s, end) } : Object.assign({ x: m.i.x, y: m.i.y }, m.f.id !== first && { floor: m.f.id });
    }
    // the exits of the others: when one is turned, they turn along
    for (const x of w.levels) if (x !== l) for (const end of ['from', 'to']) if (x[end] && x[end].stop) x[end].way = wayAt(w, x, stopOf(w, x[end].stop), end);
    l.name = lv.name; l.box = lv.box.map(r6); l.play = copy(lv.play || {});
    const sorted = {}; for (const k of ['id', 'name', 'box', 'from', 'to', 'back', 'play'].concat(Object.keys(l))) if (l[k] !== undefined) sorted[k] = l[k]; w.levels[w.levels.indexOf(l)] = sorted;
    return w;
  }
  // a level on its own, drawn elsewhere, becomes a part of the world: it goes on from the last stop if it starts in a chamber, else it lies apart, above
  function add(w0, id, lv) {
    const w = copy(w0), last = w.levels[w.levels.length - 1], all = lv.floors.flatMap((f) => f.items), start = all.find((i) => i.type === 'start'), c = start && all.find((i) => within(i, start)), stop = c && last && last.to && last.to.stop ? stopOf(w, last.to.stop) : null;
    const [dx, dy] = stop ? [stop.x - c.x, stop.y - c.y] : [w.levels.length ? w.levels[0].box[0] - lv.box[0] : 0, w.levels.length ? Math.min(...w.levels.map((l) => l.box[1])) - 4 - lv.box[3] : 0], taken = new Set(w.floors.flatMap((f) => KINDS.flatMap((k) => (f[k] || []).map((e) => e.id))));
    const fresh = (n) => { let m = n; if (taken.has(m)) m = `${id}-${n}`; while (taken.has(m)) m += '-2'; taken.add(m); return m; }, floors = copy(w.floors);
    for (const f of lv.floors) {
      let g = floors.find((x) => x.id === f.id); if (!g) floors.push(g = { id: f.id, walls: [], flows: [], currents: [], items: [] });
      for (const k of KINDS) for (const e of f[k] || []) { if (stop && e === c) { const s = g.items.find((i) => i.id === stop.id); s.entries = [...new Set((s.entries || []).concat(e.entries || []))]; continue; } g[k].push(isMark(e) ? moved(e, dx, dy) : Object.assign(moved(e, dx, dy), { id: fresh(e.id) })); }
    }
    w.levels.push({ id }); const play = copy(lv.play || {}); for (const k of ['shots', 'lines']) if (play[k]) play[k] = play[k].map((x) => moved(x, dx, dy));
    return put(w, id, { name: lv.name, box: [lv.box[0] + dx, lv.box[1] + dy, lv.box[2] + dx, lv.box[3] + dy], play, floors });
  }
  // a new level that goes on from the stop of the last one: → { world, id }
  function grow(w0, name) {
    const w = copy(w0), last = w.levels[w.levels.length - 1], s = last && last.to && last.to.stop && stopOf(w, last.to.stop); let id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'level'; while (level(w, id)) id += '-2';
    const top = last ? last.box[1] : 0, l = { id, name, box: s ? [s.x - 16, s.y - 60, s.x + 16, s.y + 20] : [0, top - 74, 32, top - 4] };
    if (s) { const used = w.levels.flatMap(refs).filter((e) => e.stop === s.id).flatMap((e) => many(e.way)), free = (s.entries || []).filter((a) => !used.includes(a)), way = free.length ? free[0] : (many(last.to.way)[0] + 180) % 360; if (!free.length) s.entries = (s.entries || []).concat(way); l.from = { stop: s.id, way }; }
    l.play = { startState: (last && last.play && last.play.startState) || 'M', startMass: 18, needMass: Math.min(9, (last && last.play && last.play.needMass) || 9) }; w.levels.push(l); return { world: w, id };
  }
  // take a level out. The world stays as it is, but for an exit that only this level used and no current passes
  function drop(w0, id) {
    const w = copy(w0), l = level(w, id); w.levels = w.levels.filter((x) => x !== l); const used = w.levels.flatMap(refs);
    for (const e of refs(l)) { const s = stopOf(w, e.stop); if (!s) continue; s.entries = (s.entries || []).filter((a) => !many(e.way).includes(a) || used.some((u) => u.stop === s.id && many(u.way).includes(a)) || leads(w, s, a)); } return w;
  }
  function leads(w, s, a) { const r = (s.d || 12) / 2 + 1, p = [s.x + r * Math.cos(a * Math.PI / 180), s.y + r * Math.sin(a * Math.PI / 180)]; return w.floors.some((f) => f.items.includes(s) && f.currents.some((c) => c.pts.some((q, i) => i && gap(p, c.pts[i - 1], q) < 3))); }
  const gap = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], L = x * x + y * y, t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / L)) : 0; return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y); };
  /* What of the world can matter in a level, as text: its settings, and everything in its frame or so near that its charge is felt there. Two
   * worlds in which this is the same play the same there. */
  const REACH = 28;
  function near(w, id) {
    const l = level(w, id), b = l.box, hit = (e) => { const P = e.pts || [[e.x, e.y]], x = P.map((p) => p[0]), y = P.map((p) => p[1]); return Math.max(...x) > b[0] - REACH && Math.min(...x) < b[2] + REACH && Math.max(...y) > b[1] - REACH && Math.min(...y) < b[3] + REACH; };
    return JSON.stringify([Object.assign({}, l, { name: '' }), w.floors.map((f) => KINDS.map((k) => f[k].filter(hit)))]);
  }

  /* A world as it was written up to version 0.27: its elements said which levels they were in, and a stop did not know its exits. What you
   * changed in such a world, in your browser or in a file, comes along. */
  function upgrade(w) {
    for (const l of w.levels) for (const [end, type] of [['from', 'start'], ['to', 'end']]) if (!l[end]) for (const f of w.floors) { const m = f.items.find((i) => i.type === type && many(i.in).includes(l.id)); if (m) l[end] = Object.assign({ x: m.x, y: m.y }, f !== w.floors[0] && { floor: f.id }); }
    for (const f of w.floors) { f.items = f.items.filter((i) => !isMark(i)); for (const k of KINDS) for (const e of f[k]) { delete e.in; delete e.quiet; } for (const s of f.items) if (s.type === 'checkpoint') s.entries = [...new Set((s.entries || []).concat(w.levels.flatMap(refs).filter((e) => e.stop === s.id).flatMap((e) => many(e.way))))]; }
    w.levels = w.levels.map((l) => { const o = {}; for (const k of ['id', 'name', 'box', 'from', 'to', 'back', 'play']) if (l[k] !== undefined) o[k] = l[k]; return o; }); w.format = 'quanta-world/2'; return w;
  }

  /* The world changed in two places since `base`: mine (in the editor) and theirs (in the game). An element or a level that only one of them
   * changed goes that way; if both did, mine stays. → { world, both: [names] } */
  function merge(base, mine, theirs) {
    const both = [], eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), list = (b, m, t) => {
      const of = (l, id) => l.find((e) => e.id === id), out = []; for (const e of m) { const b0 = of(b, e.id), t0 = of(t, e.id); if (b0 && eq(b0, e)) { if (t0) out.push(t0); } else { if (b0 ? !eq(b0, t0) : t0) both.push(e.id); out.push(e); } }
      t.forEach((e, i) => { if (of(m, e.id)) return; const b0 = of(b, e.id); if (b0) { if (!eq(b0, e)) both.push(e.id); return; } const prev = i && out.findIndex((x) => x.id === t[i - 1].id); out.splice(prev >= 0 && i ? prev + 1 : out.length, 0, e); }); return out;
    };
    const F = (w, id) => w.floors.find((f) => f.id === id) || { walls: [], flows: [], currents: [], items: [] }, floors = [...new Set(mine.floors.concat(theirs.floors).map((f) => f.id))];
    const world = copy({ format: mine.format, levels: list(base.levels, mine.levels, theirs.levels), floors: floors.map((id) => Object.assign({ id }, ...KINDS.map((k) => ({ [k]: list(F(base, id)[k], F(mine, id)[k], F(theirs, id)[k]) })))) }); return { world, both };
  }

  async function load() {
    const r = await fetch('levels/world.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(`levels/world.json: ${r.status}`);
    const w = Q.levels.loaded = world(await r.text());
    return w.levels.map(({ id }) => { try { return { id, level: view(w, id) }; } catch (e) { console.error(e.message); return null; } }).filter(Boolean);
  }
  Q.levels = { load, parse, text, world, worldText, view, put, add, grow, drop, near, merge, loaded: null };
  if (node) module.exports = Q.levels;
})(typeof window !== 'undefined' ? window : globalThis);
