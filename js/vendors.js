// Feira Furiosa — the six vendors: stats, moves, passives, rigs and vector portraits.
import { Builder } from './geo.js';
import { createRig, humanEyes, humanBrows, humanMouths } from './rig.js';
import * as THREE from 'three';

function cylAlongZ(b, rt, rb, len, x, y, z, color) {
  b.cyl(rt, rb, len, 14, x, y, z, color, Math.PI / 2, 0, 0);
}

/* ---------------- model builders ---------------- */

function cocoBuild() {
  const skin = 0xb87a46, straw = 0xe6c67c;
  return createRig({
    style: 'bowl', superStyle: 'slam', hipY: 0.56, armLen: 0.38, shoulderX: 0.4, shoulderY: 0.37, neckY: 0.49,
    mouthPos: [0, 0.078, 0.262],
    torso(b) {
      // striped tank top (regata)
      const cols = [0xf5ebd4, 0x2b80a8];
      for (let i = 0; i < 5; i++) b.cyl(0.43 - i * 0.009, 0.445 - i * 0.008, 0.105, 14, 0, 0.06 + i * 0.098, 0, cols[i % 2]);
      b.cyl(0.445, 0.45, 0.08, 14, 0, 0.03, 0, 0x2b80a8); // blue hem
      // rope belt + knot
      b.torus(0.445, 0.034, 0, 0.1, 0, 0xdcb876, Math.PI / 2, 0, 0, Math.PI * 2, 6, 18);
      b.sph(0.055, 0.2, 0.1, 0.41, 0xcaa55e);
      b.box(0.045, 0.18, 0.04, 0.22, 0.0, 0.42, 0xdcb876, 0, 0, 0.2);
      b.box(0.045, 0.16, 0.04, 0.16, 0.02, 0.43, 0xdcb876, 0, 0, -0.2);
      // straps over shoulders
      b.box(0.11, 0.22, 0.06, -0.26, 0.46, 0.25, 0x2b80a8, -0.5, 0, 0);
      b.box(0.11, 0.22, 0.06, 0.26, 0.46, 0.25, 0x2b80a8, -0.5, 0, 0);
      // woven straw basket of coconuts on his back
      b.cyl(0.27, 0.23, 0.34, 10, 0, 0.28, -0.44, 0xc99b58, -0.18, 0, 0);
      b.torus(0.265, 0.03, 0, 0.44, -0.47, 0xa97a3e, Math.PI / 2 - 0.18, 0, 0);
      b.torus(0.25, 0.016, 0, 0.25, -0.43, 0x9c6e38, Math.PI / 2 - 0.18, 0, 0);
      b.sph(0.12, -0.1, 0.48, -0.47, 0x6d431f, 1, 1.1, 1);
      b.sph(0.115, 0.11, 0.5, -0.45, 0x7b4e27, 1, 1.1, 1);
      b.sph(0.1, 0.0, 0.53, -0.36, 0x5f3a1b, 1, 1.1, 1);
      // basket straps across back
      b.box(0.06, 0.4, 0.05, -0.15, 0.28, -0.25, 0x5b3b22, 0.2, 0, 0);
      b.box(0.06, 0.4, 0.05, 0.15, 0.28, -0.25, 0x5b3b22, 0.2, 0, 0);
    },
    leg(b, side, hipY) {
      b.box(0.21, 0.2, 0.24, 0, -0.1, 0, 0x2f5f88); // denim shorts
      b.cyl(0.078, 0.07, hipY - 0.26, 8, 0, -(0.2 + (hipY - 0.26) / 2), 0, skin);
      // chinelo (flip-flop)
      b.box(0.17, 0.045, 0.3, 0, -hipY + 0.022, 0.04, 0x1f4f78);
      b.box(0.035, 0.05, 0.14, 0, -hipY + 0.055, 0.06, 0xe8482f);
      b.box(0.11, 0.04, 0.04, 0, -hipY + 0.06, 0.1, 0xe8482f);
      void side;
    },
    arm(b, side, L) {
      b.sph(0.125, 0, -0.03, 0, skin, 1, 1, 1); // shoulder
      b.cyl(0.095, 0.085, L * 0.5, 8, 0, -L * 0.28, 0, skin);
      b.cyl(0.085, 0.08, L * 0.4, 8, 0, -L * 0.72, 0.02, skin, 0.15, 0, 0);
      b.sph(0.095, 0, -L, 0.03, skin);
      if (side === -1) {
        // green drinking coconut with white straw in left hand!
        b.sph(0.14, -0.03, -L - 0.02, 0.16, 0x68a63b, 1, 1.12, 1);
        b.cyl(0.05, 0.05, 0.03, 8, -0.03, -L + 0.12, 0.16, 0x4b8528);
        b.cyl(0.016, 0.016, 0.2, 6, 0.01, -L + 0.18, 0.17, 0xfbf6ea, 0, 0, -0.35);
      } else {
        b.box(0.03, 0.09, 0.03, -0.03, -L - 0.05, 0.1, skin);
      }
    },
    weapon(b) {
      // hairy brown bowling coconut along -y
      b.sph(0.175, 0, -0.13, 0.02, 0x6e421e, 1, 1.14, 1, 14, 10);
      b.torus(0.166, 0.012, 0, -0.13, 0.02, 0x8b5a2e, 0.3, 0, 0);
      b.torus(0.166, 0.012, 0, -0.13, 0.02, 0x8b5a2e, 1.4, 0.8, 0);
      for (const [dx, dz] of [[-0.05, -0.04], [0.05, -0.04], [0, 0.05]]) {
        b.sph(0.025, dx, -0.3, dz + 0.02, 0x2a180b);
      }
    },
    head(b) {
      b.sph(0.28, 0, 0.2, 0, skin, 1.03, 0.96, 0.96, 16, 12);
      b.sph(0.055, -0.275, 0.19, 0, skin, 0.6, 1, 0.8);
      b.sph(0.055, 0.275, 0.19, 0, skin, 0.6, 1, 0.8);
      b.sph(0.056, 0, 0.18, 0.27, 0xa66738, 1.15, 0.9, 1);
      // rosy sun-burnt cheeks
      b.sph(0.05, -0.16, 0.125, 0.23, 0xc46749, 1, 0.7, 0.35);
      b.sph(0.05, 0.16, 0.125, 0.23, 0xc46749, 1, 0.7, 0.35);
      // sideburns & back hair
      b.sph(0.08, -0.23, 0.22, -0.08, 0x5b4738, 0.6, 1.6, 1.3);
      b.sph(0.08, 0.23, 0.22, -0.08, 0x5b4738, 0.6, 1.6, 1.3);
      b.sph(0.22, 0, 0.22, -0.11, 0x5b4738, 1.05, 0.95, 0.8);
      // big salt-and-pepper walrus moustache
      b.sph(0.065, -0.068, 0.112, 0.26, 0x6b5645, 1.55, 0.65, 0.75, 10, 8);
      b.sph(0.065, 0.068, 0.112, 0.26, 0x6b5645, 1.55, 0.65, 0.75, 10, 8);
      b.sph(0.04, -0.13, 0.1, 0.245, 0x6b5645, 0.8, 1, 0.8);
      b.sph(0.04, 0.13, 0.1, 0.245, 0x6b5645, 0.8, 1, 0.8);
      // wide straw hat with woven rings & crimson band
      b.cyl(0.56, 0.58, 0.04, 22, 0, 0.39, 0, straw);
      b.torus(0.37, 0.012, 0, 0.412, 0, 0xcda458, Math.PI / 2, 0, 0);
      b.torus(0.46, 0.012, 0, 0.412, 0, 0xcda458, Math.PI / 2, 0, 0);
      b.torus(0.53, 0.012, 0, 0.412, 0, 0xcda458, Math.PI / 2, 0, 0);
      b.cyl(0.24, 0.3, 0.22, 16, 0, 0.5, 0, 0xefd38e);
      b.cyl(0.305, 0.31, 0.06, 16, 0, 0.425, 0, 0xc83422);
      b.sph(0.245, 0, 0.6, 0, 0xefd38e, 1, 0.35, 1);
    },
    eyes: (b) => humanEyes(b, 0xfdf6e8, 0x2a1b12, 0.105, 0.235, 0.248),
    brows: (b) => humanBrows(b, 0x5b4738, 0.105, 0.312, 0.25),
    mouthSmile: (b) => b.torus(0.045, 0.011, 0, 0.012, 0, 0x3a2014, 0, 0, Math.PI * 1.15, Math.PI * 0.7),
    mouthOpen: (b) => {
      b.sph(0.055, 0, 0, 0, 0x381a12, 1, 0.85, 0.4);
      b.box(0.075, 0.018, 0.02, 0, 0.03, 0.015, 0xfff6e8);
    }
  });
}

