import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const base = process.env.SAHAYAK_URL || "http://127.0.0.1:3000";
const wav = path.resolve("test-results/hindi-input.wav");
const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    `--use-file-for-fake-audio-capture=${wav}`,
    "--autoplay-policy=no-user-gesture-required",
  ],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1100 },
  permissions: ["microphone"],
});
const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));
await mkdir("test-results", { recursive: true });

try {
  await page.goto(base);
  await page.evaluate(() => document.fonts.ready);
  assert.match(await page.locator("h1").innerText(), /अपनी बात कहिए/);
  await page.screenshot({ path: "test-results/desktop.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await page.screenshot({ path: "test-results/mobile.png", fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1100 });

  await page.getByRole("button", { name: "बोलना शुरू करें", exact: true }).click();
  await page.getByRole("button", { name: "रिकॉर्डिंग रोकें और भेजें" }).waitFor();
  await new Promise((resolve) => setTimeout(resolve, 14500));
  const audioReply = page.waitForResponse(
    (response) => response.url().endsWith("/api/turn"),
    { timeout: 65000 },
  );
  await page.getByRole("button", { name: "रिकॉर्डिंग रोकें और भेजें" }).click();
  const audioResponse = await audioReply;
  const audioResult = await audioResponse.json();
  assert.equal(audioResponse.status(), 200, JSON.stringify(audioResult));
  assert.equal(audioResult.profile.age, 62);
  assert.equal(audioResult.profile.bpl, true);
  assert.equal(audioResult.confirmationPending, true);
  await page.getByText("सही है तो “हाँ” कहें। गलत है तो बोलकर सुधारें।").waitFor();

  async function typeTurn(text) {
    const toggle = page.getByRole("button", {
      name: "लिखकर बताएँ",
      exact: true,
    });
    if (await toggle.isVisible()) await toggle.click();
    await page.getByLabel("आपका संदेश", { exact: true }).fill(text);
    const reply = page.waitForResponse(
      (response) => response.url().endsWith("/api/turn"),
      { timeout: 65000 },
    );
    await page.getByRole("button", { name: "संदेश भेजें" }).click();
    return (await reply).json();
  }
  const confirmation = await typeTurn("हाँ सही है।");
  assert.equal(confirmation.ready, true);
  await page.getByRole("button", { name: "तैयारी सूची डाउनलोड करें" }).waitFor();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "तैयारी सूची डाउनलोड करें" }).click();
  await (await download).saveAs("test-results/browser-summary.pdf");
  await page.screenshot({
    path: "test-results/potential-match.png",
    fullPage: true,
  });

  const countBefore = await page.locator(".message").count();
  await page.route("**/api/turn", (route) => route.abort("connectionfailed"), {
    times: 1,
  });
  const toggle = page.getByRole("button", { name: "लिखकर बताएँ", exact: true });
  if (await toggle.isVisible()) await toggle.click();
  await page.getByLabel("आपका संदेश", { exact: true }).fill("अगला।");
  await page.getByRole("button", { name: "संदेश भेजें" }).click();
  await page.locator('.error-message[role="alert"]').waitFor();
  assert.match(
    await page.locator('.error-message[role="alert"]').innerText(),
    /दोबारा|फिर कोशिश/,
  );
  assert.equal(await page.locator(".message").count(), countBefore);
  const retryResponse = page.waitForResponse(
    (response) => response.url().endsWith("/api/turn"),
    { timeout: 65000 },
  );
  await page.getByRole("button", { name: /फिर कोशिश करें/ }).click();
  const retried = await (await retryResponse).json();
  assert.equal(retried.checklistIndex, 1);
  await page.waitForFunction(
    (count) => document.querySelectorAll(".message").length === count + 2,
    countBefore,
  );

  const corrected = await typeTurn("मेरी उम्र 62 नहीं 58 साल है।");
  assert.equal(corrected.profile.age, 58);
  assert.equal(corrected.selected, null);
  assert.equal(corrected.assessments[1].status, "unmet");
  await page
    .getByRole("button", { name: "तैयारी सूची डाउनलोड करें" })
    .waitFor({ state: "hidden" });
  assert.equal(pageErrors.length, 0, pageErrors.join("\n"));
  console.log(
    "PASS — rendered desktop/mobile, fake-device MediaRecorder to real Gemini audio, confirmation, PDF download, connection failure/retry, and correction invalidation.",
  );
} finally {
  await browser.close();
}
