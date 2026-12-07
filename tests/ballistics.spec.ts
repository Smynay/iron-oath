import { expect, test } from "@playwright/test";
import Matter from "matter-js";
import { WEAPONS, WEAPON_IDS, WORLD } from "../src/config";
import {
  createPhysicsWorld,
  predictProjectilePaths,
  projectileSpeed,
  spawnProjectile,
} from "../src/world";

test("aim paths match live projectile physics for every weapon", () => {
  for (const weapon of WEAPON_IDS) {
    const paths = predictProjectilePaths("left", weapon, 45, 65);
    const offsets = weapon === "scatter" ? [-6, 0, 6] : [0];
    expect(paths).toHaveLength(offsets.length);

    for (const [pathIndex, offset] of offsets.entries()) {
      const engine = createPhysicsWorld(() => {});
      spawnProjectile(
        engine,
        "left",
        weapon,
        45,
        projectileSpeed(weapon, 65),
        WEAPONS[weapon].radius,
        offset,
      );
      const body = Matter.Composite.allBodies(engine.world).find(
        (candidate) => candidate.label === "projectile",
      );
      expect(body).toBeDefined();
      if (!body) continue;

      for (let tick = 1; tick < 65; tick += 1) {
        Matter.Engine.update(engine, 1000 / 60);
        if (tick >= 3 && (tick - 3) % 4 === 0) {
          const point = paths[pathIndex]?.[Math.floor(tick / 4)];
          expect(point, `${weapon} at tick ${tick}`).toBeDefined();
          expect(point?.x).toBeCloseTo(body.position.x, 8);
          expect(point?.y).toBeCloseTo(body.position.y, 8);
        }
        if (body.position.y > WORLD.ground) break;
      }
    }
  }
});
