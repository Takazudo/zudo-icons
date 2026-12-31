import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { index, match } from "./search.js";

const html = readFileSync("evidence/site/browse/fine-line/index.html", "utf8");
const entries = Array.from(html.matchAll(/data-terms="([^"]+)"/g), (found) => {
  const json = found[1].replaceAll("&quot;", '"').replaceAll("&amp;", "&");
  const [id, labels, aliases, category] = JSON.parse(json);
  const names = [id, ...labels, ...aliases, category];
  return { id, labels, aliases, category, names, ...index(names) };
});
assert.equal(entries.length, 740);
const find = (query, from = entries) => match(from, query).map((e) => e.id);

// A name, label or keyword finds exactly the icons that contain it after folding hyphens and kana.
const hiragana = (text) =>
  text.replace(/[ァ-ヶ]/g, (c) => String.fromCodePoint(c.codePointAt(0) - 96));
const plain = (text) =>
  hiragana(
    text
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\s-]+/g, " "),
  );
const written = entries.map((e) => [e.id, plain(e.names.join(" "))]);
let terms = 0;
for (const { id, labels, aliases } of entries)
  for (const query of [id, ...labels, ...aliases]) {
    terms++;
    assert.deepEqual(
      find(query),
      written
        .filter(([, text]) => text.includes(plain(query)))
        .map(([key]) => key),
      query,
    );
  }

for (const { id, labels } of entries) {
  const words = id.split("-");
  const reversed = words.toReversed();
  for (const query of [
    words.join(" "),
    words.join("  "),
    words.join(""),
    reversed.join(" "),
    reversed.join("-"),
    ...labels.map(hiragana),
  ])
    assert(find(query).includes(id), query);
}
for (const [query, ...ids] of [
  ["だうんろーど", "download"],
  [
    "left arrow",
    "arrow-down-left",
    "arrow-left",
    "arrow-left-right",
    "arrow-up-left",
  ],
  [
    "right arrow",
    "arrow-down-right",
    "arrow-left-right",
    "arrow-right",
    "arrow-up-right",
    "corner-down-right",
  ],
  ["git ブランチ", "git-branch"],
  // One word that is typed as two, without the icons that hold both parts.
  ["log in", "login"],
  ["Wi-Fi", "wifi", "wifi-off"],
  ["light bulb", "lightbulb"],
  // "publishing" holds both words, but is neither "publishin" nor "in".
  ["publish in", "cloud-upload", "inbox", "toc"],
  ["check in", "attendance", "inventory-check"],
  // "Plus" and "add" are two names, and "rope" starts no word in "folder open".
  ["sad", "frown"],
  ["rope"],
  ["arrow zzz"],
])
  assert.deepEqual(find(query), ids, query);
// Word matches take precedence over a partial compound.
assert.deepEqual(find("light b"), ["brightness", "lighthouse", "lightning"]);
for (const query of ["light bu", "light bul"])
  assert.deepEqual(find(query), ["lightbulb"], query);
assert.equal(find(" - ").length, 740);

// "Site map" is a label. It counts as one word only where no icon has it.
const planning = entries.filter((e) => e.category === "planning");
assert.deepEqual(find("site map"), ["map"]);
assert.deepEqual(find("site map", planning), ["sitemap"]);
console.log("Search passed for", terms, "names, labels and keywords");
