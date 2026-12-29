// Looks an address up in one dataset. Code builds every query from the registry's roles;
// nothing a visitor or a model writes reaches Socrata except as an escaped value.
import { addressColumns, addressFilter, addressLabel, areaOf, matchedFilter, parseAddress, pickMatches, quote, typedArea } from "./address.js";

const TIMEOUT_MS = 10000;
const GROUP_LIMIT = 1000;
// shortcut: rows come from the 100 most common spellings of an address, so the URL stays short, and
// rows_complete says when there are more. Counts cover all. The most seen so far is 54.
const SPELLING_LIMIT = 100;
// Portals write a missing date as 1900 or leave it out.
const FIRST_YEAR = 1950;

export class PortalError extends Error {}

// Columns that can hold a person's name, contact details or license plate are never read or shown.
// A word list cannot catch every column, so the page promises only to hide columns with these labels.
const CONTACT = new RegExp([
  "contact|phone|fax|e[-_ ]?mail|mailing|(^|[_ ])mail($|[_ ])|(mobile|tel)[_ ]?(no|num|number)($|[_ ])|^(mobile|tel)$",
  "date_of_birth|birth_?date|(^|[_ ])(cell|dob|ssn|vin|plate)($|[_ ])|licen[sc]e[_ ]?plate|(tag|plate)[_ ]?(number|no)($|[_ ])",
].join("|"), "i");
const PEOPLE = new RegExp([
  "owner(?!ship[_ ]type)|landlord|(?<!lieu)tenant|applicant|occupant|lessee|lessor|leaseholder|renter|(?<!p)resident(?!ial)|grantee|grantor|taxpayer|licensee|permittee|holder|proprietor",
  "employee|contractor|inspector|officer|complainant|respondent|defendant|plaintiff|victim|suspect|arrestee|driver|patient|student|voter|donor|payee|signature|request[eo]r|registrant",
  "contributor(?!y)|lobbyist|treasurer|bookkeeper|signer|(recipient|payer|client)[_ ]?addr|(first|last|full|middle|maiden)[_ ]?name|surname|(^|[_ ])([flm]name|agent)($|[_ ])|^(cand)?(first|last)$|(^|[_ ])home($|[_ ])",
  "nam[lfst]$|^payer$|^claimant$|representative$|person[_ ]corp|of[_ ]persons?[_ ]w|chair_?person",
].join("|"), "i");
// Any other name is a person's until its label says it names a thing.
const THING = new RegExp([
  "street|road|route|(^|[_ ])(st|str|nta|pet)[_ ]?name|county|(?<!capa)city|muni|town|village|borough|state|area|district|neighbou?rhood|region|place|location|site|park|school|station|facility",
  "building|landmark|center|court|permit[_ ]?name|property|structure|project|program|event|agency|dep(t|artment)|org|company|business|dba|trade|firm|vendor|corp|store|restaurant|establishment|charity|carrier|utility|hospital|community",
  "animal|breed|species|common|scientific|botanical|product|brand|file(?!r)|field|fund|grant|layer|dataset|election|contract|category|type|restname|offense|crime|truck|farm|(^|[_ ])mine|festival|library|institution|river|stream|lake|trail|bridge|vessel|sensor|service",
].join("|"), "i");
/** A number cannot be a name, so a count such as student_count stays; a phone number does not. */
export const namesPerson = (column, type) => CONTACT.test(column) || (type !== "number" && (PEOPLE.test(column) || (/name/i.test(column) && !THING.test(column))));

// Some lists identify people even with the name column hidden: arrests, offenders, deaths, contributors.
const INDIVIDUALS = /arrestee|inmate|(^|[_ ])offender|defendant(?![_ ](owner|signature))|decedent|contributor(?!y)|occupation$|nick_?name|alias_?name|birth_?place|tatt?oo|^(hair|eyes)$/i;
const TRAIT = /(?<!any|legal|one|other|school|verify)(^|[_ ])(age|sex|gender|race|ethnicity|dob|birth_?date)$/i;
const WHERE = /addr|street|block|location|latitude|^(lat|x|point|geom\w*)$/i;
const ANIMAL = /animal|breed|species/i;
const PEOPLE_TITLE = /offender registry|sex offender|inmate|warrant(s|$)|wanted|missing person|jail booking|contributions? to|campaign contribution|campaign finance - credits|fppc form|ballot application|missing heir|debarred|debtor|secured part(y|ies)|\bucc\b|notary/i;

