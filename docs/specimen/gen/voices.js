// Voices, syllabic v2: every syllable hangs from a right-hand leg. Consonant = shape on the leg,
// vowel = how the leg ends, voicing = the wedge head at the top of the leg. Emphasis = heavier weight, names = Mincho.
const fs = require('fs');
const OUT = process.argv[2];
const { G, P, sample, outline, INK, PAPER, PANEL, PLUS, MINUS, DENSE, MUTED, GOLD, F, kicker, h1, lede, cap, small, board } = require('./lib.js');

const CONS = {
  '': ['M30,22 L74,22'],
  k: ['M72,26 Q26,50 26,53 Q26,56 72,80'],
  s: ['M74,22 Q16,52 70,84'],
  t: ['M14,20 L74,20', 'M34,20 L34,58'],
  n: ['M20,28 L20,58 Q20,74 40,74 L74,74'],
  h: ['M26,16 L26,88', 'M26,52 L74,52'],
  m: ['M14,22 L74,22', 'M16,22 Q34,62 74,66'],
  y: ['M18,90 L18,50 Q18,20 46,20 L74,20'],
  r: ['M74,36 Q44,18 30,38 Q22,56 48,60'],
  w: ['M14,20 L74,20', 'M30,20 L30,50', 'M52,20 L52,62'],
};
const LEG = {
  a: 'M74,14 L74,94',
  i: 'M74,14 L74,70 Q74,88 92,88 L102,88',
  u: 'M74,14 L74,70 Q74,88 56,88 L44,88',
  e: 'M74,14 L74,50 Q74,64 60,64 L54,64',
  o: 'M74,14 L74,52',
};
const VOICED = { g: 'k', z: 's', d: 't', b: 'h', p: 'h' };
const tf = (d, sx = 1, sy = 1, dx = 0, dy = 0) => P(d).map((s) => [s[0], ...s.slice(1).map((v, i) => (i % 2 ? v * sy + dy : v * sx + dx))]);
// a stroke with options: head (wedge flare at start), weight
const stroke = (d, o = {}) => ({ pts: sample(tf(d, o.sx, o.sy, o.dx, o.dy)), head: !!o.head, leg: !!o.leg });
function syl(tok) {
  let sm = false; if (tok.endsWith('.s')) { sm = true; tok = tok.slice(0, -2); }
  let list;
  if (tok === 'N') list = [stroke('M20,30 L50,58'), stroke('M50,30 L80,58'), stroke('M16,82 L84,82')];
  else if (tok === '-') list = [stroke('M16,54 L84,54')];
  else { const v = tok.slice(-1), c0 = tok.slice(0, -1), c = VOICED[c0] !== undefined ? VOICED[c0] : c0;
    let leg = LEG[v];
    if (c0 === 'p') leg = leg.replace('M74,14', 'M48,18 Q46,-4 64,-4 Q74,-2 74,22');
    else if (VOICED[c0] !== undefined) leg = leg.replace('M74,14', 'M46,-2 Q70,2 74,26');
    list = [stroke(leg, { leg: true }), ...CONS[c].map((d) => stroke(d))]; }
  if (sm) list = list.map((s) => ({ ...s, pts: s.pts.map((p) => ({ ...p, x: p.x * 0.58 + 6, y: p.y * 0.58 + 40, s: p.s * 0.58 })) }));
  return list;
}
const SK = { plus: -9, dense: 0, minus: 9 };
function sweep(list, col, mode, weight = 5.2) {
  return list.map(({ pts, head, leg }) => { const Ls = pts[pts.length - 1].s; let tl = mode === 'plus' ? Math.min(0.36 * Ls, 26) : mode === 'minus' ? 0 : Math.min(0.26 * Ls, 18); if (leg && tl) tl = Math.min(tl, 7);
    const w = (p) => { let h = weight; if (p.s < 5) h *= 0.8 + 0.2 * p.s / 5; if (head && p.s < 20) h = weight + (20 - p.s) / 20 * 12; if (tl && Ls - p.s < tl) h *= Math.max(0.12, (Ls - p.s) / tl); return h; };
    return `<path d="${outline(pts, w, w)}" fill="${col}"/>`; }).join('');
}
// Mincho, for names
const THICK = 6.2, THIN = 1.7;
function mincho(list, col) {
  return list.map(({ pts }) => { const n = pts.length, Ls = pts[n - 1].s, e = pts[n - 1], e0 = pts[Math.max(0, n - 4)], the = Math.atan2(e.y - e0.y, e.x - e0.x);
    const endH = Math.abs(Math.cos(the)) > 0.85, endV = Math.abs(Math.sin(the)) > 0.92, tl = Math.min(0.32 * Ls, 24);
    const w = (p) => { let h = THIN + (THICK - THIN) * Math.pow(Math.abs(Math.sin(p.th)), 1.5); if (p.s < 4) h += (4 - p.s) * 0.45; if (!endH && !endV && Ls - p.s < tl) h = Math.max(h, THICK * 0.8) * Math.max(0.05, (Ls - p.s) / tl); return h; };
    let s = `<path d="${outline(pts, w, w)}" fill="${col}"/>`;
    if (endH) { const tx = Math.cos(the), ty = Math.sin(the); let ux = -ty, uy = tx; if (uy > 0) { ux = -ux; uy = -uy; } const q = (a, b) => `${(e.x + tx * a + ux * b).toFixed(1)},${(e.y + ty * a + uy * b).toFixed(1)}`;
      s += `<path d="M${q(-14, THIN)} L${q(-3, 10)} L${q(2, -THIN * 1.4)} L${q(-6, -THIN)} Z" fill="${col}"/>`; }
    return s; }).join('');
}
const cellSvg = (tok, size, mode = 'dense', col = INK, op = 1, face = 'sweep', join = false) => { const sm = tok.endsWith('.s'), vb = sm ? '0 -4 68 108' : '-4 -4 108 108', w = sm ? size * 68 / 108 : size;
  return `<svg width="${w}" height="${size}" viewBox="${vb}" aria-hidden="true" style="opacity: ${op}; flex-shrink: 0${join ? `; margin-right: ${-size * 0.2}px` : ''}"><g transform="translate(50 50) skewX(${SK[mode]}) translate(-50 -50)">${face === 'mincho' ? mincho(syl(tok), col) : sweep(syl(tok), col, mode, face === 'bold' ? 8.4 : 5.2)}</g></svg>`; };
