/* Quanta — the part of the editor that is about the game rather than the look: opening the game's levels, the currents and zones,
 * a level's settings, whether its plan still wins, and proposing a change on GitHub. editor.js calls G.editorGame(ed) with what
 * it shares: { level(), floor(), view, sel(), open(level), commit(), changed(), el, num, select, text, route() }. */
(function () {
  'use strict';
  const G = window.QuantaGrammar, C = G.C, P = G.play, Q = window.Quanta, FILES = window.QuantaLevels;
  const REPO = 'https://github.com/WimYedema/quanta-game';
  const NAMES = { field: 'Field', current: 'Push', magnet: 'Magnet', radiation: 'Radiation', drain: 'Drain', source: 'Source', switch: 'Switch', gate: 'Gate', resonator: 'Resonator', membrane: 'Membrane', exit: 'Exit' };
  const STATES = [['P', 'Plus'], ['M', 'Minus'], ['D', 'Dense'], ['I', 'Ion']], ON_OFF = [['', 'always'], ['a', 'gate A'], ['b', 'gate B'], ['c', 'gate C'], ['d', 'gate D']];

  G.editorGame = (ed) => {
    const { el } = ed, $ = (id) => document.getElementById(id);
    let kind = 'field';                                            // the zone the zone tool places

    // ------------------------------------------------------------------ drawing
    const colourOf = (z) => {
      const by = { P: C.COL.P, M: C.COL.M, D: C.COL.dense, plus: C.COL.P, minus: C.COL.M, heavy: C.COL.dense, plusblock: C.COL.M };
      return z.as === 'field' ? C.COL.P : z.as === 'radiation' ? C.COL.third : z.as === 'source' ? by[z.feeds || 'M'] : z.as === 'membrane' ? by[z.filter || 'plus'] || C.COL.dense : z.as === 'switch' || z.as === 'resonator' ? C.COL.system : z.as === 'drain' || z.as === 'gate' ? C.COL.ink : C.COL.help;
    };
    const DIR = { right: 0, down: 90, left: 180, up: 270 };
    function svg() {
      const fl = ed.floor(), s = 1 / ed.view().s, sel = ed.sel(), fs = Math.min(2, 11 * s); let t = '';
      for (const c of fl.currents || []) if (c.pts.length > 1) t += currentSvg(c, sel && sel.id === c.id ? 0.16 : 0.07, s);
      for (const z of fl.items) if (z.type === 'zone') {
        const k = colourOf(z), on = sel && sel.id === z.id, cx = z.x + z.w / 2, cy = z.y + z.h / 2, r = Math.min(z.w, z.h, 6) * 0.3;
        t += `<g data-id="${z.id}"><rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" fill="${k}" fill-opacity="${z.as === 'gate' ? 0.55 : on ? 0.2 : 0.1}" stroke="${k}" stroke-width="${(on ? 2 : 1) * s}" stroke-dasharray="${z.as === 'gate' ? 'none' : `${5 * s} ${3 * s}`}"/>`;
        if (DIR[z.dir || (z.as === 'field' || z.as === 'current' ? 'right' : '')] != null) t += `<path transform="translate(${cx} ${cy}) rotate(${DIR[z.dir || 'right']})" d="M${-r},0 H${r} M${r * 0.4},${-r * 0.6} L${r},0 L${r * 0.4},${r * 0.6}" fill="none" stroke="${k}" stroke-width="${2 * s}"/>`;
        const tag = (z.as === 'gate' ? ' ' + (z.gate || 'a').toUpperCase() : z.moves ? ' → ' + z.moves.toUpperCase() : '') + (z.label ? ' · ' + z.label : '');
        t += `<text x="${z.x + 0.15}" y="${z.y - 0.25 * fs}" font-family="Archivo, sans-serif" font-weight="700" font-size="${fs}" fill="${k}">${NAMES[z.as] || z.as}${tag.replace(/[<&]/g, '')}</text></g>`;
      }
      return t;
    }
    function currentSvg(c, op, s) {
      const line = G.render.line(rounded(c)), K = c.for === 'heavy' ? C.COL.dense : c.for === 'light' ? C.COL.help : C.COL.ink;
      let t = `<g data-id="${c.id || ''}"><path d="${line}" fill="none" stroke="${K}" stroke-opacity="${op}" stroke-width="${c.width || 9}" stroke-linejoin="round"/><path d="${line}" fill="none" stroke="${K}" stroke-width="${1.5 * s}" stroke-dasharray="${8 * s} ${5 * s}"/>`;
      const R = rounded(c); let next = 2;                            // arrowheads along the way
      for (let i = 1, acc = 0; i < R.length; i++) { const d = G.v.sub(R[i], R[i - 1]), L = G.v.len(d), u = G.v.unit(d); for (; next <= acc + L; next += 6) { const p = G.v.add(R[i - 1], G.v.mul(u, next - acc)); t += `<path transform="translate(${p[0]} ${p[1]}) rotate(${Math.atan2(u[1], u[0]) * 180 / Math.PI})" d="M-0.5,-0.6 L0.5,0 L-0.5,0.6" fill="none" stroke="${K}" stroke-width="${2 * s}"/>`; } acc += L; }
      return t + '</g>';
    }
    const rounded = (c) => { const U = P.U; return c.pts.length < 3 ? c.pts : Q.builder.rounded(c.pts.map((p) => [p[0] * U, p[1] * U]), (c.round == null ? 7 : c.round) * U).map((p) => [p[0] / U, p[1] / U]); };

    // ------------------------------------------------------------------ properties
    // a field as the builder describes it, for an object in the file; the default is left out of the file
    function schema(o, f, label) {
      const g = ['reach', 'r'].includes(f.k), d = g ? f.d / P.U : f.d;
      const v = { get v() { return o[f.k] == null ? d : o[f.k]; }, set v(x) { if (x === d || (f.t === 'num' && isNaN(x))) delete o[f.k]; else o[f.k] = x; } };
      const l = (label || f.l[0].toUpperCase() + f.l.slice(1)).replace('(px)', '(g)');
      return f.t === 'num' ? ed.num(v, 'v', l, d, 'any') : f.t === 'sel' ? ed.select(v, 'v', l, f.o, d) : ed.text(v, 'v', l);
    }
    const gateFields = (o, words) => { const v = { get g() { return o.gate || ''; }, set g(x) { if (x) { o.gate = x; o.when = o.when || 'closed'; } else { delete o.gate; delete o.when; } } }, out = [ed.select(v, 'g', words, ON_OFF, '')]; if (o.gate) out.push(ed.select(o, 'when', 'while it is', [['closed', 'closed'], ['open', 'open']], 'closed')); return out; };
    const place = (o) => ['x', 'y', 'w', 'h'].map((k) => ed.num(o, k, { x: 'Left (g)', y: 'Top (g)', w: 'Width (g)', h: 'Height (g)' }[k], 4));
    function props(box, o, k) {
      if (k === 'current') {
        const pref = { get v() { return o.for || 'all'; }, set v(x) { if (x === 'all') { delete o.for; delete o.other; } else o.for = x; } };
        box.append(ed.num(o, 'width', 'Width (g)', 9), ed.num(o, 'speed', 'Speed (g/s)', 8), ed.num(o, 'round', 'Bends (radius, g)', 7), ed.select(pref, 'v', 'Preferred by', [['all', 'everything'], ['light', 'light particles'], ['heavy', 'heavy particles']], 'all'));
        if (o.for) box.append(ed.num(o, 'other', 'Pull on the others (0–1)', 0.4, 0.05));
        box.append(...gateFields(o, 'Runs'), button('Turn round', () => o.pts.reverse())); return true;
      }
      if (o.type === 'zone') {
        box.append(el('p', { className: 'muted', textContent: P.labelOf(o.as) }), ...place(o));
        for (const f of P.fieldsOf(o.as)) {
          if (f.k === 'gate') { box.append(...gateFields(o, 'Works')); continue; } if (f.k === 'when') continue;
          if (f.k === 'id') { box.append(ed.select(o, o.as === 'gate' ? 'gate' : 'moves', o.as === 'gate' ? 'Gate' : 'Moves gate', ON_OFF.slice(1), 'a')); continue; }
          if (o.as === 'gate' && ['reach', 'fstrength'].includes(f.k) && !(o.flow && o.flow !== 'none')) continue;
          if (f.k === 'ncargo' || f.k === 'cargo' ? o.needs !== 'cargo' : f.k === 'need' && o.as === 'switch' && o.needs === 'cargo') continue;
          box.append(schema(o, f));
        }
        return true;
      }
      if (o.type === 'cargo') { const v = { get q() { return o.q != null ? o.q : o.charge === 'M' ? -2 : 2; }, set q(x) { o.q = x; o.charge = x < 0 ? 'M' : 'P'; } }; box.append(ed.num(v, 'q', 'Charge (+ Plus, − Minus)', 2)); for (const f of Q.builder.ITEMS.cargo.fields) if (!['x', 'y', 'q'].includes(f.k)) box.append(schema(o, f)); return true; }
      if (o.type === 'core') { box.append(schema(o, Q.builder.ITEMS.core.fields.find((f) => f.k === 'grants'))); return true; }
      return false;
    }
    // the charge of a wall or a mass
    function chargeProps(box, o) {
      const v = { get c() { return o.charge || ''; }, set c(x) { if (x) o.charge = x; else { delete o.charge; delete o.flips; } } };
      box.append(ed.select(v, 'c', 'Charged (pushes)', [['', 'no'], ['P', 'Plus away'], ['M', 'Minus away']], ''));
      if (o.charge) { const f = { get v() { return o.flips || 0; }, set v(x) { if (x > 0) o.flips = x; else delete o.flips; } }; box.append(ed.num(f, 'v', 'Changes over every (s), 0 = never', 0)); }
    }
    const button = (label, fn) => el('div', { className: 'row' }, [el('button', { textContent: label, on: { click: () => { ed.commit(); fn(); ed.changed(); } } })]);

    // ------------------------------------------------------------------ the level's settings
    const linesText = (L) => (L || []).map((l) => (l.at || l.t) + ': ' + l.text).join('\n');
    const parseLines = (s) => s.split('\n').map((x) => /^\s*(ready|[\d.]+)\s*:\s*(.+?)\s*$/.exec(x)).filter(Boolean).map((m) => (m[1] === 'ready' ? { at: 'ready', text: m[2] } : { t: +m[1], text: m[2] }));
    const planText = (p) => (p || []).map((x) => x[0] + ' ' + x[1]).join(', ');
    const parsePlan = (s) => [...s.matchAll(/([\d.]+)\s*([PMDI])\b/gi)].map((m) => [Math.round(+m[1] * 4) / 4, m[2].toUpperCase()]);
    function area(label, value, rows, set) { const t = el('textarea', { value, rows }); t.addEventListener('change', () => { ed.commit(); set(t.value); ed.changed(); }); return el('label', { className: 'tall' }, [label, t]); }
    function levelProps(box) {
      const L = ed.level(), fl = ed.floor(), p = L.play || {}, own = () => L.play || (L.play = {});
      const v = { get plain() { return !fl.plain; }, set plain(x) { if (x) delete fl.plain; else fl.plain = true; } };
      box.append(ed.bool(v, 'plain', 'Follow the visual grammar'));
      box.append(el('h3', { textContent: 'In the game' }));
      const field = (k, d) => ({ get v() { return p[k] != null ? p[k] : d; }, set v(x) { own()[k] = x; } });
      const states = p.states || ['P', 'M', 'D'], row = el('div', { className: 'row' });
      for (const [s, n] of STATES) row.append(el('label', { className: 'tick' }, [el('input', { type: 'checkbox', checked: states.includes(s), on: { change: (e) => { ed.commit(); own().states = STATES.map((x) => x[0]).filter((x) => (x === s ? e.target.checked : states.includes(x))); ed.changed(); } } }), n]));
      box.append(el('div', { className: 'muted', textContent: 'States' }), row, ed.select(field('startState', 'P'), 'v', 'Starts as', STATES, 'P'), ed.num(field('startMass', 22), 'v', 'Particles at the start', 22, 1), ed.num(field('needMass', 10), 'v', 'Must reach the exit', 10, 1));
      box.append(area('Hint', p.hint || '', 3, (x) => { own().hint = x || undefined; }), area('The Conductor says (seconds: text, or ready: text)', linesText(p.lines), 4, (x) => { own().lines = parseLines(x); }));
      box.append(area('A way to win (seconds and state)', planText(p.plan), 2, (x) => { own().plan = parsePlan(x); }));
      const out = el('div', { className: 'muted', textContent: planNote });
      box.append(el('div', { className: 'row' }, [el('button', { textContent: 'Does it still win?', on: { click: () => tryPlan(out) } }), el('button', { textContent: job ? 'Stop looking' : 'Find a way', on: { click: () => (job ? stop('Stopped.') : findPlan()) } })]), out);
    }

    // ------------------------------------------------------------------ can it be won?
    let planNote = '', job = null;
    const compiled = () => P.read(JSON.parse(JSON.stringify(ed.level())));
    // the tests replay the plan on four seeds, so that is what counts here
    function planWins(L) { return [1, 2, 3, 4].filter((s) => Q.ghost.check(L, L.hintPlan || [], s, 120).status === 'won').length; }
    function tryPlan() { let n; try { n = planWins(compiled()); planNote = n === 4 ? 'Yes: it wins.' : n ? `Only on ${n} of 4 tries: too tight to rely on.` : 'No: it does not reach the exit with enough particles.'; } catch (e) { planNote = e.message; } ed.render(); }
    function stop(msg) { job = null; planNote = msg; ed.render(); }
    function findPlan() {
      const L = compiled(), j = job = Q.solver.start(L, { width: 60, maxT: 90 }), t0 = performance.now(); planNote = 'Looking for a way…'; ed.render();
      (function go() {
        if (job !== j) return; j.step(30);
        if (!j.done) { if (performance.now() - t0 > 90000) { stop('Found nothing in 90 seconds. It may still be possible.'); return; } setTimeout(go, 0); return; }
        if (!j.result) { stop('Found no way to win.'); return; }
        ed.commit(); (ed.level().play || (ed.level().play = {})).plan = j.result.plan; ed.changed(); L.hintPlan = j.result.plan; const n = planWins(L); stop(n === 4 ? 'Found one that wins.' : `Found one, but it wins only ${n} of 4 tries.`);
      })();
    }

    // ------------------------------------------------------------------ dialogs
    function dialog(title, kids) { const d = $('dlg'); d.innerHTML = ''; d.append(el('button', { className: 'x', title: 'Close', textContent: '×', on: { click: () => d.close() } }), el('h3', { textContent: title }), ...kids); if (!d.open) d.showModal(); return d; }
    const fileText = (id) => { const f = JSON.parse(JSON.stringify(FILES.files[id])); delete f.id; return P.text(id, f); };
    const nowText = (id) => { const l = JSON.parse(JSON.stringify(ed.level())); delete l.id; return P.text(id, l); };
    // changes that are only in this browser
    const unsaved = () => { const L = ed.level(); if (L.id && FILES.files[L.id]) return nowText(L.id) !== fileText(L.id); return L.name !== 'Composed screen' && L.floors.some((f) => f.walls.length + f.flows.length + f.items.length); };
    function openDialog(actions) {
      const pick = (l) => { if (unsaved() && !confirm(`"${ed.level().name}" has changes that are only in this browser. Leave it? (Undo brings it back.)`)) return; $('dlg').close(); ed.open(l); planNote = ''; };
      const kids = [];
      for (const z of FILES.zones) { kids.push(el('div', { className: 'muted', textContent: z.name })); const row = el('div', { className: 'row' }); for (const id of z.levels) if (FILES.files[id]) row.append(el('button', { textContent: FILES.files[id].name, on: { click: () => pick(JSON.parse(JSON.stringify(FILES.files[id]))) } })); kids.push(row); }
      kids.push(el('div', { className: 'muted', textContent: 'Or' }), el('div', { className: 'row' }, actions.map(([label, make]) => el('button', { textContent: label, on: { click: () => { const l = make(); if (l) pick(l); } } }))));
      dialog('Open a level', kids);
    }
    function propose() {
      const L = ed.level(), known = !!(L.id && FILES.files[L.id]), slug = (s) => (s || 'level').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'level';
      if (known && nowText(L.id) === fileText(L.id)) { dialog('Propose a change', [el('p', { textContent: `${L.name} is the same as in the game: there is nothing to propose yet.` })]); return; }
      let id = known ? L.id : slug(L.name); while (!known && (FILES.files[id] || id === 'index')) id += '-2';
      const file = `levels/${id}.js`, text = nowText(id), notes = checks();
      const copied = el('span', { className: 'muted' }), copy = async () => { try { await navigator.clipboard.writeText(text); copied.textContent = 'Copied.'; } catch (e) { const t = el('textarea', { value: text, rows: 6 }); copied.replaceWith(t); t.select(); } };
      const link = (label, href) => el('a', { className: 'btn', href, target: '_blank', rel: 'noopener', textContent: label }), li = (...k) => el('li', {}, k), last = li('Press ', el('b', { textContent: 'Commit changes…' }), ', choose ', el('b', { textContent: 'Create a new branch' }), ' and confirm. That is your pull request.');
      const url = `${REPO}/new/main?filename=${encodeURIComponent(file)}&value=${encodeURIComponent(text)}`;
      const steps = known ? [li(el('button', { textContent: 'Copy the level', on: { click: copy } }), ' ', copied), li(link(`Open ${file} on GitHub`, `${REPO}/edit/main/${file}`), ' Click in the text, select all of it (Ctrl/Cmd-A) and paste.'), last]
        : url.length < 7500 ? [li(link(`Open a new file ${file} on GitHub`, url), ' The level is already filled in.'), last]
          : [li(el('button', { textContent: 'Copy the level', on: { click: copy } }), ' ', copied), li(link(`Open a new file ${file} on GitHub`, `${REPO}/new/main?filename=${encodeURIComponent(file)}`), ' Paste it there.'), last];
      if (!known) steps.push(li(`A new level is in the game once "${id}" is added to a zone in levels/index.js: ask for that in the pull request, or do it there yourself.`));
      dialog(known ? `Propose your change to ${L.name}` : `Propose ${L.name || 'a new level'}`, [...notes.map((n) => el('div', { className: 'f ' + n[0], textContent: n[1] })), el('ol', {}, steps)]);
    }
    // what to know before proposing a level
    function checks() {
      const out = [], r = G.route.check(ed.level());
      if (!r) out.push(['error', 'It has no exit: place an End or an Exit zone.']); else if (!r.ok) out.push(['error', r.msg + '.']);
      try { const L = compiled(); if (L.unplayed.length) out.push(['warn', 'The game does not play these yet: ' + L.unplayed.join(', ') + '.']);
        if (!L.hintPlan || !L.hintPlan.length) out.push(['warn', 'It has no way to win written down, so the tests cannot try it. Use Find a way in the level panel.']); else if (planWins(L) < 4) out.push(['error', 'Its way to win no longer works. Change it, or use Find a way in the level panel.']); } catch (e) { out.push(['error', 'It does not load: ' + e.message]); }
      if (!out.length) out.push(['ok', 'It loads, the exit can be reached, and its way to win works.']);
      return out;
    }

    return {
      svg, currentSvg, props, chargeProps, levelProps, openDialog, propose,
      get kind() { return kind; },
      newZone: (id, x, y) => ({ id, type: 'zone', as: kind, x, y, w: kind === 'gate' || kind === 'membrane' ? 8 : 4, h: kind === 'gate' || kind === 'membrane' ? 1.5 : 4 }),
      kindProps: (box) => { box.append(el('h3', { textContent: 'Zone to place' })); const row = el('div', { className: 'row' }); for (const k of P.ZONES) row.append(el('button', { textContent: NAMES[k], className: k === kind ? 'on' : '', on: { click: () => { kind = k; ed.render(); } } })); box.append(row, el('p', { className: 'muted', textContent: P.labelOf(kind) })); },
    };
  };
})();
