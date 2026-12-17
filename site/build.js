import { tiles, features } from "./showcase.js";
import recipes from "./recipes.js";
import { highlight } from "./highlight.js";
import { buildSync } from "esbuild";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { resolve as absolute } from "node:path";
import { subjects, design } from "../dist/metadata.js";
import { isDrawable } from "../dist/validate.js";
import { resolve } from "../dist/build.js";

const out = "evidence/site/";
mkdirSync("evidence", { recursive: true });
const work = mkdtempSync("evidence/zfb-");
try {
  await build();
} finally {
  rmSync(work, { recursive: true, force: true });
}
async function build() {
  mkdirSync(work + "/components");
  copyFileSync("site/zfb.config.json", work + "/zfb.config.json");
  copyFileSync("tools/consumer/render.js", work + "/components/render.js");
  copyFileSync("site/page.tsx", work + "/components/page.tsx");
  const routes = [];
  function route(path, props) {
    const dir = work + "/pages/" + path;
    const base = "../".repeat(path.split("/").length - 1);
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      dir + "index.tsx",
      `import Page from "${base}../components/page.tsx";
    import data from "./data.json";
    export default function Route(){return <Page {...data}/>}`,
    );
    writeFileSync(
      dir + "data.json",
      JSON.stringify({ ...props, base: base || "./" }),
    );
    routes.push({
      path,
      base: base || "./",
      lang: props.lang,
      family: props.family,
      recovery: props.recovery,
    });
  }
  const rows = subjects.filter((r) => isDrawable(r.id));
  const families = design.families;
  const ids = ["rocket", "book-open", "components", "rocket"];
  const guides = [];
  for (const variant of ["rounded", "folded", "off"]) {
    const options =
      variant === "off"
        ? { enabled: false }
        : { enabled: true, family: variant, ids };
    guides.push({
      variant,
      prepare: await highlight(
        "npm ci --ignore-scripts\nnpm run build\nnpm pack ./dist --ignore-scripts\n",
        "bash",
      ),
      install: await highlight(
        "npm install /path/to/takazudo-zudo-icons-0.0.0-private.0.tgz",
        "bash",
      ),
      resolver: await highlight(
        'import { resolve } from "@takazudo/zudo-icons/build"\nawait resolve(' +
          JSON.stringify(options) +
          ")",
      ),
      leaves: await resolve(options),
    });
  }
  const homeArt = {};
  const comparisons = {};
  mkdirSync(out + "compare", { recursive: true });
  for (const { id, prismSlot } of rows) {
    const drawings = {};
    for (const family of Object.keys(families)) {
      const leaf = (
        await import("../dist/styles/" + family + "/icons/" + id + ".js")
      ).default;
      drawings[family] = leaf;
      if (
        id === "rocket" ||
        features[family].examples.includes(id) ||
        tiles.some((tile) => tile.id === id && tile.family === family)
      )
        homeArt[family + "/" + id] = leaf;
    }
    const bytes = JSON.stringify({ prismSlot, drawings });
    writeFileSync(out + "compare/" + id + ".json", bytes);
    comparisons[id] = createHash("sha256").update(bytes).digest("hex");
  }
  const rocket = guides[0].leaves.find((l) => l.id === "rocket");
  for (const lang of ["en", "ja"]) {
    const prefix = lang === "ja" ? "ja/" : "";
    const add = (path, data = {}) =>
      route(prefix + path, { lang, path, ...data });
    add("", {
      homeArt,
      tiles,
      features,
      families,
      subjects: rows.map(({ id, label, prismSlot }) => ({
        id,
        label: label[lang],
        prismSlot,
      })),
    });
    add("guide/creating-icons/", { recipes, families });
    add("guide/appearance/", {
      rocket,
      appearance: await highlight(
        "color: #1359ad /* light */\ncolor: #72dbff /* dark */",
        "css",
      ),
    });
    add("api/", {
      api: await highlight(`import {subjects, design} from "@takazudo/zudo-icons/metadata"
import {isDrawable, isId, isFamily} from "@takazudo/zudo-icons/validate"
import icon from "@takazudo/zudo-icons/styles/rounded/icons/rocket"
import family from "@takazudo/zudo-icons/styles/rounded/registry"`),
    });
    add("license/", { license: readFileSync("LICENSE", "utf8") });
    add("credits/");
    add("recovery/", { recovery: true });
    for (const guide of guides)
      add(
        guide.variant === "rounded" ? "guide/" : "guide/" + guide.variant + "/",
        { ...guide, ids, families },
      );
    for (const family of Object.keys(families)) {
      const registry = (
        await import("../dist/styles/" + family + "/registry.js")
      ).default;
      add("browse/" + family + "/", {
        family,
        families,
        rows: await Promise.all(
          rows.map(async ({ id, label, aliases, category, prismSlot }) => ({
            id,
            label: label[lang],
            aliases: aliases[lang],
            terms: [
              id,
              Object.values(label),
              Object.values(aliases).flat(),
              category,
            ],
            prismSlot,
            leaf: registry[id],
            snippet: await highlight(
              'import icon from "@takazudo/zudo-icons/styles/' +
                family +
                "/icons/" +
                id +
                '"',
            ),
          })),
        ),
      });
    }
  }
  execFileSync(absolute("node_modules/.bin/zfb"), ["build"], {
    cwd: work,
    stdio: "inherit",
  });
  const dist = work + "/dist/";
  const assets = readdirSync(dist + "assets");
  assert.equal(assets.length, 1);
  assert.match(assets[0], /^styles-[\da-f]+\.css$/);
  // Keep the same portable tree for root and subdirectory hosts. Only copy public files.
  const link = '<link rel="stylesheet" href="/assets/' + assets[0] + '">';
  const hashes = {};
  mkdirSync(out, { recursive: true });
  writeFileSync(
    out + "style.css",
    readFileSync(dist + "assets/" + assets[0], "utf8") +
      readFileSync("site/style.css", "utf8"),
  );
  for (const { path, lang, family, base, recovery } of routes) {
    const html = readFileSync(dist + path + "index.html", "utf8");
    assert(html.includes(link), path);
    assert.doesNotMatch(
      html,
      /data-zfb-island|data-props=|<script type="module"/,
    );
    const relative = recovery ? (lang === "ja" ? "../../../" : "../../") : base;
    const result = html.replace(
      link,
      '<link rel="stylesheet" href="' + relative + 'style.css">',
    );
    const target = recovery ? path.slice(0, -"recovery/".length) : path;
    mkdirSync(out + target, { recursive: true });
    writeFileSync(
      out + target + (recovery ? "404.html" : "index.html"),
      result,
    );
    if (!recovery)
      hashes[path] = createHash("sha256").update(result).digest("hex");
  }
  function accents(mode) {
    return `--spot:${design.copper[mode]};${design.prism.map((c, i) => `--p${i}:${c[mode]};`).join("")}`;
  }
  writeFileSync(
    out + "colors.css",
    `html{${accents("light")}}html[data-theme=dark]{${accents("dark")}}@media(prefers-color-scheme:dark){html:not([data-theme]){${accents("dark")}}}`,
  );
  copyFileSync("site/brand.svg", out + "brand.svg");
  copyFileSync("site/theme.js", out + "theme.js");
  copyFileSync("dist/styles/rounded/icons/rocket.svg", out + "rocket.svg");
  writeFileSync(
    out + "client.js",
    buildSync({
      entryPoints: ["site/client.js"],
      bundle: true,
      write: false,
      format: "iife",
      minify: true,
      define: {
        comparisons: JSON.stringify(comparisons),
        hashes: JSON.stringify(hashes),
      },
    }).outputFiles[0].contents,
  );
}
