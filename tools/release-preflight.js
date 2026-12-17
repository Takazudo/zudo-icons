// Read-only snapshot checks. No API client, built-in authority or write path.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { verifyReceipt } from "./receipt.js";
import { attempt } from "./attempt-ledger.js";

const hash = (b) => createHash("sha256").update(b).digest("hex");
const id = (n) => {
  assert(Number.isSafeInteger(n) && n > 0);
  return n;
};
function only(rows) {
  assert(Array.isArray(rows) && rows.length === 1);
  return rows[0];
}
// GitHub emits UTC seconds or milliseconds. Reject normalization and truncation.
function utc(value) {
  assert(
    typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value),
  );
  const time = Date.parse(value);
  assert.equal(
    new Date(time).toISOString(),
    value.length === 20 ? value.slice(0, -1) + ".000Z" : value,
  );
  return time;
}
function completed(item, lower, upper) {
  assert.equal(item.status, "completed");
  assert.equal(item.conclusion, "success");
  const start = utc(item.started_at),
    end = utc(item.completed_at);
  assert(lower <= start && start <= end && end <= upper);
  return end;
}

function chronology(run, job, artifact, now, maxAgeSeconds) {
  const clock = id(now) * 1000;
  assert(Number.isSafeInteger(clock));
  const created = utc(run.created_at),
    start = utc(run.run_started_at),
    end = utc(run.updated_at);
  assert(created <= start && start <= end && end <= clock);
  const ageLimit = id(maxAgeSeconds) * 1000;
  assert(Number.isSafeInteger(ageLimit) && clock - created <= ageLimit);
  const jobEnd = completed(job, start, end);
  let last = utc(job.started_at),
    number = 0;
  for (const step of job.steps) {
    assert(id(step.number) > number);
    number = step.number;
    last = completed(step, last, jobEnd);
  }
  const check = only(job.steps.filter((s) => s.name === "Run npm test"));
  const rehearsal = only(
    job.steps.filter(
      (s) => s.name === "Verify offline stable-format rehearsal (no release)",
    ),
  );
  assert(check.number < rehearsal.number);
  const uploaded = utc(artifact.created_at);
  assert(utc(rehearsal.completed_at) <= uploaded && uploaded <= jobEnd);
  assert(utc(artifact.expires_at) > clock);
}

// Trusted collector inputs are separate from the candidate. The CI event
// links the operation to the independently fetched successful push run.
function inspect(snapshot, root, now) {
  const {
    pin,
    evidence,
    payload,
    signature,
    spki,
    job,
    operationRun,
    trigger,
  } = snapshot;
  assert(
    id(root.observedAt) <= id(now) &&
      now < id(root.expires) &&
      root.expires - root.observedAt <= 300,
  );
  assert(evidence.issued <= root.observedAt);
  assert.equal(pin.nonce, root.challenge);
  assert.equal(pin.key, root.receiptKey);
  assert.equal(pin.issuer, root.issuer);
  assert.deepEqual(pin.recipients, root.recipients);
  for (const role of ["issuer", "reviewer", "publisher"])
    assert.equal(root.status[role], "active");
  const protection = snapshot.protection;
  assert.equal(protection.required_status_checks.strict, true);
  assert.equal(protection.enforce_admins.enabled, true);
  assert.equal(protection.allow_force_pushes.enabled, false);
  assert.equal(protection.allow_deletions.enabled, false);
  assert.equal(
    protection.required_pull_request_reviews.required_approving_review_count,
    0,
  );
  assert.equal(
    only(
      protection.required_status_checks.checks.filter(
        (x) => x.context === "icon-contract",
      ),
    ).app_id,
    15368,
  );
  assert.equal(root.tagRetention, true);
  assert.equal(root.claimRetention, true);
  verifyReceipt(pin, evidence, now, payload, signature, spki);
  const { run, artifact } = evidence;
  const checks = evidence.main.protection.required_status_checks;
  assert.equal(checks.enforcement_level, "everyone");
  const required = only(
    checks.checks.filter((x) => x.context === "icon-contract"),
  );
  assert.equal(required.app_id, 15368);
  assert.equal(run.id, root.currentRunId);
  assert.equal(pin.sha, root.mainSha);
  assert.equal(pin.tree, root.mainTree);
  assert.equal(pin.workflow, root.contractDigest);
  assert.equal(run.head_repository.id, run.repository.id);
  assert.equal(job.id, id(root.jobId));
  assert.equal(job.name, "icon-contract");
  assert.equal(job.run_id, run.id);
  assert.equal(job.head_sha, run.head_sha);
  assert.equal(job.run_attempt, 1);
  chronology(run, job, artifact, now, root.maxRunAgeSeconds);
  assert(utc(job.completed_at) <= evidence.issued * 1000);

  assert.equal(artifact.size_in_bytes, evidence.archive.length);
  assert.equal(artifact.workflow_run.repository_id, run.repository.id);
  assert.equal(artifact.workflow_run.head_repository_id, run.repository.id);
  assert.equal(artifact.workflow_run.head_branch, "main");

  assert.equal(trigger.action, "completed");
  for (const repository of [
    trigger.repository,
    trigger.workflow_run.repository,
    trigger.workflow_run.head_repository,
  ]) {
    assert.equal(repository.id, run.repository.id);
    assert.equal(repository.full_name, run.repository.full_name);
  }
  assert.equal(trigger.workflow_run.path, run.path);
  assert.equal(trigger.workflow_run.head_commit.id, pin.sha);
  assert.equal(trigger.workflow_run.head_commit.tree_id, pin.tree);
  for (const field of [
    "id",
    "head_sha",
    "head_branch",
    "event",
    "workflow_id",
    "run_attempt",
    "status",
    "conclusion",
  ])
    assert.equal(trigger.workflow_run[field], run[field]);
  assert.equal(trigger.repository.id, run.repository.id);
  assert.equal(operationRun.id, id(root.operationRunId));
  assert(utc(run.updated_at) <= utc(operationRun.created_at));
  assert(utc(operationRun.created_at) <= utc(operationRun.run_started_at));
  assert(utc(operationRun.run_started_at) <= root.observedAt * 1000);
  assert.notEqual(operationRun.id, run.id);
  assert.equal(operationRun.status, "in_progress");
  assert.equal(operationRun.conclusion, null);
  assert.equal(operationRun.event, "workflow_run");
  assert.equal(operationRun.run_attempt, 1);
  assert.equal(operationRun.head_branch, "main");
  assert.equal(operationRun.head_sha, pin.sha);
  assert.equal(operationRun.repository.id, run.repository.id);
  assert.equal(operationRun.head_repository.id, run.repository.id);
  assert.equal(operationRun.workflow_id, id(root.operationWorkflowId));
  assert.equal(operationRun.path, root.operationPath);
  assert(/^\.github\/workflows\/[\w-]+\.ya?ml$/.test(operationRun.path));
  assert(
    Buffer.isBuffer(snapshot.operationBytes) && snapshot.operationBytes.length,
  );
  assert.equal(hash(snapshot.operationBytes), root.operationDigest);
  return attempt({
    operation: "publish",
    source: pin.sha,
    runId: operationRun.id,
    artifactId: artifact.id,
    receiptDigest: hash(payload),
  });
}

export function preflight(snapshot, root, now) {
  try {
    return { decision: "HOLD", fixture: inspect(snapshot, root, now) };
  } catch {
    return { decision: "HOLD", fixture: null };
  }
}

if (import.meta.main) {
  console.error(
    "HOLD: no operational trust or live evidence source configured",
  );
  process.exitCode = 1;
}
