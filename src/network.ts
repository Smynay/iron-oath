/// <reference types="vite/client" />

import { commandSchema, networkMessageSchema } from "./types";
import type { GameCommand, GameSnapshot, NetworkMessage } from "./types";

interface PeerCallbacks {
  onOpen: () => void;
  onSnapshot: (snapshot: GameSnapshot) => void;
  onCommand: (command: GameCommand) => void;
  onStatus: (status: string) => void;
}

function encode(description: RTCSessionDescriptionInit): string {
  return btoa(JSON.stringify(description));
}

function decode(code: string): RTCSessionDescriptionInit {
  const parsed: unknown = JSON.parse(atob(code.trim()));
  if (typeof parsed !== "object" || parsed === null || !("type" in parsed) || !("sdp" in parsed)) {
    throw new TypeError("Код не содержит SDP-описание");
  }
  if (typeof parsed.type !== "string" || typeof parsed.sdp !== "string")
    throw new TypeError("Некорректный SDP-код");
  return { type: parsed.type as RTCSdpType, sdp: parsed.sdp };
}

export class PeerConnection {
  private peer: RTCPeerConnection | null = null;
  private channel: RTCDataChannel | null = null;

  constructor(private readonly callbacks: PeerCallbacks) {}

  private createPeer(): RTCPeerConnection {
    this.close();
    const iceServers: RTCIceServer[] = [
      { urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] },
    ];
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
      iceServers.push({ urls: turnUrls, username, credential });
    }
    const peer = new RTCPeerConnection({ iceServers });
    this.peer = peer;
    peer.onconnectionstatechange = () => {
      this.callbacks.onStatus(`Соединение: ${peer.connectionState}`);
    };
    return peer;
  }

  private configureChannel(channel: RTCDataChannel): void {
    this.channel = channel;
    channel.onopen = () => this.callbacks.onOpen();
    channel.onclose = () => this.callbacks.onStatus("Соперник отключился");
    channel.onmessage = ({ data }: MessageEvent<string>) => {
      try {
        const message: NetworkMessage = networkMessageSchema.parse(JSON.parse(data));
        if (message.type === "snapshot") this.callbacks.onSnapshot(message.snapshot);
        else this.callbacks.onCommand(message.command);
      } catch (error) {
        this.callbacks.onStatus(
          error instanceof Error ? `Ошибка данных: ${error.message}` : "Ошибка данных",
        );
      }
    };
  }

  private async readyCode(peer: RTCPeerConnection): Promise<string> {
    if (!peer.localDescription) throw new TypeError("Браузер не создал SDP-описание");
    if (peer.iceGatheringState !== "complete") {
      await new Promise<void>((resolve) => {
        const timeout = window.setTimeout(() => resolve(), 7000);
        peer.addEventListener("icegatheringstatechange", () => {
          if (peer.iceGatheringState === "complete") {
            window.clearTimeout(timeout);
            resolve();
          }
        });
      });
    }
    return encode(peer.localDescription);
  }

  async createOffer(): Promise<string> {
    const peer = this.createPeer();
    this.configureChannel(peer.createDataChannel("iron-oath", { ordered: true }));
    await peer.setLocalDescription(await peer.createOffer());
    return this.readyCode(peer);
  }

  async acceptOffer(code: string): Promise<string> {
    const peer = this.createPeer();
    peer.ondatachannel = ({ channel }) => this.configureChannel(channel);
    await peer.setRemoteDescription(decode(code));
    await peer.setLocalDescription(await peer.createAnswer());
    return this.readyCode(peer);
  }

  async acceptAnswer(code: string): Promise<void> {
    if (!this.peer) throw new TypeError("Сначала создайте приглашение");
    await this.peer.setRemoteDescription(decode(code));
  }

  sendCommand(command: GameCommand): void {
    const parsed = commandSchema.parse(command);
    this.send({ type: "command", command: parsed });
  }

  sendSnapshot(snapshot: GameSnapshot): void {
    this.send({ type: "snapshot", snapshot });
  }

  private send(message: NetworkMessage): void {
    if (this.channel?.readyState === "open") this.channel.send(JSON.stringify(message));
  }

  close(): void {
    if (this.channel) this.channel.onclose = null;
    if (this.peer) this.peer.onconnectionstatechange = null;
    this.channel?.close();
    this.peer?.close();
    this.channel = null;
    this.peer = null;
  }
}
