// Feira Furiosa — articulated vendor rig: faces that emote, limbs that swing,
// and animations for run, attack, super, hit, crate-carry, win and defeat.
import * as THREE from 'three';
import { Builder, newVcMat } from './geo.js';

let _shared = null;
function shared() {
  if (!_shared) {
    _shared = {
      ringGeo: new THREE.RingGeometry(0.82, 1, 36),
      outerGeo: new THREE.RingGeometry(0.93, 1, 40),
      blobGeo: new THREE.CircleGeometry(1, 20),
      chevGeo: (() => {
        const b = new Builder();
        // flat chevron pointing +z on the ground
        b.cyl(0.001, 0.24, 0.36, 3, 0, 0, 0, 0xffffff, Math.PI / 2, 0, 0);
        return b.build();
      })(),
      blobMat: new THREE.MeshBasicMaterial({ color: 0x1c0f18, transparent: true, opacity: 0.26, depthWrite: false }),
      shieldMat: new THREE.MeshBasicMaterial({ color: 0x8ef4ff, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
      shieldGeo: new THREE.CylinderGeometry(0.86, 0.92, 1.7, 20, 1, true)
    };
  }
  return _shared;
}

function buildFaceParts(eyeFn, browFn, smileFn, openFn, mat, pos) {
  const eyesB = new Builder();
  eyeFn(eyesB);
  const eyes = eyesB.mesh(mat, false, false);

  const browsB = new Builder();
  browFn(browsB);
  const brows = browsB.mesh(mat, false, false);

  const smB = new Builder();
  smileFn(smB);
  const mouthSmile = smB.mesh(mat, false, false);
  mouthSmile.position.set(pos[0], pos[1], pos[2]);

  const opB = new Builder();
  openFn(opB);
  const mouthOpen = opB.mesh(mat, false, false);
  mouthOpen.position.set(pos[0], pos[1], pos[2]);
  mouthOpen.visible = false;

  return { eyes, brows, mouthSmile, mouthOpen };
}

export function humanEyes(b, color, pupil, x = 0.105, y = 0.23, z = 0.245, spread = 0) {
  for (const s of [-1, 1]) {
    b.sph(0.062, s * x, y, z, color, 1, 1.12, 0.55, 10, 8);
    b.sph(0.034, s * (x + spread), y - 0.004, z + 0.042, pupil, 1, 1, 0.6, 8, 6);
    b.sph(0.013, s * x - 0.012, y + 0.016, z + 0.06, 0xffffff, 1, 1, 0.5, 6, 5);
  }
}

export function humanBrows(b, color, x = 0.105, y = 0.32, z = 0.248) {
  for (const s of [-1, 1]) {
    b.box(0.105, 0.032, 0.04, s * x, y, z, color, 0, 0, s * -0.12);
  }
}

export function humanMouths(bSmile, bOpen, color, tongue = 0xd95f59, teeth = 0xfff6e8) {
  // curved smile arc (open upward): torus arc in XY plane
  bSmile.torus(0.055, 0.013, 0, 0.018, 0, color, 0, 0, Math.PI * 1.15, Math.PI * 0.7, 5, 10);
  // open mouth oval with teeth & tongue
  bOpen.sph(0.068, 0, 0, 0, color, 1, 0.95, 0.4, 10, 8);
  bOpen.box(0.095, 0.022, 0.025, 0, 0.042, 0.016, teeth);
  bOpen.sph(0.04, 0, -0.032, 0.016, tongue, 1, 0.7, 0.4, 8, 6);
}

export function createRig(spec) {
  const mat = newVcMat();
  const S = shared();
  const hipY = spec.hipY ?? 0.56;
  const armLen = spec.armLen ?? 0.38;
  const shoulderX = spec.shoulderX ?? 0.37;
  const shoulderY = spec.shoulderY ?? 0.37;
  const neckY = spec.neckY ?? 0.49;

  const root = new THREE.Group();
  const model = new THREE.Group(); // everything visual sits here so hit-squash / shake never moves ring
  root.add(model);

  // soft contact shadow (real long shadows come from the directional light)
  const blob = new THREE.Mesh(S.blobGeo, S.blobMat);
  blob.rotation.x = -Math.PI / 2;
  blob.scale.set(0.72, 0.72, 1);
  blob.position.y = 0.025;
  model.add(blob);

  // body pivot at hips
  const body = new THREE.Group();
  body.position.y = hipY;
  model.add(body);

  const torsoB = new Builder();
  spec.torso(torsoB);
  const torsoMesh = torsoB.mesh(mat, true, true);
  body.add(torsoMesh);

  // team color shoulder & back-yoke band (unmistakable from above)
  const badgeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const badgeB = new Builder();
  const bw = spec.badgeW ?? 0.32;
  badgeB.box(bw * 2, 0.06, 0.1, 0, shoulderY + 0.045, -0.19, 0xffffff);
  badgeB.box(0.11, 0.05, 0.22, -shoulderX * 0.92, shoulderY + 0.03, -0.04, 0xffffff);
  badgeB.box(0.11, 0.05, 0.22, shoulderX * 0.92, shoulderY + 0.03, -0.04, 0xffffff);
  const badge = badgeB.mesh(badgeMat, false, false);
  body.add(badge);

  // legs (pivot at hip, sole at -hipY)
  const mkLeg = (side) => {
    const g = new THREE.Group();
    g.position.set(side * (spec.hipX ?? 0.165), 0, 0);
    const lb = new Builder();
    spec.leg(lb, side, hipY);
    g.add(lb.mesh(mat, false, false)); // torso shadow covers legs — saves shadow-pass draws
    body.add(g);
    return g;
  };
  const legL = mkLeg(-1), legR = mkLeg(1);

  // arms (pivot at shoulder, hand at (0, -armLen, 0))
  const mkArm = (side) => {
    const g = new THREE.Group();
    g.position.set(side * shoulderX, shoulderY, 0);
    const ab = new Builder();
    spec.arm(ab, side, armLen);
    g.add(ab.mesh(mat, false, false));
    body.add(g);
    return g;
  };
  const armL = mkArm(-1), armR = mkArm(1);

  // weapon in right hand, business end along -y
  let weapon = null;
  if (spec.weapon) {
    weapon = new THREE.Group();
    weapon.position.set(0, -armLen, 0);
    const wb = new Builder();
    spec.weapon(wb);
    weapon.add(wb.mesh(mat, true, false));
    armR.add(weapon);
  }

  // head + animated face
  const head = new THREE.Group();
  head.position.set(0, neckY, 0);
  body.add(head);
  const headB = new Builder();
  spec.head(headB);
  head.add(headB.mesh(mat, true, true));

  const face = buildFaceParts(spec.eyes, spec.brows || (() => {}), spec.mouthSmile, spec.mouthOpen, mat, spec.mouthPos || [0, 0.1, 0.262]);
  head.add(face.eyes, face.brows, face.mouthSmile, face.mouthOpen);

  // rings & shield on ground (never squashed)
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x3fa7d6, transparent: true, opacity: 0.95, depthWrite: false });
  const ring = new THREE.Mesh(S.ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  ring.scale.setScalar(0.78);
  root.add(ring);

  let outerRing = null, chevron = null;
  if (spec.isPlayerCapable) {
    outerRing = new THREE.Mesh(S.outerGeo, new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.95, depthWrite: false }));
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.052;
    outerRing.scale.setScalar(1.0);
    root.add(outerRing);

    const cb = new Builder();
    cb.box(0.26, 0.03, 0.1, -0.1, 0, 0, 0xffffff, 0, 0.65, 0);
    cb.box(0.26, 0.03, 0.1, 0.1, 0, 0, 0xffffff, 0, -0.65, 0);
    chevron = cb.mesh(outerRing.material, false, false);
    chevron.position.set(0, 0.06, 1.22);
    root.add(chevron);
  }

  const shield = new THREE.Mesh(S.shieldGeo, S.shieldMat);
  shield.position.y = 0.88;
  shield.visible = false;
  model.add(shield);

  const rig = {
    spec, mat, root, model, body, head, armL, armR, legL, legR, weapon,
    eyes: face.eyes, brows: face.brows, mouthSmile: face.mouthSmile, mouthOpen: face.mouthOpen,
    ring, outerRing, chevron, shield, badge, badgeMat,
    hipY, armLen,
    stride: Math.random() * 6, seed: Math.random() * 10, blinkT: 1.5 + Math.random() * 3, blink: 0,
    parryT: 0, flourishT: 0, flourishKind: 'win', regenT: 0
  };
  if (spec.extra) spec.extra(rig);
  S.ringGeo.userData.shared = true;
  S.outerGeo.userData.shared = true;
  S.blobGeo.userData.shared = true;
  S.shieldGeo.userData.shared = true;
  S.blobMat.userData.shared = true;
  S.shieldMat.userData.shared = true;
  root.userData.rig = rig;
  return rig;
}