function pastelBuild() {
  const skin = 0xe9b286;
  return createRig({
    style: 'wok', superStyle: 'slam', hipY: 0.5, armLen: 0.36, shoulderX: 0.37, shoulderY: 0.37, neckY: 0.5,
    mouthPos: [0, 0.095, 0.266],
    torso(b) {
      // red skirt with white polka dots
      b.cyl(0.29, 0.52, 0.5, 16, 0, 0.18, 0, 0xd63f2b);
      const dots = [[-0.2, 0.06, 0.44], [0.2, 0.06, 0.44], [0, 0.2, 0.43], [-0.26, 0.24, 0.33], [0.26, 0.24, 0.33],
        [-0.36, 0.02, -0.3], [0.36, 0.02, -0.3], [0, 0.06, -0.48], [-0.14, 0.3, -0.34], [0.14, 0.3, -0.34], [-0.42, 0.14, 0.22], [0.42, 0.14, 0.22]];
      for (const [x, y, z] of dots) b.sph(0.034, x, y, z, 0xfaf1de, 1, 1, 0.5);
      // cream blouse top
      b.cyl(0.3, 0.3, 0.24, 14, 0, 0.49, 0, 0xf7eed9);
      b.torus(0.2, 0.032, 0, 0.6, 0.03, 0xd63f2b, Math.PI / 2, 0, 0);
      // apron bib, pocket & waistband
      b.box(0.36, 0.24, 0.05, 0, 0.48, 0.29, 0xfbf4e4);
      b.box(0.5, 0.42, 0.05, 0, 0.17, 0.41, 0xfbf4e4, -0.1, 0, 0);
      b.box(0.56, 0.075, 0.08, 0, 0.37, 0.39, 0xfbf4e4);
      b.box(0.28, 0.17, 0.04, 0, 0.18, 0.445, 0xefe2c6);
      b.cyl(0.02, 0.02, 0.22, 6, -0.06, 0.31, 0.45, 0x9c6535, 0, 0, -0.2); // wooden spoon handle in pocket
      b.sph(0.035, -0.085, 0.41, 0.45, 0xb37a42);
      b.cyl(0.026, 0.026, 0.22, 6, 0.06, 0.31, 0.45, 0xd8a25e, 0, 0, 0.22); // rolling pin handle
      // big cream bow at back waist (reads from above!)
      b.sph(0.07, 0, 0.38, -0.42, 0xfbf4e4);
      b.sph(0.12, -0.14, 0.4, -0.43, 0xfbf4e4, 1.1, 0.8, 0.55);
      b.sph(0.12, 0.14, 0.4, -0.43, 0xfbf4e4, 1.1, 0.8, 0.55);
      b.box(0.07, 0.26, 0.04, -0.07, 0.23, -0.43, 0xfbf4e4, -0.15, 0, 0.18);
      b.box(0.07, 0.26, 0.04, 0.07, 0.23, -0.43, 0xfbf4e4, -0.15, 0, -0.18);
      // checkered kitchen towel at hip
      for (let i = 0; i < 4; i++) {
        b.box(0.075, 0.28, 0.03, -0.36, 0.18, -0.12 + i * 0.07, i % 2 ? 0xf7eed9 : 0xd63f2b, 0, 0, 0.12);
      }
    },
    leg(b, side, hipY) {
      b.cyl(0.068, 0.062, hipY - 0.08, 8, 0, -(hipY) / 2 - 0.02, 0, 0xf6ead4);
      b.sph(0.095, 0, -hipY + 0.05, 0.04, 0x8f2318, 1, 0.65, 1.45); // red mary-janes
      b.box(0.15, 0.03, 0.27, 0, -hipY + 0.015, 0.04, 0x5c1810);
      void side;
    },
    arm(b, side, L) {
      b.sph(0.145, 0, -0.02, 0, 0xf7eed9, 1, 0.95, 1); // puffy sleeve
      b.cyl(0.082, 0.075, L * 0.7, 8, 0, -L * 0.45, 0, skin);
      b.sph(0.088, 0, -L, 0, skin);
      if (side === -1) {
        // wooden spatula in left hand
        b.cyl(0.024, 0.024, 0.32, 6, 0, -L - 0.1, 0.08, 0x9a6334, 0.5, 0, 0);
        b.box(0.11, 0.16, 0.025, 0, -L - 0.24, 0.17, 0xc28a4e, 0.5, 0, 0);
      }
    },
    weapon(b) {
      // cast-iron wok held along arm axis (-y handle, bowl opening +z)
      b.cyl(0.034, 0.038, 0.42, 8, 0, -0.2, 0, 0x4c2e1a);
      b.cyl(0.045, 0.045, 0.06, 8, 0, -0.38, 0, 0x26252b);
      b.cyl(0.39, 0.24, 0.22, 16, 0, -0.54, 0, 0x2a2930, Math.PI / 2, 0, 0);
      b.torus(0.38, 0.02, 0, -0.54, 0.11, 0x43424c);
      // hot oil surface with peppers & bubbles
      cylAlongZ(b, 0.33, 0.33, 0.02, 0, -0.54, 0.1, 0xf58a1c);
      b.sph(0.05, -0.1, -0.47, 0.115, 0xffd34d, 1, 1, 0.4);
      b.sph(0.045, 0.12, -0.6, 0.115, 0xffc23a, 1, 1, 0.4);
      b.box(0.09, 0.03, 0.02, 0.05, -0.45, 0.118, 0xd92b1c, 0, 0, 0.4);
      b.box(0.07, 0.028, 0.02, -0.13, -0.61, 0.118, 0xd92b1c, 0, 0, -0.3);
      // flames licking underneath
      b.cone(0.09, 0.18, 7, -0.1, -0.5, -0.17, 0xff6a1a, -Math.PI / 2, 0, 0);
      b.cone(0.07, 0.15, 7, 0.1, -0.58, -0.17, 0xffb72e, -Math.PI / 2, 0, 0);
    },
    head(b) {
      b.sph(0.28, 0, 0.2, 0, skin, 1.06, 0.96, 0.98, 16, 12);
      b.sph(0.055, -0.28, 0.18, 0, skin);
      b.sph(0.055, 0.28, 0.18, 0, skin);
      // gold hoop earrings
      b.torus(0.055, 0.014, -0.29, 0.12, 0, 0xf4bc3e, 0, Math.PI / 2, 0);
      b.torus(0.055, 0.014, 0.29, 0.12, 0, 0xf4bc3e, 0, Math.PI / 2, 0);
      b.sph(0.048, 0, 0.175, 0.275, 0xda996a, 1.1, 0.9, 1);
      // rosy cheeks
      b.sph(0.06, -0.16, 0.13, 0.235, 0xe97a6a, 1, 0.75, 0.35);
      b.sph(0.06, 0.16, 0.13, 0.235, 0xe97a6a, 1, 0.75, 0.35);
      // dark curls + back bun + red bandana under toque
      b.sph(0.24, 0, 0.25, -0.1, 0x3b2317, 1.08, 1, 0.85);
      b.sph(0.08, -0.25, 0.3, 0.08, 0x3b2317);
      b.sph(0.08, 0.25, 0.3, 0.08, 0x3b2317);
      b.sph(0.14, 0, 0.24, -0.26, 0x3b2317);
      b.cyl(0.282, 0.284, 0.055, 16, 0, 0.36, 0, 0xc93020);
      // tall puffy chef toque
      b.cyl(0.265, 0.265, 0.12, 16, 0, 0.43, 0, 0xfbf7ee);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        b.box(0.025, 0.12, 0.025, Math.cos(a) * 0.265, 0.43, Math.sin(a) * 0.265, 0xe9dfcc);
      }
      b.sph(0.29, 0, 0.62, 0, 0xffffff, 1.06, 0.85, 1.06, 16, 10);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.3;
        b.sph(0.15, Math.cos(a) * 0.19, 0.72, Math.sin(a) * 0.19, 0xffffff, 1, 0.95, 1);
      }
      b.sph(0.15, 0, 0.77, 0, 0xffffff);
    },
    eyes: (b) => humanEyes(b, 0xfdf8ef, 0x3a2116, 0.105, 0.235, 0.252),
    brows: (b) => humanBrows(b, 0x3b2317, 0.105, 0.315, 0.252),
    mouthSmile: (b) => b.torus(0.056, 0.015, 0, 0.015, 0, 0xb62b26, 0, 0, Math.PI * 1.15, Math.PI * 0.7),
    mouthOpen: (b) => {
      b.sph(0.068, 0, 0, 0, 0x8f1f1a, 1, 0.95, 0.4);
      b.sph(0.04, 0, -0.03, 0.018, 0xe06962, 1, 0.7, 0.4);
      b.box(0.09, 0.02, 0.02, 0, 0.042, 0.016, 0xfff8ec);
    }
  });
}

