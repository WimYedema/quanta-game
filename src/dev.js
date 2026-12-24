/* Quanta — developer mode: see the forces and turn the knobs while you play. Key D, or index.html?dev=1.
 * What it draws comes from the engine's own functions (S.field, S.bond). What it changes stays when you close it, so you can play
 * without the drawing (a mark in the corner says so), until you pick "The game now" or load the page again. It is a tool: the visual grammar does not apply to it. */
(function () {
  'use strict';
  const Q = window.Quanta, S = Q.sim, G = window.QuantaGrammar, C = S.C, KEY = 'quanta.dev', K = G.C.COL;
  // key, label, lowest, highest, step, where it lives (C: a constant of the engine for the whole game; F: the pulses of this level)
  const KNOBS = [
    ['DECAY', 'Decay: 1 = with distance, 2 = with its square', 0.5, 3, 0.1, 'C'], ['CHARGE', 'Strength', 1, 100, 1, 'C'], ['RANGE', 'Felt up to (g)', 6, 40, 1, 'C'], ['SOFT', 'Softness close by (g)', 0.3, 5, 0.1, 'C'],
    ['on', 'Pulse (g)', 2, 24, 1, 'F'], ['off', 'Gap (g)', 2, 60, 1, 'F'], ['speed', 'Speed (g/s)', 3, 25, 0.5, 'F'],
    ['HOLD', 'The swarm holds together', 0.05, 2, 0.05, 'C'], ['DRAG', 'Drag', 0, 1.5, 0.05, 'C'],
    ['TEMPO', 'Beats a minute (all flows go along)', 90, 140, 1, 'C'], ['CUR', 'Glide it brings you to (g/s)', 0, 16, 1, 'C'], ['RUSH', 'Rush on a kick (g/s)', 0, 24, 1, 'C'], ['STEER', 'Turns you along in bends', 0, 1, 0.05, 'C'],
  ];
  const HEADS = { DECAY: 'Charge, for the whole game', on: 'Pulses, for this level', HOLD: 'The swarm, for the whole game', TEMPO: 'The beat and the current, for the whole game' };
  const PRESETS = [['The game now', null], ['Shorter, stronger pulse', { CHARGE: 10, on: 7 }]];
  const SHOW = [['field', 'Pull on you: arrows and shading'], ['wave', 'The wave: pull along the middle'], ['forces', 'Forces on each particle']];
  let box = null, tag = null, own = null, now = {}, show = { field: true, wave: true, forces: true }, cells = null, cellsOf = null, timer = 0;
  const game = () => window.QuantaGame, pulsed = () => game().flows.filter((f) => f.pulse);
  const el = (tag, props = {}, kids = []) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

  function read() { const f = pulsed()[0], v = {}; for (const [k, , , , , w] of KNOBS) if (w === 'C') v[k] = C[k]; else if (f) v[k] = k === 'speed' ? f.speed || 14 : f.pulse[k]; return v; }
  function apply(v) {
    for (const [k, , , , , w] of KNOBS) if (w === 'C' && v[k] != null) C[k] = v[k];
    for (const f of pulsed()) { if (v.on != null) f.pulse.on = v.on; if (v.off != null) f.pulse.off = v.off; if (v.speed != null) f.speed = v.speed; }
    for (const f of game().world.flows) if (f.pulse && v.speed != null) f.speed = v.speed;      // the pulse itself is the level's own object
    now = read();
  }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ now, show })); } catch (e) { /* storage unavailable */ } };

  // ------------------------------------------------------------------ the panel
  function build() {
    const css = '#dev{position:fixed;right:10px;top:50px;width:268px;max-height:calc(100vh - 70px);overflow-y:auto;box-sizing:border-box;padding:10px 12px;background:#EEE5D3;border:2px solid #16130F;color:#16130F;font:500 12px/1.3 Archivo,system-ui,sans-serif}#dev h4{margin:10px 0 2px;font-size:11px;letter-spacing:.06em;text-transform:uppercase}#dev label{display:block;margin:5px 0}#dev label b{float:right}#dev input[type=range]{width:100%;margin:2px 0;accent-color:#7B2D9B}#dev button,#dev summary{font:inherit;font-weight:700;cursor:pointer}#dev button{background:#EEE5D3;border:1px solid #16130F;padding:4px 7px;margin:2px 4px 2px 0}#dev button.on{background:#16130F;color:#EEE5D3}#dev textarea{width:100%;box-sizing:border-box;font:11px monospace}#dev .m{color:#6F665A}';
    const knob = ([k, label, lo, hi, st]) => { const b = el('b'), i = el('input', { type: 'range', min: lo, max: hi, step: st }); i.dataset.k = k; i.oninput = () => { apply({ [k]: +i.value }); b.textContent = i.value; keep(); }; i.onchange = () => i.blur(); return el('label', {}, [label, b, i]); };
    const body = [el('div', { className: 'm', textContent: 'D hides this; your values stay until you pick "The game now" or load the page again.' }), el('h4', { textContent: 'Start from' }), el('div', {}, PRESETS.map(([n, v]) => el('button', { textContent: n, onclick: (e) => { apply(Object.assign({}, own, v)); sync(); keep(); e.target.blur(); } })))];
    for (const x of KNOBS) { if (HEADS[x[0]]) body.push(el('h4', { textContent: HEADS[x[0]] })); body.push(knob(x)); }
    body.push(el('h4', { textContent: 'Time' }), el('div', { id: 'devtime' }, [['Stop', 0], ['¼', 0.25], ['½', 0.5], ['Normal', 1]].map(([n, v]) => { const b = el('button', { textContent: n, onclick: () => { game().time = v; sync(); b.blur(); } }); b.dataset.v = v; return b; })));
    body.push(el('h4', { textContent: 'Show' }), ...SHOW.map(([k, n]) => { const i = el('input', { type: 'checkbox', checked: show[k], onchange: () => { show[k] = i.checked; i.blur(); keep(); } }); return el('label', {}, [i, ' ' + n]); }), el('div', { id: 'devnow', className: 'm' }));
    const copy = el('button', { textContent: 'Copy the values', onclick: async () => { const t = JSON.stringify(now); try { await navigator.clipboard.writeText(t); copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy the values'; }, 1500); } catch (e) { const a = el('textarea', { value: t, rows: 4 }); copy.after(a); a.select(); } copy.blur(); } });
    body.push(copy);
    box = el('details', { id: 'dev', open: true }, [el('summary', { textContent: 'Developer mode' }), el('style', { textContent: css }), ...body]); document.body.append(box); sync();
  }
  function sync() { for (const i of box.querySelectorAll('input[type=range]')) { const v = now[i.dataset.k]; i.disabled = v == null; if (v != null) { i.value = v; i.parentNode.querySelector('b').textContent = +(+v).toFixed(2); } } for (const b of box.querySelectorAll('#devtime button')) b.className = +b.dataset.v === game().time ? 'on' : ''; }
  // how the ride goes, a few times a second
  function report() {
    const s = game().sim, P = s.parts.filter((p) => !p.home), n = P.length || 1, near = P.filter((p) => Math.hypot(p.x - s.cx, p.y - s.cy) < 4).length, wall = P.filter((p) => s.world.solids.some((q) => p.x > q.bb[0] - 0.5 && p.x < q.bb[2] + 0.5 && p.y > q.bb[1] - 0.5 && p.y < q.bb[3] + 0.5 && G.distToShape([p.x, p.y], q.P) < 0.5)).length;
    document.getElementById('devnow').textContent = `Close together ${Math.round(100 * near / n)}% · against a wall ${Math.round(100 * wall / n)}% · ${Math.hypot(s.vx, s.vy).toFixed(1)} g/s · ${s.parts.length} left`;
  }

  // ------------------------------------------------------------------ drawing, in grid units, under the swarm
  // the places the swarm can get to from Start, on a 1g grid
  function reach(w) {
    const [x0, y0, x1, y1] = w.box, seen = new Set(), out = [], todo = [[Math.floor(w.start[0]) + 0.5, Math.floor(w.start[1]) + 0.5]], free = (x, y) => !w.solids.some((s) => x > s.bb[0] && x < s.bb[2] && y > s.bb[1] && y < s.bb[3] && G.inside([x, y], s.P));
    while (todo.length) { const [x, y] = todo.pop(), k = x + ',' + y; if (seen.has(k) || x < x0 || x > x1 || y < y0 || y > y1) continue; seen.add(k); if (!free(x, y)) continue; out.push([x, y]); todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
    return out;
  }
  function arrow(ctx, x, y, dx, dy) { const L = Math.hypot(dx, dy); if (L < 0.08) return; const h = Math.min(0.28, L * 0.45), ux = dx / L, uy = dy / L, ex = x + dx, ey = y + dy; ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.moveTo(ex - h * (ux + uy * 0.6), ey - h * (uy - ux * 0.6)); ctx.lineTo(ex, ey); ctx.lineTo(ex - h * (ux - uy * 0.6), ey - h * (uy + ux * 0.6)); }
  function draw(ctx, view) {
    const { sim, world } = game(), E = S.grains(world, sim.t), q = sim.q; if (cellsOf !== world) { if (cellsOf) { const v = read(); for (const k of ['on', 'off', 'speed']) own[k] = v[k]; now = v; sync(); } cells = reach(world); cellsOf = world; }   // another level: its pulses are its own
    if (show.field) {
      const at = cells.filter((c) => c[1] > view.top - 1 && c[1] < view.bottom + 1).map(([x, y]) => { const [fx, fy] = S.field(E, x, y); return [x, y, q * fx, q * fy, Math.hypot(fx, fy)]; });
      ctx.fillStyle = K.system; for (const [x, y, , , a] of at) { ctx.globalAlpha = Math.min(0.5, a / 40); ctx.fillRect(x - 0.5, y - 0.5, 1, 1); } ctx.globalAlpha = 1;
      ctx.strokeStyle = K.ink; ctx.lineWidth = 0.06; ctx.beginPath(); for (const [x, y, fx, fy, a] of at) { const k = Math.min(0.85, a / 12) / (a || 1); arrow(ctx, x - fx * k / 2, y - fy * k / 2, fx * k, fy * k); } ctx.stroke();
    }
    if (show.wave) {                                             // right of the line: pulled up the screen; left: held back
      const X = 4.5; ctx.fillStyle = K.paper; ctx.globalAlpha = 0.9; ctx.fillRect(0.3, view.top, 8.4, view.bottom - view.top); ctx.globalAlpha = 1;
      const up = (y) => Math.max(-4, Math.min(4, -q * S.field(E, world.start[0], y)[1] * 0.3)); ctx.beginPath(); ctx.moveTo(X, view.top); for (let y = view.top; y <= view.bottom; y += 0.5) ctx.lineTo(X + up(y), y); ctx.lineTo(X, view.bottom); ctx.closePath(); ctx.fillStyle = K.system; ctx.globalAlpha = 0.35; ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = K.system; ctx.lineWidth = 0.12; ctx.stroke();
      ctx.strokeStyle = K.ink; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.moveTo(X, view.top); ctx.lineTo(X, view.bottom); ctx.stroke(); ctx.lineWidth = 0.1; ctx.beginPath(); arrow(ctx, X - 4, sim.cy, 8, 0); ctx.stroke();
      ctx.fillStyle = K.ink; ctx.font = '700 0.8px Archivo, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('back', 0.6, sim.cy - 0.5); ctx.textAlign = 'right'; ctx.fillText('forward', 8.4, sim.cy - 0.5); ctx.textAlign = 'left';
    }
    if (show.forces) for (const [col, f] of [[K.ink, (p) => S.field(E, p.x, p.y).map((v) => v * p.q)], [K.system, (p) => S.bond(sim, p)]]) { ctx.strokeStyle = col; ctx.lineWidth = 0.09; ctx.beginPath(); for (const p of sim.parts) if (!p.home) { const [x, y] = f(p), a = Math.hypot(x, y), k = Math.min(2, a / 10) / (a || 1); arrow(ctx, p.x, p.y, x * k, y * k); } ctx.stroke(); }
  }

  // closed, but not the game's own values: say so
  function mark() { if (KNOBS.every(([k]) => now[k] === own[k])) return; tag = el('button', { textContent: 'Your own values · D', onclick: toggle }); tag.style.cssText = 'position:fixed;right:10px;bottom:10px;padding:3px 7px;background:#EEE5D3;border:1px solid #16130F;color:#16130F;font:700 11px Archivo,system-ui,sans-serif;cursor:pointer'; document.body.append(tag); }
  function toggle() {
    if (box) { clearInterval(timer); box.remove(); box = null; game().overlay = null; game().time = 1; mark(); return; }
    if (!own) { own = read(); now = Object.assign({}, own); try { const k = JSON.parse(localStorage.getItem(KEY)); if (k) { Object.assign(show, k.show); apply(k.now); } } catch (e) { /* nothing kept */ } }
    if (tag) { tag.remove(); tag = null; }
    build(); game().overlay = draw; timer = setInterval(report, 200);
  }
  Q.dev = { toggle, PRESETS };
})();
