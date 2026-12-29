// The page: the listing, its claims, the verdicts, the building's history and the list of what was sent.
import registry from "../data/registry.json" with { type: "json" };
import { CLAIMS, TOPIC_NAMES, VERDICTS, findClaims, judge, oneBuilding, requestsFor } from "./claims.js";
import { HOUSE, PARTNER, ask, askHouse, log } from "./partner.js";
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
// Links come from another site, so only web addresses become links. Public Record itself may run on this computer.
const link = (href, text) => (/^https:\/\//.test(href) || String(href).startsWith(`${PARTNER.origin}/`) ? el("a", { href, target: "_blank", rel: "noopener" }, text) : text);

const tabs = new Map(CLAIMS.map(({ id, label }) => {
  const box = el("input", { type: "checkbox", value: id });
  const verdict = el("span", { className: "tab-verdict" });
  return [id, { box, verdict, node: el("label", { className: "tab" }, box, el("span", {}, label), verdict) }];
}));

/** Take the verdicts away, also from the marked listing, because they no longer match the form. */
function clear() {
  $("#result").hidden = true;
  $("#marked").hidden = true;
  $("#ad-field").hidden = false;
  for (const { verdict, node } of tabs.values()) {
    verdict.replaceChildren();
    delete node.dataset.verdict;
  }
}

function tick(ids) {
  for (const [id, { box }] of tabs) box.checked = ids.includes(id);
}

/** Ask the visitor, on a card that shows exactly what will be sent and to whom. */
function confirm(items) {
  $("#consent-host").textContent = new URL(PARTNER.origin).host;
  $("#consent-items").replaceChildren(...items.map(({ words, args }) => el("li", {}, words, args.mentions ? el("span", { className: "quiet" }, ` (words: ${args.mentions.map(word => word.trim()).join(", ")})`) : "")));
  return answerOn($("#consent"));
}

/** Open a card and wait for the visitor's answer. Closing it any other way is a no. */
function answerOn(card) {
  card.returnValue = "";
  card.showModal();
  return new Promise(resolve => card.addEventListener("close", () => resolve(card.returnValue === "allow"), { once: true }));
}

export function showLog() {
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
  const { dataset, matched, queries, asked_at: askedAt, recheck_url: recheck } = answer;
  const warnings = (answer.warnings ?? []).filter(text => !warned.has(text));
  warnings.forEach(text => warned.add(text));
  return el("div", { className: "source" },
    el("p", {}, "From ", link(dataset.url, dataset.name), `, published by ${dataset.publisher}, ${dataset.updated || !dataset.newest_record ? `last updated ${longDate(dataset.updated)}` : `whose newest record is from ${longDate(dataset.newest_record)}`}. `, matched?.length ? `Address as the city writes it: ${matched.map(item => item.address).join(", ")}.` : ""),
    // The link must lead to Public Record itself, whatever the answer says.
    String(recheck).startsWith(`${PARTNER.origin}/`) ? el("p", {}, `Read from the city on ${new Date(askedAt).toLocaleString("en-US", { dateStyle: "long", timeStyle: "short" })}. `, link(recheck, "Check it again on Public Record"), " and see whether anything has changed.") : null,
    warnings.map(text => el("p", { className: "warning" }, text)),
    el("details", {}, el("summary", {}, "The exact requests to the city"), (queries ?? []).map(url => el("p", { className: "query" }, link(url, decodeURIComponent(String(url).replaceAll("+", " ")))))));
}

/** The listing's own words, with each checked claim marked and its verdict written after it. */
function markUp(text, results) {
  const verdicts = new Map(results.map(({ claim, verdict }) => [claim.id, verdict]));
  const parts = [];
  let from = 0;
  for (const { id, start, end } of findClaims(text)) {
    const verdict = verdicts.get(id);
    if (!verdict) continue;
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
    el("h3", {}, claim.label, " ", chip(verdict)),
    quote ? el("p", { className: "quiet" }, `The listing says “${quote}”.`) : null,
    el("p", { className: "because" }, because),
    shown.map(answer => recordsTable(answer, `The newest ${TOPIC_NAMES[answer.topic]}${answer.about ? ` ${answer.about}` : ""}`, 3)),
    from.map(answer => source(answer, warned)));
}

/** One chart for each list, all starting in the same year, so a year lines up from chart to chart. */
function history(where, answers, warned) {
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
    const words = answer.topic === "permits" ? ["Still active", "Not marked active"] : ["Still open", "Not marked open"];
    return el("div", { className: "chart" }, yearChart({ title: `${capital(TOPIC_NAMES[answer.topic])} per year.`, years: answer.by_year, undated: answer.undated, open: words[0], rest: words[1], first, onPick }), source(answer, warned), region);
  });
}

