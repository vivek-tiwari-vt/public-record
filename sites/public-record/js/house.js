// Asks Ask the House, a site another team made, what is near an address. Only after the visitor agrees, only
// about noise and air, and its words are shown as its own. Both sites use this file. A test keeps the two copies the same.
import { ActionBridgeClient } from "../runtime/action-transport.js";
import { parseAddress, streetOf, typedArea } from "./address.js";

export const HOUSE = { name: "Ask the House", origin: "https://ask-the-house.vercel.app" };

/** Run one action of another site and return its answer, or null when there is none. */
export async function call(site, name, args) {
  // A bridge does one action at a time, so each request has its own.
  const client = new ActionBridgeClient(`${site.origin}/bridge/action-bridge.html`, site.name);
  try {
    await client.connect();
    return await client.request("execute", { name, args, requestId: crypto.randomUUID(), slyData: {} });
  } catch (error) {
    console.error(error);
    return null;
  } finally {
    client.dispose();
  }
}

// Another site wrote these texts, so only short plain ones are kept.
const texts = list => (Array.isArray(list) ? list : []).filter(text => typeof text === "string" && text.trim()).slice(0, 6).map(text => text.slice(0, 400));

export const STATES = { CA: "California", FL: "Florida", IL: "Illinois", KY: "Kentucky", LA: "Louisiana", MD: "Maryland", MI: "Michigan", MN: "Minnesota", MO: "Missouri", NC: "North Carolina", NY: "New York", OH: "Ohio", TN: "Tennessee", TX: "Texas", WA: "Washington" };
const inOneWord = name => name.replaceAll(" ", "");

/**
 * The place on the map that is this address: the same house number, street, city and state. A
 * street written another way is refused, because an answer about another building is worse than none.
 *
 * :param building: House number and street, such as 4725 S Michigan Ave.
 * :param names: The ways to write the city, or the borough in a city that has them.
 */
export function sameHouse(places, building, state, names) {
  const wanted = parseAddress(building);
  if (!wanted) return undefined;
  const cities = names.map(name => name.toLowerCase());
  const found = (Array.isArray(places) ? places : []).flatMap(place => {
    const { label, lat, lon } = place ?? {};
    if (typeof label !== "string" || !Number.isFinite(lat) || !Number.isFinite(lon)) return [];
    // "4725, South Michigan Avenue, Chicago, Cook County, Illinois". A building's name may come first.
    const parts = label.split(",").map(part => part.trim());
    const at = parts.slice(0, 2).findIndex(part => part.toUpperCase() === wanted.house);
    const street = at < 0 ? null : parseAddress(`${parts[at]} ${parts[at + 1]}`);
    const rest = parts.slice(at + 2);
    const same = street && street.direction === wanted.direction && inOneWord(street.name) === inOneWord(wanted.name) && (!wanted.type || street.type === wanted.type)
      && rest.includes(STATES[state]) && rest.some(part => cities.includes(part.toLowerCase().replace(/^(?:city of|the) /, "")));
    return same ? [{ place, type: street.type }] : [];
  });
  // "100 Park" can be Park Avenue or Park Place.
  return new Set(found.map(({ type }) => type)).size === 1 ? found[0].place : undefined;
}

const POINTS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];

/** One finding as a line on a sign: its own words, its figure, and how far to turn an arrow that points north. */
function signOf(finding) {
  const [fact] = texts([finding?.fact]);
  if (!fact) return [];
  const { distance_m: far, direction, mean_ugm3: mean } = finding.data ?? {};
  const point = POINTS.indexOf(direction);
  if (Number.isFinite(far)) return [{ fact, figure: `${Math.round(far)} m`, ...(point >= 0 ? { turn: point * 45 } : {}) }];
  return [{ fact, ...(Number.isFinite(mean) ? { figure: `${Math.round(mean)} µg/m³` } : {}) }];
}

/**
 * What askHouse() needs to know about an address.
 *
 * :param entry: The city's entry in the registry.
 * :param matched: The addresses the city's lists had for it. New York has a Broadway in more than one
 *   borough, so there the borough stands for the city, and these may name it.
 */
export function whereFor({ place, state, aliases = [], cities = [place], areas = [] }, address, matched = []) {
  const areaIn = text => areas.find(name => text.replace(/[()]/g, "").toLowerCase().endsWith(` ${name.toLowerCase()}`));
  const found = [...new Set(matched.map(areaIn).filter(Boolean))];
  // Two lists can have the address in two boroughs. Then only the visitor knows which building is meant.
  const typed = typedArea(address, areas);
  const area = areas.find(name => name.toUpperCase() === typed) ?? (found.length === 1 ? found[0] : undefined);
  // A parish or county is wider than the city, so it does not show that a place is in the city.
  return { address, place: area ?? place, state, cities, names: area ? [area] : areas.length ? [] : [place, ...[...aliases, ...cities].filter(name => !/ (?:county|parish)$/i.test(name))] };
}

/**
 * Ask the House what is near an address, after the visitor agrees. It gets the house number, street,
 * city and state, without the apartment, and then the point on the map that it found.
 *
 * :param where: What whereFor() returns.
 * :param confirm: Shows the address to the visitor and resolves to true or false.
 * :param note: Called with (words, args, yes) for each request. yes is "same" when an earlier yes covers it.
 * :param send: Runs one action of another site.
 * :return: {ok: true, label, senses}, {ok: false, reason}, or null when the visitor said no. A sense has the
 *   site's own facts, and signs: each fact with its figure and the direction it points to, where it has them.
 */
export async function askHouse({ address, place, state, names, cities }, confirm, note, send = call) {
  if (!names.length) return { ok: false, reason: `This address can be in more than one part of ${place}. Type the borough after the address, then ask again.` };
  const building = streetOf(address, cities);
  const query = `${building}, ${place}, ${state}`;
  const yes = await confirm(query);
  note("The point on the map for an address", { query }, yes);
  if (!yes) return null;
  const found = await send(HOUSE, "find_place", { query });
  if (!found) return { ok: false, reason: `${HOUSE.name} did not answer.` };
  const spot = sameHouse(found.places, building, state, names);
  if (!spot) return { ok: false, reason: `${HOUSE.name} did not find this exact address on its map, so it was not asked about noise and air.` };
  const point = { lat: spot.lat, lon: spot.lon };
  const senses = await Promise.all(["noise", "air"].map(async sense => {
    note(`${sense === "noise" ? "Noise" : "Air"} near that point`, point, "same");
    const answer = await send(HOUSE, `sense_${sense}`, point);
    const findings = Array.isArray(answer?.findings) ? answer.findings : [];
    return { sense, answered: Array.isArray(answer?.findings), facts: texts(findings.map(finding => finding?.fact)), signs: findings.flatMap(signOf).slice(0, 6), questions: texts(answer?.ask), limits: texts(answer?.limits), sources: texts(answer?.sources) };
  }));
  return { ok: true, label: spot.label.slice(0, 200), senses };
}
