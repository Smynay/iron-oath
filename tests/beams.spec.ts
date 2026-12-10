import { expect, test } from "@playwright/test";
import { Game } from "../src/game";
import { WORLD } from "../src/config";
import type { Side } from "../src/types";

function block(
  game: Game,
  column: number,
  row: number,
  side: Side = "left",
  material: "iron" | "wood" = "iron",
): number {
  expect(game.command(side, { type: "place", block: material, column, row })).toBe(true);
  const placed = game.snapshot().bodies.at(-1);
  if (placed?.kind !== "brick") throw new Error("Block was not placed");
  return placed.id;
}

function advanceRound(game: Game): void {
  for (const side of ["left", "right"] as const) {
    expect(game.command(side, { type: "core", ziggurat: "small" })).toBe(true);
    expect(game.command(side, { type: "ready" })).toBe(true);
  }
  for (let tick = 0; tick < 180; tick++) game.step(1 / 60, false);
}

test("a beam holds an otherwise unsupported block above ground during the siege", () => {
  const game = new Game();
  game.restart();
  for (const row of [0, 1, 2]) block(game, 2, row);
  const support = block(game, 2, 3);
  const supported = block(game, 3, 3, "left", "wood");
  const unsupported = block(game, 6, 3, "left", "wood");
  expect(game.command("left", { type: "beam", from: support, to: supported })).toBe(true);

  advanceRound(game);

  const { bodies } = game.snapshot();
  expect(bodies.find((body) => body.id === supported)?.y).toBeLessThan(WORLD.ground - 70);
  expect(bodies.find((body) => body.id === unsupported)?.y).toBeGreaterThan(WORLD.ground - 20);
});

test("beam commands reject foreign and distant blocks and refund a demolished connection", () => {
  const game = new Game();
  game.restart();
  const from = block(game, 2, 0);
  const to = block(game, 4, 0);
  const far = block(game, 8, 0);
  const enemy = block(game, 3, 0, "right");
  const gold = game.snapshot().players.left.buildGold;

  expect(game.command("left", { type: "beam", from, to: enemy })).toBe(false);
  expect(game.command("left", { type: "beam", from, to: far })).toBe(false);
  expect(game.snapshot().players.left.buildGold).toBe(gold);
  expect(game.command("left", { type: "beam", from, to })).toBe(true);
  expect(game.command("left", { type: "remove", bodyId: from })).toBe(true);

  const snapshot = game.snapshot();
  expect(snapshot.beams).toEqual([]);
  expect(snapshot.players.left.buildGold).toBe(gold + 84);
});