function guardaBuild() {
  const skin = 0xf0c49e, navy = 0x273f6b;
  return createRig({
    style: 'fencing', superStyle: 'buff', hipY: 0.6, armLen: 0.4, shoulderX: 0.35, shoulderY: 0.4, neckY: 0.52,
    hipX: 0.14,
    mouthPos: [0, 0.082, 0.262],
    torso(b) {
      // navy tailcoat + mustard waistcoat
      b.cyl(0.31, 0.34, 0.52, 12, 0, 0.26, 0, navy);
      b.cyl(0.32, 0.33, 0.16, 12, 0, 0.42, 0, 0x1f3257);
      b.box(0.27, 0.36, 0.06, 0, 0.27, 0.3, 0xe7ad32); // waistcoat
      b.box(0.13, 0.16, 0.05, 0, 0.46, 0.3, 0xfbf5e8); // shirt front
      for (let i = 0; i < 4; i++) b.sph(0.022, 0, 0.16 + i * 0.075, 0.335, 0xffd25a);
      // burgundy cravat / bow tie
      b.sph(0.045, 0, 0.5, 0.32, 0x9e2824);
      b.sph(0.055, -0.06, 0.5, 0.32, 0x9e2824, 1, 0.75, 0.7);
      b.sph(0.055, 0.06, 0.5, 0.32, 0x9e2824, 1, 0.75, 0.7);
      // long coattails with red lining + tails vent
      b.box(0.21, 0.52, 0.06, -0.13, -0.1, -0.3, navy, -0.2, 0, 0.1);
      b.box(0.21, 0.52, 0.06, 0.13, -0.1, -0.3, navy, -0.2, 0, -0.1);
      b.box(0.16, 0.44, 0.02, -0.13, -0.1, -0.265, 0xb33227, -0.2, 0, 0.1);
      b.box(0.16, 0.44, 0.02, 0.13, -0.1, -0.265, 0xb33227, -0.2, 0, -0.1);
      // gold epaulettes
      b.box(0.16, 0.06, 0.2, -0.32, 0.45, 0, 0xf2be3e);
      b.box(0.16, 0.06, 0.2, 0.32, 0.45, 0, 0xf2be3e);
      b.box(0.07, 0.36, 0.04, 0, 0.28, -0.34, 0x1b2c4c); // back seam
    },
    leg(b, side, hipY) {
      b.cyl(0.085, 0.08, hipY - 0.22, 8, 0, -(hipY - 0.22) / 2 - 0.06, 0, 0xf1e5cb);
      b.cyl(0.088, 0.095, 0.22, 8, 0, -hipY + 0.12, 0, 0x1e1c24); // polished boot
      b.box(0.17, 0.08, 0.29, 0, -hipY + 0.04, 0.04, 0x17151c);
      b.box(0.14, 0.04, 0.06, 0, -hipY + 0.01, -0.05, 0x0f0e13);
      void side;
    },
    arm(b, side, L) {
      b.cyl(0.092, 0.08, L * 0.9, 8, 0, -L * 0.45, 0, navy);
      b.cyl(0.088, 0.088, 0.06, 8, 0, -L * 0.88, 0, 0xf7f2e6); // white cuff
      b.sph(0.088, 0, -L, 0, 0xf7f2e6); // fencing glove
      void side;
    },
    weapon(b) {
      // closed striped umbrella held as a rapier; shaft along -y
      b.torus(0.055, 0.018, 0, 0.03, 0.035, 0x6e4425, 0, 0, 0, Math.PI * 1.4, 6, 10);
      b.cyl(0.024, 0.024, 0.92, 8, 0, -0.45, 0, 0x7a5230);
      b.cone(0.14, 0.64, 10, 0, -0.62, 0, 0x1f7d6e, Math.PI, 0, 0);
      // cream stripes wrapping the cone
      b.cyl(0.112, 0.122, 0.045, 10, 0, -0.56, 0, 0xf3e8cf);
      b.cyl(0.072, 0.082, 0.04, 10, 0, -0.76, 0, 0xf3e8cf);
      b.cone(0.03, 0.16, 8, 0, -1.06, 0, 0xe3e8f0, Math.PI, 0, 0); // silver ferrule
    },
    head(b) {
      b.sph(0.27, 0, 0.2, 0, skin, 0.98, 1.02, 0.96, 16, 12);
      b.sph(0.05, -0.265, 0.2, 0, skin);
      b.sph(0.05, 0.265, 0.2, 0, skin);
      b.sph(0.042, 0, 0.185, 0.268, 0xe3b088, 0.9, 1.1, 1.2);
      b.sph(0.22, 0, 0.25, -0.08, 0x2e2018, 1.02, 1, 0.9);
      b.sph(0.075, -0.24, 0.27, 0.06, 0x2e2018);
      b.sph(0.075, 0.24, 0.27, 0.06, 0x2e2018);
      // handlebar moustache
      b.sph(0.042, -0.05, 0.11, 0.263, 0x2e2018, 1.5, 0.55, 0.7);
      b.sph(0.042, 0.05, 0.11, 0.263, 0x2e2018, 1.5, 0.55, 0.7);
      b.sph(0.022, -0.115, 0.125, 0.255, 0x2e2018);
      b.sph(0.022, 0.115, 0.125, 0.255, 0x2e2018);
      // monocle on right eye + chain
      b.torus(0.072, 0.011, 0.105, 0.23, 0.268, 0xf5c545);
      b.cyl(0.006, 0.006, 0.12, 4, 0.19, 0.13, 0.24, 0xf5c545, 0, 0, -0.45);
      // top hat
      b.cyl(0.41, 0.41, 0.035, 20, 0, 0.395, 0, 0x1b1922);
      b.cyl(0.26, 0.285, 0.4, 18, 0, 0.61, 0, 0x1e1c26);
      b.cyl(0.289, 0.29, 0.075, 18, 0, 0.45, 0, 0x8e2622);
      b.box(0.06, 0.05, 0.02, 0, 0.45, 0.29, 0xf5c545);
      b.cyl(0.268, 0.268, 0.03, 18, 0, 0.81, 0, 0x262330);
    },
    eyes: (b) => humanEyes(b, 0xfdf8ef, 0x2b1d14, 0.105, 0.23, 0.252),
    brows: (b) => humanBrows(b, 0x2e2018, 0.105, 0.315, 0.25),
    mouthSmile: (b) => b.torus(0.042, 0.01, 0, 0.01, 0, 0x4a2a1c, 0, 0, Math.PI * 1.15, Math.PI * 0.7),
    mouthOpen: (b) => {
      b.sph(0.052, 0, 0, 0, 0x4a1c16, 1, 0.9, 0.4);
      b.box(0.07, 0.018, 0.02, 0, 0.03, 0.015, 0xfff8ec);
    },
    extra(rig) {
      // open striped parasol (hidden unless parry / win / super)
      const g = new THREE.Group();
      g.position.set(0, -0.4, 0);
      const b = new Builder();
      const R = 0.88, th = 1.14;
      for (let i = 0; i < 12; i++) {
        const geo = new THREE.SphereGeometry(R, 3, 5, (i / 12) * Math.PI * 2, Math.PI * 2 / 12 + 0.01, 0, th);
        b.add(geo, i % 2 ? 0xf5ead0 : 0x1f7d6e, 0, 0, 0, Math.PI, 0, 0);
        geo.dispose();
      }
      const rimY = -Math.cos(th) * R, rimR = Math.sin(th) * R;
      b.torus(rimR, 0.016, 0, rimY, 0, 0xf5ead0, Math.PI / 2, 0, 0, Math.PI * 2, 5, 24);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        b.sph(0.03, Math.cos(a) * rimR, rimY, Math.sin(a) * rimR, 0xf5ead0);
      }
      b.cone(0.03, 0.24, 8, 0, -R - 0.08, 0, 0xdfe5ee, Math.PI, 0, 0);
      // gold tip knob inside
      b.sph(0.04, 0, rimY + 0.1, 0, 0xf5c545);
      g.add(b.mesh(rig.mat, true, false));
      g.visible = false;
      rig.weapon.add(g);
      rig.parasol = g;
      rig.weaponClosed = rig.weapon.children[0];
    }
  });
}

