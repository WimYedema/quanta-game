/* Quanta — sound. A bass drum on every beat, the one the current kicks on, and a bass note that is what you are (Minus low, Plus high). It plays the
 * events of the simulation and decides nothing. WebAudio starts with the first tap or key. */
(function (root) {
  'use strict';
  const Q = root.Quanta = root.Quanta || {}; let ctx = null, out = null, muted = false, beat = -1;
  try { muted = localStorage.getItem('quanta.mute') === '1'; } catch (e) { /* storage unavailable */ }
  function start() { if (ctx) { ctx.resume(); return; } const A = root.AudioContext || root.webkitAudioContext; if (!A) return; ctx = new A(); const c = ctx.createDynamicsCompressor(); out = ctx.createGain(); out.gain.value = 0.5; out.connect(c); c.connect(ctx.destination); }
  function tone(f, d, type, g, o = {}) { if (!ctx || muted) return; const t = ctx.currentTime + (o.at || 0), w = ctx.createOscillator(), e = ctx.createGain(); w.type = type; w.frequency.setValueAtTime(f, t); if (o.to) w.frequency.exponentialRampToValueAtTime(o.to, t + d); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + (o.a || 0.006)); e.gain.exponentialRampToValueAtTime(0.0001, t + d); w.connect(e); e.connect(out); w.start(t); w.stop(t + d + 0.05); }
  function noise(d, g, hp) { if (!ctx || muted) return; const n = Math.floor(ctx.sampleRate * d), b = ctx.createBuffer(1, n, ctx.sampleRate), c = b.getChannelData(0); for (let i = 0; i < n; i++) c[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), e = ctx.createGain(); s.buffer = b; f.type = 'highpass'; f.frequency.value = hp; e.gain.value = g; s.connect(f); f.connect(e); e.connect(out); s.start(); }
  const UP = [220, 261.63, 329.63, 440, 523.25, 659.25, 783.99, 880];
  // called every frame: the beat (sim.C.TEMPO), and what happened
  function frame(sim, running) {
    const per = Q.sim.beat() / 2, n = Math.floor(sim.t / per + 1e-6);
    if (running && n !== beat) { beat = n; const v = Math.hypot(sim.vx, sim.vy), root_ = sim.q > 0 ? 82.4 : 55; if (n % 2 === 0) { tone(150, 0.2, 'sine', 0.9, { to: 40 }); noise(0.012, 0.12, 1500); tone(root_, 0.3, 'triangle', 0.22); } else { noise(0.03, 0.05 + Math.min(0.1, v * 0.006), 7000); if (v > 9) tone(root_ * (n % 4 === 1 ? 2 : 3), 0.14, 'triangle', 0.09); } }
    for (const e of sim.events) {
      if (e.k === 'turn') { tone(e.q > 0 ? 659 : 330, 0.22, 'square', 0.07); tone(e.q > 0 ? 330 : 165, 0.3, 'triangle', 0.25, { to: e.q > 0 ? 494 : 110 }); }
      else if (e.k === 'home') tone(UP[Math.min(7, Math.floor(e.n / 2.4))], 0.35, 'triangle', 0.1);
      else if (e.k === 'taken') tone(196, 0.25, 'sawtooth', 0.05, { to: 61 });
      else if (e.k === 'late') tone(e.q > 0 ? 988 : 494, 0.16, 'triangle', 0.07, { to: e.q > 0 ? 1976 : 988 });      // a nova: small and short
      else if (e.k === 'hit') noise(0.02, Math.min(0.12, e.v * 0.008), 2500);
      else if (e.k === 'won') [220, 329.6, 440, 659.3, 880].forEach((x, i) => tone(x, 1.3, 'triangle', 0.16, { at: i * 0.09 }));
      else if (e.k === 'over') [330, 262, 220, 165].forEach((x, i) => tone(x, 0.5, 'triangle', 0.14, { at: i * 0.14 }));
    }
    sim.events.length = 0;
  }
  Q.audio = { start, frame, get muted() { return muted; }, mute(m) { muted = m; try { localStorage.setItem('quanta.mute', m ? '1' : '0'); } catch (e) { /* storage unavailable */ } } };
})(window);
