import Matter from "matter-js";
import { UPGRADES, WEAPONS, WORLD, upgradeCost } from "./config";
import type { UpgradeId, WeaponId } from "./config";
import type { GameCommand, GameSnapshot, Phase, PlayerState, Side } from "./types";
import { ROULETTE_WHEEL, rouletteColor, rouletteColorName } from "./roulette";
import {
  createMemorySequence,
  createSortingStones,
  freshMiniGame,
  memoryReward,
  reactionReward,
  sortingReward,
} from "./minigames";
import type { MiniGameKind, MiniGameState } from "./minigames";
import { freshSlotMachine, SLOT_COST, SLOT_SPIN_SECONDS, slotPayout, spinReels } from "./slots";
import type { SlotMachineState } from "./slots";
import {
  bodyMeta,
  buildCastle,
  createPhysicsWorld,
  getCore,
  getSnapshotBodies,
  projectileSpeed,
  removeBody,
  spawnProjectile,
} from "./world";

function freshPlayer(): PlayerState {
  return {
    gold: 90,
    damageLevel: 0,
    economyLevel: 0,
    armorLevel: 0,
    unlocked: ["stone"],
    cooldown: 0,
    clicks: 0,
    shots: 0,
  };
}

export class Game {
  private engine: Matter.Engine;
  private rouletteCooldown = 0;
  private rouletteResult: GameSnapshot["rouletteResult"] = null;
  private rouletteSequence = 0;
  private miniGames: Record<Side, MiniGameState> = {
    left: freshMiniGame(),
    right: freshMiniGame(),
  };
  private slots: Record<Side, SlotMachineState> = {
    left: freshSlotMachine(),
    right: freshSlotMachine(),
  };
  private players: Record<Side, PlayerState> = { left: freshPlayer(), right: freshPlayer() };
  private phase: Phase = "menu";
  private remaining: number = WORLD.roundSeconds;
  private winner: Side | "draw" | null = null;
  private event = "Приготовьтесь к осаде";
  private destroyed = new Set<number>();
  private aiClock = 0;
  private aiShotClock = 2;

  constructor(private readonly random: () => number = Math.random) {
    this.engine = this.createWorld();
  }

  private createWorld(): Matter.Engine {
    const engine = createPhysicsWorld((a, b) => this.collide(a, b));
    buildCastle(engine, "left");
    buildCastle(engine, "right");
    return engine;
  }

  start(): void {
    this.phase = "playing";
    this.event = "Осада началась. Разрушьте вражеское ядро!";
  }

  restart(): void {
    this.players = { left: freshPlayer(), right: freshPlayer() };
    this.remaining = WORLD.roundSeconds;
    this.winner = null;
    this.aiClock = 0;
    this.aiShotClock = 2;
    this.rouletteCooldown = 0;
    this.rouletteResult = null;
    this.rouletteSequence = 0;
    this.miniGames = { left: freshMiniGame(), right: freshMiniGame() };
    this.slots = { left: freshSlotMachine(), right: freshSlotMachine() };
    this.destroyed.clear();
    this.engine = this.createWorld();
    this.start();
  }

  private collide(a: Matter.Body, b: Matter.Body): void {
    const metaA = bodyMeta.get(a.id);
    const metaB = bodyMeta.get(b.id);
    const projectile = metaA?.weapon ? a : metaB?.weapon ? b : null;
    if (projectile) {
      const other = projectile === a ? b : a;
      this.hit(projectile, other);
      return;
    }
    if (!metaA || !metaB || this.phase !== "playing") return;
    const impact = Math.hypot(a.velocity.x - b.velocity.x, a.velocity.y - b.velocity.y);
    if (impact > 5.5 && (metaA.kind === "core" || metaB.kind === "core")) {
      const target = metaA.kind === "core" ? metaA : metaB;
      target.hp -= impact * 2.2;
    }
  }

