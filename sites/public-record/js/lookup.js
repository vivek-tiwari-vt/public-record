// Looks an address up in one dataset. Code builds every query from the registry's roles;
// nothing a visitor or a model writes reaches a portal except as an escaped value.
import { addressColumns, addressFilter, addressLabel, areaOf, inOneTown, matchedFilter, parseAddress, pickMatches, quote, streetOf, typedArea } from "./address.js";
import { PortalError, portalOf, wasCut } from "./portals.js";

// shortcut: rows come from the 100 most common spellings of an address, or fewer where the portal takes only
// a short URL, and rows_complete says when there are more. Counts cover all. The most seen so far is 54.
const SPELLING_LIMIT = 100;
// Portals write a missing date as 1900 or leave it out.
const FIRST_YEAR = 1950;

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
  const portal = portalOf(entry);
  const columns = addressColumns(roles);
  const countUrl = portal.counts(entry, [...columns, roles.status].filter(Boolean), addressFilter(roles, address, portal.startsWith, entry.house_digits));
  const groups = await portal.read(entry, countUrl, timeout);
  // The borough comes first, so a street in another borough never changes the match.
  const area = roles.area ? typedArea(text, entry.areas) : "";
  const cities = entry.cities ?? [entry.place];
  const town = inOneTown(roles, address, area ? groups.filter(row => areaOf(roles, row) === area) : groups, text, cities, entry.state, [...cities, entry.place, ...(entry.aliases ?? [])]);
  if (town.towns) return { ok: false, reason: `This address is in more than one town: ${town.towns.join(", ")}. Add the town after the address.`, queries: [countUrl], towns: town.towns, choices: town.towns.map(name => `${streetOf(text, cities)}, ${name}`) };
  const picked = pickMatches(roles, address, town.rows, cities);
  if (picked.kind === "several") return { ok: false, reason: `This could be more than one address: ${picked.choices.join("; ")}. Type the full one.`, queries: [countUrl], choices: picked.choices };
  // New York's food list has a borough "0", often for places in New Jersey, but not always. Next to a real borough those records are not counted, only mentioned.
  const known = (entry.areas ?? []).map(name => name.toUpperCase());
  if (picked.rows.some(row => known.includes(areaOf(roles, row)))) picked.rows = picked.rows.filter(row => ["", ...known].includes(areaOf(roles, row)));
  const areas = roles.area ? [...new Set(picked.rows.map(row => areaOf(roles, row)).filter(Boolean))] : [];
  if (areas.length > 1) return { ok: false, reason: `This address is in more than one area: ${areas.join(", ")}. Add the area after the address.`, queries: [countUrl], areas };

  // shortcut: nameless records in two directions of a street, next to a close match, go unmentioned. No real address does this yet.
  const nameless = known.length ? groups.filter(row => !known.includes(areaOf(roles, row)) && !picked.rows.includes(row)) : [];
  const aside = pickMatches(roles, address, [...picked.rows, ...nameless], cities).rows.filter(row => nameless.includes(row));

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
    match: picked.kind === "exact" && town.unsure ? "close" : picked.kind,
    ...(town.unsure ? { town_unsure: true } : {}),
    ...(town.leftOut.length ? { other_towns: town.leftOut } : {}),
    ...(aside.length ? { no_borough: aside.reduce((sum, row) => sum + Number(row.n), 0) } : {}),
    matched: [...labels].map(([address, records]) => ({ address, records })),
    total,
    address_total: total,
    open: openCount(byStatus),
    by_status: Object.fromEntries(byStatus),
    by_year: null,
    undated: 0,
    // The portal cut the list, so the counts may be too low.
    counts_complete: !wasCut(groups),
    rows_complete: true,
    rows: [],
    queries: [countUrl],
  };
  if (!total) return result;
  const narrowed = [
    ...(year ? portal.inYear(entry, year) : []),
    ...(mentions.length ? [`(${mentions.map(word => `upper(${roles.description}) like ${quote(`%${word.toUpperCase()}%`)}`).join(" OR ")})`] : []),
  ];
  const kept = matched.slice(0, SPELLING_LIMIT).map(({ row }) => row);
  const spelled = () => `(${matchedFilter(roles, kept)})`;
  const urls = (at, more = []) => {
    const where = [at, ...narrowed, ...more].join(" AND ");
    return [portal.newest(entry, shownColumns(roles), where, Math.min(limit, 20)), portal.counts(entry, roles.status ? [roles.status] : [], where, { year: Boolean(roles.date) })];
  };
  // With room for a year, so pressing a year reads the same spellings as its column counted.
  const fits = at => urls(at, year || !roles.date ? [] : portal.inYear(entry, FIRST_YEAR)).every(url => url.length <= portal.maxUrl);
  while (kept.length > 1 && !fits(spelled())) kept.pop();
  if (!fits(spelled())) return { ok: false, reason: "These words are too long for the city's server. Use fewer or shorter ones." };
  result.rows_complete = matched.length === kept.length;
  // A first search for words can take a city's server too long, but it keeps working on it, so a second one is quick.
  const patiently = work => work().catch(error => {
    if (!error.late || !mentions.length) throw error;
    return work();
  });
  const ids = mentions.length ? await patiently(() => portal.byId(entry, spelled(), timeout)) : null;
  if (ids) result.queries.push(ids.url);
  const [rowsUrl, yearsUrl] = urls(ids?.where && fits(ids.where) ? ids.where : spelled());
  const read = url => patiently(() => portal.read(entry, url, timeout));
  // Without the years the page only loses its chart. A narrowed lookup has no other count, so it fails.
  const [rows, counted] = await Promise.all([read(rowsUrl), read(yearsUrl).catch(error => {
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
