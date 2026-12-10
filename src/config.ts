export const WORLD = { width: 2280, height: 1100, ground: 994, roundSeconds: 600 } as const;
export const CANNON_INSET = 912;
export const STARTING_GOLD = 150;

const buildColumns = 20;
const buildCellWidth = 40;

export const BEAM = { cost: 24, maxLength: 120 } as const;

export const CONSTRUCTION = {
  budget: 800,
  x: 60,
  width: buildColumns * buildCellWidth,
  columns: buildColumns,
  rows: 20,
  cellWidth: buildCellWidth,
  cellHeight: 32,
} as const;

export const BLOCK_IDS = ["wood", "stone", "iron"] as const;
export type BlockId = (typeof BLOCK_IDS)[number];
export const BLOCKS = {
  wood: { name: "Дерево", hp: 80, cost: 16, density: 0.002, icon: "ph-tree" },
  stone: { name: "Камень", hp: 160, cost: 40, density: 0.004, icon: "ph-wall" },
  iron: { name: "Железо", hp: 280, cost: 84, density: 0.007, icon: "ph-shield" },
} as const satisfies Record<
  BlockId,
  { name: string; hp: number; cost: number; density: number; icon: string }
>;

export const ZIGGURAT_IDS = ["small", "medium", "large"] as const;
export type ZigguratId = (typeof ZIGGURAT_IDS)[number];
export const ZIGGURAT_TIER_WIDTHS = [1, 2 / 3, 1 / 3] as const;
export const ZIGGURATS = {
  small: { name: "Малый", hp: 360, cost: 90, width: 72, height: 96 },
  medium: { name: "Средний", hp: 600, cost: 180, width: 104, height: 136 },
  large: { name: "Большой", hp: 900, cost: 300, width: 136, height: 176 },
} as const satisfies Record<
  ZigguratId,
  { name: string; hp: number; cost: number; width: number; height: number }
>;

export const WEAPONS = {
  stone: {
    name: "Камнемёт",
    description: "Точный и надёжный",
    cost: 24,
    unlock: 0,
    cooldown: 1.25,
    damage: 72,
    speed: 25,
    radius: 14,
    icon: "ph-circle",
  },
  fire: {
    name: "Огненный горшок",
    description: "Урон по площади",
    cost: 58,
    unlock: 130,
    cooldown: 3.8,
    damage: 58,
    speed: 23,
    radius: 16,
    icon: "ph-fire",
  },
  scatter: {
    name: "Роевой залп",
    description: "Три камня веером",
    cost: 82,
    unlock: 240,
    cooldown: 5.5,
    damage: 48,
    speed: 24,
    radius: 11,
    icon: "ph-sparkle",
  },
  ram: {
    name: "Таран",
    description: "Низкий сокрушительный удар",
    cost: 105,
    unlock: 380,
    cooldown: 7.5,
    damage: 165,
    speed: 29,
    radius: 18,
    icon: "ph-hammer",
  },
} as const;

export const UPGRADES = {
  damage: {
    name: "Пороховая смесь",
    description: "+18% к урону",
    baseCost: 110,
    icon: "ph-crosshair",
  },
  economy: {
    name: "Королевские шахты",
    description: "+1 к клику, +2 золота/с",
    baseCost: 90,
    icon: "ph-trend-up",
  },
  armor: {
    name: "Кладка и ремонт",
    description: "+12% прочности и ремонт",
    baseCost: 100,
    icon: "ph-wall",
  },
} as const;

export type WeaponId = keyof typeof WEAPONS;
export type UpgradeId = keyof typeof UPGRADES;
export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];
export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];

export function upgradeCost(kind: UpgradeId, level: number): number {
  return Math.round(UPGRADES[kind].baseCost * (1 + level * 0.72));
}
