/**
 * Serve the static export in `out/`, the way a static host would.
 *
 * `next start` cannot serve an `output: "export"` build, so the end-to-end
 * suite needs something else to point at. Using a real static server rather
 * than a Next server is the point: it is the artifact that gets deployed, so
 * it is the artifact worth testing. A bug that only appears once there is no
 * server — a route that needs a rewrite, an asset referenced by an absolute
 * path that only resolves under `next dev` — shows up here and nowhere else.
 *
 * Deliberately small and dependency-free. It implements exactly what GitHub
 * Pages does with the files Next emits:
 *
 *   - `/browse/` serves `out/browse/index.html` (this is why `trailingSlash`
 *     is set in `next.config.ts`);
 *   - `/browse` redirects to `/browse/`, as Pages does for a directory;
 *   - anything unmatched serves `out/404.html` with a 404 status.
 *
 * Usage: node --experimental-strip-types scripts/serve-export.ts [port] [dir]
 */

import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";

const port = Number(process.argv[2] ?? 3100);
const root = resolve(process.argv[3] ?? "out");

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
};

const server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);

  // Normalize away `..` before touching the filesystem: this server is only
  // ever pointed at a build output, but a path traversal in a test harness is
  // still a path traversal.
  const pathname = normalize(decodeURIComponent(url.pathname));
  if (pathname.includes("\0") || pathname.startsWith("..")) {
    res.writeHead(400).end("Bad request");
    return;
  }

  const target = join(root, pathname);
  if (!target.startsWith(root)) {
    res.writeHead(403).end("Forbidden");
    return;
  }

  // A directory: serve its index.html, or redirect to the trailing-slash form
  // so relative URLs inside the page resolve the way the host would make them.
  if (existsSync(target) && statSync(target).isDirectory()) {
    if (!pathname.endsWith("/")) {
      res.writeHead(308, { Location: `${url.pathname}/${url.search}` }).end();
      return;
    }
    const index = join(target, "index.html");
    if (existsSync(index)) {
      send(index, 200);
      return;
    }
  }

  if (existsSync(target) && statSync(target).isFile()) {
    send(target, 200);
    return;
  }

  // Next also emits `out/foo.html` alongside `out/foo/index.html` for some
  // routes; try it before giving up.
  const asHtml = `${target.replace(/\/$/, "")}.html`;
  if (existsSync(asHtml) && statSync(asHtml).isFile()) {
    send(asHtml, 200);
    return;
  }

  const notFound = join(root, "404.html");
  if (existsSync(notFound)) {
    send(notFound, 404);
    return;
  }
  res.writeHead(404).end("Not found");

  function send(file: string, status: number) {
    res.writeHead(status, {
      "Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
      // No caching, so a rebuild between test runs is never served stale.
      "Cache-Control": "no-store",
    });
    createReadStream(file).pipe(res);
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Serving ${root} at http://127.0.0.1:${port}`);
});
