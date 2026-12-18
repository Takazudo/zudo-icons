let bindings;
function initGallery({
  toolbar = false,
  traverse = false,
  retained,
  dismissed,
} = {}) {
  bindings?.abort();
  bindings = new AbortController();
  const { signal } = bindings;
  const path = location.pathname;
  const root = document.querySelector("#gallery");
  window.r04.previewFor = undefined;
  if (!root) return;
  const { family } = root.dataset;
  const html = document.documentElement;
  const t = (en, ja) => (html.lang === "ja" ? ja : en);
  const find = (s) => root.querySelector(s);
  const search = find("#search"),
    category = find("#category"),
    styles = find("#family-filter");
  const rail = find("#details"),
    dialog = find("#gallery-detail");
  const narrow = matchMedia("(max-width:920px)");
  const normalize = (s) =>
    s.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");
  const items = Array.from(root.querySelectorAll("li[data-terms]"), (item) => {
    const [id, labels, aliases, key] = JSON.parse(item.dataset.terms);
    const ja = Array.from(category.options).find((o) => o.value === key).dataset
      .ja;
    const title = document.getElementById("icon-" + id);
    return {
      id,
      item,
      key,
      link: item.firstElementChild,
      title,
      article: title.closest("article"),
      words: normalize([id, ...labels, ...aliases, key, ja].join(" ")),
    };
  });
  let selected;
  window.r04.previewFor = (path, target, traverse) => {
    // A direct ?icon= link can open the detail without a fragment. Only
    // retain it on traversal if the destination entry also had a modal.
    const subject = target.hash
      ? target.hash.slice(1)
      : traverse && history.state?.galleryOpen
        ? "icon-" + target.searchParams.get("icon")
        : null;
    const prefix = html.lang === "ja" ? "ja/" : "";
    if (
      !dialog.open ||
      !narrow.matches ||
      !selected ||
      !path.startsWith(prefix + "browse/") ||
      subject !== "icon-" + selected.id ||
      target.searchParams.has("compare") ||
      document.querySelector("#quick[open]")
    )
      return;
    const { article, id } = selected;
    return {
      dialog,
      article,
      commit(page) {
        const incoming = page.querySelector("#gallery");
        const next = incoming
          .querySelector("#icon-" + CSS.escape(id))
          .closest("article");
        const nextFamily = incoming.dataset.family;
        const scrollTop = dialog.scrollTop;
        const focus = document.activeElement;
        // Removing or reparenting a modal takes it out of the browser top layer.
        // Replace its siblings, retaining the subject, controls and focus trap.
        next.remove();
        for (const child of [...root.children])
          if (child !== dialog) child.remove();
        incoming.querySelector("#gallery-detail").remove();
        dialog.before(...incoming.children);
        dialog.querySelector("#error")?.remove();
        root.dataset.family = document.querySelector("main").dataset.family =
          nextFamily;
        article.dataset.leaf = next.dataset.leaf;
        for (const selector of [".inspectArt", ".native", ".spread b"])
          article
            .querySelector(selector)
            .replaceWith(next.querySelector(selector));
        const links = article.querySelector(".style-links");
        if (links.classList.contains("families")) {
          for (const link of links.querySelectorAll("[data-style]")) {
            const active = link.dataset.style === nextFamily;
            link.classList.toggle("chosen", active);
            if (active) link.setAttribute("aria-current", "page");
            else link.removeAttribute("aria-current");
          }
        } else links.replaceWith(next.querySelector(".style-links"));
        return { article, scrollTop, focus };
      },
    };
  };
  const mono = () => html.classList.contains("mono");
  function sync(push = false, clearHash = false) {
    const url = new URL(location.href);
    for (const [key, value] of Object.entries({
      q: search.value,
      category: category.value,
      mono: mono() ? "1" : "",
      icon: selected?.id,
    })) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (clearHash) url.hash = "";
    else if (push || url.hash.startsWith("#icon-"))
      url.hash = selected ? "icon-" + selected.id : "";
    const galleryOpen = dialog.open;
    if (
      url.href !== location.href ||
      history.state?.galleryOpen !== galleryOpen
    )
      window.r04.syncHistoryEntry(url, {
        replace: !push,
        state: { ...history.state, galleryOpen },
      });
    for (const link of selected?.article.querySelectorAll("[data-style]") ||
      []) {
      link.search = url.search;
    }
    for (const link of document.querySelectorAll("#locale,[data-locale]")) {
      link.search = url.search;
      link.hash = url.hash;
    }
    find("#mono").setAttribute("aria-pressed", String(mono()));
    find("#color").setAttribute("aria-pressed", String(!mono()));
  }
  async function previews(entry) {
    const group = entry.article.querySelector(".style-links");
    if (group.classList.contains("families") || group.hasAttribute("aria-busy"))
      return;
    group.setAttribute("aria-busy", "true");
    try {
      const resource = await window.r04.load(entry.id, signal);
      if (signal.aborted) return;
      const links = [...group.querySelectorAll("[data-style]")];
      const drawings = links.map((a) =>
        window.r04.art(resource, a.dataset.style, 26),
      );
      links.forEach((a, i) => {
        a.title = a.firstChild.textContent;
        a.setAttribute("aria-label", a.title);
        a.className = a.dataset.style === family ? "square chosen" : "square";
        a.replaceChildren(drawings[i]);
      });
      group.className = "style-links families";
      const retry = group.querySelector("button");
      if (retry === document.activeElement) links[0].focus();
      retry?.remove();
    } catch {
      const button = previewButton(group, entry);
      button.textContent = t("Retry style previews", "プレビューを再読み込み");
    } finally {
      group.removeAttribute("aria-busy");
    }
  }
  function previewButton(group, entry) {
    let button = group.querySelector("button");
    if (!button) {
      button = document.createElement("button");
      button.className = "plain";
      button.textContent = t("Show style previews", "スタイルをプレビュー");
      button.onclick = () => previews(entry);
      group.prepend(button);
    }
    return button;
  }
  function enhance(entry, load) {
    const { article, id } = entry;
    if (!article.classList.contains("ready") || article === retained?.article) {
      const resource = {
        drawings: { [family]: JSON.parse(article.dataset.leaf) },
        prismSlot: Number(article.dataset.slot),
      };
      const actions = article.querySelector(".gallery-actions");
      if (actions.firstElementChild)
        actions.firstElementChild.updateDrawing(resource, family);
      else actions.append(window.r04.controls(resource, family, id));
      for (const button of article.querySelectorAll(
        ".enlarge,.compare-styles",
      )) {
        button.hidden = false;
        button.onclick = () => {
          cancelSwitch();
          window.r04.compare(id, family, button);
        };
      }
      const close = article.querySelector(".dismiss");
      close.hidden = false;
      close.onclick = () => dialog.close();
      article.querySelector(".back").onclick = (e) => {
        e.preventDefault();
        if (dialog.open) dialog.close();
        entry.link.focus();
      };
      const aliases = article.querySelector(".keywords").lastChild;
      aliases.textContent = aliases.textContent.replaceAll(" / ", " · ");
      article.classList.add("ready");
    }
    const group = article.querySelector(".style-links");
    if (load) previews(entry);
    else if (!group.classList.contains("families")) previewButton(group, entry);
  }
  function place(open, focus) {
    if (!selected) return;
    const { article, title, link } = selected;
    if (narrow.matches && open) {
      if (retained?.article === article && dialog.open) {
        dialog.scrollTop = retained.scrollTop;
        const control = dialog.contains(retained.focus)
          ? retained.focus
          : article.querySelector(".style-links [aria-current]") || title;
        control.focus({ preventScroll: true });
        article.querySelector(".sample svg").classList.add("preview-arrive");
        return;
      }
      dialog.firstElementChild.append(article);
      dialog.setAttribute("aria-labelledby", title.id);
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
      (focus ? title : article.querySelector(".dismiss")).focus({
        preventScroll: true,
      });
    } else if (!narrow.matches) {
      if (dialog.open) dialog.close();
      if (article.parentElement !== rail) rail.append(article);
      if (focus) {
        rail.scrollTop = 0;
        title.focus({ preventScroll: true });
      }
    } else if (focus) link.focus();
  }
  function switchFamily(target, trigger) {
    const status = find("#error");
    if (dialog.open) dialog.firstElementChild.prepend(status);
    else find("#tools").after(status);
    status.replaceChildren();
    window.r04.navigate(
      target,
      () => {
        styles.value = family;
        const retry = document.createElement("button");
        retry.className = "btn";
        retry.textContent = t("Retry", "再試行");
        retry.onclick = () => switchFamily(target, trigger);
        const direct = document.createElement("a");
        direct.href = target.href;
        direct.dataset.zfbReload = "";
        direct.className = "textlink";
        direct.textContent = t("Open page directly", "直接ページを開く");
        status.replaceChildren(
          t("Could not verify this style.", "スタイルを確認できませんでした。"),
          retry,
          direct,
        );
        trigger.focus({ preventScroll: true });
      },
      { toolbar: trigger === styles },
    );
  }
  root.addEventListener(
    "click",
    (event) => {
      const link = event.target.closest(".style-links a[data-style]");
      if (
        !link ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0
      )
        return;
      event.preventDefault();
      if (link.dataset.style === family) {
        cancelSwitch();
        return;
      }
      switchFamily(new URL(link.href), link);
    },
    { signal },
  );
  function cancelSwitch() {
    window.r04.cancelNavigation();
    styles.value = family;
  }
  function render(
    id,
    { filter = false, open = false, focus = false, push = false } = {},
  ) {
    cancelSwitch();
    const query = normalize(search.value);
    const matches = (e) =>
      (!category.value || e.key === category.value) && e.words.includes(query);
    const wanted = items.find((e) => e.id === id);
    const reset = !filter && wanted && !matches(wanted);
    if (reset) search.value = category.value = "";
    const results = reset ? items : items.filter(matches);
    const next = results.includes(wanted) ? wanted : results[0];
    if (selected !== next && selected) {
      if (dialog.open) dialog.close();
      if (selected.article.parentElement !== rail)
        rail.append(selected.article);
      selected.article.hidden = true;
      selected.link.classList.remove("chosen");
      selected.link.removeAttribute("aria-current");
      rail.scrollTop = 0;
    }
    selected = next;
    for (const entry of items) entry.item.hidden = !(reset || matches(entry));
    const n = results.length;
    find("#count").textContent = t(
      n === 1 ? "1 icon" : n + " icons",
      n + " 件",
    );
    find("#error").textContent = reset
      ? t("Search reset", "検索をリセットしました")
      : id && !wanted
        ? t("Icon unavailable", "このアイコンは利用できません")
        : "";
    find(".empty").hidden = !!n;
    find(".results").hidden = rail.hidden = !n;
    if (selected) {
      selected.article.hidden = false;
      selected.link.classList.add("chosen");
      selected.link.setAttribute("aria-current", "true");
      enhance(selected, !filter && (!narrow.matches || open));
      place(open, focus);
    }
    sync(push, filter && wanted !== next);
  }
  function restore(event) {
    if (path !== location.pathname) return;
    const params = new URLSearchParams(location.search);
    search.value = params.get("q") || "";
    category.value = params.get("category") || "";
    if (category.selectedIndex < 0) category.value = "";
    styles.value = family;
    if (event || traverse || params.has("mono"))
      html.classList.toggle("mono", params.get("mono") === "1");
    const fragment =
      location.hash.startsWith("#icon-") && location.hash.slice(6);
    const id = fragment || params.get("icon");
    const open =
      !dismissed &&
      !(toolbar && !event) &&
      (!!fragment ||
        (history.state?.galleryOpen ??
          !!(id && !search.value && !category.value)));
    const opener = dialog.open && !open ? selected?.link : null;
    if (opener) dialog.close();
    render(id || (!search.value && !category.value ? "brush" : ""), {
      open,
      focus: !!fragment && !(toolbar && !event),
    });
    if (open && !retained) selected?.link.scrollIntoView({ block: "center" });
    else opener?.focus({ preventScroll: true });
    document.dispatchEvent(new Event("modechange"));
  }
  for (const entry of items) {
    entry.article.hidden = true;
    entry.link.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
        return;
      e.preventDefault();
      render(entry.id, { open: true, focus: e.detail === 0, push: true });
    });
  }
  dialog.addEventListener(
    "click",
    (e) => {
      if (e.target === dialog) dialog.close();
    },
    { signal },
  );
  dialog.addEventListener("cancel", cancelSwitch, { signal });
  dialog.addEventListener(
    "close",
    () => {
      if (
        signal.aborted ||
        dialog.open ||
        !selected ||
        !dialog.contains(selected.article)
      )
        return;
      cancelSwitch();
      find("#tools").after(find("#error"));
      rail.append(selected.article);
      sync(false, true);
      selected.link.focus({ preventScroll: true });
    },
    { signal },
  );
  narrow.addEventListener(
    "change",
    () => {
      cancelSwitch();
      const active = rail.contains(document.activeElement) || dialog.open;
      place(active, active);
      if (!narrow.matches && selected && !search.value && !category.value)
        previews(selected);
    },
    { signal },
  );
  function filter() {
    render(selected?.id, { filter: true });
    window.scrollTo(0, 0);
  }
  let composing = false;
  search.addEventListener("compositionstart", () => (composing = true));
  search.addEventListener("compositionend", () => {
    composing = false;
    filter();
  });
  search.addEventListener("input", (e) => {
    if (!composing && !e.isComposing) filter();
  });
  category.addEventListener("change", filter);
  find("#clear").onclick = () => {
    search.value = category.value = "";
    render("brush");
    search.focus();
  };
  styles.addEventListener("change", () => {
    const target = new URL("../" + styles.value + "/", location.href);
    target.search = location.search;
    target.hash = location.hash;
    switchFamily(target, styles);
  });
  for (const key of ["color", "mono"])
    find("#" + key).onclick = () => {
      cancelSwitch();
      html.classList.toggle("mono", key === "mono");
      document.dispatchEvent(new Event("modechange"));
    };
  document.addEventListener("modechange", () => sync(), { signal });
  window.addEventListener("popstate", restore, { signal });
  window.addEventListener("hashchange", restore, { signal });
  root.classList.add("interactive");
  rail.classList.add("inspector");
  find("#plain").hidden = true;
  find("#tools").hidden = find("#privacy").hidden = false;
  restore();
  if (dismissed) {
    sync(false, true);
    selected?.link.focus({ preventScroll: true });
    dismissed = false;
  }
  retained = undefined;
  if (toolbar && !dialog.open) {
    styles.focus({ preventScroll: true });
    styles.scrollIntoView({ block: "nearest" });
  }
}
window.r04.initGallery = initGallery;
