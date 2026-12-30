// Feira Furiosa — all sound effects and adaptive music are synthesized in code.
// Bright samba-pagode groove with surdo bass, tamborim, shaker, cavaquinho chords,
// agogô bells and a lead hook that fades in and speeds up as the match nears its end.

let ctx = null;
let master, comp, musicBus, sfxBus, musicLayers = null;
let noiseBuf = null, distCurve = null;
let musicTimer = null;
let step = 0, nextTime = 0, stepDur = 60 / 114 / 4;
let musicOn = true, sfxOn = true;
let started = false;
let intensity = 0.2, targetIntensity = 0.2, bpm = 114;

export function init() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  try { ctx = new AC(); } catch (e) { return false; }

  comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.knee.value = 18;
  comp.ratio.value = 4;
  comp.attack.value = 0.004;
  comp.release.value = 0.18;

  master = ctx.createGain();
  master.gain.value = 0.85;
  master.connect(comp);
  comp.connect(ctx.destination);

  musicBus = ctx.createGain();
  musicBus.gain.value = 0.0;
  musicBus.connect(master);

  musicLayers = {};
  for (const k of ['bass', 'perc', 'chord', 'bell', 'lead']) {
    const g = ctx.createGain();
    g.gain.value = 0.6;
    g.connect(musicBus);
    musicLayers[k] = g;
  }

  sfxBus = ctx.createGain();
  sfxBus.gain.value = 0.95;
  sfxBus.connect(master);

  const len = Math.floor(ctx.sampleRate * 1.5);
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

  distCurve = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const x = (i / 255) * 2 - 1;
    distCurve[i] = Math.tanh(x * 2.2);
  }
  return true;
}

export function unlock() {
  if (!init()) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  if (!started && musicOn) startMusic();
}

export function setMusic(on) {
  musicOn = on;
  if (!ctx) return;
  if (on) {
    if (!started) startMusic();
    musicBus.gain.setTargetAtTime(0.58, ctx.currentTime, 0.25);
  } else {
    musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
  }
}
export function setSfx(on) { sfxOn = on; if (sfxBus) sfxBus.gain.value = on ? 0.95 : 0; }
export function isMusicOn() { return musicOn; }
export function isSfxOn() { return sfxOn; }
export function setIntensity(v) { targetIntensity = Math.max(0, Math.min(1, v)); }

let resumeOnShow = false;
export function setBackground(hidden) {
  if (!ctx) return;
  if (hidden) {
    resumeOnShow = ctx.state === 'running';
    if (resumeOnShow) ctx.suspend().catch(() => {});
  } else if (resumeOnShow) {
    resumeOnShow = false;
    ctx.resume().catch(() => {});
  }
}

/* ---------------- synth primitives ---------------- */

const now = () => (ctx ? ctx.currentTime : 0);

function env(t, attack, decay, peak) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0003, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  return g;
}

function tone(bus, type, f0, f1, t, dur, peak, attack = 0.004, dist = false) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(20, f0), t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = env(t, attack, dur, peak);
  o.connect(g);
  if (dist && distCurve) {
    const ws = ctx.createWaveShaper();
    ws.curve = distCurve;
    g.connect(ws); ws.connect(bus);
  } else g.connect(bus);
  o.start(t);
  o.stop(t + dur + attack + 0.03);
}

// noise burst with sweeping filter
function noiseHit(bus, t, dur, peak, type = 'bandpass', f0 = 1200, f1 = 1200, q = 1, attack = 0.004) {
  if (!ctx || !noiseBuf) return;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  s.playbackRate.value = 0.85 + Math.random() * 0.35;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(Math.max(40, f0), t);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
  const g = env(t, attack, dur, peak);
  s.connect(f); f.connect(g); g.connect(bus);
  s.start(t, Math.random() * 0.8);
  s.stop(t + dur + attack + 0.03);
}

// metallic bell / wok clang from inharmonic partials
function metal(bus, t, freqs, dur, peak) {
  const n = freqs.length;
  freqs.forEach((f, i) => {
    tone(bus, i % 2 ? 'triangle' : 'sine', f, f * 0.995, t, dur * (1 - i * 0.14), peak / (i + 1.3), 0.002);
  });
  void n;
}

