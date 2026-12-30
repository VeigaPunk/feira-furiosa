// Feira Furiosa — geometry & painted texture helpers.
// Everything vertex-colored and merged so rich models cost 1 draw call per part.
import * as THREE from 'three';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _n = new THREE.Matrix3();
const _c = new THREE.Color();

const geoCache = new Map();
function cached(key, make) {
  let g = geoCache.get(key);
  if (!g) { g = make(); geoCache.set(key, g); }
  return g;
}

export function shade(hex, f) {
  _c.set(hex);
  _c.r = Math.min(1, _c.r * f);
  _c.g = Math.min(1, _c.g * f);
  _c.b = Math.min(1, _c.b * f);
  return _c.getHex();
}
export function mix(hexA, hexB, t) {
  const a = new THREE.Color(hexA), b = new THREE.Color(hexB);
  return a.lerp(b, t).getHex();
}

export class Builder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.uv = [];
    this.idx = [];
    this.vcount = 0;
  }

  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _p.set(x, y, z);
    _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    _n.getNormalMatrix(_m);

    const p = geo.attributes.position;
    const n = geo.attributes.normal;
    const uv = geo.attributes.uv;
    const v = new THREE.Vector3();
    _c.set(color);
    const base = this.vcount;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(_m);
      this.pos.push(v.x, v.y, v.z);
      if (n) {
        v.fromBufferAttribute(n, i).applyMatrix3(_n).normalize();
        this.nor.push(v.x, v.y, v.z);
      } else this.nor.push(0, 1, 0);
      this.col.push(_c.r, _c.g, _c.b);
      if (uv) this.uv.push(uv.getX(i), uv.getY(i)); else this.uv.push(0, 0);
    }
    if (geo.index) {
      const ix = geo.index.array;
      for (let i = 0; i < ix.length; i++) this.idx.push(base + ix[i]);
    } else {
      for (let i = 0; i < p.count; i++) this.idx.push(base + i);
    }
    this.vcount += p.count;
    return this;
  }

  box(w, h, d, x, y, z, color, rx = 0, ry = 0, rz = 0) {
    const g = cached('b' + w + ',' + h + ',' + d, () => new THREE.BoxGeometry(w, h, d));
    return this.add(g, color, x, y, z, rx, ry, rz);
  }
  cyl(rt, rb, h, seg, x, y, z, color, rx = 0, ry = 0, rz = 0) {
    const g = cached('c' + rt + ',' + rb + ',' + h + ',' + seg, () => new THREE.CylinderGeometry(rt, rb, h, seg));
    return this.add(g, color, x, y, z, rx, ry, rz);
  }
  cone(r, h, seg, x, y, z, color, rx = 0, ry = 0, rz = 0) {
    const g = cached('k' + r + ',' + h + ',' + seg, () => new THREE.ConeGeometry(r, h, seg));
    return this.add(g, color, x, y, z, rx, ry, rz);
  }
  sph(r, x, y, z, color, sx = 1, sy = 1, sz = 1, ws = 10, hs = 7) {
    const g = cached('s' + r + ',' + ws + ',' + hs, () => new THREE.SphereGeometry(r, ws, hs));
    return this.add(g, color, x, y, z, 0, 0, 0, sx, sy, sz);
  }
  torus(R, r, x, y, z, color, rx = 0, ry = 0, rz = 0, arc = Math.PI * 2, tub = 6, rad = 18) {
    const g = cached('t' + R + ',' + r + ',' + tub + ',' + rad + ',' + arc, () => new THREE.TorusGeometry(R, r, tub, rad, arc));
    return this.add(g, color, x, y, z, rx, ry, rz);
  }
  // quad in XZ plane (flat on ground) or XY plane (facing +z)
  quad(w, h, x, y, z, color, rx = 0, ry = 0, rz = 0, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
    const g = new THREE.PlaneGeometry(w, h);
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(1, 1, 1);
    _m.compose(_p, _q, _s); _n.getNormalMatrix(_m);
    const p = g.attributes.position, n = g.attributes.normal;
    const v = new THREE.Vector3();
    _c.set(color);
    const base = this.vcount;
    const uvs = [[u0, v1], [u1, v1], [u0, v0], [u1, v0]];
    for (let i = 0; i < 4; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(_m);
      this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(_n).normalize();
      this.nor.push(v.x, v.y, v.z);
      this.col.push(_c.r, _c.g, _c.b);
      this.uv.push(uvs[i][0], uvs[i][1]);
    }
    this.idx.push(base, base + 2, base + 1, base + 2, base + 3, base + 1);
    this.vcount += 4;
    g.dispose();
    return this;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }

  mesh(mat, cast = true, receive = true) {
    const m = new THREE.Mesh(this.build(), mat);
    m.castShadow = cast;
    m.receiveShadow = receive;
    return m;
  }
}

// Shared vertex-color materials
let _vcMat = null;
export function vcMat() {
  if (!_vcMat) {
    _vcMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    _vcMat.userData.shared = true;
  }
  return _vcMat;
}
export function newVcMat() {
  return new THREE.MeshLambertMaterial({ vertexColors: true });
}

