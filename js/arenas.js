// Feira Furiosa — three markets. Coordinates are world units; x is width, z is depth.
// Colour and art fields are visual only; footprints (walls, stalls, awnings, puddles) drive physics.

export const ARENAS = [
  {
    id: 'praca',
    short: { en: 'Sunset', pt: 'Praça' },
    name: { en: 'Sunset Square', pt: 'Praça do Poente' },
    blurb: {
      en: 'Open ground, two awnings, four low walls. Crate runners have nowhere to hide.',
      pt: 'Chão aberto, duas lonas, quatro muretas. Quem corre com o caixote fica exposto.'
    },
    halfW: 13, halfD: 15,
    ground: 0xe2cda8, wall: 0xeab46c, accent: 0x2c8c7a,
    mortar: '#ccb391',
    cobbles: ['#f5e6c6', '#fff0d2', '#ecd9b4', '#fff4dc', '#e6d1ad', '#f7e9cc'],
    wallCap: 0xb84e31,
    tile: [0x2b6fa8, 0xf5efe0],
    facades: [0xf2c14e, 0xe47454, 0x5aa9a2, 0xf3e2b8, 0x7bb0d4],
    stripes: [[0xd9412b, 0xfaf0d8], [0x2b9c88, 0xfaf0d8]],
    stallPaint: [0x3d9c82, 0xd84a30, 0x2d7fae],
    stallCanopy: [[0xd9412b, 0xfaf0d8], [0x2b9c88, 0xfaf0d8], [0xe9a626, 0xfaf0d8]],
    signs: ['FRUTAS FRESCAS', 'PASTEL QUENTE', 'COCO GELADO'],
    bunting: [0xe8452c, 0xffc531, 0x22a08e, 0xfaf0d8, 0xe85b9a, 0x3b8ed9],
    walls: [
      { x: -7.5, z: -9, w: 3.2, d: 1.2 },
      { x: 7.5, z: -9, w: 3.2, d: 1.2 },
      { x: -7.5, z: 9, w: 3.2, d: 1.2 },
      { x: 7.5, z: 9, w: 3.2, d: 1.2 }
    ],
    stalls: [
      { x: -10.5, z: 0, w: 2.4, d: 2.4, hp: 70 },
      { x: 10.5, z: 0, w: 2.4, d: 2.4, hp: 70 },
      { x: 0, z: -12.5, w: 2.4, d: 2.4, hp: 70 }
    ],
    awnings: [
      { x: 0, z: -6, w: 5.4, d: 4 },
      { x: 0, z: 6, w: 5.4, d: 4 }
    ],
    puddles: [
      { x: -4.6, z: 2.6, r: 2.1 },
      { x: 4.6, z: -2.6, r: 2.1 }
    ],
    drops: { A: { x: -4, z: 11.5, r: 2.3 }, B: { x: 4, z: -11.5, r: 2.3 } },
    spawns: {
      A: [[-10.5, 13.8], [-7, 14.2], [-10.5, 11.2]],
      B: [[10.5, -13.8], [7, -14.2], [10.5, -11.2]]
    },
    crateSpawns: [[0, 0], [-3.2, 0], [3.2, 0]],
    ffa: [[-11.5, 12.5], [11.5, -12.5], [-11.5, -12.5], [11.5, 12.5],
          [-5, 0], [5, 0], [0, -9.8], [0, 9.8]]
  },

  {
    id: 'beco',
    short: { en: 'Alley', pt: 'Beco' },
    name: { en: 'Farofa Alley', pt: 'Beco da Farofa' },
    blurb: {
      en: 'Two long barricades split the alley. Corners everywhere, nothing is a straight shot.',
      pt: 'Duas barreiras compridas dividem o beco. Tem esquina pra tudo, nada é tiro reto.'
    },
    halfW: 12, halfD: 16,
    ground: 0xe8cfa8, wall: 0xe07d56, accent: 0xe9ad32,
    mortar: '#c7ab8c',
    cobbles: ['#f3dfc0', '#fce9ce', '#e8d0ad', '#fff0da', '#dfc49e', '#f5e1c2'],
    wallCap: 0xf2dfbd,
    tile: [0x2d7fae, 0xf7f1e2],
    facades: [0xe58f3c, 0xd4573f, 0x54a08c, 0xf4d06f, 0xd97c95],
    stripes: [[0x2b7fbe, 0xfaf0d8], [0xe99d22, 0xfaf0d8]],
    stallPaint: [0xe6a429, 0x3d9c82, 0xd84a30, 0x8a5fb0],
    stallCanopy: [[0xe99d22, 0xfaf0d8], [0x2b7fbe, 0xfaf0d8], [0xd9412b, 0xfaf0d8], [0x3aa66b, 0xfaf0d8]],
    signs: ['BECO DA FAROFA', 'HORTALIÇAS', 'SUCO DE LARANJA', 'PIMENTA & CIA'],
    bunting: [0xffc531, 0xe8452c, 0x3b8ed9, 0x22a08e, 0xfaf0d8, 0xf076a8],
    walls: [
      { x: 0, z: -7.5, w: 1.4, d: 7 },
      { x: 0, z: 7.5, w: 1.4, d: 7 },
      { x: -8.5, z: -12, w: 5, d: 1.4 },
      { x: 8.5, z: 12, w: 5, d: 1.4 }
    ],
    stalls: [
      { x: -9.5, z: 0, w: 2.4, d: 2.4, hp: 65 },
      { x: 9.5, z: 0, w: 2.4, d: 2.4, hp: 65 },
      { x: -9.5, z: 13.5, w: 2.4, d: 2.4, hp: 65 },
      { x: 9.5, z: -13.5, w: 2.4, d: 2.4, hp: 65 }
    ],
    awnings: [
      { x: -9, z: 8, w: 4.2, d: 5 },
      { x: 9, z: -8, w: 4.2, d: 5 }
    ],
    puddles: [
      { x: 5.5, z: 2.5, r: 1.9 },
      { x: -5.5, z: -2.5, r: 1.9 }
    ],
    drops: { A: { x: -4.2, z: 11.5, r: 2.3 }, B: { x: 4.2, z: -11.5, r: 2.3 } },
    spawns: {
      A: [[-7.5, 14.8], [-3.5, 14.8], [-1.6, 14.6]],
      B: [[7.5, -14.8], [3.5, -14.8], [1.6, -14.6]]
    },
    crateSpawns: [[0, 0], [-3.5, 0], [3.5, 0]],
    ffa: [[-11, 14], [11, -14], [-11, -14], [11, 14], [-4, 4], [4, -4], [6, 6], [-6, -6]]
  },

  {
    id: 'rio',
    short: { en: 'Docks', pt: 'Cais' },
    name: { en: 'Riverside Docks', pt: 'Cais do Rio' },
    blurb: {
      en: 'A long central wall and three big puddles. Slow ground decides every chase.',
      pt: 'Uma mureta comprida no meio e três poças grandes. O chão lento decide toda perseguição.'
    },
    halfW: 14, halfD: 14,
    ground: 0xd8e1e4, wall: 0x82bdd0, accent: 0xe45a38,
    mortar: '#b7c4ca',
    cobbles: ['#e3ecee', '#eef5f6', '#d7e2e6', '#f4f9fa', '#cfdbdf', '#e8f0f2'],
    wallCap: 0xf5efe2,
    tile: [0x2565a8, 0xf7f4ea],
    facades: [0x69b3c4, 0xf2c14e, 0xe97b58, 0xf4ead2, 0x86b86b],
    stripes: [[0xe45534, 0xfaf0d8], [0x1f7fa6, 0xfaf0d8]],
    stallPaint: [0x2d7fae, 0xe6a429, 0xd84a30, 0x3d9c82],
    stallCanopy: [[0x1f7fa6, 0xfaf0d8], [0xe45534, 0xfaf0d8], [0xe9a626, 0xfaf0d8], [0x2b9c88, 0xfaf0d8]],
    signs: ['CAIS DO RIO', 'AÇAÍ GELADO', 'TAPIOCA', 'COCO GELADO'],
    bunting: [0x2c9fd8, 0xffc531, 0xe8452c, 0xfaf0d8, 0x22a08e, 0xf26b4f],
    walls: [
      { x: 0, z: 0, w: 9, d: 1.4 },
      { x: -10, z: -8, w: 1.4, d: 5 },
      { x: 10, z: 8, w: 1.4, d: 5 }
    ],
    stalls: [
      { x: -12, z: 5, w: 2.4, d: 2.4, hp: 75 },
      { x: 12, z: -5, w: 2.4, d: 2.4, hp: 75 },
      { x: 0, z: -12, w: 2.4, d: 2.4, hp: 75 },
      { x: 0, z: 12, w: 2.4, d: 2.4, hp: 75 }
    ],
    awnings: [
      { x: -6.5, z: 7.5, w: 5, d: 4 },
      { x: 6.5, z: -7.5, w: 5, d: 4 }
    ],
    puddles: [
      { x: 6, z: 5, r: 2.5 },
      { x: -6, z: -5, r: 2.5 },
      { x: 0, z: 6.5, r: 1.6 }
    ],
    drops: { A: { x: -7.5, z: 10.5, r: 2.4 }, B: { x: 7.5, z: -10.5, r: 2.4 } },
    spawns: {
      A: [[-11.5, 12.8], [-6.5, 12.8], [-4.2, 12.4]],
      B: [[11.5, -12.8], [6.5, -12.8], [4.2, -12.4]]
    },
    crateSpawns: [[-6.2, 0.2], [6.2, -0.2]],
    ffa: [[-12, 12], [12, -12], [-12, -12], [12, 12], [-6, 3], [6, -3], [4, 10], [-4, -10]]
  }
];

export function getArena(i) {
  return ARENAS[i] || ARENAS[0];
}
