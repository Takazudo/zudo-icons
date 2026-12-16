import { createHash } from "node:crypto";
const hashes = {};
import { mkdirSync, writeFileSync, readFileSync, copyFileSync } from "node:fs";
import { subjects, design } from "../dist/metadata.js";
import { isDrawable } from "../dist/validate.js";
import { resolve } from "../dist/build.js";
import { icon } from "../tools/consumer/render.js";
const rows = subjects.filter((r) => isDrawable(r.id)),
  families = Object.keys(design.families);
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const tag = (name, attrs, children) =>
  `<${name} ${Object.entries(attrs)
    .map(([k, v]) => `${k}="${esc(v)}"`)
    .join(" ")}>${children.join("")}</${name}>`;
function draw(leaf, n) {
  const slot = subjects.find((r) => r.id === leaf.id).prismSlot;
  return icon(
    tag,
    leaf,
    leaf.family === "prism"
      ? `var(--p${slot},currentColor)`
      : "var(--spot,currentColor)",
  ).replace(
    'width="18" height="18"',
    `focusable="false" width="${n}" height="${n}"`,
  );
}
const out = "evidence/site/";
mkdirSync(out, { recursive: true });
for (const file of ["style.css", "theme.js"])
  copyFileSync("site/" + file, out + file);
writeFileSync(
  out + "colors.css",
  ["light", "dark"]
    .map(
      (mode) =>
        `${mode === "light" ? "html" : "html[data-theme=dark]"} {--spot:${design.copper[mode]};${design.prism.map((c, i) => `--p${i}:${c[mode]};`).join("")}}`,
    )
    .join("\n") +
    `@media(prefers-color-scheme:dark){html:not([data-theme]){--spot:${design.copper.dark};${design.prism.map((c, i) => `--p${i}:${c.dark};`).join("")}}}`,
);
const sparse = await resolve({
  enabled: true,
  family: "rounded",
  ids: ["rocket", "book-open", "components", "rocket"],
});
const rocket = sparse.find((l) => l.id === "rocket");
copyFileSync("dist/styles/rounded/icons/rocket.svg", out + "rocket.svg");
for (const lang of ["en", "ja"]) {
  const ja = lang === "ja",
    t = (en, j) => (ja ? j : en),
    prefix = ja ? "ja/" : "",
    other = ja ? "" : "ja/",
    locale = ja ? "EN" : "日本語";
  const names = {
    "": t("Overview", "概要"),
    "browse/rounded/": t("Browse", "一覧"),
    "guide/": t("Guide", "ガイド"),
    "api/": "API",
    "license/": t("License", "ライセンス"),
    "credits/": t("Credits", "クレジット"),
  };
  function page(path, title, content, family = "") {
    const dir = out + prefix + path,
      base = "../".repeat((prefix + path).split("/").length - 1) || "./";
    const links = Object.entries(names).map(
      ([href, title]) => `<a href="${base + prefix + href}">${title}</a>`,
    );
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      dir + "index.html",
      `<!doctype html><html lang="${lang}"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>${title} · Zudo Icons</title><script src="${base}theme.js"></script><link rel=stylesheet href="${base}style.css"><link rel=stylesheet href="${base}colors.css"><script defer src="${base}client.js"></script>
<body><a class=skip href="#main">${t("Skip to content", "本文へ")}</a><header><strong>Zudo Icons</strong><nav>${links.slice(0, 4).join("")}</nav><details class=menu><summary>${t("Menu", "メニュー")}</summary>${links.slice(0, 4).join("")}</details><a id=locale href="${base + other + path}">${locale}</a><select id=theme hidden aria-label="${t("Theme", "テーマ")}"><option value=light>${t("Light", "ライト")}</option><option value=dark>${t("Dark", "ダーク")}</option><option value=system>${t("System", "システム")}</option></select></header>
<main id=main tabindex=-1 data-family="${family}">${content}</main><footer>${links.slice(4).join("")}</footer></body></html>`,
    );
    if (family)
      hashes[lang + "/" + family] = createHash("sha256")
        .update(readFileSync(dir + "index.html"))
        .digest("hex");
  }
  const launch = t("Getting started", "はじめに"),
    missing = `<div class=row><span>›</span>${t("Archive · Unassigned", "アーカイブ · 未割り当て")}</div>`;
  const demo = (leaf, label) =>
    [18, 14]
      .map(
        (n) =>
          `<div class=row><span>${draw(leaf, n)}</span>${label}<small>${n} px</small></div>`,
      )
      .join("") + missing;
  page(
    "",
    names[""],
    `<div class=hero><section><code>@takazudo/zudo-icons</code><h1>${t("One ID.<br>Ten families.", "ひとつの ID。<br>10 のスタイル。")}</h1><p>${t("Choose a subject once. Change its style without changing its meaning.", "アイコンの意味はそのままに、見た目だけを切り替えられます。")}</p><a class=primary href="browse/rounded/">${t("Browse icons", "一覧を見る")}</a> <a href="guide/">${t("Get started", "使い方")}</a></section><article>Rounded · rocket<div class=sample>${draw(rocket, 144)}</div>${demo(rocket, launch)}</article></div><h2>${t("Using Zudo Icons", "Zudo Icons の使い方")}</h2><a href="guide/appearance/">${t("Appearance and accessibility", "配色とアクセシビリティ")}</a>`,
  );
  for (const variant of ["rounded", "folded", "off"]) {
    const path = variant === "rounded" ? "guide/" : "guide/" + variant + "/";
    const up = variant === "rounded" ? "./" : "../";
    const ids = ["rocket", "book-open", "components", "rocket"];
    const options =
      variant === "off"
        ? { enabled: false }
        : { enabled: true, family: variant, ids };
    const leaves = await resolve(options);
    page(
      path,
      names["guide/"],
      `<h1>${names["guide/"]}</h1><p>${t("Local preview only. From the checkout run the first three commands. Install the archive in a separate project.", "ローカル確認用です。リポジトリで最初の3行を実行し、別のプロジェクトでアーカイブをインストールします。")}</p><pre>npm ci --ignore-scripts
npm run build
npm pack ./dist --ignore-scripts
</pre><p>${t("In the consuming project, replace /path/to with the checkout directory.", "利用するプロジェクトで /path/to をリポジトリの絶対パスに置き換えます。")}</p><pre>npm install /path/to/takazudo-zudo-icons-0.0.0-seed.0.tgz</pre><a href="${up}appearance/">${t("Appearance and accessibility", "配色とアクセシビリティ")}</a><h2>${t("Three leaves, four assignments", "3種類を4か所に表示")}</h2><pre>import { resolve } from "@takazudo/zudo-icons/build"
await resolve(${JSON.stringify(options)})</pre>
<nav class="choices" aria-label="${t("Example style", "表示例")}">${["rounded", "folded", "off"].map((k) => `<a href="${up + (k === "rounded" ? "" : k + "/")}" ${k === variant ? 'aria-current="page"' : ""}>${design.families[k] ?? t("Off", "無効")}</a>`).join("")}</nav>
<section class="tree">${ids
        .map((id, i) => {
          const leaf = leaves.find((l) => l.id === id);
          const label = [
            launch,
            t("Guides", "ガイド"),
            t("Components", "部品"),
            t("Quick start", "クイックスタート"),
          ][i];
          return `<details open data-id="${id}"><summary><span>${leaf ? draw(leaf, 18) : "›"}</span>${label}</summary><div class="rail"><a href="${up}../browse/${leaf?.family ?? "rounded"}/#icon-${id}">${t("Inspect", "詳細")} · ${id}</a></div></details>`;
        })
        .join(
          "",
        )}${missing}</section><p>${t("Disable with {enabled:false} and keep the saved IDs. Missing mappings retain the chevron.", "{enabled:false} で ID を保持したまま無効にできます。未設定の場合は矢印が残ります。")}</p>`,
    );
  }
  page(
    "guide/appearance/",
    t("Appearance", "配色"),
    `<h1>${t("Choose your ink", "単色を選ぶ")}</h1><p>${t("Inline SVG inherits text color. Keep a visible label for low contrast layers. Forced colors use system text.", "インライン SVG は文字色を継承します。淡い部分があるのでラベルは常に表示します。強制カラーではシステムの文字色を使います。")}</p><div class=row>${draw(rocket, 32)} ${launch}</div><div class="row blue">${draw(rocket, 32)} ${launch}</div><pre>color: #1359ad /* light */
color: #72dbff /* dark */</pre><p>${t("External images use their own color. Copy the exported SVG at build time.", "外部画像の色は独立しています。ビルド時に SVG をコピーします。")}</p><code>@takazudo/zudo-icons/styles/rounded/icons/rocket.svg</code><div class=row><img src="${ja ? "../../../" : "../../"}rocket.svg" alt="" width=32 height=32>${launch}</div>`,
  );
  page(
    "api/",
    "API",
    `<h1>API</h1><pre>import {subjects, design} from "@takazudo/zudo-icons/metadata"
import {isDrawable, isId, isFamily} from "@takazudo/zudo-icons/validate"
import icon from "@takazudo/zudo-icons/styles/rounded/icons/rocket"
import family from "@takazudo/zudo-icons/styles/rounded/registry"</pre><p>${t("Metadata carries labels without artwork. Check family and drawable membership before lookup. isId also accepts reserved IDs. A leaf has family, id, viewBox and ordered nodes. A registry maps drawable IDs to leaves for one family. The build-only resolver returns unique sorted leaves and rejects invalid explicit choices.", "メタデータには図形がありません。参照前にスタイルと描画可能な ID を確認します。isId は予約済み ID も受け付けます。各データは family、id、viewBox、順序付き nodes を持ちます。レジストリは1スタイル分の ID と図形を対応付けます。ビルド専用の resolve は重複を除いて並べ、不正な指定を拒否します。")}</p>`,
  );
  page(
    "license/",
    names["license/"],
    `<h1>${names["license/"]}</h1><pre lang=en>${esc(readFileSync("LICENSE", "utf8"))}</pre>`,
  );
  page(
    "credits/",
    names["credits/"],
    `<h1>${names["credits/"]}</h1>${t("Original drawings by Zudo Icons contributors.", "作画は Zudo Icons のコントリビューターによるものです。")}`,
  );
  for (const f of families) {
    const registry = (await import("../dist/styles/" + f + "/registry.js"))
      .default;
    const familyLinks = (id = "") =>
      families
        .map(
          (k) =>
            `<a href="../${k}/${id ? "#icon-" + id : ""}" ${f === k ? 'aria-current="page"' : ""}>${design.families[k]}</a>`,
        )
        .join(" ");
    const title = t("Browse icons", "アイコン一覧");
    page(
      "browse/" + f + "/",
      title + " · " + design.families[f],
      `<h1>${title}</h1><p>${t("Switch families and keep the same subject IDs.", "スタイルを切り替えても、アイコンの ID は変わりません。")}</p><div class=layout><section>
<div id=plain>${t("Use browser Find for names or IDs.", "ブラウザー内検索で名前や ID を探せます。")}<h2>${design.families[f]}</h2>${familyLinks()}</div>
<div id=tools hidden><label>${t("Search", "検索")}<input type=search placeholder="${t("Name, ID or keyword", "名前、ID、キーワード")}"></label><label>${t("Family", "スタイル")}<select>${families.map((k) => `<option value="${k}" ${k === f ? "selected" : ""}>${design.families[k]}</option>`).join("")}</select></label><fieldset><legend>${t("Appearance", "配色")}</legend><label><input name=mode type=radio checked>${t("Color", "カラー")}</label><label><input name=mode type=radio id=mono>${t("Mono", "単色")}</label></fieldset></div>
<p role=status id=count tabindex=-1></p><div id=error role=alert></div><button hidden id=clear>${t("Clear search", "検索をクリア")}</button>
<ul>${rows.map((r) => `<li data-terms="${esc(JSON.stringify([r.id, Object.values(r.label), Object.values(r.aliases).flat(), r.category]))}"><a id="row-${r.id}" href="#icon-${r.id}">${draw(registry[r.id], 32)}<b>${esc(r.label[lang])}</b><code>${r.id}</code></a></li>`).join("")}</ul></section>
<section id=details>${rows
        .map(({ id, label }) => {
          const l = registry[id],
            s = esc(label[lang]);
          return `<article><h2 id="icon-${id}" tabindex=-1>${s}</h2><a href="#row-${id}">${t("Back to results", "一覧に戻る")}</a><div class=sample>${draw(l, 96)}</div><code>${id}</code><div class=sizes>${[14, 16, 18, 24, 32].map((n) => `<span>${draw(l, n)}${n}</span>`).join("")}</div>${demo(l, s)}<button hidden data-copy="code">${t("Copy ID", "ID をコピー")}</button><button hidden data-copy="pre">${t("Copy import", "import をコピー")}</button><span role=status></span><details><summary>${t("Code and permanent link", "コードと固定リンク")}</summary><pre>import icon from "@takazudo/zudo-icons/styles/${f}/icons/${id}"</pre><a href="./#icon-${id}">${t("Permalink", "固定リンク")}</a></details><a href="${ja ? "../../../" : "../../ja/"}browse/${f}/#icon-${id}">${locale}</a><details><summary>${t("Switch family", "スタイルを変更")}</summary>${familyLinks(id)}</details></article>`;
        })
        .join("")}</section></div>`,
      f,
    );
  }
}

// Pin complete generated responses before a browser can parse a replacement.
writeFileSync(
  out + "client.js",
  "const hashes=" +
    JSON.stringify(hashes) +
    ";\n" +
    readFileSync("site/client.js", "utf8"),
);
for (const ja of [false, true]) {
  const lang = ja ? "ja" : "en";
  const title = ja ? "スタイルが見つかりません" : "Family not found";
  writeFileSync(
    out + (ja ? "ja/" : "") + "404.html",
    `<!doctype html><html lang="${lang}"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>${title}</title><script src="${ja ? "../../../" : "../../"}theme.js"></script><link rel="stylesheet" href="${ja ? "../../../" : "../../"}style.css"><main><h1>${title}</h1><a href="../rounded/">${ja ? "アイコン一覧に戻る" : "Return to Browse"}</a></main></html>`,
  );
}
