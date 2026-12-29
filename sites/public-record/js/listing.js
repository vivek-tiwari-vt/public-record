// The check of a rental listing: its claims, the city's records about each one, and the verdicts.
// claims.js decides every verdict. The listing's text goes nowhere: only the address and the words to look for do.
import registry from "../data/registry.json" with { type: "json" };
import { action, aroundSign, capital, columnsOf, el, foundRecords, inShort, link, openWay, put, requests, show, table, updated } from "./app.js";
import { CLAIMS, TOPIC_NAMES, VERDICTS, findClaims, judge, oneBuilding, requestsFor } from "./claims.js";
import { moment } from "./recheck.js";
import { lookUp, lookupPlaces } from "./records.js";

const $ = selector => document.querySelector(selector);
const EXAMPLE = {
  place: "Chicago",
  address: "4725 S Michigan Ave",
  text: "Sunny 2-bedroom near the Green Line. Recently renovated, up to code and well maintained. Quiet building, pest free. Heat included. Available now, first month's rent moves you in.",
};
const topicsOf = new Map(lookupPlaces().map(({ place, topics }) => [place, topics.filter(topic => TOPIC_NAMES[topic])]).filter(([, topics]) => topics.length));
export const PLACES = [...topicsOf.keys()];
const NOTE = "Records are about the whole building, not one apartment. A permit shows that work was allowed, not that it was done. A complaint is a report, not proof.";

const chip = verdict => el("span", { className: `chip ${verdict}` }, VERDICTS[verdict]);
const boxes = new Map(CLAIMS.map(({ id }) => [id, el("input", { type: "checkbox", value: id })]));

function tick(ids) {
  for (const [id, box] of boxes) box.checked = ids.includes(id);
}

/** Take the verdicts away, because they no longer match the form. */
function clear() {
  $("#verdicts").hidden = true;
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
  return parts.length ? el("p", { className: "marked" }, ...parts, text.slice(from)) : null;
}

/** The list behind a verdict. Records that say certain words are shown here. A whole list has its own section below. */
function basis(answer, warned) {
  const { dataset, matched, queries, asked_at: askedAt, recheck_url: recheck, topic, about, rows } = answer;
  // Each warning shows once among the verdicts.
  const warnings = (answer.warnings ?? []).filter(text => !warned.has(text));
  warnings.forEach(text => warned.add(text));
  const from = ["From ", link(dataset.url, dataset.name), `, published by ${dataset.publisher}. `];
  return [
    ...warnings.map(text => el("p", { className: "note" }, text)),
    about && rows.length ? table(`The newest ${TOPIC_NAMES[topic]} ${about}`, columnsOf(answer), rows.slice(0, 3)) : null,
    about ? el("p", { className: "quiet" }, ...from, `${updated(dataset)}${matched.length ? ` Address as the city writes it: ${matched.map(item => item.address).join(", ")}.` : ""} Read from the city on ${moment(askedAt)}. `, link(recheck, "Check this count again"))
      : el("p", { className: "quiet" }, ...from, el("a", { href: `#listed-${topic}` }, "See its records and counts per year")),
    about ? requests(queries) : null,
  ];
}

