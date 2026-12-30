// Feira Furiosa — screens, HUD and the vendor/shop panel.
import { t, tr, getLang } from './i18n.js';
import { VENDORS, getVendor, portraitSvg } from './vendors.js';
import { ARENAS } from './arenas.js';
import { CRATE_TIME, STORM_SHRINK, CARRY_CHANNEL } from './engine.js';
import * as Save from './save.js';
import * as R from './render3d.js';

const $ = id => document.getElementById(id);

const el = {};
let setup = { vendor: 'coco', mode: 'crate', diff: 'normal', arena: 0 };
const barEls = new Map();
let hudCache = { ammo: -1, max: -1, mode: '' };

export function cacheEls() {
  ['screen-loading', 'screen-menu', 'screen-setup', 'screen-pause', 'screen-results', 'screen-howto',
    'hud', 'bars', 'zones', 'super-btn', 'super-arc', 'super-label', 'hud-mode', 'hud-score', 'ammo',
    'hud-hint', 'menu-coins', 'setup-coins', 'vendor-role', 'vendor-name', 'vendor-strip',
    'vendor-stats', 'ab-attack', 'ab-super', 'ab-passive', 'upgrades', 'seg-mode', 'seg-diff',
    'seg-arena', 'mode-desc', 'arena-desc', 'btn-fight', 'setup-preview', 'res-kicker', 'res-title',
    'res-line', 'res-coins', 'toast', 'rain', 'btn-music', 'btn-sfx', 'btn-lang-pause', 'loading-text', 'crate-arrow',
    'self-icon', 'self-hp-fill', 'self-hp-num', 'ab-attack-ic', 'res-stamp',
    'crate-prog', 'crate-prog-label', 'crate-prog-fill', 'respawn-box', 'respawn-num', 'respawn-txt',
    'storm-warn', 'storm-warn-txt', 'arrow-rot', 'arrow-lbl', 'hud-note', 'screen-online', 'screen-lobby',
    'pause-title', 'btn-restart', 'btn-quit', 'btn-again', 'btn-tomenu',
    'res-ko', 'res-time', 'res-extra', 'res-extra-lbl', 'res-total'
  ].forEach(id => { el[id] = $(id); });
}

/* ---------------- screens ---------------- */

const SCREENS = ['screen-loading', 'screen-menu', 'screen-setup', 'screen-pause', 'screen-results', 'screen-howto', 'screen-online', 'screen-lobby'];
let screen = null;
export const currentScreen = () => screen;

export function show(name) {
  screen = name;
  for (const s of SCREENS) el[s].classList.toggle('show', s === name);
  if (name === 'screen-setup') rectCache = null;
  const playing = name === null;
  el.hud.classList.toggle('hide', !playing);
  el.zones.classList.toggle('on', playing);
  el['super-btn'].classList.toggle('hide', !playing);
  el.bars.classList.toggle('hide', !playing);
}
export function hideAll() {
  for (const s of SCREENS) el[s].classList.remove('show');
}

export function setLoadingText(msg) { el['loading-text'].textContent = msg; }

export function toast(msg, ms = 1600) {
  el.toast.textContent = msg;
  el.toast.classList.remove('hide');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.toast.classList.add('hide'), ms);
}

/* ---------------- setup screen ---------------- */

export function getSetup() { return setup; }
export function loadSetupFromSave() {
  const d = Save.get();
  setup.vendor = d.vendor || 'coco';
  setup.mode = d.mode || 'crate';
  setup.diff = d.diff || 'normal';
  setup.arena = d.arena || 0;
}

export function refreshCoins() {
  const c = Save.get().coins;
  el['menu-coins'].textContent = c;
  el['setup-coins'].textContent = c;
}

