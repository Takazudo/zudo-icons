// Hyphens count as spaces, and katakana as hiragana.
const normalize = (text) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s-]+/g, " ")
    .trim()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt() - 96));

// The runs of "Arrow left" are "arrow", "arrowleft" and "left".
export function index(names) {
  const texts = names.map(normalize);
  const runs = texts.flatMap((name) =>
    name
      .split(" ")
      .flatMap((_, from, words) =>
        words.slice(from).map((_, i, rest) => rest.slice(0, i + 1).join("")),
      ),
  );
  return { text: " " + texts.join(" "), runs };
}

// The first way to read the query that finds something wins: as typed, as one
// word ("log in" for "login"), as words in any order, or as the start of one
// word ("light bu"). In any order a Latin word must start a word, or "in" would
// find "publishing".
export function match(entries, query) {
  const typed = normalize(query);
  const joined = typed.replaceAll(" ", "");
  const words = typed
    .split(" ")
    .map((word) => (/^\w/.test(word) ? " " + word : word));
  for (const finds of [
    (entry) => entry.text.includes(typed),
    (entry) => entry.runs.includes(joined),
    (entry) => words.every((word) => entry.text.includes(word)),
    (entry) => entry.runs.some((run) => run.startsWith(joined)),
  ]) {
    const found = entries.filter(finds);
    if (found.length) return found;
  }
  return [];
}
