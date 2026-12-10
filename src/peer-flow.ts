import { validateRoomCode } from "./network";
import type { PeerConnection } from "./network";
import type { Side } from "./types";
import type { UI, UiAction } from "./ui";

export class PeerFlow {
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
        this.createRoom();
        break;
      case "join-room":
        this.joinRoom();
        break;
      case "copy-room":
        void this.copy();
        break;
    }
  }

  reset(): void {
    this.peer.close();
    this.ui.signal("room-code-output", "");
  }

  private createRoom(): void {
    this.reset();
    this.run("Создаём комнату…", () => {
      this.peer.createRoom((code) => {
        this.ui.signal("room-code-output", code);
        if (code) this.ui.networkStatus("Комната готова. Передайте код сопернику.");
      });
    });
  }

  private joinRoom(): void {
    this.reset();
    this.run("Подключаемся к комнате…", () => {
      this.peer.joinRoom(validateRoomCode(this.ui.signal("room-code-input")));
    });
  }

  private async copy(): Promise<void> {
    try {
      await this.ui.copySignal("room-code-output");
    } catch (error) {
      this.ui.networkStatus(
        error instanceof Error ? error.message : "Не удалось скопировать код",
        true,
      );
    }
  }

  private run(status: string, action: () => void): void {
    this.ui.networkStatus(status);
    try {
      action();
    } catch (error) {
      this.ui.networkStatus(
        error instanceof Error ? error.message : "Не удалось установить соединение",
        true,
      );
    }
  }
}
