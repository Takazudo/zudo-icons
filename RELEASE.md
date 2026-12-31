# Releasing @takazudo/zudo-icons

A reviewed manifest, `contract/releases/<version>.json`, names the version and pins the exact public bytes. Merging the pull request that adds it publishes that version to npm. The normal release path selects the version from the manifest.

## Roles

- The author prepares the release pull request with notes and manifest.
- The owner reviews and merges it. That merge authorizes this one version; there is no dispatch, deployment reviewer or extra signature.
- The operator (Moya) owns the external settings: the tag ruleset and npm trusted publishing. They are standing settings, not per-release steps.
- Agents and local shells never push tags, create releases, publish to npm or change settings. `publish-icons.yml` performs every remote write.

## How the version is selected

`python3 -B tools/icons_release.py status` prints the target for the current tree. The historical i06, undated 640-subject and dated 640-subject pins remain immutable. A missing successor pin stops target selection. The latest manifest is the target when its `candidate` equals the reviewed [successor pin](docs/package.md#verify-the-admitted-package) in `contract/candidate-740.sha256`. Otherwise the package has changed since the last release, and the target is `0.0.0-rehearsal.0`, which is never published. Any change to the candidate bytes counts, including an edit of `tools/package/README.md`, and reaches npm only with the next version.

Manifests form one chain: each names its predecessor in `previous`. Versions are plain `MAJOR.MINOR.PATCH` and must increase. A merged manifest is immutable, and a released package cannot be prepared again.

| Main push state | Result |
| --- | --- |
| No manifest pins the package | HOLD, no writes |
| Version already on npm with the manifest's integrity | HOLD, no writes |
| Version on npm with other bytes, or only in its history | fails, no writes |
| Main commit did not merge exactly the matching new manifest and notes | HOLD, no writes |
| Tag rule or main protection differs from the expected one | fails, no writes |
| Release tag, attempt marker or release already exists | claim refuses before any write |
| Everything matches | publishes once |

## 1. Prepare the release pull request

Use Linux x64 with the `mise.toml` pins and a writable npm cache. Work on a branch. Invoke `l-release` for preparation and rehearsal. The original `l-make-release` alias forwards the same arguments.

1. Write bilingual notes in `notes/<version>.md` with `## English` and `## 日本語` sections, following `notes/0.1.0.md`. Commit them.
2. From a clean checkout of that commit run:

   ```sh
   npm ci --ignore-scripts
   npm exec -- playwright install chromium --only-shell
   npm test
   python3 -B tools/rehearse_release.py --prepare <version>
   ```

   This builds and checks the public archive offline and creates the manifest.
3. Commit the manifest and open the release pull request. It must add exactly the notes and the manifest. A reviewer repeats the rehearsal with `python3 -B tools/rehearse_release.py --version <version>` on the pull request head and compares the printed receipt with the manifest.

## 2. Standing external settings

Check these for the initial setup or after actual drift only.

- **npm Trusted Publisher:** `Takazudo/zudo-icons`, `publish-icons.yml`, no environment, direct publish enabled, no separate dist-tag permission.
- **Tag rulesets:** one active repository ruleset covers exactly `refs/tags/v*` and `refs/tags/zudo-icons-attempt/**/*`, restricts updates and deletions but not creations, and has no exclusions or bypass actors. Keep the two older 0.1.0 rulesets unchanged.
- **Ruleset pin:** `contract/release-tag-policy.json` records the ruleset ID and its verbatim UTC `updated_at`. The workflow token may not see bypass actors, so a person with admin access checks the ruleset and updates the pin in a separate reviewed pull request, without a release manifest. Never refresh the pin automatically from live data. A changed ruleset blocks releases until the pin matches.

## 3. Merge and publish

The owner merges with a regular merge commit from the Takazudo GitHub account. A squash, a rebase, a merge by another account or bot, or a commit that changes anything besides the new manifest and notes does not publish. Updating the branch from `main` first is fine.

From this merge until **Publish Icons** has finished, merge nothing else to `main`. A newer push cancels the CI run that starts the release or makes the release stop, and a later push does not publish that manifest.

The first successful Icon contracts run on `main` then starts `publish-icons.yml`:

1. **gate** (read only) stops within about a minute when there is nothing to publish. It can only stop work.
2. **prepare** (read only) rebuilds the archive and binds it to the exact CI run, artifact, tag policy and registry state.
3. **claim** (contents write) creates the attempt marker, the version tag and a draft release.
4. **submit** (OIDC only) publishes the archive once with provenance.
5. **verify** (read only) downloads the published package and checks its bytes, `latest`, signed provenance and a clean install. It waits up to 20 minutes for the registry to show the version. Wrong data or an authorization error stops it at once.
6. **finalize** (contents write) publishes the draft release.

No job holds both contents write and OIDC. Afterwards record the run, release and registry integrity in the release's tracking issue.

## Recovery

Every job runs only on the first attempt. **Never rerun, re-dispatch, remove a marker or tag, or resubmit.** A version whose marker exists is consumed even if publication did not happen. A 404 alone never proves absence, because the registry can lag.

- **Stopped before claim.** Nothing was written. Fix the cause. The manifest is already immutable on `main`, so later pushes do not publish it. If this version is still needed, verify the registry and GitHub state and review a one-shot recovery workflow bound to the original merge.
- **Stopped after claim but before submit.** Leave the marker, tag and draft. Confirm that npm does not have the version, then prepare the next patch version with `rehearse_release.py --prepare <next> --consumed <version>`. Record the reason and the registry readback in that pull request, because the offline rehearsal cannot check them.
- **Submit rejected by npm.** Check the trusted publisher for drift, then the registry and the marker. Do not substitute an npm token or retry the version.
- **Submit or verify uncertain, including a timeout.** Freeze and inspect the original run and the registry independently. If npm holds exactly the manifest bytes with valid provenance, reconcile the draft with a reviewed one-shot workflow. The completed [0.1.0](https://github.com/Takazudo/zudo-icons/blob/ea2f59312d4f631250fd8825b0230400606e8027/.github/workflows/recover-010.yml) and [0.1.1](https://github.com/Takazudo/zudo-icons/blob/ea2f59312d4f631250fd8825b0230400606e8027/.github/workflows/recover-011.yml) recoveries are the precedent: rebind the original run, artifact, tags and signed registry bytes, reserve an immutable `zudo-icons-attempt/<version>/finalize` tag, then publish only the original draft. Remove the workflow once the release is confirmed.
- **Finalize uncertain.** Check the release by ID and tag. GitHub has no atomic compare-and-publish, so never edit the draft while a run is active.

For [0.3.0](https://github.com/Takazudo/zudo-icons/releases/tag/v0.3.0), [#287](https://github.com/Takazudo/zudo-icons/pull/287) recovered a failure before claim. After npm accepted the package, [#288](https://github.com/Takazudo/zudo-icons/pull/288) reconciled the original GitHub draft. Keep full history in prepare, submit and verify because all three rebuild from reviewed historical sources.

## Offline verification

These checks need no credentials and write nothing remote. The icon-contract job runs them on every pull request and main push. Start from a clean checkout after the install steps above.

```sh
npm test
python3 -B tools/test_release_admission.py
python3 -B tools/rehearse_release.py --active
python3 -B tools/icons_release.py proof
python3 -B tools/test_icons_release.py
env -i PATH="$PATH" HOME="$HOME" python3 -B tools/icons_release.py rebuild
python3 -B tools/icons_release.py compare
python3 -B tools/icons_release.py consumer
```

## Branch routing and release rounds

**Default branch hold.** Keep main as default until a separately reviewed publication design preserves main identity. [GitHub workflow_run](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_run) uses the default branch and SHA for its workflow. Changing that default would move privileged workflow control and break the main SHA, ref and provenance checks in publish-icons.yml, tools/icons_release.py and tools/icons_registry.py. Do not weaken them. After migration CI and production verification, create develop from that main, protect both with the GitHub Actions icon-contract check, and verify a develop PR without production jobs. Site, Firefox and WebKit checks are path-specific.

1. Search release issues, branches, open and merged PRs, workflows, attempts, tags, drafts and registry first. Resume matching work through l-release-recover. Record repository, destination, last independently verified npm version/integrity and site deployment SHA, current main and develop SHAs, scope and owner in one round issue. For an explicitly requested promotion, serialize with a create-only remote branch per repository and destination (e.g. round/icons-production from current main). On conflict read the existing record and join or stop. Keep ownership until verification and sync finish. Never overwrite a claim or take another owner's attempt.
2. List commits and actual tree differences from main and each delivered baseline. Stop for unrelated work on a narrow request. Merge only the recorded develop SHA with `git merge --no-ff <frozen-sha>` on the temporary branch. Keep later commits on develop. Audit before and after repairs. Fix relevant documentation, regenerate outputs and review candidate pins here. Choose the greatest compatibility impact across the round (breaking major, additive minor, compatible fix patch). Record deliver or skip and reason separately for gallery and npm. Every main push still runs the production workflow even for unchanged site content.
3. Open the promotion PR to main without a new manifest. Require owner review and normal merge preserving history. Before every merge repeat the audit against actual head and base including bot edits, require current successful icon-contract with all steps and applicable site checks, and invalidate stale, skipped or missing evidence. Verify the accepted SHA, deployment run and changed paths on the canonical gallery. Wait for the ordinary publisher's expected HOLD. Stop on unexpected results.
4. For changed public bytes only, branch from that accepted main and follow sections 1–3 for a **separate** release PR. Never mix promotion edits into the two-file diff. Bind the reviewed receipt and delivery records to the exact accepted release merge. Verify all six jobs, artifact, tag, signed provenance, integrity, latest, clean install, public release and gallery deployment again. Record each outcome or HOLD independently. After completion open a history-preserving sync PR from accepted main into current develop, verify checks and ancestry, and preserve concurrent work. No publication from sync.
