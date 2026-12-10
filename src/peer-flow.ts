import type { PeerConnection } from "./network";
import type { Side } from "./types";
import type { UI, UiAction } from "./ui";

export class PeerFlow {
  private busy = false;

  constructor(
    private readonly peer: PeerConnection,
    private readonly ui: UI,
  ) {}

  handleAction(action: UiAction, setRole: (side: Side, authority: boolean) => void): boolean {
    switch (action) {
      case "host":
        this.peer.close();
        setRole("left", true);
        this.ui.showPeer("host");
        return true;
      case "join":
        this.peer.close();
        setRole("right", false);
        this.ui.showPeer("join");
        return true;
      case "create-offer":
        void this.createOffer();
        return true;
      case "accept-offer":
        void this.acceptOffer();
        return true;
      case "accept-answer":
        void this.acceptAnswer();
        return true;
      case "copy-offer":
        void this.copy("offer-output");
        return true;
      case "copy-answer":
        void this.copy("answer-output");
        return true;
      case "cancel-peer":
        this.peer.close();
        this.ui.showMenu();
        return true;
      default:
        return false;
    }
  }

  async createOffer(): Promise<void> {
    await this.run("Формируем приглашение и ищем сетевой маршрут…", async () => {
      this.ui.signal("offer-output", await this.peer.createOffer());
      return "Приглашение готово. Передайте его сопернику.";
    });
  }

  async acceptOffer(): Promise<void> {
    await this.run("Проверяем приглашение и формируем ответ…", async () => {
      this.ui.signal("answer-output", await this.peer.acceptOffer(this.ui.signal("offer-input")));
      return "Ответ готов. Передайте его хосту.";
    });
  }

  async acceptAnswer(): Promise<void> {
    await this.run("Устанавливаем прямое соединение…", async () => {
      await this.peer.acceptAnswer(this.ui.signal("answer-input"));
      return "Ответ принят. Ждём P2P-канал…";
    });
  }

  async copy(id: "offer-output" | "answer-output"): Promise<void> {
    try {
      await this.ui.copySignal(id);
    } catch (error) {
      this.ui.networkStatus(
        error instanceof Error ? error.message : "Не удалось скопировать код",
        true,
      );
    }
  }

  private async run(pending: string, action: () => Promise<string>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.ui.networkStatus(pending);
    try {
      this.ui.networkStatus(await action());
    } catch (error) {
      this.ui.networkStatus(
        error instanceof Error ? error.message : "Не удалось установить соединение",
        true,
      );
    } finally {
      this.busy = false;
    }
  }
}