const sepSvg = (end, size) => { const dot = (y) => `<path d="M50,${y - 7} L57,${y} L50,${y + 7} L43,${y} Z" fill="${INK}"/>`; return `<svg width="${size * 0.5}" height="${size}" viewBox="25 -4 50 108" aria-hidden="true">${end ? dot(36) + dot(68) : dot(52)}</svg>`; };
const markSvg = (open, size, face) => { const st = open ? [stroke('M50,34 L50,96')] : [stroke('M50,4 L50,66')]; const dy = open ? 14 : 86;
  return `<svg width="${size * 0.5}" height="${size}" viewBox="25 -4 50 108" aria-hidden="true">${face === 'mincho' ? mincho(st, INK) : sweep(st, INK, 'dense')}<path d="M50,${dy - 8} L58,${dy} L50,${dy + 8} L42,${dy} Z" fill="${INK}"/></svg>`; };
const joins = (t, j, joined) => joined && j < t.length - 1 && /i$/.test(t[j]) && !t[j].endsWith('.s');
const write = (words, size, mode, face = 'sweep', joined = false) => { let out = ''; words.forEach((w, i) => { const t = w.t || w;
  out += t.map((x, j) => cellSvg(x, size, mode, INK, 1, face, joins(t, j, joined))).join('');
  out += sepSvg(i === words.length - 1, size); });
  return `<div style="display: flex; align-items: center">${out}</div>`; };
const writeHL = (words, size, face = 'sweep') => { const bar = face === 'mincho' ? Math.max(2, size * 0.035) : size * 0.096, top = size * (18 / 108) - bar / 2;
  return `<div style="display: flex; align-items: center; gap: ${size * 0.42}px">${words.map((w, i) => `<div style="position: relative; display: flex">${(w.t || w).map((x) => cellSvg(x, size, 'dense', INK, 1, face)).join('')}<div style="position: absolute; left: ${size * 0.04}px; right: ${size * 0.26}px; top: ${top}px; height: ${bar}px; background: ${INK}"></div></div>`).join('')}${sepSvg(true, size)}</div>`; };
const morph = (words, size, mode, face = 'sweep') => `<div style="display: flex; align-items: center">${words.map((w) => (w.emph ? `<div style="width: ${size * 0.5}px"></div>` : '') + (w.t || w).map((t) => `<div style="position: relative; width: ${t.endsWith('.s') ? size * 68 / 108 : size}px; height: ${size}px; flex-shrink: 0">${cellSvg(t, size, mode, INK, 0.22, face)}<div style="position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; ${F} font-stretch: 125%; font-weight: 700; font-size: ${t.endsWith('.s') ? size * 0.24 : size * 0.3}px; color: ${INK}">${t === '-' ? 'ː' : t.replace('.s', '')}</div></div>`).join('') + `<div style="width: ${size * 0.5}px"></div>`).join('')}</div>`;

