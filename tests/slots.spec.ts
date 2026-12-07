import { expect, test } from "@playwright/test";
import { Game } from "../src/game";
import { SLOT_COST, SLOT_SPIN_SECONDS, slotPayout } from "../src/slots";
import type { SlotSymbol } from "../src/slots";
import { networkMessageSchema } from "../src/types";

function advance(game: Game, seconds: number): void {
  const ticks = Math.ceil(seconds * 60);
  for (let tick = 0; tick < ticks; tick += 1) game.step(1 / 60, false);
}

function randomFor(symbol: SlotSymbol): () => number {
  const values: Record<SlotSymbol, number> = {
    diamond: 0.01,
    crown: 0.07,
    ruby: 0.15,
    cherry: 0.32,
    horseshoe: 0.55,
    bell: 0.8,
  };
  return () => values[symbol];
}

function gameWithSymbol(symbol: SlotSymbol): Game {
  const game = new Game(randomFor(symbol));
  game.start();
  return game;
}

test("slot combinations pay the configured rewards, including the diamond jackpot", () => {
  expect(slotPayout(["diamond", "diamond", "diamond"])).toBe(1000);
  expect(slotPayout(["crown", "crown", "crown"])).toBe(250);
  expect(slotPayout(["ruby", "ruby", "ruby"])).toBe(100);
  expect(slotPayout(["cherry", "cherry", "cherry"])).toBe(50);
  expect(slotPayout(["diamond", "diamond", "bell"])).toBe(30);
  expect(slotPayout(["crown", "bell", "crown"])).toBe(15);
  expect(slotPayout(["crown", "ruby", "bell"])).toBe(0);
});

test("a spin charges the stake immediately and awards the jackpot when the reels stop", () => {
  const game = gameWithSymbol("diamond");

  expect(game.command("left", { type: "slotSpin" })).toBe(true);
  expect(game.snapshot().players.left.gold).toBe(90 - SLOT_COST);
  expect(game.snapshot().slots.left).toMatchObject({
    spinId: 1,
    reels: ["diamond", "diamond", "diamond"],
    spinning: SLOT_SPIN_SECONDS,
    pendingPayout: 1000,
    lastResult: null,
  });
  expect(game.command("left", { type: "slotSpin" })).toBe(false);

  advance(game, SLOT_SPIN_SECONDS + 0.1);
  expect(game.snapshot().players.left.gold).toBeCloseTo(1087.5);
  expect(game.snapshot().slots.left).toMatchObject({
    spinning: 0,
    pendingPayout: 0,
    lastResult: {
      id: 1,
      reels: ["diamond", "diamond", "diamond"],
      stake: 10,
      payout: 1000,
    },
  });
});

test("losing spins keep the stake spent, and unaffordable spins are rejected", () => {
  const randomValues = [0.01, 0.55, 0.8, 0.01];
  let randomIndex = 0;
  const game = new Game(() => randomValues[randomIndex++] ?? 0.01);
  game.start();
  game.command("left", { type: "roulette", color: "red", stake: 85 });
  expect(game.snapshot().players.left.gold).toBe(5);
  expect(game.command("left", { type: "slotSpin" })).toBe(false);

  expect(game.command("right", { type: "slotSpin" })).toBe(true);
  advance(game, SLOT_SPIN_SECONDS + 0.1);
  expect(game.snapshot().players.right.gold).toBeCloseTo(87.5);
  expect(game.snapshot().slots.right.lastResult?.payout).toBe(0);
});

test("each player has an independent machine and snapshots carry both results", () => {
  const game = new Game(randomFor("crown"));
  game.start();
  expect(game.command("left", { type: "slotSpin" })).toBe(true);
  expect(game.command("right", { type: "slotSpin" })).toBe(true);
  advance(game, SLOT_SPIN_SECONDS + 0.1);

  const snapshot = game.snapshot();
  expect(snapshot.players.left.gold).toBeCloseTo(337.5);
  expect(snapshot.players.right.gold).toBeCloseTo(337.5);
  expect(snapshot.slots.left.lastResult?.payout).toBe(250);
  expect(snapshot.slots.right.lastResult?.payout).toBe(250);
  expect(networkMessageSchema.parse({ type: "snapshot", snapshot }).type).toBe("snapshot");
});
