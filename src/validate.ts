import {
  AUDIT_EVENT_SCHEMA_VERSION,
  AUDIT_REASON_CODES,
  BUILT_IN_AUDIT_ACTIONS,
  type AuditAction,
  type AuditContext,
  type AuditEvent,
  type AuditOutcome,
  type FieldIdentifier,
  type OpaqueIdentifier,
  type ResourceType,
} from "./types.js";

export type AuditValidationCode =
  | "invalid-type"
  | "missing-field"
  | "unknown-field"
  | "invalid-value";

export class AuditValidationError extends TypeError {
  public readonly code: AuditValidationCode;
  public readonly path: string;

  public constructor(code: AuditValidationCode, path: string, message: string) {
    super(`${path}: ${message}`);
    this.name = "AuditValidationError";
    this.code = code;
    this.path = path;
  }
}

const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const RESOURCE_TYPE_PATTERN = /^[A-Za-z][A-Za-z0-9._:-]{0,63}$/;
const FIELD_PATTERN = /^[A-Za-z][-A-Za-z0-9_.[\]]{0,127}$/;
const CUSTOM_ACTION_PATTERN = /^custom:[a-z0-9][a-z0-9._-]{0,63}$/;
const HASH_PATTERN = /^[a-f0-9]{64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function own(value: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function assertRecord(value: unknown, path: string): asserts value is Record<string, unknown> {
  if (!isRecord(value)) {
    throw new AuditValidationError("invalid-type", path, "must be an object");
  }
}

function assertKeys(
  value: Record<string, unknown>,
  required: readonly string[],
  optional: readonly string[],
  path: string,
): void {
  for (const key of required) {
    if (!own(value, key)) {
      throw new AuditValidationError("missing-field", `${path}.${key}`, "is required");
    }
  }
  const allowed = new Set([...required, ...optional]);
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) {
      throw new AuditValidationError(
        "unknown-field",
        `${path}.${key}`,
        "is not allowed; audit events intentionally reject arbitrary data",
      );
    }
  }
}

function assertPattern(
  value: unknown,
  pattern: RegExp,
  path: string,
  description: string,
): asserts value is string {
  if (typeof value !== "string") {
    throw new AuditValidationError("invalid-type", path, "must be a string");
  }
  if (!pattern.test(value)) {
    throw new AuditValidationError("invalid-value", path, description);
  }
}

/** Validate and brand a non-empty, restricted opaque identifier. */
export function opaqueIdentifier(value: string): OpaqueIdentifier {
  assertPattern(
    value,
    IDENTIFIER_PATTERN,
    "identifier",
    "must be 1-128 characters using only letters, digits, `.`, `_`, `:`, or `-`",
  );
  return value as OpaqueIdentifier;
}

/** Validate and brand a non-sensitive resource category. */
export function resourceType(value: string): ResourceType {
  assertPattern(
    value,
    RESOURCE_TYPE_PATTERN,
    "resourceType",
    "must be 1-64 identifier characters and start with a letter",
  );
  return value as ResourceType;
}

/** Validate and brand a field name/path. Never pass a field value. */
export function fieldIdentifier(value: string): FieldIdentifier {
  assertPattern(
    value,
    FIELD_PATTERN,
    "fieldIdentifier",
    "must be a 1-128 character field name/path without whitespace or values",
  );
  return value as FieldIdentifier;
}

export function auditAction(value: string): AuditAction {
  if (
    !(BUILT_IN_AUDIT_ACTIONS as readonly string[]).includes(value) &&
    !CUSTOM_ACTION_PATTERN.test(value)
  ) {
    throw new AuditValidationError(
      "invalid-value",
      "action",
      "must be a built-in action or a lowercase `custom:<namespace>` action",
    );
  }
  return value as AuditAction;
}

function canonicalTimestamp(value: unknown, path: string): string {
  if (typeof value !== "string") {
    throw new AuditValidationError("invalid-type", path, "must be a string");
  }
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString() !== value) {
    throw new AuditValidationError(
      "invalid-value",
      path,
      "must be a canonical UTC ISO-8601 timestamp, for example 2026-01-02T03:04:05.000Z",
    );
  }
  return value;
}

