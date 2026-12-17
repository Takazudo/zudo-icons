import { createPrivateKey, createHash } from "node:crypto";
// RFC 8032 §7.1 TEST 1. Public test material, never an operational identity.
export const spki = Buffer.from(
  "302a300506032b6570032100" +
    "d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a",
  "hex",
);
export const fixtureKey = () =>
  createPrivateKey({
    format: "der",
    type: "pkcs8",
    key: Buffer.from(
      "302e020100300506032b657004220420" +
        "9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60",
      "hex",
    ),
  });
const tagObject = "3".repeat(40);
const hash = (b) => createHash("sha256").update(b).digest("hex");
export function observations(input = {}) {
  const {
    sha = "1".repeat(40),
    tree = "2".repeat(40),
    envelope = Buffer.from("fixture DER"),
    manifest = Buffer.from("fixture manifest"),
    recipients = {
      reviewer: ["4".repeat(64), "5".repeat(64)],
      publisher: ["6".repeat(64), "7".repeat(64)],
    },
  } = input;
  const reports =
    input.reports ??
    Object.fromEntries(
      ["pack.json", "imports.json", "browser.json", "dry-run.json"].map((k) => [
        k,
        Buffer.from(JSON.stringify({ fixture: k })),
      ]),
    );
  const workflow = input.workflow ?? Buffer.from("fixture workflow"),
    archive = Buffer.from("fixture archive"),
    pack = input.pack ?? Buffer.from("fixture pack"),
    notes = input.notes ?? Buffer.from("Example\n例");
  const pin = {
    envelope: hash(envelope),
    manifest: hash(manifest),
    recipients: structuredClone(recipients),
    signerStatus: "active",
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
    envelope,
    manifest,
    recipients,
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
  return [pin, evidence];
}
