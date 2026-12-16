const $ = (s) => document.querySelector(s),
  html = document.documentElement;
const T = (en, ja) => (html.lang === "ja" ? ja : en);
const theme = $("#theme"),
  pref = matchMedia("(prefers-color-scheme:dark)");
let override;
try {
  override = localStorage.theme;
} catch {}
function paint() {
  const dark = override ? override === "dark" : pref.matches;
  html.dataset.theme = dark ? "dark" : "light";
  theme.textContent = dark ? T("Light", "ライト") : T("Dark", "ダーク");
  theme.hidden = false;
}
paint();
pref.onchange = paint;
theme.onclick = () => {
  override = html.dataset.theme === "dark" ? "light" : "dark";
  paint();
  try {
    localStorage.theme = override;
  } catch {}
};
const normalize = (s) =>
  s.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");
let pending, timer;
function cancelSwitch() {
  pending?.abort();
  pending = null;
  $("#main").removeAttribute("aria-busy");
}
let bindings;
function setup(focus = false) {
  cancelSwitch();
  const main = $("main"),
    search = $("[type=search]"),
    select = $("select"),
    mono = $("#mono"),
    count = $("#count"),
    error = $("#error"),
    clear = $("#clear");
  const items = [...main.querySelectorAll("li")],
    articles = [...main.querySelectorAll("article")];
  const locale = $("#locale"),
    other = locale.href;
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
    for (const e of results) $("ul").append(e.item);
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
    history.replaceState(history.state, "", current);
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
    timer = setTimeout(
      () =>
        (count.textContent = results.length
          ? T(
              results.length + " of " + items.length + " icons",
              "全" + items.length + "件中 " + results.length + "件",
            )
          : T("No matches", "該当するアイコンがありません")),
      200,
    );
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
  select.onchange = async () => {
    cancelSwitch();
    const target = select.value;
    const link = [...$("#plain").querySelectorAll("a")].find(
      (a) => a.getAttribute("href") === "../" + target + "/",
    );
    if (!link) return;
    const controller = (pending = new AbortController());
    main.setAttribute("aria-busy", "true");
    error.textContent =
      T("Loading ", "読み込み中 ") + select.selectedOptions[0].textContent;
    try {
      const res = await fetch(link.href, {
        signal: controller.signal,
        redirect: "error",
      });
      if (!res.ok || res.url !== link.href) throw Error();
      const bytes = await res.arrayBuffer();
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      if (
        Array.from(new Uint8Array(digest), (b) =>
          b.toString(16).padStart(2, "0"),
        ).join("") !== hashes[html.lang + "/" + target]
      )
        throw Error();
      const doc = new DOMParser().parseFromString(
        new TextDecoder().decode(bytes),
        "text/html",
      );
      const next = doc.querySelector("main");
      const counterpart = doc.querySelector("#locale")?.getAttribute("href");
      if (
        !counterpart ||
        next?.dataset.family !== target ||
        doc.documentElement.lang !== html.lang ||
        !doc.title
      )
        throw Error();
      if (controller.signal.aborted) return;
      history.pushState(null, "", link.href + location.search + location.hash);
      document.title = doc.title;
      locale.href = counterpart;
      main.replaceWith(next);
      setup();
      $("select").focus();
    } catch {
      if (controller.signal.aborted) return;
      cancelSwitch();
      select.value = main.dataset.family;
      const retry = document.createElement("button");
      retry.textContent = T("Retry", "再試行");
      retry.onclick = () => {
        select.value = target;
        select.focus();
        select.onchange();
      };
      const direct = link.cloneNode(true);
      direct.href += location.search + location.hash;
      error.replaceChildren(
        T("Could not load family. ", "読み込めませんでした。"),
        retry,
        direct,
      );
    }
  };
  main.onclick = async (e) => {
    const btn = e.target.closest("[data-copy]");
    if (btn) {
      const article = btn.closest("article"),
        text = article.querySelector(btn.dataset.copy),
        status = article.querySelector("[role=status]");
      try {
        await navigator.clipboard.writeText(text.textContent);
        status.textContent = T("Copied", "コピーしました");
      } catch {
        article.querySelector("details").open = true;
        text.tabIndex = -1;
        text.focus();
        getSelection().selectAllChildren(text);
        status.textContent = T("Select and copy", "選択してコピー");
      }
      return;
    }
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.ctrlKey || e.shiftKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (a.id.startsWith("row-")) history.replaceState({ origin: a.id }, "");
    history.pushState(null, "", a.hash);
    update();
    document.getElementById(a.hash.slice(1)).focus();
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
  main.querySelectorAll("[data-copy]").forEach((b) => (b.hidden = false));
  if (focus) {
    const origin = history.state?.origin;
    const target = document.getElementById(origin || location.hash.slice(1));
    if (target && !target.closest("[hidden]")) target.focus();
    else if (origin || location.hash) count.focus();
  }
}
if ($("#tools")) {
  setup(true);
  window.onpopstate = () => {
    if (location.pathname.split("/").at(-2) !== $("main").dataset.family) {
      cancelSwitch();
      location.reload();
    } else {
      $("#locale").href = $("#locale").href.split(/[?#]/)[0];
      setup(true);
    }
  };
}
