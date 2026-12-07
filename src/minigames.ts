export const MINI_GAME_COLORS = ["red", "blue", "green", "yellow"] as const;
export type MiniGameColor = (typeof MINI_GAME_COLORS)[number];

export const MINI_GAME_KINDS = ["sorting", "reaction", "memory"] as const;
export type MiniGameKind = (typeof MINI_GAME_KINDS)[number];

export type MiniGameStatus =
  | "idle"
  | "sorting"
  | "reaction-wait"
  | "reaction-ready"
  | "memory-show"
  | "memory-input"
  | "finished"
  | "false-start";

export interface MiniGameState {
  sessionId: number;
  game: MiniGameKind | null;
  status: MiniGameStatus;
  stones: MiniGameColor[];
  placed: (MiniGameColor | null)[];
  sequence: MiniGameColor[];
  progress: number;
  correct: number;
  remaining: number;
  elapsed: number;
  reward: number | null;
}

export function freshMiniGame(sessionId = 0): MiniGameState {
  return {
    sessionId,
    game: null,
    status: "idle",
    stones: [],
    placed: [],
    sequence: [],
    progress: 0,
    correct: 0,
    remaining: 0,
    elapsed: 0,
    reward: null,
  };
}

function randomColor(random: () => number): MiniGameColor {
  const index = Math.floor(Math.max(0, Math.min(0.999999999, random())) * MINI_GAME_COLORS.length);
  return MINI_GAME_COLORS[index] ?? "red";
}

export function createSortingStones(random: () => number): MiniGameColor[] {
  const stones = [...MINI_GAME_COLORS];
  for (let index = 0; index < 6; index += 1) stones.push(randomColor(random));
  for (let index = stones.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.max(0, Math.min(0.999999999, random())) * (index + 1));
    [stones[index], stones[swapIndex]] = [stones[swapIndex]!, stones[index]!];
  }
  return stones;
}

export function createMemorySequence(random: () => number): MiniGameColor[] {
  return Array.from({ length: 5 }, () => randomColor(random));
}

export function sortingReward(correct: number): number {
  return Math.round(25 + (Math.max(0, Math.min(10, correct)) / 10) * 75);
}

export function memoryReward(correct: number): number {
  return Math.round(25 + (Math.max(0, Math.min(5, correct)) / 5) * 75);
}

export function reactionReward(milliseconds: number): number {
  if (milliseconds <= 250) return 100;
  if (milliseconds <= 400) return 80;
  if (milliseconds <= 600) return 60;
  if (milliseconds <= 900) return 40;
  return 25;
}
