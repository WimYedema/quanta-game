/* Quanta — the world and its levels. levels/world.json holds one world (docs/LEVEL_FORMAT.md): its elements, each saying which levels it is
 * in, and the levels in the order of play. A level is a view on it, cut out and moved so that its box begins at 0, 0.
 *   await Q.levels.load() → [{ id, level }]     Q.levels.world(text), .parse(text) → a world, a level, or an error that says what is wrong
 *   Q.levels.view(world, id) → that level       Q.levels.put(world, id, level) → a new world with that level changed, or added
 *   both with { world: true }: the level in the world's own places, with all floors (for the editor)
 *   Q.levels.share, .grow, .drop, .merge: see below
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
    if (!w || w.format !== 'quanta-world/1' || !Array.isArray(w.floors) || !Array.isArray(w.levels)) throw new Error('not a quanta-world/1 world');
    for (const f of w.floors) for (const k of KINDS) if (!Array.isArray(f[k])) f[k] = [];
    return w;
  }

  // ------------------------------------------------------------------ the world and the views on it
  const KINDS = ['walls', 'flows', 'currents', 'items'], copy = (x) => JSON.parse(JSON.stringify(x)), many = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]), few = (a) => (a.length === 1 ? a[0] : a);
  const r6 = (v) => Math.round(v * 1e6) / 1e6 + 0, level = (w, id) => w.levels.find((l) => l.id === id), acts = (e, id) => many(e.in).includes(id), seen = (e, id) => many(e.quiet).includes(id);
  // an element, or a level's settings, moved
  const moved = (e, x, y) => { const o = copy(e); if (o.pts) o.pts = o.pts.map((p) => [r6(p[0] + x), r6(p[1] + y)]); if (o.x != null) o.x = r6(o.x + x); if (o.y != null) o.y = r6(o.y + y); return o; };
  const movedPlay = (p, x, y) => { const o = copy(p); for (const k of ['shots', 'lines']) if (o[k]) o[k] = o[k].map((l) => moved(l, x, y)); return o; };
  const hush = (c) => (c || []).map(() => 'both');               // a flow that is only seen has its walls all round, so it does not act
  const refs = (l) => [l.from, l.to].concat(l.back || []).filter(Boolean);      // the stops a level names
  const stopOf = (w, id) => { for (const f of w.floors) { const s = f.items.find((i) => i.id === id && i.type === 'checkpoint'); if (s) return { f, s }; } return null; };

  function view(w, id, o = {}) {
    const l = level(w, id); if (!l) throw new Error(`no level "${id}" in the world`);
    const [bx, by, x1, y1] = l.box, [x0, y0] = o.world ? [0, 0] : [bx, by], floors = w.floors.map((f) => {
      const o = { id: f.id }, head = [], pick = (k) => f[k].filter((e) => acts(e, id) || seen(e, id)).map((e) => { const { in: _in, quiet: _quiet, ...own } = moved(e, -x0, -y0); if (!acts(e, id) && own.conduit) own.conduit = hush(own.conduit); return own; });
      for (const k of KINDS) o[k] = pick(k);
      const chamber = (id, ways) => { const { in: _in, entry, count, ...s } = moved(stopOf(w, id).s, -x0, -y0); return Object.assign(s, { entries: ways }, entry !== undefined && { entry }, count !== undefined && { count }); };
      const mark = (type) => o.items.filter((i) => i.type === type), marks = { start: mark('start'), end: mark('end') }; o.items = o.items.filter((i) => i.type !== 'start' && i.type !== 'end');
      for (const [end, type] of [['from', 'start'], ['to', 'end']]) {
        const at = l[end] && stopOf(w, l[end].stop), here = at && at.f === f; let stop = null;
        if (here) stop = chamber(l[end].stop, refs(l).filter((e) => e.stop === l[end].stop && (e === l[end] || (l.back || []).includes(e))).flatMap((e) => many(e.way)));
        const m = marks[type].length ? marks[type] : here ? [{ id: type, type, x: stop.x, y: stop.y }] : [];
        head.push(...(type === 'start' ? m : []), ...(stop ? [stop] : []), ...(type === 'end' ? m : []));
      }
      for (const e of l.back || []) { const at = stopOf(w, e.stop); if (at && at.f === f && !head.some((i) => i.id === e.stop)) head.push(chamber(e.stop, many(e.way))); }      // an earlier stop that a tunnel leads back to
      o.items = head.concat(o.items); if (!o.currents.length) delete o.currents; return o;
    });
    const used = floors.filter((f, i) => o.world || i === 0 || KINDS.some((k) => (f[k] || []).length) || floors.some((g) => g.items.some((it) => it.type === 'via' && it.to === f.id)));
    return parse({ format: 'quanta-grammar/1', name: l.name, box: [r6(bx - x0), r6(by - y0), r6(x1 - x0), r6(y1 - y0)], play: movedPlay(l.play || {}, -x0, -y0), floors: used });
  }

  /* Put a level back after it was changed on its own. Its own elements take their old places in the file. What it shares changes for the
   * other levels too; a new level goes on from the stop of the last one if it starts in a chamber, else it lies apart, above. */
  function put(w0, id, lv, o = {}) {
    const w = copy(w0), known = level(w, id), was = known && view(w, id, o), last = w.levels[w.levels.length - 1];
    const within = (c, p) => c.type === 'checkpoint' && p && Math.hypot(c.x - p.x, c.y - p.y) < (c.d || 12) / 2;
    const ends = [['from', 'start'], ['to', 'end']].map(([end, type]) => { for (const f of lv.floors) { const mark = f.items.find((i) => i.type === type); if (mark) return { end, mark, f, stop: f.items.find((c) => within(c, mark)) || null }; } return { end, stop: null }; });
    let x0, y0;
    if (o.world) x0 = y0 = 0; else if (known) [x0, y0] = [known.box[0] - lv.box[0], known.box[1] - lv.box[1]];
    else {
      const on = ends[0].stop && last && last.to && stopOf(w, last.to.stop);
      if (on) [x0, y0] = [on.s.x - ends[0].stop.x, on.s.y - ends[0].stop.y]; else [x0, y0] = [-lv.box[0], (w.levels.length ? Math.min(...w.levels.map((l) => l.box[1])) - 4 : 0) - lv.box[3]];
    }
    const l = known || { id }, back = l.back || []; l.name = lv.name; l.box = [lv.box[0] + x0, lv.box[1] + y0, lv.box[2] + x0, lv.box[3] + y0].map(r6); delete l.from; delete l.to;
    if (known) { const old = level(w0, id); if (old.from) l.from = old.from; if (old.to) l.to = old.to; } else w.levels.push(l);
    const play = movedPlay(lv.play || {}, x0, y0); delete l.play; l.play = play;

    for (const f of lv.floors) if (!w.floors.some((g) => g.id === f.id)) w.floors.push({ id: f.id, walls: [], flows: [], currents: [], items: [] });
    const taken = new Set(w.floors.flatMap((f) => KINDS.flatMap((k) => f[k].filter((e) => !acts(e, id) && !seen(e, id)).map((e) => e.id)))), fresh = (n) => { let m = n; if (taken.has(m)) m = `${id}-${n}`; while (taken.has(m)) m += '-2'; taken.add(m); return m; };
    // the two chambers: the stop it had there, else the last level's stop, else a new one
    const done = new Set();
    for (const { end, stop, mark, f } of ends) {
      const prev = l[end]; delete l[end]; if (!stop) continue; done.add(stop); if (Math.hypot(stop.x - mark.x, stop.y - mark.y) < 1e-6) done.add(mark);
      const here = moved(stop, x0, y0), at = prev && (!o.world || stop.id === prev.stop) ? stopOf(w, prev.stop) : w.floors.flatMap((g) => g.items.filter((s) => s.type === 'checkpoint' && !s.in && Math.hypot(s.x - here.x, s.y - here.y) < 1e-6).map((s) => ({ f: g, s })))[0] || (!known && end === 'from' && last && last.to ? stopOf(w, last.to.stop) : null), { entries, ...s } = here; let sid;
      if (at) { sid = at.s.id; const own = at.s.in; for (const k of Object.keys(at.s)) delete at.s[k]; Object.assign(at.s, s, { id: sid }, own !== undefined && { in: own }); }
      else { sid = fresh(/^stop-/.test(stop.id) ? stop.id : 'stop-' + (w.levels.indexOf(l) + (end === 'to' ? 1 : 0))); w.floors.find((g) => g.id === f.id).items.push(Object.assign(s, { id: sid })); }
      const returns = back.filter((e) => e.stop === sid).flatMap((e) => many(e.way)), ways = (entries || []).filter((a) => !returns.includes(a));      // its other openings are where a tunnel comes back
      l[end] = { stop: sid, way: few(ways.length ? ways : [end === 'to' ? 90 : 270]) };
    }
    l.back = back.filter((e) => {
      const c = lv.floors.flatMap((f) => f.items).find((i) => i.id === e.stop && i.type === 'checkpoint'); if (!c) return false; if (done.has(c)) return many(e.way).every((a) => c.entries.includes(a));
      done.add(c); const { entries, ...s } = moved(c, x0, y0), at = stopOf(w, e.stop).s; Object.assign(at, s); e.way = few(entries); return true;
    });
    if (!l.back.length) delete l.back;
    const order = ['id', 'name', 'box', 'from', 'to', 'back', 'play'], sorted = {}; for (const k of order.concat(Object.keys(l))) if (l[k] !== undefined) sorted[k] = l[k]; w.levels[w.levels.indexOf(l)] = sorted;
    const stops = new Set(w.levels.flatMap(refs).map((x) => x.stop));

    for (const g of w.floors) for (const k of KINDS) {
      const f = lv.floors.find((x) => x.id === g.id), now = f ? (f[k] || []).filter((e) => !done.has(e) && !(o.world && k === 'items' && e.type === 'checkpoint' && stops.has(e.id))) : [], f0 = was && was.floors.find((x) => x.id === g.id), before = new Map(((f0 && f0[k]) || []).map((e) => [e.id, e]));
      const isStop = (e) => k === 'items' && e.type === 'checkpoint' && stops.has(e.id), own = (e) => !isStop(e) && few(many(e.in)) === id && !many(e.quiet).length, share = (e) => !isStop(e) && !own(e) && (acts(e, id) || seen(e, id));
      const shared = new Map(g[k].filter(share).map((e) => [e.id, e])), mine = [];
      for (const e of now) {
        const s = shared.get(e.id); if (!s) { mine.push(Object.assign(moved(e, x0, y0), { id: fresh(e.id), in: id })); continue; }
        shared.delete(e.id); const b = before.get(e.id); if (b && JSON.stringify(b) === JSON.stringify(e)) continue;
        const n = moved(e, x0, y0); if (!acts(s, id) && s.conduit) { if (n.pts.length !== s.pts.length) throw new Error(`"${e.id}" is only seen in this level: change its parts in ${level(w, many(s.in)[0]).name}, where it acts`); n.conduit = s.conduit; }
        const tags = { in: s.in, quiet: s.quiet }; for (const q of Object.keys(s)) delete s[q]; Object.assign(s, n, { in: tags.in }, tags.quiet !== undefined && { quiet: tags.quiet });
      }
      for (const s of shared.values()) for (const t of ['in', 'quiet']) if (s[t]) { const rest = many(s[t]).filter((x) => x !== id); if (rest.length) s[t] = few(rest); else delete s[t]; }      // no longer in this level
      const out = []; let slot = -1; for (const e of g[k]) { if (own(e)) { if (mine.length) out.push(mine.shift()); slot = out.length; } else if (isStop(e) || e.in || e.quiet || !(k === 'items' && e.type === 'checkpoint')) out.push(e); }
      out.splice(slot < 0 ? out.length : slot, 0, ...mine); g[k] = out;
    }
    if (o.world) w.floors = w.floors.filter((g, i) => i === 0 || lv.floors.some((f) => f.id === g.id) || KINDS.some((k) => g[k].length));
    return w;
  }

  // whether an element takes part in a level ('in'), is only seen there ('quiet'), or neither ('')
  function share(w0, eid, id, how) {
    const w = copy(w0), e = w.floors.flatMap((f) => KINDS.flatMap((k) => f[k])).find((x) => x.id === eid); if (!e) return w;
    for (const t of ['in', 'quiet']) { const l = many(e[t]).filter((x) => x !== id).concat(t === how ? [id] : []), rest = w.levels.map((x) => x.id).filter((x) => l.includes(x)); if (rest.length) e[t] = few(rest); else delete e[t]; }
    if (!e.in) throw new Error('It has to take part in at least one level.'); return w;
  }
  // a new level that goes on from the stop of the last one: → { world, id }
  function grow(w0, name) {
    const w = copy(w0), last = w.levels[w.levels.length - 1], at = last && last.to && stopOf(w, last.to.stop); let id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'level'; while (level(w, id)) id += '-2';
    const top = last ? last.box[1] : 0, l = { id, name, box: at ? [at.s.x - 16, at.s.y - 60, at.s.x + 16, at.s.y + 20] : [0, top - 74, 32, top - 4] };
    if (at) l.from = { stop: at.s.id, way: (many(last.to.way)[0] + 180) % 360 }; l.play = Object.assign({ startState: (last && last.play && last.play.startState) || 'M', startMass: 18, needMass: Math.min(9, (last && last.play && last.play.needMass) || 9) }); w.levels.push(l); return { world: w, id };
  }
  // take a level out, with what nothing else has
  function drop(w0, id) {
    const w = copy(w0); w.levels = w.levels.filter((l) => l.id !== id); const stops = new Set(w.levels.flatMap(refs).map((e) => e.stop));
    for (const f of w.floors) for (const k of KINDS) f[k] = f[k].filter((e) => { for (const t of ['in', 'quiet']) if (e[t]) { const r = many(e[t]).filter((x) => x !== id); if (r.length) e[t] = few(r); else delete e[t]; } return e.in || stops.has(e.id); });
    return w;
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
  Q.levels = { load, parse, text, world, worldText, view, put, share, grow, drop, merge, loaded: null };
  if (node) module.exports = Q.levels;
})(typeof window !== 'undefined' ? window : globalThis);
