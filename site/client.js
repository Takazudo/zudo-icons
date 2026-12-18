async function verifiedBytes(to, expected, signal) {
  const url = new URL(to);
  url.hash = url.search = "";

  if (!expected) throw Error("Unknown route");
  const response = await fetch(url, { signal, redirect: "error" });
  if (!response.ok || response.url !== url.href)
    throw Error("Unexpected response");
  const bytes = await response.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  if (
    Array.from(new Uint8Array(digest), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("") !== expected
  )
    throw Error("Stale page");
  signal.throwIfAborted();
  return new TextDecoder().decode(bytes);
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
const locale = root.lang;
const base = new URL(document.body.dataset.base, location.href);
const cache = new Map();
async function load(id, signal = new AbortController().signal) {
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

async function navigate(
  target,
  onError,
  { traverse = false, toolbar = false } = {},
) {
  cancelNavigation();
  pending = new AbortController();
  const { signal } = pending;
  const url = new URL(target, location.href);
  const destination = url.href;
  url.search = url.hash = "";
  let page, main;
  try {
    // Only the generated Gallery pages in this locale share the current shell.
    const family = Object.keys(familyMetadata).find(
      (key) =>
        new URL((locale === "ja" ? "ja/" : "") + "browse/" + key + "/", base)
          .href === url.href,
    );
    if (!family || !document.querySelector("#gallery"))
      throw Error("Invalid Gallery route");
    const source = await verifiedBytes(url, routes.get(url.href), signal);
    signal.throwIfAborted();
    page = new DOMParser().parseFromString(source, "text/html");
    main = page.querySelector("main");
    if (
      page.documentElement.lang !== locale ||
      main?.dataset.family !== family ||
      main.querySelector("#gallery")?.dataset.family !== family
    )
      throw Error("Unexpected Gallery page");
    if (!traverse)
      history.pushState(
        { galleryOpen: !toolbar && matchMedia("(max-width:920px)").matches },
        "",
        destination,
      );
  } catch (error) {
    if (!signal.aborted) onError(error);
    return;
  }
  // Consume exactly the verified bytes. Never fetch a second document to render.
  pending = undefined;
  document.querySelector("main").replaceWith(main);
  document.body.dataset.family = main.dataset.family;
  document.title = page.title;
  for (const meta of page.head.querySelectorAll(
    'meta[property],meta[name="description"],meta[name^="twitter:"]',
  )) {
    const key = meta.hasAttribute("property") ? "property" : "name";
    document.head.querySelector(
      "meta[" + key + '="' + meta.getAttribute(key) + '"]',
    ).content = meta.content;
  }
  for (const selector of [
    'link[rel="canonical"]',
    "#locale",
    "[data-locale=en]",
    "[data-locale=ja]",
  ])
    document
      .querySelector(selector)
      .setAttribute("href", page.querySelector(selector).getAttribute("href"));
  window.r04.initGallery({ toolbar, traverse });
  announcement.textContent = page.title;
}
addEventListener("pagehide", cancelNavigation);
window.r04 = {
  navigate,
  cancelNavigation,
  load,
  categoryLabels,
  subjects: subjectMetadata.map((row) => ({
    ...row,
    label: row.label[locale],
  })),
  families: familyMetadata,
};
const params = new URLSearchParams(location.search);
let mono = params.get("mono") === "1";
try {
  if (!params.has("mono")) mono = sessionStorage.getItem("mono") === "1";
} catch {}
root.classList.toggle("mono", mono);
document.addEventListener("modechange", () => {
  try {
    sessionStorage.setItem("mono", root.classList.contains("mono") ? "1" : "0");
  } catch {}
});
const trigger = document.querySelector("#locale"),
  languages = document.querySelector("#languages");
trigger.setAttribute("role", "button");
trigger.setAttribute("aria-expanded", "false");
trigger.setAttribute("aria-haspopup", "dialog");
trigger.setAttribute("aria-controls", "languages");
trigger.addEventListener("keydown", (event) => {
  if (event.key === " ") {
    event.preventDefault();
    trigger.click();
  }
});
trigger.addEventListener("click", (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  for (const link of languages.querySelectorAll("[data-locale]")) {
    link.search = location.search;
    link.hash = location.hash;
  }
  trigger.setAttribute("aria-expanded", "true");
  languages.showModal();
  languages.querySelector("[aria-current]").focus();
});
languages.addEventListener("click", (event) => {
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
});
languages.addEventListener("close", () => {
  trigger.setAttribute("aria-expanded", "false");
  // A delayed close event must not steal focus from the next interaction.
  if (document.activeElement === document.body)
    trigger.focus({ preventScroll: true });
});
