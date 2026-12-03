import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, rm, truncate, writeFile, appendFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { JsonlCarry, decodeJsonlChunk, tailEvents } from "../src/main/runs/tailer";

const event = (at: string, name = "stage.done"): string =>
  JSON.stringify({ schema_version: 1, at, run_id: "run-1", event: name, data: { stage: "build" } });

describe("JsonlCarry", () => {
  it("keeps a line split across two chunks", () => {
    const carry = new JsonlCarry();
    expect(carry.push(Buffer.from("{\"event\":\"a"))).toEqual([]);
    expect(carry.push(Buffer.from("\"}\n"))).toEqual(["{\"event\":\"a\"}"]);
  });

  it("strips CRLF line endings", () => {
    const carry = new JsonlCarry();
    expect(carry.push(Buffer.from("alpha\r\nbeta\r\n"))).toEqual(["alpha", "beta"]);
  });

  it("does not corrupt a multi-byte character split across chunks", () => {
    const carry = new JsonlCarry();
    const bytes = Buffer.from("héllo 💥\n", "utf8");
    const splitAt = 3;
    expect(carry.push(bytes.subarray(0, splitAt))).toEqual([]);
    expect(carry.push(bytes.subarray(splitAt))).toEqual(["héllo 💥"]);
  });

  it("drops empty lines", () => {
    const carry = new JsonlCarry();
    expect(carry.push(Buffer.from("one\n\n\ntwo\n"))).toEqual(["one", "two"]);
  });

  it("preserves a very long line", () => {
    const carry = new JsonlCarry();
    const long = "x".repeat(512 * 1024);
    expect(carry.push(Buffer.from(`${long}\n`))).toEqual([long]);
  });

  it("returns a final partial line only on flush", () => {
    const carry = new JsonlCarry();
    expect(carry.push(Buffer.from("tail-without-newline"))).toEqual([]);
    expect(carry.flush()).toEqual(["tail-without-newline"]);
    expect(carry.flush()).toEqual([]);
  });

  it("drops a trailing CR only once on flush", () => {
    const carry = new JsonlCarry();
    carry.push(Buffer.from("partial\r"));
    expect(carry.flush()).toEqual(["partial"]);
  });
});

describe("decodeJsonlChunk", () => {
  it("parses valid events and keeps their payloads", () => {
    const { events, warnings } = decodeJsonlChunk(
      Buffer.from(`${event("2026-01-01T00:00:00.000Z")}\n${event("2026-01-01T00:00:01.000Z", "run.completed")}\n`),
    );
    expect(warnings).toEqual([]);
    expect(events).toHaveLength(2);
    expect(events[0]?.event).toBe("stage.done");
    expect(events[1]?.event).toBe("run.completed");
    expect(events[0]?.data).toEqual({ stage: "build" });
  });

  it("warns on malformed JSON and keeps the readable lines", () => {
    const { events, warnings } = decodeJsonlChunk(Buffer.from(`{not json}\n${event("2026-01-01T00:00:00.000Z")}\n`));
    expect(events).toHaveLength(1);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/Unreadable event line/);
  });

  it("warns on lines missing required fields", () => {
    const { events, warnings } = decodeJsonlChunk(
      Buffer.from(`${JSON.stringify({ event: "no.at", run_id: "run-1" })}\n${JSON.stringify({ at: "t", run_id: "run-1" })}\n`),
    );
    expect(events).toEqual([]);
    expect(warnings).toHaveLength(2);
  });

  it("accepts unknown event names", () => {
    const { events, warnings } = decodeJsonlChunk(Buffer.from(`${event("2026-01-01T00:00:00.000Z", "totally.unknown.event")}\n`));
    expect(warnings).toEqual([]);
    expect(events).toHaveLength(1);
    expect(events[0]?.event).toBe("totally.unknown.event");
  });

  it("carries a split JSON line to the next chunk", () => {
    const carry = new JsonlCarry();
    const line = event("2026-01-01T00:00:00.000Z");
    const first = decodeJsonlChunk(Buffer.from(line.slice(0, 10)), carry);
    expect(first.events).toEqual([]);
    expect(first.warnings).toEqual([]);
    const second = decodeJsonlChunk(Buffer.from(`${line.slice(10)}\n`), carry);
    expect(second.warnings).toEqual([]);
    expect(second.events).toHaveLength(1);
  });
});

