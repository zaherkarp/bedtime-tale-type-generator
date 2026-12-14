import { test, expect } from "@playwright/test";

test("serves an installable web manifest", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBe(true);

  const manifest = await res.json();
  expect(manifest.name).toBeTruthy();
  expect(manifest.short_name).toBeTruthy();
  expect(manifest.start_url).toBe("/");
  expect(manifest.display).toBe("standalone");
  expect(manifest.theme_color).toBe("#0b1026");

  // An installable icon set needs a 512px icon, and Android needs a maskable
  // one or it pastes the whole square into a circle.
  const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toContain("512x512");
  expect(
    manifest.icons.some((i: { purpose?: string }) => i.purpose === "maskable"),
  ).toBe(true);

  for (const icon of manifest.icons) {
    const iconRes = await request.get(icon.src);
    expect(iconRes.ok(), `${icon.src} resolves`).toBe(true);
    expect(iconRes.headers()["content-type"]).toContain("image/png");
  }
});

test("links the manifest and a theme colour from the document head", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
    "content",
    "#0b1026",
  );
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
});

test("serves a service worker that can cache a tale for offline telling", async ({
  request,
}) => {
  const res = await request.get("/sw.js");
  expect(res.ok()).toBe(true);
  const body = await res.text();

  // The rule that must never regress, and it is the opposite of the one that
  // used to be here. Stories are no longer streamed from an API the worker had
  // to keep its hands off; they are assembled in the browser from corpora the
  // bundler emits under /_next/static. Caching that prefix is what makes a
  // tale tellable with no signal at all.
  expect(body).toContain('url.pathname.startsWith("/_next/static/")');

  // Shell routes carry trailing slashes, because a static host answers the
  // slashless form with a redirect and a cached redirect breaks an offline
  // reopen in WebKit. See the comment in public/sw.js.
  expect(body).toContain('"/library/"');
  expect(body).not.toMatch(/SHELL_ROUTES = \[[^\]]*"\/library"/);
});
