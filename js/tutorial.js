// The tutorial: full-screen title cards in huge red condensed letters (the game shows through
// the gaps), each one shrinking to a banner at the top until the player does what it says.
//   KILL  ->  PRESS 2 / SHOTGUN  ->  (first kill) SAW THEIR / CORPSE  ->  EAT / THEIR LIMBS
const STEPS = [
  { lines: ['KILL'], hold: 1.5, auto: true },
  { lines: ['PRESS 2', 'SHOTGUN'], hold: 1.8, done: g => g.weapon() === 1 },
  { lines: ['SAW THEIR', 'CORPSE'], hold: 1.8, ready: g => g.kills() > 0, done: (g, ev) => ev.sawCorpse },
  { lines: ['EAT', 'THEIR LIMBS'], hold: 1.8, done: (g, ev) => ev.eat },
];

export function createTutorial(el, game) {
  let step = -1, t = 0, phase = 'off', wait = 0, finished = false;
  const ev = {};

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
  function show(i) {
    step = i; t = 0; phase = 'big';
    el.innerHTML = STEPS[i].lines.map(l => `<div class="ln">${l}</div>`).join('');
    el.className = 'big in'; el.hidden = false;
    fit(); game.sound();
    requestAnimationFrame(() => el.classList.remove('in'));
  }
  function hide() { el.className = 'out'; setTimeout(() => { if (phase === 'off') el.hidden = true; }, 350); phase = 'off'; }

  addEventListener('resize', fit);
  if (document.fonts && document.fonts.load) document.fonts.load('100px Anton').then(fit).catch(() => {});

  return {
    start() { if (finished) return; for (const k in ev) delete ev[k]; wait = 0.35; step = -1; phase = 'off'; el.hidden = true; },
    event(name) { ev[name] = true; },
    update(dt) {
      if (finished) return;
      if (phase === 'off') {
        const next = STEPS[step + 1];
        if (!next) { finished = true; return; }
        if (next.ready && !next.ready(game)) return;
        if ((wait -= dt) > 0) return;
        return show(step + 1);
      }
      t += dt;
      const s = STEPS[step];
      if (phase === 'big' && t >= s.hold) {
        if (s.auto || s.done(game, ev)) { hide(); wait = 0.5; return; }
        phase = 'small'; el.className = 'small'; fit();
      }
      if (phase === 'small' && s.done(game, ev)) { el.classList.add('cleared'); phase = 'clearing'; t = 0; }
      if (phase === 'clearing' && t > 0.45) { hide(); wait = 0.6; }
    },
    get active() { return !finished; },
  };
}
