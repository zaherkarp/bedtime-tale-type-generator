import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const SHOT_DIR = process.env.SHOT_DIR;

async function shot(page: Page, name: string) {
  if (!SHOT_DIR) return;
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  await page.screenshot({ path: path.join(SHOT_DIR, name), fullPage: true });
}

test("pick a tale, generate a streamed story, and save it to the library", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /what kind of tale tonight/i }),
  ).toBeVisible();
  await shot(page, "01-picker.png");

  // Choose a tale type → the form appears.
  await page.getByTestId("tale-type-cinderella").click();
  await expect(page.getByTestId("hero-name")).toBeVisible();

  // Fill in the details.
  await page.getByTestId("hero-name").fill("Amara");
  await page.getByTestId("age-band-3-5").click();
  await expect(page.getByTestId("brand-title")).toHaveText("🌙 Bedtime Tales");
  await page.getByTestId("length-short").click();
  await shot(page, "02-form.png");

  // Generate.
  await page.getByTestId("generate-button").click();

  // The title streams in and features the hero...
  const title = page.getByTestId("story-title");
  await expect(title).toBeVisible({ timeout: 20_000 });
  await expect(title).toContainText("Amara");

  // ...and, per the product's promise, the tale ends in sleep.
  await expect(page.getByTestId("story-body")).toContainText(/goodnight/i, {
    timeout: 20_000,
  });

  // When streaming finishes, the actions appear.
  const save = page.getByTestId("save-button");
  await expect(save).toBeVisible({ timeout: 20_000 });
  await shot(page, "03-story.png");

  // Save to the library.
  await save.click();
  await expect(save).toHaveText(/saved/i);

  // The library shows the saved tale.
  await page.getByTestId("library-link").click();
  await expect(
    page.getByRole("heading", { name: /my library/i }),
  ).toBeVisible();
  await expect(page.getByText(/Amara and the Sleepy Cinderella/i)).toBeVisible();
  await shot(page, "04-library.png");
});

test("older listeners get a crossed-out Bedtime and a story with an arc", async ({ page }) => {
  await page.goto("/");
  const struck = page.getByTestId("brand-title").locator("s");
  // Nobody has said who is listening yet, so the name is whole.
  await expect(struck).toHaveCount(0);

  await page.getByTestId("tale-type-cinderella").click();
  for (const age of ["6-8", "9-12"]) {
    await page.getByTestId(`age-band-${age}`).click();
    await expect(struck).toHaveText("Bedtime");
    await expect(page.getByTestId("arc-note")).toBeVisible();
    await expect(page.getByTestId("length-long")).toBeDisabled();
  }
  await page.getByTestId("age-band-3-5").click();
  await expect(struck).toHaveCount(0);
  await expect(page.getByTestId("length-long")).toBeEnabled();

  await page.getByTestId("age-band-9-12").click();
  await page.getByTestId("hero-name").fill("Amara");
  await page.getByTestId("generate-button").click();
  await expect(page.getByTestId("save-button")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("story-title")).toHaveText("Amara and the Unfinished Tune");
  await expect(page.getByTestId("story-body")).not.toContainText(/goodnight/i);
  await expect(page.getByTestId("story-notice")).toHaveCount(0);
  await expect(struck).toHaveText("Bedtime");

  // Starting again asks the question afresh.
  await page.getByTestId("new-tale-button").click();
  await expect(struck).toHaveCount(0);
});
