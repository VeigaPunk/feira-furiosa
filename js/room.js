// Feira Furiosa — online rooms: who is in, what they play and who may say what. No screen and no network in here:
// net.js brings the messages over PeerJS, tests/room.mjs over plain functions.
//
// The host's phone runs the match and everybody else sends only their thumbs. Whatever a guest sends is checked
// here and whatever a host sends is checked in sync.js and below, because either side can be somebody else's program.
// Messages are JSON strings with `v` (protocol version) and `t` (type). A channel is { send(text), close(), busy() }.
import { VENDORS } from './vendors.js';
import { ARENAS } from './arenas.js';
import { DIFFS, resultFor } from './engine.js';
import { describe, encode, wireEvents, squeeze } from './sync.js';

export const PROTOCOL = 1;
export const MAX_PEOPLE = 6;
export const NAME_MAX = 12;
export const SNAP_MS = 60;
export const LIMITS = {
  guestBytes: 1024, hostBytes: 65536,   // longest message accepted from a guest, from a host
  burst: 90, perSecond: 45,             // messages a guest may send; thumbs alone are 30 a second
  strikes: 400,                         // messages over that before the guest is dropped
  silenceMs: 12000, pingMs: 2000,       // nothing heard for this long: the other side is gone
  busyBytes: 24000,                     // unsent bytes that make the host skip a picture
  events: 160,                          // effects kept for a guest whose line is busy
  staleMs: 1000                         // no thumbs for this long: the vendor stops walking
};
const REFUSALS = ['full', 'version', 'replaced', 'closed'];

const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const pick = (x, list, other) => (list.includes(x) ? x : other);
const num = (x, lo, hi) => (typeof x === 'number' && x >= lo && x <= hi ? x : 0);
const MODES = ['crate', 'storm'], VENDOR_IDS = VENDORS.map(v => v.id);

// Names are somebody else's text: control characters go, and the page only ever shows them as text.
export function cleanName(raw, other = '') {
  if (typeof raw !== 'string') return other;
  const s = Array.from(raw.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim()).slice(0, NAME_MAX).join('').trim();
  return s || other;
}
export function cleanSettings(s, base = { mode: 'crate', diff: 'normal', arena: 0 }) {
  const o = isObj(s) ? s : {};
  return {
    mode: pick(o.mode, MODES, base.mode),
    diff: pick(o.diff, Object.keys(DIFFS), base.diff),
    arena: Number.isInteger(o.arena) && ARENAS[o.arena] ? o.arena : base.arena
  };
}

// Room codes: six characters without look-alikes (no 0/O, 1/I/L). People may type one in any case, with spaces,
// or paste a whole invitation.
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;
const CODE = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);
export function parseCode(input) {
  const text = String(input ?? '').trim().toUpperCase();
  const said = /(?:ROOM|SALA|CODE|C[OÓ]DIGO)\s*[:=]\s*([A-Z0-9]{6})\b/.exec(text);
  const code = said ? said[1] : text.replace(/[\s-]+/g, '');
  return CODE.test(code) ? code : null;
}

function parse(text, maxBytes) {
  if (typeof text !== 'string' || text.length > maxBytes) return null;
  let m;
  try { m = JSON.parse(text); } catch (e) { return null; }
  return isObj(m) && typeof m.t === 'string' ? m : null;
}
const pack = (t, body) => JSON.stringify({ v: PROTOCOL, t, ...body });
function secretWord() {
  const b = new Uint8Array(18);
  globalThis.crypto.getRandomValues(b);
  return Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
}

/* ------------------------------------------------------------------ */
/* host                                                                */
/* ------------------------------------------------------------------ */

