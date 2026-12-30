// Feira Furiosa — saved progress
const KEY = 'feira-furiosa-v1';

const DEFAULT = {
  coins: 0,
  lang: 'en',
  music: true,
  sfx: true,
  upgrades: {},
  vendor: 'coco',
  mode: 'crate',
  diff: 'normal',
  arena: 0,
  wins: 0,
  matches: 0,
  name: '',      // online: the name others see
  room: null     // online: { code, secret, at } of the last room joined, to take the same place again
};

export const UP_COST = [50, 110, 220];
export const UP_MAX = 3;
export const UP_TRACKS = ['hp', 'speed', 'dmg'];

let data = null;

function phoneLang() {
  try {
    const langs = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language];
    for (const l of langs) {
      if (l && String(l).toLowerCase().indexOf('pt') === 0) return 'pt';
    }
  } catch (e) { /* fallback below */ }
  return 'en';
}

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT, lang: phoneLang() };
    const parsed = JSON.parse(raw);
    const lang = (typeof parsed.lang === 'string' && parsed.lang) ? parsed.lang : phoneLang();
    return { ...DEFAULT, ...parsed, lang, upgrades: parsed.upgrades || {} };
  } catch (e) {
    return { ...DEFAULT, lang: phoneLang() };
  }
}

export function load() {
  data = read();
  return data;
}

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* private mode */ }
}

export function get() { return data; }

export function set(key, value) {
  data[key] = value;
  save();
}

export function upgradesOf(vendorId) {
  const u = data.upgrades[vendorId] || (data.upgrades[vendorId] = { hp: 0, speed: 0, dmg: 0 });
  for (const k of UP_TRACKS) if (typeof u[k] !== 'number') u[k] = 0;
  return u;
}

export function buyUpgrade(vendorId, track) {
  const u = upgradesOf(vendorId);
  const lvl = u[track] | 0;
  if (lvl >= UP_MAX) return false;
  const cost = UP_COST[lvl];
  if (data.coins < cost) return false;
  data.coins -= cost;
  u[track] = lvl + 1;
  save();
  return true;
}

export function addCoins(n) {
  data.coins = Math.max(0, data.coins + n);
  save();
  return data.coins;
}

// stat multipliers from upgrades
export function modsFor(vendorId) {
  const u = upgradesOf(vendorId);
  return {
    hp: 1 + 0.12 * u.hp,
    speed: 1 + 0.06 * u.speed,
    dmg: 1 + 0.09 * u.dmg
  };
}
