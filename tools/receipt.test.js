import assert from "node:assert/strict";
import { createHash, sign } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { statement, verifyReceipt, recordOnce } from "./receipt.js";

import { observations, spki, fixtureKey } from "./review-fixture.js";
const tree = "2".repeat(40),
  sha = "1".repeat(40);
function fixture() {
  const [pin, evidence] = observations();
  const payload = statement(pin, evidence, 125);
  return [pin, evidence, 125, payload, sign(null, payload, fixtureKey()), spki];
}

test("persist, independently reconstruct and reject reuse", () => {
  const dir = mkdtempSync(join(tmpdir(), "receipt-"));
  try {
    const args = fixture();
    recordOnce(dir, ...args);
    const raw = readFileSync(join(dir, "zudo-icons-0.1.0.review"));
    const [pin, evidence] = fixture();
    verifyReceipt(
      pin,
      evidence,
      150,
      raw.subarray(64),
      raw.subarray(0, 64),
      spki,
    );
    assert.throws(() => recordOnce(dir, ...args), { code: "EEXIST" });
    evidence.nonce = "b".repeat(64);
    pin.nonce = evidence.nonce;
    const next = statement(pin, evidence, 150);
    assert.throws(
      () =>
        recordOnce(
          dir,
          pin,
          evidence,
          150,
          next,
          sign(null, next, fixtureKey()),
          spki,
        ),
      { code: "EEXIST" },
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
for (const [path, value] of Object.entries({
  "main.commit.sha": tree,
  "main.protected": false,
  "commit.tree.sha": sha,
  "run.path": "other",
  "run.id": 2,
  "run.event": "pull_request",
  "run.run_attempt": 2,
  "run.conclusion": "skipped",
  "run.repository.id": 1,
  workflow: Buffer.from("other"),
  "artifact.id": 99,
  "artifact.expired": true,
  "artifact.workflow_run.id": 9,
  "artifact.digest": "wrong",
  archive: Buffer.from("other"),
  pack: Buffer.from("other"),
  "ref.object.type": "commit",
  "ref.object.sha": sha,
  "tag.object.sha": tree,
  "draft.id": 4,
  "draft.draft": false,
  "draft.body": "edited",
  "draft.assets": [{}],
  outcome: "timeout",
  issued: 126,
  expires: 125,
  nonce: "b".repeat(64),
})) {
  test("reject altered " + path, () => {
    const args = fixture();
    const [k, ...rest] = path.split(".").reverse();
    rest.reverse().reduce((v, n) => v[n], args[1])[k] = value;
    assert.throws(() => verifyReceipt(...args));
  });
}
for (const status of ["404", "unknown", "attempted", "published", undefined]) {
  test("hold on " + status, () => {
    const [pin, evidence] = fixture();
    evidence.outcome = status;
    assert.throws(() => statement(pin, evidence, 125));
  });
}
test("reject changed trust, reports, payload and signature", () => {
  for (const change of [
    (a) => (a[0].issuer = "other"),
    (a) => (a[0].key = "0".repeat(64)),
    (a) => (a[1].reports["browser.json"][0] ^= 1),
    (a) => (a[3][0] ^= 1),
    (a) => (a[4][0] ^= 1),
    (a) => (a[5] = Buffer.alloc(44)),
  ]) {
    const args = fixture();
    change(args);
    assert.throws(() => verifyReceipt(...args));
  }
});

test("a partial attempt freezes the slot", () => {
  const dir = mkdtempSync(join(tmpdir(), "receipt-"));
  try {
    const path = join(dir, "zudo-icons-0.1.0.review");
    writeFileSync(path, "partial");
    assert.throws(() => recordOnce(dir, ...fixture()), { code: "EEXIST" });
    assert.equal(readFileSync(path, "utf8"), "partial");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

for (const field of ["envelope", "manifest", "pack", "recipients"]) {
  test("reject a substituted " + field, () => {
    const args = fixture();
    const [pin, evidence] = observations({
      [field]:
        field === "recipients"
          ? {
              reviewer: args[1].recipients.publisher,
              publisher: args[1].recipients.reviewer,
            }
          : Buffer.from("changed"),
    });
    // Even when local digest pins are regenerated, the old signature fails.
    assert.throws(() =>
      verifyReceipt(
        pin,
        evidence,
        125,
        statement(pin, evidence, 125),
        args[4],
        spki,
      ),
    );
  });
}
for (const status of ["revoked", "unknown", undefined]) {
  test("reject signer status " + status, () => {
    const args = fixture();
    args[0].signerStatus = status;
    assert.throws(() => verifyReceipt(...args));
  });
}

for (const i of [0, 1]) {
  test("reject reusing recipient fingerprint " + i, () => {
    const [pin, evidence] = observations();
    evidence.recipients.publisher[i] = evidence.recipients.reviewer[i];
    pin.recipients = structuredClone(evidence.recipients);
    assert.throws(() => statement(pin, evidence, 125));
  });
}
test("reject noncanonical SPKI with fully aligned fixture pin and signature", () => {
  const [pin, evidence] = observations();
  const padded = Buffer.concat([spki, Buffer.of(0)]);
  pin.key = createHash("sha256").update(padded).digest("hex");
  const payload = statement(pin, evidence, 125);
  const signature = sign(null, payload, fixtureKey());
  assert.throws(
    () => verifyReceipt(pin, evidence, 125, payload, signature, padded),
    /noncanonical SPKI/,
  );
});
