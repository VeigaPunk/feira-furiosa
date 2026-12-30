// Feira Furiosa — playing with friends: the join screen, the room, and the match over the network.
// room.js keeps the room and net.js the lines; this file joins them to the screens and to the game loop.
import { t, tr } from './i18n.js';
import { VENDORS, getVendor, portraitSvg } from './vendors.js';
import { ARENAS } from './arenas.js';
import { createMatch, step, drainEvents } from './engine.js';
import { createHost, createGuest, parseCode, cleanName } from './room.js';
import { createMirror } from './sync.js';
import { hostRoom, joinRoom, lobbySupported } from './net.js';
import * as Save from './save.js';

const $ = id => document.getElementById(id);
const now = () => performance.now();
const RETRY_MS = [300, 1500, 3000, 5000, 8000];   // coming back after the line broke
const REMEMBER_MS = 3 * 3600 * 1000;               // how long a room is offered again after the app was closed

let ctx = null;        // what main.js lends: { show, play, leave, setup, setVendor, toast, sfx }
let net = null;        // null, or { role: 'host', code, host, line, world } / { role: 'guest', code, guest, line, mirror }
let attempt = 0;       // changes whenever an open or join under way stops mattering
let busy = false;      // opening or joining
let names = null;      // who was in the room, to say who came and who left
let trouble = '';      // why the last room ended, for the join screen

export function init(context) {
  ctx = context;
  $('btn-friends').classList.toggle('hide', !lobbySupported());
  const on = (id, fn) => $(id).addEventListener('click', () => { ctx.sfx('ui'); fn(); });
  on('btn-friends', () => open());
  on('btn-room-new', create);
  on('btn-room-join', () => join($('on-code').value));
  on('btn-online-back', close);
  on('btn-invite', invite);
  on('lobby-code', copyCode);
  on('btn-team', changeTeam);
  on('btn-start', begin);
  on('btn-room-leave', leaveRoom);
  $('on-name').addEventListener('change', e => { e.target.value = cleanName(e.target.value); Save.set('name', e.target.value); });
  $('on-code').addEventListener('input', e => {
    const code = e.target.value.length > 7 && parseCode(e.target.value);   // a whole invitation was pasted
    if (code) e.target.value = code;
    say('');
  });
  for (const id of ['on-name', 'on-code']) {
    $(id).addEventListener('keydown', e => { if (e.key === 'Enter') { e.target.blur(); if (id === 'on-code') join(e.target.value); } });
  }
  for (const id of ['lobby-mode', 'lobby-diff']) {
    $(id).querySelectorAll('.seg-btn').forEach(b => b.addEventListener('click', () => { ctx.sfx('ui'); settings({ mode: b.dataset.mode, diff: b.dataset.diff }); }));
  }
  setInterval(() => { if (net) (net.host || net.guest).pulse(); }, 1000);
  window.addEventListener('pagehide', () => { if (net && net.host) net.host.close(); });
}

/* ------------------------------------------------------------------ */
/* join screen                                                         */
/* ------------------------------------------------------------------ */

export function open(code) {
  if (net) { showRoom(); return; }
  const last = Save.get().room;
  $('on-name').value = Save.get().name || '';
  if (code) $('on-code').value = code;
  else if (!$('on-code').value && last && Date.now() - last.at < REMEMBER_MS) $('on-code').value = last.code;
  setBusy(false);
  say(trouble ? t(trouble) : '');
  trouble = '';
  ctx.show('screen-online');
}
function close() { attempt++; setBusy(false); ctx.show('screen-menu'); }
function say(text) { $('on-msg').textContent = text; $('on-msg').classList.toggle('hide', !text); }
function setBusy(on) {
  busy = on;
  $('btn-room-new').disabled = $('btn-room-join').disabled = on;
}
const myName = () => cleanName($('on-name').value) || cleanName(Save.get().name) || getVendor(ctx.setup().vendor).short;

const FAILS = { library: 'netLibrary', signalling: 'netSignalling', 'no-room': 'netNoRoom', unreachable: 'netUnreachable' };
const ENDS = { full: 'netFull', version: 'netVersion', replaced: 'netReplaced', closed: 'netClosed', lost: 'netLost' };

