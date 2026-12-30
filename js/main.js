// Feira Furiosa — bootstrap, input, game loop.
import { setLang, t, getLang } from './i18n.js';
import { getVendor } from './vendors.js';
import * as Save from './save.js';
import * as A from './audio.js';

let UI, R, E, Online;
const state = { name: 'loading', world: null };
const keys = new Set();

const stickR = 54;
const inp = {
  move: { id: null, ox: 0, oy: 0 },
  aim: { id: null, ox: 0, oy: 0, moved: false, held: false, t0: 0 }
};

let stickL, stickR_, knobL, knobR, zoneL, zoneR;

/* ------------------------------------------------------------------ */

async function boot() {
  Save.load();
  const d = Save.get();

  try {
    [UI, R, E, Online] = await Promise.all([
      import('./ui.js'),
      import('./render3d.js'),
      import('./engine.js'),
      import('./online.js')
    ]);
  } catch (err) {
    fatal(err);
    return;
  }

  UI.cacheEls();
  setLang(d.lang || 'en');
  UI.loadSetupFromSave();
  UI.setLangBadge(getLang());
  UI.setToggle('btn-music', d.music);
  UI.setToggle('btn-sfx', d.sfx);
  UI.soundIcon(d.sfx);

  try {
    if (!R.init(document.getElementById('gl'))) throw new Error('no webgl');
  } catch (err) {
    fatal(err);
    return;
  }

  A.setMusic(d.music);
  A.setSfx(d.sfx);

  UI.buildSetup();
  UI.refreshCoins();
  syncLangButtons();

  wireDom();
  wireInput();
  Online.init({
    show(name) { UI.show(name); if (name === 'screen-menu') UI.refreshCoins(); },
    play: beginWorld, leave: leaveWorld, where: () => state.name,
    setup: () => UI.getSetup(), setVendor: id => UI.selectVendor(id), toast: UI.toast, sfx: A.sfx
  });

  state.name = 'menu';
  UI.show('screen-menu');
  Online.invited(new URLSearchParams(location.search).get('room'));
  window.__ff = {
    state, pause, startMatch, quitToMenu, setLanguage,
    // for the Android app
    back, room: Online.roomState, invite: Online.invited,
    pump(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) tick(dt); },
    forceEnd(win = true) {
      if (!state.world || state.world.over) return;
      state.world.over = true;
      state.world.result = { win, place: win ? 1 : 2, reason: 'crate' };
      finishMatch();
    }
  };
  requestAnimationFrame(frame);
}

function fatal(err) {
  console.error(err);
  const lt = document.getElementById('loading-text');
  if (lt) lt.textContent = 'This device could not start the 3D view. Try another browser or reload.';
  const kb = document.querySelector('.kicker');
  if (kb) kb.textContent = 'Feira Furiosa';
}

/* ------------------------------------------------------------------ */
/* DOM wiring                                                          */
/* ------------------------------------------------------------------ */

