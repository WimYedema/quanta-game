/* Quanta — the part of the editor that is about the world and its levels. You edit the world: all of it is there, whichever level is in your hands.
 * A level is a view on it (Q.levels.view): its frame, its start and stop, how it is played. editor.js edits that view, this file puts it back
 * after every change, draws the paper and the frames, and watches the other levels that a change reaches. editor.js calls G.editorWorld(ed) with
 * what it shares: { level(), take(level), went() (to another level), changed(), render(), say(text), el }. While no world is open (a loose level) it does nothing. */
(function () {
  'use strict';
  const G = window.QuantaGrammar, L = window.Quanta.levels, Q = window.Quanta, C = G.C, KEY = 'quanta.grammar.world';
  const stored = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) for (const k of ['world', 'base']) if (s[k]) s[k] = L.world(s[k]); return s; } catch (e) { return null; } };

  G.editorWorld = (ed) => {
    const { el } = ed, id0 = (id) => document.getElementById(id);
    let W = null, cur = null, game = null;                        // the world, the level in hand, the world as it is in the game
    const on = () => !!W, name = (id) => (W.levels.find((l) => l.id === id) || {}).name || id;
    // the levels that are not as they are in the game, or have something else near them
    const changedLevels = () => W.levels.filter((l) => !game || !game.levels.some((g) => g.id === l.id) || l.name !== game.levels.find((g) => g.id === l.id).name || L.near(W, l.id) !== L.near(game, l.id)).map((l) => l.id);
    const take = () => ed.take(Object.assign(L.view(W, cur), { id: cur }));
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
      try { W = L.put(W, cur, ed.level()); } catch (e) { ed.say(e.message + '.'); }
      take(); save(); check();
    }
    function close() { if (W) { W = null; save(); } check(); }
    // each of these changes the world itself: editor.js keeps the undo step
    const grow = (n) => { const g = L.grow(W, n); set(g.world, g.id); }, drop = () => { const i = W.levels.findIndex((l) => l.id === cur); set(L.drop(W, cur), (W.levels[i - 1] || W.levels[1]).id); };

    // ------------------------------------------------------------------ the paper and the frames
    let drawn = null;
    // the paper: the frames of all levels together. Drawn again only when the world changes: → markup, or null if it is the same as last time
    function around() {
      if (drawn === W) return null; drawn = W; if (!on()) return ''; const [x0, y0, x1, y1] = whole(), sheet = (l) => `<rect x="${l.box[0]}" y="${l.box[1]}" width="${l.box[2] - l.box[0]}" height="${l.box[3] - l.box[1]}"/>`, all = W.levels.map(sheet).join('');
      return `<g fill="${C.COL.paper}">${all}</g><clipPath id="paper">${all}</clipPath><g clip-path="url(#paper)">${G.render.grid(x0, y0, x1, y1)}</g>`;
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
    // the level whose frame p lies in, if it is not in the one in hand
    function at(p) { const inside = (b) => p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3]; if (inside(ed.level().box)) return null; const l = W.levels.find((x) => inside(x.box)); return l ? l.id : null; }
    function tabs(fit) {
      const box = id0('levels'); box.hidden = !on(); box.innerHTML = ''; if (!on()) return;
      const b = (t, title, click, cls = '') => box.append(el('button', { textContent: t, title, className: cls, on: { click } }));
      b('World', 'See all levels', () => fit.all()); for (const l of W.levels) b(l.id === cur ? ed.level().name : l.name, 'Go to this level', () => { go(l.id); fit.level(); }, l.id === cur ? 'on' : ''); b('+ level', 'A new level, going on from the last stop', () => fit.grow());
    }
    const whole = () => [0, 1, 2, 3].map((k) => Math[k < 2 ? 'min' : 'max'](...W.levels.map((l) => l.box[k])));

    // ------------------------------------------------------------------ the panel: what a stop is to the levels
    function stopProps(box, o) {
      const uses = W.levels.flatMap((l) => [['starts', l.from], ['ends', l.to], ...(l.back || []).map((b) => ['leads back', b])].filter(([, r]) => r && r.stop === o.id).map(([does]) => `${l.name} ${does} here`)); if (!uses.length) return;
      box.append(el('p', { className: 'muted', textContent: uses.join('. ') + '.' + (uses.length > 1 ? ' Moving it moves it for each of them.' : '') }));
    }

    // ------------------------------------------------------------------ the other levels: do they still win, and as easily?
    const scores = new Map(); let queue = null, timer = null;
    const key = L.near, SHIFTS = [-0.2, 0, 0.2];
    function check() {
      clearTimeout(timer); const job = queue = {}; report(); if (!game) return;
      timer = setTimeout(() => {
        const todo = watched().flatMap((id) => [W, game].filter((w) => w.levels.some((l) => l.id === id)).map((w) => ({ w, id, k: key(w, id) }))).filter((t) => !scores.has(t.k));
        (function next() {
          if (queue !== job) return; const t = todo.shift(); if (!t) { report(); return; }
          const lv = L.view(t.w, t.id), w = Q.world(lv), plan = (lv.play || {}).plan || [], runs = plan.length ? SHIFTS.flatMap((d) => [1, 2, 3, 4].map((s) => [d, s])) : [], out = { all: 0, plain: 0, plan: plan.length > 0 };
          (function run() { if (queue !== job) return; const r = runs.shift(); if (!r) { scores.set(t.k, out); report(); setTimeout(next); return; } if (Q.sim.replay(w, plan.map(([s, q]) => [Math.max(0, s + r[0]), q]), r[1]).status === 'won') { out.all++; if (!r[0]) out.plain++; } setTimeout(run); })();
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

    return { on, open, use, go, saved: () => { save(); check(); }, sync, close, grow, drop, around, frames, handles, dragEdge, at, tabs, whole, stopProps, news, report, changed: () => (on() ? changedLevels() : []), name, stored,
      snap: () => ({ W, cur }), restore: (s) => { if (s.W) { W = s.W; cur = s.cur; } else W = null; }, get cur() { return cur; }, get world() { return W; }, get game() { return game; }, set onReport(f) { onReport = f; } };
  };
})();
