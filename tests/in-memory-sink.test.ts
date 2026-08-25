import { describe, expect, it } from "vitest";
import {
  InMemorySink,
  opaqueIdentifier,
  recordAccess,
  recordExport,
  recordModification,
  verifyChain,
} from "../src/index.js";
import { ACTOR, CHANGED_FIELDS, OTHER_ACTOR, OTHER_RESOURCE, RESOURCE, plainEvent } from "./helpers.js";

async function populatedSink(): Promise<InMemorySink> {
  const sink = new InMemorySink();
  await sink.append(recordAccess(ACTOR, RESOURCE, "success", { timestamp: "2026-08-25T06:30:00.000Z" }));
  await sink.append(recordExport(OTHER_ACTOR, OTHER_RESOURCE, "failure", { timestamp: "2026-08-25T06:31:00.000Z" }));
  await sink.append(recordModification(ACTOR, RESOURCE, { changedFields: CHANGED_FIELDS }, "success", { timestamp: "2026-08-25T06:32:00.000Z" }));
  return sink;
}

describe("InMemorySink (demo/test only)", () => {
  it("appends in order and returns a verifiable chain", async () => {
    const sink = await populatedSink();
    const events = await sink.query();
    expect(events).toHaveLength(3);
    expect(events[0]?.previousHash).toBeNull();
    expect(events[1]?.previousHash).toBe(events[0]?.hash);
    expect(verifyChain(events)).toBe(true);
  });

  it("supports every filter and inclusive timestamp boundaries", async () => {
    const sink = await populatedSink();
    await expect(sink.query({ actor: OTHER_ACTOR })).resolves.toHaveLength(1);
    await expect(sink.query({ action: "export" })).resolves.toHaveLength(1);
    await expect(sink.query({ resourceType: OTHER_RESOURCE.type })).resolves.toHaveLength(1);
    await expect(sink.query({ resourceId: OTHER_RESOURCE.id })).resolves.toHaveLength(1);
    await expect(sink.query({ outcome: "failure" })).resolves.toHaveLength(1);
    await expect(sink.query({ from: "2026-08-25T06:31:00.000Z" })).resolves.toHaveLength(2);
    await expect(sink.query({ to: "2026-08-25T06:31:00.000Z" })).resolves.toHaveLength(2);
    await expect(
      sink.query({ from: "2026-08-25T06:31:00.000Z", to: "2026-08-25T06:31:00.000Z" }),
    ).resolves.toHaveLength(1);
    await expect(sink.query({ actor: opaqueIdentifier("absent-actor") })).resolves.toEqual([]);
    await expect(sink.query({ limit: 2 })).resolves.toHaveLength(2);
  });

  it("rejects invalid filters", async () => {
    const sink = await populatedSink();
    await expect(sink.query(null as never)).rejects.toThrow("filters");
    await expect(sink.query([] as never)).rejects.toThrow("filters");
    await expect(sink.query({ unknown: true } as never)).rejects.toThrow("filters.unknown");
    await expect(sink.query({ actor: "bad actor" as never })).rejects.toThrow("identifier");
    await expect(sink.query({ action: "invalid" as never })).rejects.toThrow("action");
    await expect(sink.query({ resourceType: "1bad" as never })).rejects.toThrow("resourceType");
    await expect(sink.query({ resourceId: "bad id" as never })).rejects.toThrow("identifier");
    await expect(sink.query({ outcome: "invalid" as never })).rejects.toThrow("filters.outcome");
    await expect(sink.query({ limit: 0 })).rejects.toThrow("positive safe integer");
    await expect(sink.query({ limit: 1.5 })).rejects.toThrow("positive safe integer");
    await expect(sink.query({ limit: Number.MAX_VALUE })).rejects.toThrow("positive safe integer");
    await expect(sink.query({ from: "invalid" })).rejects.toThrow("filters.from");
    await expect(sink.query({ to: "2026-08-25" })).rejects.toThrow("filters.to");
    await expect(
      sink.query({ from: "2026-08-25T06:32:00.000Z", to: "2026-08-25T06:31:00.000Z" }),
    ).rejects.toThrow("must not be after");
  });

  it("rejects malformed events before storage", async () => {
    const sink = new InMemorySink();
    await expect(sink.append({ ...plainEvent(), actor: "bad actor" as never })).rejects.toThrow("event.actor");
    await expect(sink.query()).resolves.toEqual([]);
  });

  it("defensively isolates stored state from input and query-result mutation", async () => {
    const sink = new InMemorySink();
    const input = plainEvent({
      resource: { ...RESOURCE },
      context: { changedFields: [...CHANGED_FIELDS] },
    });
    await sink.append(input);
    (input.resource as { id: string }).id = "mutated-input";
    (input.context?.changedFields as unknown as string[]).push("mutated-input");

    const firstRead = await sink.query();
    (firstRead[0]?.resource as { id: string }).id = "mutated-output";
    (firstRead[0]?.context?.changedFields as unknown as string[]).push("mutated-output");
    const secondRead = await sink.query();
    expect(secondRead[0]?.resource.id).toBe(RESOURCE.id);
    expect(secondRead[0]?.context?.changedFields).toEqual(CHANGED_FIELDS);
    expect(verifyChain(secondRead)).toBe(true);

    const contextOnlySink = new InMemorySink();
    await contextOnlySink.append(plainEvent({ context: { source: opaqueIdentifier("service-1") } }));
    await expect(contextOnlySink.query()).resolves.toMatchObject([
      { context: { source: "service-1" } },
    ]);
  });

  it("serializes a burst of appends without breaking links", async () => {
    const sink = new InMemorySink();
    await Promise.all(
      Array.from({ length: 1_000 }, (_, index) =>
        sink.append(
          plainEvent({
            actor: opaqueIdentifier(`actor-${index}`),
            timestamp: new Date(Date.UTC(2026, 0, 1, 0, 0, index)).toISOString(),
          }),
        ),
      ),
    );
    const events = await sink.query();
    expect(events).toHaveLength(1_000);
    expect(verifyChain(events)).toBe(true);
  });
});