function wireDom() {
  const on = (id, fn) => {
    const e = document.getElementById(id);
    if (e) e.addEventListener('click', () => { A.unlock(); A.sfx('ui'); fn(); });
  };

  on('btn-play', () => { state.name = 'setup'; UI.show('screen-setup'); UI.buildSetup(); UI.refreshCoins(); });
  on('btn-setup-back', () => { state.name = 'menu'; UI.show('screen-menu'); UI.refreshCoins(); });
  on('btn-howto', () => UI.show('screen-howto'));
  on('btn-howto-close', () => UI.show(state.world ? 'screen-pause' : 'screen-menu'));
  on('btn-fight', startMatch);
  on('btn-pause', () => pause(true));
  on('btn-resume', () => pause(false));
  on('btn-restart', () => { hideOverlays(); startMatch(); });
  on('btn-quit', () => quitToMenu());
  on('btn-again', () => { if (state.world && state.world.online) { leaveWorld(); Online.showRoom(); } else startMatch(); });
  on('btn-tomenu', () => quitToMenu());

  document.getElementById('btn-sound').addEventListener('click', () => {
    const on = !A.isSfxOn();
    A.unlock();
    A.setSfx(on);
    Save.set('sfx', on);
    UI.soundIcon(on);
    if (on) A.sfx('ui');
  });

  document.getElementById('btn-music').addEventListener('click', () => {
    const on = !A.isMusicOn();
    A.unlock();
    A.setMusic(on);
    Save.set('music', on);
    UI.setToggle('btn-music', on);
    A.sfx('ui');
  });

  document.getElementById('btn-sfx').addEventListener('click', () => {
    const on = !A.isSfxOn();
    A.setSfx(on);
    Save.set('sfx', on);
    UI.setToggle('btn-sfx', on);
    UI.soundIcon(on);
  });

  document.getElementById('btn-lang-pause').addEventListener('click', () => {
    setLanguage(getLang() === 'en' ? 'pt' : 'en');
    A.sfx('ui');
  });

  document.querySelectorAll('[data-lang]').forEach(b => {
    b.addEventListener('click', () => { A.unlock(); A.sfx('ui'); setLanguage(b.dataset.lang); });
  });

  window.addEventListener('ff:buy', () => A.sfx('score'));

  // tap the 3D preview to cycle attack, super and spin flourishes
  let flourishStep = 0;
  const pvEl = document.getElementById('setup-preview');
  if (pvEl) {
    pvEl.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      if (state.name !== 'setup') return;
      A.unlock();
      const cycle = ['attack', 'super', 'spin'];
      const kind = cycle[flourishStep % cycle.length];
      flourishStep++;
      R.previewFlourish(kind);
      if (kind === 'super') A.sfx('ultra');
      else {
        const v = cfgVendor();
        A.sfx(v && kind === 'attack' ? (v.attack.sfx || 'hit') : 'uiBig');
      }
    });
  }

  // super button
  const sb = document.getElementById('super-btn');
  sb.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    useSuper();
  });

  window.addEventListener('resize', () => { UI.invalidatePreviewRect(); R.resize(); });
  window.addEventListener('orientationchange', () => setTimeout(() => { UI.invalidatePreviewRect(); R.resize(); }, 250));

  document.addEventListener('visibilitychange', () => {
    // an online match does not stop: online.js puts it on hold or hands this vendor to a bot
    if (document.hidden && state.name === 'playing') { if (state.world.online) clearInput(); else pause(true); }
    Online.hidden(document.hidden);
    A.setBackground(!!document.hidden);
  });
}

function syncLangButtons() {
  document.querySelectorAll('[data-lang]').forEach(b =>
    b.classList.toggle('on', b.dataset.lang === getLang()));
}

function setLanguage(lang) {
  Save.set('lang', lang);
  setLang(lang);
  UI.setLangBadge(lang);
  UI.buildSetup();
  UI.syncSetup();
  UI.refreshCoins();
  syncLangButtons();
}

/* ------------------------------------------------------------------ */
/* touch input                                                         */
/* ------------------------------------------------------------------ */

function setStick(el, x, y, active) {
  if (!active) {
    el.style.cssText = '';
    el.classList.remove('on');
    return;
  }
  el.classList.add('on');
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  el.style.right = 'auto';
  el.style.bottom = 'auto';
  el.style.transform = 'translate(-50%,-50%)';
}

