import Matter from "matter-js";
import { CANNON_INSET, WEAPONS, WORLD } from "./config";
import type { BlockId, WeaponId, ZigguratId } from "./config";
import type { BodyKind, BodySnapshot, Side } from "./types";
import { removeBeams } from "./beams";

export interface BodyMeta {
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  kind: BodyKind;
  side: Side;
  weapon?: WeaponId;
  block?: BlockId;
  ziggurat?: ZigguratId;
}

export const bodyMeta = new Map<number, BodyMeta>();

export const CASTLE_COLLISION_CATEGORY = 0x0002;
const BOUNDARY_COLLISION_CATEGORY = 0x0004;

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
      category: BOUNDARY_COLLISION_CATEGORY,
      mask: CASTLE_COLLISION_CATEGORY,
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
    const handled = new Set<string>();
    for (const { collision } of pairs) {
      const { parentA, parentB } = collision;
      const key = `${Math.min(parentA.id, parentB.id)}:${Math.max(parentA.id, parentB.id)}`;
      if (handled.has(key)) continue;
      handled.add(key);
      onCollision(parentA, parentB);
    }
  });
  return engine;
}

function addBody(engine: Matter.Engine, body: Matter.Body, meta: BodyMeta): void {
  bodyMeta.set(body.id, meta);
  Matter.Composite.add(engine.world, body);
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
  const originX = side === "left" ? CANNON_INSET : WORLD.width - CANNON_INSET;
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

export function removeBody(engine: Matter.Engine, body: Matter.Body): number {
  const removedBeams = removeBeams(engine, { from: body.id });
  bodyMeta.delete(body.id);
  Matter.Composite.remove(engine.world, body);
  return removedBeams;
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
    if (meta.block) snapshot.block = meta.block;
    if (meta.ziggurat) snapshot.ziggurat = meta.ziggurat;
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