  private hit(projectile: Matter.Body, other: Matter.Body): void {
    const meta = bodyMeta.get(projectile.id);
    if (!meta?.weapon || this.destroyed.has(projectile.id)) return;
    const weapon = WEAPONS[meta.weapon];
    const attacker = this.players[meta.side];
    const damage = weapon.damage * (1 + attacker.damageLevel * 0.18);
    const blastRadius = meta.weapon === "fire" ? 195 : meta.weapon === "ram" ? 100 : 58;
    for (const body of Matter.Composite.allBodies(this.engine.world)) {
      const target = bodyMeta.get(body.id);
      if (!target || target.weapon || target.side === meta.side) continue;
      const distance = Math.hypot(
        body.position.x - projectile.position.x,
        body.position.y - projectile.position.y,
      );
      if (distance > blastRadius) continue;
      const falloff = Math.max(0.42, 1 - distance / (blastRadius * 1.35));
      const armor = 1 - Math.min(0.42, this.players[target.side].armorLevel * 0.07);
      target.hp -= damage * falloff * armor;
      const force = meta.weapon === "ram" ? 0.085 : 0.045;
      Matter.Sleeping.set(body, false);
      Matter.Body.applyForce(body, body.position, {
        x: ((body.position.x - projectile.position.x) / Math.max(distance, 1)) * body.mass * force,
        y: -body.mass * force * 0.75,
      });
    }
    this.destroyed.add(projectile.id);
    if (other.label !== "ground")
      this.event = meta.weapon === "fire" ? "Огонь охватывает укрепления" : "Прямое попадание";
  }

  command(side: Side, command: GameCommand): boolean {
    if (command.type === "restart") {
      this.restart();
      return true;
    }
    if (this.phase !== "playing") return false;
    const player = this.players[side];
    switch (command.type) {
      case "click": {
        const gain = 2 + player.economyLevel;
        player.gold += gain;
        player.clicks += 1;
        this.event = `${side === "left" ? "Левый" : "Правый"} замок: +${gain} золота`;
        return true;
      }
      case "upgrade":
        return this.upgrade(side, command.upgrade);
      case "roulette":
        return this.roulette(side, command.color, command.stake);
      case "slotSpin":
        return this.spinSlots(side);
      case "miniGameStart":
        return this.startMiniGame(side, command.game);
      case "miniGameSort":
        return this.sortMiniGameStone(side, command.index, command.color);
      case "miniGameReact":
        return this.reactMiniGame(side);
      case "miniGameMemory":
        return this.chooseMiniGameMemoryColor(side, command.color);
      case "fire":
        return this.fire(side, command.weapon, command.angle, command.power);
    }
  }

  private roulette(side: Side, bet: "red" | "black" | "green", stake: number): boolean {
    const player = this.players[side];
    if (
      this.rouletteCooldown > 0 ||
      !Number.isSafeInteger(stake) ||
      stake < 1 ||
      stake > 1_000_000 ||
      stake > Math.floor(player.gold)
    )
      return false;

    const randomValue = this.random();
    const wheelIndex = Math.floor(
      Math.max(0, Math.min(0.999999999, randomValue)) * ROULETTE_WHEEL.length,
    );
    const number = ROULETTE_WHEEL[wheelIndex] ?? 0;
    const payout = rouletteColor(number) === bet ? stake * (bet === "green" ? 36 : 2) : 0;
    player.gold += payout - stake;
    this.rouletteSequence += 1;
    this.rouletteResult = { id: this.rouletteSequence, side, bet, stake, number, payout };
    this.rouletteCooldown = 3.2;
    this.event =
      payout > 0
        ? `Рулетка: ${number} ${rouletteColorName(rouletteColor(number))} — выплата ${payout} золота`
        : `Рулетка: ${number} ${rouletteColorName(rouletteColor(number))} — ставка проиграла`;
    return true;
  }

  private spinSlots(side: Side): boolean {
    const player = this.players[side];
    const machine = this.slots[side];
    if (machine.spinning > 0 || player.gold < SLOT_COST) return false;

    const reels = spinReels(this.random);
    player.gold -= SLOT_COST;
    machine.spinId += 1;
    machine.reels = reels;
    machine.spinning = SLOT_SPIN_SECONDS;
    machine.pendingPayout = slotPayout(reels);
    this.event = `${side === "left" ? "Левый" : "Правый"} автомат: вращение началось`;
    return true;
  }

