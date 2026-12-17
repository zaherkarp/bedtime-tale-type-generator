import type { NextConfig } from "next";

/**
 * Static export.
 *
 * Every story is assembled in the browser from the corpora in `data/fragments`
 * (see `lib/tell.ts`), so there is nothing left for a server to do. That is the
 * point: `output: "export"` emits plain HTML, CSS and JS, which is all GitHub
 * Pages can serve.
 *
 * What this forbids, per `node_modules/next/dist/docs/01-app/02-guides/static-exports.md`:
 * route handlers that read `Request`, `cookies()`, rewrites, redirects, headers,
 * middleware, server actions, and `next/image` with the default loader. The two
 * route handlers this app used to have (`/api/tale` and `/api/unlock`) are gone
 * for exactly this reason, and with them the passcode gate — a static site has
 * no server-side secret to gate, and the generator no longer costs anything to
 * run, so there is nothing to protect.
 *
 * `trailingSlash` is on because GitHub Pages serves `/foo/` from `/foo/index.html`
 * and has no rewrite layer to make `/foo` find it. Without this, every route but
 * the index 404s once deployed while working perfectly in `next dev`.
 */
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: {
    // No optimizing server exists in an export. The app ships SVG and PNG icons
    // from `public/`, not `next/image`, so this is a guard rather than a change.
    unoptimized: true,
  },
};

export default nextConfig;
