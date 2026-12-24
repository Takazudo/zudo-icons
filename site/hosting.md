# Static site handoff

Pull requests build and verify the static site without hosting credentials. After setup, pushes to `main` run [Production site deploy](../.github/workflows/main-deploy.yml), building and testing the exact SHA before passing the same Static Assets to `cf deploy --prebuilt --mode production`. It serializes production runs and aborts a stale checkout before deployment. Only `https://zudo-icons.zudolab.dev` is public. Preview locally.

## One-time production setup

1. Verify the existing `zudo-icons` Worker and exclusive ownership of `zudo-icons.zudolab.dev`: inspect exact and wildcard DNS, routes, custom domains, Pages, redirects and Git integrations. Leave the existing custom domain attached. Keep `workers.dev` and version URLs disabled, and keep other deployment integrations disconnected. Use this workflow as the only automated publisher.
2. Configure GitHub environment `site-production` for the `main` branch only. Set environment variable `CLOUDFLARE_ACCOUNT_ID` to the existing Worker account, and environment secret `CLOUDFLARE_API_TOKEN` to an approved token able to deploy Static Assets there. As of cf 1.1.0, the [asset upload session API](https://developers.cloudflare.com/api/workers/assets/upload/methods/create-session/) requires Workers Scripts Write or Workers Admin; Individual Workers Editor alone does not suffice. Never use Workers Admin, all-account scope or unrelated DNS, storage and route writes for this workflow. Do not enable automation unless the credential scope is approved.
3. Once the production environment and exclusive host have been verified, set environment variable `ICONS_SITE_AUTODEPLOY=true`. The next push to `main` deploys. No bootstrap Worker, custom domain or access-policy changes are made by CI. Until enabled, main runs only the checks and credential-free dry run.

The deploy step checks the target binding and disabled preview flags, then records the active version for rollback. It checks all canonical responses against the accepted receipt after deployment. Old bytes or an old cache policy get retried for up to two minutes to allow for edge propagation. Each retry reruns the complete readback; status, MIME, other header and network failures are not retried. It then checks that a large page, the script and the stylesheet arrive compressed. `no-transform` in `_headers` would disable that compression, so the digests, taken after decompression, are what detects HTML rewriting by Cloudflare. If this fails, disable auto-deploy, inspect the actual live version and revert the bad commit or restore the exact prior version using normal Worker rollback. Never bypass Cloudflare restrictions. Recheck the prior receipt, both locales, and the canonical host before re-enabling. A timeout is not proof the deployment did not happen; read back before retrying. npm release remains separate.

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

The final two commands package and check a loopback simulation. The portable preview still supports nested mounts. The production copy changes only the two recovery documents to root-absolute resources and links, then adds the Workers Static Assets control file `_headers`. The test checks all successful URLs and six error responses against the receipt, including slashless and deep misses. It exercises the no-script recovery links and enhanced EN/JA family switches. It does not emulate Cloudflare routing internals.

The portable build has 294 files. The 292 successful paths cover 42 English and Japanese pages (including `concept/` and `guide/using-icons/`), 240 comparison resources, six shared scripts, styles and images, three Jost files and the shared progressive JPEG at `og/fb7c0fb912208d22ecf1.jpg` served as `image/jpeg`. Serve `fonts/jost/jost-variable.woff2` as `font/woff2`, `fonts/jost/OFL.txt` as `text/plain` and `fonts/jost/PROVENANCE.json` as `application/json`. The admission test verifies the font against the recorded license, byte count and SHA-256. The two localized 404 documents complete the inventory.

Read the commit, tree, inventory digest and receipt digest from the successful site-checks job. Download `static-site-<head SHA>` from that run into an empty `evidence/i07/` in a separate trusted checkout. Check the Actions artifact digest as well. Verify the receipt SHA-256 against the job log, never against an untrusted download alone.

```sh
node site/readback.js "$RECEIPT_SHA256"
```

Compare the receipt's commit and tree to `git rev-parse HEAD HEAD^{tree}`. After integration repeat the clean build on the accepted main SHA. Compare its inventory digest and every file hash with the approved PR output. The receipt digest itself changes with the commit. Stop on any unexplained difference, dirty checkout, stale output, failed check or missing approval. Keep the accepted receipt and previous version ID for rollback. The CI artifact expires after seven days.

## Canonical readback

```sh
node site/readback.js "$RECEIPT_SHA256" https://zudo-icons.zudolab.dev
```

The verifier sends no credentials and rejects redirects and alternate origins. Check that `/_headers`, `/receipt.json` and private paths are unavailable. Verify slash normalization, query retention, both locales, canonicals, favicon, theme, search, keyboard return and script-free fragment links. Native speech, IME composition and OS contrast are separate checks.
