// Feira Furiosa — pooled visual effects: three instanced pools (sparks/confetti,
// round fruit, wooden planks = 3 draw calls total), crescent slashes, ground rings
// and sustained super emitters (petals, steam, juice bubbles, wind).

import * as THREE from 'three';

const _d = new THREE.Object3D();
const _c = new THREE.Color();
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);

function makePool(grp, geo, cap, mat) {
  const mesh = new THREE.InstancedMesh(geo, mat, cap);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  for (let i = 0; i < cap; i++) { mesh.setMatrixAt(i, _zero); mesh.setColorAt(i, _c.setHex(0xffffff)); }
  grp.add(mesh);
  const f32 = () => new Float32Array(cap);
  return {
    mesh, cap, cursor: 0,
    px: f32(), py: f32(), pz: f32(), vx: f32(), vy: f32(), vz: f32(),
    life: f32(), maxL: f32(), grav: f32(), drag: f32(), bnc: f32(), floor: f32(),
    sx: f32(), sy: f32(), sz: f32(), spin: f32(), rx: f32(), flat: new Uint8Array(cap)
  };
}

let pools = [], grp = null;

const RING_N = 16;
const rings = [];
const arcs = [];
const emitters = [];

const PALETTE_CONFETTI = [0xe8452c, 0xffc531, 0x22a08e, 0xfaf0d8, 0xe85b9a, 0x3b8ed9];
const FRUIT_COLS = [0xff8c1a, 0xffa726, 0xe5392b, 0xffd23f, 0x84c93c, 0xff6d3a];
const WOOD_COLS = [0xc9965c, 0xb58148, 0x9c6b3b, 0xd9a66a, 0x3d9c82, 0xd84a30];

export function initFx(scene) {
  grp = new THREE.Group();
  scene.add(grp);
  const lam = new THREE.MeshLambertMaterial({ color: 0xffffff });
  pools = [
    makePool(grp, new THREE.BoxGeometry(1, 1, 1), 260, lam),
    makePool(grp, new THREE.SphereGeometry(0.5, 8, 6), 120, lam),
    makePool(grp, new THREE.BoxGeometry(1, 1, 1), 90, lam)
  ];

  const ringGeo = new THREE.RingGeometry(0.87, 1, 36);
  for (let i = 0; i < RING_N; i++) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
      color: 0xffd23f, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide
    }));
    m.rotation.x = -Math.PI / 2;
    m.visible = false;
    m.renderOrder = 4;
    grp.add(m);
    rings.push({ mesh: m, life: 0, max: 1, r0: 0.3, r1: 2 });
  }

  const wideGeo = new THREE.RingGeometry(0.74, 1.0, 24, 1, -1.15 + Math.PI / 2, 2.3);
  const narrowGeo = new THREE.RingGeometry(0.7, 1.0, 12, 1, -0.3 + Math.PI / 2, 0.6);
  for (let i = 0; i < 8; i++) {
    const wide = i < 4;
    const m = new THREE.Mesh(wide ? wideGeo : narrowGeo, new THREE.MeshBasicMaterial({
      color: 0xffe3a3, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide
    }));
    m.rotation.x = -Math.PI / 2;
    m.visible = false;
    m.renderOrder = 4;
    grp.add(m);
    arcs.push({ mesh: m, life: 0, max: 0.22, range: 2, wide });
  }
}

function emit(pi, x, y, z, vX, vY, vZ, color, sX, sY, sZ, life, grav, drag = 0.8, bounce = 0.35, floor = 0.05, flat = 0) {
  if (!pools.length) return;
  const p = pools[pi];
  const i = p.cursor;
  p.cursor = (p.cursor + 1) % p.cap;
  p.px[i] = x; p.py[i] = y; p.pz[i] = z;
  p.vx[i] = vX; p.vy[i] = vY; p.vz[i] = vZ;
  p.life[i] = life; p.maxL[i] = life;
  p.grav[i] = grav; p.drag[i] = drag; p.bnc[i] = bounce; p.floor[i] = floor;
  p.sx[i] = sX; p.sy[i] = sY; p.sz[i] = sZ;
  p.spin[i] = (Math.random() - 0.5) * 11;
  p.rx[i] = Math.random() * 6.28;
  p.flat[i] = flat;
  p.mesh.setColorAt(i, _c.setHex(color));
  if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true;
}

