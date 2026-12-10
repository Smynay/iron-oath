import Matter from "matter-js";
import type { BeamEndpoints } from "./types";

interface Beam {
  endpoints: BeamEndpoints;
  joints: Matter.Constraint[];
}

const worldBeams = new WeakMap<Matter.Engine, Beam[]>();

export function beamEndpoints(engine: Matter.Engine): BeamEndpoints[] {
  return (worldBeams.get(engine) ?? []).map(({ endpoints }) => endpoints);
}

export function addBeam(engine: Matter.Engine, from: Matter.Body, to: Matter.Body): void {
  const midpoint = {
    x: (from.position.x + to.position.x) / 2,
    y: (from.position.y + to.position.y) / 2,
  };
  const attachmentOffsets = [-16, 16];
  const joints = attachmentOffsets.map((offset) =>
    Matter.Constraint.create({
      bodyA: from,
      bodyB: to,
      pointA: { x: midpoint.x - from.position.x, y: midpoint.y + offset - from.position.y },
      pointB: { x: midpoint.x - to.position.x, y: midpoint.y + offset - to.position.y },
      length: 0,
      stiffness: 0.15,
      damping: 0.15,
    }),
  );
  const beams = worldBeams.get(engine) ?? [];
  beams.push({ endpoints: { from: from.id, to: to.id }, joints });
  worldBeams.set(engine, beams);
  Matter.Composite.add(engine.world, joints);
}

export function removeBeams(
  engine: Matter.Engine,
  { from, to }: { from: number; to?: number },
): number {
  const beams = worldBeams.get(engine);
  if (!beams) return 0;
  const remaining = beams.filter(({ endpoints, joints }) => {
    const touchesFrom = endpoints.from === from || endpoints.to === from;
    const touchesTo = to === undefined || endpoints.from === to || endpoints.to === to;
    if (!touchesFrom || !touchesTo) return true;
    Matter.Composite.remove(engine.world, joints);
    return false;
  });
  worldBeams.set(engine, remaining);
  return beams.length - remaining.length;
}
