// Feira Furiosa — clear ground aim previews tailored to each weapon, enemy melee telegraphs,
// and the auto-aim target reticle. Zero geometry allocation per frame.

import * as THREE from 'three';

let _mat = null, _teleMat = null, _retMat = null;
function aimMat() {
  if (!_mat) {
    _mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
    _mat.userData.shared = true;
  }
  return _mat;
}
function teleMat() {
  if (!_teleMat) {
    _teleMat = new THREE.MeshBasicMaterial({ color: 0xff3b1f, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide });
    _teleMat.userData.shared = true;
  }
  return _teleMat;
}
function retMat() {
  if (!_retMat) {
    _retMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide });
    _retMat.userData.shared = true;
  }
  return _retMat;
}

function rectXZ(pos, col, x0, x1, z0, z1, y, hex) {
  const c = new THREE.Color(hex);
  const v = [[x0, y, z0], [x0, y, z1], [x1, y, z0], [x1, y, z0], [x0, y, z1], [x1, y, z1]];
  for (const p of v) { pos.push(p[0], p[1], p[2]); col.push(c.r, c.g, c.b); }
}

function geoFrom(pos, col) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

// Unit-length lane along +z (z from 0 to 1) with dark outline and cream centre
function laneGeo(width = 0.24) {
  const pos = [], col = [];
  const hw = width / 2 + 0.07, iw = width / 2;
  rectXZ(pos, col, -hw, hw, 0, 1, 0, 0x2b1b12);
  rectXZ(pos, col, -iw, iw, 0, 1, 0.004, 0xfff4d2);
  return geoFrom(pos, col);
}

// Ring with dark outer lip and bright inner band, unit outer radius 1
function ringGeo(fillHex = 0xffd23f, inner = 0.78) {
  const pos = [], col = [];
  const seg = 36;
  const ringBand = (r0, r1, hex) => {
    const c = new THREE.Color(hex);
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const pts = [
        [Math.cos(a0) * r0, Math.sin(a0) * r0], [Math.cos(a0) * r1, Math.sin(a0) * r1], [Math.cos(a1) * r1, Math.sin(a1) * r1],
        [Math.cos(a0) * r0, Math.sin(a0) * r0], [Math.cos(a1) * r1, Math.sin(a1) * r1], [Math.cos(a1) * r0, Math.sin(a1) * r0]
      ];
      for (const [x, z] of pts) { pos.push(x, 0, z); col.push(c.r, c.g, c.b); }
    }
  };
  ringBand(inner - 0.09, 1.0, 0x2b1b12);
  ringBand(inner, inner + 0.1, fillHex);
  ringBand(1.0, 1.04, 0x2b1b12);
  return geoFrom(pos, col);
}

function wedgeGeo(range, arc, fillHex = 0xffd23f) {
  const pos = [], col = [];
  const cf = new THREE.Color(fillHex), cd = new THREE.Color(0x2b1b12);
  const push = (x, z, c) => { pos.push(x, 0, z); col.push(c.r, c.g, c.b); };
  const N = Math.max(10, Math.round(arc * 18));
  for (let i = 0; i < N; i++) {
    const a0 = -arc / 2 + (arc * i) / N, a1 = -arc / 2 + (arc * (i + 1)) / N;
    // fill wedge
    push(0, 0, cf);
    push(Math.sin(a0) * (range - 0.1), Math.cos(a0) * (range - 0.1), cf);
    push(Math.sin(a1) * (range - 0.1), Math.cos(a1) * (range - 0.1), cf);
    // rim band
    push(Math.sin(a0) * (range - 0.1), Math.cos(a0) * (range - 0.1), cd);
    push(Math.sin(a0) * range, Math.cos(a0) * range, cd);
    push(Math.sin(a1) * range, Math.cos(a1) * range, cd);
    push(Math.sin(a0) * (range - 0.1), Math.cos(a0) * (range - 0.1), cd);
    push(Math.sin(a1) * range, Math.cos(a1) * range, cd);
    push(Math.sin(a1) * (range - 0.1), Math.cos(a1) * (range - 0.1), cd);
  }
  // side edge strips
  for (const s of [-1, 1]) {
    const a = s * arc / 2;
    const dx = Math.sin(a), dz = Math.cos(a);
    const nx = -dz * 0.09 * s, nz = dx * 0.09 * s;
    push(0, 0, cd); push(dx * range, dz * range, cd); push(dx * range + nx, dz * range + nz, cd);
    push(0, 0, cd); push(dx * range + nx, dz * range + nz, cd); push(nx, nz, cd);
  }
  return geoFrom(pos, col);
}

function reticleGeo() {
  const pos = [], col = [];
  // 4 corner L-ticks around unit square (-1..1)
  const q = (x0, x1, z0, z1) => rectXZ(pos, col, x0, x1, z0, z1, 0, 0xffd23f);
  q(-1, -0.45, -1, -0.72); q(-1, -0.72, -1, -0.45);
  q(0.45, 1, -1, -0.72); q(0.72, 1, -1, -0.45);
  q(-1, -0.45, 0.72, 1); q(-1, -0.72, 0.45, 1);
  q(0.45, 1, 0.72, 1); q(0.72, 1, 0.45, 1);
  return geoFrom(pos, col);
}

