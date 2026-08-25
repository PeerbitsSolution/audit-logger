import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { validateEvent, verifyChain } from "../src/index.js";
import type { AuditValidationError } from "../src/validate.js";
import type { ChainedAuditEvent } from "../src/index.js";

const fixturesRoot = fileURLToPath(new URL("../fixtures/", import.meta.url));

function readJson(relativePath: string): unknown {
  return JSON.parse(readFileSync(`${fixturesRoot}${relativePath}`, "utf8"));
}

describe("published synthetic fixtures", () => {
  it("keeps every valid fixture structurally valid", () => {
    const filenames = readdirSync(`${fixturesRoot}valid`).filter((name) => name.endsWith(".json"));
    expect(filenames).toHaveLength(4);
    for (const filename of filenames) {
      expect(() => validateEvent(readJson(`valid/${filename}`))).not.toThrow();
    }
  });

  it("keeps the missing-actor fixture invalid for the expected reason", () => {
    expect(() => validateEvent(readJson("invalid/missing-actor.json"))).toThrowError(
      expect.objectContaining<Partial<AuditValidationError>>({
        code: "missing-field",
        path: "event.actor",
      }),
    );
  });

  it("keeps the tampered-chain fixture detectably invalid", () => {
    const fixture = readJson("invalid/tampered-chain.json") as ChainedAuditEvent[];
    expect(verifyChain(fixture)).toBe(false);
  });
});
