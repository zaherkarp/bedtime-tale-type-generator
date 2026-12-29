import { test, expect } from "@playwright/test";

/**
 * The catalogue tells the truth about what it can tell.
 *
 * Before this existed, all 208 tale types rendered identically and 205 of them
 * failed only after a parent had chosen a tale, typed a child's name and
 * pressed Generate. These tests pin the three places that now say so earlier:
 * the picker badge, the browse filter, and the warning on the form.
 *
 * Written against `data-ready` rather than against specific tale ids wherever
 * possible, because the baked set is meant to grow — a test naming today's
 * three corpora would need editing every time somebody does the work.
 */

test("the featured picker badges every card and leads with the ready ones", async ({
  page,
}) => {
  await page.goto("/");

  // `[data-ready]` rather than a testid prefix: only a badge carries that
  // attribute, so the selector cannot accidentally pick up a summary line or a
  // future element whose testid happens to begin with "ready".
  const badges = page.locator("[data-ready]");
  const cards = page.locator('[data-testid^="tale-type-"]');

  // Every card carries a badge: a card with no badge is the old ambiguity back.
  await expect(badges).toHaveCount(await cards.count());

  // The ready ones come first. Read the badges in DOM order and check that no
  // "true" follows a "false".
  const flags = await badges.evaluateAll((nodes) =>
    nodes.map((n) => n.getAttribute("data-ready")),
  );
  const firstUnready = flags.indexOf("false");
  if (firstUnready !== -1) {
    expect(flags.slice(firstUnready)).not.toContain("true");
  }

  // And at least one is tellable, or the app has nothing to offer tonight.
  expect(flags).toContain("true");
});

test("the browse page can collapse the index to what works tonight", async ({
  page,
}) => {
  await page.goto("/browse/");

  const all = page.locator('[data-testid^="browse-type-"]');
  const before = await all.count();
  expect(before).toBeGreaterThan(1);

  await page.getByTestId("browse-ready-toggle").click();

  // Fewer cards, and every one of them marked ready.
  const after = await all.count();
  expect(after).toBeGreaterThan(0);
  expect(after).toBeLessThan(before);

  const flags = await page
    .locator("[data-ready]")
    .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-ready")));
  expect(flags.every((f) => f === "true")).toBe(true);

  // The filtered card leads somewhere that actually tells a story.
  await all.first().click();
  await page.getByTestId("hero-name").fill("Rosa");
  await expect(page.getByTestId("unbaked-warning")).toHaveCount(0);
  await page.getByTestId("generate-button").click();
  await expect(page.getByTestId("story-body")).toContainText(/goodnight/i, {
    timeout: 20_000,
  });
});

test("the form warns before a parent spends a name on an unbaked tale", async ({
  page,
}) => {
  await page.goto("/?type=the-dragon-slayer");

  // The warning is on screen before Generate is pressed, which is the whole
  // point: the old behaviour only revealed this after the request.
  await expect(page.getByTestId("unbaked-warning")).toBeVisible();
  await expect(page.getByTestId("unbaked-warning")).toContainText(
    /Ready tonight/i,
  );

  // A baked tale shows no warning.
  await page.goto("/?type=cinderella");
  await expect(page.getByTestId("hero-name")).toBeVisible();
  await expect(page.getByTestId("unbaked-warning")).toHaveCount(0);
});

test("surprise me never lands on a fable that cannot be told", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTestId("family-fable").click();

  // Ten draws: enough that an unfiltered random pick over eleven fables with
  // one baked would almost certainly have produced a dead end by now.
  for (let i = 0; i < 10; i++) {
    await page.getByTestId("fable-surprise").click();
    await expect(page.getByTestId("hero-name")).toBeVisible();
    await expect(page.getByTestId("unbaked-warning")).toHaveCount(0);
    await page.getByTestId("back-button").click();
  }
});