function rosaBuild() {
  const skin = 0xe7b58c;
  return createRig({
    style: 'water', superStyle: 'spin', hipY: 0.54, armLen: 0.37, shoulderX: 0.36, shoulderY: 0.37, neckY: 0.49,
    mouthPos: [0, 0.1, 0.264],
    torso(b) {
      // sage skirt with painted leaf hem
      b.cyl(0.29, 0.49, 0.5, 16, 0, 0.2, 0, 0x3c8560);
      b.cyl(0.47, 0.5, 0.05, 16, 0, -0.03, 0, 0x276446);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        b.sph(0.055, Math.cos(a) * 0.45, 0.06, Math.sin(a) * 0.45, 0x7cc48e, 0.9, 0.6, 0.9);
      }
      // cream blouse + green apron bib
      b.cyl(0.29, 0.3, 0.26, 14, 0, 0.47, 0, 0xf7efdc);
      b.box(0.34, 0.26, 0.05, 0, 0.46, 0.28, 0x2f7552);
      b.box(0.48, 0.36, 0.05, 0, 0.2, 0.39, 0x2f7552, -0.12, 0, 0);
      b.box(0.54, 0.06, 0.06, 0, 0.37, 0.37, 0x235e40);
      b.box(0.26, 0.16, 0.04, 0, 0.2, 0.425, 0x256645);
      // flower stems & blooms poking out of apron pocket
      for (const [x, c] of [[-0.08, 0xf6c236], [0.0, 0xe8508a], [0.08, 0xff7548]]) {
        b.cyl(0.012, 0.012, 0.16, 5, x, 0.32, 0.43, 0x2d6e42, 0, 0, x * -2);
        b.sph(0.042, x * 1.2, 0.4, 0.44, c);
      }
      // big woven back basket overflowing with flowers!
      b.cyl(0.27, 0.21, 0.32, 12, 0, 0.32, -0.38, 0xcfa05c, -0.12, 0, 0);
      b.torus(0.268, 0.026, 0, 0.47, -0.4, 0xa87c40, Math.PI / 2 - 0.12, 0, 0);
      b.torus(0.25, 0.016, 0, 0.3, -0.36, 0xa87c40, Math.PI / 2 - 0.12, 0, 0);
      const blooms = [
        [-0.13, 0.52, -0.4, 0xe94d8b], [0.12, 0.54, -0.38, 0xffc531], [0, 0.6, -0.46, 0xff6d47],
        [-0.06, 0.55, -0.3, 0x9b5de5], [0.1, 0.49, -0.48, 0xf04e9d], [-0.18, 0.45, -0.35, 0xff8c2e], [0.19, 0.46, -0.33, 0xf2547d]
      ];
      for (const [x, y, z, c] of blooms) {
        b.sph(0.095, x, y, z, 0x2f7c4b, 1.3, 0.6, 1.3); // leaf base
        b.sph(0.085, x, y + 0.03, z, c, 1.1, 0.85, 1.1);
        b.sph(0.03, x, y + 0.09, z, 0xfff0b8);
      }
    },
    leg(b, side, hipY) {
      b.cyl(0.065, 0.06, hipY - 0.1, 8, 0, -hipY / 2, 0, skin);
      b.sph(0.088, 0, -hipY + 0.045, 0.04, 0x8a3b2b, 1, 0.6, 1.4);
      b.box(0.14, 0.03, 0.25, 0, -hipY + 0.015, 0.04, 0x5c261b);
      void side;
    },
    arm(b, side, L) {
      b.sph(0.12, 0, -0.03, 0, 0xf7efdc);
      b.cyl(0.076, 0.068, L * 0.68, 8, 0, -L * 0.42, 0, skin);
      b.sph(0.084, 0, -L, 0, skin);
      // thin vine bracelet on left wrist
      if (side === -1) b.torus(0.075, 0.014, 0, -L * 0.84, 0, 0x4da668, Math.PI / 2, 0, 0);
    },
    weapon(b) {
      // teal watering can with brass rose spout
      b.cyl(0.15, 0.16, 0.28, 12, 0, -0.14, 0.02, 0x48a88f, Math.PI / 2, 0, 0);
      b.cyl(0.158, 0.158, 0.03, 12, 0, -0.27, 0.02, 0xc98048, Math.PI / 2, 0, 0);
      b.torus(0.1, 0.02, 0, 0.02, 0.02, 0x3a8c76, 0, Math.PI / 2, 0, Math.PI, 6, 10);
      // long spout extending along -y and out +z
      b.cyl(0.03, 0.055, 0.38, 8, 0, -0.32, 0.17, 0x48a88f, 0.85, 0, 0);
      b.cone(0.095, 0.08, 10, 0, -0.46, 0.31, 0xe0ae4e, -2.28, 0, 0);
      b.sph(0.06, 0, -0.48, 0.33, 0xc38d33, 1, 0.6, 1);
    },
    head(b) {
      b.sph(0.27, 0, 0.2, 0, skin, 1.02, 0.97, 0.96, 16, 12);
      b.sph(0.05, -0.265, 0.19, 0, skin);
      b.sph(0.05, 0.265, 0.19, 0, skin);
      b.sph(0.042, 0, 0.18, 0.27, 0xd89c72, 1.1, 0.9, 1);
      b.sph(0.055, -0.155, 0.13, 0.235, 0xea7f6b, 1, 0.75, 0.35);
      b.sph(0.055, 0.155, 0.13, 0.235, 0xea7f6b, 1, 0.75, 0.35);
      // freckles
      for (const [x, y] of [[-0.13, 0.16], [-0.18, 0.15], [0.13, 0.16], [0.18, 0.15], [-0.15, 0.13], [0.15, 0.13]]) {
        b.sph(0.009, x, y, 0.256, 0x9e5f38);
      }
      // dark hair + side braid with pink tie
      b.sph(0.245, 0, 0.23, -0.08, 0x3c251a, 1.05, 1, 0.9);
      b.sph(0.085, -0.25, 0.12, 0.1, 0x3c251a);
      b.sph(0.078, -0.26, 0.02, 0.15, 0x3c251a);
      b.sph(0.07, -0.265, -0.06, 0.19, 0x3c251a);
      b.torus(0.042, 0.016, -0.265, -0.1, 0.2, 0xe94d8b, Math.PI / 2, 0, 0);
      // sun hat + crown of pink bougainvillea
      b.cyl(0.49, 0.5, 0.035, 22, 0, 0.385, 0, 0xeac984);
      b.cyl(0.24, 0.29, 0.19, 16, 0, 0.48, 0, 0xdfb96d);
      b.cyl(0.292, 0.294, 0.045, 16, 0, 0.41, 0, 0x2f7c4b);
      b.sph(0.24, 0, 0.57, 0, 0xe8c67e, 1, 0.3, 1);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + 0.2;
        const x = Math.cos(a) * 0.3, z = Math.sin(a) * 0.3;
        b.sph(0.055, x * 1.08, 0.42, z * 1.08, 0x2f7c4b, 1.2, 0.5, 1.2);
        b.sph(0.056, x, 0.445, z, i % 2 ? 0xe84485 : 0xf2669c, 1.15, 0.8, 1.15);
        b.sph(0.018, x, 0.48, z, 0xffe27a);
      }
    },
    eyes: (b) => humanEyes(b, 0xfdf8ef, 0x3a2116, 0.102, 0.235, 0.25),
    brows: (b) => humanBrows(b, 0x3c251a, 0.105, 0.315, 0.25),
    mouthSmile: (b) => b.torus(0.052, 0.013, 0, 0.015, 0, 0xa82f2c, 0, 0, Math.PI * 1.15, Math.PI * 0.7),
    mouthOpen: (b) => {
      b.sph(0.06, 0, 0, 0, 0x8f231f, 1, 0.95, 0.4);
      b.box(0.08, 0.018, 0.02, 0, 0.038, 0.016, 0xfff8ec);
    }
  });
}

