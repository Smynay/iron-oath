import { UPGRADE_IDS, WEAPONS, WEAPON_IDS, upgradeCost } from "./config";
import type { BlockId, UpgradeId, WeaponId, ZigguratId } from "./config";
import type { BuildTool, GameSnapshot, Side } from "./types";
import { appTemplate } from "./templates";
import { ROULETTE_WHEEL, rouletteColor } from "./roulette";
import type { RouletteColor } from "./roulette";
import { updateConstructionUi } from "./construction-ui";
import { byId } from "./dom";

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
  | "ready"
  | "erase"
  | "restart"
  | "menu";

export interface UiHandlers {
  action: (action: UiAction) => void;
  roulette: (color: RouletteColor, stake: number) => void;
  weapon: (weapon: WeaponId) => void;
  upgrade: (upgrade: UpgradeId) => void;
  block: (block: BlockId) => void;
  ziggurat: (ziggurat: ZigguratId) => void;
}

export class UI {
  readonly canvas: HTMLCanvasElement;
  private resultShown = false;
  private rouletteGold = 0;
  private rouletteCooldown = 0;
  private roulettePlaying = false;
  private rouletteAnimating = false;
  private rouletteId = 0;
  private rouletteFrame: number | null = null;
  private rouletteTimer: number | null = null;
  private buildTool: BuildTool = "stone";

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
      const roulette = button.dataset["roulette"];
      const block = button.dataset["block"];
      const ziggurat = button.dataset["ziggurat"];
      if (action) handlers.action(action as UiAction);
      else if (roulette) {
        const stake = Number(byId<HTMLInputElement>("roulette-stake").value);
        if (Number.isSafeInteger(stake) && stake >= 1)
          handlers.roulette(roulette as RouletteColor, stake);
      } else if (weapon) handlers.weapon(weapon as WeaponId);
      else if (upgrade) handlers.upgrade(upgrade as UpgradeId);
      else if (block) handlers.block(block as BlockId);
      else if (ziggurat) handlers.ziggurat(ziggurat as ZigguratId);
    });
    root.addEventListener("input", (event) => {
      if (event.target instanceof HTMLInputElement && event.target.id === "roulette-stake")
        this.updateRouletteAvailability();
    });
    this.renderRouletteStrip(null);
  }

  update(
    snapshot: GameSnapshot,
    side: Side,
    selected: WeaponId,
    angle: number,
    power: number,
  ): void {
    const player = snapshot.players[side];
    if (snapshot.phase === "playing" && !byId("build-deck").hidden)
      this.canvas.focus({ preventScroll: true });
    updateConstructionUi(snapshot, side, this.buildTool);
    byId("timer").textContent = this.time(snapshot.remaining);
    byId("gold").textContent = Math.floor(player.gold).toString();
    byId("income").textContent = `+${3 + player.economyLevel * 2} / сек`;
    byId("click-gain").textContent = `+${2 + player.economyLevel}`;
    byId("clicks").textContent = player.clicks.toString();
    byId("shots").textContent = player.shots.toString();
    byId("angle-value").textContent = `${Math.round(angle)}°`;
    byId("power-value").textContent = `${Math.round(power)}%`;
    byId("battle-event").textContent = snapshot.event;
    this.updateRoulette(
      player.gold,
      snapshot.rouletteCooldown,
      snapshot.rouletteResult,
      snapshot.phase,
    );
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

  setBuildTool(tool: BuildTool): void {
    this.buildTool = tool;
  }

  private updateHealth(snapshot: GameSnapshot, side: Side): void {
    const core = snapshot.bodies.find((body) => body.kind === "core" && body.side === side);
    const hp = core?.hp ?? 0;
    const maxHp = core?.maxHp ?? 1;
    byId(`${side}-hp`).textContent = core ? `${hp} / ${maxHp}` : "НЕТ ЯДРА";
    byId(`${side}-health`).style.transform = `scaleX(${Math.max(0, hp / maxHp)})`;
  }

  private updateRoulette(
    gold: number,
    cooldown: number,
    result: GameSnapshot["rouletteResult"],
    phase: GameSnapshot["phase"],
  ): void {
    this.rouletteGold = gold;
    this.rouletteCooldown = cooldown;
    this.roulettePlaying = phase === "playing";
    this.updateRouletteAvailability();
    if (result && result.id > this.rouletteId) {
      this.rouletteId = result.id;
      this.renderRouletteStrip(result);
    }
  }

  private updateRouletteAvailability(): void {
    const stake = Number(byId<HTMLInputElement>("roulette-stake").value);
    const canBet =
      this.roulettePlaying &&
      !this.rouletteAnimating &&
      this.rouletteCooldown <= 0 &&
      Number.isSafeInteger(stake) &&
      stake >= 1 &&
      stake <= 1_000_000 &&
      stake <= Math.floor(this.rouletteGold);
    for (const button of document.querySelectorAll<HTMLButtonElement>("[data-roulette]"))
      button.disabled = !canBet;
    byId<HTMLInputElement>("roulette-stake").disabled =
      !this.roulettePlaying || this.rouletteCooldown > 0;
  }

  private renderRouletteStrip(result: NonNullable<GameSnapshot["rouletteResult"]> | null): void {
    if (this.rouletteFrame !== null) cancelAnimationFrame(this.rouletteFrame);
    if (this.rouletteTimer !== null) window.clearTimeout(this.rouletteTimer);
    this.rouletteFrame = null;
    this.rouletteTimer = null;
    const track = byId("roulette-track");
    const windowElement = track.parentElement;
    if (!windowElement) return;

    const winnerIndex = 31;
    const numbers: number[] = Array.from(
      { length: 39 },
      () => ROULETTE_WHEEL[Math.floor(Math.random() * ROULETTE_WHEEL.length)] ?? 0,
    );
    if (result) numbers[winnerIndex] = result.number;
    track.replaceChildren(
      ...numbers.map((number) => {
        const cell = document.createElement("span");
        cell.className = `roulette-cell roulette-cell--${rouletteColor(number)}`;
        cell.textContent = number.toString();
        return cell;
      }),
    );
    track.style.transition = "none";
    track.style.transform = "translateX(0)";
    if (!result) return;

    const output = byId("roulette-result");
    output.textContent = "Колесо крутится…";
    this.rouletteAnimating = true;
    this.updateRouletteAvailability();
    void track.offsetWidth;
    this.rouletteFrame = requestAnimationFrame(() => {
      this.rouletteFrame = null;
      const winner = track.children.item(winnerIndex);
      if (!winner) return;
      const windowRect = windowElement.getBoundingClientRect();
      const winnerRect = winner.getBoundingClientRect();
      const offset =
        windowRect.width / 2 - (winnerRect.left - windowRect.left + winnerRect.width / 2);
      track.style.transition = "transform 2600ms cubic-bezier(.08,.72,.08,1)";
      track.style.transform = `translateX(${offset}px)`;
      this.rouletteTimer = window.setTimeout(() => {
        this.rouletteTimer = null;
        const won = result.payout > 0;
        const colorLabel =
          result.number === 0
            ? "зелёное"
            : rouletteColor(result.number) === "red"
              ? "красное"
              : "чёрное";
        output.textContent = won
          ? `Выпало ${result.number} (${colorLabel}) — выигрыш ${result.payout} золота`
          : `Выпало ${result.number} (${colorLabel}) — ставка ${result.stake} золота проиграла`;
        this.rouletteAnimating = false;
        this.updateRouletteAvailability();
      }, 2650);
    });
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
    byId("disconnect").hidden = true;
    this.resultShown = false;
    this.rouletteId = 0;
    this.rouletteAnimating = false;
    byId("roulette-result").textContent = "Выберите сумму и цвет";
    this.renderRouletteStrip(null);
    this.canvas.focus({ preventScroll: true });
  }

  showMenu(): void {
    byId("menu").hidden = false;
    byId("result").hidden = true;
    byId("disconnect").hidden = true;
    byId("help").hidden = true;
    byId("mode-picker").hidden = false;
    byId("connection-pane").hidden = true;
    this.resultShown = false;
  }

  showDisconnect(reason: string): void {
    byId("disconnect-copy").textContent = `${reason} Можно вернуться в меню и создать новую дуэль.`;
    byId("disconnect").hidden = false;
    document.querySelector<HTMLButtonElement>('#disconnect [data-action="menu"]')?.focus();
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
