// Feira Furiosa — hand-painted street market props: painted wooden stalls with fruit piles,
// striped canopies with scalloped valances, azulejo walls, string lights, bunting, palms, signs.

import * as THREE from 'three';
import { Builder, vcMat, shade, makeSignTexture } from './geo.js';

let _doubleVc = null;
export function doubleVcMat() {
  if (!_doubleVc) {
    _doubleVc = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    _doubleVc.userData.shared = true;
  }
  return _doubleVc;
}
let _basicVc = null;
export function basicVcMat() {
  if (!_basicVc) {
    _basicVc = new THREE.MeshBasicMaterial({ vertexColors: true });
    _basicVc.userData.shared = true;
  }
  return _basicVc;
}

const signMatCache = new Map();
export function signMaterial(text, bg, ink, border) {
  const key = text + bg + ink + border;
  let m = signMatCache.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ map: makeSignTexture(text, bg, ink, border) });
    m.userData.shared = true;
    signMatCache.set(key, m);
  }
  return m;
}

/* ---------------- fruit piles ---------------- */

function fruitPile(b, kind, cx, cy, cz, spread = 1) {
  switch (kind) {
    case 'orange':
    case 'tomato': {
      const col = kind === 'orange' ? 0xff8c1a : 0xe5392b;
      const hi = kind === 'orange' ? 0xffa838 : 0xf45a3c;
      const pts = [[-0.13, 0, -0.1], [0.13, 0, -0.1], [-0.13, 0, 0.12], [0.13, 0, 0.12], [0, 0, -0.12]];
      for (const [dx, dy, dz] of pts) {
        b.sph(0.095, cx + dx * spread, cy + 0.08 + dy, cz + dz * spread, col);
      }
      b.sph(0.095, cx - 0.06 * spread, cy + 0.23, cz, hi);
      b.sph(0.095, cx + 0.08 * spread, cy + 0.22, cz + 0.03, col);
      b.sph(0.03, cx - 0.06, cy + 0.31, cz, 0x3d8a3d, 1.4, 0.4, 1);
      break;
    }
    case 'banana': {
      for (let i = 0; i < 5; i++) {
        const a = -0.6 + i * 0.3;
        b.cyl(0.042, 0.035, 0.34, 6, cx + (i - 2) * 0.055 * spread, cy + 0.09, cz, 0xffd23f, 1.15, a, 0.4);
        b.sph(0.03, cx + (i - 2) * 0.06 * spread, cy + 0.16, cz - 0.12, 0x6b4a1f);
      }
      break;
    }
    case 'watermelon': {
      // whole melons + one cut half showing red flesh & seeds
      b.sph(0.18, cx - 0.14, cy + 0.14, cz - 0.06, 0x2f7a38, 1.2, 0.85, 0.95);
      b.sph(0.17, cx + 0.16, cy + 0.13, cz + 0.05, 0x3b8d42, 1.15, 0.85, 0.95);
      b.torus(0.17, 0.012, cx - 0.14, cy + 0.14, cz - 0.06, 0x1f5c28, 0.3, 0, Math.PI / 2);
      b.sph(0.18, cx, cy + 0.15, cz + 0.18, 0x2a6e33, 1.2, 0.55, 0.9);
      b.cyl(0.15, 0.15, 0.03, 12, cx, cy + 0.23, cz + 0.18, 0xe63946, 0.18, 0, 0);
      for (const [dx, dz] of [[-0.05, 0], [0.05, -0.03], [0, 0.05], [0.04, 0.06]]) {
        b.sph(0.012, cx + dx, cy + 0.252, cz + 0.18 + dz, 0x241414);
      }
      break;
    }
    case 'pineapple': {
      for (const [dx, dz] of [[-0.12, 0], [0.12, 0.02], [0, -0.1]]) {
        b.sph(0.13, cx + dx, cy + 0.14, cz + dz, 0xe9a92b, 1, 1.25, 1);
        b.cyl(0.135, 0.125, 0.04, 8, cx + dx, cy + 0.14, cz + dz, 0xc8871e);
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          b.cone(0.035, 0.16, 4, cx + dx + Math.cos(a) * 0.05, cy + 0.32, cz + dz + Math.sin(a) * 0.05, 0x3f9a4b, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
        }
      }
      break;
    }
    case 'greens':
    default: {
      b.sph(0.14, cx - 0.12, cy + 0.12, cz, 0x62b34c);
      b.sph(0.13, cx + 0.12, cy + 0.12, cz + 0.05, 0x7ac95c);
      b.sph(0.12, cx, cy + 0.24, cz - 0.06, 0x8fd66c);
      b.sph(0.11, cx + 0.02, cy + 0.11, cz + 0.17, 0x52a63e);
      break;
    }
  }
}

