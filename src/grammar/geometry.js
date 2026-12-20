/* Quanta — the visual grammar's geometry. Everything is measured in grid units (g); the renderer scales.
 * Shared by the editor, the rule checker and the docs. Works in the browser (window.QuantaGrammar) and in node.
 *
 * A wall is a polyline: its face lies on the line, its back is `weight` away on `side` (+1 right, -1 left, y down).
 * At every interior vertex a corner says how the face and the back turn: R (round, centred inside the turn),
 * S (45° slant) or C (cove: a quarter circle the wrong way, centred on the corner). Face and back always differ.
 * A flow is a band along a polyline: its inner edge on the line, its outer edge `width` away on `side`,
 * one width per segment, in a conduit: a gap and a thin wall on each side, open where it acts.
 */
(function (root) {
  'use strict';
  const G = root.QuantaGrammar = root.QuantaGrammar || {};

  const C = {
    GAP: 1 / 3,                  // between a wall and a flow, always
    CTW: 1 / 3,                  // a conduit's thin wall
    CH: 2,                       // the slant's leg
    COVE: 2,                     // a cove's radius
    WEIGHTS: { razor: 0.1, thin: 1 / 3, std: 1, heavy: 2 },
    RADII: [2, 4, 8],            // allowed arc radii
    FLOW_WIDTHS: [0.5, 1, 2],    // allowed flow widths
    CHANNEL: { min: 3, max: 8, chamber: 12 },
    RAZOR_MAX: 4,                // longest razor stretch
    PER_ANCHOR: 3,               // elements on one anchor point
    ANCHOR: 1.5,                 // elements closer than this share an anchor
    COL: { ink: '#16130F', paper: '#EEE5D3', P: '#1F4FD8', M: '#E2571E', dense: '#5B544C', third: '#C4A600', system: '#7B2D9B', help: '#8C95A3' },
  };
  G.C = C;

  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, k) => [a[0] * k, a[1] * k];
  const len = (a) => Math.hypot(a[0], a[1]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
  const rnorm = (u) => [-u[1], u[0]];              // right-hand normal (y down)
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0], dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  G.v = { sub, add, mul, len, unit, rnorm, cross, dot };

  // offset a polyline by one distance per segment (+ = right); corners sit where the offset lines meet
  function offset(V, ds) {
    const n = V.length - 1, seg = (i) => unit(sub(V[i + 1], V[i]));
    return V.map((p, i) => {
      if (i === 0) return add(p, mul(rnorm(seg(0)), ds[0]));
      if (i === n) return add(p, mul(rnorm(seg(n - 1)), ds[n - 1]));
      const a = seg(i - 1), b = seg(i), P1 = add(p, mul(rnorm(a), ds[i - 1])), P2 = add(p, mul(rnorm(b), ds[i])), cr = cross(a, b);
      if (Math.abs(cr) < 1e-9) return P1;
      return add(P1, mul(a, cross(sub(P2, P1), b) / cr));
    });
  }
  G.offset = offset;

  // the turn at vertex i (radians, + = clockwise on screen)
  function turnAt(V, i) { const a = unit(sub(V[i], V[i - 1])), b = unit(sub(V[i + 1], V[i])); return Math.atan2(cross(a, b), dot(a, b)); }
  G.turnAt = turnAt;

  /* One edge of a wall or flow: the polyline offset by d (number, or one per segment) on `side`,
   * with each corner treated by letter(corner, i): 'R' | 'S' | 'C' | 'N' (plain mitre). */
  function edge(V, corners, side, d, letter) {
    const ds = Array.isArray(d) ? d : V.slice(1).map(() => d);
    const E = offset(V, ds.map((x) => side * x)), out = [E[0]], s0 = [0], s1 = [];
    for (let i = 1; i < E.length - 1; i++) {
      const at = out.length; s1.push(at); edgeCorner(i); s0.push(out.length - 1);
    }
    out.push(E[E.length - 1]); s1.push(out.length - 1);
    out.straight = s0.map((a, i) => [a, s1[i]]);   // per segment: [first, last] index of its straight part
    return out;
    function edgeCorner(i) {
      const c = corners[i - 1] || { R: 4 }, a = unit(sub(E[i], E[i - 1])), b = unit(sub(E[i + 1], E[i])), turn = Math.atan2(cross(a, b), dot(a, b));
      const L = letter(c, i - 1);
      if (L === 'N' || Math.abs(turn) < 1e-4) { out.push(E[i]); return; }
      if (L === 'C') {
        const rc = c.C || C.COVE, a0 = Math.atan2(-a[1], -a[0]); let dl = Math.atan2(b[1], b[0]) - a0;
        while (dl > Math.PI) dl -= 2 * Math.PI; while (dl < -Math.PI) dl += 2 * Math.PI;
        for (let k = 0; k <= 12; k++) { const ang = a0 + dl * k / 12; out.push([E[i][0] + rc * Math.cos(ang), E[i][1] + rc * Math.sin(ang)]); }
        return;
      }
      const inner = Math.sign(turn) === side, dm = (ds[i - 1] + ds[i]) / 2;
      let round = L === 'R', r = inner ? c.R - dm : c.R + dm;
      if (round && r <= 0.02) round = false;     // a round that collapses becomes a slant: never a square corner
      const t = round ? r * Math.tan(Math.abs(turn) / 2) : C.CH * Math.tan(Math.abs(turn) / 2);
      const A = sub(E[i], mul(a, t)), B = add(E[i], mul(b, t));
      if (round) {
        const nrm = mul(rnorm(a), Math.sign(turn)), Cc = add(A, mul(nrm, r)), a0 = Math.atan2(A[1] - Cc[1], A[0] - Cc[0]), n = Math.max(4, Math.round(Math.abs(turn) * r * 4));
        for (let k = 0; k <= n; k++) { const ang = a0 + turn * k / n; out.push([Cc[0] + r * Math.cos(ang), Cc[1] + r * Math.sin(ang)]); }
      } else out.push(A, B);
    }
  }
  G.edge = edge;

  /* A polyline moved a distance d to its right (+) or left (-), as a true offset: every piece keeps its distance,
   * so a thin skin keeps its thickness through rounds and slants. Pieces that turn back (an arc tighter than d) drop out. */
  function offsetLine(P, d) {
    const Q = P.filter((p, i) => i === 0 || len(sub(p, P[i - 1])) > 1e-6);
    if (Q.length < 2) return Q.slice();
    let S = Q.slice(1).map((p, i) => { const u = unit(sub(p, Q[i])), n = mul(rnorm(u), d); return { a: add(Q[i], n), b: add(p, n), u }; });
    const meet = (s, t) => { const cr = cross(s.u, t.u); return Math.abs(cr) < 1e-9 ? s.b : add(s.a, mul(s.u, cross(sub(t.a, s.a), t.u) / cr)); };
    for (let guard = 0; guard < 4 * S.length; guard++) {
      const J = S.slice(1).map((t, k) => meet(S[k], t)), pts = [S[0].a, ...J, S[S.length - 1].b];
      const bad = S.findIndex((sg, k) => S.length > 2 && k > 0 && k < S.length - 1 && dot(sub(pts[k + 1], pts[k]), sg.u) < -1e-9);
      if (bad < 0) return pts;
      S.splice(bad, 1);
    }
    return [S[0].a, ...S.slice(1).map((t, k) => meet(S[k], t)), S[S.length - 1].b];
  }
  G.offsetLine = offsetLine;

  const ring = (A, B) => A.concat(B.slice().reverse());   // two edges → one closed outline

  // a wall: face on the line, back `weight` away on `side`
  G.wallWeight = (w) => (typeof w === 'number' ? w : C.WEIGHTS[w] ?? 1);
  G.wallShape = (wall) => {
    const V = wall.pts, cs = wall.corners || [], side = wall.side || 1, w = G.wallWeight(wall.weight);
    return ring(edge(V, cs, side, 0, (c) => c.face || 'R'), edge(V, cs, side, w, (c) => c.back || 'S'));
  };
  G.wallFace = (wall) => edge(wall.pts, wall.corners || [], wall.side || 1, 0, (c) => c.face || 'R');

  // a flow: band, plus conduit skins on runs of segments where they are wanted
  G.flowWidths = (flow) => flow.pts.slice(1).map((_, i) => (flow.widths && flow.widths[i] != null ? flow.widths[i] : 1));
  G.flowShape = (flow) => {
    const V = flow.pts, cs = flow.corners || [], side = flow.side || 1, ws = G.flowWidths(flow);
    return ring(edge(V, cs, side, 0, (c) => c.inner || 'R'), edge(V, cs, side, ws, (c) => c.outer || 'S'));
  };
  /* Polyline helpers for cutting a skin: positions are arc lengths along the line. */
  const plLen = (Q) => Q.slice(1).reduce((L, q, i) => L + len(sub(q, Q[i])), 0);
  const plAt = (Q, s) => { for (let i = 1; i < Q.length; i++) { const L = len(sub(Q[i], Q[i - 1])); if (s <= L || i === Q.length - 1) return add(Q[i - 1], mul(sub(Q[i], Q[i - 1]), L ? Math.max(0, Math.min(1, s / L)) : 0)); s -= L; } return Q[0]; };
  const plCut = (Q, s0, s1) => { const out = [plAt(Q, s0)]; let acc = 0; for (let i = 1; i < Q.length; i++) { acc += len(sub(Q[i], Q[i - 1])); if (acc > s0 + 1e-9 && acc < s1 - 1e-9) out.push(Q[i]); } out.push(plAt(Q, s1)); return out; };
  const plProj = (Q, p) => { let best = 0, bd = Infinity, acc = 0; for (let i = 1; i < Q.length; i++) { const a = Q[i - 1], d = sub(Q[i], a), L = len(d); const t = L ? Math.max(0, Math.min(L, dot(sub(p, a), d) / L)) : 0; const dd = len(sub(p, add(a, mul(d, L ? t / L : 0)))); if (dd < bd) { bd = dd; best = acc + t; } acc += L; } return best; };

  /* An alternating flow cut into blocks along the band as drawn (rounds and slants included), so a block follows the band
   * round a corner instead of running off straight. Positions are measured along the flow's line edge (the one on its points);
   * each cut runs square across the band from there. Returns { ticks: [[onLine, onBack]], blocks: [{ k, shape }] } with k the
   * block's index (even = the flow's base colour). */
  G.flowBlocks = (flow, per = 12) => {
    const V = flow.pts, cs = flow.corners || [], side = flow.side || 1, ws = G.flowWidths(flow);
    const A = edge(V, cs, side, 0, (c) => c.inner || 'R'), B = edge(V, cs, side, ws, (c) => c.outer || 'S');
    const LA = plLen(A), LB = plLen(B), far = 2 * Math.max(...ws) + 1;
    const dirAt = (s) => { const e = 1e-3, p = plAt(A, Math.max(0, s - e)), q = plAt(A, Math.min(LA, s + e)); return unit(sub(q, p)); };
    const across = (s) => {                            // where the square cut at s on the line edge meets the back edge
      if (s <= 1e-9) return 0; if (s >= LA - 1e-9) return LB;
      const p = plAt(A, s), n = mul(rnorm(dirAt(s)), side); let best = null;
      for (let i = 1; i < B.length; i++) {
        const a = B[i - 1], d = sub(B[i], a), cr = cross(n, d); if (Math.abs(cr) < 1e-12) continue;
        const t = cross(sub(a, p), d) / cr, u = cross(sub(a, p), n) / cr;
        if (t > -1e-9 && t < far && u > -1e-9 && u < 1 + 1e-9 && (!best || t < best.t)) best = { t, q: add(a, mul(d, u)) };
      }
      return plProj(B, best ? best.q : p);
    };
    const cuts = []; for (let s = per; s < LA - 1e-6; s += per) cuts.push(s);
    const bs = cuts.map(across); for (let i = 1; i < bs.length; i++) bs[i] = Math.max(bs[i], bs[i - 1]);   // never fold back
    const sa = [0, ...cuts, LA], sb = [0, ...bs, LB], blocks = [];
    for (let k = 0; k < sa.length - 1; k++) blocks.push({ k, shape: ring(plCut(A, sa[k], sa[k + 1]), plCut(B, sb[k], sb[k + 1])) });
    return { ticks: cuts.map((s, i) => [plAt(A, s), plAt(B, bs[i])]), blocks };
  };

  /* A conduit: on each side, a gap and a thin wall, both measured from the flow's own edge on that side (true offsets, so the
   * skin keeps its thickness through every bend and width step). Next to an open stretch the skin wraps the bend, and if the open
   * stretch then passes through a main wall (the flow crossing into a tunnel) it runs on until it comes out of that wall, so it
   * ends flush with the wall's face. walls: the floor's walls (optional). */
  G.conduitShapes = (flow, walls = [], items = []) => {
    const V = flow.pts, cs = flow.corners || [], side = flow.side || 1, ws = G.flowWidths(flow), n = V.length - 1, out = [];
    const cond = V.slice(1).map((_, i) => (flow.conduit && flow.conduit[i]) || 'both');
    const runs = (want) => { const r = []; let s = -1; for (let i = 0; i <= n; i++) { const on = i < n && (cond[i] === 'both' || cond[i] === want); if (on && s < 0) s = i; if (!on && s >= 0) { r.push([s, i - 1]); s = -1; } } return r; };
    const shapes = walls.filter((w) => w.pts && w.pts.length > 1).map((w) => { const P = G.wallShape(w); const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]); return { P, bb: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }; });
    const inWall = (p) => shapes.some(({ P, bb }) => p[0] >= bb[0] && p[0] <= bb[2] && p[1] >= bb[1] && p[1] <= bb[3] && G.inside(p, P));
    const grates = items.filter((it) => it.type === 'grate').map(G.grateRect);
    const inSolid = (p) => inWall(p) || grates.some((r) => p[0] >= r[0] && p[0] <= r[2] && p[1] >= r[1] && p[1] <= r[3]);
    // from sFrom toward sTo along Q: where the line first comes out of a main wall; null if it never does
    const exitAt = (Q, sFrom, sTo) => {
      const dir = Math.sign(sTo - sFrom), step = 0.05; let prev = sFrom, was = inWall(plAt(Q, sFrom));
      for (let k = 1; dir && (sTo - (sFrom + dir * step * k)) * dir > -step; k++) {
        const s = dir > 0 ? Math.min(sTo, sFrom + step * k) : Math.max(sTo, sFrom - step * k), now = inWall(plAt(Q, s));
        if (was && !now) { let lo = prev, hi = s; for (let j = 0; j < 24; j++) { const m = (lo + hi) / 2; if (inWall(plAt(Q, m))) lo = m; else hi = m; } return hi; }
        was = now; prev = s; if (s === sTo) break;
      }
      return null;
    };
    const sides = { outer: [edge(V, cs, side, ws, (c) => c.outer || 'S'), side], inner: [edge(V, cs, side, 0, (c) => c.inner || 'R'), -side] };
    for (const k of ['outer', 'inner']) {
      const [E, away] = sides[k], st = E.straight;
      for (const [a, b] of runs(k)) {
        // the run's own stretch plus its bends into open neighbours (always walled), plus the open straights beyond, to be cut
        const ext0 = a > 0 ? st[a - 1][0] : st[a][0], ext1 = b < n - 1 ? st[b + 1][1] : st[b][1];
        const wrap0 = a > 0 ? st[a - 1][1] : st[a][0], wrap1 = b < n - 1 ? st[b + 1][0] : st[b][1];
        const P = E.slice(ext0, ext1 + 1);
        if (P.length < 2) continue;
        const skin = (d) => {
          const Q = offsetLine(P, away * d), L = plLen(Q), at = (i) => plProj(Q, add(E[i], mul(rnorm(unit(sub(E[Math.min(i + 1, E.length - 1)], E[Math.max(i - 1, 0)]))), away * d)));
          let s0 = 0, s1 = L;
          // look for the way out of a wall from where the bend begins (a crossing often happens inside the bend); none: wrap the bend
          if (b < n - 1) { const x = exitAt(Q, at(st[b][1]), L); s1 = x !== null ? x : at(wrap1); }
          if (a > 0) { const x = exitAt(Q, at(st[a][0]), 0); s0 = x !== null ? x : at(wrap0); }
          return plCut(Q, s0, s1);
        };
        out.push(ring(skin(C.GAP), skin(C.GAP + C.CTW)));
      }
    }
    // end caps: where a walled flow ends, the skin closes round the band's end, a gap away; beside a wall it runs into the wall
    const gt = C.GAP + C.CTW, ch = C.CTW;
    for (const [e, k, w] of [[0, 1, ws[0]], [n, n - 1, ws[n - 1]]]) {
      if (cond[Math.min(e, k)] === 'none' || len(sub(V[e], V[k])) < 1e-9) continue;
      const fwd = unit(sub(V[Math.max(e, k)], V[Math.min(e, k)])), nrm = mul(rnorm(fwd), side), out_ = unit(sub(V[e], V[k]));
      const at = (sx, l) => add(add(V[e], mul(out_, sx)), mul(nrm, l)), c = cond[Math.min(e, k)];
      // the cap spans only the walled sides; on an open side it stops at the band's edge, unless a wall or grate lies a gap
      // beyond that edge (a flow open toward a grate): then it runs on across the gap into it, so the conduit is sealed
      const reach = C.GAP + 0.05, sealLo = c === 'outer' && inSolid(at(C.GAP + C.CTW / 2, -reach - 0.05)), sealHi = c === 'inner' && inSolid(at(C.GAP + C.CTW / 2, w + reach + 0.05));
      const lo = c === 'outer' ? [at(gt, 0), at(0, 0)] : [at(gt, -gt + ch), at(gt - ch, -gt), at(0, -gt), at(0, -C.GAP), at(C.GAP, -C.GAP)];
      const hi = c === 'inner' ? [at(C.GAP, w), at(gt, w)] : [at(C.GAP, w + C.GAP), at(0, w + C.GAP), at(0, w + gt), at(gt - ch, w + gt), at(gt, w + gt - ch)];
      out.push(c === 'outer' ? [...hi, at(gt, sealLo ? -reach : 0), at(C.GAP, sealLo ? -reach : 0)]
        : c === 'inner' ? [...lo, at(C.GAP, sealHi ? w + reach : w), at(gt, sealHi ? w + reach : w)] : [...lo, ...hi]);
    }
    return out;
  };

  // a grate's rectangle [x0, y0, x1, y1]: it runs `len` from its point, its depth lies above (h) or right of (v) its line
  G.grateRect = (it) => { const L = it.len || 4, h = it.depth || 1; return it.dir === 'v' ? [it.x, it.y, it.x + h, it.y + L] : [it.x, it.y - h, it.x + L, it.y]; };

  /* A grate joins a flow of its colour that runs right behind it: its colour then also fills the gap to the band, as in the
   * specimen's door. Returns [back, front]: 1 where a band of the grate's colour lies a gap beyond that long side. */
  G.grateBridge = (it, flows) => {
    const L = it.len || 4, h = it.depth || 1, vert = it.dir === 'v', col = it.colour || 'M';
    const at = (x, y) => (vert ? [it.x - y, it.y + x] : [it.x + x, it.y + y]);   // the grate's own frame, as render rotates it
    const bands = flows.filter((fl) => fl.colour === col && fl.pts && fl.pts.length > 1).map((fl) => G.flowShape(fl));
    const touches = (y) => [0.25, 0.5, 0.75].every((u) => bands.some((B) => G.inside(at(u * L, y), B)));
    return [touches(-h - C.GAP - 0.1) ? 1 : 0, touches(C.GAP + 0.1) ? 1 : 0];
  };

  /* Where flows should sit: every straight, axis-aligned edge of a wall or grate on the floor, as
   * { o: 'v' | 'h' (the edge runs vertically or horizontally), c (its x or y), lo, hi (its span along itself), out (+1 | -1: the
   * open side, on the axis across it) }. A band's edge belongs a gap (⅓g) out from such an edge. Also each grate's rectangle. */
  G.guides = (floor) => {
    const edges = [], solids = [];
    for (const w of floor.walls || []) if (w.pts && w.pts.length > 1) solids.push(G.wallShape(w));
    const grates = (floor.items || []).filter((it) => it.type === 'grate').map(G.grateRect);
    for (const r of grates) solids.push([[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]);
    for (const P of solids) for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], vert = Math.abs(a[0] - b[0]) < 1e-6, horiz = Math.abs(a[1] - b[1]) < 1e-6;
      if (vert === horiz) continue;
      const k = vert ? 0 : 1, c = a[k], lo = Math.min(a[1 - k], b[1 - k]), hi = Math.max(a[1 - k], b[1 - k]);
      if (hi - lo < 0.25) continue;
      const mid = (lo + hi) / 2, probe = (d) => (vert ? [c + d, mid] : [mid, c + d]), out = G.inside(probe(-0.05), P) ? 1 : G.inside(probe(0.05), P) ? -1 : 0;
      if (out) edges.push({ o: vert ? 'v' : 'h', c, lo, hi, out });
    }
    return { edges, grates };
  };

  /* How far to move a straight flow segment across itself so one of its band's edges sits a gap out from a guide edge it runs
   * along, with the whole band on the open side. seg: { a, b, side, w }. Returns the shift on the axis across the segment
   * (x for a vertical segment, y for a horizontal one), its size and the gap there now ({ shift, dist, gap }), or null: diagonal, or nothing within tol. */
  G.flowSnapAcross = (seg, guides, tol = 0.45) => {
    const d = sub(seg.b, seg.a), vert = Math.abs(d[0]) < 1e-5 && Math.abs(d[1]) > 1e-5, horiz = Math.abs(d[1]) < 1e-5 && Math.abs(d[0]) > 1e-5;
    if (!vert && !horiz) return null;
    const k = vert ? 0 : 1, n = mul(rnorm(unit(vert ? [0, d[1]] : [d[0], 0])), seg.side || 1), e0 = seg.a[k], e1 = e0 + n[k] * seg.w;
    const lo = Math.min(seg.a[1 - k], seg.b[1 - k]), hi = Math.max(seg.a[1 - k], seg.b[1 - k]);
    let best = null;
    for (const g of guides.edges) {
      if (g.o !== (vert ? 'v' : 'h') || Math.min(hi, g.hi) - Math.max(lo, g.lo) < 0.25) continue;
      const near = (g.out > 0 ? Math.min(e0, e1) : Math.max(e0, e1)), shift = g.c + g.out * C.GAP - near;   // the band edge facing it
      if (Math.abs(shift) <= tol + 1e-9 && (!best || Math.abs(shift) < Math.abs(best.shift))) best = { shift, dist: Math.abs(shift), gap: (near - g.c) * g.out };
    }
    return best;
  };

  /* Where a flow segment's end should stop: flush with an end of a grate its band runs beside. Returns the coordinate along the
   * segment's axis, or null. */
  G.flowSnapEnd = (seg, end, guides, tol = 0.45) => {
    const d = sub(seg.b, seg.a), vert = Math.abs(d[0]) < 1e-5 && Math.abs(d[1]) > 1e-5, horiz = Math.abs(d[1]) < 1e-5 && Math.abs(d[0]) > 1e-5;
    if (vert === horiz) return null;
    const k = vert ? 0 : 1, n = mul(rnorm(unit(vert ? [0, d[1]] : [d[0], 0])), seg.side || 1), e0 = seg.a[k], e1 = e0 + n[k] * seg.w, bl = Math.min(e0, e1), bh = Math.max(e0, e1);
    let best = null;
    for (const r of guides.grates) {
      const rl = r[k], rh = r[k + 2]; if (bl > rh + C.GAP + 0.5 || bh < rl - C.GAP - 0.5) continue;   // the band runs beside it
      for (const c of [r[1 - k], r[3 - k]]) if (Math.abs(end[1 - k] - c) <= tol && (best == null || Math.abs(end[1 - k] - c) < Math.abs(end[1 - k] - best))) best = c;
    }
    return best;
  };

  // distance from a point to a polyline, and point-in-polygon
  G.distToPolyline = (p, V) => {
    let best = Infinity;
    for (let i = 1; i < V.length; i++) {
      const a = V[i - 1], b = V[i], ab = sub(b, a), L2 = dot(ab, ab) || 1e-9, t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / L2));
      best = Math.min(best, len(sub(p, add(a, mul(ab, t)))));
    }
    return best;
  };
  G.inside = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  G.distToShape = (p, P) => (G.inside(p, P) ? 0 : G.distToPolyline(p, P.concat([P[0]])));

  if (typeof module !== 'undefined' && module.exports) module.exports = G;
})(typeof window !== 'undefined' ? window : globalThis);
