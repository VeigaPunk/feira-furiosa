// Feira Furiosa — the match over the network: the host turns its world into small pictures, a guest turns them back
// into a world that the renderer and the HUD take for a local one.
//
// A guest draws the others a moment late, between two pictures, so they move smoothly. Its own vendor answers the
// thumb at once: it walks here with the same rules, and every picture corrects it, replaying the steps that the host
// has not seen yet. A guest of team B sees the market turned round, so everybody plays from the near end.
import { VENDORS, getVendor } from './vendors.js';
import { ARENAS, getArena } from './arenas.js';
import { flipArena, addSolids, moveUnit, playerThink, hitsSolid, DIFFS } from './engine.js';

const LATE_MS = 110;        // how far behind the newest picture the others are drawn
const THUMBS_MS = 33;       // how often a guest sends its thumbs
const HAZARDS = ['thorn', 'juice', 'oil'], TEAMS = ['A', 'B', 'F'], IDS = VENDORS.map(v => v.id);
const ALIVE = 1, CARRIER = 2, HIDDEN = 4, PARRY = 8, ACTIVE = 16, WIND_SUPER = 32, STAND_IN = 64;
// what happened, by number: the place in this list is part of the protocol
const EVENTS = ['windup', 'shot', 'hit', 'heal', 'stallHit', 'kill', 'break', 'pickup', 'drop', 'pass', 'crateLand', 'score', 'round',
  'swing', 'burst', 'bloom', 'geyser', 'thornRing', 'super', 'parry', 'ready', 'tick', 'catch', 'spawn'];
const NUMBERS = ['x', 'z', 'id', 'srcId', 'by', 'amount', 'angle', 'range', 'arc', 'radius', 'r', 'ring'];
const FLAGS = ['silent', 'big', 'windOnly', 'super', 'isSuper'];

const r2 = v => Math.round(v * 100) / 100;
const num = (v, lo = -1e4, hi = 1e4) => (typeof v === 'number' && v >= lo && v <= hi ? v : 0);
const list = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const at = (l, i) => (Number.isInteger(i) ? l[i] : undefined);
const rows = (v, max) => list(v, max).filter(Array.isArray);

/* ------------------------------------------------------------------ */
/* host                                                                */
/* ------------------------------------------------------------------ */

// Everything about a match that does not change, for the guest who plays unit `you`.
export function describe(world, you) {
  return {
    mode: world.mode, diff: world.diffName, arena: ARENAS.findIndex(a => a.id === world.arena.id), you: you.id,
    units: world.units.map(u => [u.id, IDS.indexOf(u.v.id), TEAMS.indexOf(u.team), u.maxHp, u.name, u.person ? 1 : 0])
  };
}

let shared = null, sharedOf = null, sharedAt = -1;
export function encode(world, you) {
  if (sharedOf !== world || sharedAt !== world.time) {
    sharedOf = world; sharedAt = world.time;
    const c = world.crate, f = c && c.flight;
    shared = {
      T: Math.round(world.time * 1000),
      U: world.units.map(u => [
        (u.alive ? ALIVE : 0) | (u.carrier ? CARRIER : 0) | (u.hidden ? HIDDEN : 0) | (u.parryOn ? PARRY : 0) |
          (u.superActive > 0 ? ACTIVE : 0) | (u.windupSuper ? WIND_SUPER : 0) | (u.person && !u.human ? STAND_IN : 0),
        r2(u.x), r2(u.z), r2(u.angle), Math.ceil(u.hp), r2(u.atkAnim), r2(u.supAnim), r2(Math.max(0, u.windupT)),
        r2(Math.max(0, u.shield)), Math.floor(u.superCharge), r2(Math.max(0, u.respawn)), r2(u.windupAngle), u.place
      ]),
      P: world.projectiles.map(p => [
        p.id, r2(p.x), r2(p.z), r2(p.vx), r2(p.vz), (p.lob ? 2 : p.boom ? 1 : 0) + (p.isSuper ? 4 : 0), r2(p.r), p.owner ? p.owner.id : 0,
        ...(p.lob ? [r2(p.lob.left), r2(p.lob.total)] : [])
      ]),
      H: world.hazards.map(h => [h.id, r2(h.x), r2(h.z), r2(h.r), r2(h.life), HAZARDS.indexOf(h.kind), h.owner ? h.owner.id : 0]),
      S: world.stalls.reduce((bits, s, i) => bits | (s.alive ? 1 << i : 0), 0),
      G: [world.score.A, world.score.B],
      C: c ? [r2(c.x), r2(c.z), c.carrier ? c.carrier.id : 0, r2(c.channel), c.contested ? 1 : 0, ...(f ? [r2(f.sx), r2(f.sz), r2(f.tx), r2(f.tz), r2(f.t), f.dur] : [])] : 0,
      R: world.storm ? r2(world.storm.r) : 0
    };
  }
  return {
    ...shared,
    M: [you.ammo, you.reloadT > 0 ? 1 : 0, r2(Math.max(0, you.cooldown)), r2(you.pushX), r2(you.pushZ), you.slowT > 0 ? you.slowMul : 1, you.superSpeedMul, r2(you.superActive)]
  };
}

