import test from "node:test";
import assert from "node:assert/strict";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { check, instructions, names } from "./check.mjs";
import { run, choose, advisory } from "./resolve-bumps.mjs";

const read = (p) => readFileSync(p, "utf8");
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), "icons-"));
  t.after(() => rmSync(dir, { recursive: true }));
  return dir;
}
function snapshot(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((x) => x.isFile())
    .map((x) => [x.parentPath, x.name, read(join(x.parentPath, x.name))]);
}
test("regular checkout, explicit wrappers, aliases, drift and scoped imports", (t) => {
  check(".");
  const dir = temp(t);
  for (const file of ["AGENTS.md", "CLAUDE.md", ".agents", ".claude", ".grok"])
    cpSync(file, join(dir, file), { recursive: true });
  const start = snapshot(dir);
  for (let i = 0; i < 2; i++) {
    check(dir, true);
    assert.deepEqual(snapshot(dir), start);
  }
  for (const client of [".agents", ".claude", ".grok"])
    for (const name of [...names, "l-make-release"]) {
      const file = join(dir, client, "skills", name, "SKILL.md");
      const original = read(file);
      if (client !== ".agents" || name === "l-make-release")
        assert.match(
          original,
          /Forward all arguments unchanged, including flags and quoting/,
        );
      rmSync(file);
      assert.throws(() => check(dir));
      writeFileSync(file, original);
    }
  const wrapper = join(dir, ".claude/skills/l-release/SKILL.md");
  writeFileSync(wrapper, "stale");
  assert.throws(() => check(dir));
  check(dir, true);
  const nested = join(dir, "nested");
  mkdirSync(nested);
  writeFileSync(join(nested, "AGENTS.md"), "local");
  const pointer = join(nested, "CLAUDE.md");
  assert.throws(() => instructions(nested));
  for (const bad of ["local", "@CLAUDE.md", "@AGENTS.md\nlocal"]) {
    writeFileSync(pointer, bad);
    assert.throws(() => instructions(nested));
  }
  writeFileSync(pointer, "@AGENTS.md");
  assert.equal(instructions(nested), "local");
  writeFileSync(join(nested, "AGENTS.md"), "@CLAUDE.md");
  assert.throws(() => instructions(nested));
  check(dir);
  mkdirSync(join(dir, ".codex/skills/l-release"), { recursive: true });
  assert.throws(() => check(dir));
});
const meta = {
  "dist-tags": { latest: "1.2.0", next: "2.0.0-next.9" },
  versions: { "1.2.0": {}, "2.0.0-next.9": {}, "2.0.0-next.10": {} },
};
test("stable, numeric prerelease, stale tag and graduation", () => {
  for (const prefix of ["", "~", "^"])
    assert.equal(choose(prefix + "1.0.0", meta).to, prefix + "1.2.0");
  assert.deepEqual(choose("2.0.0-next.9", meta), {
    to: "2.0.0-next.10",
    reason: "stale prerelease tag",
  });
  assert.equal(choose("1.2.0-next.1", meta).reason, "graduation decision");
  assert(!choose("3.0.0", meta).to);
  for (const spec of [
    "latest",
    "*",
    "workspace:*",
    "catalog:",
    "link:a",
    "file:a",
    "npm:other@1",
    "git+ssh://example",
    "https://example",
  ])
    assert(!choose(spec, meta).to);
});
const audit = (total) =>
  advisory(Number(total > 0), {
    metadata: { vulnerabilities: { total } },
    vulnerabilities: total ? { foo: { fixAvailable: true } } : {},
  });
