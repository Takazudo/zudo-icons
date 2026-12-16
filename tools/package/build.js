import { isFamily, isDrawable } from "./validate.js";
import { loaders } from "./loaders.js";

export async function resolve(selection) {
  if (selection === undefined) return [];
  if (
    !selection ||
    Object.getPrototypeOf(selection) !== Object.prototype ||
    !Object.hasOwn(selection, "enabled") ||
    typeof selection.enabled !== "boolean"
  )
    throw new TypeError("Expected boolean enabled");
  const fields = Reflect.ownKeys(selection);
  if (!selection.enabled && fields.length === 1) return [];
  if (
    !selection.enabled ||
    fields.length !== 3 ||
    !fields.includes("ids") ||
    !fields.includes("family")
  )
    throw new TypeError("Expected enabled, family and ids");
  const { family, ids } = selection;
  if (!isFamily(family))
    throw new TypeError("Unknown family: " + String(family));
  if (!Array.isArray(ids)) throw new TypeError("Expected ids array");
  const keys = [...new Set(ids)];
  for (const id of keys)
    if (!isDrawable(id))
      throw new TypeError("Unavailable ids entry: " + String(id));
  return Promise.all(
    keys.sort().map(async (id) => (await loaders[family][id]()).default),
  );
}