export function createHost({ name, vendor, settings, now }) {
  const me = { id: 'p0', name: cleanName(name, 'Host'), vendor: pick(vendor, VENDOR_IDS, 'coco'), team: 'A', host: true, connected: true, away: false, port: null };
  const members = [me];
  const ports = new Set();
  let opts = cleanSettings(settings), world = null, match = 0, nextId = 1, closed = false, lastSnap = 0, held = false;
  const host = { onChange: null };

  const unitOf = m => (world ? world.units.find(u => u.key === m.id) : null);
  const here = () => members.filter(m => m.connected);
  const inTeam = team => here().filter(m => m.team === team).length;
  const changed = () => { if (host.onChange) host.onChange(); };

  function send(port, text) {
    port.lastSent = now();
    try { port.channel.send(text); } catch (e) { /* the drop handler cleans up */ }
  }
  const lobbyFor = m => ({
    playing: !!world, match, settings: opts,
    players: members.filter(x => x.connected || unitOf(x)).map(x => ({
      name: x.name, vendor: x.vendor, team: x.team, host: !!x.host, away: !x.connected || x.away, you: x === m
    }))
  });
  function tellAll() {
    for (const port of ports) {
      if (!port.member) continue;
      const text = pack('lobby', lobbyFor(port.member));
      if (text !== port.lastLobby) { port.lastLobby = text; send(port, text); }
    }
    changed();
  }

  // Whoever is gone or in another app leaves a bot at their stall until they are back.
  function handOver(m) {
    const u = unitOf(m);
    if (!u) return;
    u.human = m.connected && !m.away;
    Object.assign(u.input, { mx: 0, mz: 0, aiming: false, fire: false, sup: false });
  }
  function sendStart(port) {
    const u = unitOf(port.member);
    if (!u) return;
    port.fires = port.supers = port.seq = 0; port.events = [];
    send(port, pack('start', { match, ...describe(world, u) }));
  }

  function refuse(port, reason) {
    send(port, pack('refuse', { reason }));
    port.dead = true; ports.delete(port);
    // the message has to leave before the line closes
    setTimeout(() => { try { port.channel.close(); } catch (e) { /* already closed */ } }, 300);
  }

  function hello(port, m) {
    let who = typeof m.resume === 'string' ? members.find(x => !x.host && x.secret === m.resume) : null;
    if (who) {
      const old = who.port;
      if (old && old !== port) { who.port = null; old.member = null; refuse(old, 'replaced'); }
      who.connected = true;
      if (!unitOf(who) && inTeam(who.team) > 3) who.team = who.team === 'A' ? 'B' : 'A';
    } else {
      if (here().length >= MAX_PEOPLE) { refuse(port, 'full'); return; }
      who = { id: 'p' + nextId++, secret: secretWord(), team: inTeam('A') <= inTeam('B') ? 'A' : 'B', connected: true, vendor: 'coco', name: '' };
      members.push(who);
      // people who came and went keep their place only for so long
      if (members.length > 40) members.splice(members.findIndex(x => !x.host && !x.connected && !unitOf(x)), 1);
    }
    who.name = cleanName(m.name, who.name || 'P' + (members.indexOf(who) + 1));
    if (!unitOf(who)) who.vendor = pick(m.vendor, VENDOR_IDS, who.vendor);
    who.port = port; who.away = false; port.member = who;
    handOver(who);
    send(port, pack('welcome', { secret: who.secret }));
    tellAll();
    if (world) { sendStart(port); if (held) send(port, pack('hold', { on: true })); }
  }

  // Thumbs: where to walk, where to aim, and how many shots and supers were asked for so far.
  function thumbs(port, m) {
    const u = unitOf(port.member);
    if (!u || !u.human || m.n !== match) return;
    const i = u.input, l = Math.hypot(num(m.x, -1, 1), num(m.y, -1, 1));
    i.mx = num(m.x, -1, 1) / Math.max(1, l); i.mz = num(m.y, -1, 1) / Math.max(1, l);
    i.ax = num(m.ax, -1, 1); i.az = num(m.ay, -1, 1);
    i.aiming = m.a === 1 && Math.hypot(i.ax, i.az) > 0.5;
    if (m.f !== port.fires) i.fire = true;
    if (m.s !== port.supers) i.sup = true;
    port.fires = m.f; port.supers = m.s;
    port.seq = Number.isInteger(m.q) ? m.q : 0; port.heardThumbs = now(); port.seqAge = 0;
  }

  function receive(port, text) {
    if (port.dead || closed) return;
    const t = port.lastHeard = now();
    port.tokens = Math.min(LIMITS.burst, port.tokens + (t - port.refillAt) / 1000 * LIMITS.perSecond); port.refillAt = t;
    if (port.tokens < 1) { if (++port.strikes > LIMITS.strikes) drop(port); return; }
    port.tokens -= 1;
    const m = parse(text, LIMITS.guestBytes);
    if (!m) return;
    if (m.v !== PROTOCOL) { refuse(port, 'version'); return; }
    if (m.t === 'hello') { if (!port.member) hello(port, m); return; }
    const who = port.member;
    if (!who) return;
    if (m.t === 'in') thumbs(port, m);
    else if (m.t === 'bye') drop(port, true);
    else if (m.t === 'away') { who.away = m.on === true; handOver(who); tellAll(); }
    else if (m.t === 'me') {
      who.name = cleanName(m.name, who.name);
      if (!unitOf(who)) {
        who.vendor = pick(m.vendor, VENDOR_IDS, who.vendor);
        if ((m.team === 'A' || m.team === 'B') && m.team !== who.team && inTeam(m.team) < 3) who.team = m.team;
      }
      tellAll();
    }
  }

  function drop(port, forGood) {
    if (port.dead) return;
    port.dead = true; ports.delete(port);
    try { port.channel.close(); } catch (e) { /* already closed */ }
    const m = port.member;
    if (!m || m.port !== port) return;
    m.port = null; m.connected = false;
    if (forGood) m.secret = null;
    handOver(m); tellAll();
  }

  function snap(events, t) {
    const wire = events.length ? wireEvents(events) : [];
    const due = t - lastSnap >= SNAP_MS;
    if (due) lastSnap = t - lastSnap > SNAP_MS * 2 ? t : lastSnap + SNAP_MS;
    for (const port of ports) {
      const u = port.member && unitOf(port.member);
      if (!u) continue;
      if (wire.length) { port.events.push(...wire); if (port.events.length > LIMITS.events) port.events.splice(0, port.events.length - LIMITS.events); }
      if (u.human && t - port.heardThumbs > LIMITS.staleMs) Object.assign(u.input, { mx: 0, mz: 0, aiming: false });
      if (!due || port.channel.busy() > LIMITS.busyBytes) continue;
      send(port, pack('s', { ...encode(world, u), q: port.seq, w: Math.round(port.seqAge), e: squeeze(port.events) }));
      port.events = [];
    }
  }

  return Object.assign(host, {
    get closed() { return closed; },
    get playing() { return !!world; },
    lobby: () => lobbyFor(me),
    attach(channel) {
      const t = now();
      const port = { channel, member: null, dead: false, tokens: LIMITS.burst, refillAt: t, strikes: 0, lastHeard: t, lastSent: t, lastLobby: '', fires: 0, supers: 0, seq: 0, seqAge: 0, heardThumbs: t, events: [] };
      if (closed) refuse(port, 'closed');
      else if (ports.size >= MAX_PEOPLE * 2) refuse(port, 'full');
      else ports.add(port);
      return { receive: text => receive(port, text), drop: () => drop(port) };
    },
    setMe({ name: n, vendor: v }) {
      me.name = cleanName(n, me.name);
      if (!world) me.vendor = pick(v, VENDOR_IDS, me.vendor);
      tellAll();
    },
    // The host always plays from the near end (team A), so changing sides moves the others.
    swapTeams() { if (!world) { for (const m of members) if (m !== me) m.team = m.team === 'A' ? 'B' : 'A'; fitTeams(); tellAll(); } },
    setSettings(s) { opts = cleanSettings(s, opts); tellAll(); },
    // The people of the next match, the host first, for engine.createMatch.
    people() { fitTeams(); return here().map(m => ({ key: m.id, name: m.name, vendorId: m.vendor, team: m.team })); },
    settings: () => ({ ...opts }),
    begin(w) {
      world = w; match++; lastSnap = 0; held = false;
      members.forEach(handOver);
      for (const port of ports) if (port.member) { port.heardThumbs = now(); sendStart(port); }
      tellAll();
    },
    // After every step of the match: `dt` is how far it moved, `events` what happened.
    frame(dt, events) { for (const port of ports) port.seqAge += dt * 1000; snap(events, now()); },
    finish() {
      if (!world) return;
      for (const port of ports) {
        const u = port.member && unitOf(port.member);
        if (u) send(port, pack('end', { match, ...resultFor(world, u), kills: u.kills, score: u.team === 'B' ? [world.score.B, world.score.A] : [world.score.A, world.score.B], time: world.time }));
      }
      stop();
    },
    // The host leaves a match without ending it for good: everybody goes back to the room.
    abort() { if (world) { for (const port of ports) if (port.member) send(port, pack('stop', {})); stop(); } },
    hold(on) { held = on; if (world) for (const port of ports) if (port.member) send(port, pack('hold', { on })); },
    pulse() {
      const t = now();
      for (const port of [...ports]) {
        if (t - port.lastHeard > LIMITS.silenceMs) drop(port);
        else if (t - port.lastSent > LIMITS.pingMs) send(port, pack('ping', {}));
      }
    },
    close() {
      if (closed) return;
      closed = true;
      for (const port of ports) { send(port, pack('closed', {})); port.dead = true; const c = port.channel; setTimeout(() => { try { c.close(); } catch (e) { /* closed */ } }, 300); }
      ports.clear();
    }
  });

  function fitTeams() {
    for (const team of ['A', 'B']) {
      const extra = here().filter(m => m.team === team).slice(3);
      for (const m of extra) m.team = team === 'A' ? 'B' : 'A';
    }
  }
  function stop() {
    world = null; held = false;
    // whoever left for good, or is still gone, no longer has a place
    for (let i = members.length - 1; i > 0; i--) if (!members[i].connected) members.splice(i, 1);
    fitTeams(); tellAll();
  }
}

