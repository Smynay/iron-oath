import { WORLD } from "./config";
import type { BodySnapshot, GameSnapshot, Side } from "./types";
import { drawCannon, drawScenery } from "./scenery";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}
interface FloatText {
  x: number;
  y: number;
  life: number;
  text: string;
}

export class Renderer {
  private previous = new Map<number, BodySnapshot>();
  private particles: Particle[] = [];
  private texts: FloatText[] = [];
  private trails = new Map<number, { x: number; y: number }[]>();
  private lastTime = performance.now();

  constructor(private readonly canvas: HTMLCanvasElement) {}

  render(snapshot: GameSnapshot, localSide: Side, angle: number, power: number): void {
    const now = performance.now();
    const delta = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.trackChanges(snapshot.bodies);
    this.resize();
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    const scale = Math.min(this.canvas.width / WORLD.width, this.canvas.height / WORLD.height);
    const offsetX = (this.canvas.width - WORLD.width * scale) / 2;
    const offsetY = (this.canvas.height - WORLD.height * scale) / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#141413";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
    drawScenery(ctx);
    this.drawFlags(ctx);
    drawCannon(ctx, "left", localSide === "left" ? angle : 45);
    drawCannon(ctx, "right", localSide === "right" ? angle : 45);
    for (const body of snapshot.bodies) this.drawBody(ctx, body);
    this.drawTrails(ctx, snapshot.bodies);
    if (snapshot.phase === "playing") this.drawAim(ctx, localSide, angle, power);
    this.updateAndDrawEffects(ctx, delta);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  reset(): void {
    this.previous.clear();
    this.particles = [];
    this.texts = [];
    this.trails.clear();
    this.lastTime = performance.now();
  }

  gold(side: Side, amount: number): void {
    this.texts.push({
      x: side === "left" ? 405 : WORLD.width - 405,
      y: WORLD.ground - 130,
      life: 1,
      text: `+${amount}`,
    });
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(rect.width * ratio));
    const height = Math.max(1, Math.round(rect.height * ratio));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
  }

  private trackChanges(bodies: BodySnapshot[]): void {
    const current = new Map(bodies.map((body) => [body.id, body]));
    for (const [id, old] of this.previous) {
      if (current.has(id)) continue;
      if (old.kind !== "projectile" && old.kind !== "ram") {
        for (let i = 0; i < 12; i += 1) {
          this.particles.push({
            x: old.x,
            y: old.y,
            vx: (Math.random() - 0.5) * 240,
            vy: -Math.random() * 220,
            life: 0.7 + Math.random() * 0.5,
            color: "#a49b82",
            size: 4 + Math.random() * 8,
          });
        }
      }
      this.trails.delete(id);
    }
    this.previous = current;
  }

