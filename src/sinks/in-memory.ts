// DEMO/TEST ONLY — NOT FOR PRODUCTION. This sink is volatile, process-local,
// and has no access controls, encryption, durability, retention, or immutability.
import { chainEvent } from "../hash-chain.js";
import type { AuditEvent, AuditSink, ChainedAuditEvent, QueryFilters } from "../types.js";
import {
  AuditValidationError,
  auditAction,
  opaqueIdentifier,
  resourceType,
  validateEvent,
} from "../validate.js";

function copyEvent(event: ChainedAuditEvent): ChainedAuditEvent {
  return {
    ...event,
    resource: { ...event.resource },
    ...(event.context === undefined
      ? {}
      : {
          context: {
            ...event.context,
            ...(event.context.changedFields === undefined
              ? {}
              : { changedFields: [...event.context.changedFields] }),
          },
        }),
  };
}

function timestamp(value: string, path: string): number {
  const time = new Date(value).getTime();
  if (!Number.isFinite(time) || new Date(time).toISOString() !== value) {
    throw new AuditValidationError("invalid-value", path, "must be a canonical UTC ISO-8601 timestamp");
  }
  return time;
}

function validateFilters(filters: QueryFilters): void {
  if (typeof filters !== "object" || filters === null || Array.isArray(filters)) {
    throw new AuditValidationError("invalid-type", "filters", "must be an object");
  }
  const allowed = new Set(["actor", "action", "resourceType", "resourceId", "outcome", "from", "to", "limit"]);
  for (const key of Object.keys(filters)) {
    if (!allowed.has(key)) {
      throw new AuditValidationError("unknown-field", `filters.${key}`, "is not a supported filter");
    }
  }
  if (filters.actor !== undefined) opaqueIdentifier(filters.actor);
  if (filters.action !== undefined) auditAction(filters.action);
  if (filters.resourceType !== undefined) resourceType(filters.resourceType);
  if (filters.resourceId !== undefined) opaqueIdentifier(filters.resourceId);
  if (filters.outcome !== undefined && filters.outcome !== "success" && filters.outcome !== "failure") {
    throw new AuditValidationError("invalid-value", "filters.outcome", "must be `success` or `failure`");
  }
  if (filters.limit !== undefined && (!Number.isSafeInteger(filters.limit) || filters.limit <= 0)) {
    throw new AuditValidationError("invalid-value", "filters.limit", "must be a positive safe integer");
  }
  const from = filters.from === undefined ? undefined : timestamp(filters.from, "filters.from");
  const to = filters.to === undefined ? undefined : timestamp(filters.to, "filters.to");
  if (from !== undefined && to !== undefined && from > to) {
    throw new AuditValidationError("invalid-value", "filters", "`from` must not be after `to`");
  }
}

export class InMemorySink implements AuditSink {
  readonly #events: ChainedAuditEvent[] = [];

  public async append(event: AuditEvent): Promise<void> {
    validateEvent(event);
    const previousHash = this.#events.at(-1)?.hash ?? null;
    this.#events.push(chainEvent(event, previousHash));
  }

  public async query(filters: QueryFilters = {}): Promise<ChainedAuditEvent[]> {
    validateFilters(filters);
    const from = filters.from === undefined ? undefined : new Date(filters.from).getTime();
    const to = filters.to === undefined ? undefined : new Date(filters.to).getTime();
    const matches = this.#events.filter((event) => {
      const time = new Date(event.timestamp).getTime();
      return (
        (filters.actor === undefined || event.actor === filters.actor) &&
        (filters.action === undefined || event.action === filters.action) &&
        (filters.resourceType === undefined || event.resource.type === filters.resourceType) &&
        (filters.resourceId === undefined || event.resource.id === filters.resourceId) &&
        (filters.outcome === undefined || event.outcome === filters.outcome) &&
        (from === undefined || time >= from) &&
        (to === undefined || time <= to)
      );
    });
    return matches.slice(0, filters.limit).map(copyEvent);
  }
}