async function create() {
  if (busy) return;
  const mine = ++attempt;
  setBusy(true); say(t('netOpening'));
  Save.set('name', cleanName($('on-name').value));
  const s = ctx.setup();
  const host = createHost({ name: myName(), vendor: s.vendor, settings: s, now });
  try {
    const line = await hostRoom(channel => host.attach(channel));
    if (mine !== attempt) { host.close(); line.close(); return; }
    net = { role: 'host', code: line.code, host, line, world: null };
    names = null;
    host.onChange = () => { if (net && net.host === host) drawRoom(); };
    setBusy(false); say('');
    showRoom();
  } catch (e) {
    if (mine === attempt) { setBusy(false); say(t(FAILS[e.code] || 'netUnreachable')); }
  }
}

async function join(text) {
  if (busy) return;
  const code = parseCode(text);
  if (!code) { say(t('netBadCode')); return; }
  const mine = ++attempt;
  setBusy(true); say(t('netJoining'));
  Save.set('name', cleanName($('on-name').value));
  const last = Save.get().room;
  try {
    const joined = await enter(code, last && last.code === code ? last.secret : null);
    if (mine !== attempt) { joined.guest.leave(); return; }
    net = joined; names = null;
    // the room itself shows up with its first message
  } catch (e) {
    if (mine === attempt) { setBusy(false); say(t(FAILS[e.code] || 'netUnreachable')); }
  }
}

// Connects and says hello. The answer decides what happens next, in the handlers below.
async function enter(code, secret) {
  const me = { role: 'guest', code, guest: null, line: null, mirror: null, first: true };
  me.line = await joinRoom(code, text => me.guest && me.guest.receive(text), () => me.guest && me.guest.dropped());
  me.guest = createGuest({
    channel: me.line, name: myName(), vendor: ctx.setup().vendor, resume: secret, now,
    on: {
      lobby(l) {
        if (net !== me) return;
        if (me.first) {
          me.first = false; setBusy(false); say('');
          Save.set('room', { code, secret: me.guest.secret, at: Date.now() });
          if (me.mirror && !l.playing) { me.mirror = null; ctx.leave(); }     // it ended while the line was down
          if (!me.mirror && ctx.where() !== 'results') { showRoom(); return; }
        }
        drawRoom();
      },
      start(m) {
        if (net !== me) return;
        const mirror = createMirror(m, now, thumbs => me.guest.thumbs({ n: m.match, ...thumbs }));
        if (!mirror) return;
        me.mirror = mirror;
        ctx.play(mirror.world);
        if (document.hidden) me.guest.away(true);
      },
      snap(m) { if (me.mirror) me.mirror.take(m); },
      end(m) { if (me.mirror) { me.mirror.finish(m); me.mirror = null; } },
      stop() { if (net === me && me.mirror) { me.mirror = null; ctx.leave(); showRoom(); ctx.toast(t('matchStopped')); } },
      hold(on) { if (me.mirror) me.mirror.hold(on); },
      closed(reason) { if (net === me) ended(me, reason); }
    }
  });
  me.guest.start();
  return me;
}

function ended(me, reason) {
  if (reason === 'lost' && me.guest.secret) { comeBack(me); return; }
  net = null; attempt++;
  if (reason !== 'replaced' && reason !== 'lost') Save.set('room', null);
  trouble = ENDS[reason] || 'netLost';
  if (me.mirror) ctx.leave();
  me.mirror = null;
  if (ctx.where() === 'results') return;          // the join screen says it when the results are closed
  open(me.code);
}

// The line broke: try to take the same place again. The match stays on the screen, on hold.
async function comeBack(me) {
  const mine = ++attempt, secret = me.guest.secret;
  me.away = true;
  if (me.mirror) me.mirror.hold(true);
  drawRoom();
  for (const ms of RETRY_MS) {
    await new Promise(r => setTimeout(r, ms));
    if (mine !== attempt || net !== me) return;
    try {
      const again = await enter(me.code, secret);
      if (mine !== attempt || net !== me) { again.guest.leave(); return; }
      again.mirror = me.mirror;
      net = again;
      return;
    } catch (e) { /* the next try */ }
  }
  if (mine === attempt && net === me) { me.guest.secret = null; ended(me, 'lost'); }
}

/* ------------------------------------------------------------------ */
/* the room                                                            */
/* ------------------------------------------------------------------ */

const lobby = () => (net.host ? net.host.lobby() : net.guest.lobby);

export function showRoom() {
  if (!net) { open(); return; }
  drawRoom();
  ctx.show('screen-lobby');
}

