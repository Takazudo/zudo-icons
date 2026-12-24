# Releasing @takazudo/zudo-icons

Every release, starting after 0.1.0, follows one version-aware procedure.
A reviewed manifest under `contract/releases/<version>.json` names the
version and pins the exact public bytes. Nothing in the tools or workflows
names a version. [0.1.0](#history-first-release-010) is kept below as
historical evidence.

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

1. **gate** (read only) stops the run within a minute or so when no manifest
   pins the catalog or npm already holds the exact version. It can only stop
   work; a registry error or conflict fails.
2. **prepare** (read only) rebuilds and rehearses in a fresh runner, binds the
   exact CI run, jobs, steps and `icon-evidence-<sha>` artifact, and checks
   the tag policy, branch protection and that the version is unused,
   newer than every registry version and preceded by `latest`.
3. **claim** (contents write, no OIDC) refuses an existing marker, tag or
   release, then creates the annotated `zudo-icons-attempt/<version>/publish`
   marker, the annotated `v<version>` tag and a bilingual draft release and
   reads them back.
4. **submit** (OIDC only) rebuilds the archive without job credentials, checks
   it against the manifest and publishes it once with provenance under the
   `latest` tag.
5. **verify** (read only) downloads the registry archive, checks `latest`,
   integrity and SHA-256 against the manifest, verifies the signed SLSA
   provenance for this workflow, run and commit, and installs it cleanly.
   Missing version metadata or a 404 on the exact archive/attestation URL
   can be retried with bounded backoff (10-minute polling window, plus the
   in-flight readback). Wrong bytes, unexpected latest, malformed or mismatching
   provenance, and authorization errors stop immediately. Finalize does not poll.
6. **finalize** (contents write, no OIDC) rechecks everything and publishes the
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
  one-shot workflow. The completed
  [0.1.0](https://github.com/Takazudo/zudo-icons/blob/ea2f59312d4f631250fd8825b0230400606e8027/.github/workflows/recover-010.yml) and
  [0.1.1](https://github.com/Takazudo/zudo-icons/blob/ea2f59312d4f631250fd8825b0230400606e8027/.github/workflows/recover-011.yml)
  recoveries are the precedent: rebind the original run, artifact, tags and
  signed registry bytes, reserve an immutable
  `zudo-icons-attempt/<version>/finalize` tag, then PATCH only the original
  draft once. Remove the workflow after the release is confirmed.
- **Finalize uncertain.** Check the release by ID and tag. GitHub offers no
  atomic compare-and-publish, so never edit the draft concurrently.

## Offline verification

These checks need no credentials and perform no remote writes. The
icon-contract job runs them on every pull request and main push.

```sh
npm test
python3 -B tools/test_icons_release.py
python3 -B tools/rehearse_release.py --active
python3 -B tools/icons_release.py proof
env -i PATH="$PATH" HOME="$HOME" python3 -B tools/icons_release.py rebuild
python3 -B tools/icons_release.py compare
python3 -B tools/icons_release.py consumer
```

`tools/test_icons_release.py` exercises a hypothetical 0.2.0 manifest chain,
release intent, the generic tag ruleset, duplicate and conflicting
registry versions, claim readback, single finalization and provenance
claims. It also checks that the 0.1.0 manifest matches the published pins.

## History: first release 0.1.0

0.1.0 was published by run 50047227668 from `e4e09ef851369bb9e52cc410842ae7f2502baf0d`
with archive SHA-256 `81c2ba3b734fe3df4af3cf8c8486ef120b09cb3405d882ae46e88deb06c3c5f6`.
Draft 486305941 was finalized by a one-shot recovery workflow after registry
propagation. Its tags `v0.1.0`, `zudo-icons-attempt/0.1.0/publish` and
`zudo-icons-attempt/0.1.0/finalize` stay retained by rulesets
29795651 and 29806205. `contract/releases/0.1.0.json` records the published bytes.
