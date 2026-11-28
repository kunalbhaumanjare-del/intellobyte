// Builds ./dist: plain static files for Vercel's CDN (no server function, so no Fast Origin Transfer).
// The mirrored Framer files hardcode http://localhost:3000/_fc/... . In HTML/CSS that becomes a root path (/_fc/...),
// which works on any host. Framer's scripts need an absolute base (new URL(x, base) throws on "/_fc/..."), so .mjs/.js
// get the production origin (www; the apex 308s to it). Other hosts (*.vercel.app) load those files cross-origin:
// vercel.json sends CORS headers for /_fc/. Local test: ORIGIN=http://localhost:4000 node build-static.mjs
// Local dev still uses `next dev` + app/[[...path]]/route.js.
import { cp, rm, readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { join, extname } from "node:path";

const ORIGIN = process.env.ORIGIN || "https://www.intellobyte.in";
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
    if (s.includes("http://localhost:3000")) { await writeFile(p, s.replaceAll("http://localhost:3000", [".mjs", ".js"].includes(extname(p)) ? ORIGIN : "")); n++; }
  }
}
await walk(OUT);

// 404 page: same markup the route served
const route = await readFile("app/[[...path]]/route.js", "utf8");
const m = route.match(/const NOT_FOUND = `([\s\S]*?)`;/);
if (!m) throw new Error("404 markup not found in route.js");
await writeFile(join(OUT, "404.html"), m[1]);

const left = (await readFile(join(OUT, "index.html"), "utf8")).includes("localhost:3000");
if (left) throw new Error("localhost:3000 still in dist/index.html");
console.log(`dist ready: ${n} files rewritten, 404.html written`);
