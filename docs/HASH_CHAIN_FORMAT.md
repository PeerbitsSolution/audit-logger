# Hash-chain format

This document defines the version 1.0 compatibility format used by
`@peerbits/audit-logger`. It exists so independent sink implementations can
produce identical hashes.

## Algorithm

1. Validate the unchained event with `validateEvent()`.
2. Set `previousHash` to `null` for the first entry. For later entries, use the
   preceding entry's 64-character lowercase SHA-256 digest.
3. Construct the JSON object below in exactly this property order.
4. Encode `JSON.stringify(object)` as UTF-8 without whitespace or a trailing
   newline.
5. Calculate SHA-256 and encode the digest as lowercase hexadecimal.

```text
{
  schemaVersion,
  actor,
  action,
  resource: { type, id },
  timestamp,
  outcome,
  context: {
    reasonCode,
    correlationId,
    sessionId,
    source,
    changedFields
  } | null,
  previousHash
}
```

Within a present context, absent scalar properties and absent `changedFields`
are encoded as JSON `null`. When the entire context is absent, `context` is
`null`. Field arrays preserve their supplied order.

Use `canonicalizeEvent()` rather than reconstructing this format when possible.

## Version 1.0 test vector

Canonical UTF-8 text:

```json
{"schemaVersion":"1.0","actor":"actor-01HZX9","action":"read","resource":{"type":"Observation","id":"resource-01JAA4"},"timestamp":"2026-08-25T06:30:00.000Z","outcome":"success","context":null,"previousHash":null}
```

SHA-256:

```text
9b82fd79cd683eb5a923f5bdb883c861af875024ec8fbed8395f22e7665295ac
```

## Security properties and limitations

Changing an entry changes its digest and invalidates every following link.
Removing, inserting, or reordering entries also breaks verification. This
provides tamper evidence only while a trusted checkpoint is available.

The chain does not authenticate a writer, prevent an authorized storage
administrator from rewriting the entire chain, supply durable storage, or prove
that an event was recorded at the claimed time. Production systems should
protect periodic terminal hashes independently and apply organization-approved
access controls, signing/keyed integrity where appropriate, clock controls, and
retention procedures.

An empty array verifies as structurally intact but is not evidence that expected
activity was recorded. A filtered slice normally cannot be independently
verified because its first entry may reference an omitted predecessor.
