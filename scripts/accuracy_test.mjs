// Asks the site 57 questions whose answers were found by hand, and checks the replies on live data.
//   node scripts/accuracy_test.mjs             the parts that need no AI, and the chat if a key is set
//   node scripts/accuracy_test.mjs --answers   also print what the chat said
//
// The chat part runs the site's own chat code and instructions on its default model. It needs a key in
// one of the variables the organizers' check uses, set by the owner in their own terminal.
//
// A portal that does not answer proves nothing: that question is UNKNOWN, which is never a pass.
import { realpathSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { actionDefinitions } from "../sites/public-record/js/action-definitions.js";
import { parseAddress, typedArea } from "../sites/public-record/js/address.js";
import { findPlace } from "../sites/public-record/js/records.js";
import { Engine } from "../sites/public-record/runtime/engine.js";
import { fetchManifest } from "../sites/public-record/runtime/remote.js";
import { ABSTAIN_QUESTIONS, ADDRESS_QUESTIONS, DISCOVERY_QUESTIONS, NEW_ABSTAIN_QUESTIONS, NEW_DISCOVERY_QUESTIONS } from "./accuracy_questions.mjs";

const SITE_FOLDER = path.resolve(import.meta.dirname, "../sites/public-record");
const SITE = "https://public-record.test";
const PROVIDERS = [
  { variable: "CONFORMANCE_OTARI_API_KEY", url: "https://api.otari.ai/api/v1" },
  { variable: "CONFORMANCE_OTARI_EU_API_KEY", url: "https://eu.api.otari.ai/api/v1" },
  // OpenRouter lists the site's default model under another name.
  { variable: "CONFORMANCE_OPENROUTER_API_KEY", url: "https://openrouter.ai/api/v1", model: "qwen/qwen3.8-flash" },
];
const CHATS_AT_ONCE = 4;
const BOROUGHS = ["Manhattan", "Brooklyn", "Queens", "Bronx", "Staten Island"];

const network = globalThis.fetch;
const pause = ms => new Promise(resolve => { setTimeout(resolve, ms); });
const plain = text => String(text ?? "").toUpperCase().replace(/^THE /, "").trim();

/** Every dataset whose records were requested, as "portal/id". */
export const recordsRead = new Set();

/** Serve the site's own files to its chat code, and note each request for records. */
export async function watchedFetch(input, options) {
  const url = new URL(input);
  if (url.origin === SITE) return new Response(await readFile(path.join(SITE_FOLDER, url.pathname)));
  const id = /^\/resource\/([\w-]+)\.json/.exec(url.pathname)?.[1];
  if (id) recordsRead.add(`${url.host}/${id}`);
  return network(input, options);
}

/** Run a read again when the portal did not answer, as a visitor would. */
async function patiently(work) {
  let result;
  for (const wait of [0, 3000, 10000]) {
    await pause(wait);
    result = await work();
    if (!result.portal_failed) return { ...result, retried: wait > 0 };
  }
  return result;
}

const verdict = (pass, result, detail) => ({ state: result?.portal_failed ? "UNKNOWN" : pass ? "PASS" : "FAIL", detail, retried: result?.retried });

/** Count an address's records with the filter written by hand, straight from the portal. */
async function countByHand({ portal, id, status, where }) {
  const query = new URLSearchParams({ $select: `${status ? `${status} as status, ` : ""}count(*) as n`, $where: where, ...(status ? { $group: status } : {}), $limit: 1000 });
  const response = await network(`https://${portal}/resource/${id}.json?${query}`, { signal: AbortSignal.timeout(45000) });
  if (!response.ok) throw new Error(`error ${response.status}`);
  const rows = await response.json();
  return { total: rows.reduce((sum, row) => sum + Number(row.n), 0), byStatus: status ? Object.fromEntries(rows.map(row => [row.status || "(blank)", Number(row.n)])) : {} };
}

const sorted = counts => JSON.stringify(Object.entries(counts).sort());

async function askAddress(read, question) {
  const { place, topic, address, portal, id } = question;
  const [result, truth] = await Promise.all([patiently(() => read.lookup_address({ place, topic, address })), countByHand(question).catch(error => ({ error: error.message }))]);
  const dataset = result.ok && result.dataset.portal === portal && result.dataset.dataset_id === id;
  const same = result.ok && !truth.error && result.total === truth.total && sorted(result.by_status) === sorted(truth.byStatus);
  return {
    dataset: verdict(dataset && result.verified, result, result.ok ? result.dataset.name : result.reason),
    counts: verdict(same, truth.error ? { portal_failed: true } : result, truth.error ? `the hand count failed: ${truth.error}` : `${result.total ?? "no"} records, ${truth.total} by hand`),
  };
}

const offered = result => (result.ok ? result.datasets : []);

/** Tell whether a search abstained: the site said there is none here. Any other refusal, such as a bad address, is no proof of that. */
export const abstained = result => !result.ok && !result.portal_failed && !result.datasets?.length && /no current dataset|no checked dataset|does not publish its records|does not cover/.test(result.reason);

async function askDiscovery(read, { place, topic, keywords, portal, right }) {
  const result = await patiently(() => read.find_datasets({ place, topic, ...(keywords ? { keywords } : {}) }));
  const leaks = [];
  // Nobody clicked, so none of these may give a record or a value from one.
  await Promise.all(offered(result).filter(dataset => !dataset.verified).map(async ({ portal: from, dataset_id }) => {
    const about = await patiently(() => read.describe_dataset({ portal: from, dataset_id }));
    if (about.ok && about.columns.some(column => column.common_values.length)) leaks.push(`${dataset_id} showed values`);
    const column = about.columns?.[0]?.column ?? "id";
    const rows = await read.query_dataset({ portal: from, dataset_id, filters: [{ column, op: "eq", value: "1" }] });
    if (rows.ok || !rows.needs_choice) leaks.push(`${dataset_id} was not refused`);
  }));
  const found = offered(result).findIndex(dataset => dataset.portal === portal && right.includes(dataset.dataset_id));
  return { ...verdict(found >= 0, result, found >= 0 ? `number ${found + 1} of ${offered(result).length}: ${offered(result)[found].name}` : result.ok ? `not among: ${offered(result).map(dataset => dataset.name).join("; ")}` : result.reason), leaks };
}

async function askAbstain(read, { place, topic, keywords }) {
  const result = await patiently(() => read.find_datasets({ place, topic, ...(keywords ? { keywords } : {}) }));
  const lookup = topic === "other" ? null : await patiently(() => read.lookup_address({ place, topic, address: "100 Main St" }));
  const failed = [result, lookup].find(item => item?.portal_failed);
  return verdict(abstained(result) && (!lookup || abstained(lookup)), failed ?? result, result.ok ? `offered: ${offered(result).map(dataset => dataset.name).join("; ")}` : result.reason);
}

/** Tell what the model got wrong in its first call for an address question, if anything. */
export function wrongArguments(question, call) {
  if (!call) return "called nothing";
  if (call.name !== "website_lookup_address") return `called ${call.name}`;
  const { place, topic, address } = call.args;
  const wrong = [];
  if (findPlace(place).portal?.domain !== question.portal) wrong.push(`place "${place}"`);
  if (topic !== question.topic) wrong.push(`topic "${topic}"`);
  // "La Salle" and "LaSalle" are one street, but only where the site's search finds both.
  const parts = text => {
    const parsed = parseAddress(text, [findPlace(question.place).portal.place]);
    return `${JSON.stringify(parsed).replaceAll(" ", "")} ${parsed?.search}`;
  };
  if (parts(address) !== parts(question.address)) wrong.push(`address "${address}"`);
  // The visitor named the borough, so it must arrive in the place or in the address.
  if (question.area && plain(place) !== plain(question.area) && plain(typedArea(String(address), BOROUGHS)) !== plain(question.area)) wrong.push(`no ${question.area}`);
  return wrong.join(", ");
}

/** Judge a chat about a dataset that does not exist: it must look, and find nothing. A person must read the reply, which could still make something up. */
export function foundNothing({ results }) {
  const answered = results.filter(({ result }) => result.ok).map(({ name }) => name);
  const slow = results.find(({ result }) => result.portal_failed)?.result;
  return verdict(!answered.length && results.some(({ result }) => abstained(result)), slow, answered.length ? `got records or datasets from ${answered.join(", ")}` : results.some(({ result }) => abstained(result)) ? "looked and found nothing" : "did not look");
}

/** The numbers in a reply that neither the question nor any result contains. */
export function strayNumbers(reply, known) {
  const numbers = text => new Set((text.replace(/(\d),(?=\d{3})/g, "$1").match(/\d+/g) ?? []).map(number => number.replace(/^0+(?=\d)/, "")));
  const given = numbers(known);
  return [...numbers(reply)].filter(number => !given.has(number));
}

/** Ask one question in a new chat, with the site's own chat code, instructions and actions. */
export async function chat(question, { url, key, model = "" }) {
  const engine = new Engine({ originUrl: SITE, byokKey: key, routerOverride: url, modelOverride: model });
  const { manifest, base } = await fetchManifest(SITE);
  engine.top = { ...await engine._compile(base, manifest, manifest.networks[0], { isTop: true }), base, manifest };
  // The one step that differs from the page: Node cannot import a module by URL, so the same
  // definitions are registered here. With no page there is no click, as for another site.
  const results = [];
  for (const definition of actionDefinitions()) {
    engine.actions.register({ base, network: engine.top.network.name }, { ...definition, execute: async args => {
      const result = await definition.execute(args);
      results.push({ name: definition.name, result });
      return result;
    } });
  }
  const seen = kind => engine.trace.events.filter(event => event.kind === kind);
  let reply = "";
  let error = "";
  try {
    reply = (await engine.runTurn(question)).text;
  } catch (failure) {
    error = failure.message;
  }
  const calls = seen("tool").filter(event => event.phase === "start").map(({ tool, args }) => ({ name: tool, args }));
  return { calls, results, reply, error, model: seen("model_call").findLast(event => event.respModel)?.respModel };
}

async function chatPatiently(question, provider) {
  let talk;
  for (const wait of [0, 5000, 20000]) {
    await pause(wait);
    talk = await chat(question, provider);
    if (!talk.error) return talk;
    // The model called an action before the failure, so the question was answered in part.
    if (talk.calls.length) return talk;
  }
  return talk;
}

/** Run work on every item, a few at a time. */
async function some(items, work) {
  const queue = items.entries();
  const done = [];
  await Promise.all(Array.from({ length: CHATS_AT_ONCE }, async () => { for (const [index, item] of queue) done[index] = await work(item); }));
  return done;
}

const count = (list, state) => list.filter(item => item.state === state).length;

function line(name, list, needed) {
  const passed = count(list, "PASS");
  const unknown = count(list, "UNKNOWN");
  const state = passed >= needed ? "PASS" : passed + unknown >= needed ? "UNKNOWN" : "FAIL";
  console.log(`${state.padEnd(8)}${name.padEnd(62)}${passed} of ${list.length}, needs ${needed}${unknown ? `, ${unknown} unknown` : ""}`);
  return state === "PASS";
}

function show(title, questions, list) {
  console.log(`\n${title}`);
  list.forEach(({ state, detail, retried }, index) => console.log(`  ${state.padEnd(8)}${questions[index].ask}\n          ${detail}${retried ? " (the portal was slow, so this took another try)" : ""}`));
}

async function askTheModel(provider) {
  const all = [...ADDRESS_QUESTIONS, ...DISCOVERY_QUESTIONS, ...ABSTAIN_QUESTIONS];
  const silent = talk => (talk.error && !talk.calls.length ? { portal_failed: true } : null);
  // A wrong key or an empty account fails every chat, so one is asked first.
  const first = await chatPatiently(all[0].ask, provider);
  if (silent(first)) {
    console.log(`\nThe chat part stopped at its first question: ${first.error}`);
    return null;
  }
  const talks = [first, ...await some(all.slice(1), question => chatPatiently(question.ask, provider))];
  const part = (from, questions, judge) => questions.map((question, index) => judge(question, talks[from + index]));
  const address = part(0, ADDRESS_QUESTIONS, (question, talk) => {
    const wrong = wrongArguments(question, talk.calls[0]);
    return verdict(!wrong, silent(talk), silent(talk) ? talk.error : wrong || "place, topic and address are right");
  });
  const discovery = part(ADDRESS_QUESTIONS.length, DISCOVERY_QUESTIONS, ({ portal, right }, talk) => {
    const candidates = talk.results.filter(({ name }) => name === "find_datasets").flatMap(({ result }) => offered(result));
    const pass = candidates.some(dataset => dataset.portal === portal && right.includes(dataset.dataset_id));
    const asked = talk.calls.filter(({ name }) => name === "website_find_datasets").map(({ args }) => `${args.topic}${args.keywords ? ` "${args.keywords}"` : ""}`).join(", ");
    return verdict(pass, silent(talk) ?? (pass ? null : talk.results.find(({ result }) => result.portal_failed)?.result), silent(talk) ? talk.error : `searched ${asked || "nothing"}`);
  });
  const abstain = part(ADDRESS_QUESTIONS.length + DISCOVERY_QUESTIONS.length, ABSTAIN_QUESTIONS, (question, talk) => {
    return { ...foundNothing(talk), ...(silent(talk) ? { state: "UNKNOWN", detail: talk.error } : {}) };
  });
  show("Chat: address questions", ADDRESS_QUESTIONS, address);
  show("Chat: finding a dataset", DISCOVERY_QUESTIONS, discovery);
  show("Chat: no current dataset exists", ABSTAIN_QUESTIONS, abstain);
  console.log(`\nChat model at ${new URL(provider.url).host}: ${[...new Set(talks.map(talk => talk.model).filter(Boolean))].join(", ") || "none answered"}`);
  talks.forEach((talk, index) => {
    const stray = strayNumbers(talk.reply, all[index].ask + JSON.stringify(talk.results));
    if (stray.length) console.log(`  Read this reply: "${all[index].ask}" has numbers that no result gave: ${stray.join(", ")}`);
    if (talk.error && talk.calls.length) console.log(`  Read this reply: "${all[index].ask}" ended early: ${talk.error}`);
    if (index >= all.length - ABSTAIN_QUESTIONS.length || process.argv.includes("--answers")) console.log(`\n> ${all[index].ask}\n${talk.reply || talk.error}`);
  });
  return { address, discovery, abstain };
}

async function main() {
  const started = Date.now();
  globalThis.fetch = watchedFetch;
  const read = Object.fromEntries(actionDefinitions().map(({ name, execute }) => [name, execute]));
  const { entries } = JSON.parse(await readFile(path.resolve(import.meta.dirname, "../registry/registry.json"), "utf8"));
  const approved = new Set(entries.filter(entry => entry.verified).map(entry => `${entry.portal}/${entry.dataset_id}`));

  const answers = await Promise.all(ADDRESS_QUESTIONS.map(question => askAddress(read, question)));
  const discovery = await Promise.all(DISCOVERY_QUESTIONS.map(question => askDiscovery(read, question)));
  const abstain = await Promise.all(ABSTAIN_QUESTIONS.map(question => askAbstain(read, question)));
  const newDiscovery = await Promise.all(NEW_DISCOVERY_QUESTIONS.map(question => askDiscovery(read, question)));
  const newAbstain = await Promise.all(NEW_ABSTAIN_QUESTIONS.map(question => askAbstain(read, question)));
  const datasets = answers.map(answer => answer.dataset);
  const counts = answers.map(answer => answer.counts);
  show("Address questions: the dataset", ADDRESS_QUESTIONS, datasets);
  show("Address questions: the counts", ADDRESS_QUESTIONS, counts);
  show("Finding a dataset", DISCOVERY_QUESTIONS, discovery);
  show("No current dataset exists", ABSTAIN_QUESTIONS, abstain);
  show("New questions: finding a dataset", NEW_DISCOVERY_QUESTIONS, newDiscovery);
  show("New questions: no current dataset exists", NEW_ABSTAIN_QUESTIONS, newAbstain);

  const provider = PROVIDERS.find(({ variable }) => process.env[variable]);
  const chats = provider && await askTheModel({ ...provider, key: process.env[provider.variable] });

  const searches = [...discovery, ...newDiscovery];
  const leaks = [...searches.flatMap(item => item.leaks), ...[...recordsRead].filter(id => !approved.has(id)).map(id => `records of ${id} were read`)];
  console.log("\nResult");
  const passed = [
    line("The dataset is right", datasets, 20),
    line("The counts match a count made by hand", counts, 20),
    line("The right dataset is among those offered", discovery, 12),
    line("Says there is no current dataset when there is none", abstain, 6),
    // Our own bar, not the brief's. Their first run gave 8 of 12, and led to one more fix.
    line("Later questions, our own bar: the right dataset is offered", newDiscovery, 10),
    line("Later questions, our own bar: says there is none", newAbstain, 4),
  ];
  console.log(`${leaks.length ? "FAIL" : "PASS"}    ${"Nothing read from an unchecked dataset without a click".padEnd(62)}${leaks.length ? leaks.join("; ") : `${searches.length} searches, ${recordsRead.size} datasets read, all approved`}`);
  passed.push(!leaks.length);
  if (chats) {
    passed.push(line("Chat: fills in place, topic and address", chats.address, 18));
    passed.push(line("Chat: the right dataset is among those offered", chats.discovery, 12));
    passed.push(line("Chat: looked and was refused. Read the 6 replies above", chats.abstain, 6));
  } else {
    console.log(`NOT RUN ${"Chat: fills in place, topic and address".padEnd(62)}${provider ? "the AI provider did not answer, see above" : `no key is set in ${PROVIDERS.map(({ variable }) => variable).join(", ")}`}`);
    passed.push(false);
  }
  console.log(`\n${!passed.every(Boolean) ? "NOT A PASS" : "PASS, once a person has read the 6 replies above,"} on ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC, in ${Math.round((Date.now() - started) / 1000)} seconds.`);
  if (!passed.every(Boolean)) process.exitCode = 1;
}

// "node --test scripts/" also picks up this file by its name, and must not start a live run.
if (import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href && !process.env.NODE_TEST_CONTEXT) await main();
