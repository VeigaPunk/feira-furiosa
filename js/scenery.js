// Feira Furiosa — perimeter scenery, string lights, bunting, palms, golden crate, projectiles & hazards.
import * as THREE from 'three';
import { Builder, vcMat, shade, mix } from './geo.js';
import { basicVcMat, doubleVcMat, signMaterial } from './props.js';

/* ---------------- palm trees (outside walls — cast long golden shadows) ---------------- */

export function palmInto(b, x, z, scale = 1, seed = 1) {
  const lean = 0.12 * (seed % 2 ? 1 : -1);
  let cx = x, cy = 0, cz = z;
  const segs = 9;
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    const h = 0.48 * scale;
    cx += lean * scale * t * 0.6;
    cy += h * 0.92;
    b.cyl((0.19 - t * 0.07) * scale, (0.21 - t * 0.07) * scale, h, 8, cx, cy, cz, i % 2 ? 0x9a7852 : 0x876744, 0, 0, -lean * t);
  }
  const topX = cx + lean * 0.4, topY = cy + 0.2 * scale, topZ = cz;
  // coconuts cluster
  b.sph(0.18 * scale, topX + 0.14, topY - 0.1, topZ + 0.1, 0x6e4a24);
  b.sph(0.17 * scale, topX - 0.14, topY - 0.12, topZ + 0.12, 0x7b532b);
  b.sph(0.17 * scale, topX, topY - 0.12, topZ - 0.16, 0x6e4a24);
  // 9 drooping fronds made of 5 tapering segments each
  for (let f = 0; f < 9; f++) {
    const a = (f / 9) * Math.PI * 2 + seed * 0.4;
    const col = f % 2 ? 0x3f8f45 : 0x56ab50;
    let px = topX, py = topY, pz = topZ;
    for (let s = 0; s < 5; s++) {
      const st = s / 5;
      const len = 0.62 * scale;
      const pitch = 0.45 - st * 1.35; // rises then droops
      const dx = Math.cos(a) * Math.cos(pitch) * len;
      const dy = Math.sin(pitch) * len;
      const dz = Math.sin(a) * Math.cos(pitch) * len;
      b.box(0.34 * scale * (1 - st * 0.65), 0.035 * scale, len * 1.15,
        px + dx / 2, py + dy / 2, pz + dz / 2, col, 0, -a + Math.PI / 2, 0);
      // pitch along radial direction: approximate with two boxes (flat leaflets) + midrib
      px += dx; py += dy; pz += dz;
    }
    // brighter midrib line for readable silhouette
    b.cyl(0.02, 0.035, 1.6 * scale, 4, topX + Math.cos(a) * 0.8 * scale, topY + 0.1, topZ + Math.sin(a) * 0.8 * scale, 0x79bf5c, 1.35, -a + Math.PI / 2, 0);
  }
}

/* ---------------- surrounding street facades (colonial pastel shops + tile roofs) ---------------- */

function facade(b, x, z, w, h, d, color, ry = 0, trimColor = 0xfaf2df) {
  // build in local coords rotated by ry around (x, z)
  const cos = Math.cos(ry), sin = Math.sin(ry);
  const put = (lx, ly, lz, bw, bh, bd, col, rx = 0, rz = 0) => {
    const wx = x + lx * cos + lz * sin;
    const wz = z - lx * sin + lz * cos;
    b.box(bw, bh, bd, wx, ly, wz, col, rx, ry, rz);
  };
  put(0, h / 2, 0, w, h, d, color);
  put(0, 0.35, d / 2 + 0.03, w + 0.05, 0.7, 0.08, shade(color, 0.82));
  put(0, h - 0.25, d / 2 + 0.05, w + 0.15, 0.22, 0.14, trimColor); // cornice
  // pitched terracotta tile roof
  put(0, h + 0.35, 0, w + 0.5, 0.25, d + 0.5, 0xb84e31);
  put(0, h + 0.68, -0.25, w + 0.2, 0.5, d * 0.55, 0xc95b38, 0.32, 0);
  put(0, h + 0.68, 0.25, w + 0.2, 0.5, d * 0.55, 0xb84e31, -0.32, 0);
  // white window frames + shutters
  const cols = Math.max(2, Math.floor(w / 1.9));
  const floors = Math.max(1, Math.floor(h / 2.5));
  for (let f = 0; f < floors; f++) {
    for (let c = 0; c < cols; c++) {
      const lx = (c + 0.5) / cols * w - w / 2;
      const ly = 1.45 + f * 2.3;
      if (ly + 0.8 > h) continue;
      put(lx, ly, d / 2 + 0.04, 0.92, 1.25, 0.06, trimColor);
      put(lx, ly, d / 2 + 0.075, 0.72, 1.05, 0.04, 0x3d3348);
      put(lx - 0.58, ly, d / 2 + 0.06, 0.26, 1.2, 0.05, 0x2c7a68);
      put(lx + 0.58, ly, d / 2 + 0.06, 0.26, 1.2, 0.05, 0x2c7a68);
      // little flower box
      put(lx, ly - 0.7, d / 2 + 0.16, 1.0, 0.18, 0.26, 0xb5653b);
      put(lx - 0.2, ly - 0.56, d / 2 + 0.16, 0.25, 0.16, 0.22, 0xe8538a);
      put(lx + 0.2, ly - 0.56, d / 2 + 0.16, 0.25, 0.16, 0.22, 0xffc531);
    }
  }
}

