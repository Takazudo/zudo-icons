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
    "": "zudo-icons",
    "browse/fine-line/": t("Gallery", "ギャラリー"),
    "guide/": t("Getting started", "はじめに"),
    "guide/folded/": t("Getting started · Folded", "はじめに · Folded"),
    "guide/off/": t("Getting started · Icons off", "はじめに · アイコンなし"),
    "guide/using-icons/": t("Using icons", "アイコンの使い方"),
    "guide/appearance/": t("Color & accessibility", "配色とアクセシビリティ"),
    "guide/creating-icons/": t("Make your own icon", "自分のアイコンを作る"),
    "concept/": t("Concept", "コンセプト"),
    "api/": t("API reference", "API リファレンス"),
    "license/": t("MIT License", "MIT ライセンス"),
    "credits/": t("Credits", "クレジット"),
  };
  const title = recovery
    ? t("Page not found", "ページが見つかりません")
    : family
      ? names["browse/fine-line/"] + " · " + data.families[family]
      : names[path] || names["guide/"];
  const fullTitle = title + (!path ? "" : " · zudo-icons");
  const { social } = data;
  const choose = t("Choose a language", "言語を選択");
  const props = { ...data, t, locale, title };
  const assets = recovery ? (ja ? "../../../" : "../../") : base;
  return (
    <html lang={lang}>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <title>{fullTitle}</title>
        {recovery ? (
          <meta name="robots" content="noindex" />
        ) : (
          <>
            <link rel="canonical" href={social.canonical} />
            {social.alternates.map(([hreflang, href]) => (
              <link rel="alternate" hreflang={hreflang} href={href} />
            ))}
            <meta name="description" content={social.description} />
            <meta property="og:type" content="website" />
            <meta property="og:site_name" content="zudo-icons" />
            <meta property="og:title" content={fullTitle} />
            <meta property="og:description" content={social.description} />
            <meta property="og:url" content={social.canonical} />
            <meta property="og:locale" content={ja ? "ja_JP" : "en_US"} />
            <meta
              property="og:locale:alternate"
              content={ja ? "en_US" : "ja_JP"}
            />
            <meta property="og:image" content={social.image} />
            <meta property="og:image:type" content="image/jpeg" />
            <meta property="og:image:width" content="1200" />
            <meta property="og:image:height" content="630" />
            <meta property="og:image:alt" content={social.alt} />
            <meta name="twitter:card" content="summary_large_image" />
            <meta name="twitter:title" content={fullTitle} />
            <meta name="twitter:description" content={social.description} />
            <meta name="twitter:image" content={social.image} />
            <meta name="twitter:image:alt" content={social.alt} />
            <meta name="twitter:creator" content="@Takazudo" />
          </>
        )}
        <link
          rel="icon"
          type="image/svg+xml"
          sizes="any"
          href={assets + "brand.svg"}
        />
        {!recovery && (
          <>
            <link rel="stylesheet" href={base + "colors.css"} />
            {/* ClientRouter head contract, with announcer CSS in style.css for CSP. */}
            <meta name="zfb-view-transitions-enabled" content="true" />
            <meta name="zfb-view-transitions-fallback" content="swap" />
            <meta name="zfb-prefetch-disabled" content="true" />
          </>
        )}
        <script src={assets + "theme.js"}></script>
        {!recovery && <script defer src={base + "client.js"}></script>}
      </head>
      <body data-base={recovery ? undefined : base} data-family={family}>
        {recovery ? (
          <main class="wrap recovery">
            <h1>{title}</h1>
            <a class="btn" href="../rounded/">
              {t("Go to the Gallery", "ギャラリーへ")}
            </a>
          </main>
        ) : (
          <>
            <a class="skip" href="#main">
              {t("Skip to content", "本文へ")}
            </a>
            <header>
              <div class="bar">
                <a class="brand" href={base + prefix}>
                  <svg
                    aria-hidden="true"
                    focusable="false"
                    viewBox="0 0 100 100"
                    width="31"
                    height="31"
                    fill="currentColor"
                  >
                    <use href={base + "brand.svg#mark"} />
                  </svg>
                  zudo-icons
                </a>
                <nav class="nav">
                  {["browse/fine-line/", "guide/", "concept/"].map(
                    (dest, i) => {
                      const active =
                        i === 0
                          ? !!family
                          : i === 1
                            ? path.startsWith("guide/") || path === "api/"
                            : path === dest;
                      return (
                        <a
                          href={base + prefix + dest}
                          class={active ? "active" : undefined}
                          aria-current={active ? "page" : undefined}
                        >
                          {i === 1 ? t("Guide", "ガイド") : names[dest]}
                        </a>
                      );
                    },
                  )}
                </nav>
                <div class="tools line">
                  <a
                    class="btn languageToggle"
                    id="locale"
                    href={base + other + path}
                    hreflang={ja ? "en" : "ja"}
                    aria-label={choose + " · " + lang.toUpperCase()}
                  >
                    {draw(data.utilities.languages, 18)}
                    {lang.toUpperCase()}
                    {draw(data.utilities["chevron-down"], 14)}
                  </a>
                  <dialog id="languages" aria-labelledby="languageTitle">
                    <div class="line">
                      {draw(data.utilities.languages, 20)}
                      <h2 id="languageTitle">{choose}</h2>
                      <button class="square" aria-label={t("Close", "閉じる")}>
                        {draw(data.utilities.close, 20)}
                      </button>
                    </div>
                    <div class="languages">
                      {["en", "ja"].map((code) => (
                        <a
                          lang={code}
                          data-locale={code}
                          hreflang={code}
                          aria-current={lang === code ? "page" : undefined}
                          href={base + (code === "ja" ? "ja/" : "") + path}
                        >
                          {code === "ja" ? "日本語" : "English"}
                          {lang === code && draw(data.utilities.check, 19)}
                        </a>
                      ))}
                    </div>
                  </dialog>
                  <a
                    class="square git"
                    href="https://github.com/Takazudo/zudo-icons"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t("GitHub repository", "GitHub リポジトリ")}
                    title={t("GitHub repository", "GitHub リポジトリ")}
                  >
                    {/* GitHub mark from zudo-doc's icons GitHub component, sourced from github.com/logos */}
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path d="M12 .5C5.649.5.5 5.649.5 12a11.5 11.5 0 0 0 7.86 10.915c.575.106.785-.25.785-.556 0-.274-.01-1-.016-1.962-3.198.695-3.873-1.541-3.873-1.541-.523-1.327-1.277-1.68-1.277-1.68-1.044-.714.079-.699.079-.699 1.154.082 1.761 1.186 1.761 1.186 1.026 1.758 2.692 1.25 3.348.956.104-.743.401-1.25.73-1.537-2.553-.29-5.238-1.276-5.238-5.682 0-1.255.448-2.282 1.182-3.086-.119-.29-.512-1.458.111-3.04 0 0 .964-.309 3.159 1.18A10.98 10.98 0 0 1 12 6.036c.977.005 1.963.132 2.883.387 2.193-1.49 3.155-1.18 3.155-1.18.625 1.582.232 2.75.114 3.04.736.804 1.18 1.831 1.18 3.086 0 4.417-2.689 5.389-5.25 5.673.412.355.779 1.056.779 2.129 0 1.538-.014 2.778-.014 3.156 0 .31.207.668.79.555A11.502 11.502 0 0 0 23.5 12C23.5 5.649 18.351.5 12 .5Z" />
                    </svg>
                  </a>
                  <div class="appearance" hidden>
                    <button
                      class="square"
                      id="theme-toggle"
                      aria-label={t("Theme", "テーマ")}
                      aria-expanded="false"
                      aria-controls="schemes"
                    />
                    <div id="schemes" class="panel" hidden>
                      {[
                        ["light", "sun", t("Light", "ライト")],
                        ["dark", "moon", t("Dark", "ダーク")],
                        ["system", "monitor", t("System", "システム")],
                      ].map(([value, glyph, label]) => (
                        <button value={value}>
                          {draw(data.utilities[glyph], 20)}
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </header>
            <main id="main" tabindex="-1" data-family={family}>
              {family ? (
                <Gallery {...props} />
              ) : data.homeArt ? (
                <Home {...props} />
              ) : (
                <Articles {...props} />
              )}
            </main>
            <footer>
              <div class="foot">
                <div class="spread">
                  <b>© 2026 zudo-icons contributors</b>
                  <div class="flex">
                    {["license/", "credits/"].map((key) => (
                      <a href={base + prefix + key}>{names[key]}</a>
                    ))}
                    <a href="https://x.com/Takazudo">@Takazudo</a>
                  </div>
                </div>
                <p>
                  {t(
                    "AI agents generated zudo-icons and its icon collection under project direction.",
                    "zudo-icons とそのアイコンコレクションは、プロジェクトの方針に沿って AI エージェントが生成しました。",
                  )}
                </p>
              </div>
            </footer>
          </>
        )}
      </body>
    </html>
  );
}
