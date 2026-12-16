import { jsx } from "@takazudo/zfb/zudo-react/jsx-runtime";
import { h } from "preact";
import rocket from "@takazudo/zudo-icons/styles/rounded/icons/rocket";
import { icon } from "./render.js";
export const identity = { component: "Icon", build: "seed" };
export function Icon() {
  return icon(
    (tag, props, children) => jsx(tag, { ...props, children }),
    rocket,
  );
}
Icon.displayName = identity.component;
export const zudo = () => jsx(Icon, {});
export const preact = () =>
  icon((tag, props, children) => h(tag, props, ...children), rocket);
