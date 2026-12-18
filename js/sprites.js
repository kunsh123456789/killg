'use strict';
// Procedural pixel-art sprites: gang members, gibs, pickups, blood decals.
const SPR = (() => {
  const rnd = (a, b) => a + Math.random() * (b - a);
  function mk(w, h, fn) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); fn(g); return c;
  }
  function R(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, ((n >> 16) & 255) * f) | 0, gg = Math.min(255, ((n >> 8) & 255) * f) | 0, b = Math.min(255, (n & 255) * f) | 0;
    return `rgb(${r},${gg},${b})`;
  }
  const REDS = ['#6a0000', '#8a0000', '#a40000', '#c00a0a', '#5a0404'];
  function splatter(g, x, y, n, r) {
    for (let i = 0; i < n; i++) {
      g.fillStyle = REDS[(Math.random() * REDS.length) | 0];
      const s = 1 + (Math.random() * 3) | 0;
      g.fillRect((x + rnd(-r, r)) | 0, (y + rnd(-r, r)) | 0, s, s);
    }
  }
  function pool(g, x, y, rx, ry) {
    g.fillStyle = '#4a0000'; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill();
    g.fillStyle = '#6e0000'; g.beginPath(); g.ellipse(x - 2, y - 1, rx * 0.7, ry * 0.6, 0, 0, 7); g.fill();
    for (let i = 0; i < 6; i++) { g.fillStyle = '#5a0000'; g.beginPath(); g.ellipse(x + rnd(-rx, rx), y + rnd(-ry, ry) * 0.6, rnd(2, 5), rnd(1, 2), 0, 0, 7); g.fill(); }
  }

  const SKINS = ['#e0ac85', '#c68642', '#8d5524', '#f1c27d', '#a86b45', '#d9a06a'];
  const HAIR = ['#1a1008', '#3a2010', '#111111', '#5a3a1a', '#2a1a10', '#777066'];
  const SHIRT = { thug: ['#6b2020', '#3a3a3a', '#4a5a2a', '#5a2a5a'], gunner: ['#2a3a6a', '#5a4a2a', '#262626', '#2a5a5a'] };

  // Standing human, 64x64, feet at bottom.
  function body(g, o, s) {
    const { skin, shirt, pants, hair } = o;
    const dk = shade(shirt, 0.65);
    const l1 = s.leg > 0 ? 3 : 0, l2 = s.leg < 0 ? 3 : 0;
    R(g, 24, 38, 7, 22 - l1, pants); R(g, 33, 38, 7, 22 - l2, pants);
    R(g, 24, 38, 2, 22 - l1, shade(pants, 0.7)); R(g, 33, 38, 2, 22 - l2, shade(pants, 0.7));
    R(g, 23, 60 - l1, 9, 4, '#151515'); R(g, 32, 60 - l2, 9, 4, '#151515');
    R(g, 23, 15, 18, 22, shirt); R(g, 23, 15, 3, 22, dk); R(g, 38, 15, 3, 22, dk);
    R(g, 23, 36, 18, 2, '#2a1a10'); R(g, 31, 36, 3, 2, '#aa9944');
    if (o.type === 'thug') { R(g, 30, 15, 4, 6, skin); R(g, 26, 26, 4, 3, shade(shirt, 1.4)); }
    else { R(g, 31, 15, 2, 14, '#ddd'); }

    if (s.attack === 'bat') {
      R(g, 18, 16, 5, 18, shirt); R(g, 18, 34, 5, 4, skin);
      R(g, 41, 4, 5, 13, shirt); R(g, 40, 1, 7, 4, skin);
      R(g, 12, 0, 36, 3, '#6b4020'); R(g, 12, 0, 12, 3, '#7d5030');
    } else if (s.attack === 'gun') {
      R(g, 20, 16, 6, 10, shirt); R(g, 38, 16, 6, 10, shirt);
      R(g, 24, 23, 16, 5, shirt); R(g, 28, 21, 8, 5, skin); R(g, 30, 18, 4, 5, '#111');
    } else {
      R(g, 18, 16 + s.armL, 5, 18, shirt); R(g, 18, 34 + s.armL, 5, 4, skin);
      R(g, 41, 16 + s.armR, 5, 18, shirt); R(g, 41, 34 + s.armR, 5, 4, skin);
      if (o.type === 'thug') { R(g, 42, 37 + s.armR, 3, 19, '#6b4020'); R(g, 42, 50 + s.armR, 3, 6, '#7d5030'); }
      else { R(g, 41, 38 + s.armR, 5, 3, '#111'); R(g, 44, 36 + s.armR, 2, 3, '#111'); }
    }
    R(g, 30, 12, 4, 4, skin);
    if (!s.headless) {
      const hx = 27 + (s.headDx || 0);
      R(g, hx, 2, 10, 11, skin); R(g, hx, 1, 10, 3, hair); R(g, hx - 1, 2, 2, 6, hair); R(g, hx + 9, 2, 2, 6, hair);
      if (o.type === 'thug') R(g, hx + 1, 5, 8, 3, '#0d0d0d');
      else { R(g, hx + 2, 6, 2, 2, '#111'); R(g, hx + 6, 6, 2, 2, '#111'); }
      R(g, hx + 3, 10, 4, 1, '#5a1a1a');
    } else {
      R(g, 29, 10, 6, 5, '#7a0000'); R(g, 31, 10, 2, 3, '#e8e0d0'); R(g, 28, 13, 8, 3, '#9a0000');
    }
  }

  function framesFor(type, v) {
    const o = {
      type, skin: SKINS[v % SKINS.length], hair: HAIR[(v * 3) % HAIR.length],
      shirt: SHIRT[type][v % SHIRT[type].length], pants: type === 'thug' ? '#26263a' : '#3a3020',
    };
    const f = { o };
    f.walk = [
      mk(64, 64, g => body(g, o, { leg: 1, armL: 2, armR: -2 })),
      mk(64, 64, g => body(g, o, { leg: -1, armL: -2, armR: 2 })),
    ];
    f.stand = mk(64, 64, g => body(g, o, { leg: 0, armL: 0, armR: 0 }));
    f.attack = mk(64, 64, g => body(g, o, { leg: 0, attack: type === 'thug' ? 'bat' : 'gun' }));
    f.flash = mk(64, 64, g => {
      body(g, o, { leg: 0, attack: 'gun' });
      g.fillStyle = '#ffb020'; g.beginPath(); g.arc(32, 18, 8, 0, 7); g.fill();
      g.fillStyle = '#fff6b0'; g.beginPath(); g.arc(32, 18, 4, 0, 7); g.fill();
    });
    f.pain = mk(64, 64, g => { body(g, o, { leg: 0, armL: -5, armR: -5, headDx: 2 }); splatter(g, 32, 24, 50, 10); });
    f.fall = mk(64, 64, g => {
      g.save(); g.translate(22, 64); g.rotate(0.45); g.translate(-32, -64);
      body(g, o, { leg: 0, armL: -6, armR: -6, headDx: 2 }); g.restore();
      splatter(g, 36, 26, 70, 14);
    });
    const lying = headless => mk(64, 64, g => {
      pool(g, 30, 57, 29, 6);
      g.save(); g.translate(58, 50); g.rotate(-Math.PI / 2); g.scale(0.85, 0.85); g.translate(-32, -64);
      body(g, o, { leg: 0, armL: 0, armR: 0, headless }); g.restore();
      splatter(g, 30, 50, 70, 14);
      if (headless) { pool(g, 6, 56, 8, 4); R(g, 2, 48, 5, 4, '#e8e0d0'); splatter(g, 6, 50, 40, 6); }
    });
    f.dead = lying(false);
    f.deadHeadless = lying(true);
    f.gibPile = mk(64, 64, g => {
      pool(g, 32, 57, 30, 7);
      for (let i = 0; i < 14; i++) {
        g.fillStyle = ['#8a1010', '#b03030', '#c86a6a', '#5a0a0a', o.shirt, o.pants][i % 6];
        g.beginPath(); g.ellipse(rnd(10, 54), rnd(48, 60), rnd(2, 6), rnd(2, 4), rnd(0, 3), 0, 7); g.fill();
      }
      R(g, 20, 53, 10, 2, '#e8e0d0'); R(g, 38, 50, 2, 8, '#e8e0d0');
      R(g, 28, 48, 7, 6, o.skin); R(g, 28, 47, 7, 2, o.hair);
      splatter(g, 32, 52, 80, 22);
    });
    // Flying gib pieces
    f.head = mk(16, 16, g => {
      R(g, 3, 3, 10, 10, o.skin); R(g, 3, 2, 10, 3, o.hair); R(g, 5, 7, 2, 2, '#111'); R(g, 9, 7, 2, 2, '#111');
      R(g, 3, 12, 10, 3, '#8a0000'); R(g, 6, 13, 4, 3, '#b00000'); R(g, 7, 13, 2, 2, '#e8e0d0');
    });
    f.arm = mk(16, 16, g => { R(g, 2, 6, 9, 4, o.shirt); R(g, 11, 6, 3, 4, o.skin); R(g, 0, 5, 3, 6, '#9a0000'); R(g, 1, 7, 2, 2, '#e8e0d0'); });
    f.leg = mk(16, 16, g => { R(g, 6, 1, 4, 11, o.pants); R(g, 5, 12, 6, 3, '#151515'); R(g, 5, 0, 6, 3, '#9a0000'); });
    return f;
  }

  const cache = {};
  function frames(type, v) { const k = type + v; return cache[k] || (cache[k] = framesFor(type, v)); }

  const chunks = [0, 1, 2, 3].map(() => mk(16, 16, g => {
    for (let i = 0; i < 4; i++) {
      g.fillStyle = ['#7a0a0a', '#b02828', '#d07070', '#4a0000'][(Math.random() * 4) | 0];
      g.beginPath(); g.ellipse(8 + rnd(-3, 3), 8 + rnd(-3, 3), rnd(2, 5), rnd(2, 4), rnd(0, 3), 0, 7); g.fill();
    }
    if (Math.random() < 0.5) R(g, 4, 7, 8, 2, '#e8e0d0');
  }));

  const decals = [0, 1, 2, 3, 4].map(() => mk(32, 8, g => {
    g.fillStyle = '#4a0000'; g.beginPath(); g.ellipse(16, 4, rnd(8, 14), rnd(2, 3.5), 0, 0, 7); g.fill();
    for (let i = 0; i < 5; i++) { g.fillStyle = Math.random() < 0.5 ? '#600000' : '#3a0000'; g.beginPath(); g.ellipse(rnd(4, 28), rnd(2, 6), rnd(1, 4), rnd(0.5, 1.5), 0, 0, 7); g.fill(); }
  }));

  const pickups = {
    health: mk(32, 32, g => { R(g, 4, 10, 24, 20, '#ddd'); R(g, 4, 28, 24, 2, '#999'); R(g, 13, 12, 6, 16, '#c00'); R(g, 8, 17, 16, 6, '#c00'); }),
    shells: mk(32, 32, g => { R(g, 4, 16, 24, 14, '#7a2a10'); for (let i = 0; i < 5; i++) { R(g, 6 + i * 4, 8, 3, 9, '#c02020'); R(g, 6 + i * 4, 14, 3, 3, '#d0a030'); } R(g, 4, 28, 24, 2, '#4a1a08'); }),
    bullets: mk(32, 32, g => { R(g, 8, 14, 16, 16, '#4a4a2a'); for (let i = 0; i < 4; i++) { R(g, 9 + i * 4, 6, 2, 9, '#d0a030'); R(g, 9 + i * 4, 5, 2, 2, '#b08020'); } R(g, 8, 28, 16, 2, '#2a2a18'); }),
  };

  return { frames, chunks, decals, pickups };
})();
