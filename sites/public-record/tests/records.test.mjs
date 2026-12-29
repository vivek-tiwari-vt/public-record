// Run: node --test sites/public-record/tests/
// The trust rules, against a fake catalog and portal.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { actionDefinitions } from "../js/action-definitions.js";
import { listsPeople, namesPerson, shownColumns } from "../js/lookup.js";
import { coveredPlaces, describeDataset, findDatasets, findPlace, inBorough, lookUp, lookupPlaces, placeGroups, queryDataset, sameBuilding } from "../js/records.js";

const OAKLAND = "data.oaklandca.gov";
const DAY = 86400000;
const ago = days => new Date(Date.now() - days * DAY).toISOString();
const VALUES = { top: [{ item: "JOHN Q PUBLIC", count: "50" }] };
const COLUMNS = [["kind", "text"], ["owner_name", "text"], ["n", "number"], ["seen_on", "calendar_date"], [":@computed", "number"]].map(([fieldName, dataTypeName]) => ({ fieldName, name: fieldName, dataTypeName, cachedContents: VALUES }));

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

test("a place on ArcGIS is covered only by its approved lists, and no choice opens another", async () => {
  const { portals } = JSON.parse(await readFile(new URL("../data/portals.json", import.meta.url), "utf8"));
  const { entries } = JSON.parse(await readFile(new URL("../data/registry.json", import.meta.url), "utf8"));
  const places = portals.filter(portal => portal.kind === "arcgis");
  assert.equal(places.length, 9);
  for (const { place, domain } of places) {
    const mine = entries.filter(entry => entry.portal === domain);
    assert.equal(Boolean(findPlace(place).portal), mine.some(entry => entry.verified), place);
    assert.ok(!coveredPlaces().includes(place), place);
    // Asked for a kind it has no list of, the site says so and sends nothing.
    if (findPlace(place).portal) {
      const none = await faked(() => findDatasets({ place, topic: "other", keywords: "parking tickets" }));
      assert.deepEqual([none.result.ok, none.asked.length], [false, 0], place);
      assert.match(none.result.reason, /no checked dataset of parking tickets for .* It has: .* It cannot search/);
    }
    for (const id of ["aaaa-1111", ...mine.filter(entry => !entry.verified).map(entry => entry.dataset_id)]) {
      const query = { portal: domain, dataset_id: id };
      for (const read of [() => queryDataset({ ...query, filters }, chosen), () => describeDataset(query, chosen)]) {
        const { result, asked } = await faked(read);
        assert.deepEqual([result.ok, asked.length], [false, 0], `${place} ${id}`);
      }
    }
  }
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
  for (const column of ["owner_name", "nope", "kind; drop"]) {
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
  assert.equal(await where("kind", "contains", "oak"), "upper(kind) like '%OAK%'");
  for (const value of ["%", "50%", "a_b", "--", "ab\\"]) assert.match(await where("kind", "contains", value), /without the sign/);
  assert.match(await where("kind", "eq", "ab\\"), /without the sign/);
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

test("a known topic is searched under each name cities give it, and each list is offered once", async () => {
  const results = [candidate("aaaa-0001", { name: "Code Complaint Cases", description: "<b><p>All cases.</p></b>" }), candidate("aaaa-0002", { name: "Parks" })];
  const { result, asked } = await faked(() => findDatasets({ place: "Oakland", topic: "violations" }), { results });
  assert.deepEqual(asked.map(url => url.searchParams.get("q")), ["code violations", "code complaints", "code enforcement", "code compliance"]);
  assert.deepEqual(result.datasets.map(({ dataset_id: id, description }) => [id, description]), [["aaaa-0001", "All cases."]]);
});

test("a list of inspections counts as food inspections when its publisher says so", async () => {
  const about = "Findings of restaurant inspections.";
  const results = [candidate("aaaa-0001", { name: "Sanitary Inspections", description: about }), candidate("aaaa-0002", { name: "Pool Inspections" }), candidate("aaaa-0003", { name: "Grants", description: about })];
  const { result } = await faked(() => findDatasets({ place: "Oakland", topic: "food_inspections" }), { results });
  assert.deepEqual(result.datasets.map(({ dataset_id: id }) => id), ["aaaa-0001"]);
});

test("a search that finds nothing suggests the words a city would use", async () => {
  const typed = await faked(() => findDatasets({ place: "Oakland", topic: "other", keywords: "parking tickets" }));
  assert.match(typed.result.reason, /no current dataset for that\. .*another word/);
  const known = await faked(() => findDatasets({ place: "Oakland", topic: "permits" }));
  assert.doesNotMatch(known.result.reason, /another word/);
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

test("a checked dataset gives only its approved columns, to filter, sort or read", async () => {
  const columns = ["address", "issue_date", "permit_status", "permit_", "permit_type", "work_description", "ward"].map(name => ({ fieldName: name, name, dataTypeName: "text", cachedContents: VALUES }));
  const permits = { portal: "data.cityofchicago.org", dataset_id: "ydr8-5enu" };
  const described = await faked(() => describeDataset(permits), { view: { columns } });
  assert.deepEqual([described.result.verified, described.result.columns.some(({ column }) => column === "work_description")], [true, false]);
  for (const query of [{ filters: [{ column: "work_description", op: "contains", value: "tenant" }] }, { filters: [{ column: "permit_status", op: "eq", value: "ACTIVE" }], order_by: "work_description" }]) {
    const { result, asked } = await faked(() => queryDataset({ ...permits, ...query }), { view: { columns } });
    assert.deepEqual([result.ok, asked.length], [false, 1]);
  }
});

test("values of an unchecked dataset are given only after the visitor chose it", async () => {
  const dataset = { portal: OAKLAND, dataset_id: "aaaa-1111" };
  const action = actionDefinitions().find(({ name }) => name === "describe_dataset");
  const before = await faked(() => action.execute(dataset));
  assert.ok(before.result.ok && !JSON.stringify(before.result).includes("JOHN"));
  assert.ok(JSON.stringify((await faked(() => describeDataset(dataset, chosen))).result).includes("JOHN"));
  assert.equal((await faked(() => describeDataset({ ...dataset, portal: "al-amcc.data.socrata.com" }))).asked.length, 0);
});

test("columns about people are recognised, and approved columns are not", async () => {
  for (const name of ["name", "Name", "full_name", "party_name", "grantor", "grantee", "taxpayer_name", "licensee_name", "employee_name", "contractor_full_name", "resident", "renter", "leaseholder", "defendant", "mailing_address", "fax", "cell", "vin", "tag_number", "license_plate", "plate", "Owner Name", "lessor", "mobile", "tel_no", "mail_address", "E-Mail", "lname", "fname", "surname", "name_1", "customer_name", "permittee", "permit_holder", "proprietor", "requestor", "registrant", "first", "last", "candlast", "contributor_name", "contributor_address", "home_address", "subject_name", "lobbyistname", "filer_name", "case_name", "petitioner_name", "legal_name", "contractsigner4firstname", "city_official_last_name", "lobbyist_address", "tran_naml", "tran_namf", "person_corp_name", "claimant", "examiner_name", "name_of_person_with_controlling_interest_in_business", "names_of_persons_who_received_a_grant_or_loan", "board_chairperson"]) assert.ok(namesPerson(name), name);
  for (const name of ["street_name", "dba_name", "business_name", "residential_units", "cancelled_date", "template", "license_type", "animal_s_name", "agency", "case_number", "license_number", "ownership_type", "president", "lieutenant_governor", "lesser_amount", "mobile_food_facility", "tag_notes", "stname", "on_street_name", "project_name", "agency_name", "pet_name", "species_name", "last_updated", "permitname", "court_name", "landmark_name", "sec_contributory_cause", "restname", "offense_name"]) assert.ok(!namesPerson(name), name);
  for (const name of ["student_count", "number_of_employees", "registered_voters"]) assert.ok(!namesPerson(name, "number"), name);
  assert.ok(namesPerson("phone", "number"));
  const { entries } = JSON.parse(await readFile(new URL("../data/registry.json", import.meta.url), "utf8"));
  for (const entry of entries.filter(({ verified }) => verified)) for (const column of shownColumns(entry.roles)) assert.ok(!namesPerson(column), `${entry.place} ${column}`);
});

test("a search that finds only the checked dataset says so", async () => {
  const results = [{ resource: { id: "22u3-xenr", name: "Building Violations", provenance: "official", data_updated_at: ago(1) }, metadata: { domain: "data.cityofchicago.org" } }];
  const { result } = await faked(() => findDatasets({ place: "Chicago", topic: "other", keywords: "building violations" }), { results });
  assert.match(result.reason, /already checked Building Violations/i);
  const food = [{ resource: { id: "43nn-pn8j", name: "DOHMH New York City Restaurant Inspection Results", provenance: "official", data_updated_at: ago(1) }, metadata: { domain: "data.cityofnewyork.us" } }];
  assert.match((await faked(() => findDatasets({ place: "New York City", topic: "other", keywords: "food inspections" }), { results: food })).result.reason, /already checked/);
  assert.ok(result.portal_url);
  const others = [...results, { ...results[0], resource: { ...results[0].resource, id: "aaaa-0009", name: "Ordinance Violations" } }];
  const more = await faked(() => findDatasets({ place: "Chicago", topic: "other", keywords: "building violations" }), { results: others });
  assert.deepEqual([more.result.datasets.map(({ name }) => name), /already checked/.test(more.result.warnings.join(" "))], [["Ordinance Violations"], true]);
});

test("a checked dataset that does not fit the search is never called a match", async () => {
  const requests = (id, domain) => [{ resource: { id, name: "311 Service Requests", description: "All requests", provenance: "official", data_updated_at: ago(1) }, metadata: { domain } }];
  for (const [place, topic, keywords, id, domain] of [["Chicago", "other", "pet licenses", "v6vf-nfxy", "data.cityofchicago.org"], ["Dallas", "violations", "", "d7e7-envw", "www.dallasopendata.com"]]) {
    const { result } = await faked(() => findDatasets({ place, topic, keywords }), { results: requests(id, domain) });
    assert.deepEqual([result.ok, /no current dataset/.test(result.reason), Boolean(result.portal_url)], [false, true, true], place);
  }
});

test("a broken reply is a plain refusal, not a crash", async () => {
  const query = () => queryDataset({ portal: OAKLAND, dataset_id: "aaaa-1111", filters }, chosen);
  assert.equal((await faked(query, { view: { columns: undefined } })).result.portal_failed, true);
  assert.equal((await faked(query, { count: "none" })).result.portal_failed, true);
  const real = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response("<html>");
    assert.equal((await query()).portal_failed, true);
    globalThis.fetch = async address => Response.json(address.includes("/api/views") ? { name: "Trees", columns: COLUMNS } : { message: "not a list" });
    assert.equal((await query()).portal_failed, true);
    assert.equal((await findDatasets({ place: "Oakland", topic: "other", keywords: "tree" })).portal_failed, true);
    globalThis.fetch = async address => (address.includes("/api/views") ? Response.json({ name: "Trees", columns: COLUMNS, rowsUpdatedAt: Date.now() / 1000 }) : Response.json({ errorCode: "query.soql.no-such-column" }, { status: 400 }));
    assert.deepEqual((await query()).valid_columns, ["kind", "n", "seen_on"]);
  } finally {
    globalThis.fetch = real;
  }
});

test("a lookup passes on what the visitor must know, and never a list too long to send", async () => {
  const real = globalThis.fetch;
  const { entries } = JSON.parse(await readFile(new URL("../data/registry.json", import.meta.url), "utf8"));
  const look = async (place, topic, address, groups) => {
    const { roles } = entries.find(entry => entry.place === place && entry.topic === topic);
    const columns = Object.entries(roles).filter(([role, column]) => role !== "address_mode" && column).map(([, fieldName]) => ({ fieldName }));
    globalThis.fetch = async url => (url.includes("/api/views") ? Response.json({ columns, rowsUpdatedAt: Date.now() / 1000 }) : Response.json(new URL(url).searchParams.has("$group") ? groups(roles) : [{}]));
    return lookUp({ place, topic, address });
  };
  try {
    const blank = await look("Chicago", "permits", "4725 S Michigan Ave", roles => [{ [roles.address ?? "x"]: "4725 S MICHIGAN AVE", ...Object.fromEntries(Object.entries(roles).map(([role, column]) => [column, { house_number: "4725", street_direction: "S", street_name: "MICHIGAN AVE" }[role]]).filter(([, value]) => value)), n: "12" }]);
    assert.deepEqual([blank.total, blank.open, /12 of these records have no status/.test(blank.warnings.join(" "))], [12, 0, true]);
    const grades = await look("New York City", "food_inspections", "200 Broadway, Manhattan", roles => [{ ...Object.fromEntries(Object.values(roles).filter(column => typeof column === "string").map(column => [column, "200"])), [roles.status]: undefined, n: "28" }]);
    assert.deepEqual([grades.open, /open count/.test(grades.warnings.join(" "))], [null, false]);
    // "Manhattan" as the place, and a city typed without a comma.
    const boro = await look("New York City", "permits", "200 Broadway, Manhattan", () => []);
    const same = await lookUp({ place: "Manhattan", topic: "permits", address: "200 Broadway New York, NY 10038" });
    assert.deepEqual([boro, same].map(({ recheck_url: url }) => new URLSearchParams(url.split("#check?")[1]).get("address")), ["200 Broadway, Manhattan", "200 Broadway, Manhattan"]);
    const nameless = await look("New York City", "service_requests", "200 Broadway, Manhattan", roles => [{ [roles.address]: "200 BROADWAY", [roles.area]: "Unspecified", n: "3" }]);
    assert.deepEqual([nameless.total, /No matching records/.test(nameless.warnings.join(" ")), /Not counted here: 3 in all/.test(nameless.warnings.join(" "))], [0, true, true]);
    const none = await look("Los Angeles", "violations", "1600 N Vine St", () => []);
    assert.match(none.warnings.join(" "), /open cases only/);
    const many = await look("Chicago", "violations", "4725 S Michigan Ave", roles => Array.from({ length: 999 }, (_, i) => ({ [roles.address]: `4725 S MICHIGAN AVE UNIT ${i}`, n: "1" })));
    assert.deepEqual([many.total, many.matched.length, many.spellings], [999, 5, 999]);
    assert.ok(JSON.stringify(many).length < 60000);
  } finally {
    globalThis.fetch = real;
  }
});

test("search words cannot loosen the search for a known topic", async () => {
  const { result } = await faked(() => findDatasets({ place: "Oakland", topic: "violations", keywords: "code violations" }), { results: [candidate("aaaa-0001", { name: "Requests About Weeds", description: "Some are code violations." })] });
  assert.deepEqual([result.ok, /no current dataset/.test(result.reason), /another word/.test(result.reason)], [false, true, false]);
});

test("a list of individual people is never offered or read", async () => {
  const columns = ["incidentnum", "arresteename", "nickname", "haddress"].map(fieldName => ({ fieldName, name: fieldName, dataTypeName: "text" }));
  const results = [candidate("aaaa-0001", { columns_field_name: columns.map(({ fieldName }) => fieldName) }), candidate("aaaa-0002", { columns_field_name: ["tree_id"] })];
  const { result } = await faked(() => findDatasets({ place: "Oakland", topic: "other", keywords: "tree" }), { results });
  assert.deepEqual(result.datasets.map(({ dataset_id: id }) => id), ["aaaa-0002"]);
  // The portal has that list, so the site must not say that there is none.
  assert.match(result.warnings.join(" "), /left out some lists, because they may describe individual people/);
  const only = await faked(() => findDatasets({ place: "Oakland", topic: "other", keywords: "tree" }), { results: results.slice(0, 1) });
  assert.deepEqual([only.result.ok, /individual people/.test(only.result.reason), /no current dataset/.test(only.result.reason)], [false, true, false]);
  for (const read of [() => describeDataset({ portal: OAKLAND, dataset_id: "aaaa-0001" }, chosen), () => queryDataset({ portal: OAKLAND, dataset_id: "aaaa-0001", filters: [{ column: "incidentnum", op: "eq", value: "1" }] }, chosen)]) {
    const refused = await faked(read, { view: { columns } });
    assert.deepEqual([/individual people/.test(refused.result.reason), refused.asked.length], [true, 1]);
  }
  const list = (...names) => names.map(name => ({ fieldName: name, name, dataTypeName: "text" }));
  assert.ok(listsPeople("Sex Offenders", list("last", "block")));
  assert.ok(listsPeople("Log", [{ fieldName: "ar_nm", name: "Arrestee Name", dataTypeName: "text" }]));
  assert.ok(listsPeople("Cases", list("age", "race", "incident_street")));
  assert.ok(listsPeople("Contributions", list("contributor_city", "amount")));
  assert.ok(listsPeople("Contributions to out-of-state political committees", list("address", "employer")));
  assert.ok(listsPeople("Election Ballot Applications", list("street", "party")));
  assert.ok(listsPeople("Uniform Commercial Code (UCC) Debtor Information", list("address1")));
  assert.ok(!listsPeople("Building Code Scofflaw List", list("defendant_owner", "address")));
  assert.ok(!listsPeople("Animal intakes", list("breed", "sex", "found_location")));
  assert.ok(!listsPeople("Jail totals", [{ fieldName: "inmate_count", name: "inmate_count", dataTypeName: "number" }]));
  assert.ok(!listsPeople("Streets", list("alias", "street_name")));
  assert.ok(!listsPeople("Permits", list("building_height", "address", "legal_age")));
  assert.ok(!listsPeople("Crashes", list("prim_contributory_cause", "street_name")));
});

test("every no says which lists the address lookup has from that place", async () => {
  const no = async args => (await faked(() => findDatasets(args), { results: [] })).result.reason;
  assert.match(await no({ place: "San Francisco", topic: "permits" }), /address lookup has no list from San Francisco\.$/);
  // Chicago is in Cook County, so "no address there" would be untrue.
  assert.match(await no({ place: "Cook County", topic: "permits" }), /address lookup has no list from Cook County\.$/);
  assert.match(await no({ place: "Dallas", topic: "violations" }), /From Dallas, the address lookup has only: 311 service requests\.$/);
  assert.match(await no({ place: "Boston", topic: "food_inspections" }), /address lookup has no list from there/);
  assert.match(await no({ place: "Detroit", topic: "violations" }), /It has: 311 service requests\. It reads them one address at a time\./);
  const { result } = await faked(() => lookUp({ place: "San Francisco", topic: "violations", address: "1 Main St" }));
  assert.match(result.reason, /address lookup has no list from San Francisco\.$/);
});

test("the next lookup about an address stays in the borough the last one found", () => {
  const next = (address, ...matched) => sameBuilding("New York City", address, matched);
  assert.equal(next("200 Broadway", "200 BROADWAY (Manhattan)"), "200 Broadway, Manhattan");
  assert.equal(next("111 4th Ave", "111 4 AVENUE (BROOKLYN)", "111 4 AVE (BROOKLYN)"), "111 4th Ave, Brooklyn");
  // With or without a comma, the city after the street is not part of its name.
  for (const end of [" New York, NY 10038", " New York NY 10038", ", New York, NY 10038", ", New York"]) {
    assert.equal(next(`200 Broadway${end}`, "200 BROADWAY (Manhattan)"), "200 Broadway, Manhattan", end);
    assert.equal(inBorough("New York City", `200 Broadway${end}`, "Brooklyn"), "200 Broadway, Brooklyn", end);
  }
  // A borough the visitor typed stays, and two boroughs or none leave the question open.
  assert.equal(next("200 Broadway, Brooklyn, NY 11211", "200 BROADWAY (MANHATTAN)"), "200 Broadway, Brooklyn, NY 11211");
  assert.equal(next("200 Broadway", "200 BROADWAY (MANHATTAN)", "200 BROADWAY (BROOKLYN)"), "200 Broadway");
  assert.equal(next("200 Broadway"), "200 Broadway");
  assert.equal(sameBuilding("Chicago", "4725 S Michigan Ave", ["4725 S MICHIGAN AVE"]), "4725 S Michigan Ave");
});

test("a year or a word that a portal could misread is refused before any request", async () => {
  for (const more of [{ year: 1800 }, { year: "2024" }, { mentions: ["50%"] }, { mentions: ["a_b"] }, { mentions: ["ab"] }, { mentions: Array(9).fill("mice") }]) {
    const { result, asked } = await faked(() => lookUp({ place: "Chicago", topic: "violations", address: "4725 S Michigan Ave", ...more }));
    assert.deepEqual([result.ok, asked.length], [false, 0], JSON.stringify(more));
  }
});

test("the city menu holds every place once, and only an approved one offers an address lookup", () => {
  const { checked, searchable, outside } = placeGroups();
  const places = list => list.map(item => item.place).sort();
  assert.deepEqual(places(checked), lookupPlaces().map(item => item.place).sort());
  // A city on ArcGIS has approved lists but cannot be searched, so the menu is both kinds together.
  assert.deepEqual(places([...checked, ...searchable]), [...new Set([...lookupPlaces().map(item => item.place), ...coveredPlaces()])].sort());
  for (const { place } of [...checked, ...searchable]) assert.equal(findPlace(place).portal?.place, place);
  for (const { place } of outside) assert.match(findPlace(place).reason, /does not publish its records in the catalog/);
  assert.equal(searchable.find(item => item.place === "Reading").label, "Reading, PA");
});
