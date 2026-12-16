// Closed projection of trusted package nodes, shared by all three fixture hosts.
export function icon(h, leaf, accent = "currentColor") {
  function draw(n) {
    const attrs = {};
    if (n.opacity !== undefined) attrs.opacity = n.opacity;
    if (n.kind === "g") {
      if (n.transform)
        attrs.transform = n.transform
          .map(([op, ...args]) => op + "(" + args.join(" ") + ")")
          .join(" ");
      return h("g", attrs, n.children.map(draw));
    }
    const fields = {
      circle: ["cx", "cy", "r"],
      rect: ["x", "y", "width", "height", "rx"],
      path: ["fill-rule", "stroke-linecap", "stroke-linejoin"],
    };
    for (const field of [...fields[n.kind], "stroke-width"])
      if (n[field] !== undefined) attrs[field] = n[field];
    if (n.kind === "path") attrs.d = n.d.map((op) => op.join(" ")).join(" ");
    for (const field of ["fill", "stroke"])
      if (n[field])
        attrs[field] =
          n[field] === "none"
            ? "none"
            : n[field] === "ink"
              ? "currentColor"
              : accent;
    return h(n.kind, attrs, []);
  }
  return h(
    "svg",
    {
      "aria-hidden": "true",
      width: 18,
      height: 18,
      fill: "none",
      viewBox: leaf.viewBox.join(" "),
    },
    leaf.nodes.map(draw),
  );
}
export function dom(tag, attrs, children) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attrs))
    el.setAttribute(name, value);
  el.append(...children);
  return el;
}
