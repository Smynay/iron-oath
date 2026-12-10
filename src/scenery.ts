import { CANNON_INSET, WORLD } from "./config";

export function drawScenery(ctx: CanvasRenderingContext2D): void {
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD.ground);
  sky.addColorStop(0, "#172a32");
  sky.addColorStop(0.58, "#49656a");
  sky.addColorStop(1, "#d39a6c");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  ctx.fillStyle = "rgba(242,236,220,.68)";
  ctx.beginPath();
  ctx.arc(790, 160, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(242,236,220,.09)";
  ctx.beginPath();
  ctx.arc(790, 160, 92, 0, Math.PI * 2);
  ctx.fill();

  drawCloud(ctx, 230, 130, 1.1);
  drawCloud(ctx, 1160, 210, 0.8);
  drawCloud(ctx, 920, 82, 0.55);

  ctx.fillStyle = "#34494a";
  ctx.beginPath();
  ctx.moveTo(0, 480);
  for (let x = 0; x <= WORLD.width; x += 100) {
    const y = 370 + Math.sin(x * 0.008) * 62 + Math.sin(x * 0.021) * 25;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(WORLD.width, WORLD.ground);
  ctx.lineTo(0, WORLD.ground);
  ctx.fill();

  ctx.fillStyle = "#263b38";
  ctx.beginPath();
  ctx.moveTo(0, 545);
  for (let x = 0; x <= WORLD.width; x += 70) ctx.lineTo(x, 490 + Math.sin(x * 0.014) * 42);
  ctx.lineTo(WORLD.width, WORLD.ground);
  ctx.lineTo(0, WORLD.ground);
  ctx.fill();

  for (let x = 25; x < WORLD.width; x += 83) {
    if ((x > 150 && x < 480) || (x > 1120 && x < 1460)) continue;
    drawPine(ctx, x, WORLD.ground - 5, 0.7 + ((x * 13) % 30) / 100);
  }

  const earth = ctx.createLinearGradient(0, WORLD.ground, 0, WORLD.height);
  earth.addColorStop(0, "#263c30");
  earth.addColorStop(0.08, "#17291f");
  earth.addColorStop(1, "#101b17");
  ctx.fillStyle = earth;
  ctx.fillRect(0, WORLD.ground, WORLD.width, WORLD.height - WORLD.ground);
  ctx.fillStyle = "#789166";
  ctx.fillRect(0, WORLD.ground, WORLD.width, 5);
  ctx.fillStyle = "rgba(242,236,220,.1)";
  for (let x = 0; x < WORLD.width; x += 47) ctx.fillRect(x, WORLD.ground + 18 + (x % 3) * 8, 22, 3);
}

function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = "rgba(226,226,207,.14)";
  ctx.beginPath();
  ctx.ellipse(0, 0, 86, 20, 0, 0, Math.PI * 2);
  ctx.ellipse(-35, -12, 38, 25, 0, 0, Math.PI * 2);
  ctx.ellipse(20, -18, 48, 32, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPine(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = "#142a25";
  ctx.fillRect(-3, -48, 6, 48);
  for (let level = 0; level < 3; level += 1) {
    ctx.beginPath();
    ctx.moveTo(0, -112 + level * 26);
    ctx.lineTo(-30 + level * 4, -42 + level * 17);
    ctx.lineTo(30 - level * 4, -42 + level * 17);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawCannon(
  ctx: CanvasRenderingContext2D,
  side: "left" | "right",
  angle: number,
): void {
  const left = side === "left";
  const x = left ? CANNON_INSET : WORLD.width - CANNON_INSET;
  const y = WORLD.ground - 25;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(left ? 1 : -1, 1);
  ctx.fillStyle = "#191b18";
  ctx.beginPath();
  ctx.arc(-12, 0, 19, 0, Math.PI * 2);
  ctx.arc(18, 0, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#8d6742";
  ctx.beginPath();
  ctx.arc(-12, 0, 11, 0, Math.PI * 2);
  ctx.arc(18, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate((-angle * Math.PI) / 180);
  ctx.fillStyle = "#272b28";
  ctx.fillRect(-8, -35, 75, 20);
  ctx.fillStyle = "#667068";
  ctx.fillRect(50, -35, 8, 20);
  ctx.restore();
}
