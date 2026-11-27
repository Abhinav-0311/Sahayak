import test from "node:test";
import assert from "node:assert/strict";
import {
  profileSchema,
  extractionSchema,
  sessionSchema,
} from "../lib/validation.ts";

test("trust boundary rejects impossible ages, arbitrary fields, and type coercion", () => {
  for (const input of [
    { age: -2 },
    { age: 150 },
    { bpl: "false" },
    { admin: true },
  ]) {
    assert.equal(profileSchema.safeParse(input).success, false);
  }
  assert.equal(profileSchema.safeParse({ age: 62, bpl: false }).success, true);
});

test("extraction requires bounded transcript, explicit intent, and valid patch", () => {
  assert.equal(
    extractionSchema.safeParse({
      transcript: "x".repeat(4001),
      intent: "confirm",
      patch: {},
      scheme: null,
    }).success,
    false,
  );
  assert.equal(
    extractionSchema.safeParse({
      transcript: "नहीं, मुझे पता नहीं",
      intent: "unknown",
      patch: { bpl: null },
      scheme: null,
    }).success,
    true,
  );
  assert.equal(
    extractionSchema.safeParse({
      transcript: "hello",
      intent: "select",
      patch: {},
      scheme: "imaginary",
    }).success,
    false,
  );
});

test("session rejects unbounded checklist indexes", () => {
  assert.equal(
    sessionSchema.safeParse({
      profile: {},
      selected: "pension",
      checklistIndex: -1,
    }).success,
    false,
  );
  assert.equal(
    sessionSchema.safeParse({ profile: {}, selected: null, checklistIndex: 0 })
      .success,
    true,
  );
});
