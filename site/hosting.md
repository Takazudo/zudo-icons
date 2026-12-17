# Static site handoff

The PR check has read-only repository permissions, no hosting credentials and no deployment step. It checks out the exact PR head. The operator owns domain assignment, activation and rollback. The only public origin is `https://zudo-icons.zudolab.dev`; it serves the latest accepted gallery. Preview locally, not on a separate hostname. Check for separate Workers Builds, Pages Git integrations or external automation before merging. Disable automatic promotion for this handoff or stop and coordinate with the owner.

## Admit one revision

Use a fresh clean checkout at the reviewed SHA and the [pinned Linux toolchain](../docs/package.md). From the repository root run

```sh
npm ci --ignore-scripts
npm exec -- playwright install chromium --only-shell
npm run build
node site/build.js
node site/test.js
node site/admission.js
node site/admission-test.js
```

The final two commands package and check a loopback simulation. The portable preview still supports nested mounts. The production copy changes only the two recovery documents to root-absolute resources and links, then adds the Workers Static Assets control file `_headers`. The test checks 42 successful URLs and six error responses against the receipt, including slashless and deep misses. It exercises the no-script recovery links and enhanced EN/JA family switches. It does not emulate Cloudflare routing internals.

Read the commit, tree, inventory digest and receipt digest from the successful site-checks job. Download `static-site-<head SHA>` from that run into an empty `evidence/i07/` in a separate trusted checkout. Check the Actions artifact digest as well. Verify the receipt SHA-256 against the job log, never against an untrusted download alone.

```sh
node site/readback.js "$RECEIPT_SHA256"
```

Compare the receipt's commit and tree to `git rev-parse HEAD HEAD^{tree}`. After integration repeat the clean build on the accepted main SHA. Compare its inventory digest and every file hash with the approved PR output. The receipt digest itself changes with the commit. Stop on any unexplained difference, dirty checkout, stale output, failed check or missing approval. Keep the accepted receipt and previous version ID for rollback. The CI artifact expires after seven days.

## Operator configuration

1. Confirm the Cloudflare account and zone. Inspect exact and wildcard DNS, custom domains, Pages, Worker routes, redirects and existing Git integrations. Record the previous settings and check public and authoritative DNS. An empty DNS response alone cannot prove availability. Stop on conflicting ownership or any requirement for paid resources.
2. Use a dedicated assets-only Worker with an operator-approved name. Scope deployment access to the target account with Workers Scripts Write. Keep domain setup separate with zone read, Workers Routes Write and DNS Write only where needed on the target zone. No account credentials belong in the build, site or receipt. No runtime secrets, KV, functions or service bindings are needed.
3. Upload only `evidence/i07/assets/` as Workers Static Assets. Use `html_handling = "force-trailing-slash"` and `not_found_handling = "404-page"` for nearest localized 404 handling. Preserve `_headers` as control metadata. Exclude the receipt and parent directories. Avoid HTML rewriting, injected analytics, minification and cache overrides. The enhanced client hashes the actual family HTML. Upload without activating. Keep both the public `workers.dev` endpoint and version preview URLs disabled throughout.
4. Require the offline receipt, loopback checks and accepted asset comparison above before activation. Recheck ownership immediately before binding only `zudo-icons.zudolab.dev` to the dedicated Worker. Keep existing access protection intact and leave unrelated routes untouched. Activate the accepted version for 100% of traffic, retaining the previous ID for rollback, not as a second public URL.
5. Record version, deployment ID, SHA, tree and UTC time. Verify DNS, certificate chain, hostname, HTTPS and the HTTP redirect. Run the canonical readback below. It sends no credentials and rejects redirects and alternate origins. Check that `/_headers`, `/receipt.json` and private paths are unavailable. Verify slash normalization, query retention, both locales, clean canonicals, B05 favicon, Light/Dark/System, search and keyboard return, and direct `/ja/browse/prism/#icon-team` and `/browse/rounded/#icon-rocket` with scripts off. Fragments are browser-side. The local tests cover all 9,600 mounted destinations. Native Windows speech, IME composition and OS contrast remain unverified.
6. On failure stop promotion or restore the prior Worker version and settings, then repeat readback against the previous receipt. For a new host with no previous deployment, remove only newly created bindings and restore recorded DNS state under operator approval. Preserve failure evidence without secrets. Keep npm release separate.

```sh
node site/readback.js "$RECEIPT_SHA256" https://zudo-icons.zudolab.dev
```
