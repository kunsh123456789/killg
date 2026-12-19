'use strict';
// Sound is synthesized with WebAudio. Recorded samples can be dropped into
// sounds/ and registered in SAMPLE_FILES; a loaded sample replaces its synth.
const AUDIO = (() => {
  let ac = null, master, noiseBuf, sawOsc, sawGain, sawFilter, sawRasp, sawRaspF, verb, verbIn, musicBus, muted = false, masterVol = 1, musicVol = 1;
  const samples = {};
  // CC0 recordings from Freesound (see sounds/CREDITS.md)
  const SAMPLE_FILES = window.SAMPLE_FILES || {"shotgun": ["sounds/shotgun1.mp3", "sounds/shotgun2.mp3", "sounds/shotgun3.mp3", "sounds/shotgun4.mp3"], "pump": ["sounds/pump1.mp3"], "scream": ["sounds/scream1.mp3", "sounds/scream2.mp3", "sounds/scream3.mp3", "sounds/scream4.mp3", "sounds/scream5.mp3", "sounds/scream6.mp3", "sounds/scream7.mp3", "sounds/scream8.mp3"], "groan": ["sounds/groan1.mp3", "sounds/groan2.mp3", "sounds/groan3.mp3", "sounds/groan4.mp3", "sounds/groan5.mp3"], "splat": ["sounds/splat1.mp3", "sounds/splat2.mp3", "sounds/splat3.mp3", "sounds/splat4.mp3"], "crunch": ["sounds/crunch1.mp3", "sounds/crunch2.mp3", "sounds/crunch3.mp3", "sounds/crunch4.mp3"], "sawIdle": ["sounds/sawIdle.wav"], "sawCut": ["sounds/sawCut.wav"], "bite": ["sounds/bite1.mp3", "sounds/bite2.mp3", "sounds/bite3.mp3"], "chew": ["sounds/chew1.mp3", "sounds/chew2.mp3", "sounds/chew3.mp3"], "squelch": ["sounds/squelch1.mp3", "sounds/squelch2.mp3"], "gulp": ["sounds/gulp1.mp3", "sounds/gulp2.mp3"], "agony": ["sounds/agony1.mp3", "sounds/agony2.mp3", "sounds/agony3.mp3", "sounds/agony4.mp3", "sounds/agony5.mp3", "sounds/agony6.mp3", "sounds/agony7.mp3", "sounds/agony8.mp3", "sounds/agony9.mp3", "sounds/agony10.mp3"], "dying": ["sounds/dying1.mp3", "sounds/dying2.mp3", "sounds/dying3.mp3", "sounds/dying4.mp3", "sounds/dying5.mp3", "sounds/dying6.mp3", "sounds/dying7.mp3", "sounds/dying8.mp3", "sounds/dying9.mp3"], "moan": ["sounds/moan1.mp3", "sounds/moan2.mp3", "sounds/moan3.mp3"], "eerie": ["sounds/eerie1.mp3", "sounds/eerie2.mp3", "sounds/eerie3.mp3", "sounds/eerie4.mp3"]};
  let sawLoops = null;

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.5 * masterVol; master.connect(ac.destination);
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
    // chain rasp: filtered noise riding on the engine
    sawRasp = ac.createBufferSource(); sawRasp.buffer = noiseBuf; sawRasp.loop = true;
    sawRaspF = ac.createBiquadFilter(); sawRaspF.type = 'bandpass'; sawRaspF.frequency.value = 3000; sawRaspF.Q.value = 0.8;
    const raspG = ac.createGain(); raspG.gain.value = 0.35;
    sawRasp.connect(sawRaspF); sawRaspF.connect(raspG); raspG.connect(sawGain); sawRasp.start();

    // shared reverb (generated impulse) for the music and big sounds
    verb = ac.createConvolver();
    const len = ac.sampleRate * 4, ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    verb.buffer = ir; verbIn = ac.createGain(); verbIn.gain.value = 0.6; verbIn.connect(verb); verb.connect(master);
    musicBus = ac.createGain(); musicBus.gain.value = 0; musicBus.connect(master); musicBus.connect(verbIn);

    for (const [name, urls] of Object.entries(SAMPLE_FILES)) {
      samples[name] = [];
      for (const u of urls) fetch(u).then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b)).then(buf => { samples[name].push(buf); if (name === 'sawCut' || name === 'sawIdle') startSawLoops(); }).catch(() => {});
    }
  }
  // recorded chainsaw: an idle loop and a cutting loop, cross-faded by saw()
  function startSawLoops() {
    if (sawLoops || !samples.sawIdle?.length || !samples.sawCut?.length) return;
    const mk = buf => { const src = ac.createBufferSource(); src.buffer = buf; src.loop = true; const g = ac.createGain(); g.gain.value = 0; src.connect(g); g.connect(master); src.start(); return { src, g }; };
    sawLoops = { idle: mk(samples.sawIdle[0]), cut: mk(samples.sawCut[0]) };
  }
  const lastPlay = {};
  function sample(name, vol = 1, rate = 1, wet = 0.2, gap = 0) {
    if (gap && ac && lastPlay[name] && ac.currentTime - lastPlay[name] < gap) return !!samples[name]?.length;
    if (ac) lastPlay[name] = ac.currentTime;
    const list = samples[name]; if (!ac || !list || !list.length) return false;
    const src = ac.createBufferSource(); src.buffer = list[Math.floor(Math.random() * list.length)];
    src.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
    const g = ac.createGain(); g.gain.value = vol; src.connect(g); g.connect(master);
    if (wet) { const w = ac.createGain(); w.gain.value = wet; g.connect(w); w.connect(verbIn); }
    src.start(); return true;
  }

  // a sample with more control: pitch, distance (low-pass and volume), reverb, delay, and reversed playback for eerie swells
  const reversed = new Map();
  function play(name, o = {}) {
    const list = samples[name]; if (!ac || !list || !list.length) return false;
    if (o.gap && lastPlay[name] && ac.currentTime - lastPlay[name] < o.gap) return true;
    lastPlay[name] = ac.currentTime;
    let buf = list[Math.floor(Math.random() * list.length)];
    if (o.reverse) {
      if (!reversed.has(buf)) { const r = ac.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate); for (let c = 0; c < buf.numberOfChannels; c++) r.getChannelData(c).set(Array.from(buf.getChannelData(c)).reverse()); reversed.set(buf, r); }
      buf = reversed.get(buf);
    }
    const t = ac.currentTime + (o.delay || 0);
    const src = ac.createBufferSource(); src.buffer = buf; src.playbackRate.value = (o.rate || 1) * (0.94 + Math.random() * 0.12);
    let node = src;
    if (o.lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; node.connect(f); node = f; }
    const g = ac.createGain(); g.gain.value = o.vol ?? 0.8; node.connect(g);
    if (o.dry !== false) g.connect(master);
    if (o.wet) { const w = ac.createGain(); w.gain.value = o.wet; g.connect(w); w.connect(verbIn); }
    src.start(t); return true;
  }

  // a voice: sawtooth with vibrato through vowel formants, pitch contour, breath noise
  function voice(f0, peak, dur, vol, formants) {
    if (!ac) return;
    const t = ac.currentTime;
    const o = ac.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(peak, t + dur * 0.25); o.frequency.exponentialRampToValueAtTime(f0 * 0.55, t + dur);
    const vib = ac.createOscillator(); vib.frequency.value = 5 + Math.random() * 3; const vg = ac.createGain(); vg.gain.value = peak * 0.035;
    vib.connect(vg); vg.connect(o.frequency);
    const out = ac.createGain();
    out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(vol, t + 0.06); out.gain.setValueAtTime(vol, t + dur * 0.6); out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [f, q, g] of formants) { const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const fg = ac.createGain(); fg.gain.value = g; o.connect(bp); bp.connect(fg); fg.connect(out); }
    const br = ac.createBufferSource(); br.buffer = noiseBuf; const bf = ac.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 2500; bf.Q.value = 0.7;
    const bgn = ac.createGain(); bgn.gain.value = 0.25; br.connect(bf); bf.connect(bgn); bgn.connect(out);
    out.connect(master); const w = ac.createGain(); w.gain.value = 0.25; out.connect(w); w.connect(verbIn);
    o.start(t); vib.start(t); br.start(t, Math.random() * 0.5); o.stop(t + dur); vib.stop(t + dur); br.stop(t + dur);
  }

  // ---- creepy generative piano
  let musicOn = false, nextNote = 0, timer = null, track = null, trackGain = null, trackStop = 0;
  const TRACK = window.MUSIC_TRACK || 'sounds/kill_everyone.mp3', TRACK_VOL = 0.24; // loud master: kept under the effects
  const SCALE = [0, 1, 3, 5, 6, 8, 10]; // phrygian with a flat fifth: tense and unresolved
  function pianoNote(midi, when, vel, len = 5) {
    const f = 440 * Math.pow(2, (midi - 69) / 12);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(vel, when + 0.006);
    g.gain.exponentialRampToValueAtTime(vel * 0.35, when + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, when + len);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(Math.min(9000, f * 9), when); lp.frequency.exponentialRampToValueAtTime(Math.max(300, f * 2), when + len * 0.6);
    lp.connect(g); g.connect(musicBus);
    // slightly inharmonic partials, like a piano string
    [[1, 1, 'triangle'], [2.003, 0.45, 'sine'], [3.01, 0.22, 'sine'], [4.03, 0.12, 'sine'], [0.5, 0.15, 'sine']].forEach(([m, a, type]) => {
      const o = ac.createOscillator(); o.type = type; o.frequency.value = f * m; o.detune.value = (Math.random() - 0.5) * 6;
      const og = ac.createGain(); og.gain.value = a; o.connect(og); og.connect(lp); o.start(when); o.stop(when + len + 0.1);
    });
    // hammer thunk
    const n = ac.createBufferSource(); n.buffer = noiseBuf; const nf = ac.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = f * 4; nf.Q.value = 2;
    const ng = ac.createGain(); ng.gain.setValueAtTime(vel * 0.3, when); ng.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
    n.connect(nf); nf.connect(ng); ng.connect(musicBus); n.start(when, Math.random() * 0.5); n.stop(when + 0.06);
  }
  const ROOT = 45; // A2
  const deg = (d, oct = 0) => ROOT + SCALE[((d % 7) + 7) % 7] + 12 * (Math.floor(d / 7) + oct);
  let motifT = 0;
  function schedule() {
    if (!musicOn || !ac) return;
    while (nextNote < ac.currentTime + 1.2) {
      const t = Math.max(nextNote, ac.currentTime + 0.05), r = Math.random();
      if (r < 0.12) { // low dissonant cluster
        pianoNote(ROOT - 12, t, 0.22, 7); pianoNote(ROOT - 11, t + 0.02, 0.14, 7); pianoNote(ROOT - 6, t + 0.05, 0.12, 7);
        nextNote = t + 4 + Math.random() * 3;
      } else if (r < 0.3 && t > motifT) { // a little music-box phrase, high and fragile
        const start = Math.floor(Math.random() * 7);
        [0, 2, 1, 4].forEach((s, i) => pianoNote(deg(start + s, 2), t + i * 0.42, 0.07, 3));
        motifT = t + 14; nextNote = t + 2.4 + Math.random() * 2;
      } else if (r < 0.45) { // minor second rub
        const d = deg(Math.floor(Math.random() * 7), 1); pianoNote(d, t, 0.1, 4.5); pianoNote(d + 1, t + 0.01, 0.07, 4.5);
        nextNote = t + 2 + Math.random() * 2.5;
      } else { // single slow note, mostly in the middle register
        pianoNote(deg(Math.floor(Math.random() * 10) - 2, Math.random() < 0.25 ? 1 : 0), t, 0.08 + Math.random() * 0.08, 5);
        nextNote = t + 0.9 + Math.random() * 2.2;
      }
    }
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
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5 * masterVol; return muted; },
    // settings: 0..1 multipliers on the master and music levels
    setVolume(v) { masterVol = v; if (master && !muted) master.gain.setTargetAtTime(0.5 * v, ac.currentTime, 0.03); },
    setMusicVolume(v) {
      musicVol = v; if (!ac) return;
      if (musicOn) { musicBus.gain.setTargetAtTime(0.3 * v, ac.currentTime, 0.1); if (trackGain) trackGain.gain.setTargetAtTime(TRACK_VOL * v, ac.currentTime, 0.1); }
    },
    // the pause menu freezes every sound where it is
    pause(on) { if (!ac) return; if (on) ac.suspend(); else ac.resume(); },
    music(on) {
      if (!ac) return; musicOn = on;
      musicBus.gain.setTargetAtTime(on ? 0.3 * musicVol : 0, ac.currentTime, 1.5);
      // the soundtrack song loops under everything, streamed rather than decoded whole
      if (!track && on) {
        track = new Audio(TRACK); track.loop = true; track.preload = 'auto';
        trackGain = ac.createGain(); trackGain.gain.value = 0;
        ac.createMediaElementSource(track).connect(trackGain); trackGain.connect(master);
      }
      if (track) {
        clearTimeout(trackStop);
        if (on) { track.play().catch(() => {}); trackGain.gain.setTargetAtTime(TRACK_VOL * musicVol, ac.currentTime, 0.8); }
        else { trackGain.gain.setTargetAtTime(0, ac.currentTime, 0.5); trackStop = setTimeout(() => track.pause(), 2500); }
      }
      if (on && !timer) { nextNote = ac.currentTime + 0.5; timer = setInterval(schedule, 300); }
      if (!on && timer) { clearInterval(timer); timer = null; }
    },
    shotgun() {
      if (sample('shotgun', 0.9, 1, 0.3)) return;
      noise(0.03, 'highpass', 2500, 1.0);                 // crack
      noise(0.5, 'lowpass', 1300, 1.0); noise(1.2, 'lowpass', 400, 0.35); // blast and room
      tone('sine', 110, 32, 0.35, 0.9);                    // chest thump
      if (verbIn) { const t = ac.currentTime, s = ac.createBufferSource(); s.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
        const g = ac.createGain(); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25); s.connect(f); f.connect(g); g.connect(verbIn); s.start(t); s.stop(t + 0.3); }
    },
    pump()     { if (sample('pump', 0.6, 1, 0.1)) return; noise(0.06, 'bandpass', 2500, 0.25, 3); setTimeout(() => noise(0.06, 'bandpass', 1800, 0.25, 3), 120); },
    pistol()   { noise(0.15, 'bandpass', 1800, 0.6, 0.8); tone('square', 320, 80, 0.08, 0.15); },
    punch(hit) {
      if (hit) { tone('sine', 150, 40, 0.14, 0.7); noise(0.1, 'lowpass', 800, 0.6); }
      else noise(0.12, 'highpass', 2500, 0.12);
    },
    splat()    { if (sample('splat', 0.55, 1, 0.1, 0.07)) return; noise(0.25, 'lowpass', 500, 0.7); tone('sine', 90, 30, 0.2, 0.3); },
    gore()     {
      if (sample('splat', 0.9, 0.85, 0.2)) { sample('crunch', 0.8, 1, 0.15); tone('sine', 70, 25, 0.4, 0.4); return; }
      noise(0.6, 'lowpass', 350, 1.0); noise(0.35, 'bandpass', 900, 0.5, 2); tone('sine', 70, 25, 0.4, 0.5);
    },
    // eating: a wet bite, chewing, squelching and a swallow (synth stand-ins if the files are missing)
    bite()     { if (sample('bite', 0.85, 0.8 + Math.random() * 0.15, 0.05, 0.08)) return; noise(0.12, 'bandpass', 1800, 0.6, 3); noise(0.2, 'lowpass', 600, 0.5); },
    chew()     { if (sample('chew', 0.8, 0.85 + Math.random() * 0.2, 0.05, 0.25)) return; noise(0.3, 'lowpass', 700, 0.4); },
    squelch()  { if (sample('squelch', 0.7, 0.85 + Math.random() * 0.3, 0.05, 0.1)) return; noise(0.2, 'lowpass', 450, 0.5); },
    gulp()     { if (sample('gulp', 0.9, 0.9, 0.05, 0.3)) return; tone('sine', 220, 90, 0.18, 0.5); },
    crunch()   { if (sample('crunch', 0.8, 1, 0.1, 0.05)) return; noise(0.2, 'bandpass', 1400, 0.6, 4); noise(0.3, 'lowpass', 400, 0.6); },
    scream() {
      if (sample('scream', 0.75, 1, 0.25, 0.35)) return;
      const f = 230 + Math.random() * 120, vowels = [[[800, 6, 1], [1200, 8, 0.6], [2600, 10, 0.25]], [[650, 6, 1], [1700, 8, 0.5], [2700, 10, 0.3]], [[500, 7, 1], [900, 8, 0.6], [2500, 10, 0.2]]];
      voice(f, f * (1.9 + Math.random() * 0.8), 0.7 + Math.random() * 0.7, 0.35, vowels[Math.floor(Math.random() * 3)]);
    },
    // ---- more screaming: agony while being hurt, death gurgles, the dying moaning on the floor, and far-off screams
    agony(vol = 0.85, delay = 0, rate = 1) { if (!play('agony', { vol, wet: 0.3, gap: delay ? 0 : 0.3, delay, rate })) this.scream(); },
    dying(vol = 0.8, delay = 0) { play('dying', { vol, wet: 0.35, delay, rate: 0.92 }); },
    // a corpse that is not quite dead yet: quiet, pitched down, darkened by distance
    throes(vol) {
      const r = Math.random(), lp = 700 + vol * 3000;
      if (r < 0.45) play('moan', { vol, rate: 0.82, wet: 0.45, lp });
      else if (r < 0.8) play('dying', { vol, rate: 0.85, wet: 0.45, lp });
      else play('agony', { vol: vol * 0.8, rate: 0.75, wet: 0.6, lp });
    },
    // a scream echoing from somewhere else in the building: slowed, muffled, drowned in reverb, sometimes reversed
    farScream() {
      const pool = Math.random() < 0.5 ? 'eerie' : Math.random() < 0.5 ? 'agony' : 'scream';
      play(pool, { vol: 0.22 + Math.random() * 0.12, rate: 0.6 + Math.random() * 0.2, lp: 700 + Math.random() * 600, wet: 1.6, dry: Math.random() < 0.6, reverse: Math.random() < 0.25 });
    },
    groan() { if (sample('groan', 0.7, 1, 0.15, 0.2)) return; const f = 95 + Math.random() * 40; voice(f, f * 1.2, 1.1, 0.25, [[450, 6, 1], [800, 7, 0.5]]); },
    alert()    { const f = 180 + Math.random() * 80; tone('sawtooth', f, f * 1.5, 0.2, 0.08); },
    enemyGun() { noise(0.14, 'bandpass', 1200, 0.4); },
    // a deep cinematic hit for the title cards
    // a low, scary hit for the tutorial cards: a sub-bass drop, a slow beating drone and a rumble that swells and dies
    dread() {
      if (!ac) return;
      const t = ac.currentTime, out = ac.createGain(); out.gain.value = 2.6;
      // drive the bass into a soft clipper so it grows harmonics small speakers can play, then a limiter so it never cracks
      const sh = ac.createWaveShaper(), curve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * 2.2); }
      sh.curve = curve; sh.oversample = '2x';
      const lim = ac.createDynamicsCompressor(); lim.threshold.value = -6; lim.knee.value = 4; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.25;
      const post = ac.createGain(); post.gain.value = 1.5;
      out.connect(sh); sh.connect(lim); lim.connect(post); post.connect(master);
      // duck the song under the hit
      if (trackGain) { const g = trackGain.gain; g.cancelScheduledValues(t); g.setTargetAtTime(TRACK_VOL * musicVol * 0.25, t, 0.05); g.setTargetAtTime(musicOn ? TRACK_VOL * musicVol : 0, t + 2.4, 0.6); }
      const env = (g, a, peak, hold, len) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + len); };
      // sub-bass impact that drops in pitch
      const sub = ac.createOscillator(); sub.type = 'sine';
      sub.frequency.setValueAtTime(62, t); sub.frequency.exponentialRampToValueAtTime(26, t + 2.6);
      const sg = ac.createGain(); env(sg, 0.02, 0.9, 0.9, 3.6); sub.connect(sg); sg.connect(out);
      // two detuned low saws a tritone apart, filtered dark, beating against each other
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 6;
      lp.frequency.setValueAtTime(320, t); lp.frequency.exponentialRampToValueAtTime(70, t + 4);
      const dg = ac.createGain(); env(dg, 0.5, 0.3, 2.4, 4.4); lp.connect(dg); dg.connect(out);
      const oscs = [sub];
      for (const f of [36.7, 37.6, 51.9]) {
        const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); oscs.push(o);
      }
      // rumble: looping noise through a low band, swelling in after the hit
      const n = ac.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
      const nf = ac.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 140; nf.Q.value = 1.5;
      const ng = ac.createGain(); env(ng, 1.1, 0.6, 2.2, 4.2); n.connect(nf); nf.connect(ng); ng.connect(out);
      for (const o of oscs) { o.start(t); o.stop(t + 4.5); }
      n.start(t); n.stop(t + 4.5);
    },
    swing()    { noise(0.2, 'bandpass', 600, 0.15, 0.5); },
    hurt()     { tone('square', 190, 70, 0.25, 0.18); },
    pickup()   { tone('square', 600, 1200, 0.12, 0.1); },
    door()     { noise(0.9, 'lowpass', 300, 0.5); tone('sawtooth', 55, 70, 0.8, 0.06); setTimeout(() => noise(0.15, 'lowpass', 600, 0.6), 750); },
    denied()   { tone('square', 140, 135, 0.18, 0.1); setTimeout(() => tone('square', 140, 135, 0.18, 0.1), 220); },
    wave()     { tone('sawtooth', 110, 55, 0.8, 0.2); tone('square', 220, 110, 0.8, 0.08); },
    saw(on, cutting) {
      if (!ac) return;
      const t = ac.currentTime;
      if (sawLoops) {
        sawGain.gain.setTargetAtTime(0, t, 0.03);
        sawLoops.idle.g.gain.setTargetAtTime(on ? (cutting ? 0.12 : 0.38) : 0, t, 0.05);
        sawLoops.cut.g.gain.setTargetAtTime(on && cutting ? 0.6 : 0, t, 0.04);
        sawLoops.cut.src.playbackRate.setTargetAtTime(cutting ? 0.9 + Math.random() * 0.08 : 1, t, 0.05); // bogs down in meat
        return;
      }
      sawGain.gain.setTargetAtTime(on ? (cutting ? 0.24 : 0.09) : 0, t, 0.03);
      sawOsc.frequency.setTargetAtTime(cutting ? 95 : 48, t, 0.05);
      sawFilter.frequency.setTargetAtTime(cutting ? 2400 : 800, t, 0.05);
      // bogging down in meat: lower, wetter rasp
      sawRaspF.frequency.setTargetAtTime(cutting ? 1100 + Math.random() * 600 : 3000, t, 0.03);
    },
  };
})();
// extra gore sounds
AUDIO.rip = () => { AUDIO.crunch(); setTimeout(AUDIO.splat, 60); };
