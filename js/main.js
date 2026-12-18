'use strict';
// KILL THE GANG — raycast arcade gore shooter. Frame + test world.
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
ctx.imageSmoothingEnabled = false;
const W = cv.width, H = cv.height, FOV = 0.66, K = (W / 2) / FOV, HOR = H / 2;
const TITLE = 'KILL THE GANG';
const rnd = (a, b) => a + Math.random() * (b - a);
const zbuf = new Float32Array(W);

const WEAPONS = [
  { name: 'FISTS', key: 'fists' },
  { name: 'CHAINSAW', key: 'saw' },
  { name: 'PISTOL', key: 'pistol', ammo: 'bullets' },
  { name: 'SHOTGUN', key: 'shotgun', ammo: 'shells' },
];
const KILL_WORDS = {
  saw: ['SAWED IN HALF!', 'CARVED UP!', 'MINCEMEAT!'],
  fists: ['HEAD RIPPED OFF!', 'DECAPITATED!', 'TORN APART!'],
  shotgun: ['SPLATTERED!', 'GIBBED!', 'PULPED!'],
  pistol: ['DOWN!', 'DROPPED!', 'BULLSEYE!'],
};

let map, MW, MH, openCells, levelPickups;
let player, enemies, pickups, parts, gibs, decals, splats;
let state = 'title', wave = 1, kills = 0, score = 0, combo = 0, comboT = 0, waveTimer = 0;
let shake = 0, hurt = 0, flash = 0, bigMsg = null, smallMsgs = [];

// ---------- World ----------
function isWall(x, y) {
  const cx = Math.floor(x), cy = Math.floor(y);
  if (cx < 0 || cy < 0 || cx >= MW || cy >= MH) return 1;
  return map[cy][cx];
}
function free(x, y, r) { return !isWall(x - r, y - r) && !isWall(x + r, y - r) && !isWall(x - r, y + r) && !isWall(x + r, y + r); }
function move(o, dx, dy, r) {
  let blocked = false;
  if (free(o.x + dx, o.y, r)) o.x += dx; else blocked = true;
  if (free(o.x, o.y + dy, r)) o.y += dy; else blocked = true;
  return blocked;
}
function castRay(ox, oy, dx, dy) {
  let mx = Math.floor(ox), my = Math.floor(oy);
  const ddx = Math.abs(1 / dx), ddy = Math.abs(1 / dy);
  let sx, sy, sdx, sdy, side = 0, t = 0;
  if (dx < 0) { sx = -1; sdx = (ox - mx) * ddx; } else { sx = 1; sdx = (mx + 1 - ox) * ddx; }
  if (dy < 0) { sy = -1; sdy = (oy - my) * ddy; } else { sy = 1; sdy = (my + 1 - oy) * ddy; }
  for (let i = 0; i < 100; i++) {
    if (sdx < sdy) { sdx += ddx; mx += sx; side = 0; } else { sdy += ddy; my += sy; side = 1; }
    t = (map[my] && map[my][mx]); if (t === undefined) { t = 1; break; }
    if (t > 0) break;
  }
  const dist = side === 0 ? sdx - ddx : sdy - ddy;
  let wx = side === 0 ? oy + dist * dy : ox + dist * dx; wx -= Math.floor(wx);
  return { dist, side, t, wx };
}
function los(ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy), n = Math.ceil(d / 0.15);
  for (let i = 1; i < n; i++) if (isWall(ax + dx * i / n, ay + dy * i / n)) return false;
  return true;
}

function loadLevel() {
  const rows = LEVEL.map(r => r.padEnd(32, '#').slice(0, 32));
  MH = rows.length; MW = 32;
  map = []; enemies = []; pickups = []; parts = []; gibs = []; decals = []; splats = []; openCells = []; levelPickups = [];
  const WALL = { '#': 1, '%': 2, '=': 3, '&': 4, F: 5 };
  for (let y = 0; y < MH; y++) {
    map.push([]);
    for (let x = 0; x < MW; x++) {
      const ch = rows[y][x];
      let w = WALL[ch] || 0;
      if (!w && (x === 0 || y === 0 || x === MW - 1 || y === MH - 1)) w = 1;
      map[y].push(w);
      if (w) continue;
      openCells.push([x + 0.5, y + 0.5]);
      if (ch === 'P') player = newPlayer(x + 0.5, y + 0.5);
      if (ch === 'T') spawnEnemy('thug', x + 0.5, y + 0.5);
      if (ch === 'G') spawnEnemy('gunner', x + 0.5, y + 0.5);
      if (ch === 'h') levelPickups.push({ kind: 'health', x: x + 0.5, y: y + 0.5 });
      if (ch === 's') levelPickups.push({ kind: 'shells', x: x + 0.5, y: y + 0.5 });
      if (ch === 'b') levelPickups.push({ kind: 'bullets', x: x + 0.5, y: y + 0.5 });
    }
  }
  pickups = levelPickups.map(p => ({ ...p }));
}
function newPlayer(x, y) {
  return { x, y, a: 0, hp: 100, bob: 0, bobT: 0, moving: false, wpn: 0, cd: 0, animT: 9, ammo: { bullets: 60, shells: 16 },
    sawing: false, sawTick: 0, sawHit: 0, punchSide: 0, switchT: 0, blood: 0, dead: false };
}
function spawnEnemy(type, x, y) {
  const v = (Math.random() * 6) | 0;
  enemies.push({
    type, x, y, v, fr: SPR.frames(type, v), hp: type === 'thug' ? 45 : 30,
    state: 'idle', cd: rnd(0.5, 1.5), pain: 0, atkT: 0, flashT: 0, walkT: Math.random() * 2,
    dead: false, deathT: 0, gibbed: false, headless: false, fountain: 0, sdir: Math.random() < 0.5 ? 1 : -1, sT: rnd(1, 3),
    speed: type === 'thug' ? 2.4 : 1.6,
  });
}
function restart() { wave = 1; kills = 0; score = 0; combo = 0; waveTimer = 0; hurt = 0; bigMsg = null; smallMsgs = []; loadLevel(); state = 'play'; }

