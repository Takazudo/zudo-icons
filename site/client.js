// An open tab keeps its digests when the site is updated. Only a new page load
// brings the matching ones.
class Outdated extends Error {}
async function verifiedBytes(to, expected, signal) {
  const url = new URL(to);
  url.hash = url.search = "";

  if (!expected) throw Error("Unknown route");
  // Ask again past the HTTP cache, which can hold a copy of another version.
  for (const cache of ["default", "reload"]) {
    const response = await fetch(url, { cache, signal, redirect: "error" });
    if (!response.ok || response.url !== url.href)
      throw Error("Unexpected response");
    const bytes = await response.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    signal.throwIfAborted();
    if (
      Array.from(new Uint8Array(digest), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("") === expected
    )
      return new TextDecoder().decode(bytes);
  }
  throw new Outdated(url.pathname);
}
const categoryLabels = {
  actions: "操作",
  collaboration: "コラボレーション",
  design: "デザイン",
  directions: "方向",
  engineering: "開発",
  everyday: "暮らし",
  graphics: "グラフィック",
  infrastructure: "インフラ",
  learning: "学習",
  media: "メディア",
  navigation: "ナビゲーション",
  onboarding: "導入",
  planning: "計画",
  publishing: "出版",
  workspace: "ワークスペース",
  writing: "執筆",
};
const root = document.documentElement;

const base = new URL(document.body.dataset.base, location.href);
const cache = new Map();
async function load(id, signal = window.r04.signal) {
  if (!Object.hasOwn(comparisons, id)) throw Error("Unknown subject");
  if (!cache.has(id)) {
    const bytes = await verifiedBytes(
      new URL("compare/" + id + ".json", base),
      comparisons[id],
      signal,
    );
    cache.set(id, JSON.parse(bytes));
  }
  return cache.get(id);
}
const routes = new Map(
  Object.entries(hashes).map(([path, digest]) => [
    new URL(path, base).href,
    digest,
  ]),
);
let pending;
function cancelNavigation() {
  pending?.abort();
}
// Keep the live region outside the replaced document fragment.
const announcement = document.createElement("div");
announcement.id = "route-status";
announcement.className = "skip";
announcement.setAttribute("role", "status");
announcement.setAttribute("aria-live", "polite");
announcement.setAttribute("aria-atomic", "true");
document.body.append(announcement);

function routePath(target) {
  const url = new URL(target);
  url.search = url.hash = "";
  if (routes.has(url.href)) return url.pathname.slice(base.pathname.length);
}
async function verifiedPage(target, signal) {
  const url = new URL(target);
  url.search = url.hash = "";
  const source = await verifiedBytes(url, routes.get(url.href), signal);
  const page = new DOMParser().parseFromString(source, "text/html");
  const path = url.pathname.slice(base.pathname.length);
  const family = path.match(/^(?:ja\/)?browse\/([^/]+)\/$/)?.[1];
  if (
    page.documentElement.lang !== (path.startsWith("ja/") ? "ja" : "en") ||
    new URL(page.body.dataset.base, url).href !== base.href ||
    page.querySelector("#main")?.dataset.family !== (family || "") ||
    page.querySelector("#gallery")?.dataset.family !== family
  )
    throw Error("Unexpected route");
  return page;
}
// Start routing immediately so a pending link cannot win while this family
// is being verified. A rejected family loader is handled here for inline retry.
async function navigate(target, onError, { toolbar }) {
  cancelNavigation();
  pending = new AbortController();
  const { signal } = pending;
  const state = {
    galleryOpen: !toolbar && matchMedia("(max-width:920px)").matches,
  };
  try {
    await window.r04.route(target.href, {
      info: { familySignal: signal, toolbar, scrollY },
      state,
    });
  } catch (error) {
    if (signal.aborted) return;
    if (!(error instanceof Outdated)) return onError(error);
    try {
      // Reloading the new entry keeps its scroll position and dialog state.
      window.r04.syncHistoryEntry(target, { state });
      location.reload();
    } catch {
      // WebKit refuses history entries that are added too fast.
      location.assign(target);
    }
  } finally {
    if (pending?.signal === signal) pending = undefined;
  }
}
addEventListener("pagehide", cancelNavigation);
addEventListener("popstate", cancelNavigation);
window.r04 = {
  // Only a reloaded or revisited entry has a state before the router starts.
  revisited: history.state,
  navigate,
  cancelNavigation,
  outdated: (error) => error instanceof Outdated,
  load,
  categoryLabels,
  families: familyMetadata,
  routePath,
  verifiedPage,
  announcement,
  initShell,
};
function initShell(signal) {
  const locale = root.lang;
  window.r04.subjects = subjectMetadata.map((row) => ({
    ...row,
    label: row.label[locale],
  }));
  const params = new URLSearchParams(location.search);
  let mono = params.get("mono") === "1";
  try {
    if (!params.has("mono")) mono = sessionStorage.getItem("mono") === "1";
  } catch {}
  root.classList.toggle("mono", mono);
  document.addEventListener(
    "modechange",
    () => {
      try {
        sessionStorage.setItem(
          "mono",
          root.classList.contains("mono") ? "1" : "0",
        );
      } catch {}
    },
    { signal },
  );
  const trigger = document.querySelector("#locale"),
    languages = document.querySelector("#languages");
  trigger.setAttribute("role", "button");
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.setAttribute("aria-controls", "languages");
  // Local Gallery commits keep the header mounted across lifetimes.
  trigger.addEventListener(
    "keydown",
    (event) => {
      if (event.key === " ") {
        event.preventDefault();
        trigger.click();
      }
    },
    { signal },
  );
  trigger.addEventListener(
    "click",
    (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;
      event.preventDefault();
      for (const link of languages.querySelectorAll("[data-locale]")) {
        link.search = location.search;
        link.hash = location.hash;
      }
      trigger.setAttribute("aria-expanded", "true");
      languages.showModal();
      languages.querySelector("[aria-current]").focus();
    },
    { signal },
  );
  languages.addEventListener(
    "click",
    (event) => {
      if (event.target.closest("[aria-current],button")) {
        event.preventDefault();
        languages.close();
      } else if (event.target === languages) {
        const box = languages.getBoundingClientRect();
        if (
          event.clientX < box.left ||
          event.clientX > box.right ||
          event.clientY < box.top ||
          event.clientY > box.bottom
        )
          languages.close();
      }
    },
    { signal },
  );
  languages.addEventListener(
    "close",
    () => {
      trigger.setAttribute("aria-expanded", "false");
      // A delayed close event must not steal focus from the next interaction.
      if (!signal.aborted && document.activeElement === document.body)
        trigger.focus({ preventScroll: true });
    },
    { signal },
  );
}
