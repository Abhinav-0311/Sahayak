import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";

const base = process.env.SAHAYAK_URL || "http://127.0.0.1:3000";
const empty = { profile: {}, selected: null, checklistIndex: 0 };
let session = empty;

async function turn(text) {
  const form = new FormData();
  form.append("session", JSON.stringify(session));
  form.append("text", text);
  const response = await fetch(`${base}/api/turn`, {
    method: "POST",
    body: form,
  });
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  session = {
    profile: result.profile,
    selected: result.selected,
    checklistIndex: result.checklistIndex,
    questionKey: result.questionKey,
    confirmationPending: result.confirmationPending,
    lastReply: result.reply,
  };
  return result;
}

await mkdir("test-results", { recursive: true });
let result = await turn(
  "मैं मध्य प्रदेश के सीहोर से हूँ। मेरी उम्र 60 नहीं 62 साल है। मुझे वृद्धावस्था पेंशन की जानकारी चाहिए।",
);
assert.equal(result.profile.age, 62);
assert.ok(result.profile.district);
assert.equal(result.confirmationPending, true);
result = await turn("दोबारा बोलो।");
assert.equal(result.confirmationPending, true);
result = await turn("हाँ सही है।");
assert.equal(result.questionKey, "bpl");
result = await turn("मुझे पता नहीं कि परिवार का नाम बीपीएल सूची में है या नहीं।");
assert.equal(result.profile.bpl, undefined);
assert.equal(result.assessments[1].status, "unknown");
result = await turn("हाँ, मेरे परिवार का नाम सरकारी बीपीएल सूची में है।");
assert.equal(result.profile.bpl, true);
result = await turn("हाँ सही है।");
assert.equal(result.ready, true);
result = await turn("अगला।");
assert.equal(result.checklistIndex, 1);

const pdfResponse = await fetch(`${base}/api/summary`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ profile: session.profile, selected: "pension" }),
});
assert.equal(pdfResponse.status, 200);
const pdf = Buffer.from(await pdfResponse.arrayBuffer());
assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
await writeFile("test-results/pension-summary.pdf", pdf);

result = await turn("नहीं, उम्र 62 नहीं 58 साल है।");
assert.equal(result.profile.age, 58);
assert.equal(result.selected, null);
assert.equal(result.assessments[1].status, "unmet");

const speechResponse = await fetch(`${base}/api/speech`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    text: "मैं मध्य प्रदेश से हूँ। मेरी उम्र साठ नहीं बासठ साल है। मेरे परिवार का नाम बीपीएल सूची में है। मुझे वृद्धावस्था पेंशन की जानकारी चाहिए।",
  }),
});
assert.equal(
  speechResponse.status,
  200,
  "Hindi TTS must work on a PC without a Hindi native voice",
);
const wav = Buffer.from(await speechResponse.arrayBuffer());
assert.equal(wav.subarray(0, 4).toString(), "RIFF");
await writeFile("test-results/hindi-input.wav", wav);
const audioForm = new FormData();
audioForm.append("session", JSON.stringify(empty));
audioForm.append(
  "audio",
  new Blob([wav], { type: "audio/wav" }),
  "fictional-hindi.wav",
);
const audioResponse = await fetch(`${base}/api/turn`, {
  method: "POST",
  body: audioForm,
});
assert.equal(audioResponse.status, 200);
const audioResult = await audioResponse.json();
assert.equal(audioResult.profile.age, 62);
assert.equal(audioResult.profile.bpl, true);
assert.equal(audioResult.selected, "pension");

const silence = Buffer.from(wav);
silence.fill(0, 44);
const silentForm = new FormData();
silentForm.append("session", JSON.stringify(session));
silentForm.append(
  "audio",
  new Blob([silence], { type: "audio/wav" }),
  "silence.wav",
);
const silenceResponse = await fetch(`${base}/api/turn`, {
  method: "POST",
  body: silentForm,
});
assert.equal(
  silenceResponse.status,
  422,
  "Silent audio must not invent profile facts",
);

const crossOrigin = await fetch(`${base}/api/summary`, {
  method: "POST",
  headers: {
    Origin: "https://unrelated.example",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ profile: {}, selected: "pension" }),
});
assert.equal(crossOrigin.status, 403);
const unresolved = await fetch(`${base}/api/summary`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ profile: { age: 65 }, selected: "pension" }),
});
assert.equal(unresolved.status, 422);
console.log(
  "PASS — live extraction, unknown answer, confirmation, repeat, checklist, correction, Hindi TTS, audio understanding, silence, PDF, and origin checks.",
);
