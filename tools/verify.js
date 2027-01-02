import {
  mkdtempSync,
  cpSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const cwd = mkdtempSync(join(tmpdir(), "icons-consumer-"));
assert(!cwd.startsWith(process.cwd() + "/"));
const run = (command, args) =>
  execFileSync(command, args, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, NODE_PATH: "" },
  });
try {
  for (const name of [
    "package.json",
    "package-lock.json",
    "evidence/candidate.tgz",
  ])
    cpSync(name, join(cwd, name.split("/").at(-1)));
  cpSync("tools/consumer", cwd, { recursive: true });
  const rows = (name) =>
    readFileSync("contract/" + name + ".jsonl", "utf8")
      .trim()
      .split("\n")
      .map(JSON.parse);
  const choices = rows("i06/selections");
  assert.equal(choices.length, 2400);
  // Reconstruct the union independently from the registration and staged files.
  const subjects = rows("subjects").map(({ batch, ...row }) => row);
  const legacy = new Map(subjects.map((row) => [row.id, row]));
  const families = new Set(choices.map((cell) => cell.family));
  assert.equal(families.size, 10);
  for (const [name, source] of [
    ["expansion", "staged"],
    ["expansion-740", "expansion-740/staged"],
  ]) {
    const added = rows(name + "/subjects");
    for (const { batch, compare, ...row } of added) {
      for (const id of row.near) legacy.get(id)?.near.push(row.id);
      subjects.push(row);
      for (const family of families)
        choices.push({ family, id: row.id, source });
    }
    // New rows already list each other, so only later expansions extend them.
    for (const { id } of added)
      legacy.set(
        id,
        subjects.find((row) => row.id === id),
      );
  }
  for (const row of legacy.values()) row.near.sort();
  const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  subjects.sort(byId);
  const dates = rows("subject-dates");
  assert.deepEqual(
    dates.map((d) => d.id),
    subjects.map((row) => row.id),
  );
  for (const [i, row] of subjects.entries()) Object.assign(row, dates[i]);
  choices.sort(byId);
  assert.equal(new Set(subjects.map((row) => row.id)).size, 740);
  assert.equal(choices.length, 7400);
  const candidates = rows("candidates");
  const expected = choices.map(({ id, family, source }) => {
    const read = (path) => JSON.parse(readFileSync("contract/" + path, "utf8"));
    const row = source.endsWith("staged")
      ? read(source + "/" + id + "/" + family + ".json")
      : source === "NEW-A"
        ? read("i06/NEW-A.json")
        : source === "original"
          ? rows("originals/" + family).find((r) => r.id === id)
          : candidates.find((r) => r.id === id && r.family === family);
    assert.equal(row.id, id);
    return { family, id, nodes: row.nodes, viewBox: [0, 0, 24, 24] };
  });
  writeFileSync(
    join(cwd, "expected.json"),
    JSON.stringify({
      expected,
      subjects,
    }),
  );
  run("npm", ["ci", "--offline", "--ignore-scripts", "--no-audit"]);
  run("npm", [
    "install",
    "--offline",
    "--ignore-scripts",
    "--no-save",
    "--no-audit",
    "./candidate.tgz",
  ]);
  // Compare the installed bytes too, independently of import resolution.
  const inventory = JSON.parse(readFileSync("evidence/pack.json", "utf8"));
  for (const file of Object.keys(inventory.files)) {
    assert.deepEqual(
      readFileSync(join(cwd, "node_modules/@takazudo/zudo-icons", file)),
      readFileSync(join("dist", file)),
      file,
    );
  }
  run("node", ["checks.js"]);
  // Prove every declaration binds the same literal family and ID as its source.
  const samples = expected.map(
    ({ family, id }, index) => `
    import leaf${index} from "@takazudo/zudo-icons/styles/${family}/icons/${id}"
    const cell${index}: Leaf<"${family}","${id}">=leaf${index}
  `,
  );
  const declarations =
    readFileSync(join(cwd, "types.ts"), "utf8") + samples.join("\n");
  writeFileSync(join(cwd, "types.ts"), declarations);
  run("node", [
    "node_modules/typescript/bin/tsc",
    "--module",
    "nodenext",
    "--strict",
    "--noEmit",
    "types.ts",
  ]);
  run("node", ["browser.js"]);
  for (const file of ["browser.json", "imports.json"])
    cpSync(join(cwd, file), "evidence/" + file);
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
