import { orderedSubjects } from "./order.js";
import { index, match } from "./search.js";

// Selected while the reader has chosen no icon.
const initial = "brush";
let bindings;
function initGallery({
  routed = false,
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
    sort = find("#sort"),
    styles = find("#family-filter");
  const rail = find("#details"),
    dialog = find("#gallery-detail");
  const narrow = matchMedia("(max-width:920px)");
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
      ...index([id, ...labels, ...aliases, key, ja]),
    };
  });
  const byId = new Map(items.map((entry) => [entry.id, entry]));
  let ordered, order, selected;
  function updateOrder() {
    if (order === sort.value) return;
    order = sort.value;
    ordered = orderedSubjects(window.r04.subjects, order).map(({ id }) =>
      byId.get(id),
    );
    const list = find(".results");
    if (ordered.some((entry, i) => entry.item !== list.children[i]))
      list.replaceChildren(...ordered.map((entry) => entry.item));
  }
  const prefix = html.lang === "ja" ? "ja/" : "";
  // Family documents are verified whole pages, but on the Gallery a family
  // change is local state: each strategy keeps the shell mounted and commits
  // only the family-dependent nodes. The router falls back to an ordinary
  // swap when live() no longer holds at commit time.
  window.r04.previewFor = (path, target, traverse, local) => {
    if (
      !path.startsWith(prefix + "browse/") ||
      target.searchParams.has("compare") ||
      document.querySelector("#quick[open]")
    )
      return;
    if (narrow.matches) return dialogPreview(target, traverse);
    if (local || traverse) return galleryPreview(target);
  };
  function dialogPreview(target, traverse) {
    // A direct ?icon= link can open the detail without a fragment. Only
    // retain it on traversal if the destination entry also had a modal.
    const subject = target.hash
      ? target.hash.slice(1)
      : traverse && history.state?.galleryOpen
        ? "icon-" + target.searchParams.get("icon")
        : null;
    if (!dialog.open || !selected || subject !== "icon-" + selected.id) return;
    const { article, id } = selected;
    const art = article.querySelector(".inspectArt");
    return {
      kind: "dialog",
      dialog,
      article,
      busy: art,
      stage: art.querySelector(".stamp"),
      live: () => dialog.open,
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
        patchStyleLinks(article, next, nextFamily);
        return { kind: "dialog", article, scrollTop, focus };
      },
    };
  }
  function galleryPreview(target) {
    const subject = target.hash.startsWith("#icon-")
      ? target.hash.slice(6)
      : target.searchParams.get("icon");
    // Keep the visible panel mounted even when a traversal selects another
    // icon; restore() then hides it in the same task.
    const article =
      selected && !rail.hidden && selected.article.parentElement === rail
        ? selected.article
        : undefined;
    const art =
      subject === selected?.id
        ? article?.querySelector(".inspectArt")
        : undefined;
    return {
      kind: "gallery",
      article,
      // Without the destination's preview the feedback belongs to the Style
      // control.
      busy: art || find(".catalog"),
      stage: art?.querySelector(".stamp") || styles.parentElement,
      live: () => root.isConnected && !narrow.matches && !dialog.open,
      commit(page) {
        const incoming = page.querySelector("#gallery");
        const nextFamily = incoming.dataset.family;
        const key = (node) => node.id;
        const rows = new Map(
          Array.from(incoming.querySelectorAll(".results .item"), (a) => [
            key(a),
            a,
          ]),
        );
        const details = new Map(
          Array.from(incoming.querySelectorAll("#details article"), (a) => [
            a.querySelector("h2").id,
            a,
          ]),
        );
        const links = root.querySelectorAll(".results .item");
        const articles = rail.querySelectorAll("article");
        // Validate the whole keyed projection before touching the live page.
        if (
          rows.size !== links.length ||
          details.size !== articles.length ||
          [...links].some((a) => !rows.get(key(a))?.querySelector("svg")) ||
          [...articles].some((a) => !details.has(a.querySelector("h2").id))
        )
          return;
        const scrollTop = rail.scrollTop;
        const focus = document.activeElement;
        if (find("#details #error")) find("#tools").after(find("#error"));
        for (const link of links)
          link
            .querySelector("svg")
            .replaceWith(rows.get(key(link)).querySelector("svg"));
        for (const current of articles) {
          const next = details.get(current.querySelector("h2").id);
          if (current !== article) {
            current.replaceWith(next);
            continue;
          }
          current.dataset.leaf = next.dataset.leaf;
          current
            .querySelector(".sample")
            .replaceChildren(...next.querySelector(".sample").childNodes);
          for (const selector of [".sizes", ".native", ".spread b"])
            current
              .querySelector(selector)
              .replaceWith(next.querySelector(selector));
          patchStyleLinks(current, next, nextFamily);
        }
        find("#plain").replaceWith(incoming.querySelector("#plain"));
        for (const option of styles.options)
          option.defaultSelected = option.value === nextFamily;
        styles.value = nextFamily;
        root.dataset.family = document.querySelector("main").dataset.family =
          nextFamily;
        return { kind: "gallery", article, scrollTop, focus };
      },
    };
  }
  function patchStyleLinks(article, next, nextFamily) {
    // Patch in place so a focused style control survives the commit.
    const links = article.querySelector(".style-links");
    const text = !links.classList.contains("families");
    for (const link of links.querySelectorAll("[data-style]")) {
      const active = link.dataset.style === nextFamily;
      if (text)
        link.replaceChildren(
          ...next.querySelector(
            '.style-links [data-style="' + link.dataset.style + '"]',
          ).childNodes,
        );
      else link.classList.toggle("chosen", active);
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
  }
  const mono = () => html.classList.contains("mono");
  function sync(push = false, clearHash = false) {
    const url = new URL(location.href);
    for (const [key, value] of Object.entries({
      q: search.value,
      category: category.value,
      sort: sort.value,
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
    } catch (error) {
      const button = previewButton(group, entry);
      button.textContent = t("Retry style previews", "プレビューを再読み込み");
      if (window.r04.outdated(error)) button.onclick = () => location.reload();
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
      if (retained?.kind === "gallery" && retained.article === article) {
        rail.scrollTop = retained.scrollTop;
        if (retained.focus?.isConnected && retained.focus !== document.body)
          retained.focus.focus({ preventScroll: true });
        article.querySelector(".sample svg").classList.add("preview-arrive");
        return;
      }
      if (focus) {
        rail.scrollTop = 0;
        title.focus({ preventScroll: true });
      }
    } else if (focus) link.focus();
  }
  function switchFamily(target, trigger) {
    const status = find("#error");
    const panel = trigger.closest("#details article");
    if (dialog.open) dialog.firstElementChild.prepend(status);
    else if (panel) panel.querySelector(".style-links").after(status);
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
    updateOrder();
    const listed = ordered.filter(
      (e) => !category.value || e.key === category.value,
    );
    let results = match(listed, search.value);
    const wanted = items.find((e) => e.id === id);
    const reset = !filter && wanted && !results.includes(wanted);
    if (reset) {
      search.value = category.value = "";
      results = ordered;
    }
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
    for (const entry of items) entry.item.hidden = !results.includes(entry);
    if (find("#details #error")) find("#tools").after(find("#error"));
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
    sort.value = params.get("sort") || "";
    if (sort.selectedIndex < 0) sort.value = "";
    styles.value = family;
    if (event || traverse || params.has("mono"))
      html.classList.toggle("mono", params.get("mono") === "1");
    const fragment =
      location.hash.startsWith("#icon-") && location.hash.slice(6);
    const id = fragment || params.get("icon");
    const filtered = !!(search.value || category.value);
    // The address always names the selected icon. Only a visit that starts there
    // with an icon of its own asks for the details. Otherwise a fragment does.
    const direct =
      !routed && !location.hash && !filtered && id && id !== initial;
    const open =
      !dismissed &&
      !(toolbar && !event) &&
      (!!fragment || (history.state?.galleryOpen ?? !!direct));
    const opener = dialog.open && !open ? selected?.link : null;
    if (opener) dialog.close();
    render(id || (filtered ? "" : initial), {
      open,
      focus: !!fragment && !(toolbar && !event),
    });
    if (retained?.article && retained.article !== selected?.article) {
      // Its controls still hold the previous family; rebuild on next select.
      retained.article.hidden = true;
      retained.article.classList.remove("ready");
    }
    if (open && !retained) selected?.link.scrollIntoView({ block: "center" });
    else opener?.focus({ preventScroll: true });
    document.dispatchEvent(new Event("modechange"));
  }
  for (const entry of items) {
    // Hiding the retained panel, even within one task, can drop its focus.
    if (entry.article !== retained?.article) entry.article.hidden = true;
    entry.link.addEventListener(
      "click",
      (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
          return;
        e.preventDefault();
        // Enter has no click count and no pointer. Firefox counts one click on
        // links, and older browsers do not name the pointer.
        const focus = e.detail === 0 || e.pointerType === "";
        render(entry.id, { open: true, focus, push: true });
      },
      { signal },
    );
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
  // Local family commits keep the toolbar and grid mounted. Bind once per
  // lifetime so retained controls never accumulate handlers.
  search.addEventListener("compositionstart", () => (composing = true), {
    signal,
  });
  search.addEventListener(
    "compositionend",
    () => {
      composing = false;
      filter();
    },
    { signal },
  );
  search.addEventListener(
    "input",
    (e) => {
      if (!composing && !e.isComposing) filter();
    },
    { signal },
  );
  category.addEventListener("change", filter, { signal });
  sort.addEventListener("change", filter, { signal });
  find("#clear").onclick = () => {
    search.value = category.value = "";
    render(initial);
    search.focus();
  };
  styles.addEventListener(
    "change",
    () => {
      if (styles.value === family) {
        cancelSwitch();
        return;
      }
      const target = new URL("../" + styles.value + "/", location.href);
      target.search = location.search;
      target.hash = location.hash;
      switchFamily(target, styles);
    },
    { signal },
  );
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
