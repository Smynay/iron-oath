import "./style.css";
import { Game } from "./game";
import { PeerConnection } from "./network";
import { PeerFlow } from "./peer-flow";
import { SnapshotInterpolation } from "./snapshot-interpolation";
import { Renderer } from "./renderer";
import { UI } from "./ui";
import type { UiAction } from "./ui";
import { WEAPON_IDS, WORLD } from "./config";
import type { WeaponId } from "./config";
import type { GameCommand, GameSnapshot, Side } from "./types";
import type { RouletteColor } from "./roulette";

const root = document.getElementById("app");
if (!root) throw new TypeError("Корневой элемент не найден");

let game = new Game();
let snapshot: GameSnapshot = game.snapshot();
let localSide: Side = "left";
let authority = true;
let training = false;
let selected: WeaponId = "stone";
let angle = 45;
let power = 65;
const snapshotInterpolation = new SnapshotInterpolation();

const peer = new PeerConnection({
  onOpen: () => {
    training = false;
    snapshotInterpolation.clear();
    if (authority) {
      game.restart();
      snapshot = game.snapshot();
      peer.sendSnapshot(snapshot);
    }
    renderer.reset();
    ui.showGame();
  },
  onSnapshot: (next) => {
    snapshot = next;
    snapshotInterpolation.push(next, performance.now());
  },
  onCommand: (command) => {
    if (authority) game.command("right", command);
  },
  onStatus: (status) =>
    ui.networkStatus(status, status.includes("failed") || status.includes("Ошибка")),
});

const ui = new UI(root, {
  action: (action) => handleAction(action),
  minigame: (command) => issue(command),
  weapon: (weapon) => {
    selected = weapon;
  },
  roulette: (color: RouletteColor, stake: number) => issue({ type: "roulette", color, stake }),
  upgrade: (upgrade) => issue({ type: "upgrade", upgrade }),
  slotSpin: () => issue({ type: "slotSpin" }),
});
const renderer = new Renderer(ui.canvas);
const peerFlow = new PeerFlow(peer, ui);

function issue(command: GameCommand): void {
  if (authority) {
    const accepted = game.command(localSide, command);
    if (accepted && command.type === "click")
      renderer.gold(localSide, 2 + game.snapshot().players[localSide].economyLevel);
  } else {
    peer.sendCommand(command);
    if (command.type === "click")
      renderer.gold(localSide, 2 + snapshot.players[localSide].economyLevel);
  }
}

function startTraining(): void {
  peer.close();
  authority = true;
  training = true;
  localSide = "left";
  game.restart();
  snapshot = game.snapshot();
  renderer.reset();
  ui.showGame();
}

function returnToMenu(): void {
  peer.close();
  authority = true;
  training = false;
  localSide = "left";
  game = new Game();
  snapshot = game.snapshot();
  ui.showMenu();
}

function handleAction(action: UiAction): void {
  switch (action) {
    case "training":
      startTraining();
      break;
    case "theme":
      toggleTheme();
      break;
    case "help":
      ui.showHelp(true);
      break;
    case "close-help":
      ui.showHelp(false);
      break;
    case "fire":
      issue({ type: "fire", weapon: selected, angle, power });
      break;
    case "click":
      issue({ type: "click" });
      break;
    case "host":
      peer.close();
      authority = true;
      localSide = "left";
      ui.showPeer("host");
      break;
    case "join":
      peer.close();
      authority = false;
      localSide = "right";
      ui.showPeer("join");
      break;
    case "create-offer":
      void peerFlow.createOffer();
      break;
    case "accept-offer":
      void peerFlow.acceptOffer();
      break;
    case "accept-answer":
      void peerFlow.acceptAnswer();
      break;
    case "copy-offer":
      void peerFlow.copy("offer-output");
      break;
    case "copy-answer":
      void peerFlow.copy("answer-output");
      break;
    case "cancel-peer":
      peer.close();
      ui.showMenu();
      break;
    case "restart":
      issue({ type: "restart" });
      snapshotInterpolation.clear();
      renderer.reset();
      ui.showGame();
      break;
    case "menu":
      returnToMenu();
      break;
  }
}

