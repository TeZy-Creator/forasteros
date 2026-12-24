export const HERO_MARA = {
  name: 'Mara', title: 'La forastera', skin: '#d39a72', hair: '#1d1410', hairStyle: 'braid', hat: 'none',
  top: '#7c3621', vest: true, shirt: '#d9c8a6', sleeves: '#d9c8a6', rolledSleeves: true, forearms: '#d39a72',
  pants: '#2c3440', boots: '#422a1d', bootCuff: '#6b4528', accent: '#c8a14e', belt: '#2a1a12',
  scarf: true, scarfColor: '#c22b20', gloves: true, satchel: true, bagColor: '#4d3323',
  angry: false, feminine: true, bulk: 0.94, hairColor: '#1d1410', earrings: true,
};

export const HERO_IKER = {
  name: 'Iker', title: 'El herrero', skin: '#b07a54', hair: '#2b1c13', hairStyle: 'short', beard: 'full',
  hat: 'wide', hatColor: '#3a2a1f', top: '#1f5c60', poncho: true, ponchoColor: '#1e5a5e', accent: '#c8a14e',
  shirt: '#d8c7a5', forearms: '#d8c7a5', pants: '#3c2c21', boots: '#2a1b12', bootCuff: '#5a3a22',
  satchel: true, bagColor: '#5a3a22', angry: false, bulk: 1.1, feather: true, featherColor: '#c1272d',
};

const SKINS = ['#c58f68', '#a86f4a', '#d6a27d', '#8c5c3e', '#bd8560', '#e0b08c'];
const HAIRS = ['#211611', '#3a2618', '#5a3a22', '#16110e', '#6b6258', '#4a2c1a'];
const MEN_TOPS = ['#6b5a36', '#7b4b2b', '#48593b', '#5a3c4e', '#3f4f62', '#7c5f40', '#8a6b2e', '#4b3b30'];
const WOMEN_TOPS = ['#8a5d2c', '#5c3a55', '#4e5f3a', '#8a3f2c', '#2f5a60', '#6a4632', '#7a2f3c'];
const PANTS = ['#2c3038', '#3a2d24', '#2b2b2b', '#3f362c', '#26313a'];
const ACCENTS = ['#8f2a22', '#b08a3e', '#3c6a5c', '#6a435d', '#a1562a', '#3e5a7a'];
const HOODS = ['#3d4238', '#463a34', '#2f3a45', '#4a3a44', '#3a3f36'];
const BAG_COLORS = ['#4a3020', '#3a2a1e', '#5a3a22', '#40342a'];

function pick(arr, rng) { return arr[Math.floor(rng() * arr.length) % arr.length]; }

