import type {
  Id,
  Drawable,
  Family,
  Leaf,
  VectorNode,
} from "@takazudo/zudo-icons/validate";
import { isDrawable } from "@takazudo/zudo-icons/validate";
import { subjects } from "@takazudo/zudo-icons/metadata";
import { resolve } from "@takazudo/zudo-icons/build";
import rocket from "@takazudo/zudo-icons/styles/rounded/icons/rocket";
import registry from "@takazudo/zudo-icons/styles/folded/registry";
const a: Leaf<"rounded", "rocket"> = rocket;
const b: Leaf<"folded", "rocket"> = registry.rocket;
const id: Id = "eye";
const nodes: readonly VectorNode[] = a.nodes;
for (const row of subjects)
  if (isDrawable(row.id))
    resolve({ enabled: true, family: "rounded", ids: [row.id] });
const k: Drawable = id;
// @ts-expect-error unknown ID
const invalid: Drawable = "unknown-subject";
// @ts-expect-error unknown family
const f: Family = "all";
// @ts-expect-error wrong shape
resolve({ enabled: false, ids: [] });
// @ts-expect-error unpublished leaf
import missing from "@takazudo/zudo-icons/styles/rounded/icons/unknown-subject";
