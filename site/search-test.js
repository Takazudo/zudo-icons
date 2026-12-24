import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { match, normalize } from "./search.js";

const html = readFileSync("evidence/site/browse/fine-line/index.html", "utf8");
const entries = Array.from(html.matchAll(/data-terms="([^"]+)"/g), (found) => {
  const json = found[1].replaceAll("&quot;", '"').replaceAll("&amp;", "&");
  const [id, labels, aliases, category] = JSON.parse(json);
  const text = [id, ...labels, ...aliases, category].join(" ");
  return { id, labels, aliases, category, text, words: normalize(text) };
});
assert.equal(entries.length, 240);
const find = (query, from = entries) => match(from, query).map((e) => e.id);

// A name, label or keyword finds exactly the icons that contain it as written.
const plain = (text) => text.normalize("NFKC").toLowerCase();
const written = entries.map((e) => [e.id, plain(e.text)]);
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

const hiragana = (text) =>
  text.replace(/[ァ-ヶ]/g, (c) => String.fromCodePoint(c.codePointAt(0) - 96));
for (const { id, labels } of entries) {
  const words = id.split("-");
  const reversed = words.toReversed();
  for (const query of [
    words.join(" "),
    words.join("  "),
    reversed.join(" "),
    reversed.join("-"),
    ...labels.map(hiragana),
  ])
    assert(find(query).includes(id), query);
}
assert.deepEqual(find("だうんろーど"), ["download"]);
assert.deepEqual(find("left arrow"), ["arrow-left"]);

// Separate words count only if nothing in the list holds the whole query.
assert.deepEqual(find("sign in"), ["login"]);
assert(
  find(
    "sign in",
    entries.filter((e) => e.id !== "login"),
  ).length > 0,
);
assert.deepEqual(find("arrow zzz"), []);
assert.equal(find(" - ").length, 240);
console.log("Search passed for", terms, "names, labels and keywords");