  private drawBody(ctx: CanvasRenderingContext2D, body: BodySnapshot): void {
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.angle);
    if (body.kind === "projectile") {
      ctx.fillStyle = body.weapon === "fire" ? "#ed8348" : "#252a29";
      ctx.beginPath();
      ctx.arc(0, 0, body.width / 2, 0, Math.PI * 2);
      ctx.fill();
      if (body.weapon === "fire") {
        ctx.strokeStyle = "#f2c94c";
        ctx.lineWidth = 4;
        ctx.stroke();
      }
    } else if (body.kind === "ram") {
      ctx.fillStyle = "#65452e";
      ctx.fillRect(-body.width / 2, -body.height / 2, body.width, body.height);
      ctx.fillStyle = "#b5b1a4";
      ctx.beginPath();
      ctx.moveTo(body.width / 2, -14);
      ctx.lineTo(body.width / 2 + 22, 0);
      ctx.lineTo(body.width / 2, 14);
      ctx.fill();
    } else {
      const health = body.hp / body.maxHp;
      ctx.fillStyle = body.side === "left" ? "#78858a" : "#8c7b70";
      ctx.fillRect(-body.width / 2, -body.height / 2, body.width, body.height);
      ctx.fillStyle = `rgba(20,20,19,${0.12 + (1 - health) * 0.55})`;
      ctx.fillRect(-body.width / 2, -body.height / 2, body.width, body.height);
      ctx.strokeStyle = "rgba(242,236,220,.24)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-body.width / 2 + 1, -body.height / 2 + 1, body.width - 2, body.height - 2);
      if (body.kind === "core") this.drawCore(ctx, body);
      if (health < 0.72) this.drawCrack(ctx, body.width, body.height);
    }
    ctx.restore();
  }

  private drawCore(ctx: CanvasRenderingContext2D, body: BodySnapshot): void {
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

  private drawCrack(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    ctx.strokeStyle = "rgba(20,20,19,.75)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -height / 2);
    ctx.lineTo(-5, -4);
    ctx.lineTo(6, 4);
    ctx.lineTo(-3, height / 2);
    ctx.moveTo(-5, -4);
    ctx.lineTo(-width / 3, 3);
    ctx.stroke();
  }

  private drawFlags(ctx: CanvasRenderingContext2D): void {
    for (const side of ["left", "right"] as const) {
      const x = side === "left" ? 270 : WORLD.width - 270;
      ctx.strokeStyle = "#282923";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x, WORLD.ground - 118);
      ctx.lineTo(x, WORLD.ground - 230);
      ctx.stroke();
      ctx.fillStyle = side === "left" ? "#83a6bb" : "#ce7665";
      ctx.beginPath();
      ctx.moveTo(x, WORLD.ground - 226);
      ctx.lineTo(x + (side === "left" ? 65 : -65), WORLD.ground - 208);
      ctx.lineTo(x, WORLD.ground - 184);
      ctx.fill();
    }
  }

  private drawAim(ctx: CanvasRenderingContext2D, side: Side, angle: number, power: number): void {
    const direction = side === "left" ? 1 : -1;
    const x = side === "left" ? 432 : WORLD.width - 432;
    const y = WORLD.ground - 66;
    const speed = 25 * 0.55 * (0.5 + power / 100);
    const vx = Math.cos((angle * Math.PI) / 180) * speed * direction;
    const vy = -Math.sin((angle * Math.PI) / 180) * speed;
    ctx.fillStyle = "rgba(242,236,220,.72)";
    for (let tick = 3; tick < 65; tick += 4) {
      const px = x + vx * tick;
      const py = y + vy * tick + 0.139 * tick * tick;
      if (py > WORLD.ground) break;
      ctx.beginPath();
      ctx.arc(px, py, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawTrails(ctx: CanvasRenderingContext2D, bodies: BodySnapshot[]): void {
    for (const body of bodies) {
      if (body.kind !== "projectile" && body.kind !== "ram") continue;
      const trail = this.trails.get(body.id) ?? [];
      trail.push({ x: body.x, y: body.y });
      if (trail.length > 9) trail.shift();
      this.trails.set(body.id, trail);
      if (body.weapon !== "fire") continue;
      ctx.strokeStyle = "rgba(229,184,92,.38)";
      ctx.lineWidth = 8;
      ctx.beginPath();
      trail.forEach((point, index) =>
        index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y),
      );
      ctx.stroke();
    }
  }

  private updateAndDrawEffects(ctx: CanvasRenderingContext2D, delta: number): void {
    this.particles = this.particles.filter((particle) => particle.life > 0);
    for (const particle of this.particles) {
      particle.life -= delta;
      particle.vy += 450 * delta;
      particle.x += particle.vx * delta;
      particle.y += particle.vy * delta;
      ctx.globalAlpha = Math.max(0, particle.life);
      ctx.fillStyle = particle.color;
      ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
    }
    this.texts = this.texts.filter((text) => text.life > 0);
    ctx.font = "bold 30px system-ui";
    ctx.textAlign = "center";
    for (const text of this.texts) {
      text.life -= delta;
      text.y -= 35 * delta;
      ctx.globalAlpha = Math.max(0, text.life);
      ctx.fillStyle = "#e5b85c";
      ctx.fillText(text.text, text.x, text.y);
    }
    ctx.globalAlpha = 1;
  }
}
