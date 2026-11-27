import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage();
const failures = [];
const base = process.env.SAHAYAK_URL || "http://127.0.0.1:3000";
page.on("dialog", (dialog) => dialog.accept());
await page.addInitScript(() => {
  window.testRecorders = [];
  navigator.mediaDevices.getUserMedia = async () => {
    const track = {
      readyState: "live",
      stop() {
        this.readyState = "ended";
      },
    };
    return { getTracks: () => [track] };
  };
  window.MediaRecorder = class {
    static isTypeSupported() {
      return true;
    }
    constructor(media) {
      this.media = media;
      this.state = "inactive";
      this.mimeType = "audio/webm";
      window.testRecorders.push(this);
    }
    start() {
      this.state = "recording";
    }
    stop() {
      this.state = "inactive";
    }
  };
});
const ready = {
  profile: { state: "Madhya Pradesh", age: 65, bpl: true },
  selected: "pension",
  checklistIndex: 0,
  questionKey: null,
  confirmationPending: false,
  ready: true,
  transcript: "काल्पनिक पेंशन प्रोफ़ाइल",
  reply: "दस्तावेज़ की तैयारी करें।",
  assessments: [
    { id: "pm-kisan", status: "unknown", missing: ["ownsLand"], reasons: [] },
    { id: "pension", status: "potential", missing: [], reasons: [] },
  ],
};
await page.route("**/api/turn", (route) => route.fulfill({ json: ready }));
await page.route("**/api/speech", (route) => route.abort());
async function seed() {
  await page.getByRole("button", { name: "लिखकर बताएँ", exact: true }).click();
  await page.getByLabel("आपका संदेश", { exact: true }).fill("काल्पनिक प्रोफ़ाइल");
  await page.getByRole("button", { name: "संदेश भेजें" }).click();
  await page.getByRole("button", { name: "तैयारी सूची डाउनलोड करें" }).waitFor();
}
try {
  await page.goto(base);
  await seed();
  await page.getByRole("button", { name: "बोलना शुरू करें", exact: true }).click();
  await page.getByRole("button", { name: "रिकॉर्डिंग रोकें और भेजें" }).waitFor();
  if (
    !(await page
      .getByRole("button", { name: "तैयारी सूची डाउनलोड करें" })
      .isDisabled())
  )
    failures.push("Export remained enabled during recording");
  await page.getByRole("button", { name: /नई बातचीत/ }).click();
  await page.getByRole("button", { name: "बोलना शुरू करें", exact: true }).click();
  await page.getByRole("button", { name: "रिकॉर्डिंग रोकें और भेजें" }).waitFor();
  const state = await page.evaluate(() => {
    window.testRecorders[0].onstop();
    return window.testRecorders[1].media.getTracks()[0].readyState;
  });
  if (state !== "live") failures.push("Old recorder stopped the new stream");
  await page.getByRole("button", { name: /नई बातचीत/ }).click();
  await seed();
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  let entered;
  const enteredRoute = new Promise((resolve) => {
    entered = resolve;
  });
  await page.route("**/api/summary", async (route) => {
    entered();
    await held;
    await route.continue().catch(() => {});
  });
  let downloads = 0;
  page.on("download", () => {
    downloads += 1;
  });
  await page.getByRole("button", { name: "तैयारी सूची डाउनलोड करें" }).click();
  await enteredRoute;
  await page.getByRole("button", { name: /नई बातचीत/ }).click();
  release();
  await new Promise((resolve) => setTimeout(resolve, 2000));
  if (downloads) failures.push("A stale PDF downloaded after clearing");
  assert.deepEqual(failures, []);
  console.log(
    "PASS — export gating, stale-recorder ownership, and stale-download cancellation. Controlled transport and recorder fixtures only; no provider calls.",
  );
} finally {
  await browser.close();
}