test("nested inventory, composite audit and reviewed writes", async (t) => {
  const root = temp(t),
    name = "@takazudo/foo";
  for (const dir of [
    ".",
    "docs",
    "fixtures",
    "template",
    "generated",
    "vendor",
    "child",
  ]) {
    const path = join(root, dir);
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, "package-lock.json"), "{}");
    writeFileSync(
      join(path, "package.json"),
      JSON.stringify({
        dependencies: {
          [name]: "^1.0.0",
          bar: "~1.0.0",
          other: "workspace:*",
          alias: "npm:bar",
          cat: "catalog:",
        },
        peerDependencies: { [name]: "1.0.0" },
        overrides: { foo: "1.0.0" },
      }),
    );
  }
  mkdirSync(join(root, "child/.git"));
  symlinkSync(root, join(root, "loop"));
  const before = snapshot(root);
  let calls = [],
    reports = 0;
  const mock = {
    get: async (n) => {
      calls.push(n);
      return meta;
    },
    report: () => {
      reports++;
      return audit(1);
    },
  };
  const plan = await run(
    root,
    ["--composite", "--dry-run", "--apply", "ignored", "--json"],
    mock,
  );
  assert.equal(reports, 2);
  assert.deepEqual(calls, [name, "bar"]);
  assert.equal(plan.roots.length, 2);
  assert.equal(plan.rows.filter((r) => r.to).length, 4);
  assert.equal(plan.rows.filter((r) => r.reason.includes("peer")).length, 2);
  assert.deepEqual(snapshot(root), before);
  assert.throws(() => advisory(1, { error: "network" }));
  await assert.rejects(
    run(root, ["--composite", "--apply", plan.digest], {
      ...mock,
      get: (n) => {
        if (n === "bar") throw Error("lookup");
        return meta;
      },
    }),
  );
  await assert.rejects(run(root, ["--apply", "stale"], mock));
  assert.deepEqual(snapshot(root), before);
  const exact = await run(root, [name], mock);
  assert(exact.rows.every((r) => r.name === name));
  await run(root, ["--composite", "--apply", plan.digest], mock);
  const after = await run(root, ["--composite"], {
    ...mock,
    report: () => audit(0),
  });
  assert(after.rows.every((r) => !r.to));
  assert(
    plan.baseline.every(({ data }) => data.vulnerabilities.foo) &&
      after.baseline.every(({ data }) => !data.vulnerabilities.foo),
  );
  for (const d of ["fixtures", "template", "generated", "vendor", "child"])
    assert(!read(join(root, d, "package.json")).includes("1.2.0"));
});
test("npm only, hypothetical scope boundary for pnpm fixtures", () => {
  assert.deepEqual(
    JSON.parse(read("package.json")).packageManager,
    "npm@11.9.0",
  );
  const allowed = (name, minutes) =>
    minutes >= 1440 || name.startsWith("@takazudo/");
  assert(allowed("@takazudo/new", 60));
  assert(!allowed("@other/new", 60));
  assert(!allowed("create-new", 60));
  assert(allowed("normal", 1500));
});
test("actual route and production boundaries", () => {
  const flow = (name) => read(".github/workflows/" + name + ".yml");
  const contract = flow("contract");
  assert.match(
    contract,
    /pull_request:\n    branches: \[main, develop, moya\/icons-640-integration\]\n  push:\n    branches: \[main\]/,
  );
  assert.match(contract, /name: icon-contract/);
  assert.doesNotMatch(contract, /\bif:|labels|paths:|skip ci|contents: write/);
  for (const step of [
    "npm test",
    "test_release_admission.py",
    "rehearse_release.py --active",
    "icons_release.py consumer",
    "contract.test.mjs",
  ])
    assert(contract.includes(step));
  assert.match(flow("main-deploy"), /push:\n    branches: \[main\]/);
  assert.match(flow("publish-icons"), /workflow_run:[\s\S]*branches: \[main\]/);
  assert.match(flow("publish-icons"), /head_sha == github.sha/);
  assert.match(flow("site"), /pull_request:\n    paths:/);
  assert.doesNotMatch(
    read("site/build.js"),
    /AGENTS\.md|CLAUDE\.md|agent-workflows|docSources/,
  );
});

// Model only. The production writer remains publish-icons.yml and its Python gates.
test("frozen PR evidence, serialized delivery and partial recovery with a fake writer", async () => {
  const ledger = new Map(),
    writes = [],
    active = new Map();
  function deliver(round, checks) {
    if (
      round.base !== "main" ||
      !round.ownerMerge ||
      !round.manifestAndNotesOnly
    )
      return;
    assert.equal(checks.base, round.baseSha);
    assert.equal(checks.head, round.head);
    for (const gate of ["icon-contract", "rehearsal", "consumer"])
      assert.equal(checks[gate], "success");
    const key = round.repo + "/" + round.destination;
    if (active.has(key)) return active.get(key);
    const promise = Promise.resolve()
      .then(() => {
        for (const pkg of round.frozen) {
          if (ledger.get(pkg) === "verified") continue;
          assert.equal(ledger.get(pkg), "absent");
          writes.push(pkg);
          ledger.set(pkg, "verified");
        }
      })
      .finally(() => active.delete(key));
    active.set(key, promise);
    return promise;
  }
  const develop = ["one", "two"];
  const round = {
    repo: "icons",
    destination: "npm",
    base: "main",
    baseSha: "main1",
    head: "h",
    ownerMerge: true,
    manifestAndNotesOnly: true,
    frozen: [...develop],
  };
  develop.push("later");
  const green = {
    head: "h",
    base: "main1",
    "icon-contract": "success",
    rehearsal: "success",
    consumer: "success",
  };
  for (const head of ["feature", "sync"])
    deliver({ ...round, base: "develop", head }, green);
  for (const diff of [
    { "icon-contract": "skipped" },
    { consumer: "failure" },
    { base: "other" },
  ])
    assert.throws(() => deliver(round, { ...green, ...diff }));
  const bot = { ...round, head: "bot" };
  assert.throws(() => deliver(bot, green));
  assert.deepEqual(writes, []);
  const fresh = { ...green, head: "bot" };
  ledger.set("one", "absent");
  ledger.set("two", "unknown");
  await assert.rejects(deliver(bot, fresh));
  assert.deepEqual(writes, ["one"]);
  ledger.set("two", "absent");
  const first = deliver(bot, fresh);
  assert.equal(first, deliver(bot, fresh));
  await first;
  assert.deepEqual(writes, ["one", "two"]);
});
