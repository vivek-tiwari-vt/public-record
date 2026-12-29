// The page: the listing, its claims, the verdicts, the building's history and the list of what was sent.
import registry from "../data/registry.json" with { type: "json" };
import { CLAIMS, TOPIC_NAMES, VERDICTS, findClaims, judge, requestsFor } from "./claims.js";
import { PARTNER, ask, log } from "./partner.js";
import { yearChart } from "./year-chart.js";

const $ = selector => document.querySelector(selector);
const EXAMPLE = {
  place: "Chicago",
  address: "4725 S Michigan Ave",
  text: "Sunny 2-bedroom near the Green Line. Recently renovated, up to code and well maintained. Quiet building, pest free. Heat included. Available now, first month's rent moves you in.",
};
const topicsOf = place => registry.entries.filter(entry => entry.verified && entry.place === place && TOPIC_NAMES[entry.topic]).map(entry => entry.topic);
export const PLACES = [...new Set(registry.entries.map(({ place }) => place))].filter(place => topicsOf(place).length);
const NOTE = "Records are about the whole building, not one apartment. A permit shows that work was allowed, not that it was done. A complaint is a report, not proof.";

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.flat().filter(child => child !== null && child !== undefined));
  return node;
}
const capital = text => `${text[0].toUpperCase()}${text.slice(1)}`;
const longDate = date => (date ? new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" }) : "an unknown date");
const chip = verdict => el("span", { className: `chip ${verdict}` }, VERDICTS[verdict]);
// Links come from another site, so only web addresses become links.
const link = (href, text) => (/^https:\/\//.test(href) ? el("a", { href, target: "_blank", rel: "noopener" }, text) : text);

const tabs = new Map(CLAIMS.map(({ id, label }) => {
  const box = el("input", { type: "checkbox", value: id });
  const verdict = el("span", { className: "tab-verdict" });
  return [id, { box, verdict, node: el("label", { className: "tab" }, box, el("span", {}, label), verdict) }];
}));

/** Take the verdicts away, because they no longer match what the form says. */
function clear() {
  $("#result").hidden = true;
  for (const { verdict, node } of tabs.values()) {
    verdict.replaceChildren();
    delete node.dataset.verdict;
  }
}

function tick(ids) {
  for (const [id, { box }] of tabs) box.checked = ids.includes(id);
}

function edit() {
  $("#marked").hidden = true;
  $("#ad-field").hidden = false;
  clear();
}

/** Ask the visitor, on a card that shows exactly what will be sent and to whom. */
function confirm(items) {
  const card = $("#consent");
  $("#consent-host").textContent = new URL(PARTNER.origin).host;
  $("#consent-items").replaceChildren(...items.map(({ words }) => el("li", {}, words)));
  card.returnValue = "";
  card.showModal();
  return new Promise(resolve => card.addEventListener("close", () => resolve(card.returnValue === "allow"), { once: true }));
}

function showLog() {
  $("#sent").hidden = !log.length;
  $("#sent-list").replaceChildren(...log.map(({ at, words, args, decision }) => el("li", {},
    el("b", {}, words), el("span", { className: "quiet" }, ` ${at.toLocaleTimeString("en-US")}. ${decision}.`),
    el("code", {}, JSON.stringify(args)))));
}

async function askAndLog(where, requests) {
  try {
    return await ask(where, requests, confirm);
  } finally {
    showLog();
  }
}

function recordsTable(answer, caption, limit) {
  const { roles, rows } = answer;
  const columns = [[roles.date, "Date"], [roles.status, "Status"], [roles.description, "What it says"], [roles.record_id, "Record number"]].filter(([name]) => name);
  const cell = value => el("td", {}, value === undefined || value === null || value === "" ? "Not given" : /^\d{4}-\d{2}-\d{2}T/.test(value) ? String(value).slice(0, 10) : String(value));
  return el("div", { className: "scroll", tabIndex: 0 }, el("table", {}, el("caption", {}, caption),
    el("thead", {}, el("tr", {}, columns.map(([, label]) => el("th", { scope: "col" }, label)))),
    el("tbody", {}, rows.slice(0, limit).map(row => el("tr", {}, columns.map(([name]) => cell(row[name])))))));
}

/** The lines that name the city's list behind a verdict. Each warning shows once on the page. */
function source(answer, warned) {
  const { dataset, matched, queries } = answer;
  const warnings = (answer.warnings ?? []).filter(text => !warned.has(text));
  warnings.forEach(text => warned.add(text));
  return el("div", { className: "source" },
    el("p", {}, "From ", link(dataset.url, dataset.name), `, published by ${dataset.publisher}, last updated ${longDate(dataset.updated)}. `, matched?.length ? `Address as the city writes it: ${matched.map(item => item.address).join(", ")}.` : ""),
    warnings.map(text => el("p", { className: "warning" }, text)),
    el("details", {}, el("summary", {}, "The exact requests to the city"), (queries ?? []).map(url => el("p", { className: "query" }, link(url, decodeURIComponent(String(url).replaceAll("+", " ")))))));
}

/** The listing's own words, with each checked claim marked and its verdict written after it. */
function markUp(text, results) {
  const found = findClaims(text);
  const marks = results.flatMap(({ claim, quote, verdict }) => {
    const at = quote ? text.toLowerCase().indexOf(quote.toLowerCase()) : -1;
    return at >= 0 ? [{ start: at, end: at + quote.length, verdict }] : found.filter(({ id }) => id === claim.id).map(({ start, end }) => ({ start, end, verdict }));
  }).sort((a, b) => a.start - b.start);
  const parts = [];
  let from = 0;
  for (const { start, end, verdict } of marks) {
    if (start < from) continue;
    // A comma or a full stop stays with its word, before the verdict.
    const after = text.slice(end).match(/^[.,;:!?)]*/)[0];
    parts.push(text.slice(from, start), el("mark", { className: verdict }, text.slice(start, end)), `${after}\u00a0`, chip(verdict));
    from = end + after.length;
  }
  $("#marked-text").replaceChildren(...parts, text.slice(from));
}

function finding({ claim, quote, verdict, because, from }, warned) {
  const shown = from.filter(answer => answer.rows?.length && verdict !== "none");
  return el("li", { className: `finding ${verdict}` },
    el("h3", {}, quote ? `“${quote}”` : claim.label, " ", chip(verdict)),
    el("p", { className: "because" }, because),
    shown.map(answer => recordsTable(answer, `The newest ${TOPIC_NAMES[answer.topic]}${answer.about ? ` ${answer.about}` : ""}`, 3)),
    from.map(answer => source(answer, warned)));
}

/** One chart for each list, all starting in the same year, so a year lines up from chart to chart. */
function history(where, answers) {
  const counted = answers.filter(answer => answer.ok && !answer.about && answer.by_year?.length);
  const first = Math.min(...counted.flatMap(answer => answer.by_year.map(({ year }) => year)));
  return counted.map(answer => {
    const region = el("div", { className: "one-year" });
    region.ariaLive = "polite";
    let latest = 0;
    const onPick = async year => {
      const mine = ++latest;
      if (!year) return region.replaceChildren();
      region.replaceChildren(el("p", {}, `Asking Public Record for ${year}.`));
      const [found] = await askAndLog(where, [{ topic: answer.topic, year }]) ?? [];
      if (mine !== latest) return undefined;
      return region.replaceChildren(!found ? "" : found.ok ? recordsTable(found, found.total > found.rows.length ? `The newest ${found.rows.length} of ${found.total} from ${year}` : `Every record from ${year}`, 20) : el("p", {}, found.reason));
    };
    const words = answer.topic === "permits" ? ["Still active", "No longer active"] : ["Still open", "No longer open"];
    return el("div", { className: "chart" }, yearChart({ title: `${capital(TOPIC_NAMES[answer.topic])} per year.`, years: answer.by_year, undated: answer.undated, open: words[0], rest: words[1], first, onPick }), region);
  });
}

function headline(results) {
  const against = results.filter(({ verdict }) => verdict === "disagree").length;
  const agree = results.filter(({ verdict }) => verdict === "agree").length;
  // Finding nothing is not good news, so the heading never sounds like it.
  if (!against && !agree) return results.length === 1 ? "The city's records do not settle this claim" : "The city's records do not settle any of these claims";
  if (!against) return results.length === 1 ? "The city's records agree with this claim" : `The city's records agree with ${agree} of these ${results.length} claims${agree < results.length ? " and do not settle the rest" : ""}`;
  return against === results.length ? (results.length === 1 ? "The city's records disagree with this claim" : `The city's records disagree with ${results.length === 2 ? "both" : `all ${results.length}`} claims`) : `The city's records disagree with ${against} of these ${results.length} claims`;
}

function show(...content) {
  const region = $("#result");
  region.hidden = false;
  region.replaceChildren(...content.flat().filter(Boolean));
  const heading = region.querySelector("h2");
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

let running = false;

/**
 * Check claims about an address. The form and the assistant both use this.
 *
 * :param claims: [{claim, quote}]: claim IDs, with the listing's words when there are any.
 * :param text: The listing in the form, to mark. The assistant's listing is in the chat, so it gives none.
 * :return: What the assistant reads: the verdicts and their sources, or a reason.
 */
export async function check({ place, address, claims, text = "" }) {
  if (running) return { ok: false, reason: "A check is already running on this page. Wait for it to finish." };
  running = true;
  const button = $("#check button[type=submit]");
  button.disabled = true;
  try {
    clear();
    const wanted = CLAIMS.filter(({ id }) => claims.some(item => item.claim === id)).map(claim => ({ claim, quote: claims.find(item => item.claim === claim.id).quote?.trim() }));
    const where = { place, address };
    const requests = requestsFor(wanted.map(({ claim }) => claim.id), topicsOf(place));
    const answers = await askAndLog(where, requests);
    if (!answers) {
      show(el("h2", {}, "Nothing was sent, so nothing was checked"), el("p", { className: "lead" }, "You can change the listing or the address and check again."));
      return { ok: false, reason: "The visitor said no on the card, so nothing was sent and nothing was checked." };
    }
    const unsure = answers.find(answer => answer.choices || answer.areas);
    if (unsure) {
      const options = unsure.choices ?? unsure.areas.map(area => `${address}, ${area}`);
      show(el("h2", {}, "Which address do you mean?"), el("ul", { className: "options" }, options.map(option => el("li", {}, el("button", { type: "button", onclick: () => { $("#address").value = option; check({ place, address: option, claims, text }); } }, option)))));
      return { ok: false, reason: `The city has more than one address like this: ${options.join("; ")}. Ask the visitor which one it is.` };
    }
    const failed = answers.filter(answer => !answer.ok);
    if (failed.length === answers.length && new Set(failed.map(({ reason }) => reason)).size === 1) {
      show(el("h2", {}, "Nothing could be checked"), el("p", { className: "lead" }, failed[0].reason));
      return { ok: false, reason: failed[0].reason };
    }
    const partly = failed.length ? `${failed.length} of the ${answers.length} requests got no answer, so a claim below may be only partly checked. City portals are sometimes slow, and a second try often works.` : "";
    const results = wanted.map(({ claim, quote }) => ({ claim, quote, ...judge(claim, answers.filter(answer => claim.topics.includes(answer.topic) && answer.about === claim.about), place) }));
    for (const { claim, verdict } of results) {
      const tab = tabs.get(claim.id);
      tab.node.dataset.verdict = verdict;
      tab.verdict.replaceChildren(VERDICTS[verdict]);
    }
    if (text.trim()) {
      markUp(text, results);
      $("#marked").hidden = false;
      $("#ad-field").hidden = true;
    }
    const charts = history(where, answers);
    const warned = new Set();
    show(
      el("h2", {}, headline(results)),
      el("p", { className: "lead" }, `Checked against ${place}'s own records at ${address}. ${NOTE}`),
      partly ? [el("p", { className: "lead warning" }, partly), el("p", {}, el("button", { type: "button", className: "again", onclick: () => check({ place, address, claims, text }) }, "Check again"))] : null,
      el("ul", { className: "findings" }, results.map(result => finding(result, warned))),
      charts.length ? [el("h2", { className: "second" }, "What the city has on file at this address, year by year"), ...charts] : null);
    return {
      ok: true, place, address,
      verdicts: results.map(({ claim, quote, verdict, because, from }) => ({ claim: claim.label, ...(quote ? { quote } : {}), verdict: VERDICTS[verdict], because, sources: from.map(({ dataset }) => ({ name: dataset.name, publisher: dataset.publisher, updated: dataset.updated, url: dataset.url })) })),
      warnings: [...(partly ? [partly] : []), ...warned],
      note: NOTE,
      partner: { name: PARTNER.name, link: PARTNER.origin },
    };
  } finally {
    running = false;
    button.disabled = false;
  }
}

/** The assistant names a listing's claims. The same check runs, and the form shows what was checked. */
export function checkFromAssistant({ place, address, claims }) {
  if (running) return check({ place, address, claims });
  edit();
  $("#place").value = place;
  $("#address").value = address;
  tick(claims.map(({ claim }) => claim));
  return check({ place, address, claims });
}

$("#place").replaceChildren(...PLACES.map(place => el("option", { value: place }, place)));
$("#place").value = "Chicago";
$("#partner-link").href = PARTNER.origin;
$("#tabs").append(...[...tabs.values()].map(({ node }) => node));
$("#ad").oninput = () => {
  tick(findClaims($("#ad").value).map(({ id }) => id));
  clear();
};
for (const field of [$("#place"), $("#address"), $("#tabs")]) field.addEventListener("input", clear);
$("#edit").onclick = () => {
  edit();
  $("#ad").focus();
};
$("#example").onclick = () => {
  edit();
  $("#place").value = EXAMPLE.place;
  $("#address").value = EXAMPLE.address;
  $("#ad").value = EXAMPLE.text;
  $("#ad").oninput();
};
$("#check").onsubmit = event => {
  event.preventDefault();
  const text = $("#ad").value;
  const found = findClaims(text);
  const claims = [...tabs].filter(([, { box }]) => box.checked).map(([id]) => {
    const words = found.find(item => item.id === id);
    return { claim: id, ...(words ? { quote: text.slice(words.start, words.end) } : {}) };
  });
  const first = tabs.values().next().value.box;
  first.setCustomValidity(claims.length ? "" : "Tick at least one claim to check.");
  if (!claims.length) {
    first.reportValidity();
    return;
  }
  check({ place: $("#place").value, address: $("#address").value.trim(), claims, text }).catch(error => {
    console.error(error);
    show(el("h2", {}, "Something went wrong on this page, so nothing was checked"), el("p", { className: "lead" }, "Reload it and try again."));
  });
};
$("#tabs").addEventListener("input", () => tabs.values().next().value.box.setCustomValidity(""));
