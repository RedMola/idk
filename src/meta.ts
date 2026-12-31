// Shared meta systems: rarity, equipment definitions and gear persistence.
// Kept separate from the core game loop so the shop, gacha and gear overlays
// can share the same data as the battle stats.

export type Rarity = 'R' | 'SR' | 'SSR';

export const RARITY_INFO: Record<Rarity, { label: string; color: string; glow: string }> = {
  R: { label: '일반', color: '#b9c6dc', glow: 'rgba(160,180,210,0.35)' },
  SR: { label: '희귀', color: '#7be8ff', glow: 'rgba(90,200,255,0.5)' },
  SSR: { label: '전설', color: '#ffd166', glow: 'rgba(255,190,80,0.6)' },
};

export const GACHA_COST = 60;
export const GACHA_COST10 = 540;
export const DUPLICATE_REFUND: Record<Rarity, number> = { R: 15, SR: 40, SSR: 120 };
export const EQUIP_DUP_REFUND: Record<Rarity, number> = { R: 20, SR: 50, SSR: 120 };

export type EquipSlot = 'weapon' | 'armor' | 'accessory';

export const EQUIP_SLOT_NAMES: Record<EquipSlot, string> = {
  weapon: '무기',
  armor: '방어구',
  accessory: '액세서리',
};

export interface EquipStats {
  dmg?: number;
  atk?: number;
  hp?: number;
  crit?: number;
  move?: number;
  dash?: number;
  lifesteal?: number;
  taken?: number;
}

export interface EquipDef {
  id: string;
  name: string;
  slot: EquipSlot;
  rarity: Rarity;
  stats: EquipStats;
  desc: string;
}

export const EQUIP_DEFS: EquipDef[] = [
  { id: 'rustyBlade', name: '녹슨 철검', slot: 'weapon', rarity: 'R', stats: { dmg: 0.08 }, desc: '공격 피해 +8%' },
  { id: 'emberEdge', name: '잿불 검날', slot: 'weapon', rarity: 'SR', stats: { dmg: 0.15, crit: 0.04 }, desc: '공격 피해 +15% · 치명타 +4%p' },
  { id: 'dragonFang', name: '용니검', slot: 'weapon', rarity: 'SSR', stats: { dmg: 0.24, atk: 0.06 }, desc: '공격 피해 +24% · 공격 속도 +6%' },
  { id: 'leatherVest', name: '가죽 흉갑', slot: 'armor', rarity: 'R', stats: { hp: 20 }, desc: '최대 체력 +20' },
  { id: 'ironPlate', name: '강철 판금', slot: 'armor', rarity: 'SR', stats: { hp: 35, taken: -0.08 }, desc: '최대 체력 +35 · 받는 피해 -8%' },
  { id: 'phoenixMail', name: '불사조 갑주', slot: 'armor', rarity: 'SSR', stats: { hp: 55, taken: -0.14, lifesteal: 2 }, desc: '최대 체력 +55 · 받는 피해 -14% · 처치 회복 +2' },
  { id: 'emberCharm', name: '잿불 부적', slot: 'accessory', rarity: 'R', stats: { crit: 0.04 }, desc: '치명타 +4%p' },
  { id: 'windBracer', name: '질풍 팔찌', slot: 'accessory', rarity: 'SR', stats: { move: 0.08, dash: 0.12 }, desc: '이동 속도 +8% · 회피 재사용 -12%' },
  { id: 'heartRing', name: '심장 반지', slot: 'accessory', rarity: 'SSR', stats: { lifesteal: 6, crit: 0.08, hp: 20 }, desc: '처치 회복 +6 · 치명타 +8%p · 최대 체력 +20' },
];

export function equipById(id: string | null | undefined): EquipDef | undefined {
  return EQUIP_DEFS.find((e) => e.id === id);
}

export interface GearSlots {
  weapon: string | null;
  armor: string | null;
  accessory: string | null;
}

export interface GearSave {
  owned: string[];
  equipped: GearSlots;
}

const GEAR_KEY = 'emberblade.gear.v1';

export function emptyGear(): GearSave {
  return { owned: [], equipped: { weapon: null, armor: null, accessory: null } };
}

export function loadGear(): GearSave {
  const out = emptyGear();
  try {
    const raw = JSON.parse(window.localStorage.getItem(GEAR_KEY) ?? '{}') as Partial<GearSave>;
    if (Array.isArray(raw.owned)) {
      for (const id of raw.owned) {
        if (typeof id === 'string' && equipById(id) && !out.owned.includes(id)) out.owned.push(id);
      }
    }
    const eq = raw.equipped as Partial<GearSlots> | undefined;
    if (eq) {
      for (const slot of ['weapon', 'armor', 'accessory'] as EquipSlot[]) {
        const id = eq[slot];
        if (typeof id === 'string' && out.owned.includes(id)) {
          const def = equipById(id);
          if (def && def.slot === slot) out.equipped[slot] = id;
        }
      }
    }
  } catch {
    // broken or missing save: start with an empty inventory
  }
  return out;
}

export function saveGear(gear: GearSave): void {
  try {
    window.localStorage.setItem(GEAR_KEY, JSON.stringify(gear));
  } catch {
    // storage can be disabled; gear still works for this session
  }
}

export interface GearBonus {
  dmg: number;
  atk: number;
  hp: number;
  crit: number;
  move: number;
  dash: number;
  lifesteal: number;
  taken: number;
}

export const ZERO_GEAR: GearBonus = { dmg: 0, atk: 0, hp: 0, crit: 0, move: 0, dash: 0, lifesteal: 0, taken: 0 };

/** Adds up the stats of the three equipped items. */
export function gearBonus(gear: GearSave): GearBonus {
  const out: GearBonus = { ...ZERO_GEAR };
  for (const slot of ['weapon', 'armor', 'accessory'] as EquipSlot[]) {
    const def = equipById(gear.equipped[slot]);
    if (!def) continue;
    const s = def.stats;
    out.dmg += s.dmg ?? 0;
    out.atk += s.atk ?? 0;
    out.hp += s.hp ?? 0;
    out.crit += s.crit ?? 0;
    out.move += s.move ?? 0;
    out.dash += s.dash ?? 0;
    out.lifesteal += s.lifesteal ?? 0;
    out.taken += s.taken ?? 0;
  }
  return out;
}

export interface EquipDrop {
  name: string;
  slot: EquipSlot;
  rarity: Rarity;
  isNew: boolean;
  refund: number;
}

/** Rolls one equipment drop. New items are added to the inventory and
 *  auto-equipped when their slot is empty; duplicates return shard refunds. */
export function rollEquipment(gear: GearSave): { def: EquipDef; isNew: boolean; refund: number } {
  const r = Math.random();
  const rarity: Rarity = r < 0.13 ? 'SSR' : r < 0.45 ? 'SR' : 'R';
  let pool = EQUIP_DEFS.filter((e) => e.rarity === rarity);
  if (!pool.length) pool = EQUIP_DEFS;
  const def = pool[Math.floor(Math.random() * pool.length)];
  if (gear.owned.includes(def.id)) {
    return { def, isNew: false, refund: EQUIP_DUP_REFUND[def.rarity] };
  }
  gear.owned.push(def.id);
  if (!gear.equipped[def.slot]) gear.equipped[def.slot] = def.id;
  return { def, isNew: true, refund: 0 };
}
