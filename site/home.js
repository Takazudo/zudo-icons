import closeIcon from "../dist/styles/rounded/icons/close.js";
import checkIcon from "../dist/styles/rounded/icons/check.js";

window.r04.initHome = (signal) => {
  const api = window.r04;
  const { subjects, families, categoryLabels } = api;
  const byId = new Map(subjects.map((row) => [row.id, row]));
  const ja = document.documentElement.lang === "ja";
  const t = (en, jp) => (ja ? jp : en);
  const root = document.body.dataset.base + (ja ? "ja/" : "");
  const mono = () => document.documentElement.classList.contains("mono");
  const gallery = (id, family) =>
    root +
    "browse/" +
    family +
    "/?icon=" +
    id +
    (mono() ? "&mono=1" : "") +
    "#icon-" +
    id;

  function params(changes) {
    const url = new URL(location.href);
    for (const [key, value] of Object.entries(changes)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    window.r04.syncHistoryEntry(url, { replace: true, state: history.state });
  }

  function element(tag, className, ...children) {
    const el = document.createElement(tag);
    el.className = className;
    el.append(...children);
    return el;
  }
  const button = (name, label, handler) => {
    const el = element("button", name, label);
    el.type = "button";
    el.addEventListener("click", handler);
    return el;
  };
  const loading = t("Loading drawings…", "アイコンを読み込み中…");
  // Only the reader may reload the page for an outdated file. The dialog
  // reopens from the URL, so an automatic reload could repeat forever.
  function failed(container, error, retry, changes = {}) {
    container.replaceChildren(
      t("Could not load drawings. ", "アイコンを読み込めませんでした。"),
      button("btn retry", t("Retry", "再試行"), () => {
        if (!api.outdated(error)) return retry();
        params(changes);
        location.reload();
      }),
    );
  }

  // A single native modal can be stacked over the mobile Gallery detail.
  const dialog = element("dialog", "");
  dialog.id = "quick";
  dialog.setAttribute("aria-labelledby", "comparison-title");
  document.body.append(dialog);
  const glyph = (leaf, size) =>
    api.art({ drawings: { rounded: leaf } }, "rounded", size);
  const close = button("square", glyph(closeIcon, 18), () => dialog.close());
  close.setAttribute("aria-label", t("Close", "閉じる"));
  const title = element("h2", "");
  title.id = "comparison-title";
  const info = element("small", "");
  const head = element(
    "div",
    "modalHead spread",
    element("div", "", title, info),
    close,
  );
  const body = element("div", "modalBody");
  dialog.append(head, body);
  // Dialogs restored on load share a native close group. Dismiss only the top one.
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !event.isComposing) {
      event.preventDefault();
      dialog.close();
    }
  });
  let opener,
    revision = 0;
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    if (
      event.clientX < left ||
      event.clientX > right ||
      event.clientY < top ||
      event.clientY > bottom
    )
      dialog.close();
  });
  dialog.addEventListener("close", () => {
    if (signal.aborted || dialog.open) return;
    revision++;
    params({ compare: null, style: null });
    body.replaceChildren();
    opener?.focus({ preventScroll: true });
  });

  function drawComparison(resource, id, initial) {
    const modes = element("div", "seg");
    const choices = element("div", "choices");
    const outputs = element("div", "comparison-outputs");
    function select(family) {
      for (const choice of choices.children) {
        const active = choice.dataset.style === family;
        choice.classList.toggle("chosen", active);
        choice.setAttribute("aria-pressed", String(active));
        choice.querySelector(".mark").hidden = !active;
      }
      params({ compare: id, style: family });
      outputs.replaceChildren(api.controls(resource, family, id, true));
    }
    function updateModes() {
      modes.firstChild.setAttribute("aria-pressed", String(!mono()));
      modes.lastChild.setAttribute("aria-pressed", String(mono()));
    }
    for (const [name, value] of [
      [t("Color", "カラー"), false],
      [t("Mono", "単色"), true],
    ]) {
      modes.append(
        button("", name, () => {
          document.documentElement.classList.toggle("mono", value);
          params({ mono: value ? "1" : null });
          document.dispatchEvent(new Event("modechange"));
          updateModes();
        }),
      );
    }
    updateModes();
    for (const [family, name] of Object.entries(families)) {
      const choice = button("choice", name, () => select(family));
      choice.dataset.style = family;
      const mark = element("span", "mark", glyph(checkIcon, 20));
      mark.setAttribute("aria-hidden", "true");
      choice.prepend(api.art(resource, family, 48), mark);
      choices.append(choice);
    }
    body.replaceChildren(
      element(
        "div",
        "spread",
        element("b", "key", t("All 10 styles", "全10スタイル")),
        modes,
      ),
      choices,
      outputs,
    );
    select(initial);
  }

  api.compare = async (id, family, trigger) => {
    if (!byId.has(id) || !Object.hasOwn(families, family)) return;
    const current = ++revision;
    const { label, category } = byId.get(id);
    title.textContent = label;
    info.replaceChildren(
      element("code", "", id),
      " · ",
      t(
        category[0].toUpperCase() + category.slice(1),
        categoryLabels[category],
      ),
    );
    const status = element("div", "flex", loading);
    status.setAttribute("role", "status");
    body.replaceChildren(status);
    opener = trigger;
    if (!dialog.open) dialog.showModal();
    close.focus({ preventScroll: true });
    dialog.scrollTop = 0;
    params({ compare: id, style: family });
    let resource;
    try {
      resource = await api.load(id);
    } catch (error) {
      if (current !== revision || !dialog.open) return;
      failed(status, error, () => api.compare(id, family, trigger));
      const native = element("a", "btn", t("Open in Gallery", "一覧で開く"));
      native.href = gallery(id, family);
      status.append(native);
      return;
    }
    if (current === revision && dialog.open)
      drawComparison(resource, id, family);
  };

  document.body.addEventListener(
    "click",
    (event) => {
      const target = event.target.closest("[data-compare]");
      if (
        !target ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const { compare, style } = target.dataset;
      if (!byId.has(compare) || !Object.hasOwn(families, style)) return;
      event.preventDefault();
      api.compare(compare, style, target);
    },
    { signal },
  );

  function updateLink(link, id, resource) {
    const family = link.dataset.style;
    const caption = byId.get(id).label + " · " + families[family];
    link.href = gallery(id, family);
    link.dataset.compare = id;
    link.title = caption;
    link.setAttribute("aria-label", caption);
    const first = link.querySelector("svg");
    const art = api.art(resource, family, Number(first.getAttribute("width")));
    for (const svg of link.querySelectorAll("svg"))
      svg.replaceWith(art.cloneNode(true));
  }
  const url = new URL(location.href);
  const subject = document.getElementById("subject");
  const status = document.getElementById("comparison-status");
  if (subject) {
    let request = 0;
    async function choose(id) {
      const current = ++request;
      status.textContent = loading;
      let resource;
      try {
        resource = await api.load(id);
      } catch (error) {
        if (current !== request) return;
        subject.value = document.querySelector(
          ".comparison .choice",
        ).dataset.compare;
        failed(status, error, () => choose(id), { subject: id });
        return;
      }
      if (current !== request) return;
      for (const link of document.querySelectorAll(".comparison .choice"))
        updateLink(link, id, resource);
      for (const link of document.querySelectorAll("[data-browse-style]")) {
        link.href = gallery(id, link.dataset.browseStyle);
      }
      const code = document.getElementById("subject-id");
      if (code) code.textContent = id;
      subject.value = id;
      status.textContent = "";
      params({ subject: id });
    }
    document.getElementById("subject-label").hidden = false;
    subject.addEventListener("change", () => choose(subject.value));
    const requested = url.searchParams.get("subject");
    if (requested && byId.has(requested) && requested !== "rocket")
      choose(requested);
  }

  const shuffle = document.getElementById("shuffle");
  if (shuffle) {
    const feedback = element("div", "");
    feedback.setAttribute("role", "status");
    shuffle.parentElement.after(feedback);
    async function randomize() {
      if (shuffle.getAttribute("aria-disabled") === "true") return;
      shuffle.setAttribute("aria-disabled", "true");
      feedback.textContent = loading;
      const links = [...document.querySelectorAll(".tile")];
      const ids = links.map((link) => {
        const other = subjects.filter((row) => row.id !== link.dataset.compare);
        return other[Math.floor(Math.random() * other.length)].id;
      });
      try {
        const resources = await Promise.all(ids.map((id) => api.load(id)));
        links.forEach((link, index) =>
          updateLink(link, ids[index], resources[index]),
        );
        feedback.textContent = "";
      } catch (error) {
        failed(feedback, error, randomize);
      } finally {
        shuffle.removeAttribute("aria-disabled");
      }
    }
    shuffle.hidden = false;
    shuffle.addEventListener("click", randomize);
  }
  // Restore the underlying Gallery detail before opening the topmost dialog.
  function restoreComparison() {
    const search = new URLSearchParams(location.search);
    const id = search.get("compare"),
      style = search.get("style");
    if (!byId.has(id) || !Object.hasOwn(families, style)) {
      if (dialog.open) dialog.close();
      return;
    }
    api.compare(
      id,
      style,
      document.querySelector(
        '[data-compare="' + id + '"][data-style="' + style + '"]',
      ) ||
        document.querySelector("#gallery-detail[open] .compare-styles") ||
        document.getElementById("row-" + id) ||
        subject,
    );
  }
  signal.addEventListener("abort", () => {
    revision++;
    dialog.remove();
  });
  api.restoreComparison = restoreComparison;
  // A cold fragment navigation can focus the underlying #icon-* after the
  // native dialog opens. Restore focus only when it escaped the active modal.
  addEventListener(
    "load",
    () =>
      requestAnimationFrame(() => {
        if (dialog.open && !dialog.contains(document.activeElement))
          close.focus({ preventScroll: true });
      }),
    { once: true, signal },
  );
  const path = location.pathname;
  addEventListener(
    "popstate",
    () =>
      requestAnimationFrame(() => {
        if (!signal.aborted && path === location.pathname) restoreComparison();
      }),
    { signal },
  );
};