/**
 * Tell whether a list seems to describe individual people.
 *
 * :param columns: [{fieldName, name, dataTypeName}], as a portal gives them.
 */
export function listsPeople(title, columns) {
  const has = (pattern, skipNumbers) => columns.some(({ fieldName, name, dataTypeName }) => !(skipNumbers && dataTypeName === "number") && (pattern.test(fieldName) || pattern.test(name)));
  return PEOPLE_TITLE.test(title) || has(INDIVIDUALS, true) || (has(TRAIT) && has(WHERE) && !has(ANIMAL));
}

const OUT_OF_TIME = /^(Timeout|Abort)Error$/;

export async function getJson(url, timeout = TIMEOUT_MS) {
  let response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(timeout) });
  } catch (error) {
    throw new PortalError(OUT_OF_TIME.test(error.name) ? "The city's data portal did not answer in time." : "The city's data portal could not be reached.");
  }
  const body = await response.json().catch(error => {
    if (OUT_OF_TIME.test(error.name)) throw new PortalError("The city's data portal did not answer in time.");
    return null;
  });
  if (!response.ok) throw Object.assign(new PortalError(`The city's data portal answered with error ${response.status}.`), { status: response.status, code: body?.errorCode });
  if (body === null) throw new PortalError("The city's data portal sent an answer this site cannot read.");
  return body;
}

/** Read a list of rows. */
export async function getRows(url, timeout) {
  const rows = await getJson(url, timeout);
  if (!Array.isArray(rows)) throw new PortalError("The city's data portal sent an answer this site cannot read.");
  return rows;
}

export const queryUrl = (entry, params) => `https://${entry.portal}/resource/${entry.dataset_id}.json?${new URLSearchParams(params)}`;

/** The columns a row may show: the approved roles and nothing else, so no owner names. */
export function shownColumns(roles) {
  return [...new Set([roles.date, roles.status, roles.record_id, roles.description, roles.business, ...addressColumns(roles)].filter(Boolean))];
}

/** Add up rows of {year, status, n} by year and by status. */
function addUp(rows, { status: column }, openWords) {
  const years = new Map();
  const byStatus = new Map();
  let undated = 0;
  for (const row of rows) {
    const n = Number(row.n);
    const year = Number(row.year);
    const status = row[column] || "(blank)";
    if (column) byStatus.set(status, (byStatus.get(status) ?? 0) + n);
    if (!(year >= FIRST_YEAR && year <= new Date().getUTCFullYear())) {
      undated += n;
      continue;
    }
    const sum = years.get(year) ?? { year, total: 0, ...(openWords.size ? { open: 0 } : {}) };
    sum.total += n;
    if (openWords.has(status.toUpperCase())) sum.open += n;
    years.set(year, sum);
  }
  return { by_year: [...years.values()].sort((a, b) => a.year - b.year), undated, byStatus };
}

/**
 * Count the records at an address and read the newest ones.
 *
 * :param entry: A registry entry.
 * :param text: The address as typed.
 * :param limit: How many rows to return, at most 20.
 * :param year: Count and read only the records of this year.
 * :param mentions: Count and read only the records whose description has one of these words.
 *   Both apply after the address is matched, so they cannot change which address it is.
 * :return: {ok: true, match, matched, total, address_total, open, by_status, by_year, undated, rows, queries}
 *   or {ok: false, reason}, with choices or areas when the visitor must say which address they mean.
 *   open is null when the dataset has no status that means open, and by_year is null when the
 *   years could not be counted.
 */
