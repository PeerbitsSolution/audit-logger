# Contributing to `audit-logger`

Thank you for helping improve the project. Participation is governed by the
[Code of Conduct](./CODE_OF_CONDUCT.md).

## Before opening a change

- Keep the package focused on event structure, validation, hash chaining, and
  the sink interface.
- Do not add database drivers, cloud integrations, authorization, alerting, or
  compliance-scoring logic.
- Never submit PHI, credentials, client names, production identifiers, or
  realistic clinical content—even in tests, screenshots, commits, or issues.
- Discuss public API or canonical hash-format changes in an issue first.

## Local setup

```bash
git clone https://github.com/PeerbitsSolution/audit-logger.git
cd audit-logger
npm ci
npm run check
```

## Pull requests

1. Create a focused branch from `main`.
2. Add tests for normal, boundary, malformed, and tampering behavior.
3. Preserve 100% executable-source coverage; coverage is a floor, not proof of
   test quality.
4. Update API documentation and the changelog when behavior changes.
5. Run `npm run check` and `npm pack --dry-run`.
6. Use synthetic opaque identifiers only.

At least one code-owner review is required for schema, validation, hash-chain,
sink, or security-documentation changes.
