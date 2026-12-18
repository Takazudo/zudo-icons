// Static examples stay navigable even when comparison resources are unavailable.
function Home({
  homeArt,
  tiles,
  features,
  subjects,
  families,
  lang,
  t,
  path,
  base,
}) {
  const byId = new Map(subjects.map((row) => [row.id, row]));
  const styles = Object.keys(families);
  const local = base + (lang === "ja" ? "ja/" : "");
  const gallery = (family, id) =>
    local + "browse/" + family + "/?icon=" + id + "#icon-" + id;
  const glyph = (id, size) => draw(homeArt["rounded/" + id], size);

  function example(id, family, className, size, repeat = 1) {
    const row = byId.get(id);
    const art = draw(homeArt[family + "/" + id], size, row.prismSlot);
    const name = row.label + " · " + families[family];
    return (
      <a
        class={className}
        data-compare={id}
        data-style={family}
        href={gallery(family, id)}
        aria-label={name}
        title={name}
      >
        {repeat === 1 ? (
          art
        ) : (
          <span class="motif">{Array.from({ length: repeat }, () => art)}</span>
        )}
        {className === "choice" && families[family]}
      </a>
    );
  }
  const concept = path === "concept/";
  const label = t("Subject", "アイコンの種類");
  const picker = (
    <label hidden id="subject-label" class={concept ? "field" : ""}>
      {concept ? (
        <span>
          {glyph("shapes", 17)}
          {label}
        </span>
      ) : (
        label
      )}
      <span class="selectBox">
        <select id="subject">
          {subjects.map(({ id, label }) => (
            <option value={id} selected={id === "rocket"}>
              {label}
            </option>
          ))}
        </select>
        {glyph("chevron-down", 16)}
      </span>
    </label>
  );
  const choices = (
    <div class="comparison choices">
      {styles.map((f) => example("rocket", f, "choice", 48))}
    </div>
  );
  const status = <div id="comparison-status" role="status"></div>;
  if (concept)
    return (
      <div class="wrap conceptLayout">
        <article class="reader">
          <div class="crumb">
            <a class="textlink" href={local}>
              zudo-icons
            </a>
            {glyph("chevron-right", 13)}
            {t("Concept", "コンセプト")}
          </div>
          <h1>{t("One ID, ten styles", "ひとつの ID と10のスタイル")}</h1>
          <p class="lede">
            {t(
              "A rocket and a folded paper plane can both mean “Launch”. Save the meaning as an ID, then pick a drawing style for the entire project.",
              "ロケットと紙飛行機、どちらも「開始」を表せます。意味を ID として保存し、プロジェクト全体で使うスタイルを選びます。",
            )}
          </p>
          <div class="lab">
            <div class="labHead">
              {picker}
              <code id="subject-id">rocket</code>
            </div>
            <div class="comparePad">
              {choices}
              {status}
            </div>
          </div>
          {styles.map((family, i) => (
            <section class="chapter">
              <h2 id={family}>{families[family]}</h2>
              <p>{features[family].description[lang === "ja" ? 1 : 0]}</p>
              <div class={"swatch tone-" + (i % 8)}>
                {features[family].examples.map((id) =>
                  example(id, family, "swatch-link", 52),
                )}
              </div>
              <a
                class="textlink"
                data-browse-style={family}
                href={gallery(family, "rocket")}
              >
                {t(
                  "Browse " + families[family],
                  families[family] + " の一覧を見る",
                )}
              </a>
            </section>
          ))}
        </article>
        <nav class="outline" aria-label={t("On this page", "このページの目次")}>
          {styles.map((f, i) => (
            <a href={"#" + f} aria-current={i === 0 ? "location" : undefined}>
              {families[f]}
            </a>
          ))}
        </nav>
      </div>
    );
  return (
    <div class="showcase">
      <section class="mosaic">
        {tiles.map(({ id, family, tone, repeat }) =>
          example(
            id,
            family,
            "tile tone-" + tone,
            repeat === 1 ? 64 : 30,
            repeat,
          ),
        )}
        <div class="introduction">
          <h1>
            {t("One icon.", "ひとつのID。")}
            <br />
            <span>{t("Ten styles.", "10のスタイル。")}</span>
          </h1>
          <p>
            {t(
              "240 icons, each drawn ten ways.",
              "240種類のアイコンを、10通りの表現で。",
            )}
          </p>
          <div class="flex">
            <a class="btn primary" href={gallery("fine-line", "brush")}>
              {t("Browse icons", "一覧を見る")}
            </a>
            <button class="btn" id="shuffle" hidden>
              {glyph("refresh", 18)}
              {t("Shuffle", "シャッフル")}
            </button>
          </div>
        </div>
      </section>
      <div class="wrap">
        <section class="section" id="styles">
          <div class="spread">
            <div>
              <h2>{t("One ID, ten drawings", "同じ ID で見比べる")}</h2>
              <p>
                {t(
                  "Pick a subject, then select a style to preview or copy.",
                  "種類を選び、気になるスタイルを押すと、プレビューやコピーができます。",
                )}
              </p>
            </div>
            {picker}
          </div>
          {choices}
          {status}
        </section>
        <div class="spread flex home-links">
          <a class="textlink" href={local + "concept/"}>
            {t("Explore the ten styles", "10のスタイルを詳しく見る")}
          </a>
          <a class="textlink" href={local + "guide/"}>
            {t("Get started with zudo-icons", "zudo-icons を使い始める")}
          </a>
        </div>
      </div>
    </div>
  );
}
