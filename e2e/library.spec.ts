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

test("imports one hundred stories in one file while retaining a full legacy library", async ({ page }) => {
  const draft = { taleTypeId: "cinderella", taleTypeLabel: "Cinderella", heroName: "Ada",
    ageBand: "6-8", length: "medium" };
  const existing = Array.from({length:50}, (_,i) => ({...draft,id:"old-"+i,createdAt:1,
    title:"Old "+i,text:"# Old "+i+"\n\nExisting story."}));
  const tales = Array.from({length:100}, (_,i)=>({...draft,title:"New "+i,
    text:"# New "+i+"\n\nA gentle new story."}));
  await page.addInitScript((initial) => {
    if (!localStorage.getItem("btg:library:v1")) localStorage.setItem("btg:library:v1",JSON.stringify(initial));
  },existing);
  await page.goto("/library/");
  await expect(page.getByRole("button",{name:"Read",exact:true})).toHaveCount(50);
  const file = {name:"hundred.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({format:"bedtime-tales-library-v1",tales}))};
  await page.getByLabel("Import stories").setInputFiles(file);
  await expect(page.getByRole("status").filter({hasText:"100 stories imported"})).toBeVisible();
  await expect(page.getByRole("button",{name:"Read",exact:true})).toHaveCount(150);
  await page.reload();
  await expect(page.getByRole("button",{name:"Read",exact:true})).toHaveCount(150);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("btg:library:v1")!).slice(100))).toEqual(existing);
  await page.getByLabel("Import stories").setInputFiles(file);
  await expect(page.getByRole("status").filter({hasText:"0 stories imported. 100 already saved."})).toBeVisible();
  await expect(page.getByRole("button",{name:"Read",exact:true})).toHaveCount(150);
});
