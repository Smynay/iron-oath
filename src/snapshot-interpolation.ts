import type { GameSnapshot } from "./types";

interface TimedSnapshot {
  readonly receivedAt: number;
  readonly snapshot: GameSnapshot;
}

const RENDER_DELAY_MS = 120;
const MAX_BUFFERED_SNAPSHOTS = 32;

function lerp(start: number, end: number, amount: number): number {
  return start + (end - start) * amount;
}

export class SnapshotInterpolation {
  private snapshots: TimedSnapshot[] = [];

  clear(): void {
    this.snapshots = [];
  }

  push(snapshot: GameSnapshot, receivedAt: number): void {
    this.snapshots.push({ snapshot, receivedAt });
    if (this.snapshots.length > MAX_BUFFERED_SNAPSHOTS)
      this.snapshots.splice(0, this.snapshots.length - MAX_BUFFERED_SNAPSHOTS);
  }

  sample(now: number, latest: GameSnapshot): GameSnapshot {
    const target = now - RENDER_DELAY_MS;
    let older: TimedSnapshot | undefined;
    let newer: TimedSnapshot | undefined;
    for (const entry of this.snapshots) {
      if (entry.receivedAt <= target) older = entry;
      else {
        newer = entry;
        break;
      }
    }
    if (!older || !newer) return (older ?? newer)?.snapshot ?? latest;
    if (older.receivedAt === newer.receivedAt) return newer.snapshot;

    const amount = (target - older.receivedAt) / (newer.receivedAt - older.receivedAt);
    const previousBodies = new Map(older.snapshot.bodies.map((body) => [body.id, body]));
    return {
      ...newer.snapshot,
      bodies: newer.snapshot.bodies.map((body) => {
        const previous = previousBodies.get(body.id);
        if (!previous || previous.kind !== body.kind) return body;
        return {
          ...body,
          x: lerp(previous.x, body.x, amount),
          y: lerp(previous.y, body.y, amount),
          angle: lerp(previous.angle, body.angle, amount),
        };
      }),
    };
  }
}
