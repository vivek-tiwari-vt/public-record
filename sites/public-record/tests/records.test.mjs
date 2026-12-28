// Run: node --test sites/public-record/tests/
// The trust rules, against a fake catalog and portal.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { actionDefinitions } from "../js/action-definitions.js";
import { describeDataset, findDatasets, findPlace, lookUp, queryDataset } from "../js/records.js";

const OAKLAND = "data.oaklandca.gov";
const DAY = 86400000;
const ago = days => new Date(Date.now() - days * DAY).toISOString();
const COLUMNS = [["kind", "text"], ["owner_name", "text"], ["n", "number"], ["seen_on", "calendar_date"], [":@computed", "number"]].map(([fieldName, dataTypeName]) => ({ fieldName, name: fieldName, dataTypeName }));

/** Run work with fetch replaced, and return its result and the URLs it asked for. */
async function faked(work, { results = [], view = {}, count = 3, rows = [{ kind: "Tree" }], status = 200 } = {}) {
  const real = globalThis.fetch;
  const asked = [];
  globalThis.fetch = async address => {
    const url = new URL(address);
    asked.push(url);
    if (status !== 200) return Response.json({}, { status });
    if (url.pathname.startsWith("/api/catalog")) return Response.json({ results });
    if (url.pathname.startsWith("/api/views")) return Response.json({ name: "Trees", columns: COLUMNS, rowsUpdatedAt: Date.now() / 1000, ...view });
    return Response.json(url.searchParams.get("$select") === "count(*) as n" ? [{ n: String(count) }] : rows);
  };
  try {
    return { result: await work(), asked };
  } finally {
    globalThis.fetch = real;
  }
}
const candidate = (id, more = {}) => ({ resource: { id, name: "Street trees", description: "", provenance: "official", data_updated_at: ago(3), ...more }, metadata: { domain: OAKLAND }, classification: {} });
const filters = [{ column: "kind", op: "contains", value: "tree" }];
const chosen = () => true;

test("the site's copy of the registry and the portals is the reviewed one", async () => {
  for (const name of ["registry.json", "portals.json"]) {
    assert.equal(await readFile(new URL(`../data/${name}`, import.meta.url), "utf8"), await readFile(new URL(`../../../registry/${name}`, import.meta.url), "utf8"), name);
  }
});

test("a place is matched by name, never guessed", () => {
  assert.equal(findPlace("chicago, Illinois").portal.domain, "data.cityofchicago.org");
  assert.equal(findPlace("The Bronx").portal.domain, "data.cityofnewyork.us");
  assert.equal(findPlace("Kansas City, Kansas").portal, undefined);
  assert.match(findPlace("Boston").reason, /does not publish/);
  assert.deepEqual(findPlace("Chicgo").nearest, ["Chicago"]);
});

test("nothing is read from an unchecked dataset until the visitor chooses it", async () => {
  const query = { portal: OAKLAND, dataset_id: "aaaa-1111", filters };
  const refused = await faked(() => queryDataset(query));
  assert.deepEqual([refused.result.ok, refused.result.needs_choice, refused.asked.length], [false, true, 0]);
  const allowed = await faked(() => queryDataset(query, (portal, id) => portal === OAKLAND && id === "aaaa-1111"));
  assert.deepEqual([allowed.result.ok, allowed.result.verified, allowed.result.total], [true, false, 3]);
});

test("another site can never read an unchecked dataset", async () => {
  const action = actionDefinitions().find(({ name }) => name === "query_dataset");
  const { result, asked } = await faked(() => action.execute({ portal: OAKLAND, dataset_id: "aaaa-1111", filters }));
  assert.deepEqual([result.ok, asked.length], [false, 0]);
});

test("columns are checked before any query, and columns that name people are never used", async () => {
  for (const column of ["owner_name", "plate", "nope", "kind; drop"]) {
    const { result, asked } = await faked(() => queryDataset({ portal: OAKLAND, dataset_id: "aaaa-1111", filters: [{ column, op: "eq", value: "x" }] }, chosen));
    assert.equal(result.ok, false, column);
    assert.ok(asked.every(url => url.pathname.startsWith("/api/views")), column);
    assert.ok(!result.valid_columns.includes("owner_name"));
  }
  const { asked } = await faked(() => queryDataset({ portal: OAKLAND, dataset_id: "aaaa-1111", filters }, chosen));
  assert.ok(asked.every(url => !/owner/.test(url.search)));
  const { result } = await faked(() => describeDataset({ portal: OAKLAND, dataset_id: "aaaa-1111" }));
  assert.deepEqual(result.columns.map(({ column }) => column), ["kind", "n", "seen_on"]);
});

