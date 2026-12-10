/// <reference types="vite/client" />

import { Peer, PeerErrorType, SerializationType } from "peerjs";
import type { DataConnection, PeerOptions } from "peerjs";
import { commandSchema, networkMessageSchema } from "./types";
import type { GameCommand, GameSnapshot, NetworkMessage } from "./types";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CHANNEL_LABEL = "iron-oath";
const CONNECT_TIMEOUT_MS = 20_000;

interface PeerCallbacks {
  readonly onOpen: () => void;
  readonly onSnapshot: (snapshot: GameSnapshot) => void;
  readonly onCommand: (command: GameCommand) => void;
  readonly onStatus: (status: string) => void;
}

function peerOptions(): PeerOptions {
  const options: PeerOptions = {};
  const serverUrl = import.meta.env["VITE_PEER_SERVER_URL"]?.trim();
  if (serverUrl) {
    const url = new URL(serverUrl);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new TypeError("Адрес PeerServer должен использовать HTTP или HTTPS");
    }
    options.host = url.hostname;
    options.port = url.port ? Number(url.port) : url.protocol === "https:" ? 443 : 80;
    options.secure = url.protocol === "https:";
    options.path = url.pathname;
  }

  const turnUrls = (import.meta.env["VITE_TURN_URLS"] ?? "")
    .split(",")
    .map((url: string) => url.trim())
    .filter(Boolean);
  if (turnUrls.length > 0) {
    const username = import.meta.env["VITE_TURN_USERNAME"];
    const credential = import.meta.env["VITE_TURN_CREDENTIAL"];
    if (!username || !credential) {
      throw new TypeError("Для TURN задайте адрес, имя пользователя и пароль");
    }
    options.config = {
      iceServers: [
        { urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] },
        { urls: turnUrls, username, credential },
      ],
    };
  }
  return options;
}

function roomId(code: string): string {
  return `iron-oath-room-${code}`;
}

export function validateRoomCode(input: string): string {
  const code = input.trim().toUpperCase();
  if (!/^[A-HJ-NP-Z2-9]{4}$/.test(code)) {
    throw new TypeError("Введите корректный код из четырёх символов");
  }
  return code;
}

export class PeerConnection {
  private peer: Peer | null = null;
  private channel: DataConnection | null = null;
  private timer: number | undefined;

  constructor(private readonly callbacks: PeerCallbacks) {}

  createRoom(onReady: (code: string) => void, attempts = 5): void {
    this.close();
    const code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (value) =>
      CODE_CHARS.charAt(value % CODE_CHARS.length),
    ).join("");
    const peer = new Peer(roomId(code), peerOptions());
    this.watchPeer(
      peer,
      () => onReady(""),
      () => {
        if (attempts <= 1) return false;
        this.createRoom(onReady, attempts - 1);
        return true;
      },
    );
    peer.once("open", () => {
      if (this.peer !== peer) return;
      this.clearTimeout();
      onReady(code);
    });
    peer.on("connection", (channel) => {
      if (this.peer !== peer || this.channel || channel.label !== CHANNEL_LABEL) {
        channel.close();
        return;
      }
      this.configureChannel(channel, () => {
        this.channel = null;
        channel.close();
        this.callbacks.onStatus(
          "Ошибка подключения соперника. Передайте код для повторной попытки.",
        );
      });
    });
  }

  joinRoom(code: string): void {
    this.close();
    const peer = new Peer(peerOptions());
    this.watchPeer(peer, () => {});
    peer.on("connection", (channel) => channel.close());
    peer.once("open", () => {
      if (this.peer !== peer) return;
      const channel = peer.connect(roomId(code), {
        label: CHANNEL_LABEL,
        reliable: true,
        serialization: SerializationType.Binary,
      });
      if (channel) this.configureChannel(channel, (status) => this.fail(status));
    });
  }

  private watchPeer(peer: Peer, onFailure: () => void, retryCollision?: () => boolean): void {
    this.peer = peer;
    const fail = (status: string) => {
      onFailure();
      this.fail(status);
    };
    this.startTimeout(() => fail("Сервис комнат не ответил вовремя"));
    peer.on("error", (error) => {
      if (this.peer !== peer || this.channel?.open) return;
      if (error.type === PeerErrorType.UnavailableID && retryCollision?.()) return;
      fail(error.type === PeerErrorType.PeerUnavailable ? "Комната не найдена" : error.message);
    });
    peer.on("disconnected", () => {
      if (this.peer === peer && !this.channel?.open) fail("Сервис комнат недоступен");
    });
  }

  private configureChannel(channel: DataConnection, onFailure: (status: string) => void): void {
    this.channel = channel;
    let opened = false;
    const end = (status: string) => {
      if (this.channel !== channel) return;
      this.clearTimeout();
      if (!opened) {
        onFailure(status);
        return;
      }
      this.close();
      this.callbacks.onStatus("Соперник отключился");
    };
    this.startTimeout(() => end("Игровой канал не открылся вовремя"));
    const connection = channel.peerConnection;
    connection.addEventListener("connectionstatechange", () => {
      const state = connection.connectionState;
      if (state === "disconnected" || state === "failed" || state === "closed") end(state);
    });
    channel.once("open", () => {
      if (this.channel !== channel) return;
      this.clearTimeout();
      opened = true;
      this.callbacks.onOpen();
    });
    channel.once("close", () => end("Соперник отключился до начала боя"));
    channel.on("error", (error) => end(error.message));
    channel.on("data", (data: unknown) => {
      if (this.channel !== channel) return;
      let payload: unknown;
      try {
        if (typeof data !== "string") throw new TypeError("Ожидалось текстовое сообщение");
        payload = JSON.parse(data);
      } catch (error) {
        this.callbacks.onStatus(
          error instanceof Error ? `Ошибка данных: ${error.message}` : "Ошибка данных",
        );
        return;
      }
      const result = networkMessageSchema.safeParse(payload);
      if (!result.success) {
        this.callbacks.onStatus(`Ошибка данных: ${result.error.message}`);
        return;
      }
      const message = result.data;
      if (message.type === "snapshot") this.callbacks.onSnapshot(message.snapshot);
      else this.callbacks.onCommand(message.command);
    });
  }

  private startTimeout(onTimeout: () => void): void {
    this.clearTimeout();
    this.timer = window.setTimeout(onTimeout, CONNECT_TIMEOUT_MS);
  }

  private clearTimeout(): void {
    window.clearTimeout(this.timer);
    this.timer = undefined;
  }

  private fail(status: string): void {
    this.close();
    this.callbacks.onStatus(`Ошибка подключения: ${status}`);
  }

  sendCommand(command: GameCommand): void {
    this.send({ type: "command", command: commandSchema.parse(command) });
  }

  sendSnapshot(snapshot: GameSnapshot): void {
    this.send({ type: "snapshot", snapshot });
  }

  private send(message: NetworkMessage): void {
    if (this.channel?.open) void this.channel.send(JSON.stringify(message));
  }

  close(): void {
    this.clearTimeout();
    const peer = this.peer;
    this.peer = null;
    this.channel = null;
    peer?.destroy();
  }
}
