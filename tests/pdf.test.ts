import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { createSummary } from "../lib/pdf.ts";

test("summary rejects an unresolved profile", async () => {
  await assert.rejects(createSummary({ age: 65 }, "pension"), /unresolved/);
});

test("summary creates a real PDF for a potential match with Hindi fields", async () => {
  const bytes = await createSummary(
    { state: "Madhya Pradesh", age: 65, bpl: true, district: "सीहोर" },
    "pension",
  );
  assert.equal(Buffer.from(bytes).subarray(0, 5).toString(), "%PDF-");
  const document = await PDFDocument.load(bytes);
  assert.ok(document.getPageCount() >= 1);
  assert.equal(document.getAuthor(), "Team Augment");
});
