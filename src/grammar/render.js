/* Quanta — draws a level (one floor) in the visual grammar, as SVG markup in grid units (1 = g).
 * Used by the editor and by tools/render_level.js (headless previews). */
(function (root) {
  'use strict';
  const G = root.QuantaGrammar || (typeof require !== 'undefined' ? require('./geometry.js') : null);
  if (!G.script && typeof require !== 'undefined') require('./script.js');
  const C = G.C, K = C.COL;
  const f = (v) => (Math.round(v * 1000) / 1000).toString();
  const path = (P) => 'M' + P.map((p) => f(p[0]) + ',' + f(p[1])).join(' L') + ' Z';
  const line = (P) => 'M' + P.map((p) => f(p[0]) + ',' + f(p[1])).join(' L');

  function grid(x0, y0, x1, y1) {
    let t = '';
    for (let x = Math.ceil(x0); x <= x1; x++) t += `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y1}" stroke="${K.ink}" stroke-width="${x % 4 ? 0.025 : 0.05}" opacity="${x % 4 ? 0.09 : 0.16}"/>`;
    for (let y = Math.ceil(y0); y <= y1; y++) t += `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="${K.ink}" stroke-width="${y % 4 ? 0.025 : 0.05}" opacity="${y % 4 ? 0.09 : 0.16}"/>`;
    return t;
  }

  const colour = (c) => (c === 'M' ? K.M : c === 'P' ? K.P : K.ink);

  const discs = (D) => D.map(([x, y, r]) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}"/>`).join('');
  // at: how far the pulses, or the holes in a steady flow, have travelled (g); null: draw the band without them (the game draws them itself)
  function flowSvg(fl, walls = [], items = [], at = 0) {
    const shape = G.flowShape(fl);
    let t = `<path d="${path(shape)}" fill="${K.paper}" stroke="${K.paper}" stroke-width="${C.GAP * 2}" stroke-linejoin="round"/>`;
    if (fl.colour === 'A') {                       // alternating: long blocks, a thin tick at each change
      const id = 'fa' + fl.id, { ticks, blocks } = G.flowBlocks(fl, fl.period || 12);
      t += `<clipPath id="${id}"><path d="${path(shape)}"/></clipPath><g clip-path="url(#${id})"><path d="${path(shape)}" fill="${K.P}"/>`;
      for (const b of blocks) if (b.k % 2) t += `<path d="${path(b.shape)}" fill="${K.M}" stroke="${K.M}" stroke-width="0.02"/>`;
      for (const [a, b] of ticks) {                // a tick square across the band, run a little past both edges (the clip trims it)
        const u = G.v.unit(G.v.sub(b, a)), p = G.v.sub(a, u), q = G.v.add(b, u), L = `x1="${f(p[0])}" y1="${f(p[1])}" x2="${f(q[0])}" y2="${f(q[1])}"`;
        t += `<line ${L} stroke="${K.paper}" stroke-width="${0.12 + 2 * C.GAP}"/><line ${L} stroke="${K.ink}" stroke-width="0.12"/>`;
      }
      t += '</g>';
    } else if (fl.pulse && !fl.dead) {           // pulses: charge that fills and empties the outline of the band, with dots for its head and tail
      const id = 'fp' + fl.id; t += `<path d="${path(shape)}" fill="none" stroke="${colour(fl.colour)}" stroke-width="0.13"/>`;
      if (at !== null) { const { blocks, dots } = G.pulses(fl, at); t += `<clipPath id="${id}"><path d="${path(shape)}"/></clipPath><g clip-path="url(#${id})" fill="${colour(fl.colour)}">${blocks.map((b) => `<path d="${path(b)}"/>`).join('')}${discs(dots)}</g>`; }
    } else {
      t += `<path d="${path(shape)}" fill="${colour(fl.colour)}"${fl.dead ? ' fill-opacity="0"' : ''}/>` + (fl.dead ? `<path d="${path(shape)}" fill="none" stroke="${colour(fl.colour)}" stroke-width="0.13"/>` : '');
      if (at !== null && !fl.dead) t += `<clipPath id="fh${fl.id}"><path d="${path(shape)}"/></clipPath><g clip-path="url(#fh${fl.id})" fill="${K.paper}">${discs(G.holes(fl, at))}</g>`;
    }
    for (const sk of G.conduitShapes(fl, walls, items)) t += `<path d="${path(sk)}" fill="${K.ink}"/>`;
    return t;
  }

  const ITEM = {
    start: (it) => `<circle cx="${it.x}" cy="${it.y}" r="2.6" fill="none" stroke="${K.help}" stroke-width="0.1" stroke-dasharray="0.33 0.33"/>` + [0, 1, 2, 3, 4, 5].map((k) => `<circle cx="${f(it.x + Math.cos(k * 1.05) * (k ? 1.1 : 0))}" cy="${f(it.y + Math.sin(k * 1.05) * (k ? 1.1 : 0))}" r="0.3" fill="${K.P}"/>`).join(''),
    end: (it) => `<circle cx="${it.x}" cy="${it.y}" r="2.6" fill="none" stroke="${K.help}" stroke-width="0.1" stroke-dasharray="0.33 0.33"/><circle cx="${it.x}" cy="${it.y}" r="1.9" fill="none" stroke="${K.help}" stroke-width="0.1" stroke-dasharray="0.33 0.33"/><text x="${it.x}" y="${f(it.y + 0.3)}" text-anchor="middle" font-family="Archivo, sans-serif" font-stretch="125%" font-weight="700" font-size="0.85" fill="${K.help}">END</text>`,
    pipe: (it) => { const r = (it.d || 2) / 2; return `<circle cx="${it.x}" cy="${it.y}" r="${f(r + C.GAP)}" fill="${K.paper}"/><circle cx="${it.x}" cy="${it.y}" r="${f(r)}" fill="${K.ink}"/>`; },
    drain: (it) => grateRing(it, 1),
    source: (it) => grateRing(it, -1),
    via: (it) => `<circle cx="${it.x}" cy="${it.y}" r="${f(1.25 + C.GAP)}" fill="${K.paper}"/><circle cx="${it.x}" cy="${it.y}" r="1.25" fill="${K.ink}"/><circle cx="${it.x}" cy="${it.y}" r="0.96" fill="${K.paper}"/><circle cx="${it.x}" cy="${it.y}" r="0.66" fill="${K.ink}"/>` + (it.to && !it.hidden && !it.fed ? label(it.x + 1.7, it.y - 0.9, '↓ ' + it.to) : ''),
    observer: (it) => { const a = (it.dir || 90) * Math.PI / 180, sw = (it.sweep || 120) * Math.PI / 360, r = 1.4, L = it.reach || 6;
      return `<path d="M${f(it.x + r * Math.cos(a - sw))},${f(it.y + r * Math.sin(a - sw))} A${r},${r} 0 0 1 ${f(it.x + r * Math.cos(a + sw))},${f(it.y + r * Math.sin(a + sw))}" fill="none" stroke="${K.system}" stroke-width="0.08" stroke-dasharray="0.18 0.25"/>`
        + `<line x1="${it.x}" y1="${it.y}" x2="${f(it.x + L * Math.cos(a))}" y2="${f(it.y + L * Math.sin(a))}" stroke="${K.system}" stroke-width="0.15"/>`
        + `<g transform="translate(${it.x} ${it.y}) rotate(${(it.dir || 90) - 90})"><path d="M-1.1,0 Q0,0.92 1.1,0 Q0,-0.33 -1.1,0 Z" fill="${K.paper}"/><circle cx="0" cy="0.2" r="0.28" fill="${K.ink}"/></g>`; },
    emitter: (it) => [0, 1, 2].map((k) => `<circle cx="${it.x}" cy="${it.y}" r="${f(1.6 + k * 2.4)}" fill="none" stroke="${K.third}" stroke-width="${[0.18, 0.12, 0.07][k]}"/>`).join('') + `<circle cx="${it.x}" cy="${it.y}" r="0.6" fill="${K.third}" stroke="${K.ink}" stroke-width="0.16"/>`,
    checkpoint: (it) => { const r = (it.d || 12) / 2, h = (it.entry || 3) / 2, r0 = Math.sqrt(r * r - h * h) - 0.3; let t = `<circle cx="${it.x}" cy="${it.y}" r="${r + 2}" fill="${K.ink}"/><circle cx="${it.x}" cy="${it.y}" r="${r}" fill="${K.paper}"/>`;
      for (const e of it.entries || []) { const a = e * Math.PI / 180, u = [Math.cos(a), Math.sin(a)], n = [-u[1], u[0]], P = (s2, k) => [it.x + u[0] * s2 + n[0] * k, it.y + u[1] * s2 + n[1] * k]; t += `<path d="${path([P(r0, -h), P(r + 2.6, -h), P(r + 2.6, h), P(r0, h)])}" fill="${K.paper}"/>`; }
      if (!it.noGates) for (const e of (it.shut || []).concat(it.back || [])) t += gate(it, e).map((P) => `<path d="${path(P)}" fill="${K.ink}"/>`).join('');
      if (it.count && !it.noCount) t += `<g fill="${K.paper}">${discs(halo(it, it.count === true ? 18 : it.count))}</g>`;
      return t; },
    stone: (it) => `<circle cx="${it.x}" cy="${it.y}" r="0.85" fill="${K.dense}"/>`,
    cargo: (it) => `<circle cx="${it.x}" cy="${it.y}" r="0.95" fill="${K.dense}"/><circle cx="${it.x}" cy="${it.y}" r="0.3" fill="${colour(it.charge || 'P')}"/>`,
    core: (it) => `<circle cx="${it.x}" cy="${it.y}" r="0.58" fill="none" stroke="${K.ink}" stroke-width="0.16"/><circle cx="${it.x}" cy="${it.y}" r="0.2" fill="${K.ink}"/>`,
    grate: (it) => { const L = it.len || 4, h = it.depth || 1, vert = it.dir === 'v', k = it.lean || 1, [bb, bf] = it.bridge || [0, 0];
      let t = `<g transform="translate(${it.x} ${it.y}) rotate(${vert ? 90 : 0})"><rect x="0" y="${f(-h - bb * C.GAP)}" width="${L}" height="${f(h + (bb + bf) * C.GAP)}" fill="${colour(it.colour || 'M')}"/>`;
      for (let x = 0; x < L - 0.01; x += 2 / 3) t += k > 0 ? `<path d="M${f(x)},0 L${f(x + 1 / 3)},0 L${f(x + 1 / 3 + h * 2 / 3)},${-h} L${f(x + h * 2 / 3)},${-h} Z" fill="${K.ink}"/>` : `<path d="M${f(x + h * 2 / 3)},0 L${f(x + h * 2 / 3 + 1 / 3)},0 L${f(x + 1 / 3)},${-h} L${f(x)},${-h} Z" fill="${K.ink}"/>`;
      return t + '</g>'; },
    text: (it) => { const own = it.colour === 'P' ? K.P : it.colour === 'M' ? K.M : it.colour === 'T' ? K.third : '#8A8070', B = it.banner && G.script.banner(it), sheet = (P, col) => `<path d="${path(P)}" fill="${col}"/>`;
      const t = (B ? sheet(B.out, it.banner === 'colour' ? own : K.ink) + (it.banner === 'frame' ? sheet(B.in, K.paper) : '') : '') + G.script.svg(it.text || '', it.x, it.y, it.size || 2, it.banner === 'colour' ? K.paper : own, it.colour === 'X' ? 'T' : it.colour, it) + (it.caption && !it.noCaption ? caption(it) : '');
      return it.turn ? `<g transform="rotate(${it.turn} ${it.x} ${it.y})">${t}</g>` : t; },
    poster: (it) => { // propaganda: a halftone picture of a charge, on the half grid
      const S = it.size || 10, R = S / 2, col = it.charge === 'M' ? K.M : K.P; let t = '';
      const on = (x, y) => { const bar = (a, b) => Math.min(1, Math.max(0, (0.21 * S - Math.abs(b)) / (0.05 * S))) * Math.min(1, Math.max(0, (R - Math.abs(a)) / (0.28 * S))); return it.charge === 'M' ? Math.min(1, Math.max(0, (R - Math.hypot(x, y)) / (0.16 * S))) * (Math.abs(y) < 0.1 * S ? 0 : 1) : Math.max(bar(x, y), bar(y, x)); };
      for (let y = -R; y <= R + 1e-6; y += 0.5) for (let x = -R; x <= R + 1e-6; x += 0.5) { const v = on(x, y) * 0.24; if (v > 0.02) t += `M${f(it.x + x - v)},${f(it.y + y)} a${f(v)},${f(v)} 0 1 0 ${f(2 * v)},0 a${f(v)},${f(v)} 0 1 0 ${f(-2 * v)},0 `; }
      return `<path d="${t}" fill="${col}"/>`; },
  };
  function grateRing(it, lean) {
    const r = (it.d || 3) / 2, ri = r * 0.55, n = 14, col = colour(it.colour || (lean > 0 ? 'M' : 'P'));
    let t = `<circle cx="${it.x}" cy="${it.y}" r="${f(r + C.GAP)}" fill="${K.paper}"/><circle cx="${it.x}" cy="${it.y}" r="${f(r)}" fill="${K.ink}"/><circle cx="${it.x}" cy="${it.y}" r="${f(r - 0.16)}" fill="${col}"/>`;
    for (let k = 0; k < n; k++) { const a = k * 2 * Math.PI / n, w = Math.PI / n * 0.9, tw = lean * 0.5, P = (rr, aa) => `${f(it.x + rr * Math.cos(aa))},${f(it.y + rr * Math.sin(aa))}`; t += `<path d="M${P(r, a)} L${P(r, a + w)} L${P(ri, a + w + tw)} L${P(ri, a + tw)} Z" fill="${K.ink}"/>`; }
    return t + `<circle cx="${it.x}" cy="${it.y}" r="${f(ri)}" fill="${K.ink}"/>`;
  }
  // a current standing still: its scanlines, one every 18g
  function currentSvg(c) { const L = G.currentLine(c); let t = ''; for (let s = 6; s < G.plLen(L); s += 18) { const [a, b] = G.currentBar(c, L, s); t += `<path d="M${f(a[0])},${f(a[1])} L${f(b[0])},${f(b[1])}" stroke="${K.ink}" stroke-width="0.14"/>`; } return t; }
  const captionColour = (it) => (it.banner === 'colour' || it.banner === 'black' ? K.paper : K.ink);
  /* The gate in an exit: two halves that slide out of the sides of the opening and meet, with a hairline of paper between them. u: how far it is
   * open, 0..1. → two shapes */
  function gate(it, way, u = 0) {
    const r = (it.d || 12) / 2, h = (it.entry || 3) / 2, a = way * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), at = (d, k) => [it.x + c * d - s * k, it.y + s * d + c * k], lip = 0.07 + (h - 0.07) * u;
    return u >= 1 ? [] : [-1, 1].map((k) => [at(r, k * lip), at(r + 1.7, k * lip), at(r + 1.7, k * (h + 0.3)), at(r, k * (h + 0.3))]);
  }
  /* The count round a checkpoint: a blank circle for each of n particles, from one side of the entry round to the other; with more openings, in the arcs between them. → [[x, y, r], …] */
  function halo(it, n) {
    const R = (it.d || 12) / 2 + 2.1, open = Math.asin(Math.min(1, (it.entry || 3) / 2 / R)) + 0.2, turn = 2 * Math.PI, ways = it.entries && it.entries.length ? it.entries : [90], first = ways[0] * Math.PI / 180;
    const at = [...new Set(ways.map((a) => (((a - ways[0]) % 360) + 360) % 360))].sort((a, b) => a - b).map((a) => a * Math.PI / 180), arcs = at.map((a, i) => ({ from: a + open, len: (at[i + 1] || turn) - a - 2 * open, n: 0 })).filter((a) => a.len >= 0);
    for (let k = 0; k < n; k++) arcs.reduce((a, b) => (b.len / (b.n + 1) > a.len / (a.n + 1) ? b : a)).n++;
    const step = Math.min(...arcs.map((a) => a.len / Math.max(1, a.n - 1))), r = Math.min(0.62, 0.22 * step * R + 0.02);
    return arcs.flatMap((a) => Array.from({ length: a.n }, (_, k) => { const t = first + a.from + (a.n > 1 ? k * a.len / (a.n - 1) : a.len / 2); return [it.x + R * Math.cos(t), it.y + R * Math.sin(t), r]; }));
  }
  function caption(it) { const c = G.script.caption(it), e = String(it.caption).replace(/[&<]/g, (x) => (x === '&' ? '&amp;' : '&lt;')); return `<text x="${f(c.x)}" y="${f(c.y)}" font-family="Archivo, sans-serif" font-stretch="125%" font-weight="700" font-size="${f(c.size)}" fill="${captionColour(it)}">${e}</text>`; }
  const label = (x, y, s) => `<text x="${f(x)}" y="${f(y)}" font-family="Archivo, sans-serif" font-stretch="125%" font-weight="700" font-size="0.62" letter-spacing="0.1" fill="${K.ink}">${s}</text>`;

  /* svg markup for one floor. opts: { play: true (without the start and end marks, the captions and the count: the game draws those itself), pulses: (see flowSvg), box:[x0,y0,x1,y1], grid:true, paper: true (the sheet under it), sheets: [box, …] (the paper is these together, with one line round it, and nothing is drawn outside), only: a box (what does not reach into it is left out), below: floor (drawn faintly), sel: id, marks: [{at:[x,y], level}] } */
  function floorSvg(floor, opts = {}) {
    const [x0, y0, x1, y1] = opts.box || [0, 0, 32, 70];
    let t = opts.paper === false ? '' : `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="${K.paper}"/>`;
    if (opts.sheets) { const R = (b, o) => `<rect x="${b[0]}" y="${b[1]}" width="${f(b[2] - b[0])}" height="${f(b[3] - b[1])}"${o}/>`, all = (o) => opts.sheets.map((b) => R(b, o)).join(''); t = all(` stroke="${K.ink}" stroke-width="0.24"`) + `<g fill="${K.paper}">${all('')}</g><clipPath id="sheets">${all('')}</clipPath><g clip-path="url(#sheets)">`; }
    if (opts.grid !== false) t += grid(x0, y0, x1, y1);
    if (opts.below) t += `<g opacity="0.13">${[...G.wallOutlines(opts.below).values()].map((S) => S.map((P) => `<path d="${path(P)}" fill="${K.ink}"/>`).join('')).join('')}</g>`;
    const items = floor.items || [], o = opts.only, near = (e) => { if (!o) return true; const b = bounds(e); return b[2] > o[0] && b[0] < o[2] && b[3] > o[1] && b[1] < o[3]; };
    for (const it of items.filter((i) => i.type === 'poster' && near(i))) t += wrap(it, ITEM.poster(it), opts);
    for (const it of items.filter((i) => i.type === 'mass' && i.pts && i.pts.length > 2 && near(i))) t += wrap(it, `<path d="${path(it.pts)}" fill="${K.ink}"/>`, opts);
    for (const it of items.filter((i) => i.type === 'checkpoint' && near(i))) t += wrap(it, ITEM.checkpoint(opts.play ? Object.assign({}, it, { noCount: true, noGates: true }) : it), opts);
    for (const [w, shapes] of G.wallOutlines(floor)) if (near(w)) t += wrap(w, shapes.map((P) => `<path d="${path(P)}" fill="${K.ink}"/>`).join(''), opts);
    for (const fl of floor.flows || []) if (fl.pts.length > 1 && near(fl)) t += wrap(fl, flowSvg(fl, floor.walls || [], items, opts.pulses === undefined ? 0 : opts.pulses), opts);
    for (const it of items.filter((i) => i.type !== 'checkpoint' && i.type !== 'mass' && i.type !== 'poster' && !(opts.play && ['start', 'end'].includes(i.type)) && near(i))) if (ITEM[it.type]) t += wrap(it, ITEM[it.type](opts.play && it.type === 'text' ? Object.assign({}, it, { noCaption: true }) : it.type === 'grate' ? Object.assign({}, it, { bridge: G.grateBridge(it, floor.flows || []) }) : it.type === 'via' && (floor.flows || []).some((f) => G.flowEnds(f).some((p) => Math.hypot(p[0] - it.x, p[1] - it.y) < 1)) ? Object.assign({}, it, { fed: true }) : it), opts);
    if (!opts.play) for (const c of floor.currents || []) if (c.pts.length > 1) t += wrap(c, currentSvg(c), opts);      // in the game they move: game.js draws them
    for (const m of opts.marks || []) t += `<circle cx="${f(m.at[0])}" cy="${f(m.at[1])}" r="1.2" fill="none" stroke="${m.level === 'error' ? '#D6331E' : '#C08A00'}" stroke-width="0.18"/>`;
    return opts.sheets ? t + '</g>' : t;
  }
  // the box an element is drawn in, with room to spare
  function bounds(e) { const P = e.pts || (e.type === 'text' ? G.script.box(e) : [[e.x, e.y]]), m = e.pts || e.type === 'text' ? 5 : Math.max(9, (e.size || 0) / 2, e.reach || 0, e.len || 0), x = P.map((p) => p[0]), y = P.map((p) => p[1]); return [Math.min(...x) - m, Math.min(...y) - m, Math.max(...x) + m, Math.max(...y) + m]; }
  const wrap = (o, inner, opts) => `<g data-id="${o.id}"${opts.sel === o.id ? ' class="sel"' : ''}>${inner}</g>`;

  G.render = { gate, bounds, floorSvg, grid, path, line, ITEM, currentSvg, halo, captionColour };
  if (typeof module !== 'undefined' && module.exports) module.exports = G;
})(typeof window !== 'undefined' ? window : globalThis);
