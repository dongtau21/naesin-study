import { expect, test } from "@playwright/test";

// The launch splash would cover the screen for 1.2s; checks look at the screen underneath.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("splash-shown", "1"));
});

const screens = [
  { name: "login", path: "/login" },
  { name: "login-error", path: "/login?error=1" },
];

for (const s of screens) {
  test(`${s.name} fits the screen`, async ({ page }, info) => {
    await page.goto(s.path);
    await page.evaluate(() => document.fonts.ready);
    await page.getByTestId("splash").waitFor({ state: "detached" }).catch(() => {});
    await page.locator("h1").first().waitFor();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    const title = page.getByRole("heading", { level: 1 });
    const lines = await title.evaluate((el) => {
      const lh = parseFloat(getComputedStyle(el).lineHeight);
      return Math.round(el.getBoundingClientRect().height / lh);
    });
    expect(lines).toBe(2);

    const button = page.getByRole("button", { name: /구글로 계속하기|다시 시도/ });
    await expect(button).toBeInViewport({ ratio: 1 });

    await page.screenshot({ path: `tests/e2e/__screens__/${info.project.name}-${s.name}.png` });
  });
}
