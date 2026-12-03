import path from "node:path";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { JsonlCarry, decodeJsonlChunk } from "../src/main/runs/tailer";
import { isSafeRelativePath, parseEngineEvent, validateStartRequest } from "../src/shared/validation";
import { canApprove, riskyAssumptions } from "../src/shared/gate";
import type { Assumption, EngineEvent, GateView } from "../src/shared/types";

const EVENT_NAMES = ["run_started", "stage_started", "gate_ready", "run_finished", "日本語イベント", "événement"];
const UNICODE_TEXT = ["日本語テキスト", "emoji 😀🚀", "Привет мир", "naïve café", "a".repeat(40)];

const unicodeArb = fc
  .tuple(fc.constantFrom(...UNICODE_TEXT), fc.string({ maxLength: 30 }))
  .map(([head, tail]) => `${head}${tail}`);

const eventArb: fc.Arbitrary<EngineEvent> = fc.record({
  schema_version: fc.integer({ min: 1, max: 5 }),
  at: unicodeArb.filter((s) => s.length > 0),
  run_id: fc.stringMatching(/^[A-Za-z0-9_-]{1,100}$/),
  event: fc.constantFrom(...EVENT_NAMES),
  data: fc.dictionary(fc.string(), fc.jsonValue()),
});

function encodeStream(events: EngineEvent[], trailingNewline: boolean, crlf: boolean): Buffer {
  const eol = crlf ? "\r\n" : "\n";
  const body = events.map((e) => JSON.stringify(e)).join(eol);
  return Buffer.from(events.length === 0 ? "" : body + (trailingNewline ? eol : ""), "utf8");
}

function decodeAll(chunks: Buffer[]): EngineEvent[] {
  const carry = new JsonlCarry();
  const events: EngineEvent[] = [];
  for (const chunk of chunks) {
    events.push(...decodeJsonlChunk(chunk, carry).events);
  }
  for (const line of carry.flush()) {
    const event = parseEngineEvent(line);
    if (event) events.push(event);
  }
  return events;
}

function chunkBy(buf: Buffer, sizes: number[]): Buffer[] {
  const chunks: Buffer[] = [];
  let offset = 0;
  for (const raw of sizes) {
    if (offset >= buf.length) break;
    const size = raw % (buf.length - offset + 1);
    chunks.push(buf.subarray(offset, offset + size));
    offset += size;
  }
  if (offset < buf.length) chunks.push(buf.subarray(offset));
  return chunks;
}

describe("JSONL tailer", () => {
  it("property: arbitrary byte chunking decodes the same events as the whole buffer", () => {
    fc.assert(
      fc.property(
        fc.array(eventArb, { maxLength: 12 }),
        fc.array(fc.nat({ max: 64 }), { maxLength: 30 }),
        fc.boolean(),
        fc.boolean(),
        (events, sizes, trailingNewline, crlf) => {
          const stream = encodeStream(events, trailingNewline, crlf);
          const whole = decodeAll([stream]);
          const chunked = decodeAll(chunkBy(stream, sizes));
          expect(chunked).toEqual(whole);
          expect(chunked).toHaveLength(events.length);
        },
      ),
      { numRuns: 200 },
    );
  });

  it("property: no event is lost when a cut lands inside a multi-byte UTF-8 character", () => {
    const events: EngineEvent[] = [
      {
        schema_version: 1,
        at: "2026-12-03T18:00:00.000Z",
        run_id: "run-1",
        event: "日本語のイベント",
        data: { note: "emoji 😀🚀 Привет", nested: { text: "naïve café" } },
      },
      {
        schema_version: 2,
        at: "2026-12-03T18:00:01.000Z",
        run_id: "run-2",
        event: "second",
        data: { text: "終わり😀" },
      },
    ];
    const stream = encodeStream(events, true, false);
    const whole = decodeAll([stream]);

    for (let cut = 0; cut < stream.length; cut += 1) {
      const chunks = [stream.subarray(0, cut), stream.subarray(cut)];
      expect(decodeAll(chunks), `cut at byte ${cut}`).toEqual(whole);
    }

    const singleBytes = Array.from(stream, (_, i) => stream.subarray(i, i + 1));
    expect(decodeAll(singleBytes)).toEqual(whole);
    expect(decodeAll([stream])).toHaveLength(2);
  });
});

describe("parseEngineEvent", () => {
  it("property: never throws for arbitrary strings", () => {
    fc.assert(
      fc.property(fc.string(), fc.string({ unit: "binary" }), (a, b) => {
        expect(() => parseEngineEvent(a)).not.toThrow();
        expect(() => parseEngineEvent(b)).not.toThrow();
        const result = parseEngineEvent(a);
        expect(result === null || typeof result.event === "string").toBe(true);
      }),
      { numRuns: 500 },
    );
  });

  it("property: returns null for invalid JSON", () => {
    const corpus = [
      "",
      "   ",
      "{",
      "[",
      "}",
      "not json",
      "{'event': 'x'}",
      '{"event": "x",}',
      '{"event": "x"',
      "null",
      "true",
      "42",
      '"a string"',
      '{"event":}',
      '{"event":"x","at":"t","run_id":"bad id!"}',
    ];
    for (const line of corpus) expect(parseEngineEvent(line)).toBeNull();

    fc.assert(
      fc.property(fc.string(), (s) => {
        expect(parseEngineEvent(`@@${s}`)).toBeNull();
        expect(parseEngineEvent(`{"broken": ${s}`)).toBeNull();
      }),
      { numRuns: 300 },
    );
  });
});