function wireInput() {
  zoneL = document.getElementById('zoneL');
  zoneR = document.getElementById('zoneR');
  stickL = document.getElementById('stickL');
  stickR_ = document.getElementById('stickR');
  knobL = stickL.querySelector('.knob');
  knobR = stickR_.querySelector('.knob');

  zoneL.addEventListener('pointerdown', e => {
    if (state.name !== 'playing' || !state.world) return;
    if (inp.move.id !== null) return;
    e.preventDefault();
    A.unlock();
    inp.move.id = e.pointerId;
    inp.move.ox = e.clientX;
    inp.move.oy = e.clientY;
    try { zoneL.setPointerCapture(e.pointerId); } catch (err) {}
    const r = zoneL.getBoundingClientRect();
    setStick(stickL, e.clientX - r.left, e.clientY - r.top, true);
    knobL.style.transform = 'translate(-50%,-50%)';
  });

  zoneL.addEventListener('pointermove', e => {
    if (inp.move.id !== e.pointerId || !state.world) return;
    const dx = e.clientX - inp.move.ox, dy = e.clientY - inp.move.oy;
    const d = Math.hypot(dx, dy);
    const k = d > stickR ? stickR / d : 1;
    knobL.style.transform = `translate(-50%,-50%) translate(${(dx * k).toFixed(1)}px, ${(dy * k).toFixed(1)}px)`;
    // instant answer: tiny deadzone and full speed within ~43 px of thumb travel
    if (d < 4) { state.world.input.mx = 0; state.world.input.mz = 0; return; }
    const mag = Math.pow(Math.min(1, Math.max(0, (d - 3) / 40)), 0.85);
    state.world.input.mx = (dx / d) * mag;
    state.world.input.mz = (dy / d) * mag;
  });

  const endMove = e => {
    if (inp.move.id !== e.pointerId) return;
    inp.move.id = null;
    setStick(stickL, 0, 0, false);
    if (state.world) { state.world.input.mx = 0; state.world.input.mz = 0; }
  };
  zoneL.addEventListener('pointerup', endMove);
  zoneL.addEventListener('pointercancel', endMove);

  zoneR.addEventListener('pointerdown', e => {
    if (state.name !== 'playing' || !state.world) return;
    if (inp.aim.id !== null) return;
    e.preventDefault();
    A.unlock();
    inp.aim.id = e.pointerId;
    inp.aim.ox = e.clientX;
    inp.aim.oy = e.clientY;
    inp.aim.moved = false;
    inp.aim.held = true;
    inp.aim.t0 = performance.now();
    // do NOT fire on press: a press may turn into a manual drag-aim
    state.world.input.aiming = false;
    try { zoneR.setPointerCapture(e.pointerId); } catch (err) {}
    const r = zoneR.getBoundingClientRect();
    setStick(stickR_, e.clientX - r.left, e.clientY - r.top, true);
    knobR.style.transform = 'translate(-50%,-50%)';
  });

  zoneR.addEventListener('pointermove', e => {
    if (inp.aim.id !== e.pointerId || !state.world) return;
    const dx = e.clientX - inp.aim.ox, dy = e.clientY - inp.aim.oy;
    const d = Math.hypot(dx, dy);
    if (d > 12) inp.aim.moved = true;
    const k = d > stickR ? stickR / d : 1;
    knobR.style.transform = `translate(-50%,-50%) translate(${(dx * k).toFixed(1)}px, ${(dy * k).toFixed(1)}px)`;
    if (inp.aim.moved && d > 0.001) {
      state.world.input.ax = dx / d;
      state.world.input.az = dy / d;
      state.world.input.aiming = true;
    }
  });

  const endAim = e => {
    if (inp.aim.id !== e.pointerId) return;
    const isTap = e.type === 'pointerup' && !inp.aim.moved && (performance.now() - inp.aim.t0 < 260);
    inp.aim.id = null;
    inp.aim.held = false;
    inp.aim.moved = false;
    setStick(stickR_, 0, 0, false);
    if (!state.world) return;
    state.world.input.aiming = false;
    if (isTap && state.name === 'playing') state.world.input.fire = true;
  };
  zoneR.addEventListener('pointerup', endAim);
  zoneR.addEventListener('pointercancel', endAim);

  window.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();
    keys.add(k);
    if (k === ' ' || k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright') e.preventDefault();
    if (state.name !== 'playing') return;
    if (k === ' ') useSuper();
    if (k === 'f' || k === 'enter') fireOnce();
  });
  window.addEventListener('keyup', e => {
    keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase());
  });
  window.addEventListener('blur', () => keys.clear());
}

