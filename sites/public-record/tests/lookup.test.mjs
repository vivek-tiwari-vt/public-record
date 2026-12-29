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
async function lookup(text, rows, { years = [], asked = [], list = entry, ...options } = {}) {
  const real = globalThis.fetch;
  globalThis.fetch = async url => {
    const query = new URL(url).searchParams;
    asked.push(query);
    if (!query.has("$group")) return Response.json([{}]);
    if (!query.get("$select").includes("date_extract_y")) return Response.json(rows);
    return years === "down" ? new Response("", { status: 500 }) : Response.json(years);
  };
  try {
    return await lookupAddress(list, text, options);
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

test("a borough that is not one is never offered, and its records are mentioned but not counted in a real one", async () => {
  const park = [row("100 PARK AVENUE", "Manhattan", "Open", 18), row("100 PARK AVE", "0", "Open", 1)];
  for (const typed of ["100 Park Ave", "100 Park Ave, Manhattan"]) {
    const found = await lookup(typed, park);
    assert.deepEqual([found.total, found.matched.map(({ address }) => address), found.no_borough], [18, ["100 PARK AVENUE (Manhattan)"], 1], typed);
  }
  // The same for "Unspecified" when a borough is typed, also when that borough has nothing. Without one, those records are counted.
  assert.deepEqual([(await lookup("100 Broadway, Manhattan", BROADWAY)).no_borough, (await lookup("100 Broadway, Queens", BROADWAY)).no_borough], [1, 1]);
  const counted = await lookup("100 Broadway", BROADWAY.filter(({ boro }) => boro !== "BROOKLYN"));
  assert.deepEqual([counted.total, counted.no_borough], [136, undefined]);
  // Another street without a borough is not this address.
  assert.equal((await lookup("100 Park Ave, Manhattan", [park[0], row("100 PARK PLACE", "0", "Open", 3), row("100 WEST PARK AVE", "0", "Open", 4)])).no_borough, undefined);
  assert.deepEqual((await lookup("100 Broadway", [...BROADWAY, row("100 BROADWAY", "0", "Open", 2)])).areas, ["MANHATTAN", "BROOKLYN"]);
  // With no other record to go by, it still shows, marked the way the list has it.
  assert.deepEqual((await lookup("100 Park Ave", park.slice(1))).matched, [{ address: "100 PARK AVE (0)", records: 1 }]);
});

test("a borough without records gives no match, not another borough's building", async () => {
  const found = await lookup("100 Broadway, Queens", BROADWAY);
  assert.deepEqual([found.ok, found.match, found.total, found.rows], [true, "none", 0, []]);
});

test("the borough is applied before the street is matched", async () => {
  const rows = [row("100 EAST 4 STREET", "MANHATTAN", "Open", 2), row("100 WEST 4 STREET", "MANHATTAN", "Open", 3), row("100 4 STREET", "BROOKLYN", "Open", 9)];
  const several = await lookup("100 4th St, Manhattan", rows);
  assert.deepEqual(several.choices, ["100 EAST 4 STREET", "100 WEST 4 STREET"]);
  // The city was asked, so the page can show what was sent.
  assert.equal(several.queries.length, 1);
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

const nashville = { ...entry, place: "Nashville", aliases: ["Metro Nashville"], state: "TN", areas: undefined, cities: undefined, roles: { ...entry.roles, area: undefined } };
const town = (text, n = 1) => ({ a: text, s: "Open", n: String(n) });
const NASHVILLE = [town("1000 Main St, Nashville, TN 37206, United States", 20), town("1000 Main St", 4), town("1000 Main St, Huntland, TN 37345, United States", 2), town("1000 Main St, Centerton, AR 72719, United States", 9)];

test("records of another town or state are never added to the city's own", async () => {
  const own = await lookup("1000 Main St", NASHVILLE, { list: nashville });
  assert.deepEqual([own.match, own.total, own.other_towns], ["exact", 24, ["Huntland"]]);
  const typed = await lookup("1000 Main St, Huntland, TN", NASHVILLE, { list: nashville });
  assert.deepEqual([typed.match, typed.total, typed.matched[0].address], ["exact", 2, "1000 Main St, Huntland, TN 37345, United States"]);
  // Nothing in the typed town, or nothing in the city: the page asks the visitor to check the address.
  assert.equal((await lookup("1000 Main St, Dickson", NASHVILLE, { list: nashville })).match, "close");
  assert.deepEqual([(await lookup("1000 Main St", NASHVILLE.slice(2), { list: nashville })).match, (await lookup("1000 Main St", NASHVILLE.slice(3), { list: nashville })).match], ["close", "none"]);
  assert.equal((await lookup("1000 Main St, Huntland", [town("1000 MAIN ST")], { list: nashville })).town_unsure, true);
  for (const text of ["1000 Main St, Huntland 37345", "1000 Main St, Huntland, 37345"]) assert.deepEqual((({ match, total }) => [match, total])(await lookup(text, NASHVILLE, { list: nashville })), ["exact", 2], text);
  // Another state never hides the city's own rows.
  assert.equal((await lookup("1000 N Main St", [town("1000 N Main St, Centerton, AR 72719", 9), town("1000 Main St, Nashville, TN 37206", 20)], { list: nashville })).total, 20);
  for (const text of ["1000 Main St, Nashville 37206", "1000 Main St, 37206", "1000 Main St Nashville, Tennessee", "1000 Main St, Metro Nashville", "1000 Main St, 2nd Floor", "1000 Main St, 3B", "1000 Main St, Nashville, Tennessee", "1000 Main St, Apt 3", "1000 Main St, Nashville, TN 37206", "1000 Main St, Nashville"]) assert.equal((await lookup(text, NASHVILLE, { list: nashville })).match, "exact", text);
});

test("one building under two town names or two ZIP codes stays whole", async () => {
  const bend = [town("100 Example Rd, Nashville, TN 37115, United States", 3), town("100 Example Rd, Madison, TN 37115, United States", 5)];
  assert.equal((await lookup("100 Example Rd", bend, { list: nashville })).total, 8);
  assert.equal((await lookup("100 Example Rd, Madison", bend, { list: nashville })).total, 8);
  // Rows without a town and rows of one other town: the list does not say whether they are one building, so all count, with a warning.
  const pike = [town("1111 Gallatin Pike S", 3), town("1111 Gallatin Pike S, Madison, TN 37115, USA", 5)];
  for (const text of ["1111 Gallatin Pike S", "1111 Gallatin Pike S, Madison, TN"]) assert.deepEqual((({ match, total }) => [match, total])(await lookup(text, pike, { list: nashville })), ["close", 8], text);
  const three = await lookup("1920 Gallatin Pike N", [town("1920 Gallatin Pike N", 2), town("1920 Gallatin Pike N, Madison, TN 37115"), town("1920 Gallatin Pike N, Goodlettsville, TN 37072")], { list: nashville });
  assert.deepEqual([three.match, three.total, three.other_towns], ["close", 2, ["Madison", "Goodlettsville"]]);
  // Another direction in the city does not hide the typed one in another town.
  assert.deepEqual((({ match, total }) => [match, total])(await lookup("100 N Main St", [town("100 N Main St, Goodlettsville, TN 37072", 8), town("100 S Main St, Nashville, TN 37206", 3)], { list: nashville })), ["close", 8]);
  assert.equal((await lookup("420 N Main St", [town("420 Main St, Nashville, TN 37206", 27), town("420 N Main St, Goodlettsville, TN 37072", 1)], { list: nashville })).total, 1);
  assert.equal((await lookup("414 E 12th St", [town("414 E 12th St 64106", 4)], { list: { ...nashville, place: "Kansas City", state: "MO" } })).total, 4);
  assert.equal((await lookup("400 Broadway", [town("400 Broadway, Nashville, TN 37203"), town("400 Broadway, Nashville, TN 37219")], { list: nashville })).total, 2);
});

test("an address in several other towns leads to a question", async () => {
  const found = await lookup("202 N Main St", [town("202 N Main St, Ashland City, TN 37015, United States"), town("202 N Main St, Dickson, TN 37055, United States")], { list: nashville });
  assert.deepEqual([found.ok, found.towns], [false, ["Ashland City", "Dickson"]]);
});

test("each town offered leads to an answer, whatever was typed after the street", async () => {
  const rows = [town("202 N Main St, Ashland City, TN 37015, United States", 3), town("202 N Main St, Dickson, TN 37055, United States", 4)];
  for (const text of ["202 N Main St", "202 N Main St, Nashville", "202 N Main St Apt 3, Nashville, TN 37206"]) {
    const { choices } = await lookup(text, rows, { list: nashville });
    assert.deepEqual(choices, ["202 N Main St, Ashland City", "202 N Main St, Dickson"], text);
    assert.deepEqual(await Promise.all(choices.map(async choice => { const { match, total } = await lookup(choice, rows, { list: nashville }); return [match, total]; })), [["exact", 3], ["exact", 4]], text);
  }
});

test("a town without a comma before it, or on its own line, is read too", async () => {
  const austin = [town("100 12th St Ste 100 Pflugerville, TX 78660-3816", 6), town("100 12th St Austin, TX 78701", 2)];
  assert.equal((await lookup("100 12th St", austin, { list: { ...nashville, place: "Austin", state: "TX" } })).total, 2);
  const zachary = [town("100 MAIN ST \nZACHARY, LA 70791", 6), town("100 MAIN ST \nBATON ROUGE, LA 70801", 2)];
  assert.equal((await lookup("100 Main St", zachary, { list: { ...nashville, place: "Baton Rouge", state: "LA" } })).total, 2);
});

test("a pressed year reads the same spellings as its column counted", async () => {
  const list = { place: "Raleigh", state: "NC", service: "https://portal.test/x/FeatureServer/0", object_id: "id", open_status_values: [], roles: { address_mode: "single", address: "a", date: "d" } };
  const features = Array.from({ length: 60 }, (_, i) => ({ attributes: { a: `100 LONG STREET NAME AVE UNIT ${100 + i}`, records: 1 } }));
  const wheres = [];
  const real = globalThis.fetch;
  globalThis.fetch = async url => {
    assert.ok(String(url).length <= 1950, "every request fits the server");
    const where = new URL(url).searchParams.get("where");
    if (where.includes(" in (")) wheres.push(where.match(/ in \((.*?)\)/)[1]);
    return Response.json({ features });
  };
  try {
    const all = await lookupAddress(list, "100 Long Street Name Ave");
    await lookupAddress(list, "100 Long Street Name Ave", { year: 2025 });
    assert.deepEqual([all.rows_complete, wheres.length, new Set(wheres).size], [false, 4, 1]);
    const long = await lookupAddress(list, "100 Long Street Name Ave", { mentions: Array.from({ length: 8 }, () => "é".repeat(40)) });
    assert.match(long.reason, /too long/);
  } finally {
    globalThis.fetch = real;
  }
});
