import test from "node:test";
import assert from "node:assert/strict";
import { createHash, sign } from "node:crypto";
import { fixtureKey, observations, spki } from "./review-fixture.js";
import { statement } from "./receipt.js";
import { preflight } from "./release-preflight.js";

const hash = (b) => createHash("sha256").update(b).digest("hex");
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
    observedAt: now - 30,
    expires: now + 60,
    receiptKey: pin.key,
    issuer: pin.issuer,
    recipients: { ...pin.recipients },
    status: { issuer: "active", reviewer: "active", publisher: "active" },
    tagRetention: true,
    claimRetention: true,
    operationRunId: 9,
    jobId: 10,
    maxRunAgeSeconds: 1800,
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

  const snapshot = {
    pin,
    evidence,
    spki,
    payload,
    signature: sign(null, payload, fixtureKey()),
    operationBytes,
    protection: {
      required_status_checks: {
        strict: true,
        checks: [{ context: "icon-contract", app_id: 15368 }],
      },
      enforce_admins: { enabled: true },
      allow_force_pushes: { enabled: false },
      allow_deletions: { enabled: false },
      required_pull_request_reviews: { required_approving_review_count: 0 },
    },
    trigger: {
      action: "completed",
      workflow_run: structuredClone({
        ...run,
        head_commit: { id: pin.sha, tree_id: pin.tree },
      }),
      repository: run.repository,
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
      event: "workflow_run",
      created_at: "2026-06-12T11:55:05Z",
      run_started_at: "2026-06-12T11:55:06Z",
      status: "in_progress",
      conclusion: null,
      workflow_id: 7,
      path: root.operationPath,
    },
  };
  return [snapshot, root];
}

test("even complete fixtures hold, with a canonical nonsecret slot", () => {
  const result = preflight(...sample(), now);
  assert.equal(result.decision, "HOLD");
  assert.equal(
    result.fixture.ref,
    "refs/tags/zudo-icons-attempt/0.1.0/publish",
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
  protection: null,
  "protection.enforce_admins.enabled": false,
  "protection.allow_deletions.enabled": true,
  "protection.allow_force_pushes.enabled": true,
  "protection.required_status_checks.strict": false,
  "protection.required_status_checks.checks": [],
  "protection.required_pull_request_reviews": null,
  trigger: null,
  "trigger.action": "requested",
  "trigger.workflow_run.head_repository.id": 4,
  "trigger.workflow_run.repository.full_name": "other/repo",
  "trigger.workflow_run.head_commit.tree_id": "bad",
  "trigger.workflow_run.path": "other",
  "trigger.workflow_run.id": 42,
  "trigger.workflow_run.conclusion": "failure",
  "trigger.workflow_run.run_attempt": 2,
  "trigger.repository.id": 1,
  "operationRun.event": "workflow_dispatch",
  "operationRun.created_at": "2026-06-12T11:54:00Z",
  "operationRun.id": 42,
  "operationRun.head_branch": "other",
  "operationRun.run_attempt": 2,
  operationBytes: Buffer.from("wrong"),

  signature: Buffer.alloc(64),
})) {
  test("hold on " + path, () => {
    const [s, root] = sample();
    const parts = path.split("."),
      field = parts.pop();
    parts.reduce((o, k) => o[k], s)[field] = value;
    assert.equal(preflight(s, root, now).fixture, null);
  });
}
test("reject absent trusted state and stale receipts", () => {
  const [s, root] = sample();
  assert.equal(preflight(s, root, now + 120).fixture, null);
  for (const field of Object.keys(root))
    assert.equal(
      preflight(s, { ...root, [field]: null }, now).fixture,
      null,
      field,
    );
  for (const role of Object.keys(root.status))
    assert.equal(
      preflight(
        s,
        { ...root, status: { ...root.status, [role]: "revoked" } },
        now,
      ).fixture,
      null,
    );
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
