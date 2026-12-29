// Run: node --test sites/public-record/tests/
// A fake ArcGIS server answers with the shapes the real ones use.
import assert from "node:assert/strict";
import test from "node:test";
import { lookupAddress } from "../js/lookup.js";
import { PortalError, portalOf } from "../js/portals.js";

const entry = {
  place: "Baltimore", portal: "data.city.test", dataset_id: "a".repeat(32), service: "https://city.test/FeatureServer/0", object_id: "OID", open_status_values: ["Open"], time_zone: "America/New_York",
  roles: { address_mode: "single", address: "ADDR", date: "SEEN", status: "STATE", record_id: "ID", description: "ABOUT" },
};
const rows = (list, more = {}) => ({ features: list.map(attributes => ({ attributes })), ...more });

/** Run work with fetch replaced. answer gets the query's parameters, or null for the list's description. */
async function faked(work, answer) {
  const real = globalThis.fetch;
  const asked = [];
  globalThis.fetch = async (address, options) => {
    const url = new URL(address);
    const query = url.pathname.endsWith("/query") ? url.searchParams : null;
    asked.push({ url: address, query, cache: options.cache });
    return Response.json(answer(query));
  };
  try {
    return { result: await work(), asked };
  } finally {
    globalThis.fetch = real;
  }
}
const isYears = query => /EXTRACT|SUBSTRING/.test(query.get("groupByFieldsForStatistics") ?? "");
const city = (addresses, years = [], newest = [], ids = []) => query => (query.has("returnIdsOnly") ? { objectIds: ids } : isYears(query) ? rows(years) : query.has("outStatistics") ? rows(addresses) : rows(newest, { exceededTransferLimit: true }));

test("an ArcGIS answer reads like a Socrata one: counts, years, local dates and no padding", async () => {
  const { result, asked } = await faked(() => lookupAddress(entry, "10 Main St"), city(
    [{ ADDR: "10 MAIN ST   ", STATE: "Open  ", records: 2 }, { ADDR: "10 MAIN ST   ", STATE: "Closed", records: 3 }, { ADDR: "10 MAIN AVE", STATE: "Open", records: 9 }],
    [{ EXPR_1: 2025, STATE: "Open  ", records: 2 }, { Expr1: 2026, STATE: "Closed", records: 3 }],
    // 03:30 on Jan 1 in UTC is still New Year's Eve in Baltimore.
    [{ ADDR: "10 MAIN ST   ", SEEN: Date.parse("2026-01-01T03:30:00Z"), STATE: "Open  ", ID: 7, ABOUT: "TRASH   " }],
  ));
  assert.deepEqual([result.total, result.open, result.by_status], [5, 2, { Open: 2, Closed: 3 }]);
  assert.deepEqual(result.by_year, [{ year: 2025, total: 2, open: 2 }, { year: 2026, total: 3, open: 0 }]);
  assert.deepEqual(result.matched, [{ address: "10 MAIN ST", records: 5 }]);
  assert.deepEqual([result.rows[0].SEEN, result.rows[0].STATE, result.rows[0].ABOUT], ["2025-12-31T22:30:00", "Open", "TRASH"]);
  // A full page of rows is not a sign that the counts were cut.
  assert.equal(result.counts_complete, true);
  assert.match(asked[1].query.get("where"), /'10 MAIN ST {3}'/);
  assert.match(asked.find(({ query }) => isYears(query)).query.get("groupByFieldsForStatistics"), /SEEN - INTERVAL '5' HOUR/);
  assert.ok(asked.every(({ cache }) => cache === "no-store"));
});

test("a year is the city's own year, however the list keeps its dates", () => {
  const year = more => portalOf(entry).inYear({ ...entry, ...more }, 2026);
  assert.deepEqual(year(), ["SEEN >= TIMESTAMP '2026-01-01 05:00:00'", "SEEN < TIMESTAMP '2027-01-01 05:00:00'"]);
  assert.equal(year({ queries_in_local_time: true })[0], "SEEN >= TIMESTAMP '2026-01-01 00:00:00'");
  assert.equal(year({ time_zone: undefined })[0], "SEEN >= TIMESTAMP '2026-01-01 00:00:00'");
  assert.deepEqual(year({ dates_are_text: true }), ["SEEN >= '2026'", "SEEN < '2027'"]);
});

test("a house number filled up with zeros is found as people type it", async () => {
  const { result, asked } = await faked(() => lookupAddress({ ...entry, house_digits: 4 }, "400 Main St"), city([{ ADDR: "0400 MAIN ST", STATE: "Open", records: 4 }, { ADDR: "4000 MAIN ST", STATE: "Open", records: 8 }]));
  assert.equal(result.total, 4);
  assert.match(asked[0].query.get("where"), /^\(ADDR LIKE '400 %' OR ADDR LIKE '0400 %'\) AND /);
});

