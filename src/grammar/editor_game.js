/* Quanta — the part of the editor that is about the game rather than the look: opening the game's levels, a level's settings,
 * whether it can be won, and proposing a change on GitHub. editor.js calls G.editorGame(ed) with what it shares:
 * { level(), world (editor_world.js), open(level), openWorld(go), commit(), changed(), render(), el, num, select, text }. */
(function () {
  'use strict';
  const G = window.QuantaGrammar, Q = window.Quanta, REPO = 'https://github.com/WimYedema/quanta-game';
  const STATES = [['P', 'Plus (blue)'], ['M', 'Minus (orange)']], VOICES = { P: 'P', M: 'M', T: 'T' };

  G.editorGame = (ed) => {
    const { el } = ed, $ = (id) => document.getElementById(id);
    let files = [], problem = ''; const ready = Q.levels.load().then((f) => { files = f; }).catch(() => { problem = location.protocol === 'file:' ? 'The levels of the game need a web server: run "npm start" and open the address it gives.' : 'The levels of the game could not be loaded.'; });
    const file = (id) => files.find((f) => f.id === id), copy = (x) => JSON.parse(JSON.stringify(x));

    // ------------------------------------------------------------------ the level's settings
    const planText = (p) => (p || []).map((x) => x[0] + ' ' + x[1]).join(', ');
    const parsePlan = (s) => [...s.matchAll(/([\d.]+)\s*([PM])\b/gi)].map((m) => [+m[1], m[2].toUpperCase()]);
    // a voice, one a line: when, who, script | text. When: "2s" (seconds) or "y72" (the swarm passes that height)
    const linesText = (L) => (L || []).map((l) => `${l.y != null ? 'y' + l.y : (l.t || 0) + 's'} ${l.voice || 'T'} ${l.script} | ${l.text}`).join('\n');
    const parseLines = (s) => s.split('\n').map((x) => /^\s*(?:y(-?[\d.]+)|([\d.]+)s)\s+([PMT])\s+(.*?)\s*\|\s*(.+?)\s*$/i.exec(x)).filter(Boolean).map((m) => Object.assign(m[1] != null ? { y: +m[1] } : { t: +m[2] }, { voice: VOICES[m[3].toUpperCase()], script: m[4].toUpperCase(), text: m[5] }));
    // the camera, one shot a line: at which height, how near, and (if it is not the middle) which x it looks at
    const shotsText = (S) => (S || []).map((k) => `y${k.y} ${k.zoom || 1}×${k.x != null ? ' x' + k.x : ''}`).join('\n');
    const parseShots = (s) => s.split('\n').map((l) => /^\s*y?\s*(-?[\d.]+)[\s,]+([\d.]+)\s*[×x*]?(?:[\s,]+x\s*(-?[\d.]+))?\s*$/i.exec(l)).filter((m) => m && +m[2] > 0).map((m) => Object.assign({ y: +m[1], zoom: +m[2] }, m[3] != null ? { x: +m[3] } : {}));
    function area(label, value, rows, set) { const t = el('textarea', { value, rows }); t.addEventListener('change', () => { if (t.value === value) return; value = t.value; ed.commit(); set(t.value); ed.changed(); }); return el('label', { className: 'tall' }, [label, t]); }
    function levelProps(box) {
      const L = ed.level(), p = L.play || {}, own = () => L.play || (L.play = {}), field = (k, d) => ({ get v() { return p[k] != null ? p[k] : d; }, set v(x) { own()[k] = x; } });
      box.append(el('h3', { textContent: 'In the game' }), ed.select(field('startState', 'M'), 'v', 'Starts as', STATES, 'M'), ed.num(field('startMass', 18), 'v', 'Particles', 18, 1), ed.num(field('needMass', 9), 'v', 'Must reach the exit', 9, 1), ed.num({ get v() { return p.window || 0; }, set v(x) { if (x > 0) own().window = x; else delete own().window; } }, 'v', 'Time window (bars; 0: none)', 0, 1));
      box.append(area('Voices, one a line: when, who, script | text', linesText(p.lines), 4, (x) => { own().lines = parseLines(x); }), el('p', { className: 'muted', textContent: 'For example "2s M RI NO | You are Minus." or "y72 P HA SU | Change sides." (when you pass that height: the second number at the bottom left).' }));
      box.append(area('Camera, one a line: at which height, how near', shotsText(p.shots), 4, (x) => { const S = parseShots(x); own().shots = S.length ? S : undefined; }), el('p', { className: 'muted', textContent: 'For example "y122 1.3×" or "y122 1.3× x12" (looking at x 12). 1× is the usual distance. In the order you pass them; a tick on the left edge of the level shows each.' }));
      box.append(area('When you lose', p.lost || '', 2, (x) => { own().lost = x || undefined; }), area('A way to win: seconds and what to become', planText(p.plan), 1, (x) => { own().plan = parsePlan(x); }));
      box.append(el('div', { className: 'row' }, [el('button', { textContent: 'Does it win?', on: { click: tryPlan } }), el('button', { textContent: job ? 'Stop looking' : 'Find a way', on: { click: () => (job ? stop('Stopped.') : findPlan()) } })]), el('div', { className: 'muted', textContent: planNote }));
    }
    // how a flow's charge runs
    function pulseProps(box, o) {
      const v = { get on() { return o.pulse ? 1 : 0; }, set on(x) { if (x) o.pulse = o.pulse || { on: 6, off: 3 }; else delete o.pulse; } };
      if (o.colour !== 'A') box.append(ed.select(v, 'on', 'Charge comes', [[0, 'without a break'], [1, 'in pulses']], 0));
      if (o.pulse && o.colour !== 'A') box.append(ed.num(o.pulse, 'on', 'Pulse (g)', 6), ed.num(o.pulse, 'off', 'Gap (g)', 3));
      box.append(ed.num(o, 'speed', 'Speed (g/s)', 14, 1));
    }

    // ------------------------------------------------------------------ can it be won?
    let planNote = '', job = null; const local = () => (ed.world.on() ? ed.world.local() : ed.level()), world = (lv = local()) => Q.world(copy(lv));      // tried as the game plays it: with its box at 0, 0
    function tryPlan() { try { const n = Q.solver.wins(world(), (ed.level().play || {}).plan || []); planNote = n === 4 ? 'Yes: it wins.' : n ? `Only on ${n} of 4 tries: too tight to rely on.` : 'No: too few reach the exit.'; } catch (e) { planNote = e.message; } ed.render(); }
    function stop(msg) { job = null; planNote = msg; ed.render(); }
    function findPlan() {
      const w = world(), j = job = Q.solver.start(copy(local()), w); planNote = 'Looking for a way…'; ed.render();
      (function go() { if (job !== j) return; if (!j.done) { j.step(30); setTimeout(go, 0); return; } if (!j.plan) { stop('Found no way to win.'); return; } ed.commit(); (ed.level().play || (ed.level().play = {})).plan = j.plan; ed.changed(); const n = Q.solver.wins(w, j.plan); stop(n === 4 ? 'Found one that wins.' : `Found one, but it wins only ${n} of 4 tries.`); })();
    }

    // ------------------------------------------------------------------ dialogs
    function dialog(title, kids) { const d = $('dlg'); d.innerHTML = ''; d.append(el('button', { className: 'x', title: 'Close', textContent: '×', on: { click: () => d.close() } }), el('h3', { textContent: title }), ...kids); if (!d.open) d.showModal(); }
    const text = (level) => { const l = copy(level); delete l.id; return Q.levels.text(l); }, same = () => { const L = ed.level(), f = file(L.id); return !!f && text(L) === text(f.level); };
    const unsaved = () => { if (ed.world.on()) return false; const L = ed.level(); return file(L.id) ? !same() : L.name !== 'Composed screen' && L.floors.some((f) => f.walls.length + f.flows.length + f.items.length); };   // changes that are only in this browser
    const leave = () => !unsaved() || confirm(`"${ed.level().name}" has changes that are only in this browser. Leave it? (Undo brings it back.)`);
    async function openDialog(actions) {
      await ready; const go = (f) => { if (!leave()) return; $('dlg').close(); planNote = ''; ed.openWorld(f); }, changes = ed.world.changed();
      const pick = (l) => { if (!leave()) return; $('dlg').close(); planNote = ''; ed.open(l); };
      dialog('Open a level', [el('div', { className: 'muted', textContent: problem || 'The world of the game, at' }), el('div', { className: 'row' }, levels().map((l) => el('button', { textContent: l.name, on: { click: () => go(() => ed.world.open(l.id)) } }))),
        ...(changes.length ? [el('div', { className: 'row' }, [el('button', { textContent: 'Drop my changes', title: 'The world as it is in the game', on: { click: () => { if (confirm(`Drop your changes to ${changes.map(ed.world.name).join(', ')}? (Undo brings them back.)`)) go(() => ed.world.open(null, true)); } } })])] : []),
        el('div', { className: 'muted', textContent: 'Or a level on its own' }), el('div', { className: 'row' }, actions.map(([label, make]) => el('button', { textContent: label, on: { click: () => { const l = make(); if (l) pick(l); } } })))]);
    }
    // the levels to choose from: those of the world as you left it
    const levels = () => (ed.world.on() ? ed.world.world.levels : files.length ? ((ed.world.stored() || {}).world || Q.levels.loaded).levels : []);
    async function propose() {
      await ready; if (ed.world.on()) { proposeWorld(); return; }
      const L = ed.level(), known = !!file(L.id);
      if (known && same()) { dialog('Propose a change', [el('p', { textContent: `${L.name} is the same as in the game: there is nothing to propose yet.` })]); return; }
      let id = known ? L.id : (L.name || 'level').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'level'; while (!known && file(id)) id += '-2';
      let world, problems = []; try { world = Q.levels.put(Q.levels.loaded || { format: 'quanta-world/1', levels: [], floors: [{ id: 'F1', walls: [], flows: [], currents: [], items: [] }] }, id, copy(L)); problems = neighbours(world, id); } catch (e) { dialog('Propose a change', [el('p', { textContent: e.message })]); return; }
      proposal(known ? `Propose your change to ${L.name}` : `Propose ${L.name || 'a new level'}`, world, checks(local()).concat(problems));
    }
    function proposeWorld() {
      const W = ed.world.world, names = ed.world.changed().map(ed.world.name), gone = ed.world.game.levels.filter((g) => !W.levels.some((l) => l.id === g.id)).map((g) => g.name + ' (taken out)');
      if (Q.levels.worldText(W) === Q.levels.worldText(ed.world.game)) { dialog('Propose a change', [el('p', { textContent: 'The world is the same as in the game: there is nothing to propose yet.' })]); return; }
      const tight = ed.world.news().filter((n) => n[0] === 'warn' && /tighter/.test(n[1]));
      proposal(`Propose your change to ${names.concat(gone).join(', ') || 'the world'}`, W, ed.world.changed().flatMap((id) => checks(Q.levels.view(W, id)).map(([c, t]) => [c, `${ed.world.name(id)}: ${t}`])).concat(tight));
    }
    // the steps on GitHub, with what to know first
    function proposal(title, world, notes) {
      const name = 'world.json', body = Q.levels.worldText(world), li = (...k) => el('li', {}, k), link = (label, href) => el('a', { className: 'btn', href, target: '_blank', rel: 'noopener', textContent: label });
      const save = () => { const a = el('a', { href: URL.createObjectURL(new Blob([body], { type: 'application/json' })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
      dialog(title, [...notes.map((n) => el('div', { className: 'f ' + n[0], textContent: n[1] })), el('ol', {}, [
        li(el('button', { textContent: 'Save ' + name, on: { click: save } }), ' It holds all the levels, with your change. Keep that file name.'),
        li(link('Open the levels folder on GitHub', `${REPO}/upload/main/levels`), ' Drop the file on that page: it takes the place of the old one.'),
        li('Choose ', el('b', { textContent: 'Create a new branch' }), ' and press ', el('b', { textContent: 'Propose changes' }), '. That is your pull request.')])]);
    }
    // the other levels that a change to this one reaches, because they share something: do they still win?
    function neighbours(w, id) {
      const out = [];
      for (const f of files) if (f.id !== id) {
        const l = Q.levels.view(w, f.id); if (text(l) === text(f.level)) continue;
        const plan = (l.play || {}).plan || [], n = plan.length ? Q.solver.wins(Q.world(l), plan) : 0, r = G.route.check(l);
        out.push(n < 4 || !r || !r.ok ? ['error', `${l.name} shares what you changed, and ${r && r.ok ? `its way to win now works on ${n} of 4 tries` : 'its exit can no longer be reached'}.`] : ['warn', `${l.name} shares what you changed. Its way to win still works.`]);
      }
      return out;
    }
    // what to know before proposing a level
    function checks(lv) {
      const out = [], r = G.route.check(lv);
      if (!r) out.push(['error', 'It has no End.']); else if (!r.ok) out.push(['error', r.msg + '.']);
      try { const w = world(lv), plan = w.play.plan || []; if (w.unplayed.length) out.push(['warn', 'The game does not play these yet: ' + w.unplayed.join(', ') + '.']); if (!plan.length) out.push(['warn', 'It has no way to win written down, so the tests cannot try it. Use Find a way in the level panel.']); else if (Q.solver.wins(w, plan) < 4) out.push(['error', 'Its way to win no longer works. Change it, or use Find a way in the level panel.']); } catch (e) { out.push(['error', 'It does not load: ' + e.message]); }
      return out.length ? out : [['ok', 'It loads, the exit can be reached, and its way to win works.']];
    }
    return { ready, levelProps, pulseProps, openDialog, propose };
  };
})();