function pipaBuild() {
  const skin = 0xdca06e;
  return createRig({
    style: 'kite', superStyle: 'spin', hipY: 0.54, armLen: 0.37, shoulderX: 0.33, shoulderY: 0.36, neckY: 0.47,
    mouthPos: [0, 0.1, 0.264],
    torso(b) {
      // marigold tee with white collar & kite emblem
      b.cyl(0.31, 0.33, 0.46, 14, 0, 0.23, 0, 0xf6b92b);
      b.cyl(0.32, 0.33, 0.06, 14, 0, 0.06, 0, 0xe89e1c);
      b.torus(0.19, 0.03, 0, 0.45, 0.02, 0xfbf2de, Math.PI / 2, 0, 0);
      b.box(0.11, 0.11, 0.03, 0, 0.29, 0.31, 0x1d8f80, 0, 0, Math.PI / 4);
      b.box(0.14, 0.14, 0.03, 0, 0.28, -0.315, 0xe8442c, 0, 0, Math.PI / 4);
      b.box(0.13, 0.13, 0.032, 0, 0.28, -0.318, 0xfbf2de, 0, 0, Math.PI / 4);
      b.box(0.08, 0.08, 0.035, 0, 0.28, -0.32, 0x1d8f80, 0, 0, Math.PI / 4);
      b.cyl(0.31, 0.32, 0.09, 12, 0, -0.02, 0, 0x1f8b7d); // shorts waist
    },
    leg(b, side, hipY) {
      b.box(0.19, 0.22, 0.22, 0, -0.09, 0, 0x1f8b7d);
      b.cyl(0.07, 0.064, hipY - 0.26, 8, 0, -(0.2 + (hipY - 0.26) / 2), 0, skin);
      b.sph(0.095, 0, -hipY + 0.055, 0.05, 0xe33e2b, 1, 0.72, 1.45);
      b.box(0.155, 0.035, 0.28, 0, -hipY + 0.018, 0.045, 0xfdf7ea);
      b.box(0.07, 0.02, 0.03, 0, -hipY + 0.1, 0.08, 0xfdf7ea);
      void side;
    },
    arm(b, side, L) {
      b.sph(0.11, 0, -0.03, 0, 0xf6b92b);
      b.cyl(0.072, 0.066, L * 0.72, 8, 0, -L * 0.48, 0, skin);
      b.sph(0.082, 0, -L, 0, skin);
      if (side === -1) {
        // wooden kite reel (carretilha) in left hand
        b.cyl(0.13, 0.13, 0.03, 12, -0.09, -L, 0.05, 0xd69e5c, 0, 0, Math.PI / 2);
        b.cyl(0.13, 0.13, 0.03, 12, 0.09, -L, 0.05, 0xd69e5c, 0, 0, Math.PI / 2);
        b.cyl(0.085, 0.085, 0.16, 10, 0, -L, 0.05, 0xe33e2b, 0, 0, Math.PI / 2);
        b.box(0.12, 0.03, 0.03, -0.13, -L + 0.08, 0.05, 0x8a582c);
      } else {
        b.cyl(0.02, 0.02, 0.18, 6, 0, -L, 0.06, 0x8a582c, 0, 0, Math.PI / 2);
      }
    },
    weapon(b) {
      // handle grip with wound string
      b.cyl(0.042, 0.042, 0.2, 8, 0, -0.08, 0, 0xd69e5c, 0, 0, Math.PI / 2);
      b.cyl(0.045, 0.045, 0.12, 8, 0, -0.08, 0, 0xe33e2b, 0, 0, Math.PI / 2);
    },
    head(b) {
      b.sph(0.27, 0, 0.2, 0, skin, 1, 0.98, 0.96, 16, 12);
      b.sph(0.05, -0.26, 0.19, 0, skin);
      b.sph(0.05, 0.26, 0.19, 0, skin);
      b.sph(0.042, 0, 0.18, 0.27, 0xcb8d5b, 1.1, 0.9, 1);
      for (const [x, y] of [[-0.13, 0.155], [-0.175, 0.145], [0.13, 0.155], [0.175, 0.145], [-0.15, 0.13], [0.15, 0.13]]) {
        b.sph(0.01, x, y, 0.256, 0x8f5330);
      }
      // curly dark hair puffs + red headband
      b.sph(0.23, 0, 0.27, -0.09, 0x2c1c15, 1.08, 0.95, 0.95);
      const curls = [[-0.2, 0.34, 0.08], [0.2, 0.34, 0.08], [-0.23, 0.24, -0.12], [0.23, 0.24, -0.12], [-0.1, 0.39, -0.1], [0.11, 0.39, -0.08], [0, 0.26, -0.25]];
      for (const [x, y, z] of curls) b.sph(0.095, x, y, z, 0x2c1c15);
      b.cyl(0.282, 0.282, 0.065, 18, 0, 0.335, 0, 0xe63926);
      b.sph(0.055, 0, 0.33, -0.28, 0xc92b1b);
    },
    eyes: (b) => humanEyes(b, 0xfdf8ef, 0x2b1b12, 0.105, 0.235, 0.25, 0),
    brows: (b) => humanBrows(b, 0x2c1c15, 0.105, 0.315, 0.25),
    mouthSmile: (b) => {
      b.torus(0.062, 0.014, 0, 0.018, 0, 0x6d2d1d, 0, 0, Math.PI * 1.15, Math.PI * 0.7);
      b.box(0.085, 0.024, 0.018, 0, 0.008, 0.004, 0xfff8ec);
    },
    mouthOpen: (b) => {
      b.sph(0.07, 0, 0, 0, 0x7a2319, 1.1, 0.95, 0.4);
      b.box(0.1, 0.024, 0.02, 0, 0.044, 0.018, 0xffffff);
    },
    extra(rig) {
      // two long red scarf tails streaming from the knot at back of head
      const scarf = new THREE.Group();
      scarf.position.set(0, 0.33, -0.28);
      const sb = new Builder();
      sb.box(0.065, 0.42, 0.022, -0.045, -0.18, -0.12, 0xe63926, -0.55, 0, 0.1);
      sb.box(0.06, 0.36, 0.022, 0.045, -0.16, -0.1, 0xf04c33, -0.48, 0, -0.12);
      scarf.add(sb.mesh(rig.mat, false, false));
      rig.head.add(scarf);
      rig.scarf = scarf;

      // signature colourful paper kite hovering above her shoulder
      const kite = new THREE.Group();
      const kb = new Builder();
      // four bright quadrants painted on a flat backing diamond (red & yellow top, teal & cream bottom)
      kb.box(0.72, 0.72, 0.02, 0, -0.04, 0, 0xf7ead2, 0, 0, Math.PI / 4);
      kb.box(0.74, 0.74, 0.012, 0, -0.04, -0.012, 0xe83f2a, 0, 0, Math.PI / 4);
      // overlay coloured quadrants using flattened rotated squares
      const cHex = new THREE.Color();
      const tri = (ax, ay, bx, by, cx, cy, hex) => {
        const c = cHex.set(hex);
        const posA = kb.pos.length / 3;
        kb.pos.push(ax, ay, 0.018, bx, by, 0.018, cx, cy, 0.018);
        kb.nor.push(0, 0, 1, 0, 0, 1, 0, 0, 1);
        for (let i = 0; i < 3; i++) { kb.col.push(c.r, c.g, c.b); kb.uv.push(0.5, 0.5); }
        kb.idx.push(posA, posA + 1, posA + 2);
        kb.vcount += 3;
      };
      // perimeter CCW: top(0,0.52) -> left(-0.36,0) -> bottom(0,-0.6) -> right(0.36,0)
      tri(0, 0, 0, 0.52, -0.36, 0, 0xffcf33);   // top-left yellow
      tri(0, 0, -0.36, 0, 0, -0.6, 0x1fa898);    // bottom-left teal
      tri(0, 0, 0, -0.6, 0.36, 0, 0xfaf0d8);     // bottom-right cream
      tri(0, 0, 0.36, 0, 0, 0.52, 0xe83f2a);     // top-right red
      // bamboo frame sticks on front
      kb.box(0.02, 1.1, 0.02, 0, -0.04, 0.03, 0x8a5a2e);
      kb.box(0.72, 0.02, 0.02, 0, 0, 0.03, 0x8a5a2e);
      // tail with paper bows
      for (let i = 0; i < 4; i++) {
        const y = -0.72 - i * 0.2;
        kb.box(0.02, 0.22, 0.01, (i % 2 ? 0.03 : -0.03), y + 0.1, 0, 0xfaf0d8, 0, 0, i % 2 ? 0.15 : -0.15);
        kb.box(0.14, 0.06, 0.02, 0, y, 0, i % 2 ? 0xe83f2a : 0x1fa898, 0, 0, 0.4);
        kb.box(0.14, 0.06, 0.02, 0, y, 0, i % 2 ? 0xe83f2a : 0x1fa898, 0, 0, -0.4);
      }
      kite.add(kb.mesh(rig.mat, true, false));
      kite.position.set(0.68, 2.25, -0.5);
      kite.rotation.set(-0.48, -0.35, 0.18);
      rig.root.add(kite);
      rig.kite = kite;

      // kite string (3-point curve from hand to kite)
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
      const line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xfaf2df, transparent: true, opacity: 0.75 }));
      line.frustumCulled = false;
      rig.root.add(line);
      rig.kiteLine = line;
    },
    tickExtra(rig, st, t, dt, rm) {
      if (rig.scarf) {
        const wave = rm ? 0 : Math.sin(t * 9 + rig.seed) * 0.22;
        rig.scarf.rotation.x = -0.25 - st.move * 0.55 + wave * 0.4;
        rig.scarf.rotation.z = wave * 0.5;
      }
      if (rig.kite) {
        const tug = (st.atk || 0) * 0.5;
        rig.kite.position.set(
          0.68 + (rm ? 0 : Math.sin(t * 1.7) * 0.1) + tug * 0.25,
          2.25 + (rm ? 0 : Math.sin(t * 2.3) * 0.14) + (st.win ? Math.sin(t * 8) * 0.25 : 0) + tug * 0.35,
          -0.5 + tug * 0.9
        );
        rig.kite.rotation.set(-0.48 + tug * 0.4, -0.35 + (rm ? 0 : Math.sin(t * 1.3) * 0.22), 0.18 + (rm ? 0 : Math.sin(t * 2.1) * 0.18));
        if (rig.kiteLine) {
          const a = rig.kiteLine.geometry.attributes.position;
          const hx = 0.32, hy = 1.05, hz = 0.25;
          const kx = rig.kite.position.x, ky = rig.kite.position.y - 0.3, kz = rig.kite.position.z;
          a.setXYZ(0, hx, hy, hz);
          a.setXYZ(1, (hx + kx) / 2, (hy + ky) / 2 - 0.12, (hz + kz) / 2);
          a.setXYZ(2, kx, ky, kz);
          a.needsUpdate = true;
        }
      }
      void dt;
    }
  });
}

