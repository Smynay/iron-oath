import { BLOCK_IDS, CONSTRUCTION, WORLD } from "./config";
import { constructionPosition } from "./construction";
import type { ConstructionPreview } from "./construction-renderer";
import type { BuildTool, GameCommand, GameSnapshot, Side } from "./types";

interface ConstructionControlsHandlers {
  issue: (command: GameCommand) => void;
  snapshot: () => GameSnapshot;
  side: () => Side;
  toolChanged: (tool: BuildTool) => void;
  previewChanged: (preview: ConstructionPreview | null) => void;
}

export class ConstructionControls {
  private tool: BuildTool = "stone";
  private cursor = { column: 5, row: 0 };

  constructor(private readonly handlers: ConstructionControlsHandlers) {}

  refresh(active: boolean): void {
    this.handlers.previewChanged(active ? { tool: this.tool, ...this.cursor } : null);
  }

  select(tool: BuildTool): void {
    this.tool = tool;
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
        this.cursor.column = Math.max(0, this.cursor.column - 1);
        break;
      case "ArrowRight":
        this.cursor.column = Math.min(CONSTRUCTION.columns - 1, this.cursor.column + 1);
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
    this.updateCursor(point);
    this.refresh(true);
  }

  place(point: { x: number; y: number }): void {
    this.updateCursor(point);
    this.build();
    this.refresh(true);
  }

  erase(point: { x: number; y: number }): void {
    this.updateCursor(point);
    this.remove();
    this.refresh(true);
  }

  private updateCursor(point: { x: number; y: number }): void {
    const localX = this.handlers.side() === "left" ? point.x : WORLD.width - point.x;
    const column = Math.floor((localX - CONSTRUCTION.x) / CONSTRUCTION.cellWidth);
    const row = Math.floor((WORLD.ground - point.y) / CONSTRUCTION.cellHeight);
    if (column >= 0 && column < CONSTRUCTION.columns && row >= 0 && row < CONSTRUCTION.rows)
      this.cursor = { column, row };
  }

  private build(): void {
    if (this.tool === "erase") this.remove();
    else this.handlers.issue({ type: "place", block: this.tool, ...this.cursor });
  }

  private remove(): void {
    const snapshot = this.handlers.snapshot();
    const side = this.handlers.side();
    const point = constructionPosition(side, this.cursor.column, this.cursor.row);
    const body = [...snapshot.bodies]
      .reverse()
      .find(
        (candidate) =>
          candidate.side === side &&
          (candidate.kind === "brick" || candidate.kind === "core") &&
          Math.abs(candidate.x - point.x) <= candidate.width / 2 &&
          Math.abs(candidate.y - point.y) <= candidate.height / 2,
      );
    if (body) this.handlers.issue({ type: "remove", bodyId: body.id });
  }
}