/* ---------------- string lights & bunting ---------------- */

function catenary(p0, p1, sag, t) {
  return [
    p0[0] + (p1[0] - p0[0]) * t,
    p0[1] + (p1[1] - p0[1]) * t - Math.sin(t * Math.PI) * sag,
    p0[2] + (p1[2] - p0[2]) * t
  ];
}

function stringSpan(wireB, bulbB, flagB, p0, p1, sag, bulbs, flags, palette) {
  const steps = 20;
  for (let i = 0; i < steps; i++) {
    const a = catenary(p0, p1, sag, i / steps), b = catenary(p0, p1, sag, (i + 1) / steps);
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz);
    wireB.box(0.025, 0.025, len + 0.01, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, 0x2d2220,
      Math.atan2(dy, Math.hypot(dx, dz)) * -1, Math.atan2(dx, dz), 0);
  }
  if (bulbs) {
    const n = Math.floor(Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) / 1.25);
    for (let i = 1; i < n; i++) {
      const p = catenary(p0, p1, sag, i / n);
      wireB.box(0.03, 0.08, 0.03, p[0], p[1] - 0.04, p[2], 0x2d2220);
      bulbB.sph(0.085, p[0], p[1] - 0.12, p[2], i % 3 === 0 ? 0xffb84d : 0xffe08a, 1, 1.25, 1, 8, 6);
    }
  }
  if (flags) {
    const n = Math.floor(Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) / 0.62);
    const yaw = Math.atan2(p1[0] - p0[0], p1[2] - p0[2]) + Math.PI / 2;
    for (let i = 1; i < n; i++) {
      const p = catenary(p0, p1, sag, i / n);
      // hanging triangular pennant (cone with 3 sides, flat side toward camera)
      const c = palette[i % palette.length];
      flagB.cone(0.19, 0.42, 3, p[0], p[1] - 0.2, p[2], c, Math.PI, yaw + Math.PI / 6, 0);
      flagB.box(0.32, 0.03, 0.03, p[0], p[1] - 0.02, p[2], c, 0, yaw, 0);
    }
  }
}

