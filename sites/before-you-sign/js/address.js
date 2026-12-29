// Finds a typed address in a dataset. The page's actions, the bridge and the registry
// scripts all use this module, so they match addresses the same way.
//
// It works in two steps. addressFilter() builds a wide, fast query that lists the address
// strings a dataset holds for a house number and street name. pickMatches() then keeps the
// strings that are the same address, so a neighbor's records are never counted.

const STREET_TYPES = {
  ALLEY: "ALY ALLEY", AVE: "AV AVE AVENUE", BLVD: "BL BLVD BOULEVARD BV", CIR: "CIR CIRCLE",
  CT: "CT COURT", DR: "DR DRIVE", EXPY: "EXPY EXPRESSWAY", FWY: "FWY FREEWAY",
  HWY: "HWY HIGHWAY", LN: "LN LANE", LOOP: "LOOP", PKWY: "PKWY PARKWAY PKY", PL: "PL PLACE",
  PLZ: "PLZ PLAZA", RD: "RD ROAD", SQ: "SQ SQUARE", ST: "ST STREET STR", TER: "TER TERRACE TERR",
  TRL: "TRL TRAIL", WAY: "WAY WY",
};
const DIRECTIONS = {
  N: "N NORTH", S: "S SOUTH", E: "E EAST", W: "W WEST",
  NE: "NE NORTHEAST", NW: "NW NORTHWEST", SE: "SE SOUTHEAST", SW: "SW SOUTHWEST",
};
const ORDINALS = ["FIRST", "SECOND", "THIRD", "FOURTH", "FIFTH", "SIXTH", "SEVENTH", "EIGHTH", "NINTH", "TENTH"];

const lookupTable = groups => new Map(Object.entries(groups).flatMap(([name, words]) => words.split(" ").map(word => [word, name])));
const typeOf = lookupTable(STREET_TYPES);
const directionOf = lookupTable(DIRECTIONS);

// Cities write "LASALLE" and "LA SALLE" for one street, and "PARKHILL" and "PARK HILL", so the search
// allows a gap after such a start and before such an end.
// shortcut: other names are found only as typed, because a gap between any two letters took over 20 seconds
// on New York's 311 list. Add a word here when a city writes a street both ways.
const NAME_START = /^(LA|LE|DE|DU|EL|LOS|LAS|MC|MAC|VAN|VON|O)(?=[A-Z]{3})/;
const NAME_END = /(?<=[A-Z] ?[A-Z] ?[A-Z])(?=(?:BAY|BREEZE|BROOK|CLIFF|CREEK|CREST|FRONT|GATE|HILL|LAWN|PLAINS|POINT|PORT|RIDGE|STAR|VIEW|WATER|WOOD)S?$)/;

const COUNTRY = /[\s,]*\b(?:USA|UNITED STATES)\s*$/i;

// The letters every spelling of a street type starts with: "AV" for AV, AVE and AVENUE.
function typePrefix(word) {
  const spellings = STREET_TYPES[typeOf.get(word)].split(" ");
  let length = 0;
  while (spellings.every(spelling => spelling[length] && spelling[length] === spellings[0][length])) length += 1;
  return spellings[0].slice(0, length);
}

export const quote = text => `'${String(text).replaceAll("'", "''")}'`;

// "5TH", "FIFTH" and "5" are one street name, and so are "SAINT" and "ST".
function plainWord(word) {
  if (word === "SAINT") return "ST";
  // A type can be part of the name: "AVE B" is "AVENUE B", and "PARK PL DR" is "PARK PLACE DR".
  if (typeOf.has(word)) return typeOf.get(word);
  const spelled = ORDINALS.indexOf(word);
  if (spelled >= 0) return String(spelled + 1);
  return word.replace(/^(\d+)(ST|ND|RD|TH)$/, "$1").replace(/[^A-Z0-9]/g, "");
}

