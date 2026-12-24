const fields = {
  g: [],
  circle: ["cx", "cy", "r"],
  rect: ["x", "y", "width", "height", "rx"],
  path: ["fill-rule", "stroke-linecap", "stroke-linejoin"],
};
const entities = { "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" };

function element(name, attrs, children = "") {
  const text = Object.entries(attrs)
    .filter(([, value]) => value !== undefined)
    .map(
      ([key, value]) =>
        ` ${key}="${String(value).replace(/[&"<>]/g, (c) => entities[c])}"`,
    )
    .join("");
  return `<${name}${text}${children ? `>${children}</${name}>` : "/>"}`;
}

function draw(node, accent) {
  if (!Object.hasOwn(fields, node.kind))
    throw new TypeError("Unknown shape: " + String(node.kind));
  const attrs = {};
  for (const name of [...fields[node.kind], "stroke-width", "opacity"])
    attrs[name] = node[name];
  if (node.kind === "path")
    attrs.d = node.d.map((command) => command.join(" ")).join(" ");
  if (node.kind === "g") {
    attrs.transform = node.transform
      ?.map(([name, ...args]) => `${name}(${args.join(" ")})`)
      .join(" ");
    return element(
      "g",
      attrs,
      node.children.map((child) => draw(child, accent)).join(""),
    );
  }
  for (const name of ["fill", "stroke"])
    if (node[name])
      attrs[name] =
        node[name] === "none"
          ? "none"
          : node[name] === "ink"
            ? "currentColor"
            : accent;
  return element(node.kind, attrs);
}

export function toSVG(leaf, options = {}) {
  if (!Array.isArray(leaf?.nodes))
    throw new TypeError("Expected a drawing, got " + String(leaf));
  // Reject toSVG(leaf, 32), which would otherwise draw at the default size.
  if (!options || typeof options !== "object")
    throw new TypeError(
      "Expected options such as { size: 24 }, got " + String(options),
    );
  const { size = 24, accent = "currentColor", ...extra } = options;
  if (Object.keys(extra).length)
    throw new TypeError(
      "Unexpected options: " +
        Object.keys(extra).join(", ") +
        ". Expected size or accent",
    );
  if (!Number.isFinite(size) || size <= 0)
    throw new TypeError("Expected size to be a positive number, got " + size);
  if (typeof accent !== "string" || !accent)
    throw new TypeError("Expected accent to be a CSS color, got " + accent);
  return element(
    "svg",
    {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: leaf.viewBox.join(" "),
      width: size,
      height: size,
      fill: "none",
      "aria-hidden": "true",
      focusable: "false",
    },
    leaf.nodes.map((node) => draw(node, accent)).join(""),
  );
}
