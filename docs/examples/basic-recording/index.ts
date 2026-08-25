import {
  InMemorySink,
  opaqueIdentifier,
  recordAccess,
  resourceType,
  verifyChain,
} from "@peerbits/audit-logger";

const sink = new InMemorySink(); // demos/tests only
const event = recordAccess(
  opaqueIdentifier("actor-01HZX9"),
  {
    type: resourceType("Observation"),
    id: opaqueIdentifier("resource-01JAA4"),
  },
  "success",
);

await sink.append(event);
const events = await sink.query();
console.log(events);
console.log("Chain valid:", verifyChain(events));