function woodCrate(b, x, y, z, w = 0.55, h = 0.34, d = 0.55) {
  b.box(w, 0.04, d, x, y + 0.02, z, 0x9a6b3c);
  for (const s of [-1, 1]) {
    b.box(w, 0.07, 0.03, x, y + 0.1, z + s * (d / 2 - 0.015), 0xc9965c);
    b.box(w, 0.07, 0.03, x, y + 0.21, z + s * (d / 2 - 0.015), 0xbf8a4f);
    b.box(0.03, 0.07, d, x + s * (w / 2 - 0.015), y + 0.1, z, 0xc9965c);
    b.box(0.03, 0.07, d, x + s * (w / 2 - 0.015), y + 0.21, z, 0xbf8a4f);
  }
}

/* ---------------- painted wooden stall (breakable) ---------------- */

export function makeStall(s, idx, arena) {
  const group = new THREE.Group();
  group.position.set(s.x, 0, s.z);

  const paint = (arena.stallPaint || [0x3d9c82])[idx % (arena.stallPaint || [1]).length];
  const paintDark = shade(paint, 0.78);
  const stripePair = (arena.stallCanopy || [[0xd9412b, 0xfaf0d8]])[idx % (arena.stallCanopy || [1]).length];

  // 1) wood structure + painted slat counter
  const wb = new Builder();
  const W = s.w * 0.92, D = s.d * 0.92; // slightly inside physics box
  // corner posts (stained dark timber with lighter sun edge)
  for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    wb.box(0.13, 2.32, 0.13, px * (W / 2 - 0.08), 1.16, pz * (D / 2 - 0.08), 0x5c3b22);
    wb.box(0.04, 2.32, 0.04, px * (W / 2 - 0.02), 1.16, pz * (D / 2 - 0.02), 0x825832);
    wb.box(0.15, 0.05, 0.15, px * (W / 2 - 0.08), 0.5, pz * (D / 2 - 0.08), 0x4a2e19);
  }
  // counter interior dark core
  wb.box(W - 0.1, 0.98, D - 0.1, 0, 0.53, 0, 0x5b3b22);
  // painted vertical front slats (4 sides) with hand-painted trim stripe
  const nSlats = 9;
  for (let i = 0; i < nSlats; i++) {
    const t = (i + 0.5) / nSlats - 0.5;
    const col = i % 3 === 0 ? paintDark : paint;
    wb.box(W / nSlats - 0.018, 0.92, 0.05, t * W, 0.56, D / 2 - 0.01, col);
    wb.box(W / nSlats - 0.018, 0.92, 0.05, t * W, 0.56, -D / 2 + 0.01, col);
    wb.box(0.05, 0.92, D / nSlats - 0.018, W / 2 - 0.01, 0.56, t * D, i % 3 === 0 ? paintDark : paint);
    wb.box(0.05, 0.92, D / nSlats - 0.018, -W / 2 + 0.01, 0.56, t * D, i % 3 === 0 ? paintDark : paint);
  }
  // decorative painted band along counter bottom & top
  wb.box(W + 0.02, 0.07, D + 0.02, 0, 0.14, 0, 0xf5e6c8);
  wb.box(W + 0.02, 0.07, D + 0.02, 0, 0.98, 0, 0xf5e6c8);
  // plank countertop (alternating warm wood boards)
  for (let i = 0; i < 7; i++) {
    const z = (i / 6 - 0.5) * (D - 0.1);
    wb.box(W + 0.12, 0.09, (D - 0.05) / 7 - 0.01, 0, 1.06, z, i % 2 ? 0xd9a66a : 0xc99358);
  }
  // cross-bracing & stacked wooden crates beside/under
  woodCrate(wb, -W * 0.26, 1.1, -D * 0.24, 0.5, 0.3, 0.5);
  woodCrate(wb, W * 0.28, 1.1, D * 0.2, 0.55, 0.3, 0.55);
  // back shelf with extra fruit box
  wb.box(W * 0.8, 0.05, 0.35, 0, 1.45, -D * 0.34, 0x8a5a32);
  wb.box(0.06, 0.4, 0.06, -W * 0.34, 1.27, -D * 0.34, 0x6b4426);
  wb.box(0.06, 0.4, 0.06, W * 0.34, 1.27, -D * 0.34, 0x6b4426);

  // sign backing board (tilted toward camera)
  wb.box(1.96, 0.62, 0.06, 0, 2.06, D / 2 + 0.05, 0x6b4426, -0.34, 0, 0);
  wb.box(0.08, 0.36, 0.06, -0.85, 1.82, D / 2 + 0.05, 0x5c3b22, -0.2, 0, 0);
  wb.box(0.08, 0.36, 0.06, 0.85, 1.82, D / 2 + 0.05, 0x5c3b22, -0.2, 0, 0);

  group.add(wb.mesh(vcMat(), true, true));

  // 2) gable striped canopy with scalloped valance (opaque, casts real striped shade)
  const cb = new Builder();
  const cw = s.w * 1.08, cd = s.d * 1.08;
  const nStripes = 10;
  const sw = cw / nStripes;
  for (let i = 0; i < nStripes; i++) {
    const x = -cw / 2 + (i + 0.5) * sw;
    const col = stripePair[i % 2];
    // gentle gable roof
    cb.box(sw + 0.005, 0.05, cd * 0.53, x, 2.44, cd * 0.245, col, 0.22, 0, 0);
    cb.box(sw + 0.005, 0.05, cd * 0.53, x, 2.44, -cd * 0.245, col, -0.22, 0, 0);
    // scalloped valance front & back
    cb.sph(sw * 0.5, x, 2.28, cd * 0.5, col, 1, 1.15, 0.3, 8, 6);
    cb.sph(sw * 0.5, x, 2.28, -cd * 0.5, col, 1, 1.15, 0.3, 8, 6);
  }
  // side valances
  for (let j = 0; j < 8; j++) {
    const z = -cd / 2 + (j + 0.5) * (cd / 8);
    const col = stripePair[(j + 3) % 2];
    cb.sph(0.1, -cw * 0.48, 2.33, z, col, 0.35, 1.1, 1.2, 8, 6);
    cb.sph(0.1, cw * 0.48, 2.33, z, col, 0.35, 1.1, 1.2, 8, 6);
  }
  cb.box(0.07, 0.07, cd * 1.02, 0, 2.52, 0, 0x6b4426); // ridge pole
  group.add(cb.mesh(doubleVcMat(), true, true));

  // 3) abundant fruit piles
  const fb = new Builder();
  const themes = [
    ['banana', 'pineapple', 'watermelon', 'orange'],
    ['orange', 'tomato', 'greens', 'banana'],
    ['watermelon', 'orange', 'tomato', 'pineapple']
  ];
  const set = themes[idx % 3];
  fruitPile(fb, set[0], -0.68, 1.1, 0.58, 1);
  fruitPile(fb, set[1], 0.0, 1.1, 0.64, 1);
  fruitPile(fb, set[2], 0.68, 1.1, 0.56, 1);
  fruitPile(fb, set[3], -0.62, 1.1, -0.42, 0.85);
  fruitPile(fb, set[1], 0.0, 1.47, -D * 0.34, 0.7);
  // bananas hanging from a hook on a front post
  fb.cyl(0.012, 0.012, 0.3, 5, W / 2 - 0.14, 2.12, D / 2 - 0.14, 0xd8c39a);
  for (let k = 0; k < 4; k++) {
    fb.cyl(0.034, 0.026, 0.28, 6, W / 2 - 0.14 + (k - 1.5) * 0.035, 1.88, D / 2 - 0.14, 0xffcf36, 0.2 * (k - 1.5), 0, 0.2 * (k - 1.5));
  }
  // red chili string on opposite post
  for (let k = 0; k < 6; k++) {
    fb.cone(0.032, 0.13, 5, -W / 2 + 0.13, 2.1 - k * 0.09, D / 2 - 0.12, 0xd92b1c, Math.PI, 0, k % 2 ? 0.3 : -0.3);
  }
  group.add(fb.mesh(vcMat(), false, false)); // sits under opaque canopy — canopy already casts its shade

  // 4) hand-painted sign face (tilted toward camera)
  const label = (arena.signs && arena.signs[idx % arena.signs.length]) || 'FEIRA LIVRE';
  const bgs = ['#f7e9c9', '#fff3d6', '#f9e2b8'];
  const inks = ['#b8301e', '#1b6b5d', '#c23b22'];
  const bords = ['#1f6d61', '#c93a22', '#225f8a'];
  const sm = new THREE.Mesh(
    new THREE.PlaneGeometry(1.86, 0.56),
    signMaterial(label, bgs[idx % 3], inks[idx % 3], bords[idx % 3])
  );
  sm.position.set(0, 2.065, D / 2 + 0.09);
  sm.rotation.x = -0.34;
  group.add(sm);

  // 5) rubble (shown when broken): splintered planks, fallen posts, spilled fruit & torn tarp
  const rb = new Builder();
  const rr = (seed => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; })(idx * 977 + 31);
  for (let i = 0; i < 11; i++) {
    const a = rr() * Math.PI * 2, d = rr() * 0.85;
    rb.box(0.55 + rr() * 0.5, 0.05, 0.15, Math.cos(a) * d, 0.06 + rr() * 0.14, Math.sin(a) * d,
      i % 2 ? paint : 0xb9834e, (rr() - 0.5) * 0.5, rr() * 3.1, (rr() - 0.5) * 0.5);
  }
  rb.box(0.85, 0.12, 0.7, -0.25, 0.16, -0.15, paintDark, 0.22, 0.5, -0.2);
  rb.box(0.11, 1.3, 0.11, 0.45, 0.08, -0.3, 0x5c3b22, 0, 0, Math.PI / 2 - 0.06);
  rb.box(0.11, 1.1, 0.11, -0.4, 0.09, 0.35, 0x5c3b22, Math.PI / 2 - 0.12, 0.4, 0);
  // torn canopy scrap on ground
  rb.box(1.1, 0.025, 0.55, 0.25, 0.03, 0.45, stripePair[0], 0, 0.3, 0);
  rb.box(0.2, 0.028, 0.56, 0.0, 0.035, 0.42, stripePair[1], 0, 0.3, 0);
  rb.box(0.2, 0.028, 0.56, 0.5, 0.035, 0.56, stripePair[1], 0, 0.3, 0);
  // spilled fruit rolling around!
  for (let i = 0; i < 16; i++) {
    const a = rr() * Math.PI * 2, d = 0.4 + rr() * 1.1;
    const cols = [0xff8c1a, 0xe5392b, 0xffd23f, 0x62b34c, 0xff8c1a];
    rb.sph(0.095, Math.cos(a) * d, 0.095, Math.sin(a) * d, cols[i % cols.length]);
  }
  const rubble = rb.mesh(vcMat(), false, true);
  rubble.position.set(s.x, 0, s.z);
  rubble.visible = false;

  return { group, rubble, sign: sm, stall: s };
}