// FM percussion (hollow coconut, marimba, deep kicks)
function fmHit(bus, t, f0, fEnd, modF, modIdx, dur, peak) {
  if (!ctx) return;
  const car = ctx.createOscillator();
  car.type = 'sine';
  car.frequency.setValueAtTime(f0, t);
  if (fEnd !== f0) car.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), t + dur);
  const mod = ctx.createOscillator();
  mod.type = 'sine';
  mod.frequency.setValueAtTime(modF, t);
  const mg = ctx.createGain();
  mg.gain.setValueAtTime(modIdx, t);
  mg.gain.exponentialRampToValueAtTime(0.5, t + dur * 0.8);
  mod.connect(mg); mg.connect(car.frequency);
  const g = env(t, 0.003, dur, peak);
  car.connect(g); g.connect(bus);
  mod.start(t); car.start(t);
  mod.stop(t + dur + 0.04); car.stop(t + dur + 0.04);
}

// brass stab with warm saturation
function brass(bus, t, f, dur, peak) {
  tone(bus, 'sawtooth', f * 0.99, f, t, dur, peak, 0.012, true);
  tone(bus, 'square', f * 2, f * 2, t, dur * 0.8, peak * 0.35, 0.01);
}

/* ---------------- sound effects ---------------- */

const lastPlay = {};
const MIN_GAP = { hit: 0.035, juice: 0.03, tick: 0.055, woodHit: 0.07, windup: 0.09, seed: 0.04, ui: 0.03, heal: 0.2 };

