import test from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { fixtureKey, observations, spki } from "./review-fixture.js";
import { statement } from "./receipt.js";
import { policyBytes, preflight } from "./release-preflight.js";

const hash = (b) => createHash("sha256").update(b).digest("hex");
// Ephemeral test authority separate from the RFC receipt vector.
const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const now = Date.parse("2026-06-12T12:00:00Z") / 1000;
function sample() {
  const [pin, evidence] = observations();
  const { run, artifact } = evidence;
  evidence.main.protection = {
    required_status_checks: {
      enforcement_level: "everyone",
      checks: [{ context: "icon-contract", app_id: 15368 }],
    },
  };
  run.head_repository = run.repository;
  run.created_at = "2026-06-12T11:40:00Z";
  run.run_started_at = "2026-06-12T11:40:03Z";
  run.updated_at = "2026-06-12T11:55:00Z";
  evidence.issued = now - 40;
  evidence.expires = now + 120;
  Object.assign(artifact.workflow_run, {
    repository_id: run.repository.id,
    head_repository_id: run.repository.id,
    head_branch: "main",
  });
  artifact.size_in_bytes = evidence.archive.length;
  artifact.created_at = "2026-06-12T11:53:30.123Z";
  artifact.expires_at = "2026-06-19T11:53:30Z";
  const payload = statement(pin, evidence, now);
  const operationBytes = Buffer.from("synthetic workflow only");
  const root = {
    key: publicKey.export({ format: "der", type: "spki" }),
    maxRunAgeSeconds: 1800,
    fingerprint: hash(publicKey.export({ format: "der", type: "spki" })),
    challenge: pin.nonce,
    currentRunId: run.id,
    mainSha: pin.sha,
    mainTree: pin.tree,
    contractDigest: pin.workflow,
    operationWorkflowId: 7,
    operationPath: ".github/workflows/fixture.yml",
    operationDigest: hash(operationBytes),
  };
  const success = {
    status: "completed",
    conclusion: "success",
    started_at: "2026-06-12T11:40:05Z",
    completed_at: "2026-06-12T11:54:00Z",
  };
  const env = { id: 8, name: "production" };
  const snapshot = {
    pin,
    evidence,
    spki,
    payload,
    signature: sign(null, payload, fixtureKey()),
    operationBytes,
    policy: {
      issued: now - 30,
      expires: now + 60,
      challenge: root.challenge,
      actor: 4,
      reviewer: 5,
      environmentId: 8,
      operationRunId: 9,
      operationWorkflow: root.operationDigest,
      jobId: 10,
      noBypass: true,
      issuerStatus: "active",
      reviewerStatus: "active",
      publisherStatus: "active",
    },
    job: {
      ...success,
      id: 10,
      name: "icon-contract",
      run_id: run.id,
      head_sha: pin.sha,
      run_attempt: 1,
      steps: [
        {
          ...success,
          name: "Run npm test",
          started_at: "2026-06-12T11:41:00Z",
          completed_at: "2026-06-12T11:46:00Z",
          number: 7,
        },
        {
          ...success,
          name: "Verify offline stable-format rehearsal (no release)",
          started_at: "2026-06-12T11:46:00Z",
          completed_at: "2026-06-12T11:53:29Z",
          number: 8,
        },
      ],
    },
    operationRun: {
      ...run,
      id: 9,
      event: "workflow_dispatch",
      status: "in_progress",
      conclusion: null,
      workflow_id: 7,
      path: root.operationPath,
      actor: { id: 4 },
      triggering_actor: { id: 4 },
    },
    environment: {
      ...env,
      deployment_branch_policy: {
        custom_branch_policies: true,
        protected_branches: false,
      },
      protection_rules: [
        {
          type: "required_reviewers",
          prevent_self_review: true,
          reviewers: [{ type: "User", reviewer: { id: 5 } }],
        },
      ],
    },
    policies: {
      total_count: 1,
      branch_policies: [{ name: "main", type: "branch" }],
    },
    approvalRunId: 9,
    approvals: [{ state: "approved", user: { id: 5 }, environments: [env] }],
  };
  snapshot.policySignature = sign(null, policyBytes(snapshot), privateKey);
  return [snapshot, root];
}

