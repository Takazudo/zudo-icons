# Source and delivery contract

This contract was written before the first release and still governs the vector grammar, the typed exports and provenance. [The package build](package.md) implements it. Its release and integration gates have since closed: [0.1.0](../RELEASE.md#history-first-release-010) is on npm with provenance, every later version follows [the version-aware release procedure](../RELEASE.md), and the [website](https://zudo-icons.zudolab.dev/) is deployed from `main` as described in [the hosting guide](../site/hosting.md). "Private package" below means the internal candidate build that each release repacks.

## Source of truth and provenance

The [catalog](../contract/subjects.jsonl) owns identity. The [design table](../contract/design.json) fixes the order and slugs of ten families, color pairs and square viewBox. Batches 01 through 15 each contribute 15 more subjects across all ten styles. Require complete parity of the promoted key set in each family. A reserved ID without promoted artwork cannot be resolved. No placeholder, inferred drawing, fallback family or implicit substitution of a candidate.

The original artwork is the Zudo Icons contributors' 24-unit drawing study. Each original file contains one family, one JSON record per subject, sorted by ID. [The proposed revisions](../contract/candidates.jsonl) add an explicit family field. Three redraw the Chisel contours and four wrap the original in a uniform inset. [The drawing record](drawing.md) documents each change. The transcription expands implicit commands, converts numeric operands and transforms to arrays and maps paints to roles. Ordered layers, counters, coordinates, stroke settings and opacities are preserved. No site markup, third-party icon path, font or screenshot is a source asset.

[The audit](../tools/art.py) pins the concatenated original files in ASCII filename order and the separate candidate file with SHA-256. These digests detect drift. Authorship and rights still need human review. Record author, origin, license, key and modifications for each future contribution and require permission under the [MIT license](../LICENSE). Reject uncertain provenance, traced vendor icons, logos and unlicensed derivatives. Carry the notice and required attributions with redistributed sources, generated vectors and package. Confirm ownership and attribution before release.

## A small vector language

Use [the executable grammar](../tools/art.py) as the I01 reference. Inputs are trusted repository records subject to validation. The Python review tools use assertions and refuse optimized execution. An eventual public validator must fail closed independently of build flags.

- A vector has fixed viewBox `[0,0,24,24]`, default fill none and an ordered nonempty node list. At most 64 nodes in total, 32 siblings, four group levels. Each node has exactly its declared fields, a `kind` and optional finite `opacity` in [0.2, 1]. Reject duplicate object properties and unknown fields at every level.
- `g` groups children with optional transform operations. Only exact numeric tuples in `TRANSFORMS` are valid, at most two in order. This includes the specific reflection, pivots, lattice, shear and optical inset. No free transform strings.
- `circle` has cx, cy and positive r. A `rect` has x, y, positive width and height, and rx. Shape scalars are within [0, 24]. A `path` has 1–256 command arrays starting with a move. An operation contains one ASCII command and its exact numeric operands. M/L/T take two, H/V one, Q/S four, C six, A seven, Z zero. Lowercase is relative. Operands are finite in [−48, 48]. Arc radii are positive and flags are integer bits. Bound the final painted extent separately, including relative commands, curves, miters and transformations.
- A filled shape uses `ink`, Copper-only `spot` or Prism-only `hue`. Prism always uses hue. Filled paths use evenodd. Stroked paths and rectangles have fill none, one permitted stroke and width 1–4. Stroked paths require butt, round or square caps and round or miter joins. No circle strokes. Use true empty space for knockouts.
- Reject arbitrary SVG, XML, HTML, scripts, CSS, style attributes, events, URLs, references including href and xlink, external resources, animation, IDs, text and foreign objects. Treat unknown numbers, booleans masquerading as numbers, unbounded nesting and malformed arrays as errors. Never inject the input as markup or spread its keys into an element. Construct elements and props explicitly from validated fields with namespace-aware primitives or an escaping serializer. Escape names independently. No DOM access or code evaluation during import or SSR.

## Typed package surface

All paths are relative to `@takazudo/zudo-icons`. Generate declaration files and literal export entries from one reviewed manifest. A family slug is distinct from an icon ID. Generate exact unions for the full catalog and the currently drawable IDs. The build helper accepts a discriminated choice equivalent to the following shape.

```ts
type Selection<F extends string, K extends string> =
  | { readonly enabled: false }
  | { readonly enabled: true, readonly family: F, readonly ids: readonly K[] }

type Leaf<F extends string, K extends string, Node> = {
  readonly family: F
  readonly id: K
  readonly viewBox: readonly [0, 0, 24, 24]
  readonly nodes: readonly Node[]
}
```

Bind F to the ten slugs, K to promoted keys and Node to the closed discriminated shape union above. Do not offer a generic string escape hatch. Validate external values at runtime. Use own-property lookups or a Map for keys. Return deterministic readonly plain data. No functions, undefined fields, random identifiers or prototype keys in serialized frames.

| Subpath | Imports and behavior |
| --- | --- |
| `metadata` | One bilingual record per subject. No art, framework, JSX, DOM, stylesheet, network or inference dependency. |
| `validate` | Tiny typed membership guards for IDs, drawable keys and family. No labels, keywords or drawing registry. |
| `styles/rounded/icons/rocket` | One static typed ESM vector leaf. Repeat that literal pattern for every promoted pair. No neighbors or side effects. |
| `styles/rounded/icons/rocket.svg` | Standalone SVG asset for static copying. Portable monochrome default. Document the resolved fill and isolated image behavior separately from inline use. |
| `styles/rounded/registry` | Explicit opt-in family catalog for browsing. May reference only its own family. |
| `build` | Build-only resolver selecting deduplicated leaves through a closed map of literal paths. No computed imports from input, all-family runtime barrel or global CSS. |

### Concrete host cases

| Case | Required result |
| --- | --- |
| Disabled or missing config | Preserve existing marker, disclosure and layout. Emit zero optional vectors, modules, styles and network requests. Remember assignments independently. |
| Sparse static navigation | Map root keys to `rocket`, `book-open`, `components`, `rocket`. With Rounded, resolve exactly three assets in ASCII order. No other family, unused path data or search vocabulary in production. Keep root identity through rename and translation. Labels and route depth are unreliable keys. |
| Change Rounded to Folded | Same IDs, three Folded leaves. The first becomes a paper plane. Switching off restores the marker. Never modify another action icon or a separate tree toggle. |
| Unknown input | Report invalid explicit configuration with the field and bad key during development. Missing, future or malformed persisted data gets the host marker. Never fabricate a mapping. |
| Search or authoring | Use metadata alone for search. Load only the chosen registry on demand. Cancel stale work, change atomically, reuse cached data and keep the previous view on failure. A picker may show one small exemplar per choice. Full simultaneous matrices belong only in review tools. |

Render the same serialized frame in Node and during hydration. Preserve title, URL, toggle behavior, navigation order and focus. A dense gallery should expose stable IDs and accessible names without loading a page or frame per icon. Respect no-JS navigation and restrictive CSP. Keep optional imagery out of the base scaffold.

## Reproducibility and admission

1. Pin the runtime, package manager, compiler, formatter and lockfile. Choose each (family, ID) explicitly in a reviewed source manifest, including the seven dispositions. Sort paths bytewise, write UTF-8 LF with deterministic numeric formatting and attribute order, preserve layer order, and remove timestamps, machine paths and nondeterministic IDs. Record tool versions and revisions. Two independent clean builds must match by file list, content digests and packed artifact hash. Check parity between declarations, JS leaves, raw SVG, registries and metadata.
2. Use an explicit npm files allowlist covering only compiled exports, declarations, approved SVGs, license, notices and public documentation. Inspect every tar entry, size and digest. Exclude source studies, review sheets, scripts, tests, fixtures, maps exposing source, secrets and unpublished batches. Test a fresh install outside the workspace with no symlink or source alias. Exercise TypeScript positive and negative imports, vanilla DOM, Node SSR, Preact and zudo-react, inline and external SVG. Check SSR bytes, hydration warnings, accessible names, keyboard use, forced colors, CSP and actual browser requests.
3. Measure identical fixture builds with icons absent, disabled, single, repeated, three distinct, switched and full selected catalog. Record environment, version, revision, command, pack and installed bytes, production HTML, CSS, JS and SVG sizes raw/gzip/Brotli and deltas from absent. Compare bundler graph, emitted paths and source contents against separate cold and warm network traces. Report cache hits, canceled work and unexpected requests. Zero means zero for disabled optional payload. Repeated assignments must not add another asset. Reject any unselected registry or vocabulary leak.
4. Merge only after exact-head Linux `icon-contract` success, independent visual and code reviews and disposition of exceptions. Recheck after a changed head. The icon-contract workflow is read-only and runs on PRs and main. Only `publish-icons.yml` publishes, after a reviewed release manifest is merged. Branch protection is an operator decision.
5. These were the requirements for the first release; [RELEASE.md](../RELEASE.md) implements them for every version. Before a release the owner must verify scope ownership, availability, intended version, explicit [public visibility for the scoped package](https://docs.npmjs.com/creating-and-publishing-scoped-public-packages/), admission of the tested commit and artifact, bilingual notes and an immutable tag. Prefer [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) bound to the exact repository, workflow, allowed action and environment. Confirm first-use eligibility and timing with npm at release time. If bootstrap requires the owner, require an approved MFA-backed first publication of the reviewed version. No dummy release, long-lived credentials, unverified provenance or automatic retry after an uncertain result. Require OIDC for subsequent automation. Reconcile registry integrity, identity, provenance, version and a clean consumer install before advancing.