  private startMiniGame(side: Side, kind: MiniGameKind): boolean {
    const current = this.miniGames[side];
    if (
      current.status !== "idle" &&
      current.status !== "finished" &&
      current.status !== "false-start"
    )
      return false;

    const next = freshMiniGame(current.sessionId + 1);
    next.game = kind;
    switch (kind) {
      case "sorting":
        next.status = "sorting";
        next.stones = createSortingStones(this.random);
        next.placed = Array.from({ length: 10 }, () => null);
        break;
      case "reaction":
        next.status = "reaction-wait";
        next.remaining = 1.2 + this.random() * 1.6;
        break;
      case "memory":
        next.status = "memory-show";
        next.sequence = createMemorySequence(this.random);
        next.remaining = 2.2;
        break;
    }
    this.miniGames[side] = next;
    return true;
  }

  private sortMiniGameStone(
    side: Side,
    index: number,
    color: "red" | "blue" | "green" | "yellow",
  ): boolean {
    const state = this.miniGames[side];
    if (state.status !== "sorting" || index < 0 || index >= state.stones.length) return false;
    if (state.placed[index] !== null) return false;

    state.placed[index] = color;
    state.progress += 1;
    if (state.stones[index] === color) state.correct += 1;
    if (state.progress === state.stones.length)
      this.awardMiniGame(side, state, sortingReward(state.correct));
    return true;
  }

  private reactMiniGame(side: Side): boolean {
    const state = this.miniGames[side];
    if (state.status === "reaction-wait") {
      state.status = "false-start";
      state.reward = 0;
      return true;
    }
    if (state.status !== "reaction-ready") return false;

    this.awardMiniGame(side, state, reactionReward(state.elapsed * 1000));
    return true;
  }

  private chooseMiniGameMemoryColor(
    side: Side,
    color: "red" | "blue" | "green" | "yellow",
  ): boolean {
    const state = this.miniGames[side];
    if (state.status !== "memory-input" || state.progress >= state.sequence.length) return false;
    if (state.sequence[state.progress] === color) state.correct += 1;
    state.progress += 1;
    if (state.progress === state.sequence.length)
      this.awardMiniGame(side, state, memoryReward(state.correct));
    return true;
  }

  private awardMiniGame(side: Side, state: MiniGameState, reward: number): void {
    state.status = "finished";
    state.reward = reward;
    this.players[side].gold += reward;
    this.event = `${side === "left" ? "Левый" : "Правый"} игрок заработал ${reward} золота в мини-игре`;
  }

  private stepMiniGames(delta: number): void {
    for (const side of ["left", "right"] as const) {
      const state = this.miniGames[side];
      if (state.status === "reaction-wait") {
        state.remaining = Math.max(0, state.remaining - delta);
        if (state.remaining <= 0) {
          state.status = "reaction-ready";
          state.elapsed = 0;
        }
      } else if (state.status === "reaction-ready") {
        state.elapsed += delta;
      } else if (state.status === "memory-show") {
        state.remaining = Math.max(0, state.remaining - delta);
        if (state.remaining <= 0) state.status = "memory-input";
      }
    }
  }

  private upgrade(side: Side, kind: UpgradeId): boolean {
    const player = this.players[side];
    const level = player[`${kind}Level`];
    if (level >= 5) return false;
    const cost = upgradeCost(kind, level);
    if (player.gold < cost) return false;
    player.gold -= cost;
    player[`${kind}Level`] += 1;
    if (kind === "armor") {
      for (const body of Matter.Composite.allBodies(this.engine.world)) {
        const meta = bodyMeta.get(body.id);
        if (!meta || meta.side !== side || meta.weapon) continue;
        meta.maxHp *= 1.12;
        meta.hp = Math.min(meta.maxHp, meta.hp + meta.maxHp * 0.18);
      }
    }
    this.event = `${UPGRADES[kind].name}: уровень ${level + 1}`;
    return true;
  }

  private fire(side: Side, id: WeaponId, angle: number, power: number): boolean {
    const player = this.players[side];
    const weapon = WEAPONS[id];
    if (player.cooldown > 0 || player.gold < weapon.cost) return false;
    if (!player.unlocked.includes(id)) {
      if (player.gold < weapon.cost + weapon.unlock) return false;
      player.gold -= weapon.unlock;
      player.unlocked.push(id);
    }
    player.gold -= weapon.cost;
    player.cooldown = weapon.cooldown;
    player.shots += 1;
    const speed = projectileSpeed(id, power);
    const offsets = id === "scatter" ? [-6, 0, 6] : [0];
    for (const offset of offsets)
      spawnProjectile(this.engine, side, id, angle, speed, weapon.radius, offset);
    this.event = `${weapon.name}: залп!`;
    return true;
  }

