import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { CONSTRUCTION, WORLD } from "../src/config";

async function clickBuildCell(
  page: Page,
  column: number,
  row = 0,
  side: "left" | "right" = "left",
): Promise<void> {
  const canvas = page.locator("#battle");
  await canvas.scrollIntoViewIfNeeded();
  const size = await canvas.boundingBox();
  if (!size) throw new Error("Battlefield is hidden");
  const scale = Math.min(size.width / WORLD.width, size.height / WORLD.height);
  const localX = CONSTRUCTION.x + (column + 0.5) * CONSTRUCTION.cellWidth;
  await canvas.click({
    position: {
      x:
        (size.width - WORLD.width * scale) / 2 +
        (side === "left" ? localX : WORLD.width - localX) * scale,
      y:
        (size.height - WORLD.height * scale) / 2 +
        (WORLD.ground - (row + 0.5) * CONSTRUCTION.cellHeight) * scale,
    },
  });
}

async function placeSmallCore(page: Page): Promise<void> {
  await page.locator('[data-ziggurat="small"]').click();
  await page.keyboard.press("Enter");
}

async function startTraining(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: /Начать тренировку/ }).click();
  await expect(page.locator("#menu")).toBeHidden();
  await placeSmallCore(page);
  await page.locator('[data-action="ready"]').click();
  await expect(page.locator("#build-deck")).toBeHidden();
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

test("construction palette spends and refunds the budget before starting the round", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Начать тренировку/ }).click();
  await page.locator('[data-block="wood"]').click();
  await clickBuildCell(page, 19, 20);
  await expect(page.locator("#build-gold")).toHaveText("800");
  await clickBuildCell(page, 20, 19);
  await expect(page.locator("#build-gold")).toHaveText("800");
  await clickBuildCell(page, 19, 19);
  await expect(page.locator("#build-gold")).toHaveText("784");
  await page.keyboard.press("Delete");
  await expect(page.locator("#build-gold")).toHaveText("800");

  await page.locator('[data-ziggurat="large"]').click();
  await expect(page.locator("#build-gold")).toHaveText("800");
  await clickBuildCell(page, 5);
  await expect(page.locator("#build-gold")).toHaveText("500");
  await expect(page.locator("#left-hp")).toHaveText("900 / 900");

  await clickBuildCell(page, 8);
  await expect(page.locator("#build-gold")).toHaveText("500");
  await page.keyboard.press("1");
  await clickBuildCell(page, 5);
  await expect(page.locator("#build-gold")).toHaveText("484");
  await page.keyboard.press("Delete");
  await expect(page.locator("#build-gold")).toHaveText("500");

  await page.locator('[data-ziggurat="small"]').focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(page.locator("#build-gold")).toHaveText("710");
  await page.locator('[data-action="ready"]').click();
  await expect(page.locator("#build-deck")).toBeHidden();
  await expect(page.locator("#command-deck")).toBeVisible();
});

test("holding Space mines gold only once until the key is released", async ({ page }) => {
  await startTraining(page);

  await page.keyboard.down("Space");
  await page.keyboard.down("Space");
  await page.keyboard.up("Space");

  await expect(page.locator("#clicks")).toHaveText("1");
});

test("beam tool joins two blocks and refunds the same pair when removed", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Начать тренировку/ }).click();
  await page.locator('[data-block="wood"]').click();
  await clickBuildCell(page, 3, 3);
  await clickBuildCell(page, 5, 3);
  await expect(page.locator("#build-gold")).toHaveText("768");

  const tool = page.locator('[data-action="beam"]');
  await tool.click();
  await expect(tool).toHaveAttribute("aria-pressed", "true");
  await clickBuildCell(page, 3, 3);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(page.locator("#battle-event")).toHaveText("Балка установлена");
  await expect(page.locator("#build-gold")).toHaveText("744");

  await clickBuildCell(page, 5, 3);
  await clickBuildCell(page, 3, 3);
  await expect(page.locator("#battle-event")).toContainText("Балка снята");
  await expect(page.locator("#build-gold")).toHaveText("768");
});

test("keyboard mining, firing and an economy purchase change authoritative player state", async ({
  page,
}) => {
  await startTraining(page);

  for (let click = 0; click < 12; click += 1) await page.keyboard.press("Space");
  await expect(page.locator("#clicks")).toHaveText("12");
  await page.keyboard.press("Enter");
  await expect(page.locator("#shots")).toHaveText("1");
  await page.locator('[data-upgrade="economy"]').focus();
  await page.keyboard.press("Enter");

  await expect(page.locator('[data-level="economy"]')).toHaveText("1 / 5");
  await expect(page.locator("#click-gain")).toHaveText("+3");
});

test("a green roulette bet spins to zero and pays out", async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await startTraining(page);

  await page.locator('[data-roulette="green"]').click();

  await expect(page.locator("#gold")).toHaveText("500");
  await expect(page.locator("#roulette-result")).toHaveText(
    "Выпало 0 (зелёное) — выигрыш 360 золота",
    { timeout: 8_000 },
  );
  await expect(page.locator('[data-roulette="red"]')).toBeDisabled();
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
      return {
        left: bounds.left,
        right: bounds.right,
        viewport: window.innerWidth,
        betsWidth: bets.clientWidth,
        betsScrollWidth: bets.scrollWidth,
      };
    });

    expect(layout.left).toBeGreaterThanOrEqual(0);
    expect(layout.right).toBeLessThanOrEqual(layout.viewport);
    expect(layout.betsScrollWidth).toBeLessThanOrEqual(layout.betsWidth);
  }
});