function startWave() {
  wave++; waveTimer = 0;
  const n = 6 + wave * 2;
  const far = openCells.filter(([x, y]) => Math.hypot(x - player.x, y - player.y) > 9);
  for (let i = 0; i < n && far.length; i++) {
    const [x, y] = far.splice((Math.random() * far.length) | 0, 1)[0];
    spawnEnemy(Math.random() < 0.55 ? 'thug' : 'gunner', x, y);
    enemies[enemies.length - 1].state = 'chase';
  }
  // Clean out old corpses beyond a cap, restock pickups
  const corpses = enemies.filter(e => e.dead);
  if (corpses.length > 40) enemies = enemies.filter(e => !e.dead || corpses.indexOf(e) >= corpses.length - 40);
  for (const lp of levelPickups) if (!pickups.some(p => p.x === lp.x && p.y === lp.y)) pickups.push({ ...lp });
  bigMsg = { text: `WAVE ${wave}`, t: 2.5, col: '#ff3020' };
  AUDIO.wave();
}

// ---------- Gore ----------
const BLOOD_COLS = ['#6a0000', '#8a0000', '#a80000', '#c41010', '#550000'];
function blood(x, y, z, n, force, dirx = 0, diry = 0) {
  for (let i = 0; i < n; i++) {
    parts.push({ x, y, z, vx: rnd(-1, 1) * force * 0.5 + dirx * force * rnd(0.2, 1), vy: rnd(-1, 1) * force * 0.5 + diry * force * rnd(0.2, 1),
      vz: rnd(0.2, 1.2) * force * 0.7, life: 2, s: rnd(0.015, 0.045), c: BLOOD_COLS[(Math.random() * 5) | 0], kind: 'b' });
  }
  if (parts.length > 2200) parts.splice(0, parts.length - 2200);
}
function dust(x, y, z, n) {
  for (let i = 0; i < n; i++) parts.push({ x, y, z, vx: rnd(-0.5, 0.5), vy: rnd(-0.5, 0.5), vz: rnd(0, 0.6), life: rnd(0.3, 0.6), s: rnd(0.02, 0.04), c: '#9a948a', kind: 'd' });
}
function addDecal(x, y, big) {
  decals.push({ x, y, img: SPR.decals[(Math.random() * SPR.decals.length) | 0], s: big ? rnd(0.6, 0.9) : rnd(0.15, 0.35) });
  if (decals.length > 350) decals.shift();
}
function gib(img, x, y, z, dirx, diry, force, s) {
  gibs.push({ img, x, y, z, vx: rnd(-1, 1) * force * 0.5 + dirx * force * rnd(0.3, 1), vy: rnd(-1, 1) * force * 0.5 + diry * force * rnd(0.3, 1),
    vz: rnd(1.5, 4), s: s || rnd(0.14, 0.22), rest: false });
  if (gibs.length > 200) gibs.shift();
}
function screenSplat(n) {
  for (let i = 0; i < n; i++) splats.push({ x: rnd(20, W - 20), y: rnd(10, H - 60), r: rnd(4, 16), life: rnd(1.5, 3), drip: rnd(0, 20) });
}