export function addSparks(x, z, n, color, speed = 4, y = 0.7) {
  if (!isFinite(x) || !isFinite(z)) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.35 + Math.random() * 0.8);
    const sc = 0.09 + Math.random() * 0.1;
    emit(0, x, y + Math.random() * 0.4, z, Math.cos(a) * sp, 2.5 + Math.random() * 3.5, Math.sin(a) * sp,
      color, sc, sc, sc, 0.3 + Math.random() * 0.25, 11, 0.8, 0.3, 0.05);
  }
}

export function addConfetti(x, z, n = 40) {
  if (!isFinite(x) || !isFinite(z)) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1.5 + Math.random() * 4.5;
    emit(0, x + (Math.random() - 0.5), 2.4 + Math.random() * 1.6, z + (Math.random() - 0.5),
      Math.cos(a) * sp, 4.5 + Math.random() * 5.5, Math.sin(a) * sp,
      PALETTE_CONFETTI[i % PALETTE_CONFETTI.length], 0.15, 0.02, 0.21,
      1.6 + Math.random() * 1.1, 3.2, 2.2, 0.2, 0.03, 1);
  }
}

export function addFruitPlanks(x, z, big = true) {
  if (!isFinite(x) || !isFinite(z)) return;
  const nf = big ? 26 : 4;
  const np = big ? 20 : 2;
  for (let i = 0; i < nf; i++) {
    const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * (big ? 6 : 3.5);
    const s = 0.24 + Math.random() * 0.16;
    emit(1, x + Math.cos(a) * 0.6, 1.3 + Math.random() * 0.9, z + Math.sin(a) * 0.6,
      Math.cos(a) * sp, 4 + Math.random() * 5, Math.sin(a) * sp,
      FRUIT_COLS[i % FRUIT_COLS.length], s, s, s, 1.5 + Math.random() * 0.8, 16, 0.5, 0.45, s * 0.5);
  }
  for (let i = 0; i < np; i++) {
    const a = Math.random() * Math.PI * 2, sp = 1.8 + Math.random() * (big ? 5.5 : 3);
    emit(2, x + (Math.random() - 0.5) * 1.2, 1.4 + Math.random() * 1.2, z + (Math.random() - 0.5) * 1.2,
      Math.cos(a) * sp, 3.5 + Math.random() * 4.5, Math.sin(a) * sp,
      WOOD_COLS[i % WOOD_COLS.length], 0.55 + Math.random() * 0.4, 0.07, 0.15,
      1.8 + Math.random() * 0.9, 15, 0.5, 0.3, 0.04);
  }
}

export function addBurstTheme(x, z, kind) {
  switch (kind) {
    case 'juice':
      addSparks(x, z, 6, 0xff9a17, 4.5, 0.7);
      addSparks(x, z, 2, 0xffd23f, 3, 0.7);
      break;
    case 'coconut':
      addSparks(x, z, 6, 0x8b5a2e, 5, 0.6);
      addSparks(x, z, 3, 0xf4e3c1, 3.5, 0.6);
      break;
    case 'leaf':
      addSparks(x, z, 6, 0x5ec467, 4, 0.5);
      addSparks(x, z, 4, 0xe84485, 3.2, 0.5);
      break;
    case 'oil':
      addSparks(x, z, 8, 0xff8c1a, 5.5, 0.9);
      addSparks(x, z, 4, 0xffd34d, 4, 0.9);
      break;
    default:
      addSparks(x, z, 4, 0xffe0a3, 4, 0.7);
  }
}