function roboBuild() {
  const enamel = 0x34b2a0, chrome = 0xdce5ec, dark = 0x28353d;
  return createRig({
    style: 'spray', superStyle: 'slam', hipY: 0.4, armLen: 0.37, shoulderX: 0.43, shoulderY: 0.28, neckY: 0.54,
    hipX: 0.24,
    badgeW: 0.28,
    mouthPos: [0, -0.055, 0.32],
    torso(b) {
      // enamel juice-machine body with cream racing band
      b.box(0.74, 0.5, 0.58, 0, 0.25, 0, enamel);
      b.box(0.76, 0.085, 0.6, 0, 0.25, 0, 0xfaf0d8);
      b.box(0.74, 0.06, 0.58, 0, 0.51, 0, chrome); // top rim
      b.box(0.76, 0.06, 0.6, 0, 0.01, 0, dark); // base plate
      // front hand-painted "SUCO" style sign plaque: orange emblem + sun rays
      b.box(0.52, 0.28, 0.04, 0, 0.28, 0.3, 0xfaf0d8);
      b.cyl(0.1, 0.1, 0.03, 14, 0, 0.31, 0.325, 0xff9214, Math.PI / 2, 0, 0);
      b.torus(0.095, 0.014, 0, 0.31, 0.34, 0xffe9b8);
      b.box(0.12, 0.016, 0.01, 0, 0.31, 0.345, 0xffe9b8);
      b.box(0.016, 0.12, 0.01, 0, 0.31, 0.345, 0xffe9b8);
      b.box(0.34, 0.03, 0.02, 0, 0.19, 0.325, 0xe0492b);
      // chrome dispensing spigot at bottom front + red tap handle
      b.box(0.12, 0.1, 0.14, 0, 0.08, 0.34, chrome);
      b.box(0.035, 0.11, 0.035, 0, 0.15, 0.39, 0xe33a28);
      b.sph(0.03, 0, 0.2, 0.39, 0xe33a28);
      // back cooling vents & side handles
      for (let i = 0; i < 4; i++) b.box(0.42, 0.035, 0.03, 0, 0.12 + i * 0.09, -0.3, dark);
      b.torus(0.1, 0.022, -0.4, 0.28, 0, chrome, 0, Math.PI / 2, 0, Math.PI);
      // little antenna at back-right
      b.cyl(0.012, 0.016, 0.34, 6, 0.28, 0.68, -0.22, chrome);
      b.sph(0.038, 0.28, 0.85, -0.22, 0xffb72b);
    },
    leg(b, side, hipY) {
      // rubber wheel + chrome hubcap + shock strut
      b.cyl(0.185, 0.185, 0.13, 14, side * 0.06, -hipY + 0.19, 0, 0x26282e, 0, 0, Math.PI / 2);
      b.cyl(0.1, 0.1, 0.145, 10, side * 0.06, -hipY + 0.19, 0, chrome, 0, 0, Math.PI / 2);
      b.cyl(0.045, 0.045, 0.16, 8, side * 0.06, -hipY + 0.19, 0, 0xe86b24, 0, 0, Math.PI / 2);
      b.box(0.1, 0.2, 0.12, 0, -0.1, -0.04, dark);
      b.box(0.16, 0.06, 0.2, 0, -hipY + 0.03, -0.08, dark); // stabilizer foot
    },
    arm(b, side, L) {
      b.sph(0.14, 0, -0.02, 0, enamel);
      b.cyl(0.075, 0.085, L * 0.3, 8, 0, -L * 0.22, 0, chrome);
      // ribbed rubber hose forearm
      for (let i = 0; i < 4; i++) b.cyl(0.075, 0.075, 0.045, 8, 0, -L * 0.38 - i * 0.05, 0.01, dark);
      b.box(0.14, 0.11, 0.13, 0, -L, 0.02, chrome); // steel clamp hand
      void side;
    },
    weapon(b) {
      // chrome juice spigot cannon along -y
      b.cyl(0.095, 0.08, 0.36, 12, 0, -0.2, 0, chrome);
      b.cyl(0.11, 0.11, 0.05, 12, 0, -0.37, 0, enamel);
      b.torus(0.095, 0.018, 0, -0.12, 0, 0xe0492b, Math.PI / 2, 0, 0);
      b.cyl(0.065, 0.065, 0.02, 10, 0, -0.4, 0, 0xff9d1c);
      // pressure gauge on top of barrel
      b.cyl(0.055, 0.055, 0.04, 10, 0, -0.14, 0.1, 0xfaf4e2, Math.PI / 2, 0, 0);
      b.torus(0.056, 0.01, 0, -0.14, 0.11, chrome);
    },
    head(b) {
      // chrome collar + transparent-look blender jar built from solid struts & glowing juice
      b.cyl(0.31, 0.33, 0.08, 16, 0, 0.03, 0, chrome);
      // bright mango-orange juice inside
      b.cyl(0.255, 0.23, 0.34, 14, 0, 0.24, 0, 0xff9a17);
      b.sph(0.255, 0, 0.4, 0, 0xffb42a, 1, 0.18, 1);
      // fruit pieces bobbing in juice
      b.box(0.08, 0.07, 0.07, -0.1, 0.37, 0.16, 0xffe066, 0.3, 0.4, 0);
      b.box(0.07, 0.07, 0.07, 0.12, 0.36, -0.12, 0xff5a2a, 0.2, 0.7, 0);
      b.box(0.07, 0.06, 0.07, 0.06, 0.38, 0.18, 0xffe066, 0.5, 0.2, 0);
      // pale glass struts & rings (no transparency sorting needed)
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        b.box(0.034, 0.36, 0.034, Math.cos(a) * 0.27, 0.24, Math.sin(a) * 0.27, 0xcdf3f6);
      }
      b.torus(0.285, 0.024, 0, 0.42, 0, 0xdcf5f7, Math.PI / 2, 0, 0);
      // blender handle on side
      b.box(0.05, 0.28, 0.08, -0.33, 0.24, 0, dark);
      b.box(0.08, 0.05, 0.08, -0.31, 0.37, 0, dark);
      b.box(0.08, 0.05, 0.08, -0.31, 0.11, 0, dark);
      // dark visor band across front of jar
      b.box(0.46, 0.16, 0.08, 0, 0.19, 0.255, dark);
      b.box(0.5, 0.03, 0.09, 0, 0.28, 0.255, chrome);
    },
    eyes: (b) => {
      // glowing cyan LED eyes on the dark visor
      for (const s of [-1, 1]) {
        b.box(0.1, 0.075, 0.03, s * 0.12, 0.2, 0.3, 0x64f7ff);
        b.box(0.04, 0.04, 0.032, s * 0.12 + 0.01, 0.21, 0.305, 0xffffff);
      }
    },
    mouthSmile: (b) => {
      // speaker grille smile
      b.box(0.26, 0.085, 0.03, 0, 0.04, -0.01, dark);
      for (let i = -2; i <= 2; i++) b.box(0.022, 0.06, 0.035, i * 0.048, 0.04, -0.005, 0x7fe8ee);
    },
    mouthOpen: (b) => {
      b.box(0.3, 0.12, 0.035, 0, 0, 0, dark);
      for (let i = -2; i <= 2; i++) b.box(0.026, 0.09, 0.04, i * 0.054, 0, 0.005, 0xffb72b);
    },
    extra(rig) {
      // chrome dome lid (pops & rattles when firing!) with cherry valve light
      const lid = new THREE.Group();
      lid.position.set(0, 0.45, 0);
      const lb = new Builder();
      lb.cyl(0.295, 0.31, 0.05, 16, 0, 0.01, 0, chrome);
      lb.sph(0.29, 0, 0.02, 0, chrome, 1, 0.5, 1);
      lb.torus(0.09, 0.016, 0, 0.19, 0, chrome, 0, 0, 0, Math.PI, 6, 12); // carry ring
      lb.sph(0.07, 0.16, 0.14, 0, 0xff3b2b); // red cherry valve
      lid.add(lb.mesh(rig.mat, true, false));
      rig.head.add(lid);
      rig.lid = lid;
      rig.lidY = 0.45;
    }
  });
}

