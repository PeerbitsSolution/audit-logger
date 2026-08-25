/** The schema version emitted by this package. */
export const AUDIT_EVENT_SCHEMA_VERSION = "1.0" as const;

declare const opaqueIdentifierBrand: unique symbol;
declare const resourceTypeBrand: unique symbol;
declare const fieldIdentifierBrand: unique symbol;

/** An application-defined identifier that must not contain names or clinical data. */
export type OpaqueIdentifier = string & { readonly [opaqueIdentifierBrand]: true };

/** A non-sensitive resource category, for example `Patient` or `Observation`. */
export type ResourceType = string & { readonly [resourceTypeBrand]: true };

/** A field name/path only. Values and clinical content must never be included. */
export type FieldIdentifier = string & { readonly [fieldIdentifierBrand]: true };

export const BUILT_IN_AUDIT_ACTIONS = [
  "read",
  "create",
  "update",
  "delete",
  "export",
  "print",
] as const;

export type BuiltInAuditAction = (typeof BUILT_IN_AUDIT_ACTIONS)[number];

/** Extension actions are namespaced to avoid collisions with future built-ins. */
export type CustomAuditAction = `custom:${string}`;
export type AuditAction = BuiltInAuditAction | CustomAuditAction;
export type AuditOutcome = "success" | "failure";

export const AUDIT_REASON_CODES = [
  "authentication-failed",
  "treatment",
  "payment",
  "healthcare-operations",
  "patient-request",
  "legal-requirement",
  "break-glass",
  "other-policy-defined",
] as const;

export type AuditReasonCode = (typeof AUDIT_REASON_CODES)[number];

/**
 * Deliberately constrained context. It carries operational references and field
 * names, never free text or before/after values where PHI could be placed.
 */
export interface AuditContext {
  readonly reasonCode?: AuditReasonCode;
  readonly correlationId?: OpaqueIdentifier;
  readonly sessionId?: OpaqueIdentifier;
  readonly source?: OpaqueIdentifier;
  readonly changedFields?: readonly FieldIdentifier[];
}

export interface AuditResource {
  readonly type: ResourceType;
  readonly id: OpaqueIdentifier;
}

/** A value-free description of which fields were modified. */
export interface ChangeSummary {
  readonly changedFields: readonly FieldIdentifier[];
}

/** An unchained audit event produced by the builders. */
export interface AuditEvent {
  readonly schemaVersion: typeof AUDIT_EVENT_SCHEMA_VERSION;
  readonly actor: OpaqueIdentifier;
  readonly action: AuditAction;
  readonly resource: AuditResource;
  /** A canonical UTC ISO-8601 timestamp. */
  readonly timestamp: string;
  readonly outcome: AuditOutcome;
  readonly context?: AuditContext;
}

/** An event stamped by a sink with its link to the preceding event. */
export interface ChainedAuditEvent extends AuditEvent {
  readonly previousHash: string | null;
  readonly hash: string;
}

export interface QueryFilters {
  readonly actor?: OpaqueIdentifier;
  readonly action?: AuditAction;
  readonly resourceType?: ResourceType;
  readonly resourceId?: OpaqueIdentifier;
  readonly outcome?: AuditOutcome;
  /** Inclusive canonical UTC ISO-8601 lower bound. */
  readonly from?: string;
  /** Inclusive canonical UTC ISO-8601 upper bound. */
  readonly to?: string;
  /** Positive integer maximum result count. */
  readonly limit?: number;
}

/**
 * Persistence boundary implemented by adopters. The included InMemorySink is
 * strictly for demos and tests and is not suitable for production use.
 */
export interface AuditSink {
  append(event: AuditEvent): Promise<void>;
  query(filters?: QueryFilters): Promise<ChainedAuditEvent[]>;
}

export interface BuilderOptions {
  readonly timestamp?: Date | string;
  readonly context?: AuditContext;
}

export interface ChainVerificationResult {
  readonly valid: boolean;
  readonly invalidIndex?: number;
  readonly reason?: "invalid-event" | "invalid-previous-hash" | "hash-mismatch";
}
