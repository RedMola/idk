// 잿불검 (Ember Blade) — core game loop, combat, enemies and rendering.
// Runs entirely on a small logical-pixel canvas that CSS scales up with
// nearest-neighbour filtering, so every pixel stays sharp on phones.

import { AudioFx } from './audio';
import { Input } from './input';
import { blitSprite, getSprite, iconUrl, spriteColors, type SpriteName } from './sprites';
import {
  buildBackground,
  drawPixelRing,
  drawTorches,
  type Background,
  type FloorRect,
} from './background';
import {
  DUPLICATE_REFUND,
  GACHA_COST,
  GACHA_COST10,
  ZERO_GEAR,
  equipById,
  gearBonus as computeGearBonus,
  loadGear,
  rollEquipment,
  saveGear,
  type EquipDef,
  type EquipDrop,
  type EquipSlot,
  type GearBonus,
  type GearSave,
  type GearSlots,
  type Rarity,
} from './meta';

const TAU = Math.PI * 2;

export type GameState = 'menu' | 'playing' | 'upgrade' | 'paused' | 'gameover' | 'victory';
export type EnemyKind = 'imp' | 'bone' | 'shaman' | 'brute' | 'miniboss' | 'boss';
export type UpgradeId =
  | 'edge'
  | 'tempo'
  | 'crit'
  | 'reach'
  | 'vitality'
  | 'cinder'
  | 'dashCd'
  | 'brutal'
  | 'guard';

export interface UpgradeChoice {
  id: UpgradeId;
  name: string;
  desc: string;
  icon: string;
  level: number;
  max: number;
}

export interface HudState {
  hp: number;
  maxHp: number;
  wave: number;
  totalWaves: number;
  stageName: string;
  stageWave: number;
  stageWaves: number;
  score: number;
  runEmbers: number;
  combo: number;
  comboMult: number;
  dashReady: number;
  skillReady: number;
  bossHp: number;
  bossMax: number;
  bossName: string | null;
}

export interface RunResult {
  victory: boolean;
  score: number;
  best: number;
  newBest: boolean;
  wave: number;
  maxCombo: number;
  kills: number;
  time: number;
  embers: number;
  runEmbers: number;
  emberBonus: number;
  embersTotal: number;
  loot: EquipDrop[];
}

export interface GachaPull {
  id: CharacterId;
  name: string;
  rarity: Rarity;
  isNew: boolean;
  refund: number;
}

export interface GameCallbacks {
  onState(state: GameState): void;
  onHud(hud: HudState): void;
  onUpgrade(choices: UpgradeChoice[], wave: number): void;
  onBanner(title: string, sub: string, kind: 'wave' | 'boss' | 'clear'): void;
  onRunEnd(result: RunResult): void;
  onHurt(): void;
  onHaptic(ms: number): void;
}

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const rand = (a: number, b: number): number => a + Math.random() * (b - a);
const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);

function hexToRgba(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function angleDelta(a: number, b: number): number {
  let d = (a - b + Math.PI) % TAU;
  if (d < 0) d += TAU;
  return d - Math.PI;
}

// ---------------------------------------------------------------------------
// Balance data
// ---------------------------------------------------------------------------

const BEST_KEY = 'emberblade.best.v1';

// ---------------------------------------------------------------------------
// Playable characters
// ---------------------------------------------------------------------------

export type CharacterId = string;

export type SkillId = 'flameNova' | 'ironWall' | 'shadowStep' | 'meteor' | 'frostNova' | 'mend';

export interface SkillDef {
  id: SkillId;
  name: string;
  desc: string;
  cooldown: number;
  color: string;
  glyph: string;
}

export const SKILL_DEFS: Record<SkillId, SkillDef> = {
  flameNova: { id: 'flameNova', name: '불의 파도', desc: '주변을 불길로 태워 큰 피해와 밀쳐내기', cooldown: 9, color: '#ff7a2f', glyph: '✦' },
  ironWall: { id: 'ironWall', name: '철벽', desc: '1.5초 무적, 체력 15% 회복, 주변 적 밀쳐내기', cooldown: 12, color: '#ffd166', glyph: '✦' },
  shadowStep: { id: 'shadowStep', name: '그림자 베기', desc: '전방으로 베고 지나가며 큰 피해', cooldown: 6, color: '#7be8ff', glyph: '✦' },
  meteor: { id: 'meteor', name: '유성 낙하', desc: '적 3곳에 유성을 떨어뜨려 범위 피해', cooldown: 10, color: '#c99bff', glyph: '✦' },
  frostNova: { id: 'frostNova', name: '서리 폭풍', desc: '주변을 얼려 피해를 주고 밀쳐내기', cooldown: 8, color: '#8fe6ff', glyph: '✦' },
  mend: { id: 'mend', name: '성광', desc: '체력 28% 회복 후 주변 적에게 성광 피해', cooldown: 14, color: '#8ff2a5', glyph: '✦' },
};

export interface CharacterDef {
  id: CharacterId;
  name: string;
  role: string;
  desc: string;
  sprite: SpriteName;
  accent: string;
  blade: string;
  bladeHot: string;
  bladeRest: number;
  bladeLen: number;
  hp: number;
  damage: number;
  atkSpeed: number;
  crit: number;
  range: number;
  moveSpeed: number;
  dashCd: number;
  finisher: number;
  knockback: number;
  taken: number;
  lifesteal: number;
  rarity: Rarity;
  gacha: boolean;
  skill: SkillId;
  passiveName: string;
  passiveDesc: string;
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'knight',
    name: '하람',
    role: '균형',
    desc: '체력 100 · 받는 피해 8% 감소. 몽둥이를 든 기본 히어로.',
    sprite: 'knight',
    accent: '#3f7fd9',
    blade: '#ff7a2f',
    bladeHot: '#fff6d6',
    bladeRest: 20,
    bladeLen: 24,
    hp: 100,
    damage: 1,
    atkSpeed: 1,
    crit: 0.06,
    range: 1,
    moveSpeed: 1,
    dashCd: 0.82,
    finisher: 1,
    knockback: 1,
    taken: 0.92,
    lifesteal: 0,
    rarity: 'R',
    gacha: false,
    skill: 'flameNova',
    passiveName: '수호의 맹세',
    passiveDesc: '받는 피해 8% 감소',
  },
  {
    id: 'rogue',
    name: '미오',
    role: '속도',
    desc: '체력 84 · 가장 빠른 몸과 회피. 단검과 치명타형.',
    sprite: 'rogue',
    accent: '#ff5a6e',
    blade: '#6fe7d8',
    bladeHot: '#eafffb',
    bladeRest: 15,
    bladeLen: 19,
    hp: 84,
    damage: 0.86,
    atkSpeed: 1.24,
    crit: 0.24,
    range: 0.94,
    moveSpeed: 1.16,
    dashCd: 0.54,
    finisher: 1,
    knockback: 0.8,
    taken: 1.06,
    lifesteal: 0,
    rarity: 'R',
    gacha: false,
    skill: 'shadowStep',
    passiveName: '그림자 걸음',
    passiveDesc: '치명타 24% · 회피 재사용 0.54초',
  },
  {
    id: 'guardian',
    name: '바오',
    role: '중량',
    desc: '체력 148 · 큰 망치로 적을 멀리 밀쳐낸다.',
    sprite: 'guardian',
    accent: '#ffd23f',
    blade: '#ffd166',
    bladeHot: '#fff6d6',
    bladeRest: 24,
    bladeLen: 28,
    hp: 148,
    damage: 1.2,
    atkSpeed: 0.86,
    crit: 0.03,
    range: 1.04,
    moveSpeed: 0.88,
    dashCd: 0.95,
    finisher: 1.08,
    knockback: 1.55,
    taken: 0.86,
    lifesteal: 0,
    rarity: 'R',
    gacha: false,
    skill: 'ironWall',
    passiveName: '강철 피부',
    passiveDesc: '받는 피해 14% 감소 · 밀쳐내기 1.55배',
  },
  {
    id: 'spellblade',
    name: '루나',
    role: '원소',
    desc: '체력 92 · 별 지팡이로 긴 사거리를 노린다. 처치 시 체력 +3.',
    sprite: 'spellblade',
    accent: '#c9a6ff',
    blade: '#c08bff',
    bladeHot: '#f6e8ff',
    bladeRest: 22,
    bladeLen: 26,
    hp: 92,
    damage: 0.98,
    atkSpeed: 1,
    crit: 0.08,
    range: 1.14,
    moveSpeed: 1.02,
    dashCd: 0.82,
    finisher: 1.22,
    knockback: 0.95,
    taken: 1,
    lifesteal: 3,
    rarity: 'R',
    gacha: false,
    skill: 'meteor',
    passiveName: '잿불 흡수',
    passiveDesc: '적 처치 시 체력 +3',
  },
  {
    id: 'squire',
    name: '토리',
    role: '균형',
    desc: '체력 96 · 나무검을 든 견습 히어로. 불의 파도를 쓴다.',
    sprite: 'squire',
    accent: '#ff9b45',
    blade: '#ffb347',
    bladeHot: '#fff6d6',
    bladeRest: 19,
    bladeLen: 22,
    hp: 96,
    damage: 0.96,
    atkSpeed: 1.04,
    crit: 0.08,
    range: 1,
    moveSpeed: 1.04,
    dashCd: 0.78,
    finisher: 1,
    knockback: 1,
    taken: 1,
    lifesteal: 0,
    rarity: 'R',
    gacha: true,
    skill: 'flameNova',
    passiveName: '열정',
    passiveDesc: '공격 속도 +4%',
  },
  {
    id: 'scout',
    name: '민트',
    role: '추적',
    desc: '체력 86 · 활을 든 빠른 추적자. 치명타가 잦다.',
    sprite: 'scout',
    accent: '#5be0c0',
    blade: '#5fe0b0',
    bladeHot: '#eafff4',
    bladeRest: 16,
    bladeLen: 19,
    hp: 86,
    damage: 0.9,
    atkSpeed: 1.16,
    crit: 0.18,
    range: 1,
    moveSpeed: 1.12,
    dashCd: 0.6,
    finisher: 1,
    knockback: 0.85,
    taken: 1.04,
    lifesteal: 0,
    rarity: 'R',
    gacha: true,
    skill: 'shadowStep',
    passiveName: '추적자',
    passiveDesc: '이동 속도 +12%',
  },
  {
    id: 'sentinel',
    name: '모모',
    role: '수호',
    desc: '체력 124 · 빨간 베레모와 큰 방패. 철벽으로 버틴다.',
    sprite: 'sentinel',
    accent: '#ff5a5a',
    blade: '#c9a36a',
    bladeHot: '#fff3cf',
    bladeRest: 21,
    bladeLen: 25,
    hp: 124,
    damage: 1.05,
    atkSpeed: 0.94,
    crit: 0.05,
    range: 1,
    moveSpeed: 0.94,
    dashCd: 0.88,
    finisher: 1.04,
    knockback: 1.25,
    taken: 0.92,
    lifesteal: 0,
    rarity: 'R',
    gacha: true,
    skill: 'ironWall',
    passiveName: '초소의 벽',
    passiveDesc: '받는 피해 8% 감소 · 밀쳐내기 1.25배',
  },
  {
    id: 'paladin',
    name: '세라',
    role: '성기사',
    desc: '체력 132 · 창과 성광으로 체력을 회복하고 적을 태운다.',
    sprite: 'paladin',
    accent: '#ffd76a',
    blade: '#ffe08a',
    bladeHot: '#fffbe8',
    bladeRest: 21,
    bladeLen: 26,
    hp: 132,
    damage: 1.12,
    atkSpeed: 0.98,
    crit: 0.07,
    range: 1.02,
    moveSpeed: 0.96,
    dashCd: 0.86,
    finisher: 1.1,
    knockback: 1.3,
    taken: 0.86,
    lifesteal: 1,
    rarity: 'SR',
    gacha: true,
    skill: 'mend',
    passiveName: '성광의 가호',
    passiveDesc: '처치 시 체력 +1 · 받는 피해 14% 감소',
  },
  {
    id: 'dancer',
    name: '하니',
    role: '무희',
    desc: '체력 88 · 기타를 멘 아이돌. 가장 빠른 공격과 회피.',
    sprite: 'dancer',
    accent: '#ff9bd2',
    blade: '#ff6aa8',
    bladeHot: '#ffe0f4',
    bladeRest: 15,
    bladeLen: 20,
    hp: 88,
    damage: 0.94,
    atkSpeed: 1.28,
    crit: 0.22,
    range: 1,
    moveSpeed: 1.2,
    dashCd: 0.5,
    finisher: 1,
    knockback: 0.8,
    taken: 1.05,
    lifesteal: 0,
    rarity: 'SR',
    gacha: true,
    skill: 'shadowStep',
    passiveName: '현란한 발놀림',
    passiveDesc: '공격 속도 +28% · 회피 0.5초',
  },
  {
    id: 'runemaster',
    name: '시온',
    role: '룬술',
    desc: '체력 94 · 마법서와 얼음 결정을 다룬다. 처치 시 체력 회복.',
    sprite: 'runemaster',
    accent: '#a8dcff',
    blade: '#7be8ff',
    bladeHot: '#f0fdff',
    bladeRest: 22,
    bladeLen: 26,
    hp: 94,
    damage: 1,
    atkSpeed: 0.98,
    crit: 0.1,
    range: 1.18,
    moveSpeed: 1,
    dashCd: 0.8,
    finisher: 1.2,
    knockback: 0.95,
    taken: 1,
    lifesteal: 2,
    rarity: 'SR',
    gacha: true,
    skill: 'frostNova',
    passiveName: '서리 룬',
    passiveDesc: '처치 시 체력 +2 · 마무리 피해 +20%',
  },
  {
    id: 'phoenix',
    name: '루비',
    role: '불사조',
    desc: '체력 138 · 대검을 든 불꽃 히어로. 처치 회복과 불의 파도.',
    sprite: 'phoenix',
    accent: '#ff7a45',
    blade: '#ff7a2f',
    bladeHot: '#fff6d6',
    bladeRest: 21,
    bladeLen: 27,
    hp: 138,
    damage: 1.25,
    atkSpeed: 1.04,
    crit: 0.1,
    range: 1.06,
    moveSpeed: 0.98,
    dashCd: 0.84,
    finisher: 1.15,
    knockback: 1.2,
    taken: 0.88,
    lifesteal: 4,
    rarity: 'SSR',
    gacha: true,
    skill: 'flameNova',
    passiveName: '불사조의 심장',
    passiveDesc: '처치 시 체력 +4 · 받는 피해 12% 감소',
  },
  {
    id: 'voidlord',
    name: '제로',
    role: '마검왕',
    desc: '체력 108 · 낫을 든 심연의 소년. 최고의 공격력과 유성 낙하.',
    sprite: 'voidlord',
    accent: '#b07aff',
    blade: '#e85aff',
    bladeHot: '#ffe0ff',
    bladeRest: 23,
    bladeLen: 28,
    hp: 108,
    damage: 1.32,
    atkSpeed: 1.02,
    crit: 0.14,
    range: 1.2,
    moveSpeed: 1.02,
    dashCd: 0.76,
    finisher: 1.3,
    knockback: 1.05,
    taken: 0.96,
    lifesteal: 3,
    rarity: 'SSR',
    gacha: true,
    skill: 'meteor',
    passiveName: '심연의 계약',
    passiveDesc: '공격 피해 +32% · 처치 시 체력 +3',
  },
];

export const DEFAULT_CHARACTER: CharacterId = 'knight';

export function characterById(id: string | null | undefined): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

// ---------------------------------------------------------------------------
// Permanent stat training (Ember Forge)
// ---------------------------------------------------------------------------

export type TrainId = 'vigor' | 'edge' | 'tempo' | 'agility' | 'dash' | 'crit';

export interface TrainDef {
  id: TrainId;
  name: string;
  desc: string;
  max: number;
  costs: number[];
}

export const TRAINING_DEFS: TrainDef[] = [
  { id: 'vigor', name: '체력 단련', desc: '최대 체력 +8', max: 5, costs: [20, 35, 55, 80, 110] },
  { id: 'edge', name: '검날 연마', desc: '공격 피해 +4%', max: 5, costs: [25, 45, 70, 100, 140] },
  { id: 'tempo', name: '호흡 수련', desc: '공격 속도 +3%', max: 4, costs: [25, 50, 80, 120] },
  { id: 'agility', name: '날랜 발놀림', desc: '이동 속도 +3%', max: 3, costs: [20, 40, 65] },
  { id: 'dash', name: '질풍 호흡', desc: '회피 재사용 -4%', max: 4, costs: [25, 50, 80, 120] },
  { id: 'crit', name: '급소 감각', desc: '치명타 확률 +2%', max: 4, costs: [30, 55, 90, 130] },
];

export interface TrainingView extends TrainDef {
  level: number;
  cost: number | null;
  canBuy: boolean;
}

type TrainLevels = Record<TrainId, number>;

const TRAIN_KEY = 'emberblade.train.v1';
const SHARDS_KEY = 'emberblade.shards.v1';

function emptyTraining(): TrainLevels {
  return { vigor: 0, edge: 0, tempo: 0, agility: 0, dash: 0, crit: 0 };
}

function loadTraining(): TrainLevels {
  const out = emptyTraining();
  try {
    const raw = JSON.parse(window.localStorage.getItem(TRAIN_KEY) ?? '{}') as Partial<Record<TrainId, unknown>>;
    for (const d of TRAINING_DEFS) {
      const v = Number(raw[d.id]);
      if (Number.isFinite(v)) out[d.id] = clamp(Math.floor(v), 0, d.max);
    }
  } catch {
    // storage can be empty or broken; start from zero levels
  }
  return out;
}

function loadShards(): number {
  try {
    const v = Number(window.localStorage.getItem(SHARDS_KEY) ?? '0');
    return Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
  } catch {
    return 0;
  }
}

const ROSTER_KEY = 'emberblade.roster.v1';

function starterIds(): CharacterId[] {
  return CHARACTERS.filter((c) => !c.gacha).map((c) => c.id);
}

