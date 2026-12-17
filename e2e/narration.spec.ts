import { expect, test } from "@playwright/test";

test("generated and saved stories recover from read-aloud errors", async ({ page }) => {
  await page.addInitScript(() => {
    type FakeUtterance = { onend?: () => void; onerror?: () => void };
    const utterances: FakeUtterance[] = [];
    let cancels = 0;
    let requested = 0;
    let released = 0;
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      configurable: true, value: class { constructor(readonly text: string) {} },
    });
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: { speak: (u: FakeUtterance) => utterances.push(u), cancel: () => { cancels++; } },
    });
    Object.defineProperty(navigator, "wakeLock", {
      configurable: true,
      value: { request: async () => {
        requested++;
        return { release: async () => { released++; } };
      } },
    });
    Object.defineProperty(window, "narrationTest", {
      value: {
        error: (index: number) => utterances[index]?.onerror?.(),
        end: (index: number) => utterances[index]?.onend?.(),
        counters: () => ({ utterances: utterances.length, cancels, requested, released }),
      },
    });
  });

  const counters = () => page.evaluate(() => Reflect.get(window, "narrationTest").counters() as {
    utterances: number; cancels: number; requested: number; released: number;
  });
  const event = (method: "end" | "error", index: number) =>
    page.evaluate(([m, i]) => { Reflect.get(window, "narrationTest")[m](i); }, [method, index] as const);

  await page.goto("/");
  await page.getByTestId("tale-type-cinderella").click();
  await page.getByTestId("hero-name").fill("Amara");
  await page.getByTestId("age-band-6-8").click();
  await page.getByTestId("length-long").click();
  await page.getByTestId("generate-button").click();
  await expect(page.getByTestId("save-button")).toBeVisible();
  await expect.poll(async () => { const r = await counters(); return r.requested - r.released; }).toBe(0);

  async function exerciseReader() {
    const read = page.getByRole("button", { name: "Read aloud", exact: true });
    const stop = page.getByRole("button", { name: "Stop reading", exact: true });
    const start = (await counters()).utterances;
    await read.click();
    await expect(stop).toHaveAttribute("aria-pressed", "true");
    await expect.poll(async () => { const r = await counters(); return r.requested - r.released; }).toBe(1);
    await event("error", start);
    await expect(read).toHaveAttribute("aria-pressed", "false");
    await expect.poll(async () => { const r = await counters(); return r.requested - r.released; }).toBe(0);

    await read.click();
    await event("end", start);
    await expect(stop).toHaveAttribute("aria-pressed", "true");
    await stop.click();
    await expect(read).toHaveAttribute("aria-pressed", "false");

    await read.click();
    await event("error", start + 1);
    await expect(stop).toHaveAttribute("aria-pressed", "true");
    await event("end", start + 2);
    await expect(read).toHaveAttribute("aria-pressed", "false");
    await expect.poll(async () => { const r = await counters(); return r.requested - r.released; }).toBe(0);
  }

  await exerciseReader();
  await page.getByTestId("save-button").click();
  await page.getByTestId("library-link").click();
  await page.getByRole("button", { name: "Read", exact: true }).click();
  await exerciseReader();
  await page.getByRole("button", { name: "Read aloud", exact: true }).click();
  const cancelBefore = (await counters()).cancels;
  await page.getByRole("button", { name: "Back to library" }).click();
  await expect.poll(async () => (await counters()).cancels).toBeGreaterThan(cancelBefore);
  await expect.poll(async () => { const r = await counters(); return r.requested - r.released; }).toBe(0);
});
