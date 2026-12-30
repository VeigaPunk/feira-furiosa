// Feira Furiosa — three.js golden-hour world: painted market, long shadows, animated vendors,
// pooled projectiles & hazards, results close-ups, live title diorama and vendor turntable.
import * as THREE from 'three';
import { getVendor } from './vendors.js';
import { vcMat, canvasTex, makeGroundTexture, makeFloorOverlayTexture, Builder } from './geo.js';
import { makeStall, makeAwning, buildWallsInto, makePuddleMesh, signMaterial } from './props.js';
import {
  buildPerimeter, makeGoldenCrate, projTemplates, thornTemplate, juicePoolTemplate, oilPoolTemplate,
  makeCaptureZone, crateSpawnPedestal
} from './scenery.js';
import { animateRig } from './rig.js';
import { createAimSystem } from './aim.js';
import * as FX from './fx.js';

export const TEAM_A = 0x22b8f0;
export const TEAM_B = 0xff4a2b;
export const GOLD = 0xffd23f;

let renderer, scene, camera;
let canvasEl;
let W = 1, H = 1, DPR = 1;
let arenaGroup, unitGroup, entityGroup;
let banners = [];

let stallViews = [], awningViews = [], rippleMeshes = [];
let unitViews = new Map();
let crateMesh = null, crateAura = null;
let stormRing = null, stormWall = null;
let lastWorld = null, outcome = null;
let aimSys = null, auraGeo = null, auraMat = null;

let sun = null, sunTargetObj = null;
const SUN_OFFSET = new THREE.Vector3(-20, 24, -12);

// camera state
let viewHalfW = 8, viewHalfD = 12, camDist = 28;
let followX = 0, followZ = 0, focusX = 0, focusZ = 0;
let shake = 0;
let camFittedKey = '';
const CAM_TILT = 56 * Math.PI / 180;
const VIEW_W = 8.8, VIEW_D = 19;

// pools
const projPools = {}; // kind -> [mesh]
const hazPools = { thorn: [], juice: [], oil: [] };
let projTmpl = null, thornGeo = null, juiceGeo = null;
let hazRims = [], hazRimGeo = null, hazRimFriendlyMat = null, hazRimEnemyMat = null;
const rippleGeo = { g: null, m: null };

const _v = new THREE.Vector3();
let reducedMotion = false;
let noDraw = false;
export function setNoDraw(v) { noDraw = !!v; }

export function init(canvas) {
  canvasEl = canvas;
  renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, alpha: false, powerPreference: 'high-performance'
  });
  DPR = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(DPR);
  renderer.setClearColor(0xe8a871, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.BasicShadowMap;

  reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf9dc9f);
  scene.fog = new THREE.Fog(0xf9dc9f, 70, 150);

  camera = new THREE.PerspectiveCamera(44, 1, 0.5, 260);

  const L = setupLights(scene);
  sun = L.sun; sunTargetObj = L.target;

  arenaGroup = new THREE.Group();
  unitGroup = new THREE.Group();
  entityGroup = new THREE.Group();
  scene.add(arenaGroup, unitGroup, entityGroup);
  FX.initFx(scene);

  // pre-build projectile template geometries and pools
  projTmpl = projTemplates();
  for (const k of Object.keys(projTmpl)) {
    projPools[k] = [];
    for (let i = 0; i < (k === 'juice' ? 42 : 16); i++) {
      const m = new THREE.Mesh(projTmpl[k], vcMat());
      m.visible = false;
      m.castShadow = k !== 'juice';
      m.receiveShadow = false;
      entityGroup.add(m);
      projPools[k].push(m);
    }
  }
  thornGeo = thornTemplate();
  juiceGeo = juicePoolTemplate();
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Mesh(thornGeo, vcMat());
    m.visible = false; m.receiveShadow = true;
    entityGroup.add(m);
    hazPools.thorn.push(m);
  }
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(juiceGeo, vcMat());
    m.visible = false; m.receiveShadow = true;
    entityGroup.add(m);
    hazPools.juice.push(m);
  }
  const oilGeo = oilPoolTemplate();
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(oilGeo, vcMat());
    m.visible = false; m.receiveShadow = true;
    entityGroup.add(m);
    hazPools.oil.push(m);
  }
  // crisp friendly / hostile rim rings around ground hazards
  hazRimGeo = new THREE.RingGeometry(0.92, 1.0, 28);
  hazRimFriendlyMat = new THREE.MeshBasicMaterial({ color: 0x1ee6a8, transparent: true, opacity: 0.85, depthWrite: false });
  hazRimEnemyMat = new THREE.MeshBasicMaterial({ color: 0xff4a2b, transparent: true, opacity: 0.85, depthWrite: false });
  for (let i = 0; i < 22; i++) {
    const r = new THREE.Mesh(hazRimGeo, hazRimFriendlyMat);
    r.rotation.x = -Math.PI / 2;
    r.visible = false;
    entityGroup.add(r);
    hazRims.push(r);
  }

  // puddle ripple pool (8 shared-material rings)
  rippleGeo.g = new THREE.RingGeometry(0.82, 1, 24);
  rippleGeo.m = new THREE.MeshBasicMaterial({ color: 0xffe7c2, transparent: true, opacity: 0.5, depthWrite: false });
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(rippleGeo.g, rippleGeo.m);
    m.rotation.x = -Math.PI / 2;
    m.visible = false;
    entityGroup.add(m);
    rippleMeshes.push(m);
  }

  aimSys = createAimSystem(scene);
  auraGeo = new THREE.TorusGeometry(0.95, 0.05, 6, 26);
  auraMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.85, depthWrite: false });
  auraGeo.userData.shared = true;
  auraMat.userData.shared = true;

  initPreviewScene();
  resize();
  return true;
}