function validateOutcome(value: unknown, path: string): asserts value is AuditOutcome {
  if (value !== "success" && value !== "failure") {
    throw new AuditValidationError("invalid-value", path, "must be `success` or `failure`");
  }
}

function validateContext(value: unknown, path: string): asserts value is AuditContext {
  assertRecord(value, path);
  assertKeys(
    value,
    [],
    ["reasonCode", "correlationId", "sessionId", "source", "changedFields"],
    path,
  );
  if (own(value, "reasonCode")) {
    if (
      typeof value["reasonCode"] !== "string" ||
      !(AUDIT_REASON_CODES as readonly string[]).includes(value["reasonCode"])
    ) {
      throw new AuditValidationError("invalid-value", `${path}.reasonCode`, "is not supported");
    }
  }
  for (const key of ["correlationId", "sessionId", "source"] as const) {
    if (own(value, key)) {
      assertPattern(
        value[key],
        IDENTIFIER_PATTERN,
        `${path}.${key}`,
        "must be a restricted opaque identifier",
      );
    }
  }
  if (own(value, "changedFields")) {
    if (
      !Array.isArray(value["changedFields"]) ||
      value["changedFields"].length === 0 ||
      value["changedFields"].length > 256
    ) {
      throw new AuditValidationError(
        "invalid-value",
        `${path}.changedFields`,
        "must contain between 1 and 256 field names",
      );
    }
    const seen = new Set<string>();
    for (const [index, field] of value["changedFields"].entries()) {
      assertPattern(
        field,
        FIELD_PATTERN,
        `${path}.changedFields[${index}]`,
        "must be a restricted field name/path",
      );
      if (seen.has(field)) {
        throw new AuditValidationError(
          "invalid-value",
          `${path}.changedFields[${index}]`,
          "must not contain duplicates",
        );
      }
      seen.add(field);
    }
  }
}

/** Strictly validates an event and rejects extra fields. */
export function validateEvent(value: unknown): AuditEvent {
  assertRecord(value, "event");
  assertKeys(
    value,
    ["schemaVersion", "actor", "action", "resource", "timestamp", "outcome"],
    ["context"],
    "event",
  );
  if (value["schemaVersion"] !== AUDIT_EVENT_SCHEMA_VERSION) {
    throw new AuditValidationError("invalid-value", "event.schemaVersion", "must equal `1.0`");
  }
  assertPattern(value["actor"], IDENTIFIER_PATTERN, "event.actor", "must be a restricted opaque identifier");
  auditActionAt(value["action"], "event.action");
  assertRecord(value["resource"], "event.resource");
  assertKeys(value["resource"], ["type", "id"], [], "event.resource");
  assertPattern(value["resource"]["type"], RESOURCE_TYPE_PATTERN, "event.resource.type", "must be a restricted resource category");
  assertPattern(value["resource"]["id"], IDENTIFIER_PATTERN, "event.resource.id", "must be a restricted opaque identifier");
  canonicalTimestamp(value["timestamp"], "event.timestamp");
  validateOutcome(value["outcome"], "event.outcome");
  if (own(value, "context")) validateContext(value["context"], "event.context");
  return value as unknown as AuditEvent;
}

function auditActionAt(value: unknown, path: string): asserts value is AuditAction {
  if (
    typeof value !== "string" ||
    (!(BUILT_IN_AUDIT_ACTIONS as readonly string[]).includes(value) && !CUSTOM_ACTION_PATTERN.test(value))
  ) {
    throw new AuditValidationError("invalid-value", path, "is not a supported audit action");
  }
}

export function isAuditEvent(value: unknown): value is AuditEvent {
  try {
    validateEvent(value);
    return true;
  } catch (error) {
    if (error instanceof AuditValidationError) return false;
    throw error;
  }
}

export function assertSha256(value: unknown, path: string): asserts value is string {
  if (typeof value !== "string" || !HASH_PATTERN.test(value)) {
    throw new AuditValidationError("invalid-value", path, "must be a lowercase SHA-256 digest");
  }
}

export function toCanonicalTimestamp(value: Date | string | undefined): string {
  const timestamp = value === undefined
    ? new Date().toISOString()
    : value instanceof Date
      ? value.toISOString()
      : value;
  return canonicalTimestamp(timestamp, "timestamp");
}
