// The four reads this site offers. The page, its assistant and other sites all use them.
//
// The trust rule lives here, not in the assistant's instructions:
//   1. Code picks the dataset for a (place, topic) that the owner has approved.
//   2. Any other dataset is only a candidate until the visitor chooses it.
//   3. With no current candidate, the answer is that there is none.
import portalData from "../data/portals.json" with { type: "json" };
import registryData from "../data/registry.json" with { type: "json" };
import { parseAddress, streetOf, typedArea } from "./address.js";
import { listsPeople, lookupAddress, namesPerson, shownColumns } from "./lookup.js";
import { getJson, getRows, PortalError, portalOf, queryUrl } from "./portals.js";

// search: the names cities give the topic. about: what a dataset's name must say. kind: a name that is
// enough when the publisher's own description says the rest, as for Cambridge's "Sanitary Inspections".
export const TOPICS = {
  violations: { label: "building violations", search: ["code violations", "code complaints", "code enforcement", "code compliance"], about: /violation|code (enforcement|compliance|case|complaint)/i },
  permits: { label: "building permits", search: ["building permits"], about: /permit/i },
  food_inspections: { label: "food inspections", search: ["food inspections"], about: /food|restaurant/i, kind: /inspection/i },
  service_requests: { label: "311 service requests", search: ["311 service requests"], about: /\b311\b|service request/i },
};

const CATALOG = "https://api.us.socrata.com/api/catalog/v1";
const NOT_COVERED = { Boston: "MA", Philadelphia: "PA", Detroit: "MI", "San Diego": "CA", Nashville: "TN" };
const DAY = 86400000;
const MAX_CANDIDATE_AGE = 400;
const OLD_AFTER = 365;
const MAX_ROWS = 20;
const MAX_COLUMNS = 12;
const MAX_TEXT = 300;
const MAX_BYTES = 60000;
const MAX_SPELLINGS = 5;
const STATES = Object.fromEntries("AL Alabama,AK Alaska,AZ Arizona,AR Arkansas,CA California,CO Colorado,CT Connecticut,DE Delaware,FL Florida,GA Georgia,HI Hawaii,ID Idaho,IL Illinois,IN Indiana,IA Iowa,KS Kansas,KY Kentucky,LA Louisiana,ME Maine,MD Maryland,MA Massachusetts,MI Michigan,MN Minnesota,MS Mississippi,MO Missouri,MT Montana,NE Nebraska,NV Nevada,NH New Hampshire,NJ New Jersey,NM New Mexico,NY New York,NC North Carolina,ND North Dakota,OH Ohio,OK Oklahoma,OR Oregon,PA Pennsylvania,RI Rhode Island,SC South Carolina,SD South Dakota,TN Tennessee,TX Texas,UT Utah,VT Vermont,VA Virginia,WA Washington,WV West Virginia,WI Wisconsin,WY Wyoming".split(",").map(state => [state.slice(3).toUpperCase(), state.slice(0, 2)]));

