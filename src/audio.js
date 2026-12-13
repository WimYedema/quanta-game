/* Quanta — sound. Music with meaning: every state is a note (Plus high, Minus low, Dense a soft thud), resonators keep time with a tick,
 * swiping on their beat climbs a chord, and the world answers with small sounds (radiation clicks, drains gulp, sources bubble).
 * Nothing here decides anything: it plays the events the simulation emits (sim.events). WebAudio only starts after a key or a touch. */
(function (root) {
  'use strict';
  let ctx = null, master = null, muted = false, last = {};
  try { muted = localStorage.getItem('quanta.mute') === '1'; } catch (e) { /* storage unavailable */ }

  function start() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.22; master.connect(ctx.destination);
  }
  function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.22; try { localStorage.setItem('quanta.mute', m ? '1' : '0'); } catch (e) { /* ignore */ } }

  // one voice: an oscillator through an envelope (attack a, then decays over d seconds)
  function tone(freq, d, type, gain, opts) {
    if (!ctx || muted) return;
    opts = opts || {};
    const t = ctx.currentTime + (opts.at || 0), o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain || 0.3, t + (opts.a || 0.008)); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + d + 0.05);
  }
  function noise(d, gain, hp) {
    if (!ctx || muted) return;
    const n = Math.max(1, Math.floor(ctx.sampleRate * d)), buf = ctx.createBuffer(1, n, ctx.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = buf; f.type = 'highpass'; f.frequency.value = hp || 2000; g.gain.value = gain || 0.2;
    s.connect(f); f.connect(g); g.connect(master); s.start();
  }

  // A minor pentatonic: the notes of the game
  const A3 = 220, C4 = 261.63, E4 = 329.63, A4 = 440, C5 = 523.25, E5 = 659.25, G5 = 783.99, A5 = 880, C6 = 1046.5;
  const STATE_NOTE = { P: E5, M: A3, N: E4, H: G5, I: C5 };
  const CHORD = [A4, C5, E5, A5, C6, E5 * 2];

  function play(e) {
    const now = ctx ? ctx.currentTime : 0, key = e.k + (e.k === 'beat' ? e.zone : '');
    if (last[key] != null && now - last[key] < (e.k === 'hit' || e.k === 'drain' || e.k === 'source' ? 0.04 : 0.01)) return;   // no machine-gun repeats
    last[key] = now;
    switch (e.k) {
      case 'switch':
        if (e.to === 'D') { tone(110, 0.35, 'sine', 0.35, { to: 70 }); tone(55, 0.3, 'triangle', 0.2); }
        else if (e.to === 'I') { tone(110, 0.3, 'sine', 0.25, { to: 80 }); tone(C5, 0.35, 'triangle', 0.18); }   // heavy and charged: the thud and a note together
        else tone(STATE_NOTE[e.to] || A4, 0.32, 'triangle', 0.22);
        break;
      case 'beat': if (!e.done) tone(e.inside ? 1760 : 1320, 0.05, 'sine', e.inside ? 0.12 : 0.04); break;
      case 'reso':
        if (e.ok) { const n = CHORD[Math.min(CHORD.length - 1, e.streak - 1)]; tone(n, 0.9, 'sine', 0.22, { a: 0.004 }); tone(n * 2, 0.5, 'sine', 0.06); }
        else if (!e.lapsed) { tone(116, 0.22, 'sawtooth', 0.08); tone(123, 0.22, 'sawtooth', 0.08); }
        break;
      case 'open': [A4, C5, E5, A5].forEach((f, i) => tone(f, 0.8, 'triangle', 0.18, { at: i * 0.09 })); break;
      case 'gate': tone(180, 0.18, 'square', 0.06, { to: 90 }); break;
      case 'hit': noise(0.025, 0.25, 3000); break;
      case 'recapture': tone(1320, 0.07, 'sine', 0.08); break;
      case 'drain': tone(220, 0.14, 'sine', 0.12, { to: 70 }); break;
      case 'decay': tone(330, 0.25, 'sine', 0.05, { to: 160 }); break;   // a lost particle fades
      case 'source': tone(500, 0.08, 'sine', 0.08, { to: 950 }); break;
      case 'plug': tone(150, 0.25, 'sine', 0.25, { to: 60 }); tone(C5, 0.3, 'triangle', 0.1, { at: 0.08 }); break;
      case 'core': [A4, E5, A5].forEach((f, i) => tone(f, 0.5, 'sine', 0.14, { at: i * 0.06 })); break;
      case 'lostcore': [A5, E5, A4].forEach((f, i) => tone(f, 0.4, 'triangle', 0.12, { at: i * 0.08 })); break;
      case 'corehome': tone(C6, 0.3, 'sine', 0.06); break;
      case 'won': [A4, C5, E5, A5, C6].forEach((f, i) => tone(f, 1.2, 'triangle', 0.16, { at: i * 0.11 })); break;
      case 'lost': [E4, C4, A3].forEach((f, i) => tone(f, 0.6, 'triangle', 0.14, { at: i * 0.18 })); break;
    }
  }
  function drain(sim) { const evs = sim.events; if (!evs || !evs.length) return; if (ctx && !muted) for (const e of evs) play(e); evs.length = 0; }

  root.Quanta = Object.assign(root.Quanta || {}, { audio: { start, drain, setMuted, get muted() { return muted; } } });
})(typeof window !== 'undefined' ? window : globalThis);