// ---------- Combat ----------
function hitscan(off, range, tol) {
  const p = player, a = p.a + off, dx = Math.cos(a), dy = Math.sin(a);
  const wall = castRay(p.x, p.y, dx, dy).dist;
  let best = null, bd = Math.min(range, wall);
  for (const e of enemies) {
    if (e.dead) continue;
    const vx = e.x - p.x, vy = e.y - p.y, along = vx * dx + vy * dy;
    if (along <= 0 || along > bd) continue;
    if (Math.abs(vx * dy - vy * dx) < tol) { best = e; bd = along; }
  }
  return { e: best, d: bd, x: p.x + dx * bd, y: p.y + dy * bd, wallHit: !best && bd >= wall - 0.001 };
}
function melee(range) {
  for (const off of [0, -0.12, 0.12, -0.25, 0.25]) { const h = hitscan(off, range, 0.4); if (h.e) return h; }
  return null;
}
function damageEnemy(e, dmg, w, dist) {
  if (e.dead) return;
  const p = player, d = Math.max(0.01, Math.hypot(e.x - p.x, e.y - p.y));
  const dirx = (e.x - p.x) / d, diry = (e.y - p.y) / d;
  e.hp -= dmg;
  if (e.state === 'idle') e.state = 'chase';
  blood(e.x - dirx * 0.15, e.y - diry * 0.15, rnd(0.35, 0.65), (w === 'saw' ? 16 : 6 + dmg / 2) | 0, 2.6, dirx, diry);
  if (Math.random() < 0.3) addDecal(e.x + rnd(-0.3, 0.3), e.y + rnd(-0.3, 0.3));
  if (e.hp <= 0) return killEnemy(e, w, dist, dirx, diry, dmg);
  if (w === 'saw') { e.pain = 0.12; e.atkT = 0; }
  else if (Math.random() < 0.65) { e.pain = 0.28; e.atkT = 0; if (Math.random() < 0.35) AUDIO.scream(); }
  move(e, dirx * dmg * 0.008, diry * dmg * 0.008, 0.25);
}
function killEnemy(e, w, dist, dirx, diry, dmg) {
  e.dead = true; e.deathT = 0; kills++;
  combo = comboT > 0 ? combo + 1 : 1; comboT = 2.5;
  score += 100 * combo;
  const doGib = w === 'saw' || (w === 'shotgun' && (dist < 3 || dmg >= 50)) || e.hp < -30;
  const f = e.fr;
  if (doGib) {
    e.gibbed = true;
    AUDIO.gore();
    gib(f.head, e.x, e.y, 0.7, dirx, diry, 3.5);
    gib(f.arm, e.x, e.y, 0.5, dirx, diry, 3.5); gib(f.arm, e.x, e.y, 0.5, dirx, diry, 3.5);
    gib(f.leg, e.x, e.y, 0.3, dirx, diry, 3); gib(f.leg, e.x, e.y, 0.3, dirx, diry, 3);
    for (let i = 0; i < 7; i++) gib(SPR.chunks[i % 4], e.x, e.y, rnd(0.2, 0.7), dirx, diry, 4, rnd(0.08, 0.15));
    blood(e.x, e.y, 0.5, 110, 4, dirx, diry);
    addDecal(e.x, e.y, true); addDecal(e.x + rnd(-0.5, 0.5), e.y + rnd(-0.5, 0.5), true);
    if (dist < 2.2) screenSplat(12);
  } else if (w === 'fists') {
    e.headless = true; e.fountain = 2.2;
    AUDIO.crunch(); AUDIO.splat();
    gib(f.head, e.x, e.y, 0.75, -dirx * 0.6, -diry * 0.6, 2.5, 0.2);
    blood(e.x, e.y, 0.75, 60, 3, -dirx, -diry);
    screenSplat(8); player.blood = 1;
  } else {
    AUDIO.splat(); if (Math.random() < 0.7) AUDIO.scream();
    blood(e.x, e.y, 0.5, 35, 3, dirx, diry);
    addDecal(e.x, e.y, true);
  }
  const words = KILL_WORDS[doGib && w !== 'saw' && w !== 'shotgun' ? 'shotgun' : w];
  if (doGib || w === 'fists' || Math.random() < 0.3) bigMsg = { text: words[(Math.random() * words.length) | 0], t: 1.2, col: '#ff2a1a' };
  if (combo > 1) smallMsgs.push({ text: `${combo}x COMBO  +${100 * combo}`, t: 1.5 });
}
function damagePlayer(dmg) {
  if (player.dead) return;
  player.hp -= dmg; hurt = Math.min(1, hurt + dmg / 25); shake = Math.max(shake, 0.4);
  AUDIO.hurt();
  if (player.hp <= 0) {
    player.hp = 0; player.dead = true; state = 'dead';
    bigMsg = { text: 'YOU ARE DEAD', t: 999, col: '#ff1a1a' };
    AUDIO.saw(false, false); AUDIO.gore();
  }
}

function selectWeapon(n) {
  if (n === player.wpn || player.switchT > 0) return;
  player.wpn = n; player.switchT = 0.25; player.animT = 9;
}

function updateWeapon(dt) {
  const p = player;
  p.cd -= dt; p.animT += dt; p.sawHit -= dt; p.blood = Math.max(0, p.blood - dt * 0.03);
  const w = WEAPONS[p.wpn];
  p.sawing = false;
  if (p.switchT > 0) { p.switchT -= dt; AUDIO.saw(w.key === 'saw', false); return; }
  const firing = mouseDown || keys.Space || keys.ControlLeft;

  if (w.key === 'saw') {
    if (firing) {
      p.sawing = true; p.sawTick -= dt;
      if (p.sawTick <= 0) {
        p.sawTick = 0.08;
        const h = melee(1.4);
        if (h) {
          damageEnemy(h.e, rnd(9, 14), 'saw', h.d);
          p.sawHit = 0.15; p.blood = Math.min(1, p.blood + 0.06); shake = Math.max(shake, 0.5);
          if (Math.random() < 0.25) screenSplat(1);
          if (!h.e.dead && h.d > 0.7) move(p, (h.e.x - p.x) * 0.03, (h.e.y - p.y) * 0.03, 0.22);
        }
      }
    }
    AUDIO.saw(true, p.sawHit > 0);
    return;
  }
  AUDIO.saw(false, false);
  if (!firing || p.cd > 0) return;

  if (w.key === 'fists') {
    p.cd = 0.4; p.animT = 0; p.punchSide ^= 1;
    const h = melee(1.3);
    if (h) { damageEnemy(h.e, rnd(16, 26), 'fists', h.d); p.blood = Math.min(1, p.blood + 0.15); shake = Math.max(shake, 0.35); AUDIO.punch(true); }
    else AUDIO.punch(false);
  } else if (w.key === 'pistol') {
    if (p.ammo.bullets <= 0) { p.cd = 0.3; AUDIO.swing(); return; }
    p.ammo.bullets--; p.cd = 0.28; p.animT = 0; flash = 0.6; AUDIO.pistol();
    const h = hitscan(rnd(-0.012, 0.012), 40, 0.28);
    if (h.e) damageEnemy(h.e, rnd(14, 20), 'pistol', h.d); else dust(h.x - Math.cos(p.a) * 0.05, h.y - Math.sin(p.a) * 0.05, 0.5, 5);
  } else if (w.key === 'shotgun') {
    if (p.ammo.shells <= 0) { p.cd = 0.3; AUDIO.swing(); return; }
    p.ammo.shells--; p.cd = 0.95; p.animT = 0; flash = 1; shake = Math.max(shake, 0.6); AUDIO.shotgun();
    setTimeout(() => AUDIO.pump(), 350);
    const acc = new Map();
    for (let i = 0; i < 8; i++) {
      const h = hitscan(rnd(-0.09, 0.09), 30, 0.3);
      if (h.e) acc.set(h.e, { dmg: (acc.get(h.e)?.dmg || 0) + rnd(9, 14), d: h.d });
      else dust(h.x - Math.cos(p.a) * 0.05, h.y - Math.sin(p.a) * 0.05, rnd(0.3, 0.7), 3);
    }
    for (const [e, r] of acc) damageEnemy(e, r.dmg, 'shotgun', r.d);
  }
}