export function sfx(name, opt) {
  if (!ctx || !sfxOn || ctx.state !== 'running') return;
  const t = now();
  const gap = MIN_GAP[name] || 0.018;
  if (!(opt && opt.force) && lastPlay[name] !== undefined && t - lastPlay[name] < gap) return;
  lastPlay[name] = t;

  const v = (opt && opt.v !== undefined) ? opt.v : 1;
  switch (name) {
    case 'ui':
      fmHit(sfxBus, t, 760, 520, 1300, 120, 0.045, 0.09 * v);
      break;
    case 'uiBig':
      metal(sfxBus, t, [880, 1320, 1760], 0.18, 0.14);
      tone(sfxBus, 'triangle', 523, 784, t, 0.12, 0.08);
      break;
    case 'windup':
      noiseHit(sfxBus, t, 0.11, 0.03 * v, 'bandpass', 600, 1700, 1.6);
      break;
    case 'coconut':
      fmHit(sfxBus, t, 255, 112, 330, 210, 0.13, 0.26);
      noiseHit(sfxBus, t, 0.045, 0.12, 'bandpass', 1350, 900, 2);
      break;
    case 'wok':
      metal(sfxBus, t, [512, 786, 1184, 1635], 0.3, 0.24);
      noiseHit(sfxBus, t, 0.22, 0.12, 'highpass', 2800, 4200, 0.9);
      noiseHit(sfxBus, t, 0.15, 0.09, 'bandpass', 650, 2200, 1.4);
      break;
    case 'thrust':
      noiseHit(sfxBus, t, 0.12, 0.16, 'bandpass', 3400, 900, 1.4);
      tone(sfxBus, 'sine', 2140, 1860, t, 0.14, 0.05);
      break;
    case 'seed':
      fmHit(sfxBus, t, 460, 210, 700, 160, 0.11, 0.2);
      noiseHit(sfxBus, t, 0.13, 0.06, 'bandpass', 1900, 1100, 1.2);
      break;
    case 'kite':
      for (let i = 0; i < 3; i++) noiseHit(sfxBus, t + i * 0.026, 0.03, 0.08, 'bandpass', 1700 + i * 300, 1400, 1.8);
      tone(sfxBus, 'triangle', 520, 920, t, 0.2, 0.08);
      break;
    case 'juice':
      noiseHit(sfxBus, t, 0.11, 0.09, 'bandpass', 2600, 1300, 1.1);
      tone(sfxBus, 'sine', 360, 690, t + 0.005, 0.055, 0.1);
      tone(sfxBus, 'sine', 420, 780, t + 0.032, 0.05, 0.08);
      break;
    case 'hit':
      fmHit(sfxBus, t, 165, 56, 290, 120, 0.11, 0.24 * v);
      noiseHit(sfxBus, t, 0.07, 0.13 * v, 'bandpass', 1500, 700, 1.2);
      break;
    case 'thud':
      fmHit(sfxBus, t, 110, 42, 150, 90, 0.24, 0.32 * v);
      noiseHit(sfxBus, t, 0.16, 0.12 * v, 'lowpass', 420, 160, 0.8);
      break;
    case 'woodHit':
      fmHit(sfxBus, t, 290, 150, 430, 180, 0.09, 0.18);
      noiseHit(sfxBus, t, 0.06, 0.11, 'bandpass', 950, 600, 1.5);
      break;
    case 'break':
      noiseHit(sfxBus, t, 0.36, 0.26, 'bandpass', 950, 240, 0.7);
      tone(sfxBus, 'sine', 125, 38, t, 0.32, 0.26);
      for (let i = 0; i < 4; i++) {
        noiseHit(sfxBus, t + i * 0.035 + Math.random() * 0.01, 0.04, 0.13, 'bandpass', 1600 + i * 250, 1100, 2);
      }
      // wet fruit splats
      noiseHit(sfxBus, t + 0.08, 0.09, 0.11, 'lowpass', 850, 300, 1.4);
      noiseHit(sfxBus, t + 0.15, 0.1, 0.09, 'lowpass', 700, 250, 1.4);
      break;
    case 'parry':
      metal(sfxBus, t, [1480, 2230, 3120], 0.24, 0.16);
      noiseHit(sfxBus, t, 0.06, 0.08, 'highpass', 4200, 5200, 1.5);
      break;
    case 'pickup':
      metal(sfxBus, t, [659, 988], 0.2, 0.14);
      metal(sfxBus, t + 0.08, [880, 1318], 0.24, 0.14);
      break;
    case 'pass':
      noiseHit(sfxBus, t, 0.24, 0.09, 'bandpass', 500, 1900, 2);
      tone(sfxBus, 'sine', 780, 1180, t, 0.12, 0.08);
      break;
    case 'crateLand':
      fmHit(sfxBus, t, 150, 70, 220, 120, 0.14, 0.18);
      break;
    case 'score': {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => metal(sfxBus, t + i * 0.08, [f, f * 2.7], 0.26, 0.16));
      for (let i = 0; i < 6; i++) noiseHit(sfxBus, t + i * 0.04, 0.03, 0.05, 'highpass', 5500, 6000, 1);
      break;
    }
    case 'ultra':
    case 'super': {
      const kind = (opt && opt.kind) || 'generic';
      if (kind === 'coco') {
        fmHit(sfxBus, t, 105, 30, 65, 80, 0.65, 0.42);
        noiseHit(sfxBus, t, 0.6, 0.24, 'lowpass', 500, 90, 0.8);
        brass(sfxBus, t + 0.03, 98, 0.45, 0.14);
        brass(sfxBus, t + 0.03, 146.8, 0.45, 0.12);
      } else if (kind === 'pastel') {
        noiseHit(sfxBus, t, 0.8, 0.28, 'highpass', 2200, 4600, 0.8);
        noiseHit(sfxBus, t, 0.35, 0.2, 'bandpass', 500, 2400, 1.2);
        metal(sfxBus, t, [220, 331, 506, 690], 0.75, 0.26);
        for (let i = 0; i < 5; i++) tone(sfxBus, 'sine', 300 + i * 50, 150, t + i * 0.07, 0.09, 0.08);
      } else if (kind === 'guarda') {
        brass(sfxBus, t, 392, 0.32, 0.13);
        brass(sfxBus, t + 0.04, 523.25, 0.34, 0.13);
        brass(sfxBus, t + 0.08, 659.25, 0.4, 0.14);
        noiseHit(sfxBus, t, 0.45, 0.13, 'bandpass', 650, 2800, 2);
        metal(sfxBus, t + 0.12, [1560, 2340], 0.4, 0.12);
      } else if (kind === 'rosa') {
        fmHit(sfxBus, t, 130, 48, 95, 70, 0.5, 0.3);
        noiseHit(sfxBus, t, 0.45, 0.14, 'bandpass', 1400, 500, 1.3);
        const notes = [659, 880, 1046, 1318, 1568];
        notes.forEach((f, i) => metal(sfxBus, t + 0.05 + i * 0.065, [f, f * 2.4], 0.35, 0.12));
      } else if (kind === 'pipa') {
        noiseHit(sfxBus, t, 0.95, 0.3, 'bandpass', 300, 2600, 1.4, 0.12);
        noiseHit(sfxBus, t + 0.25, 0.65, 0.22, 'bandpass', 2600, 420, 1.4);
        tone(sfxBus, 'sine', 880, 1650, t, 0.55, 0.09, 0.15);
        fmHit(sfxBus, t + 0.04, 95, 40, 140, 60, 0.35, 0.22);
      } else if (kind === 'robo') {
        // blender motor rev with vibrato
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(85, t);
        o.frequency.exponentialRampToValueAtTime(265, t + 0.5);
        const lfo = ctx.createOscillator(), lg = ctx.createGain();
        lfo.frequency.value = 28; lg.gain.value = 14;
        lfo.connect(lg); lg.connect(o.frequency);
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1250;
        const g = env(t, 0.04, 0.62, 0.18);
        o.connect(f); f.connect(g); g.connect(sfxBus);
        o.start(t); lfo.start(t); o.stop(t + 0.7); lfo.stop(t + 0.7);
        noiseHit(sfxBus, t + 0.22, 0.45, 0.24, 'lowpass', 1400, 350, 1);
      } else {
        tone(sfxBus, 'sawtooth', 180, 900, t, 0.3, 0.12, 0.01, true);
        noiseHit(sfxBus, t, 0.32, 0.14, 'bandpass', 1200, 3400, 1);
      }
      break;
    }
    case 'ready':
      metal(sfxBus, t, [880, 1318], 0.16, 0.11);
      metal(sfxBus, t + 0.09, [1174, 1760], 0.24, 0.12);
      break;
    case 'heal':
      tone(sfxBus, 'sine', 660, 990, t, 0.16, 0.045);
      break;
    case 'splash':
      noiseHit(sfxBus, t, 0.15, 0.09 * v, 'lowpass', 1500, 450, 1);
      break;
    case 'kill':
      fmHit(sfxBus, t, 180, 45, 300, 200, 0.28, 0.28);
      tone(sfxBus, 'sawtooth', 520, 110, t, 0.28, 0.1, 0.005, true);
      metal(sfxBus, t + 0.06, [1046, 1568], 0.2, 0.1);
      break;
    case 'tick':
      fmHit(sfxBus, t, 380, 240, 620, 90, 0.05, 0.1 * v);
      break;
    case 'catch':
      fmHit(sfxBus, t, 340, 220, 500, 80, 0.07, 0.08);
      break;
    case 'win': {
      const seq = [[523.25, 0], [659.25, 0.11], [783.99, 0.22], [1046.5, 0.34]];
      for (const [f, d] of seq) brass(sfxBus, t + d, f, d > 0.3 ? 0.55 : 0.2, 0.12);
      brass(sfxBus, t + 0.34, 659.25, 0.55, 0.08);
      brass(sfxBus, t + 0.34, 523.25, 0.55, 0.07);
      break;
    }
    case 'lose': {
      const seq = [392, 349.23, 311.13, 261.63];
      seq.forEach((f, i) => tone(sfxBus, 'sawtooth', f, f * 0.96, t + i * 0.15, 0.3, 0.08, 0.02, true));
      break;
    }
  }
}

