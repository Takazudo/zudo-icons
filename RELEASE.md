# Private seed rehearsal

I03 provides Linux rehearsal only. Stable admission, manual dispatch, tag creation,
draft creation, registry writes and OIDC are unavailable. No input or environment
variable enables them. The seed receipt grants no authority for a release.

## Run locally

For this historical rehearsal only, use a separate clean checkout of `15d970815745c5f417cd2661851306458f8fb574`. The current [full catalog checks](docs/package.md) produce a private candidate that cannot serve as a seed receipt. Use the historical checkout with the root Node and Python version pins and npm 11.9.0.
Codex `$l-make-release` and Claude `/l-make-release` follow these same steps.

```sh
npm ci --ignore-scripts
npm exec -- playwright install chromium --only-shell
npm test
npm publish ./evidence/seed.tgz --offline --ignore-scripts --dry-run --tag latest --access public --json > evidence/dry-run.json
python3 -B tools/test_release.py
python3 -B tools/release.py
```

The existing Icon contracts workflow runs these checks on PRs and main pushes
with contents read permission. Inspect the successful **Rehearse private seed
offline** step and the icon-evidence artifact. The PR checkout can be a merge
commit. The receipt records the actual checkout SHA, repository, package,
version, pinned tarball SHA-256, SHA-512 integrity and hashes of the pack,
installed imports, browser and npm dry-run reports. The package tests pack twice
and run consumers outside the checkout. The validator checks all 150 seed cells
and their JS, declaration and SVG files. Reports alone cannot prove execution,
independent review or provenance.

## I08 owner-only activation requirements

A separate reviewed implementation and explicit owner authorization are required.
Keep every write unavailable if evidence is missing, ambiguous or inaccessible.

1. Require independently reviewed I06 promotion decisions for each of 240 IDs
   across ten families. Bind them to the exact accepted tree and artifact.
   Reject missing, extra, duplicate, empty or unapproved members. Verify JS,
   declarations and SVG parity, the allowlist, exact package repository URL,
   version, bilingual notes and clean installed consumer and pack reports.
2. Recheck live main, tested SHA and tree, repository ID, workflow path and
   revision, run ID, first attempt, dispatch event, authorized actor and
   triggering actor. Verify exact successful executed test and dry-run steps,
   a unique immutable artifact and its digest, and every report digest.
   Use those same bytes throughout. Reject stale or substituted evidence.
3. Before any privileged job, prove production already exists with main-only
   restrictions, independent required review, no self-review or bypass,
   immutable tags and protected main. Verify the actual approval for the
   exact candidate and operation. A typed confirmation proves no review.
4. Separate read-only admission, create-only tag, bilingual draft and reviewed
   publication. Reconcile existing refs and drafts without moving or overwriting
   them. Require a trusted immutable draft-verification receipt tied to the
   draft identity, body, tag, source and artifact. Block if freshness or
   independent approval cannot be proved. Never give publication contents write.
5. Verify npm trusted publisher identity for this repository, exact workflow,
   production environment and publish-only scope. Only publication may request
   OIDC. No secret fallback or local bootstrap. Owner resolves first-use trust.
6. Record attempts durably before publishing. On timeout, missing readback or
   unknown outcome, freeze writes and reconcile the original run and registry
   with the owner. A 404 alone cannot authorize retry. Never blindly republish.
   Verify exact version, latest, repository metadata, downloaded bytes and
   integrity, and cryptographically verify signed provenance subject digest,
   issuer, workflow identity, source repository and SHA. Require a clean
   install and independent sign-off before finalizing. Block conflicting state.

## Offline 0.1.0 format rehearsal

Use a clean current checkout with the pinned Linux tools. Run the following
after npm ci and Chromium setup. Keep the same npm cache for the offline install.

```sh
npm test
python3 -B tools/test_release_admission.py
python3 -B tools/rehearse_release.py --version 0.1.0
```

This preserves the default private archive. Two fresh temporary packs differ
from the pinned I06 contents only in README.md and package.json. Verify the
public-format digest, all paths, npm offline dry-run and installed consumers.
The temporary packs are deleted. Review notes/0.1.0.md and the local reports
under the printed `evidence/rehearsal/attempt-*/` directory. Accept only
a successful exit and a receipt.json whose attempt matches that directory.
Never use an older receipt or a top-level receipt. Failed attempts leave no
success receipt in their directory. Earlier reports remain untouched.
The read-only icon-contract job runs this same sequence without uploading
the nested rehearsal reports. Compare its source tree and
report hashes with an independent clean run. These unsigned local results
grant no release authority. The simulated recovery classifications always
require independent registry inspection after any attempted publication.