function fireOnce() {
  if (!state.world) return;
  state.world.input.fire = true;
}
function useSuper() {
  if (state.name !== 'playing' || !state.world) return;
  const p = state.world.player;
  if (p && p.alive) state.world.input.sup = true;
}

function cfgVendor() {
  return getVendor(UI.getSetup().vendor);
}

function clearInput() {
  keys.clear();
  inp.move.id = null;
  inp.aim.id = null;
  inp.aim.held = false;
  inp.aim.moved = false;
  if (stickL) setStick(stickL, 0, 0, false);
  if (stickR_) setStick(stickR_, 0, 0, false);
  if (state.world) {
    const i = state.world.input;
    i.mx = i.mz = 0; i.aiming = false; i.fire = false; i.sup = false;
  }
}

/* ------------------------------------------------------------------ */
/* match flow                                                          */
/* ------------------------------------------------------------------ */

function startMatch() {
  const cfg = UI.getSetup();
  beginWorld(E.createMatch({
    vendorId: cfg.vendor,
    mode: cfg.mode,
    diff: cfg.diff,
    arenaIndex: cfg.arena,
    mods: Save.modsFor(cfg.vendor)
  }));
}

// Puts a match on the screen: a local one, one that this phone hosts, or the picture of somebody else's.
function beginWorld(world) {
  clearInput();
  hitStop = 0; hitStopCd = 0;
  state.world = world;
  state.name = 'playing';
  R.resetShake();
  UI.initBars(world);
  UI.note('');
  UI.onlineLabels(!!world.online, Online.hosting());
  UI.setRain(world.mode === 'storm');
  UI.show(null);
  A.unlock();
  A.setIntensity(0.25);
  A.sfx('uiBig');
}

function hideOverlays() {
  UI.hideAll();
}

function pause(p) {
  if (p) {
    if (state.name !== 'playing') return;
    state.name = 'paused';
    clearInput();
    A.setIntensity(0.1);
    UI.show('screen-pause');
  } else {
    if (state.name !== 'paused') return;
    state.name = 'playing';
    UI.hideAll();
    UI.show(null);
    lastFrame = performance.now();
  }
}

function quitToMenu() {
  if (state.world && state.world.online && !state.world.over) { Online.leaveMatch(); return; }
  leaveWorld();
  UI.buildSetup();
  UI.show('screen-menu');
}

function leaveWorld() {
  state.world = null;
  state.name = 'menu';
  hitStop = 0;
  A.setIntensity(0.12);
  R.dispose();
  UI.setRain(false);
  UI.refreshCoins();
}

// Android's Back, offered to the game first. Returns true when it was used.
function back() {
  const screen = UI.currentScreen();
  if (state.name === 'playing') pause(true);
  else if (screen === 'screen-howto') UI.show(state.world ? 'screen-pause' : 'screen-menu');
  else if (state.name === 'paused') pause(false);
  else if (state.name === 'setup') { state.name = 'menu'; UI.show('screen-menu'); UI.refreshCoins(); }
  else return Online.back(screen);
  return true;
}

function coinsFor(world, res) {
  const mul = { easy: 0.8, normal: 1, hard: 1.4 }[world.diffName] || 1;
  let base;
  if (world.mode === 'crate') {
    base = res.win ? 55 + world.score.A * 12 : 22 + world.score.A * 7;
    if (res.place === 0) base = 30;
  } else {
    const table = [0, 90, 60, 45, 32, 26, 22, 18, 14];
    base = table[res.place] || 14;
  }
  return Math.round(base * mul);
}

function finishMatch() {
  const world = state.world;
  if (!world || !world.over) return;
  const res = world.result;
  const coins = coinsFor(world, res);
  Save.addCoins(coins);
  Save.set('matches', (Save.get().matches || 0) + 1);
  if (res.win) Save.set('wins', (Save.get().wins || 0) + 1);
  state.name = 'results';
  clearInput();
  hitStop = 0;
  A.setIntensity(0.18);
  A.sfx(res.win ? 'win' : 'lose');
  UI.setRain(false);
  R.setOutcome(res.win ? 'win' : 'lose');
  UI.showResults(world, res, coins);
}

