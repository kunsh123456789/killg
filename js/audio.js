'use strict';
// Sound is synthesized with WebAudio. Recorded samples can be dropped into
// sounds/ and registered in SAMPLE_FILES; a loaded sample replaces its synth.
const AUDIO = (() => {
  let ac = null, master, noiseBuf, sawOsc, sawGain, sawFilter, sawRasp, sawRaspF, verb, verbIn, muted = false;
  const samples = {};
  // CC0 recordings from Freesound (see sounds/CREDITS.md)
  const SAMPLE_FILES = window.SAMPLE_FILES || {"shotgun": ["sounds/shotgun1.mp3", "sounds/shotgun2.mp3", "sounds/shotgun3.mp3", "sounds/shotgun4.mp3"], "pump": ["sounds/pump1.mp3"], "scream": ["sounds/scream1.mp3", "sounds/scream2.mp3", "sounds/scream3.mp3", "sounds/scream4.mp3", "sounds/scream5.mp3", "sounds/scream6.mp3", "sounds/scream7.mp3", "sounds/scream8.mp3"], "groan": ["sounds/groan1.mp3", "sounds/groan2.mp3", "sounds/groan3.mp3", "sounds/groan4.mp3", "sounds/groan5.mp3"], "splat": ["sounds/splat1.mp3", "sounds/splat2.mp3", "sounds/splat3.mp3", "sounds/splat4.mp3"], "crunch": ["sounds/crunch1.mp3", "sounds/crunch2.mp3", "sounds/crunch3.mp3", "sounds/crunch4.mp3"], "sawIdle": ["sounds/sawIdle.wav"], "sawCut": ["sounds/sawCut.wav"], "bite": ["sounds/bite1.mp3", "sounds/bite2.mp3", "sounds/bite3.mp3"], "chew": ["sounds/chew1.mp3", "sounds/chew2.mp3", "sounds/chew3.mp3"], "squelch": ["sounds/squelch1.mp3", "sounds/squelch2.mp3"], "gulp": ["sounds/gulp1.mp3", "sounds/gulp2.mp3"]};
  let sawLoops = null;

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

  // ---- music: an original synthesized metal loop (palm-muted power-chord chugs, bass, double kick).
  // If the soundtrack file is there, the song plays in its place.
  let musicOn = false, musicMuted = localStorage.getItem('sh.musicMuted') === '1', timer = null, track = null, trackGain = null, trackStop = 0, songOK = false;
  const TRACK = window.MUSIC_TRACK || 'sounds/kill_everyone.mp3', TRACK_VOL = 0.24, METAL_VOL = 0.45;
  const BPM = 168, STEP = 60 / BPM / 4;            // sixteenth notes
  let gtrIn = null, bassIn = null, drumBus = null, metalBus = null, step = 0, nextStep = 0;
  const midiF = m => 440 * Math.pow(2, (m - 69) / 12);
  function metalRig() {
    metalBus = ac.createGain(); metalBus.gain.value = 0; metalBus.connect(master);
    const send = ac.createGain(); send.gain.value = 0.12; metalBus.connect(send); send.connect(verbIn);
    // guitar: tight high-pass, heavy clipping, then a speaker-cabinet curve
    gtrIn = ac.createGain();
    const tight = ac.createBiquadFilter(); tight.type = 'highpass'; tight.frequency.value = 110;
    const drive = ac.createGain(); drive.gain.value = 14;
    const sh = ac.createWaveShaper(), c = new Float32Array(2048);
    for (let i = 0; i < 2048; i++) { const x = i / 1023.5 - 1; c[i] = Math.tanh(x * 3) * 0.9; }
    sh.curve = c; sh.oversample = '4x';
    const mid = ac.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 650; mid.Q.value = 0.9; mid.gain.value = -7;   // scooped mids
    const pres = ac.createBiquadFilter(); pres.type = 'peaking'; pres.frequency.value = 2400; pres.Q.value = 1.2; pres.gain.value = 4;
    const cab = ac.createBiquadFilter(); cab.type = 'lowpass'; cab.frequency.value = 4800; cab.Q.value = 0.8;
    const cab2 = ac.createBiquadFilter(); cab2.type = 'lowpass'; cab2.frequency.value = 6500;
    const gOut = ac.createGain(); gOut.gain.value = 0.16;
    gtrIn.connect(tight); tight.connect(drive); drive.connect(sh); sh.connect(mid); mid.connect(pres); pres.connect(cab); cab.connect(cab2); cab2.connect(gOut); gOut.connect(metalBus);
    bassIn = ac.createGain();
    const bLp = ac.createBiquadFilter(); bLp.type = 'lowpass'; bLp.frequency.value = 420;
    const bG = ac.createGain(); bG.gain.value = 0.32;
    bassIn.connect(bLp); bLp.connect(bG); bG.connect(metalBus);
    drumBus = ac.createGain(); drumBus.gain.value = 0.55; drumBus.connect(metalBus);
  }
  // one guitar note: a power chord (root, fifth, octave), double-tracked; palm-muted notes are short and darker
  function gtr(m, t, len, mute) {
    const g = ac.createGain(), pre = ac.createBiquadFilter(); pre.type = 'lowpass'; pre.frequency.value = mute ? 520 : 2600;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + 0.004);
    if (mute) g.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(len, 0.11));
    else { g.gain.setValueAtTime(1, t + len * 0.85); g.gain.exponentialRampToValueAtTime(0.0001, t + len); }
    pre.connect(g); g.connect(gtrIn);
    for (const [k, det] of [[0, -7], [0, 8], [7, 4], [12, -5]]) {
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midiF(m + k); o.detune.value = det;
      o.connect(pre); o.start(t); o.stop(t + len + 0.02);
    }
  }
  function bass(m, t, len) {
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midiF(m - 12);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(len, 0.12));
    o.connect(g); g.connect(bassIn); o.start(t); o.stop(t + len + 0.05);
  }
  function kick(t) {
    const o = ac.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.09);
    const g = ac.createGain(); g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(drumBus); o.start(t); o.stop(t + 0.25);
    const n = ac.createBufferSource(); n.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2500;
    const ng = ac.createGain(); ng.gain.setValueAtTime(0.35, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);
    n.connect(f); f.connect(ng); ng.connect(drumBus); n.start(t, Math.random() * 0.5); n.stop(t + 0.02);   // beater click
  }
  function snare(t) {
    const n = ac.createBufferSource(); n.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.7;
    const g = ac.createGain(); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    n.connect(f); f.connect(g); g.connect(drumBus); n.start(t, Math.random() * 0.5); n.stop(t + 0.2);
    const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(230, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
    const og = ac.createGain(); og.gain.setValueAtTime(0.6, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    o.connect(og); og.connect(drumBus); o.start(t); o.stop(t + 0.12);
  }
  function hat(t, open) {
    const n = ac.createBufferSource(); n.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7500;
    const g = ac.createGain(); g.gain.setValueAtTime(open ? 0.25 : 0.16, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (open ? 0.3 : 0.035));
    n.connect(f); f.connect(g); g.connect(drumBus); n.start(t, Math.random() * 0.5); n.stop(t + 0.32);
  }
  // the riff, in D (drop tuning): 'm' palm-muted chug, a number is an open power chord on that fret, held n steps
  // four bars of sixteenths; the fourth bar is the dissonant turnaround (flat second and the tritone)
  const R = 38, RIFF = [
    'm m m . m m m . m m 3:2 . m m 5:2 .',
    'm m m . m m m . m . 1:4 . . . m m',
    'm m m . m m m . m m 3:2 . m m 6:2 .',
    '0:4 . . . 1:4 . . . 6:3 . . 5:3 . . 3:2 .',
  ].map(b => b.split(' '));
  function playStep(i, t) {
    const bar = Math.floor(i / 16) % 4, s = i % 16, tok = RIFF[bar][s];
    if (tok === 'm') { gtr(R, t, STEP, true); bass(R, t, STEP); kick(t); }
    else if (tok !== '.') { const [fret, n] = tok.split(':').map(Number); gtr(R + fret, t, STEP * n, false); bass(R + fret, t, STEP * n); kick(t); }
    if (s % 8 === 4) snare(t);
    if (s % 2 === 0) hat(t, bar === 3 && s === 0);
    if (bar === 3 && s >= 8 && s % 2 === 1) kick(t);   // a fill into the loop
  }
  function schedule() {
    if (!musicOn || !ac) return;
    if (nextStep < ac.currentTime) nextStep = ac.currentTime + 0.05;
    while (nextStep < ac.currentTime + 0.35) { playStep(step++, nextStep); nextStep += STEP; }
  }
  function musicLevels() {
    const on = musicOn && !musicMuted, t = ac.currentTime;
    if (metalBus) metalBus.gain.setTargetAtTime(on && !songOK ? METAL_VOL : 0, t, 0.4);
    if (trackGain) trackGain.gain.setTargetAtTime(on && songOK ? TRACK_VOL : 0, t, 0.6);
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
    music(on) {
      if (!ac) return; musicOn = on;
      if (!metalBus) metalRig();
      // the soundtrack song, if the file is there, streams in place of the synth loop
      if (!track && on) {
        track = new Audio(TRACK); track.loop = true; track.preload = 'auto';
        track.addEventListener('playing', () => { songOK = true; musicLevels(); });
        track.addEventListener('error', () => { songOK = false; musicLevels(); });
        trackGain = ac.createGain(); trackGain.gain.value = 0;
        ac.createMediaElementSource(track).connect(trackGain); trackGain.connect(master);
      }
      if (track) {
        clearTimeout(trackStop);
        if (on && !musicMuted) track.play().catch(() => {});
        else trackStop = setTimeout(() => track.pause(), 1500);
      }
      musicLevels();
      if (on && !timer) { nextStep = ac.currentTime + 0.1; timer = setInterval(schedule, 100); }
      if (!on && timer) { clearInterval(timer); timer = null; }
    },
    // music on/off, separate from the master mute; remembered between visits
    toggleMusic() {
      musicMuted = !musicMuted; localStorage.setItem('sh.musicMuted', musicMuted ? '1' : '0');
      if (ac) { if (track) { if (musicMuted) track.pause(); else if (musicOn) track.play().catch(() => {}); } musicLevels(); }
      return musicMuted;
    },
    get musicMuted() { return musicMuted; },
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
      for (const g of [trackGain, metalBus]) if (g) g.gain.setTargetAtTime(g.gain.value * 0.25, t, 0.05);
      setTimeout(musicLevels, 2400);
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
