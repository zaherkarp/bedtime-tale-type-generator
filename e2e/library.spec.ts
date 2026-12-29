import { test, expect } from "@playwright/test";

test("the library shows a friendly empty state before anything is saved", async ({
  page,
}) => {
  await page.goto("/library/");
  await expect(page.getByRole("heading", { name: /my library/i })).toBeVisible();
  await expect(page.getByTestId("library-empty")).toBeVisible();
  await expect(page.getByRole("link", { name: /create a tale/i })).toBeVisible();
});

test("locally imports a story pack, reopens it, and skips duplicates", async ({ page }) => {
  const text = "# A woodland light\n\nThe lamp glowed gently.\n";
  const pack = {
    format: "bedtime-tales-library-v1",
    tales: [{ taleTypeId: "woodland-lantern-ferry", taleTypeLabel: "Woodland", heroName: "Nim",
      ageBand: "6-8", length: "medium", title: "A woodland light", text }],
  };
  const file = { name: "stories.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(pack)) };
  await page.goto("/library/");
  await page.getByLabel("Import stories").setInputFiles(file);
  await expect(page.getByRole("status").filter({hasText:"1 story imported"})).toBeVisible();
  await page.getByRole("button", {name: "Read", exact: true}).click();
  await expect(page.getByTestId("story-title")).toHaveText("A woodland light");
  await expect(page.getByTestId("story-body")).toHaveText("The lamp glowed gently.");
  await page.getByRole("button", {name: "Back to library"}).click();
  await page.reload();
  await expect(page.getByRole("heading",{name:"A woodland light"})).toBeVisible();
  await page.getByLabel("Import stories").setInputFiles(file);
  await expect(page.getByRole("status").filter({hasText:"0 stories imported. 1 already saved."})).toBeVisible();
  await expect(page.getByRole("button", {name:"Read",exact:true})).toHaveCount(1);
});
