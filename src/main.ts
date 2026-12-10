import "./style.css";
import { Game } from "./game";
import { PeerConnection } from "./network";
import { PeerFlow } from "./peer-flow";
import { SnapshotInterpolation } from "./snapshot-interpolation";
import { Renderer } from "./renderer";
import { UI } from "./ui";
import type { UiAction } from "./ui";
import type { WeaponId } from "./config";
import { ConstructionControls } from "./construction-controls";
import { aimFromPointer, handleBattleKey, pointerToWorld } from "./battle-controls";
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
      game.restart(false);
      snapshot = game.snapshot();
      peer.sendSnapshot(snapshot);
    }
    renderer.reset();
    constructionControls.reset();
    ui.showGame();
  },
  onSnapshot: (next) => {
    snapshot = next;
    snapshotInterpolation.push(next, performance.now());
  },
  onCommand: (command) => {
    if (authority) game.command("right", command);
  },
  onStatus: (status) => {
    const failed = status.includes("failed") || status.includes("Ошибка");
    ui.networkStatus(status, failed);
    if (
      (snapshot.phase === "building" || snapshot.phase === "playing") &&
      (status === "Соперник отключился" || /Соединение: (disconnected|failed|closed)/.test(status))
    )
      ui.showDisconnect("P2P-соединение закрыто.");
  },
});

const ui = new UI(root, {
  action: (action) => handleAction(action),
  weapon: (weapon) => {
    selected = weapon;
  },
  roulette: (color: RouletteColor, stake: number) => issue({ type: "roulette", color, stake }),
  upgrade: (upgrade) => issue({ type: "upgrade", upgrade }),
  block: (block) => constructionControls.select(block),
  ziggurat: (ziggurat) => {
    constructionControls.select({ ziggurat });
    ui.canvas.focus({ preventScroll: true });
  },
});
const renderer = new Renderer(ui.canvas);
const constructionControls = new ConstructionControls({
  issue,
  snapshot: () => snapshot,
  side: () => localSide,
  toolChanged: (tool) => ui.setBuildTool(tool),
  previewChanged: (preview) => renderer.setBuildPreview(preview),
});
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
  peerFlow.reset();
  authority = true;
  training = true;
  localSide = "left";
  game.restart(true);
  snapshot = game.snapshot();
  renderer.reset();
  constructionControls.reset();
  ui.showGame();
}

function returnToMenu(): void {
  peerFlow.reset();
  authority = true;
  training = false;
  localSide = "left";
  game = new Game();
  snapshot = game.snapshot();
  constructionControls.refresh(false);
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
    case "ready":
      issue({ type: "ready" });
      break;
    case "erase":
      constructionControls.select("erase");
      break;
    case "beam":
      constructionControls.select("beam");
      ui.canvas.focus({ preventScroll: true });
      break;
    case "restart":
      issue({ type: "restart" });
      snapshotInterpolation.clear();
      renderer.reset();
      constructionControls.reset();
      ui.showGame();
      break;
    case "cancel-peer":
    case "menu":
      returnToMenu();
      break;
    default:
      peerFlow.handleAction(action, (side, isAuthority) => {
        localSide = side;
        authority = isAuthority;
      });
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
  if (
    event.target instanceof HTMLTextAreaElement ||
    event.target instanceof HTMLInputElement ||
    event.target instanceof HTMLButtonElement
  )
    return;
  if (
    !document.getElementById("menu")?.hidden ||
    !document.getElementById("help")?.hidden ||
    !document.getElementById("result")?.hidden ||
    !document.getElementById("disconnect")?.hidden
  )
    return;
  if (snapshot.phase === "building") {
    constructionControls.handleKey(event);
    return;
  }
  if (snapshot.phase !== "playing") return;
  handleBattleKey(event, {
    weapon: selected,
    angle,
    power,
    setWeapon: (weapon) => {
      selected = weapon;
    },
    setAngle: (value) => {
      angle = value;
    },
    setPower: (value) => {
      power = value;
    },
    issue,
  });
});

function updateAim(event: PointerEvent): void {
  const aim = aimFromPointer(ui.canvas, localSide, event);
  angle = aim.angle;
  power = aim.power;
}

ui.canvas.addEventListener("pointermove", (event) => {
  if (snapshot.phase === "building") constructionControls.move(pointerToWorld(ui.canvas, event));
  else updateAim(event);
});
ui.canvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  ui.canvas.focus({ preventScroll: true });
  if (snapshot.phase === "building") {
    constructionControls.place(pointerToWorld(ui.canvas, event));
    return;
  }
  if (snapshot.phase !== "playing") return;
  updateAim(event);
  issue({ type: "fire", weapon: selected, angle, power });
});
ui.canvas.addEventListener("contextmenu", (event) => {
  if (snapshot.phase !== "building") return;
  event.preventDefault();
  constructionControls.erase(pointerToWorld(ui.canvas, event));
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
