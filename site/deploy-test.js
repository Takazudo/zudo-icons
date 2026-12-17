import assert from "node:assert/strict";
import { assertOutput, assertRevision, assertTarget } from "./deploy.js";

const head = "a".repeat(40);
assertRevision(head, head, head);
assert.throws(() => assertRevision(head, head, "b".repeat(40)), /stale main/);
assert.throws(() => assertRevision("main", "main", "main"), /stale main/);
const account = "1".repeat(32);
const config = {
  settings: { accountId: account },
  buildContext: { isPreview: false },
};
const worker = {
  name: "zudo-icons",
  compatibilityDate: "2026-12-17",
  workersDev: false,
  previewUrls: false,
  assets: {
    htmlHandling: "force-trailing-slash",
    notFoundHandling: "404-page",
  },
};
assertOutput(config, worker, account);
assert.throws(
  () => assertOutput(config, worker, "2".repeat(32)),
  /wrong Cloudflare account/,
);
for (const bad of [
  { routes: ["unexpected"] },
  { previewUrls: true },
  { workersDev: true },
  { name: "other-worker" },
]) {
  assert.throws(
    () => assertOutput(config, { ...worker, ...bad }, account),
    /unexpected Worker config/,
  );
}
const domain = { hostname: "zudo-icons.zudolab.dev", service: "zudo-icons" };
const flags = { enabled: false, previews_enabled: false };
assertTarget([domain], flags);
assert.throws(() => assertTarget([], flags), /expected one custom domain/);
assert.throws(
  () => assertTarget([domain, domain], flags),
  /expected one custom domain/,
);
assert.throws(
  () => assertTarget([{ ...domain, service: "other" }], flags),
  /unexpected Worker/,
);
assert.throws(
  () => assertTarget([{ ...domain, hostname: "other.example" }], flags),
  /unexpected hostname/,
);
assert.throws(
  () => assertTarget([domain], { ...flags, previews_enabled: true }),
  /version URLs enabled/,
);
assert.throws(
  () => assertTarget([domain], { ...flags, enabled: true }),
  /workers.dev enabled/,
);
assert.throws(
  () => assertTarget([{ ...domain, previews_enabled: true }], flags),
  /domain previews enabled/,
);
console.log("Main deployment guard checks passed");
