# Website

The bilingual website shows and documents the icons. ZFB renders static pages, and one client script adds search, style switching and page transitions. Every page also works without scripting.

Use the pinned toolchain in [the package guide](../docs/package.md) and build the package first. Then run from the repository root:

```sh
npm run build
node site/build.js
node site/test.js
node site/preview.js
```

The build writes ignored files into `evidence/site/`. The preview serves them at http://127.0.0.1:4173/ and http://127.0.0.1:4173/demo/, because the output uses relative URLs and must work at both mounts. `node site/test.js` also covers both and saves screenshots under `evidence/`. Review with real screen readers and system high contrast separately. These commands publish nothing; pushes to `main` [deploy the production site](hosting.md).

`node site/test.js` starts Chromium only. `node site/engines-test.js webkit` or `firefox` runs a short tour of the site and the checks for defects that only one engine has shown. Install the engine first with `npm exec -- playwright install --with-deps webkit`. CI runs both engines on site pull requests.

## Contracts

- **Page bytes are pinned.** The client script contains the SHA-256 of every page and comparison file and verifies each one before showing it. Serve the pages and script from one build without HTML rewriting. A tab that was open during a site update still has the old digests. On a mismatch, the client asks once more past the HTTP cache. If a page still differs, the browser loads it in full. For a comparison file, Retry reloads the current page. The client never does that by itself, because the dialog reopens from the URL and a wrong file would repeat the reload forever. This is a consistency check within a trusted build, not a defense against a hostile server.
- **Scripts stay external.** The CSP allows only same-origin files. Announcer styles therefore live in the stylesheet, and the router metadata is written directly into the head. `theme.js` must stay blocking in the head so the saved theme applies before the first paint. It also marks the page as `pending` until `client.js` has run. Styles use that to give the first paint its final layout, and return to the layout for browsers without scripts if `client.js` fails or stalls.
- **Search text can reach logs.** Filtering sends no request, but the URL carries the query, so a later same-origin navigation can send it to the server.
- **Unknown pages need localized 404s.** A host must serve the English or Japanese recovery document for its own tree.
- **Old guide URLs stay live.** `guide/folded/` and `guide/off/` remain published.
- **The social image is immutable.** Its file name comes from its SHA-256. Use a new name for new bytes.

## Navigation behavior

- Opening a page verifies it, then swaps the content while the header stays mounted. Remounting the header logo made it flash in WebKit. The native crossfade is skipped because it painted the old title over the new one. Only the incoming content animates, and reduced motion swaps instantly.
- Reload and Back return to the saved scroll position after the page's controls are in place. A link to one icon centers its row and opens its details.
- The loading indicator appears after 100 ms and never delays a page. A gap in the ring keeps its rotation visible when a contrast theme overrides border colors.
- Changing the style inside the Gallery is local: the grid, dialog, scroll position and focus stay, and only artwork, links and metadata change. The header Gallery link remains ordinary navigation.
- When a request from the Gallery's own style controls fails, the current style stays in place with Retry and a native link. Any other failed load falls back to normal browser navigation.

## Content

- `/guide/creating-icons/` in both languages uses [the bilingual recipes](recipes.json). Edit a rule there once. `node site/recipe-test.js` checks its references against reviewed artwork.
- Code samples are highlighted at build time with the ZFB Markdown highlighter and shipped as plain HTML.
- `node site/exports-test.js` checks the SVG, JSX and TSX exports, and `node site/social-test.js` checks page metadata.
