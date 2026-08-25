import { describe, expect, it } from "vitest";
import {
  fieldIdentifier,
  opaqueIdentifier,
  recordAccess,
  recordAuthFailure,
  recordCustomAction,
  recordExport,
  recordModification,
} from "../src/index.js";
import { ACTOR, CHANGED_FIELDS, RESOURCE } from "./helpers.js";

const TIME = "2026-08-25T06:30:00.000Z";

describe("event builders", () => {
  it("builds access and export events with canonical fields", () => {
    expect(recordAccess(ACTOR, RESOURCE, "success", { timestamp: TIME })).toEqual({
      schemaVersion: "1.0",
      actor: ACTOR,
      action: "read",
      resource: RESOURCE,
      timestamp: TIME,
      outcome: "success",
    });
    expect(recordExport(ACTOR, RESOURCE, "failure", { timestamp: new Date(TIME) })).toMatchObject({
      action: "export",
      outcome: "failure",
      timestamp: TIME,
    });
  });

  it("records modification field names without values and copies input arrays", () => {
    const changed = [...CHANGED_FIELDS];
    const event = recordModification(ACTOR, RESOURCE, { changedFields: changed }, "success", {
      timestamp: TIME,
      context: { correlationId: opaqueIdentifier("request-123") },
    });
    changed.push(fieldIdentifier("subject"));
    expect(event.context).toEqual({
      correlationId: "request-123",
      changedFields: ["status", "component[0].code"],
    });
    expect(Object.isFrozen(event)).toBe(true);
    expect(Object.isFrozen(event.resource)).toBe(true);
    expect(Object.isFrozen(event.context)).toBe(true);
    expect(Object.isFrozen(event.context?.changedFields)).toBe(true);
  });

  it("builds authentication failures with a fixed reason and session resource", () => {
    const event = recordAuthFailure(
      ACTOR,
      {
        sessionId: opaqueIdentifier("session-456"),
        reasonCode: "other-policy-defined",
        source: opaqueIdentifier("gateway-1"),
      },
      { timestamp: TIME },
    );
    expect(event).toMatchObject({
      action: "read",
      outcome: "failure",
      resource: { type: "Authentication", id: "session-456" },
      context: { reasonCode: "authentication-failed", sessionId: "session-456" },
    });
  });

  it("falls back to the actor as the authentication resource id", () => {
    const event = recordAuthFailure(ACTOR, {}, { timestamp: TIME });
    expect(event.resource.id).toBe(ACTOR);
  });

  it("supports validated namespaced custom actions", () => {
    expect(
      recordCustomAction(ACTOR, "custom:prior-auth-submit", RESOURCE, "success", { timestamp: TIME }).action,
    ).toBe("custom:prior-auth-submit");
    expect(() =>
      recordCustomAction(ACTOR, "custom:Invalid Value", RESOURCE, "success", { timestamp: TIME }),
    ).toThrow("event.action");
  });

  it("creates a current timestamp when none is supplied", () => {
    const before = Date.now();
    const event = recordAccess(ACTOR, RESOURCE, "success");
    const after = Date.now();
    expect(new Date(event.timestamp).getTime()).toBeGreaterThanOrEqual(before);
    expect(new Date(event.timestamp).getTime()).toBeLessThanOrEqual(after);
  });
});