test("a link is never longer than the server takes, and the answer says so", async () => {
  const units = Array.from({ length: 80 }, (_, n) => ({ ADDR: `10 MAIN ST, BALTIMORE, MD, 21202 UNIT ${n}`, STATE: "Open", records: 1 }));
  const { result } = await faked(() => lookupAddress(entry, "10 Main St", { mentions: ["trash", "weeds"] }), city(units, [{ EXPR_1: 2026, STATE: "Open", records: 1 }]));
  assert.ok(result.queries.every(url => url.length <= 1950), result.queries.map(url => url.length).join());
  assert.equal(result.rows_complete, false);
  assert.equal(result.address_total, 80);
});

test("a search for words reads only the records at the address, by ID while they fit in a link", async () => {
  const at = async ids => {
    const { result, asked } = await faked(() => lookupAddress(entry, "10 Main St", { mentions: ["trash"] }), city([{ ADDR: "10 MAIN ST", STATE: "Open", records: ids.length }], [{ EXPR_1: 2026, STATE: "Open", records: 2 }], [], ids));
    assert.ok(result.queries.every(url => url.length <= 1950));
    // The page lists every request that was sent.
    assert.deepEqual([...result.queries].sort(), asked.map(({ url }) => url).sort());
    return [result.total, asked.at(-1).query.get("where")];
  };
  assert.deepEqual(await at([7, 8]), [2, "OID IN (7,8) AND (upper(ABOUT) like '%TRASH%')"]);
  const [total, where] = await at(Array.from({ length: 900 }, (_, n) => 100000 + n));
  assert.equal(total, 2);
  assert.match(where, /^\(.*ADDR.*'10 MAIN ST'.*\) AND \(upper\(ABOUT\)/);
});

test("a search for words that runs out of time is asked once more, and any other lookup is not", async () => {
  const run = async options => {
    const tries = [];
    const late = async () => {
      const answer = city([{ ADDR: "10 MAIN ST", STATE: "Open", records: 3 }], [{ EXPR_1: 2026, STATE: "Open", records: 1 }]);
      return faked(() => lookupAddress(entry, "10 Main St", options), query => {
        const url = String(query);
        tries.push(url);
        if (!query.has("outStatistics") && tries.filter(item => item === url).length === 1) throw new DOMException("", "TimeoutError");
        return answer(query);
      });
    };
    return { ...await late().catch(error => ({ error })), tries };
  };
  // The addresses once, the IDs twice, the rows twice and the years once.
  const words = await run({ mentions: ["trash"] });
  assert.deepEqual([words.result.total, words.tries.length], [1, 6]);
  const plain = await run({});
  assert.deepEqual([plain.error.late, plain.tries.length], [true, 3]);
});

test("an error inside a good answer is an error", async () => {
  await assert.rejects(faked(() => lookupAddress(entry, "10 Main St"), () => ({ error: { code: 400, message: "Cannot perform query." } })), error => error instanceof PortalError && error.status === 400);
  await assert.rejects(faked(() => portalOf(entry).view(entry), () => ({ error: { code: 404 } })), error => error instanceof PortalError && error.status === 404);
});

test("a list that does not say when it changed gives its newest record instead", async () => {
  const layer = { name: "Cases", fields: [{ name: "SEEN", alias: "Seen", type: "esriFieldTypeDate" }, { name: "ADDR", type: "esriFieldTypeString" }] };
  const newest = rows([{ SEEN: Date.parse("2026-12-28T09:00:00Z") }]);
  const view = (more = {}) => faked(() => portalOf(entry).view(entry), query => (query ? newest : { ...layer, ...more })).then(({ result }) => result);
  assert.deepEqual([(await view()).rowsUpdatedAt, (await view()).newestRecord], [null, "2026-12-28"]);
  // Even this one-row question has a filter: the last two years.
  const { asked } = await faked(() => portalOf(entry).view(entry), query => (query ? newest : layer));
  assert.match(asked[1].query.get("where"), /^SEEN >= TIMESTAMP '20\d\d-01-01 05:00:00' AND SEEN IS NOT NULL$/);
  const dated = await view({ editingInfo: { dataLastEditDate: 1798372675381 } });
  assert.deepEqual([dated.rowsUpdatedAt, dated.newestRecord], [1798372675, null]);
  assert.deepEqual(dated.columns.map(column => column.dataTypeName), ["date", "text"]);
});

test("a portal that has had too many requests says to wait, whichever way it says so", async () => {
  const refusal = { error: { code: 429, message: "Too many requests." } };
  const about = await faked(() => lookupAddress(entry, "10 Main St").catch(error => error), () => refusal);
  assert.ok(about.result instanceof PortalError);
  assert.match(about.result.message, /Wait a minute, then try again/);
});
