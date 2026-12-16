# Releasing @takazudo/zudo-icons

The current private 0.0.0-seed.0 build is for rehearsal and admission only.
The root workbench always stays private. No push, PR or tag triggers publication.

## Local Linux rehearsal

Use a clean checkout, the Node and Python versions in the root version files
and npm 11.9.0. Invoke Codex `$l-make-release` or Claude `/l-make-release`,
or run these commands directly.

```sh
npm ci --ignore-scripts
npm exec -- playwright install chromium --only-shell
npm test
python3 -B tools/test_release.py
npm publish ./evidence/seed.tgz --tag latest --dry-run --ignore-scripts --access public
```

The package tests build twice, check the file allowlist and committed SHA-256
pin, then install the tarball outside the checkout for consumer tests.
The filename stays seed.tgz throughout the pipeline. The version comes from
the packed manifest. The dry run demonstrates packaging only.

## Before any write

1. Merge a separately reviewed release PR with a public stable X.Y.Z manifest,
   all 240 subjects in all ten families, final README, updated package tests
   and reviewed archive pin, plus nonempty releases/X.Y.Z.en.md and
   releases/X.Y.Z.ja.md. Review the packed file list and diff. Confirm the
   version is available and higher than latest. Record the accepted main SHA.
2. The owner must verify branch protection, immutable v* tags and an existing
   production environment restricted to main with independent required review,
   self-review disabled and no bypass. A workflow environment name alone
   does not establish these controls. Block writes until verified.
3. Verify npm trusted publishing for Takazudo/zudo-icons, release.yml,
   environment production, publish only. No token fallback. If first-publication
   trust is unavailable, stop for owner resolution. Never bootstrap locally.
   See [npm trusted publishers](https://docs.npmjs.com/trusted-publishers/)
   and [GitHub environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments).

## Actions → Manual package release → Run workflow

Select main. Supply version, source (full accepted SHA) and ci_run (successful
Icon contracts push run on that same main commit). Use first attempts only.
All stages check the live main head. Record each run URL and outcome in the
tracker. Use one dispatch per stage, waiting for completion between stages.

1. **rehearse** runs the Linux suite and dry run. Save the run ID as rehearsal
   and the uploaded ZIP SHA-256 as digest (64 hex, no prefix). Inspect the
   package receipt and keep these exact inputs for every subsequent dispatch.
2. **admit** verifies the executed jobs, source, single artifact, archive digest,
   receipt, package identity and integrity. No write permission is granted.
3. **tag** requires confirm equal to `tag @takazudo/zudo-icons@X.Y.Z`.
   A reviewer checks the admission log before approving production. Creates
   only a lightweight vX.Y.Z ref at source. A matching existing ref is reused.
4. **draft** requires `draft @takazudo/zudo-icons@X.Y.Z`. Review the exact
   bilingual draft, tag, SHA, run, digest and integrity before going further.
5. **publish** requires `publish @takazudo/zudo-icons@X.Y.Z` and separate
   approval. Only this job has OIDC. It checks the draft and publishes the
   original downloaded bytes with provenance to latest. No rebuild.
6. **verify** is read-only. Check exact registry metadata, SHA-512, downloaded
   bytes and provenance metadata. Independently verify provenance identity,
   latest, a clean install and consumer smoke tests before owner sign-off.
   The GitHub release remains a draft for separate owner action.

## Recovery

After a timeout never retry a write blindly. Inspect the original run and
registry, then use verify. A missing result can reflect propagation delay.
An exact existing version skips publication. Any conflicting version, tag,
draft, missing provenance or ambiguous evidence blocks progress. Never move
a tag, replace a draft silently or reuse a version with different bytes.
For stale main, expired evidence or a rerun, stop for a fresh reviewed
candidate and reconcile any existing remote state first. The draft lookup
fails closed at 100 releases until pagination support is reviewed.
