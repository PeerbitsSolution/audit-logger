export {
  recordAccess,
  recordAuthFailure,
  recordCustomAction,
  recordExport,
  recordModification,
} from "./builders.js";
export {
  calculateEventHash,
  canonicalizeEvent,
  chainEvent,
  inspectChain,
  verifyChain,
} from "./hash-chain.js";
export { InMemorySink } from "./sinks/in-memory.js";
export { AUDIT_EVENT_SCHEMA_VERSION, AUDIT_REASON_CODES, BUILT_IN_AUDIT_ACTIONS } from "./types.js";
export type {
  AuditAction,
  AuditContext,
  AuditEvent,
  AuditOutcome,
  AuditReasonCode,
  AuditResource,
  AuditSink,
  BuilderOptions,
  BuiltInAuditAction,
  ChainVerificationResult,
  ChainedAuditEvent,
  ChangeSummary,
  CustomAuditAction,
  FieldIdentifier,
  OpaqueIdentifier,
  QueryFilters,
  ResourceType,
} from "./types.js";
export type { AuditValidationCode } from "./validate.js";
export {
  AuditValidationError,
  auditAction,
  fieldIdentifier,
  isAuditEvent,
  opaqueIdentifier,
  resourceType,
  validateEvent,
} from "./validate.js";
