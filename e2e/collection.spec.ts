import { expect, test } from "@playwright/test";

test("all 110 published stories can be opened without importing; saved library is separate", async ({ page }) => {
  const existing = [{id:"existing",createdAt:1,taleTypeId:"cinderella",taleTypeLabel:"Cinderella",heroName:"Ada",ageBand:"6-8",length:"medium",title:"Existing",text:"# Existing\n\nA story."}];
  await page.addInitScript((value) => {
    if (!localStorage.getItem("btg:library:v1")) localStorage.setItem("btg:library:v1",JSON.stringify(value));
  }, existing);
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  await page.getByRole("link",{name:/ready-to-read stories/i}).click();
  await expect(page.getByRole("heading",{name:"Ready-to-read stories"})).toBeVisible();
  await expect(page.getByTestId(/^collection-read-/)).toHaveCount(110);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByLabel("Choose a story type").selectOption("woodland-lantern-ferry");
  await expect(page.getByTestId(/^collection-read-/)).toHaveCount(11);
  await page.getByTestId("collection-read-woodland-lantern-ferry-1").click();
  await expect(page.getByTestId("story-title")).toHaveText("Nim and the lantern at the ferry");
  await expect(page.getByTestId("story-body")).not.toBeEmpty();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("btg:library:v1")!))).toEqual(existing);
  await page.getByRole("button",{name:"Save to My Library"}).click();
  await expect(page.getByRole("status").filter({hasText:"Saved to My Library."})).toBeVisible();
  await page.getByRole("button",{name:"Save to My Library"}).click();
  await expect(page.getByRole("status").filter({hasText:"Already in My Library."})).toBeVisible();
  await page.getByRole("button",{name:/Back to stories/}).click();
  await expect(page.getByTestId(/^collection-read-/)).toHaveCount(11);
  await page.getByRole("link",{name:"My Library"}).click();
  await expect(page.getByTestId(/^read-/)).toHaveCount(2);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("btg:library:v1")!)[1])).toEqual(existing[0]);
  await page.getByRole("link",{name:/ready-to-read stories/i}).click();
  await expect(page.getByTestId(/^collection-read-/)).toHaveCount(110);
});


test("opening a story far down the collection starts at its title", async ({ page }) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto("/collection/");
  const lastStory = page.getByTestId(/^collection-read-/).last();
  await lastStory.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
  await lastStory.click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(1);
  await expect(page.getByTestId("story-title")).toBeInViewport();
  await expect(page.getByRole("button",{name:/Back to stories/})).toBeInViewport();
});
