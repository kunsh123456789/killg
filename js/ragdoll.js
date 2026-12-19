// Verlet ragdolls for corpses. Joint positions are simulated as points held together by
// stick constraints; the enemy's existing bone groups are then turned to follow them, so
// wounds, gashes, stumps and hanging guts attached to the body ride along. Parts that get
// cut or blown off drop out of the simulation automatically.
import * as THREE from 'three';
const V3 = THREE.Vector3, Q = THREE.Quaternion;
export const RAG_H = 1 / 120;
const G = -16;

// point layout: which body part a point belongs to (null = core torso/pelvis)
const PTS = [
  ['pelvis', 'hips'], ['front', 'hips'], ['hipL', 'hips'], ['hipR', 'hips'],
  ['neck', 'torso'], ['shL', 'torso'], ['shR', 'torso'],
  ['headTop', 'head'],
  ['elL', 'armL'], ['haL', 'armL'], ['elR', 'armR'], ['haR', 'armR'],
  ['knL', 'legL'], ['ftL', 'legL'], ['knR', 'legR'], ['ftR', 'legR'],
];
const IDX = Object.fromEntries(PTS.map((p, i) => [p[0], i]));
const RAD = { headTop: 0.11, pelvis: 0.12, front: 0.08, neck: 0.09, shL: 0.08, shR: 0.08 };
const MASS = { pelvis: 4, front: 3, hipL: 3, hipR: 3, neck: 3, shL: 2.5, shR: 2.5, headTop: 1.6 };

const _a = new V3(), _b = new V3(), _c = new V3(), _m = new THREE.Matrix4(), _q = new Q();
// an orthonormal frame from a primary axis and a hint direction
function frame(axis, hint, alt, out) {
  _a.copy(axis).normalize();
  _b.copy(hint).addScaledVector(_a, -hint.dot(_a));
  if (_b.lengthSq() < 1e-4) { _b.copy(alt).addScaledVector(_a, -alt.dot(_a)); if (_b.lengthSq() < 1e-6) _b.set(0, 1, 0).addScaledVector(_a, -_a.y); }
  _b.normalize(); _c.crossVectors(_a, _b);
  return out.setFromRotationMatrix(_m.makeBasis(_a, _b, _c));
}

export function makeRagdoll(e, free) {
  e.root.updateMatrixWorld(true);
  const W = (o, x = 0, y = 0, z = 0) => o.localToWorld(new V3(x, y, z));
  const L = e.lost;
  const pos = {
    pelvis: W(e.hips), front: W(e.hips, 0, 0, 0.16), hipL: W(e.legL.hp), hipR: W(e.legR.hp),
    neck: W(e.neck), shL: W(e.armL.sh), shR: W(e.armR.sh), headTop: W(e.headG, 0, 0.2, 0.01),
    elL: W(e.armL.el), haL: W(e.armL.hand, 0, -0.07, 0), elR: W(e.armR.el), haR: W(e.armR.hand, 0, -0.07, 0),
    knL: W(e.legL.kn), ftL: W(e.legL.kn, 0, -0.43, 0.04), knR: W(e.legR.kn), ftR: W(e.legR.kn, 0, -0.43, 0.04),
  };
  // the torso group may already be gone (body sawn in half before death): use hips-relative guesses
  if (L.torso) { pos.neck = W(e.hips, 0, 0.55, 0); pos.shL = W(e.hips, -0.18, 0.5, 0); pos.shR = W(e.hips, 0.18, 0.5, 0); }
  const s = e.scale || 1;
  const p = PTS.map(([n]) => pos[n].clone()), prev = p.map(v => v.clone());
  const r = PTS.map(([n]) => (RAD[n] || 0.065) * s), im = PTS.map(([n]) => 1 / (MASS[n] || 1));
  const sticks = [];
  const stick = (a, b, kind = 0, k = 1) => { const i = IDX[a], j = IDX[b]; sticks.push([i, j, p[i].distanceTo(p[j]) * k, kind]); };
  // core: pelvis block and chest block are rigid together (all pairs)
  const core = ['pelvis', 'front', 'hipL', 'hipR', 'neck', 'shL', 'shR'];
  for (let i = 0; i < core.length; i++) for (let j = i + 1; j < core.length; j++) stick(core[i], core[j]);
  stick('neck', 'headTop'); stick('headTop', 'shL', 1, 0.82); stick('headTop', 'shR', 1, 0.82); stick('headTop', 'pelvis', 1, 0.9); stick('headTop', 'front', 1, 0.75);
  for (const sd of ['L', 'R']) {
    stick('sh' + sd, 'el' + sd); stick('el' + sd, 'ha' + sd); stick('sh' + sd, 'ha' + sd, 1, 0.35);
    stick('hip' + sd, 'kn' + sd); stick('kn' + sd, 'ft' + sd); stick('hip' + sd, 'ft' + sd, 1, 0.42);
    stick('pelvis', 'kn' + sd, 1, 0.75); stick('front', 'kn' + sd, 1, 0.5);
  }
  const rd = { e, p, prev, r, im, sticks, free, acc: 0, still: 0, asleep: false, onHit: null, vy: new Float32Array(PTS.length), bodies: [] };
  // bone groups driven by the points: [group, part, origin point, axis(from,to), hint fn]
  const fwd = () => _c.copy(p[IDX.front]).sub(p[IDX.pelvis]);
  const hipX = () => new V3().subVectors(p[IDX.hipR], p[IDX.hipL]);
  const shX = () => new V3().subVectors(p[IDX.shR], p[IDX.shL]);
  const add = (g, part, from, to, hint, alt) => {
    if (!g) return;
    const f = frame(new V3().subVectors(p[IDX[to]], p[IDX[from]]), hint(), alt(), new Q());
    g.updateWorldMatrix(true, false);
    rd.bodies.push({ g, part, from, to, hint, alt, off: f.invert().multiply(g.getWorldQuaternion(new Q())) });
  };
  const up = () => new V3(0, 1, 0);
  add(e.hips, 'hips', 'hipL', 'hipR', () => fwd().clone(), up);
  if (!L.torso) {
    add(e.neck, 'head', 'neck', 'headTop', shX, () => fwd().clone());
    add(e.armL.sh, 'armL', 'shL', 'elL', shX, () => fwd().clone());
    add(e.armL.el, 'armL', 'elL', 'haL', shX, () => fwd().clone());
    add(e.armR.sh, 'armR', 'shR', 'elR', shX, () => fwd().clone());
    add(e.armR.el, 'armR', 'elR', 'haR', shX, () => fwd().clone());
  }
  add(e.legL.hp, 'legL', 'hipL', 'knL', hipX, () => fwd().clone());
  add(e.legL.kn, 'legL', 'knL', 'ftL', hipX, () => fwd().clone());
  add(e.legR.hp, 'legR', 'hipR', 'knR', hipX, () => fwd().clone());
  add(e.legR.kn, 'legR', 'knR', 'ftR', hipX, () => fwd().clone());
  return rd;
}