/* ---------------- adaptive music ---------------- */

// 64 sixteenth-note steps: 4 bars of C - G - Am - F, bright feira groove
const ROOT_HZ = 130.8128; // C3
function semi(s) { return ROOT_HZ * Math.pow(2, s / 12); }

const SURDO = [0, -1, -1, 7, -1, -1, 7, -1, -1, -1, 0, -1, 7, -1, -1, 0];
// chord roots & tones per bar (semitones from C3): C, G, Am, F
const BARS = [
  { root: 0, chord: [12, 16, 19] },
  { root: -5, chord: [7, 11, 14] },
  { root: -3, chord: [12, 15, 19] },
  { root: -7, chord: [5, 9, 12] }
];
const PLUCK_STEPS = [0, -1, -1, 1, -1, -1, 2, -1, 0, -1, 2, -1, 1, -1, 2, -1];
const BELL_STEPS = [1, -1, 3, -1, -1, 2, -1, 4, -1, 3, -1, -1, 2, -1, 1, -1];
const LEAD_STEPS = [7, -1, 9, 12, -1, 9, -1, 7, 9, -1, 7, -1, 4, -1, 7, -1];

function scheduleStep(i, t) {
  const s = i % 16;
  const bar = BARS[Math.floor(i / 16) % 4];
  const inten = intensity;
  const L = musicLayers;

  // surdo bass kick (layer 'bass')
  const sd = SURDO[s];
  if (sd >= 0) {
    const acc = s === 0 || s === 10;
    tone(L.bass, 'sine', sd >= 0 ? semi(bar.root - 12) * 1.5 : 80, semi(bar.root - 12), t, acc ? 0.28 : 0.2, acc ? 0.42 : 0.28);
    tone(L.bass, 'triangle', semi(bar.root - 12), semi(bar.root - 12), t, 0.22, 0.14);
  }

  // shaker every 16th (layer 'perc')
  const shAccent = (s % 4 === 0) ? 0.09 : (s % 2 === 0 ? 0.045 : 0.03);
  noiseHit(L.perc, t, s % 4 === 0 ? 0.08 : 0.04, shAccent * (0.8 + inten * 0.5), 'highpass', s % 4 === 0 ? 6500 : 8500, 7000, 1);

  // tamborim rim pattern (layer 'perc')
  const TAMB = s === 2 || s === 7 || s === 8 || s === 11 || s === 15 || (inten > 0.6 && s === 14);
  if (TAMB) {
    noiseHit(L.perc, t, 0.03, 0.08, 'bandpass', 2400, 1800, 2.2);
    tone(L.perc, 'triangle', 720, 540, t, 0.035, 0.05);
  }

  // cavaquinho chord plucks (layer 'chord')
  const pIdx = PLUCK_STEPS[s];
  if (pIdx >= 0) {
    const f = semi(bar.chord[pIdx] + 12);
    tone(L.chord, 'triangle', f, f * 0.99, t, 0.12, 0.13, 0.003);
    tone(L.chord, 'square', f * 2, f * 2, t, 0.05, 0.025, 0.002);
  }

  // agogô bell pattern (layer 'bell') — mid & high intensity
  const bIdx = BELL_STEPS[s];
  if (bIdx >= 0 && inten > 0.18) {
    const bNotes = [semi(bar.root + 24), semi(bar.root + 28), semi(bar.root + 31), semi(bar.root + 36), semi(bar.root + 28)];
    const f = bNotes[bIdx % bNotes.length];
    metal(L.bell, t, [f, f * 2.02], 0.16, 0.09);
  }

  // lead hook (layer 'lead') — rises near end of match
  if (inten > 0.35) {
    const lIdx = LEAD_STEPS[s];
    const endNote = [7, 9, 12, 14, 12, 9, 7, 4];
    const off = s < 12 ? lIdx : endNote[(s - 12) % 8];
    if (off !== null && off >= 0) {
      const f = semi(bar.root + 12 + off);
      tone(L.lead, 'sawtooth', f, f, t, 0.15, 0.09, 0.006, true);
      tone(L.lead, 'triangle', f * 2, f * 2, t, 0.12, 0.04);
    }
  }
}

