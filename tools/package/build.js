import { isFamily, isDrawable } from "./validate.js";
import { loaders } from "./loaders.js";

const required = ["enabled", "family", "ids"];

// Symbols and objects with a hostile toString must still reach a TypeError.
function show(value) {
  try {
    return typeof value === "string" ? JSON.stringify(value) : String(value);
  } catch {
    return typeof value;
  }
}

export async function resolve(selection) {
  if (selection === undefined) return [];
  if (!selection || Object.getPrototypeOf(selection) !== Object.prototype)
    throw new TypeError(
      "Expected a plain object with enabled, family and ids, got " +
        show(selection),
    );
  if (!Object.hasOwn(selection, "enabled"))
    throw new TypeError("Missing fields: enabled");
  if (typeof selection.enabled !== "boolean")
    throw new TypeError(
      "Expected enabled to be true or false, got " + show(selection.enabled),
    );
  const fields = Reflect.ownKeys(selection);
  if (!selection.enabled) {
    if (fields.length === 1) return [];
    throw new TypeError(
      "enabled: false takes no other fields. Remove: " +
        fields
          .filter((field) => field !== "enabled")
          .map(show)
          .join(", "),
    );
  }
  const missing = required.filter((field) => !fields.includes(field));
  const extra = fields.filter((field) => !required.includes(field));
  if (missing.length || extra.length)
    throw new TypeError(
      [
        missing.length && "Missing fields: " + missing.join(", "),
        extra.length && "Unexpected fields: " + extra.map(show).join(", "),
      ]
        .filter(Boolean)
        .join(". "),
    );
  const { family, ids } = selection;
  if (!isFamily(family))
    throw new TypeError(
      "Unknown family: " +
        show(family) +
        ". Expected one of " +
        Object.keys(loaders).join(", "),
    );
  if (!Array.isArray(ids))
    throw new TypeError("Expected ids to be an array, got " + show(ids));
  for (const [index, id] of ids.entries())
    if (!isDrawable(id))
      throw new TypeError(
        "Unknown icon ID at ids[" +
          index +
          "]: " +
          show(id) +
          ". Find valid IDs in the Gallery: https://zudo-icons.zudolab.dev/browse/fine-line/",
      );
  return Promise.all(
    [...new Set(ids)]
      .sort()
      .map(async (id) => (await loaders[family][id]()).default),
  );
}
