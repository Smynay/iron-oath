import Matter from "matter-js";
import { WEAPONS, WORLD } from "./config";
import type { WeaponId } from "./config";
import type { BodyKind, BodySnapshot, Side } from "./types";

export interface BodyMeta {
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  kind: BodyKind;
  side: Side;
  weapon?: WeaponId;
}

export const bodyMeta = new Map<number, BodyMeta>();

const COLLISION_CATEGORY = { castle: 0x0002, boundary: 0x0004 } as const;

export function createPhysicsWorld(
  onCollision: (a: Matter.Body, b: Matter.Body) => void,
): Matter.Engine {
  bodyMeta.clear();
  const engine = Matter.Engine.create({
    enableSleeping: true,
    positionIterations: 8,
    velocityIterations: 6,
  });
  engine.gravity.y = 1;
  const ground = Matter.Bodies.rectangle(
    WORLD.width / 2,
    WORLD.ground + 60,
    WORLD.width + 400,
    120,
    {
      isStatic: true,
      friction: 0.9,
      label: "ground",
    },
  );
  const boundaryOptions = {
    isStatic: true,
    label: "world-boundary",
    collisionFilter: {
      category: COLLISION_CATEGORY.boundary,
      mask: COLLISION_CATEGORY.castle,
    },
  };
  Matter.Composite.add(engine.world, [
    ground,
    Matter.Bodies.rectangle(-100, WORLD.height / 2, 200, WORLD.height * 3, boundaryOptions),
    Matter.Bodies.rectangle(
      WORLD.width + 100,
      WORLD.height / 2,
      200,
      WORLD.height * 3,
      boundaryOptions,
    ),
    Matter.Bodies.rectangle(WORLD.width / 2, -100, WORLD.width + 400, 200, boundaryOptions),
  ]);
  Matter.Events.on(engine, "collisionStart", ({ pairs }) => {
    for (const pair of pairs) onCollision(pair.bodyA, pair.bodyB);
  });
  return engine;
}

function addBody(engine: Matter.Engine, body: Matter.Body, meta: BodyMeta): void {
  bodyMeta.set(body.id, meta);
  Matter.Composite.add(engine.world, body);
}

function addBrick(
  engine: Matter.Engine,
  x: number,
  y: number,
  side: Side,
  width = 44,
  height = 32,
): void {
  const body = Matter.Bodies.rectangle(x, y, width, height, {
    friction: 0.82,
    frictionStatic: 1,
    restitution: 0.03,
    density: 0.004,
    sleepThreshold: 90,
    collisionFilter: { category: COLLISION_CATEGORY.castle },
    label: `${side}-brick`,
  });
  addBody(engine, body, { width, height, hp: 115, maxHp: 115, kind: "brick", side });
}

export function buildCastle(engine: Matter.Engine, side: Side): void {
  const center = side === "left" ? 270 : WORLD.width - 270;
  for (const offset of [-100, -66, -32, 32, 66, 100]) {
    const tower = Math.abs(offset) === 100;
    const rows = tower ? 5 : 3;
    for (let row = 0; row < rows; row += 1) {
      addBrick(engine, center + offset, WORLD.ground - 16 - row * 32, side, 32, 30);
    }
    if (tower) {
      addBrick(engine, center + offset - 13, WORLD.ground - 174, side, 20, 22);
      addBrick(engine, center + offset + 13, WORLD.ground - 174, side, 20, 22);
    }
  }
  const width = 70;
  const height = 118;
  const core = Matter.Bodies.rectangle(center, WORLD.ground - height / 2, width, height, {
    friction: 0.9,
    density: 0.006,
    sleepThreshold: 120,
    collisionFilter: { category: COLLISION_CATEGORY.castle },
    label: `${side}-core`,
  });
  addBody(engine, core, { width, height, hp: 720, maxHp: 720, kind: "core", side });
}

