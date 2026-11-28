// Builds ./dist: plain static files for Vercel's CDN (no server function, so no Fast Origin Transfer).
// The mirrored Framer files hardcode http://localhost:3000/_fc/... . In HTML/CSS that becomes a root path (/_fc/...).
// Framer's scripts need an absolute base (new URL(x, base) throws on "/_fc/..."); every occurrence there sits inside a
// template literal, so it becomes ${location.origin}: the visitor's own host, whichever domain or preview link they use.
// Local test: node build-static.mjs, then the "static" launch config (port 4000). Local dev still uses `next dev`.
import { cp, rm, readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { join, extname } from "node:path";

const SRC = "site", OUT = "dist", TEXT = new Set([".html", ".mjs", ".js", ".css", ".json", ".xml", ".txt"]);
await rm(OUT, { recursive: true, force: true });
await cp(SRC, OUT, { recursive: true, filter: (p) => !/[\\/]work([\\/]|$)/.test(p.slice(SRC.length)) }); // template case studies: redirected in vercel.json

let n = 0;
async function walk(d) {
  for (const e of await readdir(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) { await walk(p); continue; }
    if (!TEXT.has(extname(p))) continue;
    const s = await readFile(p, "utf8");
    if (s.includes("http://localhost:3000")) { await writeFile(p, s.replaceAll("http://localhost:3000", [".mjs", ".js"].includes(extname(p)) ? "${location.origin}" : "")); n++; }
  }
}
await walk(OUT);

// Framer's on-page editor bar loads a hidden framer.com/edit page (+ its fonts) for every visitor; it is only
// for editing in Framer. Drop it: the original expression moves to an unused key, EditorBar becomes undefined.
{
  const dir = join(OUT, "_fc", "sites");
  let hits = 0;
  for (const d of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, d.name, "");
    if (!d.isDirectory()) continue;
    for (const f of await readdir(p)) {
      if (!f.startsWith("script_main.")) continue;
      const fp = join(p, f), s = await readFile(fp, "utf8"), k = "EditorBar:n===void 0?void 0:";
      if (s.includes(k)) { await writeFile(fp, s.replace(k, "EditorBar:void 0,ibNoEditorBar:n===void 0?void 0:")); hits++; }
    }
  }
  if (!hits) throw new Error("EditorBar not found in script_main: Framer output changed, check build-static.mjs");
}

// 404 page: same markup the route served
const route = await readFile("app/[[...path]]/route.js", "utf8");
const m = route.match(/const NOT_FOUND = `([\s\S]*?)`;/);
if (!m) throw new Error("404 markup not found in route.js");
await writeFile(join(OUT, "404.html"), m[1]);

const left = (await readFile(join(OUT, "index.html"), "utf8")).includes("localhost:3000");
if (left) throw new Error("localhost:3000 still in dist/index.html");
console.log(`dist ready: ${n} files rewritten, 404.html written`);