function finding({ claim, quote, verdict, because, from }, warned) {
  return el("li", { id: `claim-${claim.id}` },
    el("h3", {}, claim.label, " ", chip(verdict)),
    quote ? el("p", { className: "quiet" }, `The listing says “${quote}”.`) : null,
    el("p", { className: "because" }, because),
    from.flatMap(answer => basis(answer, warned)));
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

/** Read every list the check needs. The verdicts look for "topic" and "about", so each answer carries them. */
const read = ({ place, address }, wanted) => Promise.all(wanted.map(async ({ topic, mentions, about }) => {
  const answer = await lookUp({ place, address, topic, ...(mentions ? { mentions } : {}) }).catch(error => {
    console.error(error);
    return { ok: false, reason: "Something went wrong on this page, so this could not be checked." };
  });
  return { ...answer, topic, about };
}));

let running = false;

/**
 * Check claims about an address. The form and the assistant both use this.
 *
 * :param claims: The IDs of the claims.
 * :param text: The listing in the form, to mark. The assistant's listing is in the chat, so it gives none.
 * :param tell: Fills the page's answer: show() takes the visitor there, put() leaves them in the chat.
 * :return: What the assistant reads: the verdicts and their sources, or a reason.
 */
async function check({ place, address, claims, text = "" }, tell = show) {
  if (running) return { ok: false, reason: "A check is already running on this page. Wait for it to finish." };
  running = true;
  const region = $("#verdicts");
  // A form changed during a check would stand next to verdicts for something else.
  const lock = on => { for (const field of $("#listing").elements) field.disabled = on; };
  lock(true);
  const again = address => check({ place, address, claims, text });
  try {
    tell(region, el("p", { className: "lead" }, `Asking ${place}'s data portal. Some cities take a few seconds.`));
    const found = findClaims(text);
    const wanted = CLAIMS.filter(({ id }) => claims.includes(id)).map(claim => ({ claim, quote: found.find(({ id }) => id === claim.id)?.sentence }));
    const where = { place, address };
    const { answers, options } = oneBuilding(await read(where, requestsFor(claims, topicsOf.get(place))), address, registry.entries.find(entry => entry.place === place));
    if (options.length) {
      tell(region, el("h2", {}, "Which address do you mean?"), el("ul", { className: "counts" }, options.map(option => el("li", {}, action(option, () => { $("#listing-address").value = option; again(option); })))), requests(answers.flatMap(answer => answer.queries ?? [])));
      return { ok: false, reason: `The city has more than one address like this: ${options.join("; ")}. Ask the visitor which one it is.` };
    }
    const failed = answers.filter(answer => !answer.ok);
    if (failed.length === answers.length) {
      const reason = [...new Set(failed.map(answer => answer.reason))].join(" ");
      tell(region, el("h2", {}, "Nothing could be checked"), el("p", { className: "note bad" }, reason), el("p", {}, action("Try again", () => again(address))), requests(failed.flatMap(answer => answer.queries ?? [])));
      return { ok: false, reason };
    }
    const silent = failed.filter(answer => !answer.other);
    const partly = silent.length ? `${silent.length} of the ${answers.length} requests got no answer, so a claim below may be only partly checked. City portals are sometimes slow. A later try may work.` : "";
    const results = wanted.map(({ claim, quote }) => ({ claim, quote, ...judge(claim, answers.filter(answer => claim.topics.includes(answer.topic) && answer.about === claim.about), place) }));
    const warned = new Set();
    const findings = results.map(result => finding(result, warned));
    const [around, small] = aroundSign(where, answers.flatMap(answer => answer.matched ?? []).map(item => item.address)) ?? [];
    tell(region,
      el("h2", {}, headline(results)),
      el("p", { className: "lead" }, `Checked against ${place}'s own records. ${NOTE}`),
      partly ? [el("p", { className: "note bad" }, partly), el("p", {}, action("Check again", () => again(address)))] : null,
      markUp(text, results),
      el("div", { className: `post${around ? "" : " alone"}` },
        el("p", { className: "plate blade" }, `${inShort(address)}, ${place}`),
        el("section", { className: "plate" },
          el("h3", {}, "What the listing claims"),
          el("ul", {}, results.map(({ claim, verdict }) => el("li", {}, el("a", { href: `#claim-${claim.id}` }, claim.label), chip(verdict)))),
          el("p", { className: "by" }, "Fixed rules decide, from the city's own lists. Press a line to see why.")),
        around),
      small,
      el("ul", { className: "findings" }, findings),
      requests(answers.filter(answer => (answer.about || !answer.ok) && !results.some(({ from }) => from.includes(answer))).flatMap(answer => answer.queries ?? []), "Show the other requests, which changed no verdict"),
      el("h2", { className: "history" }, "What the city has on file at this address"),
      answers.filter(answer => !answer.about).map(answer => el("section", { id: `listed-${answer.topic}`, className: "kind", ariaLive: "off" }, el("h3", {}, capital(TOPIC_NAMES[answer.topic])), foundRecords(answer, { ...where, topic: answer.topic }, true, () => again(address)).nodes.flat().filter(Boolean))));
    return {
      ok: true, place, address,
      verdicts: results.map(({ claim, verdict, because, from }) => ({ claim: claim.label, verdict: VERDICTS[verdict], because, sources: from.map(({ dataset, recheck_url: recheck }) => ({ name: dataset.name, publisher: dataset.publisher, updated: dataset.updated, url: dataset.url, recheck_url: recheck })) })),
      warnings: [...(partly ? [partly] : []), ...warned],
      note: NOTE,
    };
  } catch (error) {
    console.error(error);
    const reason = "Something went wrong on this page, so nothing was checked. Reload it and try again.";
    tell(region, el("p", { className: "note bad" }, reason));
    return { ok: false, reason };
  } finally {
    running = false;
    lock(false);
  }
}

/** The assistant names a listing's claims. The same check runs, and the form shows what was checked. */
export function checkFromAssistant({ place, address, claims }) {
  if (!running) {
    openWay("listing", { place, address });
    // Going back from a claim on the sign must find the check still open.
    history.replaceState(null, "", "#listing");
    // The listing is in the chat. An older one here would stand next to another address.
    $("#ad").value = "";
    tick(claims);
  }
  return check({ place, address, claims }, put);
}

$("#listing-place").replaceChildren(...PLACES.map(place => el("option", { value: place }, place)));
$("#listing-place").value = "Chicago";
$("#claims").append(...CLAIMS.map(({ id, label }) => el("label", {}, boxes.get(id), label)));
const [firstBox] = boxes.values();
$("#ad").addEventListener("input", () => tick(findClaims($("#ad").value).map(({ id }) => id)));
$("#listing").addEventListener("input", () => {
  firstBox.setCustomValidity("");
  clear();
});
$("#example").onclick = () => {
  $("#ad").value = EXAMPLE.text;
  $("#ad").dispatchEvent(new Event("input", { bubbles: true }));
  openWay("listing", EXAMPLE);
};
$("#listing").onsubmit = event => {
  event.preventDefault();
  const claims = [...boxes].filter(([, box]) => box.checked).map(([id]) => id);
  if (!claims.length) {
    firstBox.setCustomValidity("Tick at least one claim to check.");
    firstBox.reportValidity();
    return;
  }
  check({ place: $("#listing-place").value, address: $("#listing-address").value.trim(), claims, text: $("#ad").value });
};
