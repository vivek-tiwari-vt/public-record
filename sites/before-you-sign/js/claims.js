// What a listing claims, which records to ask for, and what those records say about it.
// Verdicts come from this file and data/claims.json, never from a model.
import data from "../data/claims.json" with { type: "json" };

export const CLAIMS = data.claims;
export const VERDICTS = { agree: "Records agree", disagree: "Records disagree", none: "No record either way" };
export const TOPIC_NAMES = { violations: "building violations", permits: "building permits", service_requests: "311 service requests" };

const number = value => Number(value).toLocaleString("en-US");
// "permit or renewal" becomes "permits or renewals".
const many = (n, word) => `${number(n)} ${n === 1 ? word : `${word.replace(" or ", "s or ")}s`}`;
const longDate = date => new Date(`${date.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" });

// "Not renovated", "to be renovated" and "near the renovated station" do not make the claim. A claim
// that is missed costs the visitor one tick; a wrong one gives a wrong verdict. So any of these words
// earlier in the same part of the sentence is enough.
const PART = /[.!?;:,\n•|]|\bbut\b/i;
const DENIED = /\b(?:not|never|no longer|hardly|cannot|must|be|being|needs?|last|once|if|until|before|near|nearby|neighbou?ring|adjacent|next (?:door|to)|close to|across from|steps (?:from|to)|minutes? (?:from|to)|blocks? (?:from|to))\b|n['’]t\b(?! (?:miss|wait|pass)\b)|\bun[\s-]$/i;
const NOT_DONE = /^[\s-]+(?:needed|required|planned|pending|soon|coming|under ?way|in progress)\b/i;
const IN_YEAR = /^[^.!?;:,\n]{0,25}\b((?:19|20)\d\d)\b/;
const PHRASES = CLAIMS.flatMap(({ id, phrases }) => phrases.map(phrase => ({ id, phrase }))).sort((a, b) => b.phrase.length - a.phrase.length);
const ANY_PHRASE = new RegExp(PHRASES.map(({ phrase }) => `(\\b${phrase.replaceAll(" ", "[\\s-]+")}\\b)`).join("|"), "gi");

const firstRecentYear = thisYear => thisYear - data.recent_years + 1;

/** Find the claims a listing makes, as {id, start, end}, in the order of the text. */
export function findClaims(text, thisYear = new Date().getUTCFullYear()) {
  return [...text.matchAll(ANY_PHRASE)].filter(match => {
    const after = text.slice(match.index + match[0].length);
    // "Renovated in 1987" is not a claim about recent work.
    return !DENIED.test(text.slice(0, match.index).split(PART).at(-1)) && !NOT_DONE.test(after) && !(Number(after.match(IN_YEAR)?.[1]) < firstRecentYear(thisYear));
  }).map(match => ({ id: PHRASES[match.slice(1).findIndex(Boolean)].id, start: match.index, end: match.index + match[0].length }));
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
function weigh(claim, answer, since) {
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
    if (!closed || cut) return say("none", `There ${total === 1 ? "is" : "are"} ${many(total, word)} on file. None is marked open, but the list does not say that every one was closed.`);
    return say("agree", total === 1 ? `The one ${word} on file is closed.` : `All ${many(total, word)} on file are closed.`);
  }
  if (!total) return say("none", all === 1 ? `The one ${word} on file has no words ${claim.about}.` : `None of the ${many(all, word)} on file has words ${claim.about}.`);
  if (!years) return say("none", `There ${total === 1 ? "is" : "are"} ${many(total, word)}${about} on file, but the city's portal did not say from which years.`);
  const recent = years.filter(({ year }) => year >= since).reduce((sum, { total: n }) => sum + n, 0);
  const older = total - recent - undated;
  const rest = [older ? `${number(older)} ${older === 1 ? "is" : "are"} older.` : "", undated ? `${number(undated)} ${undated === 1 ? "has" : "have"} no date.` : ""];
  if (claim.rule === "some_recent") {
    const isStopped = status => data.stopped_permits.some(part => String(status ?? "").toLowerCase().includes(part));
    const row = rows.find(item => item[roles.date] && !isStopped(item[roles.status]));
    const newest = row ? `The newest is from ${longDate(row[roles.date])}: "${row[roles.description]}".` : "";
    if (!recent) return say("none", `No ${word}${about} on file is dated ${since} or later.`, ...rest, newest);
    const stopped = Object.entries(statuses).reduce((sum, [status, n]) => sum + (isStopped(status) ? n : 0), 0);
    const warning = stopped ? `${number(stopped)} of the ${many(total, word)}${about} on file ${stopped === 1 ? "was" : "were"} cancelled, stopped or never finished being approved.` : "";
    return say(recent > stopped ? "agree" : "none", `The city lists ${many(recent, word)}${about} here dated ${since} or later.`, warning, newest);
  }
  if (recent >= claim.at_least) return say("disagree", `${many(recent, word)}${about} ${recent === 1 ? "is" : "are"} dated ${since} or later.`);
  return say("none", recent ? `Only ${many(recent, word)}${about} ${recent === 1 ? "is" : "are"} dated ${since} or later, which is too few to say.` : `No ${word}${about} on file is dated ${since} or later.`, ...rest);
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
  const said = answers.map(answer => ({ answer, ...weigh(claim, answer, firstRecentYear(thisYear)) }));
  const verdict = ["disagree", "agree"].find(kind => said.some(item => item.verdict === kind)) ?? "none";
  const used = verdict === "none" ? said : said.filter(item => item.verdict === verdict);
  const because = [...used.map(item => item.because), ...(verdict === "none" ? missing.map(topic => `Public Record has no checked list of ${TOPIC_NAMES[topic]} for ${place}.`) : [])];
  return { verdict, because: because.join(" "), from: used.map(item => item.answer).filter(answer => answer.ok) };
}