describe("tailEvents", () => {
  let dir: string | null = null;

  afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
    dir = null;
  });

  const makeFile = async (content: string): Promise<string> => {
    dir = await mkdtemp(join(tmpdir(), "tailer-"));
    const file = join(dir, "events.jsonl");
    await writeFile(file, content);
    return file;
  };

  it("reads events after the given offset and reports the file size", async () => {
    const first = `${event("2026-01-01T00:00:00.000Z")}\n`;
    const second = `${event("2026-01-01T00:00:01.000Z", "run.completed")}\n`;
    const file = await makeFile(first + second);

    const batch = await tailEvents(file, Buffer.byteLength(first));
    expect(batch.events).toHaveLength(1);
    expect(batch.events[0]?.event).toBe("run.completed");
    expect(batch.offset).toBe(Buffer.byteLength(first + second));
    expect(batch.truncated).toBe(false);
    expect(batch.warnings).toEqual([]);
  });

  it("returns nothing when the offset is already at EOF", async () => {
    const content = `${event("2026-01-01T00:00:00.000Z")}\n`;
    const file = await makeFile(content);
    const batch = await tailEvents(file, Buffer.byteLength(content));
    expect(batch.events).toEqual([]);
    expect(batch.warnings).toEqual([]);
    expect(batch.offset).toBe(Buffer.byteLength(content));
    expect(batch.truncated).toBe(false);
  });

  it("signals a shrink and re-reads from zero", async () => {
    const content = `${event("2026-01-01T00:00:00.000Z")}\n`;
    const file = await makeFile(content);
    const batch = await tailEvents(file, Buffer.byteLength(content) + 100);
    expect(batch.events).toEqual([]);
    expect(batch.offset).toBe(0);
    expect(batch.truncated).toBe(true);
    expect(batch.warnings[0]).toMatch(/shrank/);
  });

  it("detects a file truncated in place", async () => {
    const content = `${event("2026-01-01T00:00:00.000Z")}\n`;
    const file = await makeFile(content);
    await truncate(file, 4);
    const batch = await tailEvents(file, Buffer.byteLength(content));
    expect(batch.truncated).toBe(true);
    expect(batch.offset).toBe(0);
  });

  it("reports an unreadable file without moving the offset", async () => {
    dir = await mkdtemp(join(tmpdir(), "tailer-"));
    const batch = await tailEvents(join(dir, "missing.jsonl"), 42);
    expect(batch.events).toEqual([]);
    expect(batch.offset).toBe(42);
    expect(batch.truncated).toBe(false);
    expect(batch.warnings).toEqual(["Event log is not readable"]);
  });

  it("keeps a partial line across two polls", async () => {
    dir = await mkdtemp(join(tmpdir(), "tailer-"));
    const file = join(dir, "events.jsonl");
    const line = event("2026-01-01T00:00:00.000Z");
    const cut = Math.floor(line.length / 2);
    await writeFile(file, line.slice(0, cut));
    const first = await tailEvents(file, 0);
    expect(first.events).toEqual([]);
    expect(first.warnings).toEqual([]);
    expect(first.offset).toBe(cut);

    await appendFile(file, `${line.slice(cut)}\n`);
    const second = await tailEvents(file, first.offset, first.carry);
    expect(second.events).toHaveLength(1);
    expect(second.events[0]?.event).toBe("stage.done");
    expect(second.warnings).toEqual([]);
  });
});
