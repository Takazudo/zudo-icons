# Zudo Icons seed preview

This private test build has 240 subject records and 15 drawable IDs in each of ten families. Use visible text for every meaning. Artwork is decorative while essential mark contrast is under review.

```js
import { subjects, design } from "@takazudo/zudo-icons/metadata";
import { isDrawable, isFamily, isId } from "@takazudo/zudo-icons/validate";
import rocket from "@takazudo/zudo-icons/styles/rounded/icons/rocket";
import rounded from "@takazudo/zudo-icons/styles/rounded/registry";
```

Keep the ID with the assignment and the family with the project. Check membership before lookup. An unknown key or a reserved subject without art keeps the host marker. Never treat a title as an ID. A registry loads one complete family. For sparse sites resolve only at build time and serialize the returned data once.

```js
import { resolve } from "@takazudo/zudo-icons/build";
const icons = await resolve({
  enabled: true, family: "rounded",
  ids: ["rocket", "book-open", "components", "rocket"]
});
```

Missing configuration and `{enabled:false}` return an empty list. Omit the client renderer in that case. Explicit invalid selections throw. Keep the build module outside the browser graph. Its literal loaders cover every promoted cell. Treat the returned readonly module values as immutable.

Use the structured leaf's viewBox and ordered nodes in a namespace-aware renderer. Map ink to currentColor. Default spot and hue to currentColor too. Optional Copper and Prism use design.copper[mode] and design.prism[subject.prismSlot][mode] on verified surfaces only. Force monochrome for forced colors or unknown contrast. Preserve opacity, fill rules and transform order. Hide decorative SVG from accessibility APIs and keep the visible label and accessible name on the host. Never render arbitrary input markup.

Copy the standalone asset resolved by `import.meta.resolve("@takazudo/zudo-icons/styles/rounded/icons/rocket.svg")` at build time. External images use their own currentColor (normally black), independent of host text color. Use empty alt text beside the label and check the surface. The SVG export is a file path for asset tools, not a JavaScript module.

MIT. See LICENSE.