The workbench uses Preact 10.27.3 for [GHSA-36hm-qxxp-pg3m](https://github.com/advisories/GHSA-36hm-qxxp-pg3m).
The historical seed checkout retains its original dependency graph. Keep that
job isolated and read-only. Recheck the active lock with npm audit.

## Offline draft receipt contract

Run `node --test tools/receipt.test.js` on Node 24.19.0. This exercise uses
the published [RFC 8032 test vector 1](https://www.rfc-editor.org/rfc/rfc8032#section-7.1)
and synthetic snapshots. Anyone can sign with that vector. No operational
issuer, key, signer, provider client or authorization is configured. Never
accept this test domain or key for a real release.

`tools/receipt.js` reconstructs a fixed-order UTF-8 statement from separately
supplied policy pins and observed fields. The fixture signs those exact bytes
using Ed25519. The record is the 64-byte detached signature followed by the
statement. Verify with a separately obtained DER SPKI whose SHA-256 matches
the issuer pin. Reconstruct every byte from independent readback. Reject any
difference, unknown outcome or time outside the signed interval (Unix seconds,
maximum 15 minutes in this exercise). Never derive pins from a supplied receipt.
`recordOnce` uses exclusive creation and syncs both file and parent directory
in a trusted local directory. Existing, partial and uncertain attempts block
reuse, even with a fresh nonce. Verification can be repeated for inspection.
Local storage cannot establish global uniqueness or prevent deletion.

### Required before any future activation

- [ ] Complete gallery acceptance, rights review, independent code and art
  review, explicit operator authorization and first-use publisher resolution.
  Require a separately approved issuer, key fingerprint, rotation and revocation
  procedure, fresh independent challenge and append-only shared attempt ledger.
- [ ] Independently fetch protected main and its Git commit tree. Check the
  reviewed workflow bytes at that SHA, repository ID, and successful first
  push attempt of [the workflow run](https://docs.github.com/en/rest/actions/workflow-runs).
  Verify executed jobs and steps, including the installed checks and offline
  dry-run. Separately verify the release operation, exact workflow identity,
  both actors and actual independent production approval. Never infer approval
  from successful CI.
- [ ] Resolve a unique unexpired [Actions artifact](https://docs.github.com/en/rest/actions/artifacts)
  by ID under that run. Verify its archive digest, safe inventory and all inner
  bytes against independently approved pack and report hashes. The offline
  helper compares supplied byte buffers. It cannot prove their origin or ZIP
  membership. Today's JSON upload lacks the stable pack and nested reports.
  Missing or inaccessible bytes block activation.
- [ ] Require immutable tag protection and independent readback of the
  [Git ref](https://docs.github.com/en/rest/git/refs) and annotated tag object
  pointing directly to the accepted main SHA. Check the exact
  [draft by ID](https://docs.github.com/en/rest/releases/releases), title,
  target SHA, tag, draft flags, empty assets and exact bilingual notes bytes.
  Recheck immediately before each operation. Never overwrite or retag.
- [ ] Persist the attempt before any write. Freeze on timeout, 404 after an
  attempt, stale evidence, lost state or conflict. Independently reconcile
  [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/),
  exact version, latest, downloaded SHA-512 integrity, verified signed
  provenance and clean public installation before finalization. This receipt
  cannot stand in for registry provenance or a live approval.

## Encrypted handoff exercise

Run `python3 -B tools/test_handoff.py` and the full offline format rehearsal
above. Linux fixtures require matching CLI and library version strings for
`/usr/bin/openssl` (Ubuntu 24.04 3.0.13 or Debian 13 3.5.7). Revalidate new
versions explicitly. This checks versions and exercised behavior, not binary
provenance or distribution security patch levels.

Before recording success the rehearsal packages the exact temporary
candidate.tgz, four reports, pending receipt.json and notes/0.1.0.md.
The eighth entry, manifest.json, lists the seven inputs with byte lengths,
SHA-256 hashes and role-bound certificate and public key fingerprints.
The ZIP is stored without compression, with fixed names, timestamps and order.
Only the exact locally reconstructed encoding is accepted. No untrusted paths
are extracted. The 16 MiB total input cap is specific to this exercise.

[OpenSSL CMS](https://docs.openssl.org/3.0/man1/openssl-cms/) encrypts in
binary DER AuthEnvelopedData form with AES-256-GCM and RSA-OAEP using SHA-256
and MGF1-SHA256. The two fixture roles independently decrypt the same DER.
The whole-envelope digest also covers recipient metadata. The rehearsal
compares that digest locally and discards all output on provider error.
It authorizes no transfer. Fresh short-lived self-signed fixture certificates
and private keys exist only under a private temporary directory. The ZIP and
ciphertext stay in memory. Temporary files are removed on normal exit or
handled errors. Use disposable workers and discard interrupted workspaces.
Keep the established upload limited to top-level JSON. Never upload the
temporary pack, fixture directory, nested reports or encrypted bundle.

### Separate operator prerequisites

Obtain independent approval for a managed encryption service and a reviewed,
integrity-pinned toolchain. Enroll distinct reviewer and publisher custodians.
Verify identity, certificate chain, validity, usage, revocation, rotation and
separate private key custody out of band. Approve both certificate and SPKI
pins independently of the sender. Require a signed binding of the exact
envelope digest, recipients, manifest, source and fresh run to a trusted issuer.
CMS encryption alone does not authenticate the sender. Require access controls,
expiry, durable audit and independent download and readback from the approved
private channel. The local exercise has no remote channel or operational trust.

### Signed envelope boundary (fixtures only)

The v2 offline draft review statement binds the SHA-256 of the **exact DER**
and canonical manifest alongside the stable package digest and integrity,
reports, notes, source and workflow. Reviewer and publisher certificate and
SPKI hashes are ordered by role. Refuse v1 signatures, swapped roles, reused
fingerprints and any signer status other than explicitly active. Each fresh
encryption uses randomness and needs its own signature.

The offline rehearsal signs a detached statement after sealing. Before each
decryption, a fresh Node process reconstructs the statement from the expected
files and observed envelope. Only the fixture signature crosses back over
the local pipe. The inner receipt stays unsigned and cannot refer to the
outer envelope. Both recovered bundles must match the expected bytes.
Run the receipt and handoff tests above. The provider test checks the OAEP
digest and MGF1 digest separately for each recipient.

This simulates the boundary using one machine and the public RFC test key.
The GitHub review, tag, draft, artifact, challenge, signer status and clock
are synthetic. The rehearsal reads actual local candidate and workflow bytes.
No live status or independently trusted custody is inferred. An operator must
obtain current signer status and independently pinned identity, recipients,
attempt and digests from approved sources, verify a detached signature before
decryption, and stop on unavailable or revoked trust. Keep all previous
authorization, private readback and durable attempt requirements.

## Offline preflight and attempt exclusion

Run `node --test tools/release-preflight.test.js tools/attempt-ledger.test.js`.
Direct execution of `node tools/release-preflight.js` must exit nonzero with
HOLD. No live collector or remote writer exists. Even a complete test snapshot
returns HOLD with a proposed fixture record. Missing or conflicting evidence
returns HOLD without a record. Neither result permits a release.

### Evidence boundary

The caller must supply a trusted clock, fresh challenge, independently
approved current pins and complete readbacks. Never bootstrap these from
the input being checked. The tests simulate the following GitHub REST reads
under the exact repository, using documented response fields.

- Read `branches/main`, `git/commits/{sha}` and both workflow files at that
  revision. Recheck actual protection, the required check and Actions app.
  Resolve the current push run for this workflow and SHA independently.
  Use `actions/runs/{run_id}`, its attempt 1 jobs and artifact metadata.
  Require successful execution of both test and rehearsal steps. Verify the
  artifact bytes separately as described above. No archive download or
  validation of ZIP membership is performed by this snapshot layer.
- Read the separate approved operation run, production environment and
  `environments/production/deployment-branch-policies`. Require an exact
  main branch rule, independent required review and self-review prevention.
  This narrow model supports one user reviewer. Reject team or ambiguous
  approvals. Fetch `actions/runs/{run_id}/approvals` on that operation run.
  Preserve the requested run ID as local context (`approvalRunId`). The
  returned array alone cannot establish that association.
- The second Ed25519 policy signature binds the receipt digest, operation,
  challenge, actor, reviewer, environment, job, issuer and recipient status.
  Its five-minute maximum lifetime is an offline test policy. The independent
  authority and its fingerprint must come from outside the snapshot.
  Status and no-bypass evidence are local signed requirements. Do not infer
  them from approval history. Require independent non-revocation checks,
  protected deployments, no administrator bypass and verified operation
  authorization. Reject expired or unavailable evidence. No operational
  issuer, environment or deployment configuration is installed here.

Supply the original DER SPKI bytes for both the authority (`root.key`) and
receipt signer. The verifier requires an exact Ed25519 DER round trip and
compares parsed public keys to enforce distinct roles. Set the maximum run
age in trusted policy (`root.maxRunAgeSeconds`, measured from creation).
The test value of 1,800 seconds is illustrative. Pass a trusted integer Unix
clock in seconds. Accept only UTC timestamps with Z and whole seconds or
three fractional digits. Use the completed run's `run_started_at` and
`updated_at` as outer bounds, and require successful, nonoverlapping steps
in increasing number order within the job. Equal boundaries allow GitHub's
second-resolution timestamps. Artifact creation must follow rehearsal completion
within the job and expiration must be strictly later than the trusted clock.

### Attempt records

Each fixed package, version and operation has one slot. Canonical UTF-8 JSON
with a final LF records only public identifiers and a receipt digest. Changing
run, artifact or source never makes another slot. A local test alone creates
temporary bare Git repositories and atomically creates refs pointing to blobs
with an expected zero old object ID. A fresh Git process reads back the bytes.
Only an explicit successful create and identical readback win the simulation.
Treat an existing record, timeout, missing acknowledgement, uncertain previous
attempt or failed readback as a stop. Preserve and reconcile history across
restarts. Never convert a 404 after uncertainty into a fresh attempt.

Before adoption prove the actual service supports the intended namespace,
object type, atomic creation and authoritative readback. Local Git semantics
do not establish hosted support. Provision independently audited, shared
durable storage with restricted creation, immutable update and deletion
protection, no force or administrator bypass and independent retention.
Verify these controls before enabling any workflow. If the provider cannot
enforce them, keep publication blocked. No ref in this exercise is pushed.
