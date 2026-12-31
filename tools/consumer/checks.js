import assert from "node:assert/strict";
import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";
import { readFileSync, writeFileSync, realpathSync } from "node:fs";
import { subjects, design } from "@takazudo/zudo-icons/metadata";
import { resolve } from "@takazudo/zudo-icons/build";
import { toSVG } from "@takazudo/zudo-icons/svg";
import { isId, isDrawable, isFamily } from "@takazudo/zudo-icons/validate";
const base = "@takazudo/zudo-icons";
const dir = "node_modules/" + base;
assert.equal(realpathSync(dir), process.cwd() + "/" + dir);
const { expected, subjects: rows } = JSON.parse(readFileSync("expected.json"));
assert.deepEqual(subjects, rows);
const manifest = JSON.parse(readFileSync(dir + "/package.json"));
// Node resolves 14,800 leaf subpaths against the entire export map.
// Partition by family so each registry and all its leaves share one module cache.
const families = Object.keys(design.families);
const count = Math.min(4, availableParallelism());
const groups = Array.from({ length: count }, (_, index) =>
  families.filter((_, i) => i % count === index),
);
const results = await Promise.all(
  groups.map(
    (group) =>
      new Promise((resolveGroup, reject) => {
        const worker = new Worker(new URL("./families.js", import.meta.url), {
          workerData: group,
        });
        let result;
        worker.once("message", (value) => {
          result = value;
        });
        worker.once("error", reject);
        worker.once("exit", (code) => {
          if (code || !result)
            reject(new Error("Incomplete checks for " + group));
          else resolveGroup(result);
        });
      }),
  ),
);
const paths = [
  "./build",
  "./validate",
  "./metadata",
  "./svg",
  ...results.flat(),
];
assert.equal(paths.length, 14814);
assert.deepEqual(Object.keys(manifest.exports), paths.sort());
for (const row of rows) {
  assert(isId(row.id));
  assert.equal(
    isDrawable(row.id),
    expected.some((e) => e.id === row.id),
  );
}
for (const bad of ["__proto__", "constructor", "../rocket", "", null, 7, {}]) {
  assert(!isFamily(bad) && !isId(bad) && !isDrawable(bad));
  await assert.rejects(resolve({ enabled: true, family: bad, ids: [] }));
  await assert.rejects(
    resolve({ enabled: true, family: "rounded", ids: [bad] }),
  );
}
const hostile = {
  toString() {
    throw Error("hostile");
  },
};
const select = (change) => ({
  enabled: true,
  family: "rounded",
  ids: ["rocket"],
  ...change,
});
for (const [selection, ...expected] of [
  [null, "got null"],
  [Object.create(null), "plain object", "got object"],
  [Symbol("s"), "got Symbol(s)"],
  [{}, "Missing fields: enabled"],
  [{ enabled: 1 }, "true or false, got 1"],
  [{ enabled: hostile }, "true or false, got object"],
  [{ enabled: false, ids: [] }, 'Remove: "ids"'],
  [{ enabled: true }, "Missing fields: family, ids"],
  [{ enabled: true, family: "rounded" }, "Missing fields: ids"],
  [
    { enabled: true, family: "rounded", id: [], [Symbol("x")]: 1 },
    "Missing fields: ids",
    'Unexpected fields: "id", Symbol(x)',
  ],
  [
    select({ family: "round" }),
    'Unknown family: "round"',
    ...Object.keys(design.families),
  ],
  [select({ family: Symbol("f") }), "Unknown family: Symbol(f)"],
  [select({ family: hostile }), "Unknown family: object"],
  [select({ ids: "rocket" }), 'array, got "rocket"'],
  [
    select({ ids: ["rocket", "rokcet"] }),
    'ids[1]: "rokcet"',
    "https://zudo-icons.zudolab.dev/browse/",
  ],
  [select({ ids: ["rocket", "rocket", Symbol("i")] }), "ids[2]: Symbol(i)"],
  [select({ ids: [hostile] }), "ids[0]: object"],
  [select({ ids: [, "rocket"] }), "ids[0]: undefined"],
])
  await assert.rejects(resolve(selection), (error) => {
    assert(error instanceof TypeError);
    for (const text of expected)
      assert(error.message.includes(text), error.message + " lacks " + text);
    return true;
  });
for (const bad of [
  null,
  {},
  false,
  { enabled: false, ids: [] },
  { enabled: true, family: "rounded", ids: ["unknown-subject"] },
])
  await assert.rejects(resolve(bad));
assert.deepEqual(
  await resolve({ enabled: true, family: "prism", ids: [] }),
  [],
);
assert.deepEqual(await resolve(), []);
assert.deepEqual(await resolve({ enabled: false }), []);
const dot = {
  viewBox: [0, 0, 24, 24],
  nodes: [
    {
      kind: "g",
      transform: [["rotate", 45, 12, 12]],
      opacity: 0.5,
      children: [{ kind: "circle", cx: 0, cy: 12, r: 1, fill: "hue" }],
    },
  ],
};
assert.equal(
  toSVG(dot, { size: 18, accent: 'var(--a,"<&>")' }),
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true" focusable="false">' +
    '<g opacity="0.5" transform="rotate(45 12 12)">' +
    '<circle cx="0" cy="12" r="1" fill="var(--a,&quot;&lt;&amp;&gt;&quot;)"/></g></svg>',
);
assert.equal(toSVG(dot, { size: undefined, accent: undefined }), toSVG(dot));
const shape = (node) => [{ ...dot, nodes: [node] }];
for (const [args, text] of [
  [[undefined], "Expected a drawing, got undefined"],
  [[{}], "Expected a drawing"],
  [[dot, 32], "{ size: 24 }, got 32"],
  [[dot, null], "{ size: 24 }, got null"],
  [[dot, { color: "red" }], "Unexpected options: color"],
  [[dot, { size: 0 }], "positive number, got 0"],
  [[dot, { size: NaN }], "positive number, got NaN"],
  [[dot, { size: "24" }], "positive number, got 24"],
  [[dot, { accent: "" }], "Expected accent"],
  [[dot, { accent: 7 }], "CSS color, got 7"],
  [shape({ kind: "script" }), "Unknown shape: script"],
  [shape({ kind: "constructor" }), "Unknown shape: constructor"],
])
  assert.throws(
    () => toSVG(...args),
    (error) => {
      assert(error instanceof TypeError);
      assert(error.message.includes(text), error.message + " lacks " + text);
      return true;
    },
  );
for (const suffix of [
  "",
  "/styles/rounded/icons/unknown-subject",
  "/styles/rounded/icons/rocket.js",
  "/loaders.js",
])
  await assert.rejects(import(base + suffix), {
    code: "ERR_PACKAGE_PATH_NOT_EXPORTED",
  });
writeFileSync("imports.json", JSON.stringify(paths, null, 2));
console.log(
  "All 7400 installed leaves, SVGs, registries, toSVG and both SSR projections passed",
);