// ---------- Update ----------
function updatePlayer(dt) {
  const p = player;
  if (keys.ArrowLeft) p.a -= 2.6 * dt;
  if (keys.ArrowRight) p.a += 2.6 * dt;
  const ca = Math.cos(p.a), sa = Math.sin(p.a);
  let fx = 0, fy = 0;
  if (keys.KeyW || keys.ArrowUp) { fx += ca; fy += sa; }
  if (keys.KeyS || keys.ArrowDown) { fx -= ca; fy -= sa; }
  if (keys.KeyA) { fx += sa; fy -= ca; }
  if (keys.KeyD) { fx -= sa; fy += ca; }
  const len = Math.hypot(fx, fy);
  p.moving = len > 0;
  if (len) {
    const sp = (keys.ShiftLeft || keys.ShiftRight ? 6.2 : 4.2) * dt / len;
    move(p, fx * sp, fy * sp, 0.22);
    p.bobT += dt * 11;
    p.bob = Math.sin(p.bobT) * 0.022;
  } else p.bob *= 0.85;
  for (const e of enemies) {
    if (e.dead) continue;
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy);
    if (d < 0.5 && d > 0.001) move(p, dx / d * (0.5 - d), dy / d * (0.5 - d), 0.22);
  }
  for (let i = pickups.length - 1; i >= 0; i--) {
    const k = pickups[i];
    if (Math.hypot(k.x - p.x, k.y - p.y) > 0.55) continue;
    if (k.kind === 'health') { if (p.hp >= 100) continue; p.hp = Math.min(100, p.hp + 25); smallMsgs.push({ text: '+25 HEALTH', t: 1.5 }); }
    if (k.kind === 'shells') { p.ammo.shells += 8; smallMsgs.push({ text: '+8 SHELLS', t: 1.5 }); }
    if (k.kind === 'bullets') { p.ammo.bullets += 25; smallMsgs.push({ text: '+25 BULLETS', t: 1.5 }); }
    pickups.splice(i, 1); AUDIO.pickup();
  }
}

function updateEnemies(dt) {
  const p = player;
  for (const e of enemies) {
    if (e.dead) {
      e.deathT += dt;
      if (e.fountain > 0) {
        e.fountain -= dt;
        if (Math.random() < 0.8) blood(e.x - 0.25, e.y, 0.15, 3, 1.6 * Math.min(1, e.fountain), 0, 0);
      }
      continue;
    }
    e.cd -= dt; e.flashT -= dt;
    if (e.pain > 0) { e.pain -= dt; continue; }
    const dx = p.x - e.x, dy = p.y - e.y, dist = Math.hypot(dx, dy);
    if (e.state === 'idle') {
      if (dist < 3 || (dist < 13 && los(e.x, e.y, p.x, p.y))) { e.state = 'chase'; AUDIO.alert(); }
      continue;
    }
    if (p.dead) continue;
    if (e.atkT > 0) {
      e.atkT -= dt;
      if (e.atkT <= 0) {
        if (e.type === 'thug') { if (dist < 1.35) { damagePlayer(rnd(8, 14)); AUDIO.punch(true); } else AUDIO.swing(); }
        else {
          e.flashT = 0.12; AUDIO.enemyGun();
          if (los(e.x, e.y, p.x, p.y) && Math.random() < Math.max(0.15, 0.8 - dist * 0.055) * (p.moving ? 0.7 : 1)) damagePlayer(rnd(4, 9));
        }
      }
      continue;
    }
    if (e.type === 'thug' && dist < 1.05 && e.cd <= 0) { e.atkT = 0.35; e.cd = 1.0; AUDIO.swing(); continue; }
    if (e.type === 'gunner' && dist < 13 && e.cd <= 0 && Math.random() < dt * 1.5 && los(e.x, e.y, p.x, p.y)) { e.atkT = 0.45; e.cd = rnd(1.2, 2.4); continue; }

    e.sT -= dt; if (e.sT <= 0) { e.sT = rnd(1, 3); e.sdir = -e.sdir; }
    let mx = dx / dist, my = dy / dist;
    const strafe = e.type === 'gunner' ? 0.9 : 0.35;
    let vx = mx - my * e.sdir * strafe, vy = my + mx * e.sdir * strafe;
    if (e.type === 'gunner' && dist < 3) { vx = -mx - my * e.sdir; vy = -my + mx * e.sdir; }
    if (e.type === 'thug' && dist < 0.85) { vx = 0; vy = 0; }
    const vl = Math.hypot(vx, vy) || 1, sp = e.speed * dt;
    if (move(e, vx / vl * sp, vy / vl * sp, 0.25)) { e.sdir = -e.sdir; e.sT = rnd(0.5, 1.5); }
    e.walkT += dt * e.speed * 2.2;
  }
  // keep alive enemies from stacking
  for (let i = 0; i < enemies.length; i++) {
    const a = enemies[i]; if (a.dead) continue;
    for (let j = i + 1; j < enemies.length; j++) {
      const b = enemies[j]; if (b.dead) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d < 0.55 && d > 0.001) { const push = (0.55 - d) / 2; move(a, -dx / d * push, -dy / d * push, 0.25); move(b, dx / d * push, dy / d * push, 0.25); }
    }
  }
}

