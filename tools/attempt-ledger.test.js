import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { attempt, simulateAttempt } from "./attempt-ledger.js";

const input = {
  operation: "publish",
  source: "1".repeat(40),
  runId: 1,
  artifactId: 2,
  receiptDigest: "a".repeat(64),
};
const { ref, record } = attempt(input);
const execute = promisify(execFile);
async function repo(t) {
  const cwd = mkdtempSync(join(tmpdir(), "local-attempt-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  // Do not inherit repository paths, config or hooks.
  const git = async (...args) =>
    (
      await execute("git", args, {
        cwd,
        env: { PATH: process.env.PATH, HOME: cwd, GIT_CONFIG_NOSYSTEM: "1" },
      })
    ).stdout;
  await git("init", "--bare", "--object-format=sha1", "--template=");
  return () => ({
    async read(name) {
      const rows = await git(
        "for-each-ref",
        "--format=%(refname)",
        "refs/tags/zudo-icons-attempt/",
      );
      if (!rows.split("\n").includes(name)) return null;
      return git("cat-file", "blob", name);
    },
    async create(name, bytes) {
      const path = join(cwd, randomUUID());
      writeFileSync(path, bytes, { flag: "wx" });
      const oid = (await git("hash-object", "-w", path)).trim();
      await git("update-ref", name, oid, "0".repeat(40));
      return true;
    },
  });
}
test("one winner under concurrent create, fresh process readback and restart", async (t) => {
  const open = await repo(t);
  let arrivals = 0,
    release;
  const both = new Promise((resolve) => {
    release = resolve;
  });
  const contenders = [input, { ...input, runId: 99 }];
  const results = await Promise.all(
    contenders.map((x) => {
      const db = open();
      return simulateAttempt(
        {
          ...db,
          async create(...args) {
            if (++arrivals === 2) release();
            await both;
            return db.create(...args);
          },
        },
        x,
        "fresh",
      );
    }),
  );
  assert.deepEqual([...results].sort(), ["CONFLICT_HOLD", "FIXTURE_CREATED"]);
  const winner = contenders[results.indexOf("FIXTURE_CREATED")];
  assert.equal(await open().read(ref), attempt(winner).record);
  assert.equal(await simulateAttempt(open(), winner, "fresh"), "RECORDED_HOLD");
});
test("lost response holds even with matching readback", async (t) => {
  const open = await repo(t),
    db = open();
  const timeout = () => {
    throw Error("timeout");
  };
  assert.equal(
    await simulateAttempt({ ...db, create: timeout }, input, "fresh"),
    "UNKNOWN_HOLD",
  );
  assert.equal(await simulateAttempt(db, input, "uncertain"), "UNKNOWN_HOLD");
  assert.equal(await db.read(ref), null);
  assert.equal(
    await simulateAttempt(
      {
        ...db,
        async create(...args) {
          await db.create(...args);
          timeout();
        },
      },
      input,
      "fresh",
    ),
    "RECORDED_HOLD",
  );
  assert.equal(await open().read(ref), record);
  assert.equal(
    await simulateAttempt({ ...db, read: timeout }, input, "fresh"),
    "UNKNOWN_HOLD",
  );
  assert.equal(
    await simulateAttempt(
      open(),
      { ...input, source: "2".repeat(40) },
      "fresh",
    ),
    "CONFLICT_HOLD",
  );
});
test("closed record fields and operation slots", () => {
  assert.equal(attempt({ ...input, unrelated: "ignored" }).record, record);
  assert.notEqual(attempt({ ...input, operation: "tag" }).ref, ref);
  assert.throws(() => attempt({ ...input, operation: "../publish" }));
  assert.throws(() => attempt({ ...input, receiptDigest: "" }));
});

test("ambiguous acknowledgement cannot win on matching bytes", async (t) => {
  const open = await repo(t),
    db = open();
  assert.equal(
    await simulateAttempt(
      {
        ...db,
        async create(...args) {
          await db.create(...args);
          return null;
        },
      },
      input,
      "fresh",
    ),
    "RECORDED_HOLD",
  );
  assert.equal(await open().read(ref), record);
});
