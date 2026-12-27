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
import { toSVG } from "@takazudo/zudo-icons/svg";
import rocket from "@takazudo/zudo-icons/styles/rounded/icons/rocket";
import registry from "@takazudo/zudo-icons/styles/folded/registry";
const a: Leaf<"rounded", "rocket"> = rocket;
const b: Leaf<"folded", "rocket"> = registry.rocket;
const id: Id = "eye";
const nodes: readonly VectorNode[] = a.nodes;
for (const row of subjects)
  if (isDrawable(row.id))
    resolve({ enabled: true, family: "rounded", ids: [row.id] });
const created: string | null = subjects[0].createdDate;
const updated: string | null = subjects[0].updatedDate;
// @ts-expect-error Consumers must account for unknown dates.
const known: string = subjects[0].createdDate;
// @ts-expect-error A subject date is read-only.
subjects[0].updatedDate = null;
const k: Drawable = id;
const svg: string = toSVG(a);
toSVG(b, { size: 18, accent: "#1359ad" });
resolve().then((leaves) => leaves.map((leaf) => toSVG(leaf)));
// @ts-expect-error size belongs in the options object
toSVG(a, 32);
// @ts-expect-error unknown option
toSVG(a, { color: "red" });
// @ts-expect-error unknown ID
const invalid: Drawable = "unknown-subject";
// @ts-expect-error unknown family
const f: Family = "all";
// @ts-expect-error wrong shape
resolve({ enabled: false, ids: [] });
// @ts-expect-error unpublished leaf
import missing from "@takazudo/zudo-icons/styles/rounded/icons/unknown-subject";
