// Blood on the lens. Drops are simulated as liquid beads on a vertical pane of glass: heavy
// ones slide down, wander a little, swallow the drops they run into and leave a thinning wet
// trail; light ones stick and dry. Everything is written into a thickness field which a
// shader turns into liquid: smooth merged edges, refraction of the scene behind it, colour
// that deepens with thickness, and a specular glint.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const FW = 384;            // field width in cells; height follows the screen aspect
const MTH = 0.9;           // mass a drop needs before gravity beats surface tension
const SCALE = 160;         // field value -> byte

export function createScreenBlood() {
  let FH = 216, field = new Float32Array(FW * FH), work = new Float32Array(FW * FH), bytes = new Uint8Array(FW * FH);
  let tex = new THREE.DataTexture(bytes, FW, FH, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.flipY = false; tex.needsUpdate = true;
  const drops = [];
  let active = false;

  const pass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, tBlood: { value: tex }, texel: { value: new THREE.Vector2(1 / FW, 1 / FH) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse, tBlood; uniform vec2 texel; varying vec2 vUv;
      float H(vec2 p){ return texture2D(tBlood, vec2(p.x, 1.0 - p.y)).r * ${(255 / SCALE).toFixed(4)}; }
      void main(){
        float h = H(vUv);
        if (h < 0.05) { gl_FragColor = texture2D(tDiffuse, vUv); return; }
        float a = smoothstep(0.1, 0.2, h);                       // liquid edge
        vec2 g = vec2(H(vUv + vec2(texel.x, 0.0)) - H(vUv - vec2(texel.x, 0.0)),
                      H(vUv + vec2(0.0, texel.y)) - H(vUv - vec2(0.0, texel.y)));
        vec3 n = normalize(vec3(-g * 2.2, 1.0));
        vec3 bg = texture2D(tDiffuse, vUv + n.xy * 0.035 * a).rgb;  // the bead acts as a lens
        float t = clamp(h, 0.0, 1.6);
        // thin films are see-through red, thick beads are deep and nearly opaque
        vec3 thin = bg * vec3(0.95, 0.12, 0.1) + vec3(0.06, 0.0, 0.0);
        vec3 film = mix(thin, vec3(0.4, 0.012, 0.014) + bg * vec3(0.18, 0.0, 0.0), smoothstep(0.12, 0.75, t));
        film *= mix(1.0, 0.6, smoothstep(0.7, 1.5, t));
        float rim = a * (1.0 - a) * 3.0;                          // darker meniscus at the edge
        film *= 1.0 - rim * 0.5;
        vec3 L = normalize(vec3(-0.45, 0.6, 0.65));
        float spec = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 60.0);
        float sheen = pow(max(dot(n, L), 0.0), 4.0) * 0.06;
        film += vec3(1.0, 0.82, 0.82) * (spec * 0.9 + sheen) * smoothstep(0.12, 0.4, t);
        gl_FragColor = vec4(mix(texture2D(tDiffuse, vUv).rgb, film, a), 1.0);
      }`,
  });

  pass.uniforms.tBlood.value = tex; // ShaderPass clones its uniforms (textures included): point it at the live one

  function resize(w, h) {
    const nh = Math.max(64, Math.round(FW * h / w));
    if (nh === FH) return;
    FH = nh; field = new Float32Array(FW * FH); work = new Float32Array(FW * FH); bytes = new Uint8Array(FW * FH);
    tex.dispose(); tex = new THREE.DataTexture(bytes, FW, FH, THREE.RedFormat, THREE.UnsignedByteType);
    tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
    pass.uniforms.tBlood.value = tex; pass.uniforms.texel.value.set(1 / FW, 1 / FH);
    drops.length = 0;
  }

  // a smooth dome; `add` keeps the highest value so overlapping domes blend like liquid
  function stamp(f, cx, cy, r, amp) {
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(FW - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(FH - 1, Math.ceil(cy + r));
    const ir2 = 1 / (r * r);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const d = ((x - cx) ** 2 + (y - cy) ** 2) * ir2;
      if (d >= 1) continue;
      const v = amp * (1 - d) * (1 - d), i = x + y * FW;
      f[i] = Math.min(2, Math.max(f[i], v) + Math.min(f[i], v) * 0.2);
    }
  }
  const radius = m => 3.6 * Math.sqrt(m) + 0.8;
  const peak = m => Math.min(1.5, 0.45 + 0.28 * m);
  function addDrop(x, y, m, vx = 0, vy = 0) {
    if (drops.length >= 320) { // full: the smallest bead makes room
      let k = 0; for (let i = 1; i < drops.length; i++) if (drops[i].m < drops[k].m) k = i;
      if (drops[k].m > m) return; drops.splice(k, 1);
    }
    drops.push({ x, y, m, vx, vy, wob: rnd(0, 6), age: 0 });
  }

  // one impact: a lumpy main blob, satellites thrown outward, a few elongated streaks
  function splat(power = 1, fx, fy) {
    active = true;
    const cx = (fx ?? rnd(0.08, 0.92)) * FW, cy = (fy ?? rnd(0.05, 0.65)) * FH, size = rnd(0.6, 1.4) * power;
    // the core: one heavy bead that will run, ringed by lumps that overlap it into a ragged blob
    const first = drops.length;
    addDrop(cx, cy, rnd(0.7, 2.4) * size);
    const lumps = Math.round(rnd(4, 9) * Math.min(1.6, size));
    for (let i = 0; i < lumps; i++) {
      const a = rnd(0, 6.28), d = rnd(4, 10) * size;
      addDrop(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, rnd(0.3, 1.1) * size);
    }
    // the splashed film under the blob: irregular, thicker in the middle
    for (let i = 0; i < 14; i++) {
      const a = rnd(0, 6.28), d = rnd(0, 9) * size;
      stamp(field, cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.85, rnd(3, 6) * size, rnd(0.3, 0.55));
    }
    // fine spray: specks thrown outward, mostly in one direction
    const dir = rnd(0, 6.28), sats = Math.round(rnd(14, 34) * Math.min(1.5, size));
    for (let i = 0; i < sats; i++) {
      const a = Math.random() < 0.6 ? dir + rnd(-0.7, 0.7) : rnd(0, 6.28), d = rnd(10, 48) * size, m = rnd(0.02, 0.3);
      const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      if (m > 0.2) addDrop(x, y, m); else stamp(field, x, y, radius(m) * rnd(0.7, 1.1), peak(m) * 0.9);
    }
    // streaks: liquid flung out in a tapering line that ends in a bead
    for (let st = 0, ns = Math.round(rnd(1, 4)); st < ns; st++) {
      const a = dir + rnd(-1, 1), len = rnd(14, 44) * size, w0 = rnd(2, 3.5) * Math.sqrt(size);
      for (let d = 4 * size; d < len; d += 0.8) {
        const f = 1 - d / len, wig = Math.sin(d * 0.3) * 0.6;
        stamp(field, cx + Math.cos(a) * d - Math.sin(a) * wig, cy + Math.sin(a) * d + Math.cos(a) * wig, 0.8 + w0 * f, 0.35 + 0.25 * f);
      }
      addDrop(cx + Math.cos(a) * len, cy + Math.sin(a) * len, rnd(0.15, 0.5));
    }
  }

  function update(dt) {
    if (!active) return;
    dt = Math.min(dt, 0.05);
    // the wet film slowly dries and thins
    const dry = Math.exp(-dt * 0.32);
    let any = false;
    for (let i = 0; i < field.length; i++) { const v = field[i]; if (v > 0.002) { field[i] = v * dry - 0.0006; any = true; } else field[i] = 0; }
    // drops: slide, wander, merge, shed liquid behind them, dry
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i]; d.age += dt;
      d.m *= Math.exp(-dt * (d.m < 0.4 ? 0.35 : 0.12));
      if (d.m > MTH) {
        const pull = (d.m - MTH) * 110;
        d.vy = Math.min(55, d.vy + pull * dt) * (1 - 1.2 * dt);
        d.wob += dt * rnd(1, 3); d.vx = Math.sin(d.wob) * d.vy * 0.18;
      } else { d.vy *= Math.max(0, 1 - 8 * dt); d.vx *= Math.max(0, 1 - 8 * dt); }
      const dx = d.vx * dt, dy = d.vy * dt, dist = Math.hypot(dx, dy);
      if (dist > 0.01) {
        // leave a trail: liquid comes off the bead into a thinner streak
        const r = radius(d.m), steps = Math.ceil(dist / 1.2);
        for (let k = 0; k < steps; k++) {
          const t = k / steps;
          stamp(field, d.x - dx * t, d.y - dy * t - r * 0.3, Math.max(1.3, r * 0.3), Math.min(0.6, 0.3 + 0.08 * d.m));
        }
        d.m -= dist * 0.011 * Math.sqrt(d.m);
        d.x += dx; d.y += dy;
      }
      if (d.y - radius(d.m) > FH || d.m < 0.02) { if (d.m >= 0.02 || d.y > FH) drops.splice(i, 1); else { stamp(field, d.x, d.y, radius(0.05), 0.3); drops.splice(i, 1); } continue; }
      any = true;
    }
    // merging: a moving bead swallows whatever it touches
    for (let i = 0; i < drops.length; i++) {
      const a = drops[i]; if (a.vy < 3) continue;
      const ra = radius(a.m);
      for (let j = drops.length - 1; j >= 0; j--) {
        if (j === i) continue;
        const b = drops[j], rb = radius(b.m);
        if (b.m < a.m * 0.6 && (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < (ra * 0.6 + rb * 0.6) ** 2) {
          a.x = (a.x * a.m + b.x * b.m) / (a.m + b.m); a.m += b.m;
          drops.splice(j, 1); if (j < i) i--;
        }
      }
    }
    // compose: dry film + every bead
    work.set(field);
    for (const d of drops) stamp(work, d.x, d.y, radius(d.m), peak(d.m));
    for (let i = 0; i < work.length; i++) bytes[i] = Math.min(255, work[i] * SCALE);
    tex.needsUpdate = true;
    if (!any && !drops.length) active = false;
    pass.enabled = active || drops.length > 0;
  }

  function clear() { field.fill(0); drops.length = 0; bytes.fill(0); tex.needsUpdate = true; active = false; pass.enabled = false; }
  pass.enabled = false;
  return { pass, splat, update, clear, resize, drops };
}
