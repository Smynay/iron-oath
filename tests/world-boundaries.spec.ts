import { expect, test } from "@playwright/test";
import Matter from "matter-js";
import { WORLD } from "../src/config";
import { buildCastle, createPhysicsWorld } from "../src/world";

test("castle blocks stay inside the visible world after strong impacts", () => {
  const velocities = [
    { x: -50, y: -20 },
    { x: 50, y: -20 },
    { x: 0, y: -50 },
  ];

  for (const velocity of velocities) {
    const engine = createPhysicsWorld(() => {});
    buildCastle(engine, "left");
    const block = Matter.Composite.allBodies(engine.world).find(
      (body) => body.label === "left-brick",
    );
    expect(block).toBeDefined();
    if (!block) continue;

    Matter.Body.setPosition(block, { x: WORLD.width / 2, y: WORLD.ground - 100 });
    Matter.Body.setVelocity(block, velocity);
    for (let tick = 0; tick < 120; tick += 1) Matter.Engine.update(engine, 1000 / 60);

    expect(block.bounds.min.x).toBeGreaterThanOrEqual(0);
    expect(block.bounds.max.x).toBeLessThanOrEqual(WORLD.width);
    expect(block.bounds.min.y).toBeGreaterThanOrEqual(0);
    expect(block.bounds.max.y).toBeLessThanOrEqual(WORLD.height);
  }
});