/* ------------------------------------------------------------------ */
/* custom vector portraits for chips, HUD & cards                       */
/* ------------------------------------------------------------------ */

export function portraitSvg(id) {
  const wrap = inner => `<svg viewBox="0 0 64 64" width="40" height="40" aria-hidden="true">${inner}</svg>`;
  const eyes = (x1, x2, y) => `<circle cx="${x1}" cy="${y}" r="2.6" fill="#24150f"/><circle cx="${x2}" cy="${y}" r="2.6" fill="#24150f"/>`;
  switch (id) {
    case 'coco':
      return wrap(`
        <circle cx="32" cy="35" r="17" fill="#b87a46" stroke="#24150f" stroke-width="2.5"/>
        <ellipse cx="32" cy="41" rx="11" ry="4.2" fill="#6b5645"/>
        ${eyes(26, 38, 33)}
        <path d="M7 26 Q32 14 57 26 L54 29 Q32 22 10 29 Z" fill="#e6c67c" stroke="#24150f" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M20 25 L22 13 Q32 9 42 13 L44 25 Z" fill="#efd38e" stroke="#24150f" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M20 22 L44 22 L44 25 L20 25 Z" fill="#c83422"/>
        <circle cx="49" cy="48" r="7" fill="#68a63b" stroke="#24150f" stroke-width="2.2"/>`);
    case 'pastel':
      return wrap(`
        <circle cx="32" cy="36" r="17" fill="#e9b286" stroke="#24150f" stroke-width="2.5"/>
        <circle cx="23" cy="40" r="4" fill="#e97a6a" opacity=".8"/><circle cx="41" cy="40" r="4" fill="#e97a6a" opacity=".8"/>
        ${eyes(26, 38, 35)}
        <path d="M28 44 Q32 47 36 44" fill="none" stroke="#b62b26" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M19 25 L19 14 Q13 8 22 6 Q27 1 32 5 Q37 1 42 6 Q51 8 45 14 L45 25 Z" fill="#fffdf6" stroke="#24150f" stroke-width="2.5" stroke-linejoin="round"/>
        <rect x="19" y="22" width="26" height="5" fill="#f0e6d2" stroke="#24150f" stroke-width="2"/>
        <circle cx="52" cy="50" r="8" fill="#2a2930" stroke="#24150f" stroke-width="2.2"/><circle cx="52" cy="50" r="4.5" fill="#f58a1c"/>`);
    case 'guarda':
      return wrap(`
        <ellipse cx="32" cy="37" rx="15" ry="17" fill="#f0c49e" stroke="#24150f" stroke-width="2.5"/>
        ${eyes(26, 38, 33)}
        <circle cx="38" cy="33" r="5.5" fill="none" stroke="#f5c545" stroke-width="2"/>
        <path d="M24 40 Q28 37 32 40 Q36 37 40 40" fill="none" stroke="#2e2018" stroke-width="3" stroke-linecap="round"/>
        <ellipse cx="32" cy="24" rx="21" ry="4.5" fill="#1b1922" stroke="#24150f" stroke-width="2"/>
        <path d="M21 24 L22 4 L42 4 L43 24 Z" fill="#1e1c26" stroke="#24150f" stroke-width="2.5" stroke-linejoin="round"/>
        <rect x="21.5" y="18" width="21" height="4.5" fill="#8e2622"/>
        <path d="M51 8 L55 42" stroke="#1f7d6e" stroke-width="5" stroke-linecap="round"/>`);
    case 'rosa':
      return wrap(`
        <circle cx="32" cy="36" r="16.5" fill="#e7b58c" stroke="#24150f" stroke-width="2.5"/>
        ${eyes(26, 38, 35)}
        <path d="M28 42 Q32 45 36 42" fill="none" stroke="#a82f2c" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="23" cy="40" r="1" fill="#9e5f38"/><circle cx="41" cy="40" r="1" fill="#9e5f38"/>
        <ellipse cx="32" cy="27" rx="27" ry="7" fill="#eac984" stroke="#24150f" stroke-width="2.5"/>
        <path d="M20 26 Q20 14 32 14 Q44 14 44 26 Z" fill="#dfb96d" stroke="#24150f" stroke-width="2.5"/>
        <circle cx="21" cy="24" r="4.5" fill="#e84485"/><circle cx="30" cy="21" r="4.5" fill="#f2669c"/><circle cx="39" cy="23" r="4.5" fill="#e84485"/>
        <circle cx="21" cy="24" r="1.4" fill="#ffe27a"/><circle cx="30" cy="21" r="1.4" fill="#ffe27a"/><circle cx="39" cy="23" r="1.4" fill="#ffe27a"/>`);
    case 'pipa':
      return wrap(`
        <circle cx="32" cy="36" r="16.5" fill="#dca06e" stroke="#24150f" stroke-width="2.5"/>
        <circle cx="20" cy="23" r="6" fill="#2c1c15"/><circle cx="32" cy="20" r="6.5" fill="#2c1c15"/><circle cx="44" cy="23" r="6" fill="#2c1c15"/>
        <path d="M15 27 L49 27" stroke="#e63926" stroke-width="5.5"/>
        <path d="M48 27 L57 38 L53 40 L45 28 Z" fill="#e63926"/>
        ${eyes(26, 38, 35)}
        <path d="M26 41 Q32 46 38 41 Z" fill="#7a2319"/><path d="M27 41.5 L37 41.5" stroke="#fff" stroke-width="2"/>
        <path d="M53 8 L60 16 L53 24 L46 16 Z" fill="#e83f2a" stroke="#24150f" stroke-width="2"/>
        <path d="M53 8 L53 16 L46 16 Z" fill="#ffcf33"/>`);
    default:
      return wrap(`
        <rect x="15" y="24" width="34" height="28" rx="5" fill="#34b2a0" stroke="#24150f" stroke-width="2.5"/>
        <path d="M19 24 L20 10 L44 10 L45 24 Z" fill="#ff9a17" stroke="#24150f" stroke-width="2.5"/>
        <ellipse cx="32" cy="10" rx="13" ry="4" fill="#dce5ec" stroke="#24150f" stroke-width="2.3"/>
        <circle cx="40" cy="6" r="3.5" fill="#ff3b2b"/>
        <rect x="19" y="32" width="26" height="9" rx="2" fill="#28353d"/>
        <rect x="23" y="34" width="5" height="5" fill="#64f7ff"/><rect x="36" y="34" width="5" height="5" fill="#64f7ff"/>
        <path d="M25 46 L39 46" stroke="#28353d" stroke-width="3" stroke-dasharray="2 2"/>`);
  }
}

/* ------------------------------------------------------------------ */
/* roster (stats & balance unchanged)                                   */
/* ------------------------------------------------------------------ */

const withBuild = (base, buildFn) => Object.assign(base, { build: () => buildFn() });

