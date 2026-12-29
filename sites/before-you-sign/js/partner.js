// Contacts other sites, after asking the visitor, and logs every request. For a check, the form and
// the chat both go through ask(), to Public Record. The chat's own questions to Public Record's assistant
// go through the runtime, which shows its own card: watchChat() completes that card and logs them too.
// askHouse() asks a second site about noise and air (house.js). Its answer never decides a verdict.
import manifest from "../agent-manifest.json" with { type: "json" };
import { TOPIC_NAMES } from "./claims.js";
import { HOUSE, askHouse as askTheHouse, call } from "./house.js";

export const PARTNER = { name: "Public Record", origin: manifest.allowed_peers[0] };
const NO_ANSWER = "Public Record did not answer, so this could not be checked.";
const SAID_NO = "You said no, so it was not sent";

/** Every request since the page loaded: {at, words, args, decision}. */
export const log = [];
const allowed = new Set();
const keyOf = ({ place, address }) => JSON.stringify([place, address]);

/** One request in plain words. */
export const inWords = ({ topic, about, year, address, place }) => `${TOPIC_NAMES[topic][0].toUpperCase()}${TOPIC_NAMES[topic].slice(1)}${about ? ` ${about}` : ""}${year ? ` from ${year}` : ""} at ${address}, ${place}`;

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

/** Ask the House what is near an address, and log what was sent. */
export const askHouse = (where, confirm, send) => askTheHouse(where, confirm, (words, args, yes) => log.push({ words: `${words}, from ${HOUSE.name}`, args, at: new Date(), decision: yes === "same" ? "Covered by the same yes" : yes ? "You allowed it" : SAID_NO }), send);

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
