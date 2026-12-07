import { expect, test } from "@playwright/test";
import { SnapshotInterpolation } from "../src/snapshot-interpolation";
import type { GameSnapshot } from "../src/types";
import { freshMiniGame } from "../src/minigames";

function snapshotAt(x: number, clicks: number): GameSnapshot {
  const player = {
    gold: 90,
    damageLevel: 0,
    economyLevel: 0,
    armorLevel: 0,
    unlocked: ["stone" as const],
    cooldown: 0,
    clicks,
    shots: 0,
  };
  return {
    phase: "playing",
    remaining: 600,
    players: { left: player, right: { ...player, clicks } },
    bodies: [
      {
        id: 1,
        x,
        y: x + 20,
        angle: x / 200,
        width: 28,
        height: 28,
        hp: 1,
        maxHp: 1,
        kind: "projectile",
        side: "left",
        weapon: "stone",
      },
    ],
    winner: null,
    event: "",
    rouletteCooldown: 0,
    rouletteResult: null,
    miniGames: { left: freshMiniGame(), right: freshMiniGame() },
    slots: {
      left: {
        spinId: 0,
        reels: ["cherry", "diamond", "crown"],
        spinning: 0,
        pendingPayout: 0,
        lastResult: null,
      },
      right: {
        spinId: 0,
        reels: ["cherry", "diamond", "crown"],
        spinning: 0,
        pendingPayout: 0,
        lastResult: null,
      },
    },
  };
}

test("guest rendering holds the first snapshot during the initial buffer delay", () => {
  const interpolation = new SnapshotInterpolation();
  const first = snapshotAt(100, 0);
  const second = snapshotAt(200, 1);
  interpolation.push(first, 0);
  interpolation.push(second, 100);

  expect(interpolation.sample(110, second).bodies[0]).toMatchObject({ x: 100, y: 120 });
});

test("guest rendering interpolates body motion between received snapshots", () => {
  const interpolation = new SnapshotInterpolation();
  const first = snapshotAt(100, 0);
  const second = snapshotAt(200, 1);
  interpolation.push(first, 0);
  interpolation.push(second, 100);

  const rendered = interpolation.sample(170, second);

  expect(rendered.bodies[0]).toMatchObject({ x: 150, y: 170, angle: 0.75 });
  expect(rendered.players.right.clicks).toBe(1);
});