function castAimRay(world, x, z, dx, dz, maxD) {
  const hw = world.arena.halfW, hd = world.arena.halfD;
  const rects = world.solids();
  for (let d = 0.7; d <= maxD; d += 0.25) {
    const px = x + dx * d, pz = z + dz * d;
    if (Math.abs(px) > hw - 0.1 || Math.abs(pz) > hd - 0.1) return { d, nx: Math.abs(px) > hw - 0.3 ? (px > 0 ? -1 : 1) : 0, nz: Math.abs(pz) > hd - 0.3 ? (pz > 0 ? -1 : 1) : 0, hit: true };
    for (const r of rects) {
      if (Math.abs(px - r.x) < r.w / 2 + 0.1 && Math.abs(pz - r.z) < r.d / 2 + 0.1) {
        const prevX = x + dx * (d - 0.25), prevZ = z + dz * (d - 0.25);
        const nx = Math.abs(prevX - r.x) >= r.w / 2 ? (px > r.x ? -1 : 1) : 0;
        const nz = nx === 0 ? (pz > r.z ? -1 : 1) : 0;
        return { d: Math.max(0.5, d - 0.2), nx, nz, hit: true };
      }
    }
  }
  return { d: maxD, nx: 0, nz: 0, hit: false };
}

export function createAimSystem(scene) {
  const group = new THREE.Group();
  scene.add(group);

  let vendorId = '', lanes = [], targetRing = null, bounceRing = null, wedge = null;
  const lGeo = laneGeo(0.22);
  lGeo.userData.shared = true;
  const rGeoGold = ringGeo(0xffd23f, 0.72);
  rGeoGold.userData.shared = true;
  const rGeoWhite = ringGeo(0xfff4d2, 0.76);
  rGeoWhite.userData.shared = true;

  const reticle = new THREE.Mesh(reticleGeo(), retMat());
  reticle.visible = false;
  reticle.renderOrder = 5;
  scene.add(reticle);

  // shared enemy melee telegraphs: wide (wok) & narrow (umbrella)
  const teleWideGeo = wedgeGeo(2.9, 2.3, 0xff3b1f); teleWideGeo.userData.shared = true;
  const teleNarrowGeo = wedgeGeo(4.1, 0.5, 0xff3b1f); teleNarrowGeo.userData.shared = true;
  const telePool = [];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(i < 3 ? teleWideGeo : teleNarrowGeo, teleMat());
    m.visible = false;
    m.renderOrder = 3;
    scene.add(m);
    telePool.push(m);
  }

  function buildForVendor(v) {
    if (wedge && wedge.geometry && !wedge.geometry.userData.shared) wedge.geometry.dispose();
    for (const m of [...lanes, targetRing, bounceRing, wedge].filter(Boolean)) group.remove(m);
    lanes = []; targetRing = bounceRing = wedge = null;
    vendorId = v.id;
    const m = v.attack;
    const mkRing = geo => {
      const r = new THREE.Mesh(geo, aimMat());
      r.position.y = 0.075; r.renderOrder = 3; group.add(r); return r;
    };
    if (m.type === 'melee') {
      wedge = new THREE.Mesh(wedgeGeo(m.range + 0.55, m.arc + 0.18), aimMat());
      wedge.position.y = 0.08; wedge.renderOrder = 3; group.add(wedge);
    } else {
      const n = m.pellets || 1;
      for (let i = 0; i < n; i++) {
        const lm = new THREE.Mesh(lGeo, aimMat());
        lm.position.y = 0.07; lm.renderOrder = 3; group.add(lm);
        lanes.push(lm);
      }
      targetRing = mkRing(rGeoWhite);
      bounceRing = mkRing(rGeoGold);
    }
  }

  function sync(world, t) {
    if (!world || !world.player) { hideAll(); return; }
    const p = world.player;
    if (vendorId !== p.v.id) buildForVendor(p.v);
    const show = p.alive && !world.over;
    group.visible = show;

    if (show) {
      const m = p.v.attack;
      const ang = p.aimAngle;
      const dx = Math.sin(ang), dz = Math.cos(ang);
      const active = p.windupT > 0 || world.input.aiming || world.input.fire || world.projectiles.length > 0;
      aimMat().opacity = p.windupT > 0 ? 0.72 : (world.input.aiming ? 0.66 : 0.46);
      void active;

      if (m.type === 'melee') {
        wedge.visible = true;
        wedge.position.set(p.x, 0.08, p.z);
        wedge.rotation.y = ang;
      } else if (m.type === 'shot') {
        // straight lane + 1 wall bounce preview for coconuts
        const maxR = m.range || 12;
        const hit = castAimRay(world, p.x, p.z, dx, dz, maxR);
        const l0 = lanes[0];
        l0.visible = true;
        l0.position.set(p.x + dx * 0.8, 0.07, p.z + dz * 0.8);
        l0.rotation.y = ang;
        l0.scale.set(1, 1, Math.max(0.2, hit.d - 0.8));

        if (m.bounce > 0 && hit.hit) {
          // reflect direction on bounce normal
          let rx = dx, rz = dz;
          if (hit.nx) rx = -rx;
          if (hit.nz) rz = -rz;
          const len2 = Math.min(5.5, maxR - hit.d);
          if (lanes[1] && len2 > 0.3) {
            lanes[1].visible = true;
            lanes[1].position.set(p.x + dx * hit.d, 0.07, p.z + dz * hit.d);
            lanes[1].rotation.y = Math.atan2(rx, rz);
            lanes[1].scale.set(0.85, 1, len2);
          }
          if (bounceRing) {
            bounceRing.visible = true;
            bounceRing.position.set(p.x + dx * hit.d, 0.08, p.z + dz * hit.d);
            bounceRing.scale.setScalar(0.45);
          }
          if (targetRing) targetRing.visible = false;
        } else {
          if (lanes[1]) lanes[1].visible = false;
          if (bounceRing) bounceRing.visible = false;
          if (targetRing) {
            targetRing.visible = true;
            targetRing.position.set(p.x + dx * hit.d, 0.075, p.z + dz * hit.d);
            targetRing.scale.setScalar(0.5);
          }
        }
        for (let i = 1; i < lanes.length; i++) if (!(m.bounce > 0 && hit.hit && i === 1)) lanes[i].visible = false;
      } else {
        // robo fan or pipa boomerang or rosa lob landing circle
        const n = lanes.length;
        let reach = m.range || 9;
        if (m.type === 'boom') reach = Math.min(m.range || 10, m.speed * m.outTime);
        for (let i = 0; i < n; i++) {
          const lm = lanes[i];
          lm.visible = true;
          const off = n === 1 ? 0 : (i / (n - 1) - 0.5) * (m.spread || 0.3);
          const a = ang + off;
          const sdx = Math.sin(a), sdz = Math.cos(a);
          const h = n > 1 ? reach : castAimRay(world, p.x, p.z, sdx, sdz, reach).d;
          lm.position.set(p.x + sdx * 0.8, 0.07, p.z + sdz * 0.8);
          lm.rotation.y = a;
          lm.scale.set(n > 1 ? 0.75 : 1, 1, Math.max(0.2, h - 0.8));
        }
        if (targetRing) {
          targetRing.visible = true;
          if (m.type === 'lob') {
            const land = castAimRay(world, p.x, p.z, dx, dz, m.landDist || 9).d;
            targetRing.position.set(p.x + dx * land, 0.075, p.z + dz * land);
            targetRing.scale.setScalar((m.patch && m.patch.r) || 1.9);
          } else {
            const h = castAimRay(world, p.x, p.z, dx, dz, reach).d;
            targetRing.position.set(p.x + dx * h, 0.075, p.z + dz * h);
            targetRing.scale.setScalar(0.55);
          }
        }
        if (bounceRing) bounceRing.visible = false;
      }
    }

    // auto-aim reticle under the rival auto-aim would pick
    reticle.visible = false;
    if (show) {
      let best = null, bd = Infinity;
      const locked = p.windupT > 0 ? null : null; void locked;
      for (const o of world.units) {
        if (!o.alive || o === p) continue;
        if (world.mode === 'crate' && o.team === p.team) continue;
        if (o.hidden && Math.hypot(o.x - p.x, o.z - p.z) > 4.5) continue;
        const d = Math.hypot(o.x - p.x, o.z - p.z);
        if (d < bd) { bd = d; best = o; }
      }
      if (best && (world.input.aiming || p.windupT > 0 || world.input.fire || p.cooldown > 0)) {
        reticle.visible = true;
        reticle.position.set(best.x, 0.09, best.z);
        reticle.rotation.y = t * 2.4;
        reticle.scale.setScalar(best.radius + 0.55);
      }
    }

    // enemy melee wind-up telegraphs (fair red arcs before swings land)
    for (const m of telePool) m.visible = false;
    for (const u of world.units) {
      if (u === p || !u.alive || u.windupT <= 0 || u.windupSuper || u.v.attack.type !== 'melee') continue;
      if (world.mode === 'crate' && u.team === p.team) continue;
      const wide = u.v.id === 'pastel';
      let slot = null;
      for (let k = wide ? 0 : 3; k < (wide ? 3 : 6); k++) {
        if (!telePool[k].visible) { slot = telePool[k]; break; }
      }
      if (!slot) continue;
      slot.visible = true;
      slot.position.set(u.x, 0.085, u.z);
      slot.rotation.y = u.windupAngle;
    }
  }

  function hideAll() {
    group.visible = false;
    reticle.visible = false;
    for (const m of telePool) m.visible = false;
  }

  return { sync, hideAll };
}
