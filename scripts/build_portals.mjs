// Builds registry/portals.json: every Socrata portal with a dataset in the public catalog, and the
// ArcGIS portals written there by hand, which have no such catalog.
//   node scripts/build_portals.mjs
// place, state and aliases are written by hand in portals.json and kept by each rebuild. A portal
// without a place is listed but never matched, and the script names it so a person can add one.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const CATALOG = "https://api.us.socrata.com/api/catalog/v1";
const PAGE = 1000;
const MAX_PAGES = 40;
// The catalog comes sorted by dataset ID and can start at any ID, so eight slices load side by side.
const STARTS = ["", "5", "8", "c", "g", "m", "r", "v"];
const file = path.resolve(import.meta.dirname, "../registry/portals.json");

async function getJson(url, tries = 3) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (response.ok) return await response.json();
      if (response.status < 500 && response.status !== 429) throw Object.assign(new Error(`${response.status}`), { final: true });
      throw new Error(`${response.status}`);
    } catch (error) {
      if (error.final || attempt === tries) throw error;
      await new Promise(resolve => setTimeout(resolve, attempt * 1000));
    }
  }
}

const SKIP = /demo|sandbox|staging|test|integration-|[-.](uat|dev|train)\.|^(internal|priv)|-uat|-internal/;

const portals = new Map();
const skipped = new Set();
let read = 0;
async function readSlice(start, end) {
  let last = start;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { results } = await getJson(`${CATALOG}?${new URLSearchParams({ only: "datasets", limit: PAGE, scroll_id: last })}`);
    const mine = results.filter(({ resource }) => !end || resource.id < end);
    read += mine.length;
    for (const { metadata } of mine) {
      if (SKIP.test(metadata.domain)) skipped.add(metadata.domain);
      else portals.set(metadata.domain, (portals.get(metadata.domain) ?? 0) + 1);
    }
    if (mine.length < PAGE) return true;
    last = results.at(-1).resource.id;
  }
  return false;
}
const complete = (await Promise.all(STARTS.map((start, index) => readSlice(start, STARTS[index + 1])))).every(Boolean);

const known = JSON.parse(await readFile(file, "utf8").catch(() => '{"portals":[]}')).portals;
const old = new Map(known.map(portal => [portal.domain, portal]));
const byHand = known.filter(portal => portal.kind === "arcgis");
const rows = [...portals].map(([domain, datasets]) => {
  const { place = null, state = null, aliases = [] } = old.get(domain) ?? {};
  return { domain, place, state, aliases, datasets };
}).concat(byHand);
rows.sort((a, b) => a.domain.localeCompare(b.domain));
// Two portals with one name would make a place ambiguous.
const taken = new Map();
for (const { domain, place, aliases } of rows) {
  for (const name of place ? new Set([place, ...aliases].map(text => text.toLowerCase())) : []) {
    if (taken.has(name)) throw new Error(`"${name}" names both ${taken.get(name)} and ${domain}. Fix portals.json.`);
    taken.set(name, domain);
  }
}
const text = `${JSON.stringify({ built: new Date().toISOString().slice(0, 10), catalog_entries_read: read, catalog_read_completely: complete, portals: rows }, null, 1)}\n`;
await writeFile(file, text);
await writeFile(new URL("../sites/public-record/data/portals.json", import.meta.url), text); // the site's own copy
console.log(`Read ${read} datasets${complete ? "" : " (stopped early)"}: ${rows.length} portals, ${skipped.size} demo and test domains skipped.`);
const unnamed = rows.filter(row => !row.place);
console.log(`${rows.length - unnamed.length} have a place name. Never matched, because they have none: ${unnamed.map(row => row.domain).join(", ") || "none"}`);
