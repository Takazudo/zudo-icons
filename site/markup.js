import { icon } from "../tools/consumer/render.js";

function write(tag, attrs, children) {
  if (tag === "svg")
    attrs = {
      xmlns: "http://www.w3.org/2000/svg",
      ...attrs,
      width: 24,
      height: 24,
      focusable: "false",
    };
  const start =
    "<" +
    tag +
    Object.entries(attrs)
      .map(([name, value]) => ` ${name}="${value}"`)
      .join("");
  return children.length
    ? `${start}>${children.join("")}</${tag}>`
    : start + "/>";
}

// The SVG that people copy, save or read as an example on a page.
export const markup = (leaf, accent) =>
  icon(write, leaf, accent)
    .replaceAll("><", ">\n  <")
    .replace("  </svg>", "</svg>");
