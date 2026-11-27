import assert from "node:assert/strict";
import test from "node:test";
import { assessSchemes } from "../lib/schemes.ts";
import {
  buildTurn,
  mergeProfile,
  respondToExtraction,
} from "../lib/conversation.ts";

test("empty profile cannot match either scheme", () => {
  assert.ok(assessSchemes({}).every((result) => result.status === "unknown"));
});

test("pension uses age and BPL together and includes age 60", () => {
  const result = assessSchemes({ state: "Madhya Pradesh", age: 60, bpl: true });
  assert.equal(
    result.find((item) => item.id === "pension")?.status,
    "potential",
  );
  assert.equal(
    assessSchemes({ state: "Madhya Pradesh", age: 59, bpl: true })[1].status,
    "unmet",
  );
  assert.equal(
    assessSchemes({ state: "Madhya Pradesh", age: 70 })[1].status,
    "unknown",
  );
});

test("false correction overrides a previous answer without dropping other details", () => {
  const profile = mergeProfile(
    { age: 65, bpl: true, district: "Sehore" },
    { bpl: false, age: 62 },
  );
  assert.deepEqual(profile, { age: 62, bpl: false, district: "Sehore" });
  assert.equal(assessSchemes(profile)[1].status, "unmet");
});

test("PM-KISAN has no acreage ceiling and requires all exclusion answers", () => {
  const profile = {
    state: "Madhya Pradesh",
    age: 62,
    farmer: true,
    ownsLand: true,
    landDateEligible: true,
    institutionalLand: false,
    governmentExcluded: false,
    pensionExcluded: false,
    taxPayer: false,
    publicOffice: false,
    professional: false,
  };
  assert.equal(assessSchemes(profile)[0].status, "potential");
  for (const field of [
    "institutionalLand",
    "governmentExcluded",
    "pensionExcluded",
    "taxPayer",
    "publicOffice",
    "professional",
  ]) {
    assert.equal(
      assessSchemes({ ...profile, [field]: true })[0].status,
      "unmet",
      field,
    );
    const missing = { ...profile } as Record<string, unknown>;
    delete missing[field];
    assert.equal(assessSchemes(missing)[0].status, "unknown", field);
  }
});

test("selected pension continues document checklist and recalculates after correction", () => {
  const ready = { state: "Madhya Pradesh", age: 65, bpl: true };
  const result = buildTurn(ready, "select", "pension", 0);
  assert.equal(result.selected, "pension");
  assert.match(result.reply, /दस्तावेज़|पहचान|उम्र/);
  const changed = buildTurn({ ...ready, age: 58 }, "correct", "pension", 1);
  assert.equal(changed.selected, null);
  assert.equal(changed.assessments[1].status, "unmet");
});

test("repeat preserves confirmation and cannot enable a premature download", () => {
  const session = {
    profile: { state: "Madhya Pradesh", age: 65, bpl: true },
    selected: "pension" as const,
    checklistIndex: 0,
    questionKey: null,
    confirmationPending: true,
    lastReply: "क्या यह सही है?",
  };
  const result = respondToExtraction(session, {
    transcript: "दोबारा बोलो",
    patch: {},
    scheme: null,
    intent: "repeat",
  });
  assert.equal(result.reply, session.lastReply);
  assert.equal(result.confirmationPending, true);
  assert.equal(result.ready, false);
});

test("new facts require confirmation and yes enables the checklist", () => {
  const session = {
    profile: { state: "Madhya Pradesh", age: 65 },
    selected: "pension" as const,
    checklistIndex: 0,
    questionKey: "bpl" as const,
    confirmationPending: false,
    lastReply: "",
  };
  const result = respondToExtraction(session, {
    transcript: "हाँ",
    patch: { bpl: true },
    scheme: null,
    intent: "discover",
  });
  assert.equal(result.confirmationPending, true);
  assert.equal(result.ready, false);
  const confirmed = respondToExtraction(
    { ...result, lastReply: result.reply },
    { transcript: "सही है", patch: {}, scheme: null, intent: "confirm" },
  );
  assert.equal(confirmed.ready, true);
});

test("an unknown answer never becomes false or produces a potential match", () => {
  const profile = mergeProfile(
    { state: "Madhya Pradesh", age: 65, bpl: true },
    { bpl: null },
  );
  const result = buildTurn(profile, "unknown", "pension");
  assert.equal(profile.bpl, undefined);
  assert.equal(result.assessments[1].status, "unknown");
  assert.match(result.reply, /अनिश्चित/);
  assert.equal(result.ready, false);
});

test("outside-state scope is distinct from failing government eligibility", () => {
  assert.ok(
    assessSchemes({ state: "Rajasthan", age: 65, bpl: true }).every(
      (result) => result.status === "outside",
    ),
  );
});

test("general discovery asks the shorter pension prerequisites before all farmer exclusions", () => {
  assert.equal(
    buildTurn({ state: "Madhya Pradesh", age: 65 }, "discover").questionKey,
    "bpl",
  );
});

test("a member of a qualifying landholding family need not personally farm", () => {
  const profile = {
    state: "Madhya Pradesh",
    farmer: false,
    ownsLand: true,
    landDateEligible: true,
    institutionalLand: false,
    governmentExcluded: false,
    pensionExcluded: false,
    taxPayer: false,
    publicOffice: false,
    professional: false,
  };
  assert.equal(assessSchemes(profile)[0].status, "potential");
});

test("an unknown correction resets a previously matched checklist", () => {
  const session = {
    profile: { state: "Madhya Pradesh", age: 65, bpl: true },
    selected: "pension" as const,
    checklistIndex: 2,
    questionKey: null,
    confirmationPending: false,
    lastReply: "दस्तावेज़ तीन",
  };
  const result = respondToExtraction(session, {
    transcript: "बीपीएल का पता नहीं",
    patch: { bpl: null },
    scheme: null,
    intent: "unknown",
  });
  assert.equal(result.selected, null);
  assert.equal(result.checklistIndex, 0);
  assert.equal(result.ready, false);
});

test("explaining repeatedly stays bounded and uses the current state", () => {
  let session = {
    profile: { state: "Madhya Pradesh", age: 65, bpl: true },
    selected: "pension" as const,
    checklistIndex: 0,
    questionKey: null,
    confirmationPending: false,
    lastReply: "दस्तावेज़ एक",
  };
  for (let index = 0; index < 20; index += 1) {
    const result = respondToExtraction(session, {
      transcript: "समझाओ",
      patch: {},
      scheme: null,
      intent: "explain",
    });
    assert.ok(result.reply.length < 1800);
    session = { ...session, lastReply: result.reply };
  }
});

test("an age correction speaks the failed pension condition before changing subjects", () => {
  const session = {
    profile: { state: "Madhya Pradesh", age: 62, bpl: true },
    selected: "pension" as const,
    checklistIndex: 1,
    questionKey: null,
    confirmationPending: false,
    lastReply: "",
  };
  const result = respondToExtraction(session, {
    transcript: "उम्र 58 है",
    patch: { age: 58 },
    scheme: null,
    intent: "correct",
  });
  assert.match(result.reply, /कम से कम 60/);
});
