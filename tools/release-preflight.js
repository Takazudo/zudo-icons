// Read-only snapshot checks. No API client, built-in authority or write path.
import assert from "node:assert/strict";
import { createHash, verify } from "node:crypto";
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
function completed(item) {
  assert.equal(item.status, "completed");
  assert.equal(item.conclusion, "success");
  assert(Date.parse(item.started_at) <= Date.parse(item.completed_at));
}

// Separate, short-lived operator assertion. These are local policy fields,
// not claims about fields returned by GitHub's environment API.
export function policyBytes({ pin, payload, policy }) {
  const {
    issued,
    expires,
    challenge,
    actor,
    reviewer,
    environmentId,
    operationRunId,
    operationWorkflow,
    jobId,
    noBypass,
    issuerStatus,
    reviewerStatus,
    publisherStatus,
  } = policy;
  return Buffer.from(
    JSON.stringify([
      "offline-publish-review/v1",
      hash(payload),
      pin.issuer,
      pin.key,
      pin.recipients.reviewer,
      pin.recipients.publisher,
      issued,
      expires,
      challenge,
      actor,
      reviewer,
      environmentId,
      operationRunId,
      operationWorkflow,
      jobId,
      noBypass,
      issuerStatus,
      reviewerStatus,
      publisherStatus,
    ]),
  );
}

function inspect(snapshot, root, now) {
  const {
    pin,
    evidence,
    payload,
    signature,
    spki,
    policy,
    policySignature,
    job,
    environment,
    policies,
    operationRun,
    approvals,
  } = snapshot;
  // An independent verifier supplies the trust anchor and fresh challenge.
  assert.equal(root.key.type, "public");
  assert.equal(root.key.asymmetricKeyType, "ed25519");
  const fingerprint = hash(root.key.export({ type: "spki", format: "der" }));
  assert.equal(fingerprint, root.fingerprint);
  assert.notEqual(fingerprint, pin.key);
  assert(verify(null, policyBytes(snapshot), root.key, policySignature));
  assert(
    id(policy.issued) <= id(now) &&
      now < id(policy.expires) &&
      policy.expires - policy.issued <= 300,
  );
  assert.equal(policy.challenge, root.challenge);
  assert.equal(policy.challenge, pin.nonce);
  assert.equal(policy.noBypass, true);
  for (const status of [
    policy.issuerStatus,
    policy.reviewerStatus,
    policy.publisherStatus,
  ])
    assert.equal(status, "active");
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
  assert.equal(job.id, id(policy.jobId));
  assert.equal(job.name, "icon-contract");
  assert.equal(job.run_id, run.id);
  assert.equal(job.head_sha, run.head_sha);
  assert.equal(job.run_attempt, 1);
  completed(job);
  const steps = [
    "Run npm test",
    "Verify offline stable-format rehearsal (no release)",
  ].map((name) => only(job.steps.filter((s) => s.name === name)));
  steps.forEach(completed);
  assert(id(steps[0].number) < id(steps[1].number));
  assert.equal(artifact.size_in_bytes, evidence.archive.length);
  assert(Date.parse(artifact.expires_at) > now * 1000);
  assert.equal(artifact.workflow_run.repository_id, run.repository.id);
  assert.equal(artifact.workflow_run.head_repository_id, run.repository.id);
  assert.equal(artifact.workflow_run.head_branch, "main");

  // Environment approval belongs to a distinct operation run, never to CI.
  assert.equal(operationRun.id, id(policy.operationRunId));
  assert.notEqual(operationRun.id, run.id);
  assert.equal(operationRun.status, "in_progress");
  assert.equal(operationRun.conclusion, null);
  assert.equal(operationRun.event, "workflow_dispatch");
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
  assert.equal(hash(snapshot.operationBytes), policy.operationWorkflow);
  assert.equal(policy.operationWorkflow, root.operationDigest);
  assert.equal(operationRun.actor.id, id(policy.actor));
  assert.equal(operationRun.triggering_actor.id, policy.actor);
  assert.notEqual(policy.actor, id(policy.reviewer));
  assert.equal(environment.id, id(policy.environmentId));
  assert.equal(environment.name, "production");
  assert.equal(
    environment.deployment_branch_policy.custom_branch_policies,
    true,
  );
  assert.equal(environment.deployment_branch_policy.protected_branches, false);
  assert.equal(policies.total_count, 1);
  const branch = only(policies.branch_policies);
  assert.equal(branch.type, "branch");
  assert.equal(branch.name, "main");
  const rule = only(
    environment.protection_rules.filter((r) => r.type === "required_reviewers"),
  );
  assert.equal(rule.prevent_self_review, true);
  const reviewer = only(rule.reviewers);
  assert.equal(reviewer.type, "User");
  assert.equal(reviewer.reviewer.id, policy.reviewer);
  assert.equal(snapshot.approvalRunId, operationRun.id);
  const approval = only(approvals);
  assert.equal(approval.state, "approved");
  assert.equal(approval.user.id, policy.reviewer);
  const approved = only(approval.environments);
  assert.equal(approved.id, environment.id);
  assert.equal(approved.name, environment.name);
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
