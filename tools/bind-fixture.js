// Local stdin only. Never persist a signature or print any evidence.
import { readFileSync } from "node:fs";
import { sign } from "node:crypto";
import assert from "node:assert/strict";
import { observations, fixtureKey, spki } from "./review-fixture.js";
import { statement, verifyReceipt } from "./receipt.js";

const input = JSON.parse(readFileSync(0, "utf8"));
const bytes = (s) => Buffer.from(s, "base64");
const [pin, evidence] = observations({
  sha: input.commit,
  tree: input.tree,
  recipients: input.recipients,
  workflow: readFileSync(".github/workflows/contract.yml"),
  envelope: bytes(input.envelope),
  manifest: bytes(input.manifest),
  notes: bytes(input.notes),
  pack: bytes(input.pack),
  reports: Object.fromEntries(
    Object.entries(input.reports).map(([name, data]) => [name, bytes(data)]),
  ),
});
const payload = statement(pin, evidence, 125);
if (input.operation === "sign-fixture") {
  process.stdout.write(sign(null, payload, fixtureKey()));
} else {
  assert.equal(input.operation, "verify-fixture");
  verifyReceipt(pin, evidence, 125, payload, bytes(input.signature), spki);
}
