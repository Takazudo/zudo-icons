# Releasing @takazudo/zudo-icons

Every release, starting after 0.1.0, follows one version-aware procedure.
A reviewed manifest under `contract/releases/<version>.json` names the
version and pins the exact public bytes. Nothing in the tools or workflows
names a version. [0.1.0](#history-first-release-010) is kept below as
historical evidence and is verified by its own frozen helpers.

## Roles

- The author prepares the release pull request with notes and manifest.
- The owner's review and merge of that pull request authorizes that one
  version. No dispatch, deployment reviewer or extra signature is used.
- The operator (Moya) owns every external setting: the tag ruleset, npm
  trusted publishing. These settings are standing, not per-release.
- Agents and local shells never push tags, create releases, publish to npm
  or change settings. `publish-icons.yml` performs every remote write.

## How the version is selected

`python3 -B tools/icons_release.py status` prints the release target for the
current tree. The latest manifest is the target when its `candidate` equals
`contract/i06/candidate.sha256`. Otherwise the catalog has changed since the
last release and the target is the unpublished rehearsal version
`0.0.0-rehearsal.0`, which is never prepared or published.
Any change to the candidate bytes counts, including a documentation-only
edit of `tools/package/README.md`, so it reaches npm only with the next
prepared version.

Manifests form one chain: each names its direct predecessor in `previous`.
Versions are plain `MAJOR.MINOR.PATCH` and must increase. A merged manifest
is immutable. A released catalog cannot be prepared again.

| Main push state | publish-icons.yml result |
| --- | --- |
| No manifest pins the catalog | HOLD, no writes |
| Target already on npm with the manifest's integrity | HOLD, no writes |
| Target on npm with other bytes, or only in its history | fails, no writes |
| Main commit did not merge exactly the matching new manifest and notes | HOLD, no writes |
| Standing tag rule changed or main protection does not match | fails, no writes |
| Release tag, attempt marker or release already exists | claim refuses before any write |
| Everything matches | claim, submit, verify and finalize run once |

## 1. Prepare the release pull request

Use Linux x64 with the root `mise.toml` pins (Node 24.19.0, Python 3.12.14
and npm 11.9.0) and a writable npm cache. Work on a branch.

1. Write bilingual notes in `notes/<version>.md` with `## English` and
   `## 日本語` sections, following `notes/0.1.0.md`. Commit them.
2. From a clean checkout of that commit run:

   ```sh
   npm ci --ignore-scripts
   npm exec -- playwright install chromium --only-shell
   npm test
   python3 -B tools/rehearse_release.py --prepare <version>
   ```

   The rehearsal packs the public archive twice, checks the npm offline
   dry run and installed consumers, and then creates
   `contract/releases/<version>.json` exclusively. It refuses a version
   that does not follow the latest manifest, an existing manifest, missing
   notes and a catalog that is already prepared.
3. Commit the manifest and open the release pull request. The icon-contract
   check runs `rehearse_release.py --active` and must reproduce every pin.
   A reviewer repeats the rehearsal independently with
   `python3 -B tools/rehearse_release.py --version <version>` on the PR head
   and compares the printed receipt with the manifest.

Use the `/l-make-release` (Claude) or `$l-make-release` (Codex) skill for
these local steps. It stops before any remote operation.

## 2. Standing external settings (initial setup or actual drift only)

- npm Trusted Publisher: `Takazudo/zudo-icons`, `publish-icons.yml`, no
  environment, direct publish enabled, no separate dist-tag permission.
  The workflow obtains its expiring OIDC credential in **submit**. No login,
  repository variable or manually refreshed receipt is needed for a routine release.
- Keep the existing version-specific rulesets unchanged. The active generic
  repository tag ruleset includes exactly `refs/tags/v*` and
  `refs/tags/zudo-icons-attempt/**/*`, has no excludes or bypass actors,
  and restricts updates and deletions but not creations.
- With admin access validate any intentionally changed ruleset using the
  GitHub API, including the bypass list. In a separate reviewed maintenance PR
  update `contract/release-tag-policy.json` with its exact numeric ID and the
  verbatim UTC `updated_at` response. CI checks the pinned revision and
  rule shape: its read-only token may not expose bypass actor details.
  Changes fail closed until the reviewed pin matches. Never refresh a pin
  automatically from live data. Do not add a release manifest to that PR.

## 3. Merge and publish

Use a regular merge commit for the reviewed release PR. The resulting
main commit must add exactly two files: the new matching manifest and its
notes relative to the first parent. CI also checks that GitHub records the
exact merge SHA and PR head on a release PR merged by the Takazudo GitHub
account (including its authenticated CLI; no separate browser step). The
owner identity is a separate release-intent check, not a substitute for
protected-main CI. A merge performed by a different account or bot does not
authorize publication; do not delegate the release merge to another actor. A branch
updated by merging main remains eligible as long as its net release diff
is those two files. Squash, rebase, mixed-purpose commits and maintenance-only merges do
not authorize a release. The first successful push run of
Icon contracts on protected main triggers `publish-icons.yml`:

1. **prepare** (read only) rebuilds and rehearses in a fresh runner, binds the
   exact CI run, jobs, steps and `icon-evidence-<sha>` artifact, and checks
   the tag policy, branch protection and that the version is unused,
   newer than every registry version and preceded by `latest`.
2. **claim** (contents write, no OIDC) refuses an existing marker, tag or
   release, then creates the annotated `zudo-icons-attempt/<version>/publish`
   marker, the annotated `v<version>` tag and a bilingual draft release and
   reads them back.
3. **submit** (OIDC only) rebuilds the archive without job credentials, checks
   it against the manifest and publishes it once with provenance under the
   `latest` tag.
4. **verify** (read only) downloads the registry archive, checks `latest`,
   integrity and SHA-256 against the manifest, verifies the signed SLSA
   provenance for this workflow, run and commit, and installs it cleanly.
   Missing version metadata or a 404 on the exact archive/attestation URL
   can be retried with bounded backoff (10-minute polling window, plus the
   in-flight readback). Wrong bytes, unexpected latest, malformed or mismatching
   provenance, and authorization errors stop immediately. Finalize does not poll.
5. **finalize** (contents write, no OIDC) rechecks everything and publishes the
   draft with a single PATCH.

Afterwards record the run, tag objects, release ID, registry integrity and
provenance in the release's tracking issue.

## Recovery

Every job runs only on the first attempt. Never rerun, re-dispatch, remove a
marker or tag, or resubmit. A version whose marker exists is consumed even if
publication did not happen.

- **Stopped before claim.** Nothing was written. Fix the cause. The
  manifest is already immutable on main, so unrelated pushes do not authorize
  publication. If this exact version is still needed, first verify registry and
  GitHub state and review a version-specific one-shot recovery workflow that
  binds the original release PR merge and independently verified evidence.
- **Stopped after claim but before submit.** The version is consumed. Leave
  the marker, tag and draft in place, confirm with the registry that nothing
  was published, and prepare the next patch version for the same catalog
  with `rehearse_release.py --prepare <next> --consumed <version>`. Record
  why the version was consumed in the release pull request, and include the
  registry readback showing it is absent from npm: the offline rehearsal
  cannot check publication. At publication, registration requires every
  skipped ancestor to be absent from npm and to carry its attempt marker,
  requires `latest` to equal the newest published ancestor, and refuses
  a manifest whose private `candidate` equals that ancestor's, so a
  published catalog is never repacked under a new version.
- **Submit rejected by npm.** An OIDC exchange or authorization error is a
  reason to check the standing trusted publisher for drift. Do not substitute
  an npm token or retry this version. Check the registry and attempt state
  before deciding whether the release was consumed.
- **Submit or verify uncertain (including propagation timeout).** Freeze. Registry propagation can delay
  readback, and a 404 alone never proves absence. Inspect the original run
  and the registry independently. If npm holds exactly the manifest bytes
  with valid provenance, reconcile the draft with a reviewed, version-specific
  one-shot workflow following the 0.1.0 precedent (`recover-010.yml`).
- **Finalize uncertain.** Check the release by ID and tag. GitHub offers no
  atomic compare-and-publish, so never edit the draft concurrently.

## Offline verification

These checks need no credentials and perform no remote writes. The
icon-contract job runs them on every pull request and main push.

```sh
npm test
python3 -B tools/test_icons_release.py
python3 -B tools/test_release_ci.py
python3 -B tools/rehearse_release.py --active
python3 -B tools/icons_release.py proof
env -i PATH="$PATH" HOME="$HOME" python3 -B tools/icons_release.py rebuild
python3 -B tools/icons_release.py compare
python3 -B tools/icons_release.py consumer
```

`tools/test_icons_release.py` exercises a hypothetical 0.2.0 manifest chain,
release intent, the generic tag ruleset, duplicate and conflicting
registry versions, claim readback, single finalization and provenance
claims. It also checks that the 0.1.0 manifest matches the frozen pins.

## History: first release 0.1.0

0.1.0 was published by run 50047227668 from `e4e09ef851369bb9e52cc410842ae7f2502baf0d`
with archive SHA-256 `81c2ba3b734fe3df4af3cf8c8486ef120b09cb3405d882ae46e88deb06c3c5f6`.
Draft 486305941 was finalized by `recover-010.yml` after registry
propagation. Its tags `v0.1.0`, `zudo-icons-attempt/0.1.0/publish` and
`zudo-icons-attempt/0.1.0/finalize` stay retained by rulesets 29795651 and

29806205. `contract/releases/0.1.0.json` records the published bytes.

`tools/release_ci.py` and `tools/registry_proof.py` remain byte-identical to
the published verifier because `tools/recover_010.py` compares them with the
original checkout. Do not edit them; extend `tools/icons_release.py` and
`tools/icons_registry.py` instead.

The sections below are the original 0.1.0 and private-seed records, kept
unchanged for traceability. They describe one-time states, not the current
procedure.

### Private seed rehearsal

I03 provides Linux rehearsal only. The seed receipt grants no release authority.
The separate 0.1.0 workflow below is automatic and has no manual trigger.

### Run locally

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
offline** step and the legacy-seed artifact. The PR checkout can be a merge
commit. The receipt records the actual checkout SHA, repository, package,
version, pinned tarball SHA-256, SHA-512 integrity and hashes of the pack,
installed imports, browser and npm dry-run reports. The package tests pack twice
and run consumers outside the checkout. The validator checks all 150 seed cells
and their JS, declaration and SVG files. Reports alone cannot prove execution,
independent review or provenance.

### Automatic 0.1.0 path

A successful first push run of Icon contracts on protected main triggers
publish-icons.yml. PRs only rehearse. No setup record means read-only preparation
and skipped writes. Do not set the record until these controls are verified.

1. Preserve classic main PR protection, strict icon-contract from app 15368,
   administrator enforcement and no force pushes or deletion. Create one active
   repository tag ruleset with update and deletion restrictions, no bypass,
   no exclusions and exactly refs/tags/v0.1.0 and
   refs/tags/zudo-icons-attempt/0.1.0/publish. Leave creation possible.
   Read back the numeric ID and updated_at. The workflow verifies the targets,
   restrictions and revision. Reader tokens may omit bypass and classic admin
   details, so verify those with admin access before recording setup.
2. Verify @takazudo/zudo-icons exists publicly with the expected maintainer,
   with 0.1.0 unused. No automatic bootstrap, local credential fallback or
   placeholder. Configure npm trusted publishing for GitHub Actions,
   Takazudo/zudo-icons, publish-icons.yml, publish permission, no environment.
   Reopen the authenticated npm package settings. Record the signed-in
   operator by npm username and the single matching GitHub Actions entry.
   Require direct publish, no separate dist-tag management, no environment,
   pending validation and its displayed UTC deadline. Stop on ambiguous or
   unavailable data. Never infer these fields from public registry metadata.
   This v1 receipt records an operator observation. npm OIDC authorizes the
   submission. First successful use validates the connection.
3. Read these settings immediately before the reviewed merge. Record observed
   when read, then verified after checking the rules and protection. Both
   must be less than an hour old at preparation, claim, submission and
   finalization. The displayed deadline must remain in the future through
   finalization and be within 48 hours of observation. Preserve the original
   pending observation even after publication. Allow time for both main CI
   and all release jobs, including independent verification. Never refresh
   a running attempt. Fields publisher and contract are lowercase
   SHA-256 over the exact workflow files. Pin tree to the reviewed merge
   tree so unrelated pushes cannot use the setup. No token belongs here.

```json
{
  "repository": "Takazudo/zudo-icons",
  "package": "@takazudo/zudo-icons",
  "version": "0.1.0",
  "workflow": "publish-icons.yml",
  "tree": "<reviewed git tree>",
  "publisher": "<sha256>",
  "contract": "<sha256>",
  "npmSettings": {
    "schema": 1,
    "source": "npmjs.com/package-settings",
    "operator": "takazudo",
    "account": "takazudo",
    "provider": "github",
    "package": "@takazudo/zudo-icons",
    "repository": "Takazudo/zudo-icons",
    "workflow": "publish-icons.yml",
    "environment": null,
    "directPublish": true,
    "distTag": false,
    "status": "pending-validation",
    "observed": "<UTC time of authenticated observation>",
    "deadline": "<pending-validation deadline in UTC>"
  },
  "publish": true,
  "adminProtection": true,
  "noBypass": true,
  "rule": 0,
  "rulesUpdated": "<updated_at>",
  "verified": "<UTC ISO timestamp ending in Z>"
}
```

The example is a schema template only. Enter actual values for every field,
using UTC timestamps with seconds and a trailing Z. Keep the input outside
the checkout. From the clean reviewed tree validate and canonicalize it with

```sh
python3 -B tools/release_ci.py receipt < /path/to/observed-setup.json
```

This local command does not authenticate or write settings. Preserve the
canonical output in the operator record and use that exact JSON for
ICONS_010_SETUP before the qualifying push. Both annotated tags bind its
SHA-256 without publishing the observation. Claim, submit and finalize
check the same binding. The read-only registry verifier needs no setup data.

Preparation rebuilds in a fresh runner and compares the digest-only stable.json
from the exact CI artifact, including all four reports. Only JSON is uploaded.
The claim job has contents write and no OIDC. It reserves the version first, creates
the annotated release tag and bilingual draft and verifies draft readback.
Only the same run can consume these outputs. It checks both
immutable tags, reconstructs the archive without job credentials and submits
the pinned bytes with OIDC and provenance. Draft visibility requires push
access, so submit consumes the claim job's verified draft digest. It cannot
observe later draft edits. A read-only verification job downloads the exact
registry tarball, checks latest and 0.1.0, compares SHA-512 integrity, SHA-1
and the pinned SHA-256, and independently rebuilds and installs the bytes.
The full 2,400-cell consumer, TypeScript and browser checks must pass.
npm 11.9.0's Sigstore verifier checks the signed SLSA bundle, transparency
log, issuer and identity. Fulcio extensions and the signed statement must
match the exact workflow, repository, first invocation, commit and archive.

Only then does a separate contents-write job without OIDC re-fetch registry
evidence and both annotated tags. It verifies draft ID, node, bot identity,
revision, exact notes, title, target, flags and empty assets immediately
before a single PATCH. It checks the result by ID and tag. GitHub offers no
documented atomic compare-and-publish. Do not edit the draft concurrently.
On uncertainty stop and reconcile externally. Never rerun, remove markers
or resubmit. A registry read delay can leave a successful npm publication
with an unpublished GitHub draft.

For the qualifying push, confirm the approved PR tree still matches the
proposed merge tree and current main base. Check the retained tag rules and
npm trust directly. An npm registration stub alone establishes neither trust
nor stable publication. Never stage 0.1.0. Record the exact workflow hashes,
tree and current setup readbacks just before the ordinary reviewed merge.
The first successful main CI completion starts the chain. Setting a variable
after the event does not replay it. No runtime approval or dispatch is used.

### I08 activation requirements

The owner has authorized 0.1.0. A reviewed live implementation remains required.
Keep every write unavailable if evidence is missing, ambiguous or inaccessible.

1. Require independently reviewed I06 promotion decisions for each of 240 IDs
   across ten families. Bind them to the exact accepted tree and artifact.
   Reject missing, extra, duplicate, empty or unapproved members. Verify JS,
   declarations and SVG parity, the allowlist, exact package repository URL,
   version, bilingual notes and clean installed consumer and pack reports.
2. Recheck live main, tested SHA and tree, repository ID, workflow path and
   revision, run ID, first attempt, completed workflow_run event and
   linked main push. Verify exact successful executed test and dry-run steps,
   a unique immutable artifact and its digest, and every report digest.
   Use those same bytes throughout. Reject stale or substituted evidence.
3. Standing owner authorization covers the requested 0.1.0 release once all
   objective checks pass. No human dispatch, deployment reviewer, manual
   signature or additional account is required. Keep ordinary protected PRs,
   strict icon-contract, administrator enforcement and immutable tags.
4. Separate read-only admission, create-only tag, bilingual draft and reviewed
   publication. Reconcile existing refs and drafts without moving or overwriting
   them. Require a trusted immutable draft-verification receipt tied to the
   draft identity, body, tag, source and artifact. Block if freshness or
   the exact binding cannot be proved. Never give publication contents write.
5. Verify npm trusted publisher identity for this repository, exact workflow,
   publish-only scope. Only publication may request
   OIDC. No secret fallback or local bootstrap. Owner resolves first-use trust.
6. Record attempts durably before publishing. On timeout, missing readback or
   unknown outcome, freeze writes and reconcile the original run and registry
   with the owner. A 404 alone cannot authorize retry. Never blindly republish.
   Verify exact version, latest, repository metadata, downloaded bytes and
   integrity, and cryptographically verify signed provenance subject digest,
   issuer, workflow identity, source repository and SHA. Require a clean
   install and verified provenance before finalizing. Block conflicting state.

### Offline 0.1.0 format rehearsal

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

### Offline draft receipt contract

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

#### Required before any future activation

- [ ] Complete gallery acceptance, rights review, independent code and art
      review, first-use publisher resolution and durable attempt retention.
- [ ] Independently fetch protected main and its Git commit tree. Check the
      reviewed workflow bytes at that SHA, repository ID, and successful first
      push attempt of [the workflow run](https://docs.github.com/en/rest/actions/workflow-runs).
      Verify executed jobs and steps, including the installed checks and offline
      dry-run. Separately verify the release operation, exact workflow identity,
      first attempt and exact triggering CI run.
- [ ] Resolve a unique unexpired [Actions artifact](https://docs.github.com/en/rest/actions/artifacts)
      by ID under that run. Verify its archive digest, safe inventory and all inner
      bytes against independently approved pack and report hashes. The offline
      helper compares supplied byte buffers. It cannot prove their origin or ZIP
      membership. The JSON upload includes only hashes for the stable pack and nested reports.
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
      cannot stand in for registry provenance or a successful remote operation.

### Encrypted handoff exercise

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

#### Optional encrypted transport

The two recipient names are test roles only. A private same-run rebuild and
byte comparison avoids a separate transfer, custodian or signature ceremony.
If transporting encrypted evidence, verify pinned certificates, validity,
usage, rotation, revocation, sender identity and the exact envelope binding.
CMS encryption alone does not authenticate the sender. Require access controls,
expiry, durable audit and independent download and readback from the approved
private channel. The local exercise has no remote channel or operational trust.

#### Signed envelope boundary (fixtures only)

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
These fixtures confer no live authority. Preserve private handling and verify
machine identity and content before any transfer.

### Offline preflight and attempt exclusion

Run `node --test tools/release-preflight.test.js tools/attempt-ledger.test.js`.
Direct execution of `node tools/release-preflight.js` must exit nonzero with
HOLD. The offline fixture has no remote writer. Even a complete test snapshot
returns HOLD with a proposed fixture record. Missing or conflicting evidence
returns HOLD without a record. Neither result permits a release.

#### Evidence boundary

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
- Use a completed workflow_run event for the exact main push, preserving
  draft verification before publication. Require a separate first-attempt
  operation run on that SHA with pinned workflow bytes and repository ID.
  Read full classic protection, including strict checks, PR path and disabled
  force pushes and deletes. Missing protection data blocks admission.
- Trusted CI observations expire within five minutes. Bind the exact receipt
  key, issuer and recipient status for the encrypted fixture. No second
  policy signer is required. The fixture stays offline. For live automation
  compare reproducible private candidate bytes against the CI digest and
  revalidate the annotated v0.1.0 tag and draft immediately before publishing.
  Only the publish job may request OIDC. Use a trusted integer Unix
  clock in seconds. Accept only UTC timestamps with Z and whole seconds or
  three fractional digits. Use the completed run's `run_started_at` and
  `updated_at` as outer bounds, and require successful, nonoverlapping steps
  in increasing number order within the job. Equal boundaries allow GitHub's
  second-resolution timestamps. Artifact creation must follow rehearsal completion
  within the job and expiration must be strictly later than the trusted clock.

#### Attempt records

Each fixed package, version and operation has one slot. Canonical UTF-8 JSON
with a final LF records only public identifiers and a receipt digest. Changing
run, artifact or source never makes another slot. A local test alone creates
temporary bare Git repositories and atomically creates refs pointing to blobs
with an expected zero old object ID. A fresh Git process reads back the bytes.
Only an explicit successful create and identical readback win the simulation.
Treat an existing record, timeout, missing acknowledgement, uncertain previous
attempt or failed readback as a stop. Preserve and reconcile history across
restarts. Never convert a 404 after uncertainty into a fresh attempt.

Reserve refs/tags/zudo-icons-attempt/0.1.0/publish once across all runs.
Require a successful create-only annotated marker and exact readback in the
same first attempt before publication. Separate claim write from OIDC.
The local test uses blobs only. No hosted marker is created here.

Before adoption prove the actual service supports the intended namespace,
object type, atomic creation and authoritative readback. Local Git semantics
do not establish hosted support. Provision independently audited, shared
durable storage with restricted creation, immutable update and deletion
protection, no force or administrator bypass and independent retention.
Verify these controls before enabling any workflow. If the provider cannot
enforce them, keep publication blocked. No ref in this exercise is pushed.

### GitHub-only reconciliation for draft 486305941

This exception covers the successful original npm submission in run
50047227668, attempt 1. Verification returned 404 before propagation and
finalization was skipped. The original setup expired on 2026-12-17 at
12:36:05 UTC. Never renew it, rerun publication or change either original
tag. The existing release validator remains unchanged.

1. Preserve the original canonical setup bytes privately after authenticated
   archival. Verify their SHA-256 against both immutable tag messages before
   retiring the expired ICONS_010_SETUP variable. Never put these bytes into
   recovery inputs, logs or the repository. An absent archive blocks recovery.
2. Leave ruleset 29795651 intact. Before recovery the operator must establish
   separate active repository tag retention for exactly
   `refs/tags/zudo-icons-attempt/0.1.0/finalize`, restricting updates and
   deletion with no exclusions or bypasses. Creation remains possible.
3. After ordinary protected PR integration and successful first push CI,
   use a clean checkout of that main commit. The authenticated Takazudo
   operator runs the read-only evidence command below with the current
   numeric Icon contracts run ID and new numeric retention rule ID.

   ```sh
   python3 -B tools/recover_010.py evidence "$CI_ID" "$RULE_ID" < "$PRIVATE_ARCHIVE"
   ```

4. Use only its nonsecret JSON output as the evidence input of
   recover-010.yml on main, once. This is technical execution under the
   standing release authorization. The operator's authenticated dispatch
   attests the archive check and admin-only classic protection and bypass
   readbacks. Hosted tokens cannot independently see all admin fields.
   Both jobs verify the sender and triggering account, first attempt,
   current protected SHA, tree, CI jobs, visible checks, exact rules and
   revisions, and observation age under one hour. Stop on any drift.
5. Admission reads the historical CI artifact, exact original run and
   immutable tags and verifies the signed public registry package. It
   installs using the original commit and lockfile in a separate checkout.
   PR rehearsal exercises those public checks with read permissions only.
   Draft access requires push rights, so the operator and isolated finalizer
   check the private draft. No job receives OIDC or npm credentials.
6. The finalizer alone may create the dedicated annotated exclusion marker,
   verify it, repeat live checks and PATCH only draft 486305941 once.
   Preserve that marker forever. Confirm the public response by ID and tag.
   Never edit concurrently. GitHub has no atomic compare-and-publish.
   Existing marker, timeout, uncertain response or failure after reservation
   freezes writes. Reconcile externally without retrying or deleting anything.
   An expired or inaccessible historical artifact also blocks admission.

### GitHub-only reconciliation for draft 488996673 (0.1.1)

Original Publish Icons run [50476776345](https://github.com/Takazudo/zudo-icons/actions/runs/50476776345),
attempt 1, accepted the OIDC submission. The verification read returned 404
before propagation; finalization was skipped. npm later exposed the reviewed
0.1.1 archive and the original run's signed provenance. Never republish or
rerun the original workflow, change its tags, or reset its attempt marker.

1. Preserve the original canonical setup receipt privately and verify its hash
   against both immutable original tag messages. Never place its bytes in a
   workflow input, output, repository, or issue. Missing receipt blocks
   recovery.
2. Keep original rules intact. The already-reviewed active generic tag
   ruleset 29977852 protects the original tags and the new exact slot
   `zudo-icons-attempt/0.1.1/finalize`. Confirm its pinned revision and empty
   bypass list with admin access; do not rewrite the ruleset to recover.
3. Merge the separately reviewed recovery PR through normal main protection;
   wait for its first successful Icon contracts push run. Do not integrate the
   future release-policy changes first: this workflow requires the original
   release tools to remain byte-identical until recovery completes.
4. From the exact clean recovery main checkout, the authenticated Takazudo
   account generates nonsecret dispatch evidence:

   ```sh
   python3 -B tools/recover_011.py evidence "$RECOVERY_MAIN_CONTRACT_RUN_ID" 29977852 < "$PRIVATE_ARCHIVED_RECEIPT"
   ```

   Dispatch `recover-011.yml` on main once, using only that JSON output.
   GitHub records the Takazudo sender and triggering account; the evidence
   binds the protected recovery main SHA and tree, successful checks, rule
   revision and operator readbacks taken within one hour.
5. Admission rechecks the original attempt-1 jobs, unexpired contract
   artifact, immutable tags and public signed npm bytes, and reproduces and
   installs the exact registry tarball from the original source and lockfile.
   The finalizer rechecks state, creates the immutable finalization slot
   once, and PATCHes only draft 488996673. It has no npm write permission,
   OIDC, or release-creation path. Confirm the public release by exact ID and
   tag before clearing the original release setup variable. No other refs
   or releases are changed.
6. Failure after creating the slot, inability to confirm the response, or
   drift freezes writes. Do not retry, edit the draft, or remove any tag.
   An expired or inaccessible original artifact blocks recovery.
