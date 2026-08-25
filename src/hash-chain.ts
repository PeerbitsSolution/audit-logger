import { createHash, timingSafeEqual } from "node:crypto";
import type { AuditContext, AuditEvent, ChainVerificationResult, ChainedAuditEvent } from "./types.js";
import { assertSha256, validateEvent } from "./validate.js";

function contextForHash(context: AuditContext | undefined): unknown {
  if (context === undefined) return null;
  return {
    reasonCode: context.reasonCode ?? null,
    correlationId: context.correlationId ?? null,
    sessionId: context.sessionId ?? null,
    source: context.source ?? null,
    changedFields: context.changedFields === undefined ? null : [...context.changedFields],
  };
}

/** Stable, explicitly ordered encoding. This is part of the public hash format. */
export function canonicalizeEvent(event: AuditEvent, previousHash: string | null): string {
  validateEvent(event);
  if (previousHash !== null) assertSha256(previousHash, "previousHash");
  return JSON.stringify({
    schemaVersion: event.schemaVersion,
    actor: event.actor,
    action: event.action,
    resource: { type: event.resource.type, id: event.resource.id },
    timestamp: event.timestamp,
    outcome: event.outcome,
    context: contextForHash(event.context),
    previousHash,
  });
}

export function calculateEventHash(event: AuditEvent, previousHash: string | null): string {
  return createHash("sha256").update(canonicalizeEvent(event, previousHash), "utf8").digest("hex");
}

/** Creates a new immutable chain entry without mutating the caller's event. */
export function chainEvent(event: AuditEvent, previousHash: string | null): ChainedAuditEvent {
  validateEvent(event);
  if (previousHash !== null) assertSha256(previousHash, "previousHash");
  const context = event.context === undefined
    ? undefined
    : Object.freeze({
        ...event.context,
        ...(event.context.changedFields === undefined
          ? {}
          : { changedFields: Object.freeze([...event.context.changedFields]) }),
      });
  const copy: AuditEvent = {
    ...event,
    resource: Object.freeze({ ...event.resource }),
    ...(context === undefined ? {} : { context }),
  };
  return Object.freeze({
    ...copy,
    previousHash,
    hash: calculateEventHash(copy, previousHash),
  });
}

function unchain(event: ChainedAuditEvent): AuditEvent {
  return {
    schemaVersion: event.schemaVersion,
    actor: event.actor,
    action: event.action,
    resource: event.resource,
    timestamp: event.timestamp,
    outcome: event.outcome,
    ...(event.context === undefined ? {} : { context: event.context }),
  };
}

export function inspectChain(events: readonly ChainedAuditEvent[]): ChainVerificationResult {
  let expectedPreviousHash: string | null = null;
  for (const [index, event] of events.entries()) {
    try {
      validateEvent(unchain(event));
      if (event.previousHash !== null) assertSha256(event.previousHash, `events[${index}].previousHash`);
      assertSha256(event.hash, `events[${index}].hash`);
    } catch {
      return { valid: false, invalidIndex: index, reason: "invalid-event" };
    }
    if (event.previousHash !== expectedPreviousHash) {
      return { valid: false, invalidIndex: index, reason: "invalid-previous-hash" };
    }
    const expectedHash = calculateEventHash(unchain(event), event.previousHash);
    const actual = Buffer.from(event.hash, "hex");
    const expected = Buffer.from(expectedHash, "hex");
    if (!timingSafeEqual(actual, expected)) {
      return { valid: false, invalidIndex: index, reason: "hash-mismatch" };
    }
    expectedPreviousHash = event.hash;
  }
  return { valid: true };
}

export function verifyChain(events: readonly ChainedAuditEvent[]): boolean {
  return inspectChain(events).valid;
}
