import { describe, expect, it } from "vitest";
import {
  assertSha256,
  auditAction,
  AuditValidationError,
  fieldIdentifier,
  isAuditEvent,
  opaqueIdentifier,
  resourceType,
  toCanonicalTimestamp,
  validateEvent,
} from "../src/validate.js";
import { plainEvent } from "./helpers.js";

function errorFor(value: unknown): AuditValidationError {
  try {
    validateEvent(value);
  } catch (error) {
    expect(error).toBeInstanceOf(AuditValidationError);
    return error as AuditValidationError;
  }
  throw new Error("Expected validation to fail");
}

describe("identifier constructors", () => {
  it("accepts safe boundaries", () => {
    expect(opaqueIdentifier("a")).toBe("a");
    expect(opaqueIdentifier(`a${"z".repeat(127)}`)).toHaveLength(128);
    expect(resourceType("FHIR_R4:Observation.v1")).toBe("FHIR_R4:Observation.v1");
    expect(fieldIdentifier("component[12].valueQuantity")).toBe("component[12].valueQuantity");
  });

  it.each([
    [() => opaqueIdentifier(""), "identifier"],
    [() => opaqueIdentifier(`a${"z".repeat(128)}`), "identifier"],
    [() => opaqueIdentifier("contains space"), "identifier"],
    [() => resourceType("1Patient"), "resourceType"],
    [() => resourceType(`R${"x".repeat(64)}`), "resourceType"],
    [() => fieldIdentifier("value = secret"), "fieldIdentifier"],
    [() => fieldIdentifier("1field"), "fieldIdentifier"],
  ])("rejects unsafe identifier input", (operation, path) => {
    expect(operation).toThrow(path);
  });

  it("validates built-in and extension actions", () => {
    expect(auditAction("delete")).toBe("delete");
    expect(auditAction("custom:prior_auth.submit")).toBe("custom:prior_auth.submit");
    expect(() => auditAction("login")).toThrow("built-in action");
    expect(() => auditAction("custom:UPPER")).toThrow("built-in action");
  });
});

describe("validateEvent", () => {
  it("accepts minimal and fully contextual events", () => {
    expect(validateEvent(plainEvent())).toEqual(plainEvent());
    expect(
      validateEvent(
        plainEvent({
          action: "print",
          context: {
            reasonCode: "treatment",
            correlationId: opaqueIdentifier("corr-1"),
            sessionId: opaqueIdentifier("session-1"),
            source: opaqueIdentifier("service-1"),
            changedFields: [fieldIdentifier("status")],
          },
        }),
      ),
    ).toBeTruthy();
  });

  it.each(["schemaVersion", "actor", "action", "resource", "timestamp", "outcome"])(
    "reports each missing required field precisely: %s",
    (field) => {
      const value = { ...plainEvent() } as Record<string, unknown>;
      delete value[field];
      const error = errorFor(value);
      expect(error).toMatchObject({ code: "missing-field", path: `event.${field}` });
    },
  );

  it("rejects non-objects, arrays, extra root/resource/context fields, and inherited substitutes", () => {
    expect(errorFor(null).code).toBe("invalid-type");
    expect(errorFor([]).code).toBe("invalid-type");
    expect(errorFor({ ...plainEvent(), patientName: "forbidden" }).path).toBe("event.patientName");
    expect(errorFor({ ...plainEvent(), resource: { ...plainEvent().resource, display: "forbidden" } }).path).toBe("event.resource.display");
    expect(errorFor({ ...plainEvent(), context: { note: "forbidden" } }).path).toBe("event.context.note");
    expect(errorFor(Object.create(plainEvent())).path).toBe("event.schemaVersion");
    expect(errorFor(JSON.parse(`{"__proto__":{},"schemaVersion":"1.0"}`)).path).toBe("event.actor");
  });

  it.each([
    [{ ...plainEvent(), schemaVersion: "2.0" }, "event.schemaVersion"],
    [{ ...plainEvent(), actor: 123 }, "event.actor"],
    [{ ...plainEvent(), actor: "bad actor" }, "event.actor"],
    [{ ...plainEvent(), action: "login" }, "event.action"],
    [{ ...plainEvent(), resource: null }, "event.resource"],
    [{ ...plainEvent(), resource: { id: "x" } }, "event.resource.type"],
    [{ ...plainEvent(), resource: { type: 2, id: "x" } }, "event.resource.type"],
    [{ ...plainEvent(), resource: { type: "Observation", id: "bad id" } }, "event.resource.id"],
    [{ ...plainEvent(), timestamp: 1 }, "event.timestamp"],
    [{ ...plainEvent(), timestamp: "not-a-date" }, "event.timestamp"],
    [{ ...plainEvent(), timestamp: "2026-08-25T12:00:00+05:30" }, "event.timestamp"],
    [{ ...plainEvent(), outcome: "unknown" }, "event.outcome"],
    [{ ...plainEvent(), context: null }, "event.context"],
    [{ ...plainEvent(), context: { reasonCode: 2 } }, "event.context.reasonCode"],
    [{ ...plainEvent(), context: { reasonCode: "free-text" } }, "event.context.reasonCode"],
    [{ ...plainEvent(), context: { correlationId: "bad id" } }, "event.context.correlationId"],
    [{ ...plainEvent(), context: { sessionId: 3 } }, "event.context.sessionId"],
    [{ ...plainEvent(), context: { source: "" } }, "event.context.source"],
    [{ ...plainEvent(), context: { changedFields: "status" } }, "event.context.changedFields"],
    [{ ...plainEvent(), context: { changedFields: [] } }, "event.context.changedFields"],
    [{ ...plainEvent(), context: { changedFields: Array.from({ length: 257 }, (_, index) => `field${index}`) } }, "event.context.changedFields"],
    [{ ...plainEvent(), context: { changedFields: ["bad field"] } }, "event.context.changedFields[0]"],
    [{ ...plainEvent(), context: { changedFields: ["status", "status"] } }, "event.context.changedFields[1]"],
  ])("rejects malformed structures at %s", (value, path) => {
    expect(errorFor(value).path).toBe(path);
  });

  it("acts as a type guard and does not hide unrelated runtime errors", () => {
    expect(isAuditEvent(plainEvent())).toBe(true);
    expect(isAuditEvent({})).toBe(false);
    const hostile = { ...plainEvent() } as Record<string, unknown>;
    Object.defineProperty(hostile, "schemaVersion", {
      enumerable: true,
      get: () => { throw new Error("getter exploded"); },
    });
    expect(() => isAuditEvent(hostile)).toThrow("getter exploded");
  });
});

describe("hash and timestamp primitives", () => {
  it("accepts only lowercase SHA-256 digests", () => {
    expect(() => assertSha256("a".repeat(64), "hash")).not.toThrow();
    expect(() => assertSha256(4, "hash")).toThrow("lowercase SHA-256");
    expect(() => assertSha256("A".repeat(64), "hash")).toThrow("lowercase SHA-256");
  });

  it("normalizes Date values and validates supplied strings", () => {
    expect(toCanonicalTimestamp(new Date("2026-01-02T03:04:05Z"))).toBe("2026-01-02T03:04:05.000Z");
    expect(toCanonicalTimestamp("2026-01-02T03:04:05.000Z")).toBe("2026-01-02T03:04:05.000Z");
    expect(toCanonicalTimestamp(undefined)).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(() => toCanonicalTimestamp("invalid")).toThrow("canonical UTC");
    expect(() => toCanonicalTimestamp(new Date(Number.NaN))).toThrow(RangeError);
  });
});
