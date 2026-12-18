import {
  navigate,
  syncHistoryEntry,
} from "@takazudo/zfb-runtime/client-router";

const api = window.r04;
Object.assign(api, { route: navigate, syncHistoryEntry });
let lifetime, swapped, renderedPath;
// Resolve shared assets once, before history changes the document base.
for (const link of document.head.querySelectorAll("link:not([rel=canonical])"))
  link.href = link.href;

function mount() {
  renderedPath = location.pathname;
  lifetime = new AbortController();
  api.signal = lifetime.signal;
  api.initShell(api.signal);
  api.initHome(api.signal);
  api.initGallery({
    toolbar: swapped?.info?.toolbar,
    traverse: swapped?.navigationType === "traverse",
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
  event.loader = async () => {
    try {
      const signal = familySignal
        ? AbortSignal.any([familySignal, event.signal])
        : event.signal;
      event.newDocument = await api.verifiedPage(event.to, signal);
      signal.throwIfAborted();
    } catch (error) {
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
      // The runtime delegates failed preparation to a full document load.
      event.preventDefault();
    }
  };
});

document.addEventListener("zfb:before-swap", (event) => {
  event.swap = () => {
    if (event.newDocument === document) return;
    lifetime.abort();
    const page = event.newDocument;
    document.documentElement.lang = page.documentElement.lang;
    document.title = page.title;
    const metadata =
      'meta[property],meta[name="description"],meta[name^="twitter:"],link[rel="canonical"]';
    document.head.querySelectorAll(metadata).forEach((node) => node.remove());
    document.head.append(...page.head.querySelectorAll(metadata));
    Object.assign(document.body.dataset, page.body.dataset);
    document
      .querySelector("header")
      .replaceChildren(...page.querySelector("header").childNodes);
    for (const selector of ["a.skip", "main", "footer"])
      document
        .querySelector(selector)
        .replaceWith(page.querySelector(selector));
    swapped = event;
  };
});
document.addEventListener("zfb:after-swap", () => {
  if (!swapped) return;
  const { info, to } = swapped;
  mount();
  swapped = undefined;
  if (info?.toolbar) scrollTo(0, info.scrollY);
  if (document.activeElement === document.body) {
    const fragment = document.getElementById(to.hash.slice(1));
    (fragment || document.querySelector("main")).focus({ preventScroll: true });
  }
  api.announcement.textContent = document.title;
});
mount();
