// Online rooms without a network or a screen: node tests/room.mjs
import { register } from 'node:module';
import assert from 'node:assert/strict';
register('data:text/javascript,' + encodeURIComponent(`export const resolve = (s, c, next) => s === 'three'
  ? { url: ${JSON.stringify(new URL('../vendor/three-0.161.0/three.module.js', import.meta.url).href)}, shortCircuit: true } : next(s, c);`));

const E = await import('../js/engine.js');
const { createHost, createGuest, parseCode, cleanName, MAX_PEOPLE, PROTOCOL, LIMITS } = await import('../js/room.js');
const { createMirror } = await import('../js/sync.js');
const { ARENAS } = await import('../js/arenas.js');

/* a clock and a wire of our own */
let clock = 1000, queue = [], order = 0;
const now = () => clock;
const later = (ms, fn) => queue.push({ at: clock + ms, n: order++, fn });
function pass(ms) {
  const end = clock + ms;
  for (;;) {
    queue.sort((a, b) => a.at - b.at || a.n - b.n);
    if (!queue.length || queue[0].at > end) break;
    const q = queue.shift();
    clock = Math.max(clock, q.at); q.fn();
  }
  clock = end;
}
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// `line` = { ms, jitter, cut }: messages arrive in order, as on a reliable data channel.
function connect(host, { name, vendor, resume, line = { ms: 40, jitter: 0 }, on = {} }) {
  const got = { bytes: 0, snaps: 0, closed: null, worlds: 0, lobby: null, result: null, stopped: 0 };
  let port = null, alive = true, upAt = 0, downAt = 0;
  const arrive = last => Math.max(last, clock + line.ms + rnd() * line.jitter);
  const cut = () => { if (!alive) return; alive = false; port.drop(); guest.dropped(); };
  const down = {
    send(text) { if (!alive) return; got.bytes += text.length; downAt = arrive(downAt); later(downAt - clock, () => { if (alive) guest.receive(text); }); },
    close: () => later(line.ms, cut), busy: () => line.busy || 0
  };
  const up = { send(text) { if (!alive) return; upAt = arrive(upAt); later(upAt - clock, () => { if (alive) port.receive(text); }); }, close: () => later(line.ms, cut) };
  const guest = createGuest({
    channel: up, name, vendor, resume, now,
    on: {
      lobby: l => { got.lobby = l; }, stop: () => { got.stopped++; got.mirror = null; },
      start: m => { got.worlds++; got.start = m; got.mirror = createMirror(m, now, i => guest.thumbs({ n: m.match, ...i })); assert.ok(got.mirror); },
      snap: s => { got.snaps++; got.last = s; if (got.mirror) got.mirror.take(s); },
      end: r => { got.result = r; got.mirror.finish(r); }, hold: h => got.mirror && got.mirror.hold(h), closed: r => { got.closed = r; }, ...on
    }
  });
  port = host.attach(down);
  guest.start();
  return { guest, got, cut, line, raw: t => up.send(t), get mirror() { return got.mirror; } };
}
const newHost = s => createHost({ name: 'Ana', vendor: 'coco', settings: { mode: 'crate', diff: 'normal', arena: 0, ...s }, now });
function begin(host) {
  const s = host.settings();
  const world = E.createMatch({ people: host.people(), mode: s.mode, diff: s.diff, arenaIndex: s.arena });
  host.begin(world);
  return world;
}
// One drawn frame everywhere. `drive(world, i)` moves the thumbs of person i (0 is the host).
function frame(host, world, guests, drive, dt = 1 / 60) {
  if (drive) drive(world.input, 0, world);
  E.step(world, dt);
  host.frame(dt, E.drainEvents(world));
  if (world.over) host.finish();
  pass(dt * 1000);
  guests.forEach((g, i) => { if (g.mirror && !g.mirror.world.over) { if (drive) drive(g.mirror.world.input, i + 1, g.mirror.world); g.seen = g.mirror.step(dt); } });
}
const wander = () => {
  const plans = [];
  return (input, i) => {
    const p = plans[i] || (plans[i] = { left: 0 });
    if (--p.left <= 0) { const a = rnd() * 6.283; p.left = 20 + rnd() * 50; p.x = Math.sin(a); p.z = Math.cos(a); p.aim = rnd() < 0.4; p.a = rnd() * 6.283; }
    input.mx = p.x; input.mz = p.z; input.aiming = p.aim; input.ax = Math.sin(p.a); input.az = Math.cos(p.a);
    if (rnd() < 0.03) input.fire = true;
    if (rnd() < 0.02) input.sup = true;
  };
};

