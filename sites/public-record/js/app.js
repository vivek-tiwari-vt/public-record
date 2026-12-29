// The page: its two ways in, the lookup form, the answer, and the choice between unchecked datasets.
// The other way in, the check of a rental listing, is in listing.js. It uses the building blocks of this file.
import { TOPICS, coveredPlaces, describeDataset, findDatasets, findPlace, inBorough, lookUp, lookupPlaces, placeGroups, queryDataset, sameBuilding } from "./records.js";
import registry from "../data/registry.json" with { type: "json" };
import { HOUSE, askHouse, whereFor } from "./house.js";
import { moment, readRecheck, whatChanged } from "./recheck.js";
import { yearChart } from "./year-chart.js";

const $ = selector => document.querySelector(selector);
const EXAMPLES = [
  ["all", "Chicago", "4725 S Michigan Ave", "Everything on file at 4725 S Michigan Ave, Chicago"],
  ["violations", "Chicago", "4725 S Michigan Ave", "Building violations at 4725 S Michigan Ave, Chicago"],
  ["permits", "Seattle", "701 5th Ave", "Permits at 701 5th Ave, Seattle"],
  ["food_inspections", "New York City", "200 Broadway, Manhattan", "Food inspections at 200 Broadway, Manhattan"],
  ["service_requests", "Baton Rouge", "222 St Louis St", "311 requests at Baton Rouge City Hall"],
];
const groups = placeGroups();
const checkedKinds = new Map(lookupPlaces().map(({ place, topics }) => [place, topics]));
const FEW = 5;
const chosen = new Set();
const keyOf = (portal, id) => `${portal}/${id}`;

/** Tells the assistant's actions whether the visitor chose a dataset in this session. */
export const wasChosen = (portal, id) => chosen.has(keyOf(portal, id));

export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.flat().filter(child => child !== null && child !== undefined));
  return node;
}
const number = value => Number(value).toLocaleString("en-US");
const longDate = date => (date ? new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" }) : "an unknown date");
export const capital = text => text[0].toUpperCase() + text.slice(1);
const records = total => `${number(total)} ${Number(total) === 1 ? "record" : "records"}`;
export const link = (href, text) => el("a", { href, target: "_blank", rel: "noopener" }, text);
export const action = (text, onclick) => el("button", { type: "button", className: "plain", onclick }, text);
export const updated = ({ updated: date, newest_record: newest }) => (!date && newest ? `The city does not say when it last updated this list. Its newest record is from ${longDate(newest)}.` : `Last updated ${longDate(date)}.`);
/** A typed address in a heading. It can come from a link that anyone can write, so it is short. */
export const inShort = address => (address.length > 50 ? `${address.slice(0, 50)}…` : address);
const notes = warnings => (warnings ?? []).map(text => el("p", { className: "note" }, text));

function cell(value) {
  if (value === undefined || value === null || value === "") return el("td", { className: "quiet" }, "Not given");
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) return el("td", { className: "date" }, text.slice(0, 10));
  return el("td", { className: text.length > 60 ? "long" : "" }, text);
}

export function table(caption, columns, rows) {
  return el("div", { className: "scroll", tabIndex: 0 }, el("table", {},
    el("caption", {}, caption),
    el("thead", {}, el("tr", {}, columns.map(([, label]) => el("th", { scope: "col" }, label)))),
    el("tbody", {}, rows.map(row => el("tr", {}, columns.map(([name]) => cell(row[name])))))));
}

/** One click asks the city the same question again and says whether the counts changed. */
function askAgain(result, asked, showNew) {
  const said = el("p", { role: "status" });
  const button = action("Ask the city again", async () => {
    button.disabled = true;
    said.replaceChildren("Asking.");
    const now = await lookUp(asked).catch(error => {
      console.error(error);
      return { ok: false, reason: "Something went wrong on this page. Reload it and try again." };
    });
    button.disabled = false;
    said.replaceChildren(now.ok ? whatChanged(result, now, OPEN_WORDS[asked.topic]) : now.reason, ...(now.ok && (now.total !== result.total || now.open !== result.open) ? [" ", action("Show the new answer", showNew)] : []));
  });
  return { said, buttons: [button, link(result.recheck_url, "A link to this answer that anyone can check")] };
}

