const galleryCategories = {
  actions: "操作",
  collaboration: "コラボレーション",
  design: "デザイン",
  directions: "方向",
  engineering: "開発",
  everyday: "暮らし",
  graphics: "グラフィック",
  infrastructure: "インフラ",
  learning: "学習",
  media: "メディア",
  navigation: "ナビゲーション",
  onboarding: "導入",
  planning: "計画",
  publishing: "出版",
  workspace: "ワークスペース",
  writing: "執筆",
};

function Gallery({ rows, family, families, lang, base, t }) {
  const prefix = lang === "ja" ? "ja/" : "";
  const category = (key) =>
    t(key[0].toUpperCase() + key.slice(1), galleryCategories[key]);
  const links = (id = "") =>
    Object.entries(families).map(([key, name]) => (
      <a
        data-style={key}
        href={"../" + key + "/" + (id ? "#icon-" + id : "")}
        aria-current={family === key ? "page" : undefined}
      >
        {name}
        {family === key && (
          <span class="current-mark" aria-hidden="true">
            ✓
          </span>
        )}
      </a>
    ));
  const arrow = (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
      <path
        d="m3 6 5 5 5-5"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
      />
    </svg>
  );
  return (
    <div class="wrap" id="gallery" data-family={family}>
      <div class="headline spread">
        <h1>
          {t("Gallery", "ギャラリー")}{" "}
          <span class="sub" id="count" role="status"></span>
        </h1>
        <div class="flex">
          <a href={base + prefix + "guide/using-icons/"} class="textlink">
            {t("Using icons", "使い方")}
          </a>
        </div>
      </div>
      <div id="plain">
        <a class="textlink" href={base + prefix + "guide/creating-icons/"}>
          {t("Make your own icon", "自分のアイコンを作る")}
        </a>{" "}
        {t(
          "Use browser Find for names or IDs.",
          "ブラウザー内検索で名前や ID を探せます。",
        )}
        <h2>{families[family]}</h2>
        <div class="flex">{links()}</div>
      </div>
      <div id="tools" class="filter" hidden>
        <label>
          {t("Search", "検索")}
          <div class="search">
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
            >
              <circle cx="8.5" cy="8.5" r="5.7" />
              <path d="m13 13 5 5" />
            </svg>
            <input
              id="search"
              type="search"
              aria-describedby="search-privacy"
              placeholder={t("Name, ID or keyword", "名前、ID、キーワード")}
            />
          </div>
        </label>
        <label>
          {t("Style", "スタイル")}
          <div class="selectBox">
            <select id="family-filter">
              {Object.entries(families).map(([key, name]) => (
                <option value={key} selected={key === family}>
                  {name}
                </option>
              ))}
            </select>
            {arrow}
          </div>
        </label>
        <label>
          {t("Category", "カテゴリー")}
          <div class="selectBox">
            <select id="category">
              <option value="">{t("All categories", "すべて")}</option>
              {Object.keys(galleryCategories).map((key) => (
                <option value={key} data-ja={galleryCategories[key]}>
                  {category(key)}
                </option>
              ))}
            </select>
            {arrow}
          </div>
        </label>
        <label>
          {t("Sort by", "並び順")}
          <div class="selectBox">
            <select id="sort">
              <option value="">{t("Default", "標準")}</option>
              <option
                value="created-asc"
                aria-label={t("Created, oldest first", "作成日の古い順")}
              >
                {t("Created ↑", "作成日 ↑")}
              </option>
              <option
                value="created-desc"
                aria-label={t("Created, newest first", "作成日の新しい順")}
              >
                {t("Created ↓", "作成日 ↓")}
              </option>
              <option
                value="updated-asc"
                aria-label={t("Updated, oldest first", "更新日の古い順")}
              >
                {t("Updated ↑", "更新日 ↑")}
              </option>
              <option
                value="updated-desc"
                aria-label={t("Updated, newest first", "更新日の新しい順")}
              >
                {t("Updated ↓", "更新日 ↓")}
              </option>
            </select>
            {arrow}
          </div>
        </label>
        <div role="group" aria-label={t("Appearance", "配色")}>
          <span class="key">{t("Appearance", "配色")}</span>
          <div class="seg">
            <button id="color" aria-pressed="true">
              {t("Color", "カラー")}
            </button>
            <button id="mono" aria-pressed="false">
              {t("Mono", "単色")}
            </button>
          </div>
        </div>
      </div>
      <div id="error" role="alert"></div>
      <div class="catalog">
        <ul
          class="results"
          role="list"
          aria-label={t("Icon search results", "アイコンの検索結果")}
        >
          {rows.map(({ id, terms, leaf, label, prismSlot }) => (
            <li data-terms={JSON.stringify(terms)}>
              <a id={"row-" + id} class="item" href={"#icon-" + id}>
                {draw(leaf, 36, prismSlot)}
                <b>{label}</b>
                <code>{id}</code>
                <span class="mark current-mark" aria-hidden="true">
                  ✓
                </span>
              </a>
            </li>
          ))}
        </ul>
        <div class="empty" hidden>
          <h2>{t("No matching icons", "該当するアイコンはありません")}</h2>
          <button class="btn" id="clear">
            {t("Clear filters", "絞り込みを解除")}
          </button>
        </div>
        <aside id="details" aria-label={t("Selected icon", "選択したアイコン")}>
          {rows.map(
            ({ id, leaf, label, aliases, terms, prismSlot, snippet }) => (
              <article data-leaf={JSON.stringify(leaf)} data-slot={prismSlot}>
                <div class="spread">
                  <div>
                    <h2 id={"icon-" + id} tabindex="-1">
                      {label}
                    </h2>
                    <small>
                      <code>{id}</code> · {category(terms[3])}
                    </small>
                  </div>
                  <button
                    class="square enlarge"
                    hidden
                    aria-label={t("Compare all styles", "全スタイルを比較")}
                    aria-haspopup="dialog"
                  >
                    <svg
                      aria-hidden="true"
                      width="18"
                      height="18"
                      viewBox="0 0 18 18"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                    >
                      <path d="M2 7V2H7M11 2H16V7M16 11V16H11M7 16H2V11" />
                    </svg>
                  </button>
                  <button
                    class="square dismiss"
                    hidden
                    aria-label={t("Close", "閉じる")}
                  >
                    ×
                  </button>
                </div>
                <a class="back" href={"#row-" + id}>
                  {t("Back to results", "一覧に戻る")}
                </a>
                <div class="inspectArt">
                  <div class="stamp">
                    <div class="sample">{draw(leaf, 64, prismSlot)}</div>
                  </div>
                  <div class="sizes">
                    {[14, 16, 18, 24, 32].map((n) => (
                      <span>
                        {draw(leaf, n, prismSlot)}
                        {n}
                      </span>
                    ))}
                  </div>
                </div>
                <div class="gallery-actions"></div>
                <div class="native">
                  {snippet.html ? (
                    <div rawHtml={snippet.html} />
                  ) : (
                    <pre>
                      <code>{snippet.source}</code>
                    </pre>
                  )}
                  <div class="flex">
                    <a href={"./#icon-" + id}>{t("Permalink", "固定リンク")}</a>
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
                      {lang === "ja" ? "EN" : "日本語"}
                    </a>
                  </div>
                </div>
                <hr />
                <div class="spread">
                  <b>{families[family]}</b>
                  <button
                    class="plain compare-styles"
                    hidden
                    aria-haspopup="dialog"
                  >
                    <svg
                      aria-hidden="true"
                      width="18"
                      height="18"
                      viewBox="0 0 18 18"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                    >
                      <rect x="2" y="2" width="5" height="5" rx="1.5" />
                      <rect x="11" y="2" width="5" height="5" rx="1.5" />
                      <rect x="2" y="11" width="5" height="5" rx="1.5" />
                      <rect x="11" y="11" width="5" height="5" rx="1.5" />
                    </svg>
                    {t("Compare styles", "スタイルを比較")}
                  </button>
                </div>
                <div class="style-links flex">{links(id)}</div>
                <p class="keywords small sub">
                  <strong>{t("Keywords", "キーワード")}</strong>{" "}
                  {aliases.join(" / ")}
                </p>
              </article>
            ),
          )}
        </aside>
      </div>
      <details id="privacy" hidden>
        <summary>{t("Search privacy", "検索とプライバシー")}</summary>
        <small id="search-privacy">
          {t(
            "Filtering sends no requests. Search terms appear in the URL and may reach this site’s server logs when you navigate.",
            "絞り込み自体は通信しません。検索語はURLに表示され、サイト内の移動時にサーバーのログに残ることがあります。",
          )}
        </small>
      </details>
      <dialog id="gallery-detail">
        <div class="modalBody"></div>
      </dialog>
    </div>
  );
}
