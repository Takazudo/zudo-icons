// Hyphens count as spaces, and katakana as hiragana.
export const normalize = (text) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s-]+/g, " ")
    .trim()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt() - 96));

// The first way to read the query that finds something wins: as typed, as one
// word ("log in" for "login"), or as words in any order. A Latin word must
// start a word there, or "in" would find "publishing".
export function match(entries, text) {
  const query = normalize(text);
  const joined = query.replaceAll(" ", "");
  const words = query
    .split(" ")
    .map((word) => (/^\w/.test(word) ? " " + word : word));
  for (const finds of [
    (e) => e.words.includes(query),
    (e) => e.words.replaceAll(" ", "").includes(joined),
    (e) => words.every((word) => (" " + e.words).includes(word)),
  ]) {
    const found = entries.filter(finds);
    if (found.length) return found;
  }
  return [];
}