/** The strip that says which dataset answered, and when. */
function source(dataset, { queries, asked_at: askedAt } = {}, onSwitch, again) {
  return el("aside", { className: "source" },
    el("p", { className: "list-name" }, dataset.name, el("span", { className: `badge ${dataset.verified ? "yes" : "no"}` }, dataset.verified ? "Checked by a person" : "Not checked")),
    el("p", {}, `Published by ${dataset.publisher}. ${updated(dataset)}${askedAt ? ` Read from the city on ${moment(askedAt)}.` : ""}`),
    el("div", { className: "actions" }, link(dataset.url, "Open it on the city's site"), again?.buttons, onSwitch ? action("Wrong records? Pick another list", onSwitch) : null),
    again?.said,
    requests(queries));
}

export const requests = (queries, title = "Show the exact requests") => (queries?.length ? el("details", {}, el("summary", {}, title), el("p", {}, "Open these to repeat the lookup yourself."), queries.map(url => el("p", {}, link(url, decodeURIComponent(url.replaceAll("+", " ")))))) : null);

/** Fill a part of the page, and leave the visitor where they are. */
export function put(region, ...content) {
  region.hidden = false;
  region.replaceChildren(...content.flat().filter(Boolean));
}

/** Fill a part of the page and take the visitor to it. */
export function show(region, ...content) {
  put(region, ...content);
  const heading = region.querySelector("h2, h3");
  if (heading) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
  region.scrollIntoView({ block: "nearest" });
}

/** Disable a form while it works, and report anything unexpected in plain words. */
async function busy(form, region, message, work) {
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  region.hidden = false;
  region.replaceChildren(el("p", { className: "lead" }, message));
  region.scrollIntoView({ block: "nearest" });
  try {
    await work();
  } catch (error) {
    console.error(error);
    show(region, el("p", { className: "note bad" }, "Something went wrong on this page, so there is no answer. Reload it and try again."));
  } finally {
    button.disabled = false;
  }
}

/** The records of one lookup. Among other sections it starts short, and a button shows the rest. */
function recordTable({ rows, total, year }, columns, short) {
  if (!rows.length) return el("p", { className: "note" }, "The city gives no date for these records, so none is listed here. Open the list on the city's site to read them.");
  const from = year ? ` from ${year}` : "";
  const draw = shown => table(total > shown.length ? `The newest ${shown.length} of ${number(total)}${from}` : `Every record${from}, newest first`, columns, shown);
  if (!short || rows.length <= FEW) return draw(rows);
  const more = action(`Show ${rows.length === total ? `all ${rows.length}` : `the newest ${rows.length}`}`, () => {
    const full = draw(rows);
    box.replaceChildren(full);
    full.focus();
  });
  const box = el("div", { className: "short" }, draw(rows.slice(0, FEW)), more);
  return box;
}

/** The chart of counts per year, and the records under it. Pressing a year reads that year's records. */
function yearsAndRecords(result, asked, columns, short) {
  const newest = recordTable(result, columns, short);
  const region = el("div", { className: "records" }, newest);
  region.ariaLive = "polite";
  let latest = 0;
  const onPick = async year => {
    const mine = ++latest;
    if (!year) {
      region.classList.remove("waiting");
      region.replaceChildren(newest);
      return;
    }
    region.classList.add("waiting");
    const found = await lookUp({ ...asked, year }).catch(error => {
      console.error(error);
      return { ok: false, reason: "Something went wrong on this page. Reload it and try again." };
    });
    if (mine !== latest) return;
    region.classList.remove("waiting");
    region.replaceChildren(...(found.ok ? [recordTable(found, columns, short), requests(found.queries)] : [el("p", { className: "note bad" }, found.reason)]).filter(Boolean));
  };
  const words = { permits: ["Still active", "Not marked active"] }[asked.topic] ?? ["Still open", "Not marked open"];
  const chart = result.by_year?.length && !result.year ? yearChart({ title: `${capital(TOPICS[asked.topic].label)} per year at this address.`, years: result.by_year, undated: result.undated, open: words[0], rest: words[1], onPick }) : null;
  return [chart, region];
}

