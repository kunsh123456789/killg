'use strict';
// All sound is synthesized with WebAudio: no asset files needed.
const AUDIO = (() => {
  let ac = null, master, noiseBuf, sawOsc, sawGain, sawFilter, muted = false;

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // Persistent chainsaw engine
    sawOsc = ac.createOscillator(); sawOsc.type = 'sawtooth'; sawOsc.frequency.value = 40;
    const lfo = ac.createOscillator(); lfo.frequency.value = 17;
    const lfoG = ac.createGain(); lfoG.gain.value = 9;
    lfo.connect(lfoG); lfoG.connect(sawOsc.frequency);
    sawFilter = ac.createBiquadFilter(); sawFilter.type = 'lowpass'; sawFilter.frequency.value = 900;
    sawGain = ac.createGain(); sawGain.gain.value = 0;
    sawOsc.connect(sawFilter); sawFilter.connect(sawGain); sawGain.connect(master);
    sawOsc.start(); lfo.start();
  }

  function noise(dur, type, freq, vol, q = 1) {
    if (!ac) return;
    const t = ac.currentTime;
    const s = ac.createBufferSource(); s.buffer = noiseBuf;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, Math.random() * 0.5); s.stop(t + dur);
  }

  function tone(type, f0, f1, dur, vol) {
    if (!ac) return;
    const t = ac.currentTime;
    const o = ac.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur);
  }

  return {
    init,
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; },
    shotgun()  { noise(0.45, 'lowpass', 1500, 0.9); tone('sine', 130, 40, 0.25, 0.7); },
    pump()     { noise(0.06, 'bandpass', 2500, 0.25, 3); setTimeout(() => noise(0.06, 'bandpass', 1800, 0.25, 3), 120); },
    pistol()   { noise(0.15, 'bandpass', 1800, 0.6, 0.8); tone('square', 320, 80, 0.08, 0.15); },
    punch(hit) {
      if (hit) { tone('sine', 150, 40, 0.14, 0.7); noise(0.1, 'lowpass', 800, 0.6); }
      else noise(0.12, 'highpass', 2500, 0.12);
    },
    splat()    { noise(0.25, 'lowpass', 500, 0.7); tone('sine', 90, 30, 0.2, 0.3); },
    gore()     { noise(0.6, 'lowpass', 350, 1.0); noise(0.35, 'bandpass', 900, 0.5, 2); tone('sine', 70, 25, 0.4, 0.5); },
    crunch()   { noise(0.2, 'bandpass', 1400, 0.6, 4); noise(0.3, 'lowpass', 400, 0.6); },
    scream()   { const f = 450 + Math.random() * 350; tone('sawtooth', f, f * 0.35, 0.6, 0.1); tone('square', f * 1.01, f * 0.3, 0.55, 0.04); },
    alert()    { const f = 180 + Math.random() * 80; tone('sawtooth', f, f * 1.5, 0.2, 0.08); },
    enemyGun() { noise(0.14, 'bandpass', 1200, 0.4); },
    swing()    { noise(0.2, 'bandpass', 600, 0.15, 0.5); },
    hurt()     { tone('square', 190, 70, 0.25, 0.18); },
    pickup()   { tone('square', 600, 1200, 0.12, 0.1); },
    door()     { noise(0.9, 'lowpass', 300, 0.5); tone('sawtooth', 55, 70, 0.8, 0.06); setTimeout(() => noise(0.15, 'lowpass', 600, 0.6), 750); },
    denied()   { tone('square', 140, 135, 0.18, 0.1); setTimeout(() => tone('square', 140, 135, 0.18, 0.1), 220); },
    wave()     { tone('sawtooth', 110, 55, 0.8, 0.2); tone('square', 220, 110, 0.8, 0.08); },
    saw(on, cutting) {
      if (!ac) return;
      const t = ac.currentTime;
      sawGain.gain.setTargetAtTime(on ? (cutting ? 0.24 : 0.09) : 0, t, 0.03);
      sawOsc.frequency.setTargetAtTime(cutting ? 95 : 48, t, 0.05);
      sawFilter.frequency.setTargetAtTime(cutting ? 2400 : 800, t, 0.05);
    },
  };
})();
// extra gore sounds
AUDIO.rip = () => { AUDIO.crunch(); setTimeout(AUDIO.splat, 60); };
