import {
  init,
  navigate,
  syncHistoryEntry,
} from "@takazudo/zfb-runtime/client-router";
const $ = (s) => document.querySelector(s),
  html = document.documentElement;
const T = (en, ja) => (html.lang === "ja" ? ja : en);
const normalize = (s) =>
  s.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");
let timer;
function focusTarget(target, restore = false) {
  const rail = target.closest("#details");
  const sticky = rail && getComputedStyle(rail).position === "sticky";
  if (sticky && !restore) rail.scrollTop = 0;
  target.focus({ preventScroll: restore || !!sticky });
}
let bindings;
function setup(focus = false, restore = false) {
  clearTimeout(timer);
  $("#main").removeAttribute("aria-busy");
  $("#main").classList.add("enhanced");
  const main = $("main"),
    search = $("[type=search]"),
    select = $("#tools select"),
    mono = $("#mono"),
    count = $("#count"),
    error = $("#error"),
    clear = $("#clear");
  const items = [...main.querySelectorAll("li")],
    articles = [...main.querySelectorAll("article")];
  const locale = $("#locale"),
    other = locale.href.split(/[?#]/)[0];
  const url = new URL(location.href);
  search.value = url.searchParams.get("q") || "";
  if (url.searchParams.get("mono") === "1") mono.checked = true;
  else $("[name=mode]").checked = true;
  select.value = main.dataset.family;
  const entries = items.map((item) => {
    const [id, labels, aliases, category] = JSON.parse(item.dataset.terms);
    const terms = [id, ...labels, ...aliases].map(normalize);
    return {
      id,
      item,
      rank: (q) =>
        !q
          ? 0
          : id === q
            ? 1
            : terms.slice(1, 3).includes(q)
              ? 2
              : terms.includes(q)
                ? 3
                : terms.some((t) => t.split(" ").some((w) => w.startsWith(q)))
                  ? 4
                  : terms.some((t) => t.includes(q))
                    ? 5
                    : category.includes(q)
                      ? 6
                      : 7,
    };
  });
  const active = () =>
    location.hash.startsWith("#icon-") ? location.hash.slice(6) : "";
  function update(edit = false) {
    const id = active(),
      q = normalize(search.value),
      current = new URL(location.href);
    let selected = entries.find((e) => e.id === id),
      reset = false;
    if (selected && selected.rank(q) === 7) {
      if (edit) {
        selected = null;
        current.hash = "";
      } else {
        search.value = "";
        reset = true;
      }
    }
    const query = normalize(search.value);
    const results = entries
      .filter((e) => e.rank(query) < 7)
      .sort(
        (a, b) =>
          a.rank(query) - b.rank(query) ||
          (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
      );
    for (const e of entries) {
      e.item.hidden = !results.includes(e);
      const a = e.item.firstElementChild;
      if (selected === e) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    }
    // Moving a focused row even to its existing position can reset scroll.
    const list = $("ul");
    const visible = [...list.children].filter((item) => !item.hidden);
    if (results.some((e, i) => visible[i] !== e.item))
      for (const e of results) list.append(e.item);
    articles.forEach(
      (a) => (a.hidden = a.querySelector("h2").id !== "icon-" + selected?.id),
    );
    clear.hidden = !search.value;
    main.classList.toggle("mono", mono.checked);
    for (const [key, value] of [
      ["q", search.value],
      ["mono", mono.checked ? "1" : ""],
    ])
      if (value) current.searchParams.set(key, value);
      else current.searchParams.delete(key);
    if (current.href !== location.href)
      syncHistoryEntry(current, { replace: true, state: history.state });
    for (const link of main.querySelectorAll('article a[href^="../"]'))
      link.setAttribute(
        "href",
        link.getAttribute("href").split(/[?#]/)[0] + current.search + link.hash,
      );
    locale.href = other + current.search + current.hash;
    error.textContent =
      id && !selected && !edit
        ? T("Icon unavailable", "このアイコンは利用できません")
        : reset
          ? T("Search reset", "検索をリセットしました")
          : "";
    clearTimeout(timer);
    // Reserve the result count before ZFB restores the history entry's scroll.
    // Only debounce live announcements while the user edits the filter.
    const announce = () => {
      count.textContent = results.length
        ? T(
            results.length + " of " + items.length + " icons",
            "全" + items.length + "件中 " + results.length + "件",
          )
        : T("No matches", "該当するアイコンがありません");
    };
    if (edit) timer = setTimeout(announce, 200);
    else announce();
  }
  let composing = false;
  bindings?.abort();
  bindings = new AbortController();
  const { signal } = bindings;
  search.addEventListener("compositionstart", () => (composing = true), {
    signal,
  });
  search.addEventListener(
    "compositionend",
    () => {
      composing = false;
      update(true);
    },
    { signal },
  );
  search.oninput = (e) => {
    if (!composing && !e.isComposing) update(true);
  };
  clear.onclick = () => {
    search.value = "";
    update(true);
    search.focus();
  };
  $("fieldset").onchange = () => update(true);
  select.onchange = () => {
    const link = [...$("#plain").querySelectorAll("a")].find(
      (a) => a.getAttribute("href") === "../" + select.value + "/",
    );
    if (link)
      navigate(link.href + location.search + location.hash, {
        sourceElement: select,
      });
  };
  main.onclick = (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.ctrlKey || e.shiftKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (a.id.startsWith("row-"))
      syncHistoryEntry(location.href, {
        replace: true,
        state: { origin: a.id },
      });
    syncHistoryEntry(a.hash);
    update();
    focusTarget(document.getElementById(a.hash.slice(1)));
  };
  main.onkeydown = (e) => {
    if (
      e.key === "Escape" &&
      e.target.closest("article") &&
      !e.target.closest("details")
    )
      e.target.closest("article").querySelector("a").click();
  };
  update();
  $("#plain").hidden = true;
  $("#tools").hidden = false;

  if (focus) {
    const origin = history.state?.origin;
    const target = document.getElementById(origin || location.hash.slice(1));
    if (target && !target.closest("[hidden]")) focusTarget(target, restore);
    else if (origin || location.hash) count.focus();
  }
}
// Resolve the mount once, before the router changes the document URL.
const mount = new URL(".", document.currentScript.src);
const routes = new Map(
  Object.entries(hashes).map(([path, digest]) => [
    new URL(path, mount).href,
    digest,
  ]),
);
let renderedPath = location.pathname;
// ZFB settles hash destinations with location.href inside its swap.
// The resulting synchronous popstate is not another user traversal.
let settling = false;
document.addEventListener("zfb:after-swap", () => {
  settling = false;
});
const observer = new ResizeObserver((entries) => {
  for (const { target } of entries)
    html.style.setProperty(
      target.matches("header") ? "--bar" : "--footer",
      target.getBoundingClientRect().height + "px",
    );
});
function measureShell() {
  observer.disconnect();
  observer.observe($("header"));
  observer.observe($("footer"));
}
measureShell();

async function verifiedPage(to, signal) {
  const url = new URL(to);
  url.hash = url.search = "";
  const expected = routes.get(url.href);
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
  return new DOMParser().parseFromString(
    new TextDecoder().decode(bytes),
    "text/html",
  );
}

function reportFailure(to, source) {
  const select = $("#tools select");
  if (select) select.value = $("main").dataset.family;
  const error = $("#error") || $("#route-error");
  const retry = document.createElement("button");
  retry.textContent = T("Retry", "再試行");
  retry.onclick = () => {
    source?.focus();
    navigate(to.href, { sourceElement: source });
  };
  const direct = document.createElement("a");
  direct.href = to.href;
  direct.dataset.zfbReload = "";
  direct.textContent = T("Open directly", "直接開く");
  error.replaceChildren(
    T("Could not load page. ", "読み込めませんでした。"),
    retry,
    direct,
  );
  error.scrollIntoView({ block: "nearest" });
}

// ZFB's default loader can fall back to an unchecked document load.
// Override it for links, family choices and history traversals alike.
document.addEventListener("zfb:before-preparation", (event) => {
  event.loader = async () => {
    const main = $("main");
    main.setAttribute("aria-busy", "true");
    const select = $("#tools select");
    if (select && event.sourceElement === select)
      $("#error").textContent =
        T("Loading ", "読み込み中 ") + select.selectedOptions[0].textContent;
    try {
      event.newDocument = await verifiedPage(event.to, event.signal);
      if (select && event.sourceElement === select) {
        event.to.search = location.search;
        event.to.hash = location.hash;
      }
    } catch {
      if (event.signal.aborted) return;
      const target = event.to;
      // preventDefault would delegate to a full load. Keep the last good URL
      // and document instead, with an explicit native escape hatch.
      event.to = new URL(
        event.navigationType === "traverse" ? event.from : location.href,
      );
      if (event.navigationType === "traverse")
        syncHistoryEntry(event.to, { replace: true });
      reportFailure(target, event.sourceElement);
    } finally {
      if (!event.signal.aborted) main.removeAttribute("aria-busy");
    }
  };
});

document.addEventListener("zfb:before-swap", (event) => {
  const doc = event.newDocument;
  const failed = doc === document;
  const choice = event.sourceElement instanceof HTMLSelectElement;
  if (failed) event.viewTransition.skipTransition();
  event.swap = () => {
    settling = true;
    // ZFB settles the fragment after swap(), which can move focus and scroll
    // to a detail heading. A family choice keeps the user in the toolbar.
    if (choice || failed) {
      const y = scrollY;
      document.addEventListener(
        "zfb:after-swap",
        () => {
          scrollTo(0, y);
          if (choice) {
            const select = $("#tools select");
            select.focus({ preventScroll: true });
            select.scrollIntoView({ block: "nearest" });
          }
        },
        { once: true },
      );
    }
    if (failed) return;
    bindings?.abort();
    clearTimeout(timer);
    document.title = doc.title;
    const next = (s) => doc.querySelector(s);
    if (html.lang !== doc.documentElement.lang) {
      html.lang = doc.documentElement.lang;
      $("header").replaceWith(next("header"));
      $(".skip").replaceWith(next(".skip"));
    } else {
      const links = doc.querySelectorAll("header a, header use");
      document.querySelectorAll("header a, header use").forEach((link, i) => {
        link.setAttribute("href", links[i].getAttribute("href"));
        if (links[i].hasAttribute("aria-current"))
          link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      });
    }
    const assets = doc.querySelectorAll("head link");
    document
      .querySelectorAll("head link")
      .forEach((link, i) =>
        link.setAttribute("href", assets[i].getAttribute("href")),
      );
    $("footer").replaceWith(next("footer"));
    $("main").replaceWith(next("main"));
    enableCopy();
    measureShell();
    renderedPath = location.pathname;
    const restore = event.navigationType === "traverse";
    if ($("#tools")) setup(!choice, restore);
    if (!choice && !location.hash) $("main").focus({ preventScroll: true });
  };
});

function enableCopy() {
  document
    .querySelectorAll("main [data-copy]")
    .forEach((b) => (b.hidden = false));
}
document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-copy]");
  if (btn) {
    const article = btn.closest(".prompt, article"),
      text = article.querySelector(btn.dataset.copy),
      status = article.querySelector("[role=status]");
    try {
      await navigator.clipboard.writeText(text.textContent);
      status.textContent = T("Copied", "コピーしました");
    } catch {
      const disclosure = text.closest("details");
      if (disclosure) disclosure.open = true;
      text.tabIndex = -1;
      text.focus();
      getSelection().selectAllChildren(text);
      status.textContent = T("Select and copy", "選択してコピー");
    }
    return;
  }
});
init();
enableCopy();
if ($("#tools")) setup(true);
addEventListener("popstate", () => {
  if (!settling && location.pathname === renderedPath && $("#tools"))
    setup(true, true);
});
