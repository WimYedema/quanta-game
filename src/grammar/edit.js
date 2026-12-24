/* Quanta — editing operations on walls and flows, without the DOM (used by editor.js, tested in tests/test_grammar.js).
 * They keep every stretch at its angle and never turn one round; an operation that cannot do so returns null. */
(function (root) {
  'use strict';
  const G = root.QuantaGrammar || (typeof require !== 'undefined' ? require('./geometry.js') : null);
  const C = G.C, { sub, add, mul, len, unit, rnorm, cross, dot } = G.v;
  const r6 = (p) => p.map((x) => { const y = Math.round(x * 1e6) / 1e6, h = Math.round(y * 6) / 6; return Math.abs(y - h) < 2e-6 ? h : y; });   // the half grid and the thirds stay exact
  const same = (p, q) => len(sub(p, q)) < 1e-6;
  const ok45 = (a, b) => { const d = sub(b, a); if (len(d) < 1e-6) return false; const k = Math.atan2(d[1], d[0]) / (Math.PI / 4); return Math.abs(k - Math.round(k)) < 1e-5; };
  const meetLines = (p, u, q, w) => { const cr = cross(u, w); return Math.abs(cr) < 1e-6 ? null : add(p, mul(u, cross(sub(q, p), w) / cr)); };
  const E = G.edit = { r6, ok45 };

  // the shortest a stretch may get: room for the corners at its two ends (½g if it has none)
  function minLen(pts, corners, i) {
    let m = 0;
    for (const k of [i, i + 1]) if (k > 0 && k < pts.length - 1) { const t = G.turnAt(pts, k); if (Math.abs(t) > 1e-6) m += G.cornerLeg(t, (corners || [])[k - 1]); }
    return Math.max(0.5, m);
  }
  // stretches may not turn round, nor get shorter than their corners need (unless they already were and did not get worse)
  function fits(from, to, corners) {
    for (let i = 0; i < from.length - 1; i++) {
      const a = sub(from[i + 1], from[i]), b = sub(to[i + 1], to[i]), L = len(b);
      if (dot(a, b) <= 0 || Math.abs(cross(unit(a), unit(b))) > 1e-5) return false;
      if (L < minLen(from, corners, i) - 1e-6 && L < len(a) - 1e-6) return false;
    }
    return true;
  }

  /* Move stretch i (pts[i] → pts[i + 1]) a distance t across itself (+ = to its right). The stretches beside it keep their
   * angle and grow or shrink. A stretch beside it in the same line (after adding a point) gets a 45° piece in between:
   * then the result has more points. Returns { pts, added: [indexes of new points] } or null. */
  E.moveStretch = (pts, corners, i, t) => {
    if (Math.abs(t) < 1e-9) return { pts: pts.map((p) => p.slice()), added: [] };
    const u = unit(sub(pts[i + 1], pts[i])), by = mul(rnorm(u), t), P = pts.map((p) => p.slice()), jog = [false, false];
    for (const e of [0, 1]) {
      const k = i + e, nb = e ? i + 2 : i - 1;
      if (nb < 0 || nb >= pts.length) { P[k] = add(pts[k], by); continue; }
      const X = meetLines(pts[nb], unit(sub(pts[k], pts[nb])), add(pts[k], by), u);
      if (X) P[k] = X; else { jog[e] = true; P[k] = add(add(pts[k], by), mul(u, e ? -Math.abs(t) : Math.abs(t))); }
    }
    if (!jog[0] && !jog[1]) return fits(pts, P, corners) ? { pts: P.map(r6), added: [] } : null;
    // with a jog: check the moved stretch, the new diagonals and the other neighbours by hand
    const leg = 2 * C.CH * Math.tan(Math.PI / 8);
    if (Math.abs(t) * Math.SQRT2 < leg || dot(sub(P[i + 1], P[i]), u) < (jog[0] && jog[1] ? leg : leg / 2 + 0.5)) return null;
    for (const [e, a, b] of [[0, i - 1, i], [1, i + 1, i + 2]]) if (!jog[e] && a >= 0 && b < pts.length && (dot(sub(P[b], P[a]), sub(pts[b], pts[a])) <= 0 || len(sub(P[b], P[a])) < 0.5)) return null;
    const out = [], added = [];
    P.forEach((p, k) => {
      if (jog[0] && k === i) { out.push(pts[i].slice()); added.push(out.length); }
      out.push(p);
      if (jog[1] && k === i + 1) { added.push(out.length); out.push(pts[i + 1].slice()); }
    });
    return { pts: out.map(r6), added };
  };
  // the step that keeps the points on a grid of q while a stretch moves across itself
  E.stretchStep = (pts, i, q) => {
    const diag = (k) => { const d = sub(pts[k + 1], pts[k]); return Math.abs(d[0]) > 1e-6 && Math.abs(d[1]) > 1e-6; };
    if (!diag(i)) return q;
    return i > 0 && i < pts.length - 2 && !diag(i - 1) && !diag(i + 1) ? q / Math.SQRT2 : q * Math.SQRT2;
  };
  // drag: the allowed move nearest to t, looking back toward where it started
  E.dragStretch = (pts, corners, i, t, q) => {
    const st = E.stretchStep(pts, i, q);
    for (let k = Math.round(t / st); k; k -= Math.sign(k)) { const r = E.moveStretch(pts, corners, i, k * st); if (r) return Object.assign(r, { t: k * st }); }
    return Object.assign(E.moveStretch(pts, corners, i, 0), { t: 0 });
  };

  /* Put the end of a polyline (0 = start, 1 = end) at a point: its last stretch grows or shrinks, and moves across itself if
   * need be. slide: allow a wall of one stretch to move across as a whole. Returns points or null. */
  E.placeEnd = (pts, corners, end, to, slide = false) => {
    const k = end ? pts.length - 1 : 0, i = end ? pts.length - 2 : 0, u = unit(sub(pts[i + 1], pts[i])), t = dot(sub(to, pts[k]), rnorm(u));
    let P = pts.map((p) => p.slice());
    if (Math.abs(t) > 1e-6) {
      if (pts.length < 3) { if (!slide) return null; P = pts.map((p) => add(p, mul(rnorm(u), t))); }
      else {                                                     // the corner before it slides along the stretch before
        const j = end ? pts.length - 2 : 1, nb = end ? j - 1 : j + 1, X = meetLines(pts[nb], unit(sub(pts[j], pts[nb])), to, u); if (!X) return null; P[j] = X;
      }
    }
    P[k] = to.slice();
    return fits(pts, P, corners) ? P.map(r6) : null;
  };

  // ------------------------------------------------------------------ what is attached to what
  const slab = (w, i) => { const a = w.pts[i], b = w.pts[i + 1], d = unit(sub(b, a)); return { a, d, L: len(sub(b, a)), n: mul(rnorm(d), w.side || 1), w: G.wallWeight(w.weight) }; };
  /* Everything that touches wall w or checkpoint w: ends of other walls (on its ends, along it, or at an opening), and the
   * grates and observers set in it. Taken before a drag, so they can follow. */
  E.attached = (floor, w) => {
    const out = [];
    if (w.type === 'checkpoint') { for (const j of E.jambs(w)) for (const o of floor.walls) for (const end of [0, 1]) if (same(G.wallEnd(o, end), j)) out.push({ kind: 'jamb', o, end, off: sub(j, [w.x, w.y]) }); return out; }
    for (const o of floor.walls || []) if (o !== w && o.pts.length > 1) for (const end of [0, 1]) {
      const p = G.wallEnd(o, end), e = [0, 1].find((k) => same(G.wallEnd(w, k), p));
      if (e != null) { out.push({ kind: 'end', o, end, e }); continue; }
      for (let i = 0; i < w.pts.length - 1; i++) { const s = slab(w, i), rel = sub(p, s.a), al = dot(rel, s.d), dp = dot(rel, s.n); if (al > -1e-6 && al < s.L + 1e-6 && dp > -1e-6 && dp < s.w + 1e-6) { out.push({ kind: 'side', o, end, seg: i, dp }); break; } }
    }
    for (const it of floor.items || []) {
      const c = it.type === 'grate' ? [(G.grateRect(it)[0] + G.grateRect(it)[2]) / 2, (G.grateRect(it)[1] + G.grateRect(it)[3]) / 2] : it.type === 'observer' ? [it.x, it.y] : null; if (!c) continue;
      for (let i = 0; i < w.pts.length - 1; i++) { const s = slab(w, i), rel = sub(c, s.a), al = dot(rel, s.d), dp = dot(rel, s.n); if (al > -1e-6 && al < s.L + 1e-6 && dp > -1e-6 && dp < s.w + 1e-6) { out.push({ kind: 'item', o: it, seg: i, x: it.x, y: it.y }); break; } }
    }
    return out;
  };
  /* After w changed from `before` (its points then) to w.pts: bring what was attached along, and what is attached to that in
   * turn. floor0 is the floor as it was; the walls and items of `floor` are changed in place. An end that cannot follow at its
   * angle stays where it is. segMap(i): where stretch i went, if points were added. */
  E.follow = (floor, floor0, id, segMap = (i) => i) => {
    const get = (fl, i) => fl.walls.find((x) => x.id === i) || fl.items.find((x) => x.id === i), queue = [id], done = new Set([id]);
    while (queue.length) {
      const w = get(floor, queue[0]), w0 = get(floor0, queue[0]), first = queue.shift() === id, map = first ? segMap : (i) => i;
      for (const at of E.attached(floor0, w0)) {
        const o = get(floor, at.o.id); if (!o) continue;
        if (at.kind === 'item') {
          const s0 = slab(w0, at.seg), s = slab(w, map(at.seg)), whole = w.pts.length === w0.pts.length && w.pts.every((p, k) => len(sub(sub(p, w0.pts[k]), sub(w.pts[0], w0.pts[0]))) < 1e-6);
          const by = whole ? sub(w.pts[0], w0.pts[0]) : mul(s0.n, dot(sub(s.a, s0.a), s0.n)), q = r6([at.x + by[0], at.y + by[1]]); o.x = q[0]; o.y = q[1]; continue;
        }
        if (done.has(o.id)) continue;
        let to;
        if (at.kind === 'jamb') to = add([w.x, w.y], at.off);
        else if (at.kind === 'end') to = G.wallEnd(w, at.e);
        else {                                                   // slide along its own direction to the moved side
          const s = slab(w, map(at.seg)), p = G.wallEnd(o, at.end), k = at.end ? o.pts.length - 2 : 0;
          to = meetLines(p, unit(sub(o.pts[k + 1], o.pts[k])), add(s.a, mul(s.n, at.dp)), s.d);
          if (to) { const al = dot(sub(to, s.a), s.d); if (al < -1e-6 || al > s.L + 1e-6) to = null; }
        }
        if (!to || same(to, G.wallEnd(o, at.end))) continue;
        const o0 = get(floor0, o.id), free = !floor0.walls.some((x) => x.id !== o.id && x.id !== w.id && [0, 1].some((e) => same(G.wallEnd(x, e), G.wallEnd(o0, at.end ? 0 : 1))));
        const P = E.placeEnd(o.pts, o.corners, at.end, r6(to), free);
        if (P) { o.pts = P; if (!queue.includes(o.id)) queue.push(o.id); }
      }
      done.add(w.id);
    }
  };

  // ------------------------------------------------------------------ connection points
  // the two sides of each opening of a checkpoint, where a channel's faces arrive
  E.jambs = (cp) => { const r = (cp.d || 12) / 2, h = (cp.entry || 3) / 2, out = []; for (const e of cp.entries || []) { const a = e * Math.PI / 180, u = [Math.cos(a), Math.sin(a)], n = [-u[1], u[0]]; for (const k of [-h, h]) out.push(r6([cp.x + u[0] * r + n[0] * k, cp.y + u[1] * r + n[1] * k])); } return out; };
  // where a wall's end can connect: ends of walls and sides of checkpoint openings; except: { id, end } being moved
  E.wallPoints = (floor, except = {}) => {
    const out = [];
    for (const w of floor.walls || []) if (w.pts.length > 1) for (const end of [0, 1]) if (w.id !== except.id) out.push({ p: G.wallEnd(w, end), kind: 'end', id: w.id, end });
    for (const it of floor.items || []) if (it.type === 'checkpoint') for (const p of E.jambs(it)) out.push({ p, kind: 'opening', id: it.id });
    return out;
  };
  // from `from` toward p (a point at 45° steps from it): the nearest side of a wall that line meets within tol of p
  E.sideOn = (floor, from, p, tol, exceptId) => {
    const u = unit(sub(p, from)); let best = null;
    for (const w of floor.walls || []) if (w.id !== exceptId) for (let i = 0; i < w.pts.length - 1; i++) {
      const s = slab(w, i); if (s.L < 1e-6) continue;
      for (const off of [0, s.w]) { const X = meetLines(from, u, add(s.a, mul(s.n, off)), s.d); if (!X) continue; const al = dot(sub(X, s.a), s.d), d = len(sub(X, p)); if (al > -1e-6 && al < s.L + 1e-6 && dot(sub(X, from), u) > 0.4 && d <= tol && (!best || d < best.d)) best = { p: r6(X), kind: 'side', id: w.id, d }; }
    }
    return best;
  };
  // a grate placed near p: into the nearest straight wall, taking its direction and weight. Returns fields for the item, or null
  E.grateOn = (floor, p, L, q = 0.5, tol = 0.8) => {
    let best = null;
    for (const w of floor.walls || []) for (let i = 0; i < w.pts.length - 1; i++) {
      const s = slab(w, i), vert = Math.abs(s.d[0]) < 1e-6, hor = Math.abs(s.d[1]) < 1e-6; if ((!vert && !hor) || s.w < 0.5) continue;
      const leg = (k) => (k > 0 && k < w.pts.length - 1 ? G.cornerLeg(G.turnAt(w.pts, k), (w.corners || [])[k - 1]) : 0), lo = leg(i), hi = s.L - leg(i + 1); if (hi - lo < L - 1e-6) continue;
      const rel = sub(p, s.a), al = dot(rel, s.d), dp = dot(rel, s.n), off = Math.max(0, -dp, dp - s.w); if (off > tol || al < -tol || al > s.L + tol || (best && off >= best.off)) continue;
      const k = vert ? 1 : 0, A = s.a[k], sg = Math.sign(s.d[k]), g0 = sg > 0 ? A + lo : A - hi, g1 = sg > 0 ? A + hi : A - lo, at = Math.max(Math.ceil(g0 / q - 1e-6) * q, Math.min(Math.floor((g1 - L) / q + 1e-6) * q, Math.round((p[k] - L / 2) / q) * q));
      if (at < g0 - 1e-6) continue;
      const c = [s.a[1 - k], add(s.a, mul(s.n, s.w))[1 - k]];
      best = { off, id: w.id, set: vert ? { dir: 'v', x: Math.min(...c), y: at, depth: s.w } : { dir: 'h', x: at, y: Math.max(...c), depth: s.w } };
    }
    return best;
  };
  // an observer near p: onto the nearest wall face, looking away from the wall
  E.observerOn = (floor, p, q = 0.5, tol = 0.8) => {
    let best = null;
    for (const w of floor.walls || []) for (let i = 0; i < w.pts.length - 1; i++) {
      const s = slab(w, i), rel = sub(p, s.a), st = Math.abs(s.d[0] * s.d[1]) > 1e-6 ? q * Math.SQRT2 : q, dp = Math.abs(dot(rel, s.n)), al = Math.round(dot(rel, s.d) / st) * st;
      if (dp > tol || al < 0.5 || al > s.L - 0.5 || (best && dp >= best.off)) continue;
      const X = r6(add(s.a, mul(s.d, al))); best = { off: dp, id: w.id, x: X[0], y: X[1], dir: (Math.round(Math.atan2(-s.n[1], -s.n[0]) * 180 / Math.PI) + 360) % 360 };
    }
    return best;
  };
  // a flow's end near a drain or source: the band's middle runs to its centre. seg: { a, b, side, w }, arriving at b
  E.flowEndOn = (floor, seg, p, tol = 1) => {
    const n = mul(rnorm(unit(sub(seg.b, seg.a))), seg.side || 1); let best = null;
    for (const it of floor.items || []) if (it.type === 'drain' || it.type === 'source') { const d = Math.max(0, len(sub([it.x, it.y], p)) - (it.d || 3) / 2); if (d <= tol && (!best || d < best.d)) best = { d, id: it.id, p: r6(sub([it.x, it.y], mul(n, seg.w / 2))) }; }
    return best;
  };

  // ------------------------------------------------------------------ points, and joining walls
  // where a new point may go on a polyline near p: { seg, p } on the grid, clear of the ends
  E.pointOn = (pts, p, q) => {
    let best = null;
    for (let i = 0; i < pts.length - 1; i++) {
      const d = unit(sub(pts[i + 1], pts[i])), L = len(sub(pts[i + 1], pts[i])), st = Math.abs(d[0] * d[1]) > 1e-6 ? q * Math.SQRT2 : q, al = Math.max(st, Math.min(L - st, Math.round(dot(sub(p, pts[i]), d) / st) * st));
      if (L < 2 * st - 1e-6) continue;
      const X = add(pts[i], mul(d, al)), D = len(sub(X, p)); if (!best || D < best.D) best = { D, seg: i, p: r6(X) };
    }
    return best;
  };
  /* Take point i out. An end: its stretch goes. A corner: straight across if that keeps to 45°, else the stretches on either
   * side of the next (or previous) one are run on until they meet. Returns { pts, removed: [first index, count] } or null. */
  E.removePoint = (pts, i) => {
    const n = pts.length; if (n < 3) return null;
    if (i === 0) return { pts: pts.slice(1), removed: [0, 1] };
    if (i === n - 1) return { pts: pts.slice(0, -1), removed: [n - 1, 1] };
    const soft = (P) => P.every((_, k) => k === 0 || k === P.length - 1 || Math.abs(G.turnAt(P, k)) < Math.PI / 2 + 0.01);
    const cut = pts.slice(0, i).concat(pts.slice(i + 1)); if (ok45(pts[i - 1], pts[i + 1]) && soft(cut)) return { pts: cut, removed: [i, 1] };
    for (const [a, b] of [[i, i + 1], [i - 1, i]]) {
      if (a < 1 || b > n - 2) continue;
      const u = unit(sub(pts[a], pts[a - 1])), w = unit(sub(pts[b + 1], pts[b])), X = meetLines(pts[a - 1], u, pts[b + 1], w);
      if (!X || dot(sub(X, pts[a - 1]), u) < 0.5 || dot(sub(pts[b + 1], X), w) < 0.5) continue;
      const P = pts.slice(0, a).concat([r6(X)], pts.slice(b + 1)); if (soft(P)) return { pts: P, removed: [b, 1] };
    }
    return null;
  };
  // make one wall of two that meet at an end. Returns { wall } (keeping a's id) or { why }
  E.joinWalls = (a, ea, b, eb) => {
    const A = ea ? a : G.reverseWall(a), B = eb ? G.reverseWall(b) : b;
    if (!same(A.pts[A.pts.length - 1], B.pts[0])) return { why: 'they do not touch' };
    if ((A.side || 1) !== (B.side || 1)) return { why: 'their backs are on opposite sides' };
    if (G.wallWeight(A.weight) !== G.wallWeight(B.weight)) return { why: 'their weights differ' };
    if ((A.chamber || '') !== (B.chamber || '')) return { why: 'their chamber groups differ' };
    const pts = A.pts.concat(B.pts.slice(1)), k = A.pts.length - 1, turn = Math.abs(G.turnAt(pts, k)); if (turn > Math.PI / 2 + 0.01) return { why: 'they meet at a sharp angle' };
    const fill = (w) => w.pts.slice(2).map((_, i) => (w.corners || [])[i] || { R: 2, face: 'R', back: 'S' });
    const mid = turn < 1e-6 ? [] : [Object.assign({ R: 2, face: 'R', back: 'S' }, B.joinStart, A.joinEnd)];
    if (!mid.length) pts.splice(k, 1);
    const wall = Object.assign({}, A, { pts, corners: fill(A).concat(mid, fill(B)) }); delete wall.joinEnd; delete wall.joinStart;
    if (A.joinStart) wall.joinStart = A.joinStart; if (B.joinEnd) wall.joinEnd = B.joinEnd;
    return { wall };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = G;
})(typeof window !== 'undefined' ? window : globalThis);
