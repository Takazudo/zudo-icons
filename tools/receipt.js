// Offline contract only. No trust root, credentials or network client.
import assert from "node:assert/strict";
import { createHash, createPublicKey, verify } from "node:crypto";
import { closeSync, fsyncSync, openSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const tagName = "v0.1.0";
const id = (n) => {
  assert(Number.isSafeInteger(n) && n > 0);
  return n;
};
function hex(value, length = 64) {
  assert(
    typeof value === "string" &&
      value.length === length &&
      /^[0-9a-f]+$/.test(value),
  );
  return value;
}

// Reconstruct from independent observations. Never parse claims from the signer.
export function statement(pin, evidence, now) {
  const {
    main,
    commit,
    run,
    workflow,
    artifact,
    ref,
    tag,
    draft,
    notes,
    archive,
    reports,
    pack,
    issued,
    expires,
    nonce,
    outcome,
  } = evidence;
  assert.equal(nonce, hex(pin.nonce));
  for (const bytes of [workflow, archive, notes, pack])
    assert(Buffer.isBuffer(bytes) && bytes.length);
  assert.equal(outcome, "unattempted");
  assert(id(issued) <= id(now) && now < id(expires) && expires - issued <= 900);
  assert.equal(main.name, "main");
  assert.equal(main.protected, true);
  assert.equal(main.commit.sha, hex(pin.sha, 40));
  assert.equal(commit.sha, pin.sha);
  assert.equal(commit.tree.sha, hex(pin.tree, 40));
  assert.equal(run.repository.id, 1499360954);
  assert.equal(run.repository.full_name, "Takazudo/zudo-icons");
  assert.equal(run.head_branch, "main");
  assert.equal(run.head_sha, pin.sha);
  assert.equal(run.event, "push");
  assert.equal(run.workflow_id, 456734661);
  assert.equal(run.path, ".github/workflows/contract.yml");
  assert.equal(run.id, id(pin.runId));
  assert.equal(run.run_attempt, 1);
  assert.equal(run.status, "completed");
  assert.equal(run.conclusion, "success");
  assert.equal(hash(workflow), hex(pin.workflow));
  assert.equal(artifact.id, id(pin.artifactId));
  assert.equal(artifact.expired, false);
  assert.equal(artifact.workflow_run.id, run.id);
  assert.equal(artifact.workflow_run.head_sha, pin.sha);
  assert.equal(artifact.digest, "sha256:" + hex(pin.archive));
  assert.equal(hash(archive), pin.archive);
  assert.equal(hash(pack), hex(pin.pack));
  const integrity =
    "sha512-" + createHash("sha512").update(pack).digest("base64");
  assert.equal(integrity, pin.integrity);
  const reportHashes = [
    "pack.json",
    "imports.json",
    "browser.json",
    "dry-run.json",
  ].map((name) => {
    assert(Buffer.isBuffer(reports[name]) && reports[name].length);
    assert.equal(hash(reports[name]), hex(pin.reports[name]));
    return [name, pin.reports[name]];
  });
  assert.equal(ref.ref, "refs/tags/" + tagName);
  assert.equal(ref.object.type, "tag");
  assert.equal(ref.object.sha, hex(pin.tagObject, 40));
  assert.equal(tag.sha, pin.tagObject);
  assert.equal(tag.tag, tagName);
  assert.equal(tag.object.type, "commit");
  assert.equal(tag.object.sha, pin.sha);
  assert.equal(draft.id, id(pin.draftId));
  assert.equal(draft.draft, true);
  assert.equal(draft.prerelease, false);
  assert.equal(draft.tag_name, tagName);
  assert.equal(draft.target_commitish, pin.sha);
  assert.equal(draft.name, "@takazudo/zudo-icons 0.1.0");
  assert(typeof draft.body === "string" && draft.body.trim());
  assert.equal(hash(draft.body), hex(pin.notes));
  assert.equal(hash(notes), pin.notes);
  assert.deepEqual(draft.assets, []);
  assert(typeof pin.issuer === "string" && pin.issuer.trim());
  assert.equal(pin.signerStatus, "active");
  const { envelope, manifest, recipients } = evidence;
  assert(Buffer.isBuffer(envelope) && envelope.length);
  assert(Buffer.isBuffer(manifest) && manifest.length);
  assert.equal(hash(envelope), hex(pin.envelope));
  assert.equal(hash(manifest), hex(pin.manifest));
  assert.deepEqual(Object.keys(recipients).sort(), ["publisher", "reviewer"]);
  assert.deepEqual(recipients, pin.recipients);
  const roles = ["reviewer", "publisher"].map((role) => {
    const pair = recipients[role];
    assert(Array.isArray(pair) && pair.length === 2);
    return [role, hex(pair[0]), hex(pair[1])];
  });
  assert.notEqual(roles[0][1], roles[1][1]);
  assert.notEqual(roles[0][2], roles[1][2]);
  // Fixed field order, UTF-8, no trailing newline. Domain separates this
  // exercise from any future authorization or npm provenance statement.
  return Buffer.from(
    JSON.stringify({
      purpose: "zudo-icons/offline-draft-review/v2",
      envelope: pin.envelope,
      manifest: pin.manifest,
      recipients: roles,
      issuer: pin.issuer,
      key: hex(pin.key),
      issued,
      expires,
      nonce: hex(nonce),
      outcome,
      repository: run.repository.full_name,
      repositoryId: run.repository.id,
      ref: "refs/heads/main",
      sha: pin.sha,
      tree: pin.tree,
      workflow: run.path,
      workflowId: run.workflow_id,
      workflowDigest: pin.workflow,
      run: run.id,
      attempt: run.run_attempt,
      artifact: artifact.id,
      archive: pin.archive,
      package: "@takazudo/zudo-icons",
      version: "0.1.0",
      pack: pin.pack,
      integrity,
      reports: reportHashes,
      tag: tagName,
      tagObject: tag.sha,
      draft: draft.id,
      notes: pin.notes,
    }),
  );
}

// Require one exact Ed25519 SubjectPublicKeyInfo, with no ignored suffix.
export function canonicalKey(spki, fingerprint) {
  assert(Buffer.isBuffer(spki));
  const key = createPublicKey({ key: spki, format: "der", type: "spki" });
  assert.equal(key.asymmetricKeyType, "ed25519");
  const encoded = key.export({ type: "spki", format: "der" });
  assert(encoded.equals(spki), "noncanonical SPKI");
  assert.equal(hash(encoded), hex(fingerprint));
  return key;
}

// Signature and public key travel separately. Pin must come from independent policy.
export function verifyReceipt(
  pin,
  observations,
  now,
  payload,
  signature,
  spki,
) {
  assert(
    Buffer.isBuffer(payload) &&
      Buffer.isBuffer(signature) &&
      signature.length === 64,
  );
  const key = canonicalKey(spki, pin.key);
  assert(payload.equals(statement(pin, observations, now)));
  assert(verify(null, payload, key, signature));
}

// Caller owns a persistent directory. One record per package/version even
// across fresh nonces. A partial record blocks reuse after a crash.
export function recordOnce(directory, ...args) {
  verifyReceipt(...args);
  const [, , , payload, signature] = args;
  const file = join(directory, "zudo-icons-0.1.0.review");
  const fd = openSync(file, "wx", 0o600);
  try {
    writeFileSync(fd, Buffer.concat([signature, payload]));
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  const parent = openSync(directory, "r");
  try {
    fsyncSync(parent);
  } finally {
    closeSync(parent);
  }
}
