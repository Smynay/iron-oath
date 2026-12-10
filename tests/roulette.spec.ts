import { expect, test } from "@playwright/test";
import { Game } from "../src/game";
import { ROULETTE_WHEEL, rouletteColor } from "../src/roulette";

function randomFor(index: number): () => number {
  return () => (index + 0.5) / ROULETTE_WHEEL.length;
}

function startGame(index: number): Game {
  const game = new Game(randomFor(index));
  game.restart();
  for (const side of ["left", "right"] as const) {
    game.command(side, { type: "core", ziggurat: "small" });
    game.command(side, { type: "ready" });
  }
  return game;
}

test("European wheel contains zero and 18 numbers of each outside color", () => {
  expect(ROULETTE_WHEEL).toHaveLength(37);
  expect(new Set(ROULETTE_WHEEL).size).toBe(37);
  expect(ROULETTE_WHEEL.filter((number) => rouletteColor(number) === "red")).toHaveLength(18);
  expect(ROULETTE_WHEEL.filter((number) => rouletteColor(number) === "black")).toHaveLength(18);
  expect(rouletteColor(0)).toBe("green");
});

test("red and black bets return twice the stake on a matching result", () => {
  const redGame = startGame(1); // 32 is red
  expect(redGame.command("left", { type: "roulette", color: "red", stake: 10 })).toBe(true);
  expect(redGame.snapshot().players.left.gold).toBe(160);
  expect(redGame.snapshot().rouletteResult).toMatchObject({
    bet: "red",
    stake: 10,
    number: 32,
    payout: 20,
  });

  const blackGame = startGame(2); // 15 is black
  expect(blackGame.command("right", { type: "roulette", color: "black", stake: 10 })).toBe(true);
  expect(blackGame.snapshot().players.right.gold).toBe(160);
  expect(blackGame.snapshot().rouletteResult).toMatchObject({ number: 15, payout: 20 });
});

test("green zero returns 36 times the stake, including the original stake", () => {
  const game = startGame(0);
  expect(game.command("left", { type: "roulette", color: "green", stake: 10 })).toBe(true);
  expect(game.snapshot().players.left.gold).toBe(500);
  expect(game.snapshot().rouletteResult).toMatchObject({
    bet: "green",
    number: 0,
    payout: 360,
  });
});

test("losing, unaffordable, and overlapping bets cannot spend gold incorrectly", () => {
  const game = startGame(1); // red 32
  expect(game.command("left", { type: "roulette", color: "black", stake: 10 })).toBe(true);
  expect(game.snapshot().players.left.gold).toBe(140);
  expect(game.command("left", { type: "roulette", color: "red", stake: 10 })).toBe(false);
  for (let tick = 0; tick < 192; tick += 1) game.step(1 / 60, false);
  const goldBeforeUnaffordableBet = game.snapshot().players.left.gold;
  expect(game.command("left", { type: "roulette", color: "red", stake: 150 })).toBe(false);
  expect(game.snapshot().players.left.gold).toBe(goldBeforeUnaffordableBet);
});
