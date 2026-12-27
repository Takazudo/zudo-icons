import type { Id, Family } from "./validate.js";
type Languages<T> = Readonly<Record<"en" | "ja", T>>;
type Pair = Readonly<Record<"light" | "dark", string>>;
export type Subject = {
  readonly id: Id;
  readonly label: Languages<string>;
  readonly category: string;
  readonly aliases: Languages<readonly string[]>;
  readonly near: readonly Id[];
  readonly prismSlot: 0 | 1 | 2 | 3 | 4 | 5;
};
export declare const subjects: readonly Subject[];
export declare const design: {
  readonly families: Readonly<Record<Family, string>>;
  readonly viewBox: readonly [0, 0, 24, 24];
  readonly sizes: readonly number[];
  readonly copper: Pair;
  readonly prism: readonly Pair[];
};