/* ------------------------------------------------------------------ */
/* canvas textures                                                     */
/* ------------------------------------------------------------------ */

export function canvasTex(w, h, draw, repeat = false) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

let _woodTex = null;
export function woodTex() {
  if (_woodTex) return _woodTex;
  _woodTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#b9834e'; g.fillRect(0, 0, w, h);
    const planks = 4;
    for (let p = 0; p < planks; p++) {
      const y0 = p * (h / planks);
      g.fillStyle = ['#c28d57', '#b57e49', '#cb955c', '#bd874f'][p % 4];
      g.fillRect(0, y0, w, h / planks);
      // grain strokes
      for (let i = 0; i < 28; i++) {
        const gy = y0 + Math.random() * (h / planks);
        g.strokeStyle = Math.random() < 0.6 ? 'rgba(92,54,24,0.18)' : 'rgba(255,225,175,0.18)';
        g.lineWidth = 1 + Math.random() * 2;
        g.beginPath();
        g.moveTo(0, gy);
        for (let x = 0; x <= w; x += 32) g.lineTo(x, gy + Math.sin(x * 0.04 + i) * 2);
        g.stroke();
      }
      g.fillStyle = 'rgba(60,32,14,0.55)';
      g.fillRect(0, y0, w, 3);
      g.fillStyle = 'rgba(255,226,170,0.28)';
      g.fillRect(0, y0 + 3, w, 2);
      // nail heads
      for (const nx of [10, w - 10]) {
        g.fillStyle = '#5c3a20';
        g.beginPath(); g.arc(nx, y0 + h / planks / 2, 3, 0, Math.PI * 2); g.fill();
      }
    }
  }, true);
  return _woodTex;
}