/** The columns to show of an answer's records, each with its heading. */
export const columnsOf = ({ roles, topic }) => [[roles.date, "Date"], [roles.status, topic === "food_inspections" ? "Result or grade" : "Status"], [roles.description, "What it says"], [roles.business, "Business"], [roles.record_id, "Record number"]].filter(([name]) => name);

const OPEN_WORDS = { violations: "still open", permits: "active", service_requests: "still open" };

/**
 * What one address lookup found.
 *
 * :param among: The section stands among others, so it has a heading already and starts short.
 * :param retry: Reads the same records again.
 * :return: {count, brief, nodes}: the count and a few words for the sign, and the answer itself.
 */
export function foundRecords(result, asked, among, retry) {
  const { place, topic, address } = asked;
  const again = text => run({ ...asked, topic: among ? "all" : topic, address: text });
  const everything = among ? null : el("p", { className: "everything actions" }, el("button", { type: "button", className: "choose", onclick: () => run({ place, topic: "all", address: sameBuilding(place, address, (result.matched ?? []).map(item => item.address)) }) }, "See everything at this address"), rentHere(asked));
  const title = text => el(among ? "p" : "h2", { className: among ? "finding" : "" }, text);
  if (!result.ok) {
    const options = result.choices ?? result.areas?.map(area => inBorough(place, address, area));
    const brief = options ? "Which address do you mean?" : result.other ? "This list was not used" : "No answer yet";
    return {
      brief,
      nodes: [
        title(brief),
        options ? el("ul", { className: "counts" }, options.map(text => el("li", {}, action(text, () => again(text))))) : el("p", { className: "note bad" }, result.reason),
        result.portal_failed ? el("p", {}, action("Try again", retry)) : null,
        result.dataset ? source(result.dataset) : null,
      ],
    };
  }
  const { dataset, total } = result;
  const where = result.matched[0]?.address ?? address;
  const label = TOPICS[topic].label;
  const about = `${result.mentions ? ` that say ${new Intl.ListFormat("en", { type: "disjunction" }).format(result.mentions.map(word => word.trim()))}` : ""}${result.year ? ` from ${result.year}` : ""}`;
  const change = coveredPlaces().includes(place) ? () => search(place, label, topic) : null;
  if (!total) {
    const shorter = address.split(",")[0].replace(/\s+(?:APT|UNIT|STE|SUITE|#).*$/i, "").replace(/^(\S+)\s+[NSEW]\s+/i, "$1 ").replace(/\s+(?:ST|STREET|AVE|AVENUE|RD|ROAD|BLVD|DR|DRIVE|LN|PL|CT|PKWY)\.?$/i, "").trim();
    return {
      brief: "No matching records found",
      nodes: [
        title(`No matching records${about} found for “${inShort(address)}”`),
        notes(result.warnings),
        shorter && shorter !== address ? el("p", {}, action(`Try ${shorter}`, () => again(shorter))) : null,
        everything,
        source(dataset, result, change, askAgain(result, asked, retry)),
      ],
    };
  }
  // "None are open" would be a guess when some records have no status.
  const unsure = result.open === null || !OPEN_WORDS[topic] || (!result.open && result.by_status["(blank)"]);
  const open = unsure ? "" : ` ${result.open ? number(result.open) : "None"} ${result.open === 1 ? "is" : "are"} ${OPEN_WORDS[topic]}.`;
  const openWords = new Set(result.open === null ? [] : Object.keys(result.by_status).filter(status => result.open_statuses?.includes(status.toUpperCase())));
  const statuses = Object.entries(result.by_status).sort((a, b) => b[1] - a[1]);
  const columns = columnsOf(result);
  const several = result.spellings > 1;
  const rest = result.spellings - result.matched.length;
  return {
    count: number(total),
    // Two lists can have two buildings for one typed address, so a row says when its address is not simply the typed one.
    brief: [unsure ? "on file" : `${result.open ? number(result.open) : "none"} ${OPEN_WORDS[topic]}`, ...(result.match === "close" || where.endsWith(")") ? [`at ${where}`] : [])].join(", "),
    nodes: [
      title(`${place} has ${records(total)}${about} at ${where}.${open}`),
      el("p", { className: "lead" }, `${among ? "" : `These are ${label}. `}One record is one ${result.one_record_is}.`),
      statuses.length ? el("ul", { className: "counts" }, statuses.map(([status, n]) => el("li", { className: openWords.has(status) ? "open" : "" }, el("b", {}, number(n)), status === "(blank)" ? "not given" : status))) : null,
      notes(result.warnings),
      everything,
      several ? el("details", {}, el("summary", {}, `The city writes this address in ${result.spellings} ways, and all are counted`), el("p", {}, result.matched.map(item => `${item.address} (${number(item.records)})`).join(", "), rest ? `, and ${rest} more` : "")) : null,
      yearsAndRecords(result, asked, columns, among),
      source(dataset, result, change, askAgain(result, asked, retry)),
    ],
  };
}

/** The lists that may hold a kind of record nobody has checked here. None is read until the visitor chooses it. */
function listsToChoose(result, asked, among, retry) {
  const { place, topic, address } = asked;
  const label = TOPICS[topic].label;
  const title = text => el(among ? "p" : "h2", { className: among ? "finding" : "" }, text);
  if (!result.ok) {
    return {
      brief: result.portal_failed ? "No answer yet" : "No list to read",
      nodes: [
        title(result.portal_failed ? "No answer yet" : `No list of ${label} to read in ${place}`),
        el("p", { className: "note" }, result.reason, " ", result.portal_url ? link(result.portal_url, "Browse the portal yourself") : ""),
        result.portal_failed ? el("p", {}, action("Try again", retry)) : null,
      ],
    };
  }
  const count = result.datasets.length === 1 ? "1 list" : `${result.datasets.length} lists`;
  return {
    brief: `${count} to choose from`,
    nodes: [
      title(`${place} publishes ${count} that may hold ${label}`),
      el("p", { className: "lead" }, "Nobody has checked these for this site, so nothing is read until you choose one. Then you can search it for your address."),
      ...candidates(result, address),
    ],
  };
}

/** One kind of record at one address: read it where a person has checked the list, and offer lists elsewhere. */
async function oneKind(asked, among, retry) {
  const { place, topic } = asked;
  if (checkedKinds.get(place)?.includes(topic)) {
    const result = await lookUp(asked);
    return { result, ...foundRecords(result, asked, among, retry) };
  }
  return listsToChoose(await findDatasets({ place, topic }), asked, among, retry);
}

/** Open a card and wait for the visitor's answer. Closing it any other way is a no. */
function answerOn(card) {
  card.returnValue = "";
  card.showModal();
  // Not every browser may honor autofocus on a heading. On Allow, holding Enter would agree.
  card.querySelector("h2").focus();
  return new Promise(resolve => card.addEventListener("close", () => resolve(card.returnValue === "allow"), { once: true }));
}

/** An arrow that points north, turned by some degrees. */
function arrow(turn) {
  const box = el("span", { className: "arrow", ariaHidden: "true" });
  box.style.transform = `rotate(${turn}deg)`;
  return box;
}

/**
 * The second sign on the post: what another team's site says is near the building. It stays empty until the
 * visitor agrees to ask. What it says never changes a count.
 *
 * :param matched: The addresses the city's lists had. It fills while they answer.
 */
export function aroundSign(asked, matched) {
  const entry = registry.entries.find(({ place }) => place === asked.place);
  if (!entry) return null;
  const sign = el("section", { className: "plate near", ariaLive: "polite" });
  const site = () => link(HOUSE.origin, HOUSE.name);
  const small = el("div", { className: "small-print" });
  const heading = () => el("h3", { tabIndex: -1 }, "Around the building");
  const put = (...nodes) => sign.replaceChildren(heading(), ...nodes.filter(Boolean));
  const button = text => el("button", { type: "button", onclick: look }, text);
  const sent = [];
  async function look() {
    let below = [];
    const found = await askHouse(whereFor(entry, asked.address, matched), query => {
      $("#house-host").textContent = new URL(HOUSE.origin).host;
      $("#house-query").textContent = query;
      put(el("p", {}, `Waiting for ${HOUSE.name}.`));
      return answerOn($("#consent-house"));
    }, (words, args, yes) => yes && sent.push([words, args])).catch(error => {
      console.error(error);
      return { ok: false, reason: "Something went wrong on this page. Reload it and try again." };
    });
    if (!found) put(el("p", {}, `Nothing was sent to ${HOUSE.name} this time.`), button("Ask about noise and air"));
    else if (!found.ok) put(el("p", {}, found.reason), button("Try again"));
    else {
      const signs = found.senses.flatMap(({ signs: lines }) => lines);
      const about = test => found.senses.filter(test).map(({ sense }) => sense).join(" or ");
      const silent = about(({ answered }) => !answered);
      const empty = about(({ answered, signs: lines }) => answered && !lines.length);
      const questions = found.senses.flatMap(({ questions: asks }) => asks);
      const notes = [...new Set(found.senses.flatMap(({ limits, sources }) => [...limits, ...sources]))];
      put(
        signs.length ? el("ul", {}, signs.map(({ fact, figure, turn }) => el("li", {}, el("span", {}, fact), figure ? el("b", {}, figure, turn === undefined ? null : arrow(turn)) : null))) : null,
        empty ? el("p", {}, `${HOUSE.name} found nothing to report about ${empty}. That does not prove there is nothing.`) : null,
        silent ? el("p", {}, `${HOUSE.name} did not answer about ${silent}.`) : null,
        signs.length ? el("p", { className: "by" }, "From ", site(), ", a site by another team, in its own words. Nobody has checked them for this page.") : null);
      below = [`${HOUSE.name} looked at this place on its map: ${found.label}.${notes.length ? " The notes below are its own words. Nobody has checked them for this page." : ""}`, ...(questions.length ? [`It suggests asking: ${questions.join(" ")}`] : []), ...notes].map(text => el("p", {}, text));
    }
    if (sent.length) small.replaceChildren(...below, el("details", {}, el("summary", {}, `Show exactly what was sent to ${HOUSE.name}`), sent.map(([words, args]) => el("p", {}, `${words}: `, el("code", {}, JSON.stringify(args))))));
    // The visitor may be typing somewhere else by now.
    if (document.activeElement === document.body || sign.contains(document.activeElement)) sign.querySelector("h3").focus({ preventScroll: true });
  }
  put(el("p", {}, "City records say little about the street outside. ", site(), ", a site by another team, reads open maps and air data."), button("Ask about noise and air"));
  return [sign, small];
}

/** Every kind of record at one address, each in its own section, which fills as soon as its answer is there. */
async function everyKind(asked) {
  const matched = [];
  const kinds = Object.entries(TOPICS).map(([topic, { label }]) => {
    const id = `on-file-${topic}`;
    const figure = el("b", {}, el("small", {}, "Reading"));
    const body = el("div", {});
    const fill = async () => {
      figure.replaceChildren(el("small", {}, "Reading"));
      body.replaceChildren(el("p", { className: "quiet" }, `Asking ${asked.place}'s data portal.`));
      const answer = await oneKind({ ...asked, topic }, true, fill).catch(error => {
        console.error(error);
        return { brief: "No answer", nodes: [el("p", { className: "note bad" }, "Something went wrong on this page, so there is no answer. Reload it and try again.")] };
      });
      matched.push(...(answer.result?.matched ?? []).map(({ address }) => address), ...(answer.result?.areas ?? []).map(area => `${asked.address}, ${area}`));
      figure.replaceChildren(answer.count ?? "", el("small", {}, answer.brief));
      body.replaceChildren(...answer.nodes.flat().filter(Boolean));
    };
    return { fill, entry: el("li", {}, el("a", { href: `#${id}` }, capital(label)), figure), section: el("section", { id, className: "kind", ariaLive: "off" }, el("h3", {}, capital(label)), body) };
  });
  const [around, small] = aroundSign(asked, matched) ?? [];
  show($("#answer"),
    el("div", { className: `post${around ? "" : " alone"}` },
      el("h2", { className: "plate blade" }, `${inShort(asked.address)}, ${asked.place}`),
      el("section", { className: "plate" },
        el("h3", {}, "On file with the city"),
        el("ul", {}, kinds.map(({ entry }) => entry)),
        el("p", { className: "by" }, "From the city's own lists. Press a line to read its records.")),
      around),
    small,
    el("p", {}, rentHere(asked)),
    kinds.map(({ section }) => section));
  await Promise.all(kinds.map(({ fill }) => fill()));
}

const WAYS = { lookup: ["#place", "#address"], listing: ["#listing-place", "#listing-address"] };

/**
 * Show one of the page's two ways in. Each keeps its own answer.
 *
 * :param given: {place, address} to fill in. Without it, an address typed in the other way comes along when this one has none.
 */
export function openWay(way, given) {
  for (const name of Object.keys(WAYS)) {
    $(`#way-${name}`).hidden = name !== way;
    $(`#open-${name}`).ariaCurrent = String(name === way);
  }
  const [city, street] = WAYS[way].map($);
  const [place, address] = given ? [given.place, given.address] : WAYS[way === "lookup" ? "listing" : "lookup"].map(field => $(field).value);
  const known = [...city.options].some(({ value }) => value === place);
  if (!address || !known || street.disabled || (street.value && !given)) return;
  city.value = place;
  street.value = address;
  street.dispatchEvent(new Event("input", { bubbles: true }));
}

/** The same, as a step that the Back button undoes. */
function openTab(way, given) {
  if (location.hash !== `#${way}`) history.pushState(null, "", `#${way}`);
  openWay(way, given);
}

/** From a building's records to the check of its listing, where the city has records for that check. */
const rentHere = ({ place, address }) => ([...$("#listing-place").options].some(({ value }) => value === place) ? action("Renting here? Check the listing", () => {
  // An older listing would stand next to another address.
  if ($("#listing-address").value !== address && !$("#ad").disabled) {
    $("#ad").value = "";
    $("#ad").dispatchEvent(new Event("input", { bubbles: true }));
  }
  openTab("listing", { place, address });
  $(".ways").scrollIntoView();
  $("#ad").focus({ preventScroll: true });
}) : null);

let latestRun = 0;

/**
 * Fill in the form and look the address up, as if the visitor had typed it.
 *
 * :param before: The counts in a link that asks the city again.
 */
async function run(asked, before) {
  if (!before && (location.hash === "#listing" || readRecheck(location.hash))) history.replaceState(null, "", location.pathname);
  // A link may use another name for the city, such as NYC.
  const place = findPlace(asked.place).portal?.place ?? asked.place;
  asked = { ...asked, place };
  const { topic, address } = asked;
  openWay("lookup");
  $("#place").value = place;
  $("#topic").value = topic;
  $("#address").value = address;
  const mine = ++latestRun;
  await busy($("#lookup"), $("#answer"), `Asking ${place}'s data portal. Some cities take a few seconds.`, async () => {
    if (groups.outside.some(item => item.place === place)) show($("#answer"), el("h2", {}, `This site has no records for ${place}`), el("p", { className: "note" }, findPlace(place).reason));
    else if (topic === "all") await everyKind(asked);
    else {
      const { nodes: [heading, ...rest], result } = await oneKind(asked, false, () => run(asked));
      const compared = before && result?.ok ? el("p", { className: "note" }, whatChanged(before, result, OPEN_WORDS[topic], true)) : null;
      if (mine === latestRun) show($("#answer"), heading, compared, ...rest);
    }
  });
}

/** The candidates of a search. Choosing one is the only way it can be read. */
function candidates(result, address = "") {
  const picked = el("div", { className: "picked" });
  return [
    ...notes(result.warnings.slice(1)),
    el("ul", { className: "candidates" }, result.datasets.map(dataset => el("li", {},
      el("div", {},
        el("p", { className: "list-name" }, dataset.name),
        el("p", { className: "quiet" }, `Published by ${dataset.publisher}. Last updated ${longDate(dataset.updated)}. `, link(dataset.url, "Open it")),
        el("p", {}, dataset.description || "The publisher gives no description.")),
      el("button", { type: "button", className: "choose", ariaLabel: `Use this one: ${dataset.name}`, onclick: () => choose(dataset, picked, address) }, "Use this one")))),
    picked,
  ];
}

function offer(result) {
  const region = $("#candidates");
  if (!result.ok) {
    show(region, el("h3", {}, "Nothing to choose from"), el("p", { className: "note" }, result.reason, " ", result.portal_url ? link(result.portal_url, "Browse the portal yourself") : ""));
    return;
  }
  show(region,
    el("h3", {}, `${result.place} publishes ${result.datasets.length === 1 ? "one list" : `${result.datasets.length} lists`} that may fit`),
    el("p", { className: "quiet" }, "Nobody has checked these for this site. Read what each one says it holds."),
    ...candidates(result));
}

/** The assistant searched: show the same candidates here, so the visitor can choose. */
export function offerFromAssistant(result) {
  const chat = document.activeElement;
  latestSearch += 1;
  offer(result);
  chat?.focus?.();
}

/** Remember the visitor's choice for this session and let them filter that dataset. */
async function choose(dataset, region, address) {
  chosen.add(keyOf(dataset.portal, dataset.dataset_id));
  show(region, el("p", {}, `Reading the columns of ${dataset.name}.`));
  region.dataset.chosen = dataset.dataset_id;
  const described = await describeDataset(dataset, wasChosen).catch(error => {
    console.error(error);
    return { ok: false, reason: "Something went wrong on this page. Reload it and try again." };
  });
  // The visitor chose another list while this one was read.
  if (region.dataset.chosen !== dataset.dataset_id) return;
  if (!described.ok) {
    show(region, el("p", { className: "note bad" }, described.reason));
    return;
  }
  const names = new Map(described.columns.filter(column => column.type === "text").map(column => [column.column, column.column.replaceAll("_", " ")]));
  if (!names.size) {
    show(region, el("p", { className: "note" }, "This list has no text to search here. The chat can still read it, now that you have chosen it."));
    return;
  }
  const column = el("select", {}, [...names].map(([value, text]) => el("option", { value }, text)));
  const values = el("datalist", { id: `values-${dataset.dataset_id}` });
  const suggest = () => values.replaceChildren(...described.columns.find(item => item.column === column.value).common_values.map(value => el("option", { value })));
  column.onchange = suggest;
  // A typed address only fills in the form. The visitor still picks the column and starts the search.
  const street = address && [...names.keys()].find(name => /address|street|location/i.test(name));
  if (street) column.value = street;
  const word = el("input", { required: true, maxLength: 120, value: street ? address.split(",")[0].replace(/\s+(?:ST|STREET|AVE|AVENUE|RD|ROAD|BLVD|DR|DRIVE|LN|PL|CT|PKWY)\.?$/i, "").trim() : "" });
  word.setAttribute("list", values.id);
  suggest();
  const out = el("div", { className: "answer" });
  const form = el("form", { className: "row" }, el("label", {}, "Where", column), el("label", {}, "contains", word, values), el("button", { type: "submit" }, "Show records"));
  form.onsubmit = event => {
    event.preventDefault();
    busy(form, out, "Reading the records.", async () => {
      const found = await queryDataset({ ...dataset, filters: [{ column: column.value, op: "contains", value: word.value }], limit: 20 }, wasChosen);
      if (!found.ok) show(out, el("p", { className: "note bad" }, found.reason));
      else show(out,
        el("h2", {}, found.total ? `${records(found.total)} where ${names.get(column.value)} contains "${word.value}"` : `No matching records found for "${word.value}"`),
        notes(found.warnings.map(text => text.replace(" Say so in the answer.", ""))),
        found.rows.length ? table(`${found.rows.length} of ${number(found.total)}`, found.columns.map(item => [item.column, item.name]), found.rows) : null,
        source(found.dataset, found));
    });
  };
  show(region, el("h3", {}, `You chose ${dataset.name}`), el("p", {}, "Search it here, or ask about it in the chat below."), street ? el("p", { className: "quiet" }, "Cities write addresses in different ways. The house number and the street name alone find the most.") : null, form, out);
}

let latestSearch = 0;

async function search(place, words, topic = "other") {
  const mine = ++latestSearch;
  $("#search-place").value = place;
  $("#search-words").value = words;
  $("#more").scrollIntoView();
  await busy($("#search"), $("#candidates"), `Searching what ${place} publishes.`, async () => {
    const found = await findDatasets({ place, topic, keywords: topic === "other" ? words : "", skip_verified: true });
    if (mine === latestSearch) offer(found);
  });
}

const placeMenu = (label, list) => el("optgroup", { label }, list.map(({ place, label: text }) => el("option", { value: place }, text)));
$("#place").replaceChildren(
  placeMenu("Checked by a person: look up an address", groups.checked),
  placeMenu("Not checked yet: you choose the list", groups.searchable),
  placeMenu("Not in the catalog this site reads", groups.outside));
$("#place").value = "Chicago";
$("#topic").replaceChildren(el("option", { value: "all" }, "everything on file"), ...Object.entries(TOPICS).map(([topic, { label }]) => el("option", { value: topic }, label)));
$("#topic").value = "violations";
$("#lookup").onsubmit = event => {
  event.preventDefault();
  run({ place: $("#place").value, topic: $("#topic").value, address: $("#address").value.trim() });
};
$("#examples").replaceChildren(...EXAMPLES.filter(([topic, place]) => topic === "all" || checkedKinds.get(place)?.includes(topic)).map(([topic, place, address, text]) => el("li", {}, action(text, () => run({ topic, place, address })))));
$("#places").replaceChildren(...coveredPlaces().map(value => el("option", { value })));
$("#search").onsubmit = event => {
  event.preventDefault();
  search($("#search-place").value.trim(), $("#search-words").value.trim());
};
$("#outside").textContent = `${new Intl.ListFormat("en").format(groups.outside.map(item => item.place))} are not covered: they do not publish in the catalog this site reads. San Francisco has only four lists there.`;
$("#coverage").textContent = `Address lookups work in ${groups.checked.map(item => item.place).join(", ")}, on records a person has checked. In ${groups.searchable.length} more cities, counties and states, you choose the list yourself.`;

// Each reason to trust an answer has a button that shows it, on real records.
const lists = lookupPlaces().reduce((sum, { topics }) => sum + topics.length, 0);
$("#checked-lists").textContent = `A person checked the ${lists} lists, from ${groups.checked.length} governments, that the lookup reads.`;
const DEMO = { place: "Chicago", topic: "violations", address: "4725 S Michigan Ave" };
const SHOWN = {
  "show-unknown": () => run({ place: "Gainesville", topic: "service_requests", address: "200 E University Ave" }),
  "show-rules": async () => {
    await run(DEMO);
    const requests = [...document.querySelectorAll("#answer details")].find(node => node.textContent.startsWith("Show the exact requests"));
    if (!requests) return;
    requests.open = true;
    requests.scrollIntoView({ block: "center" });
  },
  "show-unchecked": () => search("Seattle", "pet licenses"),
  "show-together": () => run({ ...DEMO, topic: "all" }),
};
for (const [id, onclick] of Object.entries(SHOWN)) $(`#${id}`).onclick = onclick;

/** Open a link that asks the city again, or one of the two ways in. */
function fromLink() {
  const given = readRecheck(location.hash);
  if (given) run(given.asked, given.before);
  else if (["", "#lookup", "#listing"].includes(location.hash)) openWay(location.hash.slice(1) || "lookup");
}
for (const way of Object.keys(WAYS)) {
  for (const anchor of document.querySelectorAll(`a[href="#${way}"]`)) anchor.onclick = event => {
    event.preventDefault();
    openTab(way);
    // From the end of the page, go up to the form that opened.
    $(".ways").scrollIntoView({ block: "nearest" });
    $(`#open-${way}`).focus({ preventScroll: true });
  };
}
window.addEventListener("hashchange", fromLink);
// Pressing the link of the last check again changes no address, so the browser reports nothing.
$("#show-again").addEventListener("click", ({ currentTarget }) => { if (currentTarget.hash === location.hash) fromLink(); });
fromLink();