export function buildSetup() {
  // vendor strip
  el['vendor-strip'].innerHTML = '';
  for (const v of VENDORS) {
    const b = document.createElement('button');
    b.className = 'vendor-chip';
    b.type = 'button';
    b.dataset.vendor = v.id;
    b.setAttribute('role', 'tab');
    b.title = tr(v.name);
    b.setAttribute('aria-label', tr(v.name));
    b.innerHTML = `${portraitSvg(v.id)}<span class="vn">${v.short}</span>`;
    b.addEventListener('click', () => selectVendor(v.id));
    el['vendor-strip'].appendChild(b);
  }
  // arena segment
  el['seg-arena'].innerHTML = '';
  ARENAS.forEach((a, i) => {
    const b = document.createElement('button');
    b.className = 'seg-btn';
    b.type = 'button';
    b.dataset.arena = String(i);
    b.textContent = tr(a.short || a.name);
    b.addEventListener('click', () => {
      setup.arena = i;
      Save.set('arena', i);
      syncSetup();
    });
    el['seg-arena'].appendChild(b);
  });
  // mode
  el['seg-mode'].querySelectorAll('.seg-btn').forEach(b => {
    b.addEventListener('click', () => {
      setup.mode = b.dataset.mode;
      Save.set('mode', setup.mode);
      syncSetup();
    });
  });
  // difficulty
  el['seg-diff'].querySelectorAll('.seg-btn').forEach(b => {
    b.addEventListener('click', () => {
      setup.diff = b.dataset.diff;
      Save.set('diff', setup.diff);
      syncSetup();
    });
  });
  syncSetup();
}

export function selectVendor(id) {
  setup.vendor = id;
  Save.set('vendor', id);
  syncSetup();
}