const SENSES = { noise: "Noise", air: "Air" };

/** What another site knows about the surroundings, once the visitor asks for it. It changes no verdict. */
function surroundings({ place, address }, answers) {
  const { state, aliases, cities = [place], areas = [] } = registry.entries.find(entry => entry.place === place);
  // New York has a Broadway in more than one borough, so there the borough stands for the city.
  const area = areas.find(name => [address, ...answers.flatMap(answer => answer.matched ?? []).map(found => found.address.replace(/[()]/g, ""))].some(text => text.toLowerCase().endsWith(` ${name.toLowerCase()}`)));
  const out = el("div", { ariaLive: "polite" });
  const site = () => link(HOUSE.origin, HOUSE.name);
  const button = el("button", { type: "button", className: "again", onclick: async () => {
    button.disabled = true;
    try {
      const found = await askHouse({ address, place: area ?? place, state, cities, names: area ? [area] : areas.length ? [] : [place, ...[...aliases, ...cities].filter(name => !/ (?:county|parish)$/i.test(name))] }, query => {
        $("#house-host").textContent = new URL(HOUSE.origin).host;
        $("#house-query").textContent = query;
        out.replaceChildren(el("p", {}, `Waiting for ${HOUSE.name}.`));
        return answerOn($("#consent-house"));
      });
      if (!found) out.replaceChildren(el("p", {}, `Nothing was sent to ${HOUSE.name}.`));
      else if (!found.ok) out.replaceChildren(el("p", { className: "warning" }, found.reason));
      else out.replaceChildren(
        el("p", {}, site(), ` looked at this place on the map: ${found.label}. These are its own words. Nobody has checked them for this page.`),
        ...found.senses.map(({ sense, answered, facts, questions, limits, sources }) => el("div", { className: "sense" },
          el("h3", {}, SENSES[sense]),
          !answered ? el("p", { className: "warning" }, `${HOUSE.name} did not answer about this.`) : facts.length ? el("ul", {}, facts.map(text => el("li", {}, text))) : el("p", {}, "It found nothing to report. That does not prove there is nothing."),
          questions.length ? el("p", {}, "Worth asking: ", questions.join(" ")) : null,
          [...limits, ...sources].map(text => el("p", { className: "quiet" }, text)))));
    } catch (error) {
      console.error(error);
      out.replaceChildren(el("p", { className: "warning" }, "Something went wrong on this page. Reload it and try again."));
    } finally {
      button.disabled = false;
      showLog();
    }
  } }, `Ask about noise and air`);
  return el("section", { className: "around" },
    el("h2", { className: "second" }, "Noise and air around this address"),
    el("p", { className: "lead" }, "City records say little about the street outside. ", site(), ", a website made by someone else, reads open maps and air data. Its answer changes no verdict above."),
    button, out);
}

