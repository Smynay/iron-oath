import { expect, test } from "@playwright/test";
import { Game } from "../src/game";
import { MINI_GAME_COLORS, reactionReward, sortingReward } from "../src/minigames";

function gameWithRandom(randomValue: number): Game {
  const game = new Game(() => randomValue);
  game.start();
  return game;
}

function advance(game: Game, seconds: number): void {
  const ticks = Math.ceil(seconds * 60);
  for (let tick = 0; tick < ticks; tick += 1) game.step(1 / 60, false);
}

test("sorting creates ten stones with all four colors and rewards accurate placement", () => {
  const game = gameWithRandom(0);
  expect(game.command("left", { type: "miniGameStart", game: "sorting" })).toBe(true);
  expect(game.command("left", { type: "miniGameStart", game: "memory" })).toBe(false);

  const stones = game.snapshot().miniGames.left.stones;
  expect(stones).toHaveLength(10);
  expect(new Set(stones)).toEqual(new Set(MINI_GAME_COLORS));
  for (const [index, color] of stones.entries())
    expect(game.command("left", { type: "miniGameSort", index, color })).toBe(true);

  expect(game.snapshot().miniGames.left).toMatchObject({
    status: "finished",
    progress: 10,
    correct: 10,
    reward: 100,
  });
  expect(game.snapshot().players.left.gold).toBe(190);
  expect(sortingReward(0)).toBe(25);
});

test("sorting rejects duplicate placements and pays the minimum for a completed poor round", () => {
  const game = gameWithRandom(0);
  game.command("left", { type: "miniGameStart", game: "sorting" });
  const { stones } = game.snapshot().miniGames.left;

  expect(
    game.command("left", {
      type: "miniGameSort",
      index: 0,
      color: stones[0] === "red" ? "blue" : "red",
    }),
  ).toBe(true);
  expect(game.command("left", { type: "miniGameSort", index: 0, color: stones[0]! })).toBe(false);
  for (let index = 1; index < stones.length; index += 1)
    game.command("left", {
      type: "miniGameSort",
      index,
      color: stones[index] === "red" ? "blue" : "red",
    });

  expect(game.snapshot().miniGames.left.reward).toBe(25);
  expect(game.snapshot().players.left.gold).toBe(115);
});

test("reaction game rejects early presses and pays according to reaction time", () => {
  expect([
    reactionReward(250),
    reactionReward(251),
    reactionReward(401),
    reactionReward(601),
  ]).toEqual([100, 80, 60, 40]);
  const game = gameWithRandom(0);
  game.command("left", { type: "miniGameStart", game: "reaction" });
  expect(game.command("left", { type: "miniGameReact" })).toBe(true);
  expect(game.snapshot().miniGames.left.status).toBe("false-start");
  expect(game.snapshot().players.left.gold).toBe(90);

  game.command("left", { type: "miniGameStart", game: "reaction" });
  advance(game, 1.25);
  expect(game.snapshot().miniGames.left.status).toBe("reaction-ready");
  const goldBeforeReaction = game.snapshot().players.left.gold;
  game.command("left", { type: "miniGameReact" });

  expect(game.snapshot().miniGames.left.reward).toBe(100);
  expect(game.snapshot().players.left.gold).toBe(goldBeforeReaction + 100);
});

test("memory reveals five colors, checks each choice, and rewards accuracy", () => {
  const game = gameWithRandom(0);
  game.command("left", { type: "miniGameStart", game: "memory" });
  expect(game.command("left", { type: "miniGameMemory", color: "red" })).toBe(false);

  advance(game, 2.3);
  expect(game.snapshot().miniGames.left.status).toBe("memory-input");
  const goldBeforeMemory = game.snapshot().players.left.gold;
  for (let choice = 0; choice < 5; choice += 1)
    expect(game.command("left", { type: "miniGameMemory", color: "red" })).toBe(true);

  expect(game.snapshot().miniGames.left).toMatchObject({
    status: "finished",
    correct: 5,
    reward: 100,
  });
  expect(game.snapshot().players.left.gold).toBe(goldBeforeMemory + 100);

  game.command("left", { type: "miniGameStart", game: "memory" });
  advance(game, 2.3);
  const goldBeforeMistake = game.snapshot().players.left.gold;
  for (let choice = 0; choice < 5; choice += 1)
    game.command("left", { type: "miniGameMemory", color: "blue" });
  expect(game.snapshot().miniGames.left.reward).toBe(25);
  expect(game.snapshot().players.left.gold).toBe(goldBeforeMistake + 25);
});