/* ---------------- awnings (cover you from rivals) ---------------- */

export function makeAwning(a, stripePair, idx) {
  const group = new THREE.Group();
  group.position.set(a.x, 0, a.z);

  // 4 bamboo/wood poles with rope lashings
  const pb = new Builder();
  for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const x = px * (a.w / 2 - 0.1), z = pz * (a.d / 2 - 0.1);
    pb.cyl(0.075, 0.09, 2.72, 8, x, 1.36, z, 0xc49a58);
    for (let y = 0.5; y < 2.6; y += 0.55) pb.cyl(0.085, 0.085, 0.04, 8, x, y, z, 0x8f6c36);
    pb.cyl(0.1, 0.1, 0.12, 8, x, 2.55, z, 0x6e4b26); // rope tie
  }
  group.add(pb.mesh(vcMat(), true, true));

  // canopy: striped tarp with soft sag + scalloped valance all around
  const cb = new Builder();
  const n = Math.max(8, Math.round(a.w / 0.55));
  const sw = a.w / n;
  for (let i = 0; i < n; i++) {
    const x = -a.w / 2 + (i + 0.5) * sw;
    const col = stripePair[i % 2];
    // tarp made of 3 depth bands dipping slightly in the middle
    cb.box(sw + 0.004, 0.035, a.d / 3 + 0.02, x, 2.68, -a.d / 3, col, 0.09, 0, 0);
    cb.box(sw + 0.004, 0.035, a.d / 3 + 0.02, x, 2.6, 0, col);
    cb.box(sw + 0.004, 0.035, a.d / 3 + 0.02, x, 2.68, a.d / 3, col, -0.09, 0, 0);
    // scalloped trim all 4 sides
    cb.sph(sw * 0.5, x, 2.62, a.d / 2, col, 1, 1.05, 0.22, 8, 6);
    cb.sph(sw * 0.5, x, 2.62, -a.d / 2, col, 1, 1.05, 0.22, 8, 6);
  }
  for (let j = 0; j < Math.round(a.d / 0.5); j++) {
    const z = -a.d / 2 + (j + 0.5) * (a.d / Math.round(a.d / 0.5));
    const col = stripePair[j % 2];
    cb.sph(0.14, a.w / 2, 2.64, z, col, 0.2, 1.05, 1, 8, 6);
    cb.sph(0.14, -a.w / 2, 2.64, z, col, 0.2, 1.05, 1, 8, 6);
  }
  const canopyMat = new THREE.MeshLambertMaterial({
    vertexColors: true, transparent: true, opacity: 0.86, depthWrite: false, side: THREE.DoubleSide
  });
  canopyMat.userData.shared = false;
  const canopy = new THREE.Mesh(cb.build(), canopyMat);
  canopy.castShadow = true;
  canopy.receiveShadow = false;
  canopy.renderOrder = 3;
  group.add(canopy);

  // ground footprint border so cover zone is always clear even through the tarp
  const gb = new Builder();
  const fw = a.w - 0.2, fd = a.d - 0.2;
  gb.box(fw, 0.01, 0.09, 0, 0, -fd / 2, stripePair[0]);
  gb.box(fw, 0.01, 0.09, 0, 0, fd / 2, stripePair[0]);
  gb.box(0.09, 0.01, fd, -fw / 2, 0, 0, stripePair[0]);
  gb.box(0.09, 0.01, fd, fw / 2, 0, 0, stripePair[0]);
  for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    gb.box(0.32, 0.012, 0.16, cx * (fw / 2 - 0.12), 0, cz * fd / 2, stripePair[1]);
    gb.box(0.16, 0.012, 0.32, cx * fw / 2, 0, cz * (fd / 2 - 0.12), stripePair[1]);
  }
  const mark = gb.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false }), false, false);
  mark.position.y = 0.04;
  group.add(mark);

  return { group, canopy, opacity: 0.86, index: idx };
}

