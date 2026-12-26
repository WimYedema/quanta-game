/* Quanta — the voices' script (docs/specimen/voices.html): syllables on a right-hand leg. The consonant is a shape on the leg,
 * the vowel is how the leg ends, voicing is a slant joined into its top. Plus writes in the Sweep face, leaning forward; Minus in
 * the Mincho face, upright strokes thick, cross-strokes hairline; the third writes upright, without word dots.
 *   G.script.svg(text, x, y, size, colour, face, o)   text: syllables split by spaces, words by ' · ' ("KA RE · SU"); y: the baseline
 *     o: { down: true (one syllable under the other, y: the first one's baseline), bold: true (for posters) }
 *   G.script.width(text, size) */
(function (root) {
  'use strict';
  const G = root.QuantaGrammar = root.QuantaGrammar || {};
  const CONS = {
    '': ['M30,22 L74,22'], k: ['M72,26 Q26,50 26,53 Q26,56 72,80'], s: ['M74,22 Q16,52 70,84'], t: ['M14,20 L74,20', 'M34,20 L34,58'], n: ['M20,28 L20,58 Q20,74 40,74 L74,74'],
    h: ['M26,16 L26,88', 'M26,52 L74,52'], m: ['M14,22 L74,22', 'M16,22 Q34,62 74,66'], y: ['M18,90 L18,50 Q18,20 46,20 L74,20'], r: ['M74,36 Q44,18 30,38 Q22,56 48,60'], w: ['M14,20 L74,20', 'M30,20 L30,50', 'M52,20 L52,62'],
  };
  const LEG = { a: 'M74,14 L74,94', i: 'M74,14 L74,70 Q74,88 92,88 L102,88', u: 'M74,14 L74,70 Q74,88 56,88 L44,88', e: 'M74,14 L74,50 Q74,64 60,64 L54,64', o: 'M74,14 L74,52' };
  const VOICED = { g: 'k', z: 's', d: 't', b: 'h', p: 'h' };

  // a stroke as points with their length so far and direction
  function sample(d) {
    const pts = []; let c = null;
    for (const s of d.split(/(?=[MLQ])/)) {
      const v = s.slice(1).split(/[ ,]+/).filter(Boolean).map(Number), k = s[0];
      if (k === 'M') { c = v; pts.push(c); } else if (k === 'L') { const n = Math.max(2, Math.ceil(Math.hypot(v[0] - c[0], v[1] - c[1]) / 6)); for (let i = 1; i <= n; i++) pts.push([c[0] + (v[0] - c[0]) * i / n, c[1] + (v[1] - c[1]) * i / n]); c = v; } else { for (let i = 1; i <= 10; i++) { const t = i / 10, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t; pts.push([a * c[0] + b * v[0] + t * t * v[2], a * c[1] + b * v[1] + t * t * v[3]]); } c = [v[2], v[3]]; }
    }
    let s = 0; return pts.map((p, i) => { if (i) s += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; return { x: p[0], y: p[1], s, th: Math.atan2(b[1] - a[1], b[0] - a[0]) }; });
  }
  function strokes(tok) {
    if (tok === 'n' || tok === '') return ['M20,30 L50,58', 'M50,30 L80,58', 'M16,82 L84,82'].map((d) => ({ pts: sample(d) }));
    const v = tok.slice(-1), c0 = tok.slice(0, -1), c = VOICED[c0] || c0; let leg = LEG[v] || LEG.a;
    if (c0 === 'p') leg = leg.replace('M74,14', 'M48,18 Q46,-4 64,-4 Q74,-2 74,22'); else if (VOICED[c0]) leg = leg.replace('M74,14', 'M46,-2 Q70,2 74,26');
    return [{ pts: sample(leg), leg: true }].concat((CONS[c] || CONS['']).map((d) => ({ pts: sample(d) })));
  }
  function outline(st, face, bold) {
    const P = st.pts, L = P[P.length - 1].s, tail = face === 'M' ? 0 : Math.min(st.leg ? 7 : 26, 0.36 * L);
    const w = (p) => (face === 'M' ? 1.7 + 4.5 * Math.pow(Math.abs(Math.sin(p.th)), 1.5) : 5.2 * (p.s < 5 ? 0.8 + 0.04 * p.s : 1) * (tail && L - p.s < tail ? Math.max(0.12, (L - p.s) / tail) : 1));
    const b = bold ? 1.75 : 1, side = (k) => P.map((p) => [p.x - Math.sin(p.th) * w(p) * b * k, p.y + Math.cos(p.th) * w(p) * b * k]);
    return side(1).concat(side(-1).reverse());
  }
  const words = (text) => String(text).toLowerCase().split('·').map((w) => w.trim().split(/\s+/).filter(Boolean)).filter((w) => w.length);
  // one syllable is 0.92 of the size wide, a word dot half
  function layout(text, dots) { const out = []; let x = 0; words(text).forEach((w, i) => { if (i) { if (dots) out.push({ dot: true, x: x + 0.05 }); x += 0.5; } for (const s of w) { out.push({ s, x }); x += 0.92; } }); return { out, w: x }; }
  const f = (v) => v.toFixed(3);
  function svg(text, x, y, size, colour, face, { down, bold } = {}) {
    const k = size / 100, lean = face === 'P' ? -0.16 : face === 'M' ? 0.16 : 0; let d = '';
    for (const o of layout(text, face !== 'T').out) {
      const X = (a, b) => f(x + (down ? 0 : o.x * size) + (a + lean * (b - 50)) * k) + ',' + f(y + (down ? o.x / 0.92 * size : 0) + (b - 94) * k);
      if (o.dot) { d += `M${X(20, 45)} L${X(27, 52)} L${X(20, 59)} L${X(13, 52)} Z `; continue; }
      for (const st of strokes(o.s)) d += 'M' + outline(st, face, bold).map((p) => X(p[0], p[1])).join(' L') + ' Z ';
    }
    return `<path d="${d}" fill="${colour}"/>`;
  }
  // where a text item's translation goes: under its last line, from the same left edge; a long one is smaller, so an upright banner holds it
  const caption = (it) => { const size = it.size || 2, w = layout(it.text || '').w; return { x: it.x + 0.14 * size, y: it.y + (it.down ? (w / 0.92 - 1) * size : 0) + Math.max(1.1, 0.2 * size), size: Math.min(Math.max(0.8, Math.min(1.2, 0.165 * size)), it.banner && it.down ? 0.95 * size / (0.94 * Math.max(1, String(it.caption || '').length)) : Infinity) }; };
  // a banner round a word and its translation: a sheet with two of its corners cut, the other two square to the word
  const banner = (it) => {
    const s = it.size || 2, w = layout(it.text || '').w, x0 = it.x - 0.07 * s, x1 = it.x + (it.down ? 1.19 : w + 0.25) * s, y0 = it.y - 1.24 * s, y1 = it.y + (it.down ? (w / 0.92 - 1) * s : 0) + (it.caption ? 0.7 : 0.3) * s, q = 0.28 * s;
    const sheet = (d) => { const c = q - 0.59 * d, a = x0 + d, b = y0 + d, X = x1 - d, Y = y1 - d; return [[a + c, b], [X, b], [X, Y - c], [X - c, Y], [a, Y], [a, b + c]]; };
    return { out: sheet(0), in: sheet(1 / 3) };
  };
  // the ground a word takes up, as points, turned with it
  const box = (it) => { const a = (it.turn || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return banner(it).out.map(([x, y]) => [it.x + (x - it.x) * c - (y - it.y) * s, it.y + (x - it.x) * s + (y - it.y) * c]); };
  // words to choose from in the editor: syllables, English
  const WORDS = [['SU I TI', 'SWITCH'], ['MA I NA SU', 'MINUS'], ['PU RA SU', 'PLUS'], ['KO I', 'COME'], ['I KE', 'GO'], ['MA TA', 'AGAIN'], ['DE GU TI', 'EXIT'], ['TO MA RE', 'STOP'], ['MA TE', 'WAIT'], ['HA YA KU', 'FASTER'], ['SU SU ME', 'FORWARD'], ['MA WA RE', 'TURN'], ['KI KE N', 'DANGER'], ['SI TA GA E', 'OBEY'], ['MA MO RE', 'PROTECT'], ['TO MO NI', 'TOGETHER']];
  G.script = { svg, caption, banner, box, WORDS, width: (t, size) => layout(t).w * size };
  if (typeof module !== 'undefined' && module.exports) module.exports = G;
})(typeof window !== 'undefined' ? window : globalThis);
