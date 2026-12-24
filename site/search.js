// Hyphens count as spaces, and katakana as hiragana.
export const normalize = (text) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s-]+/g, " ")
    .trim()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt() - 96));

// Separate words are a fallback, because they find much more than was asked.
export function match(entries, text) {
  const query = normalize(text);
  const whole = entries.filter((e) => e.words.includes(query));
  if (whole.length) return whole;
  const words = query.split(" ");
  return entries.filter((e) => words.every((word) => e.words.includes(word)));
}
