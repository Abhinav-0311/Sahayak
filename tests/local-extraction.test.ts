import assert from "node:assert/strict";
import { test } from "node:test";
import { respondToExtraction } from "../lib/conversation.ts";
import type { TurnSession } from "../lib/conversation.ts";
import { extractLocally } from "../lib/local-extraction.ts";

const initial: TurnSession = {
  profile: {},
  selected: null,
  checklistIndex: 0,
  questionKey: null,
  confirmationPending: false,
  lastReply: "",
};

test("local pension flow confirms the corrected age and BPL before the checklist", () => {
  const turn = (session: TurnSession, text: string) =>
    respondToExtraction(session, extractLocally(session, text));
  const readBack = turn(initial,
    "मैं मध्य प्रदेश के सीहोर से हूँ। मेरी उम्र साठ नहीं, बासठ साल है। मुझे वृद्धावस्था पेंशन की जानकारी चाहिए।");
  assert.equal(readBack.profile.age, 62);
  assert.equal(readBack.profile.district, "Sehore");
  assert.equal(readBack.confirmationPending, true);
  const askBpl = turn({ ...readBack, lastReply: readBack.reply }, "हाँ, सही है।");
  assert.equal(askBpl.questionKey, "bpl");
  const confirmBpl = turn({ ...askBpl, lastReply: askBpl.reply },
    "हाँ, मेरे परिवार का नाम सरकारी बीपीएल सूची में है।");
  assert.equal(confirmBpl.profile.bpl, true);
  assert.equal(confirmBpl.ready, false);
  const checklist = turn({ ...confirmBpl, lastReply: confirmBpl.reply }, "जी हाँ।");
  assert.equal(checklist.ready, true);
  const next = turn({ ...checklist, lastReply: checklist.reply }, "अगला।");
  assert.equal(next.checklistIndex, 1);
  const correction = turn({ ...next, lastReply: next.reply }, "मेरी उम्र ६२ नहीं, ५९ साल है।");
  assert.equal(correction.profile.age, 59);
  assert.equal(correction.selected, null);
  assert.equal(correction.ready, false);
});

test("local extraction interprets contextual answers and preserves uncertainty", () => {
  const bpl = { ...initial, questionKey: "bpl" } as const;
  assert.deepEqual(extractLocally(bpl, "पता नहीं").patch, { bpl: null });
  assert.deepEqual(extractLocally(bpl, "नहीं।").patch, { bpl: false });
  assert.deepEqual(extractLocally(initial, "मेरी आमदनी कम है").patch, {});
  assert.deepEqual(extractLocally(initial, "क्या मेरा नाम BPL सूची में है?").patch, {});
  assert.deepEqual(extractLocally(initial, "बीपीएल सूची में नाम होना चाहिए।").patch, {});
  assert.deepEqual(extractLocally(initial, "मैं मध्य प्रदेश से नहीं हूँ। उम्र साठ नहीं है।").patch, {});
  assert.deepEqual(extractLocally(initial, "MP se hoon, meri age sixty-two hai.").patch,
    { state: "Madhya Pradesh", age: 62 });
});

test("local extraction handles spoken fixture spelling and keeps negation in its own clause", () => {
  const transcript = "मैं मद्द्य प्रदेश से हूं, मेरी उम्रर सार्ट नहीं बासध साल है, मेरे परिवार का नाम भी पील सुची में है, मुझे व्रिद्धानस्ता पैंशन की जानकारी चाहीे.";
  const result = extractLocally(initial, transcript);
  assert.deepEqual(result.patch, { state: "Madhya Pradesh", age: 62, bpl: true });
  assert.equal(result.scheme, "pension");
});