function setupLights(s, mapSize = 1024, extent = 23) {
  // bright golden afternoon: warm sunlit sky + bright sandy bounce so shadows stay light
  s.add(new THREE.HemisphereLight(0xfff6e0, 0xc8ab82, 1.85));

  const sSun = new THREE.DirectionalLight(0xffe6a8, 2.4);
  sSun.castShadow = true;
  sSun.shadow.mapSize.set(mapSize, mapSize);
  const sc = sSun.shadow.camera;
  sc.left = -extent; sc.right = extent; sc.top = extent; sc.bottom = -extent;
  sc.near = 1; sc.far = 110;
  sSun.shadow.bias = -0.0006;
  sSun.shadow.normalBias = 0.025;
  const tObj = new THREE.Object3D();
  s.add(tObj);
  sSun.target = tObj;
  s.add(sSun);

  // cool sky fill from the opposite side so shaded faces stay bright and colourful
  const fill = new THREE.DirectionalLight(0xcce4ff, 0.75);
  fill.position.set(18, 18, 16);
  s.add(fill);
  return { sun: sSun, target: tObj };
}

function updateSunTarget(tx, tz) {
  // snap shadow frustum to texel grid to stop edge shimmer
  const snap = 0.06;
  const qx = Math.round(tx / snap) * snap, qz = Math.round(tz / snap) * snap;
  sunTargetObj.position.set(qx, 0, qz);
  sun.position.set(qx + SUN_OFFSET.x, SUN_OFFSET.y, qz + SUN_OFFSET.z);
  sunTargetObj.updateMatrixWorld();
}

export function setDPR(v) {
  DPR = Math.max(0.5, Math.min(2, v));
  renderer.setPixelRatio(DPR);
  resize();
}
export function getDPR() { return DPR; }

export function resize() {
  W = window.innerWidth;
  H = window.innerHeight;
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  if (lastWorld && lastWorld.arena) fitCamera(lastWorld.arena);
  pvRectDirty = true;
}

function fitCamera(arena) {
  camera.clearViewOffset();
  camera.fov = 44;
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  const tan = Math.tan(camera.fov * Math.PI / 360);
  const aspect = W / H;
  const dw = (VIEW_W / 2) / (tan * aspect);
  const dh = (VIEW_D / 2) / tan;
  camDist = Math.max(14, Math.min(38, Math.max(dw, dh)));
  viewHalfW = camDist * tan * aspect;
  viewHalfD = (camDist * tan) / Math.sin(CAM_TILT);
  camFittedKey = arena.id + ':' + W + 'x' + H;
}

function applyCamera(arena, snap, dt) {
  if (outcome) {
    // slow close-up orbit around the player on the results screen, framed above the results card
    const ang = orbitAngle;
    const R = 7.8;
    camera.position.set(followX + Math.sin(ang) * R, 5.4, followZ + Math.cos(ang) * R);
    camera.lookAt(followX, 1.05, followZ);
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    _v.set(followX, 1.05, followZ).project(camera);
    const curY = (-_v.y * 0.5 + 0.5) * H;
    const targetY = H * (W < 620 ? 0.24 : 0.28);
    camera.setViewOffset(W, H, 0, curY - targetY, W, H);
    camera.updateMatrixWorld(true);
    updateSunTarget(followX, followZ);
    return;
  }
  if (camera.view && camera.view.enabled) {
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  // generous clamp: camera target stays near walls so your vendor stays near screen centre everywhere
  const px = arena ? Math.max(0, arena.halfW - 1.4) : 0;
  const pz = arena ? Math.max(0, arena.halfD - 1.4) : 0;
  let tx = focusX, tz = focusZ;
  tx = px > 0 ? Math.max(-px, Math.min(px, tx)) : 0;
  tz = pz > 0 ? Math.max(-pz, Math.min(pz, tz)) : 0;
  if (snap) { followX = tx; followZ = tz; }
  else {
    const k = Math.min(1, (dt || 0.016) * 14);
    followX += (tx - followX) * k;
    followZ += (tz - followZ) * k;
  }
  const tx0 = followX, tz0 = followZ;
  camera.position.set(tx0, Math.sin(CAM_TILT) * camDist, tz0 + Math.cos(CAM_TILT) * camDist);
  camera.lookAt(tx0, 0.7, tz0);
  camera.clearViewOffset();
  camera.updateProjectionMatrix();
  // place player's torso at the safe middle band, clear of the scoreboard and thumb buttons
  _v.set(followX, 1.0, followZ).project(camera);
  const curY = (-_v.y * 0.5 + 0.5) * H;
  const targetY = Math.max(116, Math.min(H - 236, H * 0.47));
  camera.setViewOffset(W, H, 0, curY - targetY, W, H);
  camera.updateMatrixWorld(true);
  updateSunTarget(tx0, tz0);
}
let orbitAngle = 0;

/* ------------------------------------------------------------------ */
/* arena assembly                                                      */
/* ------------------------------------------------------------------ */

function disposeChildren(group) {
  group.traverse(obj => {
    if (obj.geometry && !obj.geometry.userData.shared) obj.geometry.dispose();
    if (obj.material) {
      const ms = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of ms) if (!m.userData.shared) m.dispose();
    }
  });
  group.clear();
}