/* ------------------------------------------------------------------ */
/* loop                                                                */
/* ------------------------------------------------------------------ */

let lastFrame = performance.now();
let clock = 0;
let hitStop = 0, hitStopCd = 0, keyWalk = false;
let reducedMotionFlag = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

function triggerHitStop(sec, force) {
  if (reducedMotionFlag) return;
  if (force || hitStopCd <= 0) {
    hitStop = Math.max(hitStop, sec);
    hitStopCd = 0.12;
  }
}

function updateMusicIntensity(world) {
  if (world.mode === 'crate') {
    const left = Math.max(0, 150 - world.time);
    let v = 0.24 + Math.min(1, Math.max(0, (55 - left) / 55)) * 0.62;
    if (Math.max(world.score.A, world.score.B) >= 2) v = Math.max(v, 0.78);
    if (Math.abs(world.score.A - world.score.B) <= 1 && left < 45) v += 0.12;
    A.setIntensity(Math.min(1, v));
  } else if (world.storm) {
    const s = world.storm;
    const prog = Math.min(1, Math.max(0, 1 - (s.r - s.endR) / (s.startR - s.endR)));
    const alive = world.units.filter(u => u.alive).length;
    const few = (8 - alive) / 8;
    A.setIntensity(Math.min(1, 0.22 + prog * 0.55 + few * 0.3));
  }
}

let perfAcc = 0, perfN = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = (now - lastFrame) / 1000;
  const dt = Math.min(0.05, Math.max(0.0005, rawDt));
  lastFrame = now;

  // adaptive resolution keeps frame rates smooth on modest phones
  if (rawDt > 0 && rawDt < 0.5) {
    perfAcc += rawDt; perfN++;
    if (perfN >= 20) {
      const avg = perfAcc / perfN;
      perfAcc = 0; perfN = 0;
      const dpr = R.getDPR();
      if (avg > 0.042 && dpr > 0.66) R.setDPR(Math.max(0.65, dpr - 0.2));
      else if (avg < 0.019 && dpr < 1.5) R.setDPR(Math.min(1.5, dpr + 0.1));
    }
  }
  tick(dt, Math.min(0.25, Math.max(dt, rawDt)));
}

// `real` is the time that passed: an online match keeps to it, however slowly this phone draws.
function tick(dt, real = dt) {
  clock += dt;

  if (state.name === 'menu' || state.name === 'loading') {
    R.renderMenu(clock, dt);
    return;
  }

  if (state.name === 'setup') {
    R.renderPreview(UI.getSetup().vendor, UI.previewRect(), clock, dt);
    return;
  }

  const world = state.world;
  if (!world) { R.clearFrame(); return; }

  // an online match goes on behind the menu
  const live = state.name === 'playing' || (state.name === 'paused' && world.online);
  if (live) {
    hitStopCd = Math.max(0, hitStopCd - dt);
    if (hitStop > 0 && !world.online) {
      // short hit stop: freeze combat simulation, keep sparks & camera shake alive
      hitStop = Math.max(0, hitStop - dt);
    } else {
      // holding right thumb still > 0.26s = auto-fire; quick tap fires once on release; drag aims manually
      if (inp.aim.held && !inp.aim.moved && performance.now() - inp.aim.t0 > 260) world.input.fire = true;

      // keyboard movement when no thumb is on the stick
      if (inp.move.id === null && state.name === 'playing') {
        let kx = 0, kz = 0;
        if (keys.has('a') || keys.has('arrowleft')) kx -= 1;
        if (keys.has('d') || keys.has('arrowright')) kx += 1;
        if (keys.has('w') || keys.has('arrowup')) kz -= 1;
        if (keys.has('s') || keys.has('arrowdown')) kz += 1;
        if (kx || kz) {
          const l = Math.hypot(kx, kz);
          world.input.mx = kx / l;
          world.input.mz = kz / l;
          keyWalk = true;
        } else if (keyWalk) {
          world.input.mx = world.input.mz = 0;
          keyWalk = false;
        }
      }

      if (!world.online) E.step(world, dt);
      handleEvents(world, world.online ? Online.frame(world, real) : E.drainEvents(world));
      if (world.online) UI.note(Online.note(world));
      if (world.over) finishMatch();
      updateMusicIntensity(world);
      UI.hud(world);
    }
  }

  R.renderGame(world, live || state.name === 'results' ? dt : 0, clock);
  UI.syncBars(world);
  UI.syncArrow(world);
  UI.tickDamageNumbers(live || state.name === 'results' ? dt : 0);
}

