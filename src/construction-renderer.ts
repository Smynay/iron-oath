import { CONSTRUCTION, WORLD, ZIGGURATS } from "./config";
import { constructionPosition } from "./construction";
import { traceZiggurat } from "./core-renderer";
import type { BuildTool, GameSnapshot, Side } from "./types";

export interface ConstructionPreview {
  tool: BuildTool;
  column: number;
  row: number;
  beamStart: number | null;
}

export function drawBeams(ctx: CanvasRenderingContext2D, snapshot: GameSnapshot): void {
  if (snapshot.beams.length === 0) return;
  const byId = new Map(snapshot.bodies.map((body) => [body.id, body]));
  ctx.save();
  ctx.lineCap = "round";
  for (const beam of snapshot.beams) {
    const from = byId.get(beam.from);
    const to = byId.get(beam.to);
    if (!from || !to) continue;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.strokeStyle = "#4f3424";
    ctx.lineWidth = 11;
    ctx.stroke();
    ctx.strokeStyle = "#e5b85c";
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawConstructionGrid(ctx: CanvasRenderingContext2D, side: Side): void {
  const x = side === "left" ? CONSTRUCTION.x : WORLD.width - CONSTRUCTION.x - CONSTRUCTION.width;
  const y = WORLD.ground - CONSTRUCTION.rows * CONSTRUCTION.cellHeight;
  ctx.save();
  ctx.strokeStyle = "rgba(242,236,220,.18)";
  ctx.lineWidth = Math.max(1, 1 / ctx.getTransform().a);
  for (let column = 0; column <= CONSTRUCTION.columns; column += 1) {
    const lineX = x + column * CONSTRUCTION.cellWidth;
    ctx.beginPath();
    ctx.moveTo(lineX, y);
    ctx.lineTo(lineX, WORLD.ground);
    ctx.stroke();
  }
  for (let row = 0; row <= CONSTRUCTION.rows; row += 1) {
    const lineY = y + row * CONSTRUCTION.cellHeight;
    ctx.beginPath();
    ctx.moveTo(x, lineY);
    ctx.lineTo(x + CONSTRUCTION.width, lineY);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawConstructionPreview(
  ctx: CanvasRenderingContext2D,
  side: Side,
  preview: ConstructionPreview | null,
  snapshot: GameSnapshot,
): void {
  if (!preview) return;
  const point = constructionPosition(side, preview.column, preview.row);
  ctx.save();
  ctx.globalAlpha = 0.55;
  if (typeof preview.tool === "object") {
    const definition = ZIGGURATS[preview.tool.ziggurat];
    ctx.translate(point.x, WORLD.ground - definition.height / 2);
    ctx.fillStyle = "#e5b85c";
    ctx.beginPath();
    traceZiggurat(ctx, definition);
    ctx.fill();
  } else if (preview.tool === "erase" || preview.tool === "beam") {
    ctx.strokeStyle = preview.tool === "beam" ? "#e5b85c" : "#ce7665";
    ctx.lineWidth = 3;
    ctx.strokeRect(
      point.x - CONSTRUCTION.cellWidth / 2,
      point.y - CONSTRUCTION.cellHeight / 2,
      CONSTRUCTION.cellWidth,
      CONSTRUCTION.cellHeight,
    );
    const anchor = snapshot.bodies.find((body) => body.id === preview.beamStart);
    if (anchor) {
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y);
      ctx.lineTo(point.x, point.y);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle =
      preview.tool === "wood" ? "#9a6b42" : preview.tool === "iron" ? "#59656c" : "#78858a";
    ctx.fillRect(
      point.x - CONSTRUCTION.cellWidth / 2,
      point.y - CONSTRUCTION.cellHeight / 2,
      CONSTRUCTION.cellWidth,
      CONSTRUCTION.cellHeight,
    );
  }
  ctx.restore();
}