const tests = {
  'codes and names'() {
    assert.equal(parseCode(' abc-d23 '), 'ABCD23');
    assert.equal(parseCode('Bora jogar Feira Furiosa! Código: ABCD23\nfeirafuriosa://join?room=ABCD23'), 'ABCD23');
    assert.equal(parseCode('feirafuriosa://join?room=abcd23'), 'ABCD23');
    for (const bad of ['', 'ABC', 'ABCD10', 'ABCDEFG', null, {}, '<b>']) assert.equal(parseCode(bad), null);
    assert.equal(cleanName('  João\u202e\u0000 da Silva Sauro '), 'João da Silv');
    assert.equal(cleanName({}, 'P2'), 'P2');
  },

  'a lobby fills up to six, in two teams of three'() {
    const host = newHost(), gs = [];
    for (let i = 1; i < MAX_PEOPLE; i++) { gs.push(connect(host, { name: 'G' + i, vendor: 'rosa' })); pass(200); }
    const late = connect(host, { name: 'Late' }); pass(1000);
    assert.equal(late.got.closed, 'full');
    const l = gs[4].got.lobby;
    assert.equal(l.players.length, 6);
    assert.deepEqual(['A', 'B'].map(t => l.players.filter(p => p.team === t).length), [3, 3]);
    assert.equal(l.players.filter(p => p.you).length, 1);
    assert.ok(l.players[0].host && l.players[5].you);
    gs[0].guest.setMe({ name: 'Zé', vendor: 'pipa', team: 'A' }); pass(200);
    assert.deepEqual(host.lobby().players[1], { name: 'Zé', vendor: 'pipa', team: 'B', host: false, away: false, you: false });   // A is full
    gs[1].guest.leave(); pass(800);
    assert.equal(host.lobby().players.length, 5);
    host.setSettings({ mode: 'storm', arena: 99, diff: 'nope' }); pass(100);
    assert.deepEqual(gs[0].got.lobby.settings, { mode: 'storm', diff: 'normal', arena: 0 });
    host.close(); pass(1000);
    assert.equal(gs[0].got.closed, 'closed');
  },

  'every guest sees the host\'s match, team B from its own end'() {
    for (const [arena, line] of [[0, { ms: 40, jitter: 0 }], [1, { ms: 90, jitter: 60 }], [2, { ms: 20, jitter: 10 }]]) {
      const host = newHost({ arena }), gs = [];
      for (let i = 1; i < 4; i++) { gs.push(connect(host, { name: 'G' + i, vendor: ['rosa', 'guarda', 'robo'][i - 1], line: { ...line } })); pass(300); }
      const world = begin(host); pass(300);
      const drive = wander(), off = [], own = [], started = clock, kinds = new Set();
      const trail = [];
      for (let f = 0; f < 60 * 40 && !world.over; f++) {
        frame(host, world, gs, drive);
        trail.push({ t: clock, at: new Map(world.units.map(u => [u.id, [u.x, u.z, u.alive]])) }); if (trail.length > 60) trail.shift();
        for (const g of gs) {
          const w = g.mirror && g.mirror.world; if (!w || f < 60 || w.over) continue;
          for (const ev of g.seen || []) kinds.add(ev.type);
          const flip = world.units.find(u => u.id === w.player.id).team === 'B' ? -1 : 1;
          assert.equal(w.player.team, 'A'); assert.ok(w.arena.spawns.A[0][1] > 0, 'own end is the near one');
          for (const u of w.units) {
            if (!u.alive) continue;
            assert.ok(Number.isFinite(u.x + u.z + u.angle));
            // the best match among the last second of the host's trail
            let best = 99;
            for (const s of trail) { const p = s.at.get(u.id); best = Math.min(best, Math.hypot(p[0] * flip - u.x, p[1] * flip - u.z)); }
            if (u !== w.player) off.push(best); else { const p = world.units.find(o => o.id === u.id); own.push(Math.hypot(p.x * flip - u.x, p.z * flip - u.z)); }
          }
          for (const p of w.projectiles) assert.ok(Number.isFinite(p.x + p.z + p.vx) && p.owner);
        }
      }
      const at = (l, k) => l.sort((a, b) => a - b)[Math.floor(l.length * k)];
      const rate = gs[0].got.bytes / ((clock - started) / 1000) / 1024;
      console.log(`   ${ARENAS[arena].id} ${line.ms}+${line.jitter} ms: others off ${at(off, 0.5).toFixed(2)} (99%: ${at(off, 0.99).toFixed(2)}), own vendor ahead ${at(own, 0.5).toFixed(2)} (99%: ${at(own, 0.99).toFixed(2)}), ${rate.toFixed(1)} KB/s, events ${[...kinds].length}`);
      assert.ok(at(off, 0.99) < 0.5); assert.ok(at(own, 0.5) < 1.6);
      pass(500);
      assert.deepEqual([gs[0].mirror.world.score.A + gs[0].mirror.world.score.B], [world.score.A + world.score.B]);
      assert.ok(rate < 40, 'KB/s ' + rate);
      host.close(); pass(1000);
    }
  },

  'own steps answer at once and agree with the host when standing still'() {
    const host = newHost(), g = connect(host, { name: 'B', vendor: 'pipa', line: { ms: 120, jitter: 30 } }); pass(500);
    const world = begin(host); pass(400);
    for (let f = 0; f < 30; f++) frame(host, world, [g]);
    const w = g.mirror.world, x0 = w.player.x;
    const go = (input, i) => { if (i === 1) { input.mx = 1; input.mz = 0; } };
    for (let f = 0; f < 6; f++) frame(host, world, [g], go);
    assert.ok(w.player.x - x0 > 0.2, 'moved ' + (w.player.x - x0) + ' in a tenth of a second');
    for (let f = 0; f < 20; f++) frame(host, world, [g], go);
    for (let f = 0; f < 60; f++) frame(host, world, [g], (input, i) => { if (i === 1) input.mx = 0; });
    const u = world.units.find(o => o.id === w.player.id);
    if (u.alive && u.pushX === 0) assert.ok(Math.hypot(u.x + w.player.x, u.z + w.player.z) < 0.25, 'B is seen turned round');
    host.close(); pass(1000);
  },

  'a tap is one shot, however slow the line'() {
    const host = newHost(), g = connect(host, { name: 'B', vendor: 'coco', line: { ms: 200, jitter: 150 } }); pass(1000);
    const world = begin(host), u = world.units.find(o => o.person && !o.isPlayer); pass(1000);
    let shots = 0; const ammo = u.ammo;
    for (let f = 0; f < 150; f++) {
      frame(host, world, [g], (input, i) => { if (i === 1 && f === 40) input.fire = true; });
      shots = Math.max(shots, ammo - u.ammo);
    }
    assert.equal(shots, 1);
    host.close(); pass(1000);
  },

  'leaving, coming back and being away'() {
    const host = newHost(), a = connect(host, { name: 'Bia', vendor: 'rosa' }), b = connect(host, { name: 'Caio', vendor: 'pipa' }); pass(500);
    const world = begin(host), drive = wander(); pass(200);
    const unit = n => world.units.find(u => u.name === n);
    for (let f = 0; f < 120; f++) frame(host, world, [a, b], drive);
    a.cut();
    assert.equal(unit('Bia').human, false); assert.equal(a.got.closed, 'lost');
    assert.equal(host.lobby().players.length, 3);                       // the place is kept during the match
    for (let f = 0; f < 60; f++) frame(host, world, [b], drive);
    const again = connect(host, { name: 'Bia', vendor: 'coco', resume: a.guest.secret }); pass(300);
    assert.equal(unit('Bia').human, true); assert.equal(again.got.start.you, unit('Bia').id);
    assert.equal(unit('Bia').v.id, 'rosa');
    for (let f = 0; f < 60; f++) frame(host, world, [again, b], drive);
    assert.ok(again.got.snaps > 5);
    b.guest.away(true); pass(100); assert.equal(unit('Caio').human, false);
    b.guest.away(false); pass(100); assert.equal(unit('Caio').human, true);
    // the same secret from another window takes the place over
    const other = connect(host, { name: 'Bia', resume: a.guest.secret }); pass(1000);
    assert.equal(again.got.closed, 'replaced'); assert.equal(unit('Bia').human, true); assert.equal(other.got.closed, null);
    // somebody new during a match waits in the lobby
    const newcomer = connect(host, { name: 'Davi' }); pass(300);
    assert.equal(newcomer.got.worlds, 0); assert.equal(newcomer.got.lobby.playing, true);
    host.abort(); pass(300);
    assert.equal(b.got.stopped, 1); assert.equal(b.got.lobby.playing, false); assert.equal(b.got.lobby.players.length, 4);
    begin(host); pass(300);
    assert.equal(newcomer.got.worlds, 1);
    host.close(); pass(1000);
  },

  'silence ends a line, on either side'() {
    const host = newHost(), g = connect(host, { name: 'B' }); pass(500);
    for (let i = 0; i < 20; i++) { host.pulse(); g.guest.pulse(); pass(1000); }
    assert.equal(g.got.closed, null); assert.equal(host.lobby().players.length, 2);
    for (let i = 0; i < 14; i++) { host.pulse(); pass(1000); }
    assert.equal(host.lobby().players.length, 1);
    const h = connect(newHost(), { name: 'C' }); pass(500);
    for (let i = 0; i < 14; i++) { h.guest.pulse(); pass(1000); }
    assert.equal(h.got.closed, 'lost');
  },

  'results agree, in both modes'() {
    for (const mode of ['crate', 'storm']) {
      const host = newHost({ mode, diff: 'hard' }), gs = [];
      for (let i = 1; i < (mode === 'crate' ? 3 : 6); i++) { gs.push(connect(host, { name: 'G' + i, vendor: 'guarda' })); pass(200); }
      const world = begin(host), drive = wander(); pass(200);
      assert.equal(world.units.filter(u => u.person).length, gs.length + 1); assert.equal(world.units.length, mode === 'crate' ? 6 : 8);
      let f = 0;
      for (; f < 60 * 240 && !world.over; f++) frame(host, world, gs, drive);
      pass(500);
      assert.ok(world.over, 'the match ends'); assert.equal(host.playing, false);
      const wins = [world.player, ...gs.map(g => g.mirror.world.player)];
      const results = [world.result, ...gs.map(g => g.mirror.world.result)];
      if (mode === 'crate') {
        gs.forEach((g, i) => {
          const u = world.units.find(o => o.id === wins[i + 1].id), s = g.mirror.world.score;
          assert.deepEqual([s.A, s.B], u.team === 'A' ? [world.score.A, world.score.B] : [world.score.B, world.score.A]);
          assert.equal(results[i + 1].win, s.A > s.B);
        });
      } else {
        const places = world.units.map(u => u.place).sort();
        assert.equal(new Set(results.map(r => r.place)).size, 6, 'one place each');
        assert.ok(places[0] >= 1 && places[7] <= 8);
      }
      console.log(`   ${mode}: ${(f / 60).toFixed(0)} s, ${results.map(r => r.place).join(' ')}`);
      host.close(); pass(1000);
    }
  },

  'the host puts the match on hold'() {
    const host = newHost(), g = connect(host, { name: 'B' }); pass(300);
    const world = begin(host), drive = wander();
    for (let f = 0; f < 60; f++) frame(host, world, [g], drive);
    host.hold(true); pass(3000);
    const w = g.mirror.world, x = w.player.x;
    assert.equal(w.held, true); g.mirror.step(0.05); assert.equal(w.player.x, x);
    host.hold(false); pass(100);
    for (let f = 0; f < 60; f++) frame(host, world, [g], drive);
    assert.equal(w.held, false); assert.ok(Math.hypot(w.player.x - x) >= 0);
    const u = world.units.find(o => o.id === w.player.id);
    assert.ok(Math.hypot(u.x + w.player.x, u.z + w.player.z) < 2.5);
    host.close(); pass(1000);
  },

  'a busy line drops pictures, not effects'() {
    const host = newHost(), g = connect(host, { name: 'B' }); pass(300);
    const world = begin(host), drive = wander();
    g.line.busy = LIMITS.busyBytes + 1; pass(200);
    const before = g.got.snaps;
    for (let f = 0; f < 120; f++) frame(host, world, [g], drive);
    assert.ok(g.got.snaps - before <= 1);
    g.line.busy = 0;
    for (let f = 0; f < 10; f++) frame(host, world, [g], drive);
    assert.ok(g.got.last.e.length <= LIMITS.events);
    host.close(); pass(1000);
  },

  'nonsense from either side does no harm'() {
    const host = newHost(), g = connect(host, { name: 'B', vendor: 'robo' }); pass(300);
    const world = begin(host); pass(200);
    const junk = [null, 1, 'x', [], {}, -1e99, 1e308, 'NaN', true, [[]], [[1, 2]], { x: 1 }, '__proto__', -0.5, 2 ** 40];
    const some = () => junk[Math.floor(rnd() * junk.length)];
    for (const t of ['', '{', 'null', '[]', '{"v":1}', 'x'.repeat(5000)]) g.raw(t);
    for (let i = 0; i < 1500; i++) {
      const m = { v: PROTOCOL, t: ['in', 'me', 'away', 'hello', 'ping', 'zzz'][i % 6], n: rnd() < 0.7 ? 1 : some(), x: some(), y: some(), ax: some(), ay: some(), a: some(), f: some(), s: some(), q: some(), name: some(), vendor: some(), team: some(), on: some(), resume: some() };
      g.raw(JSON.stringify(m)); 
      E.step(world, 1 / 60); host.frame(1 / 60, E.drainEvents(world)); pass(30);
      for (const u of world.units) assert.ok(Number.isFinite(u.x + u.z + u.angle), 'unit is somewhere');
      if (world.over) break;
    }
    assert.ok(host.lobby().players.length === 2);
    // a host that sends nonsense: the guest's world stays drawable
    const start = JSON.parse(JSON.stringify(g.got.start)), snap = JSON.parse(JSON.stringify(g.got.last));
    assert.equal(createMirror({}, now, () => {}), null);
    assert.equal(createMirror({ ...start, units: 5 }, now, () => {}), null);
    const spoil = (o, p) => {
      if (Array.isArray(o)) return rnd() < p ? some() : o.map(x => spoil(x, p));
      if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, rnd() < p ? some() : spoil(v, p)]));
      return rnd() < p ? some() : o;
    };
    let tried = 0;
    for (let i = 0; i < 400; i++) {
      const m = createMirror(rnd() < 0.5 ? start : spoil(start, 0.1), now, () => {});
      if (!m) continue;
      tried++;
      for (let k = 0; k < 12; k++) {
        const s = spoil({ ...snap, T: snap.T + k * 60, e: [{ k: 1, id: 3 }, { k: 2, x: 1, z: 1, amount: 4, id: 2 }, { k: 11, t: 0 }, { k: 11, t: 2 }, { k: 0 }] }, 0.12);
        m.take(s); clock += 60;
        for (const ev of m.step(0.03)) assert.equal(typeof ev.type, 'string');
        for (const u of m.world.units) assert.ok(Number.isFinite(u.x + u.z + u.angle + u.hp + u.windupT), JSON.stringify([u.x, u.z, u.angle, u.hp]));
        for (const p of m.world.projectiles) assert.ok(Number.isFinite(p.x + p.z + p.vx + p.vz + p.r));
      }
      m.finish(spoil({ win: true, place: 1, reason: 'crate', kills: 2, score: [3, 1], time: 80 }, 0.3));
      assert.ok(m.world.over && Number.isFinite(m.world.time + m.world.score.A + m.world.result.place));
    }
    assert.ok(tried > 200);
    const old = connect(newHost(), { name: 'Old' }); old.raw(JSON.stringify({ v: 99, t: 'hello' })); pass(800);
    assert.ok(['version', 'closed', 'lost'].includes(old.got.closed));
    // a flood is dropped
    const h2 = newHost(), noisy = connect(h2, { name: 'N' }); pass(300);
    for (let i = 0; i < 2000; i++) noisy.raw('{"v":1,"t":"ping"}');
    pass(500); assert.equal(h2.lobby().players.length, 1);
  }
};

let failed = 0;
for (const [name, run] of Object.entries(tests)) {
  queue = [];
  try { run(); console.log('ok  ' + name); } catch (e) { failed++; console.log('NO  ' + name + '\n' + e.stack); }
}
process.exit(failed ? 1 : 0);