function activeMask(rd) {
  const L = rd.e.lost;
  return PTS.map(([, part]) => part === 'hips' ? true : part === 'torso' ? !L.torso : !L[part] && !(part !== 'head' && part.startsWith('arm') && L.torso) && !(part === 'head' && L.torso));
}

function step(rd, on) {
  const { p, prev, r, im, sticks, free } = rd, n = p.length, h2 = RAG_H * RAG_H;
  let moved = 0;
  for (let i = 0; i < n; i++) {
    if (!on[i]) continue;
    const a = p[i], b = prev[i];
    const vx = (a.x - b.x) * 0.998, vy = (a.y - b.y) * 0.998, vz = (a.z - b.z) * 0.998;
    rd.vy[i] = vy / RAG_H;
    b.copy(a); a.x += vx; a.y += vy + G * h2; a.z += vz;
    moved = Math.max(moved, Math.abs(vx) + Math.abs(vy) + Math.abs(vz));
  }
  for (let it = 0; it < 8; it++) {
    for (const [i, j, len, kind] of sticks) {
      if (!on[i] || !on[j]) continue;
      const a = p[i], b = p[j];
      _a.subVectors(b, a); const d = _a.length() || 1e-6;
      if (kind === 1 && d >= len) continue;
      const w = im[i] + im[j], k = (d - len) / (d * w);
      a.addScaledVector(_a, k * im[i]); b.addScaledVector(_a, -k * im[j]);
    }
    // knees only bend forward
    _b.subVectors(p[IDX.front], p[IDX.pelvis]).normalize();
    for (const sd of ['L', 'R']) {
      const kn = IDX['kn' + sd]; if (!on[kn]) continue;
      _c.addVectors(p[IDX['hip' + sd]], p[IDX['ft' + sd]]).multiplyScalar(0.5);
      const d = _a.subVectors(p[kn], _c).dot(_b);
      if (d < 0) p[kn].addScaledVector(_b, -d * 0.8);
    }
    for (let i = 0; i < n; i++) {
      if (!on[i]) continue;
      const a = p[i];
      if (a.y < r[i]) a.y = r[i];
      if (!free(a.x, a.z, r[i] * 0.7)) {
        const b = prev[i];
        if (free(b.x, a.z, r[i] * 0.7)) a.x = b.x; else if (free(a.x, b.z, r[i] * 0.7)) a.z = b.z; else { a.x = b.x; a.z = b.z; }
      }
    }
  }
  // floor friction and impacts
  for (let i = 0; i < n; i++) {
    if (!on[i]) continue;
    const a = p[i], b = prev[i];
    if (a.y <= r[i] + 0.004) {
      a.x = b.x + (a.x - b.x) * 0.9; a.z = b.z + (a.z - b.z) * 0.9;
      if (rd.vy[i] < -2.6 && rd.onHit) rd.onHit(a, -rd.vy[i], PTS[i][0]);
      rd.vy[i] = 0;
    }
  }
  return moved;
}

