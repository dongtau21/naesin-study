import { expect, type Locator, type Page, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("splash-shown", "1"));
  await page.goto("/dev/screens?s=home-empty");
  await page.locator("h1").first().waitFor();
  await page.waitForLoadState("networkidle");
});

async function holdOn(page: Page, target: Locator) {
  const box = (await target.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  return box;
}

// Every tap must visibly answer while the finger is down, and let go when the finger slides away.
test("the main button sinks into its shadow while pressed", async ({ page }, info) => {
  const button = page.getByRole("link", { name: "시험 등록하기" });
  const box = await holdOn(page, button);
  await expect(button).toHaveAttribute("data-pressed", "");
  await page.waitForTimeout(150);
  await page.screenshot({ path: info.outputPath("pressed.png") });
  expect(await button.evaluate((el) => getComputedStyle(el).transform)).not.toBe("none");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 40);
  await expect(button).not.toHaveAttribute("data-pressed", "");
  await page.mouse.up();
});

test("a tab shrinks while pressed", async ({ page }) => {
  const tab = page.getByRole("link", { name: "카드" });
  await holdOn(page, tab);
  await expect(tab).toHaveAttribute("data-pressed", "");
  await page.mouse.up();
});
