// Run: node --test sites/public-record/tests/
import assert from "node:assert/strict";
import test from "node:test";
import { lookUp } from "../js/records.js";
import { readRecheck, whatChanged } from "../js/recheck.js";

process.env.TZ = "UTC";
const AT = "2026-12-28T20:00:00.000Z";

/** Answer an address lookup in Chicago with n records, the first of them open. */
async function chicago(n, work) {
  const real = globalThis.fetch;
  globalThis.fetch = async address => {
    const url = new URL(address);
    if (url.pathname.startsWith("/api/views/")) return Response.json({ name: "x", rowsUpdatedAt: Date.now() / 1000, columns: ["address", "violation_date", "violation_status", "id", "violation_description"].map(fieldName => ({ fieldName, name: fieldName, dataTypeName: "text" })) });
    const select = url.searchParams.get("$select");
    if (/ as year/.test(select)) return Response.json([{ year: "2026", violation_status: "OPEN", n: "1" }, { year: "2026", violation_status: "COMPLIED", n: String(n - 1) }]);
    if (/count/.test(select)) return Response.json([{ address: "4725 S MICHIGAN AVE", violation_status: "OPEN", n: "1" }, { address: "4725 S MICHIGAN AVE", violation_status: "COMPLIED", n: String(n - 1) }]);
    return Response.json([{ address: "4725 S MICHIGAN AVE", violation_status: "OPEN", id: "1" }]);
  };
  try {
    return await work();
  } finally {
    globalThis.fetch = real;
  }
}

test("an answer's link asks the same question again and carries its counts", async () => {
  const asked = { place: "Chicago, IL", topic: "violations", address: "4725 S Michigan Ave", year: 2026, mentions: ["mice & rats", "rodent"] };
  const answer = await chicago(3, () => lookUp(asked));
  assert.equal(answer.ok, true, answer.reason);
  const url = new URL(answer.recheck_url);
  // Nothing of the question is in the part that a browser sends to a server.
  assert.deepEqual([url.search, url.pathname.endsWith("/public-record/")], ["", true]);
  assert.deepEqual(readRecheck(url.hash), { asked: { ...asked, place: "Chicago" }, before: { total: 3, open: 1, asked_at: answer.asked_at } });
  assert.ok(Math.abs(Date.now() - Date.parse(answer.asked_at)) < 5000);
});

test("a link that is not a whole question is ignored", () => {
  const good = { place: "Chicago", topic: "violations", address: "1 Main St", total: "3", at: AT };
  const hash = changes => `#check?${new URLSearchParams(Object.entries({ ...good, ...changes }).filter(([, value]) => value !== null))}`;
  assert.deepEqual(readRecheck(hash({})).before, { total: 3, open: null, asked_at: AT });
  for (const changes of [{ place: "" }, { topic: "owners" }, { topic: "constructor" }, { address: null }, { address: "1".repeat(161) }, { total: "-3" }, { total: "many" }, { at: "yesterday" }, { year: "2o24" }]) assert.equal(readRecheck(hash(changes)), null, JSON.stringify(changes));
  assert.equal(readRecheck("#on-file-violations"), null);
});

test("the comparison says same or different, and never blames the city for an edited link", () => {
  const before = { total: 237, open: 168, asked_at: AT };
  assert.match(whatChanged(before, { total: 237, open: 168 }, "still open"), /same counts as on December 28, 2026.*237 records, 168 still open\.$/);
  assert.match(whatChanged(before, { total: 240, open: 168 }, "still open"), /Then: 237 records, 168 still open\. Now: 240 records, 168 still open\. The city changed its records/);
  assert.match(whatChanged(before, { total: 237, open: 1 }, "still open", true), /^This link says that the city gave 237 records, 168 still open on .*Now it gives 237 records, 1 still open\..*edited the link/);
  // A link can carry any date, so the page never says it as its own.
  assert.match(whatChanged({ ...before, asked_at: "1999-06-01T12:00:00Z" }, { total: 237, open: 168 }, "still open", true), /^This link says .* 1999.*Anyone can edit a link/);
  // Without a word for open on both sides, only the records are compared.
  assert.match(whatChanged({ ...before, open: null }, { total: 237, open: 168 }), /same counts.*237 records\.$/);
});