/** The house number and street of an address, without its unit, city, state and ZIP. */
export function streetOf(text, cities = []) {
  let rest = String(text ?? "").replace(COUNTRY, "").trim();
  for (const city of cities) {
    const at = rest.toUpperCase().lastIndexOf(` ${city.toUpperCase()}`);
    const after = at > 0 && /^[\s,]*([A-Z]{2})?[\s,]*(?:\d{5}(?:-\d{4})?)?$/i.exec(rest.slice(at + city.length + 1));
    // In "100 AUSTIN ST" the city name is the street, and "ST" is not a state.
    if (after && !typeOf.has(after[1]?.toUpperCase())) rest = rest.slice(0, at);
  }
  return rest.split(/[,\n]/)[0].replace(/\s(?:APT|APARTMENT|UNIT|STE|SUITE|FL|FLOOR|RM|ROOM|BLDG|SPACE|SPC)\b.*$|\s*#.*$/i, "").trim();
}

/**
 * Split an address into its parts. The same rules read what a visitor types and what a
 * dataset holds. Unit, city, state and ZIP are dropped.
 *
 * :param text: The address, such as "4725 S Michigan Ave, Chicago".
 * :param cities: City names to drop from the end, for datasets that write
 *   "400 BROADWAY KANSAS CITY 64105" without a comma.
 * :return: {house, direction, name, type, search}, or null when there is no house number and street.
 */
export function parseAddress(text, cities = []) {
  const match = /^(\d+(?:-\d+)?[A-Z]?(?:\s+\d\/\d)?)\s+(.+)$/.exec(streetOf(String(text ?? "").toUpperCase(), cities));
  if (!match) return null;
  let words = match[2].split(/\s+/).map(word => word.replace(/[.]+$/, "")).filter(Boolean);
  let direction = "";
  // In "100 SOUTH ST" the street is named South, so a type must not follow directly.
  if (words.length > 1 && directionOf.has(words[0]) && !(words.length === 2 && typeOf.has(words[1]))) {
    direction = directionOf.get(words.shift());
  }
  // Skip the first word: "ST LOUIS ST" and "COURT ST" start with a word that is also a type.
  let typeAt = words.findIndex((word, index) => index > 0 && typeOf.has(word));
  // In "PARK PLACE DR" the last type word is the type.
  while (typeAt > 0 && typeOf.has(words[typeAt + 1])) typeAt += 1;
  let type = "";
  if (typeAt > 0) {
    type = typeOf.get(words[typeAt]);
    direction += directionOf.get(words[typeAt + 1]) ?? "";
    // "US HIGHWAY 290" and "COUNTY ROAD 12" are named by their number; "SPRING ST 395" is a unit.
    const numbered = type === "HWY" || (type === "RD" && /^(COUNTY|STATE|RANCH|FARM|MARKET)$/.test(words[typeAt - 1]));
    const number = numbered && /^\d+[A-Z]?$/.test(words[typeAt + 1] ?? "") ? [words[typeAt + 1]] : [];
    if (number.length) direction += directionOf.get(words[typeAt + 2]) ?? "";
    words = [...words.slice(0, typeAt), ...number];
  }
  const name = words.map(plainWord).filter(Boolean).join(" ");
  // The search text keeps a gap where "L'AUBERGE" has its apostrophe, so both spellings match.
  // It leaves out a first "ST" or "SAINT", since no one pattern finds both, and shortens other type words.
  const search = words
    .filter((word, index) => words.length === 1 || index > 0 || plainWord(word) !== "ST")
    .map(word => {
      if (/^\d+$/.test(plainWord(word))) return plainWord(word);
      return words.length > 1 && typeOf.has(word) ? typePrefix(word) : word.replace(/[^A-Z0-9]+/g, " ").replace(NAME_START, "$1 ").replace(NAME_END, " ");
    })
    .join(" ").trim();
  // Baltimore writes 400 as 0400.
  return name ? { house: match[1].replace(/\s+/g, " ").replace(/^0+(?=\d)/, ""), direction, name, type, search } : null;
}

function nameFilter(column, name) {
  const pattern = text => `upper(${column}) like '%${text.replace(/\s+/g, "%")}%'`;
  const [first, ...others] = name.split(" ");
  const spelled = ORDINALS[Number(first) - 1];
  // The search text holds only A-Z, 0-9 and spaces, so it needs no escaping here.
  return spelled ? `(${pattern(name)} OR ${pattern([spelled, ...others].join(" "))})` : pattern(name);
}

/**
 * Build the wide filter for an address. The start of the plain column is what makes it
 * fast: the same search with upper() alone took over 30 seconds on some portals.
 *
 * :param startsWith: Writes "this column starts with this text" the way the portal wants it.
 * :param houseDigits: The length to which the dataset fills up a house number with zeros, if it does.
 */
export function addressFilter(roles, address, startsWith = (column, text) => `starts_with(${column}, ${quote(text)})`, houseDigits = 0) {
  if (roles.address_mode === "split") {
    return `${roles.house_number} = ${quote(address.house)} AND ${nameFilter(roles.street_name, address.search)}`;
  }
  const starts = [...new Set([address.house, address.house.padStart(houseDigits, "0")])].map(house => startsWith(roles.address, `${house} `));
  return `${starts.length > 1 ? `(${starts.join(" OR ")})` : starts[0]} AND ${nameFilter(roles.address, address.search)}`;
}

/** List the columns that hold the address, in reading order. */
export function addressColumns(roles) {
  const columns = roles.address_mode === "split"
    ? [roles.house_number, roles.direction, roles.street_name, roles.street_type]
    : [roles.address];
  return [...columns, roles.area].filter(Boolean);
}

/** Write one row's address the way the dataset holds it, with its area when there is one. */
export function addressLabel(roles, row) {
  const street = addressColumns({ ...roles, area: null }).map(column => row[column]).filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  return roles.area && row[roles.area] ? `${street} (${row[roles.area]})` : street;
}

const agrees = (a, b) => !a || !b || a === b;

/** The rows that can be this address: the same house number and street name, and no other direction or street type. */
function onStreet(roles, address, rows, cities) {
  const joined = name => name.replace(/(?<=[A-Z]) (?=[A-Z])/g, "");
  return rows
    .map(row => ({ row, found: parseAddress(addressLabel({ ...roles, area: null }, row), cities) }))
    .filter(({ found }) => found && found.house === address.house && joined(found.name) === joined(address.name) && agrees(found.direction, address.direction) && agrees(found.type, address.type));
}

/**
 * Keep the rows that hold the same address. When none is the same, keep the ones that only
 * lack a direction or a street type, and say that the match is close. When those are different
 * streets, such as N STATE ST and S STATE ST, keep none and return the choices.
 *
 * :param rows: Rows with the address columns, one for each distinct address string.
 * :return: {kind: "exact" | "close" | "several" | "none", rows, choices}
 */
export function pickMatches(roles, address, rows, cities = []) {
  const street = { ...roles, area: null };
  const close = onStreet(roles, address, rows, cities);
  const exact = close.filter(({ found }) => found.direction === address.direction && found.type === address.type);
  if (exact.length) return { kind: "exact", rows: exact.map(({ row }) => row) };
  const different = part => new Set(close.map(({ found }) => found[part]).filter(Boolean)).size > 1;
  if (different("direction") || different("type")) {
    // The dataset's own words, so typing a choice back finds it; the shortest has no unit.
    const choices = new Map();
    for (const { row, found } of close) {
      const key = `${found.direction}|${found.type}`;
      const label = addressLabel(street, row);
      if (!choices.has(key) || label.length < choices.get(key).length) choices.set(key, label);
    }
    return { kind: "several", rows: [], choices: [...choices.values()] };
  }
  return { kind: close.length ? "close" : "none", rows: close.map(({ row }) => row) };
}

const UNIT = /^(?:APT|APARTMENT|UNIT|STE|SUITE|FL|FLOOR|RM|ROOM|BLDG|SPACE|SPC)\b|^#/;

/** The town, state and ZIP that some datasets write after the street: "1000 MAIN ST, MADISON, TN 37115, UNITED STATES". The city itself is "". */
function townOf(text, cities) {
  const [, before, state, zip] = /^(.*?)[\s,]+([A-Z]{2})[\s,]+(\d{5})(?:-\d{4})?$/s.exec(String(text ?? "").toUpperCase().replace(COUNTRY, "").trim()) ?? [];
  // In "414 E 12TH ST 64106" the two letters are not a state.
  if (!before || typeOf.has(state) || directionOf.has(state)) return null;
  if (cities.some(city => new RegExp(`[\\s,]${city.toUpperCase()}$`).test(before))) return { town: "", state, zip };
  // Austin writes "100 12TH ST STE 100 PFLUGERVILLE, TX 78660", so there the town follows the last number or street type.
  const parts = before.split(/[,\n]/);
  const words = parts.at(-1).trim().split(/\s+/);
  const last = parts.length > 1 ? -1 : words.findLastIndex(word => /\d/.test(word) || typeOf.has(word) || UNIT.test(word));
  return { town: words.slice(last + 1).join(" "), state, zip };
}

/** The towns typed after the street. Once the city itself is typed, by any of its names, nothing else there is a town. */
function typedTowns(text, names) {
  const own = names.map(name => name.toUpperCase());
  const [street, ...parts] = String(text).toUpperCase().replace(COUNTRY, "").split(",").map(part => part.replace(/(?:\b[A-Z]{2}\b)?\s*(?:\d{5}(?:-\d{4})?)?\s*$/, "").trim());
  return parts.some(part => own.includes(part)) || own.some(name => street.endsWith(` ${name}`)) ? [] : parts.filter(part => part && !UNIT.test(part) && !/^\d/.test(part));
}

/**
 * Keep the rows of one town. Some lists also cover the towns around the city, and even other states, and
 * more than one of them can have a 1000 Main St. The city's own rows count unless another town is typed.
 * A ZIP code tells whether two rows are in one place: part of Nashville is also called Madison.
 * shortcut: a row counts as the city's when its town has no state and ZIP after it, as in "100 MAIN ST LEES SUMMIT 64134". Kansas City has about 300 such rows.
 *
 * :param rows: Rows with the address columns. Only those that can be this address count.
 * :param text: The address as typed.
 * :param cities: The city names to drop from the end of a row.
 * :param names: Every name a visitor may type for the city.
 * :return: {rows, unsure, leftOut, towns}. unsure is true when the rows may be in another town than the one
 *   meant. leftOut names the towns whose rows were not kept. towns are the names to choose from when the
 *   rows are in several towns and none is the city.
 */
export function inOneTown(roles, address, rows, text, cities, state, names = cities) {
  const similar = onStreet(roles, address, rows, cities)
    .map(({ row, found }) => ({ row, found, at: townOf(addressLabel({ ...roles, area: null }, row), cities) }))
    .filter(({ at }) => !at || at.state === state);
  // 420 N Main St in the next town is closer to a typed "420 N Main St" than 420 Main St in the city.
  const facing = address.direction ? similar.filter(({ found }) => found.direction === address.direction) : [];
  const all = facing.length ? facing : similar;
  const placed = all.filter(({ at }) => at);
  const unplaced = all.filter(({ at }) => !at);
  const typed = typedTowns(text, names);
  const answer = (kept, unsure) => ({
    rows: kept.map(({ row }) => row),
    unsure: Boolean(unsure && kept.length),
    leftOut: [...new Set(placed.filter(item => !kept.includes(item)).map(({ at }) => nameOf(at.town || cities[0])))],
  });
  const inTyped = placed.filter(({ at }) => typed.includes(at.town));
  const inCity = placed.filter(({ at }) => !at.town);
  const seed = inTyped.length ? inTyped : inCity;
  const zips = new Set((seed.length ? seed : placed).map(({ at }) => at.zip));
  if (seed.length) {
    const near = placed.filter(({ at }) => zips.has(at.zip));
    if (!inTyped.length) return answer([...near, ...unplaced], typed.length);
    // Rows without a town are the city's when it has its own, and may be the typed town's when it has none.
    return inCity.length || near.length < placed.length ? answer(near, false) : answer([...near, ...unplaced], unplaced.length);
  }
  if (zips.size <= 1) return answer(all, placed.length || typed.length);
  if (unplaced.length) return answer(unplaced, true);
  return { rows: [], towns: [...new Set(placed.map(({ at }) => nameOf(at.town)))] };
}

const nameOf = town => town.toLowerCase().replace(/\b[a-z]/g, letter => letter.toUpperCase());

/** Build the filter for exactly the address strings that pickMatches() kept. */
export function matchedFilter(roles, rows) {
  const columns = addressColumns(roles);
  // One list is much shorter than many ORs, and some buildings have over 50 spellings.
  if (columns.length === 1) return `${columns[0]} in (${rows.map(row => quote(row[columns[0]])).join(", ")})`;
  const equals = (column, value) => value === undefined || value === null ? `${column} IS NULL` : `${column} = ${quote(value)}`;
  return rows.map(row => `(${columns.map(column => equals(column, row[column])).join(" AND ")})`).join(" OR ");
}

/**
 * Read the borough at the end of a typed address. Some cities have one address in several:
 * 100 Broadway is in Manhattan and in Brooklyn.
 *
 * :param known: Every area of the city, from the registry.
 * :return: The area in upper case, or "" when none is typed.
 */
export function typedArea(text, known = []) {
  const end = String(text).toUpperCase().replace(COUNTRY, "").replace(/[\s,]*\d{5}(?:-\d{4})?$/, "").replace(/[\s,]+[A-Z]{2}$/, "").replace(/[\s,]+NEW YORK$/, "").trim();
  return known.map(area => area.toUpperCase()).find(area => end.endsWith(` ${area}`) || end.endsWith(`,${area}`)) ?? "";
}

/** The area a row is in, in upper case, or "" when the dataset does not say. */
export function areaOf(roles, row) {
  const area = String(row[roles.area] ?? "").toUpperCase();
  return area === "UNSPECIFIED" ? "" : area;
}
