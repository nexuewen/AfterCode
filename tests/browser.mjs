import { chromium } from "playwright";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1160, height: 830 },
  });
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => console.error(e));
  page.on("console", (msg) => {
    if (msg.type() === "error") console.error(msg.text());
  });
  await page.goto("http://127.0.0.1:48321");
  await page.locator('nav a[href="#sample"]').click();
  await page.locator(".react-flow__node").nth(1).click();
  await page.locator(".tip strong").getByText("逐段推送").waitFor();
  async function shot(n) {
    await page.waitForTimeout(400);
    if (process.env.SHOTS)
      await page.screenshot({ path: process.env.SHOTS + n + ".png" });
  }
  await shot(1);
  await page.locator(".tip button").click();
  await page.locator(".shiki").waitFor();
  assert.match(await page.locator(".code").innerText(), /api\/stream/);
  await shot(2);
  await page.locator("summary").first().click();
  await page.locator("#s7").scrollIntoViewIfNeeded();
  await shot(3);
  const stop = page
    .locator("details")
    .filter({ hasText: "停止按钮如何工作？" });
  await stop.locator("summary").click();
  assert.match(
    await stop.innerText(),
    /已确认[\s\S]*fetch[\s\S]*#1[\s\S]*#4[\s\S]*未知[\s\S]*服务端.*计费/,
  );
  await stop.getByText("#4", { exact: true }).click();
  await page
    .locator(".code")
    .getByText(/src\/chat.ts:34/)
    .waitFor();
  await page.getByLabel("切换主题").click();
  await page.getByText("30 秒速览").click();
  assert.equal(await page.locator("details").count(), 0);
  await page.setViewportSize({ width: 390, height: 760 });
  await shot(4);
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  console.log("Browser smoke OK");
} finally {
  await browser.close();
}
