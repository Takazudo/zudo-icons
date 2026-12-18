export const tiles = [
  {
    id: "heart",
    family: "pixel",
    tone: 0,
    repeat: 1,
  },
  {
    id: "waves",
    family: "rounded",
    tone: 1,
    repeat: 1,
  },
  {
    id: "leaf",
    family: "solid",
    tone: 3,
    repeat: 30,
  },
  {
    id: "camera",
    family: "folded",
    tone: 2,
    repeat: 1,
  },
  {
    id: "sun",
    family: "rounded",
    tone: 7,
    repeat: 1,
  },
  {
    id: "music",
    family: "prism",
    tone: 5,
    repeat: 20,
  },
  {
    id: "rocket",
    family: "solid",
    tone: 4,
    repeat: 1,
  },
  {
    id: "headphones",
    family: "rounded",
    tone: 6,
    repeat: 1,
  },
  {
    id: "sparkles",
    family: "solid",
    tone: 2,
    repeat: 1,
  },
  {
    id: "cube",
    family: "folded",
    tone: 4,
    repeat: 1,
  },
  {
    id: "synth",
    family: "rounded",
    tone: 3,
    repeat: 1,
  },
  {
    id: "bot",
    family: "pixel",
    tone: 1,
    repeat: 1,
  },
  {
    id: "globe",
    family: "fine-line",
    tone: 6,
    repeat: 1,
  },
  {
    id: "eye",
    family: "rounded",
    tone: 7,
    repeat: 1,
  },
  {
    id: "book-open",
    family: "rounded",
    tone: 0,
    repeat: 1,
  },
  {
    id: "layers",
    family: "folded",
    tone: 2,
    repeat: 20,
  },
  {
    id: "star",
    family: "solid",
    tone: 5,
    repeat: 30,
  },
  {
    id: "clock",
    family: "solid",
    tone: 1,
    repeat: 1,
  },
  {
    id: "cloud",
    family: "folded",
    tone: 6,
    repeat: 1,
  },
  {
    id: "audio",
    family: "rounded",
    tone: 3,
    repeat: 1,
  },
  {
    id: "compass",
    family: "rounded",
    tone: 7,
    repeat: 1,
  },
];
export const features = {
  "fine-line": {
    examples: ["book-open", "pen", "globe", "star"],
    description: [
      "Fine lines leave room inside each shape. Look at the space between the pages of the open book.",
      "細い線で輪郭を描き、内側に余白を残します。開いた本のページの間隔に注目してください。",
    ],
  },
  rounded: {
    examples: ["wifi", "music", "leaf", "cloud"],
    description: [
      "Round caps soften the ends of each stroke. Follow the curves out to the tips of the Wi-Fi symbol.",
      "線の端と角に丸みを持たせました。Wi-Fiの曲線の先端を見ると、違いがよくわかります。",
    ],
  },
  chisel: {
    examples: ["rocket", "cube", "bug", "compass"],
    description: [
      "Cut corners and small gaps give the shapes a stencil edge. The rocket has a distinct break between its fins and body.",
      "角を斜めに落とし、ステンシルのような切れ目を入れています。ロケットは胴体と翼を分けて描いています。",
    ],
  },
  solid: {
    examples: ["camera", "heart", "music", "star"],
    description: [
      "Broad silhouettes carry the shape. Small cutouts let the background show through the lens of the camera.",
      "シルエットを大きく塗り、細部を抜いて描きます。カメラのレンズから背景がのぞきます。",
    ],
  },
  duotone: {
    examples: ["timer", "sun", "bot", "eye"],
    description: [
      "A second layer of translucent ink gives a single color two values. Look at the shaded slice of the timer.",
      "半透明の面を重ねて、1色で濃淡を表します。タイマーの文字盤にある扇形がその一例です。",
    ],
  },
  folded: {
    examples: ["rocket", "layers", "map", "cube"],
    description: [
      "Angled planes overlap like folds in paper. Even the rocket becomes a paper plane.",
      "紙を折ったように面を重ね、奥行きを出します。このスタイルではロケットも紙飛行機に変わります。",
    ],
  },
  pixel: {
    examples: ["heart", "bot", "cloud", "synth"],
    description: [
      "A 16 × 16 grid turns curves into steps. The heart keeps its outline with just a few runs of squares.",
      "16×16のマス目で曲線を階段状に描きます。ハートの縁も小さな四角の連なりです。",
    ],
  },
  reverse: {
    examples: ["eye", "headphones", "key", "leaf"],
    description: [
      "The drawing cuts through a rounded square. Its interior takes on the color of the page.",
      "角丸の正方形から形を切り抜きます。内側にページの背景色がそのまま現れます。",
    ],
  },
  copper: {
    examples: ["book-open", "timer", "pen", "music"],
    description: [
      "A warm accent picks out a single detail, from the hand of a timer to the bookmark in a book.",
      "タイマーの針や本のしおりなど、ひとつのディテールに銅色を添えます。",
    ],
  },
  prism: {
    examples: ["sparkles", "sun", "rocket", "audio"],
    description: [
      "Each subject has an assigned hue. A translucent shape behind the main drawing adds depth.",
      "アイコンの種類ごとに色が決まっています。半透明の面を重ね、形に奥行きを加えます。",
    ],
  },
};
