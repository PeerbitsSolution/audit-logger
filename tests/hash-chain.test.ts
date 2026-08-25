import { describe, expect, it } from "vitest";
import {
  calculateEventHash,
  canonicalizeEvent,
  chainEvent,
  inspectChain,
  verifyChain,
  type ChainedAuditEvent,
} from "../src/index.js";
import { plainEvent } from "./helpers.js";

describe("hash chain", () => {
  it("uses a stable canonical encoding and deterministic SHA-256 digest", () => {
    const event = plainEvent();
    expect(canonicalizeEvent(event, null)).toBe(
      '{"schemaVersion":"1.0","actor":"actor-01HZX9","action":"read","resource":{"type":"Observation","id":"resource-01JAA4"},"timestamp":"2026-08-25T06:30:00.000Z","outcome":"success","context":null,"previousHash":null}',
    );
    expect(calculateEventHash(event, null)).toBe("9b82fd79cd683eb5a923f5bdb883c861af875024ec8fbed8395f22e7665295ac");
  });

  it("canonicalizes context independently of object insertion order", () => {
    const first = plainEvent({ context: { reasonCode: "treatment", source: "service-1" as never } });
    const second = plainEvent({ context: { source: "service-1" as never, reasonCode: "treatment" } });
    expect(calculateEventHash(first, null)).toBe(calculateEventHash(second, null));
  });

  it("chains immutable defensive copies and preserves the caller object", () => {
    const event = plainEvent({ context: { changedFields: ["status" as never] } });
    const chained = chainEvent(event, null);
    expect(chained.previousHash).toBeNull();
    expect(chained.hash).toHaveLength(64);
    expect(Object.isFrozen(chained)).toBe(true);
    expect(Object.isFrozen(chained.resource)).toBe(true);
    expect(Object.isFrozen(chained.context)).toBe(true);
    expect(Object.isFrozen(chained.context?.changedFields)).toBe(true);
    expect(event).not.toHaveProperty("hash");
    expect(chainEvent(plainEvent({ context: { reasonCode: "treatment" } }), null).context).toEqual({
      reasonCode: "treatment",
    });
  });

  it("chains and verifies an intact sequence", () => {
    const first = chainEvent(plainEvent(), null);
    const second = chainEvent(
      plainEvent({ action: "export", timestamp: "2026-08-25T06:31:00.000Z" }),
      first.hash,
    );
    const third = chainEvent(
      plainEvent({ action: "delete", timestamp: "2026-08-25T06:32:00.000Z", outcome: "failure" }),
      second.hash,
    );
    expect(verifyChain([])).toBe(true);
    expect(verifyChain([first, second, third])).toBe(true);
    expect(inspectChain([first, second, third])).toEqual({ valid: true });
  });

  it("detects content tampering at the exact index", () => {
    const first = chainEvent(plainEvent(), null);
    const second = chainEvent(plainEvent({ action: "export" }), first.hash);
    const tampered = { ...second, outcome: "failure" } as ChainedAuditEvent;
    expect(inspectChain([first, tampered])).toEqual({
      valid: false,
      invalidIndex: 1,
      reason: "hash-mismatch",
    });
  });

  it("detects removed, reordered, inserted, and transplanted entries", () => {
    const first = chainEvent(plainEvent(), null);
    const second = chainEvent(plainEvent({ action: "export" }), first.hash);
    const third = chainEvent(plainEvent({ action: "print" }), second.hash);
    expect(inspectChain([first, third]).reason).toBe("invalid-previous-hash");
    expect(inspectChain([second, first]).reason).toBe("invalid-previous-hash");
    const inserted = chainEvent(plainEvent({ action: "delete" }), first.hash);
    expect(inspectChain([first, inserted, second]).reason).toBe("invalid-previous-hash");
    expect(inspectChain([first, { ...third, previousHash: first.hash }])).toMatchObject({
      valid: false,
      reason: "hash-mismatch",
    });
  });

  it("rejects malformed digests, malformed events, and non-object entries safely", () => {
    const event = chainEvent(plainEvent(), null);
    expect(inspectChain([{ ...event, hash: "x" }])).toMatchObject({ reason: "invalid-event" });
    expect(inspectChain([{ ...event, previousHash: "A".repeat(64) }])).toMatchObject({ reason: "invalid-event" });
    expect(inspectChain([{ ...event, actor: "bad actor" as never }])).toMatchObject({ reason: "invalid-event" });
    expect(inspectChain([null as never])).toMatchObject({ reason: "invalid-event" });
  });

  it("rejects invalid previous hashes when creating or canonicalizing entries", () => {
    expect(() => chainEvent(plainEvent(), "bad")).toThrow("previousHash");
    expect(() => canonicalizeEvent(plainEvent(), "bad")).toThrow("previousHash");
  });
});