/* ---------------- walls, puddles, perimeter & scenery (merged) ---------------- */

export function buildWallsInto(b, walls, arena) {
  const cap = arena.wallCap || 0xb84e31;
  const tiles = arena.tile || [0x2b6fa8, 0xf5efe0];
  for (const w of walls) {
    b.box(w.w, 1.48, w.d, w.x, 0.74, w.z, arena.wall);
    // base shadow skirt & plaster patches
    b.box(w.w + 0.04, 0.18, w.d + 0.04, w.x, 0.09, w.z, shade(arena.wall, 0.72));
    // coping tiles in segments
    const alongX = w.w >= w.d;
    const len = alongX ? w.w : w.d;
    const n = Math.max(2, Math.round(len / 0.42));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n - 0.5;
      const x = w.x + (alongX ? t * len : 0), z = w.z + (alongX ? 0 : t * len);
      b.box(alongX ? len / n - 0.015 : w.w + 0.12, 0.13, alongX ? w.d + 0.12 : len / n - 0.015, x, 1.54, z, i % 2 ? cap : shade(cap, 0.88));
    }
    // azulejo tile band along the two long vertical faces
    const nx = Math.floor(w.w / 0.24), nz = Math.floor(w.d / 0.24);
    if (alongX && nz >= 0) {
      for (let r = 0; r < 3; r++) {
        for (let i = 0; i < nx; i++) {
          const tx = w.x - (nx - 1) * 0.12 + i * 0.24;
          const ty = 0.36 + r * 0.24;
          const tc = (i + r) % 2 ? tiles[0] : tiles[1];
          b.box(0.21, 0.21, 0.02, tx, ty, w.z + w.d / 2 + 0.01, tc);
          b.box(0.21, 0.21, 0.02, tx, ty, w.z - w.d / 2 - 0.01, tc);
        }
      }
    } else {
      for (let r = 0; r < 3; r++) {
        for (let i = 0; i < nz; i++) {
          const tz = w.z - (nz - 1) * 0.12 + i * 0.24;
          const ty = 0.36 + r * 0.24;
          const tc = (i + r) % 2 ? tiles[0] : tiles[1];
          b.box(0.02, 0.21, 0.21, w.x + w.w / 2 + 0.01, ty, tz, tc);
          b.box(0.02, 0.21, 0.21, w.x - w.w / 2 - 0.01, ty, tz, tc);
        }
      }
    }
  }
}

