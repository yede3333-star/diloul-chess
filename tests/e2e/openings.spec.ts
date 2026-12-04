import { expect, test, type Page } from "@playwright/test";

/** Taps a square of the lesson board (White at the bottom, unless the player has Black). */
async function tap(page: Page, square: string, black = false) {
  const box = (await page.locator(".lesson .dboard").boundingBox())!;
  const file = black ? 7 - (square.charCodeAt(0) - 97) : square.charCodeAt(0) - 97;
  const row = black ? Number(square[1]) - 1 : 8 - Number(square[1]);
  await page.mouse.click(box.x + ((file + 0.5) * box.width) / 8, box.y + ((row + 0.5) * box.height) / 8);
}

async function move(page: Page, from: string, to: string, black = false) {
  await tap(page, from, black);
  await tap(page, to, black);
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

test("a learned line comes back for review a few days later (FSRS), played from the first move", async ({ page }) => {
  const day0 = new Date("2026-12-01T09:00:00Z");
  await page.clock.install({ time: day0 });
  await page.goto("/ar/onboarding");
  await page.getByRole("button", { name: "التالي" }).click();
  await page.getByRole("radio", { name: /حوالي 1200/ }).click();
  await page.getByRole("button", { name: "التالي" }).click();
  await page.locator("#lichess").fill("tester_2");
  await page.getByRole("button", { name: "ابدأ التعلّم" }).click();
  await page.waitForURL("**/ar/learn/**");

  const lesson = page.locator(".lesson");
  const at = async (...phases: string[]) => {
    await page.waitForTimeout(900);
    await expect(page.locator(phases.map((p) => `.lesson[data-phase="${p}"]`).join(", "))).toBeVisible({ timeout: 8000 });
  };
  const playLine = async () => {
    for (const [from, to] of [["d2", "d4"], ["c1", "f4"], ["e2", "e3"]] as const) {
      await at("move");
      await move(page, from, to);
      await at("move", "read", "gate", "end");
      if (await page.locator('.lesson[data-phase="read"]').isVisible()) await lesson.getByRole("button", { name: "متابعة" }).click();
    }
  };

  // Day 0: the first lesson (arrow pass, then a clean pass from memory).
  await page.goto("/ar/openings/london/start-1-l1");
  for (const label of ["التالي", "التالي", "ابدأ"]) await lesson.getByRole("button", { name: label }).click();
  await playLine();
  await at("gate");
  await lesson.getByRole("button", { name: "ابدأ" }).click();
  await playLine();
  await at("gate");
  await lesson.getByRole("button", { name: "متابعة" }).click();
  await expect(lesson.getByRole("heading", { name: "أحسنت! أنهيت الدرس" })).toBeVisible();

  // Nothing to review on the same day.
  await page.goto("/ar/openings/london");
  await expect(page.locator("a:visible", { hasText: /^راجع/ })).toHaveCount(0);

  // Five days later: the three positions are due; a review node and button appear.
  await page.clock.setSystemTime(new Date(day0.getTime() + 5 * 86_400_000));
  await page.reload();
  const cta = page.locator("a:visible", { hasText: "راجع (3)" });
  await expect(cta).toBeVisible();
  await cta.click();
  await page.waitForURL("**/ar/openings/london/review");
  await at("gate");
  await expect(lesson.getByText("الخط 1 من 1").first()).toBeVisible();
  await lesson.getByRole("button", { name: "ابدأ" }).click();
  await playLine();
  await expect(lesson.getByRole("heading", { name: "أحسنت! أنهيت المراجعة" })).toBeVisible();
  await expect(lesson.getByText("راجعت 3 مواقف").first()).toBeVisible();

  // Reviewed: nothing due any more.
  await page.goto("/ar/openings/london");
  await expect(page.locator("a:visible", { hasText: /^راجع/ })).toHaveCount(0);
});

test('"this is easy for me": passing the first section\'s test opens the next one', async ({ page }) => {
  await page.goto("/ar/onboarding");
  await page.getByRole("button", { name: "التالي" }).click();
  await page.getByRole("radio", { name: /حوالي 1200/ }).click();
  await page.getByRole("button", { name: "التالي" }).click();
  await page.locator("#lichess").fill("tester_4");
  await page.getByRole("button", { name: "ابدأ التعلّم" }).click();
  await page.waitForURL("**/ar/learn/**");

  await page.goto("/ar/openings/london");
  await page.locator('a:visible[href="/ar/openings/london/test-start-1"]').click();
  await page.waitForURL("**/openings/london/test-start-1");
  const lesson = page.locator(".lesson");
  await expect(lesson.getByText("اختبار سريع").first()).toBeVisible();
  await lesson.getByRole("button", { name: "ابدأ" }).click();
  // The six positions of the first section, in order.
  for (const [from, to] of [["d2", "d4"], ["c1", "f4"], ["e2", "e3"], ["g1", "f3"], ["c2", "c3"], ["b1", "d2"]] as const) {
    await page.waitForTimeout(900);
    await expect(page.locator('.lesson[data-phase="move"]')).toBeVisible();
    await move(page, from, to);
  }
  await expect(lesson.getByRole("heading", { name: "نجحت في الاختبار!" })).toBeVisible();
  await expect(lesson.getByText("6 من 6 صحيحة")).toBeVisible();
  await lesson.getByRole("button", { name: "العودة إلى الافتتاح" }).click();
  await page.waitForURL("**/ar/openings/london");
  await expect(page.locator("a:visible", { hasText: "تابع" })).toHaveAttribute("href", "/ar/openings/london/novice-1-l1");
});

test("after a section: its lines can be viewed and practised, and its spar opens", async ({ page }) => {
  await page.goto("/ar/onboarding");
  await page.getByRole("button", { name: "التالي" }).click();
  await page.getByRole("radio", { name: /حوالي 1200/ }).click();
  await page.getByRole("button", { name: "التالي" }).click();
  await page.locator("#lichess").fill("tester_5");
  await page.getByRole("button", { name: "ابدأ التعلّم" }).click();
  await page.waitForURL("**/ar/learn/**");

  // Pass the first section's test (quickest way to "learn" it).
  await page.goto("/ar/openings/london/test-start-1");
  const lesson = page.locator(".lesson");
  await lesson.getByRole("button", { name: "ابدأ" }).click();
  for (const [from, to] of [["d2", "d4"], ["c1", "f4"], ["e2", "e3"], ["g1", "f3"], ["c2", "c3"], ["b1", "d2"]] as const) {
    await page.waitForTimeout(900);
    await expect(page.locator('.lesson[data-phase="move"]')).toBeVisible();
    await move(page, from, to);
  }
  await expect(lesson.getByRole("heading", { name: "نجحت في الاختبار!" })).toBeVisible();

  // Lines tab: the main line is learned; its viewer steps through the moves.
  await page.goto("/ar/openings/london/lines");
  const card = page.locator("a:visible", { hasText: "الخط الرئيسي" });
  await expect(card).toContainText("تعلّمته");
  await card.click();
  await page.waitForURL("**/openings/london/lines/0");
  await page.getByRole("button", { name: "البداية" }).click();
  await expect(page.getByText("موقف البداية")).toBeVisible();
  await page.getByRole("button", { name: "التالية" }).click();
  await expect(page.locator("a:visible", { hasText: "تدرّب على هذا الخط" })).toHaveAttribute("href", "/ar/openings/london/line-0");

  // Spar tab: the first spar is open and starts with its first round.
  await page.goto("/ar/openings/london/spar");
  await page.locator('a:visible[href="/ar/openings/london/spar-start-1"]').first().click();
  await page.waitForURL("**/openings/london/spar-start-1");
  await expect(lesson.getByText("الجولة 1 من", { exact: false }).first()).toBeVisible();
});

test("every opening of phase 1 opens, and a Black lesson starts with White's move on a flipped board", async ({ page }) => {
  await page.goto("/ar/onboarding");
  await page.getByRole("button", { name: "التالي" }).click();
  await page.getByRole("radio", { name: /حوالي 1200/ }).click();
  await page.getByRole("button", { name: "التالي" }).click();
  await page.locator("#lichess").fill("tester_6");
  await page.getByRole("button", { name: "ابدأ التعلّم" }).click();
  await page.waitForURL("**/ar/learn/**");

  for (const id of ["london", "queens-gambit", "italian", "caro-kann", "slav", "sicilian-najdorf"]) {
    await page.goto(`/ar/openings/${id}`);
    await expect(page.locator("a:visible", { hasText: "ابدأ الدرس الأول" })).toHaveAttribute("href", `/ar/openings/${id}/start-1-l1`);
  }

  await page.goto("/ar/openings/caro-kann/start-1-l1");
  const lesson = page.locator(".lesson");
  const at = async (...phases: string[]) => {
    await page.waitForTimeout(900);
    await expect(page.locator(phases.map((p) => `.lesson[data-phase="${p}"]`).join(", "))).toBeVisible({ timeout: 8000 });
  };
  const playLine = async () => {
    for (const [from, to] of [["c7", "c6"], ["d7", "d5"], ["c8", "f5"]] as const) {
      await at("move");
      await move(page, from, to, true);
      await at("move", "read", "gate");
      if (await page.locator('.lesson[data-phase="read"]').isVisible()) await lesson.getByRole("button", { name: "متابعة" }).click();
    }
  };
  for (const label of ["التالي", "التالي", "ابدأ"]) await lesson.getByRole("button", { name: label }).click();
  // White's first move plays by itself; the coach explains the answer.
  await at("move");
  await expect(lesson.getByText("الأبيض بدأ بـ").first()).toBeVisible();
  await playLine();
  await at("gate");
  await lesson.getByRole("button", { name: "ابدأ" }).click();
  await playLine();
  await at("gate");
  await expect(lesson.getByText("جولة بلا خطأ!")).toBeVisible();
  await lesson.getByRole("button", { name: "متابعة" }).click();
  await expect(lesson.getByRole("heading", { name: "أحسنت! أنهيت الدرس" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
