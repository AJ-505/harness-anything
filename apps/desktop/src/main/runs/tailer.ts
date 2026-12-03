import { open, stat } from "node:fs/promises";
import type { EngineEvent } from "../../shared/types";
import { parseEngineEvent } from "../../shared/validation";

export interface TailBatch {
  events: EngineEvent[];
  warnings: string[];
  offset: number;
  truncated: boolean;
  carry: JsonlCarry;
}

/**
 * Splits a byte stream into complete UTF-8 lines. A partial line stays in the
 * carry buffer, so a multi-byte character split across two reads is never
 * decoded twice or lost.
 */
export class JsonlCarry {
  private carry: Buffer = Buffer.alloc(0);

  push(chunk: Buffer): string[] {
    const data = this.carry.length > 0 ? Buffer.concat([this.carry, chunk]) : chunk;
    const lines: string[] = [];
    let start = 0;
    for (let i = 0; i < data.length; i += 1) {
      if (data[i] === 0x0a) {
        const raw = data.subarray(start, i);
        const text = raw.toString("utf8").replace(/\r$/, "");
        if (text.length > 0) lines.push(text);
        start = i + 1;
      }
    }
    this.carry = data.subarray(start);
    return lines;
  }

  flush(): string[] {
    if (this.carry.length === 0) return [];
    const text = this.carry.toString("utf8").replace(/\r$/, "");
    this.carry = Buffer.alloc(0);
    return text.length > 0 ? [text] : [];
  }
}

export function decodeJsonlChunk(chunk: Buffer, carry = new JsonlCarry()): { events: EngineEvent[]; warnings: string[]; carry: JsonlCarry } {
  const events: EngineEvent[] = [];
  const warnings: string[] = [];
  for (const line of carry.push(chunk)) {
    const event = parseEngineEvent(line);
    if (event) events.push(event);
    else warnings.push(`Unreadable event line: ${line.slice(0, 180)}`);
  }
  return { events, warnings, carry };
}

export async function tailEvents(file: string, offset: number, carry = new JsonlCarry()): Promise<TailBatch> {
  let size: number;
  try {
    size = (await stat(file)).size;
  } catch {
    return { events: [], warnings: ["Event log is not readable"], offset, truncated: false, carry };
  }
  if (size < offset) {
    return { events: [], warnings: ["Event log shrank; re-reading from the start"], offset: 0, truncated: true, carry: new JsonlCarry() };
  }
  if (size === offset) return { events: [], warnings: [], offset, truncated: false, carry };

  const handle = await open(file, "r");
  try {
    const length = size - offset;
    const buffer = Buffer.alloc(length);
    await handle.read(buffer, 0, length, offset);
    const { events, warnings } = decodeJsonlChunk(buffer, carry);
    return { events, warnings, offset: size, truncated: false, carry };
  } finally {
    await handle.close();
  }
}

export class RunWatcher {
  private offset = 0;
  private carry = new JsonlCarry();
  private timer: ReturnType<typeof setInterval> | null = null;
  private reading = false;

  constructor(
    private readonly file: string,
    private readonly onBatch: (batch: TailBatch) => void,
    private readonly intervalMs = 250,
  ) {}

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      if (this.reading) return;
      this.reading = true;
      void tailEvents(this.file, this.offset, this.carry)
        .then((batch) => {
          this.offset = batch.offset;
          this.carry = batch.carry;
          if (batch.events.length > 0 || batch.warnings.length > 0) this.onBatch(batch);
          return undefined;
        })
        .catch((error: unknown) => {
          this.onBatch({ events: [], warnings: [`Watcher error: ${String(error)}`], offset: this.offset, truncated: false, carry: this.carry });
        })
        .finally(() => {
          this.reading = false;
        });
    }, this.intervalMs);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
