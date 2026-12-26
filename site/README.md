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

`node site/test.js` starts Chromium only. `node site/engines-test.js webkit` or `firefox` runs a short tour of the site and most of the same checks in that engine. Install the engine first with `npm exec -- playwright install --with-deps webkit`. CI runs both engines on site pull requests.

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

## Test the proposed 640-subject site

The production build is on hold until independent successor review. With dependencies and browsers installed, run `python3 -B site/test_fixture.py` from the checkout. Change into the printed temporary directory and run the following commands there.

```sh
node site/test.js
node site/engines-test.js firefox
node site/engines-test.js webkit
```

The fixture validates the staged inventory and substitutes it in memory at the package API for one compilation. It copies the site into a fresh temporary directory and links back to the checkout for dependencies and inputs. The checkout's package and site output stay untouched. Discard the directory after testing. Never use fixture output for admission, upload or release. Once review is complete, rerun the production build, all three browser suites, asset checks and CI dry run on the reviewed commit.

The site checks reconcile both subject files in ASCII ID order, including bilingual labels, aliases, categories and Prism slots. Expect 640 comparisons, 44 HTML documents and ten other assets (694 files before `_headers`). Each mount has 12,800 script-free gallery links across two languages and ten styles.

### Layout reference

Compare Prism on the same browser and fonts against main at `3b94806b47a28afb730e543f965e0c4a33eb87e5`. In Chromium 161.0.8219.4, paired English and Japanese screenshots in light and dark modes with and without scripting showed the following measurements in CSS pixels. Light used the root mount and dark used `/demo/`. The grid origin, width, column count, font sizes, line heights and weights matched in all 32 pairs. No horizontal page or card overflow was observed. Longer labels wrap naturally. At 375 px the first English row grew from 112 to 124 px with “Passenger airplane”.

| Viewport | Grid width with JS / without JS | Columns with JS / without JS | Heading / label / ID font size |
| --- | --- | --- | --- |
| 375 | 345 / 345 | 3 / 3 | 32 / 13.44 / 12 |
| 920 | 846.39 / 846.39 | 7 / 7 | 32.2 / 14.64 / 12.96 |
| 921 | 471.31 / 847.31 | 4 / 7 | 32.24 / 14.64 / 12.96 |
| 1440 | 868.8 / 1324.8 | 6 / 9 | 50.4 / 14.64 / 12.96 |

For the search placeholder, details and selected row, measured text contrast was 6.35, 13.44 and 11.05 to 1 in light mode and 8.26, 15.36 and 11.83 to 1 in dark mode. The automated minimum for these samples is 4.5 to 1. These measurements cover the local fixture only. Independent visual review and production screenshots remain pending.
