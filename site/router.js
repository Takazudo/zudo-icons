import {
  navigate,
  syncHistoryEntry,
} from "@takazudo/zfb-runtime/client-router";

const api = window.r04;
Object.assign(api, { route: navigate, syncHistoryEntry });
let lifetime, swapped, renderedPath;
// Resolve shared assets once, before history changes the document base.
for (const link of document.head.querySelectorAll(
  "link:not([rel=canonical],[rel=alternate])",
))
  link.href = link.href;
const brand = document.querySelector("header .brand");
const mark = brand.querySelector("use");
mark.setAttribute(
  "href",
  new URL(mark.getAttribute("href"), document.baseURI).href,
);

// A single request owns the feedback. Superseded loaders must never clear
// the feedback that belongs to their successor.
const overlay = document.createElement("div");
overlay.className = "route-loader";
overlay.setAttribute("role", "status");
overlay.setAttribute("aria-hidden", "true");
document.body.append(overlay);
let loading;
function finish(request = loading) {
  if (!request || request !== loading) return;
  if (request.preview) request.indicator.remove();
  else {
    overlay.removeAttribute("data-visible");
    overlay.setAttribute("aria-hidden", "true");
    request.source?.removeAttribute("data-nav-pending");
    if (overlay.parentNode !== document.body) document.body.append(overlay);
  }
  request.host?.removeEventListener("close", request.move);
  request.preview?.busy.removeAttribute("aria-busy");
  loading = undefined;
}
function start(event, path, signal) {
  finish();
  if (path === undefined) return;
  // Only the Gallery's own family controls, or traversal between its
  // entries, are local. Header and native links remain page navigation.
  const preview = api.previewFor?.(
    path,
    event.to,
    event.navigationType === "traverse",
    !!event.info?.familySignal,
  );
  const indicator = preview ? document.createElement("div") : overlay;
  indicator.className = preview ? "preview-loader" : "route-loader";
  indicator.setAttribute("role", "status");
  indicator.setAttribute(
    "aria-label",
    document.documentElement.lang === "ja" ? "読み込み中" : "Loading",
  );
  const request = { preview, indicator };
  loading = request;
  if (preview) {
    preview.busy.setAttribute("aria-busy", "true");
    preview.stage.append(indicator);
  } else {
    // A modal lives in the browser top layer, above any body z-index.
    request.host = document.querySelector("dialog[open]");
    if (request.host) {
      request.move = () => document.body.append(overlay);
      request.host.addEventListener("close", request.move, { once: true });
      request.host.append(overlay);
    }
    request.source = event.sourceElement;
    request.source?.setAttribute("data-nav-pending", "");
    overlay.setAttribute("data-visible", "");
    overlay.setAttribute("aria-hidden", "false");
  }
  signal.addEventListener("abort", () => finish(request), { once: true });
  return request;
}
document.addEventListener("zfb:navigation-aborted", () => {
  finish();
});
addEventListener("pagehide", () => finish());
const previews = new WeakMap(),
  entries = new WeakMap();

// ZFB restores the saved position of an entry before mount() gives the page
// its final height and centers the chosen icon. Restore it again afterwards.
function returnTo(entry) {
  if (entry) scrollTo(entry.scrollX, entry.scrollY);
}
function mount(event, retained, dismissed) {
  renderedPath = location.pathname;
  lifetime = new AbortController();
  api.signal = lifetime.signal;
  api.initShell(api.signal);
  api.initHome(api.signal);
  api.initGallery({
    retained,
    dismissed,
    routed: !!event,
    toolbar: event?.info?.toolbar,
    traverse: event?.navigationType === "traverse",
  });
  api.initArticles(api.signal);
  api.restoreComparison();
}

