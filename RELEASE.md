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