/* ------------------------------------------------------------------ */
/* animation                                                           */
/* ------------------------------------------------------------------ */

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
function easeOut(t) { return 1 - (1 - t) * (1 - t); }

export function animateRig(rig, st, t, dt) {
  const rm = st.reducedMotion;
  const spec = rig.spec;

  // timers
  rig.parryT = Math.max(0, rig.parryT - dt);
  rig.flourishT = Math.max(0, rig.flourishT - dt);
  if (rig.parryT > 0) st = Object.assign({}, st, { atk: Math.max(st.atk || 0, rig.parryT / 0.35), atkStyle: 'fencing' });
  if (rig.flourishT > 0) {
    if (rig.flourishKind === 'win') st = Object.assign({}, st, { win: true });
    else if (rig.flourishKind === 'attack') st = Object.assign({}, st, { atk: Math.max(st.atk || 0, rig.flourishT / 0.45) });
    else st = Object.assign({}, st, { sup: Math.max(st.sup || 0, rig.flourishT / 0.8) });
  }

  // base reset
  const b = rig.body, h = rig.head;
  let bx = 0, by = rig.hipY, bz = 0, bRy = 0; // body rotation x, y-offset, z-offset, yaw
  let hRx = 0, hRy = 0, hRz = 0;
  let aLx = -0.12, aLz = -0.16, aRx = -0.22, aRz = 0.16;
  let lLx = 0, lRx = 0, lLy = 0, lRy = 0;
  let wx = 0, wy = 0, wz = 0; // weapon local rotation offsets
  let mouth = 'smile', mouthScale = 1;
  let browY = 0, browRz = 0;

  const move = clamp(st.move || 0, 0, 1);
  const hit = clamp(st.hit || 0, 0, 1);
  const sup = clamp(st.sup || 0, 0, 1); // remaining fraction 1 -> 0
  const atk = clamp(st.atk || 0, 0, 1); // remaining fraction 1 -> 0
  const wind = clamp(st.windup || 0, 0, 1); // remaining wind-up fraction 1 -> 0
  const wp = 1 - wind; // wind-up progress 0 -> 1

  // --- locomotion / idle ---
  if (!rm) rig.stride += dt * (4 + move * 11.5);
  const s = Math.sin(rig.stride), c = Math.cos(rig.stride);
  const breath = rm ? 0 : Math.sin(t * 2.5 + rig.seed) * 0.014;

  lLx = s * 0.85 * move;
  lRx = -s * 0.85 * move;
  by += breath + Math.abs(c) * 0.075 * move;
  bx += move * 0.18;
  bRy = s * 0.09 * move;

  aLx = lLx * -0.65 - 0.12;
  aRx = lRx * -0.65 - 0.22;
  aLz = -0.15 - 0.05 * Math.sin(t * 2 + rig.seed);
  aRz = 0.16 + 0.04 * Math.sin(t * 2 + rig.seed);
  hRy = rm ? 0 : Math.sin(t * 0.9 + rig.seed) * 0.14 * (1 - move);
  hRz = s * 0.05 * move;

  // idle weapon ready angles by style
  const style = spec.style || 'shot';
  if (style === 'wok') { aRx = -0.85 - move * 0.25 + s * 0.18 * move; wx = -0.62; }
  else if (style === 'fencing') { aRx = -0.95; aRz = 0.08; wx = -0.6; aLx = -0.35; aLz = -0.35; }
  else if (style === 'water') { aRx = -0.65 + s * 0.15 * move; wx = -0.2; }
  else if (style === 'kite') { aRx = -0.95 + s * 0.12 * move; wx = 0.1; }
  else if (style === 'spray') { aRx = -1.25; wx = -0.2; }
  else if (style === 'bowl') { aRx = -0.55 - move * 0.2; aLx = -0.45 - move * 0.3; }

  // --- crate overhead carry ---
  if (st.carrier) {
    aLx = -2.72 + s * 0.05; aLz = -0.18;
    aRx = -2.72 - s * 0.05; aRz = 0.18;
    bx = -0.08; by += 0.03 * Math.abs(c);
    hRx = -0.22;
  }

  // --- parry buff (umbrella open) ---
  const openUmbrella = !!st.parry;
  if (rig.parasol) {
    rig.parasol.visible = openUmbrella;
    if (rig.weaponClosed) rig.weaponClosed.visible = !openUmbrella;
  }

  // --- super cast pose ---
  if (sup > 0) {
    const p = 1 - sup; // elapsed 0..1
    const k = Math.sin(p * Math.PI); // bell curve 0->1->0
    mouth = 'open'; mouthScale = 1.25; browY = 0.02;
    if (spec.superStyle === 'spin') {
      bRy = p * Math.PI * 2;
      by += Math.sin(p * Math.PI) * 0.32;
      aLx = -2.5; aRx = -2.5; aLz = -0.6; aRz = 0.6;
      lLx = -0.4; lRx = 0.35;
    } else if (spec.superStyle === 'slam' || style === 'bowl') {
      const slam = p < 0.35 ? p / 0.35 : Math.max(0, 1 - (p - 0.35) / 0.65);
      aRx = lerp(-2.6, -1.1, easeOut(clamp(p / 0.4, 0, 1)));
      aLx = lerp(-2.6, -1.1, easeOut(clamp(p / 0.4, 0, 1)));
      if (p >= 0.4) { aRx = aLx = -1.1 + (p - 0.4) * 1.2; }
      bx = p < 0.35 ? -0.2 * slam : 0.38 * (1 - (p - 0.35) / 0.65);
      by += p < 0.35 ? 0.18 * slam : -0.1;
      wx = -0.4;
    } else {
      aRx = -1.9 - k * 0.5; aLx = -1.2 - k * 0.6;
      aRz = 0.45 * k; aLz = -0.55 * k;
      bx = -0.16 * k;
      by += k * 0.2;
      wx = 0.2 * k;
    }
    if (rig.parasol) {
      rig.parasol.visible = true;
      if (rig.weaponClosed) rig.weaponClosed.visible = false;
      rig.parasol.rotation.y = t * 16;
    }
  }

  // --- normal attack ---
  if (atk > 0 && sup <= 0) {
    const p = 1 - atk;
    mouth = style === 'spray' || style === 'wok' || style === 'bowl' ? 'open' : 'smile';
    if (mouth === 'open') mouthScale = 0.85;
    browY = -0.018; // focused brows
    if (style === 'bowl') {
      // bowler arm loop: release low -> back up over -> ready
      const loop = Math.sin(p * Math.PI * 2);
      const fwd = Math.cos(p * Math.PI * 2);
      aRx = -1.05 * fwd - 0.25;
      aLx = -1.1 * (1 - p * 0.6);
      aLz = -0.45 * (1 - p);
      bx = 0.32 * (1 - p) - 0.12 * loop * (1 - p);
      by -= 0.12 * Math.sin(p * Math.PI);
      lLx -= 0.5 * (1 - p); lRx += 0.45 * (1 - p);
      bRy = 0.35 * Math.sin(p * Math.PI * 2);
      hRx = -0.1;
    } else if (style === 'wok') {
      const sw = easeOut(clamp(p / 0.55, 0, 1));
      aRx = -1.32;
      aRz = lerp(1.45, -1.05, sw);
      wx = lerp(-0.35, 0.68, sw);
      bRy = lerp(-0.55, 0.5, sw);
      bx = 0.14;
      aLx = -1.1; aLz = -0.55;
      hRy = bRy * 0.5;
      mouth = 'open'; mouthScale = 1.05;
    } else if (style === 'fencing') {
      const ext = p < 0.3 ? 1 : 1 - (p - 0.3) / 0.7;
      aRx = lerp(-0.9, -1.62, ext);
      aRz = 0.02;
      wx = lerp(-0.6, -0.02, ext);
      aLx = 0.95 * ext; aLz = -0.3;
      bx = 0.36 * ext;
      by -= 0.13 * ext;
      lLx = -0.95 * ext; lRx = 0.75 * ext;
      hRx = -0.28 * ext;
    } else if (style === 'water') {
      const cast = easeOut(clamp(p / 0.5, 0, 1));
      aRx = lerp(-2.1, -0.65, cast);
      aLx = -1.4 * (1 - p) - 0.3;
      bx = lerp(-0.14, 0.2, cast);
      by += Math.sin(p * Math.PI) * 0.1;
      wx = lerp(0.6, -0.5, cast);
      aRz = 0.15;
    } else if (style === 'kite') {
      const cast = easeOut(clamp(p / 0.45, 0, 1));
      aRx = lerp(-1.85, -0.95, cast);
      aRz = lerp(0.55, 0.15, cast);
      bx = lerp(-0.16, 0.22, cast);
      bRy = lerp(0.3, -0.2, cast);
      aLx = -1.2; aLz = -0.5;
      wx = 0.3;
    } else {
      // spray / blaster recoil
      const kick = Math.pow(1 - p, 2.2);
      aRx = -1.25 - 0.55 * kick + Math.sin(p * 48) * 0.06 * kick;
      aRz = 0.12;
      bx = -0.16 * kick;
      by += Math.sin(p * 30) * 0.02 * kick;
      wx = -0.2 - 0.25 * kick;
      if (rig.lid) {
        rig.lid.position.y = (rig.lidY || 0) + kick * 0.12;
        rig.lid.rotation.z = Math.sin(p * 50) * 0.14 * kick;
      }
      mouth = 'smile';
    }
  } else if (rig.lid && sup <= 0 && wind <= 0) {
    rig.lid.position.y = lerp(rig.lid.position.y, rig.lidY || 0, Math.min(1, dt * 10));
    rig.lid.rotation.z *= 0.85;
  }

  // --- wind-up anticipation (draw back before the strike) ---
  if (wind > 0 && sup <= 0) {
    mouth = 'open'; mouthScale = 0.75 + wp * 0.35;
    browY = -0.022;
    if (st.windupSuper) {
      const shake = rm ? 0 : Math.sin(t * 65) * 0.04 * wp;
      aLx = -2.35 - wp * 0.45 + shake; aRx = -2.35 - wp * 0.45 - shake;
      aLz = -0.35; aRz = 0.35;
      by = rig.hipY - 0.14 * (1 - wp) + wp * 0.12;
      bx = -0.12 * (1 - wp) + 0.1 * wp;
      hRx = -0.25;
      if (rig.parasol) {
        rig.parasol.visible = true;
        if (rig.weaponClosed) rig.weaponClosed.visible = false;
      }
    } else if (style === 'bowl') {
      aRx = lerp(-0.55, 0.95, wp);
      aLx = lerp(-0.45, -1.35, wp); aLz = -0.3;
      bx = -0.12 * wp + 0.15 * wp; by -= 0.13 * wp;
      bRy = -0.5 * wp; lLx -= 0.45 * wp; lRx += 0.45 * wp;
    } else if (style === 'wok') {
      aRx = lerp(-0.85, -1.05, wp);
      aRz = lerp(0.2, 1.45, wp);
      wx = lerp(-0.62, -0.9, wp);
      bRy = -0.65 * wp; bx = 0.05;
      aLx = -1.2 * wp; aLz = -0.5 * wp;
    } else if (style === 'fencing') {
      aRx = lerp(-0.95, -0.62, wp);
      wx = lerp(-0.6, -0.35, wp);
      aRz = 0.08;
      aLx = lerp(-0.35, 0.55, wp); aLz = -0.35;
      bx = -0.14 * wp; by -= 0.06 * wp;
      lLx = -0.45 * wp; lRx = 0.35 * wp;
    } else if (style === 'water') {
      aRx = lerp(-0.65, -2.1, wp);
      aLx = -1.1 * wp; bx = -0.14 * wp;
    } else if (style === 'kite') {
      aRx = lerp(-0.95, -1.85, wp);
      aRz = lerp(0.16, 0.55, wp);
      bx = -0.14 * wp; bRy = 0.28 * wp;
      aLx = -1.2; aLz = -0.45;
    } else {
      aRx = lerp(-1.25, -1.45, wp); wx = -0.2;
      bx = -0.1 * wp;
      if (rig.lid) { rig.lid.position.y = (rig.lidY || 0) + wp * 0.07; rig.lid.rotation.z = Math.sin(t * 50) * 0.06; }
    }
  }

  // release recoil kick on body (strongest on the frame of release, eases out)
  if (atk > 0.72 && !st.win && !st.lose) {
    const kick = (atk - 0.72) / 0.28;
    bz -= kick * 0.2;
    bx -= kick * 0.1;
  }

  // --- open parasol idle twirl ---
  if (openUmbrella && sup <= 0) {
    aRx = -1.35; aRz = 0.12;
    if (rig.parasol) rig.parasol.rotation.y = rm ? 0.4 : t * 9;
  }
  // also twirl closed umbrella on parry flick
  if (rig.parasol && !openUmbrella) rig.parasol.rotation.y = 0;

  // --- hit reaction ---
  if (hit > 0 && !st.win && !st.lose) {
    bx -= hit * 0.48;
    by -= hit * 0.04;
    hRx = -hit * 0.45;
    hRz = hit * 0.2;
    aLx = lerp(aLx, -2.3, hit * 0.7);
    aRx = lerp(aRx, -2.1, hit * 0.5);
    lLx += hit * 0.3; lRx -= hit * 0.3;
    mouth = 'open'; mouthScale = 0.95;
    browRz = 0.16;
    browY = 0.012;
  }

  // --- win / lose poses (results & preview flourish) ---
  if (st.win) {
    const w = rm ? 0 : t * 7.5;
    const hop = Math.abs(Math.sin(w));
    by = rig.hipY + hop * 0.3;
    bx = -0.06;
    bRy = rm ? 0 : Math.sin(w * 0.5) * 0.35;
    aRx = -2.65 + Math.sin(w) * 0.45; aRz = 0.35;
    aLx = -2.65 - Math.sin(w) * 0.45; aLz = -0.35;
    lLx = -0.25 * hop; lRx = -0.35 * (1 - hop);
    hRz = Math.sin(w * 0.5) * 0.14; hRx = -0.12;
    mouth = 'open'; mouthScale = 1.35; browY = 0.03;
    if (rig.parasol && spec.style === 'fencing') {
      rig.parasol.visible = true;
      if (rig.weaponClosed) rig.weaponClosed.visible = false;
      rig.parasol.rotation.y = rm ? 0.3 : t * 6;
    }
  } else if (st.lose) {
    bx = 0.3; by = rig.hipY - 0.08;
    hRx = 0.45; hRy = rm ? 0 : Math.sin(t * 2.4) * 0.22;
    aLx = 0.12; aRx = 0.12; aLz = -0.08; aRz = 0.08;
    lLx = 0.08; lRx = -0.12;
    mouth = 'smile'; mouthScale = 0.7;
    browRz = -0.18; browY = 0.005;
  }

  // apply transforms
  b.position.set(0, by, bz);
  b.rotation.set(bx, bRy, 0);
  h.rotation.set(hRx, hRy, hRz);

  rig.legL.position.y = lLy; rig.legR.position.y = lRy;
  rig.legL.rotation.x = lLx; rig.legR.rotation.x = lRx;
  rig.armL.rotation.set(aLx, 0, aLz);
  rig.armR.rotation.set(aRx, 0, aRz);
  if (rig.weapon) rig.weapon.rotation.set(wx, wy, wz);

  // face
  rig.mouthSmile.visible = mouth === 'smile';
  rig.mouthOpen.visible = mouth === 'open';
  if (mouth === 'open') {
    rig.mouthOpen.scale.set(1 + (mouthScale - 1) * 0.5, mouthScale, 1);
    rig.mouthSmile.scale.setScalar(1);
  } else {
    rig.mouthSmile.scale.set(mouthScale, mouthScale, 1);
  }
  rig.brows.position.y = browY;
  rig.brows.rotation.z = browRz;

  // blinking (not while open-mouth shouting)
  rig.blinkT -= dt;
  if (rig.blinkT <= 0) { rig.blink = 0.12; rig.blinkT = 2.2 + Math.random() * 2.8; }
  if (rig.blink > 0) rig.blink -= dt;
  const blinkScale = (rig.blink > 0 || hit > 0.4) ? 0.16 : (st.superReady ? 1.12 : 1);
  rig.eyes.scale.y = lerp(rig.eyes.scale.y, blinkScale, Math.min(1, dt * 40));

  // material: bright warm hit flash (also squash-stretch on model only, rings stay flat)
  const em = rig.mat.emissive;
  if (hit > 0.01) {
    const hot = Math.min(1, hit * 1.35);
    em.setRGB(hot * 0.85, hot * 0.62, hot * 0.32);
    rig.model.scale.set(1 + hit * 0.1, 1 - hit * 0.07, 1 + hit * 0.1);
  } else {
    rig.model.scale.set(1, 1, 1);
    if (st.superActive) em.setRGB(0.16 + 0.08 * Math.sin(t * 14), 0.12, 0.03);
    else if (wind > 0 && st.windupSuper) em.setRGB(0.18 * wp, 0.14 * wp, 0.04 * wp);
    else em.setRGB(0, 0, 0);
  }

  rig.shield.visible = (st.shield || 0) > 0;
  if (rig.shield.visible) {
    rig.shield.material.opacity = 0.16 + 0.12 * Math.sin(t * 12);
    rig.shield.rotation.y = t * 1.5;
  }

  // rings & team badge
  if (rig.ring) {
    rig.ring.material.color.setHex(st.ringColor || 0x3fa7d6);
    rig.ring.material.opacity = st.hidden ? 0.45 : 0.95;
    const pulse = st.superReady ? 1 + Math.sin(t * 10) * 0.08 : 1;
    rig.ring.scale.setScalar(0.8 * pulse);
  }
  if (rig.outerRing) rig.outerRing.visible = !!st.isPlayer;
  if (rig.chevron) {
    rig.chevron.visible = !!st.isPlayer;
    rig.chevron.material.opacity = st.hidden ? 0.5 : 0.95;
  }
  if (rig.badgeMat) rig.badgeMat.color.setHex(st.badgeColor || st.ringColor || 0x3fa7d6);

  // vendor-specific per-frame extras
  if (spec.tickExtra) spec.tickExtra(rig, st, t, dt, rm);
}
