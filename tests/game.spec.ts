import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function startTraining(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: /Начать тренировку/ }).click();
  await expect(page.locator("#menu")).toBeHidden();
  await expect(page.locator("#battle")).toBeFocused();
}

test("castle health panels balance the top bar around the clock at every breakpoint", async ({
  page,
}) => {
  await page.goto("/");

  for (const width of [1440, 1000, 701, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const layout = await page.evaluate(() => {
      const bounds = (selector: string) => {
        const { x, width: elementWidth } = document
          .querySelector(selector)!
          .getBoundingClientRect();
        return { x, width: elementWidth };
      };
      const topbar = bounds(".topbar");
      const clock = bounds(".round-clock");
      const left = bounds(".castle-status--left");
      const right = bounds(".castle-status--right");

      return {
        clockCenterDelta: Math.abs(clock.x + clock.width / 2 - (topbar.x + topbar.width / 2)),
        statusWidthDelta: Math.abs(left.width - right.width),
      };
    });

    expect(layout.clockCenterDelta).toBeLessThanOrEqual(1);
    expect(layout.statusWidthDelta).toBeLessThanOrEqual(1);
  }
});

test("holding Space mines gold only once until the key is released", async ({ page }) => {
  await startTraining(page);

  await page.keyboard.down("Space");
  await page.keyboard.down("Space");
  await page.keyboard.up("Space");

  await expect(page.locator("#clicks")).toHaveText("1");
});

test("keyboard mining, firing and an economy purchase change authoritative player state", async ({
  page,
}) => {
  await startTraining(page);

  for (let click = 0; click < 12; click += 1) await page.keyboard.press("Space");
  await expect(page.locator("#clicks")).toHaveText("12");
  await page.keyboard.press("Enter");
  await expect(page.locator("#shots")).toHaveText("1");
  await page.locator('[data-upgrade="economy"]').click();

  await expect(page.locator('[data-level="economy"]')).toHaveText("1 / 5");
  await expect(page.locator("#click-gain")).toHaveText("+3");
});

test("a green roulette bet spins to zero and pays out", async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await startTraining(page);

  await page.locator('[data-roulette="green"]').click();

  await expect(page.locator("#gold")).toHaveText("440");
  await expect(page.locator("#roulette-result")).toHaveText(
    "Выпало 0 (зелёное) — выигрыш 360 золота",
    { timeout: 8_000 },
  );
  await expect(page.locator("#roulette-notice")).toHaveText(
    "Вы выиграли +350 золота (выплата 360)",
  );
  await expect(page.locator('[data-roulette="red"]')).toBeDisabled();
});

test("the castle slot machine visibly spins and awards the diamond jackpot", async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.01;
  });
  await startTraining(page);

  const spin = page.locator("#slot-spin");
  await expect(spin).toBeEnabled();
  await spin.click();
  await expect(spin).toBeDisabled();
  await expect(page.locator("#slots-status")).toContainText("крутится");
  await expect(page.locator("#slots-result")).toHaveText(
    "Вы: 💎 💎 💎 — выплата 1000 золота (чистыми +990)",
    { timeout: 8_000 },
  );
  await expect
    .poll(async () => Number(await page.locator("#gold").textContent()))
    .toBeGreaterThanOrEqual(1080);
});

test("sorting stones into their matching bags awards gold", async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await startTraining(page);
  await page.locator('[data-minigame-start="sorting"]').click();
  await expect(page.locator("#minigame")).toBeVisible();
  await expect(page.locator("[data-minigame-stone]")).toHaveCount(10);
  await expect(page.locator("[data-minigame-bag]")).toHaveCount(4);
  await expect(page.locator('[data-minigame-start="memory"]')).toBeDisabled();
  const startingGold = Number(await page.locator("#gold").textContent());

  for (let index = 0; index < 10; index += 1) {
    const stone = page.locator("[data-minigame-stone]").nth(index);
    const classes = (await stone.getAttribute("class")) ?? "";
    const color = ["red", "blue", "green", "yellow"].find((item) =>
      classes.includes(`minigame-color--${item}`),
    );
    expect(color).toBeDefined();
    await stone.click();
    await page.locator(`[data-minigame-bag="${color}"]`).click();
  }

  await expect(page.locator("#minigame-feedback")).toHaveText("Правильно разложено: 10 из 10.");
  await expect(page.locator("#minigame-content .minigame-reward strong")).toHaveText("+100");
  await expect
    .poll(async () => Number(await page.locator("#gold").textContent()))
    .toBeGreaterThanOrEqual(startingGold + 100);
});

