import Matter from "matter-js";
import { BEAM, BLOCKS, CONSTRUCTION, WORLD, ZIGGURATS, ZIGGURAT_TIER_WIDTHS } from "./config";
import type { BlockId, ZigguratId } from "./config";
import type { GameCommand, PlayerState, Side } from "./types";
import { bodyMeta, CASTLE_COLLISION_CATEGORY, getCore, removeBody } from "./world";
import { addBeam, removeBeams } from "./beams";

type ConstructionCommand = Extract<
  GameCommand,
  { type: "place" | "remove" | "beam" | "core" | "ready" }
>;
interface ConstructionContext {
  engine: Matter.Engine;
  players: Record<Side, PlayerState>;
  side: Side;
}
interface ConstructionResult {
  accepted: boolean;
  event: string;
}

export function constructionPosition(
  side: Side,
  column: number,
  row: number,
): { x: number; y: number } {
  const localX = CONSTRUCTION.x + column * CONSTRUCTION.cellWidth + CONSTRUCTION.cellWidth / 2;
  return {
    x: side === "left" ? localX : WORLD.width - localX,
    y: WORLD.ground - row * CONSTRUCTION.cellHeight - CONSTRUCTION.cellHeight / 2,
  };
}

function overlaps(
  engine: Matter.Engine,
  x: number,
  y: number,
  width: number,
  height: number,
  ignoredId?: number,
): boolean {
  return Matter.Composite.allBodies(engine.world).some((body) => {
    const meta = bodyMeta.get(body.id);
    if (body.id === ignoredId || !meta) return false;
    return (
      Math.abs(body.position.x - x) * 2 < meta.width + width &&
      Math.abs(body.position.y - y) * 2 < meta.height + height
    );
  });
}

export function placeBlock(
  engine: Matter.Engine,
  side: Side,
  id: BlockId,
  column: number,
  row: number,
): Matter.Body | undefined {
  if (
    !Number.isInteger(column) ||
    !Number.isInteger(row) ||
    column < 0 ||
    column >= CONSTRUCTION.columns ||
    row < 0 ||
    row >= CONSTRUCTION.rows
  )
    return undefined;
  const { x, y } = constructionPosition(side, column, row);
  if (overlaps(engine, x, y, CONSTRUCTION.cellWidth, CONSTRUCTION.cellHeight)) return undefined;
  const definition = BLOCKS[id];
  const body = Matter.Bodies.rectangle(x, y, CONSTRUCTION.cellWidth, CONSTRUCTION.cellHeight, {
    friction: 0.82,
    frictionStatic: 1,
    restitution: 0.03,
    density: definition.density,
    sleepThreshold: 90,
    collisionFilter: { category: CASTLE_COLLISION_CATEGORY },
    label: `${side}-brick`,
  });
  bodyMeta.set(body.id, {
    width: CONSTRUCTION.cellWidth,
    height: CONSTRUCTION.cellHeight,
    hp: definition.hp,
    maxHp: definition.hp,
    kind: "brick",
    side,
    block: id,
  });
  Matter.Composite.add(engine.world, body);
  return body;
}

export function placeZiggurat(
  engine: Matter.Engine,
  side: Side,
  placement: { ziggurat: ZigguratId; column?: number | undefined },
): Matter.Body | undefined {
  const { ziggurat: id, column } = placement;
  const definition = ZIGGURATS[id];
  const previous = getCore(engine, side);
  const targetColumn = column ?? Math.floor(CONSTRUCTION.columns / 2);
  if (!Number.isInteger(targetColumn) || targetColumn < 0 || targetColumn >= CONSTRUCTION.columns)
    return undefined;
  const x =
    column === undefined && previous
      ? previous.position.x
      : constructionPosition(side, targetColumn, 0).x;
  const localX = side === "left" ? x : WORLD.width - x;
  if (
    localX - definition.width / 2 < CONSTRUCTION.x ||
    localX + definition.width / 2 > CONSTRUCTION.x + CONSTRUCTION.width
  )
    return undefined;
  const y = WORLD.ground - definition.height / 2;
  if (overlaps(engine, x, y, definition.width, definition.height, previous?.id)) return undefined;
  if (previous) removeBody(engine, previous);
  const tierHeight = definition.height / ZIGGURAT_TIER_WIDTHS.length;
  const parts = ZIGGURAT_TIER_WIDTHS.map((widthRatio, tier) =>
    Matter.Bodies.rectangle(
      x,
      WORLD.ground - tierHeight * (tier + 0.5),
      definition.width * widthRatio,
      tierHeight,
      { density: 0.006 },
    ),
  );
  const body = Matter.Body.create({
    parts,
    friction: 0.9,
    sleepThreshold: 120,
    collisionFilter: { category: CASTLE_COLLISION_CATEGORY },
    label: `${side}-core`,
  });
  Matter.Body.setCentre(body, { x, y });
  bodyMeta.set(body.id, {
    width: definition.width,
    height: definition.height,
    hp: definition.hp,
    maxHp: definition.hp,
    kind: "core",
    side,
    ziggurat: id,
  });
  Matter.Composite.add(engine.world, body);
  return body;
}