export function wireEvents(events) {
  const out = [];
  for (const ev of events) {
    const k = EVENTS.indexOf(ev.type);
    if (k < 0) continue;
    const w = { k };
    for (const n of NUMBERS) if (typeof ev[n] === 'number') w[n] = r2(ev[n]);
    for (const n of FLAGS) if (ev[n]) w[n] = 1;
    if (ev.kind) w.v = IDS.indexOf(ev.kind);
    if (ev.team) w.t = TEAMS.indexOf(ev.team);
    out.push(w);
  }
  return out;
}

// Rain and puddles hurt a little on every step: one number for each vendor is enough.
export function squeeze(events) {
  const drip = new Map(), hit = EVENTS.indexOf('hit');
  return events.filter(w => {
    if (w.k !== hit || !w.silent) return true;
    const first = drip.get(w.id);
    if (first) { first.amount = r2(first.amount + w.amount); return false; }
    drip.set(w.id, w);
    return true;
  });
}

/* ------------------------------------------------------------------ */
/* guest                                                               */
/* ------------------------------------------------------------------ */

// `m` is the host's start message. Returns null when it makes no sense.
export function createMirror(m, now, sendThumbs) {
  const mode = m.mode === 'storm' ? 'storm' : 'crate';
  const roster = rows(m.units, 8).filter(r => Number.isInteger(r[0]) && at(IDS, r[1]) && at(TEAMS, r[2]));
  const own = roster.find(r => r[0] === m.you);
  if (!own) return null;
  const flip = own[2] === 1, side = flip ? -1 : 1;
  const teamOf = i => (flip && i < 2 ? TEAMS[1 - i] : TEAMS[i]);
  const turnBy = flip ? Math.PI : 0;
  const base = getArena(m.arena | 0), arena = flip ? flipArena(base) : base;
  const startR = Math.max(arena.halfW, arena.halfD) * 1.2;

  const world = {
    mode, arena, diffName: Object.keys(DIFFS).includes(m.diff) ? m.diff : 'normal', time: 0, over: false, result: null, online: true, held: false,
    units: [], projectiles: [], hazards: [], score: { A: 0, B: 0 },
    crate: mode === 'crate' ? { x: 0, z: 0, carrier: null, channel: 0, flight: null, contested: false } : null,
    storm: mode === 'storm' ? { r: startR, startR, endR: 3.2 } : null,
    input: { mx: 0, mz: 0, ax: 0, az: 0, aiming: false, fire: false, sup: false },
    stalls: arena.stalls.map(s => ({ ...s, maxHp: s.hp, alive: true, flash: 0 }))
  };
  addSolids(world);
  for (const [id, vendor, team, maxHp, name, person] of roster) {
    const v = getVendor(IDS[vendor]), a = v.attack;
    const mine = id === m.you;
    world.units.push({
      id, v, team: teamOf(team), isPlayer: mine, person: person === 1, human: mine, key: '', name: typeof name === 'string' ? name.slice(0, 24) : '',
      x: 0, z: 0, angle: 0, aimAngle: 0, radius: v.radius, maxHp: num(maxHp, 1) || v.hp, hp: num(maxHp, 1) || v.hp,
      baseSpeed: v.speed * (v.passive.kind === 'swift' ? v.passive.mul : 1), alive: true, respawn: 0,
      ammo: a.ammo, reloadT: 0, cooldown: 0, atkAnim: 0, atkDur: a.type === 'melee' ? (a.dash > 0.6 ? 0.3 : 0.4) : 0.26, supAnim: 0,
      windupT: 0, windupDur: 0.1, windupAngle: 0, windupSuper: false, superCharge: 0, superActive: 0, superSpeedMul: 1, parryOn: false,
      slowT: 0, slowMul: 1, hitFlash: 0, shield: 0, carrier: false, pushX: 0, pushZ: 0, hidden: false, move: { x: 0, z: 0 },
      kills: 0, place: 0, standIn: false, seen: false, since: -1, input: mine ? world.input : null
    });
  }
  const units = new Map(world.units.map(u => [u.id, u])), me = units.get(m.you);
  world.player = me;

  const past = [];            // the last pictures: { T, at: Map id -> [x, z, angle] }
  let offset = null, newest = 0, newestAt = 0;
  let events = [];
  // own vendor: where it really is by our own steps, and how far the drawn one still is from that
  const step = { x: 0, z: 0, offX: 0, offZ: 0 };
  let moves = [], q = 0, fires = 0, supers = 0, lastThumbs = 0, lastSaid = '';
  const shots = new Map(), pools = new Map();

  function walk(move, dt) {
    const x = me.x, z = me.z;
    me.x = step.x; me.z = step.z; me.move.x = move.x; me.move.z = move.z;
    while (dt > 0.0005) { const d = Math.min(dt, 1 / 30); moveUnit(world, me, d); dt -= d; }
    step.x = me.x; step.z = me.z; me.x = x; me.z = z;
  }

  function takeUnits(s, late) {
    const seenAt = new Map();
    for (let i = 0; i < world.units.length; i++) {
      const u = world.units[i], r = s.U[i];
      if (!Array.isArray(r)) continue;
      const bits = r[0] | 0, alive = !!(bits & ALIVE), x = num(r[1]) * side, z = num(r[2]) * side, angle = num(r[3]) + turnBy;
      seenAt.set(u.id, [x, z, angle]);
      const back = alive && (!u.alive || !u.seen);
      if (back) { u.since = s.T; u.x = x; u.z = z; u.angle = u.aimAngle = angle; u.seen = true; }
      if (!alive && u.alive) { u.x = x; u.z = z; }
      u.alive = alive; u.carrier = !!(bits & CARRIER); u.hidden = !!(bits & HIDDEN); u.parryOn = !!(bits & PARRY);
      u.superActive = bits & ACTIVE ? 1 : 0; u.windupSuper = !!(bits & WIND_SUPER); u.standIn = !!(bits & STAND_IN);
      u.hp = num(r[4], 0); u.atkAnim = num(r[5], 0, u.atkDur); u.supAnim = num(r[6], 0, 0.8);
      u.windupT = num(r[7], 0, 1); u.windupDur = u.windupSuper ? 0.24 : (u.v.attack.windup || 0.1);
      u.shield = num(r[8], 0, 10); u.superCharge = num(r[9], 0, 100); u.respawn = num(r[10], 0, 60);
      u.windupAngle = num(r[11]) + turnBy; u.place = num(r[12], 0, 8);
      if (u === me) correct(s, x, z, back);
    }
    past.push({ T: s.T, at: seenAt });
    while (past.length > 40 || (past.length > 2 && past[1].T < late)) past.shift();
  }

  // Start again from where the host saw us, and walk the steps that it had not seen.
  function correct(s, x, z, back) {
    const drawnX = step.x + step.offX, drawnZ = step.z + step.offZ, own = list(s.M, 8);
    me.ammo = num(own[0], 0, 20); me.reloadT = num(own[1]); me.cooldown = num(own[2], 0, 10);
    me.pushX = num(own[3], -200, 200) * side; me.pushZ = num(own[4], -200, 200) * side;
    me.slowMul = num(own[5], 0.05, 1) || 1; me.slowT = me.slowMul < 1 ? 1 : 0;
    me.superSpeedMul = num(own[6], 0.1, 4) || 1; me.superActive = num(own[7], 0, 30);
    step.x = x; step.z = z;
    const seen = num(s.q, 0, 1e9), age = num(s.w, 0, 1e6) / 1000;
    moves = moves.filter(v => v.q >= seen);
    if (me.alive && !world.held) for (const v of moves) walk(v, v.q === seen ? Math.max(0, v.dt - age) : v.dt);
    step.offX = drawnX - step.x; step.offZ = drawnZ - step.z;
    if (back || !me.alive || Math.hypot(step.offX, step.offZ) > 3) step.offX = step.offZ = 0;
  }

  function takeShots(s) {
    const left = new Set();
    for (const r of rows(s.P, 120)) {
      const id = r[0] | 0, x = num(r[1]) * side, z = num(r[2]) * side, kind = r[5] | 0;
      left.add(id);
      let p = shots.get(id);
      if (!p) {
        p = { id, x, z, spin: 0, trailT: 0, owner: units.get(r[7]) || null, boom: (kind & 3) === 1 ? {} : null, lob: (kind & 3) === 2 ? {} : null, isSuper: !!(kind & 4), r: num(r[6], 0, 5) };
        shots.set(id, p); world.projectiles.push(p);
      }
      p.x += (x - p.x) * 0.7; p.z += (z - p.z) * 0.7;
      p.vx = num(r[3], -90, 90) * side; p.vz = num(r[4], -90, 90) * side;
      if (p.owner && r[7] !== p.owner.id) p.owner = units.get(r[7]) || p.owner;
      if (p.lob) { p.lob.left = num(r[8], 0, 60); p.lob.total = num(r[9], 0, 60); }
    }
    for (const id of shots.keys()) if (!left.has(id)) shots.delete(id);
    world.projectiles = world.projectiles.filter(p => left.has(p.id));
  }

  function takeHazards(s) {
    const left = new Set();
    for (const r of rows(s.H, 60)) {
      const id = r[0] | 0;
      left.add(id);
      let h = pools.get(id);
      if (!h) {
        const owner = units.get(r[6]) || null;
        h = { x: num(r[1]) * side, z: num(r[2]) * side, r: num(r[3], 0, 12), kind: at(HAZARDS, r[5]) || 'thorn', owner, team: owner ? owner.team : null };
        pools.set(id, h);
      }
      h.life = num(r[4], 0, 60);
    }
    for (const id of pools.keys()) if (!left.has(id)) pools.delete(id);
    world.hazards = [...pools.values()];
  }

  function takeThings(s) {
    world.stalls.forEach((st, i) => { const alive = !!(s.S & (1 << i)); if (alive !== st.alive) { st.alive = alive; world._solidsDirty = true; } });
    const [a, b] = list(s.G, 2);
    world.score.A = num(flip ? b : a, 0, 99); world.score.B = num(flip ? a : b, 0, 99);
    if (world.storm) world.storm.r = num(s.R, 0, 100);
    const c = list(s.C, 11);
    if (world.crate && c.length >= 5) {
      const k = world.crate;
      k.x = num(c[0]) * side; k.z = num(c[1]) * side; k.carrier = units.get(c[2]) || null; k.channel = num(c[3], 0, 20); k.contested = c[4] === 1;
      k.flight = c.length === 11 ? { sx: num(c[5]) * side, sz: num(c[6]) * side, tx: num(c[7]) * side, tz: num(c[8]) * side, t: num(c[9], 0, 9), dur: num(c[10], 0.1, 9) || 0.62, fy: 0 } : null;
    }
  }

  function takeEvents(s) {
    for (const w of list(s.e, 200)) {
      if (!w || typeof w !== 'object' || !at(EVENTS, w.k)) continue;
      const ev = { type: EVENTS[w.k] };
      for (const n of NUMBERS) if (typeof w[n] === 'number') ev[n] = num(w[n]);
      for (const n of FLAGS) ev[n] = w[n] === 1;
      if ('x' in ev) { ev.x *= side; ev.z = (ev.z || 0) * side; }
      if ('angle' in ev) ev.angle += turnBy;
      if (at(IDS, w.v)) ev.kind = IDS[w.v];
      if (at(TEAMS, w.t)) ev.team = teamOf(w.t);
      const u = units.get(ev.id);
      if (ev.type === 'hit' && u) u.hitFlash = ev.silent ? Math.max(u.hitFlash, 0.04) : 0.18;
      if (ev.type === 'shot') { if (!u) continue; ev.sfx = u.v.attack.sfx; }
      if (ev.type === 'stallHit') { const st = world.stalls.find(o => Math.hypot(o.x - ev.x, o.z - ev.z) < 0.5); if (st) st.flash = 0.16; }
      if (ev.type === 'score' && !arena.drops[ev.team]) continue;
      events.push(ev);
    }
    if (events.length > 300) events.splice(0, events.length - 300);     // nobody is looking: the app is in the background
  }

  function shown() { return offset === null ? 0 : now() + offset - LATE_MS; }

  return {
    world,
    take(s) {
      if (world.over || !Array.isArray(s.U) || typeof s.T !== 'number' || s.T < newest) return;
      const t = now(), lead = s.T - t;
      // the quickest picture so far sets the clock; it follows slowly when the line gets slower
      if (offset === null || lead > offset || lead < offset - 400) offset = lead; else offset += (lead - offset) * 0.04;
      newest = s.T; newestAt = t;
      takeUnits(s, shown() - 200); takeShots(s); takeHazards(s); takeThings(s); takeEvents(s);
    },
    // One drawn frame. Returns what happened since the last one.
    step(dt) {
      if (world.over || offset === null) return [];
      const t = now(), input = world.input;
      if (world.held) { const out = events; events = []; return out; }
      world.time = (newest + Math.min(300, t - newestAt)) / 1000;

      // the others, between two pictures
      const T = shown();
      let i = past.length - 1;
      while (i > 0 && past[i].T > T) i--;
      const a = past[i], b = past[i + 1] || a, k = b === a ? 0 : Math.max(0, Math.min(1, (T - a.T) / (b.T - a.T)));
      for (const u of world.units) {
        u.atkAnim = Math.max(0, u.atkAnim - dt); u.supAnim = Math.max(0, u.supAnim - dt); u.windupT = Math.max(0, u.windupT - dt);
        u.hitFlash = Math.max(0, u.hitFlash - dt); u.shield = Math.max(0, u.shield - dt); u.respawn = Math.max(0, u.respawn - dt);
        if (u === me || !u.alive) continue;
        let p = a.at.get(u.id), n = b.at.get(u.id) || p;
        if (!p || !n) continue;
        if (a.T < u.since || Math.hypot(n[0] - p[0], n[1] - p[1]) > 4) p = n;
        if (b.T < u.since) continue;
        const ox = u.x, oz = u.z;
        u.x = p[0] + (n[0] - p[0]) * k; u.z = p[1] + (n[1] - p[1]) * k;
        u.move.x = (u.x - ox) / Math.max(dt, 0.004) / u.baseSpeed; u.move.z = (u.z - oz) / Math.max(dt, 0.004) / u.baseSpeed;
        u.angle = u.aimAngle = p[2] + Math.atan2(Math.sin(n[2] - p[2]), Math.cos(n[2] - p[2])) * k;
      }

      // thumbs: `fire` and `sup` are single wishes, so they travel as counts
      if (input.fire) fires++;
      if (input.sup) supers++;
      const said = [input.mx * side, input.mz * side, input.ax * side, input.az * side].map(r2);
      const words = said.join() + input.aiming + fires + ',' + supers;
      if (t - lastThumbs >= (words === lastSaid ? THUMBS_MS * 5 : THUMBS_MS)) {
        lastThumbs = t; lastSaid = words; q++;
        moves.push({ q, x: said[0] * side, z: said[1] * side, dt: 0 });
        if (moves.length > 120) moves.shift();
        sendThumbs({ q, x: said[0], y: said[1], ax: said[2], ay: said[3], a: input.aiming ? 1 : 0, f: fires, s: supers });
      }

      if (me.alive) {
        const last = moves[moves.length - 1];
        if (last && !me.standIn) { last.dt += dt; walk(last, dt); }
        const ease = Math.exp(-dt * 11);
        step.offX *= ease; step.offZ *= ease;
        me.x = step.x + step.offX; me.z = step.z + step.offZ;
        playerThink(world, me, dt);
      }
      input.fire = input.sup = false;

      for (const p of world.projectiles) {
        p.spin += dt * 9;
        const x = p.x + p.vx * dt, z = p.z + p.vz * dt;
        if (p.lob || !hitsSolid(world, x, z, p.r)) { p.x = x; p.z = z; }
        if (p.lob) p.lob.left = Math.max(0, p.lob.left - Math.hypot(p.vx, p.vz) * dt);
        if (p.isSuper && (p.trailT -= dt) <= 0) { p.trailT = 0.05; events.push({ type: 'dustTrail', x: p.x, z: p.z }); }
      }
      for (const h of world.hazards) h.life = Math.max(0.01, h.life - dt);
      for (const s of world.stalls) if (s.flash > 0) s.flash -= dt;
      const c = world.crate;
      if (c && c.flight) {
        const f = c.flight, g = Math.min(1, (f.t += dt) / f.dur);
        c.x = f.sx + (f.tx - f.sx) * g; c.z = f.sz + (f.tz - f.sz) * g; f.fy = Math.sin(g * Math.PI) * 2.6;
      } else if (c && c.carrier) { c.x = c.carrier.x; c.z = c.carrier.z; }

      const out = events;
      events = [];
      return out;
    },
    hold(on) { world.held = on; if (!on) { offset = null; past.length = 0; moves = []; } },
    finish(r) {
      const [a, b] = list(r.score, 2);
      world.score.A = num(a, 0, 99); world.score.B = num(b, 0, 99);
      world.time = num(r.time, 0, 3600); me.kills = num(r.kills, 0, 999);
      const place = num(r.place, 0, 8);
      world.over = true;
      world.result = { win: r.win === true, place, reason: r.reason === 'time' ? 'time' : 'crate' };
    }
  };
}
