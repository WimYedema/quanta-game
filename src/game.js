/* Quanta — browser front end: swipe / key input, camera, rendering, HUD. All rules live in sim.js.
 * You do not steer. You change state; fields push charged particles and momentum does the rest. */
(function () {
  'use strict';
  const Q = window.Quanta, S = Q.sim, levels = Q.levels, STATES = S.STATES;
  const builtinCount = levels.length;
  // levels made in the editor (stored in this browser) follow the built-in ones
  try { for (const sp of JSON.parse(localStorage.getItem('quanta.custom') || '[]')) { try { levels.push(Q.builder.compile(sp)); } catch (e) { /* skip a broken level */ } } } catch (e) { /* storage unavailable */ }
  // ?play: the level that is open in the editor, as it is now (the editor leaves it in this browser)
  const PLAY = new URLSearchParams(location.search).has('play');
  if (PLAY) { try { const L = window.QuantaGrammar.play.read(JSON.parse(localStorage.getItem('quanta.grammar.level'))); L.name = L.name || 'Your level'; levels.push(L); } catch (e) { alert('The level from the editor cannot be played: ' + e.message); } }
  const canvas = document.getElementById('c'), ctx = canvas.getContext('2d');
  const ui = document.getElementById('ui');

  let W = 0, H = 0, DPR = 1, scale = 1, ghost = null, ghostsOn = true, showHint = false;
  const AU = window.Quanta && window.Quanta.audio;
  var sim = null;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2); W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    updateScale();
  }
  // the view shows about VIEW px of the world across (a wide chamber scrolls sideways; wide enough to glimpse the channels beside yours)
  const VIEW = 860;
  function updateScale() { const lw = sim ? Math.min(sim.level.size.w, VIEW) : 640; scale = Math.max(0.42, Math.min(1.4, Math.min(W / (lw + 60), H / 820))); }
  window.addEventListener('resize', resize); resize();

  // ------------------------------------------------------------------ game state
  let levelIndex = 0, cam = { x: 0, y: 0 }, uiKey = '';
  const keys = new Set();
  let slow = 0;                                   // 0..1: how far into slow motion we are
  let preview = null, previewAt = -1, intro = 0, zoom = 1;   // intro: seconds since the level began (it starts slow, to get your bearings)
  const INTRO = 2.2;             // predicted paths, refreshed a few times a second while deciding
  const swipe = { id: null, x0: 0, y0: 0, x: 0, y: 0, on: false };

  function bestKey(i) { return 'quanta.best.' + i; }
  function readBest(i) { try { const v = parseFloat(localStorage.getItem(bestKey(i))); return v > 0 ? v : null; } catch (e) { return null; } }
  function writeBest(i, t) { try { localStorage.setItem(bestKey(i), String(t)); } catch (e) { /* storage unavailable */ } }
  function keyHint() { const el = document.getElementById('keys'); if (!el) return; const t = ' · Esc back to the editor'; el.textContent = el.textContent.replace(t, '') + (levelIndex >= builtinCount ? t : ''); }

  function startLevel(i) {
    levelIndex = (i + levels.length) % levels.length; keyHint();
    sim = S.createSim(levels[levelIndex], (Math.random() * 1e9) | 0); intro = 0;
    const hasStreams = sim.zones.some((z) => z.kind === 'stream');
    ghost = Q.flow && Q.flowRoutes && Q.flowRoutes[sim.level.name] ? (hasStreams ? Q.flow.tracers : Q.flow.create)(sim.level, Q.flowRoutes[sim.level.name], { seed: (Math.random() * 1e9) | 0 }) : null;
    updateScale(); cam.x = sim.level.size.w / 2; cam.y = sim.cy - 120; uiKey = ''; preview = null; slow = 0; sim.best = readBest(levelIndex);
    try { history.replaceState(null, '', PLAY && levelIndex === levels.length - 1 ? '?play=1' : '?level=' + (levelIndex + 1)); } catch (e) { /* file:// */ }
  }
  // ------------------------------------------------------------------ the run: chambers joined end to end (?run, or no ?level)
  // You carry your particles and state from chamber to chamber. Once the read-out has enough of you, stragglers may still come in: tap (or Enter/Space)
  // to go on, or it goes on by itself once nobody else is coming. A chamber's target scales with what you bring in. Lose, and you try that chamber again with what you came in with.
  const RUN = Q.run;
  let run = null;
  const MIN_RUN = 4;
  function chamberAt(zi, name) { const z = RUN.zones[zi]; const i = name == null ? 0 : z.chambers.findIndex((c) => c.name === name); return i >= 0 ? { zi, ci: i, lvl: z.chambers[i] } : null; }
  function startChamber(zi, ci, mass, state) {
    const lvl = RUN.zones[zi].chambers[ci];
    const need = Math.max(MIN_RUN, Math.round(mass * (lvl.needMass || 10) / (lvl.start.mass || 22)));
    run.zi = zi; run.ci = ci; run.entry = { mass, state }; noteZone(zi);
    if (ci === 0 || lvl.checkpoint) run.checkpoint = { zi, ci, mass, state };
    sim = S.createSim(lvl, (Math.random() * 1e9) | 0, { mass, state, hold: true, need });
    const hasStreams = sim.zones.some((z) => z.kind === 'stream');
    ghost = Q.flow && Q.flowRoutes && Q.flowRoutes[lvl.name] ? (hasStreams ? Q.flow.tracers : Q.flow.create)(lvl, Q.flowRoutes[lvl.name], { seed: (Math.random() * 1e9) | 0 }) : null;
    updateScale(); cam.x = sim.cx; cam.y = sim.cy - 120; uiKey = ''; preview = null; slow = 0; run.said = {}; run.transit = null; intro = 0;
    prepareNext();
    try { history.replaceState(null, '', '?run=' + (zi + 1) + '.' + (ci + 1)); } catch (e) { /* file:// */ }
  }
  function startRun(zi, ci) { run = { zi: 0, ci: 0, done: null, chambers: 0, t0: performance.now() }; startChamber(zi || 0, ci || 0, 22, null); }   // the first chamber starts in its own state

  // ---- the menu: where to start. It opens when the game opens, on Esc, or by tapping the title (top left)
  let menu = null;
  const VERSION = (Q.version || '?') + (Q.versionDate ? ' · ' + Q.versionDate : '');
  function reached() { try { return parseInt(localStorage.getItem('quanta.zone') || '0', 10) || 0; } catch (e) { return 0; } }
  function noteZone(zi) { try { if (zi > reached()) localStorage.setItem('quanta.zone', String(zi)); } catch (e) { /* storage unavailable */ } }
  // a newer version on the server? (GitHub Pages keeps the page cached for a few minutes.) The menu asks, and offers a reload that skips the cache.
  let newer = null, checkedAt = -1e9;
  function checkUpdate() {
    if (location.protocol === 'file:' || performance.now() - checkedAt < (menu ? 3000 : 90000)) return; checkedAt = performance.now();
    try { fetch('src/version.js?t=' + Date.now(), { cache: 'no-store' }).then((r) => (r.ok ? r.text() : '')).then((t) => { const m = /version:\s*'([^']+)'/.exec(t); newer = m && m[1] !== Q.version ? m[1] : null; }).catch(() => {}); } catch (e) { /* offline */ }
  }
  function reloadFresh() { const q = new URLSearchParams(location.search); q.set('fresh', String(Date.now())); location.replace(location.pathname + '?' + q.toString()); }
  function openMenu() {
    checkedAt = -1e9; checkUpdate();   // opening the menu always asks
    const items = (RUN ? RUN.zones : []).map((z, zi) => ({ title: (zi + 1) + ' · ' + z.name, sub: (z.blurb || '') + ' · ' + z.chambers.filter((c) => !c.hidden).length + ' chambers', tag: zi > reached() ? 'new' : '', go: () => startRun(zi, 0) }));
    const nc = levels.length - builtinCount;
    items.push({ title: 'Single levels', sub: builtinCount + ' levels' + (nc ? ' + ' + nc + ' of your own from the editor' : '') + ', one at a time', tag: '', go: () => { run = null; startLevel(0); } });
    menu = { items, rects: [] }; swipe.on = false; swipe.id = null;
  }
  function pickMenu(i) { const it = menu && menu.items[i]; if (!it) return; menu = null; it.go(); }
  function drawMenu() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = 'rgba(5,8,14,0.82)'; ctx.fillRect(0, 0, W, H);
    const bw = Math.min(W - 40, 440), x = (W - bw) / 2, bh = 64, gap = 12, top = Math.max(110, (H - menu.items.length * (bh + gap)) / 2 + 20);
    ctx.textAlign = 'center'; ctx.fillStyle = '#dbe4f5'; ctx.font = '700 30px system-ui'; ctx.fillText('Quanta', W / 2, top - 52);
    ctx.font = '14px system-ui'; ctx.fillStyle = '#9aa7ba'; ctx.fillText('You are a packet in the Lattice. Where do you start?', W / 2, top - 24); ctx.textAlign = 'left';
    menu.rects = menu.items.map((it, i) => {
      const y = top + i * (bh + gap);
      ctx.fillStyle = i === menu.items.length - 1 ? 'rgba(30,38,54,0.9)' : 'rgba(22,40,52,0.95)'; ctx.strokeStyle = it.tag ? 'rgba(109,255,176,0.8)' : 'rgba(120,140,170,0.5)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, bw, bh, 12) : ctx.rect(x, y, bw, bh); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e6edf8'; ctx.font = '600 17px system-ui'; ctx.fillText(it.title, x + 16, y + 27);
      if (it.tag) { const tw = ctx.measureText(it.title).width; ctx.fillStyle = '#6dffb0'; ctx.font = '700 11px system-ui'; ctx.fillText(it.tag.toUpperCase(), x + 24 + tw, y + 26); }
      ctx.fillStyle = '#9aa7ba'; ctx.font = '13px system-ui'; ctx.fillText(it.sub.length > 64 ? it.sub.slice(0, 62) + '…' : it.sub, x + 16, y + 48);
      return { x, y, w: bw, h: bh };
    });
    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(154,167,186,0.8)'; ctx.font = '12px system-ui';
    ctx.fillText('tap, or press 1–' + menu.items.length + ' · Esc or a tap on the title brings this back', W / 2, top + menu.items.length * (bh + gap) + 14); ctx.fillText('version ' + VERSION, W / 2, top + menu.items.length * (bh + gap) + 34);
    menu.update = null;
    if (newer) { const uy = top + menu.items.length * (bh + gap) + 60; ctx.fillStyle = '#6dffb0'; ctx.font = '600 14px system-ui'; ctx.fillText('version ' + newer + ' is out · tap here (or U) to load it', W / 2, uy); menu.update = { y0: uy - 20, y1: uy + 10 }; }
    ctx.textAlign = 'left';
  }
  // ---- the next chamber, beyond the read-out. Chambers are not made to tile, so it goes beside this one, on whichever side a short channel
  // can join the read-out to its way in without crossing either chamber. While the read-out is open you can see it; going on, the swarm flows along that channel.
  const DIRS4 = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  function nearestSide(x, y, w, h) { const d = { up: y, down: h - y, left: x, right: w - x }; return Object.keys(d).reduce((a, b) => (d[b] < d[a] ? b : a)); }
  function nextInLine(zi, ci) { const cs = RUN.zones[zi].chambers; let i = ci + 1; while (i < cs.length && cs[i].hidden) i++; return i < cs.length ? { zi, ci: i } : zi + 1 < RUN.zones.length ? { zi: zi + 1, ci: 0 } : null; }
  function layoutNext(cur, nxt) {
    const W0 = cur.size.w, H0 = cur.size.h, g = cur.zones.find((z) => z.kind === 'goal' && !z.to) || cur.zones.find((z) => z.kind === 'goal'); if (!g) return null;
    const E = [g.x + g.w / 2, g.y + g.h / 2], ed = nearestSide(E[0], E[1], W0, H0), ev = DIRS4[ed];
    const Ee = [ed === 'left' ? 0 : ed === 'right' ? W0 : E[0], ed === 'up' ? 0 : ed === 'down' ? H0 : E[1]], E1 = [Ee[0] + ev[0] * 70, Ee[1] + ev[1] * 70];
    const nw = nxt.size.w, nh = nxt.size.h, S0 = [nxt.start.x, nxt.start.y], sd = nearestSide(S0[0], S0[1], nw, nh), sv = DIRS4[sd], G = 170;
    const inBox = (p, x0, y0, w, h) => p[0] > x0 + 6 && p[0] < x0 + w - 6 && p[1] > y0 + 6 && p[1] < y0 + h - 6;
    const cands = [[W0 + G, E[1] - S0[1]], [-G - nw, E[1] - S0[1]], [E[0] - S0[0], -G - nh], [E[0] - S0[0], H0 + G]];
    let best = null;
    for (const [ox, oy] of cands) {
      const S = [S0[0] + ox, S0[1] + oy], Se = [sd === 'left' ? ox : sd === 'right' ? ox + nw : S[0], sd === 'up' ? oy : sd === 'down' ? oy + nh : S[1]], S1 = [Se[0] + sv[0] * 70, Se[1] + sv[1] * 70];
      for (const corner of [[E1[0], S1[1]], [S1[0], E1[1]]]) {
        const pts = [E, Ee, E1, corner, S1, Se, S];
        let bad = 0, len = 0;
        for (let i = 2; i < 5; i++) { const a = pts[i], b = pts[i + 1]; len += Math.hypot(b[0] - a[0], b[1] - a[1]); for (let k = 1; k < 12; k++) { const q = [a[0] + (b[0] - a[0]) * k / 12, a[1] + (b[1] - a[1]) * k / 12]; if (inBox(q, 0, 0, W0, H0) || inBox(q, ox, oy, nw, nh)) bad++; } }
        const cost = len + bad * 3000;
        if (!best || cost < best.cost) best = { cost, ox, oy, pts };
      }
    }
    return best;
  }
  function prepareNext() {
    run.next = null; if (!RUN) return;
    const nx = nextInLine(run.zi, run.ci); if (!nx) return;
    const lvl = RUN.zones[nx.zi].chambers[nx.ci], lay = layoutNext(sim.level, lvl); if (!lay) return;
    const ns = S.createSim(lvl, 1); ns.parts = [];                                    // only the chamber: no swarm of its own
    run.next = { zi: nx.zi, ci: nx.ci, sim: ns, ox: lay.ox, oy: lay.oy, pts: lay.pts, name: lvl.name };
  }
  function pathAt(pts, f) {   // a point a fraction f of the way along a polyline
    let tot = 0; const seg = []; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); tot += l; }
    let d = Math.max(0, Math.min(1, f)) * tot;
    for (let i = 0; i < seg.length; i++) { if (d <= seg[i] || i === seg.length - 1) { const k = seg[i] ? Math.min(1, d / seg[i]) : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k]; } d -= seg[i]; }
    return pts[pts.length - 1];
  }
  function pathLen(pts) { let t = 0; for (let i = 1; i < pts.length; i++) t += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return t; }
  // the next chamber, dimmed, drawn in this chamber's coordinates (by borrowing the drawing code: it draws whatever `sim` is)
  function drawNext(t) {
    const N = run && run.next; if (!N) return;
    const keep = sim, keepG = ghost, keepP = preview, nl = N.sim.level, open = keep.ready || !!run.transit;
    sim = N.sim; ghost = null; preview = null;
    ctx.save(); ctx.translate(N.ox, N.oy);
    try { drawWorld(t); } finally { sim = keep; ghost = keepG; preview = keepP; }
    ctx.fillStyle = 'rgba(5,7,12,' + (open ? 0.18 : 0.42) + ')'; ctx.fillRect(-100, -100, nl.size.w + 200, nl.size.h + 200);   // dim until the read-out opens
    ctx.fillStyle = 'rgba(160,200,255,' + (open ? 0.85 : 0.45) + ')'; ctx.font = '600 14px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('NEXT · ' + N.name, nl.start.x, nl.start.y + (nl.start.y > nl.size.h / 2 ? 50 : -30)); ctx.textAlign = 'left';
    ctx.restore();
    // the channel between: water running from the read-out to the next way in
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const line = () => { ctx.beginPath(); ctx.moveTo(N.pts[1][0], N.pts[1][1]); for (let i = 2; i < N.pts.length; i++) ctx.lineTo(N.pts[i][0], N.pts[i][1]); };
    ctx.strokeStyle = 'rgba(70,140,170,0.22)'; ctx.lineWidth = 110; line(); ctx.stroke();
    ctx.strokeStyle = 'rgba(140,220,240,0.45)'; ctx.lineWidth = 2; ctx.setLineDash([10, 22]); ctx.lineDashOffset = -t * 90; line(); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
  }
  // the swarm on its way through the channel
  function drawTransit() {
    const T = run && run.transit; if (!T) return;
    const f = T.t / T.dur;
    for (let i = 0; i < T.n; i++) { const lag = (i / Math.max(1, T.n)) * 0.18, p = pathAt(T.pts, f * 1.18 - lag), j = T.jit[i];
      ctx.globalAlpha = 0.9; ctx.fillStyle = STATES[T.state].color; ctx.beginPath(); ctx.arc(p[0] + j[0], p[1] + j[1], 5, 0, 6.2832); ctx.fill(); }
    ctx.globalAlpha = 1;
  }

  // close the read-out and go on: through the exit most of you reached, to the chamber it names (or the next one, or the next zone)
  function goOn() {
    if (!run || !sim.ready || sim.status !== 'play') return;
    const r = S.closePort(sim); run.chambers++;
    let nx = null;
    if (r.to) { for (let zi = 0; zi < RUN.zones.length && !nx; zi++) nx = chamberAt(zi, r.to); }
    if (!nx) {   // the next chamber in line; hidden ones are only reached through an exit that names them
      const cs = RUN.zones[run.zi].chambers; let ci = run.ci + 1; while (ci < cs.length && cs[ci].hidden) ci++;
      nx = ci < cs.length ? { zi: run.zi, ci } : run.zi + 1 < RUN.zones.length ? { zi: run.zi + 1, ci: 0 } : null;
    }
    if (!nx) { run.done = { mass: r.mass, t: (performance.now() - run.t0) / 1000 }; return; }
    const N = run.next;
    if (N && N.zi === nx.zi && N.ci === nx.ci) {          // the next one in line: flow down the channel into it, no cut
      const n = Math.max(3, Math.min(40, Math.round(r.mass)));
      run.transit = { t: 0, dur: Math.max(0.6, Math.min(1.6, pathLen(N.pts) / 650)), pts: N.pts, n, state: r.state, jit: Array.from({ length: n }, () => [(Math.random() - 0.5) * 34, (Math.random() - 0.5) * 34]),
        go: () => { const cx = cam.x, cy = cam.y; startChamber(nx.zi, nx.ci, r.mass, r.state); cam.x = cx - N.ox; cam.y = cy - N.oy; } };   // the view carries on where it was
      return;
    }
    startChamber(nx.zi, nx.ci, r.mass, r.state);
  }
  function retryCheckpoint() { startChamber(run.zi, run.ci, run.entry.mass, run.entry.state); }   // try this chamber again, with what you came in with
  const q = new URLSearchParams(location.search);
  if (PLAY && levels.length > builtinCount) startLevel(levels.length - 1);
  else if (RUN && RUN.zones.length && !q.get('level')) { const asked = q.get('run'); const rv = (asked || '1.1').split('.'); startRun(Math.max(0, Math.min(RUN.zones.length - 1, (parseInt(rv[0], 10) || 1) - 1)), 0); if (rv[1]) startChamber(run.zi, Math.max(0, Math.min(RUN.zones[run.zi].chambers.length - 1, (parseInt(rv[1], 10) || 1) - 1)), 22, null); }
  else startLevel(Math.max(0, (parseInt(q.get('level') || '1', 10) || 1) - 1));
  if (RUN && RUN.zones.length && !q.get('level') && !q.get('run') && !PLAY) openMenu();   // nothing asked for: let them choose
  resize();

  // ------------------------------------------------------------------ input
  const KEY_DEG = { w: -90, a: 180, s: 90, d: 0 };
  function doKey(k) { const i = S.edgeKeys(sim)[k]; if (i != null) { S.transition(sim, i); preview = null; } }
  // a swipe picks the transition whose arrow on the graph points the same way
  function swipeKey() {
    const dx = swipe.x - swipe.x0, dy = swipe.y - swipe.y0;
    if (Math.hypot(dx, dy) < 36) return null;
    const ang = Math.atan2(dy, dx) * 180 / Math.PI; let best = null, bd = 60;
    for (const k of Object.keys(S.edgeKeys(sim))) { let d = Math.abs(ang - KEY_DEG[k]); d = Math.min(d, 360 - d); if (d < bd) { bd = d; best = k; } }
    return best;
  }
  function advance() {
    if (run) { if (run.done) startRun(0, 0); else if (sim.ready && sim.status === 'play') goOn(); else if (sim.status === 'dead') retryCheckpoint(); return; }
    if (sim.status === 'won') startLevel(levelIndex + 1); else if (sim.status === 'dead') startLevel(levelIndex);
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;   // browser shortcuts (Ctrl-Shift-R, Cmd-R, ...) are the browser's
    const k = e.key.toLowerCase();
    keys.add(k);
    if (AU) AU.start();                                                    // sound may only start after a key or a touch
    if (menu) { const n = parseInt(k, 10); let used = true; if (k === 'u' && newer) reloadFresh(); else if (n >= 1 && n <= menu.items.length) pickMenu(n - 1); else if (k === 'escape') menu = null; else if (k === 'enter' || k === ' ') pickMenu(0); else used = false; if (used) e.preventDefault(); return; }   // other keys (F5, ...) are left to the browser
    if (k === 'w' || k === 'a' || k === 's' || k === 'd') doKey(k);
    else if (k === 'r') { if (run) retryCheckpoint(); else startLevel(levelIndex); }
    else if (k === 'g') ghostsOn = !ghostsOn;
    else if (k === 'h') showHint = !showHint;
    else if (k === 'm' && AU) AU.setMuted(!AU.muted);
    else if (k === 'n' || k === 'enter' || k === ' ') advance();
    else if (k === ']') { if (run) { const z = RUN.zones[run.zi]; if (run.ci + 1 < z.chambers.length) startChamber(run.zi, run.ci + 1, sim.M + sim.saved, sim.state); else if (run.zi + 1 < RUN.zones.length) startChamber(run.zi + 1, 0, sim.M + sim.saved, sim.state); } else startLevel(levelIndex + 1); }
    else if (k === '[') { if (run) { if (run.ci > 0) startChamber(run.zi, run.ci - 1, 22, sim.state); } else startLevel(levelIndex - 1); }
    else if (k === 'l' || (k === 'escape' && !run && levelIndex >= builtinCount)) { if (!run && levelIndex >= builtinCount) { e.preventDefault(); location.href = 'editor.html?edit=' + (levelIndex - builtinCount); } }   // your own level: back to the editor
    else if (k === 'escape') openMenu();
    if (k.startsWith('arrow') || k === ' ') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => { keys.clear(); swipe.on = false; swipe.id = null; });

  canvas.addEventListener('pointerdown', (e) => {
    if (AU) AU.start();
    if (menu && menu.update && e.clientY >= menu.update.y0 && e.clientY <= menu.update.y1) { reloadFresh(); return; }
    if (menu) { const i = menu.rects.findIndex((r) => e.clientX >= r.x && e.clientX <= r.x + r.w && e.clientY >= r.y && e.clientY <= r.y + r.h); if (i >= 0) pickMenu(i); return; }
    if (e.clientY < 34 && e.clientX < 230) { openMenu(); return; }   // the title: the menu
    if (sim.status !== 'play' || (run && run.done)) { advance(); return; }
    swipe.id = e.pointerId; swipe.on = true; swipe.x0 = swipe.x = e.clientX; swipe.y0 = swipe.y = e.clientY;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  canvas.addEventListener('pointermove', (e) => { if (swipe.id === e.pointerId) { swipe.x = e.clientX; swipe.y = e.clientY; } });
  function endSwipe(e, commit) {
    if (swipe.id !== e.pointerId) return;
    swipe.x = e.clientX; swipe.y = e.clientY;
    const k = commit ? swipeKey() : null, tap = commit && Math.hypot(swipe.x - swipe.x0, swipe.y - swipe.y0) < 12; swipe.id = null; swipe.on = false;
    if (k) doKey(k); else if (tap && run && sim.ready) goOn();     // a tap (not a swipe) while the read-out is open: go on
  }
  canvas.addEventListener('pointerup', (e) => endSwipe(e, true)); canvas.addEventListener('pointercancel', (e) => endSwipe(e, false));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  function buildButtons() {
    const edges = S.availableEdges(sim), key = sim.state + '|' + edges.join('') + '|' + levelIndex;
    if (key === uiKey) return; uiKey = key;
    ui.innerHTML = '';
    edges.forEach((s, i) => {
      const b = document.createElement('button');
      const kk = Object.entries(S.edgeKeys(sim)).find(([, ix]) => ix === i);
      b.textContent = (kk ? kk[0].toUpperCase() : i + 1) + ' · ' + STATES[s].name;
      b.style.borderColor = STATES[s].color; b.style.color = STATES[s].color; b.dataset.state = s;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (AU) AU.start(); S.transition(sim, i); preview = null; });
      ui.appendChild(b);
    });
  }

  // ------------------------------------------------------------------ rendering
  const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  function mix(c1, c2, t) { const a = hex(c1), b = hex(c2); return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' + Math.round(a[1] + (b[1] - a[1]) * t) + ',' + Math.round(a[2] + (b[2] - a[2]) * t) + ')'; }
  const rgba = (c, a) => { const h = hex(c); return 'rgba(' + h[0] + ',' + h[1] + ',' + h[2] + ',' + a + ')'; };

  // a field: red chevrons drift the way Plus is pushed, blue ones the way Minus goes (the opposite); stronger fields move faster
  function drawField(z, t) {
    if (z.gate && !currentOn(z)) { ctx.strokeStyle = 'rgba(160,140,200,0.12)'; ctx.setLineDash([2, 10]); ctx.strokeRect(z.x, z.y, z.w, z.h); ctx.setLineDash([]); return; }   // a field that is off while its gate is the other way
    const len = Math.hypot(z.fx, z.fy) || 1, ux = z.fx / len, uy = z.fy / len, k = z.strength == null ? 1 : z.strength;
    const under = sim.zones.some((c) => c.kind === 'current' && currentOn(c) && c.x < z.x + z.w && c.x + c.w > z.x && c.y < z.y + z.h && c.y + c.h > z.y);   // an active current over a field: the chevrons fade, the stream is what carries you
    ctx.save(); ctx.globalAlpha = under ? 0.3 : 1; ctx.beginPath(); ctx.rect(z.x, z.y, z.w, z.h); ctx.clip();
    ctx.fillStyle = 'rgba(160,140,200,0.04)'; ctx.fillRect(z.x, z.y, z.w, z.h);
    const sp = 60, off = (t * 55 * k) % sp, ang = Math.atan2(uy, ux), span = Math.hypot(z.w, z.h), cx = z.x + z.w / 2, cy = z.y + z.h / 2;
    ctx.translate(cx, cy); ctx.rotate(ang); ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (let a = -span; a <= span; a += sp) for (let b = -span; b <= span; b += 52) {
      const x = a + off;                                                         // Plus: with the field
      ctx.strokeStyle = 'rgba(255,130,105,' + (0.16 + 0.22 * k) + ')';
      ctx.beginPath(); ctx.moveTo(x - 7, b - 9); ctx.lineTo(x + 3, b); ctx.lineTo(x - 7, b + 9); ctx.stroke();
      const x2 = a + sp / 2 - off, b2 = b + 26;                                  // Minus: against it
      ctx.strokeStyle = 'rgba(100,170,255,' + (0.14 + 0.2 * k) + ')';
      ctx.beginPath(); ctx.moveTo(x2 + 7, b2 - 9); ctx.lineTo(x2 - 3, b2); ctx.lineTo(x2 + 7, b2 + 9); ctx.stroke();
    }
    ctx.restore(); ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(160,140,200,0.22)'; ctx.setLineDash([4, 8]); ctx.strokeRect(z.x, z.y, z.w, z.h); ctx.setLineDash([]);
  }

  function wallPath(w) { ctx.beginPath(); w.poly.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); }
  // a current drags everything the same way (heavy particles resist it): pale streaks, and it disappears while its gate is in the other position
  function currentOn(z) { if (!z.gate) return true; const w = sim.walls.find((x) => x.gate === z.gate); const open = !!(w && w.open); return z.when === 'open' ? open : !open; }
  function drawCurrent(z, t) {
    const on = currentOn(z), k = z.strength == null ? 1 : z.strength;
    ctx.save(); ctx.beginPath(); ctx.rect(z.x, z.y, z.w, z.h); ctx.clip();
    if (!on) { ctx.strokeStyle = 'rgba(120,225,215,0.12)'; ctx.setLineDash([2, 10]); ctx.strokeRect(z.x, z.y, z.w, z.h); ctx.setLineDash([]); ctx.restore(); return; }
    ctx.fillStyle = 'rgba(110,220,210,0.09)'; ctx.fillRect(z.x, z.y, z.w, z.h);
    const len = Math.hypot(z.fx, z.fy) || 1, ang = Math.atan2(z.fy / len, z.fx / len), span = Math.hypot(z.w, z.h), sp = 46, off = (t * 90 * (0.4 + k)) % sp;
    ctx.translate(z.x + z.w / 2, z.y + z.h / 2); ctx.rotate(ang); ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(140,235,225,' + (0.30 + 0.35 * Math.min(1, k)) + ')'; ctx.lineWidth = 2.5;
    for (let a = -span; a <= span; a += sp) for (let b = -span; b <= span; b += 30) { const x = a + off + ((Math.round(b / 30) % 2) ? sp / 2 : 0); ctx.beginPath(); ctx.moveTo(x - 14, b); ctx.lineTo(x + 6, b); ctx.stroke(); }
    ctx.restore();
  }
  // a stream: a river along a centre line, faster in the middle; it is drawn as a band with water moving along it
  function drawStream(z, t) {
    if (z.pts) return drawBentStream(z, t);
    const on = currentOn(z), dx = z.x2 - z.x1, dy = z.y2 - z.y1, L = Math.hypot(dx, dy) || 1, ang = Math.atan2(dy, dx), half = z.width / 2, sp = z.speed || 120;
    ctx.save(); ctx.translate((z.x1 + z.x2) / 2, (z.y1 + z.y2) / 2); ctx.rotate(ang);
    if (!on) { ctx.strokeStyle = 'rgba(120,225,215,0.12)'; ctx.setLineDash([2, 10]); ctx.strokeRect(-L / 2, -half, L, z.width); ctx.setLineDash([]); ctx.restore(); return; }
    ctx.beginPath(); ctx.rect(-L / 2, -half, L, z.width); ctx.clip();
    const g = ctx.createLinearGradient(0, -half, 0, half); g.addColorStop(0, 'rgba(110,220,210,0.03)'); g.addColorStop(0.5, 'rgba(110,220,210,0.12)'); g.addColorStop(1, 'rgba(110,220,210,0.03)');
    ctx.fillStyle = g; ctx.fillRect(-L / 2, -half, L, z.width);
    if (z.for) { ctx.fillStyle = z.for === 'heavy' ? 'rgba(180,140,255,0.10)' : 'rgba(255,255,255,0.05)'; ctx.fillRect(-L / 2, -half, L, z.width); }
    ctx.lineCap = 'round'; const lanes = Math.max(2, Math.round(z.width / 28));
    for (let i = 0; i < lanes; i++) {
      const b = -half + (i + 0.5) * (z.width / lanes), prof = 1 - 0.7 * Math.pow(b / half, 2), gap = 54, off = (t * sp * prof * 0.9 + i * 17) % gap;
      ctx.strokeStyle = (z.for === 'heavy' ? 'rgba(200,170,255,' : 'rgba(150,240,230,') + (0.16 + 0.3 * prof) + ')'; ctx.lineWidth = 2.2;
      for (let a = -L / 2 - gap; a < L / 2 + gap; a += gap) { const x = a + off; ctx.beginPath(); ctx.moveTo(x, b); ctx.lineTo(x + 8 + 14 * prof, b); ctx.stroke(); }
    }
    ctx.restore();
  }
  // a bent stream: a band along its polyline, with lanes of dashes that flow along it (offset copies of the centre line)
  function drawBentStream(z, t) {
    const on = currentOn(z), P = z.pts, half = z.width / 2, sp = z.speed || 120, n = P.length;
    const nrm = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; });
    const path = (off) => { ctx.beginPath(); P.forEach((p, i) => { const x = p[0] + nrm[i][0] * off, y = p[1] + nrm[i][1] * off; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); };
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
    if (!on) { ctx.strokeStyle = 'rgba(120,225,215,0.12)'; ctx.setLineDash([2, 10]); ctx.lineWidth = 1; path(-half); ctx.stroke(); path(half); ctx.stroke(); ctx.restore(); return; }
    const tint = z.for === 'heavy' ? '180,140,255' : '110,220,210';
    for (const [w, a] of [[z.width, 0.05], [z.width * 0.6, 0.06], [z.width * 0.25, 0.06]]) { ctx.strokeStyle = 'rgba(' + tint + ',' + a + ')'; ctx.lineWidth = w; path(0); ctx.stroke(); }
    const lanes = Math.max(2, Math.round(z.width / 28)); ctx.lineCap = 'round'; ctx.lineWidth = 2.2;
    for (let i = 0; i < lanes; i++) {
      const b = -half + (i + 0.5) * (z.width / lanes), prof = 1 - 0.7 * Math.pow(b / half, 2), dash = 8 + 14 * prof;
      ctx.strokeStyle = (z.for === 'heavy' ? 'rgba(200,170,255,' : 'rgba(150,240,230,') + (0.16 + 0.3 * prof) + ')';
      ctx.setLineDash([dash, 54 - dash]); ctx.lineDashOffset = -(t * sp * prof * 0.9 + i * 17); path(b); ctx.stroke();
    }
    ctx.setLineDash([]); ctx.lineDashOffset = 0; ctx.restore();
  }
  // a drain: dark while it is hungry, paler as it fills; tinted by the charge it swallowed (which nudges like charges aside)
  function drawDrain(z, t) {
    if (z.plugged) {                                     // a stone sits in it: shut for good
      ctx.fillStyle = 'rgba(120,120,135,0.35)'; ctx.fillRect(z.x, z.y, z.w, z.h); ctx.strokeStyle = 'rgba(200,200,215,0.6)'; ctx.strokeRect(z.x, z.y, z.w, z.h);
      ctx.fillStyle = '#c9a56a'; ctx.beginPath(); ctx.arc(z.x + z.w / 2, z.y + z.h / 2, Math.min(z.plugged.r || 14, Math.min(z.w, z.h) / 2), 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(220,210,190,0.9)'; ctx.font = '11px system-ui'; ctx.textAlign = 'center'; ctx.fillText('PLUGGED', z.x + z.w / 2, z.y - 6); ctx.textAlign = 'left';
      return;
    }
    const cap = z.cap == null ? S.CFG.DRAIN_CAP : z.cap, f = cap > 0 ? Math.min(1, (z.fill || 0) / cap) : 0, fl = z.flash || 0, full = cap > 0 && f > 0.85;
    const qc = Math.abs(z.q || 0) > 0.3 ? (z.q > 0 ? '255,106,85' : '74,163,255') : null;
    ctx.save(); ctx.shadowColor = '#ff4a3c'; ctx.shadowBlur = (1 - f) * 16 + 18 * fl;
    ctx.fillStyle = 'rgba(255,70,60,' + (0.08 + 0.22 * (1 - f) + 0.3 * fl) + ')'; ctx.fillRect(z.x, z.y, z.w, z.h); ctx.restore();
    if (cap > 0) { ctx.fillStyle = qc ? 'rgba(' + qc + ',0.45)' : 'rgba(200,190,210,0.35)'; ctx.fillRect(z.x, z.y + z.h * (1 - f), z.w, z.h * f); }   // how full it is
    if (qc) { ctx.strokeStyle = 'rgba(' + qc + ',' + Math.min(0.8, Math.abs(z.q) / 6) + ')'; ctx.lineWidth = 3; ctx.strokeRect(z.x - 3, z.y - 3, z.w + 6, z.h + 6); ctx.lineWidth = 1; }
    ctx.strokeStyle = full ? 'rgba(200,190,210,0.5)' : 'rgba(255,100,90,0.7)'; ctx.setLineDash([5, 4]); ctx.strokeRect(z.x, z.y, z.w, z.h); ctx.setLineDash([]);
    // a whirl in the middle, slower as it fills
    const cx = z.x + z.w / 2, cy = z.y + z.h / 2, r = Math.min(z.w, z.h) * 0.3;
    ctx.strokeStyle = 'rgba(255,150,140,' + (0.7 - 0.5 * f) + ')'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, r, t * 5 * (1 - f), t * 5 * (1 - f) + 4.2); ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = full ? 'rgba(210,200,220,0.85)' : 'rgba(255,140,130,0.9)'; ctx.font = '11px system-ui'; ctx.textAlign = 'center';
    const what = { small: '', plus: ' · +', minus: ' · −', charged: ' · ±', all: ' · all' }[z.eats || 'small'] || '';
    ctx.fillText((cap > 0 && full ? 'FULL' : 'DRAIN') + what, cx, z.y - 6); ctx.textAlign = 'left';
  }
  // a magnet: dots (field out of the screen) or crosses (into it), and slowly turning arcs that show which way Plus curves (Minus the other way)
  function drawMagnet(z, t) {
    const on = currentOn(z), k = z.strength == null ? 1 : z.strength, cw = k > 0, a = Math.min(1, Math.abs(k));
    ctx.save(); ctx.beginPath(); ctx.rect(z.x, z.y, z.w, z.h); ctx.clip();
    if (!on) { ctx.strokeStyle = 'rgba(190,150,255,0.12)'; ctx.setLineDash([2, 10]); ctx.strokeRect(z.x, z.y, z.w, z.h); ctx.setLineDash([]); ctx.restore(); return; }
    ctx.fillStyle = 'rgba(170,120,255,' + (0.04 + 0.04 * a) + ')'; ctx.fillRect(z.x, z.y, z.w, z.h);
    ctx.strokeStyle = 'rgba(200,170,255,' + (0.18 + 0.15 * a) + ')'; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = 1.5;
    for (let gx = z.x + 30; gx < z.x + z.w; gx += 60) for (let gy = z.y + 30; gy < z.y + z.h; gy += 60) {
      if (cw) { ctx.beginPath(); ctx.arc(gx, gy, 2.2, 0, 6.2832); ctx.fill(); } else { ctx.beginPath(); ctx.moveTo(gx - 3, gy - 3); ctx.lineTo(gx + 3, gy + 3); ctx.moveTo(gx + 3, gy - 3); ctx.lineTo(gx - 3, gy + 3); ctx.stroke(); }
    }
    // a few turning arcs: red the way Plus curves, blue the way Minus does
    const r = 34, sp = 1.2 * a * (cw ? 1 : -1);
    for (let gx = z.x + 90; gx < z.x + z.w - 30; gx += 180) for (let gy = z.y + 90; gy < z.y + z.h - 30; gy += 180) {
      const a0 = t * sp; ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(255,120,100,0.35)'; ctx.beginPath(); ctx.arc(gx, gy, r, a0, a0 + 1.6, !cw); ctx.stroke();
      ctx.strokeStyle = 'rgba(100,170,255,0.35)'; ctx.beginPath(); ctx.arc(gx, gy, r * 0.62, -a0, -a0 - 1.6, cw); ctx.stroke();
    }
    ctx.restore(); ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(190,150,255,0.3)'; ctx.setLineDash([6, 6]); ctx.strokeRect(z.x, z.y, z.w, z.h); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(210,185,255,0.8)'; ctx.font = '600 11px system-ui'; ctx.fillText('MAGNET', z.x + 8, z.y + 16);
  }
  // a charged wall (a plate): red for +, blue for −, its sign repeated along it, and a haze over the water it reaches. A plate that flips on a beat
  // pulses as the beat comes round, and its marks show the sign it is about to take.
  function drawPlate(w, t) {
    const sg = S.plateSign(sim, w), c = sg > 0 ? '255,106,85' : '74,163,255', R = S.CFG.PLATE_R * 0.6, horiz = w.w > w.h;
    let pu = 0;
    if (w.beat) { const ph = (sim.t / w.beat) % 1; pu = ph > 0.8 ? (ph - 0.8) / 0.2 : 0; }
    ctx.fillStyle = 'rgba(' + c + ',' + (0.35 + 0.4 * pu) + ')'; ctx.fillRect(w.x, w.y, w.w, w.h);
    const g = horiz ? ctx.createLinearGradient(0, w.y - R, 0, w.y + w.h + R) : ctx.createLinearGradient(w.x - R, 0, w.x + w.w + R, 0);
    const e = R / ((horiz ? w.h : w.w) + 2 * R);
    g.addColorStop(0, 'rgba(' + c + ',0)'); g.addColorStop(e, 'rgba(' + c + ',0.10)'); g.addColorStop(1 - e, 'rgba(' + c + ',0.10)'); g.addColorStop(1, 'rgba(' + c + ',0)');
    ctx.fillStyle = g; if (horiz) ctx.fillRect(w.x, w.y - R, w.w, w.h + 2 * R); else ctx.fillRect(w.x - R, w.y, w.w + 2 * R, w.h);
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.font = '700 13px system-ui'; ctx.textAlign = 'center';
    const mark = sg > 0 ? '+' : '−';
    if (horiz) for (let xx = w.x + 20; xx < w.x + w.w - 8; xx += 48) ctx.fillText(mark, xx, w.y + w.h / 2 + 5);
    else for (let yy = w.y + 22; yy < w.y + w.h - 8; yy += 48) ctx.fillText(mark, w.x + w.w / 2, yy);
    ctx.textAlign = 'left';
  }
  // a core: a small bright body in the colour of the state it opens, with that state's letter; carried, it rides in your cloud
  function drawCore(x, y, grants, t, carried, stray) {
    const c = STATES[grants[0]] ? STATES[grants[0]].color : '#fff', pu = 0.5 + 0.5 * Math.sin(t * 4);
    ctx.save(); ctx.globalAlpha = stray ? 0.5 : 1; ctx.shadowColor = c; ctx.shadowBlur = 12 + 10 * pu;
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, carried ? 6 : 9, 0, 6.2832); ctx.fill(); ctx.restore();
    ctx.strokeStyle = rgba(c, 0.8); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, (carried ? 10 : 15) + 3 * pu, 0, 6.2832); ctx.stroke(); ctx.lineWidth = 1;
    if (!carried) { ctx.fillStyle = c; ctx.font = '700 10px system-ui'; ctx.textAlign = 'center'; ctx.fillText('CORE · ' + grants.map((g) => STATES[g].name).join(', '), x, y - 22); ctx.textAlign = 'left'; }
  }
  // a cargo that opens a state while it is near you: its reach, solid while you are inside it
  function drawReach(o, t) {
    const c = STATES[o.grants[0]] ? STATES[o.grants[0]].color : '#fff', R = o.reach || 140, inside = Math.hypot(o.x - sim.cx, o.y - sim.cy) <= R;
    ctx.strokeStyle = rgba(c, inside ? 0.5 : 0.2); ctx.setLineDash(inside ? [] : [4, 8]); ctx.beginPath(); ctx.arc(o.x, o.y, R, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = rgba(c, 0.9); ctx.font = '600 10px system-ui'; ctx.textAlign = 'center'; ctx.fillText('opens ' + o.grants.map((g) => STATES[g].name).join(', '), o.x, o.y + o.r + 24); ctx.textAlign = 'left';
  }
  // a resonator: rings drawn from its middle, a pulse on every beat, and a pip for every swipe on the beat it still needs
  function drawResonator(z, t) {
    const gid = z.acts && z.acts[0] ? z.acts[0].gate : 'a', c = GC[gid] || '#ffd36b', pu = z.pulse || 0, fl = z.flash || 0, need = z.need || 4, have = z.done ? need : (z.streak || 0);
    ctx.save(); ctx.beginPath(); ctx.rect(z.x, z.y, z.w, z.h); ctx.clip();
    ctx.fillStyle = rgba(c, 0.03 + 0.05 * pu + 0.08 * fl); ctx.fillRect(z.x, z.y, z.w, z.h);
    const cx = z.x + z.w / 2, cy = z.y + z.h / 2, R = Math.hypot(z.w, z.h) / 2, ph = ((t / (z.beat || 1.5)) % 1);
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) { const r = ((i + ph) / 4) * R; ctx.strokeStyle = rgba(c, 0.10 * (1 - r / R) + 0.05); ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.2832); ctx.stroke(); }   // waves leaving the middle, one per beat
    ctx.restore(); ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(c, 0.45 + 0.4 * pu); ctx.setLineDash([10, 6]); ctx.strokeRect(z.x, z.y, z.w, z.h); ctx.setLineDash([]);
    for (let i = 0; i < need; i++) { ctx.fillStyle = i < have ? c : rgba(c, 0.2); ctx.beginPath(); ctx.arc(z.x + 14 + i * 16, z.y + 14, 5, 0, 6.2832); ctx.fill(); }
    ctx.fillStyle = rgba(c, 0.9); ctx.font = '600 11px system-ui'; ctx.fillText(z.done ? 'RINGING' : 'RESONATOR · swipe + / − on the beat', z.x + 14 + need * 16, z.y + 18);
    ctx.strokeStyle = rgba(c, 0.25); ctx.setLineDash([3, 8]);
    for (const a of z.acts || []) for (const w of sim.walls) if (w.gate === a.gate) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(w.x + w.w / 2, w.y + w.h / 2); ctx.stroke(); }
    ctx.setLineDash([]);
  }
  // while your cloud is in a resonator: a ring round it that closes exactly on the beat, in the colour you should swipe to
  function drawBeatRing(t) {
    const z = sim.zones.find((q) => q.kind === 'resonator' && !q.done && sim.cx >= q.x && sim.cx <= q.x + q.w && sim.cy >= q.y && sim.cy <= q.y + q.h);
    if (!z || sim.status !== 'play' || (sim.state !== 'P' && sim.state !== 'M')) { for (const b of ui.children) b.style.boxShadow = ''; return; }
    const beat = z.beat || 1.5, ph = (sim.t / beat) % 1, next = sim.state === 'P' ? 'M' : 'P', c = STATES[next].color;
    const r = 30 + 90 * (1 - ph);
    ctx.strokeStyle = rgba(c, 0.25 + 0.6 * ph); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(sim.cx, sim.cy, r, 0, 6.2832); ctx.stroke();
    ctx.strokeStyle = rgba(c, 0.35); ctx.lineWidth = 1.5; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.arc(sim.cx, sim.cy, 30, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
    // say it in words and signs: which state to swipe to, and which key
    const k = Object.entries(S.edgeKeys(sim)).find(([, ix]) => S.availableEdges(sim)[ix] === next);
    ctx.fillStyle = rgba(c, 0.55 + 0.45 * ph); ctx.font = '700 22px system-ui'; ctx.textAlign = 'center'; ctx.fillText(next === 'P' ? '+' : '−', sim.cx, sim.cy - r - 8);
    ctx.font = '600 12px system-ui'; ctx.fillText('on the beat: ' + STATES[next].name + (k ? ' (' + k[0].toUpperCase() + ')' : ''), sim.cx, sim.cy + Math.max(r, 60) + 18); ctx.textAlign = 'left';
    for (const b of ui.children) b.style.boxShadow = b.dataset.state === next ? '0 0 ' + Math.round(4 + 18 * ph * ph) + 'px ' + c : '';
  }
  // radiation: a pale yellow haze with rays and flickering sparks; it flips the charge of a few particles
  function drawRadiation(z, t) {
    const on = !z.gate || currentOn(z), fl = z.flash || 0;
    ctx.save(); ctx.beginPath(); ctx.rect(z.x, z.y, z.w, z.h); ctx.clip();
    if (!on) { ctx.strokeStyle = 'rgba(255,230,128,0.12)'; ctx.setLineDash([2, 10]); ctx.strokeRect(z.x, z.y, z.w, z.h); ctx.setLineDash([]); ctx.restore(); return; }
    ctx.fillStyle = 'rgba(255,225,110,' + (0.05 + 0.06 * fl) + ')'; ctx.fillRect(z.x, z.y, z.w, z.h);
    ctx.strokeStyle = 'rgba(255,225,110,0.16)'; ctx.lineWidth = 1.5;
    for (let gx = z.x + 40; gx < z.x + z.w; gx += 90) for (let gy = z.y + 40; gy < z.y + z.h; gy += 90) {
      for (let k = 0; k < 6; k++) { const a = k * 1.047 + t * 0.4; ctx.beginPath(); ctx.moveTo(gx + Math.cos(a) * 6, gy + Math.sin(a) * 6); ctx.lineTo(gx + Math.cos(a) * 16, gy + Math.sin(a) * 16); ctx.stroke(); }
    }
    for (let i = 0; i < 10; i++) { const sx = z.x + ((Math.sin(i * 12.9898 + Math.floor(t * 8)) * 43758.5453) % 1 + 1) % 1 * z.w, sy = z.y + ((Math.sin(i * 78.233 + Math.floor(t * 8)) * 12543.13) % 1 + 1) % 1 * z.h; ctx.fillStyle = 'rgba(255,240,160,0.7)'; ctx.fillRect(sx, sy, 2, 2); }
    ctx.restore(); ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,225,110,0.4)'; ctx.setLineDash([4, 4]); ctx.strokeRect(z.x, z.y, z.w, z.h); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,230,140,0.85)'; ctx.font = '600 11px system-ui'; ctx.fillText('RADIATION · flips charge (Dense is immune)', z.x + 8, z.y + 16);
  }
  // a source: a spring in the colour of the state it feeds, with what it still holds as a bar
  function drawSource(z, t) {
    const c = STATES[z.feeds] ? STATES[z.feeds].color : '#6dffb0', full = z.amount == null ? S.CFG.SOURCE_AMOUNT : z.amount, k = full > 0 ? Math.max(0, Math.min(1, (z.res == null ? full : z.res) / full)) : 0, fl = z.flash || 0;
    ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = 8 + 20 * k + 16 * fl;
    ctx.fillStyle = rgba(c, 0.06 + 0.16 * k + 0.25 * fl); ctx.fillRect(z.x, z.y, z.w, z.h); ctx.restore();
    ctx.strokeStyle = rgba(c, 0.4 + 0.5 * k); ctx.setLineDash([3, 4]); ctx.strokeRect(z.x, z.y, z.w, z.h); ctx.setLineDash([]);
    const cx = z.x + z.w / 2, cy = z.y + z.h / 2;                                  // bubbles rising out of the middle while it holds anything
    if (k > 0) for (let i = 0; i < 5; i++) { const ph = (t * 0.8 + i / 5) % 1, x = cx + Math.sin(i * 2.3 + t) * z.w * 0.18, y = cy + z.h * 0.3 - ph * z.h * 0.6; ctx.fillStyle = rgba(c, (1 - ph) * 0.8 * k); ctx.beginPath(); ctx.arc(x, y, 2 + 2 * (1 - ph), 0, 6.2832); ctx.fill(); }
    ctx.fillStyle = rgba(c, 0.85); ctx.fillRect(z.x, z.y + z.h + 4, z.w * k, 4);
    ctx.font = '600 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText('SOURCE · feeds ' + (STATES[z.feeds] ? STATES[z.feeds].name : '?'), cx, z.y - 6); ctx.textAlign = 'left';
  }
  // cargo: a big body you move. Its charge decides how you move it (Plus pushes a + cargo away, Minus pulls it close), heavy particles bump it
  function drawCargo(o, t) {
    const c = o.q > 0.15 ? '#ff6a55' : o.q < -0.15 ? '#4aa3ff' : '#cdd6e4', k = Math.min(1, Math.abs(o.q) / Math.max(1, o.m));
    ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = 10 + 14 * k;
    ctx.fillStyle = rgba(c, 0.20 + 0.25 * k); ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 6.2832); ctx.fill(); ctx.restore();
    ctx.strokeStyle = c; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 6.2832); ctx.stroke();
    ctx.setLineDash([3, 4]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(o.x, o.y, o.r - 5, t * 0.8, t * 0.8 + 6.2832); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
    ctx.fillStyle = c; ctx.font = '700 ' + Math.round(o.r * 0.95) + 'px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(o.q > 0.15 ? '+' : o.q < -0.15 ? '−' : '○', o.x, o.y + o.r * 0.33); ctx.textAlign = 'left';
    if (o.chargeable) { ctx.fillStyle = 'rgba(220,230,255,0.6)'; ctx.font = '9px system-ui'; ctx.textAlign = 'center'; ctx.fillText('takes charge', o.x, o.y + o.r + 12); ctx.textAlign = 'left'; }
  }
  const GC = Q.builder.GATE_COLORS;
  // a switch pad: coloured like the gate it moves, marked with the charge it reacts to
  function drawSwitch(z, t) {
    const gid = z.acts && z.acts[0] ? z.acts[0].gate : 'a', c = GC[gid] || '#fff', fl = z.flash || 0, pulse = 0.5 + 0.5 * Math.sin(t * 4);
    const nc = z.needs === 'P' ? '#ff6a55' : z.needs === 'M' ? '#4aa3ff' : z.needs === 'D' ? '#b48cff' : '#cdd6e4', glyph = z.needs === 'P' ? '+' : z.needs === 'M' ? '−' : z.needs === 'D' ? 'D' : z.needs === 'cargo' ? '◎' : '•';
    ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = 14 + 20 * fl;
    ctx.fillStyle = rgba(c, 0.14 + 0.10 * pulse + 0.5 * fl); ctx.fillRect(z.x, z.y, z.w, z.h); ctx.restore();
    ctx.strokeStyle = rgba(c, 0.9); ctx.lineWidth = 2; ctx.setLineDash(z.hold ? [] : [2, 5]); ctx.strokeRect(z.x, z.y, z.w, z.h); ctx.setLineDash([]); ctx.lineWidth = 1;
    if (z.hold) {                                                   // a hold pad: solid outline, and a bar of how much is on it now
      const need = z.need || (z.needs === 'cargo' ? 1 : 4), k = Math.min(1, (z.cnt || 0) / need);
      ctx.fillStyle = rgba(c, 0.55); ctx.fillRect(z.x, z.y + z.h + 4, z.w * k, 4);
      ctx.fillStyle = rgba(c, 0.9); ctx.font = '600 10px system-ui'; ctx.fillText(z.on ? 'HELD' : 'HOLD', z.x + 3, z.y - 5);
    }
    ctx.fillStyle = nc; ctx.font = '700 22px system-ui'; ctx.textAlign = 'center';
    const n = Math.max(1, Math.floor(Math.max(z.w, z.h) / 70));
    for (let i = 0; i < n; i++) { const fx = z.w >= z.h ? z.x + (i + 0.5) * z.w / n : z.x + z.w / 2, fy = z.w >= z.h ? z.y + z.h / 2 + 7 : z.y + (i + 0.5) * z.h / n + 7; ctx.fillText(glyph, fx, fy); }
    ctx.textAlign = 'left';
    // a faint line to the gate(s) it moves
    ctx.strokeStyle = rgba(c, 0.25); ctx.setLineDash([3, 8]);
    for (const a of z.acts || []) for (const w of sim.walls) if (w.gate === a.gate) { ctx.beginPath(); ctx.moveTo(z.x + z.w / 2, z.y + z.h / 2); ctx.lineTo(w.x + w.w / 2, w.y + w.h / 2); ctx.stroke(); }
    ctx.setLineDash([]);
  }
  function drawGate(w, t) {
    const c = GC[w.gate] || '#fff';
    if (w.closeAfter && !!w.open !== !!w.startOpen) {               // a timed gate: a bar runs down until it swings back
      const k = Math.max(0, 1 - (w.openT || 0) / w.closeAfter);
      ctx.fillStyle = rgba(c, 0.8); ctx.fillRect(w.x, w.y - 7, w.w * k, 3);
    }
    if (w.open) { ctx.strokeStyle = rgba(c, 0.35); ctx.setLineDash([3, 6]); ctx.strokeRect(w.x, w.y, w.w, w.h); ctx.setLineDash([]); return; }
    ctx.fillStyle = rgba(c, 0.22 + 0.10 * Math.sin(t * 3 + w.y * 0.01)); ctx.fillRect(w.x, w.y, w.w, w.h);
    ctx.save(); ctx.beginPath(); ctx.rect(w.x, w.y, w.w, w.h); ctx.clip(); ctx.strokeStyle = rgba(c, 0.55); ctx.beginPath();
    for (let k = -w.h; k < w.w + w.h; k += 12) { ctx.moveTo(w.x + k, w.y); ctx.lineTo(w.x + k + w.h, w.y + w.h); }
    ctx.stroke(); ctx.restore();
    ctx.strokeStyle = rgba(c, 0.95); ctx.lineWidth = 2; ctx.strokeRect(w.x, w.y, w.w, w.h); ctx.lineWidth = 1;
  }

  function drawWorld(t) {
    const L = sim.level;
    ctx.fillStyle = '#080b12'; ctx.fillRect(-100, -100, L.size.w + 200, L.size.h + 200);
    ctx.strokeStyle = 'rgba(120,150,210,0.06)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 0; x <= L.size.w; x += 100) { ctx.moveTo(x, 0); ctx.lineTo(x, L.size.h); }
    for (let y = 0; y <= L.size.h; y += 100) { ctx.moveTo(0, y); ctx.lineTo(L.size.w, y); }
    ctx.stroke();

    for (const z of sim.zones) {
      if (z.kind === 'field') drawField(z, t);
      else if (z.kind === 'current') drawCurrent(z, t);
      else if (z.kind === 'stream') drawStream(z, t);
      else if (z.kind === 'switch') drawSwitch(z, t);
      else if (z.kind === 'hot' || z.kind === 'cold') {
        const c = z.kind === 'hot' ? '255,120,40' : '80,170,255';
        ctx.fillStyle = 'rgba(' + c + ',0.14)'; ctx.fillRect(z.x, z.y, z.w, z.h);
      } else if (z.kind === 'force') {
        const c = STATES[z.to].color; ctx.fillStyle = rgba(c, 0.09); ctx.fillRect(z.x, z.y, z.w, z.h);
        ctx.fillStyle = rgba(c, 0.9); ctx.font = '600 12px system-ui'; ctx.fillText('FIELD · you become ' + STATES[z.to].name, z.x + 10, z.y + 18);
      } else if (z.kind === 'drain') drawDrain(z, t);
      else if (z.kind === 'magnet') drawMagnet(z, t);
      else if (z.kind === 'source') drawSource(z, t);
      else if (z.kind === 'resonator') drawResonator(z, t);
      else if (z.kind === 'radiation') drawRadiation(z, t);
      else if (z.kind === 'goal') {
        const pulse = 0.5 + 0.5 * Math.sin(t * 2.5);
        ctx.fillStyle = 'rgba(80,255,160,' + (0.10 + 0.08 * pulse) + ')'; ctx.fillRect(z.x, z.y, z.w, z.h);
        ctx.strokeStyle = 'rgba(80,255,160,0.8)'; ctx.lineWidth = 2; ctx.strokeRect(z.x, z.y, z.w, z.h); ctx.lineWidth = 1;
        ctx.fillStyle = 'rgba(120,255,190,0.9)'; ctx.font = '13px system-ui'; ctx.fillText((run ? 'READ-OUT' : 'EXIT') + (z.label ? ' · ' + z.label : '') + (sim.need ? ' · ' + sim.need : ''), z.x + 10, z.y + z.h - 10);
      }
    }
    for (const w of sim.walls) {
      if (w.dead) continue;
      if (w.gate) { drawGate(w, t); continue; }
      if (w.kind === 'membrane') {
        const f = w.filter, blk = f.mode === 'block';
        const col = { plus: '#ff6a55', minus: '#4aa3ff', charged: '#e8eefc', heavy: '#b48cff', tiny: '#ffb347', fits: '#9ec5ff' }[f.kind] || '#fff';
        const word = { plus: '+', minus: '−', charged: 'CHARGED', heavy: 'HEAVY', tiny: 'TINY', fits: 'SMALL' }[f.kind];
        if (w.poly) { ctx.fillStyle = rgba(col, 0.2 + 0.35 * (w.flash || 0)); ctx.strokeStyle = rgba(col, 0.9); ctx.setLineDash(blk ? [] : [6, 5]); wallPath(w); ctx.fill(); ctx.stroke(); ctx.setLineDash([]); continue; }
        const shimmer = 0.5 + 0.5 * Math.sin(t * 3 + w.y * 0.02), fl = w.flash || 0;
        ctx.fillStyle = rgba(col, (blk ? 0.10 : 0.16) + 0.10 * shimmer + 0.35 * fl); ctx.fillRect(w.x, w.y, w.w, w.h);
        ctx.save(); ctx.beginPath(); ctx.rect(w.x, w.y, w.w, w.h); ctx.clip(); ctx.strokeStyle = rgba(col, 0.5 + 0.4 * fl); ctx.beginPath();
        for (let k = -w.h; k < w.h + w.w; k += blk ? 10 : 18) { ctx.moveTo(w.x + k, w.y); ctx.lineTo(w.x + k + (blk ? w.h : 0), w.y + w.h); if (!blk) { ctx.moveTo(w.x + k + w.w, w.y); ctx.lineTo(w.x + k + w.w, w.y + w.h); } }
        ctx.stroke(); ctx.restore();
        ctx.strokeStyle = rgba(col, 0.9); ctx.lineWidth = 2; ctx.setLineDash(blk ? [] : [6, 5]); ctx.strokeRect(w.x, w.y, w.w, w.h); ctx.setLineDash([]); ctx.lineWidth = 1;
        if (f.kind === 'fits') {                             // a sieve: a grid of posts; only small particles slip between them
          ctx.fillStyle = rgba(col, 0.9); for (let xx = w.x + 4; xx < w.x + w.w - 2; xx += 14) for (let yy = w.y + 4; yy < w.y + w.h - 2; yy += 14) ctx.fillRect(xx, yy, 4, 4);
        }
        if (word) { ctx.fillStyle = rgba(col, 0.95); ctx.font = '700 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText(f.kind === 'fits' ? 'SIEVE · small only' : blk ? 'NO ' + word : word + ' ONLY', w.x + w.w / 2, w.y - 10); ctx.textAlign = 'left'; }
      } else if (w.kind === 'ice') {
        const k = 1 - Math.min(1, w.heat / w.cap);
        ctx.fillStyle = 'rgba(150,230,255,' + (0.18 + 0.3 * k) + ')'; ctx.fillRect(w.x, w.y, w.w, w.h);
        ctx.strokeStyle = 'rgba(190,240,255,' + (0.4 + 0.5 * k) + ')'; ctx.strokeRect(w.x, w.y, w.w, w.h);
      } else {
        if (w.poly) {                                          // a wall with an outline of its own; a charged one gets its colour on the rim
          ctx.fillStyle = '#161c2b'; ctx.strokeStyle = w.plate ? (S.plateSign(sim, w) > 0 ? '#ff6a55' : '#4aa3ff') : '#2f3b58'; ctx.lineWidth = w.plate ? 3 : 1;
          wallPath(w); ctx.fill(); ctx.stroke(); ctx.lineWidth = 1; continue;
        }
        ctx.fillStyle = '#161c2b'; ctx.fillRect(w.x, w.y, w.w, w.h);
        if (w.q) {                                           // a charged wall: tinted, with a glow and a mark, red repels Plus, blue repels Minus
          const c = w.q > 0 ? '255,106,85' : '74,163,255', a = Math.min(1, Math.abs(w.q) / 3);
          ctx.fillStyle = 'rgba(' + c + ',' + (0.10 + 0.12 * a) + ')'; ctx.fillRect(w.x, w.y, w.w, w.h);
          const gl = ctx.createLinearGradient(w.x - 40, 0, w.x + w.w + 40, 0); gl.addColorStop(0, 'rgba(' + c + ',0)'); gl.addColorStop(0.5 * (40 / (w.w + 80)) * 2 * 0.5 + 0.25, 'rgba(' + c + ',' + (0.10 * a + 0.04) + ')'); gl.addColorStop(1, 'rgba(' + c + ',0)');
          ctx.fillStyle = gl; ctx.fillRect(w.x - 40, w.y, w.w + 80, w.h);
          ctx.fillStyle = 'rgba(' + c + ',0.8)'; ctx.font = '700 13px system-ui'; ctx.textAlign = 'center';
          for (let yy = w.y + 24; yy < w.y + w.h - 8; yy += 56) ctx.fillText(w.q > 0 ? '+' : '−', w.x + w.w / 2, yy);
          ctx.textAlign = 'left';
        }
        if (w.plate) drawPlate(w, t);
        ctx.strokeStyle = w.q ? 'rgba(' + (w.q > 0 ? '255,106,85' : '74,163,255') + ',0.55)' : '#2f3b58'; ctx.strokeRect(w.x, w.y, w.w, w.h);
      }
    }
    for (const o of sim.objs) {
      if (o.kind === 'cargo') { drawCargo(o, t); if (o.grants) drawReach(o, t); continue; }
      if (o.kind === 'core') { drawCore(o.x, o.y, o.grants, t, false); continue; }
      ctx.fillStyle = o.q > 0 ? '#ff6a55' : o.q < 0 ? '#4aa3ff' : 'rgba(205,214,228,0.75)'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 6.2832); ctx.fill();
    }

    drawPreview();

    // the flow: wavy ribbons along the route that works, coloured by the state you should be in there. They pile up at a shut gate and are carried back; open it and they pour through
    if (ghost && ghostsOn) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineWidth = 2.8;
      for (const m of ghost.marks) {
        const tr = ghost.trail(m, 9, 1.1, m.tr || (m.tr = [])), out = m.mode !== 'go' && m.mode !== 'wait', lostM = m.mode === 'back' || m.mode === 'drained' || m.mode === 'stalled', fade = out ? Math.max(0, 1 - m.fade / 1.3) : Math.min(1, (m.u != null ? m.u / 0.6 : m.age / 0.6) + 0.2);
        if (tr.length < 2) continue;
        const d = Math.hypot(tr[0].x - sim.cx, tr[0].y - sim.cy), prox = 0.35 + 0.65 * Math.max(0, Math.min(1, 1 - (d - 300) / 600));   // close to you the hint is clear, far away only a hint of flow
        for (let k = 0; k < tr.length - 1; k++) {
          ctx.strokeStyle = STATES[tr[k].st].color; ctx.globalAlpha = (lostM ? 0.14 : 0.32) * fade * prox * (1 - k / tr.length);
          ctx.beginPath(); ctx.moveTo(tr[k].x, tr[k].y); ctx.lineTo(tr[k + 1].x, tr[k + 1].y); ctx.stroke();
        }
      }
      ctx.restore();
    }

    // the swarm
    const st = STATES[sim.state], col = st.color;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const pcol = (p) => (p.rogue ? STATES[p.rogue].color : p.oc || col);
    for (const p of sim.parts) { if (p.stray) continue; ctx.globalAlpha = 0.16; ctx.fillStyle = pcol(p); ctx.beginPath(); ctx.arc(p.x, p.y, S.rad(p.m) * 2.3, 0, 6.2832); ctx.fill(); }
    ctx.restore();
    for (const p of sim.parts) { ctx.globalAlpha = p.stray ? 0.45 * (1 - Math.min(1, (p.lost || 0) / S.CFG.STRAY_DECAY)) + 0.08 : 1; ctx.fillStyle = pcol(p); ctx.beginPath(); ctx.arc(p.x, p.y, S.rad(p.m), 0, 6.2832); ctx.fill(); }   // a stray is out of the cloud's reach: faint, no glow, and fading as it is about to be lost
    ctx.globalAlpha = 1;
    for (const p of sim.parts) if (p.rogue) { ctx.strokeStyle = 'rgba(255,230,128,0.8)'; ctx.lineWidth = 1.5; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.arc(p.x, p.y, S.rad(p.m) + 4, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1; }   // knocked loose by radiation: its own state until you take it on
    for (const p of sim.parts) if (p.core) drawCore(p.x, p.y, p.core, t, true, p.stray);
    drawBeatRing(t);
    if (sim.state === 'P' || sim.state === 'M') {
      ctx.fillStyle = 'rgba(10,12,20,0.75)'; ctx.font = 'bold 9px system-ui';
      for (const p of sim.parts) if (p.m >= 0.9) ctx.fillText(p.q > 0 ? '+' : '−', p.x - 2.5, p.y + 3);
    }
    // sparks and loss rings
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const f of sim.fx) {
      const k = Math.max(0, f.life / f.max); ctx.globalAlpha = k;
      if (f.ring) { ctx.strokeStyle = f.color; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(f.x, f.y, f.r0 + (f.r1 - f.r0) * (1 - k), 0, 6.2832); ctx.stroke(); ctx.lineWidth = 1; }
      else if (!f.text) { ctx.fillStyle = f.color; ctx.fillRect(f.x - 1.5, f.y - 1.5, 3, 3); }
    }
    ctx.restore();
    ctx.font = '700 15px system-ui'; ctx.textAlign = 'center';
    for (const f of sim.fx) if (f.text) { ctx.globalAlpha = Math.min(1, f.life / f.max * 1.5); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y); }
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
  }

  // where you will go: the current state as a soft dotted line; while you hold (slow time) every option is shown
  function drawPreview() {
    if (!preview || sim.status !== 'play') return;
    const age = sim.t - previewAt;   // the paths were worked out a little while ago: start them from the cloud, at the point it has reached by now
    const line = (all, color, alpha, dash, label) => {
      const k = all.findIndex((p) => p.t >= age); if (k < 0) return;
      const pts = [{ x: sim.cx, y: sim.cy }].concat(all.slice(k));
      if (pts.length < 2) return;
      ctx.save(); ctx.strokeStyle = rgba(color, alpha); ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.setLineDash(dash);
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (const p of pts) ctx.lineTo(p.x, p.y); ctx.stroke(); ctx.setLineDash([]);
      const e = pts[pts.length - 1]; ctx.fillStyle = rgba(color, Math.min(1, alpha + 0.3)); ctx.beginPath(); ctx.arc(e.x, e.y, 5, 0, 6.2832); ctx.fill();
      if (label) { ctx.font = '700 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText(label, e.x, e.y - 10); ctx.textAlign = 'left'; }
      ctx.restore();
    };
    line(preview.stay, STATES[sim.state].color, 0.3 + 0.3 * slow, [2, 9], slow > 0.3 ? 'stay' : '');
    if (slow > 0.05) preview.opts.forEach((o) => line(o.pts, STATES[o.state].color, 0.65 * slow, [], o.key.toUpperCase() + ' ' + STATES[o.state].name));
  }
  // The predicted paths are worked out a little at a time: a few steps of each path per frame, within a small time budget, and shown when all are done.
  // (Simulating 4 s ahead for every option in one go took 100–250 ms on the bigger levels: a visible hitch a few times a second.)
  let pjob = null;
  const PRED_SECS = 4, PRED_DT = 1 / 30, PRED_EVERY = 0.15, PRED_BUDGET = 4;   // ms of each frame the preview may use
  function startPreview() {
    const edges = S.availableEdges(sim), ek = S.edgeKeys(sim);
    const mk = (key, edge) => { const c = S.cloneSim(sim); if (edge != null) S.transition(c, edge, false); const pts = [{ x: c.cx, y: c.cy, t: 0 }]; return { key, state: edge != null ? edges[edge] : sim.state, c, pts, t: 0, nx: PRED_EVERY }; };
    pjob = { sim, state: sim.state, at: sim.t, lines: [mk(null, null)].concat(Object.keys(ek).map((k) => mk(k, ek[k]))) };
  }
  function advancePreview() {
    if (!pjob) return;
    if (pjob.sim !== sim || pjob.state !== sim.state) { pjob = null; return; }   // you changed state (or chamber) meanwhile: start again
    const t0 = performance.now();
    for (const L of pjob.lines) {
      while (L.t < PRED_SECS && L.c.status === 'play') {
        S.step(L.c, PRED_DT); L.t += PRED_DT; if (L.t >= L.nx) { L.pts.push({ x: L.c.cx, y: L.c.cy, t: L.t }); L.nx += PRED_EVERY; }
        if (performance.now() - t0 > PRED_BUDGET) return;
      }
    }
    const [st, ...opts] = pjob.lines;
    preview = { stay: st.pts, opts: opts.map((o) => ({ key: o.key, state: o.state, pts: o.pts })) };
    previewAt = pjob.at; pjob = null;
  }
  function refreshPreview() { if (!pjob) startPreview(); }

  // ---- HUD
  const NODE = {}; for (const k of Object.keys(S.LAYOUT)) NODE[k] = [75 + 46 * S.LAYOUT[k][0], 60 + 46 * S.LAYOUT[k][1]];
  function drawGraph(x0, y0, hl) {
    ctx.save(); ctx.translate(x0, y0);
    ctx.fillStyle = 'rgba(10,14,24,0.65)'; roundRect(-12, -12, 174, 144, 10); ctx.fill();
    const cur = sim.state, gr = S.grantable(sim), held = (q) => sim.unlocked.has(q) || (sim.granted && sim.granted.has(q));
    for (const a of Object.keys(STATES)) {
      if (!held(a)) continue;
      for (const b of STATES[a].edges) {
        if (!held(b)) continue;
        const [ax, ay] = NODE[a], [bx, by] = NODE[b], dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d, ox = -uy * 3, oy = ux * 3;
        const sx = ax + ux * 13 + ox, sy = ay + uy * 13 + oy, ex = bx - ux * 14 + ox, ey = by - uy * 14 + oy;
        ctx.strokeStyle = a === cur ? STATES[b].color : 'rgba(150,165,195,0.35)'; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = a === cur ? (hl === b ? 4 : 2) : 1;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - ux * 7 - uy * 4, ey - uy * 7 + ux * 4); ctx.lineTo(ex - ux * 7 + uy * 4, ey - uy * 7 - ux * 4); ctx.closePath(); ctx.fill();
      }
    }
    ctx.lineWidth = 1; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center';
    for (const s of Object.keys(STATES)) {
      if (!held(s) && !gr.has(s)) continue;                                    // only states this level can give you; one a core or cargo would give shows as '?'
      const [x, y] = NODE[s], on = held(s);
      ctx.beginPath(); ctx.arc(x, y, 12, 0, 6.2832);
      ctx.fillStyle = s === cur ? STATES[s].color : '#10141f'; ctx.fill();
      ctx.strokeStyle = on ? STATES[s].color : 'rgba(150,165,195,0.25)'; ctx.lineWidth = hl === s ? 4 : 2; ctx.stroke(); ctx.lineWidth = 1;
      ctx.fillStyle = s === cur ? '#0a0d14' : (on ? STATES[s].color : 'rgba(150,165,195,0.3)'); ctx.fillText(on ? s : '?', x, y + 4);
    }
    const ek = S.edgeKeys(sim), es = S.availableEdges(sim);
    ctx.font = 'bold 11px system-ui';
    for (const k of Object.keys(ek)) {
      const t = es[ek[k]], [ax, ay] = NODE[cur], [bx, by] = NODE[t], mx = (ax + bx) / 2, my = (ay + by) / 2;
      ctx.fillStyle = 'rgba(10,14,24,0.9)'; ctx.beginPath(); ctx.arc(mx, my, 8, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = STATES[t].color; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillText(k.toUpperCase(), mx, my + 4);
    }
    ctx.textAlign = 'left'; ctx.restore();
  }
  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  function drawHUD(t) {
    const st = STATES[sim.state], L = sim.level;
    ctx.font = '600 15px system-ui'; ctx.fillStyle = '#dbe4f5'; const title = '≡ ' + (run ? RUN.zones[run.zi].name + ' · ' + L.name : L.name); ctx.fillText(title, 16, 26);
    const tx0 = 16 + ctx.measureText(title).width + 10;   // the clock goes after the title, however long it is
    ctx.font = '13px system-ui'; ctx.fillStyle = '#9aa7ba'; ctx.fillText(sim.t.toFixed(0) + ' s' + (sim.best ? ' · best ' + sim.best.toFixed(0) + ' s' : ''), tx0, 26);
    ctx.fillStyle = st.color; ctx.fillText(st.name + ' · ' + sim.parts.length + ' particles', 16, 46);
    const need = sim.need || L.needMass || 0, mx = Math.max(30, need * 1.3, (sim.entryMass || L.start.mass) * 1.2);
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(16, 56, 180, 10);
    ctx.fillStyle = st.color; ctx.fillRect(16, 56, 180 * Math.min(1, sim.M / mx), 10);
    if (sim.saved > 0) { ctx.fillStyle = '#6dffb0'; const x0 = 16 + 180 * Math.min(1, sim.M / mx); ctx.fillRect(x0, 56, Math.min(196 - x0, 180 * sim.saved / mx), 10); }
    const lf = sim.lossFlash || 0;
    if (lf > 0) { ctx.fillStyle = 'rgba(255,70,60,' + (0.85 * lf) + ')'; ctx.fillRect(16, 56, 180 * Math.min(1, sim.M / mx), 10); }
    if (need) { ctx.fillStyle = '#6dffb0'; ctx.fillRect(16 + 180 * need / mx - 1, 52, 2, 18); }
    ctx.fillStyle = '#9aa7ba'; ctx.fillText(need ? 'saved ' + sim.saved.toFixed(0) + ' / ' + need : 'mass ' + sim.M.toFixed(1), 204, 66);
    const sk = swipe.on ? swipeKey() : null, es = S.availableEdges(sim), ek = S.edgeKeys(sim);
    drawGraph(W - 162, 12, sk != null ? es[ek[sk]] : null);
    // progress strip: how far up the level you are
    { const y0 = 160, y1 = H - 30, f = (y) => y1 - (y1 - y0) * Math.max(0, Math.min(1, 1 - y / L.size.h)), x = 18;
      ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(x - 2, y0, 4, y1 - y0);
      ctx.fillStyle = 'rgba(80,255,160,0.8)'; ctx.fillRect(x - 6, y0 - 1, 12, 2);
      ctx.fillStyle = st.color; ctx.beginPath(); ctx.arc(x, f(sim.cy), 5, 0, 6.2832); ctx.fill(); }
    if (slow > 0.05) { const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.max(W, H) * 0.8); g.addColorStop(0, 'rgba(120,160,255,0)'); g.addColorStop(1, 'rgba(120,160,255,' + 0.22 * slow + ')'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    if (swipe.on) {                                                         // the swipe itself
      ctx.strokeStyle = sk ? STATES[es[ek[sk]]].color : 'rgba(200,220,255,0.4)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(swipe.x0, swipe.y0); ctx.lineTo(swipe.x, swipe.y); ctx.stroke(); ctx.lineWidth = 1;
      ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.arc(swipe.x0, swipe.y0, 6, 0, 6.2832); ctx.fill();
    }
    const last = sim.toasts[sim.toasts.length - 1];
    if (last && sim.t - last.t < 3.2) {
      ctx.globalAlpha = Math.min(1, (3.2 - (sim.t - last.t)) * 2); ctx.font = '600 15px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff2c8';
      ctx.fillText(last.text, W / 2, W < 600 ? 170 : 70); ctx.textAlign = 'left'; ctx.globalAlpha = 1;
    }
    // the hint: in a box at the top, until a few seconds after your first state change (or 14 s); H shows it again
    if (sim.firstChangeT == null && sim.state !== L.startState) sim.firstChangeT = sim.t;
    const hintEnd = showHint ? Infinity : Math.min(14, sim.firstChangeT != null ? sim.firstChangeT + 3 : 14);
    if (L.hint && sim.t < hintEnd && sim.status === 'play') {
      ctx.globalAlpha = Math.min(1, (hintEnd - sim.t) / 1.5); ctx.font = '13px system-ui';
      const mw = Math.min(W - 210, 520), lines = wrapLines(L.hint, mw), bh = lines.length * 17 + 14, by = W < 600 ? 160 : 84;
      ctx.fillStyle = 'rgba(8,11,18,0.82)'; roundRect(14, by, mw + 20, bh, 8); ctx.fill();
      ctx.fillStyle = '#c3cfe5'; lines.forEach((l, i) => ctx.fillText(l, 24, by + 20 + i * 17)); ctx.globalAlpha = 1;
    }
    if (run) drawRun();
    if (sim.status !== 'play' && !run) {
      ctx.fillStyle = 'rgba(5,8,14,0.6)'; ctx.fillRect(0, 0, W, H); ctx.textAlign = 'center';
      ctx.font = '600 30px system-ui'; ctx.fillStyle = sim.status === 'won' ? '#6dffb0' : '#ff8a7a';
      ctx.fillText(sim.status === 'won' ? 'Level complete' : 'The swarm dissipated', W / 2, H / 2 - 10);
      ctx.font = '15px system-ui'; ctx.fillStyle = '#c8d3e8';
      ctx.fillText(sim.status === 'won' ? 'Mass ' + sim.M.toFixed(1) + ' · ' + sim.t.toFixed(1) + ' s' + (sim.newBest ? ' · new best!' : sim.best ? ' · best ' + sim.best.toFixed(1) + ' s' : '') + ' — tap or press N to play again' : 'Tap or press R to try again', W / 2, H / 2 + 22);
      ctx.textAlign = 'left';
    }
  }
  // the run: what the Conductor says (a box at the top, one line at a time), the read-out panel while stragglers come in, and the end screens
  function drawRun() {
    const L = sim.level, lines = L.lines || [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]; if (run.said[i] != null) continue;
      if ((l.t != null && sim.t >= l.t) || (l.at === 'ready' && sim.ready)) run.said[i] = sim.t;
    }
    let cur = null, ct = -1; for (const k of Object.keys(run.said)) if (run.said[k] > ct) { ct = run.said[k]; cur = lines[k]; }
    if (cur && sim.t - ct < 6.5 && sim.status === 'play') {
      ctx.globalAlpha = Math.min(1, (6.5 - (sim.t - ct)) / 1.2, (sim.t - ct) * 4); ctx.font = '14px system-ui';
      const mw = Math.min(W - 40, 560), ls = wrapLines(cur.text, mw), bh = ls.length * 19 + 34, bx = (W - mw - 24) / 2, by = W < 600 ? 150 : 76;
      ctx.fillStyle = 'rgba(14,8,22,0.88)'; roundRect(bx, by, mw + 24, bh, 10); ctx.fill(); ctx.strokeStyle = 'rgba(214,140,255,0.55)'; ctx.stroke();
      ctx.fillStyle = '#d68cff'; ctx.font = '700 11px system-ui'; ctx.fillText('THE CONDUCTOR', bx + 12, by + 17);
      ctx.fillStyle = '#efe6ff'; ctx.font = '14px system-ui'; ls.forEach((t, i) => ctx.fillText(t, bx + 12, by + 36 + i * 19)); ctx.globalAlpha = 1;
    }
    if (sim.ready && sim.status === 'play') {                     // the read-out is open: how many are in, how many are on their way
      const left = sim.parts.length, age = sim.t - sim.readyT, str = left ? left + ' still on their way' : 'everyone is in';
      const txt = 'Read-out: ' + sim.saved.toFixed(0) + ' in · ' + str + ' · tap to go on' + (left ? ' (' + Math.max(0, Math.ceil(12 - age)) + ')' : '');
      ctx.font = '600 14px system-ui'; const tw = ctx.measureText(txt).width + 28, bx = (W - tw) / 2, by = H - 150;
      ctx.fillStyle = 'rgba(8,20,16,0.88)'; roundRect(bx, by, tw, 34, 17); ctx.fill(); ctx.strokeStyle = 'rgba(109,255,176,0.6)'; ctx.stroke();
      ctx.fillStyle = '#bfffe0'; ctx.textAlign = 'center'; ctx.fillText(txt, W / 2, by + 22); ctx.textAlign = 'left';
    }
    if (sim.status === 'dead' || run.done) {
      ctx.fillStyle = 'rgba(5,8,14,0.7)'; ctx.fillRect(0, 0, W, H); ctx.textAlign = 'center';
      ctx.font = '600 28px system-ui'; ctx.fillStyle = run.done ? '#6dffb0' : '#ff8a7a';
      ctx.fillText(run.done ? 'End of the Circuit, for now' : 'Reclaimed', W / 2, H / 2 - 14);
      ctx.font = '15px system-ui'; ctx.fillStyle = '#c8d3e8';
      const msg = run.done ? run.chambers + ' chambers · ' + run.done.mass.toFixed(0) + ' quanta left · ' + run.done.t.toFixed(0) + ' s — tap to run again' : 'Too few of you reached the read-out. Tap to try ' + sim.level.name + ' again.';
      wrapLines(msg, Math.min(W - 40, 520)).forEach((ln, i) => ctx.fillText(ln, W / 2, H / 2 + 18 + i * 21));
      ctx.textAlign = 'left';
    }
  }
  function wrapLines(text, maxW) {
    const out = []; let line = '';
    for (const w of text.split(' ')) { const test = line ? line + ' ' + w : w; if (ctx.measureText(test).width > maxW && line) { out.push(line); line = w; } else line = test; }
    if (line) out.push(line); return out;
  }
  function wrap(text, x, y, maxW, lh) {
    const words = text.split(' '); let line = ''; const lines = [];
    for (const w of words) { const test = line ? line + ' ' + w : w; if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test; }
    lines.push(line);
    lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh - (lines.length - 1) * lh));
  }

  // ------------------------------------------------------------------ main loop
  let prev = performance.now(), acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - prev) / 1000); prev = now;
    const deciding = (swipe.on || keys.has('shift')) && sim.status === 'play';
    slow += ((deciding ? 1 : 0) - slow) * Math.min(1, dt * 10);
    const tr = run && run.transit;
    if (tr && !menu) { tr.t += dt; if (tr.t >= tr.dur) tr.go(); }
    if (!menu && !(run && run.transit)) intro += dt;
    const ease = Math.min(1, intro / INTRO), introK = 0.3 + 0.7 * ease * ease;      // every level starts slowly and comes up to speed: time to look around
    acc += menu || (run && run.transit) ? 0 : dt * (1 - 0.85 * slow) * introK;                                        // slow motion while you decide
    while (acc >= 1 / 60) { for (const p of sim.parts) { p.px = p.x; p.py = p.y; } for (const o of sim.objs) { o.px = o.x; o.py = o.y; } S.step(sim, 1 / 60); if (AU) AU.drain(sim); else sim.events.length = 0; if (ghost) { if (ghost.tracer) ghost.step(1 / 60, sim); else { const gt = {}; for (const w of sim.walls) if (w.gate) gt[w.gate] = !!w.open; ghost.step(1 / 60, gt); } } acc -= 1 / 60; }
    if (sim.status === 'play' && (!preview || sim.t - previewAt > (deciding ? 0.12 : 0.5))) refreshPreview();
    advancePreview();
    if (run && sim.ready && sim.status === 'play') {               // the read-out goes on by itself once nobody else is coming (or after a while)
      const age = sim.t - sim.readyT, left = sim.parts.length, strays = sim.parts.filter((p) => p.stray).length;
      if ((left === 0 && age > 1.5) || age > 12 || (left === strays && age > 4)) goOn();   // at least a moment to look at what comes next
    }
    buildButtons();
    if (sim.status === 'won' && !sim.recorded && !run) {
      sim.recorded = true;
      if (!sim.best || sim.t < sim.best) { sim.newBest = true; sim.best = sim.t; writeBest(levelIndex, sim.t); } else sim.newBest = false;
    }
    // near the read-out the view widens and leans towards the next chamber, so you see where you are going before you get there
    let near = 0;
    if (run && run.next) { const g = sim.level.zones.find((z) => z.kind === 'goal' && !z.to); if (g) near = Math.max(0, Math.min(1, 1 - (Math.hypot(sim.cx - (g.x + g.w / 2), sim.cy - (g.y + g.h / 2)) - 150) / 450)); }
    if (run && (run.transit || (sim.ready && run.next))) near = 1;
    zoom += ((1 - 0.25 * near) - zoom) * Math.min(1, dt * 2.5);
    const sc = scale * zoom, L = sim.level, vw = W / sc, vh = H / sc;
    let tx = vw >= L.size.w ? L.size.w / 2 : Math.max(vw / 2, Math.min(L.size.w - vw / 2, sim.cx + sim.vx * 0.35));   // lean ahead, whichever way the water takes you
    let ty = vh >= L.size.h ? L.size.h / 2 : Math.max(vh / 2, Math.min(L.size.h - vh / 2, sim.cy + sim.vy * 0.35));
    if (run && run.transit) { const p = pathAt(run.transit.pts, run.transit.t / run.transit.dur); tx = p[0]; ty = p[1]; }   // follow the swarm down the channel
    else if (run && run.next && near > 0) { const N = run.next, nl = N.sim.level, k = 0.55 * near; tx += (nl.start.x + N.ox - tx) * k; ty += (nl.start.y + N.oy - ty) * k; }   // nearly there: look at what comes next
    cam.x += (tx - cam.x) * Math.min(1, dt * 5); cam.y += (ty - cam.y) * Math.min(1, dt * 5);

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = '#05070c'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(sc, sc); ctx.translate(-cam.x, -cam.y);
    // draw between the last two physics steps (physics runs at 60 Hz; screens at 90, 120 or 144 Hz would otherwise see the swarm stutter)
    const al = Math.max(0, Math.min(1, acc * 60)), moved = [];
    for (const b of sim.parts.concat(sim.objs)) if (b.px != null) { moved.push(b, b.x, b.y); b.x = b.px + (b.x - b.px) * al; b.y = b.py + (b.y - b.py) * al; }
    drawNext(sim.t);
    try { drawWorld(sim.t); } finally { for (let i = 0; i < moved.length; i += 3) { moved[i].x = moved[i + 1]; moved[i].y = moved[i + 2]; } }
    drawTransit();
    ctx.restore();
    drawHUD(sim.t);
    if (ghost && ghostsOn && ghost.won + ghost.cycled > 0) { ctx.font = '12px system-ui'; ctx.fillStyle = 'rgba(160,175,205,0.7)'; ctx.fillText('the flow: ' + ghost.won + ' got through, ' + ghost.cycled + ' went round again', 16, H - 48); }
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.font = '10px system-ui'; ctx.fillStyle = 'rgba(154,167,186,0.45)'; ctx.textAlign = 'right'; if (newer) ctx.fillStyle = 'rgba(109,255,176,0.9)'; ctx.fillText(newer ? 'v' + Q.version + ' · ' + newer + ' is out (Esc)' : 'v' + (Q.version || '?'), W - 8, H - 6); checkUpdate(); ctx.textAlign = 'left';
    if (menu) drawMenu();
    ui.style.visibility = menu ? 'hidden' : '';
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.quantaDebug = { get sim() { return sim; }, get newer() { return newer; }, checkUpdate: () => { checkedAt = -1e9; checkUpdate(); }, startLevel, S };
})();