function loadRoster(): Set<CharacterId> {
  const out = new Set<CharacterId>(starterIds());
  try {
    const raw = JSON.parse(window.localStorage.getItem(ROSTER_KEY) ?? '[]') as unknown;
    if (Array.isArray(raw)) {
      for (const v of raw) {
        if (typeof v === 'string' && CHARACTERS.some((c) => c.id === v)) out.add(v);
      }
    }
  } catch {
    // broken save: starters only
  }
  return out;
}

export interface StageDef {
  id: string;
  name: string;
  sub: string;
  theme: number;
  waves: EnemyKind[][];
}

/** Three stages, each with its own palette and wave list. */
export const STAGES: StageDef[] = [
  {
    id: 'meadow',
    name: '햇살 초원',
    sub: '옷장 너머 첫 번째 들판',
    theme: 0,
    waves: [
      ['imp', 'imp', 'imp', 'imp', 'imp'],
      ['miniboss'],
      ['imp', 'bone', 'shaman', 'imp', 'bone', 'shaman'],
      ['bone', 'imp', 'bone', 'imp', 'shaman'],
    ],
  },
  {
    id: 'snowfield',
    name: '서리 설원',
    sub: '얼어붙은 호수가 반짝인다',
    theme: 1,
    waves: [
      ['bone', 'imp', 'shaman', 'imp', 'bone', 'shaman', 'imp', 'bone'],
      ['miniboss'],
      ['imp', 'brute', 'bone', 'imp', 'shaman', 'brute', 'imp', 'bone'],
      ['shaman', 'imp', 'brute', 'bone', 'bone', 'imp', 'brute', 'shaman', 'bone', 'imp'],
    ],
  },
  {
    id: 'twilight',
    name: '별빛 마왕성',
    sub: '무지개 너머 마왕의 정원',
    theme: 2,
    waves: [
      ['imp', 'shaman', 'imp', 'shaman', 'bone', 'bone', 'brute', 'imp'],
      ['miniboss'],
      ['brute', 'bone', 'shaman', 'brute', 'imp', 'imp', 'bone', 'shaman', 'bone'],
      ['boss'],
    ],
  },
];

export const TOTAL_WAVES = STAGES.reduce((n, s) => n + s.waves.length, 0);

function locateWave(n: number): { stage: number; local: number } {
  let left = n;
  for (let i = 0; i < STAGES.length; i++) {
    if (left <= STAGES[i].waves.length) return { stage: i, local: left };
    left -= STAGES[i].waves.length;
  }
  const last = STAGES.length - 1;
  return { stage: last, local: STAGES[last].waves.length };
}

interface AttackDef {
  dur: number;
  activeStart: number;
  activeEnd: number;
  range: number;
  arc: number;
  damage: number;
  lunge: number;
  knock: number;
  spin: boolean;
}

// Three-hit combo: quick diagonal slash → backhand slash → full spinning finisher.
const ATTACKS: AttackDef[] = [
  { dur: 0.25, activeStart: 0.16, activeEnd: 0.58, range: 32, arc: 1.32, damage: 27, lunge: 11, knock: 100, spin: false },
  { dur: 0.26, activeStart: 0.16, activeEnd: 0.58, range: 34, arc: 1.38, damage: 31, lunge: 12, knock: 110, spin: false },
  { dur: 0.4, activeStart: 0.2, activeEnd: 0.64, range: 42, arc: Math.PI, damage: 50, lunge: 16, knock: 230, spin: true },
];

const SWEEP_START = 0.13;
const SWEEP_SPAN = 0.46;

interface EnemyDef {
  sprite: SpriteName;
  hp: number;
  speed: number;
  r: number;
  dmg: number;
  score: number;
  shards: number;
  knockResist: number;
}

const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  imp: { sprite: 'imp', hp: 30, speed: 68, r: 6.5, dmg: 9, score: 50, shards: 1, knockResist: 1.0 },
  bone: { sprite: 'bone', hp: 90, speed: 42, r: 8.5, dmg: 15, score: 120, shards: 2, knockResist: 0.25 },
  shaman: { sprite: 'shaman', hp: 50, speed: 38, r: 7.5, dmg: 11, score: 110, shards: 2, knockResist: 1.0 },
  brute: { sprite: 'brute', hp: 230, speed: 30, r: 12, dmg: 21, score: 380, shards: 6, knockResist: 0.05 },
  miniboss: { sprite: 'boss', hp: 600, speed: 36, r: 13, dmg: 18, score: 900, shards: 12, knockResist: 0.08 },
  boss: { sprite: 'boss', hp: 1400, speed: 32, r: 15, dmg: 22, score: 2000, shards: 30, knockResist: 0.03 },
};

interface UpgradeDef {
  id: UpgradeId;
  name: string;
  icon: string;
  max: number;
  desc: string;
}

const UPGRADE_DEFS: UpgradeDef[] = [
  { id: 'edge', name: '화염 칼날', icon: 'sword', max: 4, desc: '공격 피해 +25%' },
  { id: 'tempo', name: '광풍 연격', icon: 'speed', max: 4, desc: '공격 속도 +15%' },
  { id: 'crit', name: '급소 노림', icon: 'crit', max: 3, desc: '치명타 확률 +12%\n치명타 피해 1.8배' },
  { id: 'reach', name: '장검', icon: 'reach', max: 3, desc: '공격 범위 +15%' },
  { id: 'vitality', name: '불굴의 심장', icon: 'heart', max: 3, desc: '최대 체력 +25\n체력을 25 회복' },
  { id: 'cinder', name: '불씨 흡수', icon: 'cinder', max: 3, desc: '적 처치 시 체력 5 회복' },
  { id: 'dashCd', name: '잿바람', icon: 'wing', max: 3, desc: '회피 재사용 시간 -20%' },
  { id: 'brutal', name: '파쇄', icon: 'burst', max: 3, desc: '회전 베기 피해 +35%\n밀쳐내기 강화' },
  { id: 'guard', name: '가시 갑옷', icon: 'guard', max: 2, desc: '받는 피해 -15%' },
];

type UpgradeLevels = Record<UpgradeId, number>;

function emptyUpgrades(): UpgradeLevels {
  return { edge: 0, tempo: 0, crit: 0, reach: 0, vitality: 0, cinder: 0, dashCd: 0, brutal: 0, guard: 0 };
}

interface Stats {
  damage: number;
  atkSpeed: number;
  crit: number;
  range: number;
  maxHp: number;
  lifesteal: number;
  dashCd: number;
  finisher: number;
  brutalKnock: number;
  taken: number;
  moveSpeed: number;
  knockback: number;
}

function computeStats(u: UpgradeLevels, c: CharacterDef, t: TrainLevels, g: GearBonus): Stats {
  return {
    damage: c.damage * (1 + 0.25 * u.edge) * (1 + 0.04 * t.edge) * (1 + g.dmg),
    atkSpeed: c.atkSpeed * (1 + 0.15 * u.tempo) * (1 + 0.03 * t.tempo) * (1 + g.atk),
    crit: c.crit + 0.12 * u.crit + 0.02 * t.crit + g.crit,
    range: c.range * (1 + 0.15 * u.reach),
    maxHp: c.hp + 8 * t.vigor + 25 * u.vitality + g.hp,
    lifesteal: c.lifesteal + 5 * u.cinder + g.lifesteal,
    dashCd: Math.max(0.25, c.dashCd * (1 - 0.04 * t.dash) * (1 - g.dash) * Math.max(0.35, 1 - 0.2 * u.dashCd)),
    finisher: c.finisher * (1 + 0.35 * u.brutal),
    brutalKnock: 1 + 0.22 * u.brutal,
    taken: Math.max(0.4, c.taken * (1 - 0.15 * u.guard) * (1 + g.taken)),
    moveSpeed: c.moveSpeed * (1 + 0.03 * t.agility) * (1 + g.move),
    knockback: c.knockback,
  };
}

// ---------------------------------------------------------------------------
// Runtime entities
// ---------------------------------------------------------------------------

interface Swing {
  stage: number;
  t: number;
  dur: number;
  dirX: number;
  dirY: number;
  angle: number;
  hit: Set<number>;
  trailT: number;
}

interface Player {
  x: number;
  y: number;
  kx: number;
  ky: number;
  mvx: number;
  mvy: number;
  facingX: number;
  facingY: number;
  hp: number;
  maxHp: number;
  iframes: number;
  hurtIframes: number;
  hurtFlash: number;
  dashT: number;
  dashCd: number;
  dashCdMax: number;
  skillCd: number;
  dashDirX: number;
  dashDirY: number;
  attack: Swing | null;
  lastStage: number;
  comboReset: number;
  bufferAttack: number;
  bufferDash: number;
  runT: number;
  moving: boolean;
  afterimageT: number;
  dead: boolean;
  deathT: number;
  stepT: number;
}

type EnemyState = 'spawn' | 'chase' | 'windup' | 'attack' | 'recover' | 'dash';
type BossPattern = 'dash' | 'fan' | 'slam' | 'summon';

interface Enemy {
  id: number;
  kind: EnemyKind;
  sprite: SpriteName;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  r: number;
  speed: number;
  state: EnemyState;
  stateT: number;
  stateDur: number;
  cooldown: number;
  fx: number;
  fy: number;
  anim: number;
  flash: number;
  hitTilt: number;
  kx: number;
  ky: number;
  spawnT: number;
  spawnDur: number;
  dead: boolean;
  enraged: boolean;
  pattern: BossPattern | null;
  volley: number;
  aliveT: number;
}

interface Particle {
  kind: 'spark' | 'pixel' | 'mote';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  grav: number;
  drag: number;
  stretch: boolean;
}

interface RingFx {
  x: number;
  y: number;
  r0: number;
  r1: number;
  life: number;
  maxLife: number;
  color: string;
  segments: number;
  size: number;
  squash: number;
  rotSpeed: number;
  rot: number;
}

interface StarFx {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface Floater {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  size: number;
}

interface SlashFx {
  x: number;
  y: number;
  angle: number;
  arc: number;
  t: number;
  dur: number;
  range: number;
  color: string;
}

interface Afterimage {
  x: number;
  y: number;
  flip: boolean;
  life: number;
  maxLife: number;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  dmg: number;
  kind: 'orb' | 'boss';
  spin: number;
  dead: boolean;
}

interface Pickup {
  kind: 'heart' | 'shard';
  value: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  heal: number;
  dead: boolean;
}

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  speed: number;
}

function readBest(): number {
  try {
    const v = Number(window.localStorage.getItem(BEST_KEY) ?? '0');
    return Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
  } catch {
    return 0;
  }
}

function writeBest(v: number): void {
  try {
    window.localStorage.setItem(BEST_KEY, String(v));
  } catch {
    // storage can be disabled; scores still work for the current run
  }
}

// ---------------------------------------------------------------------------
// Game
// ---------------------------------------------------------------------------

export class Game {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly input: Input;
  private readonly audio: AudioFx;
  private readonly cb: GameCallbacks;

  private _state: GameState = 'menu';
  private W = 480;
  private H = 270;
  private worldW = 960;
  private worldH = 540;
  private camX = 0;
  private camY = 0;
  private bg!: Background;
  private player!: Player;

  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private pickups: Pickup[] = [];
  private runEmbers = 0;
  private particles: Particle[] = [];
  private rings: RingFx[] = [];
  private stars: StarFx[] = [];
  private floaters: Floater[] = [];
  private slashes: SlashFx[] = [];
  private afterimages: Afterimage[] = [];
  private embers: Ember[] = [];

  private queue: EnemyKind[] = [];
  private stageIndex = 0;
  private wave = 1;
  private waveEndTimer = 1;
  private infinite = false;
  private difficulty: 'easy' | 'normal' | 'hard' = 'normal';
  private spawnTimer = 0;
  private nextId = 1;
  private warnCd = 0;

  private charDef: CharacterDef = CHARACTERS[0];
  private training: TrainLevels = emptyTraining();
  private shards = 0;
  private owned: Set<CharacterId> = new Set<CharacterId>(starterIds());
  private gear: GearSave = { owned: [], equipped: { weapon: null, armor: null, accessory: null } };
  private upgrades: UpgradeLevels = emptyUpgrades();
  private stats: Stats = computeStats(emptyUpgrades(), CHARACTERS[0], emptyTraining(), ZERO_GEAR);
  private currentChoices: UpgradeChoice[] = [];

  private score = 0;
  private combo = 0;
  private comboTimer = 0;
  private maxCombo = 0;
  private kills = 0;
  private runTime = 0;
  private frameKills = 0;

  private hitstop = 0;
  private slowmo = 0;
  private slowmoDur = 1;
  private slowmoScale = 0.3;
  private shake = 0;
  private zoom = 0;
  private flashWhite = 0;

  private globalT = 0;
  private best = 0;
  private last = 0;