function buildArena(world) {
  disposeChildren(arenaGroup);
  disposeChildren(unitGroup);
  unitViews.clear();
  stallViews = [];
  awningViews = [];
  crateMesh = crateAura = null;
  stormRing = stormWall = null;
  outcome = null;
  orbitAngle = 0;
  FX.clearFx();
  for (const m of rippleMeshes) m.visible = false;
  for (const r of hazRims) r.visible = false;
  for (const k in projPools) for (const m of projPools[k]) m.visible = false;
  for (const k in hazPools) for (const m of hazPools[k]) m.visible = false;

  const arena = world.arena;
  lastWorld = world;

  // ground: continuous wet cobbles everywhere + 1:1 painted arena overlay
  const gTex = makeGroundTexture(arena);
  gTex.repeat.set(16, 16);
  const gSize = 16 * 10.24;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(gSize, gSize),
    new THREE.MeshLambertMaterial({ map: gTex })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01;
  ground.receiveShadow = true;
  arenaGroup.add(ground);

  const ovTex = makeFloorOverlayTexture(arena);
  const overlay = new THREE.Mesh(
    new THREE.PlaneGeometry(arena.halfW * 2, arena.halfD * 2),
    new THREE.MeshLambertMaterial({ map: ovTex, transparent: true, depthWrite: false })
  );
  overlay.rotation.x = -Math.PI / 2;
  overlay.position.y = 0.012;
  overlay.receiveShadow = true;
  overlay.renderOrder = 1;
  arenaGroup.add(overlay);

  // walls (azulejo band + painted plaster + terracotta coping, merged)
  const wb = new Builder();
  buildWallsInto(wb, arena.walls, arena);
  arenaGroup.add(wb.mesh(vcMat(), true, true));

  // puddles (irregular pools with sunset reflections)
  arenaGroup.add(makePuddleMesh(arena.puddles));

  // stalls (breakable)
  for (let i = 0; i < world.stalls.length; i++) {
    const s = world.stalls[i];
    const view = makeStall(s, i, arena);
    arenaGroup.add(view.group);
    arenaGroup.add(view.rubble);
    stallViews.push(view);
  }

  // awnings (striped cover, fade when you stand underneath)
  for (let i = 0; i < arena.awnings.length; i++) {
    const a = arena.awnings[i];
    const pair = (arena.stripes && arena.stripes[i % arena.stripes.length]) || [0xd9412b, 0xfaf0d8];
    const av = makeAwning(a, pair, i);
    av.data = a;
    arenaGroup.add(av.group);
    awningViews.push(av);
  }

  // perimeter lights, bunting, facades, palms (merged into 3 draw calls + swaying banners)
  const pb = new Builder();
  banners = buildPerimeter(world, pb, arenaGroup);
  void pb;

  // capture zones / crate / storm
  if (world.mode === 'crate') {
    const da = arena.drops.A, db = arena.drops.B;
    arenaGroup.add(makeCaptureZone(da, TEAM_A, signMaterial('BARRACA A', '#e4f6ff', '#0d6ea8', '#0d6ea8')));
    arenaGroup.add(makeCaptureZone(db, TEAM_B, signMaterial('BARRACA B', '#ffe8df', '#b52a14', '#b52a14')));
    const homes = arena.crateSpawns || [[0, 0]];
    for (const hp of homes) {
      const ped = crateSpawnPedestal();
      ped.position.set(hp[0], 0, hp[1]);
      arenaGroup.add(ped);
    }
    crateMesh = makeGoldenCrate();
    arenaGroup.add(crateMesh);
    crateAura = crateMesh.userData.aura;
    arenaGroup.add(crateAura);
  } else {
    stormRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 72), new THREE.MeshBasicMaterial({ color: 0x9beeff }));
    stormRing.rotation.x = -Math.PI / 2;
    stormRing.position.y = 0.22;
    arenaGroup.add(stormRing);
    stormWall = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 9, 48, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x3b8fd9, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false })
    );
    stormWall.position.y = 4.5;
    arenaGroup.add(stormWall);
  }

  fitCamera(arena);
  if (world.player) { focusX = world.player.x; focusZ = world.player.z; }
  applyCamera(arena, true);
}

/* ------------------------------------------------------------------ */
/* units, projectiles, hazards, crate, storm                           */
/* ------------------------------------------------------------------ */

