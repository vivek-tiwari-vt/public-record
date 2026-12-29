// Run: node --test sites/public-record/tests/
// A fake portal answers the address query with the rows of the test, the year query with its years, and each row query with one row.
import assert from "node:assert/strict";
import test from "node:test";
import { lookupAddress } from "../js/lookup.js";

const entry = {
  place: "New York City", portal: "portal.test", dataset_id: "aaaa-1111", areas: ["Manhattan", "Brooklyn", "Queens"], cities: ["New York", "Manhattan", "Brooklyn", "Queens"],
  roles: { address_mode: "single", address: "a", area: "boro", status: "s", date: "d", description: "about" }, open_status_values: ["Open"],
};
const row = (a, boro, s, n) => ({ a, boro, s, n: String(n) });
async function lookup(text, rows, { years = [], asked = [], ...options } = {}) {
  const real = globalThis.fetch;
  globalThis.fetch = async url => {
    const query = new URL(url).searchParams;
    asked.push(query);
    if (!query.has("$group")) return Response.json([{}]);
    if (!query.get("$select").includes("date_extract_y")) return Response.json(rows);
    return years === "down" ? new Response("", { status: 500 }) : Response.json(years);
  };
  try {
    return await lookupAddress(entry, text, options);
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

const YEARS = [{ year: "2024", s: "Open", n: "2" }, { year: "2024", s: "Closed", n: "3" }, { year: "2026", s: "OPEN", n: "3" }, { year: "1900", s: "Closed", n: "120" }, { s: "Closed", n: "7" }];

test("counts per year cover the matched address only, and add up to the total", async () => {
  const asked = [];
  const found = await lookup("100 Broadway, Manhattan", BROADWAY, { years: YEARS, asked });
  assert.deepEqual(found.by_year, [{ year: 2024, total: 5, open: 2 }, { year: 2026, total: 3, open: 3 }]);
  assert.equal(found.undated, 127);
  assert.equal(found.by_year.reduce((sum, { total }) => sum + total, found.undated), found.total);
  const where = asked.find(query => query.get("$select").includes("date_extract_y")).get("$where");
  assert.match(where, /'MANHATTAN'/);
  assert.doesNotMatch(where, /BROOKLYN|like/i);
});

test("a failed year count leaves the answer in place, without a chart", async () => {
  const found = await lookup("100 Broadway, Manhattan", BROADWAY, { years: "down" });
  assert.deepEqual([found.ok, found.total, found.by_year], [true, 135, null]);
});

test("a year or a word narrows the records, never the address", async () => {
  const asked = [];
  const found = await lookup("100 Broadway, Manhattan", BROADWAY, { asked, year: 2024, mentions: ["rats", "o'mice"], years: YEARS.slice(0, 2) });
  assert.deepEqual([found.total, found.open, found.address_total, found.by_status], [5, 2, 135, { Open: 2, Closed: 3 }]);
  assert.doesNotMatch(asked[0].get("$where"), /RATS|2024/);
  for (const query of asked.slice(1)) assert.match(query.get("$where"), /^\(.+\) AND d >= '2024-01-01T00:00:00' AND d < '2025-01-01T00:00:00' AND \(upper\(about\) like '%RATS%' OR upper\(about\) like '%O''MICE%'\)$/);
  // Two boroughs still have to be told apart, even when only one of them has the word.
  assert.equal((await lookup("100 Broadway", BROADWAY, { mentions: ["rats"] })).ok, false);
});

test("a narrowed lookup that cannot be counted is a failure, not a zero", async () => {
  await assert.rejects(lookup("100 Broadway, Manhattan", BROADWAY, { years: "down", mentions: ["rats"] }), /error 500/);
});
