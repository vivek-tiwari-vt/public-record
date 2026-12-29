// What a listing claims, which records to ask for, and what those records say about it.
// Verdicts come from this file and data/claims.json, never from a model.
import data from "../data/claims.json" with { type: "json" };
import { parseAddress, streetOf } from "./address.js";

export const CLAIMS = data.claims;
export const VERDICTS = { agree: "Records agree", disagree: "Records disagree", none: "No record either way" };
export const TOPIC_NAMES = { violations: "building violations", permits: "building permits", service_requests: "311 service requests" };

const number = value => Number(value).toLocaleString("en-US");
// "permit or renewal" becomes "permits or renewals".
const many = (n, word) => `${number(n)} ${n === 1 ? word : `${word.replace(" or ", "s or ")}s`}`;
const longDate = date => new Date(`${date.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" });

// "Not renovated", "will be renovated" and "near the renovated station" do not make the claim. A claim
// that is missed costs the visitor one tick; a wrong one gives a wrong verdict. So any of these words
// near the claim is enough. A single line break ends nothing, because pasted text wraps anywhere.
const BREAK = /[.!?;:•|]|\n(?=\s*(?:[A-Z][a-z]|\d|[•*–-]|\n))|(?<!\b(?:[Aa]nything|ANYTHING) )\b(?:[Bb]ut|BUT)\b/;
const DENIED = /\b(?:not(?! (?:far|only|just|included|allowed|permitted|required|provided)\b)|never|no longer|hardly|cannot|needs?|requires?|no guarantee|neither|nor|(?<!not )far from|anything but|bring(?:s|ing)?|keep(?:s|ing)?|promis(?:es?|ed|ing)|(?:plan|hop|aim)(?:s|es|ning|ing)? to|being|getting|undergoing|soon|mostly|nearly|almost|largely|partly|partially|half(?! an? )|formerly|previously|looking for|ask about|(?:would|could) (?:use|love|like)|(?:to|will|can|must|should|would|could|may) (?:be|have|get))\b|\b(?:is|was|are|were|has|have|had|do|does|did|wo|ca|could|should|would)n['’]?t\b(?! (?:miss|wait|pass|beat|last)\b)|\b(?:un|non)[\s-]$|\b(?:no|without)\s+(?:an?\s+|any\s+)?$/i;
// These reach only as far as the next comma: "Near the train, newly renovated" does make the claim.
const ELSEWHERE = /\b(?:near|nearby|neighbou?ring|adjacent|similar|sister|other|some|select|certain|choose from|choice of|overlook(?:s|ing)?|once|if|until|before|after|next (?:door|to)|close to|across from|steps (?:from|to)|min(?:ute)?s?\.?(?: (?:walk|drive|ride|bus))? (?:from|to)|walk to|walking distance|(?:perfect|ideal|great|ready) for (?:an?|your)|blocks? (?:from|to))\b|\b(?:last|(?:perfect|ideal|great|ready) for)\s+$/i;
const NOT_DONE = /^[\s-]+(?:needed|required|pending|after|secret|policy|policies|rules?|hours|streets?|blocks?|parks?|station|library|school|playground|museum|mall|gardens?(?!\s+(?:apartment|unit|level|floor|studio|\d))|yards?|lawns?|landscaping)\b|\b(?:except|apart from|aside from|other than|when|upon|plans?|planned|scheduled|coming|soon|starts?|starting|begins?|beginning|under ?way|in progress|until|by (?:next|the end|move|spring|summer|fall|autumn|winter)|ago|nearby|next door|across the street|(?:19|20)?\d0s)\b/i;
// "Was renovated" is a claim about recent work, but "was pest free" is over.
const OVER = /\b(?:was|were)\s+(?:an?\s+)?$/i;
const RENOVATED = /renovat|remodel|rehab/i;
// A year of the work, never a rent of $1995, a "1910 brownstone" or "built in 1920".
const BUILT = String.raw`(?<!\b(?:built|constructed|established|erected)(?: in| circa| around)? )`;
const NOT_ITS_AGE = String.raw`(?!['’\d]|\s+(?:brownstone|building|house|home|townhouse|rowhouse|greystone|walk|bungalow|condo|loft|apartment|co-?op|sq|square|unit))`;
const YEARS_BEFORE = [/(?<!\b(?:built|constructed|established) )\b(?:in|since)\s+((?:19|20)\d\d)\b/i, /(?<!\b(?:built|constructed|established)(?: in)? |[$\d.,])((?:19|20)\d\d|['’]\d\d)[ \t:(–-]*$/i];
const YEARS_AFTER = [
  new RegExp(String.raw`^.*?${BUILT}\b(?:in|since|from|during|completed)\s+(?:the\s+)?(?:(?:early|mid|late)[\s-]+)?((?:19|20)\d\d)\b(?!\s+[NSEW]\b(?!\/))`, "i"),
  new RegExp(String.raw`^.*?(?:${BUILT}\b(?:circa|around)\s+(?:the\s+)?(?:(?:early|mid|late)[\s-]+)?|\(\s*)((?:19|20)\d\d)\b${NOT_ITS_AGE}`, "i"),
  new RegExp(String.raw`^[\s:,(–-]*(?:(?:in|since|spring|summer|fall|autumn|winter)\s+)*((?:19|20)\d\d|['’]\d\d)\b${NOT_ITS_AGE}`, "i"),
  new RegExp(String.raw`^.*${BUILT}(?<![$\d.,]|\brent |(?<!\d)\d{3}-)((?:19|20)\d\d)\s*$`, "i"),
];
const yearOf = found => found && (found.length === 4 ? Number(found) : Number(found.slice(1)) + (Number(found.slice(1)) > 40 ? 1900 : 2000));
const PHRASES = CLAIMS.flatMap(({ id, phrases }) => phrases.map(phrase => ({ id, phrase }))).sort((a, b) => b.phrase.length - a.phrase.length);
const ANY_PHRASE = new RegExp(PHRASES.map(({ phrase }) => `(\\b${phrase.replaceAll(" ", "[\\s-]+")}\\b)`).join("|"), "gi");

const since = data.recent_since;

/** Whether the words around a phrase take the claim back, or put it in the past or somewhere else. */
function isTakenBack(before, phrase, after) {
  const lead = before.split(BREAK).at(-1);
  const tail = after.split(BREAK)[0].split(",")[0].slice(0, 45);
  // "Available soon" is about the apartment, and "with parks nearby" is about the parks.
  const about = tail.split(/\b(?:available|with|close to|near)\b/i)[0];
  const clause = after.replace(/^\s*:/, "").split(BREAK)[0].replace(/\s+/g, " ");
  // "Near shops and the renovated library": the "near" reaches over the commas of its list.
  const nearest = lead.split(/,|\s[-–—]\s/).at(-1);
  const beside = /^\s*(?:and|or)\b|\b(?:and|or) (?:the|an?)\s*$/i.test(nearest) ? lead : nearest;
  const years = [...YEARS_BEFORE.map(year => lead.match(year)), before.match(YEARS_BEFORE[1]), ...YEARS_AFTER.map(year => clause.match(year))].map(match => yearOf(match?.[1]));
  return DENIED.test(lead) || ELSEWHERE.test(beside) || NOT_DONE.test(about) || after[after.split(BREAK)[0].length] === "?"
    || (OVER.test(lead) && !RENOVATED.test(phrase)) || years.some(year => year < since);
}

/** The sentence around a claim, so the visitor sees how it was read. At most about 200 characters. */
function sentenceAround(text, start, end) {
  const before = text.slice(0, start).split(/[.!?•|]\s|\n\s*\n/).at(-1);
  const after = text.slice(end).split(/[.!?•|](?:\s|$)|\n\s*\n/)[0];
  const lead = before.length > 90 ? `…${before.slice(-90).replace(/^\S*\s/, "")}` : before;
  const tail = after.length > 90 ? `${after.slice(0, 90).replace(/\s\S*$/, "")}…` : after;
  return `${lead}${text.slice(start, end)}${tail}`.replace(/\s+/g, " ").trim();
}

/** Find the claims a listing makes, as {id, start, end, sentence}, in the order of the text. */
export function findClaims(text) {
  return [...text.matchAll(ANY_PHRASE)].map(match => ({ id: PHRASES[match.slice(1).findIndex(Boolean)].id, start: match.index, end: match.index + match[0].length }))
    .filter(({ start, end }) => !isTakenBack(text.slice(0, start), text.slice(start, end), text.slice(end)))
    .map(claim => ({ ...claim, sentence: sentenceAround(text, claim.start, claim.end) }));
}

/**
 * List the lookups a check needs: every list the city has for the building's history, then the
 * ones that look for certain words.
 *
 * :param ids: The claims to check.
 * :param topics: The topics with an approved list in this city.
 */
export function requestsFor(ids, topics) {
  const narrowed = CLAIMS.filter(({ id, mentions }) => ids.includes(id) && mentions)
    .flatMap(({ topics: wanted, mentions, about }) => wanted.filter(topic => topics.includes(topic)).map(topic => ({ topic, mentions, about })));
  return [...Object.keys(TOPIC_NAMES).filter(topic => topics.includes(topic)).map(topic => ({ topic })), ...narrowed];
}

/** What one list says about one claim: {verdict, because}. */
function weigh(claim, answer, thisYear) {
  if (!answer.ok) return { verdict: "none", because: answer.reason };
  const { total, address_total: all, open, by_year: years, by_status: statuses, one_record_is: word, undated, rows, roles } = answer;
  const about = claim.about ? ` ${claim.about}` : "";
  const cut = answer.counts_complete === false || answer.rows_complete === false ? " The city's answer was cut short, so there may be more." : "";
  const say = (verdict, ...because) => ({ verdict, because: because.filter(Boolean).join(" ") + cut });
  if (!total && !(claim.mentions && all)) return say("none", `No ${word} was found at this address. That does not prove there are none.`);
  if (claim.rule === "none_open") {
    if (open) return say("disagree", `${number(open)} of the ${many(total, word)} on file ${open === 1 ? "is" : "are"} still open.`);
    // Chicago's NO ENTRY, for one, is neither open nor closed.
    const closed = open === 0 && Object.keys(statuses).every(status => data.closed_statuses.includes(status.toUpperCase()));
    if (open === null) return say("none", `There ${total === 1 ? "is" : "are"} ${many(total, word)} on file. This list does not show which ones are still open.`);
    if (!closed || cut) return say("none", `There ${total === 1 ? "is" : "are"} ${many(total, word)} on file. None is marked open, but the list does not say that every one was closed.`);
    return say("agree", total === 1 ? `The one ${word} on file is closed.` : `All ${many(total, word)} on file are closed.`);
  }
  if (!total) return say("none", all === 1 ? `The one ${word} on file has no words ${claim.about}.` : `None of the ${many(all, word)} on file has words ${claim.about}.`);
  if (!years) return say("none", `There ${total === 1 ? "is" : "are"} ${many(total, word)}${about} on file, but the city's portal did not say from which years.`);
  const recent = years.filter(({ year }) => year >= since).reduce((sum, { total: n }) => sum + n, 0);
  const older = total - recent - undated;
  const rest = [older ? `${number(older)} ${older === 1 ? "is" : "are"} older.` : "", undated ? `${number(undated)} ${undated === 1 ? "has" : "have"} no usable date.` : ""];
  if (claim.rule === "some_recent") {
    const lines = rows.filter(row => row[roles.date]);
    const newest = lines.find(row => Number(row[roles.date].slice(0, 4)) <= thisYear);
    const shown = row => `from ${longDate(row[roles.date])}: "${row[roles.description]}".`;
    if (!recent) return say("none", `No ${word}${about} on file is dated ${since} or later.`, ...rest, newest ? `The newest is ${shown(newest)}` : "");
    const listed = `The city lists ${many(recent, word)}${about} here dated ${since} or later`;
    if (!roles.status) return say("none", `${listed}, but this list does not say whether a permit was issued or the work was finished.`);
    const marked = lines.filter(row => Number(row[roles.date].slice(0, 4)) >= since && data.counted_permits.includes(String(row[roles.status] ?? "").toUpperCase()));
    const inForce = marked.find(row => Number(row[roles.date].slice(0, 4)) <= thisYear);
    if (!inForce) return say("none", marked.length ? `${listed}, but the only ones marked as issued or finished have a date in the future.` : `${listed}, but ${recent === 1 ? "it is not" : "none of the newest is"} marked as issued or finished.`);
    return say("agree", `${listed}. The newest one marked as issued or finished is ${shown(inForce)}`);
  }
  if (recent >= claim.at_least) return say("disagree", `${many(recent, word)}${about} ${recent === 1 ? "is" : "are"} dated ${since} or later.`);
  return say("none", recent ? `Only ${many(recent, word)}${about} ${recent === 1 ? "is" : "are"} dated ${since} or later, which is too few to say.` : `No ${word}${about} on file is dated ${since} or later.`, ...rest);
}

// "100 BROADWAY (BROOKLYN)" is a street and its area.
const withArea = address => address.match(/^(.*?)(?: \(([^()]*)\))?$/).slice(1);

/**
 * Keep to one building. The same words can be another building in another list: 120 WEST BROADWAY is
 * not 120 Broadway, and New York has a 100 Broadway in two boroughs.
 *
 * :param given: The answer of each list.
 * :param address: The address as typed.
 * :param entry: The city's entry in the registry, for its city names and areas.
 * :return: {answers, options}. A list with another street has no answer any more, only the reason.
 *   options are the addresses to choose from when the lists do not agree which building it is.
 */
export function oneBuilding(given, address, { place, cities = [place], areas = [] }) {
  const typed = parseAddress(address, cities);
  const streets = new Map(given.filter(answer => answer.ok && answer.matched?.length).map(answer => {
    const found = answer.matched.map(({ address: text }) => {
      const [street, area = ""] = withArea(text);
      return { ...parseAddress(street, cities), area: /^unspecified$/i.test(area) ? "" : area.toUpperCase() };
    });
    const only = part => found.map(item => item[part]).find(Boolean) ?? "";
    return [answer, { direction: only("direction"), type: only("type"), area: only("area") }];
  }));
  const exact = given.some(({ match }) => match === "exact");
  const confirmed = [...streets.values()].some(({ direction }) => direction === typed?.direction);
  const leaveOut = ({ topic, about, queries }, found) => ({ ok: false, other: true, topic, about, queries, reason: `The list of ${TOPIC_NAMES[topic]} has only ${found.join("; ")}, which may be another building, so it was not used.` });
  const answers = given.map(answer => {
    if (answer.choices) return exact ? leaveOut(answer, answer.choices) : answer;
    const street = streets.get(answer);
    if (exact && answer.town_unsure) return leaveOut(answer, answer.matched.map(found => found.address));
    // Without a typed direction, the one that every list has is just the full address.
    return street && street.direction !== typed?.direction && (typed?.direction || confirmed) ? leaveOut(answer, answer.matched.map(found => found.address)) : answer;
  });
  const used = answers.filter(answer => streets.has(answer));
  const differ = part => new Set(used.map(answer => streets.get(answer)[part]).filter(Boolean)).size > 1;
  const inTowns = answers.flatMap(answer => (answer.towns ? answer.choices : []));
  if (inTowns.length) return { answers, options: [...new Set(inTowns)] };
  const inAreas = new Set([...used.map(answer => streets.get(answer).area), ...answers.flatMap(answer => answer.areas ?? [])].filter(Boolean));
  if (inAreas.size > 1) return { answers, options: [...inAreas].map(area => `${streetOf(address, cities)}, ${areas.find(name => name.toUpperCase() === area) ?? area}`) };
  const choices = answers.flatMap(answer => answer.choices ?? []);
  if (!choices.length && !differ("direction") && !differ("type")) return { answers, options: [] };
  // The shortest way to write each street, in the city's own words, so typing it back finds it.
  const options = new Map();
  for (const text of [...choices, ...used.flatMap(answer => answer.matched.map(found => withArea(found.address)[0]))]) {
    const { direction, type } = parseAddress(text, cities) ?? {};
    const key = `${direction}|${type}`;
    if (key !== `${typed?.direction}|${typed?.type}` && !(options.get(key)?.length <= text.length)) options.set(key, text);
  }
  return { answers, options: [...options.values()] };
}

/**
 * Decide what the records say about one claim.
 *
 * :param claim: An entry of CLAIMS.
 * :param answers: The answer of each list that was asked for this claim, with its topic.
 * :param place: The city, for the text.
 * :return: {verdict: "agree" | "disagree" | "none", because, from}: from holds the answers behind it.
 */
export function judge(claim, answers, place, thisYear = new Date().getUTCFullYear()) {
  const missing = claim.topics.filter(topic => !answers.some(answer => answer.topic === topic));
  const said = answers.map(answer => ({ answer, ...weigh(claim, answer, thisYear) }));
  const verdict = ["disagree", "agree"].find(kind => said.some(item => item.verdict === kind)) ?? "none";
  const used = verdict === "none" ? said : said.filter(item => item.verdict === verdict);
  const because = [...used.map(item => item.because), ...(verdict === "none" ? missing.map(topic => `This site has no checked list of ${TOPIC_NAMES[topic]} for ${place}.`) : [])];
  return { verdict, because: [...new Set(because)].join(" "), from: used.map(item => item.answer).filter(answer => answer.ok) };
}