function syncUnits(world, dt, t) {
  const pl = world.player;
  for (const u of world.units) {
    let v = unitViews.get(u.id);
    if (!v) {
      const root = u.v.build();
      unitGroup.add(root);
      const aura = new THREE.Mesh(auraGeo, auraMat);
      aura.rotation.x = Math.PI / 2;
      aura.position.y = 1.1;
      aura.visible = false;
      root.add(aura);
      v = { root, rig: root.userData.rig, px: u.x, pz: u.z, st: {}, aura };
      unitViews.set(u.id, v);
    }
    const g = v.root;
    if (v.aura) {
      v.aura.visible = u.alive && u.superActive > 0;
      if (v.aura.visible) { v.aura.rotation.z = t * 7; v.aura.rotation.x = Math.PI / 2 + Math.sin(t * 6) * 0.3; }
    }
    if (!u.alive) {
      g.visible = !!(outcome && u.isPlayer);
      if (g.visible) {
        g.position.set(u.x, 0, u.z);
        g.rotation.y = u.angle;
        const st = v.st;
        for (const k in st) st[k] = 0;
        st.lose = true; st.ringColor = u.isPlayer ? GOLD : TEAM_B; st.badgeColor = st.ringColor;
        st.reducedMotion = reducedMotion;
        animateRig(v.rig, st, t, dt);
      }
      v.px = u.x; v.pz = u.z;
      continue;
    }
    g.visible = true;
    g.position.set(u.x, 0, u.z);
    g.rotation.y = u.angle;

    const dist = Math.hypot(u.x - v.px, u.z - v.pz);
    const move = Math.min(1.2, (dist / Math.max(dt, 0.008)) / (u.baseSpeed || 5));
    v.px = u.x; v.pz = u.z;

    let ringColor = GOLD, badgeColor = GOLD;
    if (world.mode === 'crate') {
      const tc = u.team === 'A' ? TEAM_A : TEAM_B;
      ringColor = u.isPlayer ? GOLD : tc;
      badgeColor = u.isPlayer ? GOLD : tc;
    } else {
      ringColor = u.isPlayer ? GOLD : TEAM_B;
      badgeColor = ringColor;
    }
    const st = v.st;
    st.move = move;
    st.atk = u.atkDur > 0 ? u.atkAnim / u.atkDur : 0;
    st.sup = u.supAnim ? u.supAnim / 0.8 : 0;
    st.windup = u.windupDur > 0 && u.windupT > 0 ? u.windupT / u.windupDur : 0;
    st.windupSuper = !!u.windupSuper;
    st.hit = Math.max(0, u.hitFlash / 0.14);
    st.carrier = u.carrier;
    st.parry = u.parryOn;
    st.superActive = u.superActive > 0;
    st.superReady = u.superCharge >= 100;
    st.hidden = u.hidden;
    st.shield = u.shield > 0 ? u.shield : 0;
    st.isPlayer = !!u.isPlayer;
    st.reducedMotion = reducedMotion;
    st.win = outcome === 'win' && (u.isPlayer || (world.mode === 'crate' && u.team === 'A'));
    st.lose = outcome === 'lose' && u.isPlayer;
    st.ringColor = ringColor;
    st.badgeColor = badgeColor;

    animateRig(v.rig, st, t, dt);

    // ambient particles: Rosa regen leaves, super-ready glints
    if (!reducedMotion) {
      if (u.v.id === 'rosa' && u.hp < u.maxHp - 0.5 && Math.random() < dt * 5) {
        FX.addSparks(u.x, u.z, 1, 0x7ce08a, 1.1, 0.8);
      } else if (u.superCharge >= 100 && Math.random() < dt * 6) {
        FX.addSparks(u.x, u.z, 1, 0xffd23f, 1.4, 0.5);
      }
    }
  }
  void pl;
}

const _pKeys = ['coco', 'cocoBig', 'juice', 'kite', 'seed'];
const _pUse = { coco: 0, cocoBig: 0, juice: 0, kite: 0, seed: 0 };
let pFrame = 0;

function syncProjectiles(world) {
  pFrame++;
  for (const k of _pKeys) _pUse[k] = 0;
  for (const p of world.projectiles) {
    const kind = p.lob ? 'seed' : p.boom ? 'kite' : (p.owner && p.owner.v.id === 'robo' ? 'juice' : (p.isSuper || p.r > 0.55 ? 'cocoBig' : 'coco'));
    const pool = projPools[kind];
    const idx = _pUse[kind]++;
    if (idx >= pool.length) continue;
    const m = pool[idx];
    m.visible = true;
    m.userData.f = pFrame;
    const yaw = Math.atan2(p.vx, p.vz);
    if (kind === 'coco' || kind === 'cocoBig') {
      m.position.set(p.x, kind === 'cocoBig' ? 0.84 : 0.32, p.z);
      m.rotation.set(p.spin, yaw, 0, 'YXZ');
      m.scale.setScalar(1);
    } else if (kind === 'juice') {
      m.position.set(p.x, 0.62, p.z);
      m.rotation.set(0, yaw, 0);
      m.scale.setScalar(p.r / 0.26 * 1.2);
    } else if (kind === 'kite') {
      m.position.set(p.x, 1.05, p.z);
      m.rotation.set(0.18, p.spin * 1.5, 0.12);
      m.scale.setScalar(1.15);
    } else {
      const frac = p.lob && p.lob.total ? Math.max(0, p.lob.left / p.lob.total) : 0;
      const prog = 1 - frac;
      m.position.set(p.x, 0.7 + Math.sin(prog * Math.PI) * 2.3, p.z);
      m.rotation.set(p.spin, p.spin * 0.5, 0);
      m.scale.setScalar(1);
    }
  }
  for (const k of _pKeys) {
    for (const m of projPools[k]) if (m.userData.f !== pFrame) m.visible = false;
  }
}

