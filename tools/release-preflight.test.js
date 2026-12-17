import test from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { fixtureKey, observations, spki } from "./review-fixture.js";
import { statement } from "./receipt.js";
import { policyBytes, preflight } from "./release-preflight.js";

const hash = (b) => createHash("sha256").update(b).digest("hex");
// Ephemeral test authority separate from the RFC receipt vector.
const { privateKey, publicKey } = generateKeyPairSync("ed25519");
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
  Object.assign(artifact.workflow_run, {
    repository_id: run.repository.id,
    head_repository_id: run.repository.id,
    head_branch: "main",
  });
  artifact.size_in_bytes = evidence.archive.length;
  artifact.expires_at = new Date(300000).toISOString();
  const payload = statement(pin, evidence, 125);
  const operationBytes = Buffer.from("synthetic workflow only");
  const root = {
    key: publicKey,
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
    started_at: new Date(20000).toISOString(),
    completed_at: new Date(30000).toISOString(),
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
      issued: 100,
      expires: 160,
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
        { ...success, name: "Run npm test", number: 1 },
        {
          ...success,
          name: "Verify offline stable-format rehearsal (no release)",
          number: 2,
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
  const result = preflight(...sample(), 125);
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
    assert.equal(preflight(s, root, 125).fixture, null);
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
    assert.equal(preflight(s, root, 125).fixture, null);
  });
}
test("reject stale authority, challenge, run and main pins", () => {
  const [s, root] = sample();
  assert.equal(preflight(s, root, 160).fixture, null);
  for (const field of [
    "fingerprint",
    "challenge",
    "currentRunId",
    "mainSha",
    "mainTree",
    "contractDigest",
  ])
    assert.equal(preflight(s, { ...root, [field]: null }, 125).fixture, null);
});
