import { test as base, expect, type Page } from "@playwright/test";
import { createServer, request as proxyRequest } from "node:http";

// WebKit's setOffline flag rejects even local service-worker responses:
// https://github.com/microsoft/playwright/issues/42775
// Stop an isolated forwarding origin instead. This tests a real network outage
// without stopping shared app servers or faking the worker's cache responses.
const test = base.extend<{ offlineOrigin: { url: string; stop: () => Promise<void> } }>({
  offlineOrigin: async ({ baseURL }, provide) => {
    const server = createServer((incoming, outgoing) => {
      const target = new URL(incoming.url ?? "/", baseURL);
      const upstream = proxyRequest(target, {
        method: incoming.method,
        headers: { ...incoming.headers, host: target.host },
      }, (response) => {
        outgoing.writeHead(response.statusCode ?? 502, response.headers);
        response.pipe(outgoing);
      });
      upstream.on("error", () => { outgoing.writeHead(502); outgoing.end(); });
      incoming.pipe(upstream);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("missing test origin");
    const stop = async () => {
      if (!server.listening) return;
      const closed = new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      server.closeAllConnections();
      await closed;
    };
    try { await provide({ url: `http://127.0.0.1:${address.port}`, stop }); }
    finally { await stop(); }
  },
});

// WebKit + touch/viewport emulation is a regression gate, not a claim that a
// physical iPhone or Add to Home Screen installation has been tested.
async function choose(page: Page, family: "folktale" | "fable", startURL = "/") {
  await page.goto(startURL);
  if (family === "fable") {
    await page.getByTestId("family-fable").click();
    await page.getByTestId("fable-lion-and-the-mouse").click();
  } else {
    await page.getByTestId("tale-type-cinderella").click();
  }
  await page.getByTestId("hero-name").fill("Amara");
  await page.getByTestId("age-band-6-8").click();
  await page.getByTestId("length-long").click();
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

for (const family of ["folktale", "fable"] as const) {
  test(`${family}: choices, streaming, reading, saved and offline reopen`, async ({ page, offlineOrigin }) => {
    await choose(page, family, offlineOrigin.url);
    await noOverflow(page);
    await page.getByTestId("generate-button").click();
    await expect(page.getByTestId("stop-button")).toBeVisible();
    await expect(page.getByTestId("story-body")).toContainText(/goodnight/i, { timeout: 20_000 });
    await expect(page.getByTestId("save-button")).toBeVisible();
    await expect(page.getByTestId("streaming-indicator")).toHaveCount(0);
    await noOverflow(page);
    const title = await page.getByTestId("story-title").innerText();
    const body = await page.getByTestId("story-body").innerText();
    if (family === "fable") {
      const provenance = page.getByTestId("behind-the-story");
      await provenance.getByText("Behind the story").click();
      await expect(provenance).toContainText("not an authentic traditional telling");
      await expect(provenance).toContainText("Perry 150");
    }
    await page.getByTestId("save-button").click();
    await expect(page.getByTestId("save-button")).toHaveText(/saved/i);
    await page.getByTestId("library-link").click();
    await page.getByRole("listitem").filter({ hasText: title }).getByRole("button", { name: "Read", exact: true }).click();
    await expect(page.getByTestId("story-body")).toHaveText(body, { useInnerText: true });
    await noOverflow(page);

    // Real installed worker + a fresh offline document, not a source-string
    // assertion or retained React state. Warm the library's route assets first.
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    // Do not let the HTTP cache hide a worker that cached HTML but omitted
    // the JavaScript/CSS needed to hydrate the saved-library screen.
    const shellAssets = await page.evaluate(async () => {
      const shell = await caches.match("/library/");
      if (!shell) return { count: 0, missing: ["/library/"] };
      const html = new DOMParser().parseFromString(await shell.text(), "text/html");
      const urls = Array.from(html.querySelectorAll('script[src], link[rel="stylesheet"][href]'))
        .map((el) => new URL(el.getAttribute("src") ?? el.getAttribute("href")!, location.origin))
        .filter((url) => url.origin === location.origin && url.pathname.startsWith("/_next/static/"));
      const missing = [];
      for (const url of urls) if (!(await caches.match(url.href))) missing.push(url.pathname);
      return { count: urls.length, missing };
    });
    expect(shellAssets.count).toBeGreaterThan(0);
    expect(shellAssets.missing, "saved-library worker shell dependencies").toEqual([]);
    await offlineOrigin.stop();
    await expect(fetch(offlineOrigin.url)).rejects.toThrow();
    const reopened = await page.reload();
    expect(reopened?.fromServiceWorker()).toBe(true);
    await page.getByRole("listitem").filter({ hasText: title }).getByRole("button", { name: "Read", exact: true }).click();
    await expect(page.getByTestId("story-body")).toHaveText(body, { useInnerText: true });
    await noOverflow(page);
  });

}

/**
 * Reading geometry for a long story.
 *
 * This used to inject an 80-paragraph fixture by intercepting `/api/tale`.
 * There is no request to intercept now, so the long text arrives the way a
 * parent's longest saved tale would: written into the library's own storage
 * and opened from there. It tests the same thing — that a long story stays
 * readable and does not scroll sideways — against the real reading view.
 */
test.describe("long story geometry", () => {
  test("a long story stays readable without horizontal overflow", async ({ page }) => {
    const paragraph =
      "Amara walked softly beneath the stars, listening to the quiet trees and feeling safe beside a kind friend. ";
    const text =
      "# A Long Gentle Evening\n\n" +
      Array(80).fill(paragraph).join("\n\n") +
      "\n\nGoodnight, Amara.";

    await page.goto("/");
    await page.evaluate((body) => {
      window.localStorage.setItem(
        "btg:library:v1",
        JSON.stringify([
          {
            id: "long-fixture",
            createdAt: Date.now(),
            taleTypeId: "cinderella",
            taleTypeLabel: "Cinderella",
            heroName: "Amara",
            ageBand: "6-8",
            length: "long",
            title: "A Long Gentle Evening",
            text: body,
          },
        ]),
      );
    }, text);

    await page.goto("/library/");
    await page.getByTestId("read-long-fixture").click();

    await expect(page.getByTestId("story-body")).toContainText("Goodnight, Amara.");
    expect(
      (await page.getByTestId("story-body").innerText()).split(/\s+/).length,
    ).toBeGreaterThan(1300);
    await noOverflow(page);
  });
});