let hFrame = 0;
function syncHazards(world) {
  hFrame++;
  const pl = world.player;
  for (const h of world.hazards) {
    const pool = h.kind === 'thorn' ? hazPools.thorn : (h.kind === 'oil' ? hazPools.oil : hazPools.juice);
    let m = null;
    for (let i = 0; i < pool.length; i++) {
      if (pool[i].userData.f !== hFrame) { m = pool[i]; break; }
    }
    if (!h._max) h._max = h.life;
    const growIn = Math.min(1, 0.25 + (h._max - h.life) / 0.22);
    const fadeOut = Math.min(1, h.life / 0.5);
    if (m) {
      m.userData.f = hFrame;
      m.visible = true;
      m.position.set(h.x, 0.03, h.z);
      m.scale.set(h.r * growIn, 1, h.r * growIn);
      m.scale.y = Math.max(0.2, fadeOut);
      if (h.kind === 'thorn') m.rotation.y = h._max * 1.7;
    }
    // friendly vs enemy danger rim
    let rim = null;
    for (let i = 0; i < hazRims.length; i++) {
      if (hazRims[i].userData.f !== hFrame) { rim = hazRims[i]; break; }
    }
    if (rim) {
      rim.userData.f = hFrame;
      rim.visible = true;
      const friendly = h.owner && pl && (h.owner.isPlayer || (world.mode === 'crate' && h.team === pl.team));
      rim.material = friendly ? hazRimFriendlyMat : hazRimEnemyMat;
      rim.position.set(h.x, 0.055, h.z);
      rim.scale.setScalar(Math.max(0.05, h.r * growIn));
    }
  }
  for (const pool of [hazPools.thorn, hazPools.juice, hazPools.oil]) {
    for (const m of pool) if (m.userData.f !== hFrame) m.visible = false;
  }
  for (const r of hazRims) if (r.userData.f !== hFrame) r.visible = false;
}

function syncWorldObjects(world, dt, t) {
  if (crateMesh && world.crate) {
    const c = world.crate;
    if (c.flight) {
      crateMesh.position.set(c.x, 0.62 + (c.flight.fy || 0), c.z);
      crateMesh.rotation.set(0.2, t * 11, 0.1);
      crateAura.position.set(c.flight.tx, 0.07, c.flight.tz);
      crateAura.scale.setScalar(0.9 + Math.sin(t * 16) * 0.15);
    } else if (c.carrier) {
      const u = c.carrier;
      const ox = Math.sin(u.angle) * 0.15, oz = Math.cos(u.angle) * 0.15;
      crateMesh.position.set(u.x + ox, 1.88, u.z + oz);
      crateMesh.rotation.set(0, u.angle, reducedMotion ? 0 : Math.sin(t * 9) * 0.05);
      crateAura.position.set(u.x, 0.07, u.z);
      crateAura.scale.setScalar(0.85);
    } else {
      crateMesh.position.set(c.x, 0.62 + (reducedMotion ? 0.05 : Math.abs(Math.sin(t * 2.8)) * 0.2), c.z);
      crateMesh.rotation.set(0, reducedMotion ? 0.6 : t * 1.1, 0);
      crateAura.position.set(c.x, 0.07, c.z);
      crateAura.scale.setScalar(1.05 + Math.sin(t * 4) * 0.12);
    }
  }
  if (stormRing && world.storm) {
    const r = world.storm.r;
    stormRing.scale.set(r, r, 1);
    stormWall.scale.set(r, 1, r);
    stormWall.rotation.y = t * 0.2;
  }
  // awnings fade out when you stand beneath them so you can always see yourself
  const pl = world.player;
  for (const av of awningViews) {
    const a = av.data;
    let target = 0.86;
    if (pl && pl.alive && Math.abs(pl.x - a.x) < a.w / 2 + 1.1 && Math.abs(pl.z - a.z) < a.d / 2 + 1.1) target = 0.22;
    av.canopy.material.opacity += (target - av.canopy.material.opacity) * Math.min(1, dt * 9);
  }
  // banners sway in the breeze
  for (let i = 0; i < banners.length; i++) {
    banners[i].rotation.z = reducedMotion ? 0 : Math.sin(t * 1.6 + i * 1.3) * 0.08;
    banners[i].rotation.x = reducedMotion ? 0 : Math.cos(t * 1.3 + i) * 0.05;
  }
  // puddle ripples (rain drips & footsteps)
  const pud = world.arena.puddles;
  if (pud.length) {
    for (let i = 0; i < rippleMeshes.length; i++) {
      const p = pud[i % pud.length];
      const k = (t * 0.55 + i * 0.37) % 1;
      const ang = i * 2.4;
      rippleMeshes[i].visible = true;
      rippleMeshes[i].position.set(p.x + Math.cos(ang) * p.r * 0.35, 0.06, p.z + Math.sin(ang) * p.r * 0.35);
      rippleMeshes[i].scale.setScalar(0.15 + k * p.r * 0.55);
    }
  }
}

function syncStalls() {
  for (const v of stallViews) {
    const s = v.stall;
    v.group.visible = s.alive;
    v.rubble.visible = !s.alive;
    if (s.alive && s.flash > 0) {
      v.group.position.x = s.x + (Math.random() - 0.5) * 0.1;
      v.group.rotation.z = (Math.random() - 0.5) * 0.045;
    } else {
      v.group.position.x = s.x;
      v.group.rotation.z = 0;
    }
  }
}

/* ------------------------------------------------------------------ */
/* public game render & fx                                             */
/* ------------------------------------------------------------------ */

export function renderGame(world, dt, t) {
  if (!renderer || !world) return;
  if (world !== lastWorld || !arenaGroup.children.length) buildArena(world);

  syncUnits(world, dt, t);
  syncProjectiles(world);
  syncHazards(world);
  syncWorldObjects(world, dt, t);
  syncStalls();
  if (aimSys) aimSys.sync(world, t);
  FX.updateFx(dt, t);

  if (outcome) {
    const pl = world.player;
    if (pl) { focusX = pl.x; focusZ = pl.z; }
    const k = Math.min(1, (dt || 0.016) * 4);
    followX += (focusX - followX) * k;
    followZ += (focusZ - followZ) * k;
    if (!reducedMotion) orbitAngle += dt * 0.3;
    applyCamera(world.arena, false, dt);
  } else {
    const pl = world.player;
    if (pl && pl.alive) {
      focusX = pl.x + (world.input.mx || 0) * 0.5;
      focusZ = pl.z + (world.input.mz || 0) * 0.5;
    } else if (world.crate) {
      // spectate the crate while waiting to respawn in crate mode
      focusX = world.crate.x; focusZ = world.crate.z;
    } else if (world.watch) {
      focusX = world.watch.x; focusZ = world.watch.z;
    }
    applyCamera(world.arena, false, dt);
  }

  if (shake > 0) {
    shake = Math.max(0, shake - dt * 5.2);
    const s = shake * 0.14;
    camera.position.x += (Math.random() - 0.5) * s;
    camera.position.y += (Math.random() - 0.5) * s * 0.5;
    camera.updateMatrixWorld(true);
  }

  if (!noDraw) {
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, W, H);
    renderer.render(scene, camera);
  }
}