function drawRoom() {
  const l = net && lobby();
  if (!l) return;
  const s = l.settings, me = l.players.find(p => p.you) || l.players[0], hosting = !!net.host;
  const crate = s.mode === 'crate';
  $('lobby-code').textContent = net.code;
  $('lobby-code').setAttribute('aria-label', t('copyCode') + ': ' + net.code.split('').join(' '));

  // who is in: your own team first and in blue, as in the match
  const box = $('lobby-teams');
  box.textContent = '';
  box.classList.toggle('one', !crate);
  const list = (title, cls, people, size) => {
    const col = document.createElement('div');
    col.className = 'team ' + cls;
    const h = document.createElement('h3');
    h.textContent = title;
    col.append(h);
    for (let i = 0; i < size; i++) {
      const p = people[i], row = document.createElement('div');
      row.className = 'seat' + (p ? (p.you ? ' you' : '') + (p.away ? ' away' : '') : ' empty');
      row.innerHTML = p ? portraitSvg(p.vendor) : '<span class="bot"></span>';
      const who = document.createElement('span'), tag = document.createElement('small');
      who.textContent = p ? p.name : t('botSeat');
      tag.textContent = p ? (p.away ? t('awayTag') : p.you ? t('you') : p.host ? t('hostTag') : tr(getVendor(p.vendor).name)) : '';
      const txt = document.createElement('div');
      txt.append(who, tag); row.append(txt); col.append(row);
    }
    box.append(col);
  };
  const mine = l.players.filter(p => p.team === me.team), theirs = l.players.filter(p => p.team !== me.team);
  if (crate) { list(t('yourTeam'), 'a', mine, 3); list(t('rivals'), 'b', theirs, 3); } else list(t('everyone'), 'f', l.players, 8);
  $('btn-team').classList.toggle('hide', !crate);
  $('btn-team').disabled = theirs.length > 2 || l.playing;

  const strip = $('lobby-vendors');
  if (!strip.children.length) {
    for (const v of VENDORS) {
      const b = document.createElement('button');
      b.className = 'vendor-chip'; b.type = 'button'; b.dataset.vendor = v.id;
      b.innerHTML = `${portraitSvg(v.id)}<span class="vn">${v.short}</span>`;
      b.addEventListener('click', () => { ctx.sfx('ui'); pickVendor(v.id); });
      strip.append(b);
    }
  }
  for (const b of strip.children) {
    const on = b.dataset.vendor === me.vendor;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('aria-label', tr(getVendor(b.dataset.vendor).name));
  }

  $('lobby-opts').classList.toggle('hide', !hosting);
  const arenas = $('lobby-arena');
  if (hosting) {
    if (!arenas.children.length) ARENAS.forEach((a, i) => {
      const b = document.createElement('button');
      b.className = 'seg-btn'; b.type = 'button';
      b.addEventListener('click', () => { ctx.sfx('ui'); settings({ arena: i }); });
      arenas.append(b);
    });
    ARENAS.forEach((a, i) => { arenas.children[i].textContent = tr(a.short || a.name); arenas.children[i].classList.toggle('on', i === s.arena); });
    $('lobby-mode').querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('on', b.dataset.mode === s.mode));
    $('lobby-diff').querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('on', b.dataset.diff === s.diff));
  }
  const host = l.players.find(p => p.host) || me;
  $('lobby-info').classList.toggle('hide', hosting);
  $('lobby-info').textContent = `${t(crate ? 'modeCrate' : 'modeStorm')} · ${tr(ARENAS[s.arena].name)} · ${t('difficulty')}: ${t(s.diff)}`;
  $('btn-start').classList.toggle('hide', !hosting);
  $('lobby-wait').classList.toggle('hide', hosting);
  $('lobby-wait').textContent = net.away ? t('netReturning') : t(l.playing ? 'waitMatch' : 'waitHost', { name: host.name });

  const here = l.players.filter(p => !p.you).map(p => p.name);
  if (names) {
    const came = here.find(n => !names.includes(n)), went = names.find(n => !here.includes(n));
    if (here.length > names.length && came) { ctx.toast(t('cameIn', { name: came })); ctx.sfx('pickup'); }
    else if (here.length < names.length && went) ctx.toast(t('wentOut', { name: went }));
  }
  names = here;
}

