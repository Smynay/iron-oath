import { BLOCK_IDS, CONSTRUCTION, WORLD } from "./config";
import { constructionPosition } from "./construction";
import type { ConstructionPreview } from "./construction-renderer";
import type { BodySnapshot, BuildTool, GameCommand, GameSnapshot, Side } from "./types";

const initialColumn = Math.floor(CONSTRUCTION.columns / 2);

interface ConstructionControlsHandlers {
  issue: (command: GameCommand) => void;
  snapshot: () => GameSnapshot;
  side: () => Side;
  toolChanged: (tool: BuildTool) => void;
  previewChanged: (preview: ConstructionPreview | null) => void;
}

export class ConstructionControls {
  private tool: BuildTool = "stone";
  private beamStart: number | null = null;
  private cursor = { column: initialColumn, row: 0 };

  constructor(private readonly handlers: ConstructionControlsHandlers) {}

  reset(): void {
    this.cursor = { column: initialColumn, row: 0 };
    this.select("stone");
  }

  refresh(active: boolean): void {
    this.handlers.previewChanged(
      active ? { tool: this.tool, ...this.cursor, beamStart: this.beamStart } : null,
    );
  }

  select(tool: BuildTool): void {
    this.tool = tool;
    this.beamStart = null;
    this.handlers.toolChanged(tool);
    this.refresh(true);
  }

  handleKey(event: KeyboardEvent): void {
    const key = event.key || event.code;
    const block = BLOCK_IDS[Number(key) - 1];
    if (block) {
      event.preventDefault();
      this.select(block);
      return;
    }
    let handled = true;
    switch (key) {
      case "ArrowUp":
        this.cursor.row = Math.min(CONSTRUCTION.rows - 1, this.cursor.row + 1);
        break;
      case "ArrowDown":
        this.cursor.row = Math.max(0, this.cursor.row - 1);
        break;
      case "ArrowLeft":
      case "ArrowRight":
        this.moveColumn(key === "ArrowRight");
        break;
      case "Enter":
        if (!event.repeat) this.build();
        break;
      case "Delete":
      case "Backspace":
        if (!event.repeat) this.remove();
        break;
      default:
        handled = false;
    }
    if (handled) {
      event.preventDefault();
      this.refresh(true);
    }
  }

  move(point: { x: number; y: number }): void {
    this.refresh(this.updateCursor(point));
  }

  place(point: { x: number; y: number }): void {
    if (!this.updateCursor(point)) return;
    this.build();
    this.refresh(true);
  }

  erase(point: { x: number; y: number }): void {
    if (!this.updateCursor(point)) return;
    this.remove();
    this.refresh(true);
  }

  private moveColumn(right: boolean): void {
    const step = right === (this.handlers.side() === "left") ? 1 : -1;
    this.cursor.column = Math.max(0, Math.min(CONSTRUCTION.columns - 1, this.cursor.column + step));
  }

  private updateCursor(point: { x: number; y: number }): boolean {
    const localX = this.handlers.side() === "left" ? point.x : WORLD.width - point.x;
    const column = Math.floor((localX - CONSTRUCTION.x) / CONSTRUCTION.cellWidth);
    const row = Math.floor((WORLD.ground - point.y) / CONSTRUCTION.cellHeight);
    if (column < 0 || column >= CONSTRUCTION.columns || row < 0 || row >= CONSTRUCTION.rows)
      return false;
    this.cursor = { column, row };
    return true;
  }

  private build(): void {
    if (this.tool === "erase") this.remove();
    else if (this.tool === "beam") this.connectBlock();
    else if (typeof this.tool === "object")
      this.handlers.issue({
        type: "core",
        ziggurat: this.tool.ziggurat,
        column: this.cursor.column,
      });
    else this.handlers.issue({ type: "place", block: this.tool, ...this.cursor });
  }

  private remove(): void {
    const body = this.bodyAtCursor();
    if (body) {
      if (body.id === this.beamStart) this.beamStart = null;
      this.handlers.issue({ type: "remove", bodyId: body.id });
    }
  }

  private connectBlock(): void {
    const body = this.bodyAtCursor();
    if (body?.kind !== "brick") return;
    if (this.beamStart === null) {
      this.beamStart = body.id;
      return;
    }
    if (this.beamStart !== body.id)
      this.handlers.issue({ type: "beam", from: this.beamStart, to: body.id });
    this.beamStart = null;
  }

  private bodyAtCursor(): BodySnapshot | undefined {
    const snapshot = this.handlers.snapshot();
    const side = this.handlers.side();
    const point = constructionPosition(side, this.cursor.column, this.cursor.row);
    return [...snapshot.bodies]
      .reverse()
      .find(
        (candidate) =>
          candidate.side === side &&
          (candidate.kind === "brick" || candidate.kind === "core") &&
          Math.abs(candidate.x - point.x) <= candidate.width / 2 &&
          Math.abs(candidate.y - point.y) <= candidate.height / 2,
      );
  }
}