  step(delta: number, training: boolean): void {
    if (this.phase !== "playing") return;
    this.remaining = Math.max(0, this.remaining - delta);
    this.rouletteCooldown = Math.max(0, this.rouletteCooldown - delta);
    this.stepMiniGames(delta);
    this.stepSlots(delta);
    for (const side of ["left", "right"] as const) {
      const player = this.players[side];
      player.gold += (3 + player.economyLevel * 2) * delta;
      player.cooldown = Math.max(0, player.cooldown - delta);
    }
    if (training) this.updateAi(delta);
    Matter.Engine.update(this.engine, delta * 1000);
    for (const body of Matter.Composite.allBodies(this.engine.world)) {
      const meta = bodyMeta.get(body.id);
      if (!meta) continue;
      if (
        meta.hp <= 0 ||
        body.position.y > WORLD.height + 200 ||
        body.position.x < -250 ||
        body.position.x > WORLD.width + 250
      ) {
        this.destroyed.add(body.id);
      }
    }
    for (const id of this.destroyed) {
      const body = Matter.Composite.allBodies(this.engine.world).find(
        (candidate) => candidate.id === id,
      );
      if (body) removeBody(this.engine, body);
    }
    this.destroyed.clear();
    const leftCore = getCore(this.engine, "left");
    const rightCore = getCore(this.engine, "right");
    if (!leftCore || !rightCore || this.remaining <= 0.0001) this.finish(leftCore, rightCore);
  }

  private stepSlots(delta: number): void {
    for (const side of ["left", "right"] as const) {
      const machine = this.slots[side];
      if (machine.spinning <= 0) continue;
      machine.spinning = Math.max(0, machine.spinning - delta);
      if (machine.spinning > 0) continue;

      const payout = machine.pendingPayout;
      machine.pendingPayout = 0;
      this.players[side].gold += payout;
      machine.lastResult = {
        id: machine.spinId,
        reels: [...machine.reels],
        stake: SLOT_COST,
        payout,
      };
      const combination = machine.reels.join(" · ");
      this.event =
        payout > 0
          ? `${side === "left" ? "Левый" : "Правый"} автомат: выигрыш ${payout} золота`
          : `${side === "left" ? "Левый" : "Правый"} автомат: ${combination} — без выигрыша`;
    }
  }

  private finish(left: Matter.Body | undefined, right: Matter.Body | undefined): void {
    const leftHp = left ? Math.max(0, bodyMeta.get(left.id)?.hp ?? 0) : 0;
    const rightHp = right ? Math.max(0, bodyMeta.get(right.id)?.hp ?? 0) : 0;
    this.winner = leftHp === rightHp ? "draw" : leftHp > rightHp ? "left" : "right";
    this.phase = "finished";
    this.event = this.winner === "draw" ? "Осада окончена: ничья" : "Ядро замка уничтожено";
  }

  private updateAi(delta: number): void {
    this.aiClock += delta;
    this.aiShotClock -= delta;
    if (this.aiClock >= 0.42) {
      this.aiClock = 0;
      this.command("right", { type: "click" });
    }
    const player = this.players.right;
    if (player.gold > 155 && player.economyLevel < 2)
      this.command("right", { type: "upgrade", upgrade: "economy" });
    if (player.gold > 300 && player.damageLevel < 2)
      this.command("right", { type: "upgrade", upgrade: "damage" });
    if (this.aiShotClock <= 0) {
      const weapon: WeaponId =
        player.unlocked.includes("fire") || player.gold > 240 ? "fire" : "stone";
      this.command("right", {
        type: "fire",
        weapon,
        angle: 43 + Math.random() * 5,
        power: 57 + Math.random() * 8,
      });
      this.aiShotClock = 2.4 + Math.random() * 2;
    }
  }

  snapshot(): GameSnapshot {
    return {
      phase: this.phase,
      remaining: this.remaining,
      players: structuredClone(this.players),
      bodies: getSnapshotBodies(this.engine),
      winner: this.winner,
      event: this.event,
      rouletteCooldown: this.rouletteCooldown,
      rouletteResult: this.rouletteResult,
      miniGames: structuredClone(this.miniGames),
      slots: structuredClone(this.slots),
    };
  }
}
