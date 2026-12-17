import assert from "node:assert/strict";
import { createPrivateKey, createHash, sign } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { statement, verifyReceipt, recordOnce } from "./receipt.js";

// RFC 8032 §7.1 TEST 1. Public test material, never an operational identity.
const spki = Buffer.from(
  "302a300506032b6570032100" +
    "d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a",
  "hex",
);
const fixtureKey = createPrivateKey({
  format: "der",
  type: "pkcs8",
  key: Buffer.from(
    "302e020100300506032b657004220420" +
      "9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60",
    "hex",
  ),
});
const sha = "1".repeat(40),
  tree = "2".repeat(40),
  tagObject = "3".repeat(40);
const hash = (b) => createHash("sha256").update(b).digest("hex");
function fixture() {
  const reports = Object.fromEntries(
    ["pack.json", "imports.json", "browser.json", "dry-run.json"].map((k) => [
      k,
      Buffer.from(JSON.stringify({ fixture: k })),
    ]),
  );
  const workflow = Buffer.from("fixture workflow"),
    archive = Buffer.from("fixture archive"),
    pack = Buffer.from("fixture pack"),
    notes = Buffer.from("Example\n例");
  const pin = {
    issuer: "fixture.invalid",
    key: hash(spki),
    nonce: "a".repeat(64),
    sha,
    tree,
    tagObject,
    runId: 1,
    artifactId: 2,
    draftId: 3,
    workflow: hash(workflow),
    archive: hash(archive),
    pack: hash(pack),
    notes: hash(notes),
    integrity: "sha512-" + createHash("sha512").update(pack).digest("base64"),
    reports: Object.fromEntries(
      Object.entries(reports).map(([k, b]) => [k, hash(b)]),
    ),
  };
  const evidence = {
    workflow,
    archive,
    pack,
    notes,
    reports,
    issued: 100,
    expires: 200,
    nonce: "a".repeat(64),
    outcome: "unattempted",
    main: { name: "main", protected: true, commit: { sha } },
    commit: { sha, tree: { sha: tree } },
    run: {
      id: 1,
      repository: { id: 1499360954, full_name: "Takazudo/zudo-icons" },
      head_branch: "main",
      head_sha: sha,
      event: "push",
      workflow_id: 456734661,
      path: ".github/workflows/contract.yml",
      run_attempt: 1,
      status: "completed",
      conclusion: "success",
    },
    artifact: {
      id: 2,
      expired: false,
      workflow_run: { id: 1, head_sha: sha },
      digest: "sha256:" + pin.archive,
    },
    ref: { ref: "refs/tags/v0.1.0", object: { type: "tag", sha: tagObject } },
    tag: { tag: "v0.1.0", sha: tagObject, object: { type: "commit", sha } },
    draft: {
      id: 3,
      draft: true,
      prerelease: false,
      tag_name: "v0.1.0",
      target_commitish: sha,
      name: "@takazudo/zudo-icons 0.1.0",
      body: notes.toString(),
      assets: [],
    },
  };
  const payload = statement(pin, evidence, 125);
  return [pin, evidence, 125, payload, sign(null, payload, fixtureKey), spki];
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
          sign(null, next, fixtureKey),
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