function toggleTheme(): void {
  const next = document.documentElement.dataset["theme"] === "light" ? "dark" : "light";
  document.documentElement.dataset["theme"] = next;
}

document.documentElement.dataset["theme"] = window.matchMedia("(prefers-color-scheme: light)")
  .matches
  ? "light"
  : "dark";

window.addEventListener("keydown", (event) => {
  const key = event.key || event.code;
  if (key === "Escape") {
    ui.showHelp(false);
    return;
  }
  if (event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement)
    return;
  if (
    snapshot.phase !== "playing" ||
    !document.getElementById("menu")?.hidden ||
    !document.getElementById("help")?.hidden ||
    !document.getElementById("result")?.hidden
  )
    return;
  const weapon = WEAPON_IDS[Number(key) - 1];
  if (weapon) {
    selected = weapon;
    return;
  }
  switch (key) {
    case " ":
    case "Space":
      event.preventDefault();
      if (!event.repeat) issue({ type: "click" });
      break;
    case "Enter":
      event.preventDefault();
      if (!event.repeat) issue({ type: "fire", weapon: selected, angle, power });
      break;
    case "ArrowUp":
      event.preventDefault();
      angle = Math.min(80, angle + 1);
      break;
    case "ArrowDown":
      event.preventDefault();
      angle = Math.max(15, angle - 1);
      break;
    case "ArrowLeft":
      event.preventDefault();
      power = Math.max(30, power - 2);
      break;
    case "ArrowRight":
      event.preventDefault();
      power = Math.min(100, power + 2);
      break;
  }
});

function updateAim(event: PointerEvent): void {
  const rect = ui.canvas.getBoundingClientRect();
  const scale = Math.min(ui.canvas.width / WORLD.width, ui.canvas.height / WORLD.height);
  const offsetX = (ui.canvas.width - WORLD.width * scale) / 2;
  const offsetY = (ui.canvas.height - WORLD.height * scale) / 2;
  const x = (((event.clientX - rect.left) * ui.canvas.width) / rect.width - offsetX) / scale;
  const y = (((event.clientY - rect.top) * ui.canvas.height) / rect.height - offsetY) / scale;
  const cannonX = localSide === "left" ? 432 : WORLD.width - 432;
  const cannonY = WORLD.ground - 66;
  const forward = localSide === "left" ? x - cannonX : cannonX - x;
  angle = Math.max(
    15,
    Math.min(80, (Math.atan2(cannonY - y, Math.max(20, forward)) * 180) / Math.PI),
  );
  power = Math.max(30, Math.min(100, Math.hypot(forward, cannonY - y) / 9));
}

ui.canvas.addEventListener("pointermove", updateAim);
ui.canvas.addEventListener("pointerdown", (event) => {
  if (snapshot.phase !== "playing") return;
  updateAim(event);
  ui.canvas.focus({ preventScroll: true });
  issue({ type: "fire", weapon: selected, angle, power });
});

let previous = performance.now();
let accumulator = 0;
let networkClock = 0;
let uiClock = 0;
function frame(now: number): void {
  const elapsed = Math.min(0.1, (now - previous) / 1000);
  previous = now;
  if (authority) {
    accumulator += elapsed;
    while (accumulator >= 1 / 60) {
      game.step(1 / 60, training);
      accumulator -= 1 / 60;
    }
    snapshot = game.snapshot();
    networkClock += elapsed;
    if (!training && networkClock >= 0.08) {
      peer.sendSnapshot(snapshot);
      networkClock = 0;
    }
  }
  renderer.render(
    authority ? snapshot : snapshotInterpolation.sample(now, snapshot),
    localSide,
    selected,
    angle,
    power,
  );
  uiClock += elapsed;
  if (uiClock >= 0.08) {
    ui.update(snapshot, localSide, selected, angle, power);
    uiClock = 0;
  }
  requestAnimationFrame(frame);
}
ui.update(snapshot, localSide, selected, angle, power);
requestAnimationFrame(frame);
