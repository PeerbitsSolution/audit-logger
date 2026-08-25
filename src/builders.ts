import {
  AUDIT_EVENT_SCHEMA_VERSION,
  type AuditAction,
  type AuditContext,
  type AuditEvent,
  type AuditOutcome,
  type AuditResource,
  type BuilderOptions,
  type ChangeSummary,
  type OpaqueIdentifier,
} from "./types.js";
import { resourceType, toCanonicalTimestamp, validateEvent } from "./validate.js";

function copyContext(context: AuditContext | undefined): AuditContext | undefined {
  if (context === undefined) return undefined;
  return Object.freeze({
    ...(context.reasonCode === undefined ? {} : { reasonCode: context.reasonCode }),
    ...(context.correlationId === undefined ? {} : { correlationId: context.correlationId }),
    ...(context.sessionId === undefined ? {} : { sessionId: context.sessionId }),
    ...(context.source === undefined ? {} : { source: context.source }),
    ...(context.changedFields === undefined
      ? {}
      : { changedFields: Object.freeze([...context.changedFields]) }),
  });
}

function buildEvent(
  actor: OpaqueIdentifier,
  action: AuditAction,
  resource: AuditResource,
  outcome: AuditOutcome,
  options: BuilderOptions = {},
): AuditEvent {
  const context = copyContext(options.context);
  const event: AuditEvent = {
    schemaVersion: AUDIT_EVENT_SCHEMA_VERSION,
    actor,
    action,
    resource: Object.freeze({ type: resource.type, id: resource.id }),
    timestamp: toCanonicalTimestamp(options.timestamp),
    outcome,
    ...(context === undefined ? {} : { context }),
  };
  validateEvent(event);
  return Object.freeze(event);
}

export function recordAccess(
  actor: OpaqueIdentifier,
  resource: AuditResource,
  outcome: AuditOutcome,
  options?: BuilderOptions,
): AuditEvent {
  return buildEvent(actor, "read", resource, outcome, options);
}

export function recordExport(
  actor: OpaqueIdentifier,
  resource: AuditResource,
  outcome: AuditOutcome,
  options?: BuilderOptions,
): AuditEvent {
  return buildEvent(actor, "export", resource, outcome, options);
}

export function recordModification(
  actor: OpaqueIdentifier,
  resource: AuditResource,
  changeSummary: ChangeSummary,
  outcome: AuditOutcome,
  options: BuilderOptions = {},
): AuditEvent {
  return buildEvent(actor, "update", resource, outcome, {
    ...options,
    context: { ...options.context, changedFields: changeSummary.changedFields },
  });
}

/** Authentication failures use a fixed, non-clinical resource reference. */
export function recordAuthFailure(
  actor: OpaqueIdentifier,
  context: AuditContext,
  options: Omit<BuilderOptions, "context"> = {},
): AuditEvent {
  const resource: AuditResource = {
    type: resourceType("Authentication"),
    id: context.sessionId ?? actor,
  };
  return buildEvent(actor, "read", resource, "failure", {
    ...options,
    context: { ...context, reasonCode: "authentication-failed" },
  });
}

/** Build a documented namespaced extension action. */
export function recordCustomAction(
  actor: OpaqueIdentifier,
  action: `custom:${string}`,
  resource: AuditResource,
  outcome: AuditOutcome,
  options?: BuilderOptions,
): AuditEvent {
  return buildEvent(actor, action, resource, outcome, options);
}
