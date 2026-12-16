import type { Selection, Leaf } from "./validate.js";
export declare function resolve(
  selection?: Selection,
): Promise<readonly Leaf[]>;
