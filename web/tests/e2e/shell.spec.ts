import { expect, test } from "@playwright/test";

// The launch splash would cover the screen for 1.2s; checks look at the screen underneath.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("splash-shown", "1"));
});

const TAB_SCREENS = ["cards", "notes", "home-empty", "home-exam", "home-path", "home-course", "home-reading", "cards-empty", "notes-empty", "records-empty", "records", "records-fresh", "teacher", "teacher-empty", "error-tab"];
const TODAY_SCREENS = ["today-intro", "today-lever", "prepare", "prepare-done", "lesson-ox", "lesson-choice", "lesson-blank", "lesson-essay", "lesson-right", "lesson-wrong", "streak-kept", "streak-complete"];
const MATERIAL_SCREENS = ["materials-new", "material-reading", "material-done", "library"];
const SETUP_SCREENS = ["setup-buddy", "setup-buddy-picked", "setup-privacy", "setup-group", "setup-group-first", "setup-key", "setup-schedule", "setup-schedule-result", "setup-exam", "setup-exam-shared", "setup-subjects", "setup-level", "setup-done"];
// Long by nature: these may scroll inside .app-scroll (never the document).
const MAY_SCROLL = ["admin", "people", "records", "lesson-essay", "lesson-right", "lesson-wrong", "home-path", "home-course", "today-intro", "today-lever", "settings", "setup-privacy", "setup-schedule-result", "material-done", "library"];
const SCREENS = [...TAB_SCREENS, ...TODAY_SCREENS, ...SETUP_SCREENS, ...MATERIAL_SCREENS, "settings", "people", "admin", "error", "loading", "offline", "not-found", "setup"];

for (const name of SCREENS) {
  test(`${name} fits the screen`, async ({ page }, info) => {
    await page.goto(`/dev/screens?s=${name}`);
    await page.evaluate(() => document.fonts.ready);
    await page.getByTestId("splash").waitFor({ state: "detached" }).catch(() => {});
    if (name !== "loading") await page.locator("h1").first().waitFor();
    if (name === "loading") await page.getByRole("status", { name: "불러오는 중" }).waitFor();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    // The document itself never scrolls; long screens scroll inside .app-scroll.
    const bodyScrolls = await page.evaluate(() => {
      window.scrollTo(0, 200);
      return window.scrollY;
    });
    expect(bodyScrolls).toBe(0);
    // Screens that fit must not be draggable up under the status bar.
    if (!MAY_SCROLL.includes(name)) {
      const docExtra = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      expect(docExtra).toBeLessThanOrEqual(0);
      const scrollExtra = await page.evaluate(() => {
        const el = document.querySelector(".app-scroll")!;
        return el.scrollHeight - el.clientHeight;
      });
      expect(scrollExtra).toBeLessThanOrEqual(0);
      const appH = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--app-h"));
      expect(appH).toBe(`${page.viewportSize()!.height}px`);
    }

    const h1 = page.locator("h1").first();
    // question text (lesson h1) may run longer than a heading
    if ((await h1.count()) && !name.startsWith("lesson-")) {
      const lines = await h1.evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
      expect(lines).toBeLessThanOrEqual(2);
    }

    const action = page.locator("main a, main button, section a, section button").filter({ hasText: /\S/ }).last();
    if (await action.count()) await expect(action).toBeInViewport({ ratio: 1 });

    if (TAB_SCREENS.includes(name)) {
      const bar = await page.getByRole("navigation", { name: "탭" }).boundingBox();
      const vh = page.viewportSize()!.height;
      expect(bar && Math.round(bar.y + bar.height)).toBe(vh);
      // The screen's main button must sit fully above the tab bar, never under it.
      const btn = (await action.count()) ? await action.boundingBox() : null;
      if (btn && bar) expect(btn.y + btn.height).toBeLessThanOrEqual(bar.y);
    }

    await page.screenshot({ path: `tests/e2e/__screens__/${info.project.name}-${name}.png` });
  });
}
