import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { folder, hash, inventory, origin } from "./admission.js";
import {
  assertCompressed,
  waitForReadback,
  verifyReceipt,
} from "./readback.js";

const repository = "Takazudo/zudo-icons";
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

export function assertRevision(expected, head, currentMain) {
  assert(
    /^[0-9a-f]{40}$/.test(expected) &&
      expected === head &&
      expected === currentMain,
    "stale main or wrong checkout",
  );
}
export function assertOutput(config, output, account) {
  assert.equal(config.settings.accountId, account, "wrong Cloudflare account");
  assert.equal(config.buildContext.isPreview, false, "preview build forbidden");
  assert.deepEqual(
    output,
    worker,
    "unexpected Worker config, routes or previews",
  );
}
export function assertTarget(domains, flags) {
  assert(
    Array.isArray(domains) && domains.length === 1,
    "expected one custom domain",
  );
  const [domain] = domains;
  assert.equal(
    domain.hostname,
    new URL(origin).hostname,
    "unexpected hostname",
  );
  assert.equal(domain.service, worker.name, "unexpected Worker");
  assert.notEqual(domain.enabled, false, "canonical domain disabled");
  assert.notEqual(domain.previews_enabled, true, "domain previews enabled");
  assert.equal(flags.enabled, false, "workers.dev enabled");
  assert.equal(flags.previews_enabled, false, "version URLs enabled");
}

async function main() {
  assert(
    process.argv.length === 3 &&
      ["--dry-run", "--deploy"].includes(process.argv[2]),
    "select --dry-run or --deploy",
  );
  const live = process.argv[2] === "--deploy";
  const git = (...args) =>
    execFileSync("git", args, { encoding: "utf8", timeout: 30000 }).trim();
  const head = git("rev-parse", "HEAD");
  const digest = hash(readFileSync(folder + "/receipt.json"));
  const receipt = verifyReceipt(digest);
  assert.equal(receipt.commit, head, "receipt belongs to another SHA");
  assert.equal(
    receipt.tree,
    git("rev-parse", "HEAD^{tree}"),
    "receipt belongs to another tree",
  );
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !/^(CF_|CLOUDFLARE_)/.test(key),
    ),
  );
  const account = live ? process.env.CLOUDFLARE_ACCOUNT_ID : "0".repeat(32);
  const token = process.env.CLOUDFLARE_API_TOKEN;

  function fresh() {
    assert(
      process.env.GITHUB_ACTIONS === "true" &&
        process.env.GITHUB_EVENT_NAME === "push" &&
        process.env.GITHUB_REPOSITORY === repository &&
        process.env.GITHUB_REF === "refs/heads/main",
      "live mode requires a main push in the owning repository",
    );
    const remote = git(
      "ls-remote",
      "https://github.com/" + repository + ".git",
      "refs/heads/main",
    ).split(/\s/)[0];
    assertRevision(process.env.GITHUB_SHA, head, remote);
  }
  if (live) {
    fresh();
    assert(
      /^[0-9a-f]{32}$/.test(account) && token,
      "Cloudflare deployment secrets not configured",
    );
  }

  const tmp = mkdtempSync(resolve(tmpdir(), "icons-deploy-"));
  try {
    const cf = (args, credentials = {}) =>
      execFileSync(
        "npm",
        [
          "exec",
          "--offline",
          "--yes",
          "--package=cf@1.1.0",
          "--",
          "cf",
          ...args,
        ],
        {
          cwd: tmp,
          env: { ...env, ...credentials },
          stdio: "inherit",
          timeout: 300000,
        },
      );
    cpSync(folder + "/assets", tmp + "/assets", { recursive: true });
    writeFileSync(
      tmp + "/cloudflare.config.ts",
      "export default " +
        JSON.stringify({ accountId: account, worker }) +
        ";\n",
      { flag: "wx" },
    );
    cf([
      "deploy",
      "./assets",
      "--mode",
      "production",
      "--no-provision",
      "--dry-run",
    ]);
    const output = tmp + "/.cloudflare/output/v1";
    const built = output + "/workers/default";
    const json = (path) => JSON.parse(readFileSync(path, "utf8"));
    assertOutput(
      json(output + "/config.json"),
      json(built + "/worker.config.json"),
      account,
    );
    assert.deepEqual(
      inventory(built + "/assets", true),
      receipt.files,
      "packaged files differ from the checked receipt",
    );
    console.log("Static Assets dry run verified for", head, digest);
    if (!live) return;

    const accountPath =
      "https://api.cloudflare.com/client/v4/accounts/" + account;
    async function get(path) {
      const response = await fetch(accountPath + path, {
        redirect: "error",
        signal: AbortSignal.timeout(25000),
        headers: { Authorization: "Bearer " + token },
      });
      assert(
        response.ok,
        "Cloudflare API HTTP " + response.status + " " + path,
      );
      const envelope = await response.json();
      assert.equal(envelope.success, true, "Cloudflare read failed " + path);
      return envelope.result;
    }
    const script = "/workers/scripts/" + worker.name;
    const verifyTarget = async () =>
      assertTarget(
        ...(await Promise.all([
          get("/workers/domains?service=" + worker.name),
          get(script + "/subdomain"),
        ])),
      );
    await verifyTarget();
    const active = (await get(script + "/deployments")).deployments?.[0];
    assert(
      active?.id &&
        active.versions?.length === 1 &&
        active.versions[0].percentage === 100 &&
        active.versions[0].version_id,
      "expected a prior single-version deployment",
    );
    console.log(
      "Rollback version:",
      active.versions[0].version_id,
      "deployment:",
      active.id,
    );
    fresh();
    cf(["deploy", "--prebuilt", "--mode", "production", "--no-provision"], {
      CLOUDFLARE_ACCOUNT_ID: account,
      CLOUDFLARE_API_TOKEN: token,
    });
    await verifyTarget();
    await waitForReadback(origin, receipt);
    await assertCompressed(origin);
    console.log("Canonical deploy verified", head);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
if (import.meta.main) await main();
