/* Quanta — browser front end: input, camera, rendering, HUD. All rules live in sim.js. */
(function () {
  'use strict';
  const Q = window.Quanta, S = Q.sim, levels = Q.levels, STATES = S.STATES;
  const builtinCount = levels.length;
  // levels made in the editor (stored in this browser) follow the built-in ones
  try { for (const sp of JSON.parse(localStorage.getItem('quanta.custom') || '[]')) { try { levels.push(Q.builder.compile(sp)); } catch (e) { /* skip a broken level */ } } } catch (e) { /* storage unavailable */ }
  const canvas = document.getElementById('c'), ctx = canvas.getContext('2d');
  const ui = document.getElementById('ui');

  let W = 0, H = 0, DPR = 1, scale = 1;
  var sim = null;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2); W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    updateScale();
  }
  // scrolling levels are a fixed-width column; free-roaming ones show more of the world
  function updateScale() {
    const sc = sim && sim.scroll;
    scale = sc ? Math.max(0.45, Math.min(1.4, Math.min(W / 700, H / 760))) : Math.max(0.55, Math.min(1.3, Math.min(W / 1100, H / 720)));
  }
  window.addEventListener('resize', resize); resize();

  // ------------------------------------------------------------------ game state
  let levelIndex = 0, cam = { x: 0, y: 0 }, uiKey = '', shake = 0;
  const keys = new Set();
  const joy = { id: null, ox: 0, oy: 0, x: 0, y: 0, active: false };
  const mouse = { x: 0, y: 0, has: false };
  let relax = false; try { relax = localStorage.getItem('quanta.relax') === '1'; } catch (err) { /* ignore */ }
  let pullHold = 0, aimAngle = 0;          // aim angle: radians clockwise from straight up (scrolling levels)
  let lastDir = { x: 1, y: 0 };

  function bestKey(i) { return 'quanta.best.' + i; }
  function readBest(i) { try { const v = parseFloat(localStorage.getItem(bestKey(i))); return v > 0 ? v : null; } catch (e) { return null; } }
  function writeBest(i, t) { try { localStorage.setItem(bestKey(i), String(t)); } catch (e) { /* storage unavailable */ } }

  // In scrolling levels the swarm sits about 70% of the way down the screen; the sweep edge is usually below the screen.
  const SWARM_AT = 0.7;
  function headStart() { return sim.level.size.h - sim.level.start.y; }
  function viewSpan() { return headStart() + (SWARM_AT) * (H / scale); }               // world distance from the sweep edge to the top of the screen
  function scrollCamY() { const vh = H / scale; return Math.max(vh / 2, sim.bottom - headStart() - (SWARM_AT - 0.5) * vh); }
  function keyHint() { const el = document.getElementById('keys'); if (!el) return; const t = ' · Esc back to the editor'; el.textContent = el.textContent.replace(t, '') + (levelIndex >= builtinCount ? t : ''); }
  function startLevel(i) {
    levelIndex = (i + levels.length) % levels.length; keyHint();
    sim = S.createSim(levels[levelIndex], (Math.random() * 1e9) | 0);
    updateScale(); sim.view = viewSpan(); sim.scrollScale = relax ? 0.5 : 1; aimAngle = 0;
    cam.x = sim.scroll ? sim.level.size.w / 2 : sim.cx; cam.y = sim.scroll ? scrollCamY() : sim.cy; uiKey = ''; shake = 0; sim.best = readBest(levelIndex);
    try { history.replaceState(null, '', '?level=' + (levelIndex + 1)); } catch (e) { /* file:// */ }
  }
  const q = new URLSearchParams(location.search);
  startLevel(Math.max(0, (parseInt(q.get('level') || '1', 10) || 1) - 1));
  resize();

  // ------------------------------------------------------------------ input
  function worldFromScreen(sx, sy) { return { x: (sx - W / 2) / scale + cam.x, y: (sy - H / 2) / scale + cam.y }; }

  function doEject(dx, dy) {
    if (!dx && !dy) { dx = lastDir.x; dy = lastDir.y; }
    if (S.eject(sim, dx, dy)) shake = 2;
  }
  function ejectToward(sx, sy) { const w = worldFromScreen(sx, sy); doEject(w.x - sim.cx, w.y - sim.cy); }
  function advance() { if (sim.status === 'won') startLevel(levelIndex + 1); else if (sim.status === 'dead') startLevel(levelIndex); }

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    keys.add(k);
    if (k === 'w' || k === 'a' || k === 's' || k === 'd') { const i = S.edgeKeys(sim)[k]; if (i != null) S.transition(sim, i); }
    else if (k === ' ') { e.preventDefault(); doEject(aimVec().x, aimVec().y); }
    else if (k === 'r') startLevel(levelIndex);
    else if (k === 'escape' || k === 'l') { if (levelIndex >= builtinCount) { e.preventDefault(); location.href = 'editor.html?edit=' + (levelIndex - builtinCount); } }
    else if (k === 'm') { relax = !relax; try { localStorage.setItem('quanta.relax', relax ? '1' : '0'); } catch (err) { /* ignore */ } sim.scrollScale = relax ? 0.5 : 1; }
    else if (k === 'n' || k === 'enter') advance();
    else if (k === ']') startLevel(levelIndex + 1);
    else if (k === '[') startLevel(levelIndex - 1);
    if (k.startsWith('arrow')) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  function aimVec() {
    if (sim.scroll) return { x: Math.sin(aimAngle), y: -Math.cos(aimAngle) };   // the aim follows Q / E, not the pointer
    if (mouse.has) { const w = worldFromScreen(mouse.x, mouse.y); return { x: w.x - sim.cx, y: w.y - sim.cy }; }
    return { x: sim.input.x || lastDir.x, y: sim.input.y || lastDir.y };
  }

  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; mouse.has = true; } updateJoy(e); });
  canvas.addEventListener('pointerdown', (e) => {
    if (sim.status !== 'play') { advance(); return; }
    if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; mouse.has = true; ejectToward(e.clientX, e.clientY); return; }
    if (e.clientX < W * 0.5 && joy.id === null) {
      joy.id = e.pointerId; joy.active = true; joy.ox = joy.x = e.clientX; joy.oy = joy.y = e.clientY;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    } else ejectToward(e.clientX, e.clientY);
  });
  function updateJoy(e) { if (joy.id === e.pointerId) { joy.x = e.clientX; joy.y = e.clientY; } }
  function endJoy(e) { if (joy.id === e.pointerId) { joy.id = null; joy.active = false; } }
  canvas.addEventListener('pointerup', endJoy); canvas.addEventListener('pointercancel', endJoy);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  function readInput() {
    let x = 0, y = 0;
    if (keys.has('arrowleft')) x -= 1;
    if (keys.has('arrowright')) x += 1;
    if (keys.has('arrowup')) y -= 1;
    if (keys.has('arrowdown')) y += 1;
    if (joy.active) { const dx = joy.x - joy.ox, dy = joy.y - joy.oy, d = Math.hypot(dx, dy); if (d > 8) { const m = Math.min(1, d / 60); x = dx / d * m; y = dy / d * m; } }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    let pull = ((keys.has('shift') || pullHold > 0) ? 1 : 0) - ((keys.has('z') || keys.has('control') || pullHold < 0) ? 1 : 0);
    if (sim.drive) { pull = Math.max(-1, Math.min(1, pull - y)); y = 0; }          // forward is automatic: up pulls the swarm together, down lets it spread
    sim.input.x = x; sim.input.y = y; sim.input.pull = pull;
    if (l > 0.2 && !sim.drive) lastDir = { x: x / l, y: y / l };
  }
  function buildButtons() {
    const edges = S.availableEdges(sim);
    const key = sim.state + '|' + edges.join('') + '|' + levelIndex;
    if (key === uiKey) return; uiKey = key;
    ui.innerHTML = '';
    edges.forEach((s, i) => {
      const b = document.createElement('button');
      const kk = Object.entries(S.edgeKeys(sim)).find(([, ix]) => ix === i);
      b.textContent = (kk ? kk[0].toUpperCase() : i + 1) + ' · ' + STATES[s].name;
      b.style.borderColor = STATES[s].color; b.style.color = STATES[s].color;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); S.transition(sim, i); });
      ui.appendChild(b);
    });
    for (const [label, v] of [['Spread', -1], ['Pull', 1]]) {
      const pb = document.createElement('button'); pb.textContent = label; pb.className = 'eject';
      pb.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); pullHold = v; });
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) pb.addEventListener(ev, () => { if (pullHold === v) pullHold = 0; });
      ui.appendChild(pb);
    }
    const eb = document.createElement('button');
    eb.textContent = 'Eject';
    eb.className = 'eject';
    eb.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); doEject(aimVec().x, aimVec().y); });
    ui.appendChild(eb);
  }

  // ------------------------------------------------------------------ rendering
  const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  function mix(c1, c2, t) { const a = hex(c1), b = hex(c2); return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' + Math.round(a[1] + (b[1] - a[1]) * t) + ',' + Math.round(a[2] + (b[2] - a[2]) * t) + ')'; }
  const rgba = (c, a) => { const h = hex(c); return 'rgba(' + h[0] + ',' + h[1] + ',' + h[2] + ',' + a + ')'; };
  const qColor = (q) => (q > 0 ? '#ff6a55' : q < 0 ? '#4aa3ff' : '#9aa7ba');

  function drawWorld(t) {
    const L = sim.level;
    // background grid
    ctx.fillStyle = '#080b12'; ctx.fillRect(-100, -100, L.size.w + 200, L.size.h + 200);
    ctx.strokeStyle = 'rgba(120,150,210,0.06)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 0; x <= L.size.w; x += 100) { ctx.moveTo(x, 0); ctx.lineTo(x, L.size.h); }
    for (let y = 0; y <= L.size.h; y += 100) { ctx.moveTo(0, y); ctx.lineTo(L.size.w, y); }
    ctx.stroke();

    for (const z of sim.zones) {
      if (z.kind === 'hot' || z.kind === 'cold') {
        const hot = z.kind === 'hot', c = hot ? '255,120,40' : '80,170,255';
        const g = ctx.createLinearGradient(0, z.y, 0, z.y + z.h); g.addColorStop(0, 'rgba(' + c + ',0.05)'); g.addColorStop(0.5, 'rgba(' + c + ',0.20)'); g.addColorStop(1, 'rgba(' + c + ',0.05)');
        ctx.fillStyle = g; ctx.fillRect(z.x, z.y, z.w, z.h);
        ctx.strokeStyle = 'rgba(' + c + ',0.5)'; ctx.setLineDash([8, 8]); ctx.strokeRect(z.x, z.y, z.w, z.h); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(' + c + ',0.8)'; ctx.font = '12px system-ui'; ctx.fillText(hot ? 'FURNACE' : 'COLD', z.x + 10, z.y + 18);
      } else if (z.kind === 'force') {
        const c = STATES[z.to].color, pulse = 0.5 + 0.5 * Math.sin(t * 3);
        ctx.fillStyle = rgba(c, 0.07 + 0.05 * pulse); ctx.fillRect(z.x, z.y, z.w, z.h);
        ctx.strokeStyle = rgba(c, 0.55); ctx.setLineDash([3, 7]); ctx.strokeRect(z.x, z.y, z.w, z.h); ctx.setLineDash([]);
        ctx.fillStyle = rgba(c, 0.9); ctx.font = '600 12px system-ui'; ctx.fillText('FIELD · you become ' + STATES[z.to].name, z.x + 10, z.y + Math.min(z.h - 10, Math.max(18, z.h / 2)));
      } else if (z.kind === 'goal') {
        const pulse = 0.5 + 0.5 * Math.sin(t * 2.5);
        ctx.fillStyle = 'rgba(80,255,160,' + (0.10 + 0.08 * pulse) + ')'; ctx.fillRect(z.x, z.y, z.w, z.h);
        ctx.strokeStyle = 'rgba(80,255,160,0.8)'; ctx.lineWidth = 2; ctx.strokeRect(z.x, z.y, z.w, z.h); ctx.lineWidth = 1;
        ctx.fillStyle = 'rgba(120,255,190,0.9)'; ctx.font = '13px system-ui';
        ctx.fillText('EXIT' + (L.needMass ? ' · mass ' + L.needMass : ''), z.x + 10, z.y + 20);
      }
    }
    for (const g of sim.wells) {
      const gr = ctx.createRadialGradient(g.x, g.y, 4, g.x, g.y, 190);
      gr.addColorStop(0, 'rgba(0,0,0,0.9)'); gr.addColorStop(0.15, 'rgba(120,90,255,0.35)'); gr.addColorStop(1, 'rgba(120,90,255,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(g.x, g.y, 190, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(170,140,255,0.5)'; ctx.beginPath(); ctx.arc(g.x, g.y, 18 + 3 * Math.sin(t * 3), 0, 6.2832); ctx.stroke();
    }
    for (const w of sim.walls) {
      if (w.dead) continue;
      if (w.kind === 'membrane' && w.filter.kind === 'fits') {
        const tinyHole = w.filter.value <= 5.5, col = tinyHole ? '#ffb347' : '#9ec5ff', pulse = 0.5 + 0.5 * Math.sin(t * 3 + w.x * 0.05);
        ctx.fillStyle = rgba(col, 0.25 + 0.2 * pulse); ctx.fillRect(w.x - 3, w.y - 2, w.w + 6, 34);
        ctx.fillStyle = rgba(col, 0.9); ctx.fillRect(w.x, w.y + 24, w.w, 2);
        const key = Math.round(w.y) + (tinyHole ? 't' : 'm');
        if (!sim._holeLabels) sim._holeLabels = {};
        if (sim._holeLabels[key] === undefined || Math.abs(sim._holeLabels[key] - w.x) < 1) {
          sim._holeLabels[key] = w.x; ctx.font = '700 11px system-ui'; ctx.textAlign = 'center';
          ctx.fillText(tinyHole ? 'TINY' : 'MEDIUM', w.x + w.w / 2, w.y + 48); ctx.textAlign = 'left';
        }
        continue;
      }
      if (w.kind === 'membrane') {
        const f = w.filter, blk = f.mode === 'block';
        const col = { plus: '#ff6a55', minus: '#4aa3ff', charged: '#e8eefc', heavy: '#b48cff', tiny: '#ffb347' }[f.kind];
        const word = { plus: '+', minus: '−', charged: 'CHARGED', heavy: 'HEAVY', tiny: 'TINY' }[f.kind];
        const shimmer = 0.5 + 0.5 * Math.sin(t * 3 + w.y * 0.02), fl = w.flash || 0;
        ctx.fillStyle = rgba(col, (blk ? 0.10 : 0.16) + 0.10 * shimmer + 0.35 * fl); ctx.fillRect(w.x, w.y, w.w, w.h);
        ctx.save(); ctx.beginPath(); ctx.rect(w.x, w.y, w.w, w.h); ctx.clip(); ctx.strokeStyle = rgba(col, 0.5 + 0.4 * fl); ctx.beginPath();
        for (let k = -w.h; k < w.h + w.w; k += blk ? 10 : 18) { ctx.moveTo(w.x + k, w.y); ctx.lineTo(w.x + k + (blk ? w.h : 0), w.y + w.h); if (!blk) { ctx.moveTo(w.x + k + w.w, w.y); ctx.lineTo(w.x + k + w.w, w.y + w.h); } }
        ctx.stroke(); ctx.restore();
        ctx.strokeStyle = rgba(col, 0.9); ctx.lineWidth = 2; ctx.setLineDash(blk ? [] : [6, 5]); ctx.strokeRect(w.x, w.y, w.w, w.h); ctx.setLineDash([]); ctx.lineWidth = 1;
        ctx.fillStyle = rgba(col, 0.95); ctx.font = '700 12px system-ui'; ctx.textAlign = 'center';
        ctx.fillText(blk ? 'NO ' + word : word + ' ONLY', w.x + w.w / 2, w.y - 10); ctx.textAlign = 'left';
      } else if (w.kind === 'ice') {
        const k = 1 - Math.min(1, w.heat / w.cap);
        ctx.fillStyle = 'rgba(150,230,255,' + (0.18 + 0.3 * k) + ')'; ctx.fillRect(w.x, w.y, w.w, w.h);
        ctx.strokeStyle = 'rgba(190,240,255,' + (0.4 + 0.5 * k) + ')'; ctx.strokeRect(w.x, w.y, w.w, w.h);
      } else if (w.q) {
        const c = w.q > 0 ? '255,106,85' : '74,163,255';
        ctx.save(); ctx.shadowColor = 'rgba(' + c + ',0.9)'; ctx.shadowBlur = 30; ctx.fillStyle = 'rgba(' + c + ',0.35)'; ctx.fillRect(w.x, w.y, w.w, w.h); ctx.restore();
        ctx.strokeStyle = 'rgba(' + c + ',0.9)'; ctx.strokeRect(w.x, w.y, w.w, w.h);
        ctx.fillStyle = 'rgba(' + c + ',0.9)'; ctx.font = 'bold 14px system-ui';
        const n = Math.max(1, Math.floor(Math.max(w.w, w.h) / 70));
        for (let i = 0; i < n; i++) {
          const fx = w.w > w.h ? w.x + (i + 0.5) * w.w / n : w.x + w.w / 2, fy = w.w > w.h ? w.y + w.h / 2 : w.y + (i + 0.5) * w.h / n;
          ctx.fillText(w.q > 0 ? '+' : '−', fx - 4, fy + 5);
        }
      } else {
        ctx.fillStyle = '#161c2b'; ctx.fillRect(w.x, w.y, w.w, w.h);
        ctx.strokeStyle = '#2f3b58'; ctx.strokeRect(w.x, w.y, w.w, w.h);
      }
    }
    // free objects
    for (const o of sim.objs) {
      if (o.kind === 'mote') {
        ctx.fillStyle = 'rgba(205,214,228,0.75)'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 6.2832); ctx.fill();
      } else if (o.kind === 'rock') {
        ctx.fillStyle = '#222a3c'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 6.2832); ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = qColor(o.q); ctx.stroke(); ctx.lineWidth = 1;
        glyph(o, o.q, o.r * 0.7);
      } else if (o.kind === 'drifter') {
        const c = qColor(o.q);
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = c; ctx.globalAlpha = 0.25;
        ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 2, 0, 6.2832); ctx.fill(); ctx.restore();
        ctx.fillStyle = '#10141f'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 6.2832); ctx.fill();
        ctx.lineWidth = 2.5; ctx.strokeStyle = c; ctx.stroke(); ctx.lineWidth = 1;
        glyph(o, o.q, o.r * 1.1);
      } else if (o.kind === 'bolt') {
        const c = o.q > 0 ? '#ff6a55' : o.q < 0 ? '#4aa3ff' : '#f4f4ff';
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = c; ctx.globalAlpha = o.q ? 0.45 : 0.7;
        ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 3, 0, 6.2832); ctx.fill(); ctx.restore();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.8, 0, 6.2832); ctx.fill();
      } else if (o.kind === 'turret') {
        const live = Math.abs(o.q) >= 0.5, c = live ? qColor(o.q) : '#5a6478', ang = Math.atan2(sim.cy - o.y, sim.cx - o.x);
        ctx.save(); ctx.translate(o.x, o.y);
        if (live) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = c; ctx.globalAlpha = 0.2 + 0.1 * Math.sin(t * 5); ctx.beginPath(); ctx.arc(0, 0, o.r * 2.2, 0, 6.2832); ctx.fill(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
        ctx.rotate(ang); ctx.fillStyle = '#10141f'; ctx.strokeStyle = c; ctx.lineWidth = 2.5;
        ctx.fillRect(0, -4, o.r + 8, 8); ctx.strokeRect(0, -4, o.r + 8, 8);
        ctx.beginPath(); ctx.arc(0, 0, o.r, 0, 6.2832); ctx.fill(); ctx.stroke(); ctx.restore(); ctx.lineWidth = 1;
        if (live) glyph(o, o.q, o.r * 0.9);
      } else if (o.kind === 'shot') {
        const c = STATES[sim.state].color;
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = c; ctx.globalAlpha = 0.35;
        ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 2.2, 0, 6.2832); ctx.fill(); ctx.restore();
        ctx.fillStyle = o.q ? qColor(o.q) : '#fff'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 6.2832); ctx.fill();
      }
    }
    // the swarm
    const st = STATES[sim.state], heat = Math.min(1, sim.T / 110);
    const col = mix(st.color, '#fff2c8', heat * 0.8), jit = sim.T / 28;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const p of sim.parts) {
      const r = S.rad(p.m), jx = (Math.random() - 0.5) * jit, jy = (Math.random() - 0.5) * jit;
      ctx.globalAlpha = 0.16 + 0.14 * heat; ctx.fillStyle = p.oc || col; ctx.beginPath(); ctx.arc(p.x + jx, p.y + jy, r * 2.3, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
    for (const p of sim.parts) {
      ctx.fillStyle = p.oc || col;
      const r = S.rad(p.m); ctx.beginPath(); ctx.arc(p.x + (Math.random() - 0.5) * jit, p.y + (Math.random() - 0.5) * jit, r, 0, 6.2832); ctx.fill();
    }
    if (sim.state === 'P' || sim.state === 'M') {
      ctx.fillStyle = 'rgba(10,12,20,0.75)'; ctx.font = 'bold 9px system-ui';
      for (const p of sim.parts) if (p.m >= 0.9) ctx.fillText(p.q > 0 ? '+' : '−', p.x - 2.5, p.y + 3);
    }
    // aim line: which particle leaves and in which direction
    if (sim.status === 'play' && sim.M >= 6 && sim.parts.length) {
      const a = aimVec(), l = Math.hypot(a.x, a.y) || 1, ax = a.x / l, ay = a.y / l;
      let best = null, bs = -Infinity;
      for (const p of sim.parts) { const sc = (p.x - sim.cx) * ax + (p.y - sim.cy) * ay; if (sc > bs) { bs = sc; best = p; } }
      const r0 = S.rad(best.m) + 6, ready = sim.cd <= 0;
      ctx.save(); ctx.strokeStyle = 'rgba(220,235,255,' + (ready ? 0.55 : 0.18) + ')'; ctx.setLineDash([3, 7]); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(best.x + ax * r0, best.y + ay * r0); ctx.lineTo(best.x + ax * (r0 + 120), best.y + ay * (r0 + 120)); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(best.x, best.y, S.rad(best.m) + 3, 0, 6.2832); ctx.stroke(); ctx.restore();
    }
    // sparks
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const f of sim.fx) {
      const k = Math.max(0, f.life / f.max); ctx.globalAlpha = k;
      if (f.ring) { ctx.strokeStyle = f.color; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(f.x, f.y, f.r0 + (f.r1 - f.r0) * (1 - k), 0, 6.2832); ctx.stroke(); ctx.lineWidth = 1; }
      else if (f.track) { ctx.strokeStyle = f.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x1, f.y1); ctx.stroke(); ctx.lineWidth = 1; }
      else if (f.streak) { ctx.strokeStyle = f.color; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(f.x - f.vx * 0.09, f.y - f.vy * 0.09); ctx.lineTo(f.x, f.y); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(f.x, f.y, 2.2, 0, 6.2832); ctx.fill(); ctx.lineWidth = 1; }
      else if (!f.text) { ctx.fillStyle = f.color; ctx.fillRect(f.x - 1.5, f.y - 1.5, 3, 3); }
    }
    ctx.restore();
    ctx.font = '700 15px system-ui'; ctx.textAlign = 'center';
    for (const f of sim.fx) if (f.text) { ctx.globalAlpha = Math.min(1, f.life / f.max * 1.5); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y); }
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
    if (sim.scroll) drawSweep(t);
  }
  // the rising edge that sweeps away everything below it
  function drawSweep(t) {
    const L = sim.level, b = sim.bottom, near = Math.max(0, 1 - (b - sim.cy) / 260), pulse = 0.5 + 0.5 * Math.sin(t * 6);
    const g = ctx.createLinearGradient(0, b - 90, 0, b);
    g.addColorStop(0, 'rgba(201,160,255,0)'); g.addColorStop(1, 'rgba(201,160,255,' + (0.25 + 0.3 * near * (0.6 + 0.4 * pulse)) + ')');
    ctx.fillStyle = g; ctx.fillRect(-100, b - 90, L.size.w + 200, 90);
    ctx.fillStyle = 'rgba(8,4,18,0.94)'; ctx.fillRect(-100, b, L.size.w + 200, 600);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(201,160,255,' + (0.7 + 0.3 * near) + ')'; ctx.lineWidth = 3; ctx.shadowColor = '#c9a0ff'; ctx.shadowBlur = 18;
    ctx.beginPath(); ctx.moveTo(-100, b); ctx.lineTo(L.size.w + 100, b); ctx.stroke(); ctx.restore(); ctx.lineWidth = 1;
  }
  function glyph(o, qv, size) {
    if (!qv) return; ctx.fillStyle = qColor(qv); ctx.font = 'bold ' + Math.round(size * 1.4) + 'px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(qv > 0 ? '+' : '−', o.x, o.y + size * 0.5); ctx.textAlign = 'left';
  }

  // ---- HUD
  const NODE = {}; for (const k of Object.keys(S.LAYOUT)) NODE[k] = [75 + 46 * S.LAYOUT[k][0], 60 + 46 * S.LAYOUT[k][1]];
  function drawGraph(x0, y0) {
    ctx.save(); ctx.translate(x0, y0);
    ctx.fillStyle = 'rgba(10,14,24,0.65)'; roundRect(-12, -12, 174, 144, 10); ctx.fill();
    const cur = sim.state;
    for (const a of Object.keys(STATES)) {
      if (!sim.unlocked.has(a)) continue;
      for (const b of STATES[a].edges) {
        if (!sim.unlocked.has(b)) continue;
        const [ax, ay] = NODE[a], [bx, by] = NODE[b], dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d, ox = -uy * 3, oy = ux * 3;
        const sx = ax + ux * 13 + ox, sy = ay + uy * 13 + oy, ex = bx - ux * 14 + ox, ey = by - uy * 14 + oy;
        ctx.strokeStyle = a === cur ? STATES[b].color : 'rgba(150,165,195,0.35)'; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = a === cur ? 2 : 1;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - ux * 7 - uy * 4, ey - uy * 7 + ux * 4); ctx.lineTo(ex - ux * 7 + uy * 4, ey - uy * 7 - ux * 4); ctx.closePath(); ctx.fill();
      }
    }
    ctx.lineWidth = 1; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center';
    for (const s of Object.keys(STATES)) {
      const [x, y] = NODE[s], on = sim.unlocked.has(s);
      ctx.beginPath(); ctx.arc(x, y, 12, 0, 6.2832);
      ctx.fillStyle = s === cur ? STATES[s].color : '#10141f'; ctx.fill();
      ctx.strokeStyle = on ? STATES[s].color : 'rgba(150,165,195,0.25)'; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
      ctx.fillStyle = s === cur ? '#0a0d14' : (on ? STATES[s].color : 'rgba(150,165,195,0.3)'); ctx.fillText(on ? s : '?', x, y + 4);
    }
    // the key for each available transition, halfway along its arrow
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
    ctx.font = '600 15px system-ui'; ctx.fillStyle = '#dbe4f5'; ctx.fillText(L.name, 16, 26);
    ctx.font = '13px system-ui'; ctx.fillStyle = '#9aa7ba'; ctx.fillText(sim.t.toFixed(0) + ' s' + (sim.best ? ' · best ' + sim.best.toFixed(0) + ' s' : ''), 204, 26);
    if (sim.scroll) { ctx.font = '12px system-ui'; ctx.fillStyle = relax ? '#7fe0b0' : '#ffb347'; ctx.fillText(relax ? 'RELAX · M for challenge' : 'CHALLENGE · M for relax', 204, 46); }
    ctx.font = '13px system-ui'; ctx.fillStyle = st.color; ctx.fillText(st.name + ' · ' + sim.parts.length + ' particles', 16, 46);
    // mass bar
    const need = L.needMass || 0, mx = Math.max(30, need * 1.3, L.start.mass * 1.5);
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(16, 56, 180, 10);
    ctx.fillStyle = st.color; ctx.fillRect(16, 56, 180 * Math.min(1, sim.M / mx), 10);
    const lf = sim.lossFlash || 0;
    if (lf > 0) { ctx.fillStyle = 'rgba(255,70,60,' + (0.85 * lf) + ')'; ctx.fillRect(16, 56, 180 * Math.min(1, sim.M / mx), 10); ctx.strokeStyle = 'rgba(255,90,80,' + lf + ')'; ctx.strokeRect(15, 55, 182, 12); }
    if (need) { ctx.fillStyle = '#6dffb0'; ctx.fillRect(16 + 180 * need / mx - 1, 52, 2, 18); }
    ctx.fillStyle = '#9aa7ba'; ctx.fillText('mass ' + sim.M.toFixed(1), 204, 66);
    // temperature gauge with the state's comfort band
    const tm = 120, gx = 16, gy = 82;
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(gx, gy, 180, 10);
    const lo = Math.max(st.band[0], L.freezeMin || 0);
    ctx.fillStyle = 'rgba(120,255,170,0.25)'; ctx.fillRect(gx + 180 * lo / tm, gy, 180 * (Math.min(st.band[1], tm) - lo) / tm, 10);
    if (L.freezeMin) { ctx.fillStyle = '#6fb6ff'; ctx.fillRect(gx + 180 * L.freezeMin / tm - 1, gy - 3, 2, 16); }
    const hot = sim.T > st.band[1] || sim.T < st.band[0];
    ctx.fillStyle = hot ? '#ff5a4a' : '#ffcf7a'; ctx.fillRect(gx + 180 * Math.min(1, sim.T / tm) - 2, gy - 3, 4, 16);
    ctx.fillStyle = '#9aa7ba'; ctx.fillText('heat ' + Math.round(sim.T), 204, 92);
    drawGraph(W - 162, 12);
    if (sim.scroll && sim.status === 'play') {                               // the sweep edge is below the screen: warn when it closes in
      const d = sim.bottom - sim.cy, a = Math.max(0, Math.min(0.85, 1 - (d - 90) / 230)) * (0.7 + 0.3 * Math.sin(t * 8));
      if (a > 0.02 && (sim.bottom - cam.y) * scale + H / 2 > H) { const g = ctx.createLinearGradient(0, H - 70, 0, H); g.addColorStop(0, 'rgba(201,160,255,0)'); g.addColorStop(1, 'rgba(201,160,255,' + a + ')'); ctx.fillStyle = g; ctx.fillRect(0, H - 70, W, 70); }
    }
    if (sim.scroll) {
      const y0 = 160, y1 = H - 30, f = (y) => y1 - (y1 - y0) * Math.max(0, Math.min(1, 1 - y / L.size.h)), x = W - 18;
      ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(x - 2, y0, 4, y1 - y0);
      ctx.fillStyle = 'rgba(201,160,255,0.7)'; ctx.fillRect(x - 2, f(sim.bottom), 4, y1 - f(sim.bottom));
      ctx.fillStyle = 'rgba(80,255,160,0.8)'; ctx.fillRect(x - 6, y0 - 1, 12, 2);
      ctx.fillStyle = STATES[sim.state].color; ctx.beginPath(); ctx.arc(x, f(sim.cy), 5, 0, 6.2832); ctx.fill();
    }
    if ((sim.lossFlash || 0) > 0.25 && sim.status === 'play') {
      const a = Math.min(0.45, (sim.lossFlash - 0.25) * 0.6), g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.max(W, H) * 0.75);
      g.addColorStop(0, 'rgba(255,60,50,0)'); g.addColorStop(1, 'rgba(255,60,50,' + a + ')'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    if (L.freezeMin && sim.T < L.freezeMin && sim.status === 'play') {
      const a = Math.min(0.4, (L.freezeMin - sim.T) / L.freezeMin * 0.5) * (0.75 + 0.25 * Math.sin(t * 4));
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7);
      g.addColorStop(0, 'rgba(80,160,255,0)'); g.addColorStop(1, 'rgba(80,160,255,' + a + ')');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }

    // toast
    const last = sim.toasts[sim.toasts.length - 1];
    if (last && sim.t - last.t < 3.2) {
      ctx.globalAlpha = Math.min(1, (3.2 - (sim.t - last.t)) * 2); ctx.font = '600 15px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff2c8';
      ctx.fillText(last.text, W / 2, W < 600 ? 170 : 70); ctx.textAlign = 'left'; ctx.globalAlpha = 1;
    }
    // hint (first seconds of each level)
    if (sim.t < 20 && sim.status === 'play') {
      ctx.globalAlpha = Math.min(1, (20 - sim.t) / 4); ctx.font = '13px system-ui'; ctx.fillStyle = '#b9c6de';
      wrap(L.hint, 16, H - (W < 600 ? 230 : 120), Math.min(W - 32, 560), 18); ctx.globalAlpha = 1;
    }
    // joystick
    if (joy.active) {
      ctx.strokeStyle = 'rgba(200,220,255,0.35)'; ctx.beginPath(); ctx.arc(joy.ox, joy.oy, 50, 0, 6.2832); ctx.stroke();
      ctx.fillStyle = 'rgba(200,220,255,0.35)'; const dx = joy.x - joy.ox, dy = joy.y - joy.oy, d = Math.hypot(dx, dy), m = Math.min(1, d / 50);
      ctx.beginPath(); ctx.arc(joy.ox + (d ? dx / d * m * 50 : 0), joy.oy + (d ? dy / d * m * 50 : 0), 22, 0, 6.2832); ctx.fill();
    }
    // end overlays
    if (sim.status !== 'play') {
      ctx.fillStyle = 'rgba(5,8,14,0.6)'; ctx.fillRect(0, 0, W, H); ctx.textAlign = 'center';
      ctx.font = '600 30px system-ui'; ctx.fillStyle = sim.status === 'won' ? '#6dffb0' : '#ff8a7a';
      ctx.fillText(sim.status === 'won' ? 'Level complete' : 'The swarm dissipated', W / 2, H / 2 - 10);
      ctx.font = '15px system-ui'; ctx.fillStyle = '#c8d3e8';
      ctx.fillText(sim.status === 'won' ? 'Mass ' + sim.M.toFixed(1) + ' · ' + sim.t.toFixed(0) + ' s' + (sim.newBest ? ' · new best!' : sim.best ? ' · best ' + sim.best.toFixed(0) + ' s' : '') + ' — press N or tap for the next level' : 'Press R or tap to try again', W / 2, H / 2 + 22);
      ctx.textAlign = 'left';
    }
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
    const dt = Math.min(0.1, (now - prev) / 1000); prev = now; acc += dt;
    if (sim.scroll) { aimAngle += ((keys.has('e') ? 1 : 0) - (keys.has('q') ? 1 : 0)) * 2.4 * dt; aimAngle = Math.max(-1.3, Math.min(1.3, aimAngle)); }
    readInput();
    sim.view = viewSpan();
    while (acc >= 1 / 60) { S.step(sim, 1 / 60); acc -= 1 / 60; }
    buildButtons();
    if (sim.status === 'won' && !sim.recorded) {
      sim.recorded = true;
      if (!sim.best || sim.t < sim.best) { sim.newBest = !!sim.best || true; sim.best = sim.t; writeBest(levelIndex, sim.t); } else sim.newBest = false;
    }

    // camera follows the swarm; the view is centred when the level is smaller than the screen
    const L = sim.level, vw = W / scale, vh = H / scale;
    if (sim.scroll) { cam.x = L.size.w / 2; cam.y = scrollCamY(); }
    const tx = vw >= L.size.w ? L.size.w / 2 : Math.max(vw / 2, Math.min(L.size.w - vw / 2, sim.cx));
    const ty = vh >= L.size.h ? L.size.h / 2 : Math.max(vh / 2, Math.min(L.size.h - vh / 2, sim.cy));
    if (!sim.scroll) { cam.x += (tx - cam.x) * Math.min(1, dt * 6); cam.y += (ty - cam.y) * Math.min(1, dt * 6); }
    shake *= 0.85;

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = '#05070c'; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(W / 2 + (Math.random() - 0.5) * shake, H / 2 + (Math.random() - 0.5) * shake); ctx.scale(scale, scale); ctx.translate(-cam.x, -cam.y);
    drawWorld(sim.t);
    ctx.restore();
    drawHUD(sim.t);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // for debugging and automated checks
  window.quantaDebug = { get sim() { return sim; }, startLevel, S };
})();