function updateFx(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const q = parts[i];
    q.life -= dt;
    q.vz -= (q.kind === 'b' ? 9 : 1) * dt;
    const nx = q.x + q.vx * dt, ny = q.y + q.vy * dt;
    if (isWall(nx, ny)) { q.vx *= -0.2; q.vy *= -0.2; } else { q.x = nx; q.y = ny; }
    q.z += q.vz * dt;
    if (q.z <= 0 || q.life <= 0) {
      if (q.kind === 'b' && q.z <= 0 && Math.random() < 0.12) addDecal(q.x, q.y, false);
      parts.splice(i, 1);
    }
  }
  for (const g of gibs) {
    if (g.rest) continue;
    g.vz -= 9 * dt;
    const nx = g.x + g.vx * dt, ny = g.y + g.vy * dt;
    if (isWall(nx, g.y)) g.vx = -g.vx * 0.4; else g.x = nx;
    if (isWall(g.x, ny)) g.vy = -g.vy * 0.4; else g.y = ny;
    g.z += g.vz * dt;
    if (Math.random() < 0.5) blood(g.x, g.y, g.z, 1, 0.3);
    if (g.z <= 0) {
      g.z = 0;
      if (Math.abs(g.vz) > 1.6) { g.vz = -g.vz * 0.35; g.vx *= 0.55; g.vy *= 0.55; AUDIO.splat(); addDecal(g.x, g.y, false); }
      else { g.rest = true; addDecal(g.x, g.y, false); }
    }
  }
  for (let i = splats.length - 1; i >= 0; i--) { splats[i].life -= dt; splats[i].drip += dt * 6; if (splats[i].life <= 0) splats.splice(i, 1); }
  for (let i = smallMsgs.length - 1; i >= 0; i--) { smallMsgs[i].t -= dt; if (smallMsgs[i].t <= 0) smallMsgs.splice(i, 1); }
  if (bigMsg) { bigMsg.t -= dt; if (bigMsg.t <= 0) bigMsg = null; }
  shake = Math.max(0, shake - dt * 2); hurt = Math.max(0, hurt - dt * 1.2); flash = Math.max(0, flash - dt * 8);
  comboT -= dt;
}

function update(dt) {
  if (state === 'play') {
    updatePlayer(dt);
    updateWeapon(dt);
    if (enemies.every(e => e.dead)) { waveTimer += dt; if (waveTimer > 3) startWave(); }
  }
  updateEnemies(dt);
  updateFx(dt);
}

// ---------- Render ----------
const ceilGrad = ctx.createLinearGradient(0, 0, 0, HOR);
ceilGrad.addColorStop(0, '#1d1512'); ceilGrad.addColorStop(1, '#030202');
const floorGrad = ctx.createLinearGradient(0, HOR, 0, H);
floorGrad.addColorStop(0, '#030202'); floorGrad.addColorStop(1, '#3d2b22');