function reject(message: string): ConstructionResult {
  return { accepted: false, event: message };
}

export function applyConstructionCommand(
  context: ConstructionContext,
  command: ConstructionCommand,
): ConstructionResult {
  const { engine, players, side } = context;
  const player = players[side];
  if (player.ready) return reject("Крепость уже готова к осаде");
  switch (command.type) {
    case "place": {
      const definition = BLOCKS[command.block];
      if (player.buildGold < definition.cost) return reject("Недостаточно строительного золота");
      const body = placeBlock(engine, side, command.block, command.column, command.row);
      if (!body) return reject("Эта клетка занята или находится вне зоны строительства");
      player.buildGold -= definition.cost;
      return { accepted: true, event: `${definition.name}: блок установлен` };
    }
    case "beam": {
      const bodies = Matter.Composite.allBodies(engine.world);
      const from = bodies.find((body) => body.id === command.from);
      const to = bodies.find((body) => body.id === command.to);
      if (
        !from ||
        !to ||
        from === to ||
        ![from, to].every((body) => {
          const meta = bodyMeta.get(body.id);
          return meta?.kind === "brick" && meta.side === side;
        })
      )
        return reject("Балка должна соединять два ваших блока");
      if (removeBeams(engine, command)) {
        player.buildGold += BEAM.cost;
        return { accepted: true, event: `Балка снята: +${BEAM.cost} золота` };
      }
      if (
        Math.hypot(from.position.x - to.position.x, from.position.y - to.position.y) >
        BEAM.maxLength
      )
        return reject("Блоки слишком далеко друг от друга");
      if (player.buildGold < BEAM.cost) return reject("Недостаточно строительного золота");
      addBeam(engine, from, to);
      player.buildGold -= BEAM.cost;
      return { accepted: true, event: "Балка установлена" };
    }
    case "core": {
      const previous = getCore(engine, side);
      const previousMeta = previous ? bodyMeta.get(previous.id) : undefined;
      const previousCost = previousMeta?.ziggurat ? ZIGGURATS[previousMeta.ziggurat].cost : 0;
      if (
        previous &&
        previousMeta?.ziggurat === command.ziggurat &&
        (command.column === undefined ||
          previous.position.x === constructionPosition(side, command.column, 0).x)
      )
        return { accepted: true, event: "Этот зиккурат уже выбран" };
      const definition = ZIGGURATS[command.ziggurat];
      const available = player.buildGold + previousCost;
      if (available < definition.cost) return reject("Недостаточно строительного золота");
      const body = placeZiggurat(engine, side, command);
      if (!body) return reject("Для зиккурата нужно свободное место внутри своей зоны");
      player.buildGold = available - definition.cost;
      return { accepted: true, event: `${definition.name} зиккурат: ядро установлено` };
    }
    case "remove": {
      const body = Matter.Composite.allBodies(engine.world).find(
        (candidate) => candidate.id === command.bodyId,
      );
      const meta = body ? bodyMeta.get(body.id) : undefined;
      if (!body || !meta || meta.side !== side || (!meta.block && !meta.ziggurat))
        return reject("Здесь нет вашего строительного блока");
      const refund = meta.block
        ? BLOCKS[meta.block].cost
        : meta.ziggurat
          ? ZIGGURATS[meta.ziggurat].cost
          : 0;
      const totalRefund = refund + removeBody(engine, body) * BEAM.cost;
      player.buildGold += totalRefund;
      return { accepted: true, event: `Блок убран: +${totalRefund} золота` };
    }
    case "ready": {
      if (!getCore(engine, side)) return reject("Сначала выберите зиккурат для ядра");
      player.ready = true;
      return {
        accepted: true,
        event: players[side === "left" ? "right" : "left"].ready
          ? "Осада начинается"
          : "Крепость готова. Ожидание соперника",
      };
    }
    default: {
      const unreachable: never = command;
      throw new TypeError(`Неизвестная команда строительства: ${String(unreachable)}`);
    }
  }
}

export function buildTrainingFortress(context: ConstructionContext): void {
  applyConstructionCommand(context, { type: "core", ziggurat: "medium" });
  for (const column of [5, 6, 12, 13]) {
    for (const row of [0, 1])
      applyConstructionCommand(context, { type: "place", block: "stone", column, row });
  }
  for (const column of [14, 15])
    applyConstructionCommand(context, { type: "place", block: "wood", column, row: 0 });
  applyConstructionCommand(context, { type: "ready" });
}
