// The selected Side rails JPEG is immutable. Keep its URL tied to its bytes.
export const imageDigest =
  "fb7c0fb912208d22ecf102153e6e34cb0fb0f2d5e39cf70259f6ab5df5967dbb";
export const imagePath = "og/" + imageDigest.slice(0, 20) + ".jpg";
export const origin = "https://zudo-icons.zudolab.dev";

export function social(lang, path, family) {
  const ja = lang === "ja",
    t = (en, jp) => (ja ? jp : en);
  const descriptions = {
    "": t(
      "Explore 240 icons in ten drawing styles. Compare designs, copy SVG or React code and learn how to use zudo-icons.",
      "240種類のアイコンを10のスタイルで見比べて、SVGやReactのコードをコピーできます。zudo-iconsの使い方も紹介します。",
    ),
    "concept/": t(
      "See how a single zudo-icons ID works across ten styles, from Fine line to Prism.",
      "zudo-iconsのひとつのIDを、Fine lineからPrismまで10のスタイルで描き分ける考え方を紹介します。",
    ),
    "guide/": t(
      "Install zudo-icons and try a small set of icons in a navigation tree.",
      "zudo-iconsを導入し、ナビゲーションツリーにアイコンを表示してみましょう。",
    ),
    "guide/folded/": t(
      "Try Folded icons in the zudo-icons navigation example and inspect the build settings.",
      "zudo-iconsのナビゲーション例でFoldedスタイルを試し、ビルド設定を確認できます。",
    ),
    "guide/off/": t(
      "See how the navigation example works with zudo-icons disabled and no drawings loaded.",
      "zudo-iconsを無効にし、アイコンを読み込まずにナビゲーションを表示する例です。",
    ),
    "guide/using-icons/": t(
      "Use zudo-icons in HTML and React, or import a single drawing as structured data.",
      "HTMLやReactでzudo-iconsを使う方法と、個別の描画データを読み込む方法を紹介します。",
    ),
    "guide/appearance/": t(
      "Choose colors, check contrast and give icon buttons accessible names with zudo-icons.",
      "zudo-iconsの配色やコントラストの確認方法と、アイコンボタンに名前を付ける方法を紹介します。",
    ),
    "guide/creating-icons/": t(
      "Draw a metronome SVG or adapt a prompt for your own icon to use alongside zudo-icons.",
      "メトロノームを例に、SVGを自分で描く方法やAIに依頼する方法を学び、zudo-iconsと一緒に使ってみましょう。",
    ),
    "api/": t(
      "Look up zudo-icons metadata, validation helpers, build options and individual drawing imports.",
      "zudo-iconsのメタデータ、検証関数、ビルド設定、個別のアイコンの読み込み方を確認できます。",
    ),
    "license/": t(
      "Read the MIT License and copyright notice for zudo-icons.",
      "zudo-iconsのMITライセンスと著作権表示を確認できます。",
    ),
    "credits/": t(
      "Learn who made zudo-icons and how the icon collection was created.",
      "zudo-iconsの制作者とアイコンコレクションの制作過程を紹介します。",
    ),
  };
  const description = family
    ? t(
        "Browse 240 " +
          family +
          " icons in zudo-icons. Search by name, compare styles and copy SVG, JSX or TSX.",
        "zudo-iconsの" +
          family +
          "スタイルの240種類を検索し、ほかのスタイルとの比較やSVG、JSX、TSXのコピーができます。",
      )
    : descriptions[path];
  if (!description) throw Error("Missing social description for " + path);
  return {
    description,
    canonical: origin + "/" + (ja ? "ja/" : "") + path,
    alternates: [
      ["en", origin + "/" + path],
      ["ja", origin + "/ja/" + path],
      ["x-default", origin + "/" + path],
    ],
    image: origin + "/" + imagePath,
    alt: t(
      "The zudo-icons logo between columns of peach and yellow icons on a dark background.",
      "黒い背景の中央にzudo-iconsのロゴ、その両側にオレンジと黄色のアイコンが並んでいます。",
    ),
  };
}