// Huge vendor-specific super bursts (ring + custom particles + lingering emitter)
export function addSuperBurst(kind, x, z, angle = 0) {
  addRing(x, z, 0.5, 5.4, 0.5, 0xffc531);
  switch (kind) {
    case 'coco': {
      // earth-shaking golden dust + flying husk chips
      for (let i = 0; i < 34; i++) {
        const a = Math.random() * Math.PI * 2, sp = 4 + Math.random() * 7;
        emit(0, x, 0.35, z, Math.cos(a) * sp, 1.5 + Math.random() * 4, Math.sin(a) * sp,
          i % 3 ? 0xd8b078 : 0x8b5a2e, 0.18, 0.18, 0.18, 0.55 + Math.random() * 0.3, 9, 2.2, 0.2, 0.05);
      }
      addRing(x, z, 0.6, 7.5, 0.65, 0xe8a838);
      break;
    }
    case 'pastel': {
      // boiling oil eruption — droplets fountain high & fall back
      for (let i = 0; i < 55; i++) {
        const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 8;
        const cols = [0xff6a12, 0xffa21f, 0xffd23f, 0xe8452c];
        emit(0, x, 0.8, z, Math.cos(a) * sp, 6 + Math.random() * 7, Math.sin(a) * sp,
          cols[i % 4], 0.14 + Math.random() * 0.1, 0.14, 0.14, 0.7 + Math.random() * 0.5, 15, 0.4, 0.3, 0.04);
      }
      addRing(x, z, 0.8, 4.8, 0.55, 0xff7a1a);
      addEmitter(x, z, 3.6, 2.2, 'steam');
      break;
    }
    case 'guarda': {
      // parasol flash: silver & gold sparkles + twin sword glints
      addSparks(x, z, 30, 0xbdf6ff, 8, 1.3);
      addSparks(x, z, 20, 0xffd23f, 6, 1.3);
      addRing(x, z, 0.8, 3.6, 0.45, 0x7ef0ff);
      addRing(x, z, 0.5, 2.8, 0.6, 0xffe27a);
      break;
    }
    case 'rosa':
    case 'thornRing':
      addEmitter(x, z, kind === 'thornRing' ? 4.7 : 4.2, 3.0, 'petals');
      addSparks(x, z, 30, 0xe84485, 6, 0.8);
      addSparks(x, z, 24, 0x4ec467, 5, 0.5);
      break;
    case 'pipa': {
      // cyclone of wind streaks & flying leaves
      for (let i = 0; i < 44; i++) {
        const a = (i / 44) * Math.PI * 2, sp = 8 + Math.random() * 5;
        const cols = [0x8ef2e6, 0xffffff, 0xd9fff8, 0x5ec467];
        emit(0, x + Math.cos(a) * 0.8, 0.4 + Math.random() * 1.8, z + Math.sin(a) * 0.8,
          Math.cos(a) * sp, 1 + Math.random() * 3, Math.sin(a) * sp,
          cols[i % 4], 0.38, 0.05, 0.12, 0.45 + Math.random() * 0.3, 1.5, 1.8, 0, 0.3, 1);
      }
      addRing(x, z, 0.8, 6.4, 0.5, 0x8ef2e6);
      addRing(x, z, 0.5, 5.2, 0.65, 0xffffff);
      addEmitter(x, z, 4.2, 1.5, 'wind');
      break;
    }
    case 'robo':
    case 'geyser': {
      // instant juice geyser fountain + continuing bubbles
      for (let i = 0; i < 48; i++) {
        const a = Math.random() * Math.PI * 2, rr = Math.random() * 2.2;
        const cols = [0xff9a17, 0xffb42a, 0xdff8ff, 0xff7a1a];
        emit(0, x + Math.cos(a) * rr, 0.3, z + Math.sin(a) * rr,
          Math.cos(a) * (1.5 + Math.random() * 4), 8 + Math.random() * 7, Math.sin(a) * (1.5 + Math.random() * 4),
          cols[i % 4], 0.2, 0.2, 0.2, 1.0 + Math.random() * 0.4, 18, 0.4, 0.35, 0.05);
      }
      addRing(x, z, 0.6, 4.3, 0.55, 0xff9a17);
      addEmitter(x, z, 3.2, 2.4, 'juice');
      break;
    }
  }
}