const approved = registryData.entries.filter(entry => entry.verified);
// The catalog this site searches lists only Socrata portals. A place on ArcGIS has its approved lists and nothing else.
const covered = portalData.portals.filter(portal => portal.place && (portal.kind !== "arcgis" || approved.some(entry => entry.portal === portal.domain)));
const notCovered = Object.entries(NOT_COVERED).filter(([place]) => !covered.some(portal => portal.place === place));
const plain = text => String(text ?? "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
const short = (text, length = MAX_TEXT) => (text.length > length ? `${text.slice(0, length - 1)}…` : text);
const refuse = (reason, more = {}) => ({ ok: false, reason, ...more });
const day = time => new Date(time).toISOString().slice(0, 10);

/** The places with an address lookup, each with its topics. */
export const lookupPlaces = () => [...Map.groupBy(approved, entry => entry.place)].map(([place, entries]) => ({ place, topics: entries.map(entry => entry.topic) }));

/** The typed street in one borough. A city typed after the street goes, or "200 Broadway New York" would become the street. */
export const inBorough = (place, address, area) => `${streetOf(address, approved.find(entry => entry.place === place)?.cities ?? [place])}, ${area}`;

/**
 * The typed address with the borough its records were found in. New York has a 200 Broadway in Manhattan and
 * in Brooklyn, so without it the next lookup could be about another building.
 *
 * :param matched: The addresses the city's list had, each ending in its borough.
 */
export function sameBuilding(place, address, matched) {
  const areas = approved.find(entry => entry.place === place)?.areas ?? [];
  const found = areas.filter(area => matched.some(text => text.toUpperCase().endsWith(`(${area.toUpperCase()})`)));
  return typedArea(address, areas) || found.length !== 1 ? address : inBorough(place, address, found[0]);
}

/** Every place whose portal can be searched. */
export const coveredPlaces = () => covered.filter(portal => portal.kind !== "arcgis").map(portal => portal.place).sort();

const menuEntry = ([place, state]) => ({ place, label: !state || /\bState\b/.test(place) ? place : `${place}, ${state}` });

/**
 * Every place a visitor can pick, once each, by what this site can do there.
 *
 * :return: {checked, searchable, outside}: an address lookup, lists to choose from, or nothing to read.
 */
export function placeGroups() {
  const byName = (a, b) => a.label.localeCompare(b.label);
  const hasLookup = new Set(approved.map(entry => entry.portal));
  const groups = Object.groupBy(covered, portal => (hasLookup.has(portal.domain) ? "checked" : "searchable"));
  const list = portals => portals.map(portal => menuEntry([portal.place, portal.state])).sort(byName);
  return { checked: list(groups.checked), searchable: list(groups.searchable), outside: notCovered.map(menuEntry).sort(byName) };
}

const checkedLabels = portal => approved.filter(item => item.portal === portal.domain).map(item => TOPICS[item.topic].label).join(", ");
/**
 * What the address lookup has from this place. Every no says it, so that nobody, the chat included, offers more.
 * It speaks of lists, not of addresses: Cook County has none, yet Chicago is in it.
 */
const addressLookups = portal => {
  const has = checkedLabels(portal);
  return has ? `From ${portal.place}, the address lookup has only: ${has}.` : `The address lookup has no list from ${portal.place}.`;
};
const noneChecked = (portal, topic, words = "") => {
  const has = checkedLabels(portal);
  return `This site has no checked dataset of ${TOPICS[topic]?.label ?? (words || topic)} for ${portal.place}. ${has ? `It has: ${has}.` : addressLookups(portal)}`;
};
const approvedDataset = (portal, id) => approved.find(entry => entry.portal === portal && entry.dataset_id === id);

/**
 * Match a place name to one portal: the exact name or an alias, never a guess.
 *
 * :return: {portal} or {reason, nearest}.
 */
export function findPlace(text) {
  const typed = plain(text);
  const named = name => covered.filter(portal => [portal.place, ...portal.aliases].some(known => plain(known) === name));
  let found = named(typed);
  if (!found.length) {
    // "Chicago, Illinois" is Chicago, but "Kansas City, Kansas" is not the one in Missouri.
    const state = Object.keys(STATES).find(name => typed.endsWith(` ${name}`)) ?? "";
    if (state) found = named(typed.slice(0, -state.length - 1)).filter(portal => portal.state === STATES[state]);
  }
  if (found.length === 1) return { portal: found[0] };
  const pairs = word => new Set([...word].slice(1).map((letter, index) => word[index] + letter));
  const wanted = pairs(typed);
  const score = portal => Math.max(...[portal.place, ...portal.aliases].map(name => {
    const has = pairs(plain(name));
    return (2 * [...wanted].filter(pair => has.has(pair)).length) / (wanted.size + has.size || 1);
  }));
  const nearest = covered.map(portal => [score(portal), portal.place]).filter(([value]) => value > 0.4).sort((a, b) => b[0] - a[0]).slice(0, 5).map(([, place]) => place);
  const known = notCovered.some(([city]) => plain(city) === typed.replace(/ [A-Z]{2}$/, ""));
  return {
    reason: `${known ? `${text} does not publish its records in the catalog this site reads, so the address lookup has no list from there` : `This site does not cover "${short(String(text ?? ""), 60)}"`}.${nearest.length ? ` The closest names it covers: ${nearest.join(", ")}.` : ""}`,
    nearest,
  };
}

/** The facts about a dataset that go with every answer. */
function card(portal, id, view, entry) {
  return {
    name: entry?.name ?? view.name,
    publisher: entry?.publisher ?? view.attribution ?? portal,
    portal,
    dataset_id: id,
    url: portalOf(entry ?? {}).page({ portal, dataset_id: id }),
    updated: view.rowsUpdatedAt ? day(view.rowsUpdatedAt * 1000) : null,
    ...(view.newestRecord ? { newest_record: view.newestRecord } : {}),
    verified: Boolean(entry),
  };
}

const readView = (portal, id) => portalOf(approvedDataset(portal, id) ?? {}).view(approvedDataset(portal, id) ?? { portal, dataset_id: id });

/** What a visitor must know about an approved dataset before reading its records. */
const cautions = ({ caution, roles }) => [
  caution,
  roles.status ? null : "This list does not say whether a record is open or closed.",
  roles.record_id ? null : "This list has no record numbers.",
].filter(Boolean);

function ageWarning({ updated, newest_record: newest }) {
  const age = Math.floor((Date.now() - Date.parse(updated ?? newest)) / DAY);
  return age > OLD_AFTER ? [`${updated ? "This dataset was last updated" : "The newest record in this dataset is from"} ${age} days ago, on ${updated ?? newest}. Newer records may be missing.`] : [];
}

/** Turn a portal's failure into a plain reason. Anything else is a bug and is thrown. */
async function answering(work) {
  try {
    return fit(await work());
  } catch (error) {
    if (error instanceof PortalError) return refuse(error.message, { portal_failed: true });
    throw error;
  }
}

/** Shorten long text and drop the last rows until the result fits the runtime's 64 KB. */
function fit(result) {
  if (!result.rows) return result;
  result.rows = result.rows.map(row => Object.fromEntries(Object.entries(row).map(([column, value]) => [column, typeof value === "string" ? short(value) : value])));
  while (result.rows.length && new TextEncoder().encode(JSON.stringify(result)).length > MAX_BYTES) {
    result.rows.pop();
    result.rows_cut = true;
  }
  return result;
}

const catalogColumns = resource => (resource.columns_field_name ?? []).map((fieldName, index) => ({ fieldName, name: resource.columns_name?.[index] ?? fieldName, dataTypeName: String(resource.columns_datatype?.[index]).toLowerCase() }));

/**
 * Search one portal's catalog, in the catalog's own order, for current official datasets.
 *
 * :return: {datasets, checked, withheld}: up to five candidates, none of them verified, the
 *   approved entry that fits the search, if any, and whether lists about people were left out.
 */
async function searchCatalog(portal, topic, keywords) {
  const { search, about, kind } = TOPICS[topic] ?? {};
  let found;
  try {
    const lists = await Promise.all((keywords ? [keywords] : search).map(async words => (await getJson(`${CATALOG}?${new URLSearchParams({ domains: portal.domain, q: words, only: "datasets", limit: 10 })}`)).results));
    if (!lists.every(Array.isArray)) throw new PortalError("The catalog of city data sent an answer this site cannot read.");
    found = [...new Map(lists.flat().map(item => [item.resource.id, item])).values()];
  } catch (error) {
    if (error.status === 404) return { datasets: [] };
    throw error;
  }
  const parts = plain(keywords).split(" ").filter(word => word.length > 2 && !/^(THE|AND|FOR|DATA|CITY|ALL)$/.test(word)).map(word => word.replace(/S$/, ""));
  // The catalog also returns loose matches, so a checked dataset counts only when it fits.
  const checked = found.map(({ resource, metadata }) => approvedDataset(metadata.domain, resource.id)).find(entry => entry
    && (keywords ? parts.length && parts.every(word => plain(`${entry.name} ${TOPICS[entry.topic].label}`).includes(word)) : entry.topic === topic));
  const current = found.filter(({ resource, metadata, classification }) => {
    const text = [resource.name, resource.description, ...(classification?.domain_tags ?? []), ...(classification?.tags ?? [])].join(" ");
    // A description can mention violations in passing, so a known topic must be in the name.
    const onTopic = keywords ? parts.some(word => plain(text).includes(word)) : about.test(resource.name) || (kind?.test(resource.name) && about.test(text));
    return onTopic && resource.provenance === "official" && !metadata.domain.includes("demo.socrata.com")
      && Date.now() - Date.parse(resource.data_updated_at) <= MAX_CANDIDATE_AGE * DAY
      && !approvedDataset(metadata.domain, resource.id);
  });
  const open = current.filter(({ resource }) => !listsPeople(resource.name, catalogColumns(resource)));
  const datasets = open.slice(0, 5).map(({ resource, metadata }) => ({
    name: resource.name,
    publisher: resource.attribution || metadata.domain,
    portal: metadata.domain,
    dataset_id: resource.id,
    url: `https://${metadata.domain}/d/${resource.id}`,
    description: short(String(resource.description ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()),
    updated: day(resource.data_updated_at),
    verified: false,
  }));
  return { datasets, checked, withheld: open.length < current.length };
}

/** Find the approved dataset for a place and topic, or up to five candidates. */
export const findDatasets = ({ place, topic, keywords = "", skip_verified = false }) => answering(async () => {
  // A known topic has its own search words, so words sent along with it change nothing.
  const words = TOPICS[topic] || !plain(keywords) ? "" : String(keywords).trim();
  const { portal, reason, nearest } = findPlace(place);
  if (!portal) return refuse(reason, { nearest });
  const entry = approved.find(item => item.portal === portal.domain && item.topic === topic);
  if (entry && !skip_verified) {
    const dataset = card(entry.portal, entry.dataset_id, await readView(entry.portal, entry.dataset_id), entry);
    return { ok: true, place: portal.place, verified: true, datasets: [dataset], warnings: ageWarning(dataset) };
  }
  if (portal.kind === "arcgis") return refuse(`${noneChecked(portal, topic, words)} It reads them one address at a time. It cannot search the city's other lists.`, { portal_url: `https://${portal.domain}` });
  if (!TOPICS[topic] && !words) return refuse("Say what to look for, such as parking tickets or tree trimming.");
  const { datasets, checked, withheld } = await searchCatalog(portal, topic, words);
  const known = checked ? `This site has already checked ${checked.name}. Use the address lookup for ${TOPICS[checked.topic].label} in ${portal.place}.` : "";
  if (!datasets.length && withheld && !known) return refuse(`This site found lists in ${portal.place}'s portal, but they may describe individual people, so it does not offer them. ${addressLookups(portal)}`, { portal_url: `https://${portal.domain}` });
  if (!datasets.length) return refuse(known || `${portal.place}'s portal has no current dataset for that.${portal.place === "San Francisco" ? " San Francisco has only four lists in the catalog this site reads." : ""}${words ? " Cities have their own names for things, so try another word, such as solid waste for trash." : ""} ${addressLookups(portal)}`, { portal_url: `https://${portal.domain}` });
  return { ok: true, place: portal.place, verified: false, datasets, warnings: ["Nobody has checked these datasets for this site. The visitor must choose one before it is used.", ...(known ? [known] : []), ...(withheld ? ["This site left out some lists, because they may describe individual people."] : [])] };
});

// An approved dataset gives its approved columns and nothing else: the others can name people.
const usableColumns = (view, entry) => {
  const shown = entry && new Set(shownColumns(entry.roles));
  return view.columns.filter(({ fieldName, name, dataTypeName: type }) => (shown ? shown.has(fieldName) : !namesPerson(fieldName, type) && !namesPerson(name, type) && !fieldName.startsWith(":")));
};

const ABOUT_PEOPLE = "This dataset may describe individual people, so this site does not read it.";

/** Accept only a portal from the list, and a dataset that is approved or has an ID in Socrata's form. */
function datasetProblem({ portal, dataset_id: id }) {
  if (approvedDataset(portal, id)) return null;
  if (!covered.some(({ domain, kind }) => domain === portal && kind !== "arcgis")) return "This site does not know that portal. Use the portal and dataset_id that find_datasets returned.";
  return /^[a-z0-9]{4}-[a-z0-9]{4}$/.test(id) ? null : "That is not a dataset ID. Use the dataset_id that find_datasets returned.";
}

/**
 * List a dataset's columns. Their common values are real record values, so an unchecked
 * dataset gives them only after the visitor chose it.
 */
export const describeDataset = ({ portal, dataset_id: id }, isChosen = () => false) => answering(async () => {
  const problem = datasetProblem({ portal, dataset_id: id });
  if (problem) return refuse(problem);
  const view = await readView(portal, id);
  const entry = approvedDataset(portal, id);
  if (!entry && listsPeople(view.name, view.columns)) return refuse(ABOUT_PEOPLE);
  const dataset = card(portal, id, view, entry);
  const readable = Boolean(entry) || isChosen(portal, id);
  const columns = usableColumns(view, entry).slice(0, 60).map(column => ({
    column: column.fieldName,
    type: column.dataTypeName,
    ...(column.description ? { about: short(column.description, 120) } : {}),
    // Free text can name people, so only short repeated values are listed.
    common_values: !readable ? [] : (column.cachedContents?.top ?? []).filter(({ item, count }) => typeof item === "string" && item.length <= 40 && Number(count) > 20).slice(0, 8).map(({ item }) => item),
  }));
  const warnings = [...ageWarning(dataset), ...(entry ? cautions(entry) : [])];
  if (!readable) warnings.push("Nobody has checked this dataset for this site. The visitor must choose it before any record or value is read.");
  return { ok: true, dataset, verified: dataset.verified, columns, warnings };
});

/** Say why a year or a word cannot narrow a lookup, if it cannot. */
function narrowingProblem({ roles }, year, mentions) {
  if (year !== undefined && !(Number.isInteger(year) && year >= 1950 && year <= new Date().getUTCFullYear())) return "Give the year as a number, such as 2024.";
  if (year !== undefined && !roles.date) return "This list has no dates, so it cannot be read by year.";
  if (mentions.length && !roles.description) return "This list does not say what each record is about, so it cannot be searched for a word.";
  // In a portal's text search, "%" and "_" match anything and "\\" cancels the next sign.
  return mentions.length > 8 || mentions.some(word => typeof word !== "string" || word.trim().length < 3 || word.length > 40 || /[%_\\]/.test(word)) ? "Give up to 8 words of 3 letters or more, without the signs %, _ and \\." : null;
}

/**
 * Count and list the records at one address, in an approved dataset only.
 *
 * :param year: Only the records of this year.
 * :param mentions: Only the records that say one of these words.
 */
export const lookUp = ({ place, topic, address, year, mentions = [] }) => answering(async () => {
  const { portal, reason, nearest } = findPlace(place);
  if (!portal) return refuse(reason, { nearest });
  const entry = approved.find(item => item.portal === portal.domain && item.topic === topic);
  if (!entry) {
    return refuse(noneChecked(portal, topic), { not_verified: true });
  }
  // "Brooklyn" as the place says which borough the address is in.
  const borough = entry.areas?.find(area => plain(place).replace(/^THE /, "") === plain(area));
  const typed = borough && !typedArea(address, entry.areas) ? inBorough(entry.place, address, borough) : address;
  if (!parseAddress(typed, entry.cities ?? [entry.place])) return refuse("Type a house number and a street name, such as 4725 S Michigan Ave.");
  const problem = narrowingProblem(entry, year, mentions);
  if (problem) return refuse(problem);
  const view = await readView(entry.portal, entry.dataset_id);
  const known = new Set(view.columns.map(column => column.fieldName));
  const missing = Object.entries(entry.roles).filter(([role, column]) => role !== "address_mode" && column && !known.has(column));
  if (missing.length) return refuse(`${entry.place} changed this dataset, so it cannot be read safely until it is checked again.`);
  const askedAt = new Date().toISOString();
  const found = await lookupAddress(entry, typed, { limit: MAX_ROWS, year, mentions });
  const dataset = card(entry.portal, entry.dataset_id, view, entry);
  if (!found.ok) return { ...found, dataset };
  const warnings = [...ageWarning(dataset), ...cautions(entry)];
  if (found.open !== null && found.by_status["(blank)"]) warnings.push(`${found.by_status["(blank)"]} of these records have no status, so the open count may be too low.`);
  if (!found.total && found.address_total) warnings.push(`None of the ${found.address_total} records at this address ${[mentions.length ? `say ${mentions.join(" or ")}` : "", year ? `are from ${year}` : ""].filter(Boolean).join(" and ")}.${mentions.length ? " The city may use other words." : ""}`);
  else if (!found.total) warnings.push("No matching records were found. That does not prove there are none: the city may write this address in another way. Try the house number and street name only, or write the street name with or without a space.");
  if (found.match === "close") warnings.push("The city writes this address in another way than you did, so check that it is the right building.");
  if (found.other_towns) warnings.push(`This list also has this address in ${found.other_towns.join(" and ")}. Those records are not counted here. To read them, type that town after the address.`);
  if (found.no_borough) warnings.push(`Not counted here: ${found.no_borough} in all, of any year and kind, at this house number and street, for which the list names no borough. They can be about this building or about one in another place.`);
  if (!found.counts_complete) warnings.push("The portal cut the list short, so the real counts may be higher.");
  if (!found.rows_complete) warnings.push("The city writes this address in very many ways. The newest records, the counts per year, and any count for one year or for certain words cover only the most common ones.");
  return { ...found, matched: found.matched.slice(0, MAX_SPELLINGS), spellings: found.matched.length, place: entry.place, topic, one_record_is: entry.row_is, ...(year ? { year } : {}), ...(mentions.length ? { mentions } : {}), verified: true, dataset, asked_at: askedAt, recheck_url: recheckUrl({ place: entry.place, topic, address: typed, year, mentions }, found, askedAt), roles: entry.roles, open_statuses: entry.open_status_values.map(value => value.toUpperCase()), warnings };
});

/** A link to this site that asks the same question again and compares the counts. See recheck.js. */
function recheckUrl({ place, topic, address, year, mentions }, { total, open }, askedAt) {
  const asked = new URLSearchParams({ place, topic, address, ...(year ? { year } : {}), total, ...(open === null ? {} : { open }), at: askedAt });
  for (const word of mentions) asked.append("mentions", word);
  return `${new URL("../", import.meta.url)}#check?${asked}`;
}

const escaped = value => `'${String(value).replaceAll("'", "''")}'`;
const COMPARE = { eq: "=", gt: ">", gte: ">=", lt: "<", lte: "<=" };

/** Write one condition, or say why it cannot be written. */
function condition(column, op, value) {
  const { fieldName: name, dataTypeName: type } = column;
  if (type === "text") {
    const text = String(value).toUpperCase();
    // In a portal's text search, "%" and "_" match anything and "\\" cancels the next sign, so the count would be wrong.
    if (text.includes("\\")) return { reason: "Search without the sign \\." };
    if (op === "eq") return { where: `upper(${name}) = ${escaped(text)}` };
    if (/[%_]/.test(text) || !/[\p{L}\p{N}]/u.test(text)) return { reason: "Search for a word or number, without the signs % and _." };
    if (op === "contains") return { where: `upper(${name}) like ${escaped(`%${text}%`)}` };
    if (op === "starts_with") return { where: `upper(${name}) like ${escaped(`${text}%`)}` };
    return { reason: `${name} holds text, so use eq, contains or starts_with.` };
  }
  if (!COMPARE[op]) return { reason: `${name} holds ${type}, so use eq, gt, gte, lt or lte.` };
  if (["number", "money", "percent"].includes(type)) {
    return String(value).trim() && Number.isFinite(Number(value)) ? { where: `${name} ${COMPARE[op]} ${Number(value)}` } : { reason: `${name} holds numbers, and "${short(String(value), 40)}" is not one.` };
  }
  if (["calendar_date", "date"].includes(type)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) return { reason: `${name} holds dates. Write one as 2026-12-28.` };
    if (op === "eq") return { where: `${name} between '${value}T00:00:00' and '${value}T23:59:59'` };
    return { where: `${name} ${COMPARE[op]} '${value}T${op === "gt" || op === "lte" ? "23:59:59" : "00:00:00"}'` };
  }
  if (type === "checkbox" && op === "eq" && /^(true|false)$/i.test(value)) return { where: `${name} = ${String(value).toLowerCase()}` };
  return { reason: `This site cannot filter on ${name}.` };
}

const SHOWN_TYPES = new Set(["text", "number", "money", "percent", "calendar_date", "date", "checkbox"]);

/**
 * Filter one dataset. The caller names columns and values; code writes the query.
 *
 * :param isChosen: Tells whether the visitor chose this dataset in this session.
 */
export const queryDataset = ({ portal, dataset_id: id, filters, order_by: orderBy, limit = 10, count_only: countOnly = false }, isChosen = () => false) => answering(async () => {
  const problem = datasetProblem({ portal, dataset_id: id });
  if (problem) return refuse(problem);
  const entry = approvedDataset(portal, id);
  if (!entry && !isChosen(portal, id)) return refuse("Nobody has checked this dataset for this site, and the visitor has not chosen it. Nothing was read. The visitor must choose it on the Public Record page first.", { needs_choice: true, verified: false });
  if (entry?.service) return refuse(`This site reads ${entry.name} for one address at a time. Use the address lookup.`);
  if (!filters?.length) return refuse("Give at least one filter. This site never reads a whole dataset.");
  const view = await readView(portal, id);
  if (!entry && listsPeople(view.name, view.columns)) return refuse(ABOUT_PEOPLE);
  const columns = usableColumns(view, entry).filter(column => SHOWN_TYPES.has(column.dataTypeName));
  const byName = new Map(columns.map(column => [column.fieldName, column]));
  const valid = { valid_columns: [...byName.keys()].slice(0, 60) };
  for (const name of [...filters.map(filter => filter.column), ...(orderBy ? [orderBy] : [])]) {
    if (!byName.has(name)) return refuse(`${short(name, 60)} ${namesPerson(name) ? "can hold a person's name or contact details, so this site does not use it" : "is not a column this site can use in this dataset"}.`, valid);
  }
  const conditions = filters.map(({ column, op, value }) => condition(byName.get(column), op, value));
  const wrong = conditions.find(item => item.reason);
  if (wrong) return refuse(wrong.reason);
  const where = conditions.map(item => item.where).join(" and ");
  const dataset = card(portal, id, view, entry);
  const target = { portal, dataset_id: id };
  const queries = [queryUrl(target, { $select: "count(*) as n", $where: where, $limit: 1 })];
  // The columns asked about come first.
  const select = [...new Set([...filters.map(filter => filter.column), ...(orderBy ? [orderBy] : []), ...byName.keys()])].slice(0, MAX_COLUMNS);
  const sort = orderBy ?? entry?.roles.date;
  if (!countOnly) queries.push(queryUrl(target, { $select: select.join(", "), $where: where, ...(sort ? { $order: `${sort} DESC NULL LAST` } : {}), $limit: Math.min(Math.max(1, limit), MAX_ROWS) }));
  const askedAt = new Date().toISOString();
  let count;
  let rows;
  try {
    [count, rows] = await Promise.all(queries.map(url => getRows(url)));
  } catch (error) {
    if (error.code === "query.soql.no-such-column") return refuse("The city changed this dataset's columns. Use one of the columns it has now.", valid);
    throw error;
  }
  const total = Number(count[0]?.n);
  if (!Number.isFinite(total)) throw new PortalError("The city's data portal did not send a count.");
  const warnings = [...ageWarning(dataset), ...(entry ? cautions(entry) : [])];
  if (!entry) warnings.push("Nobody has checked this dataset for this site. Say so in the answer.");
  if (!total) warnings.push("No matching records were found. That does not prove there are none.");
  return { ok: true, verified: Boolean(entry), dataset, asked_at: askedAt, total, ...(rows ? { columns: select.map(name => ({ column: name, name: byName.get(name)?.name ?? name })), rows } : {}), warnings, queries };
});