export function buildPerimeter(world, staticB, apronGroup) {
  const arena = world.arena;
  const hw = arena.halfW, hd = arena.halfD;
  const b = staticB; // vertex-colored Lambert geometry builder (merged into 1 draw call)
  const flagB = new Builder(); // DoubleSide for pennants & banners
  const bulbB = new Builder(); // unlit warm bulbs
  const wireB = new Builder();

  // perimeter kerbs (painted stone curb with whitewashed top)
  const kerbCols = [
    [0, -hd - 0.32, hw * 2 + 1.4, 0.64],
    [0, hd + 0.32, hw * 2 + 1.4, 0.64],
    [-hw - 0.32, 0, 0.64, hd * 2 + 1.4],
    [hw + 0.32, 0, 0.64, hd * 2 + 1.4]
  ];
  for (const [x, z, w, d] of kerbCols) {
    b.box(w, 0.45, d, x, 0.18, z, shade(arena.wall, 0.85));
    b.box(w + 0.04, 0.08, d + 0.04, x, 0.42, z, 0xf5ead2);
  }

  // tall bamboo string-light poles outside the corners & mid-walls (never inside play area)
  const poleSpots = [
    [-hw - 0.9, -hd - 0.9], [0, -hd - 0.9], [hw + 0.9, -hd - 0.9],
    [hw + 0.9, 0], [hw + 0.9, hd + 0.9], [0, hd + 0.9],
    [-hw - 0.9, hd + 0.9], [-hw - 0.9, 0]
  ];
  const top = 5.8;
  for (const [px, pz] of poleSpots) {
    b.cyl(0.1, 0.14, top, 8, px, top / 2, pz, 0xb98b4e);
    for (let y = 0.8; y < top; y += 0.8) b.cyl(0.115, 0.115, 0.05, 8, px, y, pz, 0x8a6334);
    b.sph(0.13, px, top, pz, 0xd9412b);
  }

  // perimeter string lights & festa bunting
  const cols = arena.bunting || [0xe8452c, 0xffc531, 0x22a08e, 0xfaf0d8];
  for (let i = 0; i < poleSpots.length; i++) {
    const a = poleSpots[i], c = poleSpots[(i + 1) % poleSpots.length];
    stringSpan(wireB, bulbB, flagB, [a[0], top - 0.15, a[1]], [c[0], top - 0.15, c[1]], 0.45, true, true, cols);
  }
  // bunting stays strictly around the outer perimeter — never crossing above or in front of fighters

  // surrounding pastel facades on far (-z) and side (±x) streets
  const fac = arena.facades || [0xf2c14e, 0xe47454, 0x5aa9a2, 0xf3e2b8];
  let seed = Math.round(hw * 13 + hd * 7);
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  let fx = -hw - 6;
  let fi = 0;
  while (fx < hw + 6) {
    const w = 4.5 + rnd() * 2.5;
    const h = 5.2 + rnd() * 2.6;
    facade(b, fx + w / 2, -hd - 5.2, w - 0.12, h, 4.2, fac[fi % fac.length], 0);
    fx += w; fi++;
  }
  for (const side of [-1, 1]) {
    let fz = -hd - 1;
    let k = 0;
    while (fz < hd + 2) {
      const w = 4.5 + rnd() * 2.2;
      const h = 4.8 + rnd() * 2.2;
      facade(b, side * (hw + 5.4), fz + w / 2, w - 0.12, h, 4.0, fac[(k + (side > 0 ? 2 : 0)) % fac.length], side > 0 ? -Math.PI / 2 : Math.PI / 2);
      fz += w; k++;
    }
  }
  // near side (+z): low wooden fence, stacked crates and market umbrellas so view is never blocked
  for (let x = -hw; x <= hw; x += 2.2) {
    b.box(0.14, 1.1, 0.14, x, 0.55, hd + 1.2, 0x7a5230);
  }
  b.box(hw * 2 + 0.4, 0.12, 0.1, 0, 0.95, hd + 1.2, 0xb9834e);
  b.box(hw * 2 + 0.4, 0.12, 0.1, 0, 0.5, hd + 1.2, 0xc9965c);

  // palm trees around the outside — long golden-hour shadows across the cobbles
  const palms = [
    [-hw - 4.4, -hd - 3.4, 1.25], [hw + 4.5, -hd - 3.5, 1.15],
    [-hw - 4.4, hd * 0.35, 1.2], [hw + 4.5, hd * 0.3, 1.3],
    [-hw * 0.45, -hd - 3.8, 1.1], [hw * 0.5, -hd - 4.0, 1.2],
    [-hw - 4.5, hd + 3.8, 1.15], [hw + 4.4, hd + 3.6, 1.1]
  ];
  palms.forEach(([px, pz, sc], i) => palmInto(b, px, pz, sc, i + 3));

  // wooden barrels & spare crates beside outer walls (decor, outside play bounds)
  for (const [bx, bz] of [[-hw - 1.6, -4], [-hw - 1.6, -2.8], [hw + 1.6, 4.5], [hw + 1.5, 5.8]]) {
    b.cyl(0.42, 0.38, 0.95, 10, bx, 0.48, bz, 0xa8713d);
    b.torus(0.43, 0.025, bx, 0.75, bz, 0x3d3a40, Math.PI / 2, 0, 0);
    b.torus(0.43, 0.025, bx, 0.25, bz, 0x3d3a40, Math.PI / 2, 0, 0);
  }

  apronGroup.add(b.mesh(vcMat(), true, true));
  apronGroup.add(flagB.mesh(doubleVcMat(), false, false));
  const bulbs = bulbB.mesh(basicVcMat(), false, false);
  apronGroup.add(bulbs);
  wireB.vcount && apronGroup.add(wireB.mesh(vcMat(), false, false));

  // hanging shop banners on facades that sway gently in the breeze
  const banners = [];
  const bannerTexts = ['FEIRA LIVRE', 'BEM-VINDO', 'PEIXE FRESCO', 'FRUTAS & CIA'];
  for (let i = 0; i < 3; i++) {
    const bg = ['#f6e6c4', '#e8452c', '#1f8a78'][i];
    const ink = ['#b8301e', '#fff3d6', '#fff3d6'][i];
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.75), signMaterial(bannerTexts[i % 4], bg, ink, ink));
    const holder = new THREE.Group();
    holder.position.set(-hw * 0.5 + i * hw * 0.5, 4.2, -hd - 2.95);
    m.position.y = -0.38;
    holder.add(m);
    const rod = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 0.06), vcMat());
    holder.add(rod);
    apronGroup.add(holder);
    banners.push(holder);
  }
  return banners;
}