export function makePuddleMesh(puddles) {
  const b = new Builder();
  for (const p of puddles) {
    // dark damp halo slightly outside the gameplay radius so you feel its edge
    const seg = 26;
    const ringB = (rad, inner, col, y) => {
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
        const r0 = rad * (0.93 + 0.06 * Math.sin(a0 * 3 + p.x) + 0.04 * Math.cos(a0 * 5 + p.z));
        const r1 = rad * (0.93 + 0.06 * Math.sin(a1 * 3 + p.x) + 0.04 * Math.cos(a1 * 5 + p.z));
        // quad strip between inner and outer radius using triangles via thin boxes? build 2 triangles directly:
        addTri(b, p.x + Math.cos(a0) * r0 * inner, y, p.z + Math.sin(a0) * r0 * inner,
          p.x + Math.cos(a0) * r0, y, p.z + Math.sin(a0) * r0,
          p.x + Math.cos(a1) * r1, y, p.z + Math.sin(a1) * r1, col);
        addTri(b, p.x + Math.cos(a0) * r0 * inner, y, p.z + Math.sin(a0) * r0 * inner,
          p.x + Math.cos(a1) * r1, y, p.z + Math.sin(a1) * r1,
          p.x + Math.cos(a1) * r1 * inner, y, p.z + Math.sin(a1) * r1 * inner, col);
      }
    };
    ringB(p.r, 0.86, 0x8fa3ab, 0.035);
    // bright afternoon sky reflected in water
    b.cyl(p.r * 0.88, p.r * 0.88, 0.01, 24, p.x, 0.036, p.z, 0x7cc4e6);
    // sunlit shimmer on water
    b.sph(p.r * 0.42, p.x - p.r * 0.18, 0.044, p.z - p.r * 0.15, 0xb9e6fa, 1.3, 0.02, 0.7, 16, 6);
    b.sph(p.r * 0.25, p.x + p.r * 0.22, 0.046, p.z + p.r * 0.12, 0xfff2cc, 1.6, 0.02, 0.5, 12, 5);
    b.sph(p.r * 0.3, p.x - p.r * 0.1, 0.047, p.z - p.r * 0.32, 0xffffff, 1.8, 0.02, 0.18, 10, 4);
    void ringB;
  }
  const m = b.mesh(new THREE.MeshBasicMaterial({ vertexColors: true }), false, false);
  return m;
}

function addTri(b, x0, y0, z0, x1, y1, z1, x2, y2, z2, colHex) {
  const pos0 = b.pos.length / 3;
  b.pos.push(x0, y0, z0, x1, y1, z1, x2, y2, z2);
  b.nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  const r = ((colHex >> 16) & 255) / 255, g = ((colHex >> 8) & 255) / 255, bl = (colHex & 255) / 255;
  // convert sRGB -> linear like THREE.Color
  const lin = v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  for (let i = 0; i < 3; i++) {
    b.col.push(lin(r), lin(g), lin(bl));
    b.uv.push(0, 0);
  }
  // both windings so the flat basic-material puddle shows from above as well
  b.idx.push(pos0, pos0 + 1, pos0 + 2, pos0, pos0 + 2, pos0 + 1);
  b.vcount += 3;
}
