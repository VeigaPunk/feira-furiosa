// Feira Furiosa — match logic: units, shots, hazards, bots, both game modes.
import { VENDORS, getVendor } from './vendors.js';
import { getArena } from './arenas.js';

export const DIFFS = {
  easy:   { aimErr: 0.38, react: 0.72, aggro: 0.50, dodge: 0.22, power: 0.85, speed: 0.95 },
  normal: { aimErr: 0.15, react: 0.36, aggro: 0.75, dodge: 0.75, power: 1.00, speed: 1.00 },
  hard:   { aimErr: 0.08, react: 0.19, aggro: 0.95, dodge: 1.0, power: 1.10, speed: 1.04 }
};

export const CRATE_TARGET = 3;
export const CRATE_TIME = 150;
export const STORM_SHRINK = 45;
const RESPAWN_TIME = 4;
const SPAWN_SHIELD = 1.8;
const STORM_SHIELD = 2.6;
const CARRY_SPEED = 0.68;
export const CARRY_CHANNEL = 3.2;
export const CRATE_HOME_LIST = crateHome;

const rnd = Math.random;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const angDiff = (a, b) => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

let uid = 1, shotId = 1;
const noInput = () => ({ mx: 0, mz: 0, ax: 0, az: 0, aiming: false, fire: false, sup: false });

function crateHome(arena, roundNum) {
  const arr = arena.crateSpawns || [[0, 0]];
  const p = arr[((roundNum % arr.length) + arr.length) % arr.length];
  return { x: p[0], z: p[1] };
}

// The same market seen from the other end: rival team at the top, your own stall at the bottom.
export function flipArena(a) {
  const turn = o => ({ ...o, x: -o.x, z: -o.z });
  const spots = l => l.map(([x, z]) => [-x, -z]);
  return {
    ...a,
    walls: a.walls.map(turn), stalls: a.stalls.map(turn), awnings: a.awnings.map(turn), puddles: a.puddles.map(turn),
    drops: { A: turn(a.drops.B), B: turn(a.drops.A) },
    spawns: { A: spots(a.spawns.B), B: spots(a.spawns.A) },
    crateSpawns: spots(a.crateSpawns), ffa: spots(a.ffa)
  };
}

// cached solid list — rebuilt only when a stall breaks (zero per-frame array allocation)
export function addSolids(world) {
  world._solidList = [];
  world._solidsDirty = true;
  world.solids = () => {
    if (world._solidsDirty) {
      const out = world._solidList;
      out.length = 0;
      for (const w of world.arena.walls) out.push(w);
      for (const s of world.stalls) if (s.alive) out.push(s);
      world._solidsDirty = false;
    }
    return world._solidList;
  };
}

// cfg.people (online play): [{ key, name, vendorId, team }], the local player first. Without it, one player and bots.
export function createMatch(cfg) {
  const arena = getArena(cfg.arenaIndex);
  const diff = DIFFS[cfg.diff] || DIFFS.normal;

  const world = {
    mode: cfg.mode,
    diffName: cfg.diff,
    diff,
    arena,
    time: 0,
    over: false,
    result: null,
    events: [],
    units: [],
    projectiles: [],
    hazards: [],
    score: { A: 0, B: 0 },
    crate: null,
    storm: null,
    player: null,
    input: noInput(),
    stalls: arena.stalls.map(s => ({ x: s.x, z: s.z, w: s.w, d: s.d, hp: s.hp, maxHp: s.hp, alive: true, flash: 0 })),
    shotsFired: 0
  };

  // ---- roster ----
  const people = cfg.people || [{ key: 'me', name: '', vendorId: cfg.vendorId, team: 'A' }];
  const taken = new Set(people.map(p => p.vendorId));
  const others = VENDORS.filter(v => !taken.has(v.id)).map(v => v.id);
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }

  // bots take the vendors nobody picked, then start over
  const pool = cfg.people ? VENDORS.map(v => v.id) : others;
  let dealt = 0;
  const nextBot = () => { const i = dealt++; return i < others.length ? others[i] : pool[(i - others.length) % pool.length]; };

  let botMods = { hp: diff.power, speed: diff.speed, dmg: diff.power };
  let pMods = cfg.mods || { hp: 1, speed: 1, dmg: 1 };
  if (cfg.mode === 'storm') {
    botMods = { hp: diff.power * 1.3, speed: diff.speed, dmg: diff.power * 1.0 };
    pMods = { hp: pMods.hp * 1.3, speed: pMods.speed, dmg: pMods.dmg };
  }

  const make = (vendorId, team, x, z, person, mods, spawnIdx) => {
    const v = getVendor(vendorId);
    const isPlayer = !!person && person === people[0];
    let speed = v.speed * mods.speed;
    if (v.passive.kind === 'swift') speed *= v.passive.mul;
    const u = {
      id: uid++,
      v,
      team,
      isPlayer,
      person: !!person,          // belongs to somebody, here or online
      human: !!person,           // follows `input`; false while a bot stands in for somebody who is away
      key: person ? person.key : '',
      name: person ? person.name : '',
      input: isPlayer ? world.input : noInput(),
      place: 0,
      spawnIdx,
      x, z,
      angle: 0,
      radius: v.radius,
      maxHp: Math.round(v.hp * mods.hp),
      hp: Math.round(v.hp * mods.hp),
      baseSpeed: speed,
      dmgMul: mods.dmg,
      alive: true,
      respawn: 0,
      ammo: v.attack.ammo,
      reloadT: 0,
      cooldown: 0,
      atkAnim: 0,
      atkDur: 0.3,
      supAnim: 0,
      windupT: 0,
      windupDur: 0.12,
      windupAngle: 0,
      windupSuper: false,
      passCd: 0,
      wantPass: false,
      supBuffer: 0,
      lobDist: null,
      healAcc: 0,
      superCharge: 0,
      superActive: 0,
      superSpeedMul: 1,
      parryOn: false,
      slowT: 0,
      slowMul: 1,
      parryCd: v.passive.kind === 'parry' ? 2.5 : 0,
      hitFlash: 0,
      shield: cfg.mode === 'storm' ? STORM_SHIELD : SPAWN_SHIELD,
      carrier: false,
      pushX: 0,
      pushZ: 0,
      hidden: false,
      move: { x: 0, z: 0 },
      aimAngle: 0,
      wantFire: false,
      wantSuper: false,
      kills: 0,
      ai: { t: 0, target: null, err: 0, react: 0, strafe: rnd() < 0.5 ? 1 : -1, stuck: 0, px: x, pz: z, retreating: false, passCheck: 0 }
    };
    world.units.push(u);
    return u;
  };

  if (cfg.mode === 'crate') {
    for (const team of ['A', 'B']) {
      const mine = people.filter(p => p.team === team).slice(0, 3);
      for (let i = 0; i < 3; i++) {
        const [x, z] = arena.spawns[team][i];
        const u = mine[i] ? make(mine[i].vendorId, team, x, z, mine[i], pMods, i) : make(nextBot(), team, x, z, null, botMods, i);
        if (u.isPlayer) world.player = u;
      }
    }
    const ch = crateHome(arena, 0);
    world.crate = { x: ch.x, z: ch.z, carrier: null, lock: 2.4, channel: 0, flight: null, contested: false, roundNum: 0 };
  } else {
    const spots = arena.ffa.slice();
    for (let i = spots.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [spots[i], spots[j]] = [spots[j], spots[i]];
    }
    for (let i = 0; i < 8; i++) {
      const p = people[i];
      const u = p ? make(p.vendorId, 'F', spots[i][0], spots[i][1], p, pMods, i) : make(nextBot(), 'F', spots[i][0], spots[i][1], null, botMods, i);
      if (u.isPlayer) world.player = u;
    }
    const startR = Math.max(arena.halfW, arena.halfD) * 1.2;
    world.storm = { r: startR, startR, endR: 3.2, dps: 9 };
  }

  addSolids(world);
  return world;
}

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

function isEnemy(world, a, b) {
  if (a === b) return false;
  if (world.mode === 'storm') return true;
  return a.team !== b.team;
}

function inAwning(arena, x, z) {
  for (const a of arena.awnings) {
    if (Math.abs(x - a.x) < a.w / 2 - 0.15 && Math.abs(z - a.z) < a.d / 2 - 0.15) return true;
  }
  return false;
}