export function makeEnemyArchetype(type, rng, round = 1) {
  const skin = pick(SKINS, rng), hair = pick(HAIRS, rng);
  if (type === 'brute') {
    const hats = ['none', 'none', 'cap', 'bandana'];
    return {
      type, name: pick(['El herrero', 'El carnicero', 'El leñador', 'El tonelero', 'El sepulturero', 'El panadero'], rng),
      skin, hair, hairStyle: rng() < 0.45 ? 'bald' : 'short', beard: rng() < 0.6 ? 'full' : 'stubble',
      hat: pick(hats, rng), hatColor: pick(['#3a281c', '#4a3020', '#2c2622'], rng),
      top: pick(['#5b3a2a', '#6b4a32', '#493a3a', '#5d4a36'], rng), shirt: '#cbb896', sleeves: '#cbb896',
      rolledSleeves: true, forearms: skin, apron: true, apronColor: pick(['#c7b594', '#b7a383', '#d0bf9e', '#8f7a60'], rng),
      pants: pick(PANTS, rng), boots: '#2b1c13', belt: '#2a1a12', accent: pick(ACCENTS, rng),
      gloves: false, angry: true, bulk: 1.22, scale: 1.13, belly: 0.35, shoulderPads: rng() < 0.4,
      beltCuff: '#3a281c', weapon: round >= 4 && rng() < 0.45 ? 'cleaver' : 'club',
    };
  }
  if (type === 'thrower') {
    return {
      type, name: pick(['El tabernero', 'La boticaria', 'El soplón', 'El titiritero', 'La cuerva', 'El contrabandista'], rng),
      skin, hair, hairStyle: 'short', beard: rng() < 0.3 ? 'stubble' : 'none', hat: 'none',
      hood: true, hoodColor: pick(HOODS, rng), top: pick(['#3a3f38', '#42343a', '#2f3a45', '#3e352e'], rng),
      shirt: '#8c8474', forearms: '#6a6258', pants: pick(PANTS, rng), boots: '#241812', accent: pick(ACCENTS, rng),
      satchel: true, bagColor: pick(BAG_COLORS, rng), gloves: true, bandolier: true, angry: true, bulk: 0.9, scale: 1.0, weapon: 'bottle',
    };
  }
  if (type === 'boss') {
    return {
      type, name: 'Alcalde Bartolo', title: 'Verdugo de Vado Negro', skin: '#c79a78', hair: '#c9c1b2', hairStyle: 'short',
      beard: 'grey', hat: 'top', hatColor: '#1d1a1c', top: '#2b2228', coat: true, shirt: '#e0d3b8',
      pants: '#25242a', boots: '#1c1412', bootCuff: '#3a2a22', accent: '#9c1f22', sash: '#a51f22',
      belly: 0.6, gloves: false, satchel: false, angry: true, bulk: 1.26, scale: 1.4, weapon: 'gavel',
    };
  }
  // brawler
  if (rng() < 0.38) {
    const top = pick(WOMEN_TOPS, rng), accent = pick(ACCENTS, rng);
    return {
      type, name: pick(['La tendera', 'La panadera', 'La costurera', 'La posadera', 'La lavandera', 'La carnicera', 'La maestra'], rng),
      skin, hair, hairStyle: pick(['bun', 'long', 'ponytail', 'braid'], rng), hat: rng() < 0.25 ? 'bandana' : 'none',
      top, shirt: '#d4c4a4', sleeves: top, rolledSleeves: true, forearms: skin, apron: rng() < 0.5, apronColor: pick(['#d0c09e', '#bfae8c', '#e0d4ba'], rng),
      accent, pants: pick(PANTS, rng), skirt: false, boots: '#33221a', belt: '#2a1a12', gloves: false, angry: true,
      feminine: true, bulk: 0.92, scale: 0.97 + rng() * 0.05, satchel: rng() < 0.25, bagColor: pick(BAG_COLORS, rng),
      weapon: round <= 1 ? 'fists' : pick(['fists', 'cleaver', 'club'], rng),
    };
  }
  const top = pick(MEN_TOPS, rng), accent = pick(ACCENTS, rng);
  return {
    type, name: pick(['El posadero', 'El vaquero', 'El chatarrero', 'El molinero', 'El jardinero', 'El alguacil', 'El zapatero', 'El boyero'], rng),
    skin, hair, hairStyle: rng() < 0.16 ? 'bald' : 'short', beard: rng() < 0.32 ? 'stubble' : rng() < 0.25 ? 'mustache' : 'none',
    hat: pick(['none', 'cap', 'straw', 'wide', 'bandana', 'cap'], rng), hatColor: pick(['#3a281c', '#4a3020', '#5a4630', '#2c2622'], rng),
    top, shirt: '#d2c2a2', sleeves: rng() < 0.5 ? top : '#d2c2a2', rolledSleeves: rng() < 0.65, forearms: skin,
    vest: rng() < 0.4, accent, pants: pick(PANTS, rng), boots: '#2d1d14', bootCuff: '#4a3020', belt: '#2a1a12',
    gloves: rng() < 0.3, satchel: rng() < 0.3, bandolier: rng() < 0.22, bagColor: pick(BAG_COLORS, rng), angry: true, bulk: 0.98 + rng() * 0.1,
    scale: 0.97 + rng() * 0.07, weapon: round <= 1 ? 'fists' : pick(['club', 'cleaver', 'pitchfork', 'fists'], rng),
  };
}

export const ENEMY_INFO = {
  brawler: { title: 'Vecino', hp: 46, speed: 3.55, dmg: 9, radius: 0.4, windup: 0.52, recover: 0.5, cooldown: 1.15, strike: 0.18, stagger: 0.24, knockRes: 1.0, score: 100 },
  brute: { title: 'Bruto', hp: 155, speed: 2.6, dmg: 20, radius: 0.58, windup: 0.92, recover: 0.92, cooldown: 1.7, strike: 0.22, stagger: 0.1, knockRes: 0.42, score: 350 },
  thrower: { title: 'Lanzador', hp: 42, speed: 3.3, dmg: 13, radius: 0.38, windup: 0.82, recover: 0.5, cooldown: 2.35, strike: 0.14, stagger: 0.28, knockRes: 1.05, score: 200 },
  boss: { title: 'Alcalde', hp: 880, speed: 2.95, dmg: 25, radius: 0.78, windup: 0.95, recover: 1.05, cooldown: 1.4, strike: 0.22, stagger: 0.02, knockRes: 0.08, score: 2500 },
};

// weapon ranges/damage tweaks for enemies; visual kind used for animation
export const ENEMY_WEAPONS = {
  fists: { reach: 1.55, arc: 1.55, dmgMul: 1.0, windupMul: 0.95, heavy: false },
  club: { reach: 1.95, arc: 1.9, dmgMul: 1.15, windupMul: 1.05, heavy: true },
  cleaver: { reach: 1.95, arc: 1.8, dmgMul: 1.1, windupMul: 0.95, heavy: false },
  pitchfork: { reach: 2.5, arc: 0.95, dmgMul: 0.95, windupMul: 1.05, heavy: false },
  bottle: { reach: 9, arc: 0.5, dmgMul: 1.0, windupMul: 1.0, heavy: false },
  gavel: { reach: 3.25, arc: Math.PI * 2, dmgMul: 1.0, windupMul: 1.0, heavy: true },
};