function render() {
  const p = player;
  const dX = Math.cos(p.a), dY = Math.sin(p.a), plX = -dY * FOV, plY = dX * FOV;
  const eye = 0.5 + p.bob + (p.dead ? -0.38 : 0);
  ctx.save();
  if (shake > 0) ctx.translate(Math.round(rnd(-1, 1) * shake * 6), Math.round(rnd(-1, 1) * shake * 6));
  ctx.fillStyle = ceilGrad; ctx.fillRect(-8, -8, W + 16, HOR + 8);
  ctx.fillStyle = floorGrad; ctx.fillRect(-8, HOR, W + 16, HOR + 8);

  // Walls
  for (let x = 0; x < W; x++) {
    const cam = 2 * x / W - 1, rdx = dX + plX * cam, rdy = dY + plY * cam;
    const r = castRay(p.x, p.y, rdx, rdy);
    const d = Math.max(r.dist, 0.01); zbuf[x] = d;
    const lh = K / d, top = HOR - lh * (1 - eye);
    let tx = (r.wx * 64) | 0;
    if ((r.side === 0 && rdx > 0) || (r.side === 1 && rdy < 0)) tx = 63 - tx;
    ctx.drawImage(TEX.walls[r.t] || TEX.walls[1], tx, 0, 1, 64, x, top, 1, lh);
    const sh = Math.min(0.94, d / 13 + (r.side ? 0.18 : 0) - flash * 0.15);
    if (sh > 0.02) { ctx.fillStyle = `rgba(0,0,0,${sh})`; ctx.fillRect(x, top, 1, lh); }
  }

  // Sprites
  const inv = 1 / (plX * dY - dX * plY);
  const list = [];
  const push = (x, y, item) => {
    const sx = x - p.x, sy = y - p.y;
    const ty = inv * (-plY * sx + plX * sy);
    if (ty < 0.12 || ty > 30) return;
    item.tx = inv * (dY * sx - dX * sy); item.ty = ty; list.push(item);
  };
  for (const dcl of decals) push(dcl.x, dcl.y, { img: dcl.img, z: 0, h: dcl.s * 0.2, w: dcl.s });
  for (const e of enemies) push(e.x, e.y, { img: enemyFrame(e), z: 0, h: 0.86, w: 0.86 });
  for (const k of pickups) push(k.x, k.y, { img: SPR.pickups[k.kind], z: 0, h: 0.32, w: 0.32 });
  for (const g of gibs) push(g.x, g.y, { img: g.img, z: g.z, h: g.s, w: g.s });
  for (const q of parts) push(q.x, q.y, { part: q });
  list.sort((a, b) => b.ty - a.ty);
  for (const it of list) {
    const scale = K / it.ty, sxc = (W / 2) * (1 + it.tx / it.ty);
    if (it.part) {
      const q = it.part, px = sxc | 0;
      if (px < 0 || px >= W || zbuf[px] < it.ty) continue;
      const s = Math.max(1, q.s * scale), py = HOR + (eye - q.z) * scale;
      ctx.fillStyle = q.c; ctx.fillRect(px - s / 2, py - s / 2, s, s);
      continue;
    }
    const hp = it.h * scale, wp = it.w * scale;
    const bottom = HOR + (eye - it.z) * scale, top = bottom - hp, left = sxc - wp / 2;
    const x0 = Math.max(0, Math.floor(left)), x1 = Math.min(W, Math.ceil(left + wp));
    const iw = it.img.width, ih = it.img.height;
    for (let x = x0; x < x1; x++) {
      if (zbuf[x] < it.ty) continue;
      const u = Math.min(iw - 1, ((x - left) / wp * iw) | 0);
      ctx.drawImage(it.img, u, 0, 1, ih, x, top, 1, hp);
    }
  }
  ctx.restore();

  if (flash > 0) { ctx.fillStyle = `rgba(255,200,120,${flash * 0.12})`; ctx.fillRect(0, 0, W, H); }
  if (!p.dead) drawWeapon();
  drawSplats();
  if (hurt > 0) { ctx.fillStyle = `rgba(200,0,0,${hurt * 0.45})`; ctx.fillRect(0, 0, W, H); }
  if (p.dead) { ctx.fillStyle = 'rgba(120,0,0,0.45)'; ctx.fillRect(0, 0, W, H); }
  drawHud();
  if (state === 'title') drawTitle();
}

function enemyFrame(e) {
  const f = e.fr;
  if (e.dead) {
    if (e.gibbed) return f.gibPile;
    if (e.deathT < 0.15) return f.pain;
    if (e.deathT < 0.4) return f.fall;
    return e.headless ? f.deadHeadless : f.dead;
  }
  if (e.pain > 0) return f.pain;
  if (e.flashT > 0) return f.flash;
  if (e.atkT > 0) return f.attack;
  if (e.state === 'idle') return f.stand;
  return f.walk[(e.walkT | 0) % 2];
}

