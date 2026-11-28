import { expect, test, type Page } from "@playwright/test";

/** Taps a square of the lesson board (White at the bottom). */
async function tap(page: Page, square: string) {
  const box = (await page.locator(".lesson .dboard").boundingBox())!;
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  await page.mouse.click(box.x + ((file + 0.5) * box.width) / 8, box.y + ((7 - rank + 0.5) * box.height) / 8);
}

async function move(page: Page, from: string, to: string) {
  await tap(page, from);
  await tap(page, to);
}

test("guest learns the first London segment: arrow first, then from memory until a clean pass", async ({ page }) => {
  await page.goto("/ar/onboarding");
  await page.getByRole("button", { name: "التالي" }).click();
  await page.getByRole("radio", { name: /حوالي 1200/ }).click();
  await page.getByRole("button", { name: "التالي" }).click();
  await page.locator("#lichess").fill("tester_1");
  await page.getByRole("button", { name: "ابدأ التعلّم" }).click();
  await page.waitForURL("**/ar/learn/**");

  await page.goto("/ar/learn/openings");
  await page.locator("a:visible", { hasText: "نظام لندن" }).first().click();
  await page.waitForURL("**/ar/openings/london");
  await page.locator("a:visible", { hasText: "ابدأ الدرس الأول" }).click();
  await page.waitForURL("**/ar/openings/london/start-1-l1");

  const lesson = page.locator(".lesson");
  // The state settles after each move (the opponent answers after a short pause).
  const at = async (...phases: string[]) => {
    await page.waitForTimeout(900);
    await expect(page.locator(phases.map((p) => `.lesson[data-phase="${p}"]`).join(", "))).toBeVisible({ timeout: 8000 });
  };
  const line: [string, string][] = [
    ["d2", "d4"],
    ["c1", "f4"],
    ["e2", "e3"],
  ];
  const playLine = async () => {
    for (const [from, to] of line) {
      await at("move");
      await move(page, from, to);
      await at("move", "read", "gate");
      if (await page.locator('.lesson[data-phase="read"]').isVisible()) await lesson.getByRole("button", { name: "متابعة" }).click();
    }
  };

  // Three intro slides, then the first pass: new moves shown by the arrow, the player moves every piece.
  for (const label of ["التالي", "التالي", "ابدأ"]) await lesson.getByRole("button", { name: label }).click();
  await at("move");
  await expect(lesson.getByText("دورك: العب النقلة المشار إليها")).toBeVisible();
  await playLine();

  // Then again from the first move, from memory, until a pass without mistakes.
  await at("gate");
  await expect(lesson.getByText("مرة أخرى من الذاكرة")).toBeVisible();
  await lesson.getByRole("button", { name: "ابدأ" }).click();
  await at("move");
  // A good move that is not this line's: said kindly, not a mistake.
  await move(page, "d2", "d4");
  await at("move");
  await move(page, "g1", "f3");
  await expect(lesson.getByText("نقلة جيدة")).toBeVisible();
  await at("move"); // the knight slides back
  await move(page, "c1", "f4");
  await at("move");
  await move(page, "e2", "e3");
  await at("gate");
  await expect(lesson.getByText("جولة بلا خطأ!")).toBeVisible();
  await lesson.getByRole("button", { name: "متابعة" }).click();

  await expect(lesson.getByRole("heading", { name: "أحسنت! أنهيت الدرس" })).toBeVisible();
  await expect(lesson.getByText("بلا أخطاء")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

  // Saved on this device: the path continues with the next segment of the same line.
  await lesson.getByRole("button", { name: "متابعة" }).click();
  await page.waitForURL("**/ar/openings/london/start-1-l2");
  await page.goto("/ar/openings/london");
  await expect(page.locator("a:visible", { hasText: "تابع" })).toHaveAttribute("href", "/ar/openings/london/start-1-l2");
});