// turn the bone groups to follow the points
function pose(rd) {
  const { p, e } = rd;
  for (const b of rd.bodies) {
    if (b.part !== 'hips' && (e.lost[b.part] || (e.lost.torso && b.part !== 'hips' && !b.part.startsWith('leg')))) continue;
    if (!b.g.parent) continue;
    const pa = p[IDX[b.from]], pb = p[IDX[b.to]];
    frame(_a.subVectors(pb, pa).clone(), b.hint(), b.alt(), _q).multiply(b.off);
    b.g.parent.updateWorldMatrix(true, false);
    const pq = new Q().setFromRotationMatrix(_m.extractRotation(b.g.parent.matrixWorld));
    b.g.quaternion.copy(pq.invert().multiply(_q));
    if (b.part === 'hips') b.g.position.copy(b.g.parent.worldToLocal(p[IDX.pelvis].clone()));
    if (b.pin) { // place the group so that its pinned local point lands on the joint
      b.g.updateMatrixWorld(true);
      const now = b.g.localToWorld(b.pinLocal.clone()), want = p[IDX[b.pin]];
      b.g.position.add(b.g.parent.worldToLocal(want.clone()).sub(b.g.parent.worldToLocal(now)));
    }
    b.g.updateMatrixWorld(true);
  }
  e.x = p[IDX.pelvis].x; e.z = p[IDX.pelvis].z;
}

export function updateRagdoll(rd, dt) {
  if (rd.asleep) return;
  const on = activeMask(rd);
  rd.acc = Math.min(rd.acc + dt, RAG_H * 6);
  while (rd.acc >= RAG_H) {
    rd.acc -= RAG_H;
    const m = step(rd, on);
    if (m < 0.0008) rd.still++; else rd.still = 0;
  }
  pose(rd);
  if (rd.still > 90) rd.asleep = true;
}

// push the body: velocity `v` applied around `at`, strongest at the nearest joint
export function ragImpulse(rd, at, v, radius = 0.35) {
  const on = activeMask(rd);
  let best = -1, bd = 1e9;
  rd.p.forEach((q, i) => { if (on[i]) { const d = q.distanceTo(at); if (d < bd) { bd = d; best = i; } } });
  rd.p.forEach((q, i) => {
    if (!on[i]) return;
    const d = q.distanceTo(at), w = i === best ? 1 : Math.max(0, 1 - d / radius) * 0.6;
    if (w > 0) rd.prev[i].addScaledVector(v, -w * RAG_H);
  });
  rd.asleep = false; rd.still = 0;
}

// something walking through the body shoves it aside
export function ragShove(rd, x, z, rad, vx, vz) {
  const on = activeMask(rd);
  let hit = false;
  rd.p.forEach((q, i) => {
    if (!on[i] || q.y > 0.7) return;
    const dx = q.x - x, dz = q.z - z, d = Math.hypot(dx, dz), m = rad + rd.r[i];
    if (d < m && d > 1e-4) {
      const k = (m - d) / d * 0.35; q.x += dx * k; q.z += dz * k;
      rd.prev[i].x -= vx * RAG_H * 0.3; rd.prev[i].z -= vz * RAG_H * 0.3;
      hit = true;
    }
  });
  if (hit) { rd.asleep = false; rd.still = 0; }
  return hit;
}

// saw the body in half: the chest and the pelvis stop being one rigid block, and the upper
// half becomes its own ragdoll (still a child of the enemy's root, so it can be shot and cut)
const LOWER = new Set(['pelvis', 'front', 'hipL', 'hipR', 'knL', 'ftL', 'knR', 'ftR'].map(n => IDX[n]));
export function ragSplit(rd) {
  if (rd.split) return; rd.split = true;
  rd.sticks = rd.sticks.filter(([i, j]) => LOWER.has(i) === LOWER.has(j));
  const e = rd.e, g = e.torso;
  e.root.attach(g);
  const hint = () => new V3().subVectors(rd.p[IDX.neck], rd.p[IDX.shL]);
  const alt = () => new V3(0, 1, 0);
  const f = frame(new V3().subVectors(rd.p[IDX.shR], rd.p[IDX.shL]), hint(), alt(), new Q());
  rd.bodies.splice(1, 0, { g, part: 'torso', from: 'shL', to: 'shR', hint, alt, off: f.invert().multiply(g.getWorldQuaternion(new Q())), pin: 'shL', pinLocal: g.worldToLocal(rd.p[IDX.shL].clone()) });
  rd.asleep = false; rd.still = 0;
}

export function ragPoint(rd, name) { return rd.p[IDX[name]]; }
