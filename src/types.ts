import { z } from "zod";
import type { UpgradeId, WeaponId } from "./config";
import type { RouletteColor } from "./roulette";

export type Side = "left" | "right";
export type Phase = "menu" | "playing" | "finished";
export type BodyKind = "brick" | "core" | "projectile" | "ram";

export interface PlayerState {
  gold: number;
  damageLevel: number;
  economyLevel: number;
  armorLevel: number;
  unlocked: WeaponId[];
  cooldown: number;
  clicks: number;
  shots: number;
}

export interface BodySnapshot {
  id: number;
  x: number;
  y: number;
  angle: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  kind: BodyKind;
  side: Side;
  weapon?: WeaponId | undefined;
}

export interface GameSnapshot {
  phase: Phase;
  remaining: number;
  players: Record<Side, PlayerState>;
  bodies: BodySnapshot[];
  winner: Side | "draw" | null;
  event: string;
  rouletteCooldown: number;
  rouletteResult: RouletteResult | null;
}

export interface RouletteResult {
  id: number;
  side: Side;
  bet: RouletteColor;
  stake: number;
  number: number;
  payout: number;
}

export type GameCommand =
  | { type: "click" }
  | { type: "fire"; weapon: WeaponId; angle: number; power: number }
  | { type: "upgrade"; upgrade: UpgradeId }
  | { type: "roulette"; color: RouletteColor; stake: number }
  | { type: "restart" };

const weaponSchema = z.enum(["stone", "fire", "scatter", "ram"]);
const upgradeSchema = z.enum(["damage", "economy", "armor"]);
const rouletteColorSchema = z.enum(["red", "black", "green"]);
export const commandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("click") }),
  z.object({
    type: z.literal("fire"),
    weapon: weaponSchema,
    angle: z.number().min(15).max(80),
    power: z.number().min(30).max(100),
  }),
  z.object({ type: z.literal("upgrade"), upgrade: upgradeSchema }),
  z.object({
    type: z.literal("roulette"),
    color: rouletteColorSchema,
    stake: z.number().int().min(1).max(1_000_000),
  }),
  z.object({ type: z.literal("restart") }),
]);

const bodySchema = z.object({
  id: z.number(),
  x: z.number(),
  y: z.number(),
  angle: z.number(),
  width: z.number(),
  height: z.number(),
  hp: z.number(),
  maxHp: z.number(),
  kind: z.enum(["brick", "core", "projectile", "ram"]),
  side: z.enum(["left", "right"]),
  weapon: weaponSchema.optional(),
});
const playerSchema = z.object({
  gold: z.number(),
  damageLevel: z.number(),
  economyLevel: z.number(),
  armorLevel: z.number(),
  unlocked: z.array(weaponSchema),
  cooldown: z.number(),
  clicks: z.number(),
  shots: z.number(),
});
export const snapshotSchema = z.object({
  phase: z.enum(["menu", "playing", "finished"]),
  remaining: z.number(),
  players: z.object({ left: playerSchema, right: playerSchema }),
  bodies: z.array(bodySchema),
  winner: z.enum(["left", "right", "draw"]).nullable(),
  event: z.string(),
  rouletteCooldown: z.number().min(0),
  rouletteResult: z
    .object({
      id: z.number().int().positive(),
      side: z.enum(["left", "right"]),
      bet: rouletteColorSchema,
      stake: z.number().int().positive(),
      number: z.number().int().min(0).max(36),
      payout: z.number().int().min(0),
    })
    .nullable(),
});
export const networkMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("snapshot"), snapshot: snapshotSchema }),
  z.object({ type: z.literal("command"), command: commandSchema }),
]);
export type NetworkMessage = z.infer<typeof networkMessageSchema>;