/* ---------------- golden crate ---------------- */

export function makeGoldenCrate() {
  const g = new THREE.Group();
  const b = new Builder();
  b.box(0.92, 0.84, 0.92, 0, 0, 0, 0xf2b724);
  b.box(0.94, 0.14, 0.94, 0, 0.36, 0, 0xffd85e);
  b.box(0.94, 0.14, 0.94, 0, -0.36, 0, 0xc98a12);
  // corner straps
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.box(0.1, 0.86, 0.1, sx * 0.44, 0, sz * 0.44, 0xffdf70);
  }
  // diagonal cross planks
  for (const s of [-1, 1]) {
    b.box(1.2, 0.11, 0.05, 0, 0, s * 0.47, 0xd99a18, 0, 0, 0.7);
    b.box(1.2, 0.11, 0.05, 0, 0, s * 0.47, 0xd99a18, 0, 0, -0.7);
    b.box(0.05, 0.11, 1.2, s * 0.47, 0, 0, 0xd99a18, 0.7, 0, 0);
    b.box(0.05, 0.11, 1.2, s * 0.47, 0, 0, 0xd99a18, -0.7, 0, 0);
  }
  // golden star/sun emblem on lid (reads from above!)
  b.cyl(0.26, 0.26, 0.03, 16, 0, 0.44, 0, 0xfff0a8);
  b.torus(0.25, 0.025, 0, 0.45, 0, 0xc98412, Math.PI / 2, 0, 0);
  b.box(0.42, 0.04, 0.1, 0, 0.46, 0, 0xe89b12);
  b.box(0.1, 0.04, 0.42, 0, 0.46, 0, 0xe89b12);
  b.box(0.3, 0.04, 0.08, 0, 0.46, 0, 0xe89b12, 0, Math.PI / 4, 0);
  b.box(0.3, 0.04, 0.08, 0, 0.46, 0, 0xe89b12, 0, -Math.PI / 4, 0);
  g.add(b.mesh(vcMat(), true, false));

  // warm aura ring on ground
  const aura = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.25, 32), new THREE.MeshBasicMaterial({
    color: 0xffd23f, transparent: true, opacity: 0.65, depthWrite: false, side: THREE.DoubleSide
  }));
  aura.rotation.x = -Math.PI / 2;
  aura.position.y = 0.07;
  g.userData.aura = aura;
  return g;
}

/* ---------------- projectiles (templated geometry — pool & reuse) ---------------- */

