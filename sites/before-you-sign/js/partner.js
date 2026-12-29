// Contacts other sites, after asking the visitor, and logs every request. For a check, the form and
// the chat both go through ask(), to Public Record. The chat's own questions to Public Record's assistant
// go through the runtime, which shows its own card: watchChat() completes that card and logs them too.
// askHouse() asks a second site about noise and air. Its answer never decides a verdict.
import manifest from "../agent-manifest.json" with { type: "json" };
import { ActionBridgeClient } from "../runtime/action-transport.js";
import { TOPIC_NAMES } from "./claims.js";

export const PARTNER = { name: "Public Record", origin: manifest.allowed_peers[0] };
export const HOUSE = { name: "Ask the House", origin: manifest.allowed_peers[1] };
const NO_ANSWER = "Public Record did not answer, so this could not be checked.";
const SAID_NO = "You said no, so it was not sent";

/** Every request since the page loaded: {at, words, args, decision}. */
export const log = [];
const allowed = new Set();
const keyOf = ({ place, address }) => JSON.stringify([place, address]);

/** One request in plain words. */
export const inWords = ({ topic, about, year, address, place }) => `${TOPIC_NAMES[topic][0].toUpperCase()}${TOPIC_NAMES[topic].slice(1)}${about ? ` ${about}` : ""}${year ? ` from ${year}` : ""} at ${address}, ${place}`;

/** Run one action of another site and return its answer, or null when there is none. */
async function call(site, name, args) {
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

/**
 * Ask Public Record for records, after the visitor agrees.
 *
 * :param where: {place, address}.
 * :param requests: [{topic, mentions, about, year}]. "about" is for the visitor and is not sent.
 * :param confirm: Shows the requests to the visitor and resolves to true or false. One year at an
 *   address the visitor already agreed to needs no second question, as the first one says.
 * :return: The answers in the same order, each with its topic, or null when the visitor said no.
 */
export async function ask(where, requests, confirm) {
  const items = requests.map(request => ({ words: inWords({ ...request, ...where }), args: { ...where, topic: request.topic, ...(request.mentions ? { mentions: request.mentions } : {}), ...(request.year ? { year: request.year } : {}) } }));
  const covered = allowed.has(keyOf(where)) && requests.every(({ year }) => year);
  const yes = covered || await confirm(items);
  const at = new Date();
  log.push(...items.map(item => ({ ...item, at, decision: covered ? "Covered by your earlier yes" : yes ? "You allowed it" : SAID_NO })));
  if (!yes) return null;
  allowed.add(keyOf(where));
  return Promise.all(items.map(async ({ args }, index) => {
    const answer = await call(PARTNER, "lookup_address", args);
    return { ...(typeof answer?.ok === "boolean" ? answer : { ok: false, reason: NO_ANSWER }), topic: args.topic, about: requests[index].about };
  }));
}

// Another site wrote these texts, so only short plain ones are kept.
const texts = list => (Array.isArray(list) ? list : []).filter(text => typeof text === "string" && text.trim()).slice(0, 6).map(text => text.slice(0, 400));

/** The place that is this address: the same house number, in a place with one of these names. */
export function sameHouse(places, address, names) {
  const number = address.match(/\d+/)?.[0];
  return (Array.isArray(places) ? places : []).find(({ label, lat, lon } = {}) => typeof label === "string" && Number.isFinite(lat) && Number.isFinite(lon)
    && label.split(/[^0-9A-Za-z]+/).includes(number) && names.some(name => name.length > 3 && label.toLowerCase().includes(name.toLowerCase())));
}

/**
 * Ask the House what is near an address, after the visitor agrees. It gets the address without the
 * apartment, and then the point on the map that it found.
 *
 * :param where: {address, place, state, names}. names are the ways to write the place.
 * :param confirm: Shows the address to the visitor and resolves to true or false.
 * :param send: Runs one action of another site.
 * :return: {ok: true, label, senses}, {ok: false, reason}, or null when the visitor said no.
 */
export async function askHouse({ address, place, state, names }, confirm, send = call) {
  const building = address.replace(/\s*,?\s*(?:#|\b(?:apt|apartment|unit|suite|ste)\b\.?)\s*[\w-]+/i, "");
  const query = `${building}, ${place}, ${state}`;
  const yes = await confirm(query);
  const note = (words, args, decision) => log.push({ words: `${words}, from ${HOUSE.name}`, args, at: new Date(), decision });
  note("The point on the map for an address", { query }, yes ? "You allowed it" : SAID_NO);
  if (!yes) return null;
  const found = await send(HOUSE, "find_place", { query });
  if (!found) return { ok: false, reason: `${HOUSE.name} did not answer.` };
  const spot = sameHouse(found.places, building, names);
  if (!spot) return { ok: false, reason: `${HOUSE.name} did not find this exact address on its map, so it was not asked about noise and air.` };
  const point = { lat: spot.lat, lon: spot.lon };
  const senses = await Promise.all(["noise", "air"].map(async sense => {
    note(`${sense === "noise" ? "Noise" : "Air"} near that point`, point, "Covered by the same yes");
    const answer = await send(HOUSE, `sense_${sense}`, point);
    return { sense, answered: Array.isArray(answer?.findings), facts: texts(answer?.findings?.map?.(finding => finding?.fact)), questions: texts(answer?.ask), limits: texts(answer?.limits), sources: texts(answer?.sources) };
  }));
  return { ok: true, label: spot.label.slice(0, 200), senses };
}

/**
 * Put the chat's questions to Public Record in the same log, and ask about each one. One question
 * can lead Public Record's assistant to several requests, so each of those is logged too.
 *
 * :param engine: The runtime's engine. Its card shows only the first 140 characters.
 * :param changed: Called after each decision and each request.
 */
export function watchChat(engine, changed) {
  const card = engine.onConsent;
  engine.trace.addEventListener("event", ({ detail: { kind, phase, origin, tool, toolKind, args } }) => {
    if (kind !== "tool" || toolKind !== "website" || phase !== "start" || origin !== new URL(PARTNER.origin).host) return;
    log.push({ words: `A request by ${PARTNER.name}'s assistant, to answer that question (${tool.replace(/^website_/, "").replaceAll("_", " ")})`, args, at: new Date(), decision: "Covered by your yes to the question" });
    changed();
  });
  engine.onConsent = async info => {
    const asked = card(info);
    const shown = [...document.querySelectorAll("#agent-app .ns-consent-req")].at(-1);
    if (shown && info.requestText) shown.textContent = `“${info.requestText}”`;
    const yes = await asked !== "decline";
    log.push({ words: `A question from the chat to ${info.peerLabel}'s assistant`, args: info.requestText, at: new Date(), decision: yes ? "You allowed it" : SAID_NO });
    changed();
    // Never "always": the next question gets its own card.
    return yes ? "allow" : "decline";
  };
}
