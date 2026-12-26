/* Quanta — the game on screen: input, camera, drawing, words. The rules are in engine/sim.js, the still part of the picture is the
 * visual grammar's own drawing (grammar/render.js), kept as one image; what moves is drawn over it each frame.
 * index.html?level=<id> opens a level, ?play=1 the one that is open in the editor. */
(async function () {
  'use strict';
  const Q = window.Quanta, G = window.QuantaGrammar, S = Q.sim, K = G.C.COL, DESK = '#DDD2BC', cv = document.getElementById('c'), ctx = cv.getContext('2d'), ask = new URLSearchParams(location.search);
  const GATE = 0.7;                                              // seconds from the last arrival, at least, until the way on opens: on a bar, so the beat runs on
  const SPEAK = 3.6;                                             // seconds a voice stays
  const FONT = (w, s, x = 125) => { ctx.font = `${w} ${s}px Archivo, system-ui, sans-serif`; if ('fontStretch' in ctx) ctx.fontStretch = x > 112 ? 'expanded' : 'normal'; };
  const COL = (q) => (q > 0 ? K.P : K.M), line = (P) => { ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); };
  let W = 0, H = 0, D = 1, s = 12, still = null, carry = null, before = null, sim, world, level, bands = [], levels = [], at = 0;
  const LANE = 32;                                                // at zoom 1 the picture shows this much of a level across, at most; a wider one is followed sideways
  const cam = { x: 16, y: 0, z: 1 };                               // what the camera looks at: the middle of the picture in g, and the zoom (1: the level, or its lane, fills the width)
  let from = null, mode = 'title', time = 1, overlay = null, ghosts = [], said = [], ring = 0, since = 0, newer = null, took = 0, gate = false, opens = 0, counted = 0, rejoined = 0, landed = -1e9;

  // ------------------------------------------------------------------ the level
  // on: come from the level before. Its last chamber is the first of this one: the swarm, the camera and the picture stay where they are
  function open(i, on) {
    carry = before = null;
    if (on) {
      const next = Q.world(levels[i].level), g = world.goal, dx = next.from ? next.from.x - g.x : 0, dy = next.from ? next.from.y - g.y : 0, P = sim.parts.filter((p) => p.home && !p.back);
      carry = P.map((p) => ({ x: next.from ? p.x + dx : next.start[0] + p.x - g.x, y: next.from ? p.y + dy : next.start[1] + p.y - g.y, m: p.m }));
      if (next.from) { before = { still, dx, dy, box: level.box, all: many(), way: (exit().entries || [90])[0] }; cam.x += dx; cam.y += dy; }
    }
    at = i; level = levels[i].level; world = Q.world(level); bands = floor().flows.filter((f) => f.pts.length > 1 && f.colour !== 'A').map((f) => ({ f, clip: new Path2D(G.render.path(G.flowShape(f))), band: G.pulseBand(f) }));
    begin(); if (!before) Object.assign(cam, mode === 'title' ? wide() : aim()); draw();
  }
  const floorOf = (lv) => lv.floors.find((f) => f.items.some((i) => i.type === 'start')) || lv.floors[0], floor = () => floorOf(level);
  const many = () => (carry ? carry.length : world.play.startMass), exit = () => { const g = world.goal; return g && floor().items.find((i) => i.type === 'checkpoint' && i.count && i.x === g.x && i.y === g.y); };
  // the next level begins in the chamber you are in: the gate opens by itself, no panel comes between
  const onward = () => sim.status === 'won' && levels[at + 1] && !!Q.world(levels[at + 1].level).from;
  function begin() { sim = S.create(world, (Math.random() * 1e9) | 0, carry); ghosts = []; said = []; since = 0; look = -1; }
  function resize() { D = Math.min(window.devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = W * D; cv.height = H * D; const b = level ? level.box : [0, 0, 32, 70]; s = Math.min(W / (Math.min(LANE, b[2] - b[0]) + 0.5), H / 44, 30); if (mode === 'title' && level) Object.assign(cam, wide()); }
  // the still picture, drawn again when the size changes; sharp at the nearest the camera comes, as far as a phone can hold it
  const stills = new Map();
  function stillOf(lv) {                                         // null while it is being made
    const [x0, y0, x1, y1] = lv.box, w = x1 - x0, h = y1 - y0, near = Math.max(1, ...((lv.play && lv.play.shots) || []).map((k) => k.zoom || 1)), k = Math.min(s * D * near, Math.sqrt(14e6 / (w * h)), 8000 / h), pw = Math.round(w * k), ph = Math.round(h * k), old = stills.get(lv);
    if (old && old.key === pw) return old.c; const fl = floorOf(lv), now = { key: pw, c: old ? old.c : null }; stills.set(lv, now);      // the old size will do until the new one is there
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pw}" height="${ph}" viewBox="${x0} ${y0} ${w} ${h}">${G.render.floorSvg(fl, { box: lv.box, below: lv.floors[lv.floors.indexOf(fl) + 1], play: true, pulses: null })}</svg>`;
    const im = new Image(); im.onload = () => { if (stills.get(lv) !== now) return; const c = document.createElement('canvas'); c.width = pw; c.height = ph; c.getContext('2d').drawImage(im, 0, 0, pw, ph); now.c = c; }; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    return now.c;
  }
  function drawStill() {
    still = stillOf(level); const next = mode === 'play' && levels[at + 1]; if (next) stillOf(next.level);      // the next level is ready before you get there
    for (const lv of stills.keys()) if (lv !== level && !(levels[at + 1] && lv === levels[at + 1].level)) stills.delete(lv);
  }

  // ------------------------------------------------------------------ what you do: one thing
  function press() {
    Q.audio.start();
    if (mode === 'title') { dive(); return; }
    if (mode === 'dive') { from.u = 1; return; }
    if (mode === 'done') { if (since < 0.6 || gate) return; mode = 'play'; if (sim.status !== 'won') begin(); else if (levels[at + 1]) open(at + 1, true); else open(0); return; }
    if (S.turn(sim)) { ring = 1; hush(); for (const p of sim.parts) p.was = p.q; }
  }
  function hush() { said = said.map((t) => (t == null ? t : Math.min(t, since - SPEAK + 0.18))); }      // you have answered: the voice goes
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); if (newer && mode === 'title' && e.clientY > H - 60) { ask.set('fresh', Date.now()); location.search = ask; return; } if (e.clientX > W - 56 && e.clientY < 56) { Q.audio.mute(!Q.audio.muted); return; } press(); });
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; const k = e.key.toLowerCase();
    if (k === ' ' || k === 'enter') { e.preventDefault(); press(); } else if ((k === 'arrowup' || k === 'w' || k === 'arrowdown' || k === 's') && mode === 'play') { e.preventDefault(); if (S.turn(sim, k === 'arrowup' || k === 'w' ? 1 : -1)) { ring = 1; hush(); } }
    else if (k === 'r') { gate = false; begin(); mode = 'play'; } else if (k === 'd') Q.dev.toggle(); else if (k === 'm') Q.audio.mute(!Q.audio.muted);
    else if (k === 'escape') { if (ask.has('play')) location.href = 'editor.html'; else { mode = 'title'; gate = false; before = null; begin(); Object.assign(cam, wide()); } }
  });
  addEventListener('resize', resize);

  // ------------------------------------------------------------------ a frame
  /* The camera, in three shots. Title: the whole level, a poster beside its name. Dive: from there down to the swarm, while the waves run
   * on. Play: it follows the swarm, which sits low with room ahead; how near and where it looks comes from the level (play.shots). */
  const scale = () => s * cam.z, viewH = () => H / scale(), viewTop = () => cam.y - viewH() / 2, mix = (a, b, u) => a + (b - a) * u, soft = (u) => u * u * (3 - 2 * u), DIVE = 1.7;
  const shots = () => (level.play && level.play.shots) || [];
  // in a level wider than the lane the camera looks where the swarm goes, or at the exit once somebody is there
  const there = () => world.goal && sim.home > 0 && (!world.play.window || sim.home * 2 >= sim.parts.length);      // with a window the others may still have a way to go
  const ahead = () => (there() ? world.goal.x : sim.cx + Math.max(-5, Math.min(5, (sim.vx - sim.rx) * 0.3)));
  function shotAt(y) {                                           // between two shots: halfway by the swarm's height, without a jolt at either
    const b = level.box, L = shots(), mid = b[2] - b[0] > LANE + 1 ? ahead() : (b[0] + b[2]) / 2, of = (k) => ({ x: k.x == null ? mid : k.x, z: k.zoom || 1 }); if (!L.length) return { x: mid, z: 1 };
    const i = L.findIndex((k) => k.y < y); if (i === 0) return of(L[0]); if (i < 0) return of(L[L.length - 1]);
    const A = of(L[i - 1]), B = of(L[i]), u = soft((L[i - 1].y - y) / (L[i - 1].y - L[i].y)); return { x: mix(A.x, B.x, u), z: A.z * Math.pow(B.z / A.z, u) };
  }
  const inside = (c, a, b, half) => (b - a <= 2 * half ? (a + b) / 2 : Math.max(a + half, Math.min(b - half, c)));
  // where the way goes on: -1 up, 1 down, 0 across. The camera leaves room on that side, also where the current takes you back down
  let look = -1;
  function lookAlong(dt) {
    let near = 5, to = look;
    for (const c of world.currents) { const s = G.plProj(c.line, [sim.cx, sim.cy]), p = G.plAt(c.line, s), d = Math.hypot(p[0] - sim.cx, p[1] - sim.cy); if (d < near) { const a = G.plAt(c.line, s - 3), b = G.plAt(c.line, s + 3); near = d; to = Math.max(-1, Math.min(1, 1.5 * (b[1] - a[1]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1))); } }
    look += (to - look) * (1 - Math.exp(-dt * 2.2));
  }
  function aim() {
    const [x0, y0, x1, y1] = level.box, g = world.goal, home = there(), k = shotAt(home ? g.y : sim.cy), hh = H / (2 * s * k.z), hw = W / (2 * s * k.z);
    const y = home ? g.y + hh * 0.16 : sim.cy + look * hh * 0.32 - Math.max(-8, Math.min(6, (sim.ry - sim.vy) * 0.3));
    return { x: inside(k.x, x0 - 0.25, x1 + 0.25, hw), y: inside(y, y0 - 1, (before ? before.box[3] + before.dy : y1) + 1, hh), z: k.z };
  }
  // the title's layout in pixels: the level as a poster, a column of words beside it
  function title() {
    const [x0, y0, x1, y1] = level.box, m = Math.min(24, W * 0.04), h = H - 2 * m, k = Math.min(h / (y1 - y0), W * 0.52 / (x1 - x0)), w = k * (x1 - x0), gap = Math.min(28, W * 0.045), col = Math.min(W - w - gap - 2 * m, h * 0.34, 300), left = (W - w - gap - col) / 2;
    return { k, left, right: left + w + gap, col, top: (H - k * (y1 - y0)) / 2, h: k * (y1 - y0) };
  }
  const wide = () => { const t = title(), [x0, y0, , y1] = level.box; return { x: x0 + (W / 2 - t.left) / t.k, y: (y0 + y1) / 2, z: t.k / s }; };
  function dive() {
    const t = sim.t, f = bands.map((b) => b.f).find((x) => x.pulse), per = f ? (f.pulse.on + f.pulse.off) / ((f.speed || 14) * S.pace()) : DIVE;
    begin(); if (matchMedia('(prefers-reduced-motion: reduce)').matches) { mode = 'play'; Object.assign(cam, aim()); return; }
    // the clock counts down to the start and the waves go on from where they are on the title, a little faster at first
    mode = 'dive'; from = { x: cam.x, y: cam.y, z: cam.z, u: 0, lead: DIVE + (((-t - DIVE) % per) + per) % per }; sim.t = -from.lead;
  }
  function diving(dt) {
    from.u = Math.min(1, from.u + dt / DIVE); const u = from.u, e = soft(u), to = aim(), z = from.z * Math.pow(to.z / from.z, e), way = Math.abs(to.z - from.z) < 1e-3 ? e : (1 / from.z - 1 / z) / (1 / from.z - 1 / to.z);
    Object.assign(cam, { x: mix(from.x, to.x, way), y: mix(from.y, to.y, way), z }); sim.t = -from.lead + DIVE * u + (from.lead - DIVE) * (1 - Math.pow(1 - u, 3)); if (u >= 1) { sim.t = 0; mode = 'play'; }
  }
  let last = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now; since += dt;
    if (mode === 'play') {
      const q0 = new Map(sim.parts.map((p) => [p.id, p.q]));
      S.step(sim, dt * time);
      for (const p of sim.parts) if (q0.get(p.id) !== p.q) p.turned = 0.24;                       // the old colour slides out from behind
      for (const e of sim.events) if (['lost', 'taken', 'broken', 'late'].includes(e.k)) ghosts.push({ x: e.x, y: e.y, q: e.q, t: 0, k: e.k });
      if (sim.status !== 'play') { mode = 'done'; since = 0; took = sim.t; keep(); gate = onward(); const bar = S.C.BAR * S.beat(); opens = Math.ceil((sim.t + GATE) / bar - 1e-9) * bar; }
      lookAlong(dt);
    } else if (mode === 'title') sim.t += dt * time; else if (mode === 'dive') diving(dt); else if (sim.status === 'won') { sim.status = 'play'; S.step(sim, dt); sim.status = 'won'; }
    if (mode === 'done' && gate && sim.t >= opens - 1e-6) { gate = false; open(at + 1, true); mode = 'play'; }
    Q.audio.frame(sim, mode === 'play');
    for (const p of sim.parts) { if (p.turned > 0) p.turned -= dt; p.worn = (p.worn || 0) + (p.risk - (p.worn || 0)) * (1 - Math.exp(-dt * 4)); } for (const g of ghosts) g.t += dt; ghosts = ghosts.filter((g) => g.t < 0.9); ring = Math.max(0, ring - dt * 2.4);
    if (mode === 'play' || mode === 'done') { const a = aim(), k = 1 - Math.exp(-dt * 4.5), q = 1 - Math.exp(-dt * 2.6); cam.y += (a.y - cam.y) * k; cam.x += (a.x - cam.x) * q; cam.z *= Math.pow(a.z / cam.z, q); }
    draw(); requestAnimationFrame(frame);
  }
  const bestKey = () => 'quanta.best.' + levels[at].id; let best = null;
  function keep() { try { best = parseFloat(localStorage.getItem(bestKey())) || null; if (sim.status === 'won' && (!best || sim.t < best)) localStorage.setItem(bestKey(), String(sim.t)); } catch (e) { /* storage unavailable */ } }

  // ------------------------------------------------------------------ drawing
  function draw() {
    drawStill(); const [x0, y0, x1, y1] = level.box, S = scale(), top = viewTop() - 2, end = top + viewH() + 4, ox = W / 2 - cam.x * S;
    ctx.setTransform(D, 0, 0, D, 0, 0); ctx.fillStyle = DESK; ctx.fillRect(0, 0, W, H);
    ctx.setTransform(S * D, 0, 0, S * D, ox * D, (H / 2 - cam.y * S) * D); ctx.imageSmoothingQuality = 'high';
    if (before && before.still) { const b = before.box; ctx.drawImage(before.still, b[0] + before.dx, b[1] + before.dy, b[2] - b[0], b[3] - b[1]); }
    ctx.fillStyle = K.paper; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); if (still) ctx.drawImage(still, x0, y0, x1 - x0, y1 - y0);
    ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
    for (const { f, clip, band } of bands) if (!f.dead) {
      const { blocks, dots } = f.pulse ? G.pulses(f, (f.speed || 14) * Q.sim.pace() * sim.t, band) : { blocks: [], dots: G.holes(f, G.C.HOLE.SPEED * sim.t, band) };
      ctx.save(); ctx.clip(clip); ctx.fillStyle = f.pulse ? COL(f.colour === 'M' ? -1 : 1) : K.paper;
      for (const P of blocks) { if (Math.max(...P.map((p) => p[1])) < top || Math.min(...P.map((p) => p[1])) > end) continue; line(P); ctx.fill(); }
      ctx.beginPath(); for (const [x, y, r] of dots) if (y > top && y < end) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 7); } ctx.fill(); ctx.restore();
    }
    drawCurrents(); if (overlay) overlay(ctx, { top: viewTop(), bottom: viewTop() + viewH(), px: 1 / S }); drawCaptions(); drawDoor(); drawCount(); drawTallies(); drawSwarm(); ctx.restore();
    const shown = soft(Math.min(1, Math.max(0, sim.t / 0.9))), roof = before ? mix(before.box[1] + before.dy, y0, shown) : y0, side = before ? mix(Math.min(x1, before.box[2] + before.dx), x1, shown) : x1, foot = before ? before.box[3] + before.dy : y1;      // the level unrolls upwards, and to the right if it is wider, from where the last one ended
    if (roof > y0) { ctx.fillStyle = DESK; ctx.fillRect(x0 - 1, y0 - 1, x1 - x0 + 2, roof - y0 + 1); }
    if (side < x1) { ctx.fillStyle = DESK; ctx.fillRect(side, y0 - 1, x1 - side + 1, foot - y0 + 2); }
    ctx.strokeStyle = K.ink; ctx.lineWidth = 2 / S; ctx.strokeRect(x0, roof, side - x0, foot - roof);
    ctx.setTransform(D, 0, 0, D, 0, 0); drawWords(ox);
  }
  // the current: thin lines across the tunnel that start on the beat, quickly, and stop a little softer. A chamber has none
  function drawCurrents() {
    const { STEP, GAP } = S.C, at = S.lines(sim.t), v = (at - S.lines(sim.t - 0.02)) / 0.02, rooms = floor().items.filter((i) => i.type === 'checkpoint'); ctx.strokeStyle = K.ink; ctx.lineWidth = 0.14 + 0.16 * Math.min(1, v * S.beat() / STEP / 3); ctx.beginPath();
    for (const c of floor().currents || []) { const L = G.currentLine(c), end = G.plLen(L); for (let s = ((at % GAP) + GAP) % GAP; s < end; s += GAP) { const p = G.plAt(L, s); if (rooms.some((r) => Math.hypot(p[0] - r.x, p[1] - r.y) < (r.d || 12) / 2 + 1)) continue; const [a, b] = G.currentBar(c, L, s); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); } }
    ctx.stroke();
  }
  // what the glyphs on the ground say, small and in ink under them
  function drawCaptions() { ctx.textAlign = 'left'; for (const it of floor().items) if (it.type === 'text' && it.caption) { const c = G.script.caption(it); FONT(700, c.size); ctx.fillStyle = G.render.captionColour(it); ctx.save(); if (it.turn) { ctx.translate(it.x, it.y); ctx.rotate(it.turn * Math.PI / 180); ctx.translate(-it.x, -it.y); } ctx.fillText(it.caption, c.x, c.y); ctx.restore(); } }
  // the count round the exit: a blank circle for each of you, filled as you arrive; the newest is a little larger for a moment
  function drawCount() {
    const c = world.from, B = sim.parts.filter((p) => p.back), left = sim.rounds > 1 ? rejoined : many(), q0 = world.play.startState === 'P' ? 1 : -1; if (B.length) rejoined = B.length;
    if (c && c.count) G.render.halo(c, before ? before.all : many()).forEach(([x, y, r], k) => { ctx.fillStyle = B.length ? (k < B.length ? COL(B[k].q) : K.paper) : k < left ? COL(q0) : K.paper; disc(x, y, r); ctx.fill(); });      // where you come from it is full; later it counts those who come back
    const it = exit(); if (!it) return; const home = sim.parts.filter((p) => p.home && !p.back);
    if (home.length > counted) landed = time ? performance.now() : 0; counted = home.length; const fresh = Math.max(0, 1 - (performance.now() - landed) / 220);
    G.render.halo(it, many()).forEach(([x, y, r], k) => { ctx.fillStyle = k < home.length ? COL(home[k].q) : K.paper; disc(x, y, k === home.length - 1 ? r * (1 + 0.5 * fresh) : r); ctx.fill(); });
  }
  // the chamber you start in: the way on slides open, and the way you came slides shut
  function drawDoor() {
    const c = world.from, u = soft(Math.min(1, Math.max(0, sim.t / 0.6))); if (!c || u >= 1) return; const h = (c.entry || 3) / 2, r = (c.d || 12) / 2, e = Math.sqrt(r * r - h * h), up = Math.sin((c.entries[0] || 0) * Math.PI / 180) < 0 ? -1 : 1, w = h * (1 - u);
    ctx.fillStyle = K.ink; const a = c.y + up * e, b = c.y + up * (r + 2.4); for (const x of [c.x - h, c.x + h - w]) ctx.fillRect(x, Math.min(a, b), w, Math.abs(b - a));
    if (before) { ctx.save(); ctx.translate(c.x, c.y); ctx.rotate((before.way - 90) * Math.PI / 180); ctx.fillStyle = K.paper; ctx.fillRect(-w, e, 2 * w, 19 - e); ctx.restore(); }
  }
  const onBlack = (x, y) => floor().items.some((i) => i.type === 'mass' && G.inside([x, y], i.pts));
  // what a flow has counted, in the record's small print beside it
  function drawTallies() { world.charges.forEach((X, i) => { const t = sim.tally[i]; if (!t.P && !t.M) return; ctx.save(); FONT(700, 0.8); const end = X.a[0] + X.u[0] * X.len, l = Math.min(X.a[0], end), right = l - 8 < level.box[0], x = right ? Math.max(X.a[0], end) + 2 : l - 2, y = X.a[1] - X.w / 2 - 1.2; ctx.fillStyle = onBlack(x, y) ? K.paper : K.ink; ctx.textAlign = right ? 'left' : 'right'; ctx.fillText(`${t.P} + · ${t.M} −`, x, y); ctx.restore(); }); }
  function disc(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); }
  function drawSwarm() {
    const R = S.C.R, P = sim.parts, out = P.filter((p) => !p.home);
    if (out.length && mode !== 'done') { ctx.strokeStyle = K.ink; ctx.lineWidth = 0.07; ctx.setLineDash([0.35, 0.35]); ctx.globalAlpha = 0.45; disc(sim.cx, sim.cy, S.C.FRAY); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
    if (ring > 0) { ctx.strokeStyle = COL(sim.q); ctx.lineWidth = 0.16 * ring + 0.04; disc(sim.cx, sim.cy, S.C.FRAY * (1.15 - 0.75 * ring)); ctx.stroke(); }
    for (const p of P) if (p.turned > 0) { const k = p.turned / 0.24; ctx.fillStyle = COL(-p.q); disc(p.x + 0.55 * k, p.y + 0.3 * k, R); ctx.fill(); }
    ctx.fillStyle = K.paper; ctx.beginPath(); for (const p of P) if (!(p.away > 0.1)) { const q = R * Math.sqrt(p.m) + 0.1; ctx.moveTo(p.x + q, p.y); ctx.arc(p.x, p.y, q, 0, 7); } ctx.fill();      // a paper edge: you never sink into type or a band of your own colour
    for (const p of P) {
      ctx.fillStyle = ctx.strokeStyle = COL(p.q);
      if (p.away > 0.1) { ctx.lineWidth = Math.max(0.05, 0.16 * (1 - p.away / S.C.FADE)); disc(p.x, p.y, R - 0.05); ctx.stroke(); }                // a stray wears away: ring, hairline, gone
      else if (p.worn > 0.02) worn(p, R * Math.sqrt(p.m)); else { disc(p.x, p.y, R * Math.sqrt(p.m)); ctx.fill(); }
    }
    for (const g of ghosts) if (g.k === 'late') nova(g); else { ctx.strokeStyle = COL(g.q); ctx.lineWidth = 0.05; disc(g.x, g.y, R + g.t * (g.k === 'taken' ? 0.5 : 1.4)); ctx.globalAlpha = g.t > 0.6 ? 0 : 1; ctx.stroke(); ctx.globalAlpha = 1; }
  }

  // behind time: a hole opens in it and it swells, more the later it is. Only the drawing swells: in the engine it keeps its size
  const SWELL = 0.8;
  function worn(p, R) { const r = R * (1 + SWELL * p.worn), w = Math.max(0.05, r * (1 - p.worn)); ctx.fillStyle = K.paper; disc(p.x, p.y, r + 0.1); ctx.fill(); ctx.lineWidth = w; disc(p.x, p.y, r - w / 2); ctx.stroke(); }
  // too late, a nova: the ring breaks into eight short strokes that fly a little way out. No rings, those are radiation
  function nova(g) {
    const k = g.t / 0.4; if (k >= 1) return; const a = S.C.R * (1 + SWELL) + 0.6 * (1 - (1 - k) * (1 - k)), b = a + 0.36 * (1 - k); ctx.strokeStyle = COL(g.q); ctx.lineWidth = 0.13 * (1 - k) + 0.03; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const t = (i + 0.5) * Math.PI / 4, c = Math.cos(t), s = Math.sin(t); ctx.moveTo(g.x + c * a, g.y + s * a); ctx.lineTo(g.x + c * b, g.y + s * b); } ctx.stroke();
  }

  // ------------------------------------------------------------------ words
  const touch = () => matchMedia('(pointer: coarse)').matches;
  // a panel is a small chamber: a wall round paper, its corners slanted outside and round inside, in the colour of who speaks
  function plate(x, y, w, h, col, t) {
    const c = t * 2.2, r = t * 1.9, X = x + w, Y = y + h; ctx.fillStyle = col; line([[x + c, y], [X - c, y], [X, y + c], [X, Y - c], [X - c, Y], [x + c, Y], [x, Y - c], [x, y + c]]); ctx.fill();
    ctx.fillStyle = K.paper; ctx.beginPath(); ctx.roundRect(x + t, y + t, w - 2 * t, h - 2 * t, r); ctx.fill();
  }
  function wrap(t, w) { const out = ['']; for (const x of t.split(' ')) { const c = out[out.length - 1], n = c ? c + ' ' + x : x; if (ctx.measureText(n).width > w && c) out.push(x); else out[out.length - 1] = n; } return out; }
  const glyphs = new Map(), glyph = (l) => { const k = l.script + l.voice; if (!glyphs.has(k)) glyphs.set(k, new Path2D(/d="([^"]*)"/.exec(G.script.svg(l.script, 0, 0, 100, '#000', l.voice))[1])); return glyphs.get(k); };
  function drawWords(ox) {
    const pw = Math.min(W - 32, 430), px = (W - pw) / 2; ctx.textAlign = 'left';
    if (mode === 'title') {                                      // the name stands on its side, as tall as the poster lets it, the words hang under it
      const t = title(), small = Math.max(12, Math.min(16, t.col / 10.5)), body = small * 1.35; FONT(500, small, 100); const T = wrap('You are a swarm of charges. You cannot steer. You can only change sides: ' + (touch() ? 'tap.' : 'press Space.'), t.col), foot = body * (T.length + 3.6); FONT(800, 100); const wide = ctx.measureText('QUANTA').width, size = Math.min((t.h - foot) / wide, t.col / 0.74) * 100, len = wide * size / 100, y = t.top + len;
      ctx.save(); ctx.translate(t.right + size * 0.7, y); ctx.rotate(-Math.PI / 2); ctx.fillStyle = K.ink; FONT(800, size); ctx.fillText('QUANTA', -size * 0.05, 0); ctx.restore();
      let at = t.top + t.h - foot + body * 1.5; FONT(500, small, 100); ctx.fillStyle = K.ink; for (const l of T) { ctx.fillText(l, t.right, at); at += body; }
      FONT(700, small * 0.86); ctx.fillText(touch() ? 'TAP TO BEGIN' : 'SPACE TO BEGIN', t.right, at + body * 0.5);
      FONT(600, 10); ctx.fillStyle = '#6F665A'; ctx.fillText(newer ? `VERSION ${newer}: TAP TO LOAD` : 'VERSION ' + Q.version, t.right, t.top + t.h);
    }
    if (mode === 'play') {
      (world.play.lines || []).forEach((l, i) => { if (said[i] == null && (l.y != null ? sim.cy < l.y : sim.t >= (l.t || 0))) said[i] = since; });
      let i = -1; said.forEach((t, k) => { if (t != null && (i < 0 || t >= said[i])) i = k; }); const l = i >= 0 && world.play.lines[i], age = l ? since - said[i] : 99;
      if (l && age < SPEAK) {                                      // a voice: its own script, and small under it what it says
        FONT(600, 15, 100); const T = wrap(l.text, pw - 48), h = 66 + T.length * 19, up = Math.min(1, age / 0.18, (SPEAK - age) / 0.18), y = H - (h + 14) * up, col = l.voice === 'P' ? K.P : l.voice === 'M' ? K.M : K.ink; plate(px, y, pw, h, col, 7);
        ctx.save(); ctx.translate(px + 22, y + 40); ctx.scale(0.24, 0.24); ctx.fillStyle = col; ctx.fill(glyph(l)); ctx.restore();
        ctx.fillStyle = K.ink; T.forEach((t, k) => ctx.fillText(t, px + 24, y + 62 + k * 19));
      }
    }
    if (mode === 'done' && !gate) {
      const won = sim.status === 'won', late = sim.late > sim.taken + sim.lost + sim.broken, n = sim.home, all = many(), rec = sim.tally.reduce((a, t) => [a[0] + t.P, a[1] + t.M], [0, 0]); const round = won && exit(), low = round ? 22 : 0;
      const foot = round ? (Math.max(...G.render.halo(round, all).map(([, y, r]) => y + r)) - viewTop()) * scale() + 14 : 0, y = Math.max(20, Math.min(Math.max(H * 0.62, foot), H - 200 + low));      // clear of the circles
      plate(px, y, pw, 184 - low, COL(sim.q), 11);      // the count round the exit already shows who made it
      ctx.fillStyle = K.ink; FONT(800, 26); ctx.fillText(won ? (n === all ? 'ALL OF YOU' : 'THROUGH') : late ? 'TOO LATE' : 'TOO FEW', px + 30, y + 50);
      FONT(500, 15, 100); const gone = [[sim.back, 'left behind'], [sim.late, 'too late'], [sim.taken, 'taken'], [sim.lost, 'strayed'], [sim.broken, 'broken']].filter((x) => x[0]).map((x) => x.join(' ')).join(', '), T = won ? [`${n} of ${all} arrived in ${took.toFixed(1)} s` + (best && took >= best ? ` (best ${best.toFixed(1)} s)` : best ? ', your best yet' : ''), gone ? gone[0].toUpperCase() + gone.slice(1) : `On the record: ${rec[0]} as Plus, ${rec[1]} as Minus`] : late ? wrap('Who falls behind the beat gets emptier. Too far behind, and it is gone.', pw - 60) : wrap(world.play.lost || `${world.play.needMass} of ${all} must get through.`, pw - 60);
      T.forEach((t, i) => ctx.fillText(t, px + 30, y + 80 + i * 21)); if (!round) for (let i = 0; i < all; i++) { ctx.fillStyle = i < n ? COL(sim.q) : K.paper; ctx.strokeStyle = K.ink; ctx.lineWidth = 1; disc(px + 35 + i * Math.min(16, (pw - 66) / all), y + 124, 5); ctx.fill(); if (i >= n) ctx.stroke(); }
      ctx.fillStyle = K.ink; FONT(700, 13); ctx.fillText(won && levels[at + 1] ? 'ON TO THE NEXT' : won && at ? 'FROM THE START' : 'AGAIN', px + 30, y + 160 - low);
    }
    // sound, top right: a disc, crossed out when off
    ctx.fillStyle = K.paper; if (mode !== 'title') { disc(W - 28, 28, 13); ctx.fill(); } ctx.strokeStyle = ctx.fillStyle = K.ink; ctx.lineWidth = 2; disc(W - 28, 28, 7); if (Q.audio.muted) { ctx.stroke(); ctx.beginPath(); ctx.moveTo(W - 38, 38); ctx.lineTo(W - 18, 18); ctx.stroke(); } else ctx.fill();
  }

  // ------------------------------------------------------------------ start
  try {
    if (ask.has('play')) levels = [{ id: 'mine', level: Q.levels.parse(localStorage.getItem('quanta.grammar.level')) }];
    else levels = await Q.levels.load();
    if (!levels.length) throw new Error('there is no level to play');
  } catch (e) { const el = document.getElementById('oops'); el.hidden = false; el.textContent = location.protocol === 'file:' ? 'The game reads its levels from files, so it needs a web server: run "npm start" and open the address it gives.' : 'The game could not start: ' + e.message; return; }
  window.QuantaGame = { get sim() { return sim; }, get mode() { return mode; }, get world() { return world; }, get level() { return level; }, get flows() { return bands.map((b) => b.f); }, get time() { return time; }, set time(v) { time = v; }, set overlay(f) { overlay = f; }, press };       // for developer mode and the headless checks
  open(Math.max(0, levels.findIndex((l) => l.id === ask.get('level')))); resize(); if (ask.has('play')) { mode = 'play'; Object.assign(cam, aim()); }
  if (document.fonts && document.fonts.load) document.fonts.load('800 20px Archivo').catch(() => {});
  if (location.protocol !== 'file:') fetch('src/version.js?t=' + Date.now(), { cache: 'no-store' }).then((r) => r.text()).then((t) => { const m = /version: '([^']+)'/.exec(t); newer = m && m[1] !== Q.version ? m[1] : null; }).catch(() => {});
  if (ask.has('dev')) Q.dev.toggle();
  requestAnimationFrame(frame);
})();
