// SLAUGHTERHOUSE: 3D arcade gore shooter (Three.js).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildHuman, GORE_GEO } from './humans.js';
import { createBloodFluid } from './fluid.js';
import { createScreenBlood } from './screenblood.js';
import { createTutorial } from './tutorial.js';
import { makeRagdoll, updateRagdoll, ragImpulse, ragShove, ragPoint, ragSplit } from './ragdoll.js';

const V3 = THREE.Vector3;
const CELL = 2, WALL_H = 4, EYE = 1.65, P_RAD = 0.35, E_RAD = 0.35;
const $ = id => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ============================================================ renderer
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.localClippingEnabled = true; // saw cuts clip body meshes along the cut plane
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
// black / white / sharp red grade: everything goes monochrome except strong reds
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, time: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      l = smoothstep(0.02, 0.95, l); l = l * l * (3.0 - 2.0 * l) * 0.35 + l * 0.65;
      float m = max(c.g, c.b);
      float redness = smoothstep(0.5, 0.78, (c.r - m) / max(c.r, 1e-3)) * smoothstep(0.03, 0.12, c.r);
      vec3 red = vec3(min(1.0, c.r * 1.35 + 0.04), c.r * 0.04, c.r * 0.07);
      vec3 o = mix(vec3(l), red, redness);
      o += (h(vUv * 900.0 + time) - 0.5) * 0.045;
      vec2 d = vUv - 0.5; o *= 1.0 - dot(d, d) * 0.9;
      gl_FragColor = vec4(o, 1.0);
    }`,
});
composer.addPass(grade);
const lensBlood = createScreenBlood(); // blood running down the screen, drawn as liquid on glass
composer.addPass(lensBlood.pass);

const splatCv = $('splat'), sctx = splatCv.getContext('2d');
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  lensBlood.resize(innerWidth, innerHeight);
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
      g.fillStyle = `rgb(${96 + v},${80 + v * 0.8},${72 + v * 0.7})`; g.fillRect(x + 3, r * 32 + 3, 122, 26);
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
const wet = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08, emissive: 0x120000, ...o });
const MEAT_MATS = [0x6e0606, 0x8c1010, 0x5a0303, 0xa22020].map(c => wet(c));
const FAT_MAT = wet(0xc8a070, { roughness: 0.5 });
const GUT_MAT = wet(0xa8383a, { roughness: 0.3 });
const BRAIN_MAT = wet(0xb85a5a, { roughness: 0.4 });
// lumpy chunk shapes: noise-displaced icosahedra
const CHUNK_GEOS = [0, 1, 2, 3, 4].map(() => {
  const g = new THREE.IcosahedronGeometry(0.07, 1), pos = g.attributes.position, v = new V3();
  const f = [rnd(2, 5), rnd(2, 5), rnd(2, 5)], ph = [rnd(0, 6), rnd(0, 6), rnd(0, 6)];
  const seen = new Map();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i); const key = v.toArray().map(n => n.toFixed(4)).join();
    let k = seen.get(key);
    if (k === undefined) { k = 0.65 + 0.35 * Math.sin(v.x * f[0] * 10 + ph[0]) * Math.sin(v.y * f[1] * 10 + ph[1]) + 0.2 * Math.sin(v.z * f[2] * 10 + ph[2]) + rnd(-0.12, 0.12); seen.set(key, k); }
    v.multiplyScalar(k); pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
});
const SHARD_GEO = new THREE.BoxGeometry(0.06, 0.012, 0.035);
function gutGeo() {
  const pts = [new V3()], d = new V3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize();
  for (let i = 0; i < 9; i++) { d.add(new V3(rnd(-0.9, 0.9), rnd(-0.9, 0.9), rnd(-0.9, 0.9))).normalize(); pts.push(pts[i].clone().addScaledVector(d, 0.07)); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, rnd(0.018, 0.026), 7, false);
}

// ============================================================ world
const MW = LEVEL[0].length, MH = LEVEL.length;
const rows = LEVEL.map(r => r.padEnd(MW, '#').slice(0, MW));
const grid = [];             // 0 open, 1-5 wall types, 9 crate, 10 door
const doors = [], doorIdx = new Int16Array(MW * MH).fill(-1);
const WALL_CH = { '#': 1, '%': 2, '=': 3, '&': 4, F: 5 };
const spawn = { player: null, exit: null, enemies: [], pickups: [], lamps: [], reds: [] };
const openCells = [];
for (let y = 0; y < MH; y++) {
  grid.push([]);
  for (let x = 0; x < MW; x++) {
    const ch = rows[y][x];
    let w = WALL_CH[ch] || (ch === 'C' ? 9 : 0);
    if (ch === 'D' || ch === 'u' || ch === 'r') { w = 10; doorIdx[x + y * MW] = doors.length; doors.push({ cx: x, cz: y, lock: ch === 'u' ? 'blue' : ch === 'r' ? 'red' : null }); }
    if (!w && (x === 0 || y === 0 || x === MW - 1 || y === MH - 1)) w = 1;
    grid[y].push(w);
    if (w) continue;
    const wx = x * CELL + CELL / 2, wz = y * CELL + CELL / 2;
    openCells.push([wx, wz]);
    if (ch === 'P') spawn.player = [wx, wz];
    if (ch === 'T') spawn.enemies.push(['thug', wx, wz]);
    if (ch === 'G') spawn.enemies.push(['gunner', wx, wz]);
    if (ch === 'B') spawn.enemies.push(['brute', wx, wz]);
    if (ch === 'h') spawn.pickups.push(['health', wx, wz]);
    if (ch === 's') spawn.pickups.push(['shells', wx, wz]);
    if (ch === 'b') spawn.pickups.push(['shells', wx, wz]);
    if (ch === 'L') spawn.lamps.push([wx, wz]);
    if (ch === 'R') spawn.reds.push([wx, wz]);
    if (ch === 'Y') spawn.pickups.push(['keyBlue', wx, wz]);
    if (ch === 'K') spawn.pickups.push(['keyRed', wx, wz]);
    if (ch === 'X') spawn.exit = [wx, wz];
  }
}
const poles = []; // circular obstacles [x, z, r]
function blocked(x, z) {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  if (cx < 0 || cz < 0 || cx >= MW || cz >= MH) return true;
  const v = grid[cz][cx];
  if (v === 10) return doors[doorIdx[cx + cz * MW]].open < 0.9;
  return v > 0;
}
// can an enemy path through this cell? (closed unlocked doors count: they open them)
function passable(cx, cz) {
  const v = grid[cz][cx];
  if (v === 10) { const d = doors[doorIdx[cx + cz * MW]]; return !d.lock || d.open > 0.5; }
  return v === 0;
}
const ROOF_SET = new Set();
for (const [x0, y0, x1, y1] of ROOFS) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) ROOF_SET.add(x + y * MW);
const indoors = (x, z) => ROOF_SET.has(Math.floor(x / CELL) + Math.floor(z / CELL) * MW);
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
  sky.position.set(MW * CELL / 2, 0, MH * CELL / 2); scene.add(sky);
  const sp = [];
  for (let i = 0; i < 900; i++) { const a = rnd(0, Math.PI * 2), el = Math.asin(rnd(0.08, 1)); sp.push(Math.cos(a) * Math.cos(el) * 280 + MW * CELL / 2, Math.sin(el) * 280, Math.sin(a) * Math.cos(el) * 280 + MH * CELL / 2); }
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
// liquid blood on the floor (GPU sim, see fluid.js)
const fluid = createBloodFluid(renderer, { width: MW * CELL, depth: MH * CELL, solid: (x, z) => { const g = grid[Math.floor(z / CELL)]?.[Math.floor(x / CELL)]; return g === undefined || (g >= 1 && g <= 9); } });
scene.add(fluid.mesh);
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
scene.add(new THREE.HemisphereLight(0x5a6a90, 0x2a1a12, 0.9));
const playerLight = new THREE.PointLight(0xffe2c0, 3.5, 14, 1.4); scene.add(playerLight);
const moon = new THREE.DirectionalLight(0x9aaedc, 0.9);
moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048);
Object.assign(moon.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 1, far: 140 });
moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.03;
scene.add(moon, moon.target);
// Every fixture glows (emissive + bloom); only the nearest few carry a real light,
// re-assigned as the player moves, so the shader's light count never changes.
const LAMPS = [];
const lightPool = Array.from({ length: 12 }, () => { const l = new THREE.PointLight(0xffffff, 0, 14, 1.6); scene.add(l); return l; });
let lightT = 0;
function assignLights() {
  const px = player.x, pz = player.z;
  LAMPS.sort((a, b) => ((a.x - px) ** 2 + (a.z - pz) ** 2) - ((b.x - px) ** 2 + (b.z - pz) ** 2));
  lightPool.forEach((l, i) => {
    const s = LAMPS[i];
    if (!s) { l.intensity = 0; return; }
    l.position.set(s.x, s.y, s.z); l.color.setHex(s.color); l.intensity = s.intensity; l.distance = s.dist;
  });
}
{
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.5, metalness: 0.7 });
  const bulbW = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb060, emissiveIntensity: 4 });
  const bulbR = new THREE.MeshStandardMaterial({ color: 0xff3020, emissive: 0xff1000, emissiveIntensity: 5 });
  const shadeGeo = new THREE.ConeGeometry(0.32, 0.22, 16, 1, true), cable = new THREE.CylinderGeometry(0.01, 0.01, 0.6, 4);
  const bulbGeo = new THREE.SphereGeometry(0.12, 14, 10);
  const pole = (x, z, h, bulb, color, intensity, dist) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, h, 10), poleMat);
    p.position.set(x, h / 2, z); p.castShadow = true; scene.add(p); staticTargets.push(p);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.2), poleMat); arm.position.set(x + 0.2, h, z); scene.add(arm);
    const b = new THREE.Mesh(bulbGeo, bulb); b.position.set(x + 0.35, h - 0.1, z); scene.add(b);
    LAMPS.push({ x: x + 0.35, y: h - 0.3, z, color, intensity, dist });
    poles.push([x, z, 0.12]);
  };
  const hanging = (x, z, bulb, color, intensity, dist) => {
    const c = new THREE.Mesh(cable, poleMat); c.position.set(x, WALL_H - 0.3, z); scene.add(c);
    const sh = new THREE.Mesh(shadeGeo, new THREE.MeshStandardMaterial({ color: 0x2a2e33, metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }));
    sh.position.set(x, WALL_H - 0.65, z); scene.add(sh);
    const b = new THREE.Mesh(bulbGeo, bulb); b.position.set(x, WALL_H - 0.75, z); scene.add(b);
    LAMPS.push({ x, y: WALL_H - 0.9, z, color, intensity, dist });
  };
  for (const [x, z] of spawn.lamps) indoors(x, z) ? hanging(x, z, bulbW, 0xffc890, 26, 15) : pole(x, z, 3.6, bulbW, 0xffb070, 30, 16);
  for (const [x, z] of spawn.reds) indoors(x, z) ? hanging(x, z, bulbR, 0xff2010, 20, 11) : pole(x, z, 2.4, bulbR, 0xff2010, 18, 10);
}
{ // roofs over indoor areas: block the moon, hold ceiling lamps
  const ceil = MAT.metal.clone();
  for (const [x0, y0, x1, y1] of ROOFS) {
    const w = (x1 - x0 + 1) * CELL, d = (y1 - y0 + 1) * CELL;
    const m = ceil.clone();
    for (const k of ['map', 'bumpMap']) { m[k] = ceil[k].clone(); m[k].repeat.set(w / 2, d / 2); m[k].needsUpdate = true; }
    m.color.setRGB(0.55, 0.55, 0.6);
    const r = new THREE.Mesh(new THREE.BoxGeometry(w + CELL, 0.3, d + CELL), m);
    r.position.set(x0 * CELL + w / 2, WALL_H + 0.15, y0 * CELL + d / 2);
    r.castShadow = r.receiveShadow = true; scene.add(r); staticTargets.push(r);
    // beams
    for (let x = x0 * CELL + 4; x < (x1 + 1) * CELL; x += 6) {
      const bm = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.35, d), MAT.metal); bm.position.set(x, WALL_H - 0.17, y0 * CELL + d / 2); scene.add(bm);
    }
  }
}
{ // doors: roll-up shutters
  const c = canvas(256, 512), g = c.getContext('2d');
  for (let y = 0; y < 512; y += 16) { const v = 70 + Math.random() * 12; g.fillStyle = `rgb(${v},${v + 4},${v + 10})`; g.fillRect(0, y, 256, 14); g.fillStyle = '#1c1f24'; g.fillRect(0, y + 14, 256, 2); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, y, 256, 2); }
  for (let x = 0; x < 256; x += 32) { g.fillStyle = '#e0b400'; g.beginPath(); g.moveTo(x, 512); g.lineTo(x + 16, 512); g.lineTo(x + 40, 450); g.lineTo(x + 24, 450); g.fill(); }
  g.fillStyle = '#111'; g.fillRect(0, 448, 256, 3);
  for (let i = 0; i < 20; i++) { g.fillStyle = `rgba(110,50,20,${rnd(0.15, 0.4)})`; g.fillRect(rnd(0, 256), rnd(0, 440), rnd(2, 8), rnd(20, 120)); }
  grain(g, 256, 512, 12);
  const doorTex = tex(c);
  const doorMat = new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.5, metalness: 0.6 });
  const stripe = { blue: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 3 }), red: new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff1010, emissiveIntensity: 3 }) };
  const housing = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.5, metalness: 0.7 });
  for (const d of doors) {
    const x = d.cx * CELL + CELL / 2, z = d.cz * CELL + CELL / 2;
    const w = (cx, cz) => cx >= 0 && cz >= 0 && cx < MW && cz < MH && grid[cz][cx] > 0 && grid[cz][cx] < 10;
    const alongX = w(d.cx - 1, d.cz) && w(d.cx + 1, d.cz);
    const g2 = new THREE.Group(); g2.position.set(x, 0, z); if (!alongX) g2.rotation.y = Math.PI / 2; scene.add(g2);
    const m = new THREE.Mesh(new THREE.BoxGeometry(CELL, WALL_H, 0.22), doorMat);
    m.castShadow = m.receiveShadow = true; m.userData.wall = true; g2.add(m); staticTargets.push(m);
    if (d.lock) for (const zz of [0.115, -0.115]) { const st = new THREE.Mesh(new THREE.BoxGeometry(CELL * 0.9, 0.12, 0.02), stripe[d.lock]); st.position.set(0, 0.4, zz); m.add(st); }
    const hb = new THREE.Mesh(new THREE.BoxGeometry(CELL, 0.4, 0.5), housing); hb.position.y = WALL_H - 0.2; g2.add(hb);
    Object.assign(d, { x, z, mesh: m, open: 0, hold: 0, denyT: 0, baseLock: d.lock });
  }
}
function updateDoors(dt) {
  const p = player;
  for (const d of doors) {
    d.denyT -= dt;
    let want = false;
    const pd = Math.hypot(p.x - d.x, p.z - d.z);
    if (pd < 2.7 && state === 'play') {
      if (!d.lock || p.keys[d.lock]) { want = true; if (d.lock) { feed(`${d.lock === 'blue' ? 'White' : 'Red'} door unlocked`); d.lock = null; } }
      else if (d.denyT <= 0) { d.denyT = 2.5; killMsg(`Need the ${d.lock === 'blue' ? 'white' : 'red'} key`); AUDIO.denied(); }
    }
    if (pd < 1.3) want = true;
    for (const e of enemies) {
      if (e.dead || e.state !== 'chase') continue;
      const ed = Math.abs(e.x - d.x) + Math.abs(e.z - d.z);
      if (ed < 2.4 && (!d.lock || d.open > 0.5)) { want = true; break; }
    }
    if (want) d.hold = 2.5; else d.hold -= dt;
    const target = d.hold > 0 ? 1 : 0;
    if (target === 1 && d.open < 0.02) AUDIO.door();
    if (target === 0 && d.open > 0.98) AUDIO.door();
    d.open = clamp(d.open + clamp(target - d.open, -dt * 1.4, dt * 1.8), 0, 1);
    const h = Math.max(0.04, 1 - d.open);
    d.mesh.scale.y = h; d.mesh.position.y = WALL_H - (WALL_H * h) / 2;
  }
}
// exit pad
const exitPad = new THREE.Group();
if (spawn.exit) {
  const [ex, ez] = spawn.exit;
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1, 0.12, 32), new THREE.MeshStandardMaterial({ color: 0x202020, emissive: 0xffffff, emissiveIntensity: 1.0, metalness: 0.6, roughness: 0.3 }));
  pad.position.y = 0.06; exitPad.add(pad);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 6, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0xff1010, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = 3; exitPad.add(beam);
  exitPad.position.set(ex, 0, ez); scene.add(exitPad);
  LAMPS.push({ x: ex, y: 1.5, z: ez, color: 0xff2020, intensity: 20, dist: 12 });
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
// a corpse bleeds out: volume flows into the floor sim under its chest
const pools = [];
function growPool(x, z, max, e) { pools.push({ x, z, e, t: 16, rate: max * 0.045 }); }
function updatePools(dt) {
  const c = new V3();
  for (let i = pools.length - 1; i >= 0; i--) {
    const p = pools[i]; p.t -= dt;
    if (p.t <= 0) { pools.splice(i, 1); continue; }
    let x = p.x, z = p.z;
    if (p.e && !p.e.exploded && p.e.chest.parent) { p.e.chest.getWorldPosition(c); if (c.y < 0.6) { x = c.x; z = c.z; } else continue; }
    fluid.spill(x + rnd(-0.15, 0.15), z + rnd(-0.15, 0.15), p.rate * dt * Math.min(1, p.t / 6), 0.2);
  }
}

const PMAX = 9000;
const pGeo = new THREE.IcosahedronGeometry(1, 1);
const pMat = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0, emissive: 0x2a0000, envMapIntensity: 0.15 });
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
// kind 0: liquid droplet (stretches along its velocity, lands as liquid), 2: fine mist
function blood(pos, dir, n, speed, spread = 0.6) {
  for (let i = 0; i < n; i++) {
    const sp = speed * rnd(0.3, 1), big = Math.random() < 0.12;
    particle(pos.x, pos.y, pos.z,
      (dir.x + rnd(-spread, spread)) * sp, (dir.y + rnd(-spread, spread) + 0.3) * sp, (dir.z + rnd(-spread, spread)) * sp,
      big ? rnd(0.022, 0.034) : rnd(0.007, 0.02), 3, 0, pick(BLOOD_COLS));
  }
  // atomised spray around fast impacts
  const m = Math.min(40, Math.round(n * 0.5 * Math.min(1, speed / 4)));
  for (let i = 0; i < m; i++) {
    const sp = speed * rnd(0.4, 1.3);
    particle(pos.x, pos.y, pos.z, (dir.x + rnd(-1, 1)) * sp, (dir.y + rnd(-0.6, 1)) * sp, (dir.z + rnd(-1, 1)) * sp, rnd(0.004, 0.008), rnd(0.25, 0.6), 2, pick(BLOOD_COLS));
  }
}
function drop(x, y, z, s = 0.012) { particle(x, y, z, rnd(-0.1, 0.1), 0, rnd(-0.1, 0.1), s, 3, 0, pick(BLOOD_COLS)); }
function dust(pos, normal, n) {
  for (let i = 0; i < n; i++) particle(pos.x, pos.y, pos.z, normal.x * rnd(0.5, 2) + rnd(-1, 1), normal.y * rnd(0.5, 2) + rnd(0, 1.5), normal.z * rnd(0.5, 2) + rnd(-1, 1),
    rnd(0.01, 0.025), rnd(0.3, 0.7), 1, tmpC.setHSL(0.08, 0.1, rnd(0.3, 0.55)));
  for (let i = 0; i < 3; i++) particle(pos.x, pos.y, pos.z, normal.x * 4 + rnd(-2, 2), rnd(0, 3), normal.z * 4 + rnd(-2, 2), 0.008, 0.2, 1, tmpC.setRGB(4, 3, 1));
}
const pm = pMesh.instanceMatrix.array;
const dropVol = s => 0.0012 * (s / 0.014) ** 2.4;
// blood running down walls: decals that grow downward from where a drop hit
const DRIP_TEX = (() => {
  const c = canvas(32, 256), g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256); grd.addColorStop(0, 'rgba(110,0,0,.95)'); grd.addColorStop(1, 'rgba(70,0,0,.9)');
  g.fillStyle = grd; g.beginPath(); g.moveTo(10, 0); g.lineTo(22, 0); g.lineTo(19, 236); g.lineTo(13, 236); g.fill();
  blob(g, 16, 238, 8, 'rgba(80,0,0,.95)'); blob(g, 14, 234, 2.5, 'rgba(200,60,60,.6)');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const DRIP_MAT = new THREE.MeshStandardMaterial({ map: DRIP_TEX, transparent: true, depthWrite: false, roughness: 0.08, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
const DRIP_GEO = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0);
const wallDrips = [];
function wallDrip(pos, n) {
  let d;
  if (wallDrips.length < 80) { d = new THREE.Mesh(DRIP_GEO, DRIP_MAT); scene.add(d); }
  else { d = wallDrips.shift().m; }
  d.visible = true; d.position.copy(pos).addScaledVector(n, 0.014); d.lookAt(d.position.clone().add(n));
  const w = rnd(0.025, 0.05); d.scale.set(w, 0.01, 1);
  wallDrips.push({ m: d, len: 0.01, max: Math.min(pos.y - 0.02, rnd(0.3, 1.8)), v: rnd(0.25, 0.6), x: pos.x - n.x * 0.05, z: pos.z - n.z * 0.05 });
}
function updateDrips(dt) {
  for (const d of wallDrips) {
    if (d.len >= d.max) continue;
    d.len = Math.min(d.max, d.len + d.v * dt); d.v *= 1 - 0.35 * dt; if (d.v < 0.03) d.max = d.len;
    d.m.scale.y = d.len;
    if (d.len >= d.max && d.max > d.m.position.y - 0.1) fluid.spill(d.x, d.z, 0.004, 0.06);
  }
}
let splatBudget = 0;
function updateParticles(dt) {
  splatBudget = 12;
  for (let i = 0; i < PMAX; i++) {
    const o = i * 16;
    if (P.life[i] <= 0) { if (pm[o + 15] !== 0) pm.fill(0, o, o + 16); continue; }
    P.life[i] -= dt;
    const kd = P.k[i];
    P.vy[i] -= (kd === 0 ? 9.8 : kd === 2 ? 2 : 6) * dt;
    if (kd === 2) { const f = 1 - Math.min(0.9, 4 * dt); P.vx[i] *= f; P.vy[i] *= f; P.vz[i] *= f; }
    else if (kd === 0) { const f = 1 - 0.25 * dt; P.vx[i] *= f; P.vz[i] *= f; }
    let nx = P.x[i] + P.vx[i] * dt, nz = P.z[i] + P.vz[i] * dt, ny = P.y[i] + P.vy[i] * dt;
    if (ny < WALL_H && blocked(nx, nz)) {
      if (kd === 0 && splatBudget > 0 && Math.random() < 0.35) {
        splatBudget--;
        const pos = new V3(P.x[i], Math.max(0.05, ny), P.z[i]), n = new V3();
        if (blocked(nx, P.z[i])) { const c = Math.floor(nx / CELL); pos.x = P.vx[i] > 0 ? c * CELL : (c + 1) * CELL; n.set(-Math.sign(P.vx[i]), 0, 0); }
        else { const c = Math.floor(nz / CELL); pos.z = P.vz[i] > 0 ? c * CELL : (c + 1) * CELL; n.set(0, 0, -Math.sign(P.vz[i])); }
        if (grid[Math.floor(nz / CELL)]?.[Math.floor(nx / CELL)] < 9) {
          addDecal(pick(SPLAT_MATS), pos, n, rnd(0.15, 0.45));
          if (pos.y > 0.3 && Math.random() < 0.5) wallDrip(pos, n);
        }
      }
      // liquid that hits a wall runs down it into the pool at its foot
      if (kd === 0) fluid.spill(P.x[i] - Math.sign(P.vx[i]) * 0.05, P.z[i] - Math.sign(P.vz[i]) * 0.05, dropVol(P.s[i]) * 0.6, 0.08);
      P.life[i] = 0; continue;
    }
    if (ny <= 0) {
      if (kd === 0) {
        fluid.spill(nx, nz, dropVol(P.s[i]), 0.05 + P.s[i] * 3);
        // fast drops splash: a crown of tiny secondary droplets
        if (P.vy[i] < -4 && P.s[i] > 0.012 && Math.random() < 0.3)
          for (let k = 0; k < 3; k++) particle(nx, 0.01, nz, rnd(-1, 1), rnd(0.6, 1.4), rnd(-1, 1), P.s[i] * 0.4, 0.5, 0, BLOOD_COLS[0]);
      }
      P.life[i] = 0; continue;
    }
    P.x[i] = nx; P.y[i] = ny; P.z[i] = nz;
    let s = P.s[i];
    if (kd === 2) s *= Math.min(1, P.life[i] * 3);
    const vx = P.vx[i], vy = P.vy[i], vz = P.vz[i], sp = Math.hypot(vx, vy, vz);
    if (kd !== 1 && sp > 0.5) {
      // stretch the droplet along its motion: d = velocity dir, u/w perpendicular
      const dx = vx / sp, dy = vy / sp, dz = vz / sp, len = Math.max(s, Math.min(s * 7, sp * 0.011));
      let ux = dz, uz = -dx, ul = Math.hypot(ux, uz); if (ul < 1e-3) { ux = 1; uz = 0; ul = 1; } ux /= ul; uz /= ul;
      const wx = dy * uz, wy = dz * ux - dx * uz, wz = -dy * ux;
      pm[o] = ux * s; pm[o + 1] = 0; pm[o + 2] = uz * s; pm[o + 3] = 0;
      pm[o + 4] = dx * len; pm[o + 5] = dy * len; pm[o + 6] = dz * len; pm[o + 7] = 0;
      pm[o + 8] = wx * s; pm[o + 9] = wy * s; pm[o + 10] = wz * s; pm[o + 11] = 0;
    } else {
      pm[o] = s; pm[o + 1] = pm[o + 2] = pm[o + 3] = pm[o + 4] = 0; pm[o + 5] = s; pm[o + 6] = pm[o + 7] = pm[o + 8] = pm[o + 9] = 0; pm[o + 10] = s; pm[o + 11] = 0;
    }
    pm[o + 12] = nx; pm[o + 13] = ny; pm[o + 14] = nz; pm[o + 15] = 1;
  }
  pMesh.instanceMatrix.needsUpdate = true;
  if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
}

// flying body parts & gore chunks
const pieces = [];
function guts(pos, dir, n, force) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(gutGeo(), GUT_MAT); m.castShadow = true; m.position.copy(pos); dyn.add(m);
    pieces.push({ o: m, v: new V3(dir.x * force * rnd(0.3, 1) + rnd(-1.5, 1.5), rnd(1.5, 4.5), dir.z * force * rnd(0.3, 1) + rnd(-1.5, 1.5)), av: new V3(rnd(-6, 6), rnd(-6, 6), rnd(-6, 6)), r: 0.03, rest: false, bleed: 1.2, smear: 1 });
    if (pieces.length > 160) { const old = pieces.shift(); dyn.remove(old.o); }
  }
}
// guts hanging out of a cut, attached to the body
function hangGuts(parent, at) {
  for (let i = 0; i < 3; i++) {
    const pts = [new V3()]; let d = new V3(rnd(-0.3, 0.3), 1, rnd(-0.3, 0.3)).normalize();
    for (let k = 0; k < 8; k++) { d = d.add(new V3(rnd(-0.6, 0.6), rnd(-0.2, 0.4), rnd(-0.6, 0.6))).normalize(); pts.push(pts[k].clone().addScaledVector(d, 0.06)); }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, rnd(0.016, 0.024), 7, false), GUT_MAT);
    m.position.copy(at); m.scale.setScalar(1 / parent.getWorldScale(new V3()).x); parent.add(m);
  }
}
function launch(obj, v) {
  obj.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new V3()), size = box.getSize(new V3());
  const holder = new THREE.Group(); holder.position.copy(c); dyn.add(holder); holder.updateMatrixWorld(); holder.attach(obj);
  // severed body parts can be eaten for health: the bigger the piece, the more it heals
  const food = clamp(Math.round(Math.max(size.x, size.y, size.z) * 28), 8, 35);
  pieces.push({ o: holder, v, av: new V3(rnd(-12, 12), rnd(-12, 12), rnd(-12, 12)), r: clamp(Math.min(size.x, size.y, size.z) / 2, 0.04, 0.25), rest: false, bleed: 1, food });
  if (pieces.length > 160) { const old = pieces.shift(); dyn.remove(old.o); }
}
function chunk(pos, dir, n, force, kind = 'meat') {
  for (let i = 0; i < n; i++) {
    const roll = Math.random();
    const isShard = kind === 'skull' ? roll < 0.5 : roll < 0.12;
    const geo = isShard ? SHARD_GEO : pick(CHUNK_GEOS);
    const mat = isShard ? BONE_MAT : kind === 'skull' ? (roll < 0.8 ? BRAIN_MAT : pick(MEAT_MATS)) : roll < 0.2 ? FAT_MAT : pick(MEAT_MATS);
    const m = new THREE.Mesh(geo, mat);
    if (isShard) m.scale.set(rnd(0.6, 1.6), 1, rnd(0.6, 1.4)); else m.scale.set(rnd(0.6, 1.8), rnd(0.5, 1.2), rnd(0.6, 1.6));
    m.castShadow = true;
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
    if (p.bleed > 0) { p.bleed -= dt; if (Math.random() < 0.7) drop(o.position.x, o.position.y, o.position.z, rnd(0.008, 0.016)); }
    if (o.position.y < p.r) {
      o.position.y = p.r;
      if (p.v.y < -2.5) {
        p.v.y *= -0.3; p.v.x *= 0.55; p.v.z *= 0.55; p.av.multiplyScalar(0.5);
        fluid.spill(o.position.x, o.position.z, 0.02, 0.12);
        blood(new V3(o.position.x, 0.03, o.position.z), new V3(p.v.x * 0.1, 0.5, p.v.z * 0.1), 4, 1.5, 0.8);
        if (thudT <= 0) { AUDIO.splat(); thudT = 0.08; }
      } else if (Math.hypot(p.v.x, p.v.z) > 0.4) {
        // sliding along the floor: friction, and a wet smear behind it
        p.v.x *= 1 - 3 * dt; p.v.z *= 1 - 3 * dt; p.v.y = 0;
        fluid.spill(o.position.x, o.position.z, 0.012 * dt * 60 * (p.smear || 0.5), 0.07);
      } else { p.rest = true; fluid.spill(o.position.x, o.position.z, 0.035, 0.14); }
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
    b.ph = (b.ph ?? Math.random()) + dt * (b.hr || 1.6);           // heart rate, beats per second
    const beat = Math.pow(Math.max(0, Math.sin(b.ph * Math.PI * 2)), 4); // sharp systolic pulse
    const fade = Math.min(1, b.t / 1.5), pulse = b.rate > 30 ? 0.15 + 0.85 * beat : 1;
    const n = Math.round(b.rate * dt * fade * pulse * 1.4 + Math.random() * 0.6);
    if (n > 0) blood(wp, dir, n, b.force * (0.5 + 0.5 * pulse) * (0.6 + 0.4 * fade), 0.18);
  }
}

// screen blood: liquid drops on the lens (js/screenblood.js)
function screenSplat(n) {
  // n is how bloody the hit was: a few big impacts plus scaled-down ones
  const impacts = Math.max(1, Math.round(n / 3));
  for (let i = 0; i < impacts; i++) lensBlood.splat(n <= 1 ? rnd(0.35, 0.6) : rnd(0.7, 1.25));
}
function drawSplats(dt) { lensBlood.update(dt); }

// ============================================================ humans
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

// ============================================================ game state
let player, enemies = [], pickups = [];
let state = 'title', kills = 0, score = 0, combo = 0, comboT = 0, runTime = 0;
let shake = 0, hurt = 0, kick = 0;
const WEAPONS = [
  { name: 'Chainsaw', key: 'saw' },
  { name: 'Shotgun', key: 'shotgun', ammo: 'shells' },
];

const STATS = {
  thug:   { hp: 60,  limb: [35, 45], speed: [3.8, 4.6] },
  gunner: { hp: 45,  limb: [30, 40], speed: [2.6, 3.1] },
  brute:  { hp: 190, limb: [80, 95], speed: [2.9, 3.3] },
};
function spawnEnemy(type, x, z, chase) {
  const st = STATS[type];
  const e = { type, x, z, hp: st.hp, limb: { armL: st.limb[0], armR: st.limb[0], legL: st.limb[1], legR: st.limb[1] }, lost: {}, wounds: [],
    state: chase ? 'chase' : 'idle', cd: rnd(0.5, 1.5), pain: 0, painPart: 'torso', atkT: 0, flashT: 0, hitFlash: 0, seed: rnd(0, 100),
    walk: Math.random() * 6, yaw: rnd(0, 7), dead: false, deathT: 0, fallDir: -1, sdir: Math.random() < 0.5 ? 1 : -1, sT: rnd(1, 3),
    speed: rnd(st.speed[0], st.speed[1]), mouthOpen: 0 };
  buildHuman(e);
  if (type === 'gunner') {
    const fl = new THREE.Sprite(flashMat()); fl.scale.set(0.45, 0.45, 0.45); fl.position.set(0, 0.03, 0.24); fl.visible = false;
    fl.userData.enemy = e; fl.userData.part = 'armR'; e.wpnGroup.add(fl); e.flashSprite = fl;
  }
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
  } else if (kind === 'keyBlue' || kind === 'keyRed') {
    const col = kind === 'keyBlue' ? 0xffffff : 0xff2020;
    mesh(new THREE.BoxGeometry(0.32, 0.2, 0.025), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 2.5, roughness: 0.3 }), g);
    mesh(new THREE.BoxGeometry(0.1, 0.07, 0.03), new THREE.MeshStandardMaterial({ color: 0xd0a030, metalness: 1, roughness: 0.2 }), g, -0.08, 0.03, 0);
    g.scale.setScalar(1.4);
  } else {
    mesh(new THREE.BoxGeometry(0.34, 0.22, 0.2), new THREE.MeshStandardMaterial({ color: 0x3e4a2a, roughness: 0.6 }), g);
    mesh(new THREE.BoxGeometry(0.2, 0.05, 0.12), new THREE.MeshStandardMaterial({ color: 0xd0a030, metalness: 0.9, roughness: 0.3, emissive: 0x403000 }), g, 0, 0.13, 0);
  }
  g.position.set(x, 0.45, z); dyn.add(g);
  pickups.push({ kind, x, z, g, t: Math.random() * 6 });
}

function reset() {
  for (let i = dyn.children.length - 1; i >= 0; i--) dyn.remove(dyn.children[i]);
  enemies = []; pickups = []; pieces.length = 0; bleeders.length = 0; visited.clear(); pools.length = 0; lensBlood.clear();
  for (const d of decals) d.visible = false;
  for (const d of wallDrips) { d.m.visible = false; d.len = d.max = 0; }
  P.life.fill(0); fluid.clear();
  const [px, pz] = spawn.player;
  if (player && player.eating) vm.remove(player.eating.hold);
  player = { x: px, z: pz, yaw: -Math.PI / 2, pitch: 0, hp: 100, bobT: 0, moving: 0, wpn: 0, cd: 0, animT: 9, ammo: { shells: 30 },
    sawing: false, sawTick: 0, sawHit: 0, punchSide: 0, switchT: 0, blood: 0, dead: false, swayX: 0, swayY: 0, keys: {} };
  for (const d of doors) { d.lock = d.baseLock; d.open = 0; d.hold = 0; d.mesh.scale.y = 1; d.mesh.position.y = WALL_H / 2; }
  for (const [t, x, z] of spawn.enemies) spawnEnemy(t, x, z, false);
  for (const [k, x, z] of spawn.pickups) makePickup(k, x, z);
  kills = 0; score = 0; combo = 0; runTime = 0; hurt = 0; shake = 0; lightT = 0;
  showWeapon(0);
}

function finishLevel() {
  state = 'done';
  const total = enemies.length, bonus = kills === total ? 5000 : 0;
  score += bonus + Math.max(0, Math.round(3000 - runTime * 5));
  const t = `${Math.floor(runTime / 60)}:${String(Math.floor(runTime % 60)).padStart(2, '0')}`;
  $('doneStats').innerHTML = `<div><b>${kills}</b> / ${total}<span>kills</span></div><div><b>${t}</b><span>time</span></div><div><b>${score.toLocaleString()}</b><span>score</span></div>` +
    (bonus ? '<p>Massacre bonus +5,000</p>' : '');
  $('done').hidden = false; $('hud').hidden = true;
  document.exitPointerLock?.(); AUDIO.saw(false, false); AUDIO.wave();
}

// ============================================================ combat
const ray = new THREE.Raycaster();
function aliveRoots() { return enemies.filter(e => !e.dead).map(e => e.root); }
function camDir(sx = 0, sy = 0) { return new V3(sx, sy, -1).normalize().applyQuaternion(camera.quaternion); }
function shoot(dir, far, corpses) {
  ray.set(camera.position, dir); ray.far = far; ray.camera = camera;
  const roots = corpses ? enemies.filter(e => !e.exploded && e.root.visible).map(e => e.root) : aliveRoots();
  const hits = ray.intersectObjects([...staticTargets, ...roots], true);
  for (const h of hits) { if (h.object.isSprite) continue; return h; }
  return null;
}
function impact(h, dir) {
  const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : dir.clone().negate();
  if (h.object.userData.ground) n.set(0, 1, 0);
  addDecal(HOLE_MAT, h.point, n, rnd(0.07, 0.11));
  dust(h.point, n, 6);
}

function flashEnemy(e) { e.hitFlash = 0.08; for (const m of e.mats) m.emissive.setRGB(0.12, 0, 0); }
function bloodyClothes(e, amt) { e.topMat.color.lerp(new THREE.Color(0x6a0808), amt); }
function addWound(e, h) {
  if (!h.obj || !h.obj.parent) return;
  const w = new THREE.Mesh(GORE_GEO.wound, Math.random() < 0.5 ? BLOOD_MAT : GORE_MATS[0]);
  const s = rnd(0.018, 0.032) / e.scale; w.scale.set(s, s, s * 0.5);
  const wp_ = segOf(e, h.obj) || h.obj.parent; wp_.add(w); w.position.copy(wp_.worldToLocal(h.point.clone()));
  w.lookAt(h.obj.parent.localToWorld(w.position.clone().multiplyScalar(2)));
  w.userData.enemy = e; w.userData.part = h.part;
  e.wounds.push(w); if (e.wounds.length > 30) { const o = e.wounds.shift(); o.parent && o.parent.remove(o); }
  // a little blood runs down from the wound
  bleeders.push({ obj: w, dir: new V3(0, 0, 1), t: 2.5, rate: 8, force: 0.4 });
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
    if (weapon !== 'shotgun' && Math.random() < 0.25) addWound(e, h);
    blood(h.point, dir, weapon === 'saw' ? 16 : 14, rnd(2.5, 6));
    blood(h.point, dir.clone().negate(), 5, 2);
  }
  e.hp -= total;
  flashEnemy(e); bloodyClothes(e, Math.min(0.25, total / 200));
  const mainPart = Object.entries(partCount).sort((a, b) => b[1] - a[1])[0][0];
  e.painPart = mainPart; e.mouthOpen = 1;
  if (e.hp <= 0) return killEnemy(e, weapon, mainPart, dir, dist, total);
  // dismember limbs that are shot to pieces
  for (const part of ['armL', 'armR', 'legL', 'legR']) {
    if (e.limb[part] <= 0 && !e.lost[part]) {
      dismember(e, part, dir, 4);
      if (part.startsWith('leg')) return killEnemy(e, weapon, part, dir, dist, total, true);
      killMsg(pick(['Disarmed!', 'Limb gone!', 'Armless!']));
    }
  }
  if (weapon === 'saw') { e.pain = 0.12; e.atkT = 0; }
  else if (Math.random() < (e.type === 'brute' ? 0.3 : 0.7)) { e.pain = 0.3; e.atkT = 0; if (Math.random() < 0.85) { const r = Math.random(); r < 0.5 ? AUDIO.agony() : r < 0.75 ? AUDIO.scream() : AUDIO.groan(); } }
  const kb = e.type === 'brute' ? 0.002 : 0.006; move(e, dir.x * total * kb, dir.z * total * kb, E_RAD);
}

// ---- the screaming: the death itself, the others nearby, the dying on the floor, and echoes through the building
function deathScreams(e, part) {
  const p = player;
  if (part === 'head') { AUDIO.dying(0.7, rnd(0.2, 0.5)); e.throes = 0; }   // no head: only the throat gurgles
  else {
    AUDIO.agony(1, 0, rnd(0.9, 1.05));                        // the death scream
    AUDIO.dying(0.85, rnd(0.5, 1.1));                         // then the gurgle
    // most of them don't die straight away: they lie there moaning, choking and whimpering
    e.throes = Math.random() < 0.8 ? rnd(8, 18) : 0; e.throeT = rnd(1.6, 3);
  }
  // anyone close enough to see it screams too
  for (const o of enemies) {
    if (o === e || o.dead) continue;
    const od = Math.hypot(o.x - e.x, o.z - e.z);
    if (od < 14 && Math.random() < 0.45) AUDIO.agony(clamp(1.2 / (1 + Math.hypot(o.x - p.x, o.z - p.z) / 4), 0.15, 0.8), rnd(0.25, 1.2), rnd(1.02, 1.15));
  }
  if (Math.random() < 0.4) setTimeout(() => AUDIO.farScream(), rnd(1500, 3500));
}

function pivotOf(e, part) {
  return { head: e.neck, armL: e.armL.sh, armR: e.armR.sh, legL: e.legL.hp, legR: e.legR.hp, torso: e.torso }[part];
}
function dismember(e, part, dir, force) {
  const obj = pivotOf(e, part);
  if (!obj || e.lost[part] || !obj.parent) return;
  e.lost[part] = true;
  if (part === 'torso') { e.lost.head = e.lost.armL = e.lost.armR = true; }
  const stump = new THREE.Mesh(GORE_GEO.stump, BLOOD_MAT); stump.position.copy(obj.position); obj.parent.add(stump);
  const bone = new THREE.Mesh(GORE_GEO.bone, BONE_MAT); bone.position.y = 0.04; stump.add(bone);
  const outDir = part === 'head' || part === 'torso' ? new V3(0, 1, 0) : part.startsWith('arm') ? new V3(Math.sign(obj.position.x), 0, 0) : new V3(0, -1, 0);
  bleeders.push({ obj: stump, dir: outDir, t: part === 'head' || part === 'torso' ? 6 : 4.5, rate: 90, force: part === 'head' ? 4.5 : 3.2 });
  const s2 = new THREE.Mesh(GORE_GEO.stump, BLOOD_MAT); obj.add(s2);
  const bone2 = new THREE.Mesh(GORE_GEO.bone, BONE_MAT); bone2.position.y = 0.04; s2.add(bone2);
  bleeders.push({ obj: s2, dir: new V3(0, 1, 0), t: 2.5, rate: 25, force: 1.2 });
  const v = new V3(dir.x * force * rnd(0.6, 1.2) + rnd(-1, 1), rnd(2.5, 5), dir.z * force * rnd(0.6, 1.2) + rnd(-1, 1));
  launch(obj, v);
  if (part === 'armR' && e.type === 'gunner') e.type = 'thug';
}

function killEnemy(e, weapon, part, dir, dist, dmg, alreadyLeg, mode, gash) {
  e.dead = true; e.deathT = 0; e.pain = 0; e.atkT = 0; kills++;
  deathScreams(e, part);
  combo = comboT > 0 ? combo + 1 : 1; comboT = 3;
  score += 100 * combo;
  if (combo > 1) feed(`${combo}x combo +${100 * combo}`);
  e.fallDir = Math.random() < 0.7 ? -1 : 1;
  const chest = new V3(); e.chest.getWorldPosition(chest); chest.y += 0.3;
  const away = dir.clone().setY(0).normalize();
  let msg = null;
  if (weapon === 'saw') {
    AUDIO.gore(); screenSplat(dist < 2.5 ? 6 : 2);
    if (mode === 'decap') { msg = pick(['Head sawn off!', 'Decapitated!']); blood(chest, UP, 80, 5, 0.5); }
    else if (mode === 'leg') msg = 'Leg sawn off!';
    else if (mode === 'gut') {
      // belly opened: guts slide out of the gash and hang, the rest spills on the floor
      const g = gash && gash.g.parent ? gash.g : null;
      if (g) { const at = g.position.clone(); hangGuts(g.parent, at); }
      guts(chest, away.clone().negate(), 3, 1.5); chunk(chest, away.clone().negate(), 8, 2);
      blood(chest, away.clone().negate().add(UP), 160, 5, 1); fluid.spill(e.x, e.z, 0.2, 0.5);
      msg = pick(['Gutted!', 'Opened up!', 'Disembowelled!']);
    } else { blood(chest, UP, 60, 4); msg = pick(['Bled out!', 'Carved up!']); }
  } else if (weapon === 'shotgun' && (dist < 1.4 || dmg > 280)) {
    AUDIO.gore();
    for (const p of ['head', 'armL', 'armR']) dismember(e, p, away, 7);
    dismember(e, 'torso', away, 5);
    for (const p of ['legL', 'legR']) if (!e.lost[p]) dismember(e, p, away, 4);
    e.root.visible = false; e.exploded = true;
    chunk(chest, away, 24, 6); chunk(chest.clone().setY(chest.y + 0.4), away, 8, 6, 'skull'); guts(chest, away, 4, 5);
    blood(chest, away, 380, 8, 1.2); fluid.spill(e.x + away.x, e.z + away.z, 0.35, 0.7);
    if (dist < 3) screenSplat(12);
    msg = pick(['Splattered!', 'Gibbed!', 'Pulped!']);
  } else if (weapon === 'shotgun' && dist < 4 && part !== 'torso') {
    // the part that took most of the blast comes off
    AUDIO.gore();
    if (part === 'head') { const hp = new V3(); e.head.getWorldPosition(hp); e.neck.visible = false; e.lost.head = true; chunk(hp, away, 14, 5, 'skull'); blood(hp, away, 220, 8, 0.7);
      const stump = new THREE.Mesh(GORE_GEO.stump, BLOOD_MAT); stump.position.copy(e.neck.position); e.torso.add(stump);
      bleeders.push({ obj: stump, dir: new V3(0, 1, 0), t: 6, rate: 110, force: 4.5 }); msg = pick(['Head blown off!', 'Skull pulped!']); }
    else { dismember(e, part, away, 7); blood(chest, away, 120, 6); msg = pick(['Limb blown off!', 'Shredded!']); }
    if (dist < 2.5) screenSplat(6);
  } else if (part === 'head') {
    AUDIO.gore();
    const hp = new V3(); e.head.getWorldPosition(hp);
    e.neck.visible = false; e.lost.head = true;
    chunk(hp, away, 14, 4, 'skull'); blood(hp, away, 220, 7, 0.9);
    const stump = new THREE.Mesh(GORE_GEO.stump, BLOOD_MAT); stump.position.copy(e.neck.position); e.torso.add(stump);
    bleeders.push({ obj: stump, dir: new V3(0, 1, 0), t: 6, rate: 110, force: 4.5 });
    msg = pick(['Headshot!', 'Head popped!', 'Brains out!']);
  } else {
    AUDIO.splat();
    blood(chest, away, 110, 4.5); blood(chest, away.clone().negate(), 40, 2.5);
    if (alreadyLeg) msg = 'Legged!';
  }
  if (!e.exploded) {
    const back = new V3(Math.sin(e.yaw), 0, Math.cos(e.yaw)).multiplyScalar(e.fallDir * -0.9);
    growPool(e.x + back.x, e.z + back.z, e.type === 'brute' ? 3 : rnd(1.6, 2.4), e);
  } else { growPool(e.x, e.z, 3); fluid.spill(e.x, e.z, 0.3, 0.6); }
  if (!e.exploded) startRagdoll(e, away, part, weapon);
  if (msg) killMsg(msg);
}

// ---- ragdolls: the body goes limp and falls under physics; it can still be shot, cut and kicked
function startRagdoll(e, away, part, weapon) {
  const rd = e.rag = makeRagdoll(e, free);
  rd.onHit = (pt, speed, name) => {
    if (thudT <= 0) { AUDIO.splat(); thudT = 0.1; }
    if (speed > 3.5) { blood(new V3(pt.x, 0.04, pt.z), new V3(0, 0.6, 0), Math.round(speed * 1.5), 1.6, 0.8); fluid.spill(pt.x, pt.z, 0.015 * speed, 0.15); }
    if (name === 'headTop' && speed > 5) { AUDIO.crunch(); shake = Math.max(shake, 0.05); }
  };
  const fwd = ragPoint(rd, 'front').clone().sub(ragPoint(rd, 'pelvis')).setY(0).normalize();
  const side = new V3(-fwd.z, 0, fwd.x);
  const chest = ragPoint(rd, 'neck').clone().lerp(ragPoint(rd, 'pelvis'), 0.35);
  // knees buckle, the upper body is knocked away from the hit, with a little twist
  ragImpulse(rd, ragPoint(rd, 'knL'), fwd.clone().multiplyScalar(rnd(1, 1.8)), 0.05);
  ragImpulse(rd, ragPoint(rd, 'knR'), fwd.clone().multiplyScalar(rnd(1, 1.8)), 0.05);
  const k = weapon === 'saw' ? 0.8 : 1.8;
  ragImpulse(rd, chest, away.clone().multiplyScalar(k).add(side.clone().multiplyScalar(rnd(-0.6, 0.6))).setY(0.2), 0.7);
  if (part === 'head') ragImpulse(rd, ragPoint(rd, 'neck'), away.clone().multiplyScalar(2.5), 0.2);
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

// ---- wounds: shotgun pellet holes and blast cavities, fixed to the body part they hit
const HOLE_CORE = new THREE.MeshStandardMaterial({ color: 0x0c0000, roughness: 0.25 });
const RING_GEO = new THREE.TorusGeometry(1, 0.42, 6, 12);
const CORE_GEO = new THREE.SphereGeometry(1, 10, 8);
function attachAt(e, obj, point, normal, mesh) {
  const parent = segOf(e, obj) || obj.parent; if (!parent) return null;
  mesh.userData.woundRoot = true;
  parent.add(mesh); mesh.position.copy(parent.worldToLocal(point.clone().addScaledVector(normal, -0.004)));
  const ws = parent.getWorldScale(new V3()).x; mesh.scale.multiplyScalar(1 / ws);
  mesh.lookAt(point.clone().add(normal));
  mesh.traverse(m => { m.userData.enemy = e; m.userData.part = obj.userData.part; });
  e.wounds.push(mesh); if (e.wounds.length > 70) { const o = e.wounds.shift(); o.parent && o.parent.remove(o); }
  return mesh;
}
function addHole(e, h, size) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(CORE_GEO, HOLE_CORE); core.scale.set(size, size, size * 0.6); g.add(core);
  const ring = new THREE.Mesh(RING_GEO, pick(MEAT_MATS)); ring.scale.set(size * 1.25, size * 1.25, size * 0.9); g.add(ring);
  g.scale.setScalar(1);
  attachAt(e, h.obj, h.point, h.normal, g);
  bleeders.push({ obj: core, dir: new V3(0, 0, 1), t: rnd(2, 5), rate: 6, force: 0.35 });
}
// a big ragged crater from a point-blank blast: torn flesh, bone showing
function addCavity(e, h, size) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(CORE_GEO, HOLE_CORE); core.scale.set(size, size * 0.8, size * 0.7); g.add(core);
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2 + rnd(-0.3, 0.3), m = new THREE.Mesh(pick(CHUNK_GEOS), pick(MEAT_MATS));
    m.position.set(Math.cos(a) * size * 0.95, Math.sin(a) * size * 0.8, rnd(-0.01, 0.01)); m.scale.setScalar(size * rnd(4, 7)); g.add(m);
  }
  if (h.part === 'torso' || h.part === 'head') for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(GORE_GEO.bone, BONE_MAT); b.rotation.z = Math.PI / 2 + rnd(-0.3, 0.3); b.position.set(rnd(-0.3, 0.3) * size, (i - 1) * size * 0.45, -size * 0.2); b.scale.set(0.7, size * 9, 0.7); g.add(b);
  }
  attachAt(e, h.obj, h.point, h.normal, g);
  bleeders.push({ obj: core, dir: new V3(0, 0, 1), t: 6, rate: 70, force: 1.6, hr: 1.8 });
}

// ---- shotgun: every pellet leaves a hole; close blasts crater, blow parts off, throw the body
function shotgunHit(e, hits, dir, dist) {
  const wasDead = e.dead, close = dist < 3.2;
  const byPart = {};
  for (const h of hits) {
    (byPart[h.part] ||= []).push(h);
    addHole(e, h, close ? rnd(0.016, 0.024) : rnd(0.01, 0.016));
    // exit spray: blood and bits blown out the far side, onto whatever is behind
    blood(h.point, h.pdir, close ? 14 : 6, close ? 9 : 6, 0.25);
    blood(h.point, h.pdir.clone().negate(), 3, 2, 0.6);
  }
  if (close) {
    const [part, hs] = Object.entries(byPart).sort((a, b) => b[1].length - a[1].length)[0];
    if (hs.length >= 3) {
      const c = hs[0];
      addCavity(e, c, Math.min(0.09, 0.035 + hs.length * 0.008));
      chunk(c.point.clone().addScaledVector(dir, 0.25), dir, 3 + hs.length, 6);
      blood(c.point, dir, 60, 10, 0.35);
      fluid.spill(e.x + dir.x * 1.5, e.z + dir.z * 1.5, 0.08, 0.5);
    }
  }
  if (wasDead) { // shooting a ragdoll: every pellet shoves the part it hits
    if (e.rag) pelletPush(e, hits, dir, close ? 2.4 : 1.2);
    AUDIO.splat(); return;
  }
  damageEnemy(e, hits, 'shotgun', dir, dist);
  if (e.dead && !e.exploded && e.rag) pelletPush(e, hits, dir, close ? 1.8 : 0.8);
}
function pelletPush(e, hits, dir, k) {
  for (const h of hits) {
    if (e.lost[h.part]) continue;
    ragImpulse(e.rag, h.point, dir.clone().multiplyScalar(k * rnd(0.7, 1.3)).add(new V3(0, 0.6 * k, 0)), 0.3);
  }
}

// ---- chainsaw: the blade bites into whatever part it is held against and digs in
const GASH_MAT = new THREE.MeshStandardMaterial({ color: 0x2a0000, roughness: 0.2, emissive: 0x0a0000 });
const TOUGH = { head: 0.6, armL: 0.5, armR: 0.5, legL: 0.65, legR: 0.65, torso: 1.2 }; // seconds to cut through
// ---- slicing: a body segment is cut in two along a plane across its bone, exactly where the blade went through
function bonesOf(e) {
  return e.bones ||= new Set([e.hips, e.torso, e.neck, e.headG, e.armL.sh, e.armL.el, e.armL.hand, e.armR.sh, e.armR.el, e.armR.hand, e.legL.hp, e.legL.kn, e.legR.hp, e.legR.kn]);
}
function segOf(e, obj) { const B = bonesOf(e); let o = obj; while (o && !B.has(o)) o = o.parent; return o; }
const clips = [];
function clipMesh(m, localPlane) {
  m.material = m.material.clone();
  const wp = new THREE.Plane(); m.material.clippingPlanes = [wp]; m.material.clipShadows = true;
  m.material.side = THREE.DoubleSide; // the inside of the cut limb shows dark, not see-through
  clips.push({ m, local: localPlane, wp });
}
function updateClips() {
  for (let i = clips.length - 1; i >= 0; i--) {
    const c = clips[i];
    if (!c.m.parent || i < clips.length - 400) { clips.splice(i, 1); continue; }
    c.m.parent.updateWorldMatrix(true, false);
    c.wp.copy(c.local).applyMatrix4(c.m.parent.matrixWorld);
  }
}
const CAP_GEO = new THREE.CylinderGeometry(1, 1, 1, 18);
function cutCap(parent, x, y, z, r, sign, bone) {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  const flesh = new THREE.Mesh(CAP_GEO, pick(MEAT_MATS)); flesh.scale.set(r, 0.006, r); g.add(flesh);
  const rim = new THREE.Mesh(CAP_GEO, BLOOD_MAT); rim.scale.set(r * 0.75, 0.008, r * 0.75); rim.position.y = sign * 0.001; g.add(rim);
  if (bone) { const b = new THREE.Mesh(CAP_GEO, BONE_MAT); b.scale.set(r * 0.28, 0.012, r * 0.28); g.add(b); }
  return g;
}
// cut segment S at world point `at`. `sign` is the direction (in S's local Y) of the far side.
// The far side's pieces move to a new group (moveFar=true), or the near side's do (moveFar=false).
function sliceSegment(e, S, at, sign, moveFar = true) {
  S.updateWorldMatrix(true, true);
  const pl = S.worldToLocal(at.clone()), yc = pl.y;
  const N = new THREE.Group(); N.position.copy(S.position); N.quaternion.copy(S.quaternion); N.scale.copy(S.scale);
  S.parent.add(N); N.updateMatrixWorld();
  const farPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(new V3(0, sign, 0), new V3(0, yc, 0));
  const nearPlane = farPlane.clone().negate();
  const keepPlane = moveFar ? nearPlane : farPlane, movePlane = moveFar ? farPlane : nearPlane;
  const isFar = y => (y - yc) * sign > 0;
  let r = 0, cx = 0, cz = 0;
  const box = new THREE.Box3();
  for (const c of [...S.children]) {
    if (c === N) continue;
    if (c.isMesh && !c.userData.woundRoot && c.geometry) {
      if (!c.geometry.boundingBox) c.geometry.computeBoundingBox();
      box.copy(c.geometry.boundingBox).applyMatrix4(c.matrix);
      const far = isFar(box.min.y) && isFar(box.max.y), near = !isFar(box.min.y) && !isFar(box.max.y);
      if (far || near) { if (far === moveFar) N.add(c); continue; }
      // straddles the cut: split into two clipped copies
      const sz = box.getSize(new V3()), cen = box.getCenter(new V3());
      if (Math.max(sz.x, sz.z) / 2 > r) { r = Math.max(sz.x, sz.z) / 2; cx = cen.x; cz = cen.z; }
      // three's clone() deep-copies userData through JSON, which can't hold the enemy reference
      const saved = []; c.traverse(o => { saved.push([o, o.userData]); o.userData = {}; });
      const twin = c.clone(); for (const [o, u] of saved) o.userData = u;
      twin.traverse(o => { o.userData = { enemy: e, part: c.userData.part }; }); N.add(twin);
      clipMesh(c, keepPlane); clipMesh(twin, movePlane);
    } else if (isFar(c.position.y) === moveFar) N.add(c);
  }
  if (r === 0) r = 0.05;
  r *= 0.97;
  const boneIn = S !== e.headG;
  const capKeep = cutCap(S, cx, yc - (moveFar ? sign : -sign) * 0.002, cz, r, moveFar ? -sign : sign, boneIn);
  const capMove = cutCap(N, cx, yc + (moveFar ? sign : -sign) * 0.002, cz, r, moveFar ? sign : -sign, boneIn);
  N.traverse(o => { if (o.isMesh) { o.userData.enemy = e; } });
  bonesOf(e).add(N);
  const big = r > 0.07;
  bleeders.push({ obj: capKeep, dir: new V3(0, moveFar ? sign : -sign, 0), t: big ? 7 : 5, rate: big ? 90 : 50, force: big ? 3 : 2.2 });
  bleeders.push({ obj: capMove, dir: new V3(0, moveFar ? -sign : sign, 0), t: 4, rate: big ? 60 : 25, force: 1.6 });
  return { group: N, hangAt: big ? new V3(cx, yc, cz) : null };
}
// saw a limb or head off at the blade and throw the cut-off piece
function sawOff(e, S, at, away) {
  const pivots = { [e.neck.uuid]: 'head', [e.armL.sh.uuid]: 'armL', [e.armR.sh.uuid]: 'armR', [e.legL.hp.uuid]: 'legL', [e.legR.hp.uuid]: 'legR' };
  const up = S === e.neck || S === e.headG || S === e.torso || S === e.hips;
  if (S === e.hips || S === e.torso) return; // torso cuts are handled by the gut / halve code
  const { group } = sliceSegment(e, S, at, up ? 1 : -1, true);
  if (pivots[S.uuid]) e.lost[pivots[S.uuid]] = true;
  launch(group, new V3(away.x * 2 + rnd(-1, 1), rnd(1.5, 3), away.z * 2 + rnd(-1, 1)));
}

function sawTarget() {
  for (const [sx, sy] of [[0, 0], [0.05, 0], [-0.05, 0], [0, -0.06], [0, 0.05]]) {
    const dir = camDir(sx, sy), h = shoot(dir, 2.15, true);
    if (h && h.object.userData.enemy) {
      const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : dir.clone().negate();
      return { e: h.object.userData.enemy, part: h.object.userData.part, point: h.point, dir, obj: h.object, normal: n };
    }
  }
  return null;
}
function newGash(e, h) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(CORE_GEO, GASH_MAT); g.add(core);
  const lipA = new THREE.Mesh(CORE_GEO, pick(MEAT_MATS)), lipB = new THREE.Mesh(CORE_GEO, pick(MEAT_MATS)); g.add(lipA, lipB);
  attachAt(e, h.obj, h.point, h.normal, g);
  g.rotation.z += rnd(-0.25, 0.25);
  const gash = { g, core, lipA, lipB, depth: 0, extras: 0, local: g.position.clone() };
  sizeGash(gash);
  return gash;
}
function sizeGash(c) {
  const d = Math.min(1.6, c.depth), len = 0.035 + d * 0.07, w = 0.008 + d * 0.016;
  c.core.scale.set(len, w, 0.01 + d * 0.05);
  c.lipA.scale.set(len * 1.05, w * 0.55, 0.012 + d * 0.02); c.lipA.position.y = w * 0.95;
  c.lipB.scale.set(len * 1.05, w * 0.55, 0.012 + d * 0.02); c.lipB.position.y = -w * 0.95;
}
function sawTick(dt) {
  const p = player, h = sawTarget();
  if (!h) { p.cut = null; return; }
  const e = h.e, part = h.part, wasDead = e.dead;
  if (e.lost[part] || (part === 'torso' && e.lost.torso)) return;
  // continue the current gash if the blade is still on the same spot, otherwise open a new one
  let c = p.cut;
  if (c && c.e === e && c.part === part && c.gash.g.parent) {
    const lp = c.gash.g.parent.worldToLocal(h.point.clone());
    if (lp.distanceTo(c.gash.local) * c.gash.g.parent.getWorldScale(new V3()).x > 0.14) { c.gash = newGash(e, h); c.gash.depth = c.depth * 0.5; }
  } else { c = p.cut = { e, part, depth: e.cutDepth?.[part] || 0, gash: newGash(e, h) }; }
  const tough = TOUGH[part] * (e.type === 'brute' ? 1.4 : 1) * (wasDead ? 0.7 : 1);
  c.depth += dt / tough; c.gash.depth = Math.max(c.gash.depth, c.depth); sizeGash(c.gash);
  (e.cutDepth ||= {})[part] = c.depth;
  // bone and ribs start to show as the blade goes deeper
  if (c.depth > 0.45 && c.gash.extras < (part === 'torso' ? 3 : 1)) {
    AUDIO.crunch();
    const b = new THREE.Mesh(GORE_GEO.bone, BONE_MAT); b.rotation.z = Math.PI / 2; b.position.set(0, (c.gash.extras - 1) * 0.012, -0.01); b.scale.set(0.5, 0.6, 0.5); c.gash.g.add(b); c.gash.extras++;
  }
  // blood and meat thrown back along the chain, toward you
  const back = h.dir.clone().negate();
  const side = new V3(-back.z, 0, back.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1);
  blood(h.point, side.add(back.clone().multiplyScalar(0.35)).add(new V3(0, 0.4, 0)), 9, rnd(2.5, 4.5), 0.5);
  blood(h.point, new V3(rnd(-1, 1), -0.3, rnd(-1, 1)), 5, 1.5, 0.4);
  if (Math.random() < 0.25) chunk(h.point, back, 1, 2.5);
  if (Math.random() < 0.18) screenSplat(1);
  if (wasDead && e.throes > 0 && Math.random() < 0.08) AUDIO.agony(0.9, 0, 0.9);
  if (wasDead && e.rag) ragImpulse(e.rag, h.point, new V3(rnd(-1, 1), rnd(0.3, 1.4), rnd(-1, 1)).multiplyScalar(0.7).addScaledVector(h.dir, 0.25), 0.25);
  p.sawHit = 0.12; p.blood = Math.min(1, p.blood + 0.04); shake = Math.max(shake, 0.22);
  if (!wasDead) {
    // pinned on the blade: can't fight back, thrashes and screams
    if (e.state === 'idle') e.state = 'chase';
    e.pain = 0.2; e.sawed = 0.2; e.atkT = 0; e.painPart = part; e.mouthOpen = 1;
    e.hp -= dt * 30; bloodyClothes(e, 0.012);
    if (Math.random() < 0.15) (Math.random() < 0.55 ? AUDIO.agony(1) : AUDIO.scream());
    move(p, (e.x - p.x) * 0.01, (e.z - p.z) * 0.01, P_RAD);
  }
  // cut through
  if (c.depth >= 1 && part !== 'torso') {
    const away = h.dir.clone().setY(0).normalize();
    const S = segOf(e, h.obj);
    c.gash.g.removeFromParent();
    sawOff(e, S, h.point, away); AUDIO.gore(); blood(h.point, back, 50, 5, 0.8);
    if (wasDead) tutorial.event('sawCorpse');
    e.cutDepth[part] = 0;
    if (!wasDead) {
      if (part === 'head') killEnemy(e, 'saw', 'head', away, 1.5, 999, false, 'decap');
      else if (part.startsWith('leg')) killEnemy(e, 'saw', part, away, 1.5, 999, true, 'leg');
      else { killMsg(pick(['Arm sawn off!', 'Disarmed!'])); AUDIO.scream(); e.pain = 0.6; if (part === 'armR' && e.type === 'gunner') e.type = 'thug'; }
    } else if (part === 'head') killMsg(pick(['Head sawn off!', 'Skull sawn open!']));
    p.cut = null; return;
  }
  if (part === 'torso') {
    if (!wasDead && (c.depth >= 1 || e.hp <= 0)) killEnemy(e, 'saw', 'torso', h.dir.clone().setY(0).normalize(), 1.5, 999, false, 'gut', c.gash);
    else if (wasDead && c.depth >= 1.4 && !e.halved) {
      c.gash.g.removeFromParent();
      halveCorpse(e, h.dir.clone().setY(0).normalize(), segOf(e, h.obj) === e.torso ? h.point : null);
      killMsg('Sawn in half!'); p.cut = null;
    }
  } else if (!wasDead && e.hp <= 0) killEnemy(e, 'saw', part, h.dir.clone().setY(0).normalize(), 1.5, 999, false, 'bleed');
}

// cut a corpse straight through the torso (at `at`, or mid-chest); both halves stay ragdolls
function halveCorpse(e, away, at) {
  e.halved = true; tutorial.event('sawCorpse'); AUDIO.gore();
  if (!at) at = e.torso.localToWorld(new V3(0, 0.08, 0));
  const lower = sliceSegment(e, e.torso, at, 1, false);
  lower.hangAt && hangGuts(lower.group, lower.hangAt);
  if (e.rag) { ragSplit(e.rag); ragImpulse(e.rag, ragPoint(e.rag, 'neck'), away.clone().multiplyScalar(1.5).setY(1.2), 0.5); }
  else launch(e.torso, new V3(away.x * 2, 3, away.z * 2));
  blood(at, UP, 120, 5, 1);
}

function meleeTarget(range) {
  for (const [sx, sy] of [[0, 0], [0.08, 0], [-0.08, 0], [0, -0.1], [0, 0.08]]) {
    const dir = camDir(sx, sy), h = shoot(dir, range);
    if (h && h.object.userData.enemy) return { e: h.object.userData.enemy, part: h.object.userData.part, point: h.point, dir, obj: h.object };
  }
  const fwd = new V3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  let best = null, bd = range + 0.3;
  for (const e of enemies) {
    if (e.dead) continue;
    const v = new V3(e.x - player.x, 0, e.z - player.z), d = v.length();
    if (d < bd && v.normalize().dot(fwd) > 0.7) { best = e; bd = d; }
  }
  if (!best) return null;
  const point = new V3(); best.chest.getWorldPosition(point); point.y += 0.3;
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
const W_BASE = { saw: [0.3, -0.4, -0.6], shotgun: [0.17, -0.27, -0.5] };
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
  if (p.eating) { const k = Math.min(1, p.eating.t / 0.2, (EAT_T - p.eating.t) / 0.2); g.position.y -= 0.7 * Math.max(0, k); }
  if (key === 'saw') { g.rotation.y = 0.22; g.rotation.x = 0.12; }
  if (key === 'saw') {
    // judders hard and bogs down while biting into a body
    const j = p.sawHit > 0 ? 0.02 : p.sawing ? 0.008 : 0.003;
    W.saw.body.position.set(rnd(-j, j), rnd(-j, j), 0);
    if (p.sawing) { g.position.z -= 0.1; g.position.y += 0.06; g.rotation.x = 0.2; }
    if (p.sawHit > 0) { g.position.z -= 0.08 + (p.cut ? Math.min(0.12, p.cut.depth * 0.08) : 0); g.rotation.z = rnd(-0.04, 0.04); }
    W.saw.chainTex.offset.x -= dt * (p.sawHit > 0 ? 6 : p.sawing ? 14 : 2);
    W.saw.steel.color.setRGB(0.66, 0.69, 0.72).lerp(new THREE.Color(0x500000), p.blood * 0.8);
    W.saw.chainMat.color.setRGB(1, 1, 1).lerp(new THREE.Color(0x700000), p.blood);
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
  updateEating(dt);
  if (p.eating) { AUDIO.saw(w.key === 'saw', false); p.cut = null; return; }
  if (p.switchT > 0) { p.switchT -= dt; AUDIO.saw(w.key === 'saw', false); return; }
  const firing = mouseDown || keys.Space || keys.ControlLeft;
  if (w.key === 'saw') {
    if (firing) {
      p.sawing = true; p.sawTick -= dt; shake = Math.max(shake, 0.05);
      if (p.sawTick <= 0) { p.sawTick = 0.05; sawTick(0.05); }
    } else p.cut = null;
    AUDIO.saw(true, p.sawHit > 0);
    return;
  }
  AUDIO.saw(false, false);
  if (!firing || p.cd > 0) return;
  if (w.key === 'shotgun') {
    if (p.ammo.shells <= 0) { p.cd = 0.3; AUDIO.swing(); return; }
    p.ammo.shells--; p.cd = 0.9; p.animT = 0; kick = 0.07; shake = Math.max(shake, 0.35); muzzle(); AUDIO.shotgun();
    setTimeout(() => AUDIO.pump(), 380);
    const per = new Map();
    for (let i = 0; i < 12; i++) {
      // pellets: tighter core, wider fringe
      const r0 = Math.random() < 0.6 ? 0.035 : 0.075, a = rnd(0, 7), q = Math.sqrt(Math.random()) * r0;
      const dir = camDir(Math.cos(a) * q, Math.sin(a) * q * 0.85), h = shoot(dir, 50, true);
      if (!h) continue;
      const e = h.object.userData.enemy;
      if (e) {
        if (!per.has(e)) per.set(e, { hits: [], dir: camDir(), d: h.distance });
        const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : dir.clone().negate();
        per.get(e).hits.push({ part: h.object.userData.part, dmg: rnd(10, 15) * (h.distance < 4 ? 1.25 : h.distance > 12 ? 0.6 : 1), point: h.point, obj: h.object, normal: n, pdir: dir });
      } else impact(h, dir);
    }
    for (const [e, r] of per) shotgunHit(e, r.hits, r.dir, r.d);
  }
}
function muzzle() { flashLight.intensity = 60; vmFlash.intensity = 8; }

// ============================================================ update
const keys = {};
let mouseDown = false, locked = false, noLock = false, everLocked = false, lockFails = 0, resumeWanted = false;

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
    k.t += dt; k.g.rotation.y = k.t * 1.5; if (Math.abs(k.x - p.x) + Math.abs(k.z - p.z) > 60) continue; k.g.position.y = 0.45 + Math.sin(k.t * 3) * 0.08;
    if (Math.hypot(k.x - p.x, k.z - p.z) > 1) continue;
    if (k.kind === 'health') { if (p.hp >= 100) continue; p.hp = Math.min(100, p.hp + 25); feed('+25 health'); }
    if (k.kind === 'shells') { p.ammo.shells += 10; feed('+10 shells'); }
    if (k.kind === 'keyBlue') { p.keys.blue = true; killMsg('White key'); }
    if (k.kind === 'keyRed') { p.keys.red = true; killMsg('Red key'); }
    dyn.remove(k.g); pickups.splice(i, 1); AUDIO.pickup();
  }
  // the nearest severed body part within reach can be eaten
  p.eat = null; let best = 1.6;
  for (const pc of pieces) {
    if (!pc.food || !pc.o.parent) continue;
    const o = pc.o.position, d = Math.hypot(o.x - p.x, o.z - p.z);
    if (d < best && o.y < 1.3) { best = d; p.eat = pc; }
  }
  if (p.eat && keys.KeyE && !p.eatHeld && !p.eating && !p.dead) eatPiece(p.eat);
  p.eatHeld = !!keys.KeyE;
}
// ---- eating: the piece is lifted to the mouth in the viewmodel, bitten three times, chewed and swallowed
const EAT_T = 1.9, BITES = [0.5, 0.85, 1.2];
function safeClone(obj) {
  const saved = []; obj.traverse(o => { saved.push([o, o.userData]); o.userData = {}; });
  const c = obj.clone(); for (const [o, u] of saved) o.userData = u;
  return c;
}
function eatPiece(pc) {
  const p = player;
  if (p.eating) return;
  pieces.splice(pieces.indexOf(pc), 1); dyn.remove(pc.o); p.eat = null;
  // a copy of the actual body part, in the hands
  const food = safeClone(pc.o);
  food.position.set(0, 0, 0); food.quaternion.identity(); food.updateMatrixWorld(true);
  const biteWorld = new THREE.Plane(); // everything past the bite line is gone
  const origs = [], copies = [];
  pc.o.traverse(o => origs.push(o)); food.traverse(o => copies.push(o));
  // the enemy's weapon (bat, knife, pistol) stays on the floor
  let owner = null; pc.o.traverse(o => { if (o.userData.enemy) owner = o.userData.enemy; });
  const drop = [];
  copies.forEach((o, i) => { if (owner && origs[i] === owner.wpnGroup) drop.push(o); });
  for (const o of drop) o.removeFromParent();
  copies.forEach((o, i) => {
    if (!o.isMesh || !o.parent) return;
    o.castShadow = false; o.material = o.material.clone();
    const cl = clips.find(c => c.m === origs[i]), planes = [biteWorld];
    if (cl) { const wp = new THREE.Plane(); planes.push(wp); clips.push({ m: o, local: cl.local, wp }); }
    o.material.clippingPlanes = planes; o.material.side = THREE.DoubleSide;
  });
  const box = new THREE.Box3().setFromObject(food), size = box.getSize(new V3()), cen = box.getCenter(new V3());
  const inner = new THREE.Group(); inner.add(food); food.position.sub(cen);
  // long axis along X; X+ is the end that gets eaten
  let thick;
  if (size.y >= size.x && size.y >= size.z) { inner.rotation.z = -Math.PI / 2; thick = Math.min(size.x, size.z); }
  else if (size.z >= size.x) { inner.rotation.y = Math.PI / 2; thick = Math.min(size.x, size.y); }
  else thick = Math.min(size.y, size.z);
  const long = Math.max(size.x, size.y, size.z), k = 0.27 / long;
  const pivot = new THREE.Group(); pivot.add(inner); pivot.scale.setScalar(k);
  const hold = new THREE.Group(); hold.add(pivot); vm.add(hold);
  const L = vmArm(hold, -1); L.position.set(-0.07, -0.05, 0.07); L.rotation.set(0.15, -0.2, 0.6);
  const R = vmArm(hold, 1); R.position.set(0.05, -0.06, 0.09); R.rotation.set(0.15, 0.25, -0.6);
  // the bitten face: torn flesh with bone, kept on the bite line
  const cap = new THREE.Group(); cap.rotation.z = -Math.PI / 2; pivot.add(cap); cap.visible = false;
  const r = Math.min(thick / 2 * 0.8, 0.075);
  cutCap(cap, 0, 0, 0, r, 1, true);
  for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(pick(CHUNK_GEOS), pick(MEAT_MATS)); const a = i / 6 * 6.28; m.position.set(Math.cos(a) * r * 0.85, 0.01, Math.sin(a) * r * 0.85); m.scale.setScalar(r * 4); cap.add(m); }
  p.eating = { t: 0, hold, pivot, cap, biteWorld, long, bites: 0, heal: pc.food, healed: 0 };
  tutorial.event('eat');
  AUDIO.squelch();
}
function updateEating(dt) {
  const p = player, e = p.eating; if (!e) return;
  const t0 = e.t; e.t += dt;
  // lift to the mouth, hold there, then drop away
  const up = Math.min(1, e.t / 0.35), down = Math.max(0, (e.t - (EAT_T - 0.35)) / 0.35);
  const lift = up * up * (3 - 2 * up) * (1 - down);
  let lunge = 0, tear = 0;
  for (const b of BITES) {
    const d = e.t - b;
    if (d > -0.12 && d < 0) lunge = Math.max(lunge, 1 + d / 0.12);           // pushed into the mouth
    if (d >= 0 && d < 0.22) { lunge = Math.max(lunge, 1 - d / 0.22); tear = Math.sin(d / 0.22 * Math.PI); } // ripped away
    if (t0 < b && e.t >= b) {
      // the bite: meat torn off, sound, blood everywhere
      e.bites++; AUDIO.bite(); AUDIO.squelch(); if (e.bites === 1) setTimeout(() => AUDIO.chew(), 260);
      const hp = Math.round(e.heal / BITES.length); p.hp = Math.min(100, p.hp + hp); e.healed += hp;
      e.cap.visible = true;
      p.blood = Math.min(1, p.blood + 0.25); shake = Math.max(shake, 0.1);
      lensBlood.splat(rnd(0.5, 0.9), rnd(0.35, 0.65), rnd(0.62, 0.85));
      const mouth = new V3(p.x, EYE - 0.2, p.z).addScaledVector(camDir(0, 0), 0.35);
      blood(mouth, new V3(0, -1, 0), 30, 2.2, 0.6); fluid.spill(p.x, p.z, 0.03, 0.25);
    }
  }
  if (t0 < 1.45 && e.t >= 1.45) AUDIO.gulp();
  if (t0 < 1.0 && e.t >= 1.0) AUDIO.chew();
  // each bite takes a fifth of the piece off its near end
  const line = e.long / 2 - e.long * 0.2 * e.bites;
  e.cap.position.x = line + 0.002;
  e.hold.position.set(0.0, -0.62 + lift * 0.5 + tear * 0.02, -0.58 + lift * 0.08 + lunge * 0.12);
  e.hold.rotation.set(0.25 - lunge * 0.1 + tear * 0.2, -0.75 + tear * 0.15, 0.35 + tear * 0.25 * (e.bites % 2 ? 1 : -1));
  e.hold.updateMatrixWorld(true);
  e.biteWorld.setFromNormalAndCoplanarPoint(new V3(-1, 0, 0), new V3(line, 0, 0)).applyMatrix4(e.pivot.matrixWorld);
  p.chew = e.t > 0.5 && e.t < 1.5 ? Math.sin(e.t * 22) * 0.012 : 0;
  if (e.t >= EAT_T) {
    vm.remove(e.hold); p.eating = null; p.chew = 0; p.switchT = 0.3;
    if (e.healed < e.heal) p.hp = Math.min(100, p.hp + e.heal - e.healed);
    feed(`Ate it. +${e.heal} health`);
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
      if (nx < 0 || nz < 0 || nx >= MW || nz >= MH || !passable(nx, nz)) continue;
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
    if (nx < 0 || nz < 0 || nx >= MW || nz >= MH || !passable(nx, nz)) continue;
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
  const pvx = p.lx === undefined ? 0 : (p.x - p.lx) / Math.max(dt, 1e-3), pvz = p.lz === undefined ? 0 : (p.z - p.lz) / Math.max(dt, 1e-3);
  p.lx = p.x; p.lz = p.z;
  flowT -= dt; if (flowT <= 0) { computeFlow(); flowT = 0.35; }
  for (const e of enemies) {
    if (e.hitFlash > 0) { e.hitFlash -= dt; if (e.hitFlash <= 0) for (const m of e.mats) m.emissive.setRGB(0, 0, 0); }
    if (e.flashSprite) e.flashSprite.visible = e.flashT > 0;
    e.flashT -= dt;
    const dx = p.x - e.x, dz = p.z - e.z, dist = Math.hypot(dx, dz);
    e.root.visible = !e.exploded && dist < 46;
    if (e.dead) {
      if (e.throes > 0) {
        e.throes -= dt; e.throeT -= dt;
        if (e.exploded || e.lost.head) e.throes = 0;
        else if (e.throeT <= 0) { e.throeT = rnd(1.3, 3.2); const v = clamp(1.1 / (1 + dist / 3.5), 0, 0.75); if (v > 0.05) AUDIO.throes(v); }
      }
      if (!e.root.visible || !e.rag) continue;
      if (dist < 2 && (pvx || pvz) && ragShove(e.rag, p.x, p.z, P_RAD, pvx, pvz) && Math.random() < 0.05) fluid.spill(e.x, e.z, 0.01, 0.2);
      updateRagdoll(e.rag, dt); continue;
    }
    if (e.state === 'idle' && dist > 40) continue;
    e.cd -= dt;
    const sees = dist < 26 && los(e.x, e.z, p.x, p.z);
    if (e.state === 'idle') {
      animate(e, dt, 0);
      if (dist < 5 || (sees && dist < 20)) { e.state = 'chase'; AUDIO.alert(); }
      continue;
    }
    const face = Math.atan2(dx, dz);
    let dy = face - e.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); e.yaw += dy * Math.min(1, dt * 10);
    e.root.rotation.y = e.yaw;
    if (e.pain > 0) {
      e.pain -= dt; animate(e, dt, 0);
      if (e.sawed > 0) { e.sawed -= dt; e.root.rotation.y += rnd(-0.15, 0.15); e.root.position.x = e.x + rnd(-0.03, 0.03); e.root.position.z = e.z + rnd(-0.03, 0.03);
        if (!e.lost.armL) e.armL.sh.rotation.x = -1.2 + rnd(-0.6, 0.6); if (!e.lost.armR) e.armR.sh.rotation.x = -1.4 + rnd(-0.6, 0.6); if (!e.lost.head) e.neck.rotation.x = -0.5 + rnd(-0.2, 0.2); }
      continue;
    }
    if (p.dead) { animate(e, dt, 0); continue; }
    if (e.atkT > 0) {
      e.atkT -= dt;
      if (e.atkT <= 0) {
        if (e.type !== 'gunner') { if (dist < 2.2) { damagePlayer(e.type === 'brute' ? rnd(20, 30) : rnd(9, 15)); AUDIO.punch(true); if (e.type === 'brute') shake = Math.max(shake, 0.5); } else AUDIO.swing(); }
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
    if (e.type !== 'gunner' && dist < 1.8 && e.cd <= 0) { const w = e.type === 'brute' ? 0.7 : 0.45; e.atkT = w; e.atkDur = w; e.cd = e.type === 'brute' ? 1.6 : 1.1; e.mouthOpen = 1; if (e.type === 'brute') AUDIO.alert(); AUDIO.swing(); animate(e, dt, 0); continue; }
    if (e.type === 'gunner' && sees && dist < 24 && e.cd <= 0 && Math.random() < dt * 1.6) { e.atkT = 0.5; e.atkDur = 0.5; e.cd = rnd(1, 2); animate(e, dt, 0); continue; }
    let vx, vz;
    if (sees) {
      e.sT -= dt; if (e.sT <= 0) { e.sT = rnd(0.8, 2.5); e.sdir = -e.sdir; }
      const nx = dx / dist, nz = dz / dist, str = e.type === 'gunner' ? 1.0 : 0.25;
      vx = nx - nz * e.sdir * str; vz = nz + nx * e.sdir * str;
      if (e.type === 'gunner' && dist < 6) { vx = -nx - nz * e.sdir; vz = -nz + nx * e.sdir; }
      if (e.type !== 'gunner' && dist < 1.4) vx = vz = 0;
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
  const L = e.lost;
  e.walk += dt * speed * 2.1 / e.scale;
  const amt = Math.min(1, speed / 3), run = e.type === 'thug' ? amt : amt * 0.5;
  const s = Math.sin(e.walk), c = Math.cos(e.walk), t = performance.now() / 1000 + e.seed;
  const breathe = Math.sin(t * 2.2) * (1 - amt);
  e.mouthOpen = Math.max(0, e.mouthOpen - dt * 2);
  if (e.mouth) e.mouth.scale.y = 0.15 + e.mouthOpen * 1.1;
  if (!L.legL) { e.legL.hp.rotation.set(-s * 0.75 * amt - 0.1 * run, 0, 0); e.legL.kn.rotation.x = (Math.max(0, s) * 1.2 + 0.15) * amt + 0.05; }
  if (!L.legR) { e.legR.hp.rotation.set(s * 0.75 * amt - 0.1 * run, 0, 0); e.legR.kn.rotation.x = (Math.max(0, -s) * 1.2 + 0.15) * amt + 0.05; }
  e.hips.position.y = 0.95 - 0.04 * run + Math.abs(c) * 0.05 * amt;
  e.hips.rotation.set(0, s * 0.12 * amt, c * 0.03 * amt);
  if (!L.torso) {
    e.torso.rotation.set(0.2 * run + 0.02 * breathe, -s * 0.2 * amt, 0);
    e.chest.scale.y = 1 + breathe * 0.012;
  }
  const swing = 0.7 * amt;
  if (!L.armL) { e.armL.sh.rotation.set(s * swing, 0, -0.12 - 0.04 * breathe); e.armL.el.rotation.x = -0.25 - 0.9 * run; }
  if (!L.armR) { e.armR.sh.rotation.set(-s * swing, 0, 0.12 + 0.04 * breathe); e.armR.el.rotation.x = -0.25 - 0.9 * run; }
  if (e.type === 'gunner' && !L.armR) { e.armR.sh.rotation.x = -0.35; e.armR.el.rotation.x = -1.0; }
  if (e.type === 'brute' && !L.armR) { e.armR.el.rotation.x = -0.6 - 0.5 * run; }
  if (!L.head) e.neck.rotation.set(-0.12 * run + Math.sin(t * 1.3) * 0.03, Math.sin(t * 0.7) * 0.15 * (1 - amt), 0);
  if (e.atkT > 0) {
    const k = 1 - e.atkT / e.atkDur;
    if (e.type !== 'gunner') {
      const lift = e.type === 'brute' ? -3.0 : -2.7;
      if (!L.armR) {
        if (k < 0.65) { const w = k / 0.65; e.armR.sh.rotation.set(lift * w, 0, 0.35 * w); e.armR.el.rotation.x = -1.3 * w; }
        else { const w = (k - 0.65) / 0.35; e.armR.sh.rotation.set(lift + (2.4 - lift * 0.1) * w, 0, 0.35 - 0.7 * w); e.armR.el.rotation.x = -1.3 + 1.1 * w; }
      }
      if (!L.torso) {
        if (k < 0.65) e.torso.rotation.set(-0.15 * k, 0.45 * k / 0.65, 0);
        else { const w = (k - 0.65) / 0.35; e.torso.rotation.set(0.35 * w, 0.45 - 1.0 * w, 0); }
      }
    } else if (!L.armR) { e.armR.sh.rotation.set(-Math.PI / 2, 0, 0); e.armR.el.rotation.x = 0; }
  } else if (e.flashT > 0 && !L.armR) { e.armR.sh.rotation.set(-Math.PI / 2 - 0.3, 0, 0); e.armR.el.rotation.x = 0; }
  if (e.pain > 0) {
    const p = e.painPart;
    if (p === 'head' && !L.head) e.neck.rotation.x = -0.7;
    else if (p.startsWith('arm') && !L[p]) e[p].sh.rotation.set(-1.4, 0, p === 'armL' ? -0.6 : 0.6);
    else if (p.startsWith('leg') && !L[p]) { e[p].kn.rotation.x = 0.9; e.hips.position.y -= 0.08; }
    else if (!L.torso) { e.torso.rotation.x = -0.4; }
    if (!L.armL && p !== 'armL') e.armL.sh.rotation.x = -0.6;
  }
}
function updateFx(dt) {
  updateParticles(dt); updatePieces(dt); updateBleeders(dt); updatePools(dt); updateDrips(dt);
  // wounded enemies leave a dripping trail
  for (const e of enemies) {
    if (e.dead || !e.wounds.length || !e.root.visible) continue;
    if (Math.random() < Math.min(8, e.wounds.length * 1.2) * dt) { const w = pick(e.wounds); if (w.parent) { const p = w.getWorldPosition(new V3()); drop(p.x, p.y, p.z); } }
  }
  fluid.step(dt);
  flashLight.intensity *= Math.pow(0.0005, dt); vmFlash.intensity *= Math.pow(0.0005, dt);
  shake = Math.max(0, shake - dt * 1.5); hurt = Math.max(0, hurt - dt * 1.1); kick *= Math.pow(0.002, dt);
  comboT -= dt;
}

// ============================================================ HUD
const hud = { hp: $('hp'), hpbar: $('hpbar'), ammo: $('ammo'), wname: $('wname'), score: $('score'), kills: $('kills'), wave: $('wave'), left: $('left'), slots: $('slots'), vig: $('vig'), killmsg: $('killmsg'), feed: $('feed'), hint: $('hint') };
let lastHud = '', frames = 0;
function updateHud() {
  const p = player, w = WEAPONS[p.wpn], alive = enemies.filter(e => !e.dead).length;
  const sig = [Math.ceil(p.hp), w.name, w.ammo ? p.ammo[w.ammo] : '∞', score, kills, alive, locked, noLock, p.keys.blue, p.keys.red, p.eat ? p.eat.food : 0].join('|');
  hud.vig.style.opacity = Math.min(1, hurt + (p.hp < 30 ? 0.35 + Math.sin(performance.now() / 150) * 0.1 : 0));
  if (sig === lastHud) return; lastHud = sig;
  hud.hp.textContent = Math.ceil(p.hp); hud.hpbar.style.width = p.hp + '%';
  hud.ammo.textContent = w.ammo ? p.ammo[w.ammo] : '∞'; hud.wname.textContent = w.name;
  hud.score.textContent = score.toLocaleString(); hud.kills.textContent = 'Hunt. Kill. Destroy.';
  hud.wave.textContent = `${kills} / ${enemies.length} kills`;
  hud.left.innerHTML = `<span class="key blue${p.keys.blue ? ' got' : ''}">White key</span><span class="key red${p.keys.red ? ' got' : ''}">Red key</span>`;
  hud.slots.innerHTML = WEAPONS.map((x, i) => i === p.wpn ? `<b>${i + 1}</b>` : `${i + 1}`).join(' · ');
  if (state === 'play') hud.hint.textContent = !locked && !noLock ? 'Click to grab the mouse' : player.eat ? `E  Eat it  +${player.eat.food} health` : noLock && !locked ? 'Drag to aim · arrow keys turn' : '';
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
  // failures are counted by the pointerlockerror event; the promise is only caught so it isn't reported
  try { const r = renderer.domElement.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch { lockFailed(); }
}
// Browsers refuse a grab for about a second after Esc, and on keys that don't count as a click.
// That is retried on the next click. Only a page that never gets the mouse falls back to drag-to-aim.
function lockFailed() {
  if (!everLocked && ++lockFails >= 2) noLock = true;
  if (resumeWanted && state === 'paused') {
    resumeWanted = false;
    if (noLock) { doResume(); return; }
    const c = $('presumeTxt'); c.textContent = 'Click again to resume'; c.classList.add('warn');
  }
}

// ============================================================ pause menu (Esc)
const SETTINGS_KEY = 'slaughterhouse.settings';
const settings = { vol: 100, music: 100, sens: 100, shake: true };
try { Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch {}
function applySettings(save) {
  AUDIO.setVolume(settings.vol / 100); AUDIO.setMusicVolume(settings.music / 100);
  $('sVol').value = settings.vol; $('oVol').textContent = settings.vol;
  $('sMusic').value = settings.music; $('oMusic').textContent = settings.music;
  $('sSens').value = settings.sens; $('oSens').textContent = (settings.sens / 100).toFixed(2) + '×';
  $('sShake').checked = settings.shake;
  if (save) try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch {}
}
[['sVol', 'vol'], ['sMusic', 'music'], ['sSens', 'sens']].forEach(([id, k]) => $(id).addEventListener('input', e => { settings[k] = +e.target.value; applySettings(true); }));
$('sShake').addEventListener('change', e => { settings.shake = e.target.checked; applySettings(true); });
applySettings(false);
let pausedAt = 0;
function showPausePage(sets) { $('pmain').hidden = sets; $('psets').hidden = !sets; (sets ? $('sVol') : $('resume')).focus(); }
function pauseGame() {
  if (state !== 'play') return;
  state = 'paused'; pausedAt = performance.now(); mouseDown = false; resumeWanted = false;
  const c = $('presumeTxt'); c.textContent = 'Click to resume'; c.classList.remove('warn');
  for (const k in keys) keys[k] = false;
  AUDIO.pause(true); $('pause').hidden = false; showPausePage(false);
  if (document.pointerLockElement) document.exitPointerLock();
}
// the game only carries on once the mouse is grabbed again, so it never resumes with a free cursor
function resumeGame() {
  if (state !== 'paused') return;
  if (noLock || locked) { doResume(); return; }
  resumeWanted = true; grabMouse();
}
function doResume() {
  resumeWanted = false; $('pause').hidden = true; state = 'play'; AUDIO.pause(false);
}
$('resume').addEventListener('click', resumeGame);
$('psettings').addEventListener('click', () => showPausePage(true));
$('pback').addEventListener('click', () => showPausePage(false));
$('prestart').addEventListener('click', () => { resumeWanted = false; $('pause').hidden = true; AUDIO.pause(false); restart(); grabMouse(); });
// the level's areas, in cells [x0, y0, x1, y1]; the tutorial counts how many the player has been in
const AREAS = [[1, 1, 14, 14], [16, 1, 34, 14], [36, 1, 46, 20], [1, 16, 34, 22], [1, 23, 14, 38], [16, 24, 34, 38], [36, 21, 46, 38]];
const visited = new Set();
function trackArea() {
  const cx = Math.floor(player.x / CELL), cz = Math.floor(player.z / CELL);
  AREAS.forEach(([x0, y0, x1, y1], i) => { if (cx >= x0 && cx <= x1 && cz >= y0 && cz <= y1) visited.add(i); });
}
const tutorial = createTutorial($('tut'), { weapon: () => player.wpn, kills: () => kills, sound: () => AUDIO.dread(),
  leftStart: () => !!player && (player.x / CELL >= 15 || player.z / CELL >= 15),  // out of the start yard
  rooms: () => visited.size });
let tutStarted = false, farT = 12;
function startGame() {
  AUDIO.init(); AUDIO.music(true);
  if (state === 'title' && !tutStarted) { tutStarted = true; tutorial.start(true); }
  if (state === 'title' || state === 'paused') { state = 'play'; titleEl.hidden = true; $('hud').hidden = false; }
  grabMouse();
}
function showWarning() { AUDIO.init(); $('intro').hidden = true; $('disclaim').hidden = false; $('enter').focus(); }
$('start').addEventListener('click', showWarning);
$('enter').addEventListener('click', startGame);
$('again').addEventListener('click', () => { restart(); grabMouse(); });
document.addEventListener('pointerlockerror', lockFailed);
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
  if (locked) { everLocked = true; lockFails = 0; if (resumeWanted && state === 'paused') doResume(); }
  if (!locked) { mouseDown = false; pauseGame(); }   // Esc frees the mouse: that is the pause key
});
renderer.domElement.addEventListener('mousedown', e => {
  AUDIO.init();
  if (state === 'dead') { restart(); return; }
  if (state === 'done') return;
  if (state !== 'play') return;
  if (!locked && !noLock) { grabMouse(); return; }
  if (e.button === 0) mouseDown = true;
});
addEventListener('mouseup', e => { if (e.button === 0) mouseDown = false; });
addEventListener('mousemove', e => {
  if (state !== 'play' || !(locked || (noLock && e.buttons))) return;
  const sens = 0.0022 * settings.sens / 100;
  player.yaw -= e.movementX * sens; player.pitch = clamp(player.pitch - e.movementY * sens, -1.4, 1.4);
  player.swayX += e.movementX * 0.01; player.swayY += e.movementY * 0.01;
  player.swayX = clamp(player.swayX, -1, 1); player.swayY = clamp(player.swayY, -1, 1);
});
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (state === 'title' && (e.code === 'Enter' || e.code === 'Space') && !$('start').hidden) { e.preventDefault(); if ($('disclaim').hidden) showWarning(); else startGame(); return; }
  if (e.code.startsWith('Digit') && state === 'play') { const n = +e.code.slice(5) - 1; if (n >= 0 && n < WEAPONS.length) selectWeapon(n); }
  if (e.code === 'KeyR' && (state === 'play' || state === 'dead' || state === 'done')) restart();
  if (e.code === 'KeyM') AUDIO.toggleMute();
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (state === 'play') pauseGame();
    // the Esc that just freed the mouse must not also close the menu
    // Esc can't grab the mouse (browsers don't count it as a click), so it only steps back out of Settings
    else if (state === 'paused' && performance.now() - pausedAt > 400 && !$('psets').hidden) showPausePage(false);
  }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('wheel', e => { if (state === 'play') selectWeapon((player.wpn + (e.deltaY > 0 ? 1 : WEAPONS.length - 1)) % WEAPONS.length); });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseDown = false; pauseGame(); });
function restart() { reset(); state = 'play'; tutorial.start(false); $('done').hidden = true; $('hud').hidden = false; hud.killmsg.classList.remove('show'); hud.hint.textContent = ''; lastHud = ''; }

// ============================================================ loop
reset();
$('loading').hidden = true; $('start').hidden = false;
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  if (state === 'play') {
    updatePlayer(dt); updateWeapon(dt); runTime += dt;
    if (spawn.exit && Math.hypot(player.x - spawn.exit[0], player.z - spawn.exit[1]) < 1.2) finishLevel();
  } else AUDIO.saw(false, false);
  if (state === 'play' || state === 'dead') { updateEnemies(dt); updateDoors(dt); }
  lightT -= dt; if (lightT <= 0) { assignLights(); lightT = 0.3; }
  moon.position.set(player.x + 25, 45, player.z - 30); moon.target.position.set(player.x, 0, player.z);
  exitPad.children[1] && (exitPad.children[1].rotation.y += dt);
  const frozen = state === 'paused';
  if (!frozen) updateFx(dt);
  // camera
  const p = player;
  const bob = Math.sin(p.bobT) * 0.05 * p.moving;
  const eye = p.dead ? 0.35 : EYE + bob;
  const sh = settings.shake && state !== 'paused' ? shake * 0.15 : 0;
  camera.position.set(p.x + rnd(-1, 1) * sh, eye + rnd(-1, 1) * sh, p.z + rnd(-1, 1) * sh);
  camera.rotation.set(p.pitch + kick * 3 + (p.chew || 0), p.yaw, p.dead ? 0.5 : Math.sin(p.bobT * 0.5) * 0.006 * p.moving);
  flashLight.position.copy(camera.position).add(camDir().multiplyScalar(1.2));
  playerLight.position.set(p.x, 3.2, p.z);
  if (!frozen) updateViewmodel(dt);
  vm.visible = !p.dead;
  grade.uniforms.time.value = (frames % 997) * 0.37;
  updateClips();
  composer.render();
  if (!frozen) drawSplats(dt);
  if (state === 'play') { trackArea(); tutorial.update(dt); if ((farT -= dt) <= 0) { farT = rnd(16, 34); AUDIO.farScream(); } }
  if (state !== 'title') updateHud();
  frames++;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// test hook
window.__game = { tutorial, vmPass, halveCorpse, guts, chunk, blood, V3, keys, shoot, camDir, get camera() { return camera; }, spawnEnemy, doors, finishLevel, get kills() { return kills; }, get frames() { return frames; }, get player() { return player; }, get enemies() { return enemies; }, damageEnemy, killEnemy, startGame, selectWeapon, screenSplat, lensBlood, sawOff, segOf, get state() { return state; } };