// ---------- Weapon view (drawn procedurally) ----------
function R(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
function drawFist(x, y, s, flip) {
  const b = player.blood;
  ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.scale(flip ? -s : s, s);
  R(-14, 18, 30, 80, '#a9704c'); R(-14, 18, 6, 80, '#8a5a3c');           // forearm
  R(-24, -18, 46, 40, '#c98b62'); R(-24, -18, 46, 6, '#dba27a');          // fist
  for (let i = 0; i < 4; i++) { R(-22 + i * 11, -18, 9, 13, '#d79c73'); R(-22 + i * 11, -7, 9, 2, '#9a6444'); }
  R(14, -4, 10, 22, '#b87c55');                                          // thumb
  if (b > 0.05) {
    ctx.globalAlpha = Math.min(1, b + 0.2);
    R(-22, -18, 40, 9, '#8a0000'); R(-10, -9, 8, 14, '#9a0000'); R(4, -9, 5, 20, '#7a0000'); R(-20, 0, 4, 30, '#7a0000');
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
function drawWeapon() {
  const p = player, key = WEAPONS[p.wpn].key;
  const bx = p.moving ? Math.sin(p.bobT * 0.5) * 7 : 0, by = p.moving ? Math.abs(Math.cos(p.bobT * 0.5)) * 5 : 0;
  const sw = p.switchT > 0 ? p.switchT * 300 : 0;
  const cx = W / 2 + bx, by0 = H + by + sw;
  if (key === 'fists') {
    const t = p.animT, k = t < 0.1 ? t / 0.1 : t < 0.3 ? 1 - (t - 0.1) / 0.2 : 0;
    const lx = cx - 110, rx = cx + 110, y = by0 - 40;
    if (p.punchSide === 0) {
      drawFist(lx + k * 95, y - k * 55, 1 + k * 0.35, false); drawFist(rx, y + 10, 1, true);
    } else {
      drawFist(lx, y + 10, 1, false); drawFist(rx - k * 95, y - k * 55, 1 + k * 0.35, true);
    }
  } else if (key === 'saw') {
    const j = p.sawing ? 3 : 1.2, jx = rnd(-j, j), jy = rnd(-j, j) + (p.sawing ? -14 : 0);
    const x = cx + 20 + jx, y = by0 - 70 + jy;
    // bar
    ctx.fillStyle = '#9aa0a6'; ctx.beginPath(); ctx.moveTo(x - 20, y + 10); ctx.lineTo(x - 8, y - 80); ctx.lineTo(x + 8, y - 80); ctx.lineTo(x + 20, y + 10); ctx.fill();
    ctx.fillStyle = '#6a7076'; ctx.beginPath(); ctx.moveTo(x - 10, y + 10); ctx.lineTo(x - 4, y - 74); ctx.lineTo(x + 4, y - 74); ctx.lineTo(x + 10, y + 10); ctx.fill();
    // chain teeth
    const off = (performance.now() / (p.sawing ? 12 : 40)) % 8;
    for (let i = 0; i < 12; i++) {
      const tt = (i * 8 + off) / 96, yy = y + 10 - tt * 90, half = 20 - tt * 12;
      R(x - half - 3, yy, 3, 3, '#ddd'); R(x + half, yy, 3, 3, '#ddd');
    }
    if (p.blood > 0.05) { ctx.globalAlpha = Math.min(1, p.blood * 1.5); R(x - 14, y - 60, 6, 50, '#8a0000'); R(x + 6, y - 40, 7, 40, '#7a0000'); R(x - 5, y - 78, 10, 10, '#9a0000'); ctx.globalAlpha = 1; }
    // engine housing
    R(x - 40, y + 5, 80, 70, '#c8641e'); R(x - 40, y + 5, 80, 8, '#e07a30'); R(x - 40, y + 5, 8, 70, '#a04e14');
    R(x - 28, y + 22, 56, 10, '#2a2a2a'); R(x - 24, y + 40, 48, 4, '#2a2a2a'); R(x - 24, y + 50, 48, 4, '#2a2a2a');
    R(x - 60, y + 30, 22, 14, '#1a1a1a'); R(x + 38, y + 20, 18, 60, '#1a1a1a');  // handles
    drawFist(x - 68, y + 60, 0.7, false); drawFist(x + 58, y + 72, 0.7, true);
  } else if (key === 'pistol') {
    const rec = p.animT < 0.12 ? (1 - p.animT / 0.12) * 14 : 0;
    const x = cx + 30, y = by0 - 95 + rec;
    if (p.animT < 0.06) {
      ctx.fillStyle = '#ffb020'; ctx.beginPath(); ctx.arc(x + 10, y - 6, 16, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff4b0'; ctx.beginPath(); ctx.arc(x + 10, y - 6, 8, 0, 7); ctx.fill();
    }
    R(x - 2, y, 24, 52, '#3a3a3a'); R(x - 2, y, 24, 5, '#5a5a5a'); R(x + 8, y - 2, 4, 4, '#222');
    R(x + 2, y + 20, 16, 6, '#222');
    drawFist(x + 12, y + 75, 0.85, true);
  } else if (key === 'shotgun') {
    const t = p.animT, rec = t < 0.15 ? (1 - t / 0.15) * 22 : 0;
    const pump = t > 0.35 && t < 0.75 ? Math.sin((t - 0.35) / 0.4 * Math.PI) * 22 : 0;
    const x = cx, y = by0 - 120 + rec;
    if (t < 0.07) {
      ctx.fillStyle = '#ff9a10'; ctx.beginPath(); ctx.arc(x, y - 8, 28, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff4b0'; ctx.beginPath(); ctx.arc(x, y - 8, 14, 0, 7); ctx.fill();
    }
    R(x - 15, y, 13, 90, '#2c2c2c'); R(x + 2, y, 13, 90, '#2c2c2c');
    R(x - 13, y, 3, 90, '#555'); R(x + 4, y, 3, 90, '#555'); R(x - 15, y, 30, 4, '#111');
    R(x - 22, y + 45 + pump, 44, 26, '#6b3e1c'); R(x - 22, y + 45 + pump, 44, 4, '#8a5428');
    for (let i = 0; i < 4; i++) R(x - 20, y + 52 + pump + i * 5, 40, 1, '#4a2a10');
    R(x - 30, y + 95, 60, 40, '#6b3e1c'); R(x - 30, y + 95, 60, 5, '#8a5428');
    drawFist(x - 34, y + 70 + pump, 0.75, false);
  }
}

function drawSplats() {
  for (const s of splats) {
    ctx.globalAlpha = Math.min(0.9, s.life);
    ctx.fillStyle = '#7a0000'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill();
    ctx.fillStyle = '#a00000'; ctx.beginPath(); ctx.arc(s.x - s.r * 0.3, s.y - s.r * 0.3, s.r * 0.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#6a0000'; ctx.fillRect(s.x - 1, s.y, 3, s.drip + s.r * 0.6);
  }
  ctx.globalAlpha = 1;
}

function text(t, x, y, size, col, align = 'left') {
  ctx.font = `bold ${size}px monospace`; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#000'; ctx.fillText(t, x + 2, y + 2);
  ctx.fillStyle = col; ctx.fillText(t, x, y);
}
function drawHud() {
  const p = player;
  // crosshair
  if (state === 'play') { R(W / 2 - 1, HOR - 5, 2, 3, '#ff4030'); R(W / 2 - 1, HOR + 2, 2, 3, '#ff4030'); R(W / 2 - 5, HOR - 1, 3, 2, '#ff4030'); R(W / 2 + 2, HOR - 1, 3, 2, '#ff4030'); }
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, H - 24, W, 24);
  text(`${Math.ceil(p.hp)}%`, 8, H - 6, 18, p.hp > 30 ? '#ff3a2a' : (Math.sin(performance.now() / 100) > 0 ? '#ff0000' : '#600'));
  text('HEALTH', 62, H - 8, 9, '#aa8070');
  const w = WEAPONS[p.wpn];
  text(w.name, W / 2, H - 8, 12, '#e0c080', 'center');
  text(w.ammo ? String(p.ammo[w.ammo]) : '∞', W - 52, H - 6, 18, '#ffcc40', 'right');
  text(w.ammo ? w.ammo.toUpperCase() : 'AMMO', W - 8, H - 8, 9, '#aa9060', 'right');
  text(`SCORE ${score}`, 8, 14, 10, '#e0e0e0');
  text(`KILLS ${kills}`, 8, 26, 10, '#e0e0e0');
  text(`WAVE ${wave}  LEFT ${enemies.filter(e => !e.dead).length}`, W - 8, 14, 10, '#e0e0e0', 'right');
  smallMsgs.forEach((m, i) => text(m.text, W - 8, 30 + i * 12, 10, '#ffd040', 'right'));
  if (bigMsg) {
    const s = bigMsg.t > 999 - 1 ? 1 : 1 + Math.max(0, bigMsg.t - 1) * 0.6;
    text(bigMsg.text, W / 2, 70, Math.round(26 * Math.min(1.4, s)), bigMsg.col, 'center');
    if (state === 'dead') text('CLICK OR PRESS R TO RESTART', W / 2, 100, 11, '#ddd', 'center');
  }
  if (state === 'play' && !locked) text(noLock ? 'DRAG TO AIM · ARROW KEYS TURN' : 'CLICK TO GRAB MOUSE', W / 2, H - 34, 9, '#888', 'center');
}
function drawTitle() {
  ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, 0, W, H);
  const t = performance.now() / 1000;
  text(TITLE, W / 2 + rnd(-1, 1), 80, 40, '#c00000', 'center');
  for (let i = 0; i < 8; i++) R(W / 2 - 140 + i * 36, 86, 3, 6 + ((Math.sin(t * 2 + i * 1.7) + 1) * 10) | 0, '#900');
  text('CLICK TO START', W / 2, 135, 14, Math.sin(t * 5) > 0 ? '#fff' : '#aaa', 'center');
  const lines = ['WASD move · MOUSE aim · CLICK attack · SHIFT run',
    '1 fists · 2 chainsaw · 3 pistol · 4 shotgun · wheel to cycle',
    'R restart · M mute · arrows/space also work'];
  lines.forEach((l, i) => text(l, W / 2, 175 + i * 14, 9, '#bbb', 'center'));
}

// ---------- Input ----------
const keys = {};
let mouseDown = false, locked = false;
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (state === 'title' && (e.code === 'Enter' || e.code === 'Space')) { AUDIO.init(); state = 'play'; return; }
  if (e.code.startsWith('Digit')) { const n = +e.code.slice(5) - 1; if (n >= 0 && n < WEAPONS.length && state === 'play') selectWeapon(n); }
  if (e.code === 'KeyR' && state !== 'title') restart();
  if (e.code === 'KeyM') AUDIO.toggleMute();
});
addEventListener('keyup', e => { keys[e.code] = false; });
let noLock = false; // set when the browser/frame refuses pointer lock
function grabMouse() {
  if (noLock || !cv.requestPointerLock) { noLock = true; return; }
  try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => { noLock = true; }); } catch { noLock = true; }
}
document.addEventListener('pointerlockerror', () => { noLock = true; });
cv.addEventListener('mousedown', e => {
  AUDIO.init();
  if (state === 'title') { state = 'play'; grabMouse(); return; }
  if (state === 'dead') { restart(); return; }
  if (!locked && !noLock) { grabMouse(); return; }
  if (e.button === 0) mouseDown = true;
});
addEventListener('mouseup', e => { if (e.button === 0) mouseDown = false; });
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === cv; if (!locked) mouseDown = false; });
addEventListener('mousemove', e => { if (state === 'play' && (locked || (noLock && e.buttons))) player.a += e.movementX * 0.0024; });
addEventListener('wheel', e => { if (state === 'play') selectWeapon((player.wpn + (e.deltaY > 0 ? 1 : WEAPONS.length - 1)) % WEAPONS.length); });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseDown = false; });

// ---------- Loop ----------
loadLevel();
let last = performance.now();
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// debug hook for automated testing
window.__game = { get player() { return player; }, get enemies() { return enemies; }, setState: s => { state = s; }, damageEnemy, update, render };