  constructor(canvas: HTMLCanvasElement, input: Input, audio: AudioFx, cb: GameCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2D canvas is not supported');
    this.ctx = ctx;
    this.input = input;
    this.audio = audio;
    this.cb = cb;
    this.best = readBest();

    this.training = loadTraining();
    this.shards = loadShards();
    this.owned = loadRoster();
    this.gear = loadGear();
    this.upgrades = emptyUpgrades();
    this.stats = computeStats(this.upgrades, this.charDef, this.training, this.gearBonusNow());
    this.layout(window.innerWidth, window.innerHeight);
    this.player = this.newPlayer();
    this.buildEmbers();
    this.wave = 1;

    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  get state(): GameState {
    return this._state;
  }

  get character(): CharacterDef {
    return this.charDef;
  }

  get infiniteMode(): boolean {
    return this.infinite;
  }

  get difficultyMode(): 'easy' | 'normal' | 'hard' {
    return this.difficulty;
  }

  setDifficulty(d: 'easy' | 'normal' | 'hard'): void {
    this.difficulty = d;
  }

  /** Pick a hero on the menu; the idle player in the arena previews it at once. */
  setCharacter(id: CharacterId): void {
    if (this._state !== 'menu') return;
    const def = characterById(id);
    if (def.gacha && !this.owned.has(def.id)) return;
    this.charDef = def;
    this.upgrades = emptyUpgrades();
    this.stats = computeStats(this.upgrades, this.charDef, this.training, this.gearBonusNow());
    this.player = this.newPlayer();
  }

  // ----- permanent stat training (Ember Forge) -----

  get shardsCount(): number {
    return this.shards;
  }

  /** Ember Shards picked up during the current run. */
  get runEmbersCount(): number {
    return this.runEmbers;
  }

  getTraining(): TrainingView[] {
    return TRAINING_DEFS.map((d) => {
      const level = this.training[d.id] ?? 0;
      const cost = level >= d.max ? null : d.costs[level];
      return { ...d, level, cost, canBuy: cost !== null && this.shards >= cost };
    });
  }

  /** Buy one permanent stat level with Ember Shards. */
  buyTraining(id: TrainId): boolean {
    const def = TRAINING_DEFS.find((d) => d.id === id);
    if (!def) return false;
    const level = this.training[id] ?? 0;
    if (level >= def.max) return false;
    const cost = def.costs[level];
    if (this.shards < cost) return false;
    this.shards -= cost;
    this.training[id] = level + 1;
    this.saveProgress();
    this.stats = computeStats(this.upgrades, this.charDef, this.training, this.gearBonusNow());
    if (this._state === 'menu') this.player = this.newPlayer();
    return true;
  }

  // ----- gacha roster -----

  get ownedIds(): CharacterId[] {
    return CHARACTERS.filter((c) => this.owned.has(c.id)).map((c) => c.id);
  }

  isOwned(id: CharacterId): boolean {
    return this.owned.has(id);
  }

  ownedCharacters(): CharacterDef[] {
    return CHARACTERS.filter((c) => this.owned.has(c.id));
  }

  /** Spend Ember Shards on 1 or 10 hero summons. Duplicates refund shards. */
  pullGacha(count: 1 | 10): GachaPull[] | null {
    const cost = count === 1 ? GACHA_COST : GACHA_COST10;
    if (this.shards < cost) return null;
    this.shards -= cost;
    const pool = CHARACTERS.filter((c) => c.gacha);
    const picks: CharacterDef[] = [];
    for (let i = 0; i < count; i++) {
      const r = Math.random();
      const rarity: Rarity = r < 0.1 ? 'SSR' : r < 0.4 ? 'SR' : 'R';
      const cands = pool.filter((c) => c.rarity === rarity);
      const list = cands.length ? cands : pool;
      picks.push(list[Math.floor(Math.random() * list.length)]);
    }
    const pulls: GachaPull[] = [];
    let refund = 0;
    for (const c of picks) {
      const isNew = !this.owned.has(c.id);
      let back = 0;
      if (isNew) this.owned.add(c.id);
      else {
        back = DUPLICATE_REFUND[c.rarity];
        refund += back;
      }
      pulls.push({ id: c.id, name: c.name, rarity: c.rarity, isNew, refund: back });
    }
    this.shards += refund;
    this.saveProgress();
    return pulls;
  }

  // ----- equipment -----

  getGear(): GearSave {
    return { owned: [...this.gear.owned], equipped: { ...this.gear.equipped } };
  }

  getEquipped(): GearSlots {
    return { ...this.gear.equipped };
  }

  getOwnedEquip(): EquipDef[] {
    return this.gear.owned.map((id) => equipById(id)).filter((d): d is EquipDef => !!d);
  }

  equipItem(id: string): boolean {
    const def = equipById(id);
    if (!def || !this.gear.owned.includes(id)) return false;
    this.gear.equipped[def.slot] = id;
    this.saveProgress();
    this.refreshStats();
    return true;
  }

  unequipSlot(slot: EquipSlot): boolean {
    if (!this.gear.equipped[slot]) return false;
    this.gear.equipped[slot] = null;
    this.saveProgress();
    this.refreshStats();
    return true;
  }

  private gearBonusNow(): GearBonus {
    return computeGearBonus(this.gear);
  }

  private refreshStats(): void {
    this.stats = computeStats(this.upgrades, this.charDef, this.training, this.gearBonusNow());
    const p = this.player;
    if (p) {
      p.maxHp = this.stats.maxHp;
      p.hp = Math.min(p.hp, p.maxHp);
      p.dashCdMax = this.stats.dashCd;
    }
    if (this._state === 'menu') this.player = this.newPlayer();
  }

  private saveProgress(): void {
    try {
      window.localStorage.setItem(SHARDS_KEY, String(this.shards));
      window.localStorage.setItem(TRAIN_KEY, JSON.stringify(this.training));
      window.localStorage.setItem(ROSTER_KEY, JSON.stringify([...this.owned]));
      saveGear(this.gear);
    } catch {
      // storage can be disabled; progress still applies for this session
    }
  }

  private get floor(): FloorRect {
    return this.bg.floor;
  }

  // ----- layout & setup -----

  private layout(cssW: number, cssH: number): void {
    const aspect = cssW / Math.max(1, cssH);
    let W: number;
    let H: number;
    if (aspect >= 1) {
      H = 270;
      W = clamp(Math.round(H * aspect), 420, 620);
    } else {
      W = 270;
      H = clamp(Math.round(W / aspect), 420, 600);
    }
    this.W = W;
    this.H = H;
    // The arena is larger than the viewport so the camera can follow the hero.
    this.worldW = clamp(Math.round(W * 2.0), W + 120, 1600);
    this.worldH = clamp(Math.round(H * 2.0), H + 120, 1300);
    this.canvas.width = W;
    this.canvas.height = H;
    this.bg = buildBackground(this.worldW, this.worldH, STAGES[this.stageIndex]?.theme ?? 0);
    this.camX = 0;
    this.camY = 0;
  }

  resize(cssW: number, cssH: number): void {
    if (cssW <= 0 || cssH <= 0) return;
    this.layout(cssW, cssH);
    if (this._state === 'menu') {
      this.placeAtCenter(this.player);
    } else {
      this.clampToFloor(this.player, 6);
      for (const e of this.enemies) this.clampToFloor(e, e.r);
    }
    for (const em of this.embers) {
      em.x = clamp(em.x, 2, this.worldW - 2);
      em.y = clamp(em.y, 0, this.worldH + 2);
    }
  }

  private placeAtCenter(p: Player): void {
    const f = this.floor;
    p.x = f.x + f.w / 2;
    p.y = f.y + f.h / 2 + 6;
  }

  private newPlayer(): Player {
    const p: Player = {
      x: 0,
      y: 0,
      kx: 0,
      ky: 0,
      mvx: 0,
      mvy: 0,
      facingX: 1,
      facingY: 0,
      hp: this.stats.maxHp,
      maxHp: this.stats.maxHp,
      iframes: 0,
      hurtIframes: 0,
      hurtFlash: 0,
      dashT: 0,
      dashCd: 0,
      dashCdMax: this.stats.dashCd,
      skillCd: 0,
      dashDirX: 1,
      dashDirY: 0,
      attack: null,
      lastStage: -1,
      comboReset: 0,
      bufferAttack: 0,
      bufferDash: 0,
      runT: 0,
      moving: false,
      afterimageT: 0,
      dead: false,
      deathT: 0,
      stepT: 0,
    };
    this.placeAtCenter(p);
    return p;
  }

  private buildEmbers(): void {
    this.embers = [];
    for (let i = 0; i < 26; i++) {
      this.embers.push({
        x: rand(0, this.worldW),
        y: rand(0, this.worldH),
        vx: rand(-3, 3),
        vy: rand(-16, -5),
        size: Math.random() < 0.32 ? 2 : 1,
        phase: rand(0, TAU),
        speed: rand(1.6, 4.2),
      });
    }
  }

  private applyUpgrades(healFromVitality: boolean): void {
    this.stats = computeStats(this.upgrades, this.charDef, this.training, this.gearBonusNow());
    const p = this.player;
    if (!p) return;
    p.maxHp = this.stats.maxHp;
    if (healFromVitality) p.hp = Math.min(p.maxHp, p.hp + 25);
    p.hp = Math.min(p.hp, p.maxHp);
    p.dashCdMax = this.stats.dashCd;
  }

  // ----- public controls -----

  startRun(infinite = false): void {
    this.audio.unlock();
    this.audio.start();

    this.infinite = infinite;
    this.upgrades = emptyUpgrades();
    this.stats = computeStats(this.upgrades, this.charDef, this.training, this.gearBonusNow());
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.kills = 0;
    this.runEmbers = 0;
    this.runTime = 0;
    this.frameKills = 0;
    this.hitstop = 0;
    this.slowmo = 0;
    this.shake = 0;
    this.zoom = 0;
    this.flashWhite = 0;
    this.nextId = 1;

    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.particles = [];
    this.rings = [];
    this.stars = [];
    this.floaters = [];
    this.slashes = [];
    this.afterimages = [];
    this.queue = [];
    this.currentChoices = [];

    this.player = this.newPlayer();
    this.wave = 0;
    this.waveEndTimer = 1;

    this._state = 'playing';
    this.cb.onState('playing');
    this.beginWave(1);
    this.updateHud();
  }

  /** Active character skill. Returns false while the cooldown is running. */
  useSkill(): boolean {
    if (this._state !== 'playing' || this.player.dead) return false;
    const p = this.player;
    if (p.skillCd > 0) return false;
    const id = this.charDef.skill;
    const def = SKILL_DEFS[id];
    p.skillCd = def.cooldown;
    p.attack = null;
    this.audio.cast();
    this.cb.onHaptic(22);
    this.zoom = Math.min(0.05, this.zoom + 0.02);
    const ring = (r1: number, color: string, life = 0.34, segments = 24): void => {
      this.rings.push({ x: p.x, y: p.y + 4, r0: 8, r1, life, maxLife: life, color, segments, size: 2, squash: 0.6, rotSpeed: 1.2, rot: rand(0, TAU) });
    };
    if (id === 'flameNova') {
      ring(76, '#ff7a2f', 0.4, 28);
      ring(52, '#ffd166', 0.28, 20);
      p.iframes = Math.max(p.iframes, 0.32);
      this.addShake(0.32);
      this.flashWhite = Math.min(0.5, this.flashWhite + 0.12);
      this.skillBurst(p.x, p.y, 70, 18, '#ff7a2f');
      this.skillArea(p.x, p.y, 72, 34, true);
    } else if (id === 'ironWall') {
      ring(58, '#ffd166', 0.45, 24);
      p.iframes = Math.max(p.iframes, 1.5);
      this.healPlayer(Math.round(p.maxHp * 0.15), '#ffd166');
      this.addShake(0.28);
      this.skillBurst(p.x, p.y, 56, 14, '#ffd166');
      this.skillArea(p.x, p.y, 60, 20, true);
    } else if (id === 'shadowStep') {
      const near = this.nearestEnemy(p.x, p.y, 140);
      let dx = p.facingX;
      let dy = p.facingY;
      if (near) {
        const l = Math.hypot(near.x - p.x, near.y - p.y) || 1;
        dx = (near.x - p.x) / l;
        dy = (near.y - p.y) / l;
      }
      const fromX = p.x;
      const fromY = p.y;
      for (let i = 1; i <= 6; i++) {
        const t = i / 6;
        this.afterimages.push({ x: fromX + dx * 92 * t, y: fromY + dy * 92 * t + 8, flip: p.facingX < 0, life: 0.25, maxLife: 0.25 });
      }
      p.x = clamp(p.x + dx * 92, this.floor.x + 8, this.floor.x + this.floor.w - 8);
      p.y = clamp(p.y + dy * 92, this.floor.y + 8, this.floor.y + this.floor.h - 8);
      p.facingX = dx;
      p.facingY = dy;
      p.iframes = Math.max(p.iframes, 0.42);
      this.audio.dash();
      for (let i = 0; i < 10; i++) {
        const t = i / 9;
        this.spawnHitSparks(fromX + dx * 92 * t, fromY + dy * 92 * t, dx, dy, i % 3 === 0, false);
      }
      for (const e of [...this.enemies]) {
        if (e.dead || e.state === 'spawn') continue;
        const ex = e.x - fromX;
        const ey = e.y - fromY;
        const proj = clamp(ex * dx + ey * dy, 0, 92);
        const px = fromX + dx * proj;
        const py = fromY + dy * proj;
        if (Math.hypot(e.x - px, e.y - py) <= 26 + e.r) {
          const l = Math.hypot(ex, ey) || 1;
          this.hitEnemy(e, 32, ex / l, ey / l, 2);
        }
      }
    } else if (id === 'meteor') {
      const targets: Array<{ x: number; y: number }> = [...this.enemies]
        .filter((e) => !e.dead && e.state !== 'spawn')
        .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
        .slice(0, 3)
        .map((e) => ({ x: e.x, y: e.y }));
      if (!targets.length) targets.push({ x: p.x + p.facingX * 40, y: p.y + p.facingY * 40 });
      const f = this.floor;
      for (const t of targets) {
        const tx = clamp(t.x, f.x + 10, f.x + f.w - 10);
        const ty = clamp(t.y, f.y + 10, f.y + f.h - 10);
        this.rings.push({ x: tx, y: ty + 4, r0: 6, r1: 44, life: 0.34, maxLife: 0.34, color: '#c99bff', segments: 20, size: 3, squash: 0.6, rotSpeed: 2, rot: rand(0, TAU) });
        this.stars.push({ x: tx, y: ty - 4, life: 0.18, maxLife: 0.18, size: 22, color: '#f6e8ff' });
        this.skillBurst(tx, ty, 34, 10, '#c08bff');
        this.skillArea(tx, ty, 36, 36, true);
      }
      this.addShake(0.4);
      this.flashWhite = Math.min(0.5, this.flashWhite + 0.16);
      this.audio.slam();
    } else if (id === 'frostNova') {
      ring(70, '#8fe6ff', 0.4, 28);
      ring(46, '#ffffff', 0.26, 18);
      p.iframes = Math.max(p.iframes, 0.28);
      this.addShake(0.26);
      this.skillBurst(p.x, p.y, 64, 16, '#8fe6ff');
      this.skillArea(p.x, p.y, 68, 24, false);
    } else {
      ring(54, '#8ff2a5', 0.45, 22);
      p.iframes = Math.max(p.iframes, 0.6);
      this.healPlayer(Math.round(p.maxHp * 0.28), '#8ff2a5');
      this.skillBurst(p.x, p.y, 44, 14, '#8ff2a5');
      this.skillArea(p.x, p.y, 48, 18, false);
      this.audio.pickup();
    }
    this.updateHud();
    return true;
  }

  private healPlayer(amount: number, color: string): void {
    const p = this.player;
    const before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + amount);
    const healed = Math.round(p.hp - before);
    if (healed > 0) {
      this.floaters.push({ x: p.x, y: p.y - 22, vy: -26, life: 0.7, maxLife: 0.7, text: `+${healed}`, color, size: 11 });
    }
  }

  private skillArea(cx: number, cy: number, radius: number, baseDmg: number, heavy: boolean): void {
    for (const e of [...this.enemies]) {
      if (e.dead || e.state === 'spawn') continue;
      const dx = e.x - cx;
      const dy = e.y - cy;
      const d = Math.hypot(dx, dy);
      if (d > radius + e.r) continue;
      const nx = d > 0.01 ? dx / d : 1;
      const ny = d > 0.01 ? dy / d : 0;
      this.hitEnemy(e, baseDmg, nx, ny, heavy ? 2 : 0);
    }
  }