function scheduler() {
  if (!ctx) return;
  if (ctx.state !== 'running') { nextTime = ctx.currentTime + 0.08; return; }
  intensity += (targetIntensity - intensity) * 0.05;
  const targetBpm = 112 + intensity * 22;
  bpm += (targetBpm - bpm) * 0.04;

  // smooth layer levels
  const L = musicLayers, ct = ctx.currentTime;
  L.bass.gain.setTargetAtTime(0.8 + intensity * 0.25, ct, 0.15);
  L.perc.gain.setTargetAtTime(0.75 + intensity * 0.35, ct, 0.15);
  L.chord.gain.setTargetAtTime(0.85, ct, 0.15);
  L.bell.gain.setTargetAtTime(Math.max(0, (intensity - 0.18) * 1.5), ct, 0.15);
  L.lead.gain.setTargetAtTime(Math.max(0, (intensity - 0.35) * 1.5), ct, 0.15);

  let guard = 0;
  while (nextTime < ctx.currentTime + 0.2 && guard++ < 32) {
    if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.03;
    scheduleStep(step, nextTime);
    step = (step + 1) % 64;
    stepDur = 60 / bpm / 4;
    nextTime += stepDur;
  }
}

function startMusic() {
  if (!ctx || started) return;
  started = true;
  step = 0;
  nextTime = ctx.currentTime + 0.08;
  bpm = 112;
  stepDur = 60 / bpm / 4;
  musicBus.gain.cancelScheduledValues(ctx.currentTime);
  musicBus.gain.setValueAtTime(0.0001, ctx.currentTime);
  musicBus.gain.setTargetAtTime(musicOn ? 0.58 : 0, ctx.currentTime, 0.4);
  musicTimer = setInterval(scheduler, 45);
  scheduler();
}

export function stopAll() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
  started = false;
}