export function syncSetup() {
  const v = getVendor(setup.vendor);
  el['vendor-name'].textContent = tr(v.name);
  el['vendor-role'].textContent = tr(v.role);
  el['ab-attack'].textContent = tr(v.desc.attack);
  el['ab-super'].textContent = tr(v.desc.super);
  el['ab-passive'].textContent = tr(v.desc.passive);
  if (el['ab-attack-ic']) {
    el['ab-attack-ic'].innerHTML = `<svg class="ic"><use href="#w-${v.id}"/></svg>`;
  }

  el['vendor-strip'].querySelectorAll('.vendor-chip').forEach(b => {
    const on = b.dataset.vendor === setup.vendor;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });

  // stats include purchased upgrades so buying visibly improves the card numbers
  const u = Save.upgradesOf(setup.vendor);
  const mods = Save.modsFor(setup.vendor);
  const atk = v.attack.damage * (v.attack.pellets || 1) * mods.dmg;
  const hpV = v.hp * mods.hp;
  const rows = [
    [t('statHp'), '#i-heart', hpV, 245, String(Math.round(hpV)), u.hp > 0],
    [t('statSpeed'), '#i-boot', v.speed * mods.speed, 6.8, (v.speed * mods.speed).toFixed(2).replace(/0$/, ''), u.speed > 0],
    [t('statAtk'), '#i-fist', atk, 50, (Math.round(atk * 10) / 10).toString(), u.dmg > 0]
  ];
  el['vendor-stats'].innerHTML = rows.map(([label, ic, val, max, out, up]) =>
    `<div class="stat"><span class="lbl"><svg class="ic"><use href="${ic}"/></svg>${label}</span>
      <span class="track"><i style="width:${Math.min(100, (val / max) * 100).toFixed(0)}%"></i></span>
      <span class="val${up ? ' up' : ''}">${out}</span></div>`
  ).join('');

  // upgrades
  const tracks = [
    ['hp', t('upHp'), `+${u.hp * 12}%`],
    ['speed', t('upSpeed'), `+${u.speed * 6}%`],
    ['dmg', t('upPower'), `+${u.dmg * 9}%`]
  ];
  el['upgrades'].innerHTML = tracks.map(([key, name, bonus]) => {
    const lvl = u[key];
    const maxed = lvl >= Save.UP_MAX;
    const cost = maxed ? 0 : Save.UP_COST[lvl];
    const pips = [0, 1, 2].map(i => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('');
    return `<div class="up">
      <div class="uinfo">
        <div class="uname">${name}<span class="lvl-tag">${t('lvl', { n: lvl })}/${Save.UP_MAX}</span><span class="bonus">${bonus}</span></div>
        <div class="pips">${pips}</div>
      </div>
      <button class="buy" data-track="${key}" ${maxed ? 'disabled' : ''}>
        ${maxed ? t('maxed') : `<svg class="ic"><use href="#i-coin"/></svg>${cost}`}
      </button>
    </div>`;
  }).join('');
  el['upgrades'].querySelectorAll('.buy').forEach(b => {
    b.addEventListener('click', () => {
      const ok = Save.buyUpgrade(setup.vendor, b.dataset.track);
      if (ok) {
        refreshCoins();
        syncSetup();
        const names = { hp: t('upHp'), speed: t('upSpeed'), dmg: t('upPower') };
        toast(t('bought', { name: names[b.dataset.track] }));
        window.dispatchEvent(new CustomEvent('ff:buy'));
      } else {
        toast(t('notEnough'));
      }
    });
  });

  // segments
  el['seg-mode'].querySelectorAll('.seg-btn').forEach(b =>
    b.classList.toggle('on', b.dataset.mode === setup.mode));
  el['seg-diff'].querySelectorAll('.seg-btn').forEach(b =>
    b.classList.toggle('on', b.dataset.diff === setup.diff));
  el['seg-arena'].querySelectorAll('.seg-btn').forEach(b =>
    b.classList.toggle('on', b.dataset.arena === String(setup.arena)));

  el['mode-desc'].textContent = setup.mode === 'crate' ? t('modeCrateDesc') : t('modeStormDesc');
  const ar = ARENAS[setup.arena];
  el['arena-desc'].textContent = tr(ar.name) + ' — ' + tr(ar.blurb);
}

let rectCache = null;
export function invalidatePreviewRect() { rectCache = null; }
export function previewRect() {
  if (!rectCache) {
    const r = el['setup-preview'].getBoundingClientRect();
    rectCache = { x: r.left, y: window.innerHeight - r.bottom, w: r.width, h: r.height };
  }
  return rectCache;
}

/* ---------------- in-match HUD ---------------- */

function setTxt(node, txt) { if (node && node.textContent !== txt) node.textContent = txt; }

export function initBars(world) {
  initDamageNumbers(world);
  el.bars.innerHTML = '';
  barEls.clear();
  for (const u of world.units) {
    const d = document.createElement('div');
    d.className = 'ubar' + (u.isPlayer ? ' me' : (u.team === 'A' ? '' : ' b') + (u.person ? ' person' : ''));
    d.innerHTML = `<span class="nm"></span><span class="fill"><i></i></span>`;
    el.bars.appendChild(d);
    barEls.set(u.id, { root: d, fill: d.querySelector('i'), nm: d.querySelector('.nm'), lastW: -1, lastX: null, lastY: null, lastLead: -1, lastNm: '', lastDisp: '' });
  }
  hudCache = { pips: [], lastScoreMode: '', scA: null, scB: null, scTm: null, hpW: '', hpBg: '', supOff: '', supAria: '', modeTxt: '' };
  el['hud-score'].innerHTML = '';
  const mk = (cls, txt) => {
    const s = document.createElement('span');
    s.className = cls; s.textContent = txt;
    el['hud-score'].appendChild(s);
    return s;
  };
  if (world.mode === 'crate') {
    hudCache.scA = mk('sc a', '0');
    hudCache.scTm = mk('tm', '150s');
    hudCache.scB = mk('sc b', '0');
  } else {
    hudCache.scA = mk('sc', '8');
    hudCache.scTm = mk('tm', t('alive'));
  }

  el.ammo.innerHTML = '';
  const pv = world.player.v;
  const max = pv.attack.ammo;
  if (el['self-icon']) el['self-icon'].innerHTML = `<svg><use href="#w-${pv.id}"/></svg>`;
  for (let i = 0; i < max; i++) {
    const p = document.createElement('span');
    p.className = 'pip';
    p.innerHTML = `<svg class="ic"><use href="#w-${pv.id}"/></svg>`;
    el.ammo.appendChild(p);
  }
  hudCache.pips = Array.from(el.ammo.children);
  if (el['crate-prog']) el['crate-prog'].classList.add('hide');
  if (el['respawn-box']) el['respawn-box'].classList.add('hide');
  if (el['storm-warn']) el['storm-warn'].classList.add('hide');
  if (el['crate-arrow']) el['crate-arrow'].classList.add('hide');
  el['hud-hint'].textContent = t('hintAim');
  el['hud-hint'].classList.add('on');
  clearTimeout(initBars._hintT);
  initBars._hintT = setTimeout(() => el['hud-hint'].classList.remove('on'), 3200);
}

export function hud(world) {
  const p = world.player;
  if (!p) return;

  const isHidden = !!(p.hidden && p.alive);
  if (el['hud-mode'].classList.contains('hidden-on') !== isHidden) {
    el['hud-mode'].classList.toggle('hidden-on', isHidden);
  }
  if (world.mode === 'crate') {
    const left = Math.max(0, Math.ceil(CRATE_TIME - world.time));
    setTxt(el['hud-mode'], isHidden ? t('hiddenTag') : t('modeTagCrate'));
    setTxt(hudCache.scA, String(world.score.A));
    setTxt(hudCache.scTm, `${left}s`);
    setTxt(hudCache.scB, String(world.score.B));
  } else {
    const alive = world.units.filter(u => u.alive).length;
    setTxt(el['hud-mode'], isHidden ? t('hiddenTag') : t('modeTagStorm'));
    setTxt(hudCache.scA, String(alive));
    setTxt(hudCache.scTm, `${t('alive')} · ${Math.max(0, Math.ceil(STORM_SHRINK - world.time))}s`);
  }

  // respawn countdown banner
  if (el['respawn-box']) {
    const showRs = !p.alive && world.mode === 'crate' && !world.over;
    el['respawn-box'].classList.toggle('hide', !showRs);
    if (showRs) {
      setTxt(el['respawn-num'], String(Math.max(1, Math.ceil(p.respawn))));
      setTxt(el['respawn-txt'], t('respawnTxt'));
    }
  }

  // crate delivery / contest bar
  if (el['crate-prog']) {
    const c = world.crate;
    const showCp = world.mode === 'crate' && !!c && p.alive && (c.channel > 0.03 || c.contested);
    el['crate-prog'].classList.toggle('hide', !showCp);
    if (showCp) {
      const cont = !!c.contested;
      if (el['crate-prog'].classList.contains('contested') !== cont) el['crate-prog'].classList.toggle('contested', cont);
      const label = cont ? t('contestedTag') : (c.carrier === p ? t('deliveringTag') : t('defendTag'));
      setTxt(el['crate-prog-label'], label);
      const w = Math.round(Math.min(1, Math.max(0, c.channel / CARRY_CHANNEL)) * 100) + '%';
      if (el['crate-prog-fill'].style.width !== w) el['crate-prog-fill'].style.width = w;
    }
  }

  // storm outside-ring warning
  if (el['storm-warn']) {
    const showSw = world.mode === 'storm' && p.alive && world.storm && Math.hypot(p.x, p.z) > world.storm.r - 0.25;
    el['storm-warn'].classList.toggle('hide', !showSw);
    if (showSw) setTxt(el['storm-warn-txt'], t('stormWarn'));
  }

  // own health bar in the bottom cluster (only DOM writes on change)
  if (el['self-hp-fill']) {
    const pct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
    const w = Math.round(pct) + '%', bg = pct < 30 ? '#f2442a' : '#ffc531';
    if (hudCache.hpW !== w) { el['self-hp-fill'].style.width = w; hudCache.hpW = w; }
    if (hudCache.hpBg !== bg) { el['self-hp-fill'].style.background = bg; hudCache.hpBg = bg; }
    setTxt(el['self-hp-num'], String(Math.max(0, Math.ceil(p.hp))));
  }

  const pips = hudCache.pips;
  if (pips) {
    const frac = p.reloadT > 0 ? 1 : 0;
    for (let i = 0; i < pips.length; i++) {
      const cls = i < p.ammo ? 'pip on' : (i === p.ammo && frac ? 'pip charging' : 'pip');
      if (pips[i].className !== cls) pips[i].className = cls;
    }
  }

  const circleLen = 276.46;
  const off = Math.round(circleLen * (1 - Math.min(100, p.superCharge) / 100) * 10) / 10;
  if (hudCache.supOff !== off) { el['super-arc'].style.strokeDashoffset = String(off); hudCache.supOff = off; }
  const ready = p.superCharge >= 100;
  if (el['super-btn'].classList.contains('ready') !== ready) el['super-btn'].classList.toggle('ready', ready);
  setTxt(el['super-label'], ready ? t('superReady') : t('super'));
  const aria = ready ? 'false' : 'true';
  if (hudCache.supAria !== aria) { el['super-btn'].setAttribute('aria-disabled', aria); hudCache.supAria = aria; }
}

const _lblScratch = [];
export function syncBars(world) {
  // Greedy vertical de-overlap so clustered names never pile into soup.
  _lblScratch.length = 0;
  for (const u of world.units) {
    const b = barEls.get(u.id);
    if (!b) continue;
    if (!u.alive) {
      if (b.lastDisp !== 'none') { b.root.style.display = 'none'; b.lastDisp = 'none'; }
      continue;
    }
    const s = R.project(u.x, 2.48, u.z);
    if (!s.visible) {
      if (b.lastDisp !== 'none') { b.root.style.display = 'none'; b.lastDisp = 'none'; }
      continue;
    }
    const nmTxt = u.isPlayer ? t('you') : (u.name || u.v.short);
    if (b.lastNm !== nmTxt) { b.nm.textContent = nmTxt; b.lastNm = nmTxt; }
    const hpPct = Math.max(0, Math.round((u.hp / u.maxHp) * 100));
    if (b.lastW !== hpPct) { b.fill.style.width = hpPct + '%'; b.lastW = hpPct; }
    _lblScratch.push({ b, sx: s.x, sy: s.y, w: u.isPlayer ? 72 : 60, h: 25, prio: u.isPlayer ? 0 : 1 });
  }

  _lblScratch.sort((a, b) => (a.prio - b.prio) || (b.sy - a.sy));
  const placed = [];
  for (const it of _lblScratch) {
    let bot = it.sy;
    for (let pass = 0; pass < 12; pass++) {
      let hit = null;
      const x0 = it.sx - it.w / 2, x1 = it.sx + it.w / 2, y0 = bot - it.h, y1 = bot;
      for (const r of placed) {
        if (x0 < r.x1 - 1 && x1 > r.x0 + 1 && y0 < r.y1 - 1 && y1 > r.y0 + 1) { hit = r; break; }
      }
      if (!hit) break;
      bot = hit.y0 - 3;
    }
    placed.push({ x0: it.sx - it.w / 2, x1: it.sx + it.w / 2, y0: bot - it.h, y1: bot });

    const b = it.b;
    const rx = Math.round(it.sx * 10) / 10, ry = Math.round(bot * 10) / 10;
    if (b.lastX !== rx || b.lastY !== ry) {
      b.root.style.transform = `translate(${rx}px, ${ry}px) translate(-50%, -100%)`;
      b.lastX = rx; b.lastY = ry;
    }
    const lead = Math.max(0, Math.round(it.sy - bot));
    if (b.lastLead !== lead) { b.root.style.setProperty('--lead', lead + 'px'); b.lastLead = lead; }
    if (b.lastDisp !== 'flex') { b.root.style.display = 'flex'; b.lastDisp = 'flex'; }
  }
}

export function hurtFlash() {
  const h = document.getElementById('hurt');
  if (!h) return;
  h.classList.add('on');
  clearTimeout(hurtFlash._t);
  hurtFlash._t = setTimeout(() => h.classList.remove('on'), 90);
}

export function setRain(on) {
  el.rain.classList.toggle('on', on);
}

// off-screen guide arrow: points to the crate (or your stall while carrying) in crate mode,
// and points toward the safe ring in storm mode when you are caught in the rain.
export function syncArrow(world) {
  const a = el['crate-arrow'];
  if (!a) return;
  const p = world.player;
  if (!p) { a.classList.add('hide'); return; }
  let tx = 0, tz = 0, label = '', stormDir = false;

  if (world.mode === 'crate' && world.crate) {
    const c = world.crate;
    const target = c.carrier === p ? world.arena.drops[p.team] : (c.flight ? { x: c.flight.tx, z: c.flight.tz } : c);
    tx = target.x; tz = target.z;
    label = Math.max(1, Math.round(Math.hypot(tx - p.x, tz - p.z))) + 'm';
  } else if (world.mode === 'storm' && p.alive && world.storm && Math.hypot(p.x, p.z) > world.storm.r - 0.25) {
    tx = 0; tz = 0; stormDir = true; label = t('safeRingShort');
  } else {
    a.classList.add('hide');
    return;
  }

  const s = R.project(tx, 0.7, tz);
  const W = window.innerWidth, H = window.innerHeight;
  const padX = 56, padTop = 124, padBot = 170;
  const offScreen = !s.visible || s.x < padX || s.x > W - padX || s.y < padTop || s.y > H - padBot;
  if (!stormDir && !offScreen) { a.classList.add('hide'); return; }

  const cx = W / 2, cy = (padTop + (H - padBot)) / 2;
  let dx = s.x - cx, dy = s.y - cy;
  const len = Math.hypot(dx, dy) || 1;
  dx /= len; dy /= len;
  const maxX = W / 2 - padX;
  const maxY = dy < 0 ? (cy - padTop) : (H - padBot - cy);
  const k = Math.min(maxX / (Math.abs(dx) || 1e-6), Math.max(10, maxY) / (Math.abs(dy) || 1e-6));
  const x = cx + dx * k, y = cy + dy * k;
  const deg = Math.atan2(dx, -dy) * 180 / Math.PI;
  a.classList.toggle('storm-dir', stormDir);
  setTxt(el['arrow-lbl'], label);
  if (el['arrow-rot']) el['arrow-rot'].style.transform = `rotate(${deg.toFixed(0)}deg)`;
  a.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  a.classList.remove('hide');
}

// a line over an online match: who is away, or that you are watching
export function note(text) {
  if (el['hud-note'].textContent === text) return;
  el['hud-note'].textContent = text;
  el['hud-note'].classList.toggle('hide', !text);
}

// The same buttons say other things in an online match.
export function onlineLabels(online, host) {
  const say = (id, key) => { el[id].dataset.i18n = key; el[id].textContent = t(key); };
  say('pause-title', online ? 'matchGoesOn' : 'paused');
  say('btn-quit', online ? (host ? 'endMatch' : 'leaveRoom') : 'quit');
  say('btn-again', online ? 'backToRoom' : 'playAgain');
  el['btn-restart'].classList.toggle('hide', online);
  el['btn-tomenu'].classList.toggle('hide', online);
}

/* ---------------- results ---------------- */

export function showResults(world, result, coins) {
  let title, kicker, line;
  if (result.win) { title = t('resWin'); kicker = '★'; }
  else if (result.place === 0) { title = t('resDraw'); kicker = '—'; }
  else { title = t('resLose'); kicker = '—'; }

  if (world.mode === 'crate') {
    kicker = result.reason === 'time' ? t('resTimeUp') : t('crateShort');
    line = t('resScore', { a: world.score.A, b: world.score.B });
  } else {
    kicker = t('stormShort');
    if (result.win) line = t('resWinStorm');
    else line = t('resPlace', { n: result.place });
  }

  el['res-kicker'].textContent = kicker;
  el['res-title'].textContent = title;
  el['res-title'].style.color = '';
  el['res-title'].classList.toggle('win', !!result.win);
  el['res-title'].classList.toggle('lose', !result.win && result.place !== 0);
  if (el['res-stamp']) el['res-stamp'].style.background = result.win ? 'var(--ochre)' : '#e2cfae';
  el['res-line'].textContent = line;
  const p = world.player;
  const sec = Math.max(0, Math.round(world.time));
  const tstr = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  if (el['res-ko']) el['res-ko'].textContent = String(p ? p.kills : 0);
  if (el['res-time']) el['res-time'].textContent = tstr;
  if (el['res-extra']) el['res-extra'].textContent = world.mode === 'crate' ? `${world.score.A}–${world.score.B}` : '#' + (result.win ? 1 : (result.place || 1));
  if (el['res-extra-lbl']) el['res-extra-lbl'].textContent = world.mode === 'crate' ? t('modeTagCrate') : t('modeTagStorm');
  if (el['res-total']) el['res-total'].textContent = `${t('totalCoins')}: ${Save.get().coins}`;
  el['res-coins'].textContent = '0';

  // count the coins up
  const start = performance.now();
  const dur = 700;
  cancelAnimationFrame(showResults._raf);
  const tick = (now) => {
    const k = Math.min(1, (now - start) / dur);
    el['res-coins'].textContent = Math.round(coins * (k * k * (3 - 2 * k)));
    if (k < 1) showResults._raf = requestAnimationFrame(tick);
  };
  showResults._raf = requestAnimationFrame(tick);
  show('screen-results');
}

/* ---------------- paused toggles ---------------- */

export function setToggle(id, on) {
  el[id].setAttribute('aria-pressed', on ? 'true' : 'false');
}
export function setLangBadge(lang) {
  el['btn-lang-pause'].querySelector('.lang-tag').textContent = lang === 'pt' ? 'PT' : 'EN';
}
export function soundIcon(on) {
  const b = document.getElementById('btn-sound');
  if (!b) return;
  b.style.color = '';
  b.classList.toggle('muted', !on);
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
  const w1 = b.querySelector('.w1'), w2 = b.querySelector('.w2'), mx = b.querySelector('.mx');
  if (w1) w1.style.opacity = on ? 1 : 0;
  if (w2) w2.style.opacity = on ? 1 : 0;
  if (mx) mx.style.opacity = on ? 0 : 1;
}

/* ---------------- damage numbers ---------------- */

let dmgPool = [], dmgCursor = 0, playerId = -1;
const dotAcc = new Map();

export function initDamageNumbers(world) {
  const layer = document.getElementById('dmg-nums');
  if (!layer) return;
  layer.innerHTML = '';
  dmgPool = [];
  dotAcc.clear();
  playerId = world && world.player ? world.player.id : -1;
  for (let i = 0; i < 28; i++) {
    const el = document.createElement('div');
    el.className = 'dmg-num';
    el.style.display = 'none';
    layer.appendChild(el);
    dmgPool.push({ el, life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0 });
  }
}

function spawnDmg(x, z, txt, cls) {
  if (!dmgPool.length) return;
  const d = dmgPool[dmgCursor];
  dmgCursor = (dmgCursor + 1) % dmgPool.length;
  d.life = 0.78; d.max = 0.78;
  d.x = x + (Math.random() - 0.5) * 0.3; d.y = 2.25; d.z = z;
  d.vx = (Math.random() - 0.5) * 1.3;
  d.el.textContent = txt;
  d.el.className = 'dmg-num' + (cls ? ' ' + cls : '');
  d.el.style.display = 'block';
}

export function damageNumber(ev) {
  if (!dmgPool.length || !ev || typeof ev.amount !== 'number') return;
  if (ev.silent) {
    let a = dotAcc.get(ev.id);
    if (!a) { a = { sum: 0, t: 0, x: ev.x, z: ev.z }; dotAcc.set(ev.id, a); }
    a.sum += ev.amount; a.x = ev.x; a.z = ev.z;
    return;
  }
  const v = Math.max(1, Math.round(ev.amount));
  const cls = ev.id === playerId ? 'hurt' : (ev.big ? 'big' : '');
  spawnDmg(ev.x, ev.z, String(v), cls);
}

export function healNumber(ev) {
  spawnDmg(ev.x, ev.z, '+' + Math.max(1, Math.round(ev.amount)), 'heal');
}

export function tickDamageNumbers(dt) {
  for (const [id, a] of dotAcc) {
    a.t += dt;
    if (a.t >= 0.45) {
      if (a.sum >= 0.8) spawnDmg(a.x, a.z, String(Math.max(1, Math.round(a.sum))), 'dot');
      dotAcc.delete(id);
    }
  }
  for (const d of dmgPool) {
    if (d.life <= 0) continue;
    d.life -= dt;
    if (d.life <= 0) { d.el.style.display = 'none'; continue; }
    d.y += dt * 2.0;
    d.x += d.vx * dt;
    const k = d.life / d.max;
    const s = R.project(d.x, d.y, d.z);
    d.el.style.opacity = k < 0.38 ? (k / 0.38).toFixed(2) : '1';
    const pop = k > 0.86 ? 1.28 : 1;
    d.el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -50%) scale(${pop})`;
  }
}
