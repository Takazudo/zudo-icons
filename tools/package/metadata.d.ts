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
export type DatedSubject = Subject & {
  /** First admission of this ID in Asia/Tokyo (YYYY-MM-DD), or unknown. */
  readonly createdDate: string | null;
  /** Latest semantic or drawing change across all families, or unknown. */
  readonly updatedDate: string | null;
};
export declare const subjects: readonly DatedSubject[];
export declare const design: {
  readonly families: Readonly<Record<Family, string>>;
  readonly viewBox: readonly [0, 0, 24, 24];
  readonly sizes: readonly number[];
  readonly copper: Pair;
  readonly prism: readonly Pair[];
};