test("code writes the query, and values cannot break out of it", async () => {
  const where = async (column, op, value) => {
    const { result, asked } = await faked(() => queryDataset({ portal: OAKLAND, dataset_id: "aaaa-1111", filters: [{ column, op, value }], limit: 500 }, chosen));
    assert.ok(asked.slice(1).every(url => url.searchParams.get("$where") && Number(url.searchParams.get("$limit")) <= 20));
    return result.ok ? asked[1].searchParams.get("$where") : result.reason;
  };
  assert.equal(await where("kind", "eq", "O'Neil' or 1=1"), "upper(kind) = 'O''NEIL'' OR 1=1'");
  assert.equal(await where("kind", "contains", "50%"), "upper(kind) like '%50_%'");
  assert.equal(await where("n", "gte", "5"), "n >= 5");
  assert.match(await where("n", "eq", "5 or 1=1"), /not one/);
  assert.equal(await where("seen_on", "gt", "2026-01-31"), "seen_on > '2026-01-31T23:59:59'");
  assert.match(await where("seen_on", "eq", "yesterday"), /holds dates/);
  assert.match(await where("kind", "gt", "a"), /holds text/);
  assert.match((await faked(() => queryDataset({ portal: OAKLAND, dataset_id: "aaaa-1111", filters: [] }, chosen))).result.reason, /at least one filter/);
});

test("a search keeps only current, official, matching datasets, in the catalog's order", async () => {
  const results = [candidate("aaaa-0001", { data_updated_at: ago(500) }), candidate("aaaa-0002", { provenance: "community" }), candidate("aaaa-0003", { name: "Budget" }), candidate("bbbb-0004"), candidate("aaaa-0005")];
  const { result } = await faked(() => findDatasets({ place: "Oakland", topic: "other", keywords: "tree" }), { results });
  assert.deepEqual([result.verified, result.datasets.map(({ dataset_id: id }) => id)], [false, ["bbbb-0004", "aaaa-0005"]]);
  const none = await faked(() => findDatasets({ place: "Oakland", topic: "other", keywords: "tree" }), { results: results.slice(0, 3) });
  assert.match(none.result.reason, /no current dataset/);
});

test("code picks the approved dataset, and lookups work on no other", async () => {
  const { result, asked } = await faked(() => findDatasets({ place: "Chicago", topic: "violations", keywords: "fees" }));
  assert.deepEqual([result.verified, result.datasets[0].dataset_id, asked.length], [true, "22u3-xenr", 1]);
  for (const [place, topic] of [["Dallas", "permits"], ["Montgomery County", "violations"], ["Oakland", "violations"]]) {
    const refused = await faked(() => lookUp({ place, topic, address: "1500 Marilla St" }));
    assert.deepEqual([refused.result.not_verified, refused.asked.length], [true, 0], place);
  }
});

test("old data and a silent portal are said plainly, and a changed dataset is not read", async () => {
  const old = await faked(() => queryDataset({ portal: OAKLAND, dataset_id: "aaaa-1111", filters }, chosen), { view: { rowsUpdatedAt: (Date.now() - 370 * DAY) / 1000 }, count: 0, rows: [] });
  assert.match(old.result.warnings.join(" "), /last updated 370 days ago.*No matching records/);
  const down = await faked(() => lookUp({ place: "Chicago", topic: "violations", address: "4725 S Michigan Ave" }), { status: 500 });
  assert.deepEqual([down.result.ok, down.result.portal_failed], [false, true]);
  const changed = await faked(() => lookUp({ place: "Chicago", topic: "violations", address: "4725 S Michigan Ave" }));
  assert.deepEqual([changed.asked.length, /checked again/.test(changed.result.reason)], [1, true]);
});

test("a result fits the runtime's limit", async () => {
  const rows = Array.from({ length: 20 }, () => Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`c${i}`, "é".repeat(900)])));
  const { result } = await faked(() => queryDataset({ portal: OAKLAND, dataset_id: "aaaa-1111", filters }, chosen), { rows });
  assert.ok(new TextEncoder().encode(JSON.stringify(result)).length <= 64000 && result.rows_cut);
});
