# Zudo Icons

Setup, commands and review rules are in [CONTRIBUTING.md](CONTRIBUTING.md). These rules are easy to break by accident:

- Merging to `main` deploys https://zudo-icons.zudolab.dev/.
- Merging a pull request that adds a release manifest publishes to npm. Only the owner merges it. Never publish, tag, create a release or rerun a release job. See [RELEASE.md](RELEASE.md).
- Changing the catalog, artwork, `tools/package/` or anything else in the archive changes pinned digests and needs a new release. This includes `tools/package/README.md`.
- Files in `contract/releases/` are immutable once merged. Do not delete or edit the provenance records in `contract/`.
- Never reuse or repurpose an icon ID. See [docs/catalog.md](docs/catalog.md).