// Seeded pseudo-random so arena floor is stable
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Hand-painted wet cobblestones (Portuguese calçada irregular stones) + market wear
export function makeGroundTexture(arena) {
  const S = 1024;
  return canvasTex(S, S, (g, w, h) => {
    const r = rng(arena.id.length * 991 + Math.round(arena.halfW * 37));
    // wet mortar base
    g.fillStyle = arena.mortar || '#3c3636';
    g.fillRect(0, 0, w, h);

    // draw rounded irregular cobbles on a jittered grid
    const cell = 32; // 32px per stone → tile covers 32 stones
    const cols = S / cell;
    const tones = arena.cobbles || ['#7d7570', '#8b8178', '#756e6c', '#958a7d', '#6e6766', '#a09383'];
    for (let row = -1; row <= cols; row++) {
      for (let col = -1; col <= cols; col++) {
        const cx = col * cell + cell / 2 + (r() - 0.5) * 7;
        const cy = row * cell + cell / 2 + (r() - 0.5) * 7;
        const rw = cell * (0.39 + r() * 0.07);
        const rh = cell * (0.38 + r() * 0.08);
        const colr = tones[Math.floor(r() * tones.length)];
        g.save();
        g.translate(cx, cy);
        g.rotate((r() - 0.5) * 0.45);
        // stone body
        g.fillStyle = colr;
        g.beginPath();
        const k = 8;
        for (let i = 0; i < k; i++) {
          const a = (i / k) * Math.PI * 2;
          const rr = 1 + (r() - 0.5) * 0.12;
          const px = Math.cos(a) * rw * rr, py = Math.sin(a) * rh * rr;
          if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.closePath();
        g.fill();
        // warm sunlit bevel top-left, gentle mortar edge bottom-right
        g.strokeStyle = 'rgba(255,250,225,0.5)';
        g.lineWidth = 2.5;
        g.beginPath(); g.arc(0, 0, Math.min(rw, rh) * 0.72, Math.PI * 1.05, Math.PI * 1.85); g.stroke();
        g.strokeStyle = 'rgba(115,88,58,0.22)';
        g.beginPath(); g.arc(0, 0, Math.min(rw, rh) * 0.75, 0.05, Math.PI * 0.85); g.stroke();
        g.restore();
      }
    }

    // light damp patches (kept gentle so the afternoon stays bright)
    for (let i = 0; i < 16; i++) {
      const x = r() * S, y = r() * S, rad = 45 + r() * 120;
      const gr = g.createRadialGradient(x, y, 4, x, y, rad);
      gr.addColorStop(0, 'rgba(120,96,66,0.10)');
      gr.addColorStop(1, 'rgba(38,34,44,0)');
      g.fillStyle = gr;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }

    // scattered leaves & tiny petals (scale over full arena, so few)
    for (let i = 0; i < 160; i++) {
      const x = r() * S, y = r() * S;
      g.save(); g.translate(x, y); g.rotate(r() * 6.28);
      g.fillStyle = r() < 0.45 ? 'rgba(214,166,54,0.55)' : (r() < 0.5 ? 'rgba(110,140,58,0.5)' : 'rgba(226,98,130,0.55)');
      g.beginPath(); g.ellipse(0, 0, 2.6, 1.3, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  }, true);
}

// Big 1:1 floor overlay with hopscotch chalk, lane paint, drains and warm sun patches
export function makeFloorOverlayTexture(arena) {
  const S = 1024;
  const hw = arena.halfW, hd = arena.halfD;
  return canvasTex(S, S, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const toX = x => (x / (hw * 2) + 0.5) * w;
    const toY = z => (z / (hd * 2) + 0.5) * h; // plane rotated -PI/2 maps canvas y to +z
    const sx = w / (hw * 2), sy = h / (hd * 2);

    // chalk hopscotch (amarelinha) painted near side edge
    const drawChalkBox = (x, z, bw, bd, label) => {
      g.save();
      g.strokeStyle = 'rgba(250,240,220,0.42)';
      g.lineWidth = 3;
      g.strokeRect(toX(x - bw / 2), toY(z - bd / 2), bw * sx, bd * sy);
      g.fillStyle = 'rgba(250,240,220,0.5)';
      g.font = '700 20px sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(label, toX(x), toY(z));
      g.restore();
    };
    const hx = -hw + 2.2, hz = 3;
    for (let i = 0; i < 6; i++) drawChalkBox(hx, hz + i * 0.95, 1.3, 0.85, String(i + 1));

    // faded yellow lane dashes along market aisle
    g.fillStyle = 'rgba(246,196,72,0.20)';
    for (let z = -hd + 3; z < hd - 3; z += 2.4) {
      g.fillRect(toX(-0.18), toY(z), 0.36 * sx, 1.2 * sy);
    }

    // manhole / drain grates
    for (const [mx, mz] of [[-hw * 0.45, -hd * 0.55], [hw * 0.5, hd * 0.48], [hw * 0.55, -hd * 0.35]]) {
      const x = toX(mx), y = toY(mz);
      g.fillStyle = 'rgba(95,86,80,0.42)';
      g.beginPath(); g.ellipse(x, y, 0.55 * sx, 0.55 * sy, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(150,135,120,0.5)'; g.lineWidth = 3;
      g.beginPath(); g.ellipse(x, y, 0.48 * sx, 0.48 * sy, 0, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = 'rgba(20,16,18,0.6)'; g.lineWidth = 2;
      for (let k = -3; k <= 3; k++) {
        g.beginPath(); g.moveTo(x + k * 7, y - 14); g.lineTo(x + k * 7, y + 14); g.stroke();
      }
    }

    // warm dappled sunlight patches & soft awning-wear stains
    const r = rng(arena.halfD * 313);
    for (let i = 0; i < 26; i++) {
      const x = r() * w, y = r() * h, rad = 60 + r() * 110;
      const gr = g.createRadialGradient(x, y, 2, x, y, rad);
      gr.addColorStop(0, 'rgba(255,206,120,0.10)');
      gr.addColorStop(1, 'rgba(255,206,120,0)');
      g.fillStyle = gr;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }, false);
}

// Painted hand-lettered market sign on wood
export function makeSignTexture(text, bg = '#f5e6c8', ink = '#b8321f', border = '#1f6d61') {
  const key = text + bg + ink + border;
  makeSignTexture.cache = makeSignTexture.cache || new Map();
  if (makeSignTexture.cache.has(key)) return makeSignTexture.cache.get(key);
  const t = canvasTex(512, 160, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    // brush border (slightly wobbly double stroke)
    g.strokeStyle = border;
    g.lineWidth = 11;
    g.strokeRect(10, 10, w - 20, h - 20);
    g.strokeStyle = ink;
    g.lineWidth = 3;
    g.strokeRect(20, 20, w - 40, h - 40);

    // hand-painted letters with slight tilt & bounce
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const fs = text.length > 13 ? 58 : (text.length > 9 ? 70 : 86);
    g.font = `700 ${fs}px "Lilita One", "Bricolage Grotesque", sans-serif`;
    const chars = text.split('');
    const widths = chars.map(ch => g.measureText(ch).width);
    const total = widths.reduce((a, b) => a + b, 0) + (chars.length - 1) * 3;
    let x = w / 2 - total / 2;
    let seed = text.length * 17 + text.charCodeAt(0);
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < chars.length; i++) {
      const cx = x + widths[i] / 2;
      const cy = h / 2 + 4 + (rnd() - 0.5) * 5;
      const rot = (rnd() - 0.5) * 0.11;
      g.save();
      g.translate(cx, cy);
      g.rotate(rot);
      // drop shadow paint
      g.fillStyle = 'rgba(40,22,14,0.30)';
      g.fillText(chars[i], 4, 5);
      g.fillStyle = ink;
      g.fillText(chars[i], 0, 0);
      g.restore();
      x += widths[i] + 3;
    }
    // small decorative brush stars at corners
    g.fillStyle = border;
    for (const sx of [42, w - 42]) {
      g.beginPath(); g.arc(sx, h / 2, 7, 0, Math.PI * 2); g.fill();
    }
  });
  makeSignTexture.cache.set(key, t);
  return t;
}