export function setOutcome(kind) {
  outcome = kind || null;
  if (outcome) {
    if (lastWorld && lastWorld.player) {
      followX = lastWorld.player.x;
      followZ = lastWorld.player.z;
    }
    orbitAngle = 0.3;
    if (kind === 'win' && lastWorld && lastWorld.player) {
      FX.addConfetti(lastWorld.player.x, lastWorld.player.z, 70);
    }
  }
}

export function resetShake() {
  shake = 0; outcome = null;
  if (camera.view && camera.view.enabled) {
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
}
export function addShake(v) { if (!reducedMotion) shake = Math.min(0.65, shake + v); }

export function addRing(x, z, r0, r1, lifeSec, color) { FX.addRing(x, z, r0, r1, lifeSec, color); }
export function addSparks(x, z, n, color, speed, y) { FX.addSparks(x, z, n, color, speed, y); }
export function addSwing(x, z, angle, range, arc, color) { FX.addSwing(x, z, angle, range, arc, color); }
export function addConfetti(x, z, n) { FX.addConfetti(x, z, n); }
export function addBurstTheme(x, z, kind) { FX.addBurstTheme(x, z, kind); }
export function addFruitPlanks(x, z, big) { FX.addFruitPlanks(x, z, big); }
export function addSuperBurst(kind, x, z, angle) { FX.addSuperBurst(kind, x, z, angle); }
export function addEmitter(x, z, r, life, kind) { FX.addEmitter(x, z, r, life, kind); }

export function project(x, y, z) {
  _v.set(x, y, z).project(camera);
  return {
    x: (_v.x * 0.5 + 0.5) * W,
    y: (-_v.y * 0.5 + 0.5) * H,
    visible: _v.z < 1 && Math.abs(_v.x) < 1.15 && Math.abs(_v.y) < 1.15
  };
}

/* ------------------------------------------------------------------ */
/* live golden-hour title diorama                                      */
/* ------------------------------------------------------------------ */

let menuScene = null, menuCam = null, menuActors = [], menuCrate = null, menuSunInfo = null;
let menuNextFl = 0, menuFlIdx = 0;

function buildMenuScene() {
  menuScene = new THREE.Scene();
  menuScene.background = new THREE.Color(0xfbe2a8);
  menuScene.fog = new THREE.Fog(0xfbe2a8, 60, 135);
  menuCam = new THREE.PerspectiveCamera(38, 1, 0.5, 240);
  menuSunInfo = setupLights(menuScene, 512, 15);

  const arenaPal = {
    id: 'menu', halfW: 10, halfD: 8.5,
    mortar: '#bfa787', cobbles: ['#ead7b6', '#f3e2c4', '#dfcaa6', '#f8ead0', '#d4be9a', '#e7d3b0'],
    wall: 0xeab46c, wallCap: 0xb84e31, tile: [0x2b6fa8, 0xf5efe0],
    facades: [0xf2c14e, 0xe47454, 0x5aa9a2, 0xf3e2b8, 0x7bb0d4],
    bunting: [0xe8452c, 0xffc531, 0x22a08e, 0xfaf0d8, 0xe85b9a, 0x3b8ed9],
    stallPaint: [0x3d9c82, 0xd84a30], stallCanopy: [[0xd9412b, 0xfaf0d8], [0x2b9c88, 0xfaf0d8]],
    signs: ['FEIRA FURIOSA', 'COCO GELADO']
  };

  // sunlit wet cobbles across whole plaza
  const gtex = makeGroundTexture(arenaPal);
  gtex.repeat.set(4, 4);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(41, 41), new THREE.MeshLambertMaterial({ map: gtex }));
  g.rotation.x = -Math.PI / 2;
  g.receiveShadow = true;
  menuScene.add(g);

  // decorative stalls flanking the group
  for (let i = 0; i < 2; i++) {
    const s = { x: i ? 6.4 : -6.4, z: -1.5, w: 2.5, d: 2.4, hp: 99 };
    const st = makeStall(s, i, arenaPal);
    menuScene.add(st.group);
  }
  // string lights, bunting, facades & palms around plaza
  const mb = new Builder();
  buildPerimeter({ arena: arenaPal }, mb, menuScene);

  // two big painted bunting garlands high behind the cast
  const bb = new Builder();
  for (let i = 0; i < 18; i++) {
    const x = -8 + i * 0.94;
    const y = 5.4 - Math.sin((i / 17) * Math.PI) * 0.9;
    const cols = arenaPal.bunting;
    bb.cone(0.2, 0.45, 3, x, y, -5.6, cols[i % cols.length], Math.PI, 0, 0);
  }
  const bm = bb.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), false, false);
  menuScene.add(bm);

  // golden crate gleaming on a wooden barrel in the middle of the crew
  const barrel = new Builder();
  barrel.cyl(0.5, 0.45, 0.95, 12, 0, 0.47, -0.35, 0xa8713d);
  barrel.torus(0.51, 0.03, 0, 0.76, -0.35, 0x3d3a40, Math.PI / 2, 0, 0);
  barrel.torus(0.51, 0.03, 0, 0.2, -0.35, 0x3d3a40, Math.PI / 2, 0, 0);
  menuScene.add(barrel.mesh(vcMat(), true, true));
  menuCrate = makeGoldenCrate();
  menuCrate.position.set(0, 1.36, -0.35);
  menuScene.add(menuCrate);

  // the six vendors in a staggered semicircle, facing the viewer
  const lineup = [
    ['coco', -1.95, 1.55, 0.14],
    ['robo', 0.45, 1.85, -0.05],
    ['pipa', 2.75, 1.45, -0.26],
    ['guarda', -3.15, -0.95, 0.28],
    ['pastel', 0.55, -1.55, 0.02],
    ['rosa', 3.3, -1.05, -0.28]
  ];
  menuActors = [];
  for (const [id, x, z, face] of lineup) {
    const v = getVendor(id);
    const root = v.build();
    root.position.set(x, 0, z);
    root.rotation.y = face;
    menuScene.add(root);
    menuActors.push({ id, root, rig: root.userData.rig, x, z, face, seed: Math.random() * 6 });
  }
  menuNextFl = 1.2;
}

