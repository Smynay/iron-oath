import { ZIGGURAT_TIER_WIDTHS } from "./config";
import type { BodySnapshot } from "./types";

export function traceZiggurat(
  ctx: CanvasRenderingContext2D,
  body: Pick<BodySnapshot, "width" | "height">,
): void {
  const halfWidth = body.width / 2;
  const halfHeight = body.height / 2;
  const [, middle, top] = ZIGGURAT_TIER_WIDTHS;
  ctx.moveTo(-halfWidth, halfHeight);
  ctx.lineTo(-halfWidth, halfHeight / 3);
  ctx.lineTo(-halfWidth * middle, halfHeight / 3);
  ctx.lineTo(-halfWidth * middle, -halfHeight / 3);
  ctx.lineTo(-halfWidth * top, -halfHeight / 3);
  ctx.lineTo(-halfWidth * top, -halfHeight);
  ctx.lineTo(halfWidth * top, -halfHeight);
  ctx.lineTo(halfWidth * top, -halfHeight / 3);
  ctx.lineTo(halfWidth * middle, -halfHeight / 3);
  ctx.lineTo(halfWidth * middle, halfHeight / 3);
  ctx.lineTo(halfWidth, halfHeight / 3);
  ctx.lineTo(halfWidth, halfHeight);
  ctx.closePath();
}

export function drawCore(ctx: CanvasRenderingContext2D, body: BodySnapshot): void {
  const base = body.height / 2;
  const doorRadius = body.width * 0.15;
  const lintel = base - body.height * 0.22;
  ctx.fillStyle = "#24251f";
  ctx.fillRect(-doorRadius, lintel, doorRadius * 2, base - lintel);
  ctx.beginPath();
  ctx.arc(0, lintel, doorRadius, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = body.side === "left" ? "#9fc6d7" : "#e49a87";
  const windowX = body.width * 0.22;
  const windowWidth = body.width * 0.08;
  const windowHeight = body.height * 0.13;
  ctx.fillRect(-windowX - windowWidth / 2, -windowHeight / 2, windowWidth, windowHeight);
  ctx.fillRect(windowX - windowWidth / 2, -windowHeight / 2, windowWidth, windowHeight);
  ctx.strokeStyle = "#d7c699";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-body.width * 0.09, -body.height * 0.39);
  ctx.lineTo(0, -body.height * 0.29);
  ctx.lineTo(body.width * 0.09, -body.height * 0.39);
  ctx.stroke();
}

export function drawCoreFlag(ctx: CanvasRenderingContext2D, body: BodySnapshot): void {
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  const roof = -body.height / 2;
  ctx.strokeStyle = "#282923";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, roof);
  ctx.lineTo(0, roof - 62);
  ctx.stroke();
  ctx.fillStyle = body.side === "left" ? "#83a6bb" : "#ce7665";
  ctx.beginPath();
  ctx.moveTo(0, roof - 60);
  ctx.lineTo(body.side === "left" ? 44 : -44, roof - 47);
  ctx.lineTo(0, roof - 33);
  ctx.fill();
  ctx.restore();
}
