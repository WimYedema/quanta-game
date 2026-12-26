/* Quanta — the part of the editor that is about the world: all levels in their places, one of them in your hands. editor.js edits that one
 * level (Q.levels.view with { world: true }), this file puts it back into the world after every change, draws what lies round it, and
 * watches the other levels that a change reaches. editor.js calls G.editorWorld(ed) with what it shares:
 * { level(), take(level), went() (to another level), changed(), render(), say(text), hit(p, floor), el, select }. While no world is open (a loose level) it does nothing. */
(function () {
  'use strict';
  const G = window.QuantaGrammar, L = window.Quanta.levels, Q = window.Quanta, C = G.C, KEY = 'quanta.grammar.world', IN = { world: true };
  const stored = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } };

  G.editorWorld = (ed) => {
    const { el } = ed, id0 = (id) => document.getElementById(id);
    let W = null, cur = null, game = null, seen = new Map(), seenOf = null;      // the world, the level in hand, the world as it is in the game; views on W
    const on = () => !!W, name = (id) => (W.levels.find((l) => l.id === id) || {}).name || id;
    const text = (w, id) => L.text(L.view(w, id)), changedLevels = () => W.levels.filter((l) => !game || !game.levels.some((g) => g.id === l.id) || text(W, l.id) !== text(game, l.id)).map((l) => l.id);
    const views = (id) => { if (seenOf !== W) { seen = new Map(); seenOf = W; } if (!seen.has(id)) seen.set(id, L.view(W, id, IN)); return seen.get(id); };
    const take = () => ed.take(Object.assign(JSON.parse(JSON.stringify(views(cur))), { id: cur }));
    function save() { try { localStorage.setItem(KEY, JSON.stringify({ on: on(), world: W || (stored() || {}).world, cur, base: game || (stored() || {}).base })); } catch (e) { /* storage unavailable */ } }

    // ------------------------------------------------------------------ opening it, and going to a level
    function set(world, id) { W = world; cur = W.levels.some((l) => l.id === id) ? id : W.levels[0].id; take(); }
    /* The world of the game, with the changes you made earlier in this browser. What changed in the game since then comes along. */
    function open(id, fresh) {
      const s = !fresh && stored(); game = L.loaded; let w = game;
      if (s && s.world && s.base) {
        const m = L.merge(s.base, s.world, game); w = m.world;
        try { for (const l of w.levels) L.view(w, l.id); } catch (e) { w = s.world; }      // the two do not fit together: yours, as it was
        if (m.both.length) setTimeout(() => { ed.say(`Changed here and in the game since: ${m.both.slice(0, 3).join(', ')}${m.both.length > 3 ? ' …' : ''}. Yours is kept.`); ed.render(); }, 300);
      }
      set(w, id || (s && s.cur)); save(); check();
    }
    // a world from a file, or the game's with a level that you changed before the editor knew the world
    function use(world, id) { game = L.loaded || game; set(world, id); save(); check(); }
    function go(id) { if (id === cur) return; cur = id; take(); save(); ed.went(); }
    // after a change to the level in hand
    function sync() {
      try { W = L.put(W, cur, ed.level(), IN); } catch (e) { ed.say(e.message + '.'); }
      take(); save(); check();
    }
    function close() { if (W) { W = null; save(); } check(); }
    // each of these changes the world itself: editor.js keeps the undo step
    const share = (eid, id, how) => { W = L.share(W, eid, id, how); take(); }, grow = (n) => { const g = L.grow(W, n); set(g.world, g.id); }, drop = () => { const i = W.levels.findIndex((l) => l.id === cur); set(L.drop(W, cur), (W.levels[i - 1] || W.levels[1]).id); };

    // ------------------------------------------------------------------ what lies round the level in hand
    const others = (fi) => { const mine = new Set(); const names = (f) => ['walls', 'flows', 'currents', 'items'].flatMap((k) => f[k] || []); for (const e of names(views(cur).floors[fi] || {})) mine.add(e.id);
      return W.levels.filter((l) => l.id !== cur).map((l) => { const f = views(l.id).floors[fi], o = { id: f.id }; for (const k of ['walls', 'flows', 'currents', 'items']) o[k] = (f[k] || []).filter((e) => !mine.has(e.id) && e.type !== 'start' && e.type !== 'end'); for (const e of names(o)) mine.add(e.id); return { id: l.id, floor: o }; }); };
    let drawn = null, back = '';
    // the sheets of all levels and the other levels' elements, faint: drawn again only when the world changes. → markup, or null if it is the same as last time
    function around(fi, force) {
      if (!force && drawn && drawn.W === W && drawn.cur === cur && drawn.fi === fi) return null; drawn = { W, cur, fi }; if (!on()) return '';
      const sheet = (b) => `<rect x="${b[0]}" y="${b[1]}" width="${b[2] - b[0]}" height="${b[3] - b[1]}" fill="${C.COL.paper}"/>`, box = views(cur).box;
      // black ground first, so it covers no other level's tunnel; and none inside the frame in hand: each level has its own there
      const X = [-1e4, -1e4, 1e4, 1e4], hole = `M${X[0]},${X[1]}H${X[2]}V${X[3]}H${X[0]}Z M${box[0]},${box[1]}H${box[2]}V${box[3]}H${box[0]}Z`, isGround = (i) => i.type === 'mass', svg = (floor) => G.render.floorSvg(floor, { box, paper: false, grid: false }), O = others(fi);
      const ground = O.map((o) => svg({ id: 'ground', walls: [], flows: [], items: o.floor.items.filter(isGround) })).join(''), rest = O.map((o) => svg(Object.assign({}, o.floor, { items: o.floor.items.filter((i) => !isGround(i)) }))).join('');
      back = W.levels.map((l) => sheet(l.box)).join('') + G.render.grid(...box) + `<clipPath id="outside"><path clip-rule="evenodd" d="${hole}"/></clipPath><g opacity="0.32"><g clip-path="url(#outside)">${ground}</g>${rest}</g>`; return back;
    }
    function frames(px) {
      let t = ''; const V = C.COL.system; for (const l of W.levels) {
        const b = l.id === cur ? ed.level().box : l.box, me = l.id === cur;
        t += `<rect x="${b[0]}" y="${b[1]}" width="${b[2] - b[0]}" height="${b[3] - b[1]}" fill="none" stroke="${me ? C.COL.ink : V}" stroke-width="${(me ? 2 : 1.5) * px}"${me ? '' : ` stroke-dasharray="${7 * px} ${4 * px}"`}/><text x="${b[2] + 8 * px}" y="${b[3] - 4 * px}" font-family="Archivo, sans-serif" font-weight="700" font-size="${12 * px}" fill="${me ? C.COL.ink : V}">${String(me ? ed.level().name : l.name).replace(/[&<]/g, '')}</text>`;
      }
      return t;
    }
    // the middles of the four sides of the frame: left, top, right, bottom (as in box)
    const handles = () => { const b = ed.level().box, x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2; return [[b[0], y], [x, b[1]], [b[2], y], [x, b[3]]]; };
    const dragEdge = (box, k, p) => { const b = box.slice(), v = Math.round(p[k % 2] * 2) / 2; b[k] = k < 2 ? Math.min(v, box[k + 2] - 20) : Math.max(v, box[k - 2] + 20); return b; };
    // what of another level lies at p: { id, sel }
    function at(p, fi) {
      for (const o of others(fi).reverse()) { const h = ed.hit(p, o.floor); if (h) return { id: o.id, sel: h }; }
      const inside = (b) => p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3]; if (inside(ed.level().box)) return null;
      const l = W.levels.find((x) => inside(x.box)); return l ? { id: l.id, sel: null } : null;
    }
    function tabs(fit) {
      const box = id0('levels'); box.hidden = !on(); box.innerHTML = ''; if (!on()) return;
      const b = (t, title, click, cls = '') => box.append(el('button', { textContent: t, title, className: cls, on: { click } }));
      b('World', 'See all levels', () => fit.all()); for (const l of W.levels) b(l.id === cur ? ed.level().name : l.name, 'Go to this level', () => { go(l.id); fit.level(); }, l.id === cur ? 'on' : ''); b('+ level', 'A new level, going on from the last stop', () => fit.grow());
    }
    const whole = () => [0, 1, 2, 3].map((k) => Math[k < 2 ? 'min' : 'max'](...W.levels.map((l) => l.box[k])));

    // ------------------------------------------------------------------ the panel: which levels an element is in
    let unfolded = false;
    function shareProps(box, o, change) {
      const e = W.floors.flatMap((f) => [].concat(f.walls, f.flows, f.currents, f.items)).find((x) => x.id === o.id); if (!e) return;
      if (!e.in) {                                                // a stop: it belongs to the levels that name it
        const uses = W.levels.flatMap((l) => [['starts', l.from], ['ends', l.to], ...(l.back || []).map((b) => ['leads back', b])].filter(([, r]) => r && r.stop === e.id).map(([does]) => `${l.name} ${does} here`));
        box.append(el('p', { className: 'muted', textContent: uses.join('. ') + '.' + (uses.length > 1 ? ' Moving it moves it for each of them.' : '') })); return;
      }
      const has = (tag, id) => [].concat(e[tag] || []).includes(id), how = (id) => (has('in', id) ? 'in' : has('quiet', id) ? 'quiet' : 'no');
      const inWords = W.levels.filter((l) => how(l.id) !== 'no').map((l) => l.name + (how(l.id) === 'quiet' ? ' (only seen)' : '')), d = el('details', { className: 'corner', open: unfolded || inWords.length > 1 }, [el('summary', { textContent: 'In ' + inWords.join(', ') })]);
      d.addEventListener('toggle', () => { unfolded = d.open; });
      for (const l of W.levels) d.append(ed.select({ v: how(l.id) }, 'v', l.name, [['in', 'takes part'], ['quiet', 'only seen'], ['no', 'not in it']], 'no', (x) => change(e.id, l.id, x === 'no' ? '' : x)));
      d.append(el('p', { className: 'muted', textContent: 'A flow that is only seen has walls all round there, so it does not act.' })); box.append(d);
    }

    // ------------------------------------------------------------------ the other levels: do they still win, and as easily?
    const scores = new Map(); let queue = null, timer = null;
    const key = (w, id) => L.text(Object.assign(L.view(w, id), { name: '' })), SHIFTS = [-0.2, 0, 0.2];
    function check() {
      clearTimeout(timer); const job = queue = {}; report(); if (!game) return;
      timer = setTimeout(() => {
        const todo = watched().flatMap((id) => [key(W, id), ...(game.levels.some((g) => g.id === id) ? [key(game, id)] : [])]).filter((t, i, a) => !scores.has(t) && a.indexOf(t) === i);
        (function next() {
          if (queue !== job) return; const t = todo.shift(); if (!t) { report(); return; }
          const lv = L.parse(t), w = Q.world(lv), plan = (lv.play || {}).plan || [], runs = plan.length ? SHIFTS.flatMap((d) => [1, 2, 3, 4].map((s) => [d, s])) : [], out = { all: 0, plain: 0, plan: plan.length > 0 };
          (function run() { if (queue !== job) return; const r = runs.shift(); if (!r) { scores.set(t, out); report(); setTimeout(next); return; } if (Q.sim.replay(w, plan.map(([s, q]) => [Math.max(0, s + r[0]), q]), r[1]).status === 'won') { out.all++; if (!r[0]) out.plain++; } setTimeout(run); })();
        })();
      }, 700);
    }
    const watched = () => (game && on() ? changedLevels().filter((id) => id !== cur) : []);
    // what to say about them: [[level, text, id], …]
    function news() {
      return watched().map((id) => {
        const now = scores.get(key(W, id)), was = game.levels.some((g) => g.id === id) ? scores.get(key(game, id)) : null, n = name(id);
        if (!now || (was === undefined)) return ['', `${n} has changed too: trying it…`, id];
        if (!now.plan) return ['warn', `${n} has no way to win written down yet.`, id];
        if (now.plain < 4) return ['error', `${n} no longer wins every time: ${now.plain} of 4 tries.`, id];
        if (was && now.all < was.all) return ['warn', `${n} still wins, but it is tighter: changing sides 0.2 s early or late, it wins ${now.all} of 12 tries, was ${was.all}.`, id];
        return ['ok', `${n} has changed too, and wins as easily as before.`, id];
      });
    }
    let onReport = null; function report() { const box = id0('others'); box.innerHTML = ''; const N = on() ? news() : []; id0('othersh').hidden = !N.length; for (const [c, t, id] of N) box.append(el('button', { className: 'f ' + c, textContent: t, on: { click: () => onReport && onReport(id) } })); }

    return { on, open, use, go, saved: () => { save(); check(); }, sync, close, share, grow, drop, around, frames, handles, dragEdge, at, tabs, whole, shareProps, news, report, changed: () => (on() ? changedLevels() : []), name, stored,
      snap: () => ({ W, cur }), restore: (s) => { if (s.W) { W = s.W; cur = s.cur; } else W = null; }, get cur() { return cur; }, get world() { return W; }, get game() { return game; }, local: () => L.view(W, cur), set onReport(f) { onReport = f; } };
  };
})();
