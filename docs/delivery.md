# Source and delivery contract

This contract governs provenance, the vector grammar and the typed exports. [The package build](package.md) implements it.

## Source of truth and provenance

The [catalog](../contract/subjects.jsonl) owns identity. The [design table](../contract/design.json) fixes the order and slugs of the ten families, the color pairs and the viewBox. Every family must have the same set of keys. An ID without reviewed artwork cannot be resolved: there is no placeholder, inferred drawing, fallback family or silent substitution.

The original artwork is the Zudo Icons contributors' 24-unit drawing study. The [originals](../contract/originals) are a transcription that preserves layers, counters, coordinates, stroke settings and opacities. The [alternatives](../contract/candidates.jsonl) are seven [reviewed revisions](drawing.md#lasting-decisions-from-the-original-study). No site markup, third-party icon path, font or screenshot is a source asset.

Digests detect drift. They do not establish authorship or rights, which need human review. Record the author, origin, license, key and modifications of each contribution, and require permission under the [MIT license](../LICENSE). Reject uncertain provenance, traced vendor icons, logos and unlicensed derivatives. Carry the notice and required attributions with redistributed sources, vectors and packages.

## A small vector language

[The executable grammar](../tools/art.py) is the reference. The Python tools use assertions and refuse to run optimized.

- A vector has the fixed viewBox `[0,0,24,24]`, default fill none and an ordered nonempty node list: at most 64 nodes in total, 32 siblings and four group levels. Each node has exactly its declared fields, a `kind` and an optional `opacity` in [0.2, 1]. Duplicate properties and unknown fields are rejected at every level.
- `g` groups children with optional transforms. Only the exact numeric tuples in `TRANSFORMS` are valid, at most two in order. There are no free transform strings.
- `circle` has cx, cy and positive r. `rect` has x, y, positive width and height, and rx. Shape scalars are within [0, 24]. `path` has 1–256 command arrays starting with a move. Each holds one ASCII command and its operands: M/L/T take two, H/V one, Q/S four, C six, A seven, Z zero. Lowercase is relative. Operands are finite in [−48, 48]. Arc radii are positive and flags are integer bits. The final painted extent is bounded separately.
- A filled shape uses `ink`, Copper-only `spot` or Prism-only `hue`. Prism always uses hue. Filled paths use evenodd. Stroked paths and rectangles have fill none, one permitted stroke and width 1–4. Stroked paths need butt, round or square caps and round or miter joins. Circles have no stroke. Use true empty space for knockouts.
- Arbitrary SVG, XML, HTML, scripts, CSS, events, URLs, references, external resources, animation, IDs and text are rejected. Never inject the input as markup or spread its keys into an element. Construct elements and props explicitly from validated fields.

## Typed package surface

All paths are relative to `@takazudo/zudo-icons`. Exports and declarations are literal and exact, so an unknown family or ID fails in TypeScript and at module resolution. There is no generic string escape hatch. A family slug is distinct from an icon ID.

| Subpath | Contract |
| --- | --- |
| `metadata` | One bilingual record per subject. No artwork. |
| `validate` | Small typed guards. No labels, search terms or drawings. |
| `styles/<family>/icons/<id>` | One drawing as plain data. No neighbors or side effects. |
| `styles/<family>/icons/<id>.svg` | A standalone file with a monochrome default. As an external image it cannot inherit the page color. |
| `styles/<family>/registry` | Opt-in catalog of one family. References only that family. |
| `svg` | `toSVG(leaf, { size, accent })` returns decorative SVG markup as a string. No artwork, runs anywhere. |
| `build` | Build-only resolver. Takes `{ enabled: false }` or `{ enabled: true, family, ids }` and returns deduplicated drawings in ASCII order as serializable data. |

## Host behavior

These are the behaviors the package is designed for and the consumer tests measure.

- **Off costs nothing.** Disabled or missing configuration emits no drawings, modules, styles or requests, and the host keeps its own marker and layout. Assignments are remembered independently.
- **Only the selection ships.** Repeated IDs add no second asset, and no other family, unused drawing or search vocabulary reaches production.
- **Switching keeps IDs.** Assign icons to stable keys. Labels and route depth change with renames and translations.
- **Unknown input never becomes a guess.** Report invalid configuration with the field and value during development. Give malformed or outdated persisted data the host's marker.
- **Browsing loads on demand.** Search uses metadata alone. Load only the chosen registry, cancel stale work and keep the previous view on failure.
- **Render the same data on the server and during hydration.** Preserve titles, URLs, toggle behavior and focus, and work under a restrictive CSP and without scripts.