export function projTemplates() {
  const out = {};
  {
    const b = new Builder();
    b.sph(0.34, 0, 0, 0, 0x6f441f, 1, 1.04, 1.08, 14, 10);
    b.torus(0.32, 0.022, 0, 0, 0, 0x8e5c30, 0.4, 0.3, 0);
    b.torus(0.32, 0.02, 0, 0, 0, 0x5b3717, 1.2, 0.8, 0);
    b.sph(0.045, -0.09, 0.28, 0.14, 0x26160a);
    b.sph(0.045, 0.09, 0.28, 0.14, 0x26160a);
    b.sph(0.045, 0, 0.28, -0.14, 0x26160a);
    out.coco = b.build();
  }
  {
    const b = new Builder();
    b.sph(0.85, 0, 0, 0, 0x7b4b22, 1, 1.02, 1.05, 16, 12);
    b.torus(0.84, 0.06, 0, 0, 0, 0xe8452c, 0, 0, 0);
    b.torus(0.84, 0.035, 0, 0, 0, 0xffd23f, 0.2, 0, 0);
    b.sph(0.1, -0.22, 0.72, 0.35, 0x26160a);
    b.sph(0.1, 0.22, 0.72, 0.35, 0x26160a);
    b.sph(0.1, 0, 0.72, -0.35, 0x26160a);
    out.cocoBig = b.build();
  }
  {
    const b = new Builder();
    b.sph(0.26, 0, 0, 0, 0xff9a17, 1, 1.05, 1.2);
    b.cone(0.16, 0.28, 8, 0, 0, -0.24, 0xff8a0e, -Math.PI / 2, 0, 0);
    b.sph(0.08, -0.09, 0.12, 0.12, 0xffe27a);
    out.juice = b.build();
  }
  {
    const b = new Builder();
    // flying boomerang kite (diamond in XZ plane so spin around Y shows!)
    b.box(0.62, 0.04, 0.62, 0, 0, 0, 0xfaf0d8, 0, Math.PI / 4, 0);
    b.box(0.42, 0.05, 0.42, 0.12, 0, -0.12, 0xe83f2a, 0, Math.PI / 4, 0);
    b.box(0.42, 0.05, 0.42, -0.12, 0, 0.12, 0xffcf33, 0, Math.PI / 4, 0);
    b.box(0.82, 0.055, 0.04, 0, 0, 0, 0x7c5128);
    b.box(0.04, 0.055, 0.82, 0, 0, 0, 0x7c5128);
    b.box(0.05, 0.03, 0.55, 0, 0, 0.62, 0xfaf0d8, 0, 0.1, 0);
    b.box(0.2, 0.05, 0.08, 0.03, 0.01, 0.55, 0x1fa898, 0, 0.4, 0);
    b.box(0.2, 0.05, 0.08, -0.03, 0.01, 0.78, 0xe83f2a, 0, -0.4, 0);
    out.kite = b.build();
  }
  {
    const b = new Builder();
    b.sph(0.28, 0, 0, 0, 0x4e9a3c, 1, 1.2, 1, 10, 8);
    b.sph(0.14, 0, 0.26, 0, 0xe84485);
    b.sph(0.08, 0.2, 0.05, 0, 0x7cc45e, 1.6, 0.4, 0.8);
    b.sph(0.08, -0.2, -0.05, 0, 0x7cc45e, 1.6, 0.4, 0.8);
    out.seed = b.build();
  }
  return out;
}

/* ---------------- hazards (thorn patch & sticky juice spill) ---------------- */

export function thornTemplate() {
  const b = new Builder();
  b.cyl(1, 1.02, 0.025, 24, 0, 0.012, 0, 0x2d4a28);
  b.cyl(0.86, 0.9, 0.03, 20, 0, 0.02, 0, 0x3a5e31);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.torus(0.58, 0.055, 0, 0.06 + (i % 2) * 0.03, 0, i % 2 ? 0x3f8c45 : 0x2c6b37, Math.PI / 2, a, 0, Math.PI * 0.72, 5, 10);
  }
  for (let i = 0; i < 22; i++) {
    const a = i * 2.399, r = 0.3 + (i % 5) * 0.14;
    b.cone(0.04, 0.24, 4, Math.cos(a) * r, 0.16, Math.sin(a) * r, 0xd8e8b8, Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45);
  }
  // pink flowers blooming on the vines
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + 0.4, r = 0.65;
    b.sph(0.14, Math.cos(a) * r, 0.12, Math.sin(a) * r, 0xe84485, 1.2, 0.55, 1.2);
    b.sph(0.055, Math.cos(a) * r, 0.18, Math.sin(a) * r, 0xffe066);
  }
  return b.build();
}

export function juicePoolTemplate() {
  const b = new Builder();
  b.cyl(1, 1.02, 0.025, 26, 0, 0.012, 0, 0xe06a10);
  b.cyl(0.88, 0.9, 0.03, 22, 0, 0.022, 0, 0xff9a17);
  b.torus(0.6, 0.05, 0, 0.035, 0, 0xffc74d, Math.PI / 2, 0, 0, Math.PI * 1.4, 5, 18);
  b.torus(0.32, 0.035, 0.08, 0.04, -0.05, 0xffe08a, Math.PI / 2, 0, 0, Math.PI * 1.3, 5, 12);
  // floating ice cubes & orange pulp
  b.box(0.26, 0.18, 0.26, -0.38, 0.11, 0.3, 0xdff8ff, 0, 0.4, 0);
  b.box(0.22, 0.16, 0.22, 0.42, 0.1, -0.22, 0xdff8ff, 0, 0.9, 0);
  b.box(0.2, 0.15, 0.2, 0.12, 0.1, 0.46, 0xdff8ff, 0, 0.2, 0);
  b.sph(0.08, -0.2, 0.05, -0.35, 0xffd23f);
  b.sph(0.07, 0.34, 0.05, 0.18, 0xffd23f);
  // floating orange wheels
  b.cyl(0.22, 0.22, 0.03, 12, 0.3, 0.045, -0.4, 0xff7a1a);
  b.cyl(0.17, 0.17, 0.035, 12, 0.3, 0.05, -0.4, 0xffd85e);
  b.cyl(0.22, 0.22, 0.03, 12, -0.42, 0.045, -0.08, 0xff7a1a);
  b.cyl(0.17, 0.17, 0.035, 12, -0.42, 0.05, -0.08, 0xffd85e);
  return b.build();
}

