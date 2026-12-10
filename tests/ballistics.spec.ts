import { expect, test } from "@playwright/test";
import Matter from "matter-js";
import { WEAPONS, WEAPON_IDS, WORLD, ZIGGURAT_IDS, ZIGGURATS } from "../src/config";
import { placeZiggurat } from "../src/construction";
import {
  createPhysicsWorld,
  predictProjectilePaths,
  projectileSpeed,
  spawnProjectile,
} from "../src/world";

test("a shot clears the empty ziggurat shoulder and hits the solid lower tier", () => {
  for (const size of ZIGGURAT_IDS) {
    let struck: Matter.Body | undefined;
    const engine = createPhysicsWorld((a, b) => {
      if (a.label === "projectile") struck = b;
      if (b.label === "projectile") struck = a;
    });
    const core = placeZiggurat(engine, "right", { ziggurat: size });
    expect(core).toBeDefined();
    if (!core) continue;

    spawnProjectile(engine, "left", "stone", 45, 10, 6);
    const shot = Matter.Composite.allBodies(engine.world).find(
      (body) => body.label === "projectile",
    );
    expect(shot).toBeDefined();
    if (!shot) continue;

    const { width, height } = ZIGGURATS[size];
    const roof = WORLD.ground - height;
    Matter.Body.setPosition(shot, { x: core.position.x - width * 0.45, y: roof - 30 });
    Matter.Body.setVelocity(shot, { x: 0, y: 8 });
    for (let tick = 0; tick < 30 && !struck; tick += 1) {
      Matter.Engine.update(engine, 1000 / 60);
    }

    expect(struck?.id, size).toBe(core.id);
    expect(shot.position.y, size).toBeGreaterThan(roof + height / 3);
  }
});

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
