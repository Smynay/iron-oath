import { BLOCK_IDS, ZIGGURAT_IDS } from "./config";
import { byId } from "./dom";
import type { BuildTool, GameSnapshot, Side } from "./types";

export function updateConstructionUi(snapshot: GameSnapshot, side: Side, tool: BuildTool): void {
  const player = snapshot.players[side];
  const building = snapshot.phase === "building";
  const core = snapshot.bodies.find((body) => body.kind === "core" && body.side === side);
  byId("build-deck").hidden = !building;
  byId("command-deck").hidden = building;
  byId("aim-readout").hidden = building;
  byId("round-label").textContent = building ? "СТРОИТЕЛЬСТВО" : "ДО КОНЦА ОСАДЫ";
  byId<HTMLCanvasElement>("battle").setAttribute(
    "aria-label",
    building
      ? "Строительство крепости. Стрелки выбирают место, Enter размещает, Delete удаляет."
      : "Поле боя. Стрелки меняют угол и силу, Enter запускает снаряд.",
  );
  const help = document.querySelectorAll<HTMLElement>("#field-help span");
  const helpText = building
    ? ["ЛКМ / ENTER поставить", "ПКМ / DELETE убрать", "1–3 материал"]
    : ["↑↓ угол", "←→ сила", "ENTER выстрел"];
  help.forEach((node, index) => {
    node.textContent = helpText[index] ?? "";
  });
  byId("build-gold").textContent = player.buildGold.toString();
  byId("build-status").textContent = player.ready
    ? "Крепость готова. Ожидание соперника."
    : tool === "beam"
      ? "Выберите два своих блока мышью или стрелками и Enter. Повторный выбор пары снимает балку."
      : typeof tool === "object"
        ? "Выберите место на своей сетке щелчком или стрелками и Enter."
        : core
          ? "Добавьте блоки или начинайте осаду."
          : "Выберите размер зиккурата, затем укажите место на сетке.";
  const readyButton = document.querySelector<HTMLButtonElement>('[data-action="ready"]');
  if (readyButton) {
    readyButton.disabled = !core || player.ready;
    readyButton.textContent = player.ready ? "Ожидание соперника" : "Готов к осаде";
  }
  for (const id of ZIGGURAT_IDS) {
    const button = document.querySelector<HTMLButtonElement>(`[data-ziggurat="${id}"]`);
    if (!button) continue;
    const selected = typeof tool === "object" && tool.ziggurat === id;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
    button.disabled = player.ready;
  }
  for (const id of BLOCK_IDS) {
    const button = document.querySelector<HTMLButtonElement>(`[data-block="${id}"]`);
    if (!button) continue;
    const selected = tool === id;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
    button.disabled = player.ready;
  }
  for (const action of ["erase", "beam"]) {
    const button = document.querySelector<HTMLButtonElement>(`[data-action="${action}"]`);
    if (!button) continue;
    button.classList.toggle("selected", tool === action);
    button.setAttribute("aria-pressed", String(tool === action));
    button.disabled = player.ready;
  }
}