export function addEmitter(x, z, r, life, kind) {
  if (emitters.length >= 8) emitters.shift();
  emitters.push({ x, z, r, life, max: life, kind });
}

export function addRing(x, z, r0, r1, lifeSec, color) {
  if (!rings.length || !isFinite(x) || !isFinite(z)) return;
  const slot = rings.find(r => r.life <= 0) || rings[0];
  slot.life = lifeSec; slot.max = lifeSec;
  slot.r0 = r0; slot.r1 = r1;
  slot.mesh.position.set(x, 0.12, z);
  slot.mesh.material.color.setHex(color);
  slot.mesh.scale.setScalar(Math.max(0.05, r0));
  slot.mesh.visible = true;
}

export function addSwing(x, z, angle, range, arc, color) {
  const slot = arcs.find(a => (arc > 1.2) === a.wide && a.life <= 0) || arcs.find(a => (arc > 1.2) === a.wide) || arcs[0];
  slot.life = 0.24; slot.max = 0.24; slot.range = range;
  slot.mesh.rotation.set(0, 0, 0);
  slot.mesh.rotateX(-Math.PI / 2);
  slot.mesh.rotateZ(angle - Math.PI);
  slot.mesh.scale.setScalar(range * 0.75);
  slot.mesh.position.set(x, 0.95, z);
  slot.mesh.material.color.setHex(color || 0xffd27a);
  slot.mesh.material.opacity = 0.9;
  slot.mesh.visible = true;

  const n = arc > 1.2 ? 8 : 5;
  for (let i = 0; i < n; i++) {
    const a = angle - arc / 2 + (arc * (i + 0.5)) / n;
    const d = range * 0.8;
    addSparks(x + Math.sin(a) * d, z + Math.cos(a) * d, 1, color || 0xffb347, 2.6, 0.95);
  }
}

function updatePool(p, dt, t) {
  let dirty = false;
  for (let i = 0; i < p.cap; i++) {
    if (p.life[i] <= 0) continue;
    dirty = true;
    p.life[i] -= dt;
    if (p.life[i] <= 0) { p.mesh.setMatrixAt(i, _zero); continue; }
    const damp = Math.max(0, 1 - p.drag[i] * dt);
    p.vx[i] *= damp; p.vz[i] *= damp;
    p.vy[i] -= p.grav[i] * dt;
    p.px[i] += p.vx[i] * dt;
    p.py[i] += p.vy[i] * dt;
    p.pz[i] += p.vz[i] * dt;
    if (p.py[i] < p.floor[i]) {
      p.py[i] = p.floor[i];
      p.vy[i] = Math.abs(p.vy[i]) * p.bnc[i];
      p.vx[i] *= 0.55; p.vz[i] *= 0.55;
      if (Math.abs(p.vy[i]) < 0.4) p.vy[i] = 0;
    }
    const k = p.life[i] / p.maxL[i];
    const fade = k < 0.28 ? k / 0.28 : 1;
    const flutter = p.flat[i] ? Math.sin(t * 14 + i) * 0.55 : 0;
    _d.position.set(p.px[i], p.py[i], p.pz[i]);
    if (p.floor[i] > 0 && p.py[i] <= p.floor[i] + 0.005 && p.vy[i] === 0) {
      // resting on ground: lie flat
      _d.rotation.set(0, p.rx[i], 0);
    } else {
      _d.rotation.set(p.rx[i] + (p.maxL[i] - p.life[i]) * p.spin[i], flutter + p.rx[i], (p.maxL[i] - p.life[i]) * p.spin[i] * 0.6);
    }
    _d.scale.set(p.sx[i] * fade, p.sy[i] * fade, p.sz[i] * fade);
    _d.updateMatrix();
    p.mesh.setMatrixAt(i, _d.matrix);
  }
  if (dirty) p.mesh.instanceMatrix.needsUpdate = true;
}

