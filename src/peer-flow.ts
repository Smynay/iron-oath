import type { PeerConnection } from "./network";
import type { Side } from "./types";
import type { UI, UiAction } from "./ui";
import {
  publishRoom,
  readRoomOffer,
  removeRoom,
  validateRoomCode,
  waitRoomAnswer,
  writeRoomAnswer,
} from "./p2p-firebase";

export class PeerFlow {
  private pending: AbortController | null = null;
  private room: string | null = null;

  constructor(
    private readonly peer: PeerConnection,
    private readonly ui: UI,
  ) {}

  handleAction(action: UiAction, setRole: (side: Side, authority: boolean) => void): void {
    switch (action) {
      case "host":
        this.reset();
        setRole("left", true);
        this.ui.showPeer("host");
        break;
      case "join":
        this.reset();
        setRole("right", false);
        this.ui.showPeer("join");
        break;
      case "create-room":
        void this.createRoom();
        break;
      case "join-room":
        void this.joinRoom();
        break;
      case "wait-answer":
        void this.acceptAnswer();
        break;
      case "copy-room":
        void this.copy();
        break;
    }
  }

  reset(): void {
    this.pending?.abort();
    this.pending = null;
    this.peer.close();
    this.ui.signal("room-code-output", "");
    void this.clearRoom().catch((error: unknown) => {
      console.warn("Не удалось удалить комнату", error);
    });
  }

  private async clearRoom(): Promise<void> {
    const code = this.room;
    this.room = null;
    if (code !== null) await removeRoom(code);
  }

  async createRoom(): Promise<void> {
    await this.run("Создаём комнату…", async (signal) => {
      this.ui.signal("room-code-output", "");
      await this.clearRoom();
      signal.throwIfAborted();
      const offer = await this.peer.createRoomOffer();
      signal.throwIfAborted();
      const code = await publishRoom(offer, signal);
      if (signal.aborted) {
        await removeRoom(code);
        signal.throwIfAborted();
      }
      this.room = code;
      this.ui.signal("room-code-output", code);
      return "Комната готова. Передайте код сопернику.";
    });
  }

  async joinRoom(): Promise<void> {
    await this.run("Подключаемся к комнате…", async (signal) => {
      const code = validateRoomCode(this.ui.signal("room-code-input"));
      const offer = await readRoomOffer(code, signal);
      signal.throwIfAborted();
      const answer = await this.peer.createRoomAnswer(offer);
      signal.throwIfAborted();
      await writeRoomAnswer(code, answer, signal);
      return "Ждём, пока хост примет подключение.";
    });
  }

  async acceptAnswer(): Promise<void> {
    await this.run("Ждём подключения соперника…", async (signal) => {
      if (!this.room) throw new Error("Сначала создайте комнату");
      const answer = await waitRoomAnswer(this.room, signal);
      signal.throwIfAborted();
      await this.peer.applyRoomAnswer(answer);
      signal.throwIfAborted();
      await this.clearRoom();
      return "Ответ принят. Открываем игровой канал…";
    });
  }

  async copy(): Promise<void> {
    try {
      await this.ui.copySignal("room-code-output");
    } catch (error) {
      this.ui.networkStatus(
        error instanceof Error ? error.message : "Не удалось скопировать код",
        true,
      );
    }
  }

  private async run(
    pending: string,
    action: (signal: AbortSignal) => Promise<string>,
  ): Promise<void> {
    if (this.pending) return;
    const controller = new AbortController();
    this.pending = controller;
    this.ui.networkStatus(pending);
    try {
      const status = await action(controller.signal);
      if (!controller.signal.aborted) this.ui.networkStatus(status);
    } catch (error) {
      if (controller.signal.aborted) return;
      this.ui.networkStatus(
        error instanceof Error ? error.message : "Не удалось установить соединение",
        true,
      );
    } finally {
      if (this.pending === controller) this.pending = null;
    }
  }
}
