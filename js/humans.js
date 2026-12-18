// Procedural, detailed Gaddis (a fictional gang). Every enemy gets a unique painted face,
// outfit, build and accessories. The joint hierarchy (hips > torso > neck,
// shoulders > elbows, hips > knees) is what the gore system detaches.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
const css = n => '#' + new THREE.Color(n).getHexString();
const shade = (n, f) => '#' + new THREE.Color(n).multiplyScalar(f).getHexString();

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function toTex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = THREE.RepeatWrapping; return t; }
function grain(g, w, h, amt) {
  const id = g.getImageData(0, 0, w, h), d = id.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(id, 0, 0);
}
function ell(g, x, y, rx, ry, col, rot = 0) { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, 7); g.fill(); }
// draw at x and its wrap-around twin (for prints centred on the texture seam)
function wrap(W, x, fn) { fn(x); if (x < 80) fn(x + W); if (x > W - 80) fn(x - W); }

// ------------------------------------------------------------------ palettes
const SKINS = [0xf1c8a8, 0xe0ac85, 0xd9a06a, 0xc68642, 0xa86b45, 0x8d5524, 0x6a3f24, 0x4f2e1a];
const HAIR = [0x0f0b08, 0x1a1008, 0x2e1c10, 0x4a2e18, 0x6b4a2a, 0x8a7a66, 0xb89a60];
const EYES = ['#3a2412', '#2a3a5a', '#3a4a2a', '#1a1a1a', '#5a4030'];

// ------------------------------------------------------------------ face texture (sphere UV: u=0.25 faces +z)
function faceTexture(o) {
  const W = 512, H = 256, c = canvas(W, H), g = c.getContext('2d'), fx = 128;
  const skin = css(o.skin), dark = shade(o.skin, 0.78), hair = css(o.hair);
  g.fillStyle = skin; g.fillRect(0, 0, W, H);
  // soft shading: temples, eye sockets, under-cheek
  ell(g, fx, 150, 70, 40, 'rgba(255,190,170,.10)');
  for (const s of [-1, 1]) { ell(g, fx + s * 22, 118, 16, 10, 'rgba(60,30,20,.18)'); ell(g, fx + s * 46, 150, 14, 26, 'rgba(60,30,20,.10)'); }
  // scalp hair
  if (o.hairStyle !== 'bald') {
    g.globalAlpha = o.hairStyle === 'buzz' ? 0.7 : 1;
    g.fillStyle = hair; g.fillRect(0, 0, W, 92);
    for (let x = 0; x < W; x++) if (x < fx - 62 || x > fx + 62) g.fillRect(x, 92, 1, o.hairStyle === 'buzz' ? 40 : 56 + Math.sin(x / 9) * 4);
    g.fillStyle = skin; g.beginPath(); g.ellipse(fx, 100, 54, 16, 0, Math.PI, 0); g.fill();
    g.fillStyle = hair; for (const s of [-1, 1]) g.fillRect(fx + s * 56 - 5, 96, 10, 40); // sideburns
    g.globalAlpha = 1;
  }
  // brows (angry slant)
  g.fillStyle = shade(o.hair, 0.8);
  for (const s of [-1, 1]) { g.save(); g.translate(fx + s * 22, 106); g.rotate(s * -0.18); g.fillRect(-14, -3, 28, 6); g.restore(); }
  // eyes
  for (const s of [-1, 1]) {
    ell(g, fx + s * 22, 118, 10, 5, '#efe6dc');
    ell(g, fx + s * 22 + s * -1, 118, 4.5, 4.5, o.eye); ell(g, fx + s * 22 + s * -1, 118, 2, 2, '#050505');
    ell(g, fx + s * 22 - s * 2, 116.5, 1, 1, 'rgba(255,255,255,.8)');
    g.fillStyle = 'rgba(20,10,5,.75)'; g.fillRect(fx + s * 22 - 11, 112, 22, 2.5);       // upper lid
    g.fillStyle = 'rgba(70,30,20,.25)'; g.fillRect(fx + s * 22 - 9, 124, 18, 2);         // bags
  }
  // nose and nostrils
  g.fillStyle = 'rgba(60,30,20,.25)'; g.fillRect(fx - 7, 122, 3, 22); ell(g, fx, 146, 10, 4, 'rgba(60,30,20,.2)');
  for (const s of [-1, 1]) ell(g, fx + s * 5, 147, 2.5, 1.5, 'rgba(30,10,5,.7)');
  // mouth
  ell(g, fx, 166, 15, 4.5, shade(o.skin, 0.62)); g.fillStyle = 'rgba(30,5,5,.8)'; g.fillRect(fx - 14, 165.5, 28, 1.5);
  // beard / stubble
  if (o.beard !== 'none') {
    const dense = o.beard === 'full' ? 0.95 : 0.35, n = o.beard === 'full' ? 5000 : 2200;
    g.fillStyle = hair;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI, r = rnd(0, 1), x = fx + Math.cos(a) * 58 * r * (Math.random() < 0.5 ? 1 : -1), y = 150 + Math.sin(a) * 58 * r;
      if (y < 158 && Math.abs(x - fx) < 16 && y > 140) continue;
      if (y > 140 && y < 205 && Math.random() < dense) g.fillRect(x, y, 1.5, 1.5);
    }
    if (o.beard === 'goatee') { ell(g, fx, 184, 12, 14, hair); g.fillRect(fx - 18, 156, 36, 4); }
  }
  // scars
  if (o.scar) { g.strokeStyle = 'rgba(200,120,120,.8)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(fx + 12, 96); g.lineTo(fx + 30, 140); g.stroke(); }
  if (o.faceTat) { g.fillStyle = 'rgba(20,30,50,.85)'; ell(g, fx + 28, 132, 2.5, 4, 'rgba(20,30,50,.85)'); ell(g, fx + 28, 140, 2, 3, 'rgba(20,30,50,.85)'); }
  grain(g, W, H, 10);
  return toTex(c);
}

