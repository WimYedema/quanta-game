/* Quanta — the game on screen: input, camera, drawing, words. The rules are in engine/sim.js, the still part of the picture is the
 * visual grammar's own drawing (grammar/render.js), kept as one image; what moves is drawn over it each frame.
 * index.html?level=<id> opens a level, ?play=1 the one that is open in the editor. */
(async function () {
  'use strict';
  const Q = window.Quanta, G = window.QuantaGrammar, S = Q.sim, K = G.C.COL, DESK = '#DDD2BC', cv = document.getElementById('c'), ctx = cv.getContext('2d'), ask = new URLSearchParams(location.search);
  const FONT = (w, s, x = 125) => { ctx.font = `${w} ${s}px Archivo, system-ui, sans-serif`; if ('fontStretch' in ctx) ctx.fontStretch = x > 112 ? 'expanded' : 'normal'; };
  const COL = (q) => (q > 0 ? K.P : K.M), line = (P) => { ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); };
  let W = 0, H = 0, D = 1, s = 12, cam = 0, still = null, stillFor = '', sim, world, level, bands = [], levels = [], at = 0;
  let mode = 'title', time = 1, overlay = null, ghosts = [], said = [], ring = 0, since = 0, newer = null;

  // ------------------------------------------------------------------ the level
  function open(i) {
    at = i; level = levels[i].level; world = Q.world(level); bands = floor().flows.filter((f) => f.pts.length > 1 && f.colour !== 'A').map((f) => ({ f, clip: new Path2D(G.render.path(G.flowShape(f))), band: G.pulseBand(f) }));
    still = null; stillFor = ''; begin(); cam = goalY(); draw();
  }
  const floor = () => level.floors.find((f) => f.items.some((i) => i.type === 'start')) || level.floors[0];
  function begin() { sim = S.create(world, (Math.random() * 1e9) | 0); ghosts = []; said = []; since = 0; }
  function resize() { D = Math.min(window.devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = W * D; cv.height = H * D; const b = level ? level.box : [0, 0, 32, 70]; s = Math.min(W / (b[2] - b[0] + 0.5), H / 44, 30); stillFor = ''; }
  // the still picture, drawn again when the size changes
  function drawStill() {
    const key = level.name + s * D; if (stillFor === key) return; stillFor = key;
    const [x0, y0, x1, y1] = level.box, i = level.floors.indexOf(floor()), svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${(x1 - x0) * s * D}" height="${(y1 - y0) * s * D}" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}">${G.render.floorSvg(floor(), { box: level.box, below: level.floors[i + 1], play: true, pulses: null })}</svg>`;
    const im = new Image(); im.onload = () => { if (stillFor === key) still = im; }; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  // ------------------------------------------------------------------ what you do: one thing
  function press() {
    Q.audio.start();
    if (mode === 'title') { mode = 'play'; begin(); return; }
    if (mode === 'done') { if (since < 0.6) return; if (sim.status === 'won' && levels.length > 1) open((at + 1) % levels.length); else begin(); mode = 'play'; return; }
    if (S.turn(sim)) { ring = 1; for (const p of sim.parts) p.was = p.q; }
  }
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); if (newer && mode === 'title' && e.clientY > H - 60) { ask.set('fresh', Date.now()); location.search = ask; return; } if (e.clientX > W - 56 && e.clientY < 56) { Q.audio.mute(!Q.audio.muted); return; } press(); });
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; const k = e.key.toLowerCase();
    if (k === ' ' || k === 'enter') { e.preventDefault(); press(); } else if ((k === 'arrowup' || k === 'w' || k === 'arrowdown' || k === 's') && mode === 'play') { e.preventDefault(); if (S.turn(sim, k === 'arrowup' || k === 'w' ? 1 : -1)) ring = 1; }
    else if (k === 'r') { begin(); mode = 'play'; } else if (k === 'd') Q.dev.toggle(); else if (k === 'm') Q.audio.mute(!Q.audio.muted);
    else if (k === 'escape') { if (ask.has('play')) location.href = 'editor.html'; else { mode = 'title'; begin(); } }
  });
  addEventListener('resize', resize);

  // ------------------------------------------------------------------ a frame
  const viewH = () => H / s;
  function goalY() {                                             // you low on the screen, what is coming above you
    const [, y0, , y1] = world.box, g = world.goal, h = viewH(); let y = sim.cy - h * 0.66 - Math.max(-8, Math.min(6, -sim.vy * 0.3));
    if (g && sim.home) y = g.y - h * 0.42; return y1 - y0 < h ? (y0 + y1 - h) / 2 : Math.max(y0 - 1, Math.min(y1 + 1 - h, y));
  }
  let last = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now; since += dt;
    if (mode === 'play') {
      const q0 = new Map(sim.parts.map((p) => [p.id, p.q]));
      S.step(sim, dt * time);
      for (const p of sim.parts) if (q0.get(p.id) !== p.q) p.turned = 0.24;                       // the old colour slides out from behind
      for (const e of sim.events) if (['lost', 'taken', 'broken'].includes(e.k)) ghosts.push({ x: e.x, y: e.y, q: e.q, t: 0, taken: e.k === 'taken' });
      if (sim.status !== 'play') { mode = 'done'; since = 0; keep(); }
    } else if (mode === 'title') sim.t += dt * time; else if (sim.status === 'won') { sim.status = 'play'; sim.enough = Infinity; S.step(sim, dt); sim.status = 'won'; }
    Q.audio.frame(sim, mode === 'play');
    for (const p of sim.parts) if (p.turned > 0) p.turned -= dt; for (const g of ghosts) g.t += dt; ghosts = ghosts.filter((g) => g.t < 0.9); ring = Math.max(0, ring - dt * 2.4);
    cam += (goalY() - cam) * Math.min(1, dt * 4.5); draw(); requestAnimationFrame(frame);
  }
  const bestKey = () => 'quanta.best.' + levels[at].id; let best = null;
  function keep() { try { best = parseFloat(localStorage.getItem(bestKey())) || null; if (sim.status === 'won' && (!best || sim.t < best)) localStorage.setItem(bestKey(), String(sim.t)); } catch (e) { /* storage unavailable */ } }

  // ------------------------------------------------------------------ drawing
  function draw() {
    drawStill(); const [x0, y0, x1, y1] = level.box, ox = (W - (x1 - x0) * s) / 2 - x0 * s;
    ctx.setTransform(D, 0, 0, D, 0, 0); ctx.fillStyle = DESK; ctx.fillRect(0, 0, W, H);
    ctx.setTransform(s * D, 0, 0, s * D, ox * D, -cam * s * D);
    ctx.fillStyle = K.paper; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); if (still) ctx.drawImage(still, x0, y0, x1 - x0, y1 - y0);
    ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
    for (const { f, clip, band } of bands) if (!f.dead) {
      const { blocks, dots } = f.pulse ? G.pulses(f, (f.speed || 14) * sim.t, band) : { blocks: [], dots: G.holes(f, G.C.HOLE.SPEED * sim.t, band) }, top = cam - 2, end = cam + viewH() + 2;
      ctx.save(); ctx.clip(clip); ctx.fillStyle = f.pulse ? COL(f.colour === 'M' ? -1 : 1) : K.paper;
      for (const P of blocks) { if (Math.max(...P.map((p) => p[1])) < top || Math.min(...P.map((p) => p[1])) > end) continue; line(P); ctx.fill(); }
      ctx.beginPath(); for (const [x, y, r] of dots) if (y > top && y < end) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 7); } ctx.fill(); ctx.restore();
    }
    if (overlay) overlay(ctx, { top: cam, bottom: cam + viewH(), px: 1 / s }); drawTallies(); drawSwarm(); ctx.restore();
    ctx.strokeStyle = K.ink; ctx.lineWidth = 2 / s; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    ctx.setTransform(D, 0, 0, D, 0, 0); drawWords(ox);
  }
  // what a flow has counted, in the record's small print beside it
  function drawTallies() { world.charges.forEach((X, i) => { const t = sim.tally[i]; if (!t.P && !t.M) return; ctx.save(); FONT(700, 0.8); ctx.fillStyle = K.ink; ctx.textAlign = 'right'; ctx.fillText(`${t.P} + · ${t.M} −`, X.a[0] - 2, X.a[1] - X.w / 2 - 1.2); ctx.restore(); }); }
  function disc(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); }
  function drawSwarm() {
    const R = S.C.R, P = sim.parts, out = P.filter((p) => !p.home);
    if (out.length && mode !== 'done') { ctx.strokeStyle = K.ink; ctx.lineWidth = 0.07; ctx.setLineDash([0.35, 0.35]); ctx.globalAlpha = 0.45; disc(sim.cx, sim.cy, S.C.FRAY); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
    if (ring > 0) { ctx.strokeStyle = COL(sim.q); ctx.lineWidth = 0.16 * ring + 0.04; disc(sim.cx, sim.cy, S.C.FRAY * (1.15 - 0.75 * ring)); ctx.stroke(); }
    for (const p of P) { const v = Math.hypot(p.vx, p.vy); if (v > 9) { ctx.strokeStyle = COL(p.q); ctx.lineWidth = 0.07; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.09, p.y - p.vy * 0.09); ctx.stroke(); } }
    for (const p of P) if (p.turned > 0) { const k = p.turned / 0.24; ctx.fillStyle = COL(-p.q); disc(p.x + 0.55 * k, p.y + 0.3 * k, R); ctx.fill(); }
    for (const p of P) {
      ctx.fillStyle = ctx.strokeStyle = COL(p.q);
      if (p.away > 0.1) { ctx.lineWidth = Math.max(0.05, 0.16 * (1 - p.away / S.C.FADE)); disc(p.x, p.y, R - 0.05); ctx.stroke(); }                // a stray wears away: ring, hairline, gone
      else { disc(p.x, p.y, R * Math.sqrt(p.m)); ctx.fill(); }
    }
    for (const g of ghosts) { ctx.strokeStyle = COL(g.q); ctx.lineWidth = 0.05; disc(g.x, g.y, R + g.t * (g.taken ? 0.5 : 1.4)); ctx.globalAlpha = g.t > 0.6 ? 0 : 1; ctx.stroke(); ctx.globalAlpha = 1; }
  }

  // ------------------------------------------------------------------ words
  function plate(x, y, w, h) { ctx.fillStyle = K.paper; ctx.fillRect(x, y, w, h); ctx.strokeStyle = K.ink; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h); }
  function wrap(t, w) { const out = ['']; for (const x of t.split(' ')) { const c = out[out.length - 1], n = c ? c + ' ' + x : x; if (ctx.measureText(n).width > w && c) out.push(x); else out[out.length - 1] = n; } return out; }
  const glyphs = new Map(), glyph = (l) => { const k = l.script + l.voice; if (!glyphs.has(k)) glyphs.set(k, new Path2D(/d="([^"]*)"/.exec(G.script.svg(l.script, 0, 0, 100, '#000', l.voice))[1])); return glyphs.get(k); };
  function drawWords() {
    const pw = Math.min(W - 32, 430), px = (W - pw) / 2; ctx.textAlign = 'left';
    if (mode === 'title') {
      const h = 236, y = Math.max(20, H * 0.32 - h / 2); plate(px, y, pw, h); ctx.fillStyle = K.ink; FONT(800, Math.min(58, pw / 6.4)); ctx.fillText('QUANTA', px + 22, y + 74);
      ctx.fillStyle = K.M; ctx.fillRect(px + 22, y + 92, 60, 8); ctx.fillStyle = K.P; ctx.fillRect(px + 90, y + 92, 60, 8);
      ctx.fillStyle = K.ink; FONT(500, 15, 100); wrap('You are a swarm of charges. You cannot steer. You can only choose which side you are on.', pw - 44).forEach((l, i) => ctx.fillText(l, px + 22, y + 128 + i * 20));
      FONT(700, 13); ctx.fillText(matchMedia('(pointer: coarse)').matches ? 'TAP TO BEGIN' : 'CLICK OR PRESS SPACE', px + 22, y + h - 22);
      FONT(600, 11); ctx.fillStyle = '#6F665A'; ctx.textAlign = 'center'; ctx.fillText(newer ? `VERSION ${newer} IS OUT · TAP HERE TO LOAD IT` : 'VERSION ' + Q.version, W / 2, H - 20);
    }
    if (mode === 'play') {
      (world.play.lines || []).forEach((l, i) => { if (said[i] == null && (l.y != null ? sim.cy < l.y : sim.t >= (l.t || 0))) said[i] = since; });
      let i = -1; said.forEach((t, k) => { if (t != null && (i < 0 || t >= said[i])) i = k; }); const l = i >= 0 && world.play.lines[i], age = l ? since - said[i] : 99;
      if (l && age < 5.5) {                                      // a voice: first its own script, then what it says
        FONT(600, 16, 100); const T = wrap(l.text, pw - 40), h = 66 + T.length * 21, y = H - h - 22, col = l.voice === 'P' ? K.P : l.voice === 'M' ? K.M : K.ink; plate(px, y, pw, h); ctx.fillStyle = col; ctx.fillRect(px, y, 8, h);
        ctx.save(); ctx.translate(px + 22, y + 38); ctx.scale(0.26, 0.26); ctx.fill(glyph(l)); ctx.restore();
        if (age > 0.45) { ctx.fillStyle = K.ink; FONT(600, 16, 100); T.forEach((t, k) => ctx.fillText(t, px + 22, y + 64 + k * 21)); }
      }
    }
    if (mode === 'done') {
      const won = sim.status === 'won', n = sim.home, all = world.play.startMass, y = Math.max(20, H * 0.62), rec = sim.tally.reduce((a, t) => [a[0] + t.P, a[1] + t.M], [0, 0]); plate(px, y, pw, 176);
      ctx.fillStyle = K.ink; FONT(800, 26); ctx.fillText(won ? (n === all ? 'ALL OF YOU' : 'THROUGH') : 'TOO FEW', px + 22, y + 44);
      FONT(500, 15, 100); const gone = [[sim.taken, 'taken'], [sim.lost, 'strayed'], [sim.broken, 'broken']].filter((x) => x[0]).map((x) => x.join(' ')).join(', '), T = won ? [`${n} of ${all} arrived in ${sim.t.toFixed(1)} s` + (best && sim.t >= best ? ` (best ${best.toFixed(1)} s)` : best ? ', your best yet' : ''), gone ? gone[0].toUpperCase() + gone.slice(1) : `On the record: ${rec[0]} as Plus, ${rec[1]} as Minus`] : wrap(world.play.lost || `${world.play.needMass} of ${all} must get through.`, pw - 44);
      T.forEach((t, i) => ctx.fillText(t, px + 22, y + 74 + i * 21)); for (let i = 0; i < all; i++) { ctx.fillStyle = i < n ? COL(sim.q) : K.paper; ctx.strokeStyle = K.ink; ctx.lineWidth = 1; disc(px + 27 + i * Math.min(16, (pw - 50) / all), y + 118, 5); ctx.fill(); if (i >= n) ctx.stroke(); }
      ctx.fillStyle = K.ink; FONT(700, 13); ctx.fillText(won && levels.length > 1 ? 'ON TO THE NEXT' : 'AGAIN', px + 22, y + 154);
    }
    // sound, top right: a disc, crossed out when off
    ctx.strokeStyle = ctx.fillStyle = K.ink; ctx.lineWidth = 2; disc(W - 28, 28, 7); if (Q.audio.muted) { ctx.stroke(); ctx.beginPath(); ctx.moveTo(W - 38, 38); ctx.lineTo(W - 18, 18); ctx.stroke(); } else ctx.fill();
  }

  // ------------------------------------------------------------------ start
  try {
    if (ask.has('play')) levels = [{ id: 'mine', level: Q.levels.parse(localStorage.getItem('quanta.grammar.level')) }];
    else levels = await Q.levels.load();
    if (!levels.length) throw new Error('there is no level to play');
  } catch (e) { const el = document.getElementById('oops'); el.hidden = false; el.textContent = location.protocol === 'file:' ? 'The game reads its levels from files, so it needs a web server: run "npm start" and open the address it gives.' : 'The game could not start: ' + e.message; return; }
  window.QuantaGame = { get sim() { return sim; }, get mode() { return mode; }, get world() { return world; }, get flows() { return bands.map((b) => b.f); }, get time() { return time; }, set time(v) { time = v; }, set overlay(f) { overlay = f; }, press };       // for developer mode and the headless checks
  open(Math.max(0, levels.findIndex((l) => l.id === ask.get('level')))); resize(); if (ask.has('play')) mode = 'play'; cam = goalY();
  if (document.fonts && document.fonts.load) document.fonts.load('800 20px Archivo').catch(() => {});
  if (location.protocol !== 'file:') fetch('src/version.js?t=' + Date.now(), { cache: 'no-store' }).then((r) => r.text()).then((t) => { const m = /version: '([^']+)'/.exec(t); newer = m && m[1] !== Q.version ? m[1] : null; }).catch(() => {});
  if (ask.has('dev')) Q.dev.toggle();
  requestAnimationFrame(frame);
})();
