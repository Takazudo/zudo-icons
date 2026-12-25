window.r04.initArticles = (signal) => {
  const reader = document.querySelector(".reader");
  if (!reader) return;
  const find = (selector) => reader.querySelector(selector);
  const all = (selector) => Array.from(reader.querySelectorAll(selector));
  const root = document.documentElement;
  const t = (en, ja) => (root.lang === "ja" ? ja : en);
  const headings = all("h2[id]");
  const links = document.querySelectorAll(".outline a");
  const top = (el) => el.getBoundingClientRect().top;
  const atEnd = () => scrollY + innerHeight >= root.scrollHeight - 8;
  let chosen;
  function updateOutline() {
    // The end of the page can keep a chosen heading from moving up to its place
    // 98px below the top. It stays marked until the reader scrolls on.
    const last =
      chosen && top(chosen) > 90 ? chosen : scrollY > 0 && headings.at(-1);
    const current =
      (atEnd() && last) ||
      headings.filter((el) => top(el) < 160).at(-1) ||
      headings[0];
    for (const link of links) {
      if (link.hash === "#" + current?.id)
        link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  }
  function followHash() {
    chosen = headings.find((el) => "#" + el.id === location.hash);
    updateOutline();
  }
  function followScroll() {
    if (!atEnd()) chosen = undefined;
    updateOutline();
  }
  window.addEventListener("scroll", followScroll, { passive: true, signal });
  window.addEventListener("resize", updateOutline, { signal });
  window.addEventListener("popstate", followHash, { signal });
  followHash();

  async function copy(text, status, fallback) {
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = t("Copied", "コピーしました");
    } catch {
      fallback.hidden = false;
      fallback.focus();
      const range = document.createRange();
      range.selectNodeContents(fallback);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = t("Select and copy", "選択してコピー");
    }
  }
  for (const button of all("[data-doc-copy]")) {
    const box = button.closest(".listing,.prompt");
    const pre = box.querySelector("pre");
    pre.tabIndex = 0;
    button.hidden = false;
    button.addEventListener("click", () =>
      copy(pre.textContent, box.querySelector("[role=status]"), pre),
    );
  }

  const params = new URLSearchParams(location.search);
  function update(key, value) {
    const url = new URL(location.href);
    url.searchParams.set(key, value);
    window.r04.syncHistoryEntry(url, { replace: true, state: history.state });
  }
  const idea = find("#idea");
  if (idea) {
    const key = "zudo-icons:description";
    const reset = find("[data-reset-idea]");
    const manual = find(".manual");
    const status = find(".promptActions [role=status]");
    const hint = status.textContent;
    function changed() {
      manual.textContent = "";
      manual.hidden = true;
      status.textContent = hint;
      try {
        if (idea.value === idea.defaultValue) sessionStorage.removeItem(key);
        else sessionStorage.setItem(key, idea.value);
      } catch {}
    }
    try {
      idea.value = sessionStorage.getItem(key) ?? idea.defaultValue;
    } catch {}
    idea.addEventListener("input", changed);
    reset.hidden = false;
    reset.addEventListener("click", () => {
      idea.value = idea.defaultValue;
      changed();
      idea.focus();
    });
    find(".promptActions").hidden = false;
    find("[data-copy-idea]").addEventListener("click", () => {
      if (!idea.value.trim()) {
        status.textContent = t(
          "Describe your icon first.",
          "作りたいアイコンの説明を入力してください。",
        );
        idea.focus();
        return;
      }
      const text =
        idea.value.trim() +
        "\n\n" +
        find(".notes pre:not([hidden])").textContent;
      manual.textContent = text;
      manual.hidden = true;
      copy(text, status, manual);
    });
  }

  // Build highlighted text nodes without interpreting any SVG as HTML.
  function setExample(box, name, source) {
    box.querySelector(".spread span").textContent = name;
    box.querySelector("[role=status]").textContent = "";
    const code = box.querySelector("code");
    code.replaceChildren();
    for (const [i, part] of source
      .split(
        /("[^"\n]*"|\b(?:from|import|const|await|true|false|export|return|type|npm|install)\b)/g,
      )
      .entries()) {
      if (i % 2 === 0) {
        code.append(part);
        continue;
      }
      const span = document.createElement("span");
      span.className = part.startsWith('"') ? "string" : "kw";
      span.textContent = part;
      code.append(span);
    }
  }
  const api = window.r04;
  // The room for a control that needs drawings stays, also when they fail to
  // load. The static example stays with it, and no text moves.
  function reveal(control, id, start) {
    control.hidden = false;
    control.style.visibility = "hidden";
    api
      .load(id)
      .then((drawings) => {
        start(drawings);
        control.style.visibility = "";
      })
      .catch(() => {});
  }
  const recipe = find('[data-choice="recipe"]');
  let resource;
  function choose() {
    const family = recipe.value;
    for (const panel of all("[data-recipe]"))
      panel.hidden = panel.dataset.recipe !== family;
    if (idea) {
      find(".notes strong").textContent = api.families[family];
      idea.dispatchEvent(new Event("input"));
      return;
    }
    const link = find("[data-gallery-example]");
    link.href = find(".artStrip:not([hidden]) a").href;
    if (resource) {
      setExample(
        find('[data-example="SVG"]'),
        "HTML · rocket / " + api.families[family],
        api.snippet(resource, family, "rocket", "SVG"),
      );
      setExample(
        find('[data-example="Import"]'),
        "JavaScript",
        api.snippet(resource, family, "rocket", "Import"),
      );
    }
  }
  if (recipe) {
    const field = recipe.closest("label");
    function enable() {
      if (Object.hasOwn(api.families, params.get("recipe")))
        recipe.value = params.get("recipe");
      recipe.addEventListener("change", () => {
        choose();
        update("recipe", recipe.value);
      });
      choose();
    }
    if (idea) {
      field.hidden = false;
      enable();
    } else {
      reveal(field, "rocket", (result) => {
        resource = result;
        enable();
      });
      document.addEventListener("modechange", choose, { signal });
      const observer = new MutationObserver(choose);
      signal.addEventListener("abort", () => observer.disconnect());
      observer.observe(root, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });
    }
  }

  const brush = find('[data-example="brush"]');
  if (brush) {
    const buttons = all("[data-syntax]");
    reveal(buttons[0].parentElement, "brush", (result) => {
      let format = "SVG";
      function refresh() {
        setExample(
          brush,
          format + " · brush / " + api.families["fine-line"],
          api.snippet(result, "fine-line", "brush", format),
        );
        for (const b of buttons)
          b.setAttribute("aria-pressed", String(b.dataset.syntax === format));
        for (const p of all("[data-format]"))
          p.hidden = p.dataset.format !== format;
      }
      for (const b of buttons)
        b.addEventListener("click", () => {
          format = b.dataset.syntax;
          refresh();
        });
      refresh();
    });
  }

  const modes = all("[data-doc-mode]");
  function sync() {
    const mode = root.classList.contains("mono") ? "mono" : "color";
    for (const button of modes)
      button.setAttribute(
        "aria-pressed",
        String(mode === button.dataset.docMode),
      );
  }
  if (modes.length) {
    modes[0].parentElement.hidden = false;
    for (const button of modes)
      button.addEventListener("click", () => {
        const mono = button.dataset.docMode === "mono";
        root.classList.toggle("mono", mono);
        update("mono", mono ? "1" : "0");
        document.dispatchEvent(new Event("modechange"));
      });
    document.addEventListener("modechange", sync, { signal });
    sync();
  }
};
