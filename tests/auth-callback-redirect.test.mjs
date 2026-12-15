import assert from "node:assert/strict";
import test from "node:test";
import { getSafeLocalRedirect } from "../src/lib/auth/safe-local-redirect.ts";

const requestUrl = "https://tablebite-cyan.vercel.app/auth/callback?code=test";

test("accepts same-origin paths and preserves query strings", () => {
  const redirect = getSafeLocalRedirect("/admin?tab=staff", requestUrl);

  assert.equal(redirect?.href, "https://tablebite-cyan.vercel.app/admin?tab=staff");
});

test("rejects external, protocol-relative, and relative destinations", () => {
  for (const value of [
    "https://evil.example",
    "//evil.example",
    "admin",
    null,
  ]) {
    assert.equal(getSafeLocalRedirect(value, requestUrl), null, String(value));
  }
});

test("rejects backslash and parser-normalized external destinations", () => {
  for (const value of ["/\\evil.example", "/\t/evil.example"]) {
    assert.equal(getSafeLocalRedirect(value, requestUrl), null);
  }
});