function createProjectile(
  side: Side,
  weapon: WeaponId,
  angle: number,
  speed: number,
  radius: number,
  offset: number,
): Matter.Body {
  const direction = side === "left" ? 1 : -1;
  const originX = side === "left" ? 432 : WORLD.width - 432;
  const originY = WORLD.ground - 66;
  const radians = ((angle + offset) * Math.PI) / 180;
  const actualRadius = weapon === "ram" ? 22 : radius;
  const body =
    weapon === "ram"
      ? Matter.Bodies.rectangle(originX, originY, 54, 24, {
          density: 0.015,
          frictionAir: 0.004,
          collisionFilter: { group: -1 },
          label: "projectile",
        })
      : Matter.Bodies.circle(originX, originY, actualRadius, {
          density: 0.012,
          restitution: 0.12,
          frictionAir: 0.002,
          collisionFilter: { group: -1 },
          label: "projectile",
        });
  Matter.Body.setVelocity(body, {
    x: Math.cos(radians) * speed * direction,
    y: -Math.sin(radians) * speed,
  });
  Matter.Body.setAngularVelocity(body, direction * 0.16);
  return body;
}

export function spawnProjectile(
  engine: Matter.Engine,
  side: Side,
  weapon: WeaponId,
  angle: number,
  speed: number,
  radius: number,
  offset = 0,
): void {
  const body = createProjectile(side, weapon, angle, speed, radius, offset);
  const actualRadius = weapon === "ram" ? 22 : radius;
  addBody(engine, body, {
    width: weapon === "ram" ? 54 : actualRadius * 2,
    height: weapon === "ram" ? 24 : actualRadius * 2,
    hp: 1,
    maxHp: 1,
    kind: weapon === "ram" ? "ram" : "projectile",
    side,
    weapon,
  });
}

export function projectileSpeed(weapon: WeaponId, power: number): number {
  return WEAPONS[weapon].speed * 0.55 * (0.5 + power / 100);
}

export function predictProjectilePaths(
  side: Side,
  weapon: WeaponId,
  angle: number,
  power: number,
): { x: number; y: number }[][] {
  const speed = projectileSpeed(weapon, power);
  const radius = WEAPONS[weapon].radius;
  const offsets = weapon === "scatter" ? [-6, 0, 6] : [0];
  return offsets.map((offset) => {
    const engine = Matter.Engine.create({ enableSleeping: false });
    const body = createProjectile(side, weapon, angle, speed, radius, offset);
    Matter.Composite.add(engine.world, body);
    const points: { x: number; y: number }[] = [];
    for (let tick = 1; tick < 65; tick += 1) {
      Matter.Engine.update(engine, 1000 / 60);
      if (tick >= 3 && (tick - 3) % 4 === 0)
        points.push({ x: body.position.x, y: body.position.y });
      if (body.position.y > WORLD.ground) break;
    }
    return points;
  });
}

export function removeBody(engine: Matter.Engine, body: Matter.Body): void {
  bodyMeta.delete(body.id);
  Matter.Composite.remove(engine.world, body);
}

export function getSnapshotBodies(engine: Matter.Engine): BodySnapshot[] {
  const snapshots: BodySnapshot[] = [];
  for (const body of Matter.Composite.allBodies(engine.world)) {
    const meta = bodyMeta.get(body.id);
    if (!meta) continue;
    const snapshot: BodySnapshot = {
      id: body.id,
      x: Math.round(body.position.x * 10) / 10,
      y: Math.round(body.position.y * 10) / 10,
      angle: Math.round(body.angle * 1000) / 1000,
      width: meta.width,
      height: meta.height,
      hp: Math.max(0, Math.round(meta.hp)),
      maxHp: Math.round(meta.maxHp),
      kind: meta.kind,
      side: meta.side,
    };
    if (meta.weapon) snapshot.weapon = meta.weapon;
    snapshots.push(snapshot);
  }
  return snapshots;
}

export function getCore(engine: Matter.Engine, side: Side): Matter.Body | undefined {
  return Matter.Composite.allBodies(engine.world).find((body) => {
    const meta = bodyMeta.get(body.id);
    return meta?.kind === "core" && meta.side === side;
  });
}
