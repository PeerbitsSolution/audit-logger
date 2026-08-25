import {
  fieldIdentifier,
  opaqueIdentifier,
  resourceType,
  type AuditEvent,
  type AuditResource,
} from "../src/index.js";

export const ACTOR = opaqueIdentifier("actor-01HZX9");
export const OTHER_ACTOR = opaqueIdentifier("actor-02KLM7");
export const RESOURCE: AuditResource = {
  type: resourceType("Observation"),
  id: opaqueIdentifier("resource-01JAA4"),
};
export const OTHER_RESOURCE: AuditResource = {
  type: resourceType("DocumentReference"),
  id: opaqueIdentifier("resource-02BBQ8"),
};
export const CHANGED_FIELDS = [fieldIdentifier("status"), fieldIdentifier("component[0].code")];

export function plainEvent(overrides: Partial<AuditEvent> = {}): AuditEvent {
  return {
    schemaVersion: "1.0",
    actor: ACTOR,
    action: "read",
    resource: RESOURCE,
    timestamp: "2026-08-25T06:30:00.000Z",
    outcome: "success",
    ...overrides,
  };
}