export function renderMenu(t, dt) {
  if (!renderer) return;
  if (!menuScene) buildMenuScene();
  const stepDt = Math.min(dt || 0.016, 0.05);

  // camera: fit the six-vendor group across narrow portrait screens and centre it mid-screen
  const aspect = W / H;
  menuCam.aspect = aspect;
  const tan = Math.tan(38 * Math.PI / 360);
  const D = Math.max(24, 5.1 / (tan * aspect));
  const sway = reducedMotion ? 0 : Math.sin(t * 0.22) * 1.1;
  menuCam.position.set(sway, D * 0.63, D * 0.77);
  menuCam.lookAt(0, 0.95, -0.2);
  menuCam.clearViewOffset();
  menuCam.updateProjectionMatrix();
  _v.set(0, 0.95, 0).project(menuCam);
  const curY = (-_v.y * 0.5 + 0.5) * H;
  const targetY = H * 0.505;
  menuCam.setViewOffset(W, H, 0, curY - targetY, W, H);
  menuCam.updateMatrixWorld(true);

  // sun tracks origin for crisp menu shadows
  menuSunInfo.target.position.set(0, 0, 0);
  menuSunInfo.sun.position.set(SUN_OFFSET.x, SUN_OFFSET.y, SUN_OFFSET.z);
  menuSunInfo.target.updateMatrixWorld();

  // staggered flourishes so the cast feels alive
  menuNextFl -= stepDt;
  if (menuNextFl <= 0) {
    menuNextFl = 1.9 + Math.random() * 0.8;
    const a = menuActors[menuFlIdx % menuActors.length];
    menuFlIdx++;
    a.rig.flourishKind = menuFlIdx % 3 === 0 ? 'super' : (menuFlIdx % 2 === 0 ? 'attack' : 'win');
    a.rig.flourishT = a.rig.flourishKind === 'win' ? 1.0 : 0.65;
  }

  const baseSt = { move: 0, atk: 0, sup: 0, hit: 0, reducedMotion, ringColor: GOLD, badgeColor: GOLD };
  for (let i = 0; i < menuActors.length; i++) {
    const a = menuActors[i];
    a.root.rotation.y = a.face + (reducedMotion ? 0 : Math.sin(t * 0.7 + a.seed) * 0.12);
    baseSt.isPlayer = false;
    animateRig(a.rig, baseSt, t + a.seed * 0.4, stepDt);
    a.rig.ring.visible = false;
  }

  if (menuCrate) {
    menuCrate.rotation.y = reducedMotion ? 0.5 : t * 0.8;
    menuCrate.position.y = 1.36 + (reducedMotion ? 0 : Math.sin(t * 2.2) * 0.08);
  }

  if (!noDraw) {
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, W, H);
    renderer.render(menuScene, menuCam);
  }
}

/* ------------------------------------------------------------------ */
/* vendor 3D preview turntable                                         */
/* ------------------------------------------------------------------ */

let pvScene, pvCam, pvHolder = null, pvGroup = null, pvId = '', pvRig = null;
let pvSunInfo = null, pvSpin = 0, pvSpinTarget = 0, pvRectDirty = true, pvPropRing = null;

