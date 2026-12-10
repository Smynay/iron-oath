/// <reference types="vite/client" />

import { commandSchema, networkMessageSchema } from "./types";
import type { GameCommand, GameSnapshot, NetworkMessage } from "./types";

interface PeerCallbacks {
  onOpen: () => void;
  onSnapshot: (snapshot: GameSnapshot) => void;
  onCommand: (command: GameCommand) => void;
  onStatus: (status: string) => void;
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

  private async localDescription(peer: RTCPeerConnection): Promise<RTCSessionDescription> {
    if (peer.iceGatheringState !== "complete") {
      await new Promise<void>((resolve) => {
        const finish = () => {
          window.clearTimeout(timeout);
          peer.removeEventListener("icegatheringstatechange", checkState);
          resolve();
        };
        const checkState = () => {
          if (peer.iceGatheringState === "complete") finish();
        };
        const timeout = window.setTimeout(finish, 7000);
        peer.addEventListener("icegatheringstatechange", checkState);
      });
    }
    const description = peer.localDescription;
    if (!description?.sdp) throw new TypeError("Браузер не сформировал описание подключения");
    return description;
  }

  async createRoomOffer(): Promise<RTCSessionDescription> {
    const peer = this.createPeer();
    this.configureChannel(peer.createDataChannel("iron-oath", { ordered: true }));
    await peer.setLocalDescription(await peer.createOffer());
    return this.localDescription(peer);
  }

  async createRoomAnswer(offer: RTCSessionDescriptionInit): Promise<RTCSessionDescription> {
    const peer = this.createPeer();
    peer.ondatachannel = ({ channel }) => this.configureChannel(channel);
    await peer.setRemoteDescription(offer);
    await peer.setLocalDescription(await peer.createAnswer());
    return this.localDescription(peer);
  }

  async applyRoomAnswer(answer: RTCSessionDescriptionInit): Promise<void> {
    if (!this.peer) throw new TypeError("Сначала создайте комнату");
    await this.peer.setRemoteDescription(answer);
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