function pickVendor(id) {
  ctx.setVendor(id);
  if (net.host) net.host.setMe({ vendor: id }); else net.guest.setMe({ vendor: id });
}
function settings(change) { if (net && net.host) net.host.setSettings({ ...net.host.settings(), ...Object.fromEntries(Object.entries(change).filter(e => e[1] !== undefined)) }); }
function changeTeam() {
  if (net.host) { net.host.swapTeams(); return; }
  const me = net.guest.lobby.players.find(p => p.you);
  if (me) net.guest.setMe({ team: me.team === 'A' ? 'B' : 'A' });
}

const invitation = () => `${t('inviteText', { code: net.code })}\nfeirafuriosa://join?room=${net.code}`;
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* the old way below */ }
  const a = document.createElement('textarea');
  a.value = text; a.style.cssText = 'position:fixed;opacity:0;-webkit-user-select:text;user-select:text';
  document.body.append(a); a.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { /* not allowed */ }
  a.remove();
  return ok;
}
async function invite() {
  if (window.FeiraHost && window.FeiraHost.share) { window.FeiraHost.share(invitation()); return; }
  if (navigator.share) { try { await navigator.share({ text: invitation() }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  ctx.toast(t(await copy(invitation()) ? 'inviteCopied' : 'copyFailed'));
}
async function copyCode() { ctx.toast(t(await copy(net.code) ? 'codeCopied' : 'copyFailed')); }

function leaveRoom() {
  const old = net;
  net = null; attempt++;
  if (old && old.host) { old.host.close(); setTimeout(() => old.line.close(), 600); }
  else if (old) { old.guest.leave(); Save.set('room', null); }
  $('on-code').value = '';
  ctx.show('screen-menu');
}

/* ------------------------------------------------------------------ */
/* the match                                                           */
/* ------------------------------------------------------------------ */

function begin() {
  if (!net || !net.host || net.host.playing) return;
  const s = net.host.settings();
  const world = createMatch({ people: net.host.people(), mode: s.mode, diff: s.diff, arenaIndex: s.arena });
  world.online = true;
  net.world = world;
  ctx.play(world);
  net.host.begin(world);
}

// One drawn frame of an online match, here or on the host's phone. Returns what happened.
export function frame(world, dt) {
  let events = [];
  if (net && net.world === world) {
    for (let left = dt; left > 0.0005 && !world.over; left -= 0.05) step(world, Math.min(left, 0.05));
    events = drainEvents(world);
    net.host.frame(dt, events);
    if (world.over) { net.host.finish(); net.world = null; }
  } else if (net && net.mirror && net.mirror.world === world) events = net.mirror.step(dt);
  // knocked out for good: watch somebody who is still in, a person first
  if (world.mode === 'storm' && !world.player.alive && !(world.watch && world.watch.alive)) {
    const left = world.units.filter(u => u.alive);
    world.watch = left.find(u => u.person) || left[0] || null;
  }
  return events;
}

// A line over the match, or ''.
export function note(world) {
  if (net && net.away) return t('netReturning');
  if (world.held) { const h = net && net.guest && net.guest.lobby && net.guest.lobby.players.find(p => p.host); return t('hostAway', { name: h ? h.name : '…' }); }
  if (world.mode === 'storm' && !world.player.alive && !world.over && world.player.place) return t('watching', { n: world.player.place });
  return '';
}

export const hosting = () => !!(net && net.host);

// "Leave" in the match menu: the host ends the match for everybody, a guest leaves the room.
export function leaveMatch() {
  if (net && net.host) { net.host.abort(); net.world = null; ctx.leave(); showRoom(); } else { ctx.leave(); leaveRoom(); }
}

// Another app is in front: a guest's vendor goes to a bot, a host's match waits.
export function hidden(on) {
  if (!net) return;
  if (net.world) net.host.hold(on);
  else if (net.guest) net.guest.away(on);
}

/* ------------------------------------------------------------------ */
/* the Android app                                                     */
/* ------------------------------------------------------------------ */

// "host CODE", "guest CODE" or '', so that the app knows when to keep the lines open in the background.
export const roomState = () => (net ? net.role + ' ' + net.code : '');

export function invited(text) {
  const code = parseCode(text);
  if (!code || (net && net.code === code) || !lobbySupported()) return;
  if (net || !['menu', 'setup'].includes(ctx.where())) { ctx.toast(t('inviteLater', { code }), 4000); return; }
  attempt++;
  ctx.leave();
  open(code);
}
export function back(screen) {
  if (screen === 'screen-online') { close(); return true; }
  return false;
}
