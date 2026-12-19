// The tutorial: full-screen title cards in huge red condensed letters (the game shows through
// the gaps), each one shrinking to a banner at the top until the player does what it says.
//   KILL  ->  PRESS 2 / SHOTGUN  ->  (first kill) SAW THEIR / CORPSE  ->  EAT / THEIR LIMBS
// Trigger cards break in whenever their condition first comes true, then the banner that was
// up comes back:  (leaving the start yard) GET THE / TWO KEYS,  (third area) HOLD SHIFT / TO SPRINT
// The whole tutorial runs on the first run; every restart after that shows only KILL.
const STEPS = [
  { lines: ['KILL'], hold: 2.6, auto: true },
  { lines: ['PRESS 2', 'SHOTGUN'], hold: 3.2, done: g => g.weapon() === 1 },
  { lines: ['SAW THEIR', 'CORPSE'], hold: 3.2, ready: g => g.kills() > 0, done: (g, ev) => ev.sawCorpse },
  { lines: ['EAT', 'THEIR LIMBS'], hold: 3.2, done: (g, ev) => ev.eat },
];
const TRIGGERS = [
  { lines: ['GET THE', 'TWO KEYS'], hold: 3.4, auto: true, when: g => g.leftStart() },
  { lines: ['HOLD SHIFT', 'TO SPRINT'], hold: 3.2, auto: true, when: g => g.rooms() >= 3 },
];
const GAP = 2.2;   // seconds of nothing between cards

export function createTutorial(el, game) {
  let idx = -1, card = null, t = 0, phase = 'off', wait = 0, finished = false, resume = null, steps = STEPS, triggers = TRIGGERS;
  const ev = {}, fired = new Set();

  function fit() {
    const lines = [...el.querySelectorAll('.ln')];
    if (!lines.length) return;
    const big = el.classList.contains('big');
    const W = innerWidth * (big ? 0.96 : 0.42), H = innerHeight * (big ? 0.92 : 0.13);
    const lh = H / lines.length;
    for (const ln of lines) {
      ln.style.transform = 'none';
      ln.style.fontSize = (lh / 0.86) + 'px';
      const w = ln.getBoundingClientRect().width || 1;
      const sx = Math.max(0.55, Math.min(big ? 1.2 : 1.1, W / w)); // short words stay tall and condensed, never stretched wide
      ln.style.transform = `scaleX(${sx})`;
    }
  }
  function render(c, cls) {
    el.innerHTML = c.lines.map(l => `<div class="ln">${l}</div>`).join('');
    el.className = cls; el.hidden = false; fit();
  }
  function show(c) {
    card = c; t = 0; phase = 'big';
    render(c, 'big in'); game.sound();
    requestAnimationFrame(() => el.classList.remove('in'));
  }
  function shrink(c) { card = c; t = 0; phase = 'small'; render(c, 'small'); }
  function hide(gap) { el.className = 'out'; setTimeout(() => { if (phase === 'off') el.hidden = true; }, 350); phase = 'off'; wait = gap; }

  addEventListener('resize', fit);
  if (document.fonts && document.fonts.load) document.fonts.load('100px Anton').then(fit).catch(() => {});

  return {
    // full: the whole tutorial; otherwise just the KILL card
    start(full) {
      for (const k in ev) delete ev[k];
      steps = full ? STEPS : STEPS.slice(0, 1); triggers = full ? TRIGGERS : [];
      finished = false; fired.clear(); idx = -1; card = null; resume = null; phase = 'off'; wait = 1.2; el.hidden = true;
    },
    event(name) { ev[name] = true; },
    update(dt) {
      if (finished) return;
      t += dt; if (phase === 'off') wait -= dt;
      // a trigger card can break in while nothing is up or while a banner waits for the player
      if (phase === 'small' || (phase === 'off' && wait <= 0)) {
        const trig = triggers.find(c => !fired.has(c) && c.when(game));
        if (trig) {
          fired.add(trig);
          if (phase === 'small') resume = card;
          return show(trig);
        }
      }
      if (phase === 'off') {
        if (wait > 0) return;
        if (resume) { const c = resume; resume = null; if (!c.done(game, ev)) return shrink(c); }
        const next = steps[idx + 1];
        if (!next) { if (fired.size === triggers.length) { finished = true; el.hidden = true; } return; }
        if (next.ready && !next.ready(game)) return;
        idx++; return show(next);
      }
      const c = card;
      if (phase === 'big' && t >= c.hold) {
        if (c.auto || c.done(game, ev)) return hide(c.auto && resume ? 0.6 : GAP);
        shrink(c);
      }
      if (phase === 'small' && c.done(game, ev)) { el.classList.add('cleared'); phase = 'clearing'; t = 0; }
      if (phase === 'clearing' && t > 0.45) hide(GAP);
    },
    get active() { return !finished; },
  };
}
