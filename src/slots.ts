export const SLOT_COST = 10;
export const SLOT_SPIN_SECONDS = 2.4;

export const SLOT_SYMBOLS = ["diamond", "crown", "ruby", "cherry", "horseshoe", "bell"] as const;

export type SlotSymbol = (typeof SLOT_SYMBOLS)[number];

export interface SlotResult {
  id: number;
  reels: [SlotSymbol, SlotSymbol, SlotSymbol];
  stake: number;
  payout: number;
}

export interface SlotMachineState {
  spinId: number;
  reels: [SlotSymbol, SlotSymbol, SlotSymbol];
  spinning: number;
  pendingPayout: number;
  lastResult: SlotResult | null;
}

const REEL_WEIGHTS: readonly SlotSymbol[] = [
  "diamond",
  "crown",
  "crown",
  "ruby",
  "ruby",
  "ruby",
  "cherry",
  "cherry",
  "cherry",
  "cherry",
  "horseshoe",
  "horseshoe",
  "horseshoe",
  "horseshoe",
  "horseshoe",
  "bell",
  "bell",
  "bell",
  "bell",
  "bell",
];

export function freshSlotMachine(): SlotMachineState {
  return {
    spinId: 0,
    reels: ["cherry", "diamond", "crown"],
    spinning: 0,
    pendingPayout: 0,
    lastResult: null,
  };
}

export function spinReels(random: () => number): [SlotSymbol, SlotSymbol, SlotSymbol] {
  const pick = (): SlotSymbol => {
    const value = Math.max(0, Math.min(0.999999999, random()));
    return REEL_WEIGHTS[Math.floor(value * REEL_WEIGHTS.length)] ?? "bell";
  };
  return [pick(), pick(), pick()];
}

export function slotPayout(reels: readonly SlotSymbol[]): number {
  if (reels.length !== 3) return 0;
  if (reels.every((symbol) => symbol === "diamond")) return 1000;
  if (reels.every((symbol) => symbol === "crown")) return 250;
  if (reels.every((symbol) => symbol === "ruby")) return 100;
  if (reels.every((symbol) => symbol === "cherry")) return 50;
  if (reels.filter((symbol) => symbol === "diamond").length === 2) return 30;
  if (new Set(reels).size === 2) return 15;
  return 0;
}
