# Implementing a production `AuditSink`

The included `InMemorySink` is only a runnable demonstration and test utility.
Never deploy it as an audit store. It loses all records when the process exits
and provides no durability, authorization, encryption, retention, replication,
or immutable storage guarantees.

## Required interface

```ts
interface AuditSink {
  append(event: AuditEvent): Promise<void>;
  query(filters?: QueryFilters): Promise<ChainedAuditEvent[]>;
}
```

The interface is the product boundary. Database and cloud-vendor integrations
remain outside this package because organizations have different risk models,
retention rules, infrastructure, and legal obligations.

## Append contract

A production implementation should:

1. Call `validateEvent()` before any write.
2. Serialize writers so every event has one unambiguous predecessor.
3. Read the latest trusted hash and create the new entry with `chainEvent()`.
4. Persist the event, `previousHash`, and `hash` atomically.
5. Prevent updates and deletion except through an explicitly governed retention
   process.
6. Fail closed: never report success unless the complete record is durable.
7. Apply least-privilege writer and reader identities.

A database transaction, conditional write, compare-and-swap operation, or
single-writer service can establish ordering. The exact mechanism is platform
specific. Do not calculate a predecessor outside the operation that commits it.

## Query contract

Return defensive copies in ascending chain order. Apply timestamp boundaries
inclusively. Enforce safe maximum page sizes and authorization outside this
library. A filtered query may omit intermediate entries; verify the complete
ordered chain before treating a filtered subset as evidence.

## Operational controls

Your organization must define and test:

- encryption in transit and at rest;
- key ownership, rotation, and recovery;
- retention, legal hold, archival, and approved disposal;
- backups, restoration, replication, and disaster recovery;
- clock synchronization and timestamp monitoring;
- access reviews and separation of duties;
- log review frequency, alerting, and incident response;
- capacity limits, backpressure, and behavior when storage is unavailable;
- export controls and audit access logging;
- independently protected chain checkpoints.

Hash chaining detects alteration only relative to a trusted checkpoint. An
attacker who can replace the whole log can generate a new internally consistent
chain. Store periodic terminal hashes in a separately controlled system or use
an organization-approved signing/notarization design.

## PHI boundary

Do not enrich events with patient names, clinical content, before/after values,
or generic metadata blobs. Store opaque references only. If an operator needs
the underlying resource, resolve it through the authorized source system rather
than duplicating it into the audit trail.

## Verification tests for an implementation

- concurrent appends never reuse or skip predecessors;
- interrupted writes are atomic;
- an altered event fails `verifyChain()`;
- removal, insertion, and reordering are detected;
- query order is stable across pages;
- retention operations follow policy and remain independently auditable;
- callers cannot mutate persisted state through returned objects;
- unavailable storage produces a visible failure, not a dropped event.