  private skillBurst(x: number, y: number, radius: number, count: number, color: string): void {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rand(-0.1, 0.1);
      const r = rand(radius * 0.4, radius);
      this.particles.push({
        kind: i % 3 === 0 ? 'spark' : 'mote',
        x: x + Math.cos(a) * r * 0.3,
        y: y + Math.sin(a) * r * 0.2,
        vx: Math.cos(a) * rand(40, 130),
        vy: Math.sin(a) * rand(30, 90) - 20,
        life: rand(0.25, 0.6),
        maxLife: 0.6,
        size: i % 2 === 0 ? 3 : 2,
        color,
        grav: 40,
        drag: 0.16,
        stretch: i % 3 === 0,
      });
    }
  }

  togglePause(): void {
    if (this._state === 'playing' && !this.player.dead) {
      this.pause();
    } else if (this._state === 'paused') {
      this.resume();
    }
  }

  pause(): void {
    if (this._state !== 'playing' || this.player.dead) return;
    this._state = 'paused';
    this.input.clear();
    this.cb.onState('paused');
  }

  resume(): void {
    if (this._state !== 'paused') return;
    this._state = 'playing';
    this.input.clear();
    this.last = performance.now();
    this.cb.onState('playing');
  }

  toMenu(): void {
    this._state = 'menu';
    this.input.clear();
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.particles = [];
    this.rings = [];
    this.stars = [];
    this.floaters = [];
    this.slashes = [];
    this.afterimages = [];
    this.queue = [];
    this.currentChoices = [];
    this.hitstop = 0;
    this.slowmo = 0;
    this.shake = 0;
    this.zoom = 0;
    this.flashWhite = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.upgrades = emptyUpgrades();
    this.stats = computeStats(this.upgrades, this.charDef, this.training, this.gearBonusNow());
    this.player = this.newPlayer();
    this.wave = 1;
    this.stageIndex = 0;
    this.infinite = false;
    this.bg = buildBackground(this.worldW, this.worldH, 0);
    this.buildEmbers();
    this.cb.onState('menu');
  }

  chooseUpgrade(index: number): void {
    if (this._state !== 'upgrade') return;
    const choice = this.currentChoices[index];
    if (!choice) return;
    if ((this.upgrades[choice.id] ?? 0) >= choice.max) return;
    this.upgrades[choice.id] = (this.upgrades[choice.id] ?? 0) + 1;
    this.applyUpgrades(true);
    this.audio.select();
    this.currentChoices = [];
    this._state = 'playing';
    this.cb.onState('playing');
    this.beginWave(this.wave + 1);
    this.updateHud();
  }

  // ----- wave flow -----

  private beginWave(n: number): void {
    let stageIdx: number;
    let local: number;
    if (this.infinite && n > TOTAL_WAVES) {
      stageIdx = (n - 1) % STAGES.length;
      const st = STAGES[stageIdx];
      local = ((n - 1) % st.waves.length) + 1;
    } else {
      const loc = locateWave(n);
      stageIdx = loc.stage;
      local = loc.local;
    }
    const stage = STAGES[stageIdx];
    const stageChanged = stageIdx !== this.stageIndex;
    this.stageIndex = stageIdx;
    // In infinite mode the final normal boss wave is not the end; later every 5th wave is a boss wave.
    const isBossWave = this.infinite
      ? n === TOTAL_WAVES || (n > TOTAL_WAVES && n % 5 === 0)
      : n === TOTAL_WAVES;
    this.wave = n;

    if (this.infinite && n > TOTAL_WAVES) {
      if (isBossWave) {
        this.queue = ['boss'];
      } else {
        const count = Math.min(12, 4 + Math.floor((n - TOTAL_WAVES) / 2));
        const kinds: EnemyKind[] = ['imp', 'bone', 'shaman', 'brute'];
        this.queue = [];
        for (let i = 0; i < count; i++) {
          this.queue.push(kinds[Math.floor(Math.random() * kinds.length)]);
        }
      }
    } else {
      this.queue = [...stage.waves[local - 1]];
    }

    this.spawnTimer = isBossWave ? 0.85 : 0.3;
    this.waveEndTimer = isBossWave ? 2.4 : 0.95;
    if (stageChanged) {
      this.bg = buildBackground(this.worldW, this.worldH, stage.theme);
      this.buildEmbers();
      const dust = stage.theme === 1 ? '#bff6ff' : stage.theme === 2 ? '#ff9be8' : '#ffcf6a';
      this.spawnDust(this.floor.x + this.floor.w / 2, this.floor.y + this.floor.h / 2, 10, dust);
    }
    if (isBossWave) {
      this.cb.onBanner('차원 마왕', stage.sub, 'boss');
    } else if (local === 1) {
      this.cb.onBanner(`STAGE ${stageIdx + 1} · ${stage.name}`, `${stage.sub} · WAVE ${n}/${this.infinite ? '∞' : TOTAL_WAVES}`, 'wave');
    } else {
      this.cb.onBanner(`WAVE ${n}`, `${stage.name} ${local}/${stage.waves.length}`, 'wave');
    }
    this.audio.waveStart(isBossWave);
    this.addShake(isBossWave ? 0.25 : 0.08);
  }

  private rollUpgrades(): UpgradeChoice[] {
    const pool = UPGRADE_DEFS.filter((u) => (this.upgrades[u.id] ?? 0) < u.max);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 3).map((u) => ({
      id: u.id,
      name: u.name,
      desc: u.desc,
      icon: iconUrl(u.icon),
      level: this.upgrades[u.id] ?? 0,
      max: u.max,
    }));
  }

  private onWaveCleared(): void {
    if (this._state !== 'playing') return;
    if (!this.infinite && this.wave >= TOTAL_WAVES) {
      this.finishRun(true);
      return;
    }
    const p = this.player;
    const before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + 6);
    if (p.hp > before) {
      this.floaters.push({
        x: p.x,
        y: p.y - 18,
        vy: -24,
        life: 0.7,
        maxLife: 0.7,
        text: `+${Math.round(p.hp - before)}`,
        color: '#8ff2a5',
        size: 11,
      });
    }
    this.currentChoices = this.rollUpgrades();
    this._state = 'upgrade';
    this.input.clear();
    this.audio.upgrade();
    this.updateHud();
    this.cb.onUpgrade(this.currentChoices, this.wave);
    this.cb.onState('upgrade');
  }

  private finishRun(victory: boolean): void {
    if (this._state === 'gameover' || this._state === 'victory') return;
    const newBest = this.score > this.best;
    if (newBest) {
      this.best = this.score;
      writeBest(this.best);
    }
    this._state = victory ? 'victory' : 'gameover';
    this.input.clear();
    this.cb.onState(this._state);

    // Any Ember Shard still on the floor at the end of a run is collected
    // automatically. Shards stay in the wallet between runs and are spent at
    // the Ember Forge.
    for (const pk of this.pickups) {
      if (!pk.dead && pk.kind === 'shard') {
        pk.dead = true;
        this.runEmbers += pk.value;
      }
    }
    const bonus = Math.max(5, Math.floor(this.score / 500) + this.wave * 3);
    const embers = this.runEmbers + bonus;
    this.shards += embers;

    // Equipment drop: one item per run, two for late runs and victories.
    const dropCount = victory || this.wave >= TOTAL_WAVES - 3 ? 2 : 1;
    const loot: EquipDrop[] = [];
    let gearRefund = 0;
    for (let i = 0; i < dropCount; i++) {
      const drop = rollEquipment(this.gear);
      if (!drop.isNew) gearRefund += drop.refund;
      loot.push({ name: drop.def.name, slot: drop.def.slot, rarity: drop.def.rarity, isNew: drop.isNew, refund: drop.refund });
    }
    this.shards += gearRefund;
    this.saveProgress();

    this.cb.onRunEnd({
      victory,
      score: this.score,
      best: this.best,
      newBest,
      wave: this.wave,
      maxCombo: this.maxCombo,
      kills: this.kills,
      time: this.runTime,
      embers,
      runEmbers: this.runEmbers,
      emberBonus: bonus,
      embersTotal: this.shards,
      loot,
    });
    if (victory) this.audio.victory();
    else this.audio.gameover();
  }

  // ----- main loop -----

  private frame = (now: number): void => {
    let real = (now - this.last) / 1000;
    this.last = now;
    if (!(real > 0)) real = 0.016;
    if (real > 0.05) real = 0.05;
    this.update(real);
    this.render();
    requestAnimationFrame(this.frame);
  };

  private update(real: number): void {
    this.globalT += real;
    this.shake = Math.max(0, this.shake - real * 2.2);
    this.zoom = Math.max(0, this.zoom - real * 0.3);
    this.flashWhite = Math.max(0, this.flashWhite - real * 3.4);
    this.updateAmbient(real);
    this.updateCamera();

    if (this._state !== 'playing') return;

    const p = this.player;

    if (p.dead) {
      p.deathT -= real;
      this.updateFx(real * 0.3);
      if (p.deathT <= 0) this.finishRun(false);
      return;
    }

    if (this.hitstop > 0) {
      this.hitstop -= real;
      return;
    }

    let scale = 1;
    if (this.slowmo > 0) {
      this.slowmo = Math.max(0, this.slowmo - real);
      const k = 1 - this.slowmo / this.slowmoDur;
      scale = lerp(this.slowmoScale, 1, k * k);
    }
    const dt = real * scale;
    this.runTime += real;
    this.frameKills = 0;

    this.updatePlayer(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.updateFx(dt);
    this.separateEnemies();
    this.updateSpawning(dt);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0 && this.combo > 0) this.combo = 0;
    }

    if (this._state === 'playing' && this.queue.length === 0 && this.enemies.length === 0) {
      this.waveEndTimer -= dt;
      if (this.waveEndTimer <= 0) this.onWaveCleared();
    }

    if (this._state === 'playing') this.updateHud();
  }

  private updateAmbient(dt: number): void {
    for (const em of this.embers) {
      em.phase += dt * em.speed;
      em.x += (em.vx + Math.sin(em.phase) * 7) * dt;
      em.y += em.vy * dt;
      if (em.y < -4) {
        em.y = this.worldH + 3;
        em.x = rand(0, this.worldW);
      }
      if (em.x < -4) em.x = this.worldW + 3;
      else if (em.x > this.worldW + 4) em.x = -3;
    }
  }

  // ----- camera / feedback helpers -----

  private updateCamera(): void {
    const targetX = this.player.x - this.W / 2;
    const targetY = this.player.y - this.H / 2;
    // Smooth follow so the view glides instead of snapping every frame.
    this.camX += (targetX - this.camX) * 0.16;
    this.camY += (targetY - this.camY) * 0.16;
    const maxX = Math.max(0, this.worldW - this.W);
    const maxY = Math.max(0, this.worldH - this.H);
    this.camX = clamp(this.camX, 0, maxX);
    this.camY = clamp(this.camY, 0, maxY);
  }

  private addShake(v: number): void {
    this.shake = Math.min(1, this.shake + v);
  }

  private triggerSlowmo(dur: number, scale: number): void {
    if (dur >= this.slowmo) {
      this.slowmo = dur;
      this.slowmoDur = dur;
      this.slowmoScale = scale;
    } else {
      this.slowmoScale = Math.min(this.slowmoScale, scale);
    }
  }

  private diffHpMult(): number { return this.difficulty === 'easy' ? 0.75 : this.difficulty === 'hard' ? 1.35 : 1; }
  private diffDmgMult(): number { return this.difficulty === 'easy' ? 0.75 : this.difficulty === 'hard' ? 1.3 : 1; }
  private diffSpeedMult(): number { return this.difficulty === 'easy' ? 0.9 : this.difficulty === 'hard' ? 1.12 : 1; }
  private diffScoreMult(): number { return this.difficulty === 'easy' ? 0.9 : this.difficulty === 'hard' ? 1.2 : 1; }
  private comboMult(): number {
    return 1 + Math.min(this.combo, 50) * 0.02;
  }

  private updateHud(): void {
    const boss = this.enemies.find((e) => (e.kind === 'boss' || e.kind === 'miniboss') && !e.dead);
    const p = this.player;
    const loc = locateWave(this.wave);
    const stage = STAGES[loc.stage];
    const skillMax = SKILL_DEFS[this.charDef.skill].cooldown;
    this.cb.onHud({
      hp: Math.round(p.hp),
      maxHp: p.maxHp,
      wave: this.wave,
      totalWaves: TOTAL_WAVES,
      stageName: stage.name,
      stageWave: loc.local,
      stageWaves: stage.waves.length,
      score: this.score,
      runEmbers: this.runEmbers,
      combo: this.combo,
      comboMult: this.comboMult(),
      dashReady: p.dashCd <= 0 ? 1 : clamp(1 - p.dashCd / Math.max(0.01, p.dashCdMax), 0, 1),
      skillReady: p.skillCd <= 0 ? 1 : clamp(1 - p.skillCd / Math.max(0.01, skillMax), 0, 1),
      bossHp: boss ? Math.max(0, Math.ceil(boss.hp)) : 0,
      bossMax: boss ? boss.maxHp : 0,
      bossName: boss ? (boss.kind === 'miniboss' ? '차원 수문장' : '차원 마왕') : null,
    });
  }

  // ----- player -----

  private clampToFloor(e: { x: number; y: number }, r: number): void {
    const f = this.floor;
    e.x = clamp(e.x, f.x + r + 2, f.x + f.w - r - 2);
    e.y = clamp(e.y, f.y + r + 2, f.y + f.h - r - 2);
  }

  private clampPlayer(): void {
    this.clampToFloor(this.player, 6);
  }

  private nearestEnemy(x: number, y: number, maxDist: number): Enemy | null {
    let best: Enemy | null = null;
    let bd = maxDist * maxDist;
    for (const e of this.enemies) {
      if (e.dead || e.state === 'spawn') continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bd) {
        bd = d2;
        best = e;
      }
    }
    return best;
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    const inp = this.input;
    const move = inp.getMove();
    const mag = Math.min(1, Math.hypot(move.x, move.y));

    p.iframes = Math.max(0, p.iframes - dt);
    p.hurtIframes = Math.max(0, p.hurtIframes - dt);
    p.hurtFlash = Math.max(0, p.hurtFlash - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.skillCd = Math.max(0, p.skillCd - dt);
    p.bufferAttack = Math.max(0, p.bufferAttack - dt);
    p.bufferDash = Math.max(0, p.bufferDash - dt);
    p.comboReset = Math.max(0, p.comboReset - dt);

    if (inp.consumeDash()) p.bufferDash = 0.15;
    if (inp.enabled && inp.attackHeld) p.bufferAttack = 0.14;

    // Start a dash (also cancels an attack in progress).
    if (p.bufferDash > 0 && p.dashCd <= 0 && p.dashT <= 0) {
      this.startDash(move, mag);
    }

    if (p.dashT > 0) {
      p.dashT -= dt;
      p.x += p.dashDirX * 258 * dt;
      p.y += p.dashDirY * 258 * dt;
      p.afterimageT -= dt;
      if (p.afterimageT <= 0) {
        this.afterimages.push({ x: p.x, y: p.y + 8, flip: p.facingX < 0, life: 0.22, maxLife: 0.22 });
        p.afterimageT = 0.028;
      }
      p.mvx *= Math.pow(0.0001, dt);
      p.mvy *= Math.pow(0.0001, dt);
      if (p.dashT <= 0) p.dashT = 0;
    } else if (p.attack) {
      this.progressAttack(p.attack, dt);
      p.mvx *= Math.pow(0.0001, dt);
      p.mvy *= Math.pow(0.0001, dt);
    } else {
      const speed = 93 * this.stats.moveSpeed;
      const k = Math.min(1, 18 * dt);
      p.mvx += (move.x * speed - p.mvx) * k;
      p.mvy += (move.y * speed - p.mvy) * k;
      p.x += p.mvx * dt;
      p.y += p.mvy * dt;
      p.moving = mag > 0.12;
      p.runT += dt * (0.55 + mag * 0.6);
      if (p.moving) {
        const ml = Math.hypot(move.x, move.y) || 1;
        p.facingX = move.x / ml;
        p.facingY = move.y / ml;
        p.stepT -= dt;
        if (p.stepT <= 0) {
          p.stepT = 0.2;
          this.spawnDust(p.x + rand(-2, 2), p.y + 7, 1, '#5b506f');
        }
      }
      if (p.bufferAttack > 0) this.startAttack(move.x, move.y, mag);
    }

    // Knockback from hits
    p.x += p.kx * dt;
    p.y += p.ky * dt;
    p.kx *= Math.pow(0.0012, dt);
    p.ky *= Math.pow(0.0012, dt);

    this.clampPlayer();
  }

  private startDash(move: { x: number; y: number }, mag: number): void {
    const p = this.player;
    let dx = move.x;
    let dy = move.y;
    if (mag < 0.2) {
      dx = p.facingX;
      dy = p.facingY;
    }
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    p.attack = null;
    p.dashT = 0.15;
    p.dashDirX = dx;
    p.dashDirY = dy;
    p.dashCd = p.dashCdMax;
    p.bufferDash = 0;
    p.mvx = 0;
    p.mvy = 0;
    p.facingX = dx;
    p.facingY = dy;
    p.iframes = Math.max(p.iframes, 0.24);
    p.afterimageT = 0;
    this.audio.dash();
    this.addShake(0.07);
    this.zoom = Math.min(0.05, this.zoom + 0.008);
    this.spawnDust(p.x, p.y + 6, 4, '#6f6488');
  }

  private startAttack(moveX: number, moveY: number, mag: number): void {
    const p = this.player;
    let ax: number;
    let ay: number;
    if (mag > 0.15) {
      ax = moveX / mag;
      ay = moveY / mag;
    } else {
      ax = p.facingX;
      ay = p.facingY;
    }
    if (ax === 0 && ay === 0) {
      ax = 1;
      ay = 0;
    }

    // Forgiving auto-aim: with no stick input, snap to the nearest enemy.
    const near = this.nearestEnemy(p.x, p.y, 112);
    if (near) {
      const dx = near.x - p.x;
      const dy = near.y - p.y;
      const l = Math.hypot(dx, dy) || 1;
      const tx = dx / l;
      const ty = dy / l;
      const dot = tx * ax + ty * ay;
      if (mag <= 0.15 || (dot > 0.25 && l < 86)) {
        ax = tx;
        ay = ty;
      }
    }

    const stage = p.comboReset > 0 ? (p.lastStage + 1) % 3 : 0;
    const def = ATTACKS[stage];
    const dur = def.dur / this.stats.atkSpeed;
    p.attack = {
      stage,
      t: 0,
      dur,
      dirX: ax,
      dirY: ay,
      angle: Math.atan2(ay, ax),
      hit: new Set<number>(),
      trailT: 0,
    };
    p.facingX = ax;
    p.facingY = ay;
    p.bufferAttack = 0;
    this.audio.swing(stage);
    this.spawnDust(p.x + ax * 6, p.y + 7, 2, '#6a5d80');
  }

  private progressAttack(swing: Swing, dt: number): void {
    const p = this.player;
    const def = ATTACKS[swing.stage];
    const prevP = swing.t / swing.dur;
    swing.t += dt;
    const pr = swing.t / swing.dur;

    // Lunge during the first 45% of the swing.
    const lunge =
      ((Math.min(pr, 0.45) - Math.min(prevP, 0.45)) / 0.45) * def.lunge * this.stats.range;
    p.x += swing.dirX * lunge;
    p.y += swing.dirY * lunge;

    if (pr >= def.activeStart && pr <= def.activeEnd) {
      this.resolveSwingHits(swing, def);
    }

    if (pr >= def.activeStart * 0.8 && pr <= def.activeEnd) {
      swing.trailT -= dt;
      if (swing.trailT <= 0) {
        swing.trailT = 0.016;
        this.spawnSwingSpark(swing, def);
      }
    }

    if (pr >= 1) {
      p.attack = null;
      p.lastStage = swing.stage;
      p.comboReset = 0.42;
    }
  }

  private resolveSwingHits(swing: Swing, def: AttackDef): void {
    const p = this.player;
    const range = def.range * this.stats.range;

    for (const e of this.enemies) {
      if (e.dead || e.state === 'spawn' || swing.hit.has(e.id)) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > range + e.r) continue;
      if (!def.spin) {
        const ang = Math.atan2(dy, dx);
        if (Math.abs(angleDelta(ang, swing.angle)) > def.arc && d > e.r + 5) continue;
      }
      swing.hit.add(e.id);
      const nx = d > 0.01 ? dx / d : swing.dirX;
      const ny = d > 0.01 ? dy / d : swing.dirY;
      this.hitEnemy(e, def.damage, nx, ny, swing.stage);
      if (p.attack !== swing) return; // player died or was interrupted mid-swing
    }

    // Sword can cut incoming projectiles out of the air.
    for (const orb of this.projectiles) {
      if (orb.dead) continue;
      const dx = orb.x - p.x;
      const dy = orb.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > range + orb.r + 4) continue;
      if (!def.spin) {
        const ang = Math.atan2(dy, dx);
        if (Math.abs(angleDelta(ang, swing.angle)) > def.arc && d > 10) continue;
      }
      orb.dead = true;
      this.onDeflect(orb);
    }
  }

  // ----- damage to enemies -----

  private hitEnemy(e: Enemy, baseDmg: number, nx: number, ny: number, stage: number): void {
    const def = ATTACKS[stage];
    const heavy = stage === 2;
    const crit = Math.random() < this.stats.crit;
    const dmg = Math.max(
      1,
      Math.round(
        baseDmg * this.stats.damage * (crit ? 1.8 : 1) * (heavy ? this.stats.finisher : 1) * rand(0.94, 1.06),
      ),
    );

    e.hp -= dmg;
    e.flash = 0.11;
    e.hitTilt = (nx >= 0 ? 1 : -1) * (heavy ? 0.3 : 0.2) + rand(-0.04, 0.04);

    const edef = ENEMY_DEFS[e.kind];
    // Enemies winding up an attack hold their ground (poise), so mashing
    // attack does not push every windup out of range.
    const poise = e.state === 'windup' || e.state === 'dash' ? 0.3 : 1;
    const force =
      def.knock * (crit ? 1.2 : 1) * (heavy ? 1.25 * this.stats.brutalKnock : 1) * edef.knockResist * poise * this.stats.knockback;
    e.kx += nx * force;
    e.ky += ny * force;

    this.combo += 1;
    this.comboTimer = 2.5;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.score += Math.round(dmg * 2 * this.comboMult());

    // Impact effects
    const ix = e.x - nx * Math.min(5, e.r * 0.4);
    const iy = e.y - e.r * 0.45 - ny * Math.min(4, e.r * 0.35);
    this.spawnHitSparks(ix, iy, nx, ny, heavy, crit);
    this.stars.push({
      x: ix,
      y: iy,
      life: 0.11,
      maxLife: 0.11,
      size: heavy ? 15 : crit ? 12 : 9,
      color: crit ? '#fff6d8' : '#ffe4a8',
    });
    this.rings.push({
      x: e.x,
      y: e.y + e.r * 0.4,
      r0: 4,
      r1: heavy ? 32 : 19,
      life: 0.22,
      maxLife: 0.22,
      color: heavy ? '#ffb347' : '#ff8a3a',
      segments: 14,
      size: 2,
      squash: 0.58,
      rotSpeed: 1.8,
      rot: rand(0, TAU),
    });
    this.floaters.push({
      x: e.x + rand(-4, 4),
      y: e.y - e.r - 9,
      vy: -28,
      life: 0.62,
      maxLife: 0.62,
      text: `${dmg}${crit ? '!' : ''}`,
      color: crit ? '#fff09a' : heavy ? '#ffd166' : '#fff1d0',
      size: crit ? 14 : heavy ? 12 : 10,
    });

    const isBoss = e.kind === 'boss';
    const stop = isBoss ? (heavy ? 0.05 : 0.042) : heavy ? 0.095 : crit ? 0.072 : 0.05;
    this.hitstop = Math.max(this.hitstop, stop);
    this.addShake(isBoss ? (heavy ? 0.22 : 0.12) : heavy ? 0.3 : 0.17 + (crit ? 0.07 : 0));
    this.zoom = Math.min(0.05, this.zoom + (heavy ? 0.02 : 0.011));
    this.flashWhite = Math.min(0.5, this.flashWhite + (heavy ? 0.15 : crit ? 0.085 : 0.03));
    this.audio.hit(stage, heavy, crit);
    this.cb.onHaptic(heavy ? 16 : crit ? 11 : 5);

    if (e.hp <= 0) {
      this.killEnemy(e, heavy, crit, false);
    }
  }

  private killEnemy(e: Enemy, heavy: boolean, crit: boolean, silent: boolean): void {
    if (e.dead) return;
    e.dead = true;
    this.kills++;
    this.frameKills++;
    const edef = ENEMY_DEFS[e.kind];
    this.score += Math.round(edef.score * this.comboMult() * this.diffScoreMult());
    this.dropShards(e.x, e.y, edef.shards, e.kind === 'boss');

    if (e.kind === 'boss' || e.kind === 'miniboss') {
      this.bossDeath(e);
      return;
    }

    const colors = spriteColors(e.sprite);
    this.spawnDeathBurst(e.x, e.y - e.r * 0.3, e.r, colors, heavy, crit);

    if (!silent) {
      this.audio.kill(heavy);
      this.hitstop = Math.max(this.hitstop, heavy ? 0.085 : 0.058);
      this.addShake(heavy ? 0.34 : 0.2);
      this.zoom = Math.min(0.05, this.zoom + 0.012);
      this.flashWhite = Math.min(0.5, this.flashWhite + 0.045);
    }

    // Lifesteal from the Cinder upgrade.
    const p = this.player;
    if (this.stats.lifesteal > 0) {
      const before = p.hp;
      p.hp = Math.min(p.maxHp, p.hp + this.stats.lifesteal);
      const healed = Math.round(p.hp - before);
      if (healed > 0) {
        this.floaters.push({
          x: p.x + rand(-5, 5),
          y: p.y - 17,
          vy: -24,
          life: 0.55,
          maxLife: 0.55,
          text: `+${healed}`,
          color: '#8ff2a5',
          size: 10,
        });
      }
    }

    if (!silent) {
      // Brutes always drop a healing heart; smaller enemies sometimes do.
      const chance = e.kind === 'brute' ? 1 : e.kind === 'bone' ? 0.11 : 0.07;
      if (Math.random() < chance) {
        this.pickups.push({
          kind: 'heart',
          value: 0,
          x: e.x,
          y: e.y,
          vx: rand(-10, 10),
          vy: rand(-12, -4),
          t: 0,
          life: 16,
          heal: 9,
          dead: false,
        });
      }
      if (heavy && (e.kind === 'brute' || e.kind === 'bone' || this.frameKills >= 2)) {
        this.triggerSlowmo(0.2, 0.35);
      }
    }
  }

  private bossDeath(e: Enemy): void {
    this.triggerSlowmo(1.05, 0.22);
    this.hitstop = Math.max(this.hitstop, 0.14);
    this.addShake(1);
    this.zoom = 0.05;
    this.flashWhite = 0.85;
    this.audio.bossDeath();
    this.cb.onHaptic(80);

    const colors = spriteColors('boss');
    for (let i = 0; i < 3; i++) {
      this.rings.push({
        x: e.x,
        y: e.y + e.r * 0.4,
        r0: 8,
        r1: 60 + i * 34,
        life: 0.5 + i * 0.16,
        maxLife: 0.5 + i * 0.16,
        color: i === 0 ? '#fff1b8' : i === 1 ? '#ffb347' : '#ff6a3a',
        segments: 30 + i * 6,
        size: i === 0 ? 3 : 2,
        squash: 0.58,
        rotSpeed: 0.8 - i * 0.2,
        rot: rand(0, TAU),
      });
    }
    this.stars.push({ x: e.x, y: e.y - e.r * 0.4, life: 0.3, maxLife: 0.3, size: 34, color: '#fff6d8' });
    this.spawnDeathBurst(e.x, e.y - e.r * 0.6, e.r * 1.5, colors, true, true);
    for (let i = 0; i < 36; i++) {
      this.particles.push({
        kind: i % 3 === 0 ? 'mote' : i % 3 === 1 ? 'spark' : 'pixel',
        x: e.x + rand(-18, 18),
        y: e.y - rand(0, 26),
        vx: rand(-120, 120),
        vy: rand(-150, 20),
        life: rand(0.4, 1.1),
        maxLife: 1.1,
        size: i % 2 === 0 ? 3 : 2,
        color: i % 4 === 0 ? '#fff1b8' : i % 4 === 1 ? '#ffd166' : i % 4 === 2 ? '#ff7a2f' : '#c9443c',
        grav: 170,
        drag: 0.12,
        stretch: i % 3 === 1,
      });
    }
    this.cb.onBanner('군주 격파', '잿불이 가라앉는다', 'clear');
    const loc = locateWave(this.wave);
    const st = STAGES[loc.stage];
    const skMax = SKILL_DEFS[this.charDef.skill].cooldown;
    const skCd = Math.max(0, this.player.skillCd);
    this.cb.onHud({
      hp: Math.round(this.player.hp),
      maxHp: this.player.maxHp,
      wave: this.wave,
      totalWaves: TOTAL_WAVES,
      stageName: st.name,
      stageWave: loc.local,
      stageWaves: st.waves.length,
      score: this.score,
      runEmbers: this.runEmbers,
      combo: this.combo,
      comboMult: this.comboMult(),
      dashReady: 0,
      skillReady: skCd <= 0 ? 1 : clamp(1 - skCd / Math.max(0.01, skMax), 0, 1),
      bossHp: 0,
      bossMax: 0,
      bossName: null,
    });
    this.waveEndTimer = Math.max(this.waveEndTimer, 2.4);

    // Burn away any remaining minions and projectiles.
    for (const other of [...this.enemies]) {
      if (other !== e && !other.dead) {
        other.hp = 0;
        this.killEnemy(other, true, false, true);
      }
    }
    for (const orb of this.projectiles) {
      if (orb.dead) continue;
      orb.dead = true;
      this.spawnHitSparks(orb.x, orb.y, 0, -1, false, false);
    }
  }

  private spawnDeathBurst(
    x: number,
    y: number,
    radius: number,
    colors: string[],
    heavy: boolean,
    crit: boolean,
  ): void {
    const debris = heavy ? 22 : 16;
    for (let i = 0; i < debris; i++) {
      const a = rand(0, TAU);
      const sp = rand(35, heavy ? 155 : 120);
      this.particles.push({
        kind: 'pixel',
        x: x + rand(-radius, radius) * 0.7,
        y: y + rand(-radius, radius) * 0.6,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - rand(20, 75),
        life: rand(0.35, heavy ? 0.8 : 0.65),
        maxLife: 0.8,
        size: Math.random() < 0.35 ? 3 : 2,
        color: colors[Math.floor(Math.random() * colors.length)],
        grav: 250,
        drag: 0.25,
        stretch: false,
      });
    }
    const sparks = heavy ? 13 : 9;
    for (let i = 0; i < sparks; i++) {
      const a = rand(0, TAU);
      const sp = rand(70, heavy ? 240 : 190);
      this.particles.push({
        kind: 'spark',
        x: x + rand(-3, 3),
        y: y + rand(-4, 4),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 25,
        life: rand(0.18, 0.42),
        maxLife: 0.42,
        size: Math.random() < 0.4 ? 3 : 2,
        color: i % 3 === 0 ? '#fff6d8' : i % 3 === 1 ? '#ffd166' : '#ff8a3a',
        grav: 180,
        drag: 0.03,
        stretch: true,
      });
    }
    this.rings.push({
      x,
      y: y + radius * 0.8,
      r0: radius + 4,
      r1: radius + (heavy ? 42 : 28),
      life: 0.3,
      maxLife: 0.3,
      color: crit ? '#fff1b8' : '#ffb347',
      segments: heavy ? 22 : 16,
      size: 2,
      squash: 0.58,
      rotSpeed: 1.4,
      rot: rand(0, TAU),
    });
    this.stars.push({
      x,
      y,
      life: 0.13,
      maxLife: 0.13,
      size: heavy ? 22 : 15,
      color: '#fff1c4',
    });
    for (let i = 0; i < (heavy ? 5 : 3); i++) {
      this.particles.push({
        kind: 'mote',
        x: x + rand(-radius, radius),
        y: y + rand(-radius, radius),
        vx: rand(-18, 18),
        vy: rand(-55, -18),
        life: rand(0.4, 0.85),
        maxLife: 0.85,
        size: Math.random() < 0.5 ? 2 : 1,
        color: i % 2 === 0 ? '#ffcf6a' : '#ff7a2f',
        grav: -14,
        drag: 0.35,
        stretch: false,
      });
    }
  }

  private spawnHitSparks(
    x: number,
    y: number,
    nx: number,
    ny: number,
    heavy: boolean,
    crit: boolean,
  ): void {
    const base = Math.atan2(ny, nx);
    const count = heavy ? 12 : 7;
    const palette = heavy
      ? ['#fff6d8', '#ffd166', '#ff8a3a', '#ff5a2e']
      : ['#fff6d8', '#ffe3a0', '#ffab4d', '#ff7a2f'];
    for (let i = 0; i < count; i++) {
      const back = Math.random() < 0.22;
      const a = back ? base + Math.PI + rand(-0.6, 0.6) : base + rand(-0.95, 0.95);
      const sp = rand(70, (heavy ? 260 : 190) * (crit ? 1.15 : 1)) * (back ? 0.6 : 1);
      this.particles.push({
        kind: 'spark',
        x: x + rand(-2, 2),
        y: y + rand(-2, 2),
        vx: Math.cos(a) * sp + nx * 35,
        vy: Math.sin(a) * sp * 0.8 - 20,
        life: rand(0.15, 0.36),
        maxLife: 0.36,
        size: Math.random() < 0.35 ? 3 : 2,
        color: palette[Math.floor(Math.random() * palette.length)],
        grav: 170,
        drag: 0.03,
        stretch: true,
      });
    }
    for (let i = 0; i < 3; i++) {
      this.particles.push({
        kind: 'pixel',
        x: x + rand(-3, 3),
        y: y + rand(-3, 3),
        vx: rand(-60, 60) + nx * 30,
        vy: rand(-90, -20),
        life: rand(0.25, 0.45),
        maxLife: 0.45,
        size: 2,
        color: i === 0 ? '#fff1b8' : '#ffb347',
        grav: 240,
        drag: 0.2,
        stretch: false,
      });
    }
  }

  private spawnHurtSparks(x: number, y: number): void {
    for (let i = 0; i < 8; i++) {
      const a = rand(0, TAU);
      const sp = rand(50, 150);
      this.particles.push({
        kind: 'spark',
        x,
        y: y + rand(-5, 5),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 30,
        life: rand(0.2, 0.4),
        maxLife: 0.4,
        size: 2,
        color: i % 2 === 0 ? '#ff5a5a' : '#ffd0b0',
        grav: 200,
        drag: 0.04,
        stretch: true,
      });
    }
    this.stars.push({ x, y, life: 0.14, maxLife: 0.14, size: 17, color: '#ff6a5a' });
  }

  private spawnDust(x: number, y: number, count: number, color: string): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        kind: 'pixel',
        x: x + rand(-2, 2),
        y: y + rand(-1, 1),
        vx: rand(-22, 22),
        vy: rand(-24, -6),
        life: rand(0.2, 0.38),
        maxLife: 0.38,
        size: Math.random() < 0.4 ? 2 : 1,
        color,
        grav: -8,
        drag: 0.08,
        stretch: false,
      });
    }
  }

  private spawnSwingSpark(swing: Swing, def: AttackDef): void {
    const p = this.player;
    const pr = clamp(swing.t / swing.dur, 0, 1);
    const s = easeOutCubic(clamp((pr - SWEEP_START) / SWEEP_SPAN, 0, 1));
    const offStart = swing.stage === 0 ? -1.95 : swing.stage === 1 ? 1.55 : -Math.PI;
    const offEnd = swing.stage === 0 ? 1.55 : swing.stage === 1 ? -1.95 : Math.PI;
    const ang = swing.angle + offStart + (offEnd - offStart) * s;
    const R = def.range * this.stats.range * (0.82 + s * 0.15);
    this.particles.push({
      kind: 'mote',
      x: p.x + Math.cos(ang) * R,
      y: p.y - 1 + Math.sin(ang) * R * 0.86,
      vx: rand(-14, 14),
      vy: rand(-26, -4),
      life: rand(0.16, 0.34),
      maxLife: 0.34,
      size: Math.random() < 0.5 ? 2 : 1,
      color: Math.random() < 0.5 ? '#ffb347' : '#ff7a2f',
      grav: -6,
      drag: 0.3,
      stretch: false,
    });
  }

  private spawnShockwave(x: number, y: number, R: number, color: string): void {
    this.rings.push({
      x,
      y,
      r0: 8,
      r1: R,
      life: 0.38,
      maxLife: 0.38,
      color,
      segments: Math.max(14, Math.round(R * 0.48)),
      size: 2,
      squash: 0.58,
      rotSpeed: 0.5,
      rot: 0,
    });
    this.stars.push({ x, y: y - 6, life: 0.16, maxLife: 0.16, size: R * 0.35, color: '#ffe4a8' });
    this.spawnDust(x, y, 10, '#7c6a92');
  }

  private onDeflect(orb: Projectile): void {
    this.score += Math.round(25 * this.comboMult());
    this.spawnHitSparks(orb.x, orb.y, 0, -1, false, false);
    this.stars.push({ x: orb.x, y: orb.y, life: 0.1, maxLife: 0.1, size: 10, color: '#bff6ff' });
    this.rings.push({
      x: orb.x,
      y: orb.y,
      r0: 4,
      r1: 18,
      life: 0.2,
      maxLife: 0.2,
      color: '#9fe8ff',
      segments: 12,
      size: 2,
      squash: 0.8,
      rotSpeed: 2,
      rot: 0,
    });
    this.floaters.push({
      x: orb.x,
      y: orb.y - 8,
      vy: -26,
      life: 0.5,
      maxLife: 0.5,
      text: '튕김!',
      color: '#bff6ff',
      size: 10,
    });
    this.audio.deflect();
    this.hitstop = Math.max(this.hitstop, 0.024);
    this.addShake(0.07);
  }

  private hurtPlayer(dmg: number, sx: number, sy: number): void {
    const p = this.player;
    if (this._state !== 'playing' || p.dead || p.iframes > 0) return;
    const actual = Math.max(1, Math.round(dmg * this.stats.taken * this.diffDmgMult()));
    p.hp = Math.max(0, p.hp - actual);
    p.hurtIframes = 0.8;
    p.iframes = Math.max(p.iframes, 0.32);
    p.hurtFlash = 0.14;
    p.attack = null;
    this.combo = 0;
    this.comboTimer = 0;

    const dx = p.x - sx;
    const dy = p.y - sy;
    const l = Math.hypot(dx, dy) || 1;
    p.kx = (dx / l) * 195;
    p.ky = (dy / l) * 195;
    p.mvx = 0;
    p.mvy = 0;

    this.hitstop = Math.max(this.hitstop, 0.085);
    this.addShake(0.56);
    this.zoom = Math.min(0.05, this.zoom + 0.025);
    this.audio.hurt();
    this.cb.onHaptic(45);
    this.cb.onHurt();
    this.spawnHurtSparks(p.x, p.y - 4);
    this.floaters.push({
      x: p.x,
      y: p.y - 18,
      vy: -30,
      life: 0.7,
      maxLife: 0.7,
      text: `-${actual}`,
      color: '#ff5a5a',
      size: 14,
    });

    if (p.hp <= 0) this.killPlayer();
  }

  private killPlayer(): void {
    const p = this.player;
    p.dead = true;
    p.deathT = 1.25;
    p.attack = null;
    this.triggerSlowmo(0.95, 0.28);
    this.hitstop = Math.max(this.hitstop, 0.12);
    this.addShake(0.85);
    this.flashWhite = Math.max(this.flashWhite, 0.2);
    this.audio.kill(true);
    const colors = spriteColors(this.charDef.sprite);
    this.spawnDeathBurst(p.x, p.y - 4, 10, colors, true, false);
    for (const orb of this.projectiles) orb.dead = true;
  }

  // ----- enemies -----

  private spawnEnemy(kind: EnemyKind, atX?: number, atY?: number): void {
    const def = ENEMY_DEFS[kind];
    const f = this.floor;
    const isBoss = kind === 'boss' || kind === 'miniboss';
    const hpScale = (isBoss
      ? this.infinite
        ? 1 + (this.wave - 1) * 0.12
        : 1
      : 1 + Math.min(this.wave - 1, 40) * 0.11) * this.diffHpMult();
    let x = atX;
    let y = atY;

    if (x === undefined || y === undefined) {
      let ok = false;
      for (let i = 0; i < 60; i++) {
        if (isBoss) {
          x = f.x + f.w / 2;
          y = f.y + f.h * 0.26;
        } else {
          x = rand(f.x + def.r + 8, f.x + f.w - def.r - 8);
          y = rand(f.y + def.r + 8, f.y + f.h - def.r - 8);
        }
        const dp = Math.hypot((x ?? 0) - this.player.x, (y ?? 0) - this.player.y);
        const tooCloseToPlayer = !isBoss && dp < 92;
        const tooCloseToOther = this.enemies.some((o) => Math.hypot(o.x - (x ?? 0), o.y - (y ?? 0)) < 24);
        if (!tooCloseToPlayer && !tooCloseToOther) {
          ok = true;
          break;
        }
      }
      if (!ok) {
        x = f.x + f.w * (Math.random() < 0.5 ? 0.2 : 0.8);
        y = f.y + f.h * 0.3;
      }
    }

    const hp = Math.round(def.hp * hpScale);
    const spawnDur = isBoss ? 1.35 : 0.62;
    const enemy: Enemy = {
      id: this.nextId++,
      kind,
      sprite: def.sprite,
      x: x ?? f.x + f.w / 2,
      y: y ?? f.y + f.h / 2,
      hp,
      maxHp: hp,
      r: def.r,
      speed: def.speed * this.diffSpeedMult(),
      state: 'spawn',
      stateT: 0,
      stateDur: 0,
      cooldown: isBoss ? 0.9 : rand(0.35, 0.9),
      fx: 0,
      fy: 1,
      anim: rand(0, 5),
      flash: 0,
      hitTilt: 0,
      kx: 0,
      ky: 0,
      spawnT: spawnDur,
      spawnDur,
      dead: false,
      enraged: false,
      pattern: null,
      volley: 0,
      aliveT: 0,
    };
    this.clampToFloor(enemy, enemy.r);
    this.enemies.push(enemy);
  }

  private updateSpawning(dt: number): void {
    if (this.queue.length === 0) return;
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;

    if (this.queue.length === 1 && (this.queue[0] === 'boss' || this.queue[0] === 'miniboss') && this.enemies.length === 0) {
      const bk = this.queue.shift() as EnemyKind;
      this.spawnEnemy(bk);
      this.spawnTimer = 999;
      return;
    }

    const cap = this.wave >= 5 ? 8 : this.wave >= 4 ? 7 : 6;
    if (this.enemies.length >= cap) return;
    // Spawn in pairs so the player faces real groups, not a one-by-one trickle.
    for (let i = 0; i < 2; i++) {
      if (this.enemies.length >= cap) break;
      const kind = this.queue.shift();
      if (!kind) break;
      this.spawnEnemy(kind);
    }
    this.spawnTimer = 0.26;
  }

  private separateEnemies(): void {
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.dead || a.state === 'spawn' || a.state === 'dash') continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.dead || b.state === 'spawn' || b.state === 'dash') continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r + 1;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 < 0.0001) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) * 0.5;
        const px = (dx / d) * push;
        const py = (dy / d) * push;
        const wa = a.kind === 'boss' || a.kind === 'brute' ? 0.15 : 1;
        const wb = b.kind === 'boss' || b.kind === 'brute' ? 0.15 : 1;
        a.x -= px * wa;
        a.y -= py * wa;
        b.x += px * wb;
        b.y += py * wb;
      }
    }
  }

  private moveEnemy(e: Enemy, dx: number, dy: number, speed: number, dt: number): void {
    const l = Math.hypot(dx, dy) || 1;
    const nx = dx / l;
    const ny = dy / l;
    e.x += nx * speed * dt;
    e.y += ny * speed * dt;
    e.fx = nx;
    e.fy = ny;
  }

  private warnSound(): void {
    if (this.warnCd > 0) return;
    this.warnCd = 0.11;
    this.audio.warn();
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    this.warnCd = Math.max(0, this.warnCd - dt);
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.flash = Math.max(0, e.flash - dt);
      e.hitTilt += (0 - e.hitTilt) * Math.min(1, 12 * dt);
      e.anim += dt;

      e.x += e.kx * dt;
      e.y += e.ky * dt;
      e.kx *= Math.pow(0.001, dt);
      e.ky *= Math.pow(0.001, dt);

      if (e.state === 'spawn') {
        e.spawnT -= dt;
        if (e.spawnT <= 0) {
          e.spawnT = 0;
          e.state = 'chase';
          this.spawnDust(e.x, e.y + e.r, 4, '#7b5f7a');
        }
        this.clampToFloor(e, e.r);
        continue;
      }

      e.aliveT += dt;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const ux = dx / dist;
      const uy = dy / dist;

      switch (e.kind) {
        case 'imp':
          this.updateImp(e, dt, dist, ux, uy);
          break;
        case 'bone':
          this.updateBone(e, dt, dist, ux, uy);
          break;
        case 'shaman':
          this.updateShaman(e, dt, dist, ux, uy);
          break;
        case 'brute':
          this.updateBrute(e, dt, dist, ux, uy);
          break;
        case 'miniboss':
          this.updateBoss(e, dt, dist, ux, uy);
          break;
        case 'boss':
          this.updateBoss(e, dt, dist, ux, uy);
          break;
      }
      this.clampToFloor(e, e.r);
    }
    if (this.enemies.some((e) => e.dead)) {
      this.enemies = this.enemies.filter((e) => !e.dead);
    }
  }

  private updateImp(e: Enemy, dt: number, dist: number, ux: number, uy: number): void {
    if (e.state === 'chase') {
      e.cooldown -= dt;
      const wob = Math.sin(e.anim * 5 + e.id) * 0.45;
      this.moveEnemy(e, ux - uy * wob, uy + ux * wob, e.speed, dt);
      if (dist < 25 && e.cooldown <= 0) {
        e.state = 'windup';
        e.stateT = 0.22;
        e.stateDur = 0.22;
        e.fx = ux;
        e.fy = uy;
        this.warnSound();
      }
    } else if (e.state === 'windup') {
      e.stateT -= dt;
      if (e.stateT <= 0) {
        e.state = 'attack';
        e.stateT = 0.15;
        e.stateDur = 0.15;
        e.volley = 0;
      }
    } else if (e.state === 'attack') {
      e.stateT -= dt;
      e.x += e.fx * 225 * dt;
      e.y += e.fy * 225 * dt;
      if (e.volley === 0 && dist < 15) {
        e.volley = 1;
        this.hurtPlayer(ENEMY_DEFS.imp.dmg, e.x, e.y);
      }
      if (e.stateT <= 0) {
        e.state = 'recover';
        e.stateT = 0.3;
        e.cooldown = 0.25;
      }
    } else if (e.state === 'recover') {
      e.stateT -= dt;
      if (e.stateT <= 0) e.state = 'chase';
    }
  }

  private updateBone(e: Enemy, dt: number, dist: number, ux: number, uy: number): void {
    if (e.state === 'chase') {
      e.cooldown -= dt;
      if (dist > 30) this.moveEnemy(e, ux, uy, e.speed, dt);
      else {
        e.fx = ux;
        e.fy = uy;
      }
      if (dist < 38 && e.cooldown <= 0) {
        e.state = 'windup';
        e.stateT = 0.38;
        e.stateDur = 0.38;
        e.fx = ux;
        e.fy = uy;
        this.warnSound();
      }
    } else if (e.state === 'windup') {
      e.stateT -= dt;
      if (e.stateT <= 0) {
        e.state = 'recover';
        e.stateT = 0.5;
        e.cooldown = 0.15;
        this.boneStrike(e);
      }
    } else if (e.state === 'recover') {
      e.stateT -= dt;
      e.cooldown -= dt;
      if (e.stateT <= 0) e.state = 'chase';
    }
  }

  private boneStrike(e: Enemy): void {
    // Step into the cut before checking the hit, like a real sword swing.
    e.x += e.fx * 12;
    e.y += e.fy * 12;
    const p = this.player;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 0.001;
    const ang = Math.atan2(e.fy, e.fx);
    this.slashes.push({
      x: e.x,
      y: e.y - 2,
      angle: ang,
      arc: 2.1,
      t: 0,
      dur: 0.22,
      range: 46,
      color: '#ff6a4a',
    });
    this.audio.swing(1);
    if (d < 46 && Math.abs(angleDelta(Math.atan2(dy, dx), ang)) < 1.05) {
      this.hurtPlayer(ENEMY_DEFS.bone.dmg, e.x, e.y);
    }
  }

  private updateShaman(e: Enemy, dt: number, dist: number, ux: number, uy: number): void {
    if (e.state === 'chase') {
      e.cooldown -= dt;
      let mx = 0;
      let my = 0;
      if (dist < 66) {
        mx = -ux;
        my = -uy;
      } else if (dist > 108) {
        mx = ux;
        my = uy;
      } else {
        const s = Math.sin(e.anim * 0.9 + e.id) * 0.8;
        mx = -uy * s;
        my = ux * s;
      }
      if (dist < 22) {
        mx -= ux * 1.4;
        my -= uy * 1.4;
      }
      if (Math.abs(mx) + Math.abs(my) > 0.01) this.moveEnemy(e, mx, my, e.speed, dt);
      else {
        e.fx = ux;
        e.fy = uy;
      }
      if (e.cooldown <= 0 && dist < 190) {
        e.state = 'windup';
        e.stateT = 0.5;
        e.stateDur = 0.5;
        e.fx = ux;
        e.fy = uy;
        this.warnSound();
      }
    } else if (e.state === 'windup') {
      e.stateT -= dt;
      if (e.stateT <= 0) {
        e.state = 'chase';
        e.cooldown = rand(1.25, 1.75);
        this.fireOrb(e.x + e.fx * 6, e.y - 6 + e.fy * 2, e.fx, e.fy, 66, ENEMY_DEFS.shaman.dmg, 'orb');
        this.audio.cast();
      }
    }
  }

  private updateBrute(e: Enemy, dt: number, dist: number, ux: number, uy: number): void {
    if (e.state === 'chase') {
      e.cooldown -= dt;
      if (dist > 34) this.moveEnemy(e, ux, uy, e.speed, dt);
      else {
        e.fx = ux;
        e.fy = uy;
      }
      if (dist < 48 && e.cooldown <= 0) {
        e.state = 'windup';
        e.stateT = 0.68;
        e.stateDur = 0.68;
        e.volley = 0;
        this.warnSound();
      }
    } else if (e.state === 'windup') {
      e.stateT -= dt;
      if (e.stateT <= 0) {
        e.state = 'recover';
        e.stateT = 0.85;
        e.cooldown = 0.2;
        const d = Math.hypot(this.player.x - e.x, this.player.y - e.y);
        this.audio.slam();
        this.addShake(0.42);
        this.zoom = Math.min(0.05, this.zoom + 0.02);
        this.spawnShockwave(e.x, e.y + e.r * 0.5, 48, '#ff8a3a');
        this.hitstop = Math.max(this.hitstop, 0.03);
        if (d < 48) this.hurtPlayer(ENEMY_DEFS.brute.dmg, e.x, e.y);
      }
    } else if (e.state === 'recover') {
      e.stateT -= dt;
      e.cooldown -= dt;
      if (e.stateT <= 0) e.state = 'chase';
    }
  }

  private updateBoss(e: Enemy, dt: number, dist: number, ux: number, uy: number): void {
    if (!e.enraged && e.hp <= e.maxHp * 0.6) {
      e.enraged = true;
      e.speed = 46;
      this.audio.bossRoar();
      this.addShake(0.55);
      this.zoom = Math.min(0.05, this.zoom + 0.03);
      this.flashWhite = Math.max(this.flashWhite, 0.18);
      this.cb.onBanner('군주 폭주', '잿불이 타오른다', 'boss');
      this.spawnShockwave(e.x, e.y + e.r * 0.5, 62, '#ff5a3a');
      e.kx = 0;
      e.ky = 0;
      this.cb.onHaptic(25);
    }
    const rate = e.enraged ? 1.45 : 1;

    if (e.state === 'chase') {
      e.cooldown -= dt;
      if (dist > 52) this.moveEnemy(e, ux, uy, e.speed, dt);
      else {
        e.fx = ux;
        e.fy = uy;
      }
      if (e.cooldown <= 0) {
        const adds = this.enemies.filter((o) => o.kind === 'imp' && !o.dead).length;
        const r = Math.random();
        let pat: BossPattern;
        if (dist < 60 && r < 0.45) pat = 'slam';
        else if (adds < (e.enraged ? 3 : 2) && r > 0.8) pat = 'summon';
        else if (dist > 80 && r < 0.75) pat = 'dash';
        else pat = r < 0.5 ? 'fan' : 'dash';

        e.pattern = pat;
        if (pat === 'summon') {
          this.summonAdds(e, e.enraged ? 3 : 2);
          e.cooldown = 0.7 / rate;
        } else {
          e.state = 'windup';
          e.fx = ux;
          e.fy = uy;
          e.stateT = pat === 'dash' ? 0.52 : pat === 'fan' ? 0.62 : 0.58;
          e.stateDur = e.stateT;
          e.volley = 0;
          e.kx = 0;
          e.ky = 0;
          this.warnSound();
        }
      }
    } else if (e.state === 'windup') {
      e.stateT -= dt;
      if (e.stateT <= 0) {
        if (e.pattern === 'dash') {
          e.state = 'dash';
          e.stateT = 0.34;
          e.stateDur = 0.34;
          e.volley = 0;
          this.audio.dash();
        } else if (e.pattern === 'fan') {
          const n = e.enraged ? 7 : 5;
          const spread = e.enraged ? 1.5 : 1.05;
          const base = Math.atan2(e.fy, e.fx);
          for (let i = 0; i < n; i++) {
            const ang = base - spread / 2 + spread * (i / (n - 1));
            this.fireOrb(
              e.x + Math.cos(ang) * 14,
              e.y - 8 + Math.sin(ang) * 10,
              Math.cos(ang),
              Math.sin(ang),
              62,
              12,
              'boss',
            );
          }
          this.audio.cast();
          this.addShake(0.15);
          e.state = 'recover';
          e.stateT = 0.36;
          e.cooldown = 0.82 / rate;
        } else {
          const R = 60;
          this.audio.slam();
          this.addShake(0.62);
          this.zoom = Math.min(0.05, this.zoom + 0.03);
          this.spawnShockwave(e.x, e.y + e.r * 0.45, R, '#ff7a3a');
          this.spawnShockwave(e.x, e.y + e.r * 0.45, R * 0.7, '#ffd166');
          this.hitstop = Math.max(this.hitstop, 0.04);
          if (dist < R + 8) this.hurtPlayer(26, e.x, e.y);
          e.state = 'recover';
          e.stateT = 0.72;
          e.cooldown = 0.88 / rate;
        }
      }
    } else if (e.state === 'dash') {
      e.stateT -= dt;
      const sp = 285 + (e.enraged ? 35 : 0);
      e.x += e.fx * sp * dt;
      e.y += e.fy * sp * dt;
      if (e.volley === 0 && dist < e.r + 10) {
        e.volley = 1;
        this.hurtPlayer(22, e.x - e.fx * 10, e.y - e.fy * 10);
      }
      if (Math.random() < 0.65) {
        this.particles.push({
          kind: 'mote',
          x: e.x + rand(-7, 7),
          y: e.y + rand(-5, 7),
          vx: rand(-16, 16),
          vy: rand(-34, -8),
          life: rand(0.25, 0.45),
          maxLife: 0.45,
          size: Math.random() < 0.5 ? 2 : 1,
          color: e.enraged ? '#ffb347' : '#ff7a2f',
          grav: -10,
          drag: 0.25,
          stretch: false,
        });
      }
      const f = this.floor;
      const atWall =
        e.x <= f.x + e.r + 3 ||
        e.x >= f.x + f.w - e.r - 3 ||
        e.y <= f.y + e.r + 3 ||
        e.y >= f.y + f.h - e.r - 3;
      if (atWall) {
        this.addShake(0.25);
        this.spawnShockwave(e.x, e.y + e.r * 0.5, 34, '#ffb347');
        this.spawnDust(e.x, e.y + 6, 8, '#8a6a7a');
        e.stateT = 0;
      }
      if (e.stateT <= 0) {
        e.state = 'recover';
        e.stateT = 0.5;
        e.cooldown = 0.9 / rate;
        e.kx = 0;
        e.ky = 0;
      }
    } else if (e.state === 'recover') {
      e.stateT -= dt;
      if (e.stateT <= 0) e.state = 'chase';
    } else if (e.state === 'attack') {
      e.state = 'chase';
    }
  }

  private summonAdds(boss: Enemy, want: number): void {
    const live = this.enemies.filter((o) => o.kind === 'imp' && !o.dead).length;
    const count = Math.max(0, want - live);
    if (count <= 0) return;
    this.warnSound();
    for (let i = 0; i < count; i++) {
      this.spawnEnemy('imp');
    }
    this.rings.push({
      x: boss.x,
      y: boss.y + boss.r * 0.5,
      r0: 12,
      r1: 70,
      life: 0.36,
      maxLife: 0.36,
      color: '#c9443c',
      segments: 24,
      size: 2,
      squash: 0.58,
      rotSpeed: 1.2,
      rot: 0,
    });
  }

  private fireOrb(
    x: number,
    y: number,
    dx: number,
    dy: number,
    speed: number,
    dmg: number,
    kind: 'orb' | 'boss',
  ): void {
    const l = Math.hypot(dx, dy) || 1;
    this.projectiles.push({
      x,
      y,
      vx: (dx / l) * speed,
      vy: (dy / l) * speed,
      r: kind === 'boss' ? 5 : 4,
      life: 5.5,
      dmg,
      kind,
      spin: rand(0, TAU),
      dead: false,
    });
  }

  private updateProjectiles(dt: number): void {
    const p = this.player;
    const f = this.floor;
    for (const orb of this.projectiles) {
      if (orb.dead) continue;
      orb.x += orb.vx * dt;
      orb.y += orb.vy * dt;
      orb.spin += dt * 9;
      orb.life -= dt;
      if (
        orb.life <= 0 ||
        orb.x < f.x - 8 ||
        orb.x > f.x + f.w + 8 ||
        orb.y < f.y - 12 ||
        orb.y > f.y + f.h + 8
      ) {
        orb.dead = true;
        continue;
      }
      if (Math.random() < dt * 34) {
        this.particles.push({
          kind: 'mote',
          x: orb.x + rand(-2, 2),
          y: orb.y + rand(-2, 2),
          vx: rand(-8, 8) - orb.vx * 0.08,
          vy: rand(-14, 2) - orb.vy * 0.08,
          life: rand(0.18, 0.34),
          maxLife: 0.34,
          size: 1,
          color: orb.kind === 'boss' ? '#ff9b45' : '#ff6a80',
          grav: -6,
          drag: 0.3,
          stretch: false,
        });
      }
      const d = Math.hypot(p.x - orb.x, p.y - orb.y);
      if (d < orb.r + 6 && p.iframes <= 0 && p.hurtIframes <= 0 && !p.dead) {
        orb.dead = true;
        this.spawnHitSparks(orb.x, orb.y, orb.vx > 0 ? 1 : -1, 0, false, false);
        this.hurtPlayer(orb.dmg, orb.x, orb.y);
      }
    }
    if (this.projectiles.some((o) => o.dead)) {
      this.projectiles = this.projectiles.filter((o) => !o.dead);
    }
  }

  private dropShards(x: number, y: number, value: number, big = false): void {
    let left = Math.round(value);
    if (left <= 0) return;
    const f = this.floor;
    while (left > 0) {
      const v = Math.min(left, 3);
      left -= v;
      const a = rand(0, TAU);
      const dist = big ? rand(4, 24) : rand(2, 9);
      this.pickups.push({
        kind: 'shard',
        value: v,
        x: clamp(x + Math.cos(a) * dist, f.x + 6, f.x + f.w - 6),
        y: clamp(y + Math.sin(a) * dist * 0.6, f.y + 6, f.y + f.h - 6),
        vx: Math.cos(a) * rand(18, big ? 70 : 40),
        vy: Math.sin(a) * rand(10, 34) - rand(8, 22),
        t: 0,
        life: 20,
        heal: 0,
        dead: false,
      });
    }
  }

  private updatePickups(dt: number): void {
    const p = this.player;
    for (const pk of this.pickups) {
      if (pk.dead) continue;
      pk.t += dt;
      pk.life -= dt;
      if (pk.life <= 0) {
        pk.dead = true;
        continue;
      }
      const isShard = pk.kind === 'shard';
      const dx = p.x - pk.x;
      const dy = p.y - pk.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const pullR = isShard ? 82 : 38;
      if (!p.dead && d < pullR) {
        const pull = isShard ? 640 : 300;
        pk.vx += (dx / d) * pull * dt;
        pk.vy += (dy / d) * pull * dt;
        const sp = Math.hypot(pk.vx, pk.vy);
        const maxSp = isShard ? 250 : 190;
        if (sp > maxSp) {
          pk.vx = (pk.vx / sp) * maxSp;
          pk.vy = (pk.vy / sp) * maxSp;
        }
      } else {
        const damp = Math.pow(isShard ? 0.12 : 0.02, dt);
        pk.vx *= damp;
        pk.vy *= damp;
      }
      pk.x += pk.vx * dt;
      pk.y += pk.vy * dt;
      this.clampToFloor(pk, 4);

      if (isShard) {
        if (d < 10 && !p.dead) {
          pk.dead = true;
          this.runEmbers += pk.value;
          this.floaters.push({
            x: p.x + rand(-5, 5),
            y: p.y - 20,
            vy: -30,
            life: 0.5,
            maxLife: 0.5,
            text: `◆+${pk.value}`,
            color: '#ffd166',
            size: 9,
          });
          this.audio.coin();
          for (let i = 0; i < 4; i++) {
            const a = rand(0, TAU);
            this.particles.push({
              kind: 'mote',
              x: pk.x,
              y: pk.y,
              vx: Math.cos(a) * rand(18, 46),
              vy: Math.sin(a) * rand(18, 46) - 16,
              life: rand(0.18, 0.34),
              maxLife: 0.34,
              size: 2,
              color: i % 2 === 0 ? '#ffd166' : '#fff1b8',
              grav: -20,
              drag: 0.2,
              stretch: false,
            });
          }
        }
        continue;
      }

      if (d < 11 && p.hp < p.maxHp && !p.dead) {
        const before = p.hp;
        p.hp = Math.min(p.maxHp, p.hp + pk.heal);
        const healed = Math.round(p.hp - before);
        pk.dead = true;
        if (healed > 0) {
          this.floaters.push({
            x: p.x + rand(-4, 4),
            y: p.y - 18,
            vy: -26,
            life: 0.6,
            maxLife: 0.6,
            text: `+${healed}`,
            color: '#8ff2a5',
            size: 11,
          });
        }
        this.audio.pickup();
        for (let i = 0; i < 8; i++) {
          const a = rand(0, TAU);
          this.particles.push({
            kind: 'mote',
            x: pk.x,
            y: pk.y,
            vx: Math.cos(a) * rand(20, 70),
            vy: Math.sin(a) * rand(20, 70) - 20,
            life: rand(0.25, 0.5),
            maxLife: 0.5,
            size: 2,
            color: i % 2 === 0 ? '#8ff2a5' : '#fff1b8',
            grav: -20,
            drag: 0.2,
            stretch: false,
          });
        }
      }
    }
    if (this.pickups.some((pk) => pk.dead)) {
      this.pickups = this.pickups.filter((pk) => !pk.dead);
    }
  }

  private updateFx(dt: number): void {
    for (const pt of this.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += pt.grav * dt;
      pt.vx *= Math.pow(pt.drag, dt);
      pt.vy *= Math.pow(pt.drag, dt);
    }
    if (this.particles.some((pt) => pt.life <= 0)) {
      this.particles = this.particles.filter((pt) => pt.life > 0);
    }
    if (this.particles.length > 520) this.particles.splice(0, this.particles.length - 520);

    for (const r of this.rings) {
      r.life -= dt;
      r.rot += r.rotSpeed * dt;
    }
    if (this.rings.some((r) => r.life <= 0)) this.rings = this.rings.filter((r) => r.life > 0);

    for (const s of this.stars) s.life -= dt;
    if (this.stars.some((s) => s.life <= 0)) this.stars = this.stars.filter((s) => s.life > 0);

    for (const f of this.floaters) {
      f.life -= dt;
      f.y += f.vy * dt;
      f.vy *= Math.pow(0.16, dt);
    }
    if (this.floaters.some((f) => f.life <= 0)) this.floaters = this.floaters.filter((f) => f.life > 0);

    for (const s of this.slashes) s.t += dt;
    if (this.slashes.some((s) => s.t >= s.dur)) this.slashes = this.slashes.filter((s) => s.t < s.dur);

    for (const a of this.afterimages) a.life -= dt;
    if (this.afterimages.some((a) => a.life <= 0)) {
      this.afterimages = this.afterimages.filter((a) => a.life > 0);
    }
  }

  // =========================================================================
  // RENDERING
  // =========================================================================

  private render(): void {
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#07060d';
    ctx.fillRect(0, 0, W, H);

    const sh = this.shake * this.shake;
    const sx = sh > 0.0002 ? Math.round((Math.random() * 2 - 1) * sh * 6) : 0;
    const sy = sh > 0.0002 ? Math.round((Math.random() * 2 - 1) * sh * 6) : 0;
    // Pixel snap: the camera shifts only on whole logical pixels and no
    // fractional zoom is applied, so sprite and tile edges stay on the grid.
    const camX = Math.round(this.camX);
    const camY = Math.round(this.camY);
    ctx.save();
    ctx.translate(sx - camX, sy - camY);
    ctx.imageSmoothingEnabled = false;

    ctx.drawImage(this.bg.canvas, 0, 0);

    this.drawRunePulse(ctx);
    this.drawTelegraphs(ctx);
    this.drawAfterimages(ctx);
    this.drawPickups(ctx);

    // Y-sort the player and all enemies so they overlap naturally.
    const order: Array<{ y: number; e: Enemy | null }> = [];
    for (const e of this.enemies) if (!e.dead) order.push({ y: e.y, e });
    order.push({ y: this.player.y, e: null });
    order.sort((a, b) => a.y - b.y);
    for (const item of order) {
      if (item.e) this.drawEnemy(ctx, item.e);
      else this.drawPlayer(ctx);
    }

    this.drawSlashes(ctx);
    this.drawProjectiles(ctx);
    this.drawRings(ctx);
    this.drawParticles(ctx);
    this.drawStars(ctx);
    this.drawFloaters(ctx);
    this.drawAmbient(ctx);

    ctx.restore();

    if (this.flashWhite > 0.003) {
      ctx.fillStyle = `rgba(255,244,224,${Math.min(0.55, this.flashWhite)})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  private drawRunePulse(ctx: CanvasRenderingContext2D): void {
    const { x, y, r } = this.bg.rune;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pulse = 0.5 + 0.5 * Math.sin(this.globalT * 1.6);
    const playing = this._state === 'playing' || this._state === 'paused' || this._state === 'upgrade';
    const a = 0.045 + 0.035 * pulse + (playing ? 0.03 : 0);
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r * 1.8);
    const th = this.bg.theme;
    grad.addColorStop(0, `rgba(${th.pulseA},${a})`);
    grad.addColorStop(0.5, `rgba(${th.pulseB},${a * 0.35})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - r * 2, y - r * 2 * 0.6, r * 4, r * 4 * 0.6);
    ctx.restore();
  }

  private drawAmbient(ctx: CanvasRenderingContext2D): void {
    drawTorches(ctx, this.bg, this.globalT);
    // floating embers, additive so they glow against the dark floor
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const em of this.embers) {
      const a = 0.32 + 0.34 * (0.5 + 0.5 * Math.sin(em.phase * 1.7));
      ctx.globalAlpha = a;
      ctx.fillStyle = em.size === 2 ? this.bg.theme.emberA : this.bg.theme.emberB;
      const x = Math.round(em.x);
      const y = Math.round(em.y);
      ctx.fillRect(x, y, em.size, em.size);
    }
    ctx.restore();
  }

  // ----- floor telegraphs -----

  private laneLength(x: number, y: number, dx: number, dy: number, r: number): number {
    const f = this.floor;
    let t = 10000;
    if (dx > 0.0001) t = Math.min(t, (f.x + f.w - r - x) / dx);
    else if (dx < -0.0001) t = Math.min(t, (f.x + r - x) / dx);
    if (dy > 0.0001) t = Math.min(t, (f.y + f.h - r - y) / dy);
    else if (dy < -0.0001) t = Math.min(t, (f.y + r - y) / dy);
    return Math.max(0, t);
  }

  private drawTelegraphs(ctx: CanvasRenderingContext2D): void {
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.state === 'spawn') {
        this.drawSpawnRune(ctx, e);
        continue;
      }
      if ((e.kind === 'boss' || e.kind === 'miniboss') && e.state === 'dash') continue;
      if (e.state !== 'windup') continue;
      const pr = 1 - clamp(e.stateT / Math.max(0.001, e.stateDur), 0, 1);
      const pulse = 0.5 + 0.5 * Math.sin(this.globalT * 24);
      const ang = Math.atan2(e.fy, e.fx);

      if (e.kind === 'imp') {
        const len = Math.min(32, this.laneLength(e.x, e.y, e.fx, e.fy, e.r));
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(ang);
        ctx.fillStyle = `rgba(255,90,60,${0.1 + 0.16 * pr + 0.05 * pulse})`;
        ctx.fillRect(4, -5, len, 10);
        ctx.fillStyle = `rgba(255,170,110,${0.35 + 0.35 * pr})`;
        ctx.fillRect(len, -5, 2, 10);
        ctx.restore();
      } else       if (e.kind === 'bone') {
        const R = 46;
        ctx.save();
        ctx.fillStyle = `rgba(255,70,60,${0.07 + 0.1 * pr + 0.03 * pulse})`;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.ellipse(e.x, e.y, R, R * 0.66, 0, ang - 1.05, ang + 1.05);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = `rgba(255,150,100,${0.35 + 0.4 * pr})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(e.x, e.y, R * (0.35 + 0.65 * pr), R * 0.66 * (0.35 + 0.65 * pr), 0, ang - 1.05, ang + 1.05);
        ctx.stroke();
        ctx.restore();
      } else if (e.kind === 'shaman') {
        ctx.save();
        ctx.fillStyle = `rgba(255,110,80,${0.22 + 0.28 * pr + 0.12 * pulse})`;
        for (let d = 10; d < 120; d += 9) {
          ctx.fillRect(Math.round(e.x + e.fx * d) - 1, Math.round(e.y - 4 + e.fy * d) - 1, 2, 2);
        }
        ctx.restore();
      } else if (e.kind === 'brute') {
        const R = 48;
        ctx.save();
        ctx.fillStyle = `rgba(255,80,50,${0.08 + 0.09 * pr + 0.03 * pulse})`;
        ctx.beginPath();
        ctx.ellipse(e.x, e.y + e.r * 0.5, R, R * 0.6, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = `rgba(255,160,95,${0.5 + 0.35 * pr})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(e.x, e.y + e.r * 0.5, R, R * 0.6, 0, 0, TAU);
        ctx.stroke();
        const rr = R * (0.3 + 0.7 * pr);
        ctx.strokeStyle = 'rgba(255,224,150,0.65)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(e.x, e.y + e.r * 0.5, rr, rr * 0.6, 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      } else if (e.kind === 'boss' || e.kind === 'miniboss') {
        ctx.save();
        if (e.pattern === 'dash') {
          const len = Math.min(98, this.laneLength(e.x, e.y, e.fx, e.fy, e.r));
          ctx.translate(e.x, e.y);
          ctx.rotate(ang);
          const grad = ctx.createLinearGradient(0, 0, len, 0);
          grad.addColorStop(0, `rgba(255,70,50,${0.12 + 0.1 * pr})`);
          grad.addColorStop(1, `rgba(255,120,60,${0.26 + 0.2 * pr + 0.06 * pulse})`);
          ctx.fillStyle = grad;
          ctx.fillRect(8, -16, len, 32);
          ctx.fillStyle = `rgba(255,170,110,${0.45 + 0.35 * pr})`;
          ctx.fillRect(8, -17, len, 2);
          ctx.fillRect(8, 15, len, 2);
          ctx.fillRect(len + 6, -17, 3, 34);
          // passing arrow marks
          for (let d = 20; d < len; d += 22) ctx.fillRect(d, -3, 3, 6);
        } else if (e.pattern === 'fan') {
          const spread = e.enraged ? 1.5 : 1.05;
          const R = 130;
          ctx.fillStyle = `rgba(255,80,50,${0.05 + 0.07 * pr})`;
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.ellipse(e.x, e.y, R, R * 0.66, 0, ang - spread / 2, ang + spread / 2);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = `rgba(255,150,100,${0.3 + 0.3 * pr})`;
          ctx.lineWidth = 1;
          const n = e.enraged ? 7 : 5;
          for (let i = 0; i < n; i++) {
            const a = ang - spread / 2 + (spread * i) / (n - 1);
            ctx.beginPath();
            ctx.moveTo(e.x + Math.cos(a) * 14, e.y + Math.sin(a) * 14 * 0.7);
            ctx.lineTo(e.x + Math.cos(a) * 120, e.y + Math.sin(a) * 120 * 0.7);
            ctx.stroke();
          }
        } else {
          const R = 60;
          ctx.fillStyle = `rgba(255,80,50,${0.1 + 0.1 * pr + 0.03 * pulse})`;
          ctx.beginPath();
          ctx.ellipse(e.x, e.y + 5, R, R * 0.6, 0, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = `rgba(255,165,100,${0.55 + 0.35 * pr})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.ellipse(e.x, e.y + 5, R, R * 0.6, 0, 0, TAU);
          ctx.stroke();
          const rr = R * (0.25 + 0.75 * pr);
          ctx.strokeStyle = 'rgba(255,224,150,0.7)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(e.x, e.y + 5, rr, rr * 0.6, 0, 0, TAU);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  private drawSpawnRune(ctx: CanvasRenderingContext2D, e: Enemy): void {
    const k = 1 - clamp(e.spawnT / e.spawnDur, 0, 1);
    const boss = e.kind === 'boss';
    const baseR = e.r * 2.15 + (boss ? 12 : 0);
    const gy = e.y + e.r * 0.65;
    ctx.save();
    ctx.globalAlpha = 0.45 + 0.4 * k;
    ctx.fillStyle = 'rgba(8,4,12,0.5)';
    ctx.beginPath();
    ctx.ellipse(e.x, gy, baseR, baseR * 0.55, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    const color = boss ? '#ff5a3a' : e.kind === 'shaman' ? '#c98cff' : '#ff9b45';
    drawPixelRing(ctx, e.x, gy, baseR * (0.55 + 0.45 * k), color, 0.35 + 0.55 * k, {
      segments: boss ? 26 : 14,
      size: boss ? 3 : 2,
      squash: 0.55,
      rotation: k * 2.4,
    });
    drawPixelRing(ctx, e.x, gy, baseR * 0.6, '#ffd166', 0.25 + 0.5 * k * (0.6 + 0.4 * Math.sin(this.globalT * 18)), {
      segments: boss ? 16 : 9,
      size: 2,
      squash: 0.55,
      rotation: -k * 3.2,
    });
    if (boss) {
      drawPixelRing(ctx, e.x, gy, baseR * 1.2, '#ff7a2f', 0.3 + 0.35 * k, {
        segments: 30,
        size: 2,
        squash: 0.55,
        rotation: k * 1.4,
      });
    }
    // rising sparks
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < (boss ? 12 : 5); i++) {
      const ph = (this.globalT * (0.8 + (i % 3) * 0.2) + i * 0.37 + e.id * 0.2) % 1;
      const rx = baseR * (0.3 + 0.6 * ((i * 7) % 5) / 5);
      const x = Math.round(e.x + Math.cos(i * 2.1 + ph * 2) * rx);
      const y = Math.round(gy - ph * (boss ? 38 : 22));
      ctx.globalAlpha = (1 - ph) * (0.4 + 0.5 * k);
      ctx.fillStyle = i % 2 === 0 ? '#ffd166' : color;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.restore();
  }

  // ----- sprites & effects -----

  private drawEnemyShadow(ctx: CanvasRenderingContext2D, x: number, groundY: number, r: number): void {
    ctx.save();
    ctx.fillStyle = 'rgba(3,2,8,0.45)';
    ctx.beginPath();
    ctx.ellipse(Math.round(x), Math.round(groundY), r * 1.08, r * 0.36, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  private drawAfterimages(ctx: CanvasRenderingContext2D): void {
    for (const a of this.afterimages) {
      ctx.save();
      ctx.globalAlpha = clamp(a.life / a.maxLife, 0, 1) * 0.4;
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(Math.round(a.x), Math.round(a.y));
      if (a.flip) ctx.scale(-1, 1);
      blitSprite(ctx, this.charDef.sprite, 0, 0, 'ghost');
      ctx.restore();
    }
  }

  private drawPickups(ctx: CanvasRenderingContext2D): void {
    for (const pk of this.pickups) {
      if (pk.life < 4 && Math.floor(this.globalT * 10) % 2 === 0) continue;
      const bob = Math.round(Math.sin(pk.t * 4.5) * 1.6);
      const gy = pk.y + 7;
      if (pk.kind === 'shard') {
        const cx = Math.round(pk.x);
        const cy = gy + bob - 1;
        ctx.save();
        ctx.fillStyle = 'rgba(3,2,8,0.35)';
        ctx.beginPath();
        ctx.ellipse(cx, Math.round(pk.y + 8), 4, 1.4, 0, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        const glow = ctx.createRadialGradient(cx, cy - 3, 1, cx, cy - 3, 13);
        glow.addColorStop(0, 'rgba(255,190,90,0.34)');
        glow.addColorStop(1, 'rgba(255,150,50,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(cx - 14, cy - 17, 28, 28);
        ctx.restore();
        // Pixel ember shard.
        ctx.fillStyle = '#ff9b45';
        ctx.fillRect(cx - 1, cy - 5, 2, 8);
        ctx.fillRect(cx - 2, cy - 3, 4, 5);
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(cx - 1, cy - 4, 2, 5);
        ctx.fillRect(cx - 2, cy - 2, 1, 2);
        ctx.fillStyle = '#fff6d8';
        ctx.fillRect(cx - 1, cy - 3, 1, 2);
        if (pk.value >= 3) {
          ctx.fillStyle = '#fff1b8';
          ctx.fillRect(cx + 3, cy - 6, 1, 1);
          ctx.fillRect(cx - 5, cy - 1, 1, 1);
        }
        continue;
      }
      ctx.save();
      ctx.fillStyle = 'rgba(3,2,8,0.4)';
      ctx.beginPath();
      ctx.ellipse(Math.round(pk.x), Math.round(pk.y + 8), 5, 1.8, 0, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      const grad = ctx.createRadialGradient(Math.round(pk.x), gy - 5, 1, Math.round(pk.x), gy - 5, 17);
      grad.addColorStop(0, 'rgba(140,255,170,0.32)');
      grad.addColorStop(1, 'rgba(140,255,170,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(pk.x - 18, gy - 24, 36, 34);
      ctx.restore();
      blitSprite(ctx, 'heart', pk.x, gy + bob, 'base');
    }
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy): void {
    const groundY = e.y + e.r * 0.92;
    const spr = getSprite(e.sprite);

    if (e.state === 'spawn') {
      const k = 1 - clamp(e.spawnT / e.spawnDur, 0, 1);
      const a = clamp((k - 0.66) / 0.34, 0, 1);
      if (a <= 0) return;
      this.drawEnemyShadow(ctx, e.x, groundY, e.r);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(0, Math.round((1 - a) * 12));
      const fl = Math.floor(this.globalT * 26) % 2 === 0;
      ctx.translate(Math.round(e.x), Math.round(groundY));
      blitSprite(ctx, e.sprite, 0, 0, fl ? 'flash' : 'base');
      ctx.restore();
      return;
    }

    this.drawEnemyShadow(ctx, e.x, groundY, e.r);

    let tilt = e.hitTilt;
    let ox = 0;
    let oy = 0;
    if (e.kind === 'shaman') oy = Math.round(Math.sin(e.anim * 2.6 + e.id) * 1.4) - 1;
    else if (e.kind === 'imp') oy = e.state === 'chase' ? -Math.round(Math.abs(Math.sin(e.anim * 11 + e.id)) * 1.4) : 0;
    else if (e.kind === 'boss' || e.kind === 'miniboss') oy = Math.round(Math.sin(e.anim * 2.1) * 1);
    else if (e.kind === 'brute') oy = e.state === 'chase' ? -Math.round(Math.abs(Math.sin(e.anim * 5)) * 0.9) : 0;

    if (e.state === 'windup') {
      const pr = 1 - clamp(e.stateT / Math.max(0.001, e.stateDur), 0, 1);
      ox = Math.round((Math.random() * 2 - 1) * pr);
      if (e.kind === 'imp' || e.kind === 'bone') tilt -= (e.fx >= 0 ? 1 : -1) * 0.12 * pr;
      if (e.kind === 'brute' || e.kind === 'boss' || e.kind === 'miniboss') oy -= Math.round(pr * 2);
    } else if (e.state === 'dash') {
      tilt = (e.fx >= 0 ? 1 : -1) * 0.2;
    } else if (e.kind === 'bone' && e.state === 'recover' && e.stateT > 0.45) {
      tilt = (e.fx >= 0 ? 1 : -1) * 0.14;
    }

    const flashing =
      e.flash > 0 ||
      (e.state === 'windup' && e.stateT < 0.13 && Math.floor(this.globalT * 28) % 2 === 0);

    // Enraged boss aura
    if ((e.kind === 'boss' || e.kind === 'miniboss') && e.enraged) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const a = 0.1 + 0.05 * Math.sin(this.globalT * 9);
      const grad = ctx.createRadialGradient(e.x, groundY - 14, 2, e.x, groundY - 14, 30);
      grad.addColorStop(0, `rgba(255,90,40,${a * 1.6})`);
      grad.addColorStop(1, 'rgba(255,90,40,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(e.x - 32, groundY - 46, 64, 64);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(Math.round(e.x) + ox, Math.round(groundY) + oy);
    if (tilt !== 0) ctx.rotate(tilt);
    blitSprite(ctx, e.sprite, 0, 0, flashing ? 'flash' : 'base');
    ctx.restore();

    // Shaman charge orb in hand.
    if (e.kind === 'shaman') {
      const charging = e.state === 'windup';
      const pr = charging ? 1 - clamp(e.stateT / Math.max(0.001, e.stateDur), 0, 1) : 0;
      const px = Math.round(e.x + (e.fx >= 0 ? 8 : -8));
      const py = Math.round(groundY - 15 + Math.sin(e.anim * 5) * 1);
      const s = charging ? 2 + Math.round(pr * 2) : 1;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,140,70,${charging ? 0.25 + 0.25 * pr : 0.18})`;
      ctx.fillRect(px - s - 2, py - s - 2, s * 2 + 4, s * 2 + 4);
      ctx.restore();
      ctx.fillStyle = '#ff7a2f';
      ctx.fillRect(px - s, py - s, s * 2, s * 2);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(px - s + 1, py - s + 1, s, s);
      if (charging && Math.floor(this.globalT * 24) % 2 === 0) {
        ctx.fillStyle = '#fff6dc';
        ctx.fillRect(px - 1, py - 1, 2, 2);
      }
    }

    // Small HP bar for damaged non-boss enemies.
    if (e.kind !== 'boss' && e.kind !== 'miniboss' && e.hp < e.maxHp) {
      const w = e.kind === 'brute' ? 24 : 16;
      const x0 = Math.round(e.x - w / 2);
      const y0 = Math.round(groundY + oy - spr.h - 5);
      ctx.fillStyle = 'rgba(9,7,16,0.86)';
      ctx.fillRect(x0 - 1, y0 - 1, w + 2, 4);
      ctx.fillStyle = '#ffb347';
      ctx.fillRect(x0, y0, Math.max(1, Math.round((w * Math.max(0, e.hp)) / e.maxHp)), 2);
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    const groundY = p.y + 8;

    // Player marker ring so the hero is always easy to find.
    drawPixelRing(ctx, p.x, groundY, 11, this.charDef.accent, 0.32, {
      segments: 8,
      size: 1,
      squash: 0.45,
      rotation: this.globalT * 0.5,
    });

    if (p.dead) {
      this.drawEnemyShadow(ctx, p.x, groundY, 6);
      return;
    }
    this.drawEnemyShadow(ctx, p.x, groundY, 6);

    const blink =
      p.hurtIframes > 0 && p.hurtIframes < 0.66 && p.dashT <= 0 && Math.floor(this.globalT * 26) % 2 === 0;

    if (!blink) {
      let tilt = 0;
      let oy = 0;
      let ox = 0;
      const sign = p.facingX < 0 ? -1 : 1;
      if (p.attack) {
        const pr = clamp(p.attack.t / p.attack.dur, 0, 1);
        const k = Math.sin(Math.min(1, pr * 2.2) * Math.PI);
        if (p.attack.stage === 0) tilt = sign * 0.14 * k;
        else if (p.attack.stage === 1) tilt = -sign * 0.14 * k;
        else tilt = sign * 0.16 * Math.sin(Math.min(1, pr * 1.8) * Math.PI);
        ox = Math.round(-sign * 1 * Math.sin(Math.min(1, pr * 2) * Math.PI));
      } else if (p.dashT > 0) {
        tilt = sign * 0.24;
      } else if (p.moving) {
        oy = -Math.round(Math.abs(Math.sin(p.runT * 11)) * 1.3);
        tilt = (p.mvx >= 0 ? 1 : -1) * 0.05;
      }

      ctx.save();
      ctx.translate(Math.round(p.x) + ox, Math.round(groundY) + oy);
      if (tilt !== 0) ctx.rotate(tilt);
      if (p.facingX < 0) ctx.scale(-1, 1);
      blitSprite(ctx, this.charDef.sprite, 0, 0, p.hurtFlash > 0 ? 'flash' : 'base');
      ctx.restore();
    }

    this.drawPlayerSword(ctx);
  }

  private drawPlayerSword(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    const flip = p.facingX < 0;
    const reachLvl = this.upgrades.reach;
    const restLen = this.charDef.bladeRest * (1 + reachLvl * 0.05);
    const faceAng = Math.atan2(p.facingY, p.facingX);

    if (p.attack) {
      const a = p.attack;
      const def = ATTACKS[a.stage];
      const pr = clamp(a.t / a.dur, 0, 1);
      const sRaw = clamp((pr - SWEEP_START) / SWEEP_SPAN, 0, 1);
      const s = easeOutCubic(sRaw);
      const offStart = a.stage === 0 ? -1.95 : a.stage === 1 ? 1.55 : -Math.PI;
      const offEnd = a.stage === 0 ? 1.55 : a.stage === 1 ? -1.95 : Math.PI;
      const curOff = offStart + (offEnd - offStart) * s;
      const ang = a.angle + curOff;

      // Slash trail (five brightening wedges + a hot leading edge).
      if (pr > SWEEP_START && pr < 0.72) {
        const fade = pr > 0.62 ? clamp(1 - (pr - 0.62) / 0.1, 0, 1) : 1;
        const trailStart = Math.max(0, s - 0.44);
        const startOff = offStart + (offEnd - offStart) * trailStart;
        const R = def.range * this.stats.range * 0.84 + (a.stage === 2 ? 9 : 5);
        this.drawSwingArc(ctx, p.x, p.y - 1, a.angle, startOff, curOff, R, a.stage === 2 ? 0.46 : 0.64, fade);
      }

      // Blade pivots around the body during the sweep.
      const inner = 5;
      const bladeLen = this.charDef.bladeLen * (1 + reachLvl * 0.04);
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      this.drawBlade(ctx, p.x + dx * inner, p.y - 1 + dy * inner, dx, dy, bladeLen, true);
      return;
    }

    // Resting pose: blade angled down toward the facing side.
    let ang = faceAng + (flip ? -0.95 : 0.95);
    if (p.dashT > 0) ang = faceAng - (flip ? -1.35 : 1.35);
    const bx = p.x + (flip ? -4 : 4);
    const by = p.y - 2 + (p.moving ? Math.sin(p.runT * 11) * 0.6 : 0);
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    this.drawBlade(ctx, bx, by, dx, dy, restLen, false);
  }

  private drawBlade(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    dx: number,
    dy: number,
    len: number,
    hot: boolean,
  ): void {
    const xa = Math.round(x0);
    const ya = Math.round(y0);
    const xb = Math.round(x0 + dx * len);
    const yb = Math.round(y0 + dy * len);
    const px = -dy;
    const py = dx;
    ctx.save();
    ctx.lineCap = 'square';
    if (hot) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = hexToRgba(this.charDef.blade, 0.24);
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(xa, ya);
      ctx.lineTo(xb, yb);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.strokeStyle = '#160f20';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(xa, ya);
    ctx.lineTo(xb, yb);
    ctx.stroke();
    ctx.strokeStyle = this.charDef.blade;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(xa, ya);
    ctx.lineTo(xb, yb);
    ctx.stroke();
    ctx.strokeStyle = hot ? this.charDef.bladeHot : '#e9dec6';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(xa, ya);
    ctx.lineTo(xb, yb);
    ctx.stroke();
    // crossguard near the base
    const gx = x0 + dx * 2;
    const gy = y0 + dy * 2;
    ctx.strokeStyle = '#2a1522';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(Math.round(gx + px * 3.6), Math.round(gy + py * 3.6));
    ctx.lineTo(Math.round(gx - px * 3.6), Math.round(gy - py * 3.6));
    ctx.stroke();
    ctx.strokeStyle = this.charDef.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(Math.round(gx + px * 3.2), Math.round(gy + py * 3.2));
    ctx.lineTo(Math.round(gx - px * 3.2), Math.round(gy - py * 3.2));
    ctx.stroke();
    // glowing tip
    ctx.fillStyle = hot ? '#ffffff' : this.charDef.bladeHot;
    ctx.fillRect(xb - 1, yb - 1, 2, 2);
    ctx.restore();
  }

  private drawSwingArc(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    baseAng: number,
    offStart: number,
    offEnd: number,
    R: number,
    innerRatio: number,
    alpha: number,
  ): void {
    if (alpha <= 0.01) return;
    const anticw = offEnd < offStart;
    const N = 5;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < N; i++) {
      const f0 = i / N;
      const f1 = (i + 1) / N;
      const a0 = baseAng + offStart + (offEnd - offStart) * f0;
      const a1 = baseAng + offStart + (offEnd - offStart) * f1;
      const layer = (i + 1) / N;
      const a = alpha * (0.05 + 0.78 * Math.pow(layer, 1.5));
      const rOut = R * (0.94 + 0.06 * layer);
      const rIn = R * (innerRatio + (1 - layer) * 0.04);
      ctx.fillStyle =
        i >= N - 2 ? `rgba(255,172,68,${a * 0.4})` : `rgba(255,88,34,${a * 0.36})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rOut, rOut * 0.88, 0, a0, a1, anticw);
      ctx.ellipse(cx, cy, rIn, rIn * 0.88, 0, a1, a0, !anticw);
      ctx.closePath();
      ctx.fill();
    }
    const f0 = Math.max(0, 1 - 2 / N);
    const a0 = baseAng + offStart + (offEnd - offStart) * f0;
    const a1 = baseAng + offEnd;
    ctx.strokeStyle = `rgba(255,236,180,${alpha * 0.62})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, cy, R * 1.01, R * 1.01 * 0.88, 0, a0, a1, anticw);
    ctx.stroke();
    ctx.restore();
  }

  private drawSlashes(ctx: CanvasRenderingContext2D): void {
    for (const s of this.slashes) {
      const k = clamp(s.t / s.dur, 0, 1);
      const alpha = 1 - k;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const inner = i === 0 ? 0.45 : i === 1 ? 0.7 : 0.9;
        const lift = 1 - i * 0.04;
        ctx.fillStyle = i === 2 ? `rgba(255,200,140,${alpha * 0.35})` : `rgba(255,90,60,${alpha * 0.25})`;
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, s.range * lift, s.range * 0.8 * lift, 0, s.angle - s.arc / 2, s.angle + s.arc / 2);
        ctx.ellipse(
          s.x,
          s.y,
          s.range * inner * lift,
          s.range * 0.8 * inner * lift,
          0,
          s.angle + s.arc / 2,
          s.angle - s.arc / 2,
          true,
        );
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = `rgba(255,190,140,${alpha * 0.7})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, s.range, s.range * 0.8, 0, s.angle - s.arc / 2, s.angle + s.arc / 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D): void {
    for (const orb of this.projectiles) {
      if (orb.dead) continue;
      const x = Math.round(orb.x);
      const y = Math.round(orb.y);
      const boss = orb.kind === 'boss';
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(x, y, 1, x, y, 13);
      glow.addColorStop(0, boss ? 'rgba(255,140,60,0.5)' : 'rgba(255,90,120,0.5)');
      glow.addColorStop(1, boss ? 'rgba(255,90,30,0)' : 'rgba(255,60,90,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 14, y - 14, 28, 28);
      ctx.restore();

      ctx.fillStyle = boss ? '#8a2a1e' : '#6d1c34';
      ctx.fillRect(x - 4, y - 4, 8, 8);
      ctx.fillStyle = boss ? '#ff7a2f' : '#e0405a';
      ctx.fillRect(x - 3, y - 3, 6, 6);
      ctx.fillRect(x - 2, y - 4, 4, 8);
      ctx.fillRect(x - 4, y - 2, 8, 4);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(x - 2, y - 2, 4, 4);
      if (Math.floor(orb.spin * 1.4) % 2 === 0) {
        ctx.fillStyle = '#fff6dc';
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }
  }

  private drawRings(ctx: CanvasRenderingContext2D): void {
    for (const r of this.rings) {
      const k = clamp(1 - r.life / r.maxLife, 0, 1);
      const radius = lerp(r.r0, r.r1, 1 - (1 - k) * (1 - k));
      const alpha = (1 - k) * 0.9;
      drawPixelRing(ctx, r.x, r.y, radius, r.color, alpha, {
        segments: r.segments,
        size: r.size,
        squash: r.squash,
        rotation: r.rot,
      });
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const pt of this.particles) {
      const k = clamp(pt.life / pt.maxLife, 0, 1);
      const x = Math.round(pt.x);
      const y = Math.round(pt.y);
      ctx.save();
      ctx.globalAlpha = Math.min(1, 0.25 + k * 1.1);
      if (pt.kind === 'mote') ctx.globalCompositeOperation = 'lighter';
      if (pt.kind === 'spark' && pt.stretch) {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = pt.size;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(Math.round(pt.x - pt.vx * 0.028), Math.round(pt.y - pt.vy * 0.028));
        ctx.stroke();
      } else {
        ctx.fillStyle = pt.color;
        ctx.fillRect(x - (pt.size >> 1), y - (pt.size >> 1), pt.size, pt.size);
      }
      ctx.restore();
    }
  }

  private drawStars(ctx: CanvasRenderingContext2D): void {
    for (const s of this.stars) {
      const k = clamp(s.life / s.maxLife, 0, 1);
      const size = Math.max(2, Math.round(s.size * (0.45 + 0.55 * k)));
      const x = Math.round(s.x);
      const y = Math.round(s.y);
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 1.7);
      ctx.fillStyle = s.color;
      ctx.fillRect(x - size, y - 1, size * 2 + 1, 3);
      ctx.fillRect(x - 1, y - size, 3, size * 2 + 1);
      const d = Math.round(size * 0.55);
      ctx.fillRect(x - d, y - d, 2, 2);
      ctx.fillRect(x + d - 1, y - d, 2, 2);
      ctx.fillRect(x - d, y + d - 1, 2, 2);
      ctx.fillRect(x + d - 1, y + d - 1, 2, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 2, y - 2, 5, 5);
      ctx.restore();
    }
  }

  private drawFloaters(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const f of this.floaters) {
      const age = f.maxLife - f.life;
      const fadeIn = clamp(f.life / (f.maxLife * 0.35), 0, 1);
      const pop = 1 + 0.5 * Math.max(0, 1 - age / 0.09);
      const px = Math.max(8, Math.round(f.size * pop));
      const x = Math.round(f.x);
      const y = Math.round(f.y);
      ctx.globalAlpha = fadeIn;
      ctx.font = `bold ${px}px Galmuri11, "Apple SD Gothic Neo", sans-serif`;
      ctx.strokeStyle = 'rgba(12,8,20,0.92)';
      ctx.lineWidth = 3;
      ctx.strokeText(f.text, x, y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, x, y);
    }
    ctx.restore();
  }
}
