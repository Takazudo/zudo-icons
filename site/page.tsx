import { jsx } from "@takazudo/zfb/zudo-react/jsx-runtime";
import { icon } from "./render.js";
function draw(leaf, n, slot = 0) {
  return icon(
    (tag, attrs, children) =>
      jsx(tag, {
        ...attrs,
        ...(tag === "svg" ? { focusable: "false", width: n, height: n } : {}),
        children,
      }),
    leaf,
    leaf.family === "prism"
      ? "var(--p" + slot + ",currentColor)"
      : "var(--spot,currentColor)",
  );
}
export default function Page(data) {
  const { lang, path, base, family = "", recovery } = data;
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
  const links = Object.entries(names).map(([href, title]) => (
    <a
      aria-current={
        (family
          ? "browse/rounded/"
          : path.startsWith("guide/")
            ? "guide/"
            : path) === href
          ? "page"
          : undefined
      }
      href={base + prefix + href}
    >
      {title}
    </a>
  ));
  const title = recovery
    ? t("Family not found", "スタイルが見つかりません")
    : family
      ? t("Browse icons", "アイコン一覧") + " · " + data.families[family]
      : data.variant
        ? names["guide/"]
        : path === "guide/appearance/"
          ? t("Appearance", "配色")
          : data.recipes
            ? t("Creating icons", "アイコンの作り方")
            : names[path];
  const assets = recovery ? (ja ? "../../../" : "../../") : base;
  return (
    <html lang={lang}>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <title>{title + (recovery ? "" : " · Zudo Icons")}</title>
        {recovery ? (
          <meta name="robots" content="noindex" />
        ) : (
          <link
            rel="canonical"
            href={"https://zudo-icons.zudolab.dev/" + prefix + path}
          />
        )}
        <link
          rel="icon"
          type="image/svg+xml"
          sizes="any"
          href={assets + "brand.svg"}
        />
        <script src={assets + "theme.js"}></script>
        {!recovery && (
          <>
            <meta name="zfb-view-transitions-enabled" content="true" />
            <meta name="zfb-view-transitions-fallback" content="swap" />
            <link rel="stylesheet" href={base + "colors.css"} />
            <script defer src={base + "client.js"}></script>
          </>
        )}
      </head>
      <body class="bg-canvas text-ink text-body">
        {recovery ? (
          <main>
            <h1>{title}</h1>
            <a href="../rounded/">
              {t("Return to Browse", "アイコン一覧に戻る")}
            </a>
          </main>
        ) : (
          <>
            <a class="skip" href="#main">
              {t("Skip to content", "本文へ")}
            </a>
            <header class="bg-paper gap-cluster">
              <strong class="text-lead">
                <svg
                  aria-hidden="true"
                  focusable="false"
                  viewBox="0 0 100 100"
                  width="32"
                  height="32"
                  fill="currentColor"
                >
                  <use href={base + "brand.svg#mark"} />
                </svg>
                Zudo Icons
              </strong>
              <nav>{links.slice(0, 4)}</nav>
              <details class="menu">
                <summary aria-label={t("Menu", "メニュー")}>
                  <span aria-hidden="true">☰</span>
                </summary>
                <div class="panel">{links.slice(0, 4)}</div>
              </details>
              <a
                id="locale"
                href={base + other + path}
                hreflang={ja ? "en" : "ja"}
                lang={ja ? "en" : "ja"}
                aria-label={ja ? "Switch to English" : "日本語に切り替え"}
              >
                <svg
                  aria-hidden="true"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                >
                  <path d="M2 5h13M8 2v3m4 0c-1 5-5 9-10 11m3-8c1 3 3 5 6 7m1 6 5-13 5 13m-8-4h6" />
                </svg>
                {ja ? "EN" : "JP"}
              </a>
              <div class="appearance" hidden>
                <button
                  id="theme"
                  aria-label={t("Theme", "テーマ")}
                  aria-expanded="false"
                  aria-controls="schemes"
                />
                <div id="schemes" class="panel" hidden>
                  {[
                    ["light", "☀", t("Light", "ライト")],
                    ["dark", "☾", t("Dark", "ダーク")],
                    ["system", "◐", t("System", "システム")],
                  ].map(([value, glyph, label]) => (
                    <button value={value}>
                      <span aria-hidden="true">{glyph}</span>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </header>
            <main id="main" tabindex="-1" data-family={family}>
              <div id="route-error" role="alert"></div>
              <Content {...data} t={t} locale={locale} title={title} />
            </main>
            <footer class="bg-paper">{links.slice(4)}</footer>
          </>
        )}
      </body>
    </html>
  );
}
function CurrentMark() {
  return (
    <span class="current-mark" aria-hidden="true">
      ✓
    </span>
  );
}

// Only site/highlight.js supplies HTML. Normal JSX escapes the fallback.
function Code({ block }) {
  return block.html ? (
    <div rawHtml={block.html} />
  ) : (
    <pre>
      <code>{block.source}</code>
    </pre>
  );
}

function Authoring({ recipes, families, lang, title, t }) {
  const guide = recipes[lang];
  function prompt(text, name) {
    return (
      <details class="prompt">
        <summary>
          {t("View prompt", "プロンプトを表示")} · {name}
        </summary>
        <button hidden data-copy="pre">
          {t("Copy prompt", "プロンプトをコピー")}
        </button>
        <span role="status"></span>
        <pre>{text}</pre>
      </details>
    );
  }
  const steps = (items) => (
    <ol>
      {items.map((item) => (
        <li>{item}</li>
      ))}
    </ol>
  );
  return (
    <div class="authoring">
      <h1>{title}</h1>
      <p>{guide.intro}</p>
      <nav aria-label={t("Drawing families", "作画スタイル")}>
        {recipes.families.map(({ id }) => (
          <a href={"#" + id}>{families[id]}</a>
        ))}
      </nav>
      <h2>{t("Make a project-local icon", "自分のプロジェクトで使う")}</h2>
      {steps(guide.local)}
      {prompt(guide.prompt, t("Any family", "全スタイル共通"))}
      <h2>{t("Inspect the drawing", "作画を確認する")}</h2>
      {steps(guide.checks)}
      <h2>{t("Contribute to the collection", "公式コレクションに提案する")}</h2>
      {steps(guide.official)}
      <h2>
        {t("One metronome, ten recipes", "メトロノームで比べる10の作画レシピ")}
      </h2>
      <p>{guide.example}</p>
      {recipes.families.map(({ id, references, ...translations }) => {
        const rule = translations[lang];
        return (
          <article id={id}>
            <h3>{families[id]}</h3>
            <p>{rule.construction}</p>
            <p>
              <strong>{t("Avoid", "注意点")}</strong> · {rule.avoid}
            </p>
            <p>
              <strong>{t("Small sizes", "小サイズ")}</strong> · {rule.inspect}
            </p>
            <p>
              <strong>{t("Metronome", "メトロノーム")}</strong> ·{" "}
              {rule.metronome}
            </p>
            <div>
              {t("Source drawings", "作画データ")}{" "}
              {references.map((ref) => (
                <a href={ref.url}>{ref.id}</a>
              ))}
            </div>
            {prompt(rule.prompt, families[id])}
          </article>
        );
      })}
    </div>
  );
}

function Content({
  recipes,
  prepare,
  install,
  resolver,
  appearance,
  api,
  lang,
  t,
  locale,
  title,
  rocket,
  path,
  variant,
  ids,
  leaves,
  family,
  families,
  rows,
  license,
  base,
}) {
  if (recipes) return <Authoring {...{ recipes, families, lang, title, t }} />;
  const createLink = (
    <a href={base + (lang === "ja" ? "ja/" : "") + "guide/creating-icons/"}>
      {t("Creating icons", "アイコンの作り方")}
    </a>
  );
  const authorship = (
    <p>
      {t(
        "AI agents generated Zudo Icons and its icon collection under project direction.",
        "Zudo Icons とそのアイコンコレクションは、プロジェクトの方針に沿って AI エージェントが生成しました。",
      )}
    </p>
  );
  const launch = t("Getting started", "はじめに");
  const missing = (
    <div class="row">
      <span>›</span>
      {t("Archive · Unassigned", "アーカイブ · 未割り当て")}
    </div>
  );
  const demo = (leaf, label, slot = 0) => (
    <>
      {[18, 14].map((n) => (
        <div class="row">
          <span>{draw(leaf, n, slot)}</span>
          {label}
          <small>{n} px</small>
        </div>
      ))}
      {missing}
    </>
  );
  if (!path)
    return (
      <>
        <div class="hero">
          <section>
            <code>@takazudo/zudo-icons</code>
            <h1>
              {t("One ID.", "ひとつの ID。")}
              <br />
              {t("Ten families.", "10 のスタイル。")}
            </h1>
            <p>
              {t(
                "Choose a subject once. Change its style without changing its meaning.",
                "アイコンの意味はそのままに、見た目だけを切り替えられます。",
              )}
            </p>
            <a class="primary" href="browse/rounded/">
              {t("Browse icons", "一覧を見る")}
            </a>{" "}
            <a href="guide/">{t("Get started", "使い方")}</a>
          </section>
          <article class="p-panel">
            Rounded · rocket<div class="sample">{draw(rocket, 144)}</div>
            {demo(rocket, launch)}
          </article>
        </div>
        <h2>{t("Using Zudo Icons", "Zudo Icons の使い方")}</h2>
        {authorship}
        <a href="guide/appearance/">
          {t("Appearance and accessibility", "配色とアクセシビリティ")}
        </a>
      </>
    );
  if (variant) {
    const up = variant === "rounded" ? "./" : "../";
    const labels = [
      launch,
      t("Guides", "ガイド"),
      t("Components", "部品"),
      t("Quick start", "クイックスタート"),
    ];
    return (
      <>
        <h1>{title}</h1>
        <p>
          {t(
            "Local preview only. From the checkout run the first three commands. Install the archive in a separate project.",
            "ローカル確認用です。リポジトリで最初の3行を実行し、別のプロジェクトでアーカイブをインストールします。",
          )}
        </p>
        <Code block={prepare} />
        <p>
          {t(
            "In the consuming project, replace /path/to with the checkout directory.",
            "利用するプロジェクトで /path/to をリポジトリの絶対パスに置き換えます。",
          )}
        </p>
        <Code block={install} />
        {createLink}
        <a href={up + "appearance/"}>
          {t("Appearance and accessibility", "配色とアクセシビリティ")}
        </a>
        <h2>{t("Three leaves, four assignments", "3種類を4か所に表示")}</h2>
        <Code block={resolver} />
        <nav class="choices" aria-label={t("Example style", "表示例")}>
          {["rounded", "folded", "off"].map((k) => (
            <a
              href={up + (k === "rounded" ? "" : k + "/")}
              aria-current={k === variant ? "page" : undefined}
            >
              {families[k] ?? t("Off", "無効")}
              {k === variant && <CurrentMark />}
            </a>
          ))}
        </nav>
        <section class="tree">
          {ids.map((id, i) => {
            const leaf = leaves.find((l) => l.id === id);
            return (
              <details open data-id={id}>
                <summary>
                  <span>{leaf ? draw(leaf, 18) : "›"}</span>
                  {labels[i]}
                </summary>
                <div class="rail">
                  <a
                    href={
                      up +
                      "../browse/" +
                      (leaf?.family ?? "rounded") +
                      "/#icon-" +
                      id
                    }
                  >
                    {t("Inspect", "詳細")} · {id}
                  </a>
                </div>
              </details>
            );
          })}
          {missing}
        </section>
        <p>
          {t(
            "Disable with {enabled:false} and keep the saved IDs. Missing mappings retain the chevron.",
            "{enabled:false} で ID を保持したまま無効にできます。未設定の場合は矢印が残ります。",
          )}
        </p>
      </>
    );
  }
  if (path === "guide/appearance/")
    return (
      <>
        <h1>{t("Choose your ink", "単色を選ぶ")}</h1>
        <p>
          {t(
            "Inline SVG inherits text color. Keep a visible label for low contrast layers. Forced colors use system text.",
            "インライン SVG は文字色を継承します。淡い部分があるのでラベルは常に表示します。強制カラーではシステムの文字色を使います。",
          )}
        </p>
        <div class="row">
          {draw(rocket, 32)} {launch}
        </div>
        <div class="row blue">
          {draw(rocket, 32)} {launch}
        </div>
        <Code block={appearance} />
        <p>
          {t(
            "External images use their own color. Copy the exported SVG at build time.",
            "外部画像の色は独立しています。ビルド時に SVG をコピーします。",
          )}
        </p>
        <code>@takazudo/zudo-icons/styles/rounded/icons/rocket.svg</code>
        <div class="row">
          <img src={base + "rocket.svg"} alt="" width="32" height="32" />
          {launch}
        </div>
      </>
    );
  if (path === "license/")
    return (
      <>
        <h1>{title}</h1>
        <pre lang="en">{license}</pre>
      </>
    );
  if (path === "credits/")
    return (
      <>
        <h1>{title}</h1>
        {authorship}
        {t(
          "Original drawings by Zudo Icons contributors.",
          "作画は Zudo Icons のコントリビューターによるものです。",
        )}
        {createLink}
      </>
    );
  if (path === "api/")
    return (
      <>
        <h1>API</h1>
        <Code block={api} />
        <p>
          {t(
            "Metadata carries labels without artwork. Check family and drawable membership before lookup. All 240 IDs are drawable in each family. A leaf has family, id, viewBox and ordered nodes. A registry maps drawable IDs to leaves for one family. The build-only resolver returns unique sorted leaves and rejects invalid explicit choices.",
            "メタデータには図形がありません。参照前にスタイルと描画可能な ID を確認します。全スタイルで240件の ID を描画できます。各データは family、id、viewBox、順序付き nodes を持ちます。レジストリは1スタイル分の ID と図形を対応付けます。ビルド専用の resolve は重複を除いて並べ、不正な指定を拒否します。",
          )}
        </p>
      </>
    );
  const keys = Object.keys(families);
  const familyLinks = (id = "") =>
    keys.map((k) => (
      <>
        <a
          href={"../" + k + "/" + (id ? "#icon-" + id : "")}
          aria-current={family === k ? "page" : undefined}
        >
          {families[k]}
          {family === k && <CurrentMark />}
        </a>{" "}
      </>
    ));
  return (
    <>
      <h1>{t("Browse icons", "アイコン一覧")}</h1>
      <p>
        {t(
          "Switch families and keep the same subject IDs.",
          "スタイルを切り替えても、アイコンの ID は変わりません。",
        )}
      </p>
      {createLink}
      <div class="layout">
        <section>
          <div id="plain">
            {t(
              "Use browser Find for names or IDs.",
              "ブラウザー内検索で名前や ID を探せます。",
            )}
            <h2>{families[family]}</h2>
            {familyLinks()}
          </div>
          <div id="tools" hidden>
            <label>
              {t("Search", "検索")}
              <input
                type="search"
                aria-describedby="search-privacy"
                placeholder={t("Name, ID or keyword", "名前、ID、キーワード")}
              />
            </label>
            <label>
              {t("Family", "スタイル")}
              <select>
                {keys.map((k) => (
                  <option value={k} selected={k === family}>
                    {families[k]}
                  </option>
                ))}
              </select>
            </label>
            <fieldset>
              <legend>{t("Appearance", "配色")}</legend>
              <label>
                <input name="mode" type="radio" checked />
                {t("Color", "カラー")}
              </label>
              <label>
                <input name="mode" type="radio" id="mono" />
                {t("Mono", "単色")}
              </label>
            </fieldset>
            <small id="search-privacy">
              {t(
                "Filtering sends no requests. Search terms appear in the URL and may reach this site’s server logs when you navigate.",
                "絞り込み自体は通信しません。検索語はURLに表示され、サイト内の移動時にサーバーのログに残ることがあります。",
              )}
            </small>
          </div>
          <p role="status" id="count" tabindex="-1"></p>
          <div id="error" role="alert"></div>
          <button hidden id="clear">
            {t("Clear search", "検索をクリア")}
          </button>
          <ul
            role="list"
            aria-label={t("Icon search results", "アイコンの検索結果")}
          >
            {rows.map(({ id, terms, leaf, label, prismSlot }) => (
              <li data-terms={JSON.stringify(terms)}>
                <a id={"row-" + id} href={"#icon-" + id}>
                  {draw(leaf, 32, prismSlot)}
                  <b>{label}</b>
                  <code>{id}</code>
                  <CurrentMark />
                </a>
              </li>
            ))}
          </ul>
        </section>
        <section id="details">
          {rows.map(({ id, leaf, label, aliases, prismSlot, snippet }) => (
            <article class="p-panel">
              <h2 id={"icon-" + id} tabindex="-1">
                {label}
              </h2>
              <a href={"#row-" + id}>{t("Back to results", "一覧に戻る")}</a>
              <div class="sample">{draw(leaf, 96, prismSlot)}</div>
              <code>{id}</code>
              <p class="keywords">
                <strong>{t("Keywords", "キーワード")}</strong>{" "}
                {aliases.join(" / ")}
              </p>
              <div class="sizes">
                {[14, 16, 18, 24, 32].map((n) => (
                  <span>
                    {draw(leaf, n, prismSlot)}
                    {n}
                  </span>
                ))}
              </div>
              {demo(leaf, label, prismSlot)}
              <button hidden data-copy="code">
                {t("Copy ID", "ID をコピー")}
              </button>
              <button hidden data-copy="pre">
                {t("Copy import", "import をコピー")}
              </button>
              <span role="status"></span>
              <details>
                <summary>
                  {t("Code and permanent link", "コードと固定リンク")}
                </summary>
                <Code block={snippet} />
                <a href={"./#icon-" + id}>{t("Permalink", "固定リンク")}</a>
              </details>
              <a
                href={
                  base +
                  (lang === "ja" ? "" : "ja/") +
                  "browse/" +
                  family +
                  "/#icon-" +
                  id
                }
              >
                {locale}
              </a>
              <details>
                <summary>{t("Switch family", "スタイルを変更")}</summary>
                {familyLinks(id)}
              </details>
            </article>
          ))}
        </section>
      </div>
    </>
  );
}
