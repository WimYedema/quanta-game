/* Quanta — the level editor, built on the visual grammar (src/grammar). Walls and flows are polylines drawn on the
 * grid at 0°, 45° and 90°; elements are placed on the half grid; the rules run on every change.
 * It edits a level: one on its own, or the world as one of its levels sees it (editor_world.js puts that back into the world).
 * All is kept in this browser (localStorage 'quanta.grammar.world', and 'quanta.grammar.level': the level that Play plays). */
(function () {
  'use strict';
  const G = window.QuantaGrammar, C = G.C, E = G.edit, Q = window.Quanta, KEY = 'quanta.grammar.level';
  const $ = (id) => document.getElementById(id);
  const svg = $('cv'), props = $('props'), findingsEl = $('findings'), statusEl = $('status'), hintEl = $('hint');

  // ------------------------------------------------------------------ state
  let game = null, world = null;                // the parts about the game and about the world: editor_game.js, editor_world.js
  let level = load() || G.sampleLevel();
  let fi = 0;                                   // floor index
  let tool = 'select', sel = null, draft = null, hover = null, drag = null, showBelow = true;
  let view = { x: -2, y: -2, s: 12 };           // top-left in g, pixels per g
  const undo = [];
  let findings = [], route = null, routeTimer = null, note = '';   // note: a passing message at the bottom of the drawing area
  let target = null;                            // the connection point being snapped to: { p, kind }

  function load() { try { const j = JSON.parse(localStorage.getItem(KEY)); return j && j.format === 'quanta-grammar/1' ? j : null; } catch (e) { return null; } }
  function save() { if (drag && world.on()) return; try { localStorage.setItem(KEY, JSON.stringify(world.on() ? world.playing() : level)); } catch (e) { /* storage unavailable */ } }
  function commit(before = JSON.stringify(level)) { undo.push({ level: before, world: world.snap() }); if (undo.length > 200) undo.shift(); }
  function changed() { note = ''; if (world.on()) world.sync(); save(); checkRoute(); render(); }
  // the route check takes a moment on a big level, so it runs once the changes pause
  function checkRoute() { clearTimeout(routeTimer); routeTimer = setTimeout(() => { route = G.route.check(level); render(); }, 150); }
  const floor = () => level.floors[fi], bare = () => world.on() && !world.cur;      // bare: the world, with no level in hand
  const uid = (p) => p + '-' + Math.random().toString(36).slice(2, 7);

  // ------------------------------------------------------------------ tools
  const TOOLS = [
    ['select', 'Select', 'V'], ['hand', 'Pan', 'H'], null,
    ['wall', 'Wall', 'W'], ['flow', 'Flow', 'F'], ['current', 'Current', 'C'], ['mass', 'Mass', 'M'], null,
    ['pipe', 'Pipe', 'P'], ['drain', 'Drain', 'D'], ['source', 'Source', 'S'], ['via', 'Via', 'I'], ['grate', 'Grate', 'G'], null,
    ['observer', 'Eye', 'O'], ['emitter', 'Third', 'E'], ['checkpoint', 'Check', 'K'], null,
    ['stone', 'Stone', 'T'], ['cargo', 'Cargo', 'A'], ['core', 'Core', 'R'], ['start', 'Start', 'B'], ['end', 'End', 'N'], null,
    ['slogan', 'Slogan', 'L'], ['poster', 'Poster', 'U'], ['text', 'Text', 'X'],
  ];
  const HINTS = {
    select: 'Drag a part of a wall, flow or current to move that part; its cross handle (or Shift-drag) moves all of it. Drag a round end to make it longer or shorter. Double-click a part to add a point; Delete removes the picked point, or the selection. Alt: no snapping, and connected walls stay behind.',
    hand: 'Drag to pan. Pinch (or Ctrl+wheel) zooms.',
    wall: 'Click to add points: walls run at 0°, 45° or 90° on the grid. Start on the end of a wall to carry that wall on; reaching another wall or a checkpoint opening connects and finishes (hold Alt not to snap). Enter or double-click finishes, Esc cancels. The back goes on the side set in the panel.',
    flow: 'Click to add points along a wall: a straight stretch snaps to a ⅓g gap from the wall or grate beside it, and its end to a grate\'s end or a drain (hold Alt not to). Widths step at 90° bends by themselves. Enter or double-click finishes.',
    grate: 'Click on a straight stretch of wall: the grate takes its direction and weight (hold Alt to place freely).',
    observer: 'Click on the face of a wall: the eye looks away from it (hold Alt to place freely).',
    end: 'Where the level ends, for testing: the side panel then says whether Start reaches it. One per level.',
    current: 'Click along the middle of a tunnel, the way the swarm should be carried: each part settles in the middle and takes the tunnel\'s width (hold Alt not to). Begin behind the Start, end inside the last chamber. Enter or double-click finishes.',
    mass: 'Click the corners of a black mass; Enter finishes. With Select, drag its corners, double-click its edge to add one, Delete removes the picked one. For the black round a chamber, select the chamber: its panel has a button.',
    slogan: 'A large word in a banner: click where its top left goes, on open ground. Choose the word, whose voice it is and the kind of banner in the panel.',
    poster: 'A halftone picture of a charge, on open ground: click where its middle goes.',
    checkpoint: 'Click on the line in the middle of a tunnel: the chamber cuts the tunnel there, with an exit on each side, and what lies on either side can be a level of its own. In a bend, or at the end of the line, works too. Anywhere else (or with Alt) it cuts nothing.',
    text: 'The third\'s small writing, or a hint on the tunnel\'s floor. For a large word, use Slogan.',
  };
  const ITEM_DEFAULTS = {
    pipe: { d: 2 }, drain: { d: 3, colour: 'M' }, source: { d: 3, colour: 'P' }, via: { to: 'F2', hidden: false },
    grate: { dir: 'h', len: 4, depth: 1, lean: 1, colour: 'M' }, observer: { dir: 90, sweep: 120, reach: 6 }, emitter: {}, checkpoint: { d: 12, entries: [180] },
    stone: {}, cargo: { charge: 'P' }, core: {}, start: {}, end: {}, text: { text: 'KA RE · SU', size: 2, colour: 'X' },
    slogan: { type: 'text', text: 'SU I TI', caption: 'SWITCH', size: 6, colour: 'P', down: true, bold: true, banner: 'colour' }, poster: { charge: 'P', size: 10 },
  };
  function buildTools() {
    const nav = $('tools'); nav.innerHTML = '';
    for (const t of TOOLS) {
      if (!t) { nav.append(document.createElement('hr')); continue; }
      const b = document.createElement('button'); b.innerHTML = `${t[1]}<kbd>${t[2]}</kbd>`; b.title = t[1] + ' (' + t[2] + ')';
      b.className = tool === t[0] ? 'on' : ''; b.onclick = () => setTool(t[0]); nav.append(b);
    }
  }
  function setTool(t) { tool = t; draft = null; target = null; note = ''; if (sel) sel.vertex = null; buildTools(); render(); }
  const say = (m) => { note = m; };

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
  const r3 = (x) => Math.round(x * 1e3) / 1e3, r6 = (p) => p.map((x) => Math.round(x * 1e6) / 1e6);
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
    const dr = E.flowEndOn(floor(), { a: P[n - 2], b: P[n - 1], side, w: ws[n - 2] }, P[n - 1]);      // into a drain or source
    if (dr) { const Q = E.placeEnd(P, cornersFor('flow', P), 1, dr.p, true); if (Q) { target = { p: dr.p, kind: 'drain' }; return Q; } }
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

  // ------------------------------------------------------------------ connections
  const tolG = () => Math.max(0.6, Math.min(1.5, 10 / view.s));      // how near counts as on it: about 10 px
  const near = (p, list, tol) => list.reduce((m, c) => { const d = Math.hypot(c.p[0] - p[0], c.p[1] - p[1]); return d <= tol && (!m || d < m.d) ? { d, c } : m; }, null);
  /* The next point of a wall being drawn, for the pointer at p: { pts, target }. It takes a connection point within reach if the
   * wall can get there at its angles (moving the last corner along if need be), else the side of a wall in its way, else the grid. */
  function nextWallPoint(p) {
    const D = draft && draft.pts, last = D && D[D.length - 1], base = draft ? draft.base || 0 : 0;
    const list = noSnap ? [] : E.wallPoints(floor(), draft && draft.extend ? { id: draft.extend } : {}), hitP = near(p, list, tolG());
    if (!last) return { pts: [hitP ? hitP.c.p.slice() : snapTo(p, 0.5)], target: hitP && hitP.c };
    const plain = constrain(last, p, 0.5);
    if (hitP && Math.hypot(hitP.c.p[0] - last[0], hitP.c.p[1] - last[1]) > 1e-6) {
      if (E.ok45(last, hitP.c.p)) return { pts: D.concat([hitP.c.p.slice()]), target: hitP.c };
      if (D.length >= 2 && D.length > base) { const Q = E.placeEnd(D.concat([plain]), cornersFor('wall', D.concat([plain]), draft.obj.corners), 1, hitP.c.p); if (Q) return { pts: Q, target: hitP.c }; }
    }
    const side = noSnap ? null : E.sideOn(floor(), last, plain, tolG(), draft.extend);
    return side ? { pts: D.concat([side.p]), target: side } : { pts: D.concat([plain]), target: null };
  }
  // a new wall that meets another end-on takes the side that lets the two share a corner
  function matchSide(w) {
    if (w.sideSet) return w;
    const score = (x) => { const f = { walls: floor().walls.filter((o) => o.id !== x.id).concat([x]) }; return G.connections(f).filter((c) => (c.a.w === x || c.b.w === x)).reduce((n, c) => n + (c.kind === 'plain' ? -1 : c.kind === 'tee' ? 0 : 1), 0); };
    const other = Object.assign({}, w, { side: -(w.side || 1) });
    return score(other) > score(w) ? other : w;
  }
  function draftWall(pts) {
    const P = pts.slice(); let cs = (draft.obj.corners || []).slice();
    if (draft.base && P.length > draft.base && Math.abs(G.turnAt(P, draft.base - 1)) < 1e-6) { P.splice(draft.base - 1, 1); }   // carried straight on: no corner there
    const w = Object.assign({}, draft.obj, { pts: P, corners: cornersFor('wall', P, cs) });
    return draft.base ? w : matchSide(w);
  }
  // the connection of a wall's start (0) or end (1), as { c, me, other } or null
  function connectionOf(w, end) {
    for (const c of G.connections(floor())) for (const [me, other] of [[c.a, c.b], [c.b, c.a]]) if (me.w === w && me.end === end) return { c, me, other };
    return null;
  }
  // an element's fields when it is put at p: grates and observers go onto walls
  function placeItem(it, p, at0 = false) {
    if (!noSnap && it.type === 'grate') { const g = E.grateOn(floor(), p, it.len || 4); if (g) return Object.assign({ on: g.id }, g.set); }
    if (!noSnap && it.type === 'observer') { const o = E.observerOn(floor(), p); if (o) { const off = Math.abs((((it.dir != null ? it.dir : 90) - o.dir) % 360 + 540) % 360 - 180); return Object.assign({ on: o.id, x: o.x, y: o.y }, off < 90 && drag ? {} : { dir: o.dir }); } }
    const q = snapTo(p, 0.5); return { x: q[0], y: q[1] + (at0 && it.banner ? Math.round(1.24 * it.size * 2) / 2 : 0) };      // a banner hangs from the point you click
  }

  // ------------------------------------------------------------------ hit testing
  function hit(p, fl = floor()) {
    const tol = Math.max(0.5, Math.min(1, 7 / view.s)), outlines = G.wallOutlines(fl);
    const items = (fl.items || []).slice().reverse(), ground = (it) => it.type === 'mass' || it.type === 'poster';
    for (const it of items) {
      if (ground(it)) continue;
      if (world.on() && (it.type === 'start' || it.type === 'end') && chamberOf(it, fl)) continue;      // in the world the chamber is the start or the stop
      if (it.type === 'text') { if (G.inside(p, G.script.box(it))) return { kind: 'item', id: it.id }; continue; }
      const r = it.type === 'checkpoint' ? (it.d || 12) / 2 + 2 : it.type === 'grate' ? 0 : it.type === 'end' ? 2 : 1.2;
      if (it.type === 'grate') { const L = it.len || 4, h = it.depth || 1, v = it.dir === 'v'; const x0 = v ? it.x : it.x, y0 = v ? it.y : it.y - h, w = v ? h : L, hh = v ? L : h; if (p[0] >= x0 - 0.3 && p[0] <= x0 + w + 0.3 && p[1] >= y0 - 0.3 && p[1] <= y0 + hh + 0.3) return { kind: 'item', id: it.id }; continue; }
      const d = Math.hypot(p[0] - it.x, p[1] - it.y);
      if (it.type === 'checkpoint' ? Math.abs(d - (it.d || 12) / 2 - 1) < 1.2 : d < r) return { kind: 'item', id: it.id };
    }
    for (const f of (fl.flows || []).slice().reverse()) if (f.pts.length > 1 && (G.inside(p, G.flowShape(f)) || G.distToPolyline(p, f.pts) < tol)) return { kind: 'flow', id: f.id };
    for (const w of (fl.walls || []).slice().reverse()) if (w.pts.length > 1 && (outlines.get(w).some((P) => G.inside(p, P)) || G.distToPolyline(p, w.pts) < tol)) return { kind: 'wall', id: w.id };
    for (const c of (fl.currents || []).slice().reverse()) if (c.pts.length > 1 && G.distToPolyline(p, G.currentLine(c)) < tol) return { kind: 'current', id: c.id };
    for (const it of items) if (it.type === 'mass' && it.pts && G.inside(p, it.pts)) return { kind: 'item', id: it.id };        // the ground lies under everything
    for (const it of items) if (it.type === 'poster' && Math.hypot(p[0] - it.x, p[1] - it.y) < (it.size || 10) * 0.5) return { kind: 'item', id: it.id };
    return null;
  }
  const chamberOf = (it, fl = floor()) => fl.items.find((c) => c.type === 'checkpoint' && Math.hypot(c.x - it.x, c.y - it.y) < (c.d || 12) / 2);
  const isLine = (q) => q.kind === 'wall' || q.kind === 'flow' || q.kind === 'current';      // edited part by part; a mass moves as a whole
  // the stretch of a polyline nearest to p
  function stretchAt(pts, p) { let b = 0, bd = Infinity; for (let i = 0; i < pts.length - 1; i++) { const d = G.distToPolyline(p, [pts[i], pts[i + 1]]); if (d < bd - 1e-9) { bd = d; b = i; } } return b; }
  // the cross handle that moves a whole wall or flow: off the middle of its longest stretch, on the open side
  function moveHandle(o) {
    let k = 0, L = 0; for (let i = 0; i < o.pts.length - 1; i++) { const l = G.v.len(G.v.sub(o.pts[i + 1], o.pts[i])); if (l > L) { L = l; k = i; } }
    const a = o.pts[k], b = o.pts[k + 1], n = G.v.mul(G.v.rnorm(G.v.unit(G.v.sub(b, a))), -(o.side || 1));
    return G.v.add(G.v.mul(G.v.add(a, b), 0.5), G.v.mul(n, 20 / view.s));
  }
  const findObj = (s) => { if (!s) return null; const fl = floor(); return (s.kind === 'wall' ? fl.walls : s.kind === 'flow' ? fl.flows : s.kind === 'current' ? fl.currents || [] : fl.items).find((o) => o.id === s.id) || null; };

  // ------------------------------------------------------------------ drawing
  function render() {
    const r = svg.getBoundingClientRect(), w = r.width / view.s, h = r.height / view.s;
    svg.setAttribute('viewBox', `${view.x} ${view.y} ${w} ${h}`);
    findings = G.rules.check({ box: level.box, sheets: level.sheets, floors: [floor()] });
    const box = level.box || [0, 0, 32.5, 70], inWorld = world.on();
    let t = G.render.floorSvg(floor(), { box, only: [view.x, view.y, view.x + w, view.y + h], paper: !inWorld, grid: !inWorld, below: showBelow ? level.floors[fi + 1] : null, sel: sel && sel.id, marks: findings });
    t += inWorld ? world.frames(1 / view.s) : `<rect x="${box[0]}" y="${box[1]}" width="${box[2] - box[0]}" height="${box[3] - box[1]}" fill="none" stroke="${C.COL.ink}" stroke-width="${2 / view.s}"/>`;
    if (inWorld && !sel && tool === 'select') for (const [i, h] of world.handles().entries()) { const a = 8 / view.s, b = 3 / view.s, [w, hh] = i % 2 ? [a, b] : [b, a]; t += `<rect x="${h[0] - w}" y="${h[1] - hh}" width="${2 * w}" height="${2 * hh}" fill="${C.COL.paper}" stroke="${C.COL.ink}" stroke-width="${1.5 / view.s}"/>`; }
    for (const c of floor().currents || []) if (c.pts.length > 1) {          // a current's middle line, so you can see where it runs and take hold of it
      const L = G.currentLine(c), n = G.plLen(L), e = G.plAt(L, n), d = G.v.unit(G.v.sub(e, G.plAt(L, Math.max(0, n - 0.5)))), q = G.v.rnorm(d), k = 7 / view.s, P = (s) => G.v.add(G.v.sub(e, G.v.mul(d, k)), G.v.mul(q, s * k * 0.7));
      t += `<path d="${G.render.line(L)} ${G.render.line([P(-1), e, P(1)])}" fill="none" stroke="${C.COL.ink}" stroke-width="${1 / view.s}" opacity="0.45"/>`;
    }
    if (!sel && level.play) for (const k of level.play.shots || []) t += `<path d="M${box[0] - 10 / view.s},${k.y} H${box[0]}" stroke="${C.COL.ink}" stroke-width="${2 / view.s}"/><text x="${box[0] - 13 / view.s}" y="${k.y + 4 / view.s}" text-anchor="end" font-family="Archivo, sans-serif" font-weight="600" font-size="${11 / view.s}" fill="${C.COL.ink}">${k.zoom || 1}×</text>`;
    const o = findObj(sel);
    if (o && o.pts) {                                            // handles on the selected polyline
      const px = 1 / view.s, open = isLine(sel), V = C.COL.system, b = (o.pts.length > 14 ? 3 : 4.5) * px;
      t += `<path d="${G.render.line(o.pts)}" fill="none" stroke="${V}" stroke-width="${1.5 * px}" stroke-dasharray="${4 * px} ${3 * px}"/>`;
      const part = drag && drag.seg != null ? drag.seg : !drag && over && over.seg != null ? over.seg : null;      // the part a drag would move
      if (open && part != null && o.pts[part + 1]) t += `<path d="${G.render.line([o.pts[part], o.pts[part + 1]])}" fill="none" stroke="${V}" stroke-width="${4 * px}" opacity="0.75"/>`;
      o.pts.forEach((p, i) => {
        const fill = sel.vertex === i ? V : C.COL.paper, st = `fill="${fill}" stroke="${V}" stroke-width="${1.5 * px}"`;
        t += open && (i === 0 || i === o.pts.length - 1) ? `<circle cx="${p[0]}" cy="${p[1]}" r="${6 * px}" ${st}/>` : `<rect x="${p[0] - b}" y="${p[1] - b}" width="${2 * b}" height="${2 * b}" ${st}/>`;
      });
      if (open) { const m = moveHandle(o), r = 9 * px, a = 5 * px; t += `<circle cx="${m[0]}" cy="${m[1]}" r="${r}" fill="${C.COL.paper}" stroke="${V}" stroke-width="${1.5 * px}"/><path d="M${m[0] - a},${m[1]} H${m[0] + a} M${m[0]},${m[1] - a} V${m[1] + a}" stroke="${V}" stroke-width="${2 * px}"/>`; }
    }
    if (route) t += routeSvg();
    let dot = hover;
    if (draft && draft.pts.length) {
      const pts = !hover ? draft.pts : draft.kind === 'flow' ? flowSnapDraft(draft.pts.concat([hover]), draft.obj.side || 1) : draft.kind === 'wall' ? draft.next || draft.pts : draft.kind === 'current' ? currentDraft(draft.pts.concat([hover])) : draft.pts.concat([hover]);
      dot = hover && pts[pts.length - 1];
      if (pts.length > 1) {
        if (draft.kind === 'wall') { const w = draftWall(pts); if (w.pts.length > 1) t += `<g opacity="0.55">${G.wallOutlines({ walls: floor().walls.filter((x) => x.id !== w.id).concat([w]) }).get(w).map((P) => `<path d="${G.render.path(P)}" fill="${C.COL.ink}"/>`).join('')}</g>`; }
        if (draft.kind === 'flow') { const f = Object.assign({}, draft.obj, { pts, widths: autoWidths(pts), corners: cornersFor('flow', pts, draft.obj.corners), id: 'draft' }); t += `<path d="${G.render.path(G.flowShape(f))}" fill="${f.colour === 'M' ? C.COL.M : C.COL.P}" opacity="0.55"/>`; }
        if (draft.kind === 'current') t += G.render.currentSvg(currentFrom(pts));
        if (draft.kind === 'mass') t += `<path d="${G.render.path(pts)}" fill="${C.COL.ink}" opacity="0.4"/>`;
      }
      t += `<path d="${G.render.line(pts)}" fill="none" stroke="${C.COL.system}" stroke-width="${1.5 / view.s}"/>`;
    }
    if (tool === 'wall' || (drag && drag.vertex != null && sel && sel.kind === 'wall')) for (const c of E.wallPoints(floor(), { id: sel && tool === 'select' ? sel.id : null })) t += `<circle cx="${c.p[0]}" cy="${c.p[1]}" r="${4 / view.s}" fill="${C.COL.paper}" stroke="${C.COL.system}" stroke-width="${1.2 / view.s}"/>`;
    if (hover && (tool === 'grate' || tool === 'observer')) {        // show it where it would go
      const it = Object.assign({ type: tool }, ITEM_DEFAULTS[tool]), at = placeItem(it, hoverRaw || hover); Object.assign(it, at); dot = [it.x, it.y];
      if (at.on) t += `<g opacity="0.55">${G.render.ITEM[tool](it)}</g>`;
    }
    if (hover && tool === 'checkpoint' && !noSnap) {                // on a tunnel: the ring where it would come
      const near = (floor().currents || []).some((c) => G.distToPolyline(hoverRaw || hover, c.pts) < 4), r = near && E.cutTunnel(JSON.parse(JSON.stringify(floor())), { id: 'new', d: 12 }, hoverRaw || hover, Math.max(4, 12 / view.s));
      if (r && !r.why) { dot = [r.cp.x, r.cp.y]; t += `<g opacity="0.55">${G.render.ITEM.checkpoint(r.cp)}</g>`; }
    }
    if (hover && (tool === 'slogan' || tool === 'poster')) { const it = Object.assign({ type: tool }, ITEM_DEFAULTS[tool]); Object.assign(it, placeItem(it, hover, true)); if (!o || o.x !== it.x || o.y !== it.y) t += `<g opacity="0.45">${G.render.ITEM[it.type](it)}</g>`; }
    if (target) t += `<circle cx="${target.p[0]}" cy="${target.p[1]}" r="${9 / view.s}" fill="none" stroke="${C.COL.system}" stroke-width="${2.5 / view.s}"/>`;
    if (hover && tool !== 'select' && tool !== 'hand') t += `<circle cx="${dot[0]}" cy="${dot[1]}" r="${3 / view.s}" fill="${C.COL.system}"/>`;
    const round = world.around(); if (round !== null) back.innerHTML = round;
    front.innerHTML = t;
    if (!drag) { renderFindings(); renderProps(); renderFloors(); }
    hintEl.textContent = HINTS[tool] || 'Click to place. Elements snap to the half grid.'; $('helptitle').textContent = TOOLS.find((q) => q && q[0] === tool)[1]; $('note').textContent = note;
    svg.style.cursor = drag && drag.pan ? 'grabbing' : tool === 'hand' || space ? 'grab' : tool !== 'select' ? 'crosshair' : (drag && drag.cursor) || (over && over.cursor) || 'default';
    statusEl.textContent = `${floor().id} · ${tool}${hover ? ` · ${+hover[0].toFixed(2)}, ${+hover[1].toFixed(2)} g` : ''} · zoom ${view.s.toFixed(0)} px/g`;
  }

  // the route from Start to End on this floor, and where it is blocked
  function routeSvg() {
    let t = ''; const px = 1 / view.s, H = C.COL.help;
    for (const l of route.legs) if (l.floor === fi && l.pts.length > 1) t += `<path d="${G.render.line(l.pts)}" fill="none" stroke="${H}" stroke-width="${2.5 * px}" stroke-dasharray="${2 * px} ${6 * px}" stroke-linecap="round"/>`;
    for (const b of route.blocks) if (b.floor === fi) { const [x, y] = b.at, k = 0.7, c = b.razor ? '#C08A00' : '#D6331E'; t += `<path d="M${x - k},${y - k} L${x + k},${y + k} M${x - k},${y + k} L${x + k},${y - k}" stroke="${c}" stroke-width="0.3"/><circle cx="${x}" cy="${y}" r="1.5" fill="none" stroke="${c}" stroke-width="0.18"/>`; }
    return t;
  }
  function renderRoute() {
    const el = $('route'); el.innerHTML = '';
    if (!route) { el.innerHTML = `<div class="ok">${bare() ? 'Go to a level to see whether its start reaches its end.' : 'Place an End to check whether Start reaches it.'}</div>`; return; }
    const line = (cls, text, on) => { const b = document.createElement(on ? 'button' : 'div'); b.className = cls; b.textContent = text; if (on) b.onclick = on; el.append(b); };
    line(route.ok && !route.razor ? 'ok' : 'f ' + (route.ok ? 'warn' : 'error'), route.msg);
    for (const b of route.blocks) line('f ' + (b.razor ? 'warn' : 'error'), `${level.floors[b.floor].id}: ${b.ref ? (b.razor ? 'razor wall ' : 'blocked by ') + b.ref : 'here'}`, () => { fi = b.floor; sel = selFor(b.ref); centre(b.at); render(); });
    line('ok', 'Looks at space only: 1g wide, ignoring charge and observers.');
  }
  const selFor = (id) => { const k = ['walls', 'flows', 'currents', 'items'].find((q) => (floor()[q] || []).some((x) => x.id === id)); return k ? { kind: { walls: 'wall', flows: 'flow', currents: 'current', items: 'item' }[k], id } : null; };

  function renderFloors() {
    const el = $('floors'); el.innerHTML = '';
    level.floors.forEach((f, i) => { const b = document.createElement('button'); b.textContent = f.id; b.className = i === fi ? 'on' : ''; b.onclick = () => { fi = i; sel = null; draft = null; render(); }; el.append(b); });
    const add = document.createElement('button'); add.textContent = '+ floor'; add.title = 'Add a floor below';
    add.onclick = () => { commit(); let n = level.floors.length + 1; while (level.floors.some((f) => f.id === 'F' + n)) n++; level.floors.push({ id: 'F' + n, walls: [], flows: [], items: [] }); fi = level.floors.length - 1; changed(); };
    el.append(add);
    $('name').value = level.name || ''; $('name').disabled = bare(); world.tabs({ all: () => fit(world.whole()), level: fit, grow });
  }

  function renderFindings() {
    renderRoute();
    findingsEl.innerHTML = '';
    if (!findings.length) { findingsEl.innerHTML = '<div class="ok">No findings on this floor: it follows the grammar.</div>'; return; }
    for (const f of findings) {
      const b = document.createElement('button'); b.className = 'f ' + f.level; b.textContent = f.msg;
      b.onclick = () => { sel = selFor(f.ref) || sel; centre(f.at); render(); };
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

  // what a wall's start or end is connected to, and how that corner is drawn
  function connectionProps(o, end) {
    const k = connectionOf(o, end); if (!k) return;
    const { c, other } = k, name = end ? 'End' : 'Start', box = el('div', { className: 'corner' }, [el('div', { className: 'muted', textContent: `${name}: connected to ${other.w.id}` })]);
    if (c.kind === 'corner') {
      const key = end ? 'joinEnd' : 'joinStart', okey = other.end ? 'joinEnd' : 'joinStart', keep = (x) => { delete other.w[okey]; o[key] = Object.assign({}, c.corner, x); };
      const v = { v: c.corner.face + c.corner.back, R: c.corner.R };
      box.append(fieldSel(v, 'v', 'Treatment', PAIRS_WALL.filter((p) => p[0] !== 'RR'), 'RS', (x) => keep({ face: x[0], back: x[1] })), fieldSel(v, 'R', 'Radius', [[2, '2g'], [4, '4g'], [8, '8g']], 2, (x) => keep({ R: x })));
    }
    if (c.kind === 'plain') box.append(el('div', { className: 'muted', textContent: `No shared corner: ${c.why}.` }));
    if (c.kind !== 'tee') {
      const r = E.joinWalls(o, end, other.w, other.end);
      box.append(el('div', { className: 'row' }, [el('button', { textContent: 'Join into one wall', disabled: !r.wall, on: { click: () => { commit(); const W = floor().walls; W[W.indexOf(o)] = r.wall; W.splice(W.indexOf(other.w), 1); sel = { kind: 'wall', id: r.wall.id }; changed(); } } })]));
      if (!r.wall && c.kind !== 'plain') box.append(el('div', { className: 'muted', textContent: `Cannot join: ${r.why}.` }));
    }
    props.append(box);
  }

  function renderProps() {
    props.innerHTML = '';
    const o = findObj(sel);
    if (!o) {
      props.append(el('h3', { textContent: bare() ? 'World' : 'Level' }));
      const box = level.box || (level.box = [0, 0, 32.5, 70]);
      if (!bare()) props.append(fieldNum({ get w() { return r3(box[2] - box[0]); }, set w(v) { box[2] = box[0] + v; } }, 'w', 'Width (g)', 32.5), fieldNum({ get h() { return r3(box[3] - box[1]); }, set h(v) { if (world.on()) box[1] = box[3] - v; else box[3] = box[1] + v; } }, 'h', 'Height (g)', 70));
      props.append(el('label', {}, ['Show the floor below', el('input', { type: 'checkbox', checked: showBelow, on: { change: (e) => { showBelow = e.target.checked; render(); } } })]));
      props.append(el('div', { className: 'row' }, [el('button', { textContent: 'Delete this floor', on: { click: () => { if (level.floors.length < 2) return; if (!confirm('Delete floor ' + floor().id + '?')) return; commit(); level.floors.splice(fi, 1); fi = Math.max(0, fi - 1); changed(); } } })]));
      if (bare()) {
        props.append(el('p', { className: 'muted', textContent: 'Draw the route here: walls, and a current through the middle. A checkpoint on a tunnel cuts it there, and each stretch between two checkpoints can be a level. Double-click in a frame to go to that level.' }));
        world.routeProps(props, (s) => { fi = Math.max(0, level.floors.findIndex((f) => f.id === s.floor)); if (s.level) { world.go(s.level); sel = null; fit(); return; } sel = { kind: 'current', id: s.current }; const x = s.pts.map((p) => p[0]), y = s.pts.map((p) => p[1]); fit([Math.min(...x) - 13, Math.min(...y) - 13, Math.max(...x) + 13, Math.max(...y) + 13]); }); return;
      }
      if (world.on()) props.append(el('p', { className: 'muted', textContent: 'All of the world is there to edit, whichever level you are in. A level is a view on it: drag its frame by the sides. A click on open ground in another frame takes you to that level.' }), el('div', { className: 'row' }, [el('button', { textContent: 'Take this level out', on: { click: () => { if (!confirm(`Take ${level.name} out? What is drawn there stays in the world.`)) return; commit(); world.drop(); sel = null; changed(); fit(); } } })]));
      game.levelProps(props);
      return;
    }
    const head = { wall: 'Wall', flow: 'Flow', current: 'Current' }[sel.kind] || o.type;
    props.append(el('h3', { textContent: head + ' · ' + o.id }));
    if (world.on() && o.type === 'checkpoint') world.stopProps(props, o);
    if (sel.kind === 'wall') {
      props.append(fieldSel(o, 'weight', 'Weight', [['razor', 'razor (tunnelling)'], ['thin', 'thin'], ['std', 'standard'], ['heavy', 'heavy']], 'std'));
      props.append(el('div', { className: 'row' }, [el('button', { textContent: 'Back to the other side', on: { click: () => { commit(); o.side = -(o.side || 1); changed(); } } }), el('button', { textContent: 'Reverse', on: { click: () => { commit(); o.pts.reverse(); Object.assign(o, { corners: (o.corners || []).reverse(), side: -(o.side || 1) }); [o.joinStart, o.joinEnd] = [o.joinEnd, o.joinStart]; for (const j of ['joinStart', 'joinEnd']) if (!o[j]) delete o[j]; changed(); } } })]));
      props.append(fieldText(o, 'chamber', 'Chamber group'));
      (o.corners || []).forEach((c, i) => {
        const box = el('div', { className: 'corner' }, [el('div', { className: 'muted', textContent: `Corner ${i + 1}` })]);
        const pair = { v: (c.face || 'R') + (c.back || 'S') };
        box.append(fieldSel(pair, 'v', 'Treatment', PAIRS_WALL, 'RS', (v) => { c.face = v[0]; c.back = v[1]; }));
        box.append(fieldSel(c, 'R', 'Radius', [[2, '2g'], [4, '4g'], [8, '8g']], 2));
        props.append(box);
      });
      [0, 1].forEach((end) => connectionProps(o, end));
    } else if (sel.kind === 'flow') {
      props.append(fieldSel(o, 'colour', 'Charge', [['P', 'Plus'], ['M', 'Minus'], ['A', 'alternating']], 'P'));
      if (o.colour === 'A') props.append(fieldNum(o, 'period', 'Block length (g)', 12, 1));
      game.pulseProps(props, o); props.append(fieldBool(o, 'dead', 'Stopped (outline)'));
      props.append(el('div', { className: 'row' }, [el('button', { textContent: 'Band to the other side', on: { click: () => { commit(); o.side = -(o.side || 1); changed(); } } }), el('button', { textContent: 'Widths by the rule', on: { click: () => { commit(); o.widths = autoWidths(o.pts, (o.widths || [])[0]); changed(); } } })]));
      const widths = G.flowWidths(o), conduit = o.pts.slice(1).map((_, i) => (o.conduit && o.conduit[i]) || 'both');
      o.pts.slice(1).forEach((_, i) => {
        const box = el('div', { className: 'corner' }, [el('div', { className: 'muted', textContent: `Segment ${i + 1}` })]);
        box.append(fieldSel(widths, i, 'Width', [[0.5, '½g'], [1, '1g'], [2, '2g']], 1, () => { o.widths = widths; }));
        box.append(fieldSel(conduit, i, 'Conduit', [['both', 'walls both sides'], ['outer', 'outer wall only'], ['inner', 'inner wall only'], ['outer-open', 'outer wall, acts on the other side'], ['inner-open', 'inner wall, acts on the other side'], ['none', 'open (acts here)']], 'both', () => { o.conduit = conduit; }));
        const c = (o.corners || [])[i];
        if (c) { const pair = { v: (c.inner || 'R') + (c.outer || 'S') }; box.append(fieldSel(pair, 'v', 'Bend after', PAIRS_FLOW, 'RS', (v) => { c.inner = v[0]; c.outer = v[1]; })); box.append(fieldSel(c, 'R', 'Radius', [[2, '2g'], [4, '4g'], [8, '8g']], 2)); }
        props.append(box);
      });
    } else if (sel.kind === 'current') {
      const ws = o.widths && o.widths.length ? o.widths : [6];
      if (world.on()) world.stretchProps(props, o, (f, only) => { if (!only) commit(); f(); sel = null; draft = null; save(); checkRoute(); fit(); });
      props.append(el('p', { className: 'muted', textContent: 'It carries the swarm, whatever its charge, toward the arrow. A swarm that lies behind its first point is not carried.' }));
      props.append(el('div', { className: 'row' }, [el('button', { textContent: 'To the middle of the tunnel', title: 'After you moved the walls: its place and width follow the tunnel again', on: { click: () => { const r = E.centreCurrent(floor(), o); if (JSON.stringify([r.pts, r.widths]) === JSON.stringify([o.pts, ws])) { say('It runs in the middle already, as near as the half grid allows.'); render(); return; } commit(); Object.assign(o, r); changed(); } } }), el('button', { textContent: 'Reverse', on: { click: () => { commit(); o.pts.reverse(); if (o.corners) o.corners.reverse(); if (o.widths) o.widths.reverse(); changed(); } } })]));
      props.append(fieldNum({ get v() { return o.glide || 8; }, set v(x) { if (x > 0) o.glide = x; else delete o.glide; } }, 'v', 'Keeps a slow swarm at (g/s)', 8, 1));
      const width = (i, label) => fieldNum({ get v() { return ws[i]; }, set v(x) { if (x > 0) { ws[i] = x; o.widths = ws; } } }, 'v', label, 6);
      if (ws.length === 1) props.append(width(0, 'Width (g)'));
      o.pts.slice(1).forEach((_, i) => {
        const c = i < o.pts.length - 2 && ((o.corners || [])[i] || { R: 8 }); if (ws.length === 1 && !c) return;
        const box = el('div', { className: 'corner' }, [el('div', { className: 'muted', textContent: ws.length === 1 ? `Corner ${i + 1}` : `Part ${i + 1}` })]);
        if (ws.length > 1) box.append(width(Math.min(i, ws.length - 1), 'Width (g)'));
        if (c) box.append(fieldSel({ R: c.R }, 'R', 'Radius', [[2, '2g'], [4, '4g'], [8, '8g']], 8, (R) => { o.corners = o.pts.slice(2).map((__, k) => (o.corners || [])[k] || { R: 8 }); o.corners[i].R = R; }));
        props.append(box);
      });
    } else {
      const t = o.type;
      if (t === 'cargo' || t === 'poster') props.append(fieldSel(o, 'charge', 'Charge', [['P', 'Plus'], ['M', 'Minus']], 'P'));
      if (t === 'poster') props.append(fieldNum(o, 'size', 'Size (g)', 10, 1));
      if (['pipe', 'drain', 'source'].includes(t)) props.append(fieldSel(o, 'd', 'Diameter', t === 'pipe' ? [[2, '2g'], [4, '4g']] : [[3, '3g'], [4, '4g']], t === 'pipe' ? 2 : 3));
      if (['drain', 'source', 'grate'].includes(t)) props.append(fieldSel(o, 'colour', 'Charge', [['P', 'Plus'], ['M', 'Minus']], 'M'));
      if (t === 'via') { props.append(fieldText(o, 'to', 'To floor')); props.append(fieldBool(o, 'hidden', 'Unmarked (an escape)')); }
      if (t === 'grate') { props.append(fieldSel(o, 'dir', 'Runs', [['h', 'horizontally'], ['v', 'vertically']], 'h')); props.append(fieldNum(o, 'len', 'Length (g)', 4, 1)); props.append(fieldNum(o, 'depth', 'Depth (wall weight)', 1, 1)); props.append(fieldSel(o, 'lean', 'Teeth lean', [[1, '/ drain: into the wall'], [-1, '\\ source: out of the wall']], 1)); }
      if (t === 'observer') { props.append(fieldNum(o, 'dir', 'Looks (°, 90 = down)', 90, 15)); props.append(fieldNum(o, 'sweep', 'Sweep (°)', 120, 15)); props.append(fieldNum(o, 'reach', 'Ray length (g)', 6, 0.5)); }
      if (t === 'checkpoint') { props.append(fieldNum(o, 'entry', 'Entry width (g)', 3, 1), el('label', {}, ['Count who arrives, round it', el('input', { type: 'checkbox', checked: !!o.count, on: { change: (e) => { commit(); o.count = e.target.checked || undefined; changed(); } } })])); const e = { v: (o.entries || [180]).join(',') }; const i = el('input', { type: 'text', value: e.v }); i.addEventListener('change', () => { commit(); o.entries = i.value.split(',').map((x) => parseFloat(x)).filter((x) => !isNaN(x)); changed(); }); props.append(el('label', {}, ['Entries (° list)', i]));
        const old = E.groundOf(floor(), o); props.append(el('div', { className: 'row' }, [el('button', { textContent: old.length ? 'Fit the black round it again' : 'Black ground round it', title: 'Black from the edges of the frame up to the chamber, open where its tunnels arrive', on: { click: () => blackRound(o) } })])); }
      if (t === 'mass') props.append(el('p', { className: 'muted', textContent: 'A solid wall to the swarm. Drag a corner to move it, double-click the edge to add one; Delete removes the picked corner.' }));
      if (t === 'text') { const W = G.script.WORDS, k = W.findIndex((w) => w[0] === o.text && w[1] === o.caption); props.append(fieldSel({ w: k }, 'w', 'Word', [[-1, 'your own'], ...W.map((w, i) => [i, w[1]])], -1, (i) => { if (W[i]) [o.text, o.caption] = W[i]; })); props.append(fieldText(o, 'text', 'Syllables')); props.append(fieldText(o, 'caption', 'In English, under it')); props.append(fieldNum(o, 'size', 'Size (g)', 2, 0.25)); props.append(fieldNum({ get v() { return o.turn || 0; }, set v(x) { if (x) o.turn = x; else delete o.turn; } }, 'v', 'Turned (°, 45 in a slanted tunnel)', 0, 45)); for (const [k, label] of [['down', 'One under the other'], ['bold', 'Heavy, for a poster']]) props.append(el('label', {}, [label, el('input', { type: 'checkbox', checked: !!o[k], on: { change: (e) => { commit(); o[k] = e.target.checked || undefined; changed(); } } })])); props.append(fieldSel(o, 'banner', 'Banner', [['', 'none'], ['colour', 'in its colour'], ['frame', 'thin border'], ['black', 'black']], '')); props.append(fieldSel(o, 'colour', 'Voice', [['X', 'graffiti (grey)'], ['P', 'Plus'], ['M', 'Minus'], ['T', 'the third']], 'X')); }
      if (o.x != null) props.append(el('div', { className: 'muted', textContent: `at ${o.x}, ${o.y} g` }));
    }
    props.append(el('div', { className: 'row' }, [el('button', { textContent: 'Delete', on: { click: del } })]));
  }

  function grow() { commit(); world.grow('Level ' + (world.world.levels.length + 1)); sel = null; draft = null; setTool('select'); changed(); fit(); }

  // ------------------------------------------------------------------ building walls and flows
  function cornersFor(kind, pts, have = []) {
    const out = [];
    for (let i = 1; i < pts.length - 1; i++) out.push(have[i - 1] || newCorner(kind));
    return out;
  }
  const newCorner = (kind) => (kind === 'wall' ? { R: 2, face: 'R', back: 'S' } : kind === 'current' ? { R: 4 } : { R: 2, inner: 'R', outer: 'S' });
  // a current being drawn: its last part settles in the middle of the tunnel, sliding the corner before it along
  const currentDraft = (pts) => (noSnap || pts.length < 2 ? pts : E.centreCurrent(floor(), { pts }, pts.length - 2).pts);
  const currentFrom = (pts) => { const c = { pts, widths: noSnap ? [6] : E.centreCurrent(floor(), { pts }, -1).widths }; if (pts.length > 2) c.corners = E.currentCorners(pts); return c; };
  // black ground round a checkpoint, in the place of what lies there
  function blackRound(cp) {
    // the frame it lies in: of all levels that show it together
    const F = world.on() ? world.world.levels.map((l) => l.box).filter((b) => cp.x > b[0] && cp.x < b[2] && cp.y > b[1] && cp.y < b[3]) : [], box = F.length ? [0, 1, 2, 3].map((k) => Math[k < 2 ? 'min' : 'max'](...F.map((b) => b[k]))) : level.box || [0, 0, 32.5, 70];
    const r = E.groundRound(box, cp); if (r.why || !r.pieces.length) { say(`No black ground: ${r.why || 'there is no room between its tunnels'}.`); render(); return; }
    commit(); const fl = floor(), old = E.groundOf(fl, cp), at = old.length ? fl.items.indexOf(old[0]) : fl.items.length;
    fl.items.splice(at, 0, ...r.pieces.map((pts, i) => ({ id: (old[i] || { id: uid('ground') }).id, type: 'mass', pts }))); fl.items = fl.items.filter((x) => !old.includes(x)); changed();
    if ((fl.currents || []).some((c) => c.pts.some((p) => r.pieces.some((P) => G.inside(p, P))))) { say('It covers a tunnel that lies beside the chamber: drag its corners back there.'); render(); }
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
    if (draft.base) {                                            // a wall carried on from its end
      const w = draftWall(pts), W = floor().walls, i = W.findIndex((x) => x.id === draft.extend);
      if (pts.length > draft.base && i >= 0) { commit(); delete w.joinEnd; W[i] = w; }
      sel = { kind: 'wall', id: draft.extend }; draft = null; target = null; changed(); return;
    }
    target = null;
    if (draft.kind === 'mass' ? pts.length >= 3 : pts.length >= 2) {
      commit();
      const fl = floor();
      if (draft.kind === 'wall') fl.walls.push(draftWall(pts));
      if (draft.kind === 'flow') fl.flows.push(Object.assign(draft.obj, { pts, widths: autoWidths(pts), corners: cornersFor('flow', pts), conduit: pts.slice(1).map(() => 'both') }));
      if (draft.kind === 'current') fl.currents = (fl.currents || []).concat([Object.assign(draft.obj, currentFrom(pts))]);
      if (draft.kind === 'mass') fl.items.push({ id: draft.obj.id, type: 'mass', pts });
      sel = { kind: draft.kind === 'mass' ? 'item' : draft.kind, id: draft.obj.id };
      const opened = draft.kind === 'current' && !noSnap ? E.openFor(fl, fl.currents[fl.currents.length - 1]) : [];
      draft = null; changed(); if (opened.length) { say(`The chamber has an exit there now.${opened.some((c) => E.groundOf(floor(), c).length) ? ' Fit its black ground again (in its panel) to clear the way.' : ''}`); render(); }
    } else { draft = null; render(); }
  }
  // take the picked point out of a wall or flow
  function delPoint(o, i) {
    if (o.type === 'mass') { if (o.pts.length < 4) { say('A mass needs three corners. Press Delete again to remove all of it.'); sel.vertex = null; render(); return; } commit(); o.pts.splice(i, 1); sel.vertex = null; changed(); return; }
    const n = o.pts.length, r = E.removePoint(o.pts, i);
    if (!r) { say(n < 3 ? 'It needs two points. Press Delete again to remove all of it.' : 'Without this point a part would run at a free angle. Drag a part beside it instead.'); if (n < 3) sel.vertex = null; render(); return; }
    commit(); const k = r.removed[0], c = Math.max(0, Math.min((o.corners || []).length - 1, k - 1)), s = Math.min(k, n - 2);
    o.pts = r.pts; if (o.corners) o.corners.splice(c, 1);
    for (const key of ['widths', 'conduit']) if (o[key] && o[key].length > 1) o[key].splice(s, 1);
    sel.vertex = null; changed();
  }
  // put a point in stretch i of a wall or flow
  function addPoint(kind, o, i, p) {
    o.corners = cornersFor(kind, o.pts, o.corners); o.corners.splice(i, 0, newCorner(kind));
    if (kind === 'current' && o.widths && o.widths.length > 1) o.widths.splice(i, 0, o.widths[i]);
    if (kind === 'flow') { o.widths = G.flowWidths(o); o.widths.splice(i, 0, o.widths[i]); if (o.conduit) o.conduit.splice(i, 0, o.conduit[i] || 'both'); }
    o.pts.splice(i + 1, 0, p);
  }
  function del() {
    if (sel && sel.vertex != null) { const o = findObj(sel); if (o && o.pts) { delPoint(o, sel.vertex); return; } }
    const o = findObj(sel); if (!o) return; commit();
    const fl = floor(); for (const k of ['walls', 'flows', 'currents', 'items']) if (fl[k]) fl[k] = fl[k].filter((x) => x !== o);
    if (fl.currents && !fl.currents.length) delete fl.currents;
    sel = null; changed();
  }

  // ------------------------------------------------------------------ pointer
  let space = false, over = null, hoverRaw = null, lastTap = null;
  // Touch: one finger edits as a mouse would; a second finger turns it into a gesture (slide pans, pinch zooms)
  // and takes back whatever the first finger had just started.
  const touches = new Map(); let gesture = null, touchSnap = null;
  function zoomAt(cx, cy, s) {                                   // zoom to s px/g keeping screen point (cx, cy) fixed
    const r = svg.getBoundingClientRect(), px = view.x + (cx - r.left) / view.s, py = view.y + (cy - r.top) / view.s;
    s = Math.max(1, Math.min(80, s));
    view.x = px - (px - view.x) * view.s / s; view.y = py - (py - view.y) * view.s / s; view.s = s;
  }
  function twoTouch() { const [a, b] = [...touches.values()]; return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }; }
  svg.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'touch') {
      touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (touches.size === 1) touchSnap = { level: JSON.stringify(level), world: world.snap(), undoLen: undo.length, sel, draft: draft && JSON.parse(JSON.stringify(draft)) };
      if (touches.size >= 2) {
        if (touches.size === 2 && touchSnap) {                 // undo the first finger's tap or drag
          drag = null; world.restore(touchSnap.world); level = JSON.parse(touchSnap.level); undo.length = touchSnap.undoLen; sel = touchSnap.sel; draft = touchSnap.draft; world.saved(); save();
        }
        touchSnap = null; drag = null; hover = null; gesture = twoTouch(); render(); return;
      }
    }
    svg.setPointerCapture(ev.pointerId);
    const p = toWorld(ev); noSnap = ev.altKey;
    if (tool === 'hand' || space || ev.button === 1) { drag = { pan: true, sx: ev.clientX, sy: ev.clientY, vx: view.x, vy: view.y }; return; }
    if (tool === 'select') {
      const edge = edgeAt(p, ev.pointerType === 'touch' ? 18 : 9); if (edge >= 0) { drag = { edge, from: p, orig: level.box.slice(), before: JSON.stringify(level), cursor: edge % 2 ? 'ns-resize' : 'ew-resize' }; return; }
      const g = grab(p, ev.pointerType === 'touch' ? 18 : 10), before = JSON.stringify(level), f0 = JSON.parse(before).floors[fi];
      const dbl = lastTap && ev.timeStamp - lastTap.t < 400 && Math.hypot(ev.clientX - lastTap.x, ev.clientY - lastTap.y) < 8; lastTap = { t: ev.timeStamp, x: ev.clientX, y: ev.clientY };
      note = '';
      if (g && g.vertex != null) { sel.vertex = g.vertex; drag = { vertex: g.vertex, obj: g.obj }; }
      else if (g) {
        const kept = sel && sel.id === g.sel.id; sel = g.sel; const pl = isLine(sel);
        if (dbl && kept && pl && g.seg != null) {                    // double-click: a new point
          const at = E.pointOn(g.obj.pts, p, sel.kind === 'flow' ? 1 / 3 : 0.5);
          if (at && Math.min(...g.obj.pts.map((q) => Math.hypot(q[0] - at.p[0], q[1] - at.p[1]))) > 0.4) { commit(); addPoint(sel.kind, g.obj, at.seg, at.p); sel.vertex = at.seg + 1; changed(); say('Point added. Drag the part on either side of it to make a jog, or drag the point itself.'); render(); lastTap = null; return; }
        }
        if (dbl && kept && g.obj.type === 'mass') {                   // on the edge of a mass: a new corner
          const ring = g.obj.pts.concat([g.obj.pts[0]]), at = G.distToPolyline(p, ring) < 12 / view.s && E.pointOn(ring, p, 0.5);
          if (at) { commit(); g.obj.pts.splice(at.seg + 1, 0, at.p); sel.vertex = at.seg + 1; changed(); say('Corner added. Drag it where you want it.'); render(); lastTap = null; return; }
        }
        drag = pl && !ev.shiftKey && g.seg != null ? { seg: g.seg, seg0: g.seg } : { move: g.obj }; drag.obj = g.obj;
      } else {
        const to = world.on() && (world.cur || dbl) && world.at(p); sel = null;      // open ground in the frame of another level: go there
        if (to) { const all = bare(); world.go(to); if (all) fit(); }
        render(); return;
      }
      Object.assign(drag, { from: p, orig: JSON.parse(JSON.stringify(drag.obj)), before, f0, cursor: g.cursor });
      render(); return;
    }
    if (tool === 'wall' || tool === 'flow' || tool === 'current' || tool === 'mass') {
      if (tool === 'wall') { wallClick(p, ev.detail >= 2); return; }
      const q = tool === 'flow' ? 1 / 3 : 0.5;
      let pt = draft && draft.pts.length && tool !== 'mass' ? constrain(draft.pts[draft.pts.length - 1], p, q) : snapTo(p, q);
      if (!draft) draft = { kind: tool, pts: [], obj: tool === 'flow' ? { id: uid('f'), colour: 'P', side: 1 } : { id: uid(tool === 'mass' ? 'm' : 'current') } };
      const last = draft.pts[draft.pts.length - 1];
      if (last && Math.hypot(last[0] - pt[0], last[1] - pt[1]) < 1e-6) { if (ev.detail >= 2) finishDraft(); return; }
      if (draft.kind === 'flow') draft.pts = flowSnapDraft(draft.pts.concat([pt]), draft.obj.side || 1); else if (draft.kind === 'current') draft.pts = currentDraft(draft.pts.concat([pt])); else draft.pts.push(pt);
      if (ev.detail >= 2) finishDraft(); else render();
      return;
    }
    if (tool === 'checkpoint' && !noSnap) {                     // on a tunnel: it cuts the tunnel there
      const before = JSON.stringify(level), r = E.cutTunnel(floor(), { id: uid('checkpoint'), d: 12, count: true }, p, Math.max(4, 12 / view.s));
      if (r && r.why) { say(`No checkpoint here: ${r.why}. (Alt places one that cuts nothing.)`); render(); return; }
      if (r) {
        commit(before); const cp = r.cp, made = world.on() ? world.cut(cp.id, (r.before || {}).id, (r.after || {}).id) : [], beside = floor().flows.some((f) => f.pts.length > 1 && G.flowShape(f).some((q) => Math.hypot(q[0] - cp.x, q[1] - cp.y) < cp.d / 2 + 1) || G.distToPolyline([cp.x, cp.y], f.pts) < cp.d / 2 + 1); changed();
        const c = floor().items.find((i) => i.type === 'checkpoint' && i.x === cp.x && i.y === cp.y); setTool('select'); sel = c && { kind: 'item', id: c.id };
        say((beside ? 'A charge flow runs along the chamber: move it aside. ' : '') + (made.length ? `The level ends here now. What comes after it is a level too: ${made.join(', ')}.` : world.on() ? 'The tunnel is cut here. Click a stretch, on the line in its middle, to make it a level.' : '')); render(); return;
      }
    }
    if (bare() && (tool === 'start' || tool === 'end')) { say('Start and End belong to a level: go to one first, or click a stretch of the route and make it a level.'); render(); return; }
    if (ITEM_DEFAULTS[tool]) {                                  // place an element
      commit(); const it = Object.assign({ id: uid(tool), type: tool, x: 0, y: 0 }, JSON.parse(JSON.stringify(ITEM_DEFAULTS[tool]))), at = placeItem(it, p, true); delete at.on; Object.assign(it, at);
      if (tool === 'start' || tool === 'end') for (const f of level.floors) f.items = f.items.filter((x) => x.type !== tool);   // one per level
      const c = world.on() && (tool === 'start' || tool === 'end') && chamberOf(it); if (c) { it.x = c.x; it.y = c.y; }      // the chamber becomes the start or the stop
      floor().items.push(it); sel = { kind: 'item', id: c ? c.id : it.id }; changed();
    }
  });
  // a click with the wall tool
  function wallClick(p, dbl) {
    if (!draft) {
      const at = noSnap ? null : near(p, E.wallPoints(floor()).filter((c) => c.kind === 'end'), tolG());
      if (at) {                                                  // carry that wall on (the selected one, if several end here)
        const here = E.wallPoints(floor()).filter((c) => c.kind === 'end' && Math.hypot(c.p[0] - at.c.p[0], c.p[1] - at.c.p[1]) < 1e-6), e = here.find((c) => sel && c.id === sel.id) || here[0];
        const w = floor().walls.find((x) => x.id === e.id), o = JSON.parse(JSON.stringify(e.end ? w : G.reverseWall(w)));
        if (here.length === 1 || (sel && e.id === sel.id)) { for (const k of ['joinStart', 'joinEnd']) if (!o[k]) delete o[k]; draft = { kind: 'wall', pts: o.pts, base: o.pts.length, extend: w.id, obj: o }; target = null; render(); return; }
      }
      draft = { kind: 'wall', pts: [], obj: { id: uid('w'), weight: 'std', side: 1 } };
    }
    const D = draft.pts, last = D[D.length - 1];
    if (last && (dbl || Math.hypot(last[0] - p[0], last[1] - p[1]) < 0.25)) { if (dbl) finishDraft(); return; }
    const n = nextWallPoint(p); draft.pts = n.pts; draft.next = null; target = null;
    if (n.target && D.length) finishDraft(); else render();       // connected: done
  }
  /* What a press at p would take hold of: { vertex, obj } of the selection, the whole-move handle, or whatever lies there:
   * { sel, obj, seg } with seg the part of a wall or flow. reach: px */
  // the side of the level's frame at p, or -1: only when nothing is selected, so it is never in the way
  function edgeAt(p, reach) { if (!world.on() || sel || tool !== 'select') return -1; return world.handles().findIndex((h) => Math.hypot(h[0] - p[0], h[1] - p[1]) < reach / view.s); }
  function grab(p, reach) {
    const o = findObj(sel), r = reach / view.s;
    if (o && o.pts) {
      let i = -1, bd = r; o.pts.forEach((q, k) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; i = k; } });
      if (i >= 0) return { vertex: i, obj: o, cursor: 'move' };
      if (isLine(sel)) { const m = moveHandle(o); if (Math.hypot(m[0] - p[0], m[1] - p[1]) < Math.max(r, 11 / view.s)) return { sel, obj: o, cursor: 'move' }; }
    }
    // the selected wall or flow keeps hold where it overlaps another
    const mine = o && isLine(sel) && (G.distToPolyline(p, o.pts) < Math.min(r, 0.7) || (sel.kind !== 'current' && G.inside(p, sel.kind === 'wall' ? G.wallShape(o) : G.flowShape(o)))), h = mine ? { kind: sel.kind, id: sel.id } : hit(p), ob = findObj(h);
    if (!ob) return null;
    if (!isLine(h)) return { sel: h, obj: ob, cursor: 'move' };
    const seg = stretchAt(ob.pts, p), d = G.v.unit(G.v.sub(ob.pts[seg + 1], ob.pts[seg]));
    return { sel: h, obj: ob, seg, cursor: Math.abs(d[0]) < 1e-3 ? 'ew-resize' : Math.abs(d[1]) < 1e-3 ? 'ns-resize' : d[0] * d[1] > 0 ? 'nesw-resize' : 'nwse-resize' };
  }
  // put the floor back as it was when the drag began, and return the dragged object in it
  function rewind() { level.floors[fi] = JSON.parse(JSON.stringify(drag.f0)); return findObj(sel); }
  function dragPart(p) {
    const o = rewind(), O = drag.orig, i = drag.seg0, kind = sel.kind, u = G.v.unit(G.v.sub(O.pts[i + 1], O.pts[i])), n = G.v.rnorm(u), t = G.v.dot(G.v.sub(p, drag.from), n), q = kind === 'flow' ? 1 / 3 : 0.5;
    let r = E.dragStretch(O.pts, O.corners, i, t, q);
    if (kind === 'flow' && !noSnap && Math.abs(t) > 0.05) {              // a flow's part settles a gap from the wall beside it
      const w = G.flowWidths(O)[i], mv = G.v.mul(n, t), s = G.flowSnapAcross({ a: G.v.add(O.pts[i], mv), b: G.v.add(O.pts[i + 1], mv), side: O.side || 1, w }, G.guides(floor()));
      if (s) { const r2 = E.moveStretch(O.pts, O.corners, i, t + s.shift * (Math.abs(n[0]) > 0.5 ? n[0] : n[1])); if (r2) r = r2; }
    }
    if (kind === 'current' && !noSnap && Math.abs(t) > 0.05) {           // a current's part settles in the middle of the tunnel
      const mv = G.v.mul(n, t), s = E.tunnelAt(floor(), G.v.add(O.pts[i], mv), G.v.add(O.pts[i + 1], mv)); if (s && Math.abs(s.shift) < 1.5) r = E.dragStretch(O.pts, O.corners, i, t + s.shift, 0.5);
    }
    // jogs: a point more on one or both sides
    const lo = r.added.includes(i + 1), hi = r.added.some((k) => k > i + 1);
    if (lo) addPoint(kind, o, i - 1, null); if (hi) addPoint(kind, o, i + (lo ? 1 : 0) + 1, null);
    if (lo && kind === 'flow') { o.widths[i] = o.widths[i + 1]; }
    o.pts = r.pts; drag.seg = i + (lo ? 1 : 0); drag.obj = o;
    if (kind === 'wall' && !noSnap) E.follow(floor(), drag.f0, o.id, (k) => (k < i ? k : k === i ? drag.seg : k + (lo ? 1 : 0) + (hi ? 1 : 0)));
  }
  function dragPoint(p) {
    const o = rewind(), O = drag.orig, i = drag.vertex, kind = sel.kind, n = O.pts.length, end = i === 0 ? 0 : i === n - 1 ? 1 : null; drag.obj = o; target = null;
    if (kind === 'item') { o.pts[i] = snapTo(p, 0.5); return; }
    if (kind === 'wall' && end != null && !noSnap) {
      const nb = O.pts[end ? n - 2 : 1], hitP = near(p, E.wallPoints(floor(), { id: o.id }), tolG());
      if (hitP) { const c = hitP.c, P = E.placeEnd(O.pts, O.corners, end, c.p) || (E.ok45(nb, c.p) ? O.pts.map((q, k) => (k === i ? c.p.slice() : q)) : null); if (P && turnsOk(P)) { o.pts = P; target = c; } }
      if (!target) {
        const q = constrain(nb, p, 0.5), s = E.sideOn(floor(), nb, q, tolG(), o.id), P = O.pts.map((x, k) => (k === i ? (s ? s.p : q) : x));
        if (turnsOk(P)) { o.pts = P; target = s; }
      }
      E.follow(floor(), Object.assign({}, drag.f0, { walls: drag.f0.walls.filter((w) => w.id === o.id || !touches2(w, O.pts[i])) }), o.id);   // what sat on this end lets go
      return;
    }
    const P = O.pts.map((x) => x.slice()); P[i] = dragVertex(P, i, p, kind === 'flow' ? 1 / 3 : 0.5);
    if (turnsOk(P)) o.pts = P;
    if (kind === 'flow') {
      flowSnapEndVertex(o, i);
      if (end != null && !noSnap) { const ws = G.flowWidths(o), m = o.pts.length, seg = end ? { a: o.pts[m - 2], b: o.pts[m - 1], side: o.side || 1, w: ws[m - 2] } : { a: o.pts[1], b: o.pts[0], side: -(o.side || 1), w: ws[0] }, d = E.flowEndOn(floor(), seg, p); if (d) { const Q = E.placeEnd(O.pts, O.corners, end, d.p, true); if (Q) { o.pts = Q; target = { p: d.p, kind: 'drain' }; } } }
    } else if (kind === 'wall' && !noSnap) E.follow(floor(), drag.f0, o.id);
  }
  const turnsOk = (P) => P.every((_, k) => k === 0 || k === P.length - 1 || Math.abs(G.turnAt(P, k)) < Math.PI / 2 + 0.01);
  const touches2 = (w, q) => [0, 1].some((e) => { const x = G.wallEnd(w, e); return Math.hypot(x[0] - q[0], x[1] - q[1]) < 1e-6; });
  function dragWhole(p) {
    const o = rewind(), src = drag.orig, d = snapTo(G.v.sub(p, drag.from), 0.5); drag.move = drag.obj = o;
    if (src.pts) { o.pts = src.pts.map((pt) => r6([pt[0] + d[0], pt[1] + d[1]])); if (sel.kind === 'flow') flowSnapMove(o); }
    else if (src.type === 'grate' || src.type === 'observer') { const c = src.type === 'grate' ? [drag.from[0], drag.from[1]] : [src.x, src.y], at = placeItem(src, G.v.add(c, G.v.sub(p, drag.from))); if (at.on) { delete at.on; Object.assign(o, at); } else { o.x = src.x + d[0]; o.y = src.y + d[1]; } }
    else {
      o.x = src.x + d[0]; o.y = src.y + d[1];
      if (src.type === 'checkpoint') for (const m of floor().items) if ((m.type === 'start' || m.type === 'end') && Math.hypot(m.x - src.x, m.y - src.y) < 1e-6) { m.x = o.x; m.y = o.y; }      // the mark in its middle comes along
    }
    if (!noSnap && (sel.kind === 'wall' || src.type === 'checkpoint')) E.follow(floor(), drag.f0, o.id);
  }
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
    if (drag) {
      if (!drag.live && Math.hypot(p[0] - drag.from[0], p[1] - drag.from[1]) * view.s < 4) return;      // a click, not a drag
      drag.live = true; lastTap = null;
      if (drag.edge != null) level.box = world.dragEdge(drag.orig, drag.edge, p); else if (drag.vertex != null) dragPoint(p); else if (drag.seg != null) dragPart(p); else dragWhole(p);
      save(); render(); return;
    }
    target = null; hoverRaw = p;
    const edge = edgeAt(p, 9);
    if (edge >= 0) over = { cursor: edge % 2 ? 'ns-resize' : 'ew-resize' }; else if (tool === 'select') { const g = grab(p, 10); over = g && { cursor: g.cursor, seg: g.vertex == null && g.sel && sel && g.sel.id === sel.id ? g.seg : null }; }
    if (tool === 'wall') { const n = nextWallPoint(p); hover = n.pts[n.pts.length - 1]; target = n.target; if (draft) draft.next = n.pts; render(); return; }
    if (tool === 'flow' || tool === 'current' || tool === 'mass') { const q = tool === 'flow' ? 1 / 3 : 0.5; hover = draft && draft.pts.length && tool !== 'mass' ? constrain(draft.pts[draft.pts.length - 1], p, q) : snapTo(p, q); }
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
  svg.addEventListener('pointerup', (ev) => { if (touchEnd(ev)) return; endDrag(); });
  svg.addEventListener('pointercancel', (ev) => { touchEnd(ev); endDrag(); });
  function endDrag() {
    const d = drag; drag = null; target = null; if (!d || d.pan) { render(); return; }
    if (JSON.stringify(level) !== d.before) { commit(d.before); changed(); } else render();   // a click alone is not a change
  }
  svg.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'touch') return; hover = null; over = null; target = null; render(); });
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
    if (ev.key === 'Escape') { target = null; note = ''; if (draft) { draft = null; render(); } else { sel = null; render(); } return; }
    if (ev.key === 'Enter') { finishDraft(); return; }
    if (ev.key === 'Delete' || ev.key === 'Backspace') { if (draft) { draft.next = null; if (!draft.base || draft.pts.length > draft.base) draft.pts.pop(); if (!draft.pts.length) draft = null; render(); } else del(); ev.preventDefault(); return; }
    if (ev.key === '?') { toggleHelp(); return; }
    const t = KEYS[ev.key.toLowerCase()]; if (t) setTool(t);
  });
  window.addEventListener('keyup', (ev) => { if (ev.key === ' ') space = false; });
  window.addEventListener('resize', render);

  function doUndo() {
    const s = undo.pop(); if (!s) return; const was = [world.on(), level.id].join();
    world.restore(s.world); level = JSON.parse(s.level); fi = Math.min(fi, level.floors.length - 1); sel = null; draft = null; note = '';
    world.saved(); save(); checkRoute(); if (was !== [world.on(), level.id].join()) fit(bare() ? world.whole() : undefined); else render();
  }

  // ------------------------------------------------------------------ header buttons
  // the help on the current tool: closed until asked for, and it stays the way you leave it
  function showHelp(on) { $('help').hidden = !on; $('helpbtn').setAttribute('aria-expanded', String(on)); try { localStorage.setItem('quanta.editor.help', on ? '1' : ''); } catch (e) { /* storage unavailable */ } }
  const toggleHelp = () => showHelp($('help').hidden);
  $('helpbtn').onclick = toggleHelp; $('helpclose').onclick = toggleHelp;
  try { if (localStorage.getItem('quanta.editor.help')) showHelp(true); } catch (e) { /* storage unavailable */ }
  $('undo').onclick = doUndo;
  $('name').addEventListener('change', (e) => { commit(); level.name = e.target.value; changed(); });
  const emptyLevel = () => ({ format: 'quanta-grammar/1', name: 'New level', box: [0, 0, 32.5, 70], floors: [{ id: 'F1', walls: [], flows: [], items: [] }] });
  $('open').onclick = () => game.openDialog([['New, empty', emptyLevel], ['The composed screen', G.sampleLevel], ['A file…', () => { $('file').click(); }]]);
  $('play').onclick = () => { save(); window.open('index.html?play=1', 'quanta-play'); };
  $('propose').onclick = () => game.propose();
  $('export').onclick = () => {
    const blob = new Blob([bare() ? Q.levels.worldText(world.world) : Q.levels.text(Object.assign({}, level, { id: undefined }))], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = bare() ? 'world.json' : (level.name || 'level').replace(/[^A-Za-z0-9 _.-]/g, '').trim().replace(/\s+/g, '-') + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $('file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text()), w = /^quanta-world\//.test(j.format) && Q.levels.world(j), l = !w && Q.levels.parse(j); if (w) for (const x of w.levels) Q.levels.view(w, x.id);
      if ($('dlg').open) $('dlg').close(); if (w) openWorld(() => world.use(w)); else openLevel(l);
    }
    catch (err) { alert('Could not import: ' + err.message); }
    e.target.value = '';
  });

  // a level on its own, or (go: what opens it) the world
  function openLevel(l) { commit(); world.close(); level = l; fi = 0; sel = null; draft = null; route = null; setTool('select'); changed(); fit(); }
  function openWorld(go) { commit(); sel = null; draft = null; route = null; go(); setTool('select'); save(); checkRoute(); fit(); }
  function fit(box = level.box || [0, 0, 32.5, 70]) { const r = svg.getBoundingClientRect(), top = world.on() ? 34 : 0; view.s = Math.max(1, Math.min(40, r.width / (box[2] - box[0] + 4), (r.height - top) / (box[3] - box[1] + 4))); view.x = Math.min(box[0] - 2, (box[0] + box[2]) / 2 - r.width / view.s / 2); view.y = box[1] - 2 - top / view.s; render(); }
  svg.innerHTML = '<g></g><g></g>'; const [back, front] = svg.children;      // the paper of the world (drawn when it changes), and what is on it
  world = G.editorWorld({ level: () => level, went: () => { route = null; note = ''; save(); checkRoute(); }, take: (l) => { level = l; fi = Math.max(0, Math.min(fi, l.floors.length - 1)); if (sel && !findObj(sel)) sel = null; }, render, say, el });
  world.onReport = (id) => { sel = null; world.go(id); fit(); };
  game = G.editorGame({ level: () => level, world, open: openLevel, openWorld, commit, changed, render, el, num: fieldNum, select: fieldSel, text: fieldText });

  // expose for headless checks
  window.QuantaEditor = { get level() { return level; }, set level(l) { mine = true; world.close(); level = l; fi = 0; sel = null; draft = null; undo.length = 0; changed(); }, get route() { return route; }, get sel() { return sel; }, set sel(v) { sel = v; render(); }, moveHandle: () => moveHandle(findObj(sel)), setTool, render, look: (x, y, s) => { view = { x, y, s }; render(); }, get world() { return world; } };
  buildTools(); setTool('select'); checkRoute();
  requestAnimationFrame(() => fit());
  /* What opens first: the world as you left it, or the level on its own that you left. Without either, the world of the game. Without a web server there is no world: the sample stays. */
  let mine = !!load() && !!world.stored() && !world.stored().on;
  game.ready.then(() => {
    if (mine || !Q.levels.loaded || undo.length || draft) return;
    if (!world.stored() && load()) return; world.open();
    save(); checkRoute(); fit();
  });
})();