export async function lookupAddress(entry, text, { limit = 5, timeout, year, mentions = [] } = {}) {
  const { roles } = entry;
  const address = parseAddress(text, entry.cities ?? [entry.place]);
  if (!address) return { ok: false, reason: "Type a house number and a street name, such as 4725 S Michigan Ave." };
  const columns = addressColumns(roles);
  const groupBy = [...columns, roles.status].filter(Boolean).join(", ");
  const countUrl = queryUrl(entry, { $select: `${groupBy}, count(*) as n`, $where: addressFilter(roles, address), $group: groupBy, $order: "n desc", $limit: GROUP_LIMIT });
  const groups = await getRows(countUrl, timeout);
  // The borough comes first, so a street in another borough never changes the match.
  const area = roles.area ? typedArea(text, entry.areas) : "";
  const picked = pickMatches(roles, address, area ? groups.filter(row => areaOf(roles, row) === area) : groups, entry.cities ?? [entry.place]);
  if (picked.kind === "several") return { ok: false, reason: `This could be more than one address: ${picked.choices.join("; ")}. Type the full one.`, choices: picked.choices };
  const areas = roles.area ? [...new Set(picked.rows.map(row => areaOf(roles, row)).filter(Boolean))] : [];
  if (areas.length > 1) return { ok: false, reason: `This address is in more than one area: ${areas.join(", ")}. Add the area after the address.`, areas };

  const spellings = new Map();
  const byStatus = new Map();
  let total = 0;
  for (const row of picked.rows) {
    const key = JSON.stringify(columns.map(column => row[column]));
    const spelling = spellings.get(key) ?? { row, label: addressLabel(roles, row), n: 0 };
    spelling.n += Number(row.n);
    spellings.set(key, spelling);
    total += Number(row.n);
    if (roles.status) byStatus.set(row[roles.status] || "(blank)", (byStatus.get(row[roles.status] || "(blank)") ?? 0) + Number(row.n));
  }
  const matched = [...spellings.values()].sort((a, b) => b.n - a.n);
  // Spellings that differ only in spaces look the same to a visitor, so they show as one.
  const labels = new Map();
  for (const { label, n } of matched) labels.set(label, (labels.get(label) ?? 0) + n);
  const openWords = new Set(entry.open_status_values.map(value => value.toUpperCase()));
  const openCount = counts => (openWords.size ? [...counts].reduce((sum, [status, n]) => sum + (openWords.has(status.toUpperCase()) ? n : 0), 0) : null);
  const result = {
    ok: true,
    match: picked.kind,
    matched: [...labels].map(([address, records]) => ({ address, records })),
    total,
    address_total: total,
    open: openCount(byStatus),
    by_status: Object.fromEntries(byStatus),
    by_year: null,
    undated: 0,
    // The portal cut the list, so the counts may be too low.
    counts_complete: groups.length < GROUP_LIMIT,
    rows_complete: matched.length <= SPELLING_LIMIT,
    rows: [],
    queries: [countUrl],
  };
  if (!total) return result;
  const narrowed = [
    ...(year ? [`${roles.date} >= '${year}-01-01T00:00:00'`, `${roles.date} < '${year + 1}-01-01T00:00:00'`] : []),
    ...(mentions.length ? [`(${mentions.map(word => `upper(${roles.description}) like ${quote(`%${word.toUpperCase()}%`)}`).join(" OR ")})`] : []),
  ];
  const where = [`(${matchedFilter(roles, matched.slice(0, SPELLING_LIMIT).map(({ row }) => row))})`, ...narrowed].join(" AND ");
  const rowsUrl = queryUrl(entry, {
    $select: shownColumns(roles).join(", "),
    $where: where,
    ...(roles.date ? { $order: `${roles.date} DESC NULL LAST` } : {}),
    $limit: Math.min(limit, 20),
  });
  const parts = [roles.date ? `date_extract_y(${roles.date}) as year` : "", roles.status].filter(Boolean);
  const yearsUrl = queryUrl(entry, { $select: [...parts, "count(*) as n"].join(", "), $where: where, ...(parts.length ? { $group: [roles.date ? "year" : "", roles.status].filter(Boolean).join(", ") } : {}), $limit: GROUP_LIMIT });
  // Without the years the page only loses its chart. A narrowed lookup has no other count, so it fails.
  const [rows, counted] = await Promise.all([getRows(rowsUrl, timeout), getRows(yearsUrl, timeout).catch(error => {
    if (narrowed.length || !(error instanceof PortalError)) throw error;
    return null;
  })]);
  result.rows = rows;
  result.queries.push(rowsUrl);
  if (!counted) return result;
  result.queries.push(yearsUrl);
  const sums = addUp(counted, roles, openWords);
  if (roles.date) Object.assign(result, { by_year: sums.by_year, undated: sums.undated });
  if (narrowed.length) Object.assign(result, { total: counted.reduce((sum, row) => sum + Number(row.n), 0), open: openCount(sums.byStatus), by_status: Object.fromEntries(sums.byStatus) });
  return result;
}
