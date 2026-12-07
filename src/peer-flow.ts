import type { PeerConnection } from "./network";
import type { UI } from "./ui";

export class PeerFlow {
  private busy = false;

  constructor(
    private readonly peer: PeerConnection,
    private readonly ui: UI,
  ) {}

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
