import { highlightCode } from "@takazudo/zfb-md-wasm/highlight";

// Share identical examples across locales and guide variants during one build.
const cache = new Map();
export async function highlight(source, language = "javascript") {
  const key = language + "\0" + source;
  if (cache.has(key)) return cache.get(key);
  let block;
  try {
    const { html, diagnostics } = await highlightCode(source, {
      language,
      mode: "class",
    });
    if (!html || diagnostics.length)
      throw new Error(JSON.stringify(diagnostics));
    block = { html };
  } catch (error) {
    console.warn("Plain text fallback for", language, error.message);
    block = { source };
  }
  cache.set(key, block);
  return block;
}
