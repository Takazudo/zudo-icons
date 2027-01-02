import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import design from "../contract/design.json" with { type: "json" };
import recipes from "./recipes.js";

function records(path) {
  return readFileSync(new URL("../contract/" + path, import.meta.url), "utf8")
    .trim()
    .split("\n")
    .map(JSON.parse);
}
const subjects = new Set(
  [
    ...records("subjects.jsonl"),
    ...records("expansion/subjects.jsonl"),
    ...records("expansion-740/subjects.jsonl"),
  ].map(({ id }) => id),
);
const selections = new Map(
  records("i06/selections.jsonl").map((row) => [
    row.family + "/" + row.id,
    row,
  ]),
);

assert.equal(recipes.families.length, 10);
assert.deepEqual(
  recipes.families.map(({ id }) => id),
  Object.keys(design.families),
);
assert(
  !subjects.has("metronome"),
  "Revisit the hypothetical example if it enters the catalog",
);

function localized(text, lang) {
  assert.equal(typeof text, "string");
  assert.match(text, lang === "ja" ? /[ぁ-んァ-ン]/u : /[a-zA-Z]{3}/);
  if (lang === "en") assert.doesNotMatch(text, /[ぁ-んァ-ン]/u);
}

function checkPrompt(prompt, lang) {
  localized(prompt, lang);
  for (const part of [
    "[subject]",
    "[context]",
    "[feature]",
    "[neighbor]",
    "SVG",
    `viewBox="${design.viewBox.join(" ")}"`,
    'xmlns="http://www.w3.org/2000/svg"',
    "/contract/design.json",
    "ink",
    "spot",
    "hue",
    "copper",
    "prism",
    "currentColor",
    "evenodd",
    "CSS",
    "URL",
    "https://github.com/Takazudo/zudo-icons/blob/main/",
    ...design.sizes.map(String),
    ...(lang === "en"
      ? [
          "original",
          "scripts",
          "light",
          "dark",
          "mono",
          "forced colors",
          "contrast",
          "report",
        ]
      : [
          "描き起こ",
          "スクリプト",
          "ライト",
          "ダーク",
          "単色",
          "強制カラー",
          "コントラスト",
          "報告",
        ]),
  ])
    assert(prompt.includes(part), `Missing ${part} from ${lang} prompt`);
}

for (const lang of ["en", "ja"]) {
  const guide = recipes[lang];
  localized(guide.intro, lang);
  localized(guide.example, lang);
  assert(guide.example.includes(lang === "ja" ? "メトロノーム" : "metronome"));
  for (const steps of [guide.local, guide.official, guide.checks]) {
    assert(steps.length);
    for (const step of steps) localized(step, lang);
  }
  checkPrompt(guide.prompt, lang);
  assert(
    guide.prompt.includes("[family]") &&
      guide.prompt.includes("/site/recipes.json"),
  );
}
for (const family of recipes.families) {
  assert(new Set(family.references.map(({ id }) => id)).size >= 2);
  for (const { id, url } of family.references) {
    assert(subjects.has(id), id);
    const row = selections.get(family.id + "/" + id);
    assert.equal(row.source, "staged");
    const path = `contract/staged/${id}/${family.id}.json`;
    assert.equal(
      url,
      "https://github.com/Takazudo/zudo-icons/blob/main/" + path,
    );
    const bytes = readFileSync(new URL("../" + path, import.meta.url));
    assert.equal(createHash("sha256").update(bytes).digest("hex"), row.sha256);
    const drawing = JSON.parse(bytes);
    assert.equal(drawing.family, family.id);
    assert.equal(drawing.id, id);
    assert(drawing.nodes.length > 0);
  }
  for (const lang of ["en", "ja"]) {
    const { construction, avoid, inspect, metronome, prompt } = family[lang];
    checkPrompt(prompt, lang);
    assert(!prompt.includes("[family]"));
    localized(metronome, lang);
    for (const rule of [construction, avoid, inspect]) {
      localized(rule, lang);
      assert(prompt.includes(rule));
    }
    for (const ref of family.references) assert(prompt.includes(ref.url));
  }
}
console.log(
  "Verified ten bilingual drawing recipes, selected sources and standalone prompts",
);
