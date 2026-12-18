import { createServer } from "node:http";
import { readFileSync, statSync, existsSync } from "node:fs";
const root = "evidence/site";
const headers = readFileSync("site/_headers", "utf8")
  .trim()
  .split("\n")
  .slice(1)
  .map((line) => line.trim().split(": "));
export const preview = (hits = []) =>
  createServer((req, res) => {
    const path = new URL(req.url, "http://localhost").pathname.replace(
      /^\/demo\//,
      "/",
    );
    hits.push(path);
    for (const [key, value] of headers) res.setHeader(key, value);
    const file = root + path + (path.endsWith("/") ? "index.html" : "");
    if (!existsSync(file) || !statSync(file).isFile()) {
      if (/^\/(ja\/)?browse\/[^/]+\/?$/.test(path)) {
        if (!path.endsWith("/")) {
          res.writeHead(308, {
            Location: new URL(req.url, "http://localhost").pathname + "/",
          });
          res.end();
          return;
        }
        res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
        res.end(
          readFileSync(
            root + (path.startsWith("/ja/") ? "/ja/" : "/") + "404.html",
          ),
        );
        return;
      }
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, {
      "Content-Type":
        {
          jpg: "image/jpeg",
          woff2: "font/woff2",
          txt: "text/plain; charset=utf-8",
          json: "application/json",
          js: "text/javascript",
          css: "text/css",
          svg: "image/svg+xml",
        }[file.split(".").pop()] || "text/html; charset=utf-8",
    });
    res.end(readFileSync(file));
  });
if (import.meta.main) preview().listen(4173, "127.0.0.1");