test("an unlocked fire pot damages the enemy core through the outer wall", async ({ page }) => {
  await startTraining(page);

  for (let click = 0; click < 100; click += 1) await page.keyboard.press("Space");
  await page.keyboard.press("2");
  await page.keyboard.press("Enter");

  await expect(page.locator('[data-weapon="fire"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#right-hp")).toHaveText("576 / 600", { timeout: 12_000 });
});

async function connectPeers(host: Page, guest: Page): Promise<void> {
  await host.goto("/");
  await guest.goto("/");

  await host.locator('[data-action="host"]').click();
  await host.locator('[data-action="create-room"]').click();
  await expect(host.locator("#room-code-output")).toHaveValue(/^[A-Z2-9]{4}$/, { timeout: 15_000 });
  const roomCode = await host.locator("#room-code-output").inputValue();
  await guest.locator('[data-action="join"]').click();
  await guest.locator("#room-code-input").fill(roomCode.toLowerCase());
  await guest.locator('[data-action="join-room"]').click();
  await expect(host.locator("#menu")).toBeHidden({ timeout: 15_000 });
  await expect(guest.locator("#menu")).toBeHidden({ timeout: 15_000 });
}

test("guest commands reach the host over a real WebRTC data channel", async ({ context }) => {
  const host = await context.newPage();
  const guest = await context.newPage();
  await connectPeers(host, guest);
  await placeSmallCore(host);
  await guest.locator('[data-ziggurat="small"]').click();
  await guest.keyboard.press("ArrowLeft");
  await guest.keyboard.press("Enter");
  await expect(host.locator("#right-hp")).toHaveText("360 / 360");
  await guest.locator('[data-block="wood"]').click();
  await clickBuildCell(guest, 3, 0, "right");
  await clickBuildCell(guest, 5, 0, "right");
  await expect(guest.locator("#build-gold")).toHaveText("678");
  await guest.locator('[data-action="beam"]').click();
  await clickBuildCell(guest, 3, 0, "right");
  await clickBuildCell(guest, 5, 0, "right");
  await expect(host.locator("#battle-event")).toHaveText("Балка установлена");
  await expect(guest.locator("#build-gold")).toHaveText("654");
  await host.locator('[data-action="ready"]').click();
  await guest.locator('[data-action="ready"]').click();
  await expect(host.locator("#build-deck")).toBeHidden();
  await expect(guest.locator("#build-deck")).toBeHidden();

  for (let click = 0; click < 6; click += 1) await guest.keyboard.press("Space");
  await guest.keyboard.press("Enter");

  await expect(guest.locator("#clicks")).toHaveText("6");
  await expect(guest.locator("#shots")).toHaveText("1");

  await guest.locator('[data-roulette="red"]').click();
  await expect(host.locator("#roulette-result")).toHaveText(/Выпало \d+/, { timeout: 8_000 });
  await expect(guest.locator("#roulette-result")).toHaveText(/Выпало \d+/, { timeout: 8_000 });
  expect(await guest.locator("#roulette-result").textContent()).toBe(
    await host.locator("#roulette-result").textContent(),
  );
});

test("P2P disconnect during construction offers a visible return to menu", async ({ context }) => {
  const host = await context.newPage();
  const guest = await context.newPage();
  await connectPeers(host, guest);
  await placeSmallCore(host);
  await host.locator('[data-action="ready"]').click();
  await expect(host.locator("#build-status")).toHaveText("Крепость готова. Ожидание соперника.");

  await guest.close();

  await expect(host.locator("#disconnect")).toBeVisible({ timeout: 15_000 });
  await expect(host.locator("#disconnect-title")).toHaveText("Соперник отключился");
  await host.locator('#disconnect [data-action="menu"]').click();
  await expect(host.locator("#menu")).toBeVisible();
});

test("a room code can be pasted after copying without the Clipboard API", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
  });
  await page.goto("/");
  await page.locator('[data-action="host"]').click();
  await page.locator('[data-action="create-room"]').click();
  await expect(page.locator("#room-code-output")).toHaveValue(/^[A-Z2-9]{4}$/, { timeout: 15_000 });
  const code = await page.locator("#room-code-output").inputValue();

  await page.locator('[data-action="copy-room"]').click();
  await page.locator('[data-action="cancel-peer"]').click();
  await page.locator('[data-action="join"]').click();
  await page.locator("#room-code-input").focus();
  await page.keyboard.press("Control+v");

  await expect(page.locator("#room-code-input")).toHaveValue(code);
});

test("an invalid room code leaves the player in the lobby with an error state", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator('[data-action="join"]').click();
  await page.locator("#room-code-input").fill("abc");
  await page.locator('[data-action="join-room"]').click();

  await expect(page.locator("#network-status")).toHaveClass("network-status error");
  await expect(page.locator("#menu")).toBeVisible();
  await expect(page.locator("#connection-pane")).toBeVisible();
});

test("an unavailable PeerServer displays an error without publishing a code", async ({ page }) => {
  await page.routeWebSocket("ws://127.0.0.1:9000/**", (socket) => socket.close());
  await page.goto("/");
  await page.locator('[data-action="host"]').click();
  await page.locator('[data-action="create-room"]').click();
  await expect(page.locator("#network-status")).toHaveClass("network-status error", {
    timeout: 25_000,
  });
  await expect(page.locator("#room-code-output")).toHaveValue("");
});