function headline(results) {
  const against = results.filter(({ verdict }) => verdict === "disagree").length;
  const agree = results.filter(({ verdict }) => verdict === "agree").length;
  // Finding nothing is not good news, so the heading never sounds like it.
  if (!against && !agree) return results.length === 1 ? "The city's records do not settle this claim" : "The city's records do not settle any of these claims";
  const [word, count] = against ? ["disagree", against] : ["agree", agree];
  if (count === results.length) return `The city's records ${word} with ${count === 1 ? "this claim" : count === 2 ? "both claims" : `all ${count} claims`}`;
  return `The city's records ${word} with ${count} of these ${results.length} claims${against ? "" : " and do not settle the rest"}`;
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
 * :param claims: The IDs of the claims.
 * :param text: The listing in the form, to mark. The assistant's listing is in the chat, so it gives none.
 * :return: What the assistant reads: the verdicts and their sources, or a reason.
 */
export async function check({ place, address, claims, text = "" }) {
  if (running) return { ok: false, reason: "A check is already running on this page. Wait for it to finish." };
  running = true;
  // A form changed during a check would stand next to verdicts for something else.
  const lock = on => { for (const field of $("#check").elements) field.disabled = on; };
  lock(true);
  try {
    clear();
    const found = findClaims(text);
    const wanted = CLAIMS.filter(({ id }) => claims.includes(id)).map(claim => {
      const words = found.find(({ id }) => id === claim.id);
      return { claim, quote: words?.sentence };
    });
    const where = { place, address };
    const requests = requestsFor(wanted.map(({ claim }) => claim.id), topicsOf(place));
    const given = await askAndLog(where, requests);
    if (!given) {
      show(el("h2", {}, "Nothing was sent, so nothing was checked"), el("p", { className: "lead" }, "You can change the listing or the address and check again."));
      return { ok: false, reason: "The visitor said no on the card, so nothing was sent and nothing was checked." };
    }
    const { answers, options } = oneBuilding(given, address, registry.entries.find(entry => entry.place === place));
    if (options.length) {
      show(el("h2", {}, "Which address do you mean?"), el("ul", { className: "options" }, options.map(option => el("li", {}, el("button", { type: "button", onclick: () => { $("#address").value = option; check({ place, address: option, claims, text }); } }, option)))));
      return { ok: false, reason: `The city has more than one address like this: ${options.join("; ")}. Ask the visitor which one it is.` };
    }
    const failed = answers.filter(answer => !answer.ok);
    if (failed.length === answers.length) {
      const reason = [...new Set(failed.map(answer => answer.reason))].join(" ");
      show(el("h2", {}, "Nothing could be checked"), el("p", { className: "lead" }, reason));
      return { ok: false, reason };
    }
    const silent = failed.filter(answer => !answer.other);
    const partly = silent.length ? `${silent.length} of the ${answers.length} requests got no answer, so a claim below may be only partly checked. City portals are sometimes slow. A later try may work.` : "";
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
    const warned = new Set();
    const findings = results.map(result => finding(result, warned));
    const charts = history(where, answers, warned);
    show(
      el("h2", {}, headline(results)),
      el("p", { className: "lead" }, `Checked against ${place}'s own records at ${address}. ${NOTE}`),
      partly ? [el("p", { className: "lead warning" }, partly), el("p", {}, el("button", { type: "button", className: "again", onclick: () => check({ place, address, claims, text }) }, "Check again"))] : null,
      el("ul", { className: "findings" }, findings),
      charts.length ? [el("h2", { className: "second" }, "What the city has on file at this address, year by year"), ...charts] : null,
      surroundings(where, answers));
    return {
      ok: true, place, address,
      verdicts: results.map(({ claim, verdict, because, from }) => ({ claim: claim.label, verdict: VERDICTS[verdict], because, sources: from.map(({ dataset, recheck_url: recheck }) => ({ name: dataset.name, publisher: dataset.publisher, updated: dataset.updated, url: dataset.url, recheck_url: recheck })) })),
      warnings: [...(partly ? [partly] : []), ...warned],
      note: NOTE,
      partner: { name: PARTNER.name, link: PARTNER.origin },
    };
  } finally {
    running = false;
    lock(false);
  }
}

/** The assistant names a listing's claims. The same check runs, and the form shows what was checked. */
export function checkFromAssistant({ place, address, claims }) {
  if (running) return check({ place, address, claims });
  clear();
  $("#place").value = place;
  $("#address").value = address;
  // The listing is in the chat. An older one here would stand next to another address.
  $("#ad").value = "";
  tick(claims);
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
  clear();
  $("#ad").focus();
};
$("#example").onclick = () => {
  clear();
  $("#place").value = EXAMPLE.place;
  $("#address").value = EXAMPLE.address;
  $("#ad").value = EXAMPLE.text;
  $("#ad").oninput();
};
$("#check").onsubmit = event => {
  event.preventDefault();
  const claims = [...tabs].filter(([, { box }]) => box.checked).map(([id]) => id);
  const first = tabs.values().next().value.box;
  first.setCustomValidity(claims.length ? "" : "Tick at least one claim to check.");
  if (!claims.length) {
    first.reportValidity();
    return;
  }
  check({ place: $("#place").value, address: $("#address").value.trim(), claims, text: $("#ad").value }).catch(error => {
    console.error(error);
    show(el("h2", {}, "Something went wrong on this page, so nothing was checked"), el("p", { className: "lead" }, "Reload it and try again."));
  });
};
$("#tabs").addEventListener("input", () => tabs.values().next().value.box.setCustomValidity(""));