// Cache one prototype per vendor for non-player builds? Rigs carry mutable materials & pose state,
// so build a fresh rig per unit — geometry is merged per part (~10 meshes) and vertices are small.
export const VENDORS = [
  withBuild({
    id: 'coco',
    short: 'Coco',
    name: { en: 'Seu Coco', pt: 'Seu Coco' },
    role: { en: 'Coconut Bowler', pt: 'Jogador de Coco' },
    hp: 118, speed: 4.8, radius: 0.58,
    colorCss: '#b87a46',
    attack: {
      type: 'shot', ammo: 3, reload: 1.35, cooldown: 0.3,
      pellets: 1, spread: 0, speed: 18, damage: 17, bounce: 2, life: 1.05,
      radius: 0.42, range: 13, rangeAI: 9.5, push: 2.2, windup: 0.09, recoil: 1.0, sfx: 'coconut', color: 0x7a4a25
    },
    superMove: {
      type: 'shot', pellets: 1, spread: 0, speed: 15, damage: 30, bounce: 0, life: 2.4,
      radius: 0.95, range: 12, push: 10, pierce: 8, recoil: 1.8, sfx: 'thud', color: 0x9a6330
    },
    passive: { kind: 'husk', mul: 0.85 },
    desc: {
      attack: { en: 'Rolls a coconut that bounces off two walls. Three in the rack, one reloads at a time.', pt: 'Rola um coco que quica duas vezes nas paredes. Três no pente, recarrega um de cada vez.' },
      super: { en: 'Big Roll — one giant coconut that flattens and shoves everyone in its lane.', pt: 'Cocão — um coco gigante que atropela e empurra todo mundo na frente.' },
      passive: { en: 'Husk — takes 15% less damage from everything.', pt: 'Casca dura — leva 15% menos dano de tudo.' }
    }
  }, cocoBuild),

  withBuild({
    id: 'pastel',
    short: 'Massa',
    name: { en: 'Dona Massa', pt: 'Dona Massa' },
    role: { en: 'Pastry Cook', pt: 'Pasteleira' },
    hp: 175, speed: 4.85, radius: 0.58,
    colorCss: '#d6402b',
    attack: {
      type: 'melee', ammo: 3, reload: 1.05, cooldown: 0.36,
      damage: 20, range: 2.9, arc: 2.3, knock: 4.6, dash: 0.5, rangeAI: 2.6, windup: 0.12, recoil: 0.4, sfx: 'wok'
    },
    superMove: { type: 'burst', radius: 4.8, damage: 26, slow: 0.48, slowT: 3.0, oilDps: 8, oilLife: 3.0, sfx: 'ultra' },
    passive: { kind: 'scorch', slow: 0.7, time: 1.4 },
    desc: {
      attack: { en: 'Swings a red-hot wok in a wide arc, shoving everyone it touches.', pt: 'Gira a frigideira em brasa num arco largo, empurrando quem estiver perto.' },
      super: { en: 'Boiling Oil — a splash of scalding oil that slows and burns all around her.', pt: 'Óleo Fervendo — respingo quente que queima e atrasa todos em volta.' },
      passive: { en: 'Scorch — anyone she hits moves 30% slower for a moment.', pt: 'Queimadura — quem ela acerta anda 30% mais devagar por um instante.' }
    }
  }, pastelBuild),

  withBuild({
    id: 'guarda',
    short: 'Guarda',
    name: { en: 'Dom Guarda', pt: 'Dom Guarda' },
    role: { en: 'Umbrella Fencer', pt: 'Esgrimista de Sombrinha' },
    hp: 124, speed: 5.15, radius: 0.55,
    colorCss: '#273f6b',
    attack: {
      type: 'melee', ammo: 3, reload: 1.0, cooldown: 0.32,
      damage: 16, range: 4.1, arc: 0.5, knock: 3.2, dash: 1.1, rangeAI: 3.6, windup: 0.075, recoil: 0.3, sfx: 'thrust'
    },
    superMove: { type: 'buff', duration: 3.6, speedMul: 1.32, parry: true, push: 5.5, shoveRadius: 3.4, sfx: 'ultra' },
    passive: { kind: 'parry', cd: 8.5 },
    desc: {
      attack: { en: 'Lunges with the umbrella. Long reach, narrow hit, quick to reload.', pt: 'Estoca com a sombrinha. Alcance longo, acerto fino, recarga rápida.' },
      super: { en: 'Open Parasol — for a few seconds he runs faster and bats shots back at the sender.', pt: 'Sombrinha Aberta — por alguns segundos corre mais e devolve os tiros para quem atirou.' },
      passive: { en: 'Parry — blocks and returns one shot every 8.5 seconds, for free.', pt: 'Aparada — bloqueia e devolve um tiro a cada 8,5 segundos, de graça.' }
    }
  }, guardaBuild),

  withBuild({
    id: 'rosa',
    short: 'Rosa',
    name: { en: 'Rosa', pt: 'Rosa' },
    role: { en: 'Florist', pt: 'Florista' },
    hp: 122, speed: 4.9, radius: 0.56,
    colorCss: '#3c8560',
    attack: {
      type: 'lob', ammo: 3, reload: 1.45, cooldown: 0.5,
      damage: 13, speed: 14, landDist: 10, radius: 0.32, range: 10.5, rangeAI: 8.5,
      patch: { r: 1.9, life: 3.8, dps: 8.5, slow: 0.62 }, windup: 0.16, recoil: 0.5, sfx: 'seed', color: 0x3f9a63
    },
    superMove: {
      type: 'hazard', count: 6, ring: 4.7, r: 1.7, life: 5.0, dps: 15, slow: 0.35, sfx: 'ultra'
    },
    passive: { kind: 'regen', rate: 4.2, safe: 6.5 },
    desc: {
      attack: { en: 'Throws a seed that bursts into a thorn patch, hurting and slowing anyone standing in it.', pt: 'Joga uma semente que abre um canteiro de espinhos, machucando e atrasando quem pisar.' },
      super: { en: 'Thorn Ring — a circle of thorn vines that roots everyone inside.', pt: 'Cerca de Espinhos — um anel de trepadeiras que prende todos dentro.' },
      passive: { en: 'Photosynthesis — patches herself up when no rival is close.', pt: 'Fotossíntese — se cura sozinha quando nenhum rival está perto.' }
    }
  }, rosaBuild),

  withBuild({
    id: 'pipa',
    short: 'Pipa',
    name: { en: 'Ventania', pt: 'Ventania' },
    role: { en: 'Kite Flyer', pt: 'Empinadora de Pipa' },
    hp: 114, speed: 5.4, radius: 0.54,
    colorCss: '#f6b92b',
    attack: {
      type: 'boom', ammo: 2, reload: 1.15, cooldown: 0.34, rangeAI: 8.5,
      damage: 17, speed: 16, outTime: 0.7, radius: 0.56, range: 11, windup: 0.12, recoil: 0.6, sfx: 'kite', color: 0xf0a33c
    },
    superMove: { type: 'burst', radius: 6.4, damage: 16, push: 11.5, slow: 0.58, slowT: 2.8, sfx: 'ultra' },
    passive: { kind: 'swift', mul: 1.12 },
    desc: {
      attack: { en: 'Sends a kite spinning out and back. It hits on the way out and again coming home.', pt: 'Manda uma pipa girando e voltando. Machuca na ida e de novo na volta.' },
      super: { en: 'Downburst — a gust that shoves rivals away and slows them.', pt: 'Vendaval — uma rajada que empurra os rivais e atrasa todos.' },
      passive: { en: 'Wind Reader — always 12% faster than the rest of the market.', pt: 'Lê o Vento — é sempre 12% mais rápida que o resto da feira.' }
    }
  }, pipaBuild),

  withBuild({
    id: 'robo',
    short: 'Robô',
    name: { en: 'Gelomático', pt: 'Gelomático' },
    role: { en: 'Juice Robot', pt: 'Robô de Sucos' },
    hp: 126, speed: 4.7, radius: 0.58,
    colorCss: '#34b2a0',
    attack: {
      type: 'shot', ammo: 5, reload: 1.15, cooldown: 0.3, rangeAI: 4.8,
      pellets: 5, spread: 0.5, speed: 14, damage: 4.8, bounce: 0, life: 0.5,
      radius: 0.26, range: 6.4, push: 0.35, windup: 0.06, recoil: 0.3, sfx: 'juice', color: 0xd94f2b
    },
    superMove: {
      type: 'hazard', count: 1, ring: 3.6, r: 4.3, life: 4.8, dps: 10, slow: 0.38, sfx: 'ultra'
    },
    passive: { kind: 'fastreload', mul: 0.75 },
    desc: {
      attack: { en: 'Sprays a fan of five juice blobs. Short range, but a lot of them.', pt: 'Borrifa um leque de cinco gotas de suco. Curto alcance, mas muita coisa.' },
      super: { en: 'Sticky Spill — floods the ground with a big puddle that slows and stings.', pt: 'Vazamento — inunda o chão com uma poça grande que atrasa e arde.' },
      passive: { en: 'Vent — the rack refills 25% faster than anyone else\'s.', pt: 'Respiro — o pente recarrega 25% mais rápido que o dos outros.' }
    }
  }, roboBuild)
];

// build(THREE) is kept for compatibility; every call returns a fresh animated rig root
for (const v of VENDORS) v.build = () => {
  const fn = { coco: cocoBuild, pastel: pastelBuild, guarda: guardaBuild, rosa: rosaBuild, pipa: pipaBuild, robo: roboBuild }[v.id];
  return fn().root;
};

export function getVendor(id) {
  return VENDORS.find(v => v.id === id) || VENDORS[0];
}
