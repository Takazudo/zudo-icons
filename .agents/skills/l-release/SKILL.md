---
name: l-release
description: Prepare or rehearse a version-aware @takazudo/zudo-icons release on Linux without release access.
---
Only on explicit invocation. Default to offline rehearsal. For a requested round follow "Branch routing and release rounds" in RELEASE.md first. Use l-release-audit before and after edits. Require separate explicit PR authority and owner merges. Never claim or publish a version locally.

Read RELEASE.md. Work only from a clean checkout with the `mise.toml` pins
(Node 24.19.0, Python 3.12.14 and npm 11.9.0) after `mise install`, and report
`python3 -B tools/icons_release.py status` first.

- To prepare a new version, follow "Prepare the release pull request": commit
  bilingual `notes/<version>.md`, run `npm ci --ignore-scripts`, the Chromium
  install and `npm test`, then `python3 -B tools/rehearse_release.py --prepare <version>`.
  Commit the generated `contract/releases/<version>.json` on a branch and
  open the release pull request.
- To check a prepared or unprepared tree, run
  `python3 -B tools/rehearse_release.py --active` and the offline
  verification commands in RELEASE.md.

Report the tested SHA and tree, target version, manifest digest, archive
SHA-256 and integrity, checks run, HOLD state and the external settings the
operator must make. Stop there. Never dispatch a workflow, push or delete
tags, create or edit a release, publish to npm, change repository or npm
settings or use credentials. Publication happens
only through publish-icons.yml after the owner merges the reviewed release
pull request.