export function makeCaptureZone(d, colHex, labelSign) {
  const g = new THREE.Group();
  g.position.set(d.x, 0, d.z);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(d.r, 36), new THREE.MeshBasicMaterial({
    color: colHex, transparent: true, opacity: 0.2, depthWrite: false
  }));
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.035;
  g.add(disc);
  // dashed-looking segmented ring (16 painted planks/marks)
  const b = new Builder();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    b.box(0.42, 0.02, 0.16, Math.cos(a) * (d.r - 0.12), 0.05, Math.sin(a) * (d.r - 0.12), colHex, 0, -a + Math.PI / 2, 0);
  }
  g.add(b.mesh(basicVcMat(), false, false));
  // banner pole + fluttering team flag (placed at edge of zone so it never hides the middle)
  const pb = new Builder();
  pb.cyl(0.06, 0.08, 3.4, 8, -d.r + 0.2, 1.7, -d.r + 0.2, 0xd8b06a);
  pb.sph(0.1, -d.r + 0.2, 3.45, -d.r + 0.2, 0xffd23f);
  pb.box(0.95, 0.62, 0.04, -d.r + 0.68, 3.08, -d.r + 0.2, colHex);
  pb.box(0.95, 0.08, 0.05, -d.r + 0.68, 3.38, -d.r + 0.2, 0xfaf0d8);
  // little wooden stall arch above home base so "your stall" reads visually
  pb.box(2.2, 0.18, 0.7, 0, 3.4, -d.r + 0.35, colHex, 0.15, 0, 0);
  pb.box(0.12, 3.4, 0.12, -1.0, 1.7, -d.r + 0.35, 0x7a5230);
  pb.box(0.12, 3.4, 0.12, 1.0, 1.7, -d.r + 0.35, 0x7a5230);
  g.add(pb.mesh(vcMat(), true, false));

  if (labelSign) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.62), labelSign);
    sign.position.set(0, 3.45, -d.r + 0.74);
    sign.rotation.x = -0.35;
    g.add(sign);
  }
  return g;
}

export function oilPoolTemplate() {
  const b = new Builder();
  b.cyl(1, 1.02, 0.025, 26, 0, 0.012, 0, 0x8c3b08);
  b.cyl(0.9, 0.92, 0.03, 22, 0, 0.022, 0, 0xd97712);
  b.cyl(0.55, 0.58, 0.032, 20, 0, 0.028, 0, 0xea941c);
  // boiling bubbles (rings and domes, no ice cubes)
  const spots = [[-0.35, 0.25, 0.2], [0.38, -0.2, 0.24], [0.05, 0.42, 0.16], [-0.12, -0.4, 0.19], [0.3, 0.34, 0.13]];
  for (const [x, z, r] of spots) {
    b.torus(r, 0.035, x, 0.05, z, 0xffe08a, Math.PI / 2, 0, 0, Math.PI * 2, 5, 12);
    b.sph(r * 0.7, x, 0.05, z, 0xffc23d, 1, 0.45, 1, 8, 6);
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    b.sph(0.05, Math.cos(a) * 0.95, 0.04, Math.sin(a) * 0.95, 0xff5a1a);
  }
  return b.build();
}

export function crateSpawnPedestal() {
  const b = new Builder();
  // painted sun compass on ground at (0,0) so crate home is obvious
  b.torus(1.35, 0.07, 0, 0.035, 0, 0xffc531, Math.PI / 2, 0, 0, Math.PI * 2, 5, 32);
  b.torus(1.05, 0.035, 0, 0.035, 0, 0xfaf0d8, Math.PI / 2, 0, 0, Math.PI * 2, 5, 28);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.box(0.14, 0.02, 0.32, Math.cos(a) * 1.58, 0.035, Math.sin(a) * 1.58, 0xffc531, 0, -a, 0);
  }
  return b.mesh(basicVcMat(), false, false);
}

export function mixColor(a, b, t) { return mix(a, b, t); }
