import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
} from "node:fs";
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
export function check(root, write = false) {
  const common = instructions(root);
  const descriptions = new Map();
  for (const name of names) {
    const source = ".agents/skills/" + name + "/SKILL.md";
    assert(common.includes(source), source);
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
    for (const folder of [join(root, client), base]) {
      if (existsSync(folder)) assert(lstatSync(folder).isDirectory(), folder);
    }
    for (const name of [...names, legacy]) {
      const dir = join(base, name);
      if (client === ".codex") {
        assert(!existsSync(dir), dir);
        continue;
      }
      if (existsSync(dir)) assert(lstatSync(dir).isDirectory(), dir);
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
      if (write) {
        mkdirSync(dir, { recursive: true });
        if (existsSync(file)) read(file);
        writeFileSync(file, body);
      }
      assert.equal(read(file), body, file);
    }
    if (existsSync(base))
      for (const entry of readdirSync(base)) {
        const path = join(base, entry, "SKILL.md");
        if (existsSync(path) && ![...names, legacy].includes(entry))
          assert(
            ![...names, legacy].includes(
              read(path).match(/^name: (.+)$/m)?.[1],
            ),
            path,
          );
      }
  }
}
if (resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  check(process.cwd(), process.argv.includes("--write"));