function puddleAt(arena, x, z) {
  for (const p of arena.puddles) {
    const dx = x - p.x, dz = z - p.z;
    if (dx * dx + dz * dz < p.r * p.r) return true;
  }
  return false;
}

function canSee(world, obs, tgt) {
  if (!tgt.hidden) return true;
  const dx = tgt.x - obs.x, dz = tgt.z - obs.z;
  return dx * dx + dz * dz < 20.25; // 4.5 units
}

function losClear(world, x0, z0, x1, z1) {
  const dx = x1 - x0, dz = z1 - z0;
  const dist = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(dist / 0.7));
  const rects = world.solids();
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x0 + dx * t, pz = z0 + dz * t;
    for (const r of rects) {
      if (Math.abs(px - r.x) < r.w / 2 + 0.1 && Math.abs(pz - r.z) < r.d / 2 + 0.1) return false;
    }
  }
  return true;
}

function nearestEnemy(world, u, visibleOnly) {
  let best = null, bd = Infinity;
  for (const o of world.units) {
    if (!o.alive || !isEnemy(world, u, o)) continue;
    const d = Math.hypot(o.x - u.x, o.z - u.z);
    if (visibleOnly && !canSee(world, u, o)) continue;
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

function charge(u, amount) {
  if (u.superCharge >= 100) return;
  u.superCharge = Math.min(100, u.superCharge + amount);
  if (u.superCharge >= 100 && u.person) {
    worldRef.events.push({ type: 'ready', id: u.id });
  }
}
// small indirection so charge() can reach the active world
let worldRef = null;

/* ------------------------------------------------------------------ */
/* damage                                                             */
/* ------------------------------------------------------------------ */

function hurt(world, t, dmg, src, opts = {}) {
  if (!t.alive || world.over || dmg <= 0) return;
  if (t.shield > 0) return;
  if (t.v.passive.kind === 'husk') dmg *= t.v.passive.mul;
  t.hp -= dmg;
  t.hitFlash = opts.silent ? Math.max(t.hitFlash, 0.04) : 0.18;
  if (src && src !== t && src.alive) {
    charge(src, opts.silent ? dmg * 0.5 : dmg * 0.62 + 2.2);
  }
  world.events.push({
    type: 'hit', x: t.x, z: t.z, id: t.id, srcId: src ? src.id : 0,
    amount: dmg, silent: !!opts.silent, big: !opts.silent && dmg >= 20
  });
  // hard hits knock the golden crate loose (fumble) — defenders can stop a carry with damage
  if (!opts.silent && t.hp > 0 && t.carrier && dmg >= t.maxHp * 0.1 && world.crate && world.crate.carrier === t) {
    const c = world.crate;
    c.carrier = null; c.x = t.x; c.z = t.z; c.lock = world.time + 0.8; c.channel = 0; c.contested = false;
    t.carrier = false;
    world.events.push({ type: 'drop', x: t.x, z: t.z, id: t.id });
  }
  if (t.hp <= 0) kill(world, t, src);
}

function kill(world, t, src) {
  if (!t.alive) return;
  t.alive = false;
  t.hp = 0;
  t.carrier = false;
  t.superActive = 0;
  t.parryOn = false;
  t.pushX = t.pushZ = 0;
  t.windupT = 0;
  world.events.push({ type: 'kill', x: t.x, z: t.z, id: t.id, by: src ? src.id : 0 });
  if (src) src.kills++;
  if (world.crate && world.crate.carrier === t) {
    world.crate.carrier = null;
    world.crate.lock = world.time + 0.6;
  }
  if (world.mode === 'crate') {
    t.respawn = RESPAWN_TIME;
  } else {
    const left = world.units.filter(u => u.alive);
    t.place = left.length + 1;
    // over when one vendor is left, or when only bots would be left to watch
    if (left.length <= 1 || !left.some(u => u.human)) {
      left.sort((a, b) => b.hp - a.hp).forEach((u, i) => { u.place = i + 1; });
      endMatch(world, left.length <= 1 ? 'last' : 'dead');
    }
  }
}

// How the match ended for one vendor: { win, place, reason }. Place 0 is a draw.
export function resultFor(world, u) {
  if (world.mode === 'storm') return { win: u.place === 1, place: u.place, reason: u.place === 1 ? 'last' : 'dead' };
  const us = world.score[u.team], them = world.score[u.team === 'A' ? 'B' : 'A'];
  return { win: us > them, place: us === them ? 0 : us > them ? 1 : 2, reason: world.endReason };
}

function endMatch(world, reason) {
  if (world.over) return;
  world.over = true;
  world.endReason = reason;
  world.result = resultFor(world, world.player);
  world.events.push({ type: 'end' });
}

/* ------------------------------------------------------------------ */
/* attacks                                                            */
/* ------------------------------------------------------------------ */

function spawnProj(world, u, angle, m, dmg, isSuper, landDistOverride) {
  const pellets = m.pellets || 1;
  const spread = m.spread || 0;
  const ld = landDistOverride || m.landDist;
  for (let i = 0; i < pellets; i++) {
    const off = pellets === 1 ? 0 : (i / (pellets - 1) - 0.5) * spread;
    const a = angle + off + (rnd() - 0.5) * (pellets > 1 ? 0.04 : 0);
    const sp = m.speed * (pellets > 1 ? 0.94 + rnd() * 0.14 : 1);
    world.projectiles.push({
      id: shotId++,
      x: u.x + Math.sin(a) * (u.radius + 0.25),
      z: u.z + Math.cos(a) * (u.radius + 0.25),
      vx: Math.sin(a) * sp,
      vz: Math.cos(a) * sp,
      r: m.radius || 0.3,
      dmg, team: u.team, owner: u,
      life: m.life || 1.6,
      maxLife: m.life || 1.6,
      bounce: m.bounce || 0,
      pierce: m.pierce || 0,
      hits: [],
      boom: m.type === 'boom' ? { out: m.outTime, age: 0, speed: m.speed } : null,
      lob: m.type === 'lob' ? { left: ld, total: ld, patch: m.patch } : null,
      push: m.push || 0,
      color: m.color || 0xf0a33c,
      isSuper: !!isSuper,
      trailT: 0,
      dead: false,
      spin: 0
    });
  }
}

function meleeSwing(world, u, angle, m, dmg, isSuper) {
  const range = m.range, halfArc = m.arc / 2;
  world.events.push({ type: 'swing', x: u.x, z: u.z, id: u.id, angle, range, arc: m.arc, isSuper });
  for (const o of world.units) {
    if (!o.alive || !isEnemy(world, u, o)) continue;
    const dx = o.x - u.x, dz = o.z - u.z;
    const d = Math.hypot(dx, dz);
    if (d > range + o.radius) continue;
    const a = Math.atan2(dx, dz);
    if (Math.abs(angDiff(a, angle)) > halfArc + 0.12) continue;
    hurt(world, o, dmg, u);
    if (m.knock) {
      const k = m.knock * 1.5 * (1 - d / (range + 1.2) * 0.4);
      o.pushX += Math.sin(a) * k;
      o.pushZ += Math.cos(a) * k;
    }
    if (u.v.passive.kind === 'scorch') {
      o.slowT = u.v.passive.time;
      o.slowMul = u.v.passive.slow;
    }
  }
  // breakable stalls
  for (const s of world.stalls) {
    if (!s.alive) continue;
    const dx = s.x - u.x, dz = s.z - u.z;
    const d = Math.hypot(dx, dz) - Math.max(s.w, s.d) / 2;
    if (d > range) continue;
    const a = Math.atan2(dx, dz);
    if (Math.abs(angDiff(a, angle)) > halfArc + 0.3) continue;
    damageStall(world, s, dmg, u);
  }
}

function damageStall(world, s, dmg, src) {
  if (!s.alive) return;
  s.hp -= dmg;
  s.flash = 0.16;
  world.events.push({ type: 'stallHit', x: s.x, z: s.z, dmg });
  if (s.hp <= 0) {
    s.alive = false;
    world._solidsDirty = true;
    world.events.push({ type: 'break', x: s.x, z: s.z });
    if (src) charge(src, 4);
  }
}

function burst(world, u, m, dmg) {
  world.events.push({ type: 'burst', x: u.x, z: u.z, id: u.id, radius: m.radius, isSuper: true });
  for (const o of world.units) {
    if (!o.alive || !isEnemy(world, u, o)) continue;
    const dx = o.x - u.x, dz = o.z - u.z;
    const d = Math.hypot(dx, dz);
    if (d > m.radius + o.radius) continue;
    hurt(world, o, dmg, u, { silent: false });
    if (m.push) {
      const a = Math.atan2(dx, dz) || 0;
      const imp = m.push * 1.5 * (1 - (d / (m.radius + 1)) * 0.3);
      o.pushX += Math.sin(a) * imp;
      o.pushZ += Math.cos(a) * imp;
    }
    if (m.slow) { o.slowT = m.slowT || 2.5; o.slowMul = m.slow; }
  }
  for (const s of world.stalls) {
    if (!s.alive) continue;
    if (Math.hypot(s.x - u.x, s.z - u.z) < m.radius + 1) damageStall(world, s, dmg * 0.7, u);
  }
}

function addHazard(world, x, z, r, life, dps, slow, owner, kind) {
  world.hazards.push({ id: shotId++, x, z, r, life, dps, slow, owner, team: owner ? owner.team : null, kind: kind || 'thorn', tick: 0 });
}

function castSuper(world, u, angle) {
  const m = u.v.superMove;
  u.superCharge = 0;
  u.supAnim = 0.8;
  u.atkAnim = 0;
  u.ammo = Math.min(u.v.attack.ammo, u.ammo + 1);
  world.events.push({ type: 'super', x: u.x, z: u.z, id: u.id, kind: u.v.id, angle });
  const dmg = (m.damage || 0) * u.dmgMul;
  if (m.type === 'shot') {
    spawnProj(world, u, angle, m, dmg, true);
  } else if (m.type === 'burst') {
    burst(world, u, m, dmg);
    if (m.oilDps) {
      addHazard(world, u.x, u.z, m.radius * 0.74, m.oilLife || 3, m.oilDps, m.slow, u, 'oil');
    }
  } else if (m.type === 'hazard') {
    const count = m.count || 1;
    if (count === 1) {
      const d = m.ring;
      const gx = u.x + Math.sin(angle) * d, gz = u.z + Math.cos(angle) * d;
      addHazard(world, gx, gz, m.r, m.life, m.dps, m.slow, u, 'juice');
      world.events.push({ type: 'geyser', x: gx, z: gz, r: m.r, id: u.id });
    } else {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        addHazard(world, u.x + Math.sin(a) * m.ring, u.z + Math.cos(a) * m.ring, m.r, m.life, m.dps, m.slow, u, 'thorn');
      }
      world.events.push({ type: 'thornRing', x: u.x, z: u.z, ring: m.ring, r: m.r, id: u.id });
      world.events.push({ type: 'burst', x: u.x, z: u.z, id: u.id, radius: m.ring + m.r, isSuper: true });
    }
  } else if (m.type === 'buff') {
    u.superActive = m.duration;
    u.superSpeedMul = m.speedMul || 1.2;
    u.parryOn = !!m.parry;
    if (m.shoveRadius) {
      for (const o of world.units) {
        if (!o.alive || !isEnemy(world, u, o)) continue;
        const dx = o.x - u.x, dz = o.z - u.z, d = Math.hypot(dx, dz);
        if (d < m.shoveRadius + o.radius) {
          const a = Math.atan2(dx, dz) || 0;
          o.pushX += Math.sin(a) * m.push * 1.6;
          o.pushZ += Math.cos(a) * m.push * 1.6;
        }
      }
      world.events.push({ type: 'burst', x: u.x, z: u.z, id: u.id, radius: m.shoveRadius, windOnly: true });
    }
  }
}

function startWindup(world, u, isSuper, angle) {
  u.windupAngle = angle;
  u.windupSuper = isSuper;
  if (isSuper) {
    u.superCharge = 0;
    u.windupDur = u.windupT = 0.24;
  } else {
    const m = u.v.attack;
    u.ammo--;
    u.cooldown = m.cooldown;
    u.windupDur = u.windupT = m.windup || 0.1;
  }
  u.aimAngle = angle;
  world.events.push({ type: 'windup', x: u.x, z: u.z, id: u.id, super: !!isSuper });
}

function releaseWindup(world, u) {
  const angle = u.human ? u.aimAngle : u.windupAngle;
  const isSuper = u.windupSuper;
  u.windupT = 0;
  u.windupSuper = false;
  u.aimAngle = angle;
  if (isSuper) { castSuper(world, u, angle); return; }
  const m = u.v.attack;
  u.atkDur = m.type === 'melee' ? (m.dash && m.dash > 0.6 ? 0.3 : 0.4) : 0.26;
  u.atkAnim = u.atkDur;
  world.shotsFired++;
  world.events.push({ type: 'shot', x: u.x, z: u.z, id: u.id, sfx: m.sfx, angle });
  if (m.recoil) {
    u.pushX -= Math.sin(angle) * m.recoil * 2.4;
    u.pushZ -= Math.cos(angle) * m.recoil * 2.4;
  }
  const dmg = m.damage * u.dmgMul;
  if (m.type === 'shot' || m.type === 'boom' || m.type === 'lob') {
    spawnProj(world, u, angle, m, dmg, false, u.lobDist || undefined);
  } else if (m.type === 'melee') {
    if (m.dash) lunge(world, u, angle, m.dash);
    meleeSwing(world, u, angle, m, dmg, false);
  }
}

function lunge(world, u, angle, dist) {
  const steps = Math.ceil(dist / 0.2);
  const stepLen = dist / steps;
  const sx = Math.sin(angle) * stepLen, sz = Math.cos(angle) * stepLen;
  const rects = world.solids();
  for (let i = 0; i < steps; i++) {
    const nx = u.x + sx, nz = u.z + sz;
    if (blocked(rects, nx, nz, u.radius) || blockedBounds(world.arena, nx, nz, u.radius)) break;
    u.x = nx; u.z = nz;
  }
}

function blocked(rects, x, z, r) {
  for (const q of rects) {
    const cx = clamp(x, q.x - q.w / 2, q.x + q.w / 2);
    const cz = clamp(z, q.z - q.d / 2, q.z + q.d / 2);
    const dx = x - cx, dz = z - cz;
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}
export function hitsSolid(world, x, z, r) {
  return blocked(world.solids(), x, z, r) || blockedBounds(world.arena, x, z, r);
}
function blockedBounds(arena, x, z, r) {
  return Math.abs(x) > arena.halfW - r || Math.abs(z) > arena.halfD - r;
}

/* ------------------------------------------------------------------ */
/* per-frame: units                                                    */
/* ------------------------------------------------------------------ */

function unitTimers(world, u, dt) {
  if (u.shield > 0) u.shield -= dt;
  if (u.atkAnim > 0) u.atkAnim = Math.max(0, u.atkAnim - dt);
  if (u.supAnim > 0) u.supAnim = Math.max(0, u.supAnim - dt);
  if (u.cooldown > 0) u.cooldown -= dt;
  if (u.passCd > 0) u.passCd -= dt;
  if (u.supBuffer > 0) u.supBuffer = Math.max(0, u.supBuffer - dt);
  if (u.hitFlash > 0) u.hitFlash -= dt;
  if (u.slowT > 0) { u.slowT -= dt; if (u.slowT <= 0) u.slowMul = 1; }
  if (u.parryCd > 0) u.parryCd -= dt;
  if (u.superActive > 0) {
    u.superActive -= dt;
    if (u.superActive <= 0) { u.parryOn = false; u.superSpeedMul = 1; }
  }
  const p = u.v.passive;
  const reload = u.v.attack.reload * (p.kind === 'fastreload' ? p.mul : 1);
  if (u.ammo < u.v.attack.ammo) {
    u.reloadT += dt;
    if (u.reloadT >= reload) { u.reloadT = 0; u.ammo++; }
  } else u.reloadT = 0;

  if (p.kind === 'regen' && u.hp < u.maxHp) {
    let safe = true;
    for (const o of world.units) {
      if (!o.alive || !isEnemy(world, u, o)) continue;
      const dx = o.x - u.x, dz = o.z - u.z;
      if (dx * dx + dz * dz < p.safe * p.safe) { safe = false; break; }
    }
    if (safe) {
      u.hp = Math.min(u.maxHp, u.hp + p.rate * dt);
      u.healAcc += p.rate * dt;
      if (u.healAcc >= 5) { world.events.push({ type: 'heal', x: u.x, z: u.z, id: u.id, amount: u.healAcc }); u.healAcc = 0; }
    }
  }
}

export function moveUnit(world, u, dt) {
  const arena = world.arena;
  let sp = u.baseSpeed * (u.slowT > 0 ? u.slowMul : 1) * u.superSpeedMul;
  if (u.carrier) sp *= CARRY_SPEED;
  if (u.windupT > 0 && !u.windupSuper) sp *= 0.74;
  if (puddleAt(arena, u.x, u.z)) sp *= 0.72;

  const mx = u.move.x, mz = u.move.z;
  const len = Math.hypot(mx, mz);
  const nx = len > 1 ? mx / len : mx;
  const nz = len > 1 ? mz / len : mz;

  u.x += (nx * sp + u.pushX) * dt;
  u.z += (nz * sp + u.pushZ) * dt;

  const damp = Math.min(1, dt * 5);
  u.pushX -= u.pushX * damp;
  u.pushZ -= u.pushZ * damp;

  // bounds
  const r = u.radius;
  u.x = clamp(u.x, -arena.halfW + r, arena.halfW - r);
  u.z = clamp(u.z, -arena.halfD + r, arena.halfD - r);

  // solids
  for (const q of world.solids()) resolveRect(u, q);
}

function resolveRect(u, q) {
  const hw = q.w / 2, hd = q.d / 2;
  const cx = clamp(u.x, q.x - hw, q.x + hw);
  const cz = clamp(u.z, q.z - hd, q.z + hd);
  let dx = u.x - cx, dz = u.z - cz;
  const d2 = dx * dx + dz * dz;
  const r = u.radius;
  if (d2 >= r * r) return;
  if (d2 > 1e-6) {
    const d = Math.sqrt(d2);
    u.x += (dx / d) * (r - d);
    u.z += (dz / d) * (r - d);
  } else {
    const px = hw + r - Math.abs(u.x - q.x);
    const pz = hd + r - Math.abs(u.z - q.z);
    if (px < pz) u.x += (u.x < q.x ? -1 : 1) * px;
    else u.z += (u.z < q.z ? -1 : 1) * pz;
  }
}

function separate(world) {
  const us = world.units;
  for (let i = 0; i < us.length; i++) {
    const a = us[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < us.length; j++) {
      const b = us[j];
      if (!b.alive) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      const min = a.radius + b.radius;
      if (d < min && d > 0.0001) {
        const push = (min - d) * 0.5;
        const nx = dx / d, nz = dz / d;
        a.x -= nx * push; a.z -= nz * push;
        b.x += nx * push; b.z += nz * push;
      }
    }
  }
}

function respawnUnit(world, u) {
  const arena = world.arena;
  const list = world.mode === 'crate' ? arena.spawns[u.team] : arena.ffa;
  const p = list[u.spawnIdx % list.length];
  u.x = p[0]; u.z = p[1];
  u.hp = u.maxHp;
  u.ammo = u.v.attack.ammo;
  u.reloadT = 0;
  u.cooldown = 0;
  u.slowT = 0; u.slowMul = 1;
  u.pushX = u.pushZ = 0;
  u.alive = true;
  u.shield = world.mode === 'storm' ? STORM_SHIELD : SPAWN_SHIELD;
  u.respawn = 0;
  u.supBuffer = 0;
  u.atkAnim = 0; u.supAnim = 0; u.windupT = 0; u.windupSuper = false; u.passCd = 0;
  u.ai.retreating = false;
  world.events.push({ type: 'spawn', x: u.x, z: u.z, id: u.id });
}

/* ------------------------------------------------------------------ */
/* bots                                                               */
/* ------------------------------------------------------------------ */

function superRange(u) {
  const m = u.v.superMove;
  if (m.type === 'shot') return 12;
  if (m.type === 'burst') return m.radius * 0.85;
  if (m.type === 'hazard') return m.count === 1 ? m.ring + 1 : m.ring;
  return 3.2;
}

function pairBias(u, o) {
  // deterministic per-bot/per-target preference spread so bots favour different rivals
  let h = (u.id * 2654435761 + o.id * 40503) >>> 0;
  h = (h ^ (h >>> 15)) >>> 0;
  return (h % 1000) / 1000 * 4.4;
}

function chooseTarget(world, u) {
  let best = null, bs = Infinity;
  const melee = u.v.attack.type === 'melee';
  const ffa = world.mode === 'storm';
  for (const o of world.units) {
    if (!o.alive || !isEnemy(world, u, o)) continue;
    if (!canSee(world, u, o)) continue;
    let d = Math.hypot(o.x - u.x, o.z - u.z);
    if (o.shield > 0.3) d += 30; // leave invulnerable fresh spawns alone
    if (world.mode === 'crate' && world.crate.carrier === o && world.crate.carrier.team !== u.team) d -= 12; // stop enemy carrier
    const hpFrac = o.hp / o.maxHp;
    if (hpFrac < 0.4) d -= 3.2; else if (hpFrac > 0.85) d += 1.0;
    // per-bot preference spread: bots do not all converge on the same nearest target
    d += pairBias(u, o);
    // stick with current target a bit to prevent aggro ping-pong
    if (o === u.ai.target) d -= 2.6;
    if (ffa) {
      // anti-dogpile: count how many rival bots are already chasing this target
      let chasers = 0;
      for (const b of world.units) {
        if (!b.alive || b.human || b === u) continue;
        if (b.ai && b.ai.target === o) chasers++;
      }
      if (chasers >= 1) d += 2.0 + (chasers >= 2 ? (chasers - 1) * 6.5 : 0);
    }
    if (melee) {
      let crowd = 0;
      for (const other of world.units) {
        if (!other.alive || other === o || !isEnemy(world, u, other)) continue;
        if (Math.hypot(other.x - o.x, other.z - o.z) < 3.4) crowd++;
      }
      d += Math.min(4, crowd) * 3.0;
    }
    if (d < bs) { bs = d; best = o; }
  }
  return best;
}

function m_isMelee(u) { return u.v.attack.type === 'melee'; }

function botThink(world, u, dt) {
  const ai = u.ai, diff = world.diff, arena = world.arena, p = u.v.passive;
  ai.t -= dt;
  ai.passCheck = (ai.passCheck || 0) - dt;
  u.wantFire = false; u.wantSuper = false; u.wantPass = false;

  if (ai.t <= 0) {
    // stick with a chosen target for a realistic window instead of snapping to whoever moves nearest
    ai.t = diff.react * (1.9 + rnd() * 1.3);
    const nt = chooseTarget(world, u);
    if (nt !== ai.target) ai.react = diff.react * (0.6 + rnd() * 0.9);
    ai.target = nt;
    ai.err = (rnd() * 2 - 1) * diff.aimErr;
    if (rnd() < 0.35) ai.strafe *= -1;
  }
  if (ai.react > 0) ai.react -= dt;

  let tgt = ai.target && ai.target.alive ? ai.target : (ai.target = chooseTarget(world, u));
  // in crate mode override aim target to stall invaders when defending (computed below)
  const calcAim = target => {
    if (!target) return { aim: u.angle, d: 99 };
    const dx = target.x - u.x, dz = target.z - u.z;
    const d = Math.hypot(dx, dz) || 1;
    const m = u.v.attack;
    const projSpeed = m.speed || 20;
    const lead = m.type === 'melee' ? 0 : Math.min(0.5, d / projSpeed);
    return {
      aim: Math.atan2(dx + target.move.x * target.baseSpeed * lead, dz + target.move.z * target.baseSpeed * lead) + ai.err,
      d
    };
  };
  let { aim: aimAngle, d: dist } = calcAim(tgt);

  // --- retreat & heal state with hysteresis ---
  const healSeeker = p.kind === 'regen';
  const lowEnter = healSeeker ? 0.52 : 0.26;
  const healExit = healSeeker ? 0.80 : 0.60;
  if (ai.retreating) {
    if (u.hp >= u.maxHp * healExit || (u.carrier && world.mode === 'crate' && Math.hypot(u.x - arena.drops[u.team].x, u.z - arena.drops[u.team].z) < 4)) ai.retreating = false;
  } else if (u.hp < u.maxHp * lowEnter && !(u.carrier && world.mode === 'crate')) {
    ai.retreating = true;
  }

  let mx = 0, mz = 0;
  let didMove = false;
  u.aiMode = 'fight';

  // --- storm safety always wins ---
  if (world.mode === 'storm' && world.storm) {
    const d = Math.hypot(u.x, u.z), lim = Math.max(1.6, world.storm.r - 2.2);
    if (d > lim) { mx = -u.x / (d || 1) * 2.2; mz = -u.z / (d || 1) * 2.2; didMove = true; u.aiMode = 'ring'; }
  }

  // --- retreat behind cover / out of reach to recover ---
  if (!didMove && ai.retreating) {
    const threat = nearestEnemy(world, u, false);
    if (threat) {
      let ax = u.x - threat.x, az = u.z - threat.z;
      const ad = Math.hypot(ax, az) || 1; ax /= ad; az /= ad;
      let hx = 0, hz = 0;
      if (world.mode === 'crate') hz = u.team === 'A' ? 0.35 : -0.35;
      else { hx = -u.x * 0.02; hz = -u.z * 0.02; }
      let bestS = null, bs = 15;
      for (const s of world.stalls) {
        if (!s.alive) continue;
        const sd = Math.hypot(s.x - u.x, s.z - u.z);
        if (sd < bs) { bs = sd; bestS = s; }
      }
      if (bestS && !healSeeker) {
        const sx = bestS.x - threat.x, sz = bestS.z - threat.z, sdd = Math.hypot(sx, sz) || 1;
        const coverX = bestS.x + (sx / sdd) * 1.9, coverZ = bestS.z + (sz / sdd) * 1.9;
        const cx = coverX - u.x, cz = coverZ - u.z, cd = Math.hypot(cx, cz) || 1;
        mx = cx / cd * 0.8 + ax * 0.85 + hx; mz = cz / cd * 0.8 + az * 0.85 + hz;
      } else {
        mx = ax + hx; mz = az + hz;
      }
      if (world.mode === 'storm' && world.storm) {
        const rd = Math.hypot(u.x + mx * 2, u.z + mz * 2);
        if (rd > world.storm.r - 1.8) { mx -= (u.x / (rd || 1)) * 1.8; mz -= (u.z / (rd || 1)) * 1.8; }
      }
      didMove = true;
      u.aiMode = healSeeker ? 'heal' : 'retreat';
    }
  }

  // --- crate objective: defend stall, carry, fetch, escort, chase, pass ---
  let defending = false;
  if (world.mode === 'crate') {
    const myDrop = arena.drops[u.team];
    if (!u.carrier) {
      // find enemy invaders near our delivery stall (especially their carrier!)
      let invader = null, bestScore = Infinity;
      for (const o of world.units) {
        if (!o.alive || !isEnemy(world, u, o)) continue;
        const dDrop = Math.hypot(o.x - myDrop.x, o.z - myDrop.z);
        if (dDrop > myDrop.r + 3.6) continue;
        const score = Math.hypot(o.x - u.x, o.z - u.z) - (o.carrier ? 6 : 0);
        if (score < bestScore) { bestScore = score; invader = o; }
      }
      if (invader) {
        const dx = invader.x - u.x, dz = invader.z - u.z, d = Math.hypot(dx, dz) || 1;
        const want = u.v.attack.rangeAI || 4;
        if (d > want) { mx = dx / d; mz = dz / d; } else { mx = (-dz / d) * ai.strafe * 0.6; mz = (dx / d) * ai.strafe * 0.6; }
        didMove = true; defending = true; u.aiMode = 'defend';
        tgt = invader;
        const ca = calcAim(invader); aimAngle = ca.aim; dist = ca.d;
      }
    }
  }

  if (!didMove && world.mode === 'crate') {
    const c = world.crate, drop = arena.drops[u.team];
    if (u.carrier) {
      const dx = drop.x - u.x, dz = drop.z - u.z, d = Math.hypot(dx, dz) || 1;
      mx = dx / d; mz = dz / d;
      // inside our stall while charging: hold position near centre and fight, don't wander off
      if (d < drop.r * 0.75) { mx *= 0.2; mz *= 0.2; }
      for (const o of world.units) {
        if (!o.alive || !isEnemy(world, u, o)) continue;
        const ox = u.x - o.x, oz = u.z - o.z, od = Math.hypot(ox, oz);
        if (od < 4.5 && od > 0.01) { mx += (ox / od) * 1.2; mz += (oz / od) * 1.2; }
      }
      if (u.passCd <= 0 && ai.passCheck <= 0 && d > drop.r * 1.6) {
        ai.passCheck = 0.6;
        let bestMate = null, bestGain = 3.5;
        for (const m2 of world.units) {
          if (!m2.alive || m2 === u || m2.team !== u.team || m2.carrier) continue;
          const pd = Math.hypot(m2.x - u.x, m2.z - u.z);
          if (pd < 3.2 || pd > 11) continue;
          const mateDropD = Math.hypot(drop.x - m2.x, drop.z - m2.z);
          const gain = (d - mateDropD) + (u.hp < u.maxHp * 0.45 && m2.hp > m2.maxHp * 0.55 ? 4 : 0);
          if (gain > bestGain && losClear(world, u.x, u.z, m2.x, m2.z)) { bestGain = gain; bestMate = m2; }
        }
        if (bestMate) { u.wantPass = true; u.passTarget = bestMate.id; }
      }
      didMove = true; u.aiMode = 'carry';
    } else if (!c.carrier) {
      const tx = c.flight ? c.flight.tx : c.x, tz = c.flight ? c.flight.tz : c.z;
      const dx = tx - u.x, dz = tz - u.z, d = Math.hypot(dx, dz);
      if (d < 18) {
        const locked = world.time < c.lock || !!c.flight;
        if (locked && d < 3.4) {
          // crate locked: circle at a loose ring fighting rivals instead of huddling on top of it
          mx = (-dx / (d || 1)) * 0.7 + (-dz / (d || 1)) * ai.strafe * 0.8;
          mz = (-dz / (d || 1)) * 0.7 + (dx / (d || 1)) * ai.strafe * 0.8;
          u.aiMode = 'guardCrate';
        } else {
          mx = dx / (d || 1); mz = dz / (d || 1);
          u.aiMode = 'fetch';
        }
        didMove = true;
      }
    } else if (c.carrier.team === u.team) {
      const car = c.carrier;
      const dx = drop.x - car.x, dz = drop.z - car.z, dd = Math.hypot(dx, dz) || 1;
      const gx = car.x + (dx / dd) * 3.2, gz = car.z + (dz / dd) * 3.2;
      const dme = Math.hypot(gx - u.x, gz - u.z);
      if (dme > 1.8) { mx = (gx - u.x) / dme * 1.2; mz = (gz - u.z) / dme * 1.2; didMove = true; u.aiMode = 'escort'; }
    } else {
      const car = c.carrier, dx = car.x - u.x, dz = car.z - u.z, d = Math.hypot(dx, dz) || 1;
      mx = dx / d * 1.45; mz = dz / d * 1.45; didMove = true; u.aiMode = 'chase';
    }
  }

  // --- fight spacing / strafing ---
  if (!didMove) {
    if (tgt) {
      const want = u.v.attack.rangeAI || 6;
      if (dist > want * 1.08) {
        // weave while approaching so bots do not run in a straight line into gunfire
        const fwdX = (tgt.x - u.x) / dist, fwdZ = (tgt.z - u.z) / dist;
        const isMel = m_isMelee(u);
        const weave = isMel ? Math.sin(world.time * 5.5 + u.id * 1.7) * 1.15 : Math.sin(world.time * 3 + u.id) * 0.22;
        const fwdK = isMel ? 0.8 : 1.0;
        mx = fwdX * fwdK + (-fwdZ) * weave;
        mz = fwdZ * fwdK + fwdX * weave;
      }
      else if (dist < (u.v.attack.type !== 'melee' ? 5.4 : want * 0.6)) {
        // ranged bots kite backwards away from close threats instead of standing in melee arcs
        const kite = u.v.attack.type !== 'melee' ? 1.35 : 1.0;
        mx = -(tgt.x - u.x) / dist * kite + (-(tgt.z - u.z) / dist) * ai.strafe * 0.45;
        mz = -(tgt.z - u.z) / dist * kite + ((tgt.x - u.x) / dist) * ai.strafe * 0.45;
      }
      else { mx = (-(tgt.z - u.z) / dist) * ai.strafe * 0.85; mz = ((tgt.x - u.x) / dist) * ai.strafe * 0.85; }
    } else {
      mx = -u.x / (Math.hypot(u.x, u.z) || 1) * 0.55;
      mz = -u.z / (Math.hypot(u.x, u.z) || 1) * 0.55;
    }
  }

  // --- dodge incoming projectiles & telegraphed melee swings (human reaction & commitment) ---
  let dodgeX = 0, dodgeZ = 0;
  ai.dodgeHold = Math.max(0, (ai.dodgeHold || 0) - dt);
  ai.dodgeRest = Math.max(0, (ai.dodgeRest || 0) - dt);
  if (diff.dodge > 0.05) {
    let threat = null, bestTca = Infinity;
    for (const pr of world.projectiles) {
      const age = (pr.maxLife || 1.6) - pr.life;
      // cannot react to point-blank shots faster than human reaction time
      if (age < diff.react * 0.38) continue;
      if (pr.owner === u || (!pr.owner || (pr.owner.team === u.team && world.mode === 'crate'))) continue;
      const rx = u.x - pr.x, rz = u.z - pr.z;
      const pvx = pr.vx, pvz = pr.vz, sp2 = pvx * pvx + pvz * pvz;
      if (sp2 < 1) continue;
      const tca = (rx * pvx + rz * pvz) / sp2;
      if (tca < 0 || tca > 0.45) continue;
      const cx = pvx * tca - rx, cz = pvz * tca - rz;
      if (cx * cx + cz * cz > (pr.r + u.radius + 0.6) * (pr.r + u.radius + 0.6)) continue;
      if (tca < bestTca) { bestTca = tca; threat = { pr, rx, rz, pvx, pvz, tca }; }
    }
    if (threat && ai.dodgeHold <= 0 && ai.dodgeRest <= 0 && rnd() < diff.dodge) {
      const { pr, rx, rz, pvx, pvz, tca } = threat;
      const sp = Math.hypot(pvx, pvz);
      let nx = -pvz / sp, nz = pvx / sp;
      ai.dodgeDir = (nx * (rx - pvx * tca) + nz * (rz - pvz * tca)) >= 0 ? 1 : -1;
      ai.dodgeHold = 0.34;
      ai.dodgeRest = diff.react * 1.3 + 0.1;
    }
    if (ai.dodgeHold > 0) {
      // committed sidestep — direction set when dodge began (from nearest moving enemy shot)
      const pr = threat ? threat.pr : null;
      let nx = 1, nz = 0;
      if (pr) {
        const sp = Math.hypot(pr.vx, pr.vz) || 1;
        nx = -pr.vz / sp; nz = pr.vx / sp;
      } else {
        nx = Math.cos(u.aimAngle); nz = -Math.sin(u.aimAngle);
      }
      dodgeX = nx * (ai.dodgeDir || 1) * 2.0 * diff.dodge;
      dodgeZ = nz * (ai.dodgeDir || 1) * 2.0 * diff.dodge;
    }
    // sidestep telegraphed melee wind-ups (scaled by difficulty)
    for (const o of world.units) {
      if (!o.alive || !isEnemy(world, u, o) || o.windupT <= 0 || o.v.attack.type !== 'melee') continue;
      const dx = u.x - o.x, dz = u.z - o.z, d = Math.hypot(dx, dz);
      if (d < o.v.attack.range + 1.2) {
        const wa = o.windupAngle;
        const px = -Math.cos(wa), pz = Math.sin(wa);
        const sgn = (px * dx + pz * dz) >= 0 ? 1 : -1;
        dodgeX += (px * sgn * 1.2 + (dx / (d || 1)) * 1.0) * diff.dodge * 0.8;
        dodgeZ += (pz * sgn * 1.2 + (dz / (d || 1)) * 1.0) * diff.dodge * 0.8;
      }
    }
  }
  mx += dodgeX; mz += dodgeZ;

  // --- avoid hazards and puddles ---
  if (diff.dodge > 0) {
    for (const h of world.hazards) {
      if (world.mode === 'crate' && h.team && h.team === u.team) continue;
      const dx = u.x - h.x, dz = u.z - h.z, d = Math.hypot(dx, dz);
      if (d < h.r + 0.6) { mx += (dx / (d || 1)) * 1.6; mz += (dz / (d || 1)) * 1.6; }
    }
    if (p.kind !== 'regen') {
      for (const q of arena.puddles) {
        const dx = u.x - q.x, dz = u.z - q.z, d = Math.hypot(dx, dz);
        if (d < q.r + 0.4 && rnd() < diff.dodge * 0.3) { mx += (dx / (d || 1)) * 0.9; mz += (dz / (d || 1)) * 0.9; }
      }
    }
  }

  // --- obstacle feeler steering + anti-stuck fallback ---
  if (Math.hypot(mx, mz) > 0.05) {
    const st = steerMove(world, u, mx, mz);
    mx = st[0]; mz = st[1];
  }
  const moved = Math.hypot(u.x - ai.px, u.z - ai.pz);
  ai.px = u.x; ai.pz = u.z;
  const wanted = Math.hypot(mx, mz) > 0.15;
  if (wanted && moved < 0.011 && u.slowT <= 0) {
    ai.stuck += dt;
    if (ai.stuck > 0.3) {
      const s = ai.strafe;
      const tx = -mz * s, tz = mx * s;
      mx = tx + mx * 0.15; mz = tz + mz * 0.15;
      if (ai.stuck > 1.0) { ai.strafe *= -1; ai.stuck = 0; }
    }
  } else ai.stuck = Math.max(0, ai.stuck - dt * 2);

  u.move.x = mx; u.move.z = mz;
  u.aimAngle = tgt ? aimAngle : (Math.hypot(mx, mz) > 0.1 ? Math.atan2(mx, mz) : u.angle);
  u.angle = tgt ? aimAngle : (Math.hypot(mx, mz) > 0.1 ? Math.atan2(mx, mz) : u.angle);

  // --- attack decisions (never while winding up) ---
  if (u.windupT > 0) {
    u.aimAngle = u.windupAngle; u.angle = u.windupAngle;
    return;
  }
  if (tgt && canSee(world, u, tgt)) {
    const m = u.v.attack;
    const rng = (m.range || m.rangeAI || 8) * 0.98;
    const clear = m.type === 'melee' || losClear(world, u.x, u.z, tgt.x, tgt.z);
    if (dist < rng && clear && u.ammo > 0 && u.cooldown <= 0 && ai.react <= 0 && tgt.shield <= 0.2) {
      u.wantFire = true;
      u.lobDist = m.type === 'lob' ? clamp(dist, 2.5, m.range || m.landDist) : null;
    }
    if (u.superCharge >= 100) {
      const sm = u.v.superMove;
      let use = false;
      if (sm.type === 'shot') use = dist < 12 && clear;
      else if (sm.type === 'buff') use = dist < 4.8 || (ai.retreating && dist < 7);
      else if (sm.type === 'burst') use = dist < sm.radius * 0.85 && (clear || sm.push);
      else if (sm.type === 'hazard') use = sm.count === 1 ? (dist < sm.ring + 1.4 && dist > 1.4 && clear) : (dist < sm.ring || (ai.retreating && dist < 5));
      if (use) u.wantSuper = true;
    }
  }
}

/* ------------------------------------------------------------------ */
/* player input                                                       */
/* ------------------------------------------------------------------ */

export function playerThink(world, u, dt) {
  const inp = u.input;
  u.move.x = inp.mx;
  u.move.z = inp.mz;
  u.wantFire = false;
  u.wantSuper = false;

  const auto = nearestEnemy(world, u, true);

  if (inp.aiming) {
    const len = Math.hypot(inp.ax, inp.az);
    if (len > 0.001) {
      u.aimAngle = Math.atan2(inp.ax, inp.az);
      u.wantFire = true;
      u.lobDist = null; // manual stick aim lands on the preview ring distance
    }
  } else if (inp.fire) {
    if (auto) {
      u.aimAngle = Math.atan2(auto.x - u.x, auto.z - u.z);
      u.lobDist = u.v.attack.type === 'lob' ? clamp(Math.hypot(auto.x - u.x, auto.z - u.z), 2.5, u.v.attack.range || u.v.attack.landDist) : null;
    } else u.lobDist = null;
    u.wantFire = true;
    inp.fire = false;
  } else if (Math.hypot(inp.mx, inp.mz) > 0.05 && auto && Math.hypot(auto.x - u.x, auto.z - u.z) < 12) {
    // gently turn toward the closest rival so a tap is accurate
    const want = Math.atan2(auto.x - u.x, auto.z - u.z);
    u.aimAngle += angDiff(want, u.aimAngle) * Math.min(1, dt * 6);
  }

  if (inp.sup) {
    u.wantSuper = true;
    u.supBuffer = 0.45; // buffer super presses during wind-up or cooldown
    inp.sup = false;
  }
  u.angle = u.aimAngle;
}

/* ------------------------------------------------------------------ */
/* projectiles, hazards, crate, storm                                  */
/* ------------------------------------------------------------------ */

function endProj(world, p) {
  if (p.dead) return;
  p.dead = true;
  if (p.lob && p.lob.patch) {
    const patch = p.lob.patch;
    addHazard(world, p.x, p.z, patch.r, patch.life, patch.dps, patch.slow, p.owner, 'thorn');
    world.events.push({ type: 'bloom', x: p.x, z: p.z, r: patch.r });
  }
}

function stepProjectiles(world, dt) {
  const arena = world.arena;
  const rects = world.solids();

  for (const p of world.projectiles) {
    if (p.dead) continue;
    p.life -= dt;
    p.spin += dt * 9;
    if (p.isSuper) {
      p.trailT -= dt;
      if (p.trailT <= 0) { p.trailT = 0.05; world.events.push({ type: 'dustTrail', x: p.x, z: p.z }); }
    }

    if (p.boom) {
      p.boom.age += dt;
      if (p.boom.age > p.boom.out) {
        const o = p.owner && p.owner.alive ? p.owner : null;
        if (o) {
          const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz) || 1;
          const sp = p.boom.speed;
          p.vx += (dx / d) * sp * dt * 7;
          p.vz += (dz / d) * sp * dt * 7;
          const cur = Math.hypot(p.vx, p.vz) || 1;
          if (cur > sp) { p.vx *= sp / cur; p.vz *= sp / cur; }
          if (d < 1.1) { p.dead = true; world.events.push({ type: 'catch', x: p.x, z: p.z }); continue; }
        } else p.dead = true;
      }
    }

    if (p.lob) {
      const step = Math.hypot(p.vx, p.vz) * dt;
      p.lob.left -= step;
      if (p.lob.left <= 0) {
        const patch = p.lob.patch;
        addHazard(world, p.x, p.z, patch.r, patch.life, patch.dps, patch.slow, p.owner, 'thorn');
        world.events.push({ type: 'bloom', x: p.x, z: p.z, r: patch.r });
        p.dead = true;
        continue;
      }
    }

    // axis-separated movement so bounce direction is easy
    let nx = p.x + p.vx * dt;
    if (blocked(rects, nx, p.z, p.r) || blockedBounds(arena, nx, p.z, p.r)) {
      if (p.bounce > 0) { p.vx = -p.vx; p.bounce--; world.events.push({ type: 'tick', x: p.x, z: p.z }); }
      else { hitStallAt(world, nx, p.z, p); endProj(world, p); continue; }
    } else p.x = nx;

    let nz = p.z + p.vz * dt;
    if (blocked(rects, p.x, nz, p.r) || blockedBounds(arena, p.x, nz, p.r)) {
      if (p.bounce > 0) { p.vz = -p.vz; p.bounce--; world.events.push({ type: 'tick', x: p.x, z: p.z }); }
      else { hitStallAt(world, p.x, nz, p); endProj(world, p); continue; }
    } else p.z = nz;

    // units
    for (const o of world.units) {
      if (!o.alive || !isEnemy(world, p.owner, o) || p.hits.indexOf(o.id) >= 0) continue;
      const dx = o.x - p.x, dz = o.z - p.z;
      if (dx * dx + dz * dz > (p.r + o.radius) * (p.r + o.radius)) continue;

      // umbrella parry
      const pp = o.v.passive;
      if ((o.parryOn || (pp.kind === 'parry' && o.parryCd <= 0))) {
        if (pp.kind === 'parry' && !o.parryOn) o.parryCd = pp.cd;
        p.vx = -p.vx * 1.15; p.vz = -p.vz * 1.15;
        p.owner = o; p.team = o.team;
        p.dmg *= o.superActive > 0 ? 0.85 : 0.65;
        p.hits = [o.id];
        p.x += (dx / (Math.hypot(dx, dz) || 1)) * 0.35;
        p.z += (dz / (Math.hypot(dx, dz) || 1)) * 0.35;
        world.events.push({ type: 'parry', x: o.x, z: o.z });
        break;
      }

      hurt(world, o, p.dmg, p.owner);
      if (p.push) {
        const a = Math.atan2(p.vx, p.vz) || 0;
        o.pushX += Math.sin(a) * p.push * 2.2;
        o.pushZ += Math.cos(a) * p.push * 2.2;
      }
      if (p.owner && p.owner.v.passive.kind === 'scorch' && p.owner.v.attack.type === 'melee') {
        o.slowT = p.owner.v.passive.time; o.slowMul = p.owner.v.passive.slow;
      }
      p.hits.push(o.id);
      if (p.pierce > 0) p.pierce--;
      else { endProj(world, p); break; }
    }

    if (p.life <= 0) endProj(world, p);
  }

  // sweep
  let w = 0;
  for (let i = 0; i < world.projectiles.length; i++) {
    const p = world.projectiles[i];
    if (!p.dead) world.projectiles[w++] = p;
  }
  world.projectiles.length = w;
}

function hitStallAt(world, x, z, p) {
  for (const s of world.stalls) {
    if (!s.alive) continue;
    if (Math.abs(x - s.x) < s.w / 2 + 0.4 && Math.abs(z - s.z) < s.d / 2 + 0.4) {
      damageStall(world, s, p.dmg, p.owner);
      return;
    }
  }
}

function stepHazards(world, dt) {
  const list = world.hazards;
  let w = 0;
  for (let i = 0; i < list.length; i++) {
    const h = list[i];
    h.life -= dt;
    if (h.life <= 0) continue;
    for (const o of world.units) {
      if (!o.alive) continue;
      if (h.owner && o === h.owner) continue;
      if (h.team && world.mode === 'crate' && o.team === h.team) continue;
      const dx = o.x - h.x, dz = o.z - h.z;
      if (dx * dx + dz * dz > h.r * h.r) continue;
      hurt(world, o, h.dps * dt, h.owner, { silent: true });
      if (h.slow) { o.slowT = Math.max(o.slowT, 0.4); o.slowMul = h.slow; }
    }
    list[w++] = h;
  }
  list.length = w;
}

function stepCrate(world, dt) {
  const c = world.crate;
  const arena = world.arena;

  if (c.flight) {
    const f = c.flight;
    f.t += dt;
    const k = Math.min(1, f.t / f.dur);
    c.x = f.sx + (f.tx - f.sx) * k;
    c.z = f.sz + (f.tz - f.sz) * k;
    f.fy = Math.sin(k * Math.PI) * 2.6;
    if (k >= 1) {
      c.x = f.tx; c.z = f.tz;
      c.flight = null;
      c.lock = world.time + 0.35;
      world.events.push({ type: 'crateLand', x: c.x, z: c.z });
    }
  }

  if (c.carrier) {
    if (!c.carrier.alive) {
      c.carrier = null;
      c.lock = world.time + 0.6;
    } else {
      c.x = c.carrier.x;
      c.z = c.carrier.z;
    }
  }

  if (!c.carrier && !c.flight && world.time >= c.lock) {
    let best = null, bd = 1.35;
    for (const u of world.units) {
      if (!u.alive) continue;
      const d = Math.hypot(u.x - c.x, u.z - c.z);
      if (d < bd) { bd = d; best = u; }
    }
    if (best) {
      c.carrier = best;
      best.carrier = true;
      world.events.push({ type: 'pickup', x: c.x, z: c.z });
    }
  }

  if (c.carrier) {
    const drop = arena.drops[c.carrier.team];
    const inZone = Math.hypot(c.carrier.x - drop.x, c.carrier.z - drop.z) < drop.r;
    let rivalsIn = 0;
    if (inZone) {
      for (const o of world.units) {
        if (!o.alive || !isEnemy(world, c.carrier, o)) continue;
        if (Math.hypot(o.x - drop.x, o.z - drop.z) < drop.r + 0.3) rivalsIn++;
      }
    }
    c.contested = inZone && rivalsIn > 0;
    c.contestRivals = rivalsIn;
    if (inZone && rivalsIn === 0) {
      c.channel += dt;
      if (c.channel >= CARRY_CHANNEL) {
        world.score[c.carrier.team]++;
        world.events.push({ type: 'score', team: c.carrier.team, x: c.carrier.x, z: c.carrier.z });
        if (world.score[c.carrier.team] >= CRATE_TARGET) {
          endMatch(world, 'crate');
          return;
        }
        softResetCrate(world);
      }
    } else if (c.contested) {
      // contested inside stall: progress trickles back slowly while you brawl for control
      c.channel = Math.max(0, c.channel - dt * 0.35);
    } else {
      c.channel = Math.max(0, c.channel - dt * 1.1);
    }
  } else {
    c.channel = Math.max(0, c.channel - dt * 2);
    c.contested = false;
    c.contestRivals = 0;
  }
}

function passCrate(world, u) {
  const c = world.crate;
  if (!c || !u.carrier || c.carrier !== u || c.flight) return;
  let tx = u.x + Math.sin(u.aimAngle) * 5, tz = u.z + Math.cos(u.aimAngle) * 5;
  if (u.passTarget) {
    const mate = world.units.find(o => o.id === u.passTarget && o.alive && o.team === u.team);
    if (mate) { tx = mate.x + (mate.move.x || 0) * 1.2; tz = mate.z + (mate.move.z || 0) * 1.2; }
  }
  const r = u.radius, hw = world.arena.halfW - r - 0.5, hd = world.arena.halfD - r - 0.5;
  tx = clamp(tx, -hw, hw); tz = clamp(tz, -hd, hd);
  u.carrier = false; c.carrier = null;
  u.passCd = 7; u.passTarget = 0;
  c.flight = { sx: u.x, sz: u.z, tx, tz, t: 0, dur: 0.62, fy: 0 };
  c.x = u.x; c.z = u.z;
  world.events.push({ type: 'pass', x: u.x, z: u.z, id: u.id });
}

// Soft reset after a point: crate returns to centre after a lock timer, dead vendors respawn
// shortly, and survivors KEEP their positions & HP (knockouts and chip damage matter).
function softResetCrate(world) {
  const arena = world.arena;
  const c = world.crate;
  c.roundNum = (c.roundNum || 0) + 1;
  const home = crateHome(arena, c.roundNum);
  c.carrier = null;
  c.flight = null;
  c.x = home.x; c.z = home.z;
  c.lock = world.time + 4.4;
  c.channel = 0;
  c.contested = false;
  world.hazards.length = 0;
  world.projectiles.length = 0;
  for (const u of world.units) {
    u.carrier = false;
    u.passCd = 0;
    if (!u.alive && u.respawn > 1.2) u.respawn = 1.2;
    u.windupT = 0; u.windupSuper = false;
    u.ai.t = 0; u.ai.retreating = false;
  }
  world.events.push({ type: 'round', x: c.x, z: c.z });
}

function rayClearDist(world, x, z, dx, dz, maxD, r) {
  const rects = world.solids(), hw = world.arena.halfW - r, hd = world.arena.halfD - r;
  const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
  for (let d = 0.2; d <= maxD; d += 0.2) {
    const px = x + dx * d, pz = z + dz * d;
    if (Math.abs(px) > hw || Math.abs(pz) > hd || blocked(rects, px, pz, r)) return Math.max(0, d - 0.2);
  }
  return maxD;
}

function steerMove(world, u, mx, mz) {
  const L = Math.hypot(mx, mz);
  if (L < 0.05) return [mx, mz];
  const nx = mx / L, nz = mz / L, r = u.radius * 0.95;
  const baseClear = rayClearDist(world, u.x, u.z, nx, nz, 2.6, r);
  if (baseClear >= 2.25) return [mx, mz];
  const baseA = Math.atan2(nx, nz);
  const s = u.ai.strafe || 1;
  const offs = [0.5 * s, -0.5 * s, 1.0 * s, -1.0 * s, 1.6 * s, -1.6 * s, 2.3 * s, -2.3 * s];
  let bestX = mx, bestZ = mz, bestScore = baseClear;
  for (const off of offs) {
    const a = baseA + off;
    const cdx = Math.sin(a), cdz = Math.cos(a);
    const cd = rayClearDist(world, u.x, u.z, cdx, cdz, 2.6, r);
    const score = cd - Math.abs(off) * 0.28;
    if (cd > baseClear + 0.25 && score > bestScore) {
      bestScore = score;
      bestX = cdx * Math.min(1.15, L); bestZ = cdz * Math.min(1.15, L);
    }
  }
  return [bestX, bestZ];
}

function stepStorm(world, dt) {
  const s = world.storm;
  const t = world.time;
  if (t < STORM_SHRINK) {
    const k = t / STORM_SHRINK;
    const e = k * k * (3 - 2 * k);
    s.r = s.startR + (s.endR - s.startR) * e;
    s.dps = 9;
  } else {
    s.r = Math.max(1.6, s.endR - (t - STORM_SHRINK) * 0.09);
    s.dps = Math.min(30, 9 + (t - STORM_SHRINK) * 0.25);
  }
  for (const u of world.units) {
    if (!u.alive) continue;
    const d = Math.hypot(u.x, u.z);
    if (d > s.r) hurt(world, u, s.dps * dt, null, { silent: true });
  }
}

/* ------------------------------------------------------------------ */
/* main step                                                          */
/* ------------------------------------------------------------------ */

export function step(world, dt) {
  if (world.over) return;
  worldRef = world;
  world.time += dt;

  if (world.mode === 'crate' && world.time > CRATE_TIME) {
    endMatch(world, 'time');
    return;
  }

  if (world.mode === 'storm') stepStorm(world, dt);

  // think
  for (const u of world.units) {
    if (!u.alive) {
      if (u.respawn > 0) {
        u.respawn -= dt;
        if (u.respawn <= 0) respawnUnit(world, u);
      }
      continue;
    }
    unitTimers(world, u, dt);
    u.hidden = inAwning(world.arena, u.x, u.z);

    if (u.human) playerThink(world, u, dt);
    else botThink(world, u, dt);

    if (u.wantPass && u.carrier) passCrate(world, u);
    u.wantPass = false;

    if (u.windupT > 0) {
      u.windupT -= dt;
      if (u.windupT <= 0) releaseWindup(world, u);
    } else {
      if ((u.wantSuper || u.supBuffer > 0) && u.superCharge >= 100) { u.supBuffer = 0; u.lobDist = null; startWindup(world, u, true, u.aimAngle); }
      else if (u.wantFire && u.cooldown <= 0 && u.ammo > 0) startWindup(world, u, false, u.aimAngle);
    }

    moveUnit(world, u, dt);
  }

  separate(world);
  stepProjectiles(world, dt);
  stepHazards(world, dt);
  if (world.mode === 'crate') stepCrate(world, dt);

  // stall flashes
  for (const s of world.stalls) if (s.flash > 0) s.flash -= dt;

  // hazards must not be walked out of bounds check; nothing needed
}

export function drainEvents(world) {
  const ev = world.events;
  world.events = [];
  return ev;
}

export function autoAimAngle(world, u) {
  const t = nearestEnemy(world, u, true);
  if (!t) return u.aimAngle;
  return Math.atan2(t.x - u.x, t.z - u.z);
}
