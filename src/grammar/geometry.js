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
    const E = offset(V, ds.map((x) => side * x)), out = [E[0]];
    for (let i = 1; i < E.length - 1; i++) {
      const c = corners[i - 1] || { R: 4 }, a = unit(sub(E[i], E[i - 1])), b = unit(sub(E[i + 1], E[i])), turn = Math.atan2(cross(a, b), dot(a, b));
      const L = letter(c, i - 1);
      if (L === 'N' || Math.abs(turn) < 1e-4) { out.push(E[i]); continue; }
      if (L === 'C') {
        const rc = c.C || C.COVE, a0 = Math.atan2(-a[1], -a[0]); let dl = Math.atan2(b[1], b[0]) - a0;
        while (dl > Math.PI) dl -= 2 * Math.PI; while (dl < -Math.PI) dl += 2 * Math.PI;
        for (let k = 0; k <= 12; k++) { const ang = a0 + dl * k / 12; out.push([E[i][0] + rc * Math.cos(ang), E[i][1] + rc * Math.sin(ang)]); }
        continue;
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
    out.push(E[E.length - 1]);
    return out;
  }
  G.edge = edge;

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
  G.conduitShapes = (flow) => {
    const V = flow.pts, cs = flow.corners || [], side = flow.side || 1, ws = G.flowWidths(flow), cond = V.slice(1).map((_, i) => (flow.conduit && flow.conduit[i]) || 'both'), out = [];
    const runs = (want) => { const r = []; let s = -1; for (let i = 0; i <= cond.length; i++) { const on = i < cond.length && (cond[i] === 'both' || cond[i] === want); if (on && s < 0) s = i; if (!on && s >= 0) { r.push([s, i - 1]); s = -1; } } return r; };
    for (const [a, b] of runs('outer')) {
      const Vs = V.slice(a, b + 2), csS = cs.slice(a, b), wS = ws.slice(a, b + 1);
      out.push(ring(edge(Vs, csS, side, wS.map((w) => w + C.GAP), (c) => c.outer || 'S'), edge(Vs, csS, side, wS.map((w) => w + C.GAP + C.CTW), (c) => c.outer || 'S')));
    }
    for (const [a, b] of runs('inner')) {
      const Vs = V.slice(a, b + 2), csS = cs.slice(a, b);
      out.push(ring(edge(Vs, csS, side, -C.GAP, (c) => c.inner || 'R'), edge(Vs, csS, side, -C.GAP - C.CTW, (c) => c.inner || 'R')));
    }
    return out;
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
