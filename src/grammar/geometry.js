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
    DOT: { STEP: 0.5, R: 0.4, MIN: 0.75 },   // the dots of a pulse's head and tail: apart, full size, and the narrowest band that has them
    HOLE: { R: 0.2, OPEN: 2, CLOSE: 7, EVERY: 30, SPEED: 6 },   // the holes in a steady flow: radius, how far a wave opens and closes, one wave every, g per second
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
      const inner = Math.sign(turn) === side, dm = (ds[i - 1] + ds[i]) / 2, half = Math.tan(Math.abs(turn) / 2);
      let round = L === 'R', r = inner ? c.R - dm : c.R + dm;
      if (round && r <= 0.02) round = false;     // a round that collapses becomes a slant: never a square corner
      let t = round ? r * half : C.CH * half;
      if (c.max != null && t > c.max) { t = c.max; if (round) r = t / half; }   // a connection with little room: a smaller corner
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

  /* Connections: where walls meet without being one wall. Worked out from where the points lie, so nothing is stored but an
   * optional treatment (wall.joinStart / wall.joinEnd: { R, face, back }). Returns a list of
   *  { kind: 'corner', at, a: { w, end }, b: { w, end }, corner, tf, tb }: two ends meet at 45° or 90° with their backs on the
   *      same side. They are drawn as one corner (face and back differ, as inside a wall); tf, tb: the most room it may take.
   *  { kind: 'step', at, a, b, shape }: two ends in line with different weights; the back steps by a 45° slant.
   *  { kind: 'plain', at, a, b, why }: two ends that cannot share a corner.
   *  { kind: 'tee', at, a, b: { w, seg }, shapes }: an end on another wall's side; one inside corner is round, the other slanted.
   * `end` is 0 (start) or 1. Where three or more ends meet, the walls stay as they are. */
  const wallEnd = (w, e) => w.pts[e ? w.pts.length - 1 : 0], wallNext = (w, e) => w.pts[e ? w.pts.length - 2 : 1];
  const cornerLeg = (turn, c) => Math.max((c && c.R) || 0, C.CH) * Math.tan(Math.abs(turn) / 2);
  G.wallEnd = wallEnd; G.cornerLeg = cornerLeg;
  G.reverseWall = (w) => Object.assign({}, w, { pts: w.pts.slice().reverse(), corners: (w.corners || []).slice().reverse(), side: -(w.side || 1), joinStart: w.joinEnd, joinEnd: w.joinStart });
  G.connections = (floor) => {
    const walls = (floor.walls || []).filter((w) => w.pts && w.pts.length > 1 && w.pts.every((p, i) => !i || len(sub(p, w.pts[i - 1])) > 1e-6)), ends = [], out = [], same = (p, q) => len(sub(p, q)) < 1e-6;
    for (const w of walls) for (const end of [0, 1]) ends.push({ w, end, p: wallEnd(w, end) });
    ends.forEach((e) => {
      const here = ends.filter((x) => same(x.p, e.p));
      if (here.length === 2 && here[0] === e && here[1].w !== e.w) out.push(meet(here[0], here[1]));
      if (here.length === 1) { const t = tee(e); if (t) out.push(t); }
    });
    // room: a corner may use what its two stretches have left after the corner (or connection) at their other end
    for (const c of out) if (c.kind === 'corner') {
      const room = (d) => Math.min(...[c.a, c.b].map(({ w, end }) => {
        const n = w.pts.length, ds = w.pts.slice(1).map(() => (w.side || 1) * (d ? G.wallWeight(w.weight) : 0)), E = offset(w.pts, ds), k = end ? n - 1 : 0, j = end ? n - 2 : 1;
        const L = len(sub(E[k], E[j])) + (d ? c.grow(w) : 0);
        if (n > 2) {                                             // the leg that corner takes on this very edge
          const cr = (w.corners || [])[j - 1] || { R: 4 }, turn = turnAt(w.pts, j), dm = d ? G.wallWeight(w.weight) : 0, r = cr.R + (Math.sign(turn) === (w.side || 1) ? -dm : dm);
          return L - (((d ? cr.back || 'S' : cr.face || 'R') === 'R' && r > 0.02 ? r : C.CH) * Math.tan(Math.abs(turn) / 2));
        }
        return out.some((o) => o !== c && o.kind === 'corner' && [o.a, o.b].some((x) => x.w === w)) ? L / 2 : L;
      }));
      c.tf = Math.max(0, room(0)); c.tb = Math.max(0, room(1));
    }
    return out;

    function meet(a, b) {
      const into = (e) => unit(sub(wallNext(e.w, e.end), e.p)), ua = mul(into(a), -1), ub = into(b), turn = Math.atan2(cross(ua, ub), dot(ua, ub)), deg = Math.round(Math.abs(turn) * 180 / Math.PI);
      const sa = (a.w.side || 1) * (a.end ? 1 : -1), sb = (b.w.side || 1) * (b.end ? -1 : 1), wa = G.wallWeight(a.w.weight), wb = G.wallWeight(b.w.weight);
      const base = { at: a.p, a: { w: a.w, end: a.end }, b: { w: b.w, end: b.end }, turn, deg };
      if (sa !== sb) return Object.assign(base, { kind: 'plain', why: 'their backs are on opposite sides' });
      if (deg === 0) {
        const o = Object.assign(base, { kind: 'step', shape: null });
        if (Math.abs(wa - wb) > 1e-6 && Math.min(wa, wb) > C.WEIGHTS.razor + 1e-6) {   // beside a razor stretch the end stays clean
          const n = mul(rnorm(ua), sa), lo = Math.min(wa, wb), hi = Math.max(wa, wb), u = wa < wb ? mul(ua, -1) : ub;
          o.shape = [add(a.p, mul(n, lo)), add(a.p, mul(n, hi)), add(add(a.p, mul(u, hi - lo)), mul(n, lo))];
        }
        return o;
      }
      if (deg !== 45 && deg !== 90) return Object.assign(base, { kind: 'plain', why: 'they meet at a sharp angle' });
      const own = (e) => (e.end ? e.w.joinEnd : e.w.joinStart), corner = Object.assign({ R: 2, face: 'R', back: 'S' }, own(b), own(a));
      // how much longer (+) or shorter (-) each back runs because it meets the other back rather than ending square
      const inner = Math.sign(turn) === sa ? -1 : 1, sn = Math.abs(Math.sin(turn)), cs = Math.cos(turn), grow = (w) => { const [me, ot] = w === a.w ? [wa, wb] : [wb, wa]; return inner * (ot - me * cs) / sn; };
      return Object.assign(base, { kind: 'corner', corner, grow });
    }
    function tee(e) {
      const u = unit(sub(e.p, wallNext(e.w, e.end))), wt = G.wallWeight(e.w.weight);
      for (const w of walls) {
        if (w === e.w) continue;
        const wB = G.wallWeight(w.weight), sB = w.side || 1;
        for (let i = 1; i < w.pts.length; i++) {
          const a = w.pts[i - 1], b = w.pts[i], d = unit(sub(b, a)), L = len(sub(b, a)), n = mul(rnorm(d), sB), rel = sub(e.p, a), along = dot(rel, d), depth = dot(rel, n);
          if (along < 1e-6 || along > L - 1e-6 || depth < -1e-6 || depth > wB + 1e-6 || Math.abs(cross(u, d)) < 1e-6) continue;
          const o = { kind: 'tee', at: e.p, a: { w: e.w, end: e.end }, b: { w, seg: i - 1, depth }, shapes: [] };
          if (wt <= C.WEIGHTS.razor + 1e-6 || wB <= C.WEIGHTS.razor + 1e-6) return o;
          // the side of the other wall it arrives at: the face (0) or the back (its weight)
          const surf = dot(u, n) > 0 ? 0 : wB, seg = e.end ? e.w.pts.length - 2 : 0, dirA = unit(sub(e.w.pts[seg + 1], e.w.pts[seg])), back = mul(rnorm(dirA), e.w.side || 1);
          const lenA = len(sub(e.p, wallNext(e.w, e.end))), other = e.w.pts.length > 2 ? cornerLeg(turnAt(e.w.pts, e.end ? e.w.pts.length - 2 : 1), (e.w.corners || [])[e.end ? e.w.pts.length - 3 : 0]) : 0;
          const legAt = (k) => (k > 0 && k < w.pts.length - 1 ? cornerLeg(turnAt(w.pts, k), (w.corners || [])[k - 1]) : 0), lo = legAt(i - 1), hi = L - legAt(i);
          for (const [off, letter] of [[0, 'R'], [wt, 'S']]) {
            const q = add(e.p, mul(back, off)), s = (surf - dot(sub(q, a), n)) / dot(u, n), X = add(q, mul(u, s));   // where this edge reaches that side
            const sign = Math.sign(dot(off ? back : mul(back, -1), d)), v = mul(d, sign), xa = dot(sub(X, a), d);          // away from the arriving wall, along the other
            const cosT = dot(mul(u, -1), v), th = Math.acos(Math.max(-1, Math.min(1, cosT))), room = Math.min(sign > 0 ? hi - xa : xa - lo, lenA - other - 0.25);
            const t = Math.min(C.CH, C.CH / Math.tan(th / 2), room); if (t < 0.3) continue;
            const A = add(X, mul(u, -t)), B = add(X, mul(v, t)), m0 = unit(add(mul(u, -1), v)), P = [sub(X, mul(m0, 0.1)), add(A, mul(back, off ? -0.06 : 0.06)), A];   // reaching a little into both walls
            if (letter === 'R') {                                   // an arc touching both edges
              const r = t * Math.tan(th / 2), m = unit(add(mul(u, -1), v)), O = add(X, mul(m, r / Math.sin(th / 2))), a0 = Math.atan2(A[1] - O[1], A[0] - O[0]); let da = Math.atan2(B[1] - O[1], B[0] - O[0]) - a0;
              while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
              for (let k = 1; k < 12; k++) P.push([O[0] + r * Math.cos(a0 + da * k / 12), O[1] + r * Math.sin(a0 + da * k / 12)]);
            }
            P.push(B, add(B, mul(u, 0.06))); o.shapes.push(P);
          }
          return o;
        }
      }
      return null;
    }
  };

  /* The floor's walls as drawn, connections included: a Map from wall to its list of outlines. Two walls that share a corner
   * each get half of it, cut through the middle; the pieces at steps and tees go with one of the walls. */
  G.wallOutlines = (floor) => {
    const cons = G.connections(floor), out = new Map();
    for (const w of floor.walls || []) {
      if (!w.pts || w.pts.length < 2) continue;
      const at = [0, 1].map((end) => cons.find((c) => c.kind === 'corner' && [c.a, c.b].some((x) => x.w === w && x.end === end)));
      const shapes = [];
      if (!at[0] && !at[1]) shapes.push(G.wallShape(w));
      else {
        const side = w.side || 1, wt = G.wallWeight(w.weight), V = w.pts.slice(), cs = V.slice(2).map((_, i) => (w.corners || [])[i] || { R: 4 }), ds = V.slice(1).map(() => wt);
        const nb = (c) => (c.a.w === w ? c.b : c.a), far = (c) => wallNext(nb(c).w, nb(c).end), cw = (c) => G.wallWeight(nb(c).w.weight);
        if (at[0]) { V.unshift(far(at[0])); ds.unshift(cw(at[0])); cs.unshift(at[0]); }
        if (at[1]) { V.push(far(at[1])); ds.push(cw(at[1])); cs.push(at[1]); }
        const line = (key, room, d, dflt) => {
          const E = edge(V, cs.map((c) => (c.kind ? Object.assign({}, c.corner, { max: c[room] }) : c)), side, d, (c) => (c.max != null && c.max < 0.05 ? 'N' : c[key] || dflt)), st = E.straight;
          const mid = (i, j) => { const Q = E.slice(i, j + 1); return Q.length < 2 ? E[i] : plAt(Q, plLen(Q) / 2); };
          let i0 = 0, i1 = E.length - 1, m0 = null, m1 = null;
          if (at[0]) { m0 = mid(st[0][1], st[1][0]); const Q = E.slice(st[0][1], st[1][0] + 1), h = plLen(Q) / 2; i0 = st[0][1]; let acc = 0; for (let k = 1; k < Q.length; k++) { acc += len(sub(Q[k], Q[k - 1])); if (acc > h + 1e-9) { i0 = st[0][1] + k; break; } } }
          if (at[1]) { const n = st.length; m1 = mid(st[n - 2][1], st[n - 1][0]); const Q = E.slice(st[n - 2][1], st[n - 1][0] + 1), h = plLen(Q) / 2; let acc = 0; i1 = st[n - 2][1]; for (let k = 1; k < Q.length; k++) { acc += len(sub(Q[k], Q[k - 1])); if (acc < h - 1e-9) i1 = st[n - 2][1] + k; } }
          return [...(m0 ? [m0] : []), ...E.slice(i0, i1 + 1), ...(m1 ? [m1] : [])];
        };
        const A = line('face', 'tf', 0, 'R'), B = line('back', 'tb', ds, 'S');
        shapes.push(ring(A, B));
        // a sliver over each cut, so no paper shines through where the two halves touch
        for (const [e, p, q] of [[0, A[0], B[0]], [1, A[A.length - 1], B[B.length - 1]]]) if (at[e]) { const u = unit(sub(q, p)), n = mul(rnorm(u), 0.06), a = add(p, mul(u, 0.06)), b = sub(q, mul(u, 0.06)); shapes.push([add(a, n), add(b, n), sub(b, n), sub(a, n)]); }
      }
      for (const c of cons) if (c.a.w === w) { if (c.shape) shapes.push(c.shape); if (c.shapes) shapes.push(...c.shapes); }
      out.set(w, shapes);
    }
    return out;
  };

  // a flow: band, plus conduit skins on runs of segments where they are wanted
  G.flowWidths = (flow) => flow.pts.slice(1).map((_, i) => (flow.widths && flow.widths[i] != null ? flow.widths[i] : 1));
  // the middle of the band at its two ends: [where it starts, where it goes]
  G.flowEnds = (flow) => {
    const V = flow.pts, n = V.length - 1, ws = G.flowWidths(flow), half = (p, u, w) => add(p, mul(rnorm(u), (flow.side || 1) * w / 2));
    return n < 1 ? [] : [half(V[0], unit(sub(V[1], V[0])), ws[0]), half(V[n], unit(sub(V[n], V[n - 1])), ws[n - 1])];
  };
  G.flowShape = (flow) => {
    const V = flow.pts, cs = flow.corners || [], side = flow.side || 1, ws = G.flowWidths(flow);
    return ring(edge(V, cs, side, 0, (c) => c.inner || 'R'), edge(V, cs, side, ws, (c) => c.outer || 'S'));
  };
  /* Polyline helpers for cutting a skin: positions are arc lengths along the line. */
  const plLen = (Q) => Q.slice(1).reduce((L, q, i) => L + len(sub(q, Q[i])), 0);
  const plAt = (Q, s) => { for (let i = 1; i < Q.length; i++) { const L = len(sub(Q[i], Q[i - 1])); if (s <= L || i === Q.length - 1) return add(Q[i - 1], mul(sub(Q[i], Q[i - 1]), L ? Math.max(0, Math.min(1, s / L)) : 0)); s -= L; } return Q[0]; };
  const plCut = (Q, s0, s1) => { const out = [plAt(Q, s0)]; let acc = 0; for (let i = 1; i < Q.length; i++) { acc += len(sub(Q[i], Q[i - 1])); if (acc > s0 + 1e-9 && acc < s1 - 1e-9) out.push(Q[i]); } out.push(plAt(Q, s1)); return out; };
  const plProj = (Q, p) => { let best = 0, bd = Infinity, acc = 0; for (let i = 1; i < Q.length; i++) { const a = Q[i - 1], d = sub(Q[i], a), L = len(d); const t = L ? Math.max(0, Math.min(L, dot(sub(p, a), d) / L)) : 0; const dd = len(sub(p, add(a, mul(d, L ? t / L : 0)))); if (dd < bd) { bd = dd; best = acc + t; } acc += L; } return best; };

  // for a position along edge A of a band: the position along edge B square across from it
  function squareAcross(A, B, side, far) {
    const LA = plLen(A), LB = plLen(B), dirAt = (s) => { const e = 1e-3, p = plAt(A, Math.max(0, s - e)), q = plAt(A, Math.min(LA, s + e)); return unit(sub(q, p)); };
    return (s) => {
      if (s <= 1e-9) return 0; if (s >= LA - 1e-9) return LB;
      const p = plAt(A, s), n = mul(rnorm(dirAt(s)), side); let best = null;
      for (let i = 1; i < B.length; i++) {
        const a = B[i - 1], d = sub(B[i], a), cr = cross(n, d); if (Math.abs(cr) < 1e-12) continue;
        const t = cross(sub(a, p), d) / cr, u = cross(sub(a, p), n) / cr;
        if (t > -1e-9 && t < far && u > -1e-9 && u < 1 + 1e-9 && (!best || t < best.t)) best = { t, q: add(a, mul(d, u)) };
      }
      return plProj(B, best ? best.q : p);
    };
  }

  /* An alternating flow cut into blocks along the band as drawn (rounds and slants included), so a block follows the band
   * round a corner instead of running off straight. Positions are measured along the flow's line edge (the one on its points);
   * each cut runs square across the band from there. Returns { ticks: [[onLine, onBack]], blocks: [{ k, shape }] } with k the
   * block's index (even = the flow's base colour). */
  Object.assign(G, { plLen, plAt, plProj, plCut });
  // a current: its middle line with round corners, and how wide it is at p (one width, or one per segment)
  G.currentLine = (c) => edge(c.pts, c.corners || c.pts.slice(2).map(() => ({ R: 8 })), 1, 0, () => 'R');
  G.currentWidth = (c, p) => { const ws = c.widths || [6]; let best = 0, bd = Infinity; for (let i = 1; i < c.pts.length; i++) { const a = c.pts[i - 1], q = plAt([a, c.pts[i]], plProj([a, c.pts[i]], p)), d = len(sub(p, q)); if (d < bd - 1e-9) { bd = d; best = i - 1; } } return ws[Math.min(best, ws.length - 1)]; };
  // a line across it, at s along it: from, to. It stops short of the walls
  G.currentBar = (c, line, s) => { const p = plAt(line, s), e = 0.05, L = plLen(line), n = rnorm(unit(sub(plAt(line, Math.min(L, s + e)), plAt(line, Math.max(0, s - e))))), h = G.currentWidth(c, p) / 2 - 0.9; return [add(p, mul(n, h)), add(p, mul(n, -h))]; };
  G.flowBlocks = (flow, per = 12) => {
    const V = flow.pts, cs = flow.corners || [], side = flow.side || 1, ws = G.flowWidths(flow);
    const A = edge(V, cs, side, 0, (c) => c.inner || 'R'), B = edge(V, cs, side, ws, (c) => c.outer || 'S');
    const LA = plLen(A), LB = plLen(B), across = squareAcross(A, B, side, 2 * Math.max(...ws) + 1);
    const cuts = []; for (let s = per; s < LA - 1e-6; s += per) cuts.push(s);
    const bs = cuts.map(across); for (let i = 1; i < bs.length; i++) bs[i] = Math.max(bs[i], bs[i - 1]);   // never fold back
    const sa = [0, ...cuts, LA], sb = [0, ...bs, LB], blocks = [];
    for (let k = 0; k < sa.length - 1; k++) blocks.push({ k, shape: ring(plCut(A, sa[k], sa[k + 1]), plCut(B, sb[k], sb[k + 1])) });
    return { ticks: cuts.map((s, i) => [plAt(A, s), plAt(B, bs[i])]), blocks };
  };

  /* A band laid out for what moves in it: how its two edges run together, and the places of its dots (a pulse's ends, or holes). Square across on the
   * straights, spread evenly round the bends, so nothing jumps as a pulse comes round. knots: [along the middle, along A, along B, width].
   * The dots stay where they are: every ½g along the band (on the half grid where it is straight), in rows ½g apart around its middle
   * (row: which side of the middle, and how far). */
  G.pulseBand = (flow) => {
    const V = flow.pts, cs = flow.corners || [], side = flow.side || 1, ws = G.flowWidths(flow), knots = [], fixed = [], STEP = C.DOT.STEP;
    const A = edge(V, cs, side, 0, (c) => c.inner || 'R'), B = edge(V, cs, side, ws, (c) => c.outer || 'S'), LA = plLen(A), LB = plLen(B);
    const knot = (a, b, w) => { const l = knots[knots.length - 1]; if (l) { a = Math.max(a, l[1]); b = Math.max(b, l[2]); } knots.push([(a + b) / 2, a, b, w]); };
    knot(0, 0, ws[0]);
    ws.forEach((w, i) => {                         // the part of this straight where both edges are straight
      const u = unit(sub(V[i + 1], V[i])), part = (E) => { const [j, k] = E.straight[i]; return { t0: dot(E[j], u), t1: dot(E[k], u), s: plLen(E.slice(0, j + 1)) }; }, a = part(A), b = part(B);
      let lo = Math.max(a.t0, b.t0), hi = Math.min(a.t1, b.t1); if (lo > hi) lo = hi = (lo + hi) / 2;
      const on = (e, t) => e.s + Math.max(0, Math.min(e.t1 - e.t0, t - e.t0));
      knot(on(a, lo), on(b, lo), w); const m = knots[knots.length - 1][0]; knot(on(a, hi), on(b, hi), w);
      for (let t = Math.ceil(lo / STEP - 1e-6) * STEP; t < hi + 1e-6; t += STEP) fixed.push(m + t - lo);
    });
    knot(LA, LB, ws[ws.length - 1]);
    const at = (x, by) => { let i = 1; while (i < knots.length - 1 && knots[i][by] < x) i++; const p = knots[i - 1], q = knots[i], d = q[by] - p[by], k = d > 1e-9 ? Math.max(0, Math.min(1, (x - p[by]) / d)) : 0; return p.map((v, j) => v + (q[j] - v) * k); };
    const ms = []; [...fixed, (LA + LB) / 2].forEach((m, i) => { const l = i ? ms[ms.length - 1] : 0, n = Math.round((m - l) / STEP); for (let k = 1; k < n; k++) ms.push(l + (m - l) * k / n); if (i < fixed.length) ms.push(m); });
    const dots = [];
    for (const m of ms) {
      const [, a, b, w] = at(m, 0);
      const p = plAt(A, a), q = plAt(B, b), mid = mul(add(p, q), 0.5), n = unit(sub(q, p)), half = len(sub(q, p)) / 2;
      for (let r = STEP / 2; r < half + 1e-6; r += STEP) for (const e of [-r, r]) dots.push({ p: add(mid, mul(n, e)), m, s: a, w, row: e });
    }
    return { edges: [A, B], LA, dots, across: (a) => at(a, 1) };
  };

  /* Pulsed charge: `on` g of solid band, `off` g of nothing, travelling the way the flow was drawn. `at`: how far they have come.
   * Returns { blocks: outlines of the solid band, which is where the charge is; dots: [x, y, radius] }. The dots grow ahead of a block
   * and shrink behind it, twice as long; next to its ends they are full, inside it too, so its edge is always a row of whole dots.
   * A narrow band has a round head instead. `band`: G.pulseBand(flow), to keep when drawing many frames. */
  G.pulses = (flow, at = 0, band = G.pulseBand(flow)) => {
    const { edges: [A, B], LA, across } = band, { on, off } = flow.pulse, per = on + off, blocks = [], dots = [], mod = (x) => ((x % per) + per) % per;
    for (let s = mod(at) - per; s < LA; s += per) {
      const a0 = Math.max(0, s), a1 = Math.min(LA, s + on); if (a1 - a0 < 1e-6) continue;
      const [, , b0] = across(a0), [, , b1, w] = across(a1); blocks.push(ring(plCut(A, a0, a1), plCut(B, b0, b1)));
      if (w < C.DOT.MIN && s + on < LA) { const p = plAt(A, a1), q = plAt(B, b1); dots.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, len(sub(q, p)) / 2]); }
    }
    for (const { p, s, w } of band.dots) {
      if (w < C.DOT.MIN) continue;
      const x = mod(s - at), head = Math.min(w + 1, off / 3), ahead = x - on, behind = per - x;       // little room between two pulses: shorter
      const k = x < on ? (Math.min(x, on - x) < 1 ? 1 : 0) : Math.max(1 - ahead / head, 1 - behind / (2 * head));
      if (k > 0.05) dots.push([p[0], p[1], C.DOT.R * k]);
    }
    return { blocks, dots };
  };

  /* Holes in a steady flow, which show that it moves: [x, y, radius], to draw in paper. They stay in place, and open and close as a wave
   * comes by: quickly at its front, slowly behind it. A wave keeps to one row beside the middle, some with a fainter one further out where
   * the band is wide enough. `at`: how far the waves have come (C.HOLE.SPEED). Which row, and how far apart, looks random but is
   * fixed for each flow, and two flows do not run alike. */
  G.holes = (flow, at = 0, band = G.pulseBand(flow)) => {
    const H = C.HOLE, out = [], seed = [...String(flow.id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7), pick = (n, k) => { const x = Math.sin(n * 12.9898 + k * 78.233 + seed) * 43758.5453; return x - Math.floor(x); }, end = band.dots.length ? band.dots[band.dots.length - 1].m : 0;
    at += pick(0, 4) * H.EVERY;
    for (let n = Math.floor(-at / H.EVERY) - 1; n * H.EVERY + at < end + H.CLOSE; n++) {
      const front = (n + 0.6 * pick(n, 1)) * H.EVERY + at, side = pick(n, 2) < 0.5 ? -1 : 1, second = pick(n, 3) < 0.4 ? 0.6 : 0;
      for (const { p, m, row } of band.dots) {
        const d = front - m, far = Math.abs(row) > C.DOT.STEP; if (d < -H.OPEN || d > H.CLOSE || row * side < 0 || Math.abs(row) > 2 * C.DOT.STEP) continue;
        const r = H.R * (far ? second : 1) * (d < 0 ? 1 + d / H.OPEN : 1 - d / H.CLOSE); if (r > 0.02) out.push([p[0], p[1], r]);
      }
    }
    return out;
  };

  /* The far side of a conduit's thin wall. Its near side follows the flow's edge; at a bend the far side gets the other treatment (round
   * against slanted), as on any wall, and the black gathers between them. near: the near side; base: how far from the flow's line the
   * near side lies on its straights, per segment, away: which way (+ right). */
  function skinBack(V, base, away, near, letters) {
    const N = offset(V, base.map((b) => away * b)), F = offset(V, base.map((b) => away * (b + C.CTW))), out = [F[0]];
    for (let i = 1; i < V.length - 1; i++) {
      const turn = turnAt(V, i), h = Math.abs(turn) / 2, a = unit(sub(V[i], V[i - 1])), b = unit(sub(V[i + 1], V[i])); if (h < 1e-4) { out.push(F[i]); continue; }
      const outside = Math.sign(turn) !== away, m = C.CTW / Math.cos(h), cut = G.distToPolyline(N[i], near), deep = Math.max(0.05, outside ? cut + m - 1.45 * m : cut - m + 1.45 * m), slant = letters[i - 1] === 'R';
      const room = 0.48 * Math.min(len(sub(F[i], F[i - 1])), len(sub(F[i + 1], F[i]))), t = Math.min(room, slant ? deep / Math.sin(h) : deep / (1 / Math.cos(h) - 1) * Math.tan(h)), A = sub(F[i], mul(a, t)), r = t / Math.tan(h);
      if (slant) out.push(A, add(F[i], mul(b, t)));
      else { const c = add(A, mul(rnorm(a), Math.sign(turn) * r)), a0 = Math.atan2(A[1] - c[1], A[0] - c[0]), n = 10; for (let k = 0; k <= n; k++) out.push([c[0] + r * Math.cos(a0 + turn * k / n), c[1] + r * Math.sin(a0 + turn * k / n)]); }
    }
    out.push(F[F.length - 1]); return out;
  }

  /* A conduit: on each side, a gap and a thin wall. The wall's near side keeps the gap from the flow's own edge everywhere. Next to an open stretch the skin wraps the bend, and if the open
   * stretch then passes through a main wall (the flow crossing into a tunnel) it runs on until it comes out of that wall, so it
   * ends flush with the wall's face. walls: the floor's walls (optional). */
  G.conduitShapes = (flow, walls = [], items = []) => {
    const V = flow.pts, cs = flow.corners || [], side = flow.side || 1, ws = G.flowWidths(flow), n = V.length - 1, out = [];
    const cond = V.slice(1).map((_, i) => ((flow.conduit && flow.conduit[i]) || 'both').replace('-open', ''));
    const runs = (want) => { const r = []; let s = -1; for (let i = 0; i <= n; i++) { const on = i < n && (cond[i] === 'both' || cond[i] === want); if (on && s < 0) s = i; if (!on && s >= 0) { r.push([s, i - 1]); s = -1; } } return r; };
    const span = (P) => [0, 1].flatMap((k) => [Math.min(...P.map((p) => p[k])), Math.max(...P.map((p) => p[k]))]), here = span(V), near = (w) => { const s = span(w.pts); return s[1] > here[0] - 8 && s[0] < here[1] + 8 && s[3] > here[2] - 8 && s[2] < here[3] + 8; };      // walls further off cannot touch it
    const shapes = walls.filter((w) => w.pts && w.pts.length > 1 && near(w)).map((w) => { const P = G.wallShape(w); const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]); return { P, bb: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }; });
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
        const near = offsetLine(P, away * C.GAP), v0 = a > 0 ? a - 1 : a, v1 = b < n - 1 ? b + 1 : b, cor = cs.slice(v0, v1).map((c) => (k === 'outer' ? c.outer || 'S' : c.inner || 'R'));
        const back = skinBack(V.slice(v0, v1 + 2), ws.slice(v0, v1 + 1).map((w) => (k === 'outer' ? w : 0) + C.GAP), away, near, cor);
        // wrapping a bend into an open stretch, both sides end square across, where the longer of their two corners ends
        const endCut = (to, dir, Q) => {
          const i = dir > 0 ? b + 1 : a - 1, u = unit(sub(V[dir > 0 ? i + 1 : i], V[dir > 0 ? i : i + 1])), F = back, end = Q[dir > 0 ? Q.length - 1 : 0], corner = F[dir > 0 ? F.length - 2 : 1];
          const reach = Math.max(dot(E[to], u), dot(corner, u)); return Math.max(0, dot(end, u) - reach);
        };
        const skin = (d) => {
          const Q = d > C.GAP ? back : near, L = plLen(Q), at = (i) => plProj(Q, add(E[i], mul(rnorm(unit(sub(E[Math.min(i + 1, E.length - 1)], E[Math.max(i - 1, 0)]))), away * d)));
          let s0 = 0, s1 = L;
          // look for the way out of a wall from where the bend begins (a crossing often happens inside the bend); none: wrap the bend
          if (b < n - 1) { const x = exitAt(Q, at(st[b][1]), L); s1 = x !== null ? x : L - endCut(wrap1, 1, Q); }
          if (a > 0) { const x = exitAt(Q, at(st[a][0]), 0); s0 = x !== null ? x : endCut(wrap0, -1, Q); }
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
