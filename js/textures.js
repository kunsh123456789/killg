'use strict';
// Procedural 64x64 wall textures. Index = map cell value.
const TEX = (() => {
  const S = 64;
  const rnd = (a, b) => a + Math.random() * (b - a);
  function make(fn) {
    const c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'); fn(g); return c;
  }
  function grain(g, amt) {
    const id = g.getImageData(0, 0, S, S), d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * amt;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    g.putImageData(id, 0, 0);
  }
  function drips(g, n, col) {
    for (let i = 0; i < n; i++) {
      const x = rnd(0, S) | 0, len = rnd(6, 40) | 0, w = rnd(1, 3) | 0;
      g.fillStyle = col; g.fillRect(x, 0, w, len);
      g.beginPath(); g.arc(x + w / 2, len, w * 0.9, 0, 7); g.fill();
    }
  }

  const brick = make(g => {
    g.fillStyle = '#2e2620'; g.fillRect(0, 0, S, S);
    for (let r = 0; r < 4; r++) {
      const off = r % 2 ? 16 : 0;
      for (let b = -1; b < 3; b++) {
        const v = rnd(-14, 14) | 0;
        g.fillStyle = `rgb(${116 + v},${48 + v / 2},${34 + v / 2})`;
        g.fillRect(b * 32 + off + 1, r * 16 + 1, 30, 14);
        g.fillStyle = 'rgba(0,0,0,0.25)';
        g.fillRect(b * 32 + off + 1, r * 16 + 12, 30, 3);
      }
    }
    grain(g, 22);
  });

  const concrete = make(g => {
    g.fillStyle = '#66655f'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 30; i++) {
      g.fillStyle = `rgba(0,0,0,${rnd(0.03, 0.12)})`;
      g.beginPath(); g.arc(rnd(0, S), rnd(0, S), rnd(2, 10), 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(20,20,20,0.6)'; g.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      g.beginPath(); let x = rnd(0, S), y = rnd(0, S); g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += rnd(-8, 8); y += rnd(-8, 8); g.lineTo(x, y); }
      g.stroke();
    }
    g.fillStyle = '#3e3d39'; g.fillRect(0, 31, S, 2);
    grain(g, 26);
  });

  const metal = make(g => {
    g.fillStyle = '#4b545e'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#2b3036'; g.fillRect(0, 0, S, 2); g.fillRect(0, 32, S, 2); g.fillRect(0, 0, 2, S); g.fillRect(32, 0, 2, S);
    g.fillStyle = '#6d7884'; g.fillRect(2, 2, 30, 1); g.fillRect(34, 2, 30, 1); g.fillRect(2, 34, 30, 1); g.fillRect(34, 34, 30, 1);
    g.fillStyle = '#a0a8b0';
    for (const [x, y] of [[5, 5], [28, 5], [5, 28], [28, 28]]) for (const o of [0, 32]) for (const p of [0, 32]) g.fillRect(x + o, y + p, 2, 2);
    for (let i = 0; i < 8; i++) { g.fillStyle = `rgba(110,50,20,${rnd(0.2, 0.5)})`; g.beginPath(); g.arc(rnd(0, S), rnd(0, S), rnd(1, 5), 0, 7); g.fill(); }
    grain(g, 12);
  });

  const bloody = make(g => {
    g.fillStyle = '#76736b'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const v = rnd(-10, 10) | 0;
      g.fillStyle = `rgb(${178 + v},${174 + v},${162 + v})`; g.fillRect(x * 16 + 1, y * 16 + 1, 15, 15);
    }
    for (let i = 0; i < 6; i++) {
      g.fillStyle = `rgba(${rnd(100, 150) | 0},0,0,${rnd(0.5, 0.9)})`;
      g.beginPath(); g.ellipse(rnd(0, S), rnd(0, S * 0.6), rnd(4, 14), rnd(3, 8), rnd(0, 3), 0, 7); g.fill();
    }
    drips(g, 9, 'rgba(120,0,0,0.85)');
    grain(g, 14);
  });

  const flesh = make(g => {
    g.fillStyle = '#5a1814'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(${rnd(120, 200) | 0},${rnd(30, 60) | 0},${rnd(30, 60) | 0},0.6)`;
      g.beginPath(); g.ellipse(rnd(0, S), rnd(0, S), rnd(2, 9), rnd(2, 5), rnd(0, 3), 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(230,200,170,0.5)';
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(rnd(0, S), 0); g.bezierCurveTo(rnd(0, S), 20, rnd(0, S), 40, rnd(0, S), S); g.stroke(); }
    drips(g, 6, 'rgba(60,0,0,0.8)');
    grain(g, 18);
  });

  return { walls: [null, brick, concrete, metal, bloody, flesh] };
})();
