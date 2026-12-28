// Run: node --test sites/public-record/tests/
// A fake portal answers each count query with the rows of the test, and each row query with one row.
import assert from "node:assert/strict";
import test from "node:test";
import { lookupAddress } from "../js/lookup.js";

const entry = {
  place: "New York City", portal: "portal.test", dataset_id: "aaaa-1111", areas: ["Manhattan", "Brooklyn", "Queens"], cities: ["New York", "Manhattan", "Brooklyn", "Queens"],
  roles: { address_mode: "single", address: "a", area: "boro", status: "s", date: "d" }, open_status_values: ["Open"],
};
const row = (a, boro, s, n) => ({ a, boro, s, n: String(n) });
async function lookup(text, rows) {
  const real = globalThis.fetch;
  globalThis.fetch = async url => Response.json(new URL(url).searchParams.has("$group") ? rows : [{}]);
  try {
    return await lookupAddress(entry, text);
  } finally {
    globalThis.fetch = real;
  }
}
const BROADWAY = [row("100 BROADWAY", "MANHATTAN", "OPEN", 5), row("100 BROADWAY", "MANHATTAN", "Closed", 130), row("100 BROADWAY", "BROOKLYN", "Open", 56), row("100 BROADWAY", "Unspecified", "Open", 1)];

test("two boroughs are never added together", async () => {
  assert.deepEqual((await lookup("100 Broadway", BROADWAY)).areas, ["MANHATTAN", "BROOKLYN"]);
  const found = await lookup("100 Broadway, Manhattan", BROADWAY);
  assert.deepEqual([found.match, found.total, found.open], ["exact", 135, 5]);
});

test("a borough without records gives no match, not another borough's building", async () => {
  const found = await lookup("100 Broadway, Queens", BROADWAY);
  assert.deepEqual([found.ok, found.match, found.total, found.rows], [true, "none", 0, []]);
});

test("the borough is applied before the street is matched", async () => {
  const rows = [row("100 EAST 4 STREET", "MANHATTAN", "Open", 2), row("100 WEST 4 STREET", "MANHATTAN", "Open", 3), row("100 4 STREET", "BROOKLYN", "Open", 9)];
  assert.deepEqual((await lookup("100 4th St, Manhattan", rows)).choices, ["100 EAST 4 STREET", "100 WEST 4 STREET"]);
  assert.equal((await lookup("200 Bedford, Brooklyn", [row("200 BEDFORD AVENUE", "BROOKLYN", "Open", 4), row("200 BEDFORD STREET", "MANHATTAN", "Open", 7)])).total, 4);
});

test("says when the portal cut the list or the address cannot be read", async () => {
  assert.equal((await lookup("100 Broadway, Queens", Array.from({ length: 1000 }, (_, i) => row(`100 ${i} AVE`, "QUEENS", "Open", 1)))).counts_complete, false);
  assert.equal((await lookup("Stage 1 check", BROADWAY)).ok, false);
});