function page() {
  const W = 1600, H = 1620;
  const cons = ['', 'k', 's', 't', 'n', 'h', 'm', 'y', 'r', 'w', 'g', 'z', 'd', 'b', 'p'];
  const gaps = { yi: 1, ye: 1, wi: 1, wu: 1, we: 1 };
  const chart = `<div style="display: grid; grid-template-columns: 34px repeat(${cons.length}, minmax(0, 1fr)); row-gap: 4px; align-items: center">
<div></div>${cons.map((c, i) => `<div style="text-align: center; ${F} font-stretch: 125%; font-size: 12px; font-weight: 700; color: ${i >= 10 ? GOLD : INK}; ${i === 10 ? 'border-left: 1px solid rgba(22,19,15,0.25)' : ''}">${c || '–'}</div>`).join('')}
${['a', 'i', 'u', 'e', 'o'].map((v) => `<div style="${F} font-stretch: 125%; font-size: 12px; font-weight: 700; color: ${INK}">${v}</div>${cons.map((c, i) => `<div style="display: flex; justify-content: center; ${i === 10 ? 'border-left: 1px solid rgba(22,19,15,0.25)' : ''}">${gaps[c + v] ? '<div style="width: 60px; height: 60px"></div>' : cellSvg(c + v, 60)}</div>`).join('')}`).join('')}</div>`;
  const extras = [['N', 'n closing a syllable'], ['-', 'long vowel'], ['tu.s', 'small tu: doubles the next consonant'], ['a.s', 'small vowel: fa = hu + small a']];
  const voice = (mode, col, name, words, eng, face, note) => `<div style="display: flex; flex-direction: column; gap: 10px; border-top: 1px solid rgba(22,19,15,0.18); padding-top: 18px">
<div style="display: flex; gap: 10px; align-items: center"><div style="width: 12px; height: 12px; border-radius: 50%; background: ${col}"></div>${cap(name)}</div>
<div style="display: grid; grid-template-columns: 70px 1fr; row-gap: 8px; align-items: center">
<div>${small('0.0 s')}</div>${write(words, 56, mode, face)}
<div>${small('0.5 s')}</div>${morph(words, 56, mode, face)}
<div>${small('1.0 s')}</div><div style="${F} font-size: 26px; font-weight: 500; color: ${INK}">${eng}</div></div>${small(note)}</div>`;
  const plusW = [['hu', 'o.s', 'ro', '-'], ['za'], ['ka', 're', 'N', 'to']];
  const minusW = [['ta', '-', 'N'], ['a', 'ge', 'i', 'N', 'su', 'to'], ['i', 'tu.s', 'to']];
  const hlW = [['hu', 'o.s', 'ro', '-'], ['za'], ['ka', 're', 'N', 'to']];
  const thirdW = [['yu', '-'], ['ki', 'ya.s', 'N'], ['bi', '-'], ['bo', 'su']];
  const thirdCells = thirdW.map((w, wi) => { const sq = (l, dy) => l.map((s) => ({ ...s, pts: s.pts.map((p) => ({ ...p, x: p.x * 0.8 + 10, y: p.y * 0.46 + dy, s: p.s * 0.6 })) }));
    let out = `<svg width="62" height="62" viewBox="-4 -4 108 108" aria-hidden="true">${sweep(syl(w[0]), INK, 'dense')}</svg>`;
    for (let i = 1; i < w.length; i += 2) { const a = syl(w[i]), b = w[i + 1] ? syl(w[i + 1]) : null; const list = b ? [...sq(a, 2), ...sq(b, 52)] : a;
      out += `<svg width="62" height="62" viewBox="-4 -4 108 108" aria-hidden="true">${sweep(list, INK, 'dense')}</svg>`; }
    return out + (wi === thirdW.length - 1 ? sepSvg(true, 62) : ''); }).join('');
  const legDemo = ['ka', 'ki', 'ku', 'ke', 'ko', 'ga', 'pa'].map((t) => `<div style="display: flex; flex-direction: column; align-items: center; gap: 2px">${cellSvg(t, 64)}<div style="${F} font-size: 12px; color: ${MUTED}">${t}</div></div>`).join('');
  const inner = `<div style="display: flex; flex-direction: column; gap: 14px">${kicker('Quanta · script · 08 · syllabic')}${h1('Voices, written in syllables')}${lede('Cuneiform was mostly a syllabary, and so is katakana. English goes through it the way loanwords go through Japanese: every consonant wants a vowel, l and r fall together, f becomes h with a small vowel. “Current” comes out as ka·re·n·to. Every syllable hangs from one right-hand leg, as Devanagari consonants hang from theirs. Each voice has its own face: Plus writes Sweep, Minus writes Mincho.', 1100)}</div>
<div style="display: flex; gap: 44px">
<div style="display: flex; flex-direction: column; gap: 12px">${cap('The chart')}${chart}
<div style="display: flex; gap: 26px">${extras.map(([t, d]) => `<div style="display: flex; gap: 8px; align-items: center">${cellSvg(t, 50)}<div style="width: 120px">${small(d)}</div></div>`).join('')}</div></div>
<div style="display: flex; flex-direction: column; gap: 12px; width: 360px">${cap('One leg, three jobs')}<div style="display: flex; gap: 2px">${legDemo}</div>
${small('<b>Consonant</b>: the shape joined to the leg on its left. Ten shapes.')}
${small('<b>Vowel</b>: how the leg ends. Straight down for a, a foot to the right for i, a foot to the left for u, short with a hook to the left for e, short and plain for o. The leg’s end is never tapered, so the vowel always shows.')}
${small('<b>Voicing</b>: the leg starts with a slant from the left (k→g, s→z, t→d, h→b), or with a small hook from the left for p. One stroke with the leg, like the foot at the bottom.')}
${small('Words are separated by a middle dot, as katakana does for loanwords; two dots end a sentence.')}</div></div>
${voice('dense', PLUS, 'Plus speaks · in Sweep', plusW, 'Follow the current.', 'sweep', 'Plus has the plain, flowing face.')}
${voice('dense', MINUS, 'Minus speaks · in Mincho', minusW, 'Turn against it.', 'mincho', 'Minus has the contrasted book face. A wall of text tells you whose voice it is from across the room: the face, not the colour, does it.')}
<div style="display: flex; flex-direction: column; gap: 12px; border-top: 1px solid rgba(22,19,15,0.18); padding-top: 18px">${cap('Test: a headline joining each word, as in Devanagari')}
<div style="display: flex; gap: 48px; align-items: center">${writeHL(hlW, 56, 'sweep')}${writeHL(hlW, 56, 'mincho')}</div>
${small('Every leg already starts at the same height, so a bar there joins a word into one shape and its breaks replace the word dots. It holds up because the vowel and voicing live at the foot and the start of the leg; the cost is that consonants with their own top bar (t, m, w and the bare vowel) lose a little of their outline. Left Sweep, right Mincho.')}</div>
<div style="display: flex; gap: 56px; border-top: 1px solid rgba(22,19,15,0.18); padding-top: 18px">
<div style="display: flex; flex-direction: column; gap: 10px; width: 620px"><div style="display: flex; gap: 10px; align-items: center"><div style="width: 12px; height: 12px; border-radius: 50%; background: linear-gradient(90deg, ${PLUS} 50%, ${MINUS} 50%)"></div>${cap('The third writes')}</div>
<div style="display: flex; align-items: center">${thirdCells}</div>${small('Upright, never translated, no word dots: every word starts with one single syllable and continues in stacked pairs, so a single sign means a new word. For us only: yuː · kyaN · biː · bosu, “you can be both”.')}</div>
<div style="display: flex; flex-direction: column; gap: 14px">${cap('Joins, where the pen allows')}
<div style="display: flex; gap: 18px; align-items: center"><div style="width: 70px">${small('apart')}</div>${write([['a', 'i'], ['si', '-'], ['i', 'tu.s', 'to']], 52, 'dense')}</div>
<div style="display: flex; gap: 18px; align-items: center"><div style="width: 70px">${small('joined')}</div>${write([['a', 'i'], ['si', '-'], ['i', 'tu.s', 'to']], 52, 'dense', 'sweep', true)}</div>
${small('“I see it”: a·i · siː · i·t·to. The foot of an i points at the next sign, so in quick writing it runs on into it, like a Latin ligature. Small signs sit tight against the sign before them.')}
</div></div>`;
  return board('Voices.dc.html', 'Voices', W, H, inner);
}
const b = page();
if (OUT === '--html') { const L = require('./lib.js'), m = b.html.match(/<div style="width: (\d+)px; height: (\d+)px[^>]*>\n([\s\S]*)\n<\/div>\n/); fs.writeFileSync(`${process.argv[3] || '.'}/voices.html`, L.standalone('Quanta · the voices: script', +m[1], +m[2], m[3])); console.log('wrote voices.html'); process.exit(0); }
fs.writeFileSync(`${OUT}/${b.file}`, b.html); console.log(b.file, b.html.length);
const cons = ['', 'k', 's', 't', 'n', 'h', 'm', 'y', 'r', 'w', 'g', 'z', 'd', 'b', 'p'];
fs.writeFileSync('/tmp/syll2.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="470"><rect width="1100" height="470" fill="${PAPER}"/>${['a', 'i', 'u', 'e', 'o'].map((v, j) => cons.map((c, i) => `<g transform="translate(${i * 72 + 6} ${j * 76 + 6})">${cellSvg(c + v, 68)}</g>`).join('')).join('')}${['N', '-', 'tu.s', 'a.s'].map((t, i) => `<g transform="translate(${i * 72 + 6} 392)">${cellSvg(t, 68)}</g>`).join('')}</svg>`);