// ------------------------------------------------------------------ cloth textures (lathe/cylinder UV: u=0 faces +z)
const clothCache = new Map();
function cloth(kind, color, extra = 0) {
  const key = kind + color + '_' + extra;
  if (clothCache.has(key)) return clothCache.get(key);
  const W = 256, H = 256, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = css(color); g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 2) { g.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.03})`; g.fillRect(0, y, W, 1); } // weave
  const seam = (x) => { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x - 1, 0, 2, H); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x + 1, 0, 1, H); };
  if (kind === 'tee' || kind === 'tank') {
    seam(64); seam(192);
    g.fillStyle = shade(color, 0.7); g.fillRect(0, 0, W, 10);
    for (const x of [0, W]) ell(g, x, 6, 34, 18, shade(color, 0.55));
    if (extra === 1) wrap(W, 0, x => { // skull print
      ell(g, x, 88, 26, 26, '#e8e2d4'); g.fillRect(x - 15, 104, 30, 20);
      ell(g, x - 10, 88, 7, 8, css(color)); ell(g, x + 10, 88, 7, 8, css(color)); ell(g, x, 101, 3, 4, css(color));
      for (let i = -2; i <= 2; i++) g.fillRect(x + i * 6 - 1, 112, 2, 12);
    });
    if (extra === 2) wrap(W, 0, x => { g.fillStyle = '#e8e2d4'; g.font = 'bold 30px Impact, sans-serif'; g.textAlign = 'center'; g.fillText('187', x, 100); });
    if (extra === 3) { g.fillStyle = 'rgba(255,255,255,.85)'; for (let y = 40; y < H; y += 40) g.fillRect(0, y, W, 12); }
  } else if (kind === 'hoodie') {
    seam(64); seam(192);
    wrap(W, 0, x => { g.fillStyle = shade(color, 0.8); g.fillRect(x - 40, 150, 80, 50); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x - 40, 150, 80, 3); g.fillRect(x - 40, 150, 3, 50); g.fillRect(x + 37, 150, 3, 50); });
    wrap(W, 0, x => { g.fillStyle = '#ddd'; g.fillRect(x - 10, 0, 3, 60); g.fillRect(x + 8, 0, 3, 52); });
    g.fillStyle = shade(color, 0.7); g.fillRect(0, H - 18, W, 18);
  } else if (kind === 'jacket') {
    g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 40; i++) g.fillRect(rnd(0, W), rnd(0, H), rnd(10, 60), 1);
    wrap(W, 0, x => { g.fillStyle = css(extra); g.fillRect(x - 13, 0, 26, H); g.fillStyle = '#999'; g.fillRect(x - 15, 0, 3, H); g.fillRect(x + 12, 0, 3, H); });
    seam(70); seam(186);
  } else if (kind === 'jeans') {
    seam(64); seam(192);
    for (const x of [0, 128, 256]) ell(g, x, 120, 30, 70, 'rgba(255,255,255,.10)');
    g.strokeStyle = 'rgba(200,150,60,.5)'; g.lineWidth = 1; for (const x of [60, 68, 188, 196]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  } else if (kind === 'track') {
    for (const x of [64, 192]) { g.fillStyle = '#eee'; g.fillRect(x - 9, 0, 5, H); g.fillRect(x - 2, 0, 5, H); g.fillRect(x + 5, 0, 5, H); }
  } else if (kind === 'cargo') {
    seam(64); seam(192);
    for (const x of [64, 192]) { g.fillStyle = shade(color, 0.85); g.fillRect(x - 22, 70, 44, 50); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x - 22, 70, 44, 3); }
  } else if (kind === 'knit') {
    for (let y = 0; y < H; y += 6) for (let x = 0; x < W; x += 6) ell(g, x + 3, y + 3, 2.5, 3, shade(color, 0.8 + Math.random() * 0.3));
  }
  grain(g, W, H, 14);
  const t = toTex(c); clothCache.set(key, t); return t;
}
const skinCache = new Map();
function skinTex(color, tattoo, chest) {
  const key = color + '_' + tattoo + '_' + chest;
  if (skinCache.has(key)) return skinCache.get(key);
  const W = 256, H = 256, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = css(color); g.fillRect(0, 0, W, H);
  if (chest) { // pecs, abs, navel (front at u=0)
    wrap(W, 0, x => {
      g.strokeStyle = shade(color, 0.7); g.lineWidth = 3;
      for (const s of [-1, 1]) { g.beginPath(); g.ellipse(x + s * 24, 70, 26, 14, 0, 0.2, Math.PI - 0.2); g.stroke(); }
      g.lineWidth = 2; g.beginPath(); g.moveTo(x, 80); g.lineTo(x, 200); g.stroke();
      for (let y = 110; y < 190; y += 24) { g.beginPath(); g.moveTo(x - 20, y); g.lineTo(x + 20, y); g.stroke(); }
      ell(g, x, 205, 3, 4, shade(color, 0.5));
      ell(g, x + 24, 72, 3, 3, shade(color, 0.6)); ell(g, x - 24, 72, 3, 3, shade(color, 0.6));
    });
  }
  if (tattoo) {
    g.strokeStyle = 'rgba(25,35,55,.7)'; g.lineWidth = 2.2;
    for (let i = 0; i < 14; i++) {
      const x = rnd(0, W), y = rnd(20, H - 20);
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 4; k++) g.quadraticCurveTo(x + rnd(-20, 20), y + rnd(-20, 20), x + rnd(-26, 26), y + rnd(-26, 26));
      g.stroke();
      if (Math.random() < 0.3) { ell(g, x, y, rnd(3, 7), rnd(3, 7), 'rgba(25,35,55,.7)'); }
    }
  }
  grain(g, W, H, 8);
  const t = toTex(c); skinCache.set(key, t); return t;
}

// ------------------------------------------------------------------ geometries (shared)
const lathe = (pts, seg = 22) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const G = {
  torso: lathe([[0.125, 0], [0.135, 0.06], [0.13, 0.14], [0.145, 0.24], [0.165, 0.34], [0.175, 0.44], [0.17, 0.5], [0.15, 0.55], [0.09, 0.59], [0.04, 0.6]]),
  belly: lathe([[0.13, 0], [0.15, 0.08], [0.165, 0.18], [0.175, 0.3], [0.18, 0.42], [0.178, 0.5], [0.155, 0.55], [0.09, 0.59], [0.04, 0.6]]),
  pelvis: lathe([[0.05, -0.09], [0.1, -0.085], [0.132, -0.05], [0.14, 0.0], [0.13, 0.05]]),
  neck: new THREE.CylinderGeometry(0.052, 0.06, 0.12, 14),
  head: new THREE.SphereGeometry(0.115, 32, 24),
  ear: new THREE.SphereGeometry(0.028, 10, 8),
  nose: new THREE.ConeGeometry(0.018, 0.045, 8),
  mouth: new THREE.CircleGeometry(0.018, 16),
  hairCap: new THREE.SphereGeometry(0.121, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
  beard: new THREE.SphereGeometry(0.09, 20, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55),
  deltoid: new THREE.SphereGeometry(0.068, 16, 12),
  upperArm: new THREE.CylinderGeometry(0.058, 0.046, 0.28, 14),
  sleeve: new THREE.CylinderGeometry(0.07, 0.064, 0.14, 14),
  longSleeve: new THREE.CylinderGeometry(0.066, 0.056, 0.3, 14),
  elbow: new THREE.SphereGeometry(0.048, 12, 10),
  foreArm: new THREE.CylinderGeometry(0.05, 0.036, 0.26, 14),
  cuff: new THREE.CylinderGeometry(0.055, 0.05, 0.27, 14),
  palm: new RoundedBoxGeometry(0.07, 0.085, 0.032, 2, 0.012),
  fingers: new RoundedBoxGeometry(0.068, 0.06, 0.03, 2, 0.012),
  thumb: new THREE.CapsuleGeometry(0.013, 0.04, 4, 8),
  thigh: new THREE.CylinderGeometry(0.088, 0.064, 0.44, 16),
  knee: new THREE.SphereGeometry(0.064, 14, 10),
  shin: new THREE.CylinderGeometry(0.063, 0.046, 0.4, 16),
  shoe: new RoundedBoxGeometry(0.11, 0.085, 0.27, 3, 0.03),
  sole: new THREE.BoxGeometry(0.116, 0.03, 0.28),
  belt: new THREE.CylinderGeometry(0.143, 0.143, 0.04, 22, 1, true),
  buckle: new THREE.BoxGeometry(0.045, 0.03, 0.012),
  chain: new THREE.TorusGeometry(0.1, 0.007, 6, 32),
  lens: new RoundedBoxGeometry(0.048, 0.03, 0.01, 2, 0.008),
  bridge: new THREE.BoxGeometry(0.024, 0.006, 0.006),
  beanie: new THREE.SphereGeometry(0.126, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.44),
  brim: new RoundedBoxGeometry(0.15, 0.012, 0.1, 2, 0.005),
  band: new THREE.CylinderGeometry(0.122, 0.122, 0.035, 24, 1, true),
  hood: new THREE.TorusGeometry(0.1, 0.04, 10, 20, Math.PI * 1.2),
  watch: new THREE.CylinderGeometry(0.04, 0.04, 0.025, 14, 1, true),
  mohawk: new RoundedBoxGeometry(0.03, 0.07, 0.22, 2, 0.01),
  // weapons
  bat: new THREE.CylinderGeometry(0.036, 0.018, 0.82, 14),
  tape: new THREE.CylinderGeometry(0.021, 0.021, 0.18, 10),
  nail: new THREE.CylinderGeometry(0.003, 0.003, 0.06, 4),
  gunSlide: new RoundedBoxGeometry(0.035, 0.045, 0.19, 2, 0.006),
  gunFrame: new THREE.BoxGeometry(0.032, 0.03, 0.16),
  gunGrip: new RoundedBoxGeometry(0.03, 0.1, 0.045, 2, 0.008),
  blade: new THREE.BoxGeometry(0.008, 0.07, 0.55),
  handle: new THREE.CylinderGeometry(0.02, 0.02, 0.14, 10),
};
// shape the machete blade: taper toward the tip
{ const p = G.blade.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0) p.setY(i, p.getY(i) * 1.4 + 0.012); G.blade.computeVertexNormals(); }

const M = {
  eyeDark: new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.05, metalness: 0.3 }),
  mouth: new THREE.MeshStandardMaterial({ color: 0x220404, roughness: 0.6 }),
  sole: new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.7 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xffc24a, roughness: 0.2, metalness: 1 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xb8bec4, roughness: 0.18, metalness: 1 }),
  gun: new THREE.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.3, metalness: 0.85 }),
  gunGrip: new THREE.MeshStandardMaterial({ color: 0x2a221c, roughness: 0.7 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8a5a30, roughness: 0.55 }),
  tape: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 }),
  leatherBelt: new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.6, side: THREE.DoubleSide }),
};

// ------------------------------------------------------------------ outfit roller
function rollLook(type) {
  const L = {
    skin: pick(SKINS), hair: pick(HAIR), eye: pick(EYES),
    hairStyle: pick(['short', 'short', 'buzz', 'bald', 'mohawk']),
    beard: pick(['none', 'stubble', 'stubble', 'goatee', 'full']),
    hat: pick(['none', 'none', 'beanie', 'cap', 'bandana']),
    shades: Math.random() < 0.35, chain: Math.random() < 0.35, watch: Math.random() < 0.4,
    scar: Math.random() < 0.3, faceTat: Math.random() < 0.15, tattoo: Math.random() < 0.45,
    shoes: pick([[0xf2f2f2, 0xeeeeea], [0x111111, 0xeeeeea], [0x3a2414, 0x1a1008], [0xb01818, 0xeeeeea]]),
    build: { h: rnd(0.95, 1.07), w: rnd(0.92, 1.18), gut: Math.random() < 0.3 },
  };
  if (type === 'thug') {
    L.top = pick(['tee', 'tee', 'tank', 'hoodie']);
    L.topColor = pick([0x7a1e1e, 0x2e2e2e, 0x4a5a2a, 0x5a2a5a, 0xb8b4aa, 0x1e3a6a]);
    L.pants = pick(['jeans', 'track', 'cargo']);
  } else if (type === 'gunner') {
    L.top = pick(['jacket', 'jacket', 'hoodie', 'tee']);
    L.topColor = L.top === 'jacket' ? pick([0x141414, 0x2a1a10, 0x3a2a20]) : pick([0x22325e, 0x262626, 0x245a5a, 0x5a4a2a]);
    L.inner = pick([0xdedad2, 0xa01818, 0x2a2a2a]);
    L.pants = pick(['jeans', 'cargo', 'track']);
  } else { // brute
    L.top = 'none'; L.tattoo = true; L.hairStyle = pick(['bald', 'buzz', 'mohawk']); L.beard = pick(['full', 'goatee', 'stubble']);
    L.hat = 'none'; L.pants = pick(['cargo', 'jeans']);
    L.build = { h: rnd(1.1, 1.16), w: rnd(1.4, 1.55), gut: Math.random() < 0.5 };
  }
  L.pantsColor = L.pants === 'jeans' ? pick([0x2a3a5e, 0x1e2a44, 0x3a4a6a, 0x222222]) : L.pants === 'track' ? pick([0x141414, 0x1a1a3a, 0x3a0a0a]) : pick([0x4a4a32, 0x3a3226, 0x2a2a2a]);
  L.printKind = (L.top === 'tee' || L.top === 'tank') ? (Math.random() * 4) | 0 : 0;
  return L;
}

function M_(opts) { return new THREE.MeshStandardMaterial(opts); }

// ------------------------------------------------------------------ build
export function buildHuman(e) {
  const L = rollLook(e.type); e.look = L;
  const b = L.build;
  // per-enemy materials (cloned so hit flashes and blood soaking stay per enemy)
  const skin = M_({ color: 0xffffff, map: skinTex(L.skin, false, false), roughness: 0.62 });
  const armSkin = L.tattoo ? M_({ color: 0xffffff, map: skinTex(L.skin, true, false), roughness: 0.62 }) : skin;
  const face = M_({ color: 0xffffff, map: faceTexture(L), roughness: 0.6 });
  const hairM = M_({ color: L.hair, roughness: 0.95 });
  let top;
  if (L.top === 'none') top = M_({ color: 0xffffff, map: skinTex(L.skin, true, true), roughness: 0.55 });
  else if (L.top === 'jacket') top = M_({ color: 0xffffff, map: cloth('jacket', L.topColor, L.inner), roughness: 0.35, metalness: 0.1 });
  else top = M_({ color: 0xffffff, map: cloth(L.top, L.topColor, L.printKind), roughness: 0.9 });
  const sleeveM = (L.top === 'tee' || L.top === 'tank') ? M_({ color: 0xffffff, map: cloth(L.top, L.topColor, 0), roughness: 0.9 }) : L.top === 'jacket' ? M_({ color: L.topColor, roughness: 0.35, metalness: 0.1 }) : L.top === 'none' ? armSkin : top;
  const pants = M_({ color: 0xffffff, map: cloth(L.pants, L.pantsColor), roughness: 0.9 });
  const shoe = M_({ color: L.shoes[0], roughness: 0.55 });
  e.mats = [skin, face, top, pants, armSkin, sleeveM].filter((m, i, a) => a.indexOf(m) === i);
  e.topMat = top;

  const mk = (geo, mat, parent, x = 0, y = 0, z = 0, shadow = true) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; parent.add(m); return m;
  };
  const grp = (parent, x = 0, y = 0, z = 0, part) => {
    const g = new THREE.Group(); g.position.set(x, y, z); if (part) g.userData.part = part; parent.add(g); return g;
  };

  const root = new THREE.Group(); root.rotation.order = 'YXZ'; root.scale.setScalar(b.h);
  const hips = grp(root, 0, 0.95, 0, 'torso');
  mk(G.pelvis, pants, hips).scale.set(b.w, 1, 0.78);
  mk(G.belt, M.leatherBelt, hips, 0, 0.03, 0).scale.set(b.w, 1, 0.8);
  mk(G.buckle, M.steel, hips, 0, 0.03, 0.115);

  const torso = grp(hips, 0, 0.0, 0, 'torso');
  const chest = mk(L.build.gut ? G.belly : G.torso, top, torso, 0, 0.02, 0);
  chest.scale.set(b.w * 1.05, 1, 0.7 + (b.gut ? 0.08 : 0));
  if (L.top === 'hoodie') mk(G.hood, top, torso, 0, 0.56, -0.06).rotation.set(Math.PI / 2 + 0.5, 0, Math.PI * 0.9);
  if (L.chain) { const ch = mk(G.chain, M.gold, torso, 0, 0.45, 0.115, false); ch.rotation.x = 0.35; ch.scale.set(0.9, 1.1, 1); }

  // neck & head
  const neck = grp(torso, 0, 0.57, 0, 'head');
  mk(G.neck, skin, neck, 0, 0.04, 0).scale.set(b.w * 0.95, 1, 1);
  const headG = grp(neck, 0, 0.12, 0.005);
  const head = mk(G.head, face, headG, 0, 0.1, 0); head.scale.set(0.92, 1.1, 1);
  head.rotation.y = 0; // face painted at u=0.25 (+z)
  for (const s of [-1, 1]) mk(G.ear, skin, headG, s * 0.104, 0.1, -0.005, false).scale.set(0.45, 1, 0.75);
  const nose = mk(G.nose, skin, headG, 0, 0.078, 0.113, false); nose.rotation.x = Math.PI / 2 - 0.25;
  const mouth = mk(G.mouth, M.mouth, headG, 0, 0.044, 0.104, false); mouth.scale.set(1, 0.15, 1); mouth.rotation.x = -0.4;
  if (L.hairStyle === 'short' && L.hat !== 'beanie') { const h = mk(G.hairCap, hairM, headG, 0, 0.113, -0.006, false); h.scale.set(0.95, 0.95, 1.04); h.rotation.x = -0.25; }
  if (L.hairStyle === 'mohawk' && L.hat === 'none') mk(G.mohawk, hairM, headG, 0, 0.225, -0.01, false);
  if (L.beard === 'full') { const bd = mk(G.beard, hairM, headG, 0, 0.075, 0.02, false); bd.scale.set(1.02, 1.05, 1.05); }
  if (L.hat === 'beanie') { const k = M_({ color: 0xffffff, map: cloth('knit', pick([0x1a1a1a, 0x8a1010, 0x2a4a2a, 0x3a3a5a])), roughness: 1 }); mk(G.beanie, k, headG, 0, 0.125, -0.004).scale.set(0.97, 1.2, 1.05); }
  if (L.hat === 'cap') {
    const cm = M_({ color: pick([0x111111, 0x8a1010, 0x1a2a5a, 0xdedede]), roughness: 0.8 });
    mk(G.hairCap, cm, headG, 0, 0.12, -0.004, false).scale.set(0.97, 0.85, 1.05);
    const backwards = Math.random() < 0.5;
    mk(G.brim, cm, headG, 0, 0.15, backwards ? -0.15 : 0.15, false).rotation.x = backwards ? 0.15 : -0.15;
  }
  if (L.hat === 'bandana') mk(G.band, M_({ color: pick([0xa01010, 0x10308a]), roughness: 0.9, side: THREE.DoubleSide }), headG, 0, 0.15, 0, false).scale.set(0.93, 1, 1.03);
  if (L.shades) {
    for (const s of [-1, 1]) mk(G.lens, M.eyeDark, headG, s * 0.027, 0.112, 0.112, false).rotation.y = s * 0.25;
    mk(G.bridge, M.gun, headG, 0, 0.116, 0.118, false);
  }

  // arms
  const longSleeves = L.top === 'hoodie' || L.top === 'jacket';
  const bulk = L.top === 'none' ? 1.3 : 1;
  const arm = (s, part) => {
    const sh = grp(torso, s * 0.19 * b.w, 0.49, 0, part);
    mk(G.deltoid, L.top === 'tank' ? armSkin : sleeveM, sh, 0, -0.01, 0).scale.set(bulk, 1, bulk);
    mk(G.upperArm, longSleeves || L.top === 'none' ? sleeveM : armSkin, sh, 0, -0.15, 0).scale.set(bulk, 1, bulk);
    if (L.top === 'tee') mk(G.sleeve, sleeveM, sh, 0, -0.07, 0);
    if (longSleeves) mk(G.longSleeve, sleeveM, sh, 0, -0.15, 0);
    const el = grp(sh, 0, -0.3, 0);
    mk(G.elbow, longSleeves ? sleeveM : armSkin, el, 0, 0, 0, false).scale.setScalar(bulk);
    mk(longSleeves ? G.cuff : G.foreArm, longSleeves ? sleeveM : armSkin, el, 0, -0.13, 0).scale.set(bulk, 1, bulk);
    if (longSleeves) mk(G.foreArm, skin, el, 0, -0.2, 0).scale.set(0.9, 0.3, 0.9);
    if (L.watch && s < 0) mk(G.watch, M.gold, el, 0, -0.24, 0, false);
    const hand = grp(el, 0, -0.29, 0);
    mk(G.palm, skin, hand, 0, 0, 0);
    const f = mk(G.fingers, skin, hand, 0, -0.06, 0.012); f.rotation.x = 0.5;
    const th = mk(G.thumb, skin, hand, s * -0.03, -0.015, 0.02, false); th.rotation.z = s * 0.6; th.rotation.x = 0.4;
    return { sh, el, hand };
  };
  const armL = arm(-1, 'armL'), armR = arm(1, 'armR');

  // legs
  const leg = (s, part) => {
    const hp = grp(hips, s * 0.092 * b.w, -0.03, 0, part);
    mk(G.thigh, pants, hp, 0, -0.22, 0).scale.set(b.w * 0.95, 1, 1);
    const kn = grp(hp, 0, -0.45, 0);
    mk(G.knee, pants, kn, 0, 0, 0.005, false);
    mk(G.shin, pants, kn, 0, -0.2, 0);
    mk(G.shoe, shoe, kn, 0, -0.415, 0.045);
    mk(G.sole, M_({ color: L.shoes[1], roughness: 0.8 }), kn, 0, -0.455, 0.045, false);
    return { hp, kn };
  };
  const legL = leg(-1, 'legL'), legR = leg(1, 'legR');

  // weapon in right hand
  const wpn = grp(armR.hand, 0, -0.03, 0.02);
  if (e.type === 'thug') {
    wpn.rotation.x = 1.5;
    const bat = mk(G.bat, M.wood, wpn, 0, 0, 0.35); bat.rotation.x = Math.PI / 2;
    mk(G.tape, M.tape, wpn, 0, 0, 0.06).rotation.x = Math.PI / 2;
    for (let i = 0; i < 6; i++) { const n = mk(G.nail, M.steel, bat, 0, rnd(0.2, 0.38), 0, false); const a = rnd(0, 7); n.position.x = Math.cos(a) * 0.03; n.position.z = Math.sin(a) * 0.03; n.rotation.z = Math.PI / 2; n.rotation.y = -a; }
  } else if (e.type === 'gunner') {
    mk(G.gunSlide, M.gun, wpn, 0, 0.03, 0.09); mk(G.gunFrame, M.gun, wpn, 0, 0.0, 0.08);
    mk(G.gunGrip, M.gunGrip, wpn, 0, -0.035, 0.0).rotation.x = -0.25;
    wpn.rotation.x = -Math.PI / 2;
  } else {
    wpn.rotation.x = 1.4;
    mk(G.handle, M.tape, wpn, 0, 0, 0.02).rotation.x = Math.PI / 2;
    mk(G.blade, M.steel, wpn, 0, 0.0, 0.36);
  }

  Object.assign(e, { root, hips, torso, neck, headG, chest, head, mouth, armL, armR, legL, legR, wpnGroup: wpn, scale: b.h });
  root.traverse(o => {
    if (!o.isMesh && !o.isSprite) return;
    let p = o; while (p && !p.userData.part) p = p.parent;
    o.userData.enemy = e; o.userData.part = p ? p.userData.part : 'torso';
  });
  return root;
}

// gore helpers shared with the game
export const GORE_GEO = {
  stump: new THREE.SphereGeometry(0.06, 12, 10),
  bone: new THREE.CylinderGeometry(0.018, 0.022, 0.09, 8),
  wound: new THREE.SphereGeometry(1, 8, 6),
};
