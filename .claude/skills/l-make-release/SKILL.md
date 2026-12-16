---
name: l-make-release
description: Prepare or verify a single zudo-icons release on Linux using RELEASE.md.
---
Read RELEASE.md and the issue scope. Default to the local rehearsal. Record the
accepted main SHA, push CI run, version, rehearsal run and digest. Report missing
gates. Stop before any dispatch unless explicitly authorized for that stage.
Never run local publication, create or move tags, modify credentials or settings,
or treat a draft as approval. After uncertainty use read-only verification.
