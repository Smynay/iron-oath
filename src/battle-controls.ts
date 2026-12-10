import { CANNON_INSET, WEAPON_IDS, WORLD } from "./config";
import type { WeaponId } from "./config";
import type { GameCommand, Side } from "./types";

interface BattleKeyContext {
  weapon: WeaponId;
  angle: number;
  power: number;
  setWeapon: (weapon: WeaponId) => void;
  setAngle: (angle: number) => void;
  setPower: (power: number) => void;
  issue: (command: GameCommand) => void;
}

export function pointerToWorld(
  canvas: HTMLCanvasElement,
  event: PointerEvent,
): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(canvas.width / WORLD.width, canvas.height / WORLD.height);
  const offsetX = (canvas.width - WORLD.width * scale) / 2;
  const offsetY = (canvas.height - WORLD.height * scale) / 2;
  return {
    x: (((event.clientX - rect.left) * canvas.width) / rect.width - offsetX) / scale,
    y: (((event.clientY - rect.top) * canvas.height) / rect.height - offsetY) / scale,
  };
}

export function aimFromPointer(
  canvas: HTMLCanvasElement,
  side: Side,
  event: PointerEvent,
): { angle: number; power: number } {
  const { x, y } = pointerToWorld(canvas, event);
  const cannonX = side === "left" ? CANNON_INSET : WORLD.width - CANNON_INSET;
  const cannonY = WORLD.ground - 66;
  const forward = side === "left" ? x - cannonX : cannonX - x;
  return {
    angle: Math.max(
      15,
      Math.min(80, (Math.atan2(cannonY - y, Math.max(20, forward)) * 180) / Math.PI),
    ),
    power: Math.max(30, Math.min(100, Math.hypot(forward, cannonY - y) / 9)),
  };
}

export function handleBattleKey(event: KeyboardEvent, context: BattleKeyContext): void {
  const key = event.key || event.code;
  const weapon = WEAPON_IDS[Number(key) - 1];
  if (weapon) {
    context.setWeapon(weapon);
    return;
  }
  switch (key) {
    case " ":
    case "Space":
      event.preventDefault();
      if (!event.repeat) context.issue({ type: "click" });
      break;
    case "Enter":
      event.preventDefault();
      if (!event.repeat)
        context.issue({
          type: "fire",
          weapon: context.weapon,
          angle: context.angle,
          power: context.power,
        });
      break;
    case "ArrowUp":
      event.preventDefault();
      context.setAngle(Math.min(80, context.angle + 1));
      break;
    case "ArrowDown":
      event.preventDefault();
      context.setAngle(Math.max(15, context.angle - 1));
      break;
    case "ArrowLeft":
      event.preventDefault();
      context.setPower(Math.max(30, context.power - 2));
      break;
    case "ArrowRight":
      event.preventDefault();
      context.setPower(Math.min(100, context.power + 2));
      break;
  }
}
