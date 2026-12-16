import { hydrate } from "preact";
import { hydrate as attach } from "@takazudo/zfb/zudo-react/client";
import { identity, preact, zudo } from "./frameworks.js";
const before = [...document.querySelectorAll("svg")];
hydrate(preact(), document.querySelector("#preact"));
const handle = attach(zudo(), document.querySelector("[data-zfb-island]"), {
  identity,
  report: console.error,
});
if (!handle || before.length !== 2 || !before.every((node) => node.isConnected))
  throw Error("hydration replaced server nodes");
document.body.dataset.ready = "true";