function initPreviewScene() {
  pvScene = new THREE.Scene();
  // bright golden afternoon sky backdrop behind the turntable
  pvScene.background = new THREE.Color(0xf8dba3);
  pvCam = new THREE.PerspectiveCamera(33, 1, 0.1, 80);
  pvCam.position.set(0, 2.35, 5.4);
  pvCam.lookAt(0, 1.2, 0);
  pvSunInfo = setupLights(pvScene, 512, 4.5);
  pvSunInfo.target.position.set(0, 0.6, 0);
  pvSunInfo.sun.position.set(-4, 7, -3);
  pvSunInfo.target.updateMatrixWorld();

  pvHolder = new THREE.Group();
  pvScene.add(pvHolder);

  // wooden turntable pedestal with cream/gold painted rim & star
  const pb = new Builder();
  pb.cyl(1.32, 1.42, 0.2, 28, 0, -0.1, 0, 0xb57e49);
  pb.cyl(1.36, 1.36, 0.05, 28, 0, -0.02, 0, 0xd9a66a);
  pb.torus(1.3, 0.04, 0, 0.01, 0, 0xf7ebd2, Math.PI / 2, 0, 0);
  pb.torus(1.06, 0.025, 0, 0.008, 0, 0xe89b12, Math.PI / 2, 0, 0);
  // small ground patch under turntable
  pb.cyl(2.9, 2.9, 0.02, 32, 0, -0.22, 0, 0x8d7662);
  pvScene.add(pb.mesh(vcMat(), true, true));

  // tiny market props framing the pedestal (out of swing reach)
  const props = new Builder();
  props.box(0.6, 0.38, 0.6, -1.95, -0.02, -0.85, 0xc9965c);
  props.box(0.64, 0.06, 0.64, -1.95, 0.18, -0.85, 0x9a6b3c);
  for (const [dx, dz] of [[-0.12, -0.1], [0.12, -0.1], [0, 0.12]]) props.sph(0.11, -1.95 + dx, 0.24, -0.85 + dz, 0xff8c1a);
  props.sph(0.18, 1.85, 0.02, -0.9, 0x6f441f);
  props.sph(0.17, 2.1, 0.0, -0.7, 0x7b4e27);
  // little bunting banner pole behind
  props.cyl(0.04, 0.05, 3.1, 6, -2.2, 1.35, -2.1, 0xb98b4e);
  props.cyl(0.04, 0.05, 3.1, 6, 2.2, 1.35, -2.1, 0xb98b4e);
  props.box(4.4, 0.02, 0.02, 0, 2.82, -2.1, 0x2d2220);
  const cols = [0xe8452c, 0xffc531, 0x22a08e, 0xfaf0d8, 0xe85b9a];
  for (let i = 0; i < 11; i++) {
    props.cone(0.16, 0.34, 3, -2 + i * 0.4, 2.64 - Math.sin(i / 10 * Math.PI) * 0.12, -2.1, cols[i % 5], Math.PI, 0, 0);
  }
  pvPropRing = props.mesh(vcMat(), true, true);
  pvScene.add(pvPropRing);
}

export function previewFlourish(kind = 'spin') {
  if (!pvRig) return;
  if (kind === 'spin') {
    pvSpinTarget += Math.PI * 2;
    pvRig.flourishKind = 'attack';
    pvRig.flourishT = 0.55;
  } else if (kind === 'super') {
    pvRig.flourishKind = 'super';
    pvRig.flourishT = 0.8;
  } else {
    pvRig.flourishKind = kind;
    pvRig.flourishT = kind === 'win' ? 1.1 : 0.55;
  }
}

export function renderPreview(vendorId, rect, t, dt) {
  if (!renderer) return;
  if (!noDraw) {
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, W, H);
    renderer.setClearColor(0x2b1b14, 1);
    renderer.clear();
  }
  if (!rect || rect.w < 4 || rect.h < 4) return;
  const stepDt = Math.min(dt || 1 / 60, 0.05);
  if (!pvGroup || pvId !== vendorId) {
    if (pvGroup) {
      pvHolder.remove(pvGroup);
      pvGroup.traverse(obj => {
        if (obj.geometry && !obj.geometry.userData.shared) obj.geometry.dispose();
        if (obj.material && !obj.material.userData.shared) obj.material.dispose();
      });
    }
    pvId = vendorId;
    pvGroup = getVendor(vendorId).build();
    pvRig = pvGroup.userData.rig;
    if (pvRig.ring) pvRig.ring.visible = false;
    pvHolder.add(pvGroup);
    pvSpin = 0; pvSpinTarget = 0;
    previewFlourish('win');
  }

  pvSpin += (pvSpinTarget - pvSpin) * Math.min(1, stepDt * 9);
  pvGroup.rotation.y = (reducedMotion ? 0.2 : Math.sin(t * 0.5) * 0.55) + pvSpin;
  const st = pvState || (pvState = {});
  st.move = 0; st.atk = 0; st.sup = 0; st.hit = 0; st.reducedMotion = reducedMotion;
  st.ringColor = GOLD; st.badgeColor = GOLD; st.isPlayer = false;
  st.parry = pvRig.spec.style === 'fencing' && pvRig.flourishT > 0;
  animateRig(pvRig, st, t, stepDt);
  if (pvRig.ring) pvRig.ring.visible = false;

  const x = rect.x, y = rect.y, w = rect.w, h = rect.h;
  pvCam.aspect = w / h;
  // pull back slightly on tall/narrow preview boxes so hats & kites never clip
  const distScale = Math.max(1, 1.15 / Math.max(0.6, pvCam.aspect));
  pvCam.position.set(0, 1.2 + 1.25 * distScale, 5.0 * distScale);
  pvCam.lookAt(0, 1.22, 0);
  pvCam.updateProjectionMatrix();

  if (!noDraw) {
    renderer.setScissorTest(true);
    renderer.setViewport(x, y, w, h);
    renderer.setScissor(x, y, w, h);
    renderer.render(pvScene, pvCam);
    renderer.setScissorTest(false);
  }
  void pvRectDirty;
}
let pvState = null;

// plain backdrop for non-3D screens
export function clearFrame() {
  if (aimSys) aimSys.hideAll();
  if (!renderer) return;
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, W, H);
  renderer.setClearColor(0xe8a871, 1);
  renderer.clear();
}

export function dispose() {
  outcome = null;
  if (aimSys) aimSys.hideAll();
}
