import test from "node:test";
import assert from "node:assert/strict";
import { sameOrigin } from "../lib/http.ts";

test("same-origin browser requests work when Next rewrites its internal URL host", () => {
  const request = new Request("http://localhost:3000/api/turn", {
    headers: { host: "127.0.0.1:3000", origin: "http://127.0.0.1:3000" },
  });
  assert.equal(sameOrigin(request), true);
});

test("unrelated browser origin is rejected", () => {
  const request = new Request("http://localhost:3000/api/turn", {
    headers: { host: "127.0.0.1:3000", origin: "https://unrelated.example" },
  });
  assert.equal(sameOrigin(request), false);
});
