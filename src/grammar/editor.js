/* Quanta — the level editor, built on the visual grammar (src/grammar). Walls and flows are polylines drawn on the
 * grid at 0°, 45° and 90°; elements are placed on the half grid; the rules run on every change.
 * The level is kept in this browser (localStorage 'quanta.grammar.level') and can be exported as JSON. */
(function () {
  'use strict';
  const G = window.QuantaGrammar, C = G.C, KEY = 'quanta.grammar.level';
  const $ = (id) => document.getElementById(id);
  const svg = $('cv'), props = $('props'), findingsEl = $('findings'), statusEl = $('status'), hintEl = $('hint');

  // ------------------------------------------------------------------ state
  let level = load() || G.sampleLevel();
  let fi = 0;                                   // floor index
  let tool = 'select', sel = null, draft = null, hover = null, drag = null, showBelow = true;
  let view = { x: -2, y: -2, s: 12 };           // top-left in g, pixels per g
  const undo = [];
  let findings = [];

  function load() { try { const j = JSON.parse(localStorage.getItem(KEY)); return j && j.format === 'quanta-grammar/1' ? j : null; } catch (e) { return null; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(level)); } catch (e) { /* storage unavailable */ } }
  function commit() { undo.push(JSON.stringify(level)); if (undo.length > 200) undo.shift(); }
  function changed() { save(); render(); }
  const floor = () => level.floors[fi];
  const uid = (p) => p + '-' + Math.random().toString(36).slice(2, 7);

  // ------------------------------------------------------------------ tools
  const TOOLS = [
    ['select', 'Select', 'V'], ['hand', 'Pan', 'H'], null,
    ['wall', 'Wall', 'W'], ['flow', 'Flow', 'F'], ['mass', 'Mass', 'M'], null,
    ['pipe', 'Pipe', 'P'], ['drain', 'Drain', 'D'], ['source', 'Source', 'S'], ['via', 'Via', 'I'], ['grate', 'Grate', 'G'], null,
    ['observer', 'Eye', 'O'], ['emitter', 'Third', 'E'], ['checkpoint', 'Check', 'K'], null,
    ['stone', 'Stone', 'T'], ['cargo', 'Cargo', 'A'], ['core', 'Core', 'R'], ['start', 'Start', 'B'], ['text', 'Text', 'X'],
  ];
  const HINTS = {
    select: 'Click to select; drag to move; drag a square handle to move a point. Delete removes. Two-finger slide pans, pinch zooms; Space-drag also pans.',
    hand: 'Drag to pan. Pinch (or Ctrl+wheel) zooms.',
    wall: 'Click to add points: walls run at 0°, 45° or 90° on the grid. Enter or double-click finishes, Esc cancels. The back goes on the side set in the panel.',
    flow: 'Click to add points along a wall: a straight stretch snaps to a ⅓g gap from the wall or grate beside it, and its end to a grate\'s end (hold Alt not to). Widths step at 90° bends by themselves. Enter or double-click finishes.',
    mass: 'Click the corners of a black mass. Enter finishes.',
  };
  const ITEM_DEFAULTS = {
    pipe: { d: 2 }, drain: { d: 3, colour: 'M' }, source: { d: 3, colour: 'P' }, via: { to: 'F2', hidden: false },
    grate: { dir: 'h', len: 4, depth: 1, lean: 1, colour: 'M' }, observer: { dir: 90, sweep: 120, reach: 6 }, emitter: {}, checkpoint: { d: 12, entries: [180] },
    stone: {}, cargo: { charge: 'P' }, core: {}, start: {}, text: { text: 'KA RE SU', size: 1, colour: 'X' },
  };
  function buildTools() {
    const nav = $('tools'); nav.innerHTML = '';
    for (const t of TOOLS) {
      if (!t) { nav.append(document.createElement('hr')); continue; }
      const b = document.createElement('button'); b.innerHTML = `${t[1]}<kbd>${t[2]}</kbd>`; b.title = t[1] + ' (' + t[2] + ')';
      b.className = tool === t[0] ? 'on' : ''; b.onclick = () => setTool(t[0]); nav.append(b);
    }
  }
  function setTool(t) { tool = t; draft = null; buildTools(); hintEl.textContent = HINTS[t] || 'Click to place. Elements snap to the half grid.'; render(); }

  // ------------------------------------------------------------------ coordinates and snapping
  function toWorld(ev) { const r = svg.getBoundingClientRect(); return [view.x + (ev.clientX - r.left) / view.s, view.y + (ev.clientY - r.top) / view.s]; }
  const snapTo = (p, q) => [Math.round(p[0] / q) * q, Math.round(p[1] / q) * q];
  // from the previous point, keep to the 8 grid directions and whole steps of q
  /* A dragged corner point keeps its stretches at 0°, 45° or 90° to its neighbours: an end point slides along the directions
   * from its one neighbour (so it keeps that neighbour's off-grid offset, such as a flow set a gap from a wall); a middle point
   * goes to the nearest place that suits both neighbours. */
  function dragVertex(pts, i, p, q) {
    const A = pts[i - 1], B = pts[i + 1], ok45 = (a, b) => { const d = G.v.sub(b, a); if (G.v.len(d) < 1e-9) return false; const k = Math.atan2(d[1], d[0]) / (Math.PI / 4); return Math.abs(k - Math.round(k)) < 1e-6; };
    if (!A && !B) return snapTo(p, q);
    if (!A || !B) return constrain(A || B, p, q);
    const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]], cand = [constrain(A, p, q), constrain(B, p, q)];
    for (const u of dirs) for (const w of dirs) { const cr = G.v.cross(u, w); if (Math.abs(cr) < 1e-9) continue; const t = G.v.cross(G.v.sub(B, A), w) / cr; cand.push(G.v.add(A, G.v.mul(u, t)).map((v) => Math.round(v * 1e6) / 1e6)); }
    const good = cand.filter((c) => ok45(A, c) && ok45(c, B));
    if (!good.length) return snapTo(p, q);
    return good.reduce((m, c) => (G.v.len(G.v.sub(c, p)) < G.v.len(G.v.sub(m, p)) ? c : m));
  }
  function constrain(prev, p, q) {
    const d = G.v.sub(p, prev), L = G.v.len(d); if (L < 1e-9) return prev.slice();
    const k = Math.round(Math.atan2(d[1], d[0]) / (Math.PI / 4)), a = k * Math.PI / 4, u = [Math.round(Math.cos(a) * 1e6) / 1e6, Math.round(Math.sin(a) * 1e6) / 1e6];
    const diag = Math.abs(u[0]) > 0 && Math.abs(u[1]) > 0, along = G.v.dot(d, u), step = diag ? q * Math.SQRT2 : q, n = Math.max(1, Math.round(along / step));
    const out = G.v.add(prev, G.v.mul(u, n * step));
    return [Math.round(out[0] * 1e6) / 1e6, Math.round(out[1] * 1e6) / 1e6];
  }

  /* Flows snap to what they run beside: a straight segment moves across itself so its band sits a gap (⅓g) from a wall or grate
   * (sliding the corner it starts from along the segment before, or moving the whole segment if it is the first), and its end
   * stops flush with a grate's end. Hold Alt to place without it. */
  let noSnap = false;
  const r6 = (p) => p.map((x) => Math.round(x * 1e6) / 1e6);
  function flowSnapDraft(pts, side) {
    if (noSnap || pts.length < 2) return pts;
    const P = pts.map(r6), n = P.length, ws = autoWidths(P), guides = G.guides(floor());
    const a = P[n - 2], b = P[n - 1], u = G.v.unit(G.v.sub(b, a)), across = Math.abs(u[0]) < 1e-5 ? 0 : 1;
    const s = G.flowSnapAcross({ a, b, side, w: ws[n - 2] }, guides);
    if (s && s.dist > 1e-9) {
      if (n === 2) { a[across] += s.shift; b[across] += s.shift; }
      else {                                                    // slide the corner along the segment before, keeping its angle
        const before = G.v.unit(G.v.sub(a, P[n - 3]));
        if (Math.abs(before[across]) > 1e-6) {
          const a2 = G.v.add(a, G.v.mul(before, s.shift / before[across]));
          if (G.v.dot(G.v.sub(a2, P[n - 3]), before) > 0.3) { P[n - 2] = a2; b[across] += s.shift; }
        }
      }
    }
    const A = P[n - 2], e = G.flowSnapEnd({ a: A, b, side, w: ws[n - 2] }, b, guides);
    if (e != null) { const b2 = b.slice(); b2[1 - across] = e; if (G.v.dot(G.v.sub(b2, A), u) > 0.3) P[n - 1] = b2; }
    return P.map(r6);
  }
  // a whole flow being moved: the smallest shift on each axis that puts one of its straight segments a gap from a wall
  function flowSnapMove(f) {
    if (noSnap) return;
    const guides = G.guides(floor()), ws = G.flowWidths(f), best = [null, null];
    for (let i = 1; i < f.pts.length; i++) {
      const a = f.pts[i - 1], b = f.pts[i], s = G.flowSnapAcross({ a, b, side: f.side || 1, w: ws[i - 1] }, guides); if (!s) continue;
      const k = Math.abs(a[0] - b[0]) < 1e-5 ? 0 : 1; if (!best[k] || s.dist < best[k].dist) best[k] = s;
    }
    if (best[0] || best[1]) f.pts = f.pts.map((p) => r6([p[0] + (best[0] ? best[0].shift : 0), p[1] + (best[1] ? best[1].shift : 0)]));
  }
  // a dragged end point of a flow stops flush with a grate's end
  function flowSnapEndVertex(f, i) {
    if (noSnap || (i !== 0 && i !== f.pts.length - 1) || f.pts.length < 2) return;
    const j = i === 0 ? 1 : i - 1, ws = G.flowWidths(f), seg = i === 0 ? { a: f.pts[1], b: f.pts[0], side: -(f.side || 1), w: ws[0] } : { a: f.pts[j], b: f.pts[i], side: f.side || 1, w: ws[i - 1] };
    const u = G.v.unit(G.v.sub(seg.b, seg.a)), e = G.flowSnapEnd(seg, f.pts[i], G.guides(floor()));
    if (e == null) return;
    const across = Math.abs(u[0]) < 1e-5 ? 0 : 1, b2 = f.pts[i].slice(); b2[1 - across] = e;
    if (G.v.dot(G.v.sub(b2, f.pts[j]), u) > 0.3) f.pts[i] = r6(b2);
  }

  // ------------------------------------------------------------------ hit testing
  function hit(p) {
    const fl = floor(), tol = 0.7;
    for (const it of (fl.items || []).slice().reverse()) {
      if (it.type === 'mass') { if (it.pts && G.inside(p, it.pts)) return { kind: 'item', id: it.id }; continue; }
      const r = it.type === 'checkpoint' ? (it.d || 12) / 2 + 2 : it.type === 'grate' ? 0 : 1.2;
      if (it.type === 'grate') { const L = it.len || 4, h = it.depth || 1, v = it.dir === 'v'; const x0 = v ? it.x : it.x, y0 = v ? it.y : it.y - h, w = v ? h : L, hh = v ? L : h; if (p[0] >= x0 - 0.3 && p[0] <= x0 + w + 0.3 && p[1] >= y0 - 0.3 && p[1] <= y0 + hh + 0.3) return { kind: 'item', id: it.id }; continue; }
      const d = Math.hypot(p[0] - it.x, p[1] - it.y);
      if (it.type === 'checkpoint' ? Math.abs(d - (it.d || 12) / 2 - 1) < 1.2 : d < r) return { kind: 'item', id: it.id };
    }
    for (const f of (fl.flows || []).slice().reverse()) if (f.pts.length > 1 && (G.inside(p, G.flowShape(f)) || G.distToPolyline(p, f.pts) < tol)) return { kind: 'flow', id: f.id };
    for (const w of (fl.walls || []).slice().reverse()) if (w.pts.length > 1 && (G.inside(p, G.wallShape(w)) || G.distToPolyline(p, w.pts) < tol)) return { kind: 'wall', id: w.id };
    return null;
  }
  const findObj = (s) => { if (!s) return null; const fl = floor(); return (s.kind === 'wall' ? fl.walls : s.kind === 'flow' ? fl.flows : fl.items).find((o) => o.id === s.id) || null; };

  // ------------------------------------------------------------------ drawing
  function render() {
    const r = svg.getBoundingClientRect(), w = r.width / view.s, h = r.height / view.s;
    svg.setAttribute('viewBox', `${view.x} ${view.y} ${w} ${h}`);
    findings = G.rules.check({ floors: [floor()] });
    const box = level.box || [0, 0, 32.5, 70];
    let t = G.render.floorSvg(floor(), { box, below: showBelow ? level.floors[fi + 1] : null, sel: sel && sel.id, marks: findings });
    t += `<rect x="${box[0]}" y="${box[1]}" width="${box[2] - box[0]}" height="${box[3] - box[1]}" fill="none" stroke="${C.COL.ink}" stroke-width="${2 / view.s}"/>`;
    const o = findObj(sel);
    if (o && o.pts) {                                            // handles on the selected polyline
      t += `<path d="${G.render.line(o.pts)}" fill="none" stroke="${C.COL.system}" stroke-width="${1.5 / view.s}" stroke-dasharray="${4 / view.s} ${3 / view.s}"/>`;
      o.pts.forEach((p, i) => { t += `<rect x="${p[0] - 4 / view.s}" y="${p[1] - 4 / view.s}" width="${8 / view.s}" height="${8 / view.s}" fill="${C.COL.paper}" stroke="${C.COL.system}" stroke-width="${1.5 / view.s}"/>`; });
    }
    if (draft && draft.pts.length) {
      const pts = hover ? (draft.kind === 'flow' ? flowSnapDraft(draft.pts.concat([hover]), draft.obj.side || 1) : draft.pts.concat([hover])) : draft.pts;
      if (pts.length > 1) {
        if (draft.kind === 'wall') t += `<path d="${G.render.path(G.wallShape(Object.assign({}, draft.obj, { pts, corners: cornersFor('wall', pts, draft.obj.corners) })))}" fill="${C.COL.ink}" opacity="0.55"/>`;
        if (draft.kind === 'flow') { const f = Object.assign({}, draft.obj, { pts, widths: autoWidths(pts), corners: cornersFor('flow', pts, draft.obj.corners), id: 'draft' }); t += `<path d="${G.render.path(G.flowShape(f))}" fill="${f.colour === 'M' ? C.COL.M : C.COL.P}" opacity="0.55"/>`; }
        if (draft.kind === 'mass') t += `<path d="${G.render.path(pts)}" fill="${C.COL.ink}" opacity="0.4"/>`;
      }
      t += `<path d="${G.render.line(pts)}" fill="none" stroke="${C.COL.system}" stroke-width="${1.5 / view.s}"/>`;
    }
    const dot = hover && draft && draft.kind === 'flow' && draft.pts.length ? flowSnapDraft(draft.pts.concat([hover]), draft.obj.side || 1).slice(-1)[0] : hover;
    if (hover && tool !== 'select' && tool !== 'hand') t += `<circle cx="${dot[0]}" cy="${dot[1]}" r="${3 / view.s}" fill="${C.COL.system}"/>`;
    svg.innerHTML = t;
    renderFindings(); renderProps(); renderFloors();
    statusEl.textContent = `${floor().id} · ${tool}${hover ? ` · ${+hover[0].toFixed(2)}, ${+hover[1].toFixed(2)} g` : ''} · zoom ${view.s.toFixed(0)} px/g`;
  }

  function renderFloors() {
    const el = $('floors'); el.innerHTML = '';
    level.floors.forEach((f, i) => { const b = document.createElement('button'); b.textContent = f.id; b.className = i === fi ? 'on' : ''; b.onclick = () => { fi = i; sel = null; draft = null; render(); }; el.append(b); });
    const add = document.createElement('button'); add.textContent = '+ floor'; add.title = 'Add a floor below';
    add.onclick = () => { commit(); let n = level.floors.length + 1; while (level.floors.some((f) => f.id === 'F' + n)) n++; level.floors.push({ id: 'F' + n, walls: [], flows: [], items: [] }); fi = level.floors.length - 1; changed(); };
    el.append(add);
    $('name').value = level.name || '';
  }

  function renderFindings() {
    findingsEl.innerHTML = '';
    if (!findings.length) { findingsEl.innerHTML = '<div class="ok">No findings on this floor: it follows the grammar.</div>'; return; }
    for (const f of findings) {
      const b = document.createElement('button'); b.className = 'f ' + f.level; b.textContent = f.msg;
      b.onclick = () => { const o = ['walls', 'flows', 'items'].map((k) => floor()[k].find((x) => x.id === f.ref)).find(Boolean); if (o) sel = { kind: floor().walls.includes(o) ? 'wall' : floor().flows.includes(o) ? 'flow' : 'item', id: o.id }; centre(f.at); render(); };
      findingsEl.append(b);
    }
  }
  function centre(p) { const r = svg.getBoundingClientRect(); view.x = p[0] - r.width / view.s / 2; view.y = p[1] - r.height / view.s / 2; }

  // ------------------------------------------------------------------ the property panel
  const el = (tag, attrs = {}, kids = []) => { const e = document.createElement(tag); for (const k in attrs) { if (k === 'on') for (const ev in attrs.on) e.addEventListener(ev, attrs.on[ev]); else e[k] = attrs[k]; } for (const c of kids) e.append(c); return e; };
  function fieldNum(obj, k, label, d, step = 0.5) { const i = el('input', { type: 'number', step, value: obj[k] != null ? obj[k] : d }); i.addEventListener('change', () => { commit(); obj[k] = parseFloat(i.value); changed(); }); return el('label', {}, [label, i]); }
  function fieldSel(obj, k, label, options, d, onset) { const s = el('select'); for (const [v, l] of options) s.append(el('option', { value: v, textContent: l })); s.value = String(obj[k] != null ? obj[k] : d); s.addEventListener('change', () => { commit(); const v = s.value; obj[k] = isNaN(+v) || v === '' ? v : +v; if (onset) onset(obj[k]); changed(); }); return el('label', {}, [label, s]); }
  function fieldText(obj, k, label) { const i = el('input', { type: 'text', value: obj[k] || '' }); i.addEventListener('change', () => { commit(); obj[k] = i.value; changed(); }); return el('label', {}, [label, i]); }
  function fieldBool(obj, k, label) { const i = el('input', { type: 'checkbox', checked: !!obj[k] }); i.addEventListener('change', () => { commit(); obj[k] = i.checked; changed(); }); return el('label', {}, [label, i]); }
  const PAIRS_WALL = [['RS', 'face round · back slanted'], ['SR', 'face slanted · back round'], ['RC', 'face round · back cove'], ['CR', 'face cove · back round'], ['SC', 'face slanted · back cove'], ['CS', 'face cove · back slanted'], ['RR', 'same (forbidden)']];
  const PAIRS_FLOW = [['RS', 'inner round · outer slanted'], ['SR', 'inner slanted · outer round'], ['RR', 'same (forbidden)']];

  function renderProps() {
    props.innerHTML = '';
    const o = findObj(sel);
    if (!o) {
      props.append(el('h3', { textContent: 'Level' }));
      const box = level.box || (level.box = [0, 0, 32.5, 70]);
      props.append(fieldNum({ get w() { return box[2]; }, set w(v) { box[2] = v; } }, 'w', 'Width (g)', 32.5), fieldNum({ get h() { return box[3]; }, set h(v) { box[3] = v; } }, 'h', 'Height (g)', 70));
      props.append(el('label', {}, ['Show the floor below', el('input', { type: 'checkbox', checked: showBelow, on: { change: (e) => { showBelow = e.target.checked; render(); } } })]));
      props.append(el('div', { className: 'row' }, [el('button', { textContent: 'Delete this floor', on: { click: () => { if (level.floors.length < 2) return; if (!confirm('Delete floor ' + floor().id + '?')) return; commit(); level.floors.splice(fi, 1); fi = Math.max(0, fi - 1); changed(); } } })]));
      props.append(el('p', { className: 'muted', textContent: 'Select a wall, flow or element to edit it. Every rule of the specimen (docs/specimen) is checked below as you build.' }));
      return;
    }
    const head = { wall: 'Wall', flow: 'Flow' }[sel.kind] || o.type;
    props.append(el('h3', { textContent: head + ' · ' + o.id }));
    if (sel.kind === 'wall') {
      props.append(fieldSel(o, 'weight', 'Weight', [['razor', 'razor (tunnelling)'], ['thin', 'thin'], ['std', 'standard'], ['heavy', 'heavy']], 'std'));
      props.append(el('div', { className: 'row' }, [el('button', { textContent: 'Back to the other side', on: { click: () => { commit(); o.side = -(o.side || 1); changed(); } } }), el('button', { textContent: 'Reverse', on: { click: () => { commit(); o.pts.reverse(); o.corners = (o.corners || []).reverse(); o.side = -(o.side || 1); changed(); } } })]));
      props.append(fieldText(o, 'chamber', 'Chamber group'));
      (o.corners || []).forEach((c, i) => {
        const box = el('div', { className: 'corner' }, [el('div', { className: 'muted', textContent: `Corner ${i + 1}` })]);
        const pair = { v: (c.face || 'R') + (c.back || 'S') };
        box.append(fieldSel(pair, 'v', 'Treatment', PAIRS_WALL, 'RS', (v) => { c.face = v[0]; c.back = v[1]; }));
        box.append(fieldSel(c, 'R', 'Radius', [[2, '2g'], [4, '4g'], [8, '8g']], 2));
        props.append(box);
      });
    } else if (sel.kind === 'flow') {
      props.append(fieldSel(o, 'colour', 'Charge', [['P', 'Plus'], ['M', 'Minus'], ['A', 'alternating']], 'P'));
      if (o.colour === 'A') props.append(fieldNum(o, 'period', 'Block length (g)', 12, 1));
      props.append(fieldBool(o, 'dead', 'Stopped (outline)'));
      props.append(el('div', { className: 'row' }, [el('button', { textContent: 'Band to the other side', on: { click: () => { commit(); o.side = -(o.side || 1); changed(); } } }), el('button', { textContent: 'Widths by the rule', on: { click: () => { commit(); o.widths = autoWidths(o.pts, (o.widths || [])[0]); changed(); } } })]));
      o.widths = G.flowWidths(o); o.conduit = o.pts.slice(1).map((_, i) => (o.conduit && o.conduit[i]) || 'both');
      o.pts.slice(1).forEach((_, i) => {
        const box = el('div', { className: 'corner' }, [el('div', { className: 'muted', textContent: `Segment ${i + 1}` })]);
        box.append(fieldSel(o.widths, i, 'Width', [[0.5, '½g'], [1, '1g'], [2, '2g']], 1));
        box.append(fieldSel(o.conduit, i, 'Conduit', [['both', 'walls both sides'], ['outer', 'outer wall only'], ['inner', 'inner wall only'], ['none', 'open (acts here)']], 'both'));
        const c = (o.corners || [])[i];
        if (c) { const pair = { v: (c.inner || 'R') + (c.outer || 'S') }; box.append(fieldSel(pair, 'v', 'Bend after', PAIRS_FLOW, 'RS', (v) => { c.inner = v[0]; c.outer = v[1]; })); box.append(fieldSel(c, 'R', 'Radius', [[2, '2g'], [4, '4g'], [8, '8g']], 2)); }
        props.append(box);
      });
    } else {
      const t = o.type;
      if (['pipe', 'drain', 'source'].includes(t)) props.append(fieldSel(o, 'd', 'Diameter', t === 'pipe' ? [[2, '2g'], [4, '4g']] : [[3, '3g'], [4, '4g']], t === 'pipe' ? 2 : 3));
      if (['drain', 'source', 'grate'].includes(t)) props.append(fieldSel(o, 'colour', 'Charge', [['P', 'Plus'], ['M', 'Minus']], 'M'));
      if (t === 'cargo') props.append(fieldSel(o, 'charge', 'Charge', [['P', 'Plus'], ['M', 'Minus']], 'P'));
      if (t === 'via') { props.append(fieldText(o, 'to', 'To floor')); props.append(fieldBool(o, 'hidden', 'Unmarked (an escape)')); }
      if (t === 'grate') { props.append(fieldSel(o, 'dir', 'Runs', [['h', 'horizontally'], ['v', 'vertically']], 'h')); props.append(fieldNum(o, 'len', 'Length (g)', 4, 1)); props.append(fieldNum(o, 'depth', 'Depth (wall weight)', 1, 1)); props.append(fieldSel(o, 'lean', 'Teeth lean', [[1, '/ drain: into the wall'], [-1, '\\ source: out of the wall']], 1)); }
      if (t === 'observer') { props.append(fieldNum(o, 'dir', 'Looks (°, 90 = down)', 90, 15)); props.append(fieldNum(o, 'sweep', 'Sweep (°)', 120, 15)); props.append(fieldNum(o, 'reach', 'Ray length (g)', 6, 0.5)); }
      if (t === 'checkpoint') { const e = { v: (o.entries || [180]).join(',') }; const i = el('input', { type: 'text', value: e.v }); i.addEventListener('change', () => { commit(); o.entries = i.value.split(',').map((x) => parseFloat(x)).filter((x) => !isNaN(x)); changed(); }); props.append(el('label', {}, ['Entries (° list)', i])); }
      if (t === 'text') { props.append(fieldText(o, 'text', 'Text')); props.append(fieldNum(o, 'size', 'Size (g)', 1, 0.25)); props.append(fieldSel(o, 'colour', 'Voice', [['X', 'graffiti (grey)'], ['P', 'Plus'], ['M', 'Minus'], ['T', 'the third']], 'X')); }
      if (o.x != null) props.append(el('div', { className: 'muted', textContent: `at ${o.x}, ${o.y} g` }));
    }
    props.append(el('div', { className: 'row' }, [el('button', { textContent: 'Delete', on: { click: del } })]));
  }

  // ------------------------------------------------------------------ building walls and flows
  function cornersFor(kind, pts, have = []) {
    const out = [];
    for (let i = 1; i < pts.length - 1; i++) out.push(have[i - 1] || (kind === 'wall' ? { R: 2, face: 'R', back: 'S' } : { R: 2, inner: 'R', outer: 'S' }));
    return out;
  }
  // a flow's widths by the rule: one step at every 90° bend (wider then narrower), free at 45°
  function autoWidths(pts, first = 1) {
    const ws = [first];
    for (let i = 1; i < pts.length - 1; i++) { const t = Math.abs(Math.round(G.turnAt(pts, i) * 180 / Math.PI)), w = ws[ws.length - 1]; ws.push(t === 90 ? (w >= 2 ? 1 : w === 1 ? 2 : 1) : w); }
    return ws;
  }
  function finishDraft() {
    if (!draft) return;
    const pts = draft.pts;
    if (draft.kind === 'mass' ? pts.length >= 3 : pts.length >= 2) {
      commit();
      const fl = floor();
      if (draft.kind === 'wall') fl.walls.push(Object.assign(draft.obj, { pts, corners: cornersFor('wall', pts) }));
      if (draft.kind === 'flow') fl.flows.push(Object.assign(draft.obj, { pts, widths: autoWidths(pts), corners: cornersFor('flow', pts), conduit: pts.slice(1).map(() => 'both') }));
      if (draft.kind === 'mass') fl.items.push({ id: draft.obj.id, type: 'mass', pts });
      sel = { kind: draft.kind === 'mass' ? 'item' : draft.kind, id: draft.obj.id };
      draft = null; changed();
    } else { draft = null; render(); }
  }
  function del() {
    const o = findObj(sel); if (!o) return; commit();
    const fl = floor(); for (const k of ['walls', 'flows', 'items']) fl[k] = fl[k].filter((x) => x !== o);
    sel = null; changed();
  }

  // ------------------------------------------------------------------ pointer
  let space = false;
  // Touch: one finger edits as a mouse would; a second finger turns it into a gesture (slide pans, pinch zooms)
  // and takes back whatever the first finger had just started.
  const touches = new Map(); let gesture = null, touchSnap = null;
  function zoomAt(cx, cy, s) {                                   // zoom to s px/g keeping screen point (cx, cy) fixed
    const r = svg.getBoundingClientRect(), px = view.x + (cx - r.left) / view.s, py = view.y + (cy - r.top) / view.s;
    s = Math.max(3, Math.min(80, s));
    view.x = px - (px - view.x) * view.s / s; view.y = py - (py - view.y) * view.s / s; view.s = s;
  }
  function twoTouch() { const [a, b] = [...touches.values()]; return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }; }
  svg.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'touch') {
      touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (touches.size === 1) touchSnap = { level: JSON.stringify(level), undoLen: undo.length, sel, draft: draft && JSON.parse(JSON.stringify(draft)) };
      if (touches.size >= 2) {
        if (touches.size === 2 && touchSnap) {                 // undo the first finger's tap or drag
          level = JSON.parse(touchSnap.level); undo.length = touchSnap.undoLen; sel = touchSnap.sel; draft = touchSnap.draft; save();
        }
        touchSnap = null; drag = null; hover = null; gesture = twoTouch(); render(); return;
      }
    }
    svg.setPointerCapture(ev.pointerId);
    const p = toWorld(ev); noSnap = ev.altKey;
    if (tool === 'hand' || space || ev.button === 1) { drag = { pan: true, sx: ev.clientX, sy: ev.clientY, vx: view.x, vy: view.y }; return; }
    if (tool === 'select') {
      const o = findObj(sel);
      if (o && o.pts) { const i = o.pts.findIndex((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 6 / view.s); if (i >= 0) { commit(); drag = { vertex: i, obj: o }; return; } }
      const h = hit(p); sel = h; render();
      const ob = findObj(h); if (ob) { commit(); drag = { move: ob, from: p, orig: JSON.parse(JSON.stringify(ob)) }; }
      return;
    }
    if (tool === 'wall' || tool === 'flow' || tool === 'mass') {
      const q = tool === 'flow' ? 1 / 3 : 0.5;
      let pt = draft && draft.pts.length && tool !== 'mass' ? constrain(draft.pts[draft.pts.length - 1], p, q) : snapTo(p, q);
      if (!draft) draft = { kind: tool, pts: [], obj: tool === 'wall' ? { id: uid('w'), weight: 'std', side: 1 } : tool === 'flow' ? { id: uid('f'), colour: 'P', side: 1 } : { id: uid('m') } };
      const last = draft.pts[draft.pts.length - 1];
      if (last && Math.hypot(last[0] - pt[0], last[1] - pt[1]) < 1e-6) { if (ev.detail >= 2) finishDraft(); return; }
      if (draft.kind === 'flow') draft.pts = flowSnapDraft(draft.pts.concat([pt]), draft.obj.side || 1); else draft.pts.push(pt);
      if (ev.detail >= 2) finishDraft(); else render();
      return;
    }
    if (ITEM_DEFAULTS[tool]) {                                  // place an element
      commit(); const pt = snapTo(p, 0.5), it = Object.assign({ id: uid(tool), type: tool, x: pt[0], y: pt[1] }, JSON.parse(JSON.stringify(ITEM_DEFAULTS[tool])));
      if (tool === 'start') floor().items = floor().items.filter((x) => x.type !== 'start');
      floor().items.push(it); sel = { kind: 'item', id: it.id }; changed();
    }
  });
  svg.addEventListener('pointermove', (ev) => {
    if (ev.pointerType === 'touch' && touches.has(ev.pointerId)) {
      touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (gesture) {
        if (touches.size < 2) return;
        const g = twoTouch();
        view.x -= (g.cx - gesture.cx) / view.s; view.y -= (g.cy - gesture.cy) / view.s;   // slide pans
        zoomAt(g.cx, g.cy, view.s * g.d / gesture.d);                                     // pinch zooms about the fingers
        gesture = g; render(); return;
      }
    }
    const p = toWorld(ev); noSnap = ev.altKey;
    if (drag && drag.pan) { view.x = drag.vx - (ev.clientX - drag.sx) / view.s; view.y = drag.vy - (ev.clientY - drag.sy) / view.s; render(); return; }
    if (drag && drag.vertex != null) { drag.obj.pts[drag.vertex] = dragVertex(drag.obj.pts, drag.vertex, p, sel.kind === 'flow' ? 1 / 3 : 0.5); if (sel.kind === 'flow') flowSnapEndVertex(drag.obj, drag.vertex); save(); render(); return; }
    if (drag && drag.move) {
      const q = 0.5, d = snapTo(G.v.sub(p, drag.from), q), o = drag.move, src = drag.orig;
      if (src.pts) { o.pts = src.pts.map((pt) => [pt[0] + d[0], pt[1] + d[1]]); if (sel && sel.kind === 'flow') flowSnapMove(o); } else { o.x = src.x + d[0]; o.y = src.y + d[1]; }
      save(); render(); return;
    }
    if (tool === 'wall' || tool === 'flow' || tool === 'mass') { const q = tool === 'flow' ? 1 / 3 : 0.5; hover = draft && draft.pts.length && tool !== 'mass' ? constrain(draft.pts[draft.pts.length - 1], p, q) : snapTo(p, q); }
    else hover = snapTo(p, 0.5);
    render();
  });
  function touchEnd(ev) {
    if (ev.pointerType !== 'touch' || !touches.has(ev.pointerId)) return false;
    touches.delete(ev.pointerId);
    if (!gesture) return false;
    if (touches.size >= 2) gesture = twoTouch();
    if (!touches.size) gesture = null;                         // the gesture lasts until every finger has lifted
    return true;
  }
  svg.addEventListener('pointerup', (ev) => { if (touchEnd(ev)) return; if (drag && (drag.vertex != null || drag.move)) changed(); drag = null; });
  svg.addEventListener('pointercancel', (ev) => { touchEnd(ev); drag = null; });
  svg.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'touch') return; hover = null; render(); });
  // Trackpad: a two-finger slide pans; a pinch (which browsers send as a wheel with ctrlKey) zooms.
  // A mouse wheel (line or page steps) still zooms; with a pixel-step mouse, Ctrl+wheel zooms.
  svg.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const unit = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? svg.clientHeight : 1;
    if (ev.ctrlKey || ev.metaKey || ev.deltaMode !== 0) {
      const rate = ev.ctrlKey && ev.deltaMode === 0 ? 0.01 : 0.0015; // pinch deltas are small, so they need a faster rate
      zoomAt(ev.clientX, ev.clientY, view.s * Math.exp(-ev.deltaY * unit * rate));
    } else {
      let dx = ev.deltaX, dy = ev.deltaY; if (ev.shiftKey && !dx) { dx = dy; dy = 0; }
      view.x += dx / view.s; view.y += dy / view.s;
    }
    render();
  }, { passive: false });

  // ------------------------------------------------------------------ keys
  const KEYS = {}; for (const t of TOOLS) if (t) KEYS[t[2].toLowerCase()] = t[0];
  window.addEventListener('keydown', (ev) => {
    if (ev.target.matches && ev.target.matches('input, textarea, select')) return;
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); doUndo(); return; }
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === ' ') { space = true; ev.preventDefault(); return; }
    if (ev.key === 'Escape') { if (draft) { draft = null; render(); } else { sel = null; render(); } return; }
    if (ev.key === 'Enter') { finishDraft(); return; }
    if (ev.key === 'Delete' || ev.key === 'Backspace') { if (draft) { draft.pts.pop(); if (!draft.pts.length) draft = null; render(); } else del(); ev.preventDefault(); return; }
    const t = KEYS[ev.key.toLowerCase()]; if (t) setTool(t);
  });
  window.addEventListener('keyup', (ev) => { if (ev.key === ' ') space = false; });
  window.addEventListener('resize', render);

  function doUndo() { const s = undo.pop(); if (!s) return; level = JSON.parse(s); fi = Math.min(fi, level.floors.length - 1); sel = null; draft = null; changed(); }

  // ------------------------------------------------------------------ header buttons
  $('undo').onclick = doUndo;
  $('name').addEventListener('change', (e) => { commit(); level.name = e.target.value; changed(); });
  $('new').onclick = () => { if (!confirm('Start a new, empty level? (Export first to keep this one.)')) return; commit(); level = { format: 'quanta-grammar/1', name: 'New level', box: [0, 0, 32.5, 70], floors: [{ id: 'F1', walls: [], flows: [], items: [] }] }; fi = 0; sel = null; changed(); };
  $('sample').onclick = () => { if (!confirm('Load the sample level? (Export first to keep this one.)')) return; commit(); level = G.sampleLevel(); fi = 0; sel = null; changed(); };
  $('export').onclick = () => {
    const blob = new Blob([JSON.stringify(level, null, 1)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = (level.name || 'level').replace(/[^A-Za-z0-9 _.-]/g, '').trim().replace(/\s+/g, '-') + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $('import').onclick = () => $('file').click();
  $('file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const j = JSON.parse(await f.text()); if (j.format !== 'quanta-grammar/1') throw new Error('not a quanta-grammar/1 level'); commit(); level = j; fi = 0; sel = null; changed(); }
    catch (err) { alert('Could not import: ' + err.message); }
    e.target.value = '';
  });

  // expose for headless checks
  window.QuantaEditor = { get level() { return level; }, setTool, render };
  buildTools(); setTool('select');
  requestAnimationFrame(() => { const r = svg.getBoundingClientRect(), box = level.box || [0, 0, 32.5, 70]; view.s = Math.max(4, Math.min(r.width / (box[2] - box[0] + 4), r.height / (box[3] - box[1] + 4))); view.x = box[0] - 2; view.y = box[1] - 2; render(); });
})();
