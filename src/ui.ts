import { UPGRADE_IDS, WEAPONS, WEAPON_IDS, upgradeCost } from "./config";
import type { UpgradeId, WeaponId } from "./config";
import type { GameCommand, GameSnapshot, Side } from "./types";
import { appTemplate } from "./templates";
import { ROULETTE_WHEEL, rouletteColor, rouletteColorName } from "./roulette";
import type { RouletteColor } from "./roulette";
import { MINI_GAME_COLORS, freshMiniGame } from "./minigames";
import type { MiniGameColor, MiniGameKind, MiniGameState } from "./minigames";
import { SLOT_COST } from "./slots";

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
  | "menu"
  | "minigame-close"
  | "minigame-restart";

export interface UiHandlers {
  action: (action: UiAction) => void;
  minigame: (command: GameCommand) => void;
  roulette: (color: RouletteColor, stake: number) => void;
  slotSpin: () => void;
  weapon: (weapon: WeaponId) => void;
  upgrade: (upgrade: UpgradeId) => void;
}

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new TypeError(`Элемент #${id} не найден`);
  return element as T;
}

const slotSymbolLabel = {
  diamond: "💎",
  crown: "👑",
  ruby: "♦️",
  cherry: "🍒",
  horseshoe: "♞",
  bell: "🔔",
} as const;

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
  private rouletteNoticeTimer: number | null = null;
  private localSide: Side = "left";
  private miniGames: Record<Side, MiniGameState> = {
    left: freshMiniGame(),
    right: freshMiniGame(),
  };
  private activeMiniGame: MiniGameKind | null = null;
  private miniGameViewKey = "";
  private selectedStoneIndex: number | null = null;
  private slotResultIds: Record<Side, number> = { left: 0, right: 0 };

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
      const slotSpin = button.dataset["slotSpin"];
      const minigame = button.dataset["minigameStart"];
      const stone = button.dataset["minigameStone"];
      const bag = button.dataset["minigameBag"];
      const memoryColor = button.dataset["minigameMemory"];
      const reaction = button.dataset["minigameReact"];
      if (action === "minigame-close") this.closeMiniGame();
      else if (action === "minigame-restart") {
        if (this.activeMiniGame)
          handlers.minigame({ type: "miniGameStart", game: this.activeMiniGame });
      } else if (action) handlers.action(action as UiAction);
      else if (minigame) this.showMiniGame(minigame as MiniGameKind, handlers);
      else if (stone !== undefined) this.selectStone(Number(stone));
      else if (bag && this.selectedStoneIndex !== null) {
        handlers.minigame({
          type: "miniGameSort",
          index: this.selectedStoneIndex,
          color: bag as MiniGameColor,
        });
        this.selectedStoneIndex = null;
        this.updateStoneSelection();
      } else if (memoryColor)
        handlers.minigame({ type: "miniGameMemory", color: memoryColor as MiniGameColor });
      else if (reaction) handlers.minigame({ type: "miniGameReact" });
      else if (roulette) {
        const stake = Number(byId<HTMLInputElement>("roulette-stake").value);
        if (Number.isSafeInteger(stake) && stake >= 1)
          handlers.roulette(roulette as RouletteColor, stake);
      } else if (slotSpin !== undefined) handlers.slotSpin();
      else if (weapon) handlers.weapon(weapon as WeaponId);
      else if (upgrade) handlers.upgrade(upgrade as UpgradeId);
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
    this.localSide = side;
    this.miniGames = snapshot.miniGames;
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
      side,
    );
    this.updateMiniGames(snapshot.phase);
    this.updateSlots(snapshot.slots, player.gold, snapshot.phase, side);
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

  private updateSlots(
    slots: GameSnapshot["slots"],
    gold: number,
    phase: GameSnapshot["phase"],
    localSide: Side,
  ): void {
    const ownMachine = slots[localSide];
    for (const side of ["left", "right"] as const) {
      if (slots[side].spinId < this.slotResultIds[side])
        this.slotResultIds[side] = slots[side].spinId;
    }
    if (!slots.left.lastResult && !slots.right.lastResult) {
      byId("slots-result").textContent = "Ждём первую крутку — пусть удача улыбнётся";
      byId("slots-result").classList.remove("slots-result--win");
    }
    const button = byId<HTMLButtonElement>("slot-spin");
    button.disabled = phase !== "playing" || ownMachine.spinning > 0 || gold < SLOT_COST;
    button.setAttribute(
      "aria-label",
      ownMachine.spinning > 0 ? "Автомат крутится" : `Крутить автомат за ${SLOT_COST} золота`,
    );
    byId("slot-spin-label").textContent =
      ownMachine.spinning > 0
        ? `КРУТИТСЯ · ${ownMachine.spinning.toFixed(1)}с`
        : `ДЁРНУТЬ РЫЧАГ · ${SLOT_COST}`;

    const activeSides = (["left", "right"] as const).filter((side) => slots[side].spinning > 0);
    byId("slots-status").textContent =
      activeSides.length === 2
        ? "Оба автомата крутятся…"
        : activeSides.length === 1
          ? `${activeSides[0] === localSide ? "Ваш" : "Автомат соперника"} крутится…`
          : gold < SLOT_COST
            ? `Для крутки нужно ${SLOT_COST} золота`
            : "Три одинаковых символа — крупный выигрыш";

    for (const side of ["left", "right"] as const) {
      const result = slots[side].lastResult;
      if (!result || result.id <= this.slotResultIds[side]) continue;
      this.slotResultIds[side] = result.id;
      const owner = side === localSide ? "Вы" : "Соперник";
      const symbols = result.reels.map((symbol) => slotSymbolLabel[symbol]).join(" ");
      const net = result.payout - result.stake;
      byId("slots-result").textContent =
        result.payout > 0
          ? `${owner}: ${symbols} — выплата ${result.payout} золота (чистыми ${net >= 0 ? "+" : ""}${net})`
          : `${owner}: ${symbols} — ставка ${result.stake} золота проиграла`;
      byId("slots-result").classList.toggle("slots-result--win", result.payout > 0);
    }
  }

  private updateHealth(snapshot: GameSnapshot, side: Side): void {
    const core = snapshot.bodies.find((body) => body.kind === "core" && body.side === side);
    const hp = core?.hp ?? 0;
    const maxHp = core?.maxHp ?? 1;
    byId(`${side}-hp`).textContent = `${hp} / ${maxHp}`;
    byId(`${side}-health`).style.transform = `scaleX(${Math.max(0, hp / maxHp)})`;
  }

  private updateRoulette(
    gold: number,
    cooldown: number,
    result: GameSnapshot["rouletteResult"],
    phase: GameSnapshot["phase"],
    localSide: Side,
  ): void {
    this.rouletteGold = gold;
    this.rouletteCooldown = cooldown;
    this.roulettePlaying = phase === "playing";
    this.updateRouletteAvailability();
    if (!result && this.rouletteId > 0) {
      this.rouletteId = 0;
      this.rouletteAnimating = false;
      this.renderRouletteStrip(null);
      byId("roulette-result").textContent = "Выберите сумму и цвет";
      this.clearRouletteNotice();
      this.updateRouletteAvailability();
    }
    if (result && result.id > this.rouletteId) {
      this.rouletteId = result.id;
      this.renderRouletteStrip(result, localSide);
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

  private renderRouletteStrip(
    result: NonNullable<GameSnapshot["rouletteResult"]> | null,
    localSide = this.localSide,
  ): void {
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
    const self = result.side === localSide;
    const playerName = self ? "Вы" : "Соперник";
    this.showRouletteNotice(
      `${playerName} ${self ? "поставили" : "поставил"} ${result.stake} золота на ${rouletteColorName(result.bet)}`,
      "spinning",
    );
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
        const net = result.payout - result.stake;
        this.showRouletteNotice(
          won
            ? `${playerName} ${self ? "выиграли" : "выиграл"} +${net} золота (выплата ${result.payout})`
            : `${playerName} ${self ? "проиграли" : "проиграл"} −${result.stake} золота`,
          won ? "win" : "loss",
        );
        this.rouletteAnimating = false;
        this.updateRouletteAvailability();
      }, 2650);
    });
  }

  private showRouletteNotice(text: string, result: "spinning" | "win" | "loss"): void {
    if (this.rouletteNoticeTimer !== null) window.clearTimeout(this.rouletteNoticeTimer);
    this.rouletteNoticeTimer = null;
    const notice = byId("roulette-notice");
    notice.textContent = text;
    notice.className = `roulette-notice roulette-notice--${result}`;
    notice.hidden = false;
    if (result !== "spinning") {
      this.rouletteNoticeTimer = window.setTimeout(() => {
        notice.hidden = true;
        this.rouletteNoticeTimer = null;
      }, 5000);
    }
  }

  private clearRouletteNotice(): void {
    if (this.rouletteNoticeTimer !== null) window.clearTimeout(this.rouletteNoticeTimer);
    this.rouletteNoticeTimer = null;
    byId("roulette-notice").hidden = true;
  }

  private showMiniGame(kind: MiniGameKind, handlers: UiHandlers): void {
    this.activeMiniGame = kind;
    this.selectedStoneIndex = null;
    this.miniGameViewKey = "";
    byId("minigame").hidden = false;
    const state = this.miniGames[this.localSide];
    if (
      state.game !== kind ||
      state.status === "idle" ||
      state.status === "finished" ||
      state.status === "false-start"
    )
      handlers.minigame({ type: "miniGameStart", game: kind });
    this.updateMiniGameView();
    byId("minigame").querySelector<HTMLButtonElement>(".close-button")?.focus();
  }

  private closeMiniGame(): void {
    byId("minigame").hidden = true;
    this.activeMiniGame = null;
    this.selectedStoneIndex = null;
    this.miniGameViewKey = "";
  }

  private selectStone(index: number): void {
    const state = this.miniGames[this.localSide];
    if (state.status !== "sorting" || state.placed[index] !== null) return;
    this.selectedStoneIndex = index;
    this.updateStoneSelection();
  }

  private updateMiniGames(phase: GameSnapshot["phase"]): void {
    const current = this.miniGames[this.localSide];
    const busy =
      current.status !== "idle" &&
      current.status !== "finished" &&
      current.status !== "false-start";
    for (const button of document.querySelectorAll<HTMLButtonElement>("[data-minigame-start]")) {
      button.disabled =
        phase !== "playing" || (busy && button.dataset["minigameStart"] !== current.game);
    }
    if (phase === "finished" && this.activeMiniGame) this.closeMiniGame();
    this.updateMiniGameView();
  }

  private updateMiniGameView(): void {
    if (!this.activeMiniGame || byId("minigame").hidden) return;
    const state = this.miniGames[this.localSide];
    const title = byId("minigame-title");
    const description = byId("minigame-description");
    const content = byId("minigame-content");
    const feedback = byId("minigame-feedback");
    const restart = byId<HTMLButtonElement>("minigame-restart");
    const titles: Record<MiniGameKind, string> = {
      sorting: "Цветные камни",
      reaction: "Реакция кузнеца",
      memory: "Память стража",
    };
    const descriptions: Record<MiniGameKind, string> = {
      sorting: "Выбери камень, затем положи его в мешочек такого же цвета.",
      reaction: "Не нажимай заранее. Поймай момент, когда вспыхнет сигнал.",
      memory: "Запомни порядок пяти цветов и повтори его.",
    };
    title.textContent = titles[this.activeMiniGame];
    description.textContent = descriptions[this.activeMiniGame];

    if (state.game !== this.activeMiniGame) {
      content.innerHTML = '<p class="minigame-waiting">Готовим игру…</p>';
      feedback.textContent = "";
      restart.hidden = true;
      this.miniGameViewKey = "";
      return;
    }

    const viewKey = JSON.stringify([
      state.sessionId,
      state.game,
      state.status,
      state.stones,
      state.placed,
      state.sequence,
      state.progress,
      state.correct,
      state.reward,
    ]);
    if (viewKey !== this.miniGameViewKey) {
      this.miniGameViewKey = viewKey;
      content.innerHTML = this.miniGameMarkup(state);
      feedback.textContent = this.miniGameFeedback(state);
      restart.hidden = state.status !== "finished" && state.status !== "false-start";
      this.updateStoneSelection();
    }
    const countdown = document.getElementById("mini-reaction-countdown");
    if (countdown && state.status === "reaction-wait")
      countdown.textContent = `${Math.max(0, state.remaining).toFixed(1)} сек`;
    const elapsed = document.getElementById("mini-reaction-elapsed");
    if (elapsed && state.status === "reaction-ready")
      elapsed.textContent = `${Math.round(state.elapsed * 1000)} мс`;
  }

  private miniGameMarkup(state: MiniGameState): string {
    if (state.status === "sorting") {
      const bags = MINI_GAME_COLORS.map((color) => {
        const count = state.placed.filter((placed) => placed === color).length;
        return `<button class="minigame-bag minigame-color--${color}" data-minigame-bag="${color}">
          <i class="ph ph-bag" aria-hidden="true"></i><span>${this.colorName(color)} мешочек</span><b>${count}</b>
        </button>`;
      }).join("");
      const stones = state.stones
        .map(
          (
            color,
            index,
          ) => `<button class="minigame-stone minigame-color--${color}" data-minigame-stone="${index}"
            aria-label="${this.colorName(color)} камень ${index + 1}" aria-pressed="false"${state.placed[index] !== null ? " disabled" : ""}>
            <i class="ph ph-diamond" aria-hidden="true"></i><small>${index + 1}</small>
          </button>`,
        )
        .join("");
      return `<p class="minigame-progress">Разложено ${state.progress} / 10 · верно ${state.correct}</p>
        <div class="minigame-stones">${stones}</div><div class="minigame-bags">${bags}</div>`;
    }
    if (state.status === "reaction-wait" || state.status === "reaction-ready") {
      const ready = state.status === "reaction-ready";
      return `<p id="mini-reaction-countdown" class="reaction-countdown">${ready ? "СИГНАЛ!" : `${state.remaining.toFixed(1)} сек`}</p>
        <p id="mini-reaction-elapsed" class="reaction-elapsed">${ready ? `${Math.round(state.elapsed * 1000)} мс` : "Не нажимай заранее"}</p>
        <button class="reaction-button${ready ? " reaction-button--ready" : ""}" data-minigame-react="true">${ready ? "ЖМИ!" : "ЖДУ СИГНАЛА…"}</button>`;
    }
    if (state.status === "memory-show" || state.status === "memory-input") {
      const showing = state.status === "memory-show";
      const sequence = state.sequence
        .map((color, index) => {
          const visible = showing;
          const complete = index < state.progress;
          return `<span class="memory-dot${visible ? ` minigame-color--${color}` : ""}${complete ? " memory-dot--done" : ""}">
            ${visible ? "" : complete ? "✓" : "?"}
          </span>`;
        })
        .join("");
      const choices = showing
        ? ""
        : `<div class="memory-choices">${MINI_GAME_COLORS.map((color) => `<button class="memory-choice minigame-color--${color}" data-minigame-memory="${color}">${this.colorName(color)}</button>`).join("")}</div>`;
      return `<p class="minigame-progress">${showing ? "Запомни последовательность…" : `Шаг ${state.progress + 1} / 5`}</p>
        <div class="memory-sequence">${sequence}</div>${choices}`;
    }
    if (state.status === "finished") {
      return `<div class="minigame-reward"><i class="ph ph-coin" aria-hidden="true"></i><strong>+${state.reward ?? 0}</strong><span>золота</span></div>`;
    }
    if (state.status === "false-start")
      return '<div class="minigame-false-start"><i class="ph ph-warning-circle" aria-hidden="true"></i><strong>Слишком рано!</strong></div>';
    return '<p class="minigame-waiting">Готовим игру…</p>';
  }

  private miniGameFeedback(state: MiniGameState): string {
    if (state.status === "finished") {
      if (state.game === "sorting") return `Правильно разложено: ${state.correct} из 10.`;
      if (state.game === "memory") return `Совпадений: ${state.correct} из 5.`;
      if (state.game === "reaction")
        return `Время реакции: ${Math.round(state.elapsed * 1000)} мс.`;
    }
    if (state.status === "false-start") return "Нажми «Играть ещё раз» и дождись сигнала.";
    if (state.status === "sorting") return "Сначала выбери камень, потом подходящий мешочек.";
    if (state.status === "memory-show") return "Запомни порядок цветов.";
    if (state.status === "memory-input") return "Теперь повтори порядок.";
    if (state.status === "reaction-wait") return "Жди вспышку, не нажимай заранее!";
    if (state.status === "reaction-ready") return "Сигнал! Нажимай как можно быстрее.";
    return "";
  }

  private colorName(color: MiniGameColor): string {
    return {
      red: "Красный",
      blue: "Синий",
      green: "Зелёный",
      yellow: "Жёлтый",
    }[color];
  }

  private updateStoneSelection(): void {
    for (const stone of document.querySelectorAll<HTMLButtonElement>("[data-minigame-stone]")) {
      const selected = Number(stone.dataset["minigameStone"]) === this.selectedStoneIndex;
      stone.classList.toggle("selected", selected);
      stone.setAttribute("aria-pressed", String(selected));
    }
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
    this.rouletteId = 0;
    this.rouletteAnimating = false;
    this.clearRouletteNotice();
    byId("roulette-result").textContent = "Выберите сумму и цвет";
    this.renderRouletteStrip(null);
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