function handleEvents(world, events) {
  const findU = id => world.units.find(u => u.id === id);
  const pid = world.player ? world.player.id : -1;
  for (const ev of events) {
    switch (ev.type) {
      case 'windup': {
        const p = world.player;
        if (p && Math.hypot(ev.x - p.x, ev.z - p.z) < 14) {
          A.sfx('windup', { v: ev.id === pid || ev.super ? 1 : 0.5 });
        }
        break;
      }
      case 'shot': {
        A.sfx(ev.sfx || 'hit', { v: 0.9 });
        const u = findU(ev.id);
        if (u && u.v.attack.type !== 'melee') {
          const a = u.aimAngle || 0;
          const mx = u.x + Math.sin(a) * 1.15, mz = u.z + Math.cos(a) * 1.15;
          if (u.v.id === 'robo') R.addBurstTheme(mx, mz, 'juice');
          else if (u.v.id === 'coco') R.addSparks(mx, mz, 3, 0xe8d2a8, 2.2, 0.5);
          else if (u.v.id === 'rosa') R.addBurstTheme(mx, mz, 'leaf');
          else if (u.v.id === 'pipa') R.addSparks(mx, mz, 3, 0xffd23f, 3, 1.1);
        }
        break;
      }
      case 'hit': {
        UI.damageNumber(ev);
        if (!ev.silent) {
          A.sfx('hit', { v: ev.big ? 1 : 0.75 });
          R.addSparks(ev.x, ev.z, ev.big ? 8 : 4, 0xfff0b8, ev.big ? 5 : 4, 1.1);
          if (ev.id === pid) { UI.hurtFlash(); R.addShake(0.18); triggerHitStop(0.032, false); }
          else if (ev.srcId === pid) triggerHitStop(ev.big ? 0.048 : 0.022, false);
          if (ev.big) R.addShake(0.14);
        }
        break;
      }
      case 'heal':
        UI.healNumber(ev);
        A.sfx('heal', { v: 0.5 });
        break;
      case 'stallHit':
        A.sfx('woodHit');
        R.addFruitPlanks(ev.x, ev.z, false);
        break;
      case 'kill': {
        A.sfx('kill');
        R.addSparks(ev.x, ev.z, 14, 0xffc531, 7, 0.9);
        R.addConfetti(ev.x, ev.z, 22);
        R.addRing(ev.x, ev.z, 0.4, 2.6, 0.45, 0xe8452c);
        R.addShake(0.35);
        if (ev.by === pid || ev.id === pid) triggerHitStop(0.065, true);
        break;
      }
      case 'break': {
        const pl = world.player;
        A.sfx('break');
        R.addFruitPlanks(ev.x, ev.z, true);
        R.addRing(ev.x, ev.z, 0.4, 2.6, 0.4, 0xd8b078);
        R.addShake(0.3);
        if (pl && Math.hypot(ev.x - pl.x, ev.z - pl.z) < 10) triggerHitStop(0.035, false);
        break;
      }
      case 'pickup':
        A.sfx('pickup');
        R.addRing(ev.x, ev.z, 0.3, 1.8, 0.35, 0xffc531);
        R.addSparks(ev.x, ev.z, 8, 0xffe27a, 3.5, 0.6);
        break;
      case 'drop':
        A.sfx('woodHit', { v: 1.2 });
        R.addRing(ev.x, ev.z, 0.3, 2.0, 0.35, 0xffc531);
        R.addSparks(ev.x, ev.z, 12, 0xffd85e, 5, 1.0);
        R.addShake(0.16);
        break;
      case 'pass':
        A.sfx('pass');
        R.addRing(ev.x, ev.z, 0.4, 1.6, 0.3, 0xffc531);
        break;
      case 'crateLand':
        A.sfx('crateLand');
        R.addRing(ev.x, ev.z, 0.3, 1.5, 0.3, 0xffd23f);
        break;
      case 'dustTrail':
        R.addSparks(ev.x, ev.z, 2, 0xd8b078, 2.2, 0.25);
        break;
      case 'score': {
        A.sfx('score');
        const d = world.arena.drops[ev.team] || { x: 0, z: 0 };
        R.addConfetti(d.x, d.z, 65);
        R.addRing(d.x, d.z, 0.5, 4.2, 0.65, ev.team === 'A' ? 0x22b8f0 : 0xff4a2b);
        R.addShake(0.35);
        break;
      }
      case 'round':
        A.sfx('uiBig');
        if (typeof ev.x === 'number') {
          R.addRing(ev.x, ev.z, 0.4, 3.2, 0.7, 0xffc531);
          R.addConfetti(ev.x, ev.z, 18);
        }
        break;
      case 'swing': {
        const u = findU(ev.id);
        const wok = u && u.v.id === 'pastel';
        R.addSwing(ev.x, ev.z, ev.angle, ev.range, ev.arc, wok ? 0xff9a2e : 0xfff0c8);
        if (wok) R.addBurstTheme(ev.x + Math.sin(ev.angle) * 1.4, ev.z + Math.cos(ev.angle) * 1.4, 'oil');
        break;
      }
      case 'burst': {
        const u = findU(ev.id);
        const wind = u && u.v.id === 'pipa';
        if (ev.windOnly) {
          R.addRing(ev.x, ev.z, 0.5, ev.radius, 0.4, 0x8ef2ff);
        } else {
          R.addRing(ev.x, ev.z, 0.6, ev.radius, 0.42, wind ? 0x8ef2e6 : 0xffb347);
        }
        break;
      }
      case 'bloom':
        R.addRing(ev.x, ev.z, 0.3, ev.r, 0.4, 0x4ec46b);
        R.addBurstTheme(ev.x, ev.z, 'leaf');
        A.sfx('splash');
        break;
      case 'geyser':
        R.addSuperBurst('geyser', ev.x, ev.z, 0);
        break;
      case 'thornRing':
        R.addRing(ev.x, ev.z, ev.ring * 0.8, ev.ring * 1.15, 0.5, 0x4ec46b);
        break;
      case 'super': {
        A.sfx('super', { kind: ev.kind });
        R.addSuperBurst(ev.kind || 'coco', ev.x, ev.z, ev.angle || 0);
        R.addShake(0.28);
        if (ev.id === pid) triggerHitStop(0.05, true);
        break;
      }
      case 'parry':
        A.sfx('parry');
        R.addSparks(ev.x, ev.z, 8, 0xffffff, 5, 1.2);
        R.addRing(ev.x, ev.z, 0.3, 1.3, 0.25, 0x8ef4ff);
        break;
      case 'ready':
        if (ev.id !== pid) break;
        A.sfx('ready');
        if (world.player) R.addRing(world.player.x, world.player.z, 0.4, 1.8, 0.4, 0xffc531);
        break;
      case 'tick':
        A.sfx('thud', { v: 0.5 });
        R.addSparks(ev.x, ev.z, 3, 0xe8d2a8, 3, 0.4);
        break;
      case 'catch':
        A.sfx('ui', { v: 0.6 });
        break;
      case 'spawn':
        R.addRing(ev.x, ev.z, 0.2, 1.5, 0.4, 0xffc531);
        break;
    }
  }
}

/* ------------------------------------------------------------------ */

boot();
