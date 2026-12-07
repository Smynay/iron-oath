import { z } from "zod";
import type { UpgradeId, WeaponId } from "./config";
import type { RouletteColor } from "./roulette";
import { MINI_GAME_COLORS, MINI_GAME_KINDS } from "./minigames";
import type { MiniGameState } from "./minigames";
import { SLOT_SYMBOLS } from "./slots";
import type { SlotMachineState, SlotResult } from "./slots";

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
  miniGames: Record<Side, MiniGameState>;
  slots: Record<Side, SlotMachineState>;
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
  | { type: "slotSpin" }
  | { type: "miniGameStart"; game: (typeof MINI_GAME_KINDS)[number] }
  | { type: "miniGameSort"; index: number; color: (typeof MINI_GAME_COLORS)[number] }
  | { type: "miniGameReact" }
  | { type: "miniGameMemory"; color: (typeof MINI_GAME_COLORS)[number] }
  | { type: "restart" };

const weaponSchema = z.enum(["stone", "fire", "scatter", "ram"]);
const upgradeSchema = z.enum(["damage", "economy", "armor"]);
const rouletteColorSchema = z.enum(["red", "black", "green"]);
const miniGameColorSchema = z.enum(MINI_GAME_COLORS);
const slotSymbolSchema = z.enum(SLOT_SYMBOLS);
const slotResultSchema: z.ZodType<SlotResult> = z.object({
  id: z.number().int().positive(),
  reels: z.tuple([slotSymbolSchema, slotSymbolSchema, slotSymbolSchema]),
  stake: z.number().int().positive(),
  payout: z.number().int().nonnegative(),
});
const slotMachineSchema: z.ZodType<SlotMachineState> = z.object({
  spinId: z.number().int().nonnegative(),
  reels: z.tuple([slotSymbolSchema, slotSymbolSchema, slotSymbolSchema]),
  spinning: z.number().min(0),
  pendingPayout: z.number().int().nonnegative(),
  lastResult: slotResultSchema.nullable(),
});
const miniGameSchema = z.object({
  sessionId: z.number().int().nonnegative(),
  game: z.enum(MINI_GAME_KINDS).nullable(),
  status: z.enum([
    "idle",
    "sorting",
    "reaction-wait",
    "reaction-ready",
    "memory-show",
    "memory-input",
    "finished",
    "false-start",
  ]),
  stones: z.array(miniGameColorSchema).max(10),
  placed: z.array(miniGameColorSchema.nullable()).max(10),
  sequence: z.array(miniGameColorSchema).max(5),
  progress: z.number().int().min(0).max(10),
  correct: z.number().int().min(0).max(10),
  remaining: z.number().min(0),
  elapsed: z.number().min(0),
  reward: z.number().int().min(0).max(100).nullable(),
});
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
  z.object({ type: z.literal("slotSpin") }),
  z.object({ type: z.literal("miniGameStart"), game: z.enum(MINI_GAME_KINDS) }),
  z.object({
    type: z.literal("miniGameSort"),
    index: z.number().int().min(0).max(9),
    color: miniGameColorSchema,
  }),
  z.object({ type: z.literal("miniGameReact") }),
  z.object({ type: z.literal("miniGameMemory"), color: miniGameColorSchema }),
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
  miniGames: z.object({ left: miniGameSchema, right: miniGameSchema }),
  slots: z.object({ left: slotMachineSchema, right: slotMachineSchema }),
});
export const networkMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("snapshot"), snapshot: snapshotSchema }),
  z.object({ type: z.literal("command"), command: commandSchema }),
]);
export type NetworkMessage = z.infer<typeof networkMessageSchema>;
