// The only code that contacts Public Record. It asks the visitor first and logs every request.
// The form and the assistant both go through ask().
import manifest from "../agent-manifest.json" with { type: "json" };
import { ActionBridgeClient } from "../runtime/action-transport.js";
import { TOPIC_NAMES } from "./claims.js";

export const PARTNER = { name: "Public Record", origin: manifest.allowed_peers[0] };
const NO_ANSWER = "Public Record did not answer, so this could not be checked.";

/** Every request since the page loaded: {at, words, args, decision}. */
export const log = [];
const allowed = new Set();
const keyOf = ({ place, address }) => JSON.stringify([place, address]);

/** One request in plain words. */
export const inWords = ({ topic, about, year, address, place }) => `${TOPIC_NAMES[topic][0].toUpperCase()}${TOPIC_NAMES[topic].slice(1)}${about ? ` ${about}` : ""}${year ? ` from ${year}` : ""} at ${address}, ${place}`;

async function call(args) {
  // A bridge does one action at a time, so each request has its own.
  const client = new ActionBridgeClient(`${PARTNER.origin}/bridge/action-bridge.html`, PARTNER.name);
  try {
    await client.connect();
    const answer = await client.request("execute", { name: "lookup_address", args, requestId: crypto.randomUUID(), slyData: {} });
    return typeof answer?.ok === "boolean" ? answer : { ok: false, reason: NO_ANSWER };
  } catch (error) {
    console.error(error);
    return { ok: false, reason: NO_ANSWER };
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
  log.push(...items.map(item => ({ ...item, at, decision: covered ? "Covered by your earlier yes" : yes ? "You allowed it" : "You said no, so it was not sent" })));
  if (!yes) return null;
  allowed.add(keyOf(where));
  return Promise.all(items.map(async ({ args }, index) => ({ ...await call(args), topic: args.topic, about: requests[index].about })));
}
