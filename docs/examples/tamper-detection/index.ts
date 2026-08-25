import {
  chainEvent,
  opaqueIdentifier,
  recordAccess,
  resourceType,
  verifyChain,
} from "@peerbits/audit-logger";

const event = recordAccess(
  opaqueIdentifier("actor-01HZX9"),
  {
    type: resourceType("Observation"),
    id: opaqueIdentifier("resource-01JAA4"),
  },
  "success",
);
const stored = chainEvent(event, null);
console.log("Before alteration:", verifyChain([stored]));

const altered = { ...stored, outcome: "failure" as const };
console.log("After alteration:", verifyChain([altered]));