test("reaction game pays out when the player reacts to the signal", async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await startTraining(page);
  await page.locator('[data-minigame-start="reaction"]').click();

  const signal = page.locator(".reaction-button--ready");
  await expect(signal).toBeVisible({ timeout: 5_000 });
  await signal.click();

  await expect(page.locator("#minigame-content .minigame-reward strong")).toHaveText(
    /^\+(25|40|60|80|100)$/,
  );
  await expect(page.locator("#minigame-feedback")).toContainText("Время реакции:");
});

test("memory game accepts the five-color sequence and awards gold", async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await startTraining(page);
  await page.locator('[data-minigame-start="memory"]').click();
  await expect(page.locator("[data-minigame-memory]")).toHaveCount(4, { timeout: 5_000 });

  for (let index = 0; index < 5; index += 1)
    await page.locator('[data-minigame-memory="red"]').click();

  await expect(page.locator("#minigame-feedback")).toHaveText("Совпадений: 5 из 5.");
  await expect(page.locator("#minigame-content .minigame-reward strong")).toHaveText("+100");
});

test("roulette controls stay within the viewport on desktop, tablet, and mobile", async ({
  page,
}) => {
  await page.goto("/");

  for (const width of [1440, 1000, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const layout = await page.locator(".roulette-panel").evaluate((panel) => {
      const bounds = panel.getBoundingClientRect();
      const bets = panel.querySelector(".roulette-bets")!;
      const minigames = document.querySelector<HTMLElement>(".minigames-panel")!;
      return {
        left: bounds.left,
        right: bounds.right,
        viewport: window.innerWidth,
        betsWidth: bets.clientWidth,
        betsScrollWidth: bets.scrollWidth,
        minigamesWidth: minigames.clientWidth,
        minigamesScrollWidth: minigames.scrollWidth,
      };
    });

    expect(layout.left).toBeGreaterThanOrEqual(0);
    expect(layout.right).toBeLessThanOrEqual(layout.viewport);
    expect(layout.betsScrollWidth).toBeLessThanOrEqual(layout.betsWidth);
    expect(layout.minigamesScrollWidth).toBeLessThanOrEqual(layout.minigamesWidth);
  }
});

test("the slot machine payout and lever controls fit desktop and mobile layouts", async ({
  page,
}) => {
  await page.goto("/");

  for (const width of [1440, 1000, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const layout = await page.locator(".slots-panel").evaluate((panel) => {
      const bounds = panel.getBoundingClientRect();
      const prizes = panel.querySelector<HTMLElement>(".slots-prizes")!;
      return {
        left: bounds.left,
        right: bounds.right,
        viewport: window.innerWidth,
        prizesWidth: prizes.clientWidth,
        prizesScrollWidth: prizes.scrollWidth,
        leverWidth: panel.querySelector<HTMLElement>("#slot-spin")!.clientWidth,
      };
    });

    expect(layout.left).toBeGreaterThanOrEqual(0);
    expect(layout.right).toBeLessThanOrEqual(layout.viewport);
    expect(layout.prizesScrollWidth).toBeLessThanOrEqual(layout.prizesWidth);
    expect(layout.leverWidth).toBeGreaterThan(0);
  }
});

test("an unlocked fire pot damages the enemy core through the outer wall", async ({ page }) => {
  await startTraining(page);

  for (let click = 0; click < 100; click += 1) await page.keyboard.press("Space");
  await page.keyboard.press("2");
  await page.keyboard.press("Enter");

  await expect(page.locator('[data-weapon="fire"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#right-hp")).toHaveText("696 / 720", { timeout: 12_000 });
});

test("guest commands reach the host over a real WebRTC data channel", async ({ context }) => {
  const host = await context.newPage();
  const guest = await context.newPage();
  await host.goto("/");
  await guest.goto("/");

  await host.locator('[data-action="host"]').click();
  await host.locator('[data-action="create-offer"]').click();
  await expect(host.locator("#offer-output")).toHaveValue(/.{100,}/, { timeout: 15_000 });
  await guest.locator('[data-action="join"]').click();
  await guest.locator("#offer-input").fill(await host.locator("#offer-output").inputValue());
  await guest.locator('[data-action="accept-offer"]').click();
  await expect(guest.locator("#answer-output")).toHaveValue(/.{100,}/, { timeout: 15_000 });
  await host.locator("#answer-input").fill(await guest.locator("#answer-output").inputValue());
  await host.locator('[data-action="accept-answer"]').click();
  await expect(host.locator("#menu")).toBeHidden({ timeout: 15_000 });
  await expect(guest.locator("#menu")).toBeHidden({ timeout: 15_000 });

  for (let click = 0; click < 6; click += 1) await guest.keyboard.press("Space");
  await guest.keyboard.press("Enter");

  await expect(guest.locator("#clicks")).toHaveText("6");
  await expect(guest.locator("#shots")).toHaveText("1");

  await guest.locator('[data-roulette="red"]').click();
  await expect(host.locator("#roulette-notice")).toHaveText(/Соперник поставил 10 золота/);
  await expect(guest.locator("#roulette-notice")).toHaveText(/Вы поставили 10 золота/);
  await expect(host.locator("#roulette-result")).toHaveText(/Выпало \d+/, { timeout: 8_000 });
  await expect(guest.locator("#roulette-result")).toHaveText(/Выпало \d+/, { timeout: 8_000 });
  expect(await guest.locator("#roulette-result").textContent()).toBe(
    await host.locator("#roulette-result").textContent(),
  );
  await expect(host.locator("#roulette-notice")).toHaveText(/Соперник (выиграл|проиграл)/);
  await expect(guest.locator("#roulette-notice")).toHaveText(/Вы (выиграли|проиграли)/);

  await guest.locator('[data-minigame-start="sorting"]').click();
  await expect(guest.locator("[data-minigame-stone]")).toHaveCount(10);
  for (let index = 0; index < 10; index += 1) {
    const stone = guest.locator("[data-minigame-stone]").nth(index);
    const classes = (await stone.getAttribute("class")) ?? "";
    const color = ["red", "blue", "green", "yellow"].find((item) =>
      classes.includes(`minigame-color--${item}`),
    );
    expect(color).toBeDefined();
    await stone.click();
    await guest.locator(`[data-minigame-bag="${color}"]`).click();
  }
  await expect(host.locator("#battle-event")).toContainText("Правый игрок заработал");

  await guest.locator('[data-action="minigame-close"]').click();
  await guest.locator("#slot-spin").click();
  await expect(guest.locator("#slots-result")).toHaveText(/Вы: .+ — (выплата|ставка)/, {
    timeout: 8_000,
  });
  await expect(host.locator("#slots-result")).toHaveText(/Соперник: .+ — (выплата|ставка)/, {
    timeout: 8_000,
  });
});

test("an invitation can be pasted after copying without the Clipboard API", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
  });
  await page.goto("/");
  await page.locator('[data-action="host"]').click();
  await page.locator('[data-action="create-offer"]').click();
  await expect(page.locator("#offer-output")).toHaveValue(/.{100,}/, { timeout: 15_000 });
  const invitation = await page.locator("#offer-output").inputValue();

  await page.locator('[data-action="copy-offer"]').click();
  await page.locator("#answer-input").focus();
  await page.keyboard.press("Control+v");

  await expect(page.locator("#answer-input")).toHaveValue(invitation);
});

test("an invalid invitation leaves the player in the lobby with an error state", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator('[data-action="join"]').click();
  await page.locator("#offer-input").fill("not-a-valid-invitation");
  await page.locator('[data-action="accept-offer"]').click();

  await expect(page.locator("#network-status")).toHaveClass("network-status error");
  await expect(page.locator("#menu")).toBeVisible();
  await expect(page.locator("#connection-pane")).toBeVisible();
});
