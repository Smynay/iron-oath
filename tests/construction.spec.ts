import { expect, test } from "@playwright/test";
import { BLOCK_IDS, BLOCKS, CONSTRUCTION, ZIGGURAT_IDS, ZIGGURATS } from "../src/config";
import { Game } from "../src/game";

test("all block materials charge their price and provide their HP", () => {
  const game = new Game();
  for (const id of BLOCK_IDS) {
    game.restart();
    game.command("left", { type: "core", ziggurat: "small" });
    const accepted = game.command("left", { type: "place", block: id, column: 0, row: 0 });
    const snapshot = game.snapshot();
    const block = snapshot.bodies.find((body) => body.kind === "brick");

    expect(accepted).toBe(true);
    expect(block?.hp).toBe(BLOCKS[id].hp);
    expect(snapshot.players.left.buildGold).toBe(
      CONSTRUCTION.budget - ZIGGURATS.small.cost - BLOCKS[id].cost,
    );
  }
});

test("larger ziggurats cost more and provide more HP", () => {
  const game = new Game();
  let previousHp = 0;
  let previousCost = 0;
  for (const id of ZIGGURAT_IDS) {
    game.restart();
    game.command("left", { type: "core", ziggurat: id });
    const core = game.snapshot().bodies.find((body) => body.kind === "core");

    expect(ZIGGURATS[id].hp).toBeGreaterThan(previousHp);
    expect(ZIGGURATS[id].cost).toBeGreaterThan(previousCost);
    expect(core?.hp).toBe(ZIGGURATS[id].hp);
    expect(core?.width).toBe(ZIGGURATS[id].width);
    expect(core?.height).toBe(ZIGGURATS[id].height);
    previousHp = ZIGGURATS[id].hp;
    previousCost = ZIGGURATS[id].cost;
  }
});

test("construction rejects overspending and duplicate placement but refunds removal", () => {
  const game = new Game();
  game.restart();
  game.command("left", { type: "core", ziggurat: "large" });
  for (const row of [0, 1, 2])
    game.command("left", { type: "place", block: "iron", column: 0, row });
  const beforeRejected = game.snapshot();
  const rejected = game.command("left", { type: "place", block: "iron", column: 0, row: 3 });
  const duplicate = game.command("left", { type: "place", block: "wood", column: 0, row: 0 });
  const placed = beforeRejected.bodies.find((body) => body.kind === "brick");
  expect(placed).toBeDefined();
  if (!placed) return;
  const removed = game.command("left", { type: "remove", bodyId: placed.id });

  expect(rejected).toBe(false);
  expect(duplicate).toBe(false);
  expect(beforeRejected.players.left.buildGold).toBe(48);
  expect(removed).toBe(true);
  expect(game.snapshot().players.left.buildGold).toBe(132);
});

test("round starts only after both players have a core and confirm readiness", () => {
  const game = new Game();
  game.restart();
  expect(game.command("left", { type: "ready" })).toBe(false);
  game.command("left", { type: "core", ziggurat: "small" });
  game.command("right", { type: "core", ziggurat: "medium" });

  expect(game.command("left", { type: "ready" })).toBe(true);
  expect(game.snapshot().phase).toBe("building");
  expect(game.command("right", { type: "ready" })).toBe(true);
  expect(game.snapshot().phase).toBe("playing");
});

test("training opponent builds within budget and is ready for the round", () => {
  const game = new Game();
  game.restart(true);
  const snapshot = game.snapshot();

  expect(snapshot.players.right.ready).toBe(true);
  expect(snapshot.players.right.buildGold).toBeGreaterThanOrEqual(0);
  expect(snapshot.bodies.some((body) => body.side === "right" && body.kind === "core")).toBe(true);
  game.command("left", { type: "core", ziggurat: "small" });
  game.command("left", { type: "ready" });
  expect(game.snapshot().phase).toBe("playing");
});
