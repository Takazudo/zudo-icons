# Zudo Icons

Setup, commands and review rules are in [CONTRIBUTING.md](CONTRIBUTING.md). These rules are easy to break by accident:

- Merging to `main` deploys https://zudo-icons.zudolab.dev/.
- Merging a pull request that adds a release manifest publishes to npm. Only the owner merges it. Never publish, tag, create a release or rerun a release job. See [RELEASE.md](RELEASE.md).
- Changing the catalog, artwork, `tools/package/` or anything else in the archive changes pinned digests and needs a new release. This includes `tools/package/README.md`.
- Files in `contract/releases/` are immutable once merged. Do not delete or edit the provenance records in `contract/`.
- Never reuse or repurpose an icon ID. See [docs/catalog.md](docs/catalog.md).

## Branches and local skills

Use the Linux pins in mise.toml and the install, format, build and test sequence in [CONTRIBUTING.md](CONTRIBUTING.md). Name the base explicitly. After develop exists, features, fixes, dependency work and main back-sync target develop. Hold ordinary work until it exists. The routing migration, reviewed frozen promotions and owner-controlled release PRs target main. Keep the existing moya/icons-640-integration assignment process separate. Follow [RELEASE.md](RELEASE.md) for the default-branch hold, exact two-file publication boundary and recovery.

Invoke writes explicitly. Read the matching file directly if discovery is unavailable. Codex and Grok Build Agents Window use these sources. Claude and Grok wrappers forward to them.

- [l-release](.agents/skills/l-release/SKILL.md) prepares or rehearses only. Legacy l-make-release keeps these limits.
- [l-release-audit](.agents/skills/l-release-audit/SKILL.md) checks coverage read-only.
- [l-release-recover](.agents/skills/l-release-recover/SKILL.md) reconstructs interrupted delivery for the owner.
- [l-zudo-bump](.agents/skills/l-zudo-bump/SKILL.md) plans first-party updates.
- [l-deps-bump](.agents/skills/l-deps-bump/SKILL.md) combines that plan with advisory and third-party review.

Run `node scripts/agent-workflows/check.mjs --write` to refresh wrappers, then run it without flags and run `node --test scripts/agent-workflows/contract.test.mjs`. Keep instructions outside site and npm outputs.
