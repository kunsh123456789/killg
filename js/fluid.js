// Liquid blood on the floor: a GPU height-field simulation.
//
// The whole map floor is a grid of texels (8 per metre). Each texel stores
//   r = blood depth, g = fresh blood depth (decays toward 0 as it dries).
// Every step, blood above a thin film thickness flows to lower neighbours
// (depth + a static floor-bump field), so it spreads into organic puddles,
// runs along dips, piles against walls and stops once it is a thin film.
// Flux between two texels is computed identically by both, so volume is
// conserved. Droplets, stumps and corpses add volume with spill().
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export function createBloodFluid(renderer, { width, depth, texelsPerMetre = 8, solid }) {
  const SW = Math.round(width * texelsPerMetre), SH = Math.round(depth * texelsPerMetre);
  const rtOpts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false };
  let a = new THREE.WebGLRenderTarget(SW, SH, rtOpts), b = new THREE.WebGLRenderTarget(SW, SH, rtOpts);

  // static fields: wall mask (r), floor bumps (g), film thickness variation (b)
  const field = new Uint8Array(SW * SH * 4);
  const noise = valueNoise(SW, SH);
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
    const i = (x + y * SW) * 4, wx = (x + 0.5) / texelsPerMetre, wz = (y + 0.5) / texelsPerMetre;
    field[i] = solid(wx, wz) ? 255 : 0;
    field[i + 1] = noise[0][x + y * SW] * 255;
    field[i + 2] = noise[1][x + y * SW] * 255;
    field[i + 3] = 255;
  }
  const fieldTex = new THREE.DataTexture(field, SW, SH, THREE.RGBAFormat);
  fieldTex.magFilter = fieldTex.minFilter = THREE.NearestFilter; fieldTex.needsUpdate = true;

  // ---- simulation step
  const simMat = new THREE.ShaderMaterial({
    uniforms: { S: { value: null }, F: { value: fieldTex }, px: { value: new THREE.Vector2(1 / SW, 1 / SH) }, k: { value: 0.2 }, dry: { value: 0.0 } },
    vertexShader: VERT,
    fragmentShader: `
      uniform sampler2D S, F; uniform vec2 px; uniform float k, dry; varying vec2 vUv;
      // bump height and film thickness, in the same units as depth
      float bump(vec4 f){ return f.g * 1.6; }
      float film(vec4 f){ return 0.35 + f.b * 0.7; }
      float flux(float hi, float bi, float fi, float hj, float bj){
        return k * max(0.0, min((hi + bi) - (hj + bj), hi - fi));
      }
      void main(){
        vec4 c = texture2D(S, vUv); vec4 f = texture2D(F, vUv);
        if (f.r > 0.5) { gl_FragColor = vec4(0.0); return; }
        float h = c.r, bi = bump(f), fi = film(f);
        float ratio = h > 1e-4 ? c.g / h : 0.0;
        float outF = 0.0, inF = 0.0, inFresh = 0.0;
        vec2 o[4]; o[0] = vec2(px.x, 0.0); o[1] = vec2(-px.x, 0.0); o[2] = vec2(0.0, px.y); o[3] = vec2(0.0, -px.y);
        for (int n = 0; n < 4; n++) {
          vec2 uv = vUv + o[n];
          vec4 nc = texture2D(S, uv); vec4 nf = texture2D(F, uv);
          if (nf.r > 0.5 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) continue;
          float bj = bump(nf);
          outF += flux(h, bi, fi, nc.r, bj);
          float fin = flux(nc.r, bj, film(nf), h, bi);
          inF += fin; inFresh += fin * (nc.r > 1e-4 ? nc.g / nc.r : 0.0);
        }
        float nh = max(0.0, h - outF + inF);
        float fresh = max(0.0, (c.g - outF * ratio + inFresh) * (1.0 - dry));
        gl_FragColor = vec4(nh, min(fresh, nh), 0.0, 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
  const simQuad = new FullScreenQuad(simMat);

  // ---- deposits: additive points rendered into the state target
  const MAXD = 4096;
  const dPos = new Float32Array(MAXD * 3), dAmt = new Float32Array(MAXD), dRad = new Float32Array(MAXD);
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3).setUsage(THREE.DynamicDrawUsage));
  dGeo.setAttribute('amount', new THREE.BufferAttribute(dAmt, 1).setUsage(THREE.DynamicDrawUsage));
  dGeo.setAttribute('radius', new THREE.BufferAttribute(dRad, 1).setUsage(THREE.DynamicDrawUsage));
  const dMat = new THREE.ShaderMaterial({
    vertexShader: `attribute float amount; attribute float radius; varying float vA;
      void main(){ gl_Position = projectionMatrix * vec4(position.xy, 0.0, 1.0); gl_PointSize = radius * 2.0 + 1.0;
        float r = radius + 0.5; vA = amount / (1.5708 * r * r); }`,
    fragmentShader: `varying float vA; void main(){ vec2 d = gl_PointCoord * 2.0 - 1.0; float q = 1.0 - dot(d, d); if (q <= 0.0) discard; float v = vA * q; gl_FragColor = vec4(v, v, 0.0, 0.0); }`,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    depthTest: false, depthWrite: false, transparent: true,
  });
  const dPts = new THREE.Points(dGeo, dMat); dPts.frustumCulled = false;
  const dScene = new THREE.Scene(); dScene.add(dPts);
  // texel space: x 0..SW, y 0..SH
  const dCam = new THREE.OrthographicCamera(0, SW, SH, 0, -1, 1);
  let nD = 0;

  function spill(x, z, amount, radius = 0.12) {
    if (nD >= MAXD || amount <= 0) return;
    dPos[nD * 3] = x * texelsPerMetre; dPos[nD * 3 + 1] = z * texelsPerMetre;
    dAmt[nD] = amount * 60; dRad[nD] = Math.max(0.5, radius * texelsPerMetre);
    nD++;
  }

  // ---- floor overlay that renders the blood (lit, glossy, with normals from depth)
  const overlayMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, metalness: 0.0, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const uniforms = { bloodMap: { value: a.texture }, bloodPx: { value: new THREE.Vector2(1 / SW, 1 / SH) }, bloodSize: { value: new THREE.Vector2(width, depth) } };
  overlayMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBloodUv; uniform vec2 bloodSize;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvBloodUv = (modelMatrix * vec4(transformed, 1.0)).xz / bloodSize;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vBloodUv; uniform sampler2D bloodMap; uniform vec2 bloodPx;
        float bH(vec2 uv){ return texture2D(bloodMap, uv).r; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec4 bS = texture2D(bloodMap, vBloodUv);
        float bh = bS.r, bFresh = clamp(bS.g / max(bh, 1e-3), 0.0, 1.0);
        float bA = smoothstep(0.05, 0.28, bh);
        if (bA < 0.01) discard;
        vec3 dried = vec3(0.045, 0.006, 0.004), fresh = vec3(0.2, 0.0, 0.003), deep = vec3(0.075, 0.0, 0.001);
        vec3 bc = mix(dried, mix(fresh, deep, smoothstep(0.4, 2.5, bh)), bFresh);
        bc *= mix(0.55, 1.0, smoothstep(0.05, 0.6, bh)); // dark meniscus at the thin edges
        diffuseColor.rgb = bc; diffuseColor.a = bA * mix(0.85, 0.98, smoothstep(0.2, 1.5, bh));`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.6, 0.16, bFresh * smoothstep(0.1, 0.6, bh));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float hx = bH(vBloodUv + vec2(bloodPx.x, 0.0)) - bH(vBloodUv - vec2(bloodPx.x, 0.0));
          float hz = bH(vBloodUv + vec2(0.0, bloodPx.y)) - bH(vBloodUv - vec2(0.0, bloodPx.y));
          vec3 nW = normalize(vec3(-hx * 0.6, 1.0, -hz * 0.6));
          normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
        }`);
  };
  overlayMat.customProgramCacheKey = () => 'bloodFluid';
  const overlay = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), overlayMat);
  overlay.rotation.x = -Math.PI / 2; overlay.position.set(width / 2, 0.004, depth / 2);
  overlay.receiveShadow = true; overlay.renderOrder = 1;

  let acc = 0;
  function step(dt) {
    const prevTarget = renderer.getRenderTarget(), prevAuto = renderer.autoClear;
    renderer.autoClear = false;
    if (nD) {
      dGeo.attributes.position.needsUpdate = dGeo.attributes.amount.needsUpdate = dGeo.attributes.radius.needsUpdate = true;
      dGeo.setDrawRange(0, nD);
      renderer.setRenderTarget(a); renderer.render(dScene, dCam);
      nD = 0;
    }
    acc = Math.min(acc + dt, 3 / 60);
    while (acc >= 1 / 60) {
      acc -= 1 / 60;
      simMat.uniforms.S.value = a.texture; simMat.uniforms.dry.value = 1 / 60 / 40; // fresh -> dried over ~40 s
      renderer.setRenderTarget(b); simQuad.render(renderer);
      const t = a; a = b; b = t;
    }
    uniforms.bloodMap.value = a.texture;
    renderer.setRenderTarget(prevTarget); renderer.autoClear = prevAuto;
  }
  function clear() {
    const prev = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    for (const t of [a, b]) { renderer.setRenderTarget(t); renderer.clear(true, false, false); }
    renderer.setRenderTarget(prev); renderer.setClearColor(cc, ca);
    nD = 0;
  }
  clear();
  return { spill, step, clear, mesh: overlay };
}

// two layers of smooth value noise in 0..1
function valueNoise(W, H) {
  const out = [new Float32Array(W * H), new Float32Array(W * H)];
  const octaves = [[[10, 0.55], [4, 0.3], [1.7, 0.15]], [[3, 0.6], [1.2, 0.4]]]; // [cell size in texels... scaled below, weight]
  for (let l = 0; l < 2; l++) {
    for (const [scaleM, wgt] of octaves[l]) {
      const cs = scaleM * 8, gw = Math.ceil(W / cs) + 2, gh = Math.ceil(H / cs) + 2;
      const g = new Float32Array(gw * gh); for (let i = 0; i < g.length; i++) g[i] = Math.random();
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const fx = x / cs, fy = y / cs, ix = Math.floor(fx), iy = Math.floor(fy);
        let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        const v00 = g[ix + iy * gw], v10 = g[ix + 1 + iy * gw], v01 = g[ix + (iy + 1) * gw], v11 = g[ix + 1 + (iy + 1) * gw];
        out[l][x + y * W] += wgt * ((v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty);
      }
    }
  }
  return out;
}
