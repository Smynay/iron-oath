export const WORLD = { width: 1600, height: 760, ground: 654, roundSeconds: 600 } as const;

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
