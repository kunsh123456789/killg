// KILL THE GANG: 3D arcade gore shooter (Three.js).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V3 = THREE.Vector3;
const CELL = 2, WALL_H = 4, EYE = 1.65, P_RAD = 0.35, E_RAD = 0.35;
const $ = id => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ============================================================ renderer
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0d0f18, 0.028);
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 400);
camera.rotation.order = 'YXZ';
const vmScene = new THREE.Scene();
const vmCam = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.01, 10);
vmScene.add(vmCam);
{ // reflections so metal reads as metal
  const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env; scene.environmentIntensity = 0.12;
  vmScene.environment = env; vmScene.environmentIntensity = 0.7;
}

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const vmPass = new RenderPass(vmScene, vmCam);
vmPass.clear = false; vmPass.clearDepth = true;
composer.addPass(vmPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.55, 0.5, 0.9);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const splatCv = $('splat'), sctx = splatCv.getContext('2d');
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  camera.aspect = vmCam.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix();
  splatCv.width = innerWidth; splatCv.height = innerHeight;
}
addEventListener('resize', resize); resize();

// ============================================================ procedural textures
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; }
function grain(g, w, h, amt) {
  const id = g.getImageData(0, 0, w, h), d = id.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(id, 0, 0);
}
function tex(c, rx = 1, ry = 1, color = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
function surface(size, draw, o = {}) {
  const c = canvas(size); const g = c.getContext('2d'); draw(g, size);
  return new THREE.MeshStandardMaterial({
    map: tex(c, o.rx, o.ry), bumpMap: tex(c, o.rx, o.ry, false), bumpScale: o.bump ?? 1.5,
    roughness: o.rough ?? 0.9, metalness: o.metal ?? 0,
  });
}
function blob(g, x, y, r, col) { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
function drips(g, S, n, col) {
  for (let i = 0; i < n; i++) {
    const x = rnd(0, S), len = rnd(S * 0.1, S * 0.6), w = rnd(2, 6);
    g.fillStyle = col; g.fillRect(x, 0, w, len); blob(g, x + w / 2, len, w * 0.9, col);
  }
}

const MAT = {
  brick: surface(512, (g, S) => {
    g.fillStyle = '#2f2823'; g.fillRect(0, 0, S, S);
    for (let r = 0; r < 16; r++) for (let b = -1; b < 5; b++) {
      const v = rnd(-16, 16), x = b * 128 + (r % 2 ? 64 : 0);
      g.fillStyle = `rgb(${112 + v},${46 + v * 0.5},${34 + v * 0.4})`; g.fillRect(x + 3, r * 32 + 3, 122, 26);
      g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x + 3, r * 32 + 24, 122, 5);
      g.fillStyle = 'rgba(255,220,200,.06)'; g.fillRect(x + 3, r * 32 + 3, 122, 3);
      for (let k = 0; k < 3; k++) blob(g, x + rnd(5, 120), r * 32 + rnd(5, 26), rnd(1, 3), 'rgba(0,0,0,.25)');
    }
    for (let i = 0; i < 12; i++) { g.fillStyle = `rgba(20,15,10,${rnd(0.05, 0.15)})`; g.fillRect(rnd(0, S), 0, rnd(10, 40), S); }
    grain(g, S, S, 22);
  }, { bump: 3 }),
  concrete: surface(512, (g, S) => {
    g.fillStyle = '#67655f'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 60; i++) blob(g, rnd(0, S), rnd(0, S), rnd(6, 40), `rgba(0,0,0,${rnd(0.02, 0.07)})`);
    g.strokeStyle = 'rgba(25,25,25,.55)'; g.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) { g.beginPath(); let x = rnd(0, S), y = rnd(0, S); g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += rnd(-30, 30); y += rnd(-30, 30); g.lineTo(x, y); } g.stroke(); }
    g.fillStyle = '#3d3c38'; g.fillRect(0, S / 2 - 2, S, 4); g.fillRect(0, 0, S, 3);
    for (let i = 0; i < 10; i++) { g.fillStyle = 'rgba(40,30,20,.12)'; g.fillRect(rnd(0, S), S / 2, rnd(4, 12), rnd(30, 200)); }
    grain(g, S, S, 26);
  }, { bump: 2 }),
  metal: surface(256, (g, S) => {
    for (let x = 0; x < S; x++) { const v = 80 + Math.sin(x / S * Math.PI * 16) * 30; g.fillStyle = `rgb(${v * 0.85},${v * 0.92},${v})`; g.fillRect(x, 0, 1, S); }
    for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(120,55,20,${rnd(0.2, 0.5)})`; g.fillRect(rnd(0, S), rnd(0, S * 0.5), rnd(2, 6), rnd(20, 160)); }
    g.fillStyle = '#222'; g.fillRect(0, 0, S, 4); grain(g, S, S, 14);
  }, { rough: 0.55, metal: 0.5, bump: 3 }),
  tile: surface(256, (g, S) => {
    g.fillStyle = '#6d6a62'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = rnd(-10, 10); g.fillStyle = `rgb(${190 + v},${186 + v},${172 + v})`; g.fillRect(x * 32 + 2, y * 32 + 2, 29, 29); }
    for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(${rnd(90, 140) | 0},0,0,${rnd(0.5, 0.9)})`; g.beginPath(); g.ellipse(rnd(0, S), rnd(0, S), rnd(8, 40), rnd(5, 20), rnd(0, 3), 0, 7); g.fill(); }
    drips(g, S, 12, 'rgba(110,0,0,.85)'); grain(g, S, S, 12);
  }, { rough: 0.35 }),
  flesh: surface(256, (g, S) => {
    g.fillStyle = '#4a120f'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${rnd(130, 210) | 0},${rnd(30, 70) | 0},${rnd(30, 60) | 0},.55)`; g.beginPath(); g.ellipse(rnd(0, S), rnd(0, S), rnd(4, 20), rnd(3, 10), rnd(0, 3), 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(230,200,170,.45)'; g.lineWidth = 2;
    for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(rnd(0, S), 0); g.bezierCurveTo(rnd(0, S), S * 0.3, rnd(0, S), S * 0.6, rnd(0, S), S); g.stroke(); }
    drips(g, S, 8, 'rgba(50,0,0,.8)'); grain(g, S, S, 16);
  }, { rough: 0.3, bump: 4 }),
  crate: surface(256, (g, S) => {
    g.fillStyle = '#7a5a32'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 32) { g.fillStyle = `rgb(${120 + rnd(-15, 15)},${88 + rnd(-10, 10)},${50})`; g.fillRect(0, y + 1, S, 30); g.fillStyle = '#3a2a16'; g.fillRect(0, y, S, 2); }
    for (let i = 0; i < 80; i++) { g.fillStyle = 'rgba(60,40,20,.25)'; g.fillRect(rnd(0, S), rnd(0, S), rnd(10, 60), 1); }
    g.strokeStyle = '#4a3418'; g.lineWidth = 26; g.strokeRect(13, 13, S - 26, S - 26);
    g.beginPath(); g.moveTo(20, 20); g.lineTo(S - 20, S - 20); g.stroke();
    g.fillStyle = '#222'; for (const [x, y] of [[14, 14], [S - 14, 14], [14, S - 14], [S - 14, S - 14]]) blob(g, x, y, 4, '#222');
    grain(g, S, S, 18);
  }, { bump: 2.5 }),
};
const WALL_MATS = [null, MAT.brick, MAT.concrete, MAT.metal, MAT.tile, MAT.flesh];

function splatTexture(seed) {
  const S = 256, c = canvas(S), g = c.getContext('2d');
  const main = seed % 2 ? '#5a0000' : '#6e0303';
  blob(g, S / 2, S / 2, rnd(40, 60), main);
  for (let i = 0; i < 14; i++) { const a = rnd(0, 7), d = rnd(30, 70); blob(g, S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, rnd(10, 26), main); }
  for (let i = 0; i < 40; i++) { const a = rnd(0, 7), d = rnd(60, 120); blob(g, S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, rnd(1.5, 6), main); }
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 10; i++) blob(g, rnd(60, 196), rnd(60, 196), rnd(8, 30), 'rgba(140,10,10,.35)');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function holeTexture() {
  const c = canvas(64), g = c.getContext('2d');
  blob(g, 32, 32, 14, 'rgba(0,0,0,.45)'); blob(g, 32, 32, 7, '#0a0a0a'); blob(g, 30, 30, 3, '#333');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const SPLAT_MATS = [0, 1, 2, 3].map(i => new THREE.MeshStandardMaterial({
  map: splatTexture(i), transparent: true, depthWrite: false, roughness: 0.15, metalness: 0.1,
  polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
}));
const HOLE_MAT = new THREE.MeshStandardMaterial({ map: holeTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
const BLOOD_MAT = new THREE.MeshStandardMaterial({ color: 0x5c0000, roughness: 0.2, metalness: 0.1, emissive: 0x1a0000 });
const GORE_MATS = [0x7a0a0a, 0xa02626, 0xc46a6a, 0x4a0000].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, emissive: 0x150000 }));
const BONE_MAT = new THREE.MeshStandardMaterial({ color: 0xe8e0cc, roughness: 0.5 });

// ============================================================ world
const rows = LEVEL.map(r => r.padEnd(32, '#').slice(0, 32));
const MH = rows.length, MW = 32;
const grid = [];             // 0 open, 1-5 wall types, 9 crate
const WALL_CH = { '#': 1, '%': 2, '=': 3, '&': 4, F: 5 };
const spawn = { player: null, enemies: [], pickups: [], lamps: [], reds: [] };
const openCells = [];
for (let y = 0; y < MH; y++) {
  grid.push([]);
  for (let x = 0; x < MW; x++) {
    const ch = rows[y][x];
    let w = WALL_CH[ch] || (ch === 'C' ? 9 : 0);
    if (!w && (x === 0 || y === 0 || x === MW - 1 || y === MH - 1)) w = 1;
    grid[y].push(w);
    if (w) continue;
    const wx = x * CELL + CELL / 2, wz = y * CELL + CELL / 2;
    openCells.push([wx, wz]);
    if (ch === 'P') spawn.player = [wx, wz];
    if (ch === 'T') spawn.enemies.push(['thug', wx, wz]);
    if (ch === 'G') spawn.enemies.push(['gunner', wx, wz]);
    if (ch === 'h') spawn.pickups.push(['health', wx, wz]);
    if (ch === 's') spawn.pickups.push(['shells', wx, wz]);
    if (ch === 'b') spawn.pickups.push(['bullets', wx, wz]);
    if (ch === 'L') spawn.lamps.push([wx, wz]);
    if (ch === 'R') spawn.reds.push([wx, wz]);
  }
}
const poles = []; // circular obstacles [x, z, r]
function blocked(x, z) {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  if (cx < 0 || cz < 0 || cx >= MW || cz >= MH) return true;
  return grid[cz][cx] > 0;
}
function free(x, z, r) {
  if (blocked(x - r, z - r) || blocked(x + r, z - r) || blocked(x - r, z + r) || blocked(x + r, z + r)) return false;
  for (const p of poles) if ((x - p[0]) ** 2 + (z - p[1]) ** 2 < (r + p[2]) ** 2) return false;
  return true;
}
function move(o, dx, dz, r) {
  let hit = false;
  if (free(o.x + dx, o.z, r)) o.x += dx; else hit = true;
  if (free(o.x, o.z + dz, r)) o.z += dz; else hit = true;
  return hit;
}
function los(ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, n = Math.ceil(Math.hypot(dx, dz) / 0.3);
  for (let i = 1; i < n; i++) if (blocked(ax + dx * i / n, az + dz * i / n)) return false;
  return true;
}

const staticTargets = [];
{ // sky
  const c = canvas(512, 256), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#020308'); gr.addColorStop(0.45, '#0a0c1a'); gr.addColorStop(0.5, '#2a1418'); gr.addColorStop(1, '#0a0606');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
  blob(g, 380, 40, 6, '#e8e4d0'); blob(g, 380, 40, 12, 'rgba(232,228,208,.12)');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false }));
  sky.position.set(MW, 0, MH); scene.add(sky);
  const sp = [];
  for (let i = 0; i < 900; i++) { const a = rnd(0, Math.PI * 2), el = Math.asin(rnd(0.08, 1)); sp.push(Math.cos(a) * Math.cos(el) * 280 + MW, Math.sin(el) * 280, Math.sin(a) * Math.cos(el) * 280 + MH); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 })));
}
{ // ground
  const m = MAT.concrete.clone();
  for (const k of ['map', 'bumpMap']) { m[k] = m[k].clone(); m[k].repeat.set(MW * CELL / 4, MH * CELL / 4); m[k].needsUpdate = true; }
  m.roughness = 0.8;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(MW * CELL, MH * CELL), m);
  ground.rotation.x = -Math.PI / 2; ground.position.set(MW * CELL / 2, 0, MH * CELL / 2);
  ground.receiveShadow = true; ground.userData.ground = true;
  scene.add(ground); staticTargets.push(ground);
}
{ // walls (instanced per material)
  const geo = new THREE.BoxGeometry(CELL, WALL_H, CELL);
  const uv = geo.attributes.uv;
  for (let f = 0; f < 6; f++) { if (f === 2 || f === 3) continue; for (let i = 0; i < 4; i++) uv.setY(f * 4 + i, uv.getY(f * 4 + i) * (WALL_H / CELL)); }
  const m4 = new THREE.Matrix4();
  for (let t = 1; t <= 5; t++) {
    const cells = [];
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (grid[y][x] === t) cells.push([x, y]);
    if (!cells.length) continue;
    const im = new THREE.InstancedMesh(geo, WALL_MATS[t], cells.length);
    cells.forEach(([x, y], i) => im.setMatrixAt(i, m4.makeTranslation(x * CELL + CELL / 2, WALL_H / 2, y * CELL + CELL / 2)));
    im.castShadow = im.receiveShadow = true; im.userData.wall = true;
    scene.add(im); staticTargets.push(im);
  }
}
{ // crates
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    if (grid[y][x] !== 9) continue;
    const s1 = 1.8, c1 = new THREE.Mesh(new THREE.BoxGeometry(s1, s1, s1), MAT.crate);
    c1.position.set(x * CELL + 1, s1 / 2, y * CELL + 1); c1.rotation.y = rnd(-0.15, 0.15);
    c1.castShadow = c1.receiveShadow = true; scene.add(c1); staticTargets.push(c1);
    if (Math.random() < 0.6) {
      const s2 = 1.2, c2 = new THREE.Mesh(new THREE.BoxGeometry(s2, s2, s2), MAT.crate);
      c2.position.set(x * CELL + 1 + rnd(-0.2, 0.2), s1 + s2 / 2, y * CELL + 1 + rnd(-0.2, 0.2)); c2.rotation.y = rnd(0, 1.5);
      c2.castShadow = c2.receiveShadow = true; scene.add(c2); staticTargets.push(c2);
    }
  }
}
// lights
scene.add(new THREE.HemisphereLight(0x5a6a90, 0x2a1a12, 1.0));
const playerLight = new THREE.PointLight(0xffe2c0, 6, 14, 1.4); scene.add(playerLight);
const moon = new THREE.DirectionalLight(0x9aaedc, 0.9);
moon.position.set(MW * CELL / 2 + 25, 45, MH * CELL / 2 - 30);
moon.target.position.set(MW * CELL / 2, 0, MH * CELL / 2);
moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048);
Object.assign(moon.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 140 });
moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.03;
scene.add(moon, moon.target);
{
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.5, metalness: 0.7 });
  const bulbW = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb060, emissiveIntensity: 4 });
  const bulbR = new THREE.MeshStandardMaterial({ color: 0xff3020, emissive: 0xff1000, emissiveIntensity: 5 });
  const mk = (x, z, h, bulb, color, intensity, dist) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, h, 10), poleMat);
    pole.position.set(x, h / 2, z); pole.castShadow = true; scene.add(pole); staticTargets.push(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.2), poleMat); arm.position.set(x + 0.2, h, z); scene.add(arm);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 10), bulb); b.position.set(x + 0.35, h - 0.1, z); scene.add(b);
    const l = new THREE.PointLight(color, intensity, dist, 1.6); l.position.set(x + 0.35, h - 0.3, z); scene.add(l);
    poles.push([x, z, 0.12]);
  };
  for (const [x, z] of spawn.lamps) mk(x, z, 3.6, bulbW, 0xffb070, 30, 16);
  for (const [x, z] of spawn.reds) mk(x, z, 2.4, bulbR, 0xff2010, 18, 10);
}
const flashLight = new THREE.PointLight(0xffb050, 0, 14, 1.5); scene.add(flashLight);

const dyn = new THREE.Group(); scene.add(dyn); // everything that resets on restart

// ============================================================ decals & particles
const decals = [];
function addDecal(mat, pos, normal, size) {
  let d;
  if (decals.length < 450) { d = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); scene.add(d); decals.push(d); }
  else { d = decals.shift(); d.material = mat; decals.push(d); }
  d.visible = true; d.scale.set(size, size, 1);
  d.position.copy(pos).addScaledVector(normal, 0.012 + Math.random() * 0.004);
  d.lookAt(pos.clone().add(normal)); d.rotateZ(rnd(0, 7));
  return d;
}
const UP = new V3(0, 1, 0);
function floorSplat(x, z, size) { return addDecal(pick(SPLAT_MATS), new V3(x, 0, z), UP, size); }
const pools = [];
function growPool(x, z, max) { const d = floorSplat(x, z, 0.2); pools.push({ d, max, s: 0.2 }); }

const PMAX = 5000;
const pGeo = new THREE.IcosahedronGeometry(1, 1);
const pMat = new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.1 });
const pMesh = new THREE.InstancedMesh(pGeo, pMat, PMAX);
pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); pMesh.frustumCulled = false;
pMesh.setColorAt(0, new THREE.Color()); scene.add(pMesh);
const P = { x: new Float32Array(PMAX), y: new Float32Array(PMAX), z: new Float32Array(PMAX), vx: new Float32Array(PMAX), vy: new Float32Array(PMAX),
  vz: new Float32Array(PMAX), life: new Float32Array(PMAX), s: new Float32Array(PMAX), k: new Uint8Array(PMAX) };
let pNext = 0;
const tmpC = new THREE.Color();
const BLOOD_COLS = [0x5a0000, 0x7a0000, 0x940606, 0x6a0202, 0xa01010].map(c => new THREE.Color(c));
function particle(x, y, z, vx, vy, vz, s, life, kind, col) {
  const i = pNext; pNext = (pNext + 1) % PMAX;
  P.x[i] = x; P.y[i] = y; P.z[i] = z; P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz; P.s[i] = s; P.life[i] = life; P.k[i] = kind;
  pMesh.setColorAt(i, col);
}
function blood(pos, dir, n, speed, spread = 0.6) {
  for (let i = 0; i < n; i++) {
    const sp = speed * rnd(0.3, 1);
    particle(pos.x, pos.y, pos.z,
      (dir.x + rnd(-spread, spread)) * sp, (dir.y + rnd(-spread, spread) + 0.3) * sp, (dir.z + rnd(-spread, spread)) * sp,
      rnd(0.008, 0.022), 2.5, 0, pick(BLOOD_COLS));
  }
}
function dust(pos, normal, n) {
  for (let i = 0; i < n; i++) particle(pos.x, pos.y, pos.z, normal.x * rnd(0.5, 2) + rnd(-1, 1), normal.y * rnd(0.5, 2) + rnd(0, 1.5), normal.z * rnd(0.5, 2) + rnd(-1, 1),
    rnd(0.01, 0.025), rnd(0.3, 0.7), 1, tmpC.setHSL(0.08, 0.1, rnd(0.3, 0.55)));
  for (let i = 0; i < 3; i++) particle(pos.x, pos.y, pos.z, normal.x * 4 + rnd(-2, 2), rnd(0, 3), normal.z * 4 + rnd(-2, 2), 0.008, 0.2, 1, tmpC.setRGB(4, 3, 1));
}
const pm = pMesh.instanceMatrix.array;
let splatBudget = 0;
function updateParticles(dt) {
  splatBudget = 12;
  for (let i = 0; i < PMAX; i++) {
    const o = i * 16;
    if (P.life[i] <= 0) { if (pm[o] !== 0) { pm[o] = pm[o + 5] = pm[o + 10] = 0; } continue; }
    P.life[i] -= dt;
    P.vy[i] -= (P.k[i] === 0 ? 14 : 6) * dt;
    let nx = P.x[i] + P.vx[i] * dt, nz = P.z[i] + P.vz[i] * dt, ny = P.y[i] + P.vy[i] * dt;
    if (ny < WALL_H && blocked(nx, nz)) {
      if (P.k[i] === 0 && splatBudget > 0 && Math.random() < 0.35) {
        splatBudget--;
        const pos = new V3(P.x[i], Math.max(0.05, ny), P.z[i]), n = new V3();
        if (blocked(nx, P.z[i])) { const c = Math.floor(nx / CELL); pos.x = P.vx[i] > 0 ? c * CELL : (c + 1) * CELL; n.set(-Math.sign(P.vx[i]), 0, 0); }
        else { const c = Math.floor(nz / CELL); pos.z = P.vz[i] > 0 ? c * CELL : (c + 1) * CELL; n.set(0, 0, -Math.sign(P.vz[i])); }
        if (grid[Math.floor(nz / CELL)]?.[Math.floor(nx / CELL)] !== 9) addDecal(pick(SPLAT_MATS), pos, n, rnd(0.15, 0.45));
      }
      P.life[i] = 0; continue;
    }
    if (ny <= 0) {
      if (P.k[i] === 0 && splatBudget > 0 && Math.random() < 0.25) { splatBudget--; floorSplat(nx, nz, rnd(0.1, 0.4)); }
      P.life[i] = 0; continue;
    }
    P.x[i] = nx; P.y[i] = ny; P.z[i] = nz;
    const s = P.s[i];
    pm[o] = s; pm[o + 5] = s; pm[o + 10] = s; pm[o + 12] = nx; pm[o + 13] = ny; pm[o + 14] = nz; pm[o + 15] = 1;
  }
  pMesh.instanceMatrix.needsUpdate = true;
  if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
}

// flying body parts & gore chunks
const pieces = [];
const chunkGeo = new THREE.DodecahedronGeometry(0.07, 0);
function launch(obj, v) {
  obj.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new V3()), size = box.getSize(new V3());
  const holder = new THREE.Group(); holder.position.copy(c); dyn.add(holder); holder.updateMatrixWorld(); holder.attach(obj);
  pieces.push({ o: holder, v, av: new V3(rnd(-12, 12), rnd(-12, 12), rnd(-12, 12)), r: clamp(Math.min(size.x, size.y, size.z) / 2, 0.04, 0.25), rest: false, bleed: 1 });
  if (pieces.length > 160) { const old = pieces.shift(); dyn.remove(old.o); }
}
function chunk(pos, dir, n, force) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(chunkGeo, Math.random() < 0.15 ? BONE_MAT : pick(GORE_MATS));
    m.scale.set(rnd(0.6, 1.8), rnd(0.5, 1.2), rnd(0.6, 1.6)); m.castShadow = true;
    m.position.copy(pos).add(new V3(rnd(-0.2, 0.2), rnd(-0.2, 0.2), rnd(-0.2, 0.2)));
    dyn.add(m);
    pieces.push({ o: m, v: new V3(dir.x * force * rnd(0.3, 1) + rnd(-2, 2), rnd(2, 6), dir.z * force * rnd(0.3, 1) + rnd(-2, 2)), av: new V3(rnd(-15, 15), rnd(-15, 15), rnd(-15, 15)), r: 0.06, rest: false, bleed: 0.6 });
    if (pieces.length > 160) { const old = pieces.shift(); dyn.remove(old.o); }
  }
}
let thudT = 0;
function updatePieces(dt) {
  thudT -= dt;
  for (const p of pieces) {
    if (p.rest) continue;
    const o = p.o;
    p.v.y -= 16 * dt;
    const nx = o.position.x + p.v.x * dt, nz = o.position.z + p.v.z * dt;
    if (blocked(nx, o.position.z)) p.v.x *= -0.4; else o.position.x = nx;
    if (blocked(o.position.x, nz)) p.v.z *= -0.4; else o.position.z = nz;
    o.position.y += p.v.y * dt;
    o.rotation.x += p.av.x * dt; o.rotation.y += p.av.y * dt; o.rotation.z += p.av.z * dt;
    if (p.bleed > 0) { p.bleed -= dt; if (Math.random() < 0.6) blood(o.position, new V3(0, 0, 0), 1, 0.5); }
    if (o.position.y < p.r) {
      o.position.y = p.r;
      if (p.v.y < -2.5) {
        p.v.y *= -0.3; p.v.x *= 0.55; p.v.z *= 0.55; p.av.multiplyScalar(0.5);
        floorSplat(o.position.x, o.position.z, rnd(0.25, 0.5));
        if (thudT <= 0) { AUDIO.splat(); thudT = 0.08; }
      } else { p.rest = true; floorSplat(o.position.x, o.position.z, rnd(0.3, 0.6)); }
    }
  }
}
const bleeders = [];
function updateBleeders(dt) {
  const wp = new V3(), wq = new THREE.Quaternion();
  for (let i = bleeders.length - 1; i >= 0; i--) {
    const b = bleeders[i]; b.t -= dt;
    if (b.t <= 0 || !b.obj.parent) { bleeders.splice(i, 1); continue; }
    b.obj.getWorldPosition(wp); b.obj.getWorldQuaternion(wq);
    const dir = b.dir.clone().applyQuaternion(wq);
    const n = Math.ceil(b.rate * dt * Math.min(1, b.t));
    blood(wp, dir, n, b.force, 0.25);
  }
}

// screen blood
const splats = [];
function screenSplat(n) {
  for (let i = 0; i < n; i++) {
    const r = rnd(15, 70) * innerHeight / 900;
    const pts = []; for (let k = 0; k < 8; k++) pts.push([rnd(-r, r) * 1.2, rnd(-r, r) * 1.2, rnd(r * 0.15, r * 0.5)]);
    splats.push({ x: rnd(0.05, 0.95) * innerWidth, y: rnd(0.05, 0.75) * innerHeight, r, life: rnd(2, 4), drip: 0, pts });
  }
}
function drawSplats(dt) {
  sctx.clearRect(0, 0, splatCv.width, splatCv.height);
  for (let i = splats.length - 1; i >= 0; i--) {
    const s = splats[i]; s.life -= dt; s.drip += dt * 30;
    if (s.life <= 0) { splats.splice(i, 1); continue; }
    sctx.globalAlpha = Math.min(0.85, s.life * 0.5);
    sctx.fillStyle = '#5a0000';
    sctx.beginPath(); sctx.arc(s.x, s.y, s.r, 0, 7); sctx.fill();
    for (const [dx, dy, r] of s.pts) { sctx.beginPath(); sctx.arc(s.x + dx, s.y + dy, r, 0, 7); sctx.fill(); }
    sctx.fillRect(s.x - s.r * 0.12, s.y, s.r * 0.24, s.drip + s.r * 0.5);
    sctx.fillStyle = 'rgba(150,20,20,.6)'; sctx.beginPath(); sctx.arc(s.x - s.r * 0.3, s.y - s.r * 0.3, s.r * 0.35, 0, 7); sctx.fill();
  }
  sctx.globalAlpha = 1;
}

// ============================================================ humans
const HG = {
  head: new THREE.SphereGeometry(0.125, 24, 18),
  hair: new THREE.SphereGeometry(0.132, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
  eye: new THREE.SphereGeometry(0.018, 8, 6),
  nose: new THREE.ConeGeometry(0.022, 0.05, 6),
  shades: new THREE.BoxGeometry(0.2, 0.04, 0.03),
  neck: new THREE.CylinderGeometry(0.05, 0.06, 0.1, 10),
  torso: new THREE.CapsuleGeometry(0.17, 0.3, 8, 16),
  pelvis: new THREE.CapsuleGeometry(0.14, 0.08, 6, 12),
  upperArm: new THREE.CapsuleGeometry(0.058, 0.22, 6, 10),
  foreArm: new THREE.CapsuleGeometry(0.048, 0.2, 6, 10),
  hand: new THREE.SphereGeometry(0.052, 10, 8),
  thigh: new THREE.CapsuleGeometry(0.082, 0.3, 6, 10),
  shin: new THREE.CapsuleGeometry(0.066, 0.3, 6, 10),
  shoe: new THREE.BoxGeometry(0.12, 0.08, 0.27),
  stump: new THREE.SphereGeometry(0.06, 10, 8),
  bat: new THREE.CylinderGeometry(0.035, 0.02, 0.8, 10),
  gunBody: new THREE.BoxGeometry(0.04, 0.06, 0.2),
  gunGrip: new THREE.BoxGeometry(0.035, 0.1, 0.05),
};
const SKINS = [0xe0ac85, 0xc68642, 0x8d5524, 0xf1c27d, 0xa86b45, 0xd9a06a];
const HAIRS = [0x1a1008, 0x3a2010, 0x111111, 0x5a3a1a, 0x777066];
const SHIRTS = { thug: [0x7a1e1e, 0x2e2e2e, 0x4a5a2a, 0x5a2a5a, 0xb0b0a8], gunner: [0x22325e, 0x5a4a2a, 0x1e1e1e, 0x245a5a] };
const EYE_MAT = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.2 });
const SHOE_MAT = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.6 });
const BAT_MAT = new THREE.MeshStandardMaterial({ color: 0x7a5030, roughness: 0.6 });
const GUN_MAT = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.35, metalness: 0.8 });
const FLASH_TEX = (() => {
  const c = canvas(128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(0.25, 'rgba(255,200,80,.9)'); gr.addColorStop(1, 'rgba(255,80,0,0)');
  g.fillStyle = gr; g.translate(64, 64);
  for (let i = 0; i < 7; i++) { g.rotate(Math.PI * 2 / 7); g.beginPath(); g.moveTo(-10, 0); g.lineTo(0, -64); g.lineTo(10, 0); g.fill(); }
  g.beginPath(); g.arc(0, 0, 40, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const flashMat = () => new THREE.SpriteMaterial({ map: FLASH_TEX, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffffff });

function mesh(geo, mat, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
}
function group(parent, x = 0, y = 0, z = 0, part) {
  const g = new THREE.Group(); g.position.set(x, y, z); if (part) g.userData.part = part; parent.add(g); return g;
}

function buildHuman(e) {
  const type = e.type;
  const skin = new THREE.MeshStandardMaterial({ color: pick(SKINS), roughness: 0.65 });
  const shirt = new THREE.MeshStandardMaterial({ color: pick(SHIRTS[type]), roughness: 0.85 });
  const pants = new THREE.MeshStandardMaterial({ color: type === 'thug' ? 0x23253a : 0x3a3222, roughness: 0.9 });
  const hair = new THREE.MeshStandardMaterial({ color: pick(HAIRS), roughness: 0.9 });
  e.mats = [skin, shirt, pants];
  e.shirtBase = shirt.color.clone();
  const root = new THREE.Group(); root.rotation.order = 'YXZ';
  const hips = group(root, 0, 0.95, 0, 'torso');
  mesh(HG.pelvis, pants, hips).scale.set(1.15, 1, 0.8);
  const torso = group(hips, 0, 0, 0, 'torso');
  mesh(HG.torso, shirt, torso, 0, 0.3, 0).scale.set(1.2, 1, 0.72);
  const neck = group(torso, 0, 0.6, 0, 'head');
  mesh(HG.neck, skin, neck, 0, 0.02, 0);
  const head = mesh(HG.head, skin, neck, 0, 0.14, 0.01); head.scale.set(0.95, 1.08, 1);
  mesh(HG.hair, hair, neck, 0, 0.165, -0.005).scale.set(0.97, type === 'thug' ? 0.55 : 0.8, 1.02);
  mesh(HG.nose, skin, neck, 0, 0.13, 0.135).rotation.x = Math.PI / 2;
  if (type === 'thug') mesh(HG.shades, EYE_MAT, neck, 0, 0.165, 0.112);
  else { mesh(HG.eye, EYE_MAT, neck, -0.045, 0.165, 0.112); mesh(HG.eye, EYE_MAT, neck, 0.045, 0.165, 0.112); }
  const arm = (side) => {
    const sh = group(torso, side * 0.25, 0.5, 0, side < 0 ? 'armL' : 'armR');
    mesh(HG.upperArm, type === 'thug' ? skin : shirt, sh, 0, -0.16, 0);
    if (type === 'thug') mesh(HG.upperArm, shirt, sh, 0, -0.06, 0).scale.set(1.15, 0.45, 1.15);
    const el = group(sh, 0, -0.32, 0);
    mesh(HG.foreArm, type === 'thug' ? skin : shirt, el, 0, -0.14, 0);
    const hand = mesh(HG.hand, skin, el, 0, -0.3, 0);
    return { sh, el, hand };
  };
  const L = arm(-1), R = arm(1);
  const leg = (side) => {
    const hp = group(hips, side * 0.1, -0.02, 0, side < 0 ? 'legL' : 'legR');
    mesh(HG.thigh, pants, hp, 0, -0.22, 0);
    const kn = group(hp, 0, -0.45, 0);
    mesh(HG.shin, pants, kn, 0, -0.22, 0);
    mesh(HG.shoe, SHOE_MAT, kn, 0, -0.44, 0.05);
    return { hp, kn };
  };
  const LL = leg(-1), LR = leg(1);
  // weapon in right hand
  const wpn = group(R.el, 0, -0.3, 0);
  if (type === 'thug') { const b = mesh(HG.bat, BAT_MAT, wpn, 0, 0, 0.3); b.rotation.x = Math.PI / 2; }
  else {
    mesh(HG.gunBody, GUN_MAT, wpn, 0, 0.0, 0.08); mesh(HG.gunGrip, GUN_MAT, wpn, 0, -0.04, 0.0);
    const fl = new THREE.Sprite(flashMat()); fl.scale.set(0.5, 0.5, 0.5); fl.position.set(0, 0.01, 0.25); fl.visible = false; wpn.add(fl); e.flashSprite = fl;
    wpn.rotation.x = -Math.PI / 2;
  }
  Object.assign(e, { root, hips, torso, neck, armL: L, armR: R, legL: LL, legR: LR, wpnGroup: wpn });
  // tag meshes for hit detection
  root.traverse(o => {
    if (!o.isMesh && !o.isSprite) return;
    let p = o; while (p && !p.userData.part) p = p.parent;
    o.userData.enemy = e; o.userData.part = p ? p.userData.part : 'torso';
  });
  return root;
}

// ============================================================ game state
let player, enemies = [], pickups = [];
let state = 'title', wave = 1, kills = 0, score = 0, combo = 0, comboT = 0, waveTimer = 0;
let shake = 0, hurt = 0, kick = 0;
const WEAPONS = [
  { name: 'Fists', key: 'fists' },
  { name: 'Chainsaw', key: 'saw' },
  { name: 'Pistol', key: 'pistol', ammo: 'bullets' },
  { name: 'Shotgun', key: 'shotgun', ammo: 'shells' },
];

function spawnEnemy(type, x, z, chase) {
  const e = { type, x, z, hp: type === 'thug' ? 60 : 45, limb: { armL: 35, armR: 35, legL: 45, legR: 45 }, lost: {},
    state: chase ? 'chase' : 'idle', cd: rnd(0.5, 1.5), pain: 0, atkT: 0, flashT: 0, hitFlash: 0,
    walk: Math.random() * 6, yaw: rnd(0, 7), dead: false, deathT: 0, fallDir: -1, sdir: Math.random() < 0.5 ? 1 : -1, sT: rnd(1, 3),
    speed: type === 'thug' ? rnd(3.8, 4.6) : rnd(2.6, 3.1) };
  buildHuman(e);
  e.root.position.set(x, 0, z);
  dyn.add(e.root); enemies.push(e);
  return e;
}
function makePickup(kind, x, z) {
  const g = new THREE.Group();
  if (kind === 'health') {
    mesh(new THREE.BoxGeometry(0.5, 0.3, 0.36), new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.4 }), g, 0, 0, 0);
    const red = new THREE.MeshStandardMaterial({ color: 0xff1010, emissive: 0xaa0000, emissiveIntensity: 1.5 });
    mesh(new THREE.BoxGeometry(0.08, 0.31, 0.26), red, g); mesh(new THREE.BoxGeometry(0.26, 0.31, 0.08), red, g);
  } else if (kind === 'shells') {
    const red = new THREE.MeshStandardMaterial({ color: 0xc02020, roughness: 0.4 }), brass = new THREE.MeshStandardMaterial({ color: 0xd0a030, metalness: 0.9, roughness: 0.3, emissive: 0x403000 });
    for (let i = 0; i < 6; i++) { const s = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 10), red, g, -0.15 + i * 0.06, 0, 0); mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.04, 10), brass, s, 0, -0.1, 0); }
  } else {
    mesh(new THREE.BoxGeometry(0.34, 0.22, 0.2), new THREE.MeshStandardMaterial({ color: 0x3e4a2a, roughness: 0.6 }), g);
    mesh(new THREE.BoxGeometry(0.2, 0.05, 0.12), new THREE.MeshStandardMaterial({ color: 0xd0a030, metalness: 0.9, roughness: 0.3, emissive: 0x403000 }), g, 0, 0.13, 0);
  }
  g.position.set(x, 0.45, z); dyn.add(g);
  pickups.push({ kind, x, z, g, t: Math.random() * 6 });
}

function reset() {
  for (let i = dyn.children.length - 1; i >= 0; i--) dyn.remove(dyn.children[i]);
  enemies = []; pickups = []; pieces.length = 0; bleeders.length = 0; pools.length = 0; splats.length = 0;
  for (const d of decals) d.visible = false;
  P.life.fill(0);
  const [px, pz] = spawn.player;
  player = { x: px, z: pz, yaw: -Math.PI / 2, pitch: 0, hp: 100, bobT: 0, moving: 0, wpn: 0, cd: 0, animT: 9, ammo: { bullets: 80, shells: 24 },
    sawing: false, sawTick: 0, sawHit: 0, punchSide: 0, switchT: 0, blood: 0, dead: false, swayX: 0, swayY: 0 };
  for (const [t, x, z] of spawn.enemies) spawnEnemy(t, x, z, false);
  for (const [k, x, z] of spawn.pickups) makePickup(k, x, z);
  wave = 1; kills = 0; score = 0; combo = 0; waveTimer = 0; hurt = 0; shake = 0;
  showWeapon(0);
}

function startWave() {
  wave++; waveTimer = 0;
  const far = openCells.filter(([x, z]) => Math.hypot(x - player.x, z - player.z) > 16);
  const n = 6 + wave * 2;
  for (let i = 0; i < n && far.length; i++) {
    const [x, z] = far.splice((Math.random() * far.length) | 0, 1)[0];
    spawnEnemy(Math.random() < 0.55 ? 'thug' : 'gunner', x, z, true);
  }
  // remove old corpses beyond a cap
  const corpses = enemies.filter(e => e.dead);
  for (const c of corpses.slice(0, Math.max(0, corpses.length - 30))) { dyn.remove(c.root); enemies.splice(enemies.indexOf(c), 1); }
  for (const [k, x, z] of spawn.pickups) if (!pickups.some(p => p.x === x && p.z === z)) makePickup(k, x, z);
  killMsg(`Wave ${wave}`); AUDIO.wave();
}

// ============================================================ combat
const ray = new THREE.Raycaster();
function aliveRoots() { return enemies.filter(e => !e.dead).map(e => e.root); }
function camDir(sx = 0, sy = 0) { return new V3(sx, sy, -1).normalize().applyQuaternion(camera.quaternion); }
function shoot(dir, far) {
  ray.set(camera.position, dir); ray.far = far; ray.camera = camera;
  const hits = ray.intersectObjects([...staticTargets, ...aliveRoots()], true);
  for (const h of hits) { if (h.object.isSprite) continue; return h; }
  return null;
}
function impact(h, dir) {
  const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : dir.clone().negate();
  if (h.object.userData.ground) n.set(0, 1, 0);
  addDecal(HOLE_MAT, h.point, n, rnd(0.07, 0.11));
  dust(h.point, n, 6);
}

function flashEnemy(e) { e.hitFlash = 0.08; for (const m of e.mats) m.emissive.setRGB(0.5, 0, 0); }
function bloodyClothes(e, amt) {
  const shirt = e.mats[1]; shirt.color.lerp(new THREE.Color(0x4a0000), amt);
}

// hits: [{part, dmg, point}]
function damageEnemy(e, hits, weapon, dir, dist) {
  if (e.dead) return;
  if (e.state === 'idle') e.state = 'chase';
  let total = 0;
  const partCount = {};
  for (const h of hits) {
    const mult = h.part === 'head' ? 2.6 : h.part.startsWith('arm') ? 0.6 : h.part.startsWith('leg') ? 0.75 : 1;
    total += h.dmg * mult;
    if (e.limb[h.part] !== undefined) e.limb[h.part] -= h.dmg;
    partCount[h.part] = (partCount[h.part] || 0) + 1;
    blood(h.point, dir, weapon === 'saw' ? 10 : 8, rnd(2, 5));
    blood(h.point, dir.clone().negate(), 3, 2);
  }
  e.hp -= total;
  flashEnemy(e); bloodyClothes(e, Math.min(0.25, total / 200));
  const mainPart = Object.entries(partCount).sort((a, b) => b[1] - a[1])[0][0];
  if (e.hp <= 0) return killEnemy(e, weapon, mainPart, dir, dist, total);
  // dismember limbs that are shot to pieces
  for (const part of ['armL', 'armR', 'legL', 'legR']) {
    if (e.limb[part] <= 0 && !e.lost[part] && weapon !== 'fists') {
      dismember(e, part, dir, 4);
      if (part.startsWith('leg')) return killEnemy(e, weapon, part, dir, dist, total, true);
      killMsg(pick(['Disarmed!', 'Limb gone!', 'Armless!']));
    }
  }
  if (weapon === 'saw') { e.pain = 0.12; e.atkT = 0; }
  else if (Math.random() < 0.7) { e.pain = 0.3; e.atkT = 0; if (Math.random() < 0.35) AUDIO.scream(); }
  move(e, dir.x * total * 0.006, dir.z * total * 0.006, E_RAD);
}

function pivotOf(e, part) {
  return { head: e.neck, armL: e.armL.sh, armR: e.armR.sh, legL: e.legL.hp, legR: e.legR.hp, torso: e.torso }[part];
}
function dismember(e, part, dir, force) {
  const obj = pivotOf(e, part);
  if (!obj || e.lost[part] || !obj.parent) return;
  e.lost[part] = true;
  if (part === 'torso') { e.lost.head = e.lost.armL = e.lost.armR = true; }
  const stump = new THREE.Mesh(HG.stump, BLOOD_MAT); stump.position.copy(obj.position); obj.parent.add(stump);
  const outDir = part === 'head' || part === 'torso' ? new V3(0, 1, 0) : part.startsWith('arm') ? new V3(Math.sign(obj.position.x), 0, 0) : new V3(0, -1, 0);
  bleeders.push({ obj: stump, dir: outDir, t: part === 'head' || part === 'torso' ? 3.5 : 2.5, rate: 70, force: part === 'head' ? 4.5 : 3 });
  const s2 = new THREE.Mesh(HG.stump, BLOOD_MAT); obj.add(s2);
  bleeders.push({ obj: s2, dir: new V3(0, 1, 0), t: 1.2, rate: 25, force: 1.5 });
  const v = new V3(dir.x * force * rnd(0.6, 1.2) + rnd(-1, 1), rnd(2.5, 5), dir.z * force * rnd(0.6, 1.2) + rnd(-1, 1));
  launch(obj, v);
  if (part.startsWith('arm') && part === 'armR') e.type = 'thug';
}

function killEnemy(e, weapon, part, dir, dist, dmg, alreadyLeg) {
  e.dead = true; e.deathT = 0; e.pain = 0; e.atkT = 0; kills++;
  combo = comboT > 0 ? combo + 1 : 1; comboT = 3;
  score += 100 * combo;
  if (combo > 1) feed(`${combo}x combo +${100 * combo}`);
  e.fallDir = Math.random() < 0.7 ? -1 : 1;
  const chest = new V3(); e.torso.children[0].getWorldPosition(chest);
  const away = dir.clone().setY(0).normalize();
  let msg = null;
  if (weapon === 'saw') {
    AUDIO.gore();
    dismember(e, 'torso', away, 2.5);
    chunk(chest, away, 10, 3); blood(chest, UP, 120, 6, 1);
    screenSplat(dist < 2.5 ? 10 : 3); msg = pick(['Sawed in half!', 'Bisected!', 'Carved up!']);
  } else if (weapon === 'shotgun' && (dist < 4.5 || dmg > 90)) {
    AUDIO.gore();
    for (const p of ['head', 'armL', 'armR']) dismember(e, p, away, 7);
    dismember(e, 'torso', away, 5);
    for (const p of ['legL', 'legR']) if (!e.lost[p]) dismember(e, p, away, 4);
    e.root.visible = false; e.exploded = true;
    chunk(chest, away, 16, 6); blood(chest, away, 200, 7, 1.2);
    if (dist < 3) screenSplat(12);
    msg = pick(['Splattered!', 'Gibbed!', 'Pulped!']);
  } else if (part === 'head' && weapon !== 'fists') {
    AUDIO.gore();
    const hp = new V3(); e.neck.children[1].getWorldPosition(hp);
    e.neck.visible = false; e.lost.head = true;
    chunk(hp, away, 8, 3); blood(hp, away, 120, 6, 1);
    const stump = new THREE.Mesh(HG.stump, BLOOD_MAT); stump.position.copy(e.neck.position); e.torso.add(stump);
    bleeders.push({ obj: stump, dir: new V3(0, 1, 0), t: 4, rate: 80, force: 4 });
    msg = pick(['Headshot!', 'Head popped!', 'Brains out!']);
  } else if (weapon === 'fists') {
    AUDIO.rip();
    const toward = away.clone().negate();
    if (Math.random() < 0.6 || e.lost.armL && e.lost.armR) { dismember(e, 'head', toward, 3); msg = pick(['Head ripped off!', 'Decapitated!']); }
    else { const side = e.lost.armL ? 'armR' : (e.lost.armR ? 'armL' : pick(['armL', 'armR'])); dismember(e, side, toward, 3); blood(chest, toward, 60, 4); msg = pick(['Arm torn off!', 'Ripped apart!']); }
    screenSplat(7); player.blood = 1;
  } else {
    AUDIO.splat(); if (Math.random() < 0.7) AUDIO.scream();
    blood(chest, away, 50, 4);
    if (alreadyLeg) msg = 'Legged!';
  }
  if (!e.exploded) {
    const back = new V3(Math.sin(e.yaw), 0, Math.cos(e.yaw)).multiplyScalar(e.fallDir * -0.9);
    growPool(e.x + back.x, e.z + back.z, rnd(1.6, 2.4));
  } else growPool(e.x, e.z, 2.6);
  if (msg) killMsg(msg);
}

function damagePlayer(d) {
  if (player.dead || state !== 'play') return;
  player.hp -= d; hurt = Math.min(1, hurt + d / 25); shake = Math.max(shake, 0.25);
  AUDIO.hurt();
  if (player.hp <= 0) {
    player.hp = 0; player.dead = true; state = 'dead';
    AUDIO.saw(false, false); AUDIO.gore();
    killMsg('You are dead', true);
    $('hint').textContent = 'Click or press R to restart';
  }
}

function meleeTarget(range) {
  for (const [sx, sy] of [[0, 0], [0.08, 0], [-0.08, 0], [0, -0.1], [0, 0.08]]) {
    const dir = camDir(sx, sy), h = shoot(dir, range);
    if (h && h.object.userData.enemy) return { e: h.object.userData.enemy, part: h.object.userData.part, point: h.point, dir };
  }
  const fwd = new V3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  let best = null, bd = range + 0.3;
  for (const e of enemies) {
    if (e.dead) continue;
    const v = new V3(e.x - player.x, 0, e.z - player.z), d = v.length();
    if (d < bd && v.normalize().dot(fwd) > 0.7) { best = e; bd = d; }
  }
  if (!best) return null;
  const point = new V3(); best.torso.children[0].getWorldPosition(point);
  return { e: best, part: 'torso', point, dir: point.clone().sub(camera.position).normalize() };
}

// ============================================================ viewmodel
const vm = new THREE.Group(); vmCam.add(vm);
vmScene.add(new THREE.HemisphereLight(0x8090b0, 0x301810, 1.2));
const vmKey = new THREE.DirectionalLight(0xffe0c0, 2.2); vmKey.position.set(-1, 2, 1); vmScene.add(vmKey);
const vmFlash = new THREE.PointLight(0xffa040, 0, 3, 1); vmFlash.position.set(0.1, 0, -0.8); vmCam.add(vmFlash);
const SKIN_VM = new THREE.MeshStandardMaterial({ color: 0xc98b62, roughness: 0.6 });
const SLEEVE = new THREE.MeshStandardMaterial({ color: 0x2c3340, roughness: 0.85 });
const KNUCKLE_BLOOD = new THREE.Color(0x5a0505), SKIN_BASE = new THREE.Color(0xc98b62);
function vmMesh(geo, mat, parent, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; }
function vmArm(parent, side) {
  const a = new THREE.Group(); parent.add(a);
  const sleeve = vmMesh(new THREE.CapsuleGeometry(0.055, 0.4, 6, 12), SLEEVE, a, 0, 0, 0.28); sleeve.rotation.x = Math.PI / 2;
  const wrist = vmMesh(new THREE.CapsuleGeometry(0.04, 0.08, 6, 10), SKIN_VM, a, 0, 0, 0.02); wrist.rotation.x = Math.PI / 2;
  const fist = vmMesh(new RoundedBoxGeometry(0.1, 0.085, 0.1, 4, 0.025), SKIN_VM, a, 0, 0, -0.06);
  for (let i = 0; i < 4; i++) vmMesh(new THREE.SphereGeometry(0.019, 8, 6), SKIN_VM, fist, -0.036 + i * 0.024, 0.03, -0.045);
  vmMesh(new THREE.CapsuleGeometry(0.018, 0.05, 4, 8), SKIN_VM, fist, side * -0.05, -0.01, -0.02).rotation.z = Math.PI / 2;
  return a;
}
const W = {};
{ // fists
  const g = new THREE.Group(); vm.add(g);
  W.fists = { g, L: vmArm(g, -1), R: vmArm(g, 1) };
}
{ // chainsaw
  const g = new THREE.Group(); vm.add(g);
  const orange = new THREE.MeshStandardMaterial({ color: 0xd8661a, roughness: 0.45 });
  const black = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.5 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xa8b0b8, roughness: 0.25, metalness: 0.9 });
  const cc = canvas(128, 16), cg = cc.getContext('2d'); cg.fillStyle = '#333'; cg.fillRect(0, 0, 128, 16);
  for (let i = 0; i < 16; i++) { cg.fillStyle = '#ddd'; cg.beginPath(); cg.moveTo(i * 8, 16); cg.lineTo(i * 8 + 4, 2); cg.lineTo(i * 8 + 8, 16); cg.fill(); }
  const chainTex = new THREE.CanvasTexture(cc); chainTex.wrapS = THREE.RepeatWrapping; chainTex.repeat.set(5, 1); chainTex.colorSpace = THREE.SRGBColorSpace;
  const chainMat = new THREE.MeshStandardMaterial({ map: chainTex, metalness: 0.8, roughness: 0.3 });
  const body = new THREE.Group(); g.add(body);
  vmMesh(new THREE.BoxGeometry(0.16, 0.2, 0.34), orange, body, 0, 0, 0.05);
  vmMesh(new THREE.CylinderGeometry(0.07, 0.07, 0.17, 14), black, body, 0, 0.02, 0.06).rotation.z = Math.PI / 2;
  const handle = vmMesh(new THREE.TorusGeometry(0.1, 0.018, 8, 16, Math.PI), black, body, 0, 0.1, -0.02); handle.rotation.y = Math.PI / 2;
  vmMesh(new THREE.BoxGeometry(0.05, 0.08, 0.16), black, body, 0, -0.03, 0.26);
  const bar = vmMesh(new THREE.BoxGeometry(0.03, 0.1, 0.7), steel, body, 0, -0.01, -0.45);
  const tip = vmMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 16), steel, body, 0, -0.01, -0.8); tip.rotation.z = Math.PI / 2;
  const chainTop = vmMesh(new THREE.BoxGeometry(0.034, 0.02, 0.72), chainMat, body, 0, 0.05, -0.45);
  const chainBot = vmMesh(new THREE.BoxGeometry(0.034, 0.02, 0.72), chainMat, body, 0, -0.07, -0.45);
  const L = vmArm(g, -1); L.position.set(-0.1, 0.06, 0.02); L.rotation.set(0.2, 0.9, 0.4);
  const R = vmArm(g, 1); R.position.set(0.02, -0.02, 0.24);
  W.saw = { g, body, bar, steel, chainTex, chainMat };
}
{ // pistol
  const g = new THREE.Group(); vm.add(g);
  const metal = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.3, metalness: 0.85 });
  const slide = new THREE.Group(); g.add(slide);
  vmMesh(new THREE.BoxGeometry(0.045, 0.05, 0.24), metal, slide, 0, 0.03, -0.08);
  vmMesh(new THREE.BoxGeometry(0.008, 0.012, 0.01), metal, slide, 0, 0.06, -0.19);
  vmMesh(new THREE.BoxGeometry(0.04, 0.03, 0.2), metal, g, 0, -0.005, -0.06);
  const grip = vmMesh(new THREE.BoxGeometry(0.04, 0.12, 0.06), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.8 }), g, 0, -0.07, 0.01); grip.rotation.x = 0.25;
  const R = vmArm(g, 1); R.position.set(0, -0.06, 0.05);
  const fl = new THREE.Sprite(flashMat()); fl.scale.set(0.25, 0.25, 0.25); fl.position.set(0, 0.03, -0.24); fl.visible = false; g.add(fl);
  W.pistol = { g, slide, fl };
}
{ // shotgun
  const g = new THREE.Group(); vm.add(g);
  const metal = new THREE.MeshStandardMaterial({ color: 0x232428, roughness: 0.3, metalness: 0.9 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b3e1c, roughness: 0.55 });
  for (const x of [-0.024, 0.024]) vmMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.62, 14), metal, g, x, 0.02, -0.33).rotation.x = Math.PI / 2;
  vmMesh(new THREE.BoxGeometry(0.08, 0.07, 0.16), metal, g, 0, 0.0, 0.03);
  const stock = vmMesh(new THREE.BoxGeometry(0.06, 0.09, 0.3), wood, g, 0, -0.05, 0.22); stock.rotation.x = 0.18;
  const pump = new THREE.Group(); g.add(pump);
  vmMesh(new THREE.CylinderGeometry(0.035, 0.035, 0.18, 14), wood, pump, 0, -0.03, -0.3).rotation.x = Math.PI / 2;
  const L = vmArm(pump, -1); L.position.set(-0.01, -0.07, -0.3); L.rotation.set(0.15, 0.2, 0.5);
  const R = vmArm(g, 1); R.position.set(0.01, -0.06, 0.12);
  const fl = new THREE.Sprite(flashMat()); fl.scale.set(0.5, 0.5, 0.5); fl.position.set(0, 0.02, -0.68); fl.visible = false; g.add(fl);
  W.shotgun = { g, pump, fl };
}
const W_BASE = { fists: [0, -0.24, -0.55], saw: [0.3, -0.4, -0.6], pistol: [0.22, -0.24, -0.55], shotgun: [0.17, -0.27, -0.5] };
function showWeapon(i) { WEAPONS.forEach((w, k) => { W[w.key].g.visible = k === i; }); }
function selectWeapon(n) {
  if (n === player.wpn || player.switchT > 0 || player.dead) return;
  player.wpn = n; player.switchT = 0.3; player.animT = 9; showWeapon(n);
}
function bloodTint(m, base, amt) { m.color.copy(base).lerp(KNUCKLE_BLOOD, amt); }

function updateViewmodel(dt) {
  const p = player, key = WEAPONS[p.wpn].key, t = p.animT;
  p.swayX *= Math.pow(0.001, dt); p.swayY *= Math.pow(0.001, dt);
  const bob = p.moving, bx = Math.sin(p.bobT * 0.5) * 0.018 * bob, by = -Math.abs(Math.cos(p.bobT * 0.5)) * 0.014 * bob;
  const sw = p.switchT > 0 ? p.switchT * 1.6 : 0;
  vm.position.set(bx - p.swayX * 0.03, by - sw + p.swayY * 0.03, 0);
  vm.rotation.set(0, 0, 0);
  bloodTint(SKIN_VM, SKIN_BASE, p.blood * 0.75);
  const [ox, oy, oz] = W_BASE[key];
  const g = W[key].g;
  g.position.set(ox, oy, oz); g.rotation.set(0, 0, 0);
  if (key === 'saw') { g.rotation.y = 0.22; g.rotation.x = 0.12; }
  if (key === 'fists') {
    const k = t < 0.08 ? t / 0.08 : t < 0.3 ? 1 - (t - 0.08) / 0.22 : 0;
    const idle = Math.sin(performance.now() / 400) * 0.008;
    const L = W.fists.L, R = W.fists.R;
    L.position.set(-0.24, idle, 0); L.rotation.set(0.15, 0.25, 0.3);
    R.position.set(0.24, -idle, 0); R.rotation.set(0.15, -0.25, -0.3);
    const a = p.punchSide ? R : L, s = p.punchSide ? 1 : -1;
    a.position.x += -s * 0.13 * k; a.position.y += 0.06 * k; a.position.z -= 0.32 * k; a.rotation.y += s * 0.25 * k;
  } else if (key === 'saw') {
    const j = p.sawing ? 0.008 : 0.003;
    W.saw.body.position.set(rnd(-j, j), rnd(-j, j), 0);
    if (p.sawing) { g.position.z -= 0.1; g.position.y += 0.06; g.rotation.x = 0.2; }
    W.saw.chainTex.offset.x -= dt * (p.sawing ? 14 : 2);
    W.saw.steel.color.setRGB(0.66, 0.69, 0.72).lerp(new THREE.Color(0x500000), p.blood * 0.8);
    W.saw.chainMat.color.setRGB(1, 1, 1).lerp(new THREE.Color(0x700000), p.blood);
  } else if (key === 'pistol') {
    const r = t < 0.12 ? 1 - t / 0.12 : 0;
    g.rotation.x = r * 0.35; g.position.z += r * 0.05;
    W.pistol.slide.position.z = t < 0.08 ? 0.04 : 0;
    W.pistol.fl.visible = t < 0.05; W.pistol.fl.material.rotation = Math.random() * 6;
  } else if (key === 'shotgun') {
    const r = t < 0.15 ? 1 - t / 0.15 : 0;
    g.rotation.x = r * 0.4; g.position.z += r * 0.09;
    const pump = t > 0.35 && t < 0.8 ? Math.sin((t - 0.35) / 0.45 * Math.PI) : 0;
    W.shotgun.pump.position.z = pump * 0.12; g.rotation.z = pump * 0.15;
    W.shotgun.fl.visible = t < 0.06; W.shotgun.fl.material.rotation = Math.random() * 6;
  }
}

// ============================================================ player weapons
function updateWeapon(dt) {
  const p = player;
  p.cd -= dt; p.animT += dt; p.sawHit -= dt; p.blood = Math.max(0, p.blood - dt * 0.02);
  const w = WEAPONS[p.wpn];
  p.sawing = false;
  if (p.switchT > 0) { p.switchT -= dt; AUDIO.saw(w.key === 'saw', false); return; }
  const firing = mouseDown || keys.Space || keys.ControlLeft;
  if (w.key === 'saw') {
    if (firing) {
      p.sawing = true; p.sawTick -= dt; shake = Math.max(shake, 0.05);
      if (p.sawTick <= 0) {
        p.sawTick = 0.07;
        const h = meleeTarget(2.1);
        if (h) {
          damageEnemy(h.e, [{ part: h.part, dmg: rnd(8, 12), point: h.point }], 'saw', h.dir, 1.5);
          p.sawHit = 0.15; p.blood = Math.min(1, p.blood + 0.05); shake = Math.max(shake, 0.25);
          if (Math.random() < 0.3) screenSplat(1);
          if (!h.e.dead) move(p, (h.e.x - p.x) * 0.02, (h.e.z - p.z) * 0.02, P_RAD);
        }
      }
    }
    AUDIO.saw(true, p.sawHit > 0);
    return;
  }
  AUDIO.saw(false, false);
  if (!firing || p.cd > 0) return;
  if (w.key === 'fists') {
    p.cd = 0.38; p.animT = 0; p.punchSide ^= 1;
    const h = meleeTarget(2.0);
    if (h) {
      damageEnemy(h.e, [{ part: h.part, dmg: rnd(20, 30), point: h.point }], 'fists', h.dir, 1.5);
      p.blood = Math.min(1, p.blood + 0.12); shake = Math.max(shake, 0.2); AUDIO.punch(true);
      if (!h.e.dead) move(h.e, h.dir.x * 0.25, h.dir.z * 0.25, E_RAD);
    } else AUDIO.punch(false);
  } else if (w.key === 'pistol') {
    if (p.ammo.bullets <= 0) { p.cd = 0.3; AUDIO.swing(); return; }
    p.ammo.bullets--; p.cd = 0.24; p.animT = 0; kick = 0.02; muzzle(); AUDIO.pistol();
    const dir = camDir(rnd(-0.008, 0.008), rnd(-0.008, 0.008)), h = shoot(dir, 80);
    if (h && h.object.userData.enemy) damageEnemy(h.object.userData.enemy, [{ part: h.object.userData.part, dmg: rnd(20, 28), point: h.point }], 'pistol', dir, h.distance);
    else if (h) impact(h, dir);
  } else if (w.key === 'shotgun') {
    if (p.ammo.shells <= 0) { p.cd = 0.3; AUDIO.swing(); return; }
    p.ammo.shells--; p.cd = 0.9; p.animT = 0; kick = 0.06; shake = Math.max(shake, 0.3); muzzle(); AUDIO.shotgun();
    setTimeout(() => AUDIO.pump(), 380);
    const per = new Map();
    for (let i = 0; i < 10; i++) {
      const dir = camDir(rnd(-0.075, 0.075), rnd(-0.06, 0.06)), h = shoot(dir, 50);
      if (!h) continue;
      const e = h.object.userData.enemy;
      if (e) { if (!per.has(e)) per.set(e, { hits: [], dir, d: h.distance }); per.get(e).hits.push({ part: h.object.userData.part, dmg: rnd(11, 16), point: h.point }); }
      else impact(h, dir);
    }
    for (const [e, r] of per) damageEnemy(e, r.hits, 'shotgun', r.dir, r.d);
  }
}
function muzzle() { flashLight.intensity = 60; vmFlash.intensity = 8; }

// ============================================================ update
const keys = {};
let mouseDown = false, locked = false, noLock = false;

function updatePlayer(dt) {
  const p = player;
  if (keys.ArrowLeft) p.yaw += 2.6 * dt;
  if (keys.ArrowRight) p.yaw -= 2.6 * dt;
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
  let mx = 0, mz = 0;
  if (keys.KeyW || keys.ArrowUp) { mx += fx; mz += fz; }
  if (keys.KeyS || keys.ArrowDown) { mx -= fx; mz -= fz; }
  if (keys.KeyD) { mx += rx; mz += rz; }
  if (keys.KeyA) { mx -= rx; mz -= rz; }
  const len = Math.hypot(mx, mz);
  p.moving += ((len ? 1 : 0) - p.moving) * Math.min(1, dt * 10);
  if (len) {
    const sp = (keys.ShiftLeft || keys.ShiftRight ? 9 : 6) * dt / len;
    move(p, mx * sp, mz * sp, P_RAD);
    p.bobT += dt * (keys.ShiftLeft ? 15 : 11);
  }
  for (const e of enemies) {
    if (e.dead) continue;
    const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz), min = P_RAD + E_RAD;
    if (d < min && d > 0.001) move(p, dx / d * (min - d), dz / d * (min - d), P_RAD);
  }
  for (let i = pickups.length - 1; i >= 0; i--) {
    const k = pickups[i];
    k.t += dt; k.g.rotation.y = k.t * 1.5; k.g.position.y = 0.45 + Math.sin(k.t * 3) * 0.08;
    if (Math.hypot(k.x - p.x, k.z - p.z) > 1) continue;
    if (k.kind === 'health') { if (p.hp >= 100) continue; p.hp = Math.min(100, p.hp + 25); feed('+25 health'); }
    if (k.kind === 'shells') { p.ammo.shells += 10; feed('+10 shells'); }
    if (k.kind === 'bullets') { p.ammo.bullets += 30; feed('+30 bullets'); }
    dyn.remove(k.g); pickups.splice(i, 1); AUDIO.pickup();
  }
}

// flow field toward the player (BFS over grid, 8-way, no corner cutting)
let flow = new Int16Array(MW * MH), flowT = 0;
function computeFlow() {
  flow.fill(-1);
  const sx = Math.floor(player.x / CELL), sz = Math.floor(player.z / CELL);
  const q = [sx + sz * MW]; flow[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const c = q[h], cx = c % MW, cz = (c / MW) | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= MW || nz >= MH || grid[nz][nx]) continue;
      if (dx && dz && (grid[cz][nx] || grid[nz][cx])) continue;
      const n = nx + nz * MW; if (flow[n] >= 0) continue;
      flow[n] = flow[c] + 1; q.push(n);
    }
  }
}
function steer(e) {
  const cx = Math.floor(e.x / CELL), cz = Math.floor(e.z / CELL);
  let best = null, bv = flow[cx + cz * MW] < 0 ? 9999 : flow[cx + cz * MW];
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const nx = cx + dx, nz = cz + dz;
    if (nx < 0 || nz < 0 || nx >= MW || nz >= MH || grid[nz][nx]) continue;
    if (dx && dz && (grid[cz][nx] || grid[nz][cx])) continue;
    const v = flow[nx + nz * MW]; if (v >= 0 && v < bv) { bv = v; best = [nx, nz]; }
  }
  if (!best) return [player.x - e.x, player.z - e.z];
  return [best[0] * CELL + CELL / 2 - e.x, best[1] * CELL + CELL / 2 - e.z];
}

const tracers = [];
function tracer(a, b) {
  const geo = new THREE.BufferGeometry().setFromPoints([a, b]);
  const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
  dyn.add(l); tracers.push({ l, t: 0.06 });
}

function updateEnemies(dt) {
  const p = player;
  flowT -= dt; if (flowT <= 0) { computeFlow(); flowT = 0.35; }
  for (const e of enemies) {
    if (e.hitFlash > 0) { e.hitFlash -= dt; if (e.hitFlash <= 0) for (const m of e.mats) m.emissive.setRGB(0, 0, 0); }
    if (e.flashSprite) e.flashSprite.visible = e.flashT > 0;
    e.flashT -= dt;
    if (e.dead) { animateDeath(e, dt); continue; }
    e.cd -= dt;
    const dx = p.x - e.x, dz = p.z - e.z, dist = Math.hypot(dx, dz);
    const sees = dist < 26 && los(e.x, e.z, p.x, p.z);
    if (e.state === 'idle') {
      animate(e, dt, 0);
      if (dist < 5 || (sees && dist < 20)) { e.state = 'chase'; AUDIO.alert(); }
      continue;
    }
    const face = Math.atan2(dx, dz);
    let dy = face - e.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); e.yaw += dy * Math.min(1, dt * 10);
    e.root.rotation.y = e.yaw;
    if (e.pain > 0) { e.pain -= dt; animate(e, dt, 0); continue; }
    if (p.dead) { animate(e, dt, 0); continue; }
    if (e.atkT > 0) {
      e.atkT -= dt;
      if (e.atkT <= 0) {
        if (e.type === 'thug') { if (dist < 2.1) { damagePlayer(rnd(9, 15)); AUDIO.punch(true); } else AUDIO.swing(); }
        else {
          e.flashT = 0.07; AUDIO.enemyGun();
          const from = new V3(); e.wpnGroup.getWorldPosition(from);
          const hitP = sees && Math.random() < Math.max(0.2, 0.85 - dist * 0.03) * (p.moving > 0.5 ? 0.65 : 1);
          const to = camera.position.clone().add(new V3(rnd(-0.6, 0.6), rnd(-0.4, 0.3), rnd(-0.6, 0.6)).multiplyScalar(hitP ? 0.2 : 1));
          tracer(from, to);
          if (hitP) damagePlayer(rnd(5, 10));
        }
      }
      animate(e, dt, 0);
      continue;
    }
    if (e.type === 'thug' && dist < 1.7 && e.cd <= 0) { e.atkT = 0.45; e.atkDur = 0.45; e.cd = 1.1; AUDIO.swing(); animate(e, dt, 0); continue; }
    if (e.type === 'gunner' && sees && dist < 24 && e.cd <= 0 && Math.random() < dt * 1.6) { e.atkT = 0.5; e.atkDur = 0.5; e.cd = rnd(1, 2); animate(e, dt, 0); continue; }
    let vx, vz;
    if (sees) {
      e.sT -= dt; if (e.sT <= 0) { e.sT = rnd(0.8, 2.5); e.sdir = -e.sdir; }
      const nx = dx / dist, nz = dz / dist, str = e.type === 'gunner' ? 1.0 : 0.25;
      vx = nx - nz * e.sdir * str; vz = nz + nx * e.sdir * str;
      if (e.type === 'gunner' && dist < 6) { vx = -nx - nz * e.sdir; vz = -nz + nx * e.sdir; }
      if (e.type === 'thug' && dist < 1.4) vx = vz = 0;
    } else [vx, vz] = steer(e);
    const vl = Math.hypot(vx, vz);
    let spd = 0;
    if (vl > 0.01) {
      const sp = e.speed * dt;
      if (move(e, vx / vl * sp, vz / vl * sp, E_RAD)) { e.sdir = -e.sdir; e.sT = rnd(0.5, 1.5); }
      spd = e.speed;
    }
    e.root.position.set(e.x, 0, e.z);
    animate(e, dt, spd);
  }
  for (let i = 0; i < enemies.length; i++) {
    const a = enemies[i]; if (a.dead) continue;
    for (let j = i + 1; j < enemies.length; j++) {
      const b = enemies[j]; if (b.dead) continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = E_RAD * 2;
      if (d < min && d > 0.001) { const s = (min - d) / 2; move(a, -dx / d * s, -dz / d * s, E_RAD); move(b, dx / d * s, dz / d * s, E_RAD); }
    }
  }
  for (let i = tracers.length - 1; i >= 0; i--) { tracers[i].t -= dt; if (tracers[i].t <= 0) { dyn.remove(tracers[i].l); tracers.splice(i, 1); } }
}

function animate(e, dt, speed) {
  e.walk += dt * speed * 2.2;
  const amt = Math.min(1, speed / 3), s = Math.sin(e.walk), c = Math.cos(e.walk);
  e.legL.hp.rotation.x = -s * 0.7 * amt; e.legR.hp.rotation.x = s * 0.7 * amt;
  e.legL.kn.rotation.x = Math.max(0, s) * 1.1 * amt; e.legR.kn.rotation.x = Math.max(0, -s) * 1.1 * amt;
  e.hips.position.y = 0.95 + Math.abs(c) * 0.04 * amt;
  e.torso.rotation.set(0.12 * amt, s * 0.12 * amt, 0);
  e.armL.sh.rotation.set(s * 0.6 * amt, 0, -0.08); e.armR.sh.rotation.set(-s * 0.6 * amt, 0, 0.08);
  e.armL.el.rotation.x = -0.4 - 0.3 * amt; e.armR.el.rotation.x = -0.4 - 0.3 * amt;
  if (e.type === 'gunner' && !e.lost.armR) { e.armR.sh.rotation.x = -0.4; e.armR.el.rotation.x = -0.9; }
  if (e.atkT > 0) {
    const k = 1 - e.atkT / e.atkDur;
    if (e.type === 'thug') {
      if (k < 0.65) { const w = k / 0.65; e.armR.sh.rotation.set(-2.8 * w, 0, 0.3 * w); e.armR.el.rotation.x = -1.2 * w; e.torso.rotation.y = 0.4 * w; }
      else { const w = (k - 0.65) / 0.35; e.armR.sh.rotation.set(-2.8 + 2.4 * w, 0, 0.3 - 0.6 * w); e.armR.el.rotation.x = -1.2 + 1.0 * w; e.torso.rotation.y = 0.4 - 0.9 * w; e.torso.rotation.x = 0.3 * w; }
    } else { e.armR.sh.rotation.set(-Math.PI / 2, 0, 0); e.armR.el.rotation.x = 0; e.wpnGroup.rotation.x = -Math.PI / 2; }
  } else if (e.flashT > 0) { e.armR.sh.rotation.set(-Math.PI / 2 - 0.25, 0, 0); e.armR.el.rotation.x = 0; }
  if (e.pain > 0) { e.torso.rotation.x = -0.35; e.armL.sh.rotation.x = -0.5; e.armR.sh.rotation.x = -0.5; e.neck.rotation.x = -0.3; }
  else e.neck.rotation.x = 0;
}
function animateDeath(e, dt) {
  e.deathT += dt;
  const k = Math.min(1, e.deathT / 0.55), ease = k * k;
  e.root.rotation.x = e.fallDir * ease * Math.PI / 2 * 0.97;
  e.root.position.y = 0.14 * ease;
  if (e.deathT < 0.6) {
    e.legL.kn.rotation.x = 0.4 * ease; e.legR.kn.rotation.x = 0.7 * ease;
    e.armL.sh.rotation.z = -1.2 * ease; e.armR.sh.rotation.z = 1.2 * ease;
    e.armL.el.rotation.x = -0.3; e.armR.el.rotation.x = -0.3;
    if (k >= 1 && !e.thud) { e.thud = true; AUDIO.splat(); }
  }
}

function updateFx(dt) {
  updateParticles(dt); updatePieces(dt); updateBleeders(dt);
  for (const pl of pools) if (pl.s < pl.max) { pl.s = Math.min(pl.max, pl.s + dt * 0.5); pl.d.scale.set(pl.s, pl.s, 1); }
  flashLight.intensity *= Math.pow(0.0005, dt); vmFlash.intensity *= Math.pow(0.0005, dt);
  shake = Math.max(0, shake - dt * 1.5); hurt = Math.max(0, hurt - dt * 1.1); kick *= Math.pow(0.002, dt);
  comboT -= dt;
}

// ============================================================ HUD
const hud = { hp: $('hp'), hpbar: $('hpbar'), ammo: $('ammo'), wname: $('wname'), score: $('score'), kills: $('kills'), wave: $('wave'), left: $('left'), slots: $('slots'), vig: $('vig'), killmsg: $('killmsg'), feed: $('feed'), hint: $('hint') };
let lastHud = '', frames = 0;
function updateHud() {
  const p = player, w = WEAPONS[p.wpn], alive = enemies.filter(e => !e.dead).length;
  const sig = [Math.ceil(p.hp), w.name, w.ammo ? p.ammo[w.ammo] : '∞', score, kills, wave, alive, locked, noLock].join('|');
  hud.vig.style.opacity = Math.min(1, hurt + (p.hp < 30 ? 0.35 + Math.sin(performance.now() / 150) * 0.1 : 0));
  if (sig === lastHud) return; lastHud = sig;
  hud.hp.textContent = Math.ceil(p.hp); hud.hpbar.style.width = p.hp + '%';
  hud.ammo.textContent = w.ammo ? p.ammo[w.ammo] : '∞'; hud.wname.textContent = w.name;
  hud.score.textContent = score.toLocaleString(); hud.kills.textContent = `${kills} kills`;
  hud.wave.textContent = `Wave ${wave}`; hud.left.textContent = `${alive} left`;
  hud.slots.innerHTML = WEAPONS.map((x, i) => i === p.wpn ? `<b>${i + 1}</b>` : `${i + 1}`).join(' · ');
  if (state === 'play') hud.hint.textContent = locked ? '' : (noLock ? 'Drag to aim · arrow keys turn' : 'Click to grab the mouse');
}
function killMsg(text, stay) {
  const k = hud.killmsg; k.textContent = text; k.classList.remove('show'); void k.offsetWidth; k.classList.add('show');
  k.style.animationDuration = stay ? '99s' : '';
}
function feed(text) {
  const d = document.createElement('div'); d.textContent = text; hud.feed.prepend(d);
  setTimeout(() => d.remove(), 1600);
}

// ============================================================ input
const titleEl = $('title');
function grabMouse() {
  if (noLock || !renderer.domElement.requestPointerLock) { noLock = true; return; }
  try { const r = renderer.domElement.requestPointerLock(); if (r && r.catch) r.catch(() => { noLock = true; }); } catch { noLock = true; }
}
function startGame() {
  AUDIO.init();
  if (state === 'title' || state === 'paused') { state = 'play'; titleEl.hidden = true; $('hud').hidden = false; }
  grabMouse();
}
$('start').addEventListener('click', startGame);
document.addEventListener('pointerlockerror', () => { noLock = true; });
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
  if (!locked) mouseDown = false;
});
renderer.domElement.addEventListener('mousedown', e => {
  AUDIO.init();
  if (state === 'dead') { restart(); return; }
  if (state !== 'play') return;
  if (!locked && !noLock) { grabMouse(); return; }
  if (e.button === 0) mouseDown = true;
});
addEventListener('mouseup', e => { if (e.button === 0) mouseDown = false; });
addEventListener('mousemove', e => {
  if (state !== 'play' || !(locked || (noLock && e.buttons))) return;
  player.yaw -= e.movementX * 0.0022; player.pitch = clamp(player.pitch - e.movementY * 0.0022, -1.4, 1.4);
  player.swayX += e.movementX * 0.01; player.swayY += e.movementY * 0.01;
  player.swayX = clamp(player.swayX, -1, 1); player.swayY = clamp(player.swayY, -1, 1);
});
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (state === 'title' && (e.code === 'Enter' || e.code === 'Space') && !$('start').hidden) { startGame(); return; }
  if (e.code.startsWith('Digit') && state === 'play') { const n = +e.code.slice(5) - 1; if (n >= 0 && n < WEAPONS.length) selectWeapon(n); }
  if (e.code === 'KeyR' && (state === 'play' || state === 'dead')) restart();
  if (e.code === 'KeyM') AUDIO.toggleMute();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('wheel', e => { if (state === 'play') selectWeapon((player.wpn + (e.deltaY > 0 ? 1 : WEAPONS.length - 1)) % WEAPONS.length); });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseDown = false; });
function restart() { reset(); state = 'play'; hud.killmsg.classList.remove('show'); hud.hint.textContent = ''; lastHud = ''; }

// ============================================================ loop
reset();
$('loading').hidden = true; $('start').hidden = false;
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  if (state === 'play') {
    updatePlayer(dt); updateWeapon(dt);
    if (enemies.every(e => e.dead)) { waveTimer += dt; if (waveTimer > 3) startWave(); }
  } else AUDIO.saw(false, false);
  if (state !== 'title' && state !== 'paused') updateEnemies(dt);
  updateFx(dt);
  // camera
  const p = player;
  const bob = Math.sin(p.bobT) * 0.05 * p.moving;
  const eye = p.dead ? 0.35 : EYE + bob;
  camera.position.set(p.x + rnd(-1, 1) * shake * 0.15, eye + rnd(-1, 1) * shake * 0.15, p.z + rnd(-1, 1) * shake * 0.15);
  camera.rotation.set(p.pitch + kick * 3, p.yaw, p.dead ? 0.5 : Math.sin(p.bobT * 0.5) * 0.006 * p.moving);
  flashLight.position.copy(camera.position).add(camDir().multiplyScalar(1.2));
  playerLight.position.set(p.x, 2.4, p.z);
  updateViewmodel(dt);
  vm.visible = !p.dead;
  composer.render();
  drawSplats(dt);
  if (state !== 'title') updateHud();
  frames++;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// test hook
window.__game = { keys, get frames() { return frames; }, get player() { return player; }, get enemies() { return enemies; }, damageEnemy, killEnemy, startGame, selectWeapon, get state() { return state; } };
