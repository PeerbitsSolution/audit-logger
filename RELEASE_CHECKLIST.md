# Release checklist

## Before release

- [ ] Confirm the npm organization owns the `@peerbits` scope.
- [ ] Confirm `package.json` name is exactly `@peerbits/audit-logger`.
- [ ] Confirm the version and `CHANGELOG.md` entry match.
- [ ] Run `npm ci` from a clean checkout.
- [ ] Run `npm run check`.
- [ ] Run `npm audit` and require zero known vulnerabilities.
- [ ] Run `npm pack --dry-run` and inspect every included path.
- [ ] Run a consumer smoke test against the generated tarball.
- [ ] Confirm the repository contains no PHI, client data, credentials, or handover documents.
- [ ] Confirm CI, CodeQL, Dependabot, secret scanning, and CODEOWNERS are enabled.

## Publish

1. Commit the release and create an annotated `v1.0.0` tag.
2. Push the commit and tag to `PeerbitsSolution/audit-logger`.
3. Create the matching GitHub release.
4. Publish with the protected GitHub Actions `npm` environment, preferably
   using npm trusted publishing. The provided workflow also supports an
   `NPM_TOKEN` secret and emits provenance.
5. Verify the package metadata and provenance on npm.

## After release

- [ ] Install `@peerbits/audit-logger@1.0.0` into a clean project.
- [ ] Re-run the README quick start.
- [ ] Add GitHub topics: `hipaa`, `audit-logging`, `compliance`, `healthcare`, `typescript`.
- [ ] Confirm the `latest` npm dist-tag points to `1.0.0`.
- [ ] Confirm the GitHub release and npm package link to each other.
