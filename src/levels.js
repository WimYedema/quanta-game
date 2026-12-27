/* Quanta — the world and its levels. levels/world.json (docs/LEVEL_FORMAT.md) holds one world, everything in it, and the levels in the order of play. A
 * level is only a view on it: from which stop to which, its frame, and how it is played. Nothing in the world belongs to a level.
 *   await Q.levels.load() → [{ id, level }]     Q.levels.world(text), .parse(text) → a world, a level, or an error that says what is wrong
 *   Q.levels.view(world, id) → the world as that level sees it       Q.levels.put(world, id, level) → a new world, after the level was changed
 *   Q.levels.view(world, null), .put(world, null, …) → the same without a level: all of the world, every exit open
 *   Q.levels.stretches(world) → what lies between the chambers; .cut, .make: levels of those; .add, .grow, .drop, .near, .merge: see below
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
    const l = id == null ? null : level(w, id); if (id != null && !l) throw new Error(`no level "${id}" in the world`);
    const floors = w.floors.map((f) => {
      const o = copy(f); if (!o.currents.length) delete o.currents; if (!l) return o;
      for (const s of o.items) if (s.type === 'checkpoint') { const of = (L) => L.filter((e) => e && e.stop === s.id).flatMap((e) => many(e.way)), open = of([l.from, l.to]), back = of(l.back || []), shut = (s.entries || []).filter((a) => !open.includes(a) && !back.includes(a)); if (shut.length) s.shut = shut; if (back.length) s.back = back; }
      const marks = [['from', 'start'], ['to', 'end']].flatMap(([end, type]) => { const e = l[end]; if (!e) return []; if (!e.stop) return (e.floor || w.floors[0].id) === f.id ? [{ id: type, type, x: e.x, y: e.y }] : []; const s = f.items.find((i) => i.id === e.stop); return s ? [{ id: type, type, x: s.x, y: s.y }] : []; });
      o.items = marks.concat(o.items); return o;
    });
    const sheets = w.levels.map((x) => x.box.slice()), head = l ? { name: l.name, box: l.box.slice(), sheets, play: copy(l.play || {}) } : { name: 'World', box: extent(w), sheets };
    return parse(Object.assign({ format: 'quanta-grammar/1' }, head, { floors }));
  }

  // all of the world: the frames, and the currents that no frame shows yet
  function extent(w) { const B = w.levels.map((l) => l.box).concat(w.floors.flatMap((f) => f.currents.filter((c) => c.pts.length > 1).map((c) => { const b = span(c.pts); return [b[0] - 13, b[1] - 13, b[2] + 13, b[3] + 13]; }))); return B.length ? [0, 1, 2, 3].map((k) => Math[k < 2 ? 'min' : 'max'](...B.map((b) => b[k]))) : [0, 0, 32, 70]; }

  // which exit a level goes through: the one it had, or the nearest to that; a new one takes one that is free
  function wayAt(w, l, s, end) {
    const E = s.entries || [], old = l[end] && l[end].stop === s.id ? l[end].way : null, used = w.levels.filter((x) => x !== l).flatMap(refs).concat(end === 'from' ? l.back || [] : []).filter((e) => e.stop === s.id).flatMap((e) => many(e.way)), want = old != null ? many(old)[0] : end === 'to' ? 90 : 270;
    if (old != null && many(old).every((a) => E.includes(a))) return old; const free = E.filter((a) => !used.includes(a)), of = free.length ? free : E; return of.length ? of.reduce((a, b) => (away(b, want) < away(a, want) ? b : a)) : want;
  }
  // a chamber gets its name when a level begins or ends there
  function named(w, s) { if (/^checkpoint-/.test(s.id)) { let n = 1; while (w.floors.some((f) => f.items.some((i) => i.id === 'stop-' + n))) n++; s.id = 'stop-' + n; } return s.id; }
  // Put a level back after it was changed: the world in it is the world now, and its marks say where it begins and ends.
  function put(w0, id, lv) {
    const w = copy(w0), l = id == null ? null : level(w, id); if (id != null && !l) throw new Error(`no level "${id}" in the world`);
    const first = lv.floors[0].id, marks = {}; w.floors = lv.floors.map((f) => { const o = copy(f); for (const k of KINDS) o[k] = o[k] || []; for (const i of o.items) if (isMark(i)) marks[i.type] = { i, f: o }; o.items = o.items.filter((i) => !isMark(i)); for (const s of o.items) { delete s.shut; delete s.back; } const { walls, flows, currents, items, ...head } = o; return Object.assign(head, { walls, flows, currents, items }); });
    // a stop that is gone leaves its place behind
    for (const x of w.levels) { for (const end of ['from', 'to']) if (x[end] && x[end].stop && !stopOf(w, x[end].stop)) { const s = stopOf(w0, x[end].stop); if (s) x[end] = { x: s.x, y: s.y }; else delete x[end]; } if (x.back) { x.back = x.back.filter((e) => { const s = stopOf(w, e.stop); return s && many(e.way).every((a) => (s.entries || []).includes(a)); }); if (!x.back.length) delete x.back; } }
    if (l) for (const [end, type] of [['from', 'start'], ['to', 'end']]) {
      const m = marks[type]; if (!m) { delete l[end]; continue; } const s = m.f.items.find((c) => within(c, m.i));
      if (s) named(w, s);
      l[end] = s ? { stop: s.id, way: wayAt(w, l, s, end) } : Object.assign({ x: m.i.x, y: m.i.y }, m.f.id !== first && { floor: m.f.id });
    }
    // the exits of the others: when one is turned, they turn along
    for (const x of w.levels) if (x !== l) for (const end of ['from', 'to']) if (x[end] && x[end].stop) x[end].way = wayAt(w, x, stopOf(w, x[end].stop), end);
    if (!l) return w;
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
    const w = copy(w0), last = w.levels[w.levels.length - 1], s = last && last.to && last.to.stop && stopOf(w, last.to.stop), l = fresh(w, name);
    const top = last ? last.box[1] : 0; l.box = s ? [s.x - 16, s.y - 60, s.x + 16, s.y + 20] : [0, top - 74, 32, top - 4];
    if (s) { const used = w.levels.flatMap(refs).filter((e) => e.stop === s.id).flatMap((e) => many(e.way)), free = (s.entries || []).filter((a) => !used.includes(a)), way = free.length ? free[0] : (many(last.to.way)[0] + 180) % 360; if (!free.length) s.entries = (s.entries || []).concat(way); l.from = { stop: s.id, way }; }
    l.play = played(last); w.levels.push(l); return { world: w, id: l.id };
  }
  /* What lies between the chambers: a stretch for each current that begins and ends in a chamber or in the open (a branch, which leaves another current
   * or joins one, is none). → [{ current, pts, from: { stop, way } | { x, y }, to, level: the id of the level that goes that way, or null }], in the
   * order of the route: each after the one that ends where it begins. */
  function stretches(w) {
    const out = [], end = (f, c, last) => {
      const P = last ? c.pts.slice().reverse() : c.pts, s = f.items.find((i) => i.type === 'checkpoint' && Math.hypot(i.x - P[0][0], i.y - P[0][1]) < (i.d || 12) / 2 + 1); if (!s) return { x: P[0][0], y: P[0][1] };
      // where it passes the ring for the last time: the exit nearest to that
      const r = (s.d || 12) / 2; for (let i = P.length - 1; i > 0; i--) { const [a, b] = [P[i - 1], P[i]]; if (Math.hypot(b[0] - s.x, b[1] - s.y) < r) return null; let lo = 0, hi = 1; const at = (t) => [a[0] + (b[0] - a[0]) * t - s.x, a[1] + (b[1] - a[1]) * t - s.y]; if (Math.hypot(...at(0)) >= r) continue; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (Math.hypot(...at(m)) < r) lo = m; else hi = m; } const q = at(hi), dir = Math.atan2(q[1], q[0]) * 180 / Math.PI, way = (s.entries || []).filter((e) => away(e, dir) < 30).sort((x, y) => away(x, dir) - away(y, dir))[0]; return way == null ? null : { stop: s.id, way }; } return null;
    };
    for (const f of w.floors) for (const c of f.currents) { if (c.pts.length < 2) continue; const from = end(f, c, false), to = end(f, c, true), side = (e) => !e.stop && f.currents.some((o) => o !== c && o.pts.some((q, i) => i && gap([e.x, e.y], o.pts[i - 1], q) < 2)); if (!from || !to || side(from) || side(to)) continue; const s = { current: c.id, floor: f.id, pts: c.pts, from, to }, l = w.levels.find((x) => goes(x, s)); s.level = l ? l.id : null; out.push(s); }
    const sorted = [], next = (s) => { if (sorted.includes(s)) return; sorted.push(s); if (s.to.stop) out.filter((x) => x.from.stop === s.to.stop).forEach(next); };
    out.filter((s) => !s.from.stop || !out.some((x) => x !== s && x.to.stop === s.from.stop)).forEach(next); out.forEach(next); return sorted;
  }
  const meets = (a, b) => !!a && !!b && (a.stop || b.stop ? a.stop === b.stop && many(a.way).some((x) => many(b.way).includes(x)) : Math.hypot(a.x - b.x, a.y - b.y) < 12), goes = (l, s) => meets(l.from, s.from) && meets(l.to, s.to);
  const span = (P) => { const x = P.map((p) => p[0]), y = P.map((p) => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
  // a frame round a stretch: room on all sides, and at least as wide as the first level
  const frame = (P) => { const b = span(P), side = Math.max(13, (32 - b[2] + b[0]) / 2); return [b[0] - side, b[1] - 20, b[2] + side, b[3] + 20].map((v) => Math.round(v * 2) / 2); };
  /* A level of a stretch: → { world, id }. It goes on in the charge in which the level before it arrives, and gets a time window that fits its
   * length; its way to win is still to be found. It comes after the level that ends where it begins, or before the one that begins where it ends. */
  function make(w0, current, name) {
    const w = copy(w0), s = stretches(w).find((x) => x.current === current); if (!s) throw new Error('this current does not run from one place to another');
    if (s.level) return { world: w, id: s.level };
    for (const e of [s.from, s.to]) if (e.stop) e.stop = named(w, stopOf(w, e.stop)); else if (s.floor !== w.floors[0].id) e.floor = s.floor;
    // in the open, a level begins and ends where the current has hold of the swarm
    const L = s.pts.reduce((a, p, i) => a + (i ? Math.hypot(p[0] - s.pts[i - 1][0], p[1] - s.pts[i - 1][1]) : 0), 0), before = s.from.stop && w.levels.find((l) => l.to && l.to.stop === s.from.stop), after = s.to.stop && w.levels.find((l) => l.from && l.from.stop === s.to.stop), i = before ? w.levels.indexOf(before) + 1 : after ? w.levels.indexOf(after) : w.levels.length;
    if (!s.from.stop) { const [a, b] = s.pts, d = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.min(4, d / 2) / d; s.from.x = r6(Math.round((a[0] + (b[0] - a[0]) * k) * 2) / 2); s.from.y = r6(Math.round((a[1] + (b[1] - a[1]) * k) * 2) / 2); }
    const l = Object.assign(fresh(w, name || 'Level ' + (w.levels.length + 1)), { box: frame(s.pts), from: s.from, to: s.to, play: Object.assign(played(before || w.levels[i - 1]), { window: Math.max(5, Math.ceil(L / 16)) }) }); w.levels.splice(i, 0, l); return { world: w, id: l.id };
  }
  function fresh(w, name) { let id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'level'; while (level(w, id)) id += '-2'; return { id, name }; }
  // how a level after this one is played: as many particles, in the charge in which it ends
  const played = (l) => { const p = (l && l.play) || {}, plan = p.plan || []; return { startState: plan.length ? plan[plan.length - 1][1] : p.startState || 'M', startMass: 18, needMass: Math.min(9, p.needMass || 9) }; };
  /* A chamber was put on a tunnel, and its current became two (before, after: their ids). The levels that went that way end there now, and
   * what is left of each becomes a level of its own, so the way still goes on. → { world, made: [ids] } */
  function cut(w0, stop, before, after) {
    const w = copy(w0), at = stopOf(w, stop); if (at) named(w, at); const S = stretches(w), a = S.find((s) => s.current === before), b = S.find((s) => s.current === after), made = []; if (!at || !a || !b) return { world: w, made };
    for (const l of w.levels.filter((x) => meets(x.from, a.from) && meets(x.to, b.to))) {
      const id = at.id, part = (s) => { const f = frame(s.pts); return [l.box[0], Math.max(l.box[1], f[1]), l.box[2], Math.min(l.box[3], f[3])]; }, name = (() => { let n = 2; while (w.levels.some((x) => x.name === `${l.name} ${n}`)) n++; return `${l.name} ${n}`; })(), box = l.box.slice();
      const rest = Object.assign(fresh(w, name), { box: part(b), from: { stop: id, way: b.from.way }, to: l.to }, l.back && { back: copy(l.back) }, { play: Object.assign(played(l), { window: Math.max(4, Math.ceil(l.play && l.play.window ? l.play.window / 2 + 1 : 4)) }) });
      l.box = part(a); if (l.box[3] - l.box[1] < 20) l.box = box; l.to = { stop: id, way: a.to.way }; w.levels.splice(w.levels.indexOf(l) + 1, 0, rest); made.push(rest.id);
    }
    return { world: w, made };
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
  Q.levels = { load, parse, text, world, worldText, view, put, extent, stretches, make, cut, add, grow, drop, near, merge, loaded: null };
  if (node) module.exports = Q.levels;
})(typeof window !== 'undefined' ? window : globalThis);