document.addEventListener("zfb:before-preparation", (event) => {
  const familySignal = event.info?.familySignal;
  if (!familySignal) api.cancelNavigation();
  // A gallery selection may change the query as well as the fragment.
  // Its popstate listener restores the live dialog and opener in place.
  if (
    event.navigationType === "traverse" &&
    event.to.pathname === renderedPath &&
    document.querySelector("#gallery")
  ) {
    event.loader = async () => {
      event.newDocument = document;
    };
    return;
  }
  const signal = familySignal
    ? AbortSignal.any([familySignal, event.signal])
    : event.signal;
  const request = start(event, api.routePath(event.to), signal);
  // Scrolling the old page while this one loads overwrites the entry's state.
  const entry = event.navigationType === "traverse" ? history.state : null;
  event.loader = async () => {
    try {
      event.newDocument = await api.verifiedPage(event.to, signal);
      signal.throwIfAborted();
      entries.set(event.newDocument, entry);
      if (request?.preview) previews.set(event.newDocument, request.preview);
      // Verification can finish a paint before capture. Keep the named
      // overlay live until after-swap, outside both content snapshots.
    } catch (error) {
      finish(request);
      if (familySignal) throw error;
      if (event.signal.aborted) return;
      // Back has already moved the address bar. Assigning the same fragment
      // again would trigger another traversal instead of a document request.
      if (
        event.navigationType === "traverse" &&
        event.to.href === location.href
      ) {
        event.newDocument = document;
        location.reload();
        return;
      }
      // The runtime delegates failed preparation to a full document load. Without
      // a fragment that is a visit to the selected icon and opens its details.
      if (event.to.searchParams.has("icon") && !event.to.hash)
        event.to.hash = "main";
      event.preventDefault();
    }
  };
});

document.addEventListener("zfb:before-swap", (event) => {
  const request = loading;
  const preview = previews.get(event.newDocument);
  // A native crossfade paints the old text again after the scrim clears.
  // Keep ZFB's commit and history, but paint only the live destination.
  event.viewTransition.skipTransition();
  // Escape can land between ZFB's early history write and the swap callback.
  // Keep that dismissal even if the destination is already committed.
  const dismissed = preview?.kind === "dialog" && !preview.live();
  if (dismissed) event.to.hash = "";
  event.swap = () => {
    if (event.newDocument === document) return;
    const page = event.newDocument;
    document.documentElement.lang = page.documentElement.lang;
    document.title = page.title;
    const metadata =
      'meta[property],meta[name="description"],meta[name^="twitter:"],link[rel="canonical"],link[rel="alternate"]';
    document.head.querySelectorAll(metadata).forEach((node) => node.remove());
    document.head.append(...page.head.querySelectorAll(metadata));
    Object.assign(document.body.dataset, page.body.dataset);
    lifetime.abort();
    // Reattaching the external SVG can leave WebKit with an empty mark
    // until it fetches the artwork again. Keep its entire subtree in place.
    brand.href = new URL(
      page.querySelector("header .brand").getAttribute("href"),
      event.to,
    ).href;
    const scroll = scrollY;
    const retained = preview?.live() ? preview.commit(page) : undefined;
    if (retained) {
      // A family document differs outside Gallery only in its language links.
      // Sibling family paths share a depth, so relative hrefs stay valid.
      for (const link of document.querySelectorAll("#locale,[data-locale]"))
        link.setAttribute(
          "href",
          page
            .querySelector(
              link.id
                ? "#locale"
                : '[data-locale="' + link.dataset.locale + '"]',
            )
            .getAttribute("href"),
        );
    } else {
      const main = page.querySelector("main");
      if (document.startViewTransition && !preview)
        (main.querySelector(".reader") || main).classList.add("route-arrive");
      for (const selector of ["header .nav", "header .tools", "main"])
        document
          .querySelector(selector)
          .replaceWith(page.querySelector(selector));
      for (const selector of ["a.skip", "footer"])
        document
          .querySelector(selector)
          .replaceWith(page.querySelector(selector));
    }
    const entry = entries.get(page);
    swapped = { event, retained, scroll, dismissed, request, entry };
  };
});
document.addEventListener("zfb:after-swap", () => {
  if (!swapped) return;
  const { event, retained, scroll } = swapped;
  const { info, to } = event;
  const { request, dismissed, entry } = swapped;
  // Clear first so a failing mount can never be replayed by a later swap.
  swapped = undefined;
  if (request) finish(request);
  mount(event, retained, dismissed);
  // ZFB scrolls a new document to its top or fragment. A local commit keeps
  // the reader where they are now.
  if (retained) scrollTo(0, scroll);
  else if (info?.toolbar) scrollTo(0, info.scrollY);
  else returnTo(entry);
  if (
    document.activeElement === document.body ||
    document.activeElement === brand
  ) {
    const fragment = document.getElementById(to.hash.slice(1));
    (fragment || document.querySelector("main")).focus({ preventScroll: true });
  }
  api.announcement.textContent = document.title;
});
mount();
returnTo(api.revisited);
