# Local bilingual preview

Use the pinned Linux toolchain in [the package guide](../docs/package.md). After the package build and checks, run from the repository root.

```sh
node site/build.js
node site/test.js
```

The build writes static pages into ignored `evidence/site/`. For manual inspection run `node site/preview.js`. Try `/ja/browse/folded/#icon-rocket` with scripting disabled. The named links in each detail keep the current ID across languages and families. With scripting, search both languages, change family, follow browser history and deny clipboard permission. Filtering sends no request. The URL includes the search query and selected fragment. Same-origin navigation may send the query to the server, where it can appear in logs.

Each Gallery document contains one family. The style switcher verifies the requested document before swapping content. Use only generated documents on this origin. No runtime package or styleguide dependency is required. Regenerate after changes to the catalog. Tests compare both localized static projections with the 2,400 standalone assets and visit 4,800 script-free fragment destinations per mount.

The script starts a temporary loopback server and records synthetic screenshots under `evidence/`. Run the existing packed consumer suite separately for disabled and sparse graph and transfer evidence. CI covers the package suite. The site workflow runs the static build and browser checks for site-related pull requests. Review rendered pages with real screen readers and system high contrast settings before sign-off. These local commands publish nothing. Pushes to `main` deploy the production site at https://zudo-icons.zudolab.dev/ through the [production workflow](hosting.md).

Use http://127.0.0.1:4173/ or http://127.0.0.1:4173/demo/ for the local preview. The preview serves the localized 404 document at unknown family paths with a trailing slash and redirects the slashless form first. A static host needs equivalent missing-route handling for the English and Japanese trees. For the separate root-hosted bundle, see [asset admission and operator checks](hosting.md).

The build pins the exact HTML bytes for every navigable page in the generated client. Serve those documents and the client together without HTML rewriting. On loopback or HTTPS the enhanced switch checks SHA-256 before navigation. Mismatches leave the current selection intact and expose retry and a native link. The digest is a consistency check within a trusted build. Native links also work without Web Crypto.

In the guide, Rounded, Folded and Off are separate documents. Each renders four stable assignments, an unmapped row and native disclosures with the same child alignment. Off omits the drawings. The documentation shell remains available in every mode.

## Static build and appearance

The root development dependencies pin ZFB and its matching build runtime to 10.1.0. Run the commands above from the repository root. The build prepares route-specific data and TSX entry points in a temporary project under `evidence/`. ZFB renders the page components with zudo-react and compiles the named Wind tokens in `site/zfb.config.json`. The build joins the resulting rules with the component stylesheet and makes the asset link document-relative so the same tree works at either mount. The output contains HTML, two stylesheets, two same-origin scripts, the guide’s external example (`rocket.svg`) and the shared header mark and favicon (`brand.svg`). The build self-hosts the licensed Jost variable font in `fonts/jost/`. The pinned esbuild bundles the interaction modules and route digests into client.js. The build also emits one digest-checked comparison file per subject. No islands, prefetch or serialized component props are emitted. Without scripting, navigation uses native documents and browser history. The language dialog preserves query and fragment state. Both languages include a separate Concept page and a Using icons chapter. The older Folded and Off guide URLs remain live.

Run `node site/exports-test.js` for standalone SVG raster comparisons, JSX and TSX compilation, and clipboard and download tests. The prompt editor stores a draft only in session storage when available.

The blocking same-origin `theme.js` reads the existing `theme` preference before the body. Light and Dark override the device. System follows it, including live changes. Unavailable storage permits in-page changes, with persistence dependent on the browser. Without scripts the control remains hidden and CSS follows the device. Keep the head script blocking and serve it under the same CSP as the other files.

## Drawing guide and code samples

Both `/guide/creating-icons/` and `/ja/guide/creating-icons/` use [the bilingual recipes](recipes.json). Edit the source rules once. [The prompt builder](recipes.js) adds the selected family and reference URLs. Run `node site/recipe-test.js` to check the references against reviewed artwork.

Code examples use the pinned ZFB Markdown highlighter in the Node build only. Use bash, javascript or css and pass the result to the Code component. Diagnostics fall back to escaped text. The browser receives ordinary HTML with token classes and the same external stylesheets. Prompts remain selectable prose in native disclosures.

The homepage renders the curated Apricot mosaic and its initial comparisons from canonical leaves. Changing subjects or preview styles requests one digest-checked JSON resource containing the ten drawings of that subject. Gallery keeps its single-family document model. Category, query, mode and selection travel with the family and language links. At 920 CSS pixels and below the selected detail opens in a modal dialog.

## Social cards

The build emits localized Open Graph and Twitter metadata in each public document. Both image fields use the same approved 1200 × 630 progressive JPEG. The image name uses the first 20 characters of its SHA-256. Keep its bytes unchanged. Run `node site/social-test.js` against the static build to check the original HTML, image response and both mounts without site scripts. Error documents stay noindex and omit social metadata.

## Content transitions

The same external client activates ZFB 10.1.0 on the 42 rendered routes. The head declares the router metadata directly so announcer styling stays in the external stylesheet under CSP. The loader verifies the query-free URL and SHA-256 against the build map before parsing. It never prefetches. Family controls handle verification failure in place with Retry and a native link. Other failed loads and unlisted destinations use browser navigation. Recovery documents have no router.

ZFB owns route history. Gallery selections and comparison parameters use syncHistoryEntry, with local restoration for same-gallery traversal. The header, brand link and its external SVG stay mounted across route and language changes. The mark URL is resolved once before history changes the base, while the destination supplies localized controls, metadata and content. ZFB skips the native snapshot crossfade. Only the incoming Guide article or main content slides down 0.75rem over 300 ms with ease-out timing, matching zudo-doc. It fades from 20% to full opacity so the first frame remains visible without an outgoing title beneath it. Reduced motion and missing View Transitions use an instant swap.

During verified navigation a persistent localized indicator fades in over a dark scrim if still pending after 100 ms. This never delays a commit. A geometric gap keeps rotation visible when system contrast themes override border colors. It clears immediately after the swap or on cancellation. The named zfb-loading layer excludes the scrim from both View Transition snapshots, so a paint between verification and capture stays dimmed. A same-subject family change inside the mobile detail dialog instead hides the drawing immediately and shows progress in its preview. The modal stays mounted with its selected style controls, scroll and export format. Only the new sample fades in. Reduced motion keeps both indicators stationary and skips the fade.

On desktop a family change from the detail panel, the Style select or Back and Forward between Gallery families is local. The page never shows the scrim or the entrance animation. The header, toolbar, grid, detail panel and footer stay mounted with their scroll, focus and listeners. If the request is still pending after 100 ms, the previous drawing dims and a spinner appears inside the selected preview. Without a visible preview, as with an empty search result, the spinner replaces the Style select arrow instead. After verification the router patches grid artwork, articles, the language links and metadata from the destination by stable icon ID. The selected article is updated in place. A rejected document leaves the page intact and shows Retry and a direct link beside the style controls. Selecting an icon, filtering, changing appearance, resizing across 920 pixels or following a page link cancels a pending change started from the panel or the Style select. A pending Back or Forward still commits its history entry. The header Gallery link and other page links remain ordinary navigation. The checks in `site/local-switch-test.js` run within `node site/test.js` and sample every frame for the scrim, entrance animation, node identity, scroll, focus and layout.