test("even complete fixtures hold, with a canonical nonsecret slot", () => {
  const result = preflight(...sample(), now);
  assert.equal(result.decision, "HOLD");
  assert.equal(
    result.fixture.ref,
    "refs/attempts/takazudo/zudo-icons/0.1.0/publish",
  );
  assert.equal(JSON.parse(result.fixture.record).runId, 9);
  assert.deepEqual(preflight(), { decision: "HOLD", fixture: null });
});
for (const [path, value] of Object.entries({
  "evidence.main.protected": false,
  "evidence.main.protection.required_status_checks.checks.0.app_id": 42,
  "evidence.commit.tree.sha": "0".repeat(40),
  "evidence.workflow": Buffer.from("changed"),
  "evidence.run.run_attempt": 2,
  "evidence.run.conclusion": "failure",
  "evidence.run.event": "pull_request",
  "job.steps.0.conclusion": "skipped",
  "job.steps.1.completed_at": null,
  "job.steps.1.name": "unrelated",
  "job.run_attempt": 2,
  "job.run_id": 2,
  "job.head_sha": "other",
  "job.steps": [],
  "evidence.artifact.expired": true,
  "evidence.artifact.workflow_run.id": 3,
  "evidence.artifact.id": 4,
  "evidence.archive": Buffer.from("wrong"),
  "environment.id": 7,
  "environment.name": "test",
  "environment.deployment_branch_policy.custom_branch_policies": false,
  "environment.protection_rules.0.prevent_self_review": false,
  "environment.protection_rules.0.reviewers": [],
  "policies.branch_policies.0.name": "*",
  "policies.branch_policies.0.type": "tag",
  "policies.total_count": 2,
  approvalRunId: 1,
  "approvals.0.user.id": 4,
  "approvals.0.environments.0.id": 2,
  "approvals.0.state": "pending",
  "operationRun.triggering_actor.id": 6,
  "operationRun.head_branch": "other",
  "operationRun.run_attempt": 2,
  operationBytes: Buffer.from("wrong"),
  policySignature: Buffer.alloc(64),
  signature: Buffer.alloc(64),
  "policy.actor": 8,
})) {
  test("hold on " + path, () => {
    const [s, root] = sample();
    const parts = path.split("."),
      field = parts.pop();
    parts.reduce((o, k) => o[k], s)[field] = value;
    assert.equal(preflight(s, root, now).fixture, null);
  });
}
for (const field of [
  "issuerStatus",
  "reviewerStatus",
  "publisherStatus",
  "noBypass",
]) {
  test("reject even authenticated negative " + field, () => {
    const [s, root] = sample();
    s.policy[field] = field === "noBypass" ? false : "revoked";
    s.policySignature = sign(null, policyBytes(s), privateKey);
    assert.equal(preflight(s, root, now).fixture, null);
  });
}
test("reject stale authority, challenge, run and main pins", () => {
  const [s, root] = sample();
  assert.equal(preflight(s, root, now + 60).fixture, null);
  for (const field of [
    "fingerprint",
    "challenge",
    "currentRunId",
    "mainSha",
    "mainTree",
    "contractDigest",
  ])
    assert.equal(preflight(s, { ...root, [field]: null }, now).fixture, null);
});

test("even correctly signed same-key policy is rejected", () => {
  const [s, root] = sample();
  root.key = Buffer.from(spki);
  root.fingerprint = hash(root.key);
  s.policySignature = sign(null, policyBytes(s), fixtureKey());
  assert.equal(preflight(s, root, now).fixture, null);
});
test("authority rejects trailing DER even when fingerprint matches", () => {
  const [s, root] = sample();
  root.key = Buffer.concat([root.key, Buffer.of(0)]);
  root.fingerprint = hash(root.key);
  assert.equal(preflight(s, root, now).fixture, null);
});
for (const [path, value] of [
  ["job.started_at", "2026"],
  ["job.completed_at", "2026-06-12T12:00:01Z"],
  ["job.steps.1.completed_at", "2026-06-12T12:00:01Z"],
  ["evidence.artifact.created_at", "2026-06-12T11:54:01Z"],
  ["evidence.run.created_at", "2026-06-12T11:29:59Z"],
  ["job.started_at", "June 12 2026 11:40:05 UTC"],
  ["job.started_at", "2026-06-12T11:40:05+00:00"],
  ["job.started_at", "2026-06-12T11:40:05.0001Z"],
  ["evidence.artifact.expires_at", "2027"],
  ["evidence.artifact.expires_at", "2027-02-29T00:00:00Z"],
  ["evidence.artifact.expires_at", "2026-06-12T12:00:00Z"],
  ["evidence.artifact.created_at", "2026-06-12T11:44:00Z"],
  ["evidence.run.created_at", "2026-06-12T11:41:00Z"],
  ["evidence.run.updated_at", "2026-06-12T12:00:01Z"],
  ["evidence.run.updated_at", "2026-06-12T11:53:59Z"],
  ["evidence.run.run_started_at", "2026-06-12T11:40:06Z"],
  ["job.steps.0.started_at", "2026-06-12T11:40:04Z"],
  ["job.steps.0.completed_at", "2026-06-12T11:40:59Z"],
  ["job.steps.1.started_at", "2026-06-12T11:45:59Z"],
  ["job.steps.1.completed_at", "2026-06-12T11:54:01Z"],
  ["job.steps.1.number", 7],
  ["job.steps.1.number", 6],
]) {
  test("reject chronology " + path + " " + value, () => {
    const [s, root] = sample();
    const parts = path.split("."),
      field = parts.pop();
    parts.reduce((v, k) => v[k], s)[field] = value;
    assert.equal(preflight(s, root, now).fixture, null);
  });
}
test("reject duplicate number outside required steps", () => {
  const [s, root] = sample();
  s.job.steps.push({
    ...s.job.steps[1],
    name: "cleanup",
    started_at: s.job.steps[1].completed_at,
  });
  assert.equal(preflight(s, root, now).fixture, null);
});
test("require trusted clock and freshness bound", () => {
  const [s, root] = sample();
  for (const clock of [undefined, NaN, now + 0.25, now - 31, now + 60])
    assert.equal(preflight(s, root, clock).fixture, null);
  for (const age of [undefined, 1199])
    assert.equal(
      preflight(s, { ...root, maxRunAgeSeconds: age }, now).fixture,
      null,
    );
});