export function updateFx(dt, t) {
  if (!pools.length) return;
  for (const p of pools) updatePool(p, dt, t);

  // sustained emitters
  for (let i = emitters.length - 1; i >= 0; i--) {
    const e = emitters[i];
    e.life -= dt;
    if (e.life <= 0) { emitters.splice(i, 1); continue; }
    const rate = e.kind === 'petals' ? 26 : e.kind === 'juice' ? 30 : 22;
    const count = Math.floor(rate * dt + Math.random());
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const rr = Math.random() * e.r;
      const x = e.x + Math.cos(a) * rr, z = e.z + Math.sin(a) * rr;
      if (e.kind === 'petals') {
        const cols = [0xe84485, 0xf2669c, 0xffc531, 0x7cc45e];
        emit(0, x, 0.4 + Math.random() * 1.6, z, (Math.random() - 0.5) * 1.5, 1.2 + Math.random() * 2, (Math.random() - 0.5) * 1.5,
          cols[k % 4], 0.14, 0.03, 0.11, 1.1, 2.4, 1.2, 0, 0.04, 1);
      } else if (e.kind === 'steam') {
        emit(0, x, 0.2, z, (Math.random() - 0.5) * 1.4, 2.2 + Math.random() * 2, (Math.random() - 0.5) * 1.4,
          k % 2 ? 0xff9a1f : 0xffe4a8, 0.15, 0.15, 0.15, 0.55, -2, 1, 0, 0.2, 0);
      } else if (e.kind === 'wind') {
        emit(0, e.x + Math.cos(a) * e.r * 0.8, 0.4 + Math.random() * 1.2, e.z + Math.sin(a) * e.r * 0.8,
          -Math.sin(a) * 10, 1.5, Math.cos(a) * 10, k % 2 ? 0xbef8f0 : 0xffffff, 0.3, 0.04, 0.1, 0.4, 0, 0.4, 0, 0.3, 1);
      } else if (e.kind === 'juice') {
        emit(0, e.x + (Math.random() - 0.5) * 2, 0.3, e.z + (Math.random() - 0.5) * 2,
          (Math.random() - 0.5) * 4, 7 + Math.random() * 6, (Math.random() - 0.5) * 4,
          k % 4 === 0 ? 0xdff8ff : (k % 3 === 0 ? 0xffd23f : 0xff9a17), 0.18, 0.18, 0.18, 0.9, 17, 0.4, 0.3, 0.05);
      }
    }
  }

  for (const r of rings) {
    if (r.life <= 0) { r.mesh.visible = false; continue; }
    r.life -= dt;
    if (r.life <= 0) { r.mesh.visible = false; continue; }
    const k = 1 - r.life / r.max;
    const ease = 1 - (1 - k) * (1 - k);
    r.mesh.scale.setScalar(Math.max(0.05, r.r0 + (r.r1 - r.r0) * ease));
    r.mesh.material.opacity = Math.max(0, (1 - k) * 0.9);
  }

  for (const a of arcs) {
    if (a.life <= 0) { a.mesh.visible = false; continue; }
    a.life -= dt;
    if (a.life <= 0) { a.mesh.visible = false; continue; }
    const k = 1 - a.life / a.max;
    a.mesh.scale.setScalar(a.range * (0.65 + k * 0.4));
    a.mesh.material.opacity = (1 - k) * 0.9;
  }
}

export function clearFx() {
  for (const p of pools) {
    p.life.fill(0);
    for (let i = 0; i < p.cap; i++) p.mesh.setMatrixAt(i, _zero);
    p.mesh.instanceMatrix.needsUpdate = true;
  }
  emitters.length = 0;
  for (const r of rings) { r.life = 0; r.mesh.visible = false; }
  for (const a of arcs) { a.life = 0; a.mesh.visible = false; }
}