describe("isSafeRelativePath", () => {
  it("property: never accepts a path that normalizes outside the root", () => {
    const segmentArb = fc.constantFrom("a", "b", "...", ".", "..", "", "日本語", "dir name", "C:");
    const pathArb = fc
      .tuple(fc.array(segmentArb, { maxLength: 6 }), fc.constantFrom("/", "\\"), fc.boolean())
      .map(([segments, sep, absolute]) => `${absolute ? sep : ""}${segments.join(sep)}`);

    fc.assert(
      fc.property(fc.string(), fc.string({ unit: "grapheme" }), pathArb, pathArb, (a, b, c, d) => {
        for (const candidate of [a, b, c, d]) {
          if (!isSafeRelativePath(candidate)) continue;
          const posix = path.posix.normalize(candidate);
          expect(posix === ".." || posix.startsWith("../") || posix.startsWith("/")).toBe(false);
          expect(path.posix.resolve("/root", candidate).startsWith("/root/")).toBe(true);
        }
      }),
      { numRuns: 2000 },
    );
  });

  it("rejects traversal, absolute and drive paths, accepts ordinary relative paths", () => {
    const bad = ["../x", "a/../../x", "a/..", "..", ".", "", "/etc/passwd", "\\windows", "C:/x", "C:\\x", "a/./b", "a\0b"];
    for (const value of bad) expect(isSafeRelativePath(value)).toBe(false);
    const good = ["a.ts", "src/main/a.ts", "a b/c-d_e.ts", "日本語/ファイル.ts", ".../weird", "a//b"];
    for (const value of good) expect(isSafeRelativePath(value)).toBe(true);
  });
});

const validRequest = {
  repoDir: "/repo",
  prompt: "do the thing",
  files: [] as string[],
  level: "light" as const,
  policy: "read" as const,
  budgetUsd: 1,
};

describe("validateStartRequest", () => {
  it("property: rejects prompts longer than 40,000 characters", () => {
    fc.assert(
      fc.property(fc.string({ minLength: 40_001, maxLength: 40_200 }), (prompt) => {
        expect(() => validateStartRequest({ ...validRequest, prompt })).toThrow("prompt is too long");
      }),
      { numRuns: 50 },
    );
    expect(() => validateStartRequest({ ...validRequest, prompt: "a".repeat(40_000) })).not.toThrow();
    expect(() => validateStartRequest({ ...validRequest, prompt: "a".repeat(40_001) })).toThrow("prompt is too long");
  });

  it("property: rejects file lists longer than 20", () => {
    fc.assert(
      fc.property(fc.array(fc.string(), { minLength: 21, maxLength: 40 }), (files) => {
        expect(() => validateStartRequest({ ...validRequest, files })).toThrow("files must be a list");
      }),
      { numRuns: 100 },
    );
    const twenty = Array.from({ length: 20 }, (_, i) => `f${i}.ts`);
    expect(() => validateStartRequest({ ...validRequest, files: twenty })).not.toThrow();
    expect(() => validateStartRequest({ ...validRequest, files: [...twenty, "extra.ts"] })).toThrow("files must be a list");
  });
});

describe("gate invariant", () => {
  it("property: approve is enabled only when every risky assumption is resolved", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            index: fc.integer({ min: 1, max: 40 }),
            tag: fc.constantFrom("risky" as const, "safe" as const, "defaulted" as const),
            text: fc.string(),
          }),
          { maxLength: 8 },
        ),
        fc.array(fc.integer({ min: 1, max: 40 }), { maxLength: 8 }),
        fc.array(fc.integer({ min: 1, max: 40 }), { maxLength: 8 }),
        (plan, accepted, corrected) => {
          const unique = plan.filter((a, i) => plan.findIndex((b) => b.index === a.index) === i);
          const gate = { riskyPlan: unique, riskySpec: [] as Assumption[], decided: undefined };
          const risky = riskyAssumptions({ riskyPlan: unique, riskySpec: [] });
          const resolved = new Set([...accepted, ...corrected]);
          const expected = risky.every((a) => resolved.has(a.index));
          expect(canApprove(gate, accepted, corrected)).toBe(expected);
          const missing = risky.find((a) => !resolved.has(a.index));
          expect(missing === undefined).toBe(expected);
        },
      ),
      { numRuns: 500 },
    );
  });

  it("blocks approval while one risky assumption is unresolved", () => {
    const gate = {
      riskyPlan: [
        { index: 1, text: "a", tag: "risky" as const },
        { index: 2, text: "b", tag: "risky" as const },
      ],
      riskySpec: [{ index: 3, text: "c", tag: "risky" as const }],
      decided: undefined,
    };
    expect(canApprove(gate, [1, 2], [])).toBe(false);
    expect(canApprove(gate, [1, 3], [])).toBe(false);
    expect(canApprove(gate, [1, 2], [3])).toBe(true);
    expect(canApprove({ ...gate, decided: { at: "t", decision: "reject", specSha256: "x", accepted: [], corrected: [] } }, [1, 2], [3])).toBe(false);
  });
});
