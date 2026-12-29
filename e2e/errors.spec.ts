import { test, expect } from "@playwright/test";

/**
 * The error this app can actually have now.
 *
 * It used to simulate a 503 from `/api/tale`. There is no API to fail: the
 * story is assembled in the browser. What can genuinely go wrong is asking for
 * a tale type whose corpus has not been written yet — the catalogue is large
 * and the baked corpora are few — so that is what this exercises, and it needs
 * no interception because it is a real state of the real build.
 */
test("a tale with no corpus yet fails gently and recoverably", async ({ page }) => {
  await page.goto("/");

  // Reach an unbaked tale through the deep link the browse page uses, so this
  // does not depend on where an unbaked tale happens to sit in the picker.
  await page.goto("/?type=the-dragon-slayer");

  await expect(page.getByTestId("hero-name")).toBeVisible();
  await page.getByTestId("hero-name").fill("Milo");
  await page.getByTestId("generate-button").click();

  const error = page.getByTestId("story-error");
  await expect(error).toBeVisible();
  await expect(error).toContainText(/hasn't been written yet|storybook/i);

  // The child-friendly recovery options are present.
  await expect(page.getByTestId("regenerate-button")).toBeVisible();
  await expect(page.getByTestId("new-tale-button")).toBeVisible();

  // And the recovery works: a baked tale still tells.
  await page.getByTestId("new-tale-button").click();
  await page.getByTestId("tale-type-cinderella").click();
  await page.getByTestId("hero-name").fill("Milo");
  await page.getByTestId("generate-button").click();
  await expect(page.getByTestId("story-body")).toContainText(/goodnight/i, {
    timeout: 20_000,
  });
});
