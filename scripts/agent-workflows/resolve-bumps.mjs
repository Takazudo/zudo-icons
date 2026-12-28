import { inspect, replaceReviewed } from "./files.mjs";
import { parseArgs } from "node:util";
import { readdirSync, readFileSync, realpathSync } from "node:fs";
import { join, resolve, relative } from "node:path";
import { createRequire } from "node:module";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

// Use the SemVer implementation shipped with the pinned npm CLI.
const npm = realpathSync(
  execFileSync("which", ["npm"], { encoding: "utf8" }).trim(),
);
const semver = createRequire(npm)("semver");
const ignored = new Set([
  "node_modules",
  ".git",
  ".cache",
  ".next",
  ".turbo",
  "dist",
  "build",
  "coverage",
  "evidence",
  "out",
  ".pnpm-store",
]);
const fields = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
];
const locks = [
  "package-lock.json",
  "npm-shrinkwrap.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
];
export function inventory(root) {
  const roots = [],
    files = [],
    review = [];
  function walk(dir, owner) {
    const entries = readdirSync(dir, { withFileTypes: true });
    const path = relative(root, dir) || ".";
    if (dir !== root && entries.some((e) => e.name === ".git")) return;
    const regular = entries.filter((e) => e.isFile()).map((e) => e.name);
    const lock = regular.filter((f) => locks.includes(f));
    for (const file of lock)
      if (file.endsWith(".json"))
        JSON.parse(readFileSync(join(dir, file), "utf8"));
    if (lock.length) {
      owner = path;
      roots.push({ path, lock });
    }
    for (const e of entries) {
      const file = join(dir, e.name),
        rel = relative(root, file);
      if (e.isSymbolicLink() || ignored.has(e.name)) continue;
      if (e.isDirectory()) {
        if (
          /^(fixtures?|__fixtures__|templates?|examples?|vendor(ed)?|generated|scaffolds?)$/i.test(
            e.name,
          )
        )
          review.push(rel);
        else walk(file, owner);
      } else if (e.isFile() && e.name === "package.json") {
        const id = inspect(root, file);
        assert(id, file);
        const raw = readFileSync(file, "utf8"),
          pkg = JSON.parse(raw);
        assert(pkg && typeof pkg === "object" && !Array.isArray(pkg), rel);
        for (const key of [
          "overrides",
          "resolutions",
          "catalog",
          "catalogs",
          "pnpm",
          "workspaces",
          "peerDependencies",
          "packageManager",
        ])
          if (key in pkg) review.push({ file: rel, key, value: pkg[key] });
        files.push({ rel, id, raw, pkg, owner });
      } else if (
        /^(ZUDO_DEPS_PINS\.md|pnpm-workspace.yaml|\.npmrc)$/.test(e.name)
      )
        review.push(rel);
    }
  }
  walk(root);
  return { roots, files, review };
}
export function choose(spec, meta, third = false) {
  const [, prefix, v] = spec.match(/^([~^]?)(\d+\.\d+\.\d+(?:[-+].*)?)$/) || [];
  if (!v || !semver.valid(v)) return { reason: "preserve spec" };
  const versions = Object.keys(meta.versions).filter((x) => semver.valid(x));
  const tags = meta["dist-tags"],
    latest = tags.latest;
  assert(
    versions.includes(latest) && !semver.prerelease(latest),
    "invalid stable latest",
  );
  const pre = semver.prerelease(v);
  let best = latest,
    reason = "stable latest";
  if (pre) {
    const line = (x) => semver.parse(x).version.split("-")[0];
    if (semver.gte(latest, line(v)) || versions.includes(line(v)))
      return { reason: "graduation decision" };
    best = versions
      .filter(
        (x) => line(x) === line(v) && semver.prerelease(x)?.[0] === pre[0],
      )
      .sort(semver.rcompare)[0];
    assert(best, "missing prerelease line");
    reason = tags[pre[0]] === best ? "prerelease" : "stale prerelease tag";
  } else if (third) {
    best = versions
      .filter(
        (x) =>
          !semver.prerelease(x) &&
          semver.major(x) === semver.major(v) &&
          semver.lte(x, latest),
      )
      .sort(semver.rcompare)[0];
  } else if (
    versions.some((x) => !semver.prerelease(x) && semver.gt(x, latest))
  )
    reason = "stable latest (higher release exists)";
  if (!best || semver.lt(best, v)) return { reason: "no downgrade" };
  return semver.gt(best, v) ? { to: prefix + best, reason } : { reason };
}
function audit(cwd) {
  const { status, stdout } = spawnSync("npm", ["audit", "--json"], {
    cwd,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  return advisory(status, JSON.parse(stdout));
}
export function advisory(status, data) {
  assert(
    [0, 1].includes(status) &&
      !data.error &&
      data.vulnerabilities &&
      Number.isInteger(data.metadata?.vulnerabilities?.total) &&
      Boolean(status) === Boolean(data.metadata.vulnerabilities.total),
    "audit unavailable",
  );
  return data;
}
async function lookup(name) {
  const res = await fetch(
    "https://registry.npmjs.org/" + encodeURIComponent(name),
    { signal: AbortSignal.timeout(30000) },
  );
  assert(res.ok, name + " registry " + res.status);
  return res.json();
}
export async function run(root, args, { get = lookup, report = audit } = {}) {
  const { values, positionals } = parseArgs({
    args,
    options: {
      composite: { type: "boolean" },
      json: { type: "boolean" },
      "dry-run": { type: "boolean" },
      apply: { type: "string" },
    },
    allowPositionals: true,
  });
  const filters = new Set(positionals);
  if (filters.has("all")) {
    assert(filters.size === 1);
    filters.clear();
  }
  const { roots, files, review } = inventory(root);
  const baseline = [],
    rows = [],
    cache = new Map(),
    changed = new Set();
  const unsupported =
    roots.some((r) =>
      r.lock.some(
        (l) => !["package-lock.json", "npm-shrinkwrap.json"].includes(l),
      ),
    ) ||
    files.some(
      (f) =>
        !f.owner ||
        (f.pkg.packageManager && !f.pkg.packageManager.startsWith("npm@")),
    );
  if (values.composite) {
    assert(!unsupported, "review non-npm or unowned roots");
    for (const { path } of roots)
      baseline.push({ path, data: await report(join(root, path)) });
  }
  for (const file of files)
    for (const field of fields) {
      const deps = file.pkg[field] ?? {};
      assert(typeof deps === "object" && !Array.isArray(deps), field);
      for (const [name, from] of Object.entries(deps)) {
        assert(typeof from === "string", name);
        const third = !name.startsWith("@takazudo/");
        if (
          (third && !values.composite) ||
          (filters.size && !filters.has(name))
        )
          continue;
        let result;
        if (field === "peerDependencies")
          result = { reason: "review peer separately" };
        else if (!/^[~^]?\d+\.\d+\.\d+([-+].*)?$/.test(from))
          result = { reason: "preserve spec" };
        else {
          if (!cache.has(name)) cache.set(name, await get(name));
          result = choose(from, cache.get(name), third);
        }
        rows.push({
          file: file.rel,
          root: file.owner,
          field,
          name,
          from,
          ...result,
        });
        if (result.to) {
          deps[name] = result.to;
          changed.add(file);
        }
      }
    }
  for (const name of filters)
    assert(
      rows.some((r) => r.name === name),
      "unknown filter " + name,
    );
  const plan = { roots, review, baseline, rows, unsupported };
  const digest = createHash("sha256")
    .update(
      JSON.stringify([
        plan,
        files.map((f) => [f.id, f.raw]),
        roots.map((r) =>
          r.lock.map((l) => readFileSync(join(root, r.path, l), "utf8")),
        ),
      ]),
    )
    .digest("hex");
  if (values.apply !== undefined && !values["dry-run"]) {
    assert.equal(values.apply, digest, "review the current plan");
    assert(
      !unsupported && !rows.some((r) => r.reason === "graduation decision"),
      "manual decision required",
    );
    replaceReviewed(
      root,
      files.map((f) => ({
        path: join(root, f.rel),
        id: f.id,
        raw: f.raw,
        body: changed.has(f)
          ? JSON.stringify(f.pkg, null, f.raw.match(/\n([ \t]+)"/)?.[1] ?? 2) +
            "\n"
          : undefined,
      })),
    );
  }
  return { ...plan, digest };
}
if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const plan = await run(process.cwd(), args);
  if (args.includes("--json")) console.log(JSON.stringify(plan));
  else {
    console.table(plan.rows);
    console.dir({ ...plan, rows: undefined }, { depth: null });
  }
}
