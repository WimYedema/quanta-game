/* Quanta — simple level editor: a list of items plus a live preview. Levels are stored in this browser
 * (localStorage 'quanta.custom') and appear after the built-in levels in the game. */
(function () {
  'use strict';
  const B = window.Quanta.builder, builtinCount = window.Quanta.levels.length;
  const KEY = 'quanta.custom';
  const side = document.getElementById('side'), cv = document.getElementById('cv'), ctx = cv.getContext('2d'), statusEl = document.getElementById('status');

  const PR = 6;   // drawn particle radius (world px)
  let note = '', solveMsg = '', job = null;
  let specs = [];
  try { specs = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { specs = []; }
  for (const sp of specs) { sp.items = (sp.items || []).filter((it) => B.ITEMS[it.type]); sp.states = (sp.states || []).filter((x) => x !== 'H'); }
  if (!specs.length) specs = [starter()];
  let cur = Math.min(specs.length - 1, Math.max(0, parseInt(new URLSearchParams(location.search).get('edit') || '0', 10) || 0)), sel = -1, scrollY = 0, sc = 1, dragging = false, io = '';

  function starter() {
    const sp = B.newSpec(); sp.name = 'My level'; sp.length = 1400; sp.states = ['P', 'M', 'D'];
    sp.items = [Object.assign(B.defaults('field'), { x: 0, y: 1100, w: 440, h: 300, dir: 'right', strength: 0.5 }),
      Object.assign(B.defaults('row'), { y: 1000, x0: 440, x1: 640 }), Object.assign(B.defaults('field'), { x: 440, y: 700, w: 200, h: 700, dir: 'up', strength: 0.5 }),
      Object.assign(B.defaults('exit'), { y: 0, h: 600 })];
    return sp;
  }
  const spec = () => specs[cur];
  function save() { try { localStorage.setItem(KEY, JSON.stringify(specs)); note = 'saved'; } catch (e) { note = 'could not save (storage unavailable)'; } draw(); }

  // ------------------------------------------------------------ sidebar
  const el = (tag, props, kids) => { const e = document.createElement(tag); Object.assign(e, props || {}); for (const k of kids || []) e.append(k); return e; };
  function field(f, obj, onchange) {
    let input;
    if (f.t === 'sel') { input = el('select'); for (const [v, l] of f.o) input.append(el('option', { value: v, textContent: l })); input.value = obj[f.k] != null ? obj[f.k] : f.d; }
    else if (f.t === 'bool') { input = el('input', { type: 'checkbox', checked: !!obj[f.k] }); }
    else if (f.t === 'area') { input = el('textarea', { value: obj[f.k] != null ? obj[f.k] : f.d }); }
    else if (f.t === 'text') { input = el('input', { type: 'text', value: obj[f.k] != null ? obj[f.k] : f.d }); }
    else { input = el('input', { type: 'number', value: obj[f.k] != null ? obj[f.k] : f.d, step: 'any' }); }
    input.addEventListener('change', () => { obj[f.k] = f.t === 'bool' ? input.checked : f.t === 'num' ? parseFloat(input.value) : input.value; save(); if (f.k === 'name') renderSide(); });
    return el('label', { className: f.t === 'bool' ? 'check' : '' }, f.t === 'bool' ? [input, f.l] : [f.l, input]);
  }
  function renderSide() {
    side.innerHTML = '';
    const sp = spec();
    const pick = el('select', { style: 'width:100%' });
    specs.forEach((s, i) => pick.append(el('option', { value: i, textContent: (builtinCount + i + 1) + ' · ' + s.name })));
    pick.value = cur; pick.addEventListener('change', () => { cur = +pick.value; sel = -1; fit(); renderSide(); draw(); });
    side.append(el('h3', { textContent: 'Level' }), pick);
    side.append(el('div', { className: 'row' }, [
      el('button', { className: 'primary', textContent: '▶ Play', onclick: () => { save(); window.open('index.html?level=' + (builtinCount + cur + 1), '_blank'); } }),
      el('button', { textContent: 'New', onclick: () => { specs.push(Object.assign(B.newSpec(), { name: 'Level ' + (specs.length + 1) })); cur = specs.length - 1; sel = -1; save(); fit(); renderSide(); } }),
      el('button', { textContent: 'Copy', onclick: () => { specs.push(JSON.parse(JSON.stringify(sp))); specs[specs.length - 1].name += ' copy'; cur = specs.length - 1; save(); renderSide(); } }),
      el('button', { className: 'danger', textContent: 'Delete', onclick: () => { if (confirm('Delete this level?')) { specs.splice(cur, 1); if (!specs.length) specs.push(starter()); cur = Math.max(0, cur - 1); sel = -1; save(); fit(); renderSide(); } } }),
    ]));
    const out = el('div', { style: 'color:#9fb4de;margin:6px 0;white-space:pre-wrap', textContent: solveMsg });
    side.append(el('div', { className: 'row' }, [el('button', { textContent: job ? 'Stop checking' : 'Can it be beaten?', onclick: () => { if (job) { job = null; solveMsg = 'stopped'; renderSide(); } else check(); } })]), out);
    side.append(el('h3', { textContent: 'Settings' }));
    for (const f of B.SETTINGS) side.append(field(f, sp, () => {}));
    const stRow = el('div', { className: 'row' }, ['P', 'M', 'D', 'I'].map((s) => {
      const c = el('input', { type: 'checkbox', checked: sp.states.includes(s) });
      c.addEventListener('change', () => { sp.states = c.checked ? sp.states.concat(s) : sp.states.filter((x) => x !== s); save(); });
      return el('label', { className: 'check' }, [c, { P: 'Plus', M: 'Minus', D: 'Dense' }[s]]);
    }));
    side.append(el('h3', { textContent: 'States the player may use (the first one is where you start)' }), stRow);
    side.append(el('h3', { textContent: 'Items (' + sp.items.length + ')' }));
    sp.items.forEach((it, i) => side.append(el('button', { className: 'item' + (i === sel ? ' sel' : ''), textContent: B.ITEMS[it.type].label + (it.y != null ? '  ·  y ' + Math.round(it.y) : ''), onclick: () => { sel = i; renderSide(); draw(); } })));
    const add = el('select', { style: 'flex:1' }); for (const [k, v] of Object.entries(B.ITEMS)) add.append(el('option', { value: k, textContent: v.label }));
    side.append(el('div', { className: 'row' }, [add, el('button', { textContent: '+ Add', onclick: () => { const it = B.defaults(add.value); it.y = Math.round((scrollY + cv.clientHeight / sc / 2) / 10) * 10; sp.items.push(it); sel = sp.items.length - 1; save(); renderSide(); } })]));
    if (sel >= 0 && sp.items[sel]) {
      const it = sp.items[sel];
      side.append(el('h3', { textContent: 'Selected: ' + B.ITEMS[it.type].label }));
      for (const f of B.ITEMS[it.type].fields) side.append(field(f, it, () => {}));
      side.append(el('div', { className: 'row' }, [
        el('button', { className: 'danger', textContent: 'Remove item', onclick: () => { sp.items.splice(sel, 1); sel = -1; save(); renderSide(); } }),
        el('button', { textContent: 'Duplicate', onclick: () => { const c = JSON.parse(JSON.stringify(it)); if (c.y != null) c.y -= 120; sp.items.push(c); sel = sp.items.length - 1; save(); renderSide(); } })]));
    }
    side.append(el('h3', { textContent: 'Share' }));
    const ta = el('textarea', { id: 'io', value: io || JSON.stringify(sp) });
    side.append(ta, el('div', { className: 'row' }, [
      el('button', { textContent: 'Show this level as text', onclick: () => { io = JSON.stringify(spec()); ta.value = io; } }),
      el('button', { textContent: 'Import text as new level', onclick: () => { try { const o = JSON.parse(ta.value); if (!o || !Array.isArray(o.items)) throw new Error('not a level'); specs.push(o); cur = specs.length - 1; sel = -1; io = ''; save(); fit(); renderSide(); } catch (e) { note = 'could not read that: ' + e.message; draw(); } } })]));
    side.append(el('p', { style: 'color:#7f93bb', textContent: 'Levels are stored in this browser. Copy the text to keep a backup or to send a level to someone.' }));
  }

  // "can it be beaten?": a beam search over state changes on copies of the real simulation, in slices so the page stays usable
  function check() {
    let L; try { L = B.compile(spec()); } catch (e) { solveMsg = 'cannot build this level: ' + e.message; renderSide(); return; }
    const my = (job = window.Quanta.solver.start(L, { width: 45, maxT: 60 })); solveMsg = 'checking…'; renderSide();
    (function tick() {
      if (job !== my) return;
      my.step(30);
      if (!my.done) { solveMsg = 'checking… ' + Math.round(100 * Math.max(0, my.progress || 0)) + '% of the way (' + my.t.toFixed(0) + ' s tried)'; const o = side.querySelector('div[style*="pre-wrap"]'); if (o) o.textContent = solveMsg; setTimeout(tick, 0); return; }
      job = null;
      if (my.result) solveMsg = 'Yes: beaten in about ' + my.result.t.toFixed(0) + ' s.\nOne way: ' + my.result.plan.map((p) => ({ N: 'Neutral', P: 'Plus', M: 'Minus', D: 'Dense' }[p[1]] + ' at ' + p[0].toFixed(1) + ' s')).join(', ') + '.';
      else solveMsg = 'No way through found. It may be impossible, or just very tight: check that every door can be passed in some state and that a field can carry you toward each gap.';
      renderSide();
    })();
  }

  // ------------------------------------------------------------ preview
  function fit() { const H = B.compile(spec()).size.h; scrollY = Math.max(-60, H - cv.clientHeight / sc + 40); }
  function resize() { cv.width = cv.clientWidth * devicePixelRatio; cv.height = cv.clientHeight * devicePixelRatio; sc = Math.min(0.85, (cv.clientWidth - 40) / (LW() + 60)); draw(); }
  const LW = () => { const w = Number(spec().width); return Number.isFinite(w) && w > 0 ? Math.max(480, Math.min(4000, w)) : 640; };   // the chamber's width
  const X = (x) => (x - 320) * sc + cv.clientWidth / 2, Y = (y) => (y - scrollY) * sc;
  const COL = { plus: '#ff6a55', minus: '#4aa3ff', heavy: '#b48cff', tiny: '#ffb347', charged: '#e8eefc', fits: '#9ec5ff' };
  const SC = { N: '#cdd6e4', P: '#ff6a55', M: '#4aa3ff', D: '#b48cff', H: '#ffb347' };
  function draw() {
    const w = cv.clientWidth, h = cv.clientHeight;
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); ctx.fillStyle = '#080b12'; ctx.fillRect(0, 0, w, h);
    let L; try { L = B.compile(spec()); } catch (e) { statusEl.textContent = 'cannot build this level: ' + e.message; return; }
    const H = L.size.h;
    ctx.fillStyle = '#0b0f1a'; ctx.fillRect(X(0), Y(0), LW() * sc, H * sc);
    ctx.font = '10px system-ui'; ctx.textAlign = 'left';
    for (let y = 0; y <= H; y += 100) { ctx.strokeStyle = y % 500 ? 'rgba(120,150,210,.07)' : 'rgba(120,150,210,.18)'; ctx.beginPath(); ctx.moveTo(X(0), Y(y)); ctx.lineTo(X(LW()), Y(y)); ctx.stroke(); ctx.fillStyle = '#566a94'; ctx.fillText(String(y), X(0) - 34, Y(y) + 3); }
    for (const z of L.zones) {
      if (z.kind === 'stream' && z.pts) {                                // a bent stream: its band and centre line, with an arrow at the end
        ctx.save(); ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(110,220,210,0.14)'; ctx.lineWidth = z.width * sc; ctx.beginPath();
        z.pts.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); ctx.stroke();
        ctx.strokeStyle = 'rgba(130,230,220,0.7)'; ctx.lineWidth = 1.5; ctx.setLineDash(z.gate ? [4, 3] : []); ctx.stroke(); ctx.setLineDash([]);
        const a = z.pts[z.pts.length - 2], b = z.pts[z.pts.length - 1], an = Math.atan2(b[1] - a[1], b[0] - a[0]);
        ctx.translate(X(b[0]), Y(b[1])); ctx.rotate(an); ctx.beginPath(); ctx.moveTo(-10, -6); ctx.lineTo(0, 0); ctx.lineTo(-10, 6); ctx.stroke(); ctx.restore();
        continue;
      }
      if (z.kind === 'stream') {
        const dx = z.x2 - z.x1, dy = z.y2 - z.y1, L = Math.hypot(dx, dy) * sc;
        ctx.save(); ctx.translate(X((z.x1 + z.x2) / 2), Y((z.y1 + z.y2) / 2)); ctx.rotate(Math.atan2(dy, dx));
        ctx.fillStyle = 'rgba(110,220,210,0.14)'; ctx.fillRect(-L / 2, -z.width * sc / 2, L, z.width * sc); ctx.strokeStyle = 'rgba(130,230,220,0.7)'; ctx.setLineDash(z.gate ? [4, 3] : []);
        ctx.strokeRect(-L / 2, -z.width * sc / 2, L, z.width * sc); ctx.setLineDash([]);
        ctx.beginPath(); ctx.moveTo(-L / 2 + 6, 0); ctx.lineTo(L / 2 - 6, 0); ctx.lineTo(L / 2 - 14, -5); ctx.moveTo(L / 2 - 6, 0); ctx.lineTo(L / 2 - 14, 5); ctx.stroke(); ctx.restore();
        continue;
      }
      if (z.kind === 'switch') {
        const gc = B.GATE_COLORS[(z.acts && z.acts[0] ? z.acts[0].gate : 'a')] || '#fff';
        ctx.fillStyle = gc + '33'; ctx.fillRect(X(z.x), Y(z.y), z.w * sc, z.h * sc); ctx.strokeStyle = gc; ctx.setLineDash([2, 4]); ctx.strokeRect(X(z.x), Y(z.y), z.w * sc, z.h * sc); ctx.setLineDash([]);
        ctx.fillStyle = z.needs === 'P' ? '#ff6a55' : z.needs === 'M' ? '#4aa3ff' : z.needs === 'D' ? '#b48cff' : '#cdd6e4'; ctx.font = '700 14px system-ui';
        ctx.fillText((z.needs === 'P' ? '+' : z.needs === 'M' ? '\u2212' : z.needs === 'D' ? 'D' : z.needs === 'cargo' ? '\u25ce' : '\u2022') + (z.acts && z.acts.some((a) => a.to === 'toggle') ? ' \u21c4' : '') + (z.hold ? ' hold' : ''), X(z.x) + 4, Y(z.y) + 16); ctx.font = '10px system-ui';
        continue;
      }
      if (z.kind === 'resonator' || z.kind === 'radiation') {
        const c = z.kind === 'resonator' ? (B.GATE_COLORS[(z.acts && z.acts[0] ? z.acts[0].gate : 'a')] || '#ffd36b') : '#ffe16e';
        ctx.fillStyle = c + '1e'; ctx.fillRect(X(z.x), Y(z.y), z.w * sc, z.h * sc); ctx.strokeStyle = c; ctx.setLineDash([8, 5]); ctx.strokeRect(X(z.x), Y(z.y), z.w * sc, z.h * sc); ctx.setLineDash([]);
        ctx.fillStyle = c; ctx.fillText(z.kind === 'resonator' ? 'RESONATOR \u266a ' + z.need + ' on a ' + z.beat + ' s beat' : 'RADIATION \u2622 ' + z.rate + '/s', X(z.x) + 6, Y(z.y) + 13);
        continue;
      }
      if (z.kind === 'magnet' || z.kind === 'source') {
        const c = z.kind === 'magnet' ? '190,150,255' : (z.feeds === 'P' ? '255,106,85' : z.feeds === 'M' ? '74,163,255' : '180,140,255');
        ctx.fillStyle = 'rgba(' + c + ',0.12)'; ctx.fillRect(X(z.x), Y(z.y), z.w * sc, z.h * sc); ctx.strokeStyle = 'rgba(' + c + ',0.6)'; ctx.setLineDash(z.kind === 'source' ? [3, 3] : []); ctx.strokeRect(X(z.x), Y(z.y), z.w * sc, z.h * sc); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(' + c + ',0.95)'; ctx.fillText(z.kind === 'magnet' ? 'MAGNET ' + (z.strength > 0 ? '\u21bb' : '\u21ba') + ' Plus' : 'SOURCE \u2192 ' + ({ P: 'Plus', M: 'Minus', D: 'Dense' }[z.feeds]), X(z.x) + 6, Y(z.y) + 13);
        continue;
      }
      const goal = z.kind === 'goal', cur = z.kind === 'current', drn = z.kind === 'drain', c = goal ? '80,255,160' : drn ? '255,80,80' : cur ? '120,225,215' : '255,106,85';
      ctx.fillStyle = 'rgba(' + c + ',' + (goal ? 0.14 : 0.10) + ')'; ctx.fillRect(X(z.x), Y(z.y), z.w * sc, z.h * sc);
      ctx.strokeStyle = 'rgba(' + c + ',0.35)'; ctx.strokeRect(X(z.x), Y(z.y), z.w * sc, z.h * sc);
      if (goal) { ctx.fillStyle = 'rgba(120,255,190,0.9)'; ctx.fillText('EXIT', X(z.x) + 6, Y(z.y) + 13); continue; }
      if (drn) { ctx.fillStyle = 'rgba(255,120,110,0.9)'; ctx.fillText('DRAIN', X(z.x) + 6, Y(z.y) + 13); continue; }
      const ang = Math.atan2(z.fy, z.fx); ctx.save(); ctx.beginPath(); ctx.rect(X(z.x), Y(z.y), z.w * sc, z.h * sc); ctx.clip();
      ctx.strokeStyle = (cur ? 'rgba(130,230,220,' : 'rgba(255,130,105,') + (0.25 + 0.3 * z.strength) + ')'; ctx.lineWidth = 2;
      for (let gx = z.x + 25; gx < z.x + z.w; gx += 50) for (let gy = z.y + 25; gy < z.y + z.h; gy += 50) {
        const px = X(gx), py = Y(gy); ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
        ctx.beginPath(); ctx.moveTo(-8 * sc, -7 * sc); ctx.lineTo(4 * sc, 0); ctx.lineTo(-8 * sc, 7 * sc); ctx.stroke(); ctx.restore();
      }
      ctx.restore(); ctx.lineWidth = 1;
    }
    for (const wl of L.walls) {
      if (wl.side || (wl.y < 0 && wl.h <= 40) || wl.y >= H) continue;
      if (wl.kind === 'membrane') { const f = wl.filter, c = COL[f.kind] || '#fff'; ctx.fillStyle = c + (f.kind === 'fits' ? '88' : '55'); ctx.fillRect(X(wl.x), Y(wl.y), wl.w * sc, Math.max(2, wl.h * sc)); if (f.kind !== 'fits') { ctx.strokeStyle = c; ctx.strokeRect(X(wl.x), Y(wl.y), wl.w * sc, wl.h * sc); } }
      else if (wl.kind === 'ice') { ctx.fillStyle = 'rgba(150,230,255,.45)'; ctx.fillRect(X(wl.x), Y(wl.y), wl.w * sc, wl.h * sc); }
      else if (wl.gate) { const gc = B.GATE_COLORS[wl.gate] || '#fff'; ctx.fillStyle = gc + (wl.startOpen ? '22' : '66'); ctx.fillRect(X(wl.x), Y(wl.y), wl.w * sc, wl.h * sc); ctx.strokeStyle = gc; ctx.setLineDash(wl.startOpen ? [3, 4] : []); ctx.strokeRect(X(wl.x), Y(wl.y), wl.w * sc, wl.h * sc); ctx.setLineDash([]); }
      else { ctx.fillStyle = wl.plate ? (wl.plate > 0 ? '#ff6a55' : '#4aa3ff') : wl.track ? '#33405f' : '#27324d'; ctx.fillRect(X(wl.x), Y(wl.y), wl.w * sc, Math.max(1.5, wl.h * sc)); if (wl.beat) { ctx.fillStyle = '#ffd36b'; ctx.fillText('\u21c5 ' + wl.beat + 's', X(wl.x + wl.w) + 3, Y(wl.y) + 10); } }   // plates: red +, blue −; one that flips on a beat says so
    }
    for (const o of L.objs) {
      if (o.kind === 'core') {
        ctx.fillStyle = '#ff8fd0'; ctx.beginPath(); ctx.arc(X(o.x), Y(o.y), 7, 0, 6.3); ctx.fill(); ctx.strokeStyle = '#ff8fd0'; ctx.beginPath(); ctx.arc(X(o.x), Y(o.y), 12, 0, 6.3); ctx.stroke();
        ctx.fillText('core \u2192 ' + o.grants.join(','), X(o.x) + 14, Y(o.y) + 4);
        continue;
      }
      if (o.kind === 'cargo') {
        const c = o.q > 0 ? '#ff6a55' : o.q < 0 ? '#4aa3ff' : '#cdd6e4';
        ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(o.x), Y(o.y), o.r * sc, 0, 6.3); ctx.stroke(); ctx.lineWidth = 1;
        ctx.fillStyle = c; ctx.font = '700 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText(o.q > 0 ? '+' : o.q < 0 ? '\u2212' : '\u25cb', X(o.x), Y(o.y) + 4); ctx.textAlign = 'left'; ctx.font = '10px system-ui';
        continue;
      }
      const c = o.kind === 'mote' ? '#9aa7ba' : o.kind === 'turret' ? (o.q > 0 ? '#ff6a55' : o.q < 0 ? '#4aa3ff' : '#9aa7ba') : (o.q > 0 ? '#ff6a55' : '#4aa3ff');
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(X(o.x), Y(o.y), (o.kind === 'mote' ? 3 : o.kind === 'turret' ? 8 : 10) * sc, 0, 6.3); ctx.fill();
      if (o.kind === 'turret') { ctx.fillStyle = '#fff'; ctx.fillText(o.alpha ? 'α' : o.to ? '→' + o.to : o.alt ? '±' : o.q > 0 ? '+' : '−', X(o.x) - 3, Y(o.y) + 3); }
    }
    ctx.fillStyle = '#cdd6e4'; ctx.beginPath(); ctx.arc(X(L.start.x), Y(L.start.y), 14 * sc, 0, 6.3); ctx.fill(); ctx.fillText('start', X(L.start.x) + 20, Y(L.start.y) + 4);
    ctx.strokeStyle = '#c9a0ff'; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(X(0), Y(H)); ctx.lineTo(X(LW()), Y(H)); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#c9a0ff'; ctx.fillText('sweep edge starts here', X(0) + 6, Y(H) - 5);
    const it = spec().items[sel];
    if (it && it.y != null) { ctx.strokeStyle = '#ffd36b'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(X(-20), Y(it.y)); ctx.lineTo(X(LW() + 20), Y(it.y)); ctx.stroke(); ctx.setLineDash([]); if (it.type === 'vwall') ctx.strokeRect(X(it.x - it.w / 2), Y(it.y), it.w * sc, it.h * sc); else if (RECT[it.type]) ctx.strokeRect(X(it.x || 0), Y(it.y), (it.w == null ? LW() : it.w) * sc, it.h * sc); else if (it.type === 'row' && (it.sx0 > 0 || it.sx1 < LW())) { ctx.strokeRect(X(it.sx0 || 0), Y(it.y), ((it.sx1 == null ? LW() : it.sx1) - (it.sx0 || 0)) * sc, 30 * sc); } else if (it.x != null) { ctx.beginPath(); ctx.arc(X(it.x), Y(it.y), 14 * sc, 0, 6.3); ctx.stroke(); } }
    ghost();
    statusEl.textContent = (note ? note + ' · ' : '') + 'length ' + H + ' px · ' + L.walls.length + ' walls, ' + L.zones.length + ' zones';
  }
  // ---- direct manipulation: hit-test the items under the pointer, drag them (or their gap / edges)
  const RECT = { field: 1, exit: 1, gate: 1, switch: 1, current: 1, drain: 1, magnet: 1, source: 1, resonator: 1, radiation: 1 };
  const SNAP = (v) => Math.round(v / 10) * 10;
  const clampX = (v) => Math.max(0, Math.min(LW(), v));
  function toWorld(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - cv.clientWidth / 2) / sc + 320, y: (e.clientY - r.top) / sc + scrollY }; }
  const near = (a, b, d) => Math.abs(a - b) <= d;
  // returns {i, mode, cursor, [which]} for the item under (x, y), or null. Points first, then walls, then zones.
  function hitTest(x, y) {
    const items = spec().items, tol = 6 / sc;
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if ((it.type === 'turret' || it.type === 'drifter' || it.type === 'cargo' || it.type === 'core') && Math.hypot(x - it.x, y - it.y) < (it.r || 16) + tol) return { i, mode: 'xy', cursor: 'move' };
    }
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i], t = it.type;
      if (t === 'vwall') { if (x >= it.x - it.w / 2 - tol && x <= it.x + it.w / 2 + tol && y >= it.y - tol && y <= it.y + it.h + tol) return near(y, it.y + it.h, 8 / sc) ? { i, mode: 'height', cursor: 'ns-resize' } : { i, mode: 'xy', cursor: 'move' }; continue; }
      if (t === 'row' && (x < (it.sx0 || 0) - tol || x > (it.sx1 == null ? LW() : it.sx1) + tol)) continue;
      if (t === 'row' || t === 'sieve' || t === 'movingrow' || t === 'ice') {
        const hh = t === 'sieve' ? 30 : 30; if (y < it.y - tol || y > it.y + hh + tol) continue;
        if (t === 'row') for (const [k0, k1] of [['x0', 'x1'], ['x0b', 'x1b']]) {
          if (!(it[k1] - it[k0] > 4)) continue;
          if (near(x, it[k0], 10 / sc)) return { i, mode: 'edge', key: k0, cursor: 'ew-resize' };
          if (near(x, it[k1], 10 / sc)) return { i, mode: 'edge', key: k1, cursor: 'ew-resize' };
          if (x > it[k0] && x < it[k1]) return { i, mode: 'gap', k0, k1, cursor: 'ew-resize' };
        }
        if (t === 'sieve') { if (near(x, it.x0, 10 / sc)) return { i, mode: 'edge', key: 'x0', cursor: 'ew-resize' }; if (near(x, it.x1, 10 / sc)) return { i, mode: 'edge', key: 'x1', cursor: 'ew-resize' }; }
        if (t === 'movingrow' && near(x, it.center, it.gap / 2)) return { i, mode: 'center', cursor: 'ew-resize' };
        return { i, mode: 'y', cursor: 'ns-resize' };
      }
      if (t === 'motes' && y > it.y - 12 && y < it.y + 12) {
        if (near(x, it.x0, 10 / sc)) return { i, mode: 'edge', key: 'x0', cursor: 'ew-resize' };
        if (near(x, it.x1, 10 / sc)) return { i, mode: 'edge', key: 'x1', cursor: 'ew-resize' };
        if (x > it.x0 && x < it.x1) return { i, mode: 'y', cursor: 'ns-resize' };
      }
    }
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (!RECT[it.type]) continue;
      const zx = it.x || 0, zw = it.w == null ? LW() : it.w;
      if (y < it.y - tol || y > it.y + it.h + tol || x < zx - tol || x > zx + zw + tol) continue;
      if (near(y, it.y + it.h, 8 / sc)) return { i, mode: 'height', cursor: 'ns-resize' };
      if (near(x, zx, 8 / sc)) return { i, mode: 'zl', cursor: 'ew-resize' };
      if (near(x, zx + zw, 8 / sc)) return { i, mode: 'zr', cursor: 'ew-resize' };
      return { i, mode: 'zmove', cursor: 'move' };
    }
    return null;
  }
  let drag = null, mouse = null;
  function dragTo(e) {
    const w = toWorld(e), it = spec().items[drag.i], d = drag;
    if (d.mode === 'y') it.y = Math.max(0, SNAP(w.y - d.oy));
    else if (d.mode === 'zmove') { const zw = it.w == null ? LW() : it.w; it.x = Math.max(0, Math.min(LW() - zw, SNAP(w.x - d.ox))); it.y = Math.max(0, SNAP(w.y - d.oy)); }
    else if (d.mode === 'zl') { const r = (it.x || 0) + (it.w == null ? LW() : it.w), nx = Math.max(0, Math.min(r - 40, SNAP(w.x))); it.x = nx; it.w = r - nx; }
    else if (d.mode === 'zr') { it.w = Math.max(40, Math.min(LW() - (it.x || 0), SNAP(w.x) - (it.x || 0))); }
    else if (d.mode === 'xy') { it.x = clampX(SNAP(w.x - d.ox)); it.y = Math.max(0, SNAP(w.y - d.oy)); }
    else if (d.mode === 'height') it.h = Math.max(60, SNAP(w.y - it.y));
    else if (d.mode === 'center') it.center = clampX(SNAP(w.x - d.ox));
    else if (d.mode === 'edge') it[d.key] = clampX(SNAP(w.x));
    else if (d.mode === 'gap') { const wd = d.w1 - d.w0, s0 = Math.max(0, Math.min(LW() - wd, SNAP(d.w0 + w.x - d.sx))); it[d.k0] = s0; it[d.k1] = s0 + wd; }
    if (it.type === 'row' && d.mode === 'edge' && it[d.key.replace('1', '0')] > it[d.key.replace('0', '1')]) { /* crossed: keep it valid */ const k = d.key.endsWith('0') ? [d.key, d.key.replace('0', '1')] : [d.key.replace('1', '0'), d.key]; const t = it[k[0]]; it[k[0]] = it[k[1]]; it[k[1]] = t; d.key = d.key === k[0] ? k[1] : k[0]; }
  }
  cv.addEventListener('pointerdown', (e) => {
    const w = toWorld(e), h = hitTest(w.x, w.y);
    if (!h) { if (sel !== -1) { sel = -1; renderSide(); } draw(); return; }
    sel = h.i; const it = spec().items[h.i];
    drag = Object.assign({ ox: w.x - (it.x != null ? it.x : it.center || 0), oy: w.y - (it.y || 0), sx: w.x, w0: it[h.k0], w1: it[h.k1] }, h);
    cv.setPointerCapture(e.pointerId); renderSide(); draw();
  });
  cv.addEventListener('pointermove', (e) => {
    mouse = toWorld(e);
    if (drag) dragTo(e); else { const h = hitTest(mouse.x, mouse.y); cv.style.cursor = h ? h.cursor : 'crosshair'; }
    draw();
  });
  cv.addEventListener('pointerleave', () => { mouse = null; draw(); });
  cv.addEventListener('pointerup', () => { if (drag) { drag = null; save(); renderSide(); } });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); note = ''; scrollY += e.deltaY / sc; draw(); }, { passive: false });
  // ghost of the swarm under the pointer: its real size when loose (default), pulled together and spread wide
  function ghost() {
    if (!mouse || drag) return;
    const n = Math.max(1, Math.round(spec().startMass)), r = 0.9 * Math.sqrt(1), cx = X(mouse.x), cy = Y(mouse.y);
    const width = (k) => 86 * k * Math.sqrt(n / 22);
    ctx.save(); ctx.strokeStyle = 'rgba(205,214,228,.28)'; ctx.fillStyle = 'rgba(205,214,228,.16)'; ctx.setLineDash([3, 4]);
    ctx.setLineDash([]);
    const R = width(1) / 2 * 0.92, pr = Math.max(1.5, PR * sc);
    for (let i = 0; i < n; i++) { const a = i * 2.39996, d = R * Math.sqrt((i + 0.5) / n); ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d * sc, cy + Math.sin(a) * d * sc, pr, 0, 6.3); ctx.fill(); }
    ctx.restore();
  }
  window.addEventListener('resize', resize);
  renderSide(); resize(); fit(); draw();
})();
// the version, in a corner, so you can tell whether a change has arrived
(function () { if (typeof document === 'undefined' || !window.Quanta || !window.Quanta.version) return; const d = document.createElement('div'); d.textContent = 'v' + window.Quanta.version; d.style.cssText = 'position:fixed;right:8px;bottom:6px;font:10px system-ui;color:rgba(154,167,186,0.6);pointer-events:none'; document.body.appendChild(d); })();
