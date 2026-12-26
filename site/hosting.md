# Hosting and deployment

Pull requests build and verify the site without credentials. A push to `main` runs [Production site deploy](../.github/workflows/main-deploy.yml), which rebuilds and tests that exact commit and uploads it to Cloudflare Workers Static Assets. Only `https://zudo-icons.zudolab.dev` is public; preview locally with [the site commands](README.md). npm releases are separate.

## One-time production setup

1. Verify the existing `zudo-icons` Worker and its exclusive ownership of `zudo-icons.zudolab.dev`: exact and wildcard DNS, routes, custom domains, Pages, redirects and Git integrations. Keep the custom domain attached, keep `workers.dev` and version URLs disabled, and let this workflow be the only automated publisher.
2. Configure the GitHub environment `site-production` for the `main` branch only, with the variable `CLOUDFLARE_ACCOUNT_ID` and the secret `CLOUDFLARE_API_TOKEN`. As of cf 1.1.0, the [asset upload session API](https://developers.cloudflare.com/api/workers/assets/upload/methods/create-session/) requires Workers Scripts Write or Workers Admin; Individual Workers Editor alone does not suffice. Never use Workers Admin, all-account scope or unrelated DNS, storage and route writes for this workflow.
3. After verifying both, set the environment variable `ICONS_SITE_AUTODEPLOY=true`. The next push to `main` deploys. Until then `main` runs only the checks and a dry run.

## What a deploy verifies

- The checkout must still be the tip of `main`, and the Worker, domain and preview flags must match the expected target. The log records the active version for rollback.
- Every page and asset is read back from the public host and compared with the build receipt by SHA-256, along with status, type and headers. Pages are requested with `Accept: text/html`, as a browser does, because Cloudflare injects its Web Analytics script only then. The `zudolab.dev` zone has a Configuration Rule that disables Real User Monitoring for this hostname only; other sites in the zone keep it. The [page digests](README.md#contracts) in the client script depend on these bytes.
- An edge may still serve old bytes, apply the previous cache policy or return 404 for a new asset that should return 200. In those cases the entire readback restarts under a single two-minute deadline. Any other mismatch, including an unexpected status on a localized 404 check, fails at once.
- A large page, the script and the stylesheet must arrive compressed. `no-transform` in `_headers` would also prevent rewriting, but it disables compression, so the readback is what detects injected HTML.

If a deploy fails, disable auto-deploy, inspect the live version, then revert the commit or roll back the Worker to the recorded version. A timeout does not prove that nothing was deployed, so read back before retrying. Never bypass Cloudflare restrictions.

## Check one revision by hand

From a clean checkout of the reviewed commit, with the [pinned toolchain](../docs/package.md):

```sh
npm ci --ignore-scripts
npm exec -- playwright install chromium --only-shell
npm run build
node site/build.js
node site/test.js
node site/admission.js
node site/admission-test.js
```

`admission.js` packages the production copy in `evidence/i07/` and prints the receipt digest. That copy differs from the portable build only in the two recovery documents, which use root-absolute links because they are served at any depth, and in the added `_headers`. The test simulates the host on loopback; it does not reproduce Cloudflare routing.

Compare the live site with that receipt:

```sh
node site/readback.js "$RECEIPT_SHA256" https://zudo-icons.zudolab.dev
```

Without the URL the command checks only the local files. When you use a downloaded `static-site-<head SHA>` artifact, take the digest from the job log, never from the download itself. `/_headers` and `/receipt.json` must not be reachable. Speech, IME composition and OS contrast need separate manual checks.
