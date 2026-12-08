import type { BodySnapshot } from "./types";

export function traceZiggurat(ctx: CanvasRenderingContext2D, body: BodySnapshot): void {
  const halfWidth = body.width / 2;
  const halfHeight = body.height / 2;
  ctx.moveTo(-halfWidth, halfHeight);
  ctx.lineTo(-halfWidth, halfHeight / 3);
  ctx.lineTo(-halfWidth / 1.5, halfHeight / 3);
  ctx.lineTo(-halfWidth / 1.5, -halfHeight / 3);
  ctx.lineTo(-halfWidth / 3, -halfHeight / 3);
  ctx.lineTo(-halfWidth / 3, -halfHeight);
  ctx.lineTo(halfWidth / 3, -halfHeight);
  ctx.lineTo(halfWidth / 3, -halfHeight / 3);
  ctx.lineTo(halfWidth / 1.5, -halfHeight / 3);
  ctx.lineTo(halfWidth / 1.5, halfHeight / 3);
  ctx.lineTo(halfWidth, halfHeight / 3);
  ctx.closePath();
}

export function drawCore(ctx: CanvasRenderingContext2D, body: BodySnapshot): void {
  ctx.fillStyle = "#24251f";
  ctx.fillRect(-13, 12, 26, 47);
  ctx.beginPath();
  ctx.arc(0, 12, 13, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = body.side === "left" ? "#9fc6d7" : "#e49a87";
  ctx.fillRect(-body.width / 2 + 10, -body.height / 2 + 18, 10, 16);
  ctx.fillRect(body.width / 2 - 20, -body.height / 2 + 18, 10, 16);
  ctx.strokeStyle = "#d7c699";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-15, -22);
  ctx.lineTo(0, -8);
  ctx.lineTo(15, -22);
  ctx.stroke();
}
