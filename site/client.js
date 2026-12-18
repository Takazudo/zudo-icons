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
async function navigate(target, onError) {
  cancelNavigation();
  pending = new AbortController();
  const { signal } = pending;
  const url = new URL(target, location.href);
  const destination = url.href;
  url.search = url.hash = "";
  try {
    await verifiedBytes(url, routes.get(url.href), signal);
    signal.throwIfAborted();
    location.assign(destination);
  } catch (error) {
    if (!signal.aborted) onError(error);
  }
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
  trigger.focus({ preventScroll: true });
});
