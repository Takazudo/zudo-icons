import { icon, dom } from "../tools/consumer/render.js";
import { design } from "../dist/metadata.js";
import copy from "../dist/styles/rounded/icons/copy.js";
import download from "../dist/styles/rounded/icons/download.js";
import link from "../dist/styles/rounded/icons/link.js";

const root = document.documentElement;
const ja = () => root.lang === "ja";
const t = (en, jp) => (ja() ? jp : en);
const mono = () => root.classList.contains("mono");
const formats = ["SVG", "JSX", "TSX", "Import"];

// Keep previews live across palette changes. Only exported accents are frozen.
function art(resource, family, size, standalone = false) {
  const slot = resource.prismSlot;
  const prism = family === "prism";
  const palette = prism ? design.prism[slot] : design.copper;
  const accent = standalone
    ? mono()
      ? "currentColor"
      : palette[root.dataset.theme === "dark" ? "dark" : "light"]
    : `var(--${prism ? "p" + slot : "spot"},currentColor)`;
  const svg = icon(dom, resource.drawings[family], accent);
  svg.setAttribute("width", size);
  svg.setAttribute("height", size);
  svg.setAttribute("focusable", "false");
  return svg;
}

function snippet(resource, family, id, format) {
  if (format === "Import")
    return `import icon from "@takazudo/zudo-icons/styles/${family}/icons/${id}";`;
  if (format === "ID") return id;
  if (format === "Link") return gallery(family, id);
  const svg = art(resource, family, 24, true);
  // Serialize only the closed, trusted package projection. Never parse a snippet into the page.
  let source = new XMLSerializer()
    .serializeToString(svg)
    .replaceAll("><", ">\n  <")
    .replace("  </svg>", "</svg>");
  if (format === "SVG") return source;
  source = source.replace(
    /(stroke|fill)-([a-z])/g,
    (_, prefix, c) => prefix + c.toUpperCase(),
  );
  if (format === "JSX") return source;
  const name =
    "Icon" +
    (id + "-" + family)
      .split(/[^a-z0-9]+/i)
      .map((part) => part.slice(0, 1).toUpperCase() + part.slice(1))
      .join("");
  const body = source.replace(">", " {...props}>").replaceAll("\n", "\n    ");
  return `import type { SVGProps } from "react";

export function ${name}(props: SVGProps<SVGSVGElement>) {
  return (
    ${body}
  );
}`;
}

function gallery(family, id) {
  const base = new URL(document.body.dataset.base, location.href);
  const url = new URL((ja() ? "ja/" : "") + "browse/" + family + "/", base);
  url.searchParams.set("icon", id);
  if (document.body.dataset.family) {
    const current = new URL(location.href);
    for (const key of ["q", "category"])
      if (current.searchParams.get(key))
        url.searchParams.set(key, current.searchParams.get(key));
  }
  if (mono()) url.searchParams.set("mono", "1");
  url.hash = "icon-" + id;
  return url.href;
}

function element(tag, cls = "", label = "") {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = label;
  return node;
}
function button(cls, label, action, glyph) {
  const node = element("button", cls, label);
  node.type = "button";
  if (glyph) node.prepend(icon(dom, glyph));
  node.onclick = action;
  return node;
}

// Detached inspectors are not retained when the selected subject changes.
const refresh = new WeakMap();
new MutationObserver(() => {
  for (const box of document.querySelectorAll(".exports")) refresh.get(box)?.();
}).observe(root, {
  attributes: true,
  attributeFilter: ["data-theme", "class"],
});

