import { UPGRADE_IDS, WEAPONS, WEAPON_IDS, upgradeCost } from "./config";
import type { UpgradeId, WeaponId } from "./config";
import type { GameSnapshot, Side } from "./types";
import { appTemplate } from "./templates";

export type UiAction =
  | "training"
  | "theme"
  | "help"
  | "close-help"
  | "fire"
  | "click"
  | "host"
  | "join"
  | "create-offer"
  | "accept-offer"
  | "accept-answer"
  | "copy-offer"
  | "copy-answer"
  | "cancel-peer"
  | "restart"
  | "menu";

export interface UiHandlers {
  action: (action: UiAction) => void;
  weapon: (weapon: WeaponId) => void;
  upgrade: (upgrade: UpgradeId) => void;
}

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new TypeError(`Элемент #${id} не найден`);
  return element as T;
}

export class UI {
  readonly canvas: HTMLCanvasElement;
  private resultShown = false;

  constructor(root: HTMLElement, handlers: UiHandlers) {
    root.innerHTML = appTemplate();
    this.canvas = byId<HTMLCanvasElement>("battle");
    root.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const button = target.closest("button");
      if (!button || button.disabled) return;
      const action = button.dataset["action"];
      const weapon = button.dataset["weapon"];
      const upgrade = button.dataset["upgrade"];
      if (action) handlers.action(action as UiAction);
      else if (weapon) handlers.weapon(weapon as WeaponId);
      else if (upgrade) handlers.upgrade(upgrade as UpgradeId);
    });
  }

  update(
    snapshot: GameSnapshot,
    side: Side,
    selected: WeaponId,
    angle: number,
    power: number,
  ): void {
    const player = snapshot.players[side];
    byId("timer").textContent = this.time(snapshot.remaining);
    byId("gold").textContent = Math.floor(player.gold).toString();
    byId("income").textContent = `+${3 + player.economyLevel * 2} / сек`;
    byId("click-gain").textContent = `+${2 + player.economyLevel}`;
    byId("clicks").textContent = player.clicks.toString();
    byId("shots").textContent = player.shots.toString();
    byId("angle-value").textContent = `${Math.round(angle)}°`;
    byId("power-value").textContent = `${Math.round(power)}%`;
    byId("battle-event").textContent = snapshot.event;
    byId("left-name").textContent = side === "left" ? "ВАШ ЗАМОК" : "ЗАМОК СОПЕРНИКА";
    byId("right-name").textContent = side === "right" ? "ВАШ ЗАМОК" : "ЗАМОК СОПЕРНИКА";
    this.updateHealth(snapshot, "left");
    this.updateHealth(snapshot, "right");

    for (const id of WEAPON_IDS) {
      const button = document.querySelector<HTMLButtonElement>(`[data-weapon="${id}"]`);
      if (!button) continue;
      const unlocked = player.unlocked.includes(id);
      const isSelected = id === selected;
      button.classList.toggle("selected", isSelected);
      button.classList.toggle("locked", !unlocked);
      button.setAttribute("aria-pressed", String(isSelected));
      const price = button.querySelector<HTMLElement>(`[data-price="${id}"]`);
      const lock = button.querySelector<HTMLElement>(`[data-lock="${id}"]`);
      if (price) price.hidden = !unlocked;
      if (lock) lock.hidden = unlocked;
      const cooldown = button.querySelector<HTMLElement>(`[data-cooldown="${id}"]`);
      if (cooldown)
        cooldown.style.transform = `scaleX(${isSelected ? Math.min(1, player.cooldown / WEAPONS[id].cooldown) : 0})`;
      button.disabled = snapshot.phase !== "playing";
    }
    for (const id of UPGRADE_IDS) {
      const level = player[`${id}Level`];
      const levelNode = document.querySelector<HTMLElement>(`[data-level="${id}"]`);
      const costNode = document.querySelector<HTMLElement>(`[data-cost="${id}"]`);
      const button = document.querySelector<HTMLButtonElement>(`[data-upgrade="${id}"]`);
      if (levelNode) levelNode.textContent = `${level} / 5`;
      if (costNode) costNode.textContent = level >= 5 ? "МАКС." : `${upgradeCost(id, level)} зол.`;
      if (button) button.disabled = snapshot.phase !== "playing" || level >= 5;
    }
    if (snapshot.phase === "finished" && !this.resultShown) this.showResult(snapshot, side);
  }

  private updateHealth(snapshot: GameSnapshot, side: Side): void {
    const core = snapshot.bodies.find((body) => body.kind === "core" && body.side === side);
    const hp = core?.hp ?? 0;
    const maxHp = core?.maxHp ?? 1;
    byId(`${side}-hp`).textContent = `${hp} / ${maxHp}`;
    byId(`${side}-health`).style.transform = `scaleX(${Math.max(0, hp / maxHp)})`;
  }

  private time(seconds: number): string {
    const whole = Math.ceil(seconds);
    return `${Math.floor(whole / 60)
      .toString()
      .padStart(2, "0")}:${(whole % 60).toString().padStart(2, "0")}`;
  }

  showGame(): void {
    byId("menu").hidden = true;
    byId("result").hidden = true;
    this.resultShown = false;
    this.canvas.focus({ preventScroll: true });
  }

  showMenu(): void {
    byId("menu").hidden = false;
    byId("result").hidden = true;
    byId("help").hidden = true;
    byId("mode-picker").hidden = false;
    byId("connection-pane").hidden = true;
    this.resultShown = false;
  }

  showHelp(show: boolean): void {
    byId("help").hidden = !show;
  }

  showPeer(mode: "host" | "join"): void {
    byId("mode-picker").hidden = true;
    byId("connection-pane").hidden = false;
    byId("peer-title").textContent = mode === "host" ? "Создать P2P-дуэль" : "Войти по коду";
    byId("host-steps").hidden = mode !== "host";
    byId("join-steps").hidden = mode !== "join";
    this.networkStatus("WebRTC готов к подключению");
  }

  networkStatus(text: string, error = false): void {
    byId("network-status").textContent = text;
    byId("network-status").classList.toggle("error", error);
  }

  signal(
    id: "offer-output" | "answer-output" | "offer-input" | "answer-input",
    value?: string,
  ): string {
    const field = byId<HTMLTextAreaElement>(id);
    if (value !== undefined) field.value = value;
    return field.value;
  }

  async copySignal(id: "offer-output" | "answer-output"): Promise<void> {
    const value = this.signal(id);
    if (!value) throw new TypeError("Сначала сформируйте код");
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(value);
    } else {
      byId<HTMLTextAreaElement>(id).select();
      if (!document.execCommand("copy"))
        throw new TypeError("Не удалось скопировать код. Скопируйте выделенный текст вручную.");
    }
    this.networkStatus("Код скопирован в буфер обмена");
  }

  private showResult(snapshot: GameSnapshot, side: Side): void {
    this.resultShown = true;
    const won = snapshot.winner === side;
    byId("result-title").textContent =
      snapshot.winner === "draw" ? "Ничья" : won ? "Победа" : "Замок пал";
    byId("result-copy").textContent =
      snapshot.winner === "draw"
        ? "Обе крепости выдержали осаду."
        : won
          ? "Вражеское ядро уничтожено. Клятва исполнена."
          : "Ваше ядро разрушено. Соберите войско для реванша.";
    const player = snapshot.players[side];
    byId("result-shots").textContent = player.shots.toString();
    byId("result-clicks").textContent = player.clicks.toString();
    byId("result-upgrades").textContent = (
      player.damageLevel +
      player.economyLevel +
      player.armorLevel
    ).toString();
    byId("result").hidden = false;
    document.querySelector<HTMLButtonElement>('[data-action="restart"]')?.focus();
  }
}
