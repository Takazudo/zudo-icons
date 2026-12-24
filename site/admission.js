// Build an assets-only handoff. No provider CLI, account, token or route binding.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { subjects } from "../dist/metadata.js";
const families =
  "fine-line rounded chisel solid duotone folded pixel reverse copper prism".split(
    " ",
  );

import { imagePath, imageDigest, origin } from "./social.js";
export { origin };
export const folder = "evidence/i07";
export const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const pages = [
  "",
  "concept/",
  "guide/",
  "guide/using-icons/",
  "guide/folded/",
  "guide/off/",
  "guide/appearance/",
  "guide/creating-icons/",
  "license/",
  "credits/",
  "api/",
  ...families.map((f) => "browse/" + f + "/"),
];
const names = [
  ...subjects.map(({ id }) => "compare/" + id + ".json"),
  imagePath,
  "brand.svg",
  "fonts/jost/jost-variable.woff2",
  "fonts/jost/OFL.txt",
  "fonts/jost/PROVENANCE.json",
  "rocket.svg",
  "style.css",
  "colors.css",
  "client.js",
  "theme.js",
  ...["", "ja/"].flatMap((prefix) => [
    prefix + "404.html",
    ...pages.map((path) => prefix + path + "index.html"),
  ]),
].sort();
assert.equal(new Set(names).size, 294);

export function inventory(root, packaged = false) {
  const wanted = packaged ? ["_headers", ...names].sort() : names;
  const files = [];
  function walk(dir) {
    const path = root + "/" + dir;
    assert(lstatSync(path).isDirectory(), path);
    for (const item of readdirSync(path, { withFileTypes: true })) {
      const name = dir + item.name;
      if (item.isDirectory()) {
        assert(
          wanted.some((f) => f.startsWith(name + "/")),
          name,
        );
        walk(name + "/");
      } else {
        assert(item.isFile() && wanted.includes(name), name);
        files.push(name);
      }
    }
  }
  walk("");
  assert.deepEqual(files.sort(), wanted);
  return Object.fromEntries(
    files.map((name) => {
      const bytes = readFileSync(root + "/" + name);
      if (name === imagePath) assert.equal(hash(bytes), imageDigest);
      assert(bytes.length && bytes.length <= 25 * 1024 * 1024, name);
      return [name, { bytes: bytes.length, sha256: hash(bytes) }];
    }),
  );
}

function prepare() {
  assert.equal(
    execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], {
      encoding: "utf8",
    }),
    "",
    "Use a clean checkout",
  );
  const source = "evidence/site";
  inventory(source);
  const out = folder + "/assets";
  // Never reuse an earlier upload tree, even after an interrupted build.
  mkdirSync(folder);
  mkdirSync(out);
  for (const name of names) {
    let data = readFileSync(source + "/" + name);
    if (name.endsWith(".html")) {
      const html = data.toString();
      const ja = name.startsWith("ja/");
      assert(html.includes('<html lang="' + (ja ? "ja" : "en") + '">'), name);
      if (name.endsWith("404.html")) {
        // Static Assets may serve this document at any depth or without a slash.
        assert(
          html.includes('name="robots" content="noindex"') &&
            !html.includes('rel="canonical"') &&
            !html.includes("hreflang") &&
            !/property="og:|name="twitter:/.test(html),
        );
        const recovery = html
          .replaceAll(ja ? "../../../" : "../../", "/")
          .replace(
            'href="../rounded/"',
            'href="' + (ja ? "/ja" : "") + '/browse/rounded/"',
          );
        assert(!recovery.includes("../"));
        data = Buffer.from(recovery);
      } else {
        const canonical = origin + "/" + name.slice(0, -"index.html".length);
        for (const tag of ['property="og:image"', 'name="twitter:image"'])
          assert(
            html.includes(tag + ' content="' + origin + "/" + imagePath + '"'),
            name,
          );
        assert(
          html.includes('property="og:url" content="' + canonical + '"'),
          name,
        );
        assert.equal(html.split('rel="canonical"').length, 2, name);
        assert(html.includes('rel="canonical" href="' + canonical + '"'), name);
        const page = name.slice(ja ? 3 : 0, -"index.html".length);
        const alternates = [
          ["en", ""],
          ["ja", "ja/"],
          ["x-default", ""],
        ];
        assert.equal(html.split('rel="alternate"').length, 4, name);
        for (const [lang, prefix] of alternates)
          assert(
            html.includes(
              `rel="alternate" hreflang="${lang}" href="${origin}/${prefix}${page}"`,
            ),
            name + " hreflang " + lang,
          );
      }
    }
    mkdirSync(out + "/" + name.slice(0, name.lastIndexOf("/") + 1), {
      recursive: true,
    });
    writeFileSync(out + "/" + name, data, { flag: "wx" });
  }
  writeFileSync(out + "/_headers", readFileSync("site/_headers"), {
    flag: "wx",
  });
  const git = (arg) =>
    execFileSync("git", ["rev-parse", arg], { encoding: "utf8" }).trim();
  const manifest = {
    origin,
    commit: git("HEAD"),
    tree: git("HEAD^{tree}"),
    files: inventory(out, true),
  };
  console.log("Asset inventory SHA-256", hash(JSON.stringify(manifest.files)));
  const receipt = JSON.stringify(manifest, null, 2) + "\n";
  writeFileSync(folder + "/receipt.json", receipt, { flag: "wx" });
  console.log("I07 receipt", manifest.commit, manifest.tree, hash(receipt));
}
if (import.meta.main) prepare();