function controls(resource, family, id, compact = false) {
  const box = element("div", "exports");
  const status = element("div", "export-status");
  status.setAttribute("role", "status");
  const fallback = element("textarea", "manual-copy");
  fallback.readOnly = true;
  fallback.hidden = true;
  const manual = t(
    "Copy the selected text manually.",
    "選択したテキストを手動でコピーしてください。",
  );
  fallback.setAttribute("aria-label", manual);
  const text = (format) => snippet(resource, family, id, format);
  let timer;
  let manualFormat,
    revision = 0;
  function updateFallback() {
    if (!fallback.hidden) fallback.value = text(manualFormat);
  }
  async function write(format) {
    const current = ++revision;
    const value = text(format);
    clearTimeout(timer);
    fallback.hidden = true;
    try {
      await navigator.clipboard.writeText(value);
      if (current !== revision) return;
      status.textContent = t("Copied " + format, format + " をコピーしました");
      timer = setTimeout(() => (status.textContent = ""), 2200);
    } catch {
      if (current !== revision) return;
      status.textContent = manual;
      manualFormat = format;
      fallback.value = value;
      fallback.hidden = false;
      fallback.focus();
      fallback.select();
    }
  }
  const copyLabel = (format) =>
    format === "Link"
      ? t("Copy link", "リンクをコピー")
      : t("Copy " + format, format + " をコピー");
  function action(format, cls = "btn") {
    const node = button(
      cls,
      copyLabel(format),
      () => write(format),
      format === "Link" ? link : copy,
    );
    node.dataset.act = "copy:" + format;
    return node;
  }
  const save = button(
    "plain",
    "SVG",
    () => {
      const anchor = element("a");
      anchor.href = URL.createObjectURL(
        new Blob([text("SVG")], { type: "image/svg+xml" }),
      );
      anchor.download = id + "-" + family + ".svg";
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(anchor.href), 3000);
    },
    download,
  );
  save.title = t("Download SVG", "SVG を保存");
  save.setAttribute("aria-label", save.title);
  save.dataset.act = "save";
  const major = element("div", compact ? "flex" : "action");
  major.append(action("SVG", "btn primary"), action("JSX"));
  const minor = element("div", "minor");
  if (compact) {
    const bottom = element("div", "bottom");
    const sizes = element("div", "sizes");
    for (const size of design.sizes) {
      const sample = element("span");
      sample.append(art(resource, family, size), String(size));
      sizes.append(sample);
    }
    const open = element("a", "btn", t("Open in Gallery", "一覧で開く"));
    open.href = gallery(family, id);
    major.append(open);
    refresh.set(box, () => {
      open.href = gallery(family, id);
      updateFallback();
    });
    minor.append(
      element("b", "plain", design.families[family]),
      action("TSX", "plain"),
      action("Import", "plain"),
      action("ID", "plain"),
      save,
    );
    bottom.append(sizes, major);
    box.append(bottom, minor);
  } else {
    major.append(action("TSX"), action("Import"));
    minor.append(action("ID", "plain"), action("Link", "plain"), save);
    box.append(major, minor);
    const details = element("details");
    const select = element("div", "seg");
    const code = element("pre");
    code.tabIndex = 0;
    let formatChoice = "SVG";
    const copyCode = action(formatChoice);
    function renderCode() {
      if (details.open) code.textContent = text(formatChoice);
    }
    new MutationObserver(renderCode).observe(details, {
      attributes: true,
      attributeFilter: ["open"],
    });
    function choose(format) {
      for (const option of select.children)
        option.setAttribute(
          "aria-pressed",
          String(option.textContent === format),
        );
      formatChoice = format;
      renderCode();
      copyCode.lastChild.textContent = copyLabel(format);
      copyCode.dataset.act = "copy:" + format;
      copyCode.onclick = () => write(format);
    }

    details.append(
      element("summary", "", t("View code", "コードを見る")),
      select,
      code,
      copyCode,
    );
    for (const format of formats)
      select.append(button("", format, () => choose(format)));
    choose("SVG");
    // A retained detail keeps its open disclosure and selected format.
    box.updateDrawing = (nextResource, nextFamily) => {
      revision++;
      clearTimeout(timer);
      resource = nextResource;
      family = nextFamily;
      status.textContent = "";
      renderCode();
      updateFallback();
    };
    refresh.set(box, () => {
      renderCode();
      updateFallback();
    });
    box.append(details);
  }
  box.append(status, fallback);
  return box;
}
Object.assign((window.r04 ??= {}), { art, controls, snippet });
