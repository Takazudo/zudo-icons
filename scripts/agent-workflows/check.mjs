import { createRequire } from "node:module";
import { directories, inspect, replaceReviewed, stat } from "./files.mjs";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { resolve, relative, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

export const names = [
  "l-release",
  "l-release-audit",
  "l-release-recover",
  "l-zudo-bump",
  "l-deps-bump",
];
const legacy = "l-make-release";
const read = (path) => {
  assert(lstatSync(path).isFile(), path);
  return readFileSync(path, "utf8");
};
export function instructions(dir) {
  const common = read(join(dir, "AGENTS.md"));
  assert(common.trim() && !/@CLAUDE\.md|@AGENTS\.md/i.test(common), dir);
  assert.equal(read(join(dir, "CLAUDE.md")).trim(), "@AGENTS.md");
  return common;
}
// Use the locked project parser only when other skills need inspection.
function registration(text, path) {
  const header = text.match(/^\uFEFF?---[ \t]*\r?\n([\s\S]*?)^---[ \t]*\r?$/m);
  if (!header || header.index !== 0) return;
  const { parsers } = createRequire(import.meta.url)("prettier/plugins/yaml");
  const docs = parsers.yaml.parse(header[1]).children;
  assert.equal(docs.length, 1, path);
  const mapping = docs[0].children.find((node) => node.type === "documentBody")
    .children[0];
  assert(["mapping", "flowMapping"].includes(mapping?.type), path);
  for (const pair of mapping.children) {
    const [key, value] = pair.children;
    if (key.children[0]?.value !== "name") continue;
    const name = value?.children[0]?.value;
    assert(
      typeof name === "string" && ![...names, legacy].includes(name.trim()),
      path,
    );
  }
}
export function check(root, write = false) {
  const outputs = [];
  directories(root, root);
  const common = instructions(root);
  const descriptions = new Map();
  for (const name of names) {
    const source = ".agents/skills/" + name + "/SKILL.md";
    assert(common.includes(source), source);
    directories(root, dirname(join(root, source)));
    const body = read(join(root, source));
    const header = body.match(
      /^---\nname: (.+)\ndescription: (.+)\n---\n([\s\S]+)/,
    );
    assert.equal(header?.[1], name);
    assert(
      header[3].trim() && !header[3].includes("Forward all arguments"),
      source,
    );
    descriptions.set(name, header[2]);
  }
  for (const client of [".agents", ".claude", ".grok", ".codex"]) {
    const base = join(root, client, "skills");
    const present = directories(root, base);
    for (const name of [...names, legacy]) {
      const dir = join(base, name);
      if (client === ".codex") {
        assert(!stat(dir), dir);
        continue;
      }
      directories(root, dir);
      if (client === ".agents" && name !== legacy) continue;
      const target = name === legacy ? "l-release" : name;
      const source = ".agents/skills/" + target + "/SKILL.md";
      const pointer = relative(dir, join(root, source));
      const file = join(dir, "SKILL.md");
      const body = `---
name: ${name}
description: ${name === legacy ? "Legacy alias. " : ""}${descriptions.get(target)}
---
On explicit invocation read [${target}](${pointer}) (repository root \`${source}\`). Stop if missing. Forward all arguments unchanged, including flags and quoting, and follow that file.
`;
      const id = inspect(root, file);
      outputs.push({ path: file, id, raw: id ? read(file) : undefined, body });
    }
    if (present)
      for (const entry of readdirSync(base, { withFileTypes: true })) {
        if ([...names, legacy].includes(entry.name)) continue;
        assert(!entry.isSymbolicLink(), entry.name);
        if (!entry.isDirectory()) continue;
        const path = join(base, entry.name, "SKILL.md");
        if (stat(path)) registration(read(path), path);
      }
  }
  if (write) replaceReviewed(root, outputs);
  for (const { path, body } of outputs) assert.equal(read(path), body, path);
}
if (resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  check(process.cwd(), process.argv.includes("--write"));
