import type { Leaf } from "./validate.js";
export type SVGOptions = {
  /** Width and height in pixels. Default 24. */
  readonly size?: number;
  /** CSS color for the Copper spot and Prism hue. Default "currentColor". */
  readonly accent?: string;
};
/** Returns decorative SVG markup, hidden from assistive technology. */
export declare function toSVG(leaf: Leaf, options?: SVGOptions): string;
