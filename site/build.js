import { social, imagePath, imageDigest } from "./social.js";
import { tiles, features } from "./showcase.js";
import recipes from "./recipes.js";
import { highlight } from "./highlight.js";
import { markup } from "./markup.js";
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
  writeFileSync(
    work + "/components/page.tsx",
    ["page", "gallery", "home", "articles"]
      .map((name) => readFileSync("site/" + name + ".tsx", "utf8"))
      .join("\n"),
  );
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
      JSON.stringify({
        ...props,
        social: props.recovery
          ? undefined
          : social(props.lang, props.path, props.families[props.family]),
        base: base || "./",
      }),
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
  // Reject stale historical output and substitutions even at the right count.
  const expected = [
    "subjects.jsonl",
    "expansion/subjects.jsonl",
    "expansion-740/subjects.jsonl",
  ]
    .flatMap((name) =>
      readFileSync("contract/" + name, "utf8")
        .trim()
        .split("\n")
        .map(JSON.parse),
    )
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const metadata = ({ id, category, label, aliases, prismSlot }) => ({
    id,
    category,
    label,
    aliases,
    prismSlot,
  });
  assert.equal(new Set(expected.map(({ id }) => id)).size, 740);
  assert.deepEqual(rows.map(metadata), expected.map(metadata));
  assert.deepEqual(
    rows.map(({ id, createdDate, updatedDate }) => ({
      id,
      createdDate,
      updatedDate,
    })),
    readFileSync("contract/subject-dates.jsonl", "utf8")
      .trim()
      .split("\n")
      .map(JSON.parse),
  );
  const families = design.families;
  assert.equal(Object.keys(families).length, 10);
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
  const docArt = {};
  const comparisons = {};
  mkdirSync(out + "compare", { recursive: true });
  for (const { id, prismSlot } of rows) {
    const drawings = {};
    for (const family of Object.keys(families)) {
      const leaf = (
        await import("../dist/styles/" + family + "/icons/" + id + ".js")
      ).default;
      drawings[family] = leaf;
      const glyph =
        family === "rounded" &&
        "refresh shapes chevron-right chevron-down palette code pen file-text team menu layers copy languages close check moon sun monitor"
          .split(" ")
          .includes(id);
      if (
        glyph ||
        ["rocket", "book-open", "synth", "camera", "heart"].includes(id) ||
        (family === "fine-line" && id === "brush") ||
        recipes.families.some(
          (r) => r.id === family && r.references.some((ref) => ref.id === id),
        )
      )
        docArt[family + "/" + id] = leaf;
      if (
        glyph ||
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
    const localized = rows.map(({ id, label, category, prismSlot }) => ({
      id,
      label: label[lang],
      category,
      prismSlot,
    }));
    const add = (path, data = {}) =>
      route(prefix + path, {
        lang,
        path,
        families,
        subjects: localized,
        utilities: Object.fromEntries(
          [
            "languages",
            "close",
            "check",
            "chevron-down",
            "sun",
            "moon",
            "monitor",
          ].map((id) => [id, docArt["rounded/" + id]]),
        ),
        ...(path && !data.family ? { docArt } : {}),
        ...data,
      });
    for (const path of ["", "concept/"])
      add(path, { homeArt, tiles, features });
    add("guide/using-icons/", {
      ...guides[0],
      ids,
      exampleSVG: markup(docArt["fine-line/brush"]),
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
        {
          ...guide,
          ids,
          families,
          exampleSVG: markup(docArt["rounded/rocket"]),
        },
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
            category,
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

  mkdirSync(out, { recursive: true });
  writeFileSync(
    out + "style.css",
    readFileSync(dist + "assets/" + assets[0], "utf8") +
      ["style", "home", "gallery", "exports", "articles"]
        .map((name) => readFileSync("site/" + name + ".css", "utf8"))
        .join("\n"),
  );
  const hashes = {};
  for (const { path, lang, family, base, recovery } of routes) {
    const html = readFileSync(dist + path + "index.html", "utf8");
    assert(html.includes(link), path);
    assert.doesNotMatch(
      html,
      /data-zfb-island|data-props=|<script type="module"/,
    );
    const relative = recovery ? (lang === "ja" ? "../../../" : "../../") : base;
    // WebKit starts the deferred client.js without waiting for style sheets.
    // It waits before theme.js, which blocks the parser, so styles go first.
    const result = html
      .replace(link, "")
      .replace(
        "<script ",
        '<link rel="stylesheet" href="' + relative + 'style.css"><script ',
      );
    if (!recovery)
      hashes[path] = createHash("sha256").update(result).digest("hex");
    const target = recovery ? path.slice(0, -"recovery/".length) : path;
    mkdirSync(out + target, { recursive: true });
    writeFileSync(
      out + target + (recovery ? "404.html" : "index.html"),
      result,
    );
  }
  function accents(mode) {
    return `--spot:${design.copper[mode]};${design.prism.map((c, i) => `--p${i}:${c[mode]};`).join("")}`;
  }
  writeFileSync(
    out + "colors.css",
    `html{${accents("light")}}html[data-theme=dark]{${accents("dark")}}@media(prefers-color-scheme:dark){html:not([data-theme]){${accents("dark")}}}`,
  );
  const jpeg = readFileSync("site/" + imagePath);
  assert.equal(jpeg.length, 39746);
  assert.equal(createHash("sha256").update(jpeg).digest("hex"), imageDigest);
  mkdirSync(out + "og", { recursive: true });
  writeFileSync(out + imagePath, jpeg);
  mkdirSync(out + "fonts/jost", { recursive: true });
  for (const name of ["jost-variable.woff2", "PROVENANCE.json", "OFL.txt"])
    copyFileSync("site/fonts/jost/" + name, out + "fonts/jost/" + name);
  copyFileSync("site/brand.svg", out + "brand.svg");
  copyFileSync("site/theme.js", out + "theme.js");
  copyFileSync("dist/styles/rounded/icons/rocket.svg", out + "rocket.svg");
  writeFileSync(
    out + "client.js",
    buildSync({
      stdin: {
        contents: ["client", "exports", "home", "gallery", "articles", "router"]
          .map((name) => 'import "./' + name + '.js";')
          .join("\n"),
        resolveDir: absolute("site"),
      },
      bundle: true,
      write: false,
      format: "iife",
      minify: true,
      define: {
        comparisons: JSON.stringify(comparisons),
        hashes: JSON.stringify(hashes),
        subjectMetadata: JSON.stringify(
          rows.map(
            ({ id, label, category, prismSlot, createdDate, updatedDate }) => ({
              id,
              createdDate,
              updatedDate,
              label,
              category,
              prismSlot,
            }),
          ),
        ),
        familyMetadata: JSON.stringify(families),
      },
    }).outputFiles[0].contents,
  );
}