/* ------------------------------------------------------------------ */
/* guest                                                               */
/* ------------------------------------------------------------------ */

function cleanLobby(l) {
  if (!Array.isArray(l.players)) return null;
  return {
    playing: l.playing === true,
    settings: cleanSettings(l.settings),
    players: l.players.slice(0, MAX_PEOPLE * 2).filter(isObj).map(p => ({
      name: cleanName(p.name, '?'), vendor: pick(p.vendor, VENDOR_IDS, 'coco'), team: p.team === 'B' ? 'B' : 'A',
      host: p.host === true, away: p.away === true, you: p.you === true
    }))
  };
}

// `on` gets the news: lobby(l), start(m), snap(m), end(r), stop(), hold(on), closed(reason).
// Reasons: full, version, replaced, closed (the host closed the room), lost (the line broke).
export function createGuest({ channel, name, vendor, resume, now, on }) {
  let lastHeard = now(), lastSent = now(), over = false, welcome = false;
  const guest = { secret: null, lobby: null };
  const send = (t, body) => { if (over) return; lastSent = now(); try { channel.send(pack(t, body)); } catch (e) { /* the drop handler cleans up */ } };
  const end = reason => {
    if (over) return;
    over = true;
    setTimeout(() => { try { channel.close(); } catch (e) { /* closed */ } }, 300);
    on.closed(reason);
  };
  return Object.assign(guest, {
    start() { send('hello', { name: cleanName(name), vendor, resume: resume || undefined }); },
    receive(text) {
      if (over) return;
      lastHeard = now();
      const m = parse(text, LIMITS.hostBytes);
      if (!m || m.v !== PROTOCOL) { if (m && !welcome && m.t !== 'ping') end('version'); return; }
      switch (m.t) {
        case 'welcome': if (typeof m.secret === 'string' && m.secret.length <= 64) { welcome = true; guest.secret = m.secret; } break;
        case 'lobby': { const l = cleanLobby(m); if (l) { guest.lobby = l; on.lobby(l); } break; }
        case 'start': on.start(m); break;
        case 's': on.snap(m); break;
        case 'end': on.end(m); break;
        case 'stop': on.stop(); break;
        case 'hold': on.hold(m.on === true); break;
        case 'refuse': end(pick(m.reason, REFUSALS, 'closed')); break;
        case 'closed': end('closed'); break;
      }
    },
    dropped() { end('lost'); },
    pulse() {
      const t = now();
      if (over) return;
      if (t - lastHeard > LIMITS.silenceMs) end('lost');
      else if (t - lastSent > LIMITS.pingMs) send('ping', {});
    },
    thumbs(i) { send('in', i); },
    setMe(b) { send('me', b); },
    away(yes) { send('away', { on: yes }); },
    leave() { send('bye', {}); over = true; setTimeout(() => { try { channel.close(); } catch (e) { /* closed */ } }, 300); }
  });
}
