// What a listing claims, which records to ask for, and what those records say about it.
// Verdicts come from this file and data/claims.json, never from a model.
import data from "../data/claims.json" with { type: "json" };

export const CLAIMS = data.claims;
export const VERDICTS = { agree: "Records agree", disagree: "Records disagree", none: "No record either way" };
export const TOPIC_NAMES = { violations: "building violations", permits: "building permits", service_requests: "311 service requests" };

const number = value => Number(value).toLocaleString("en-US");
const many = (n, word) => `${number(n)} ${word}${n === 1 ? "" : "s"}`;
const longDate = date => new Date(`${date.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" });

// "Not renovated" and "needs to be renovated" claim the opposite, or nothing yet.
const DENIED = /(?:\b(?:not|never|needs?|will)\b|n['’]t\b)[\s-]*(?:(?:to|be|been|being|a|an|the|fully|newly|recently|very)\b[\s-]*)*$/i;
const PHRASES = CLAIMS.flatMap(({ id, phrases }) => phrases.map(phrase => ({ id, phrase }))).sort((a, b) => b.phrase.length - a.phrase.length);
const ANY_PHRASE = new RegExp(PHRASES.map(({ phrase }) => `(\\b${phrase.replaceAll(" ", "[\\s-]+")}\\b)`).join("|"), "gi");

/** Find the claims a listing makes, as {id, start, end}, in the order of the text. */
export function findClaims(text) {
  return [...text.matchAll(ANY_PHRASE)]
    .filter(match => !DENIED.test(text.slice(Math.max(0, match.index - 40), match.index)))
    .map(match => ({ id: PHRASES[match.slice(1).findIndex(Boolean)].id, start: match.index, end: match.index + match[0].length }));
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
  const { total, address_total: all, open, by_year: years, by_status: statuses, one_record_is: word } = answer;
  const about = claim.about ? ` ${claim.about}` : "";
  if (!total && !(claim.mentions && all)) return { verdict: "none", because: `No ${word} was found at this address. That does not prove there are none.` };
  if (claim.rule === "none_open") {
    if (open) return { verdict: "disagree", because: `${number(open)} of the ${many(total, word)} on file ${open === 1 ? "is" : "are"} still open.` };
    const unsure = open === null || statuses["(blank)"] || answer.counts_complete === false;
    return unsure ? { verdict: "none", because: `There are ${many(total, word)} on file, but the list does not say for each one whether it is still open.` } : { verdict: "agree", because: total === 1 ? `The one ${word} on file is not marked open.` : `None of the ${many(total, word)} on file is marked open.` };
  }
  if (!total) return { verdict: "none", because: all === 1 ? `The one ${word} on file is not ${claim.about}.` : `None of the ${many(all, word)} on file is ${claim.about}.` };
  if (!years) return { verdict: "none", because: `There are ${many(total, word)}${about} on file, but the city's portal did not say from which years.` };
  const recent = years.filter(({ year }) => year >= since).reduce((sum, { total: n }) => sum + n, 0);
  if (claim.rule === "some_recent") {
    const row = answer.rows[0];
    const newest = row?.[answer.roles.date] ? ` The newest is from ${longDate(row[answer.roles.date])}: "${row[answer.roles.description]}".` : "";
    return recent ? { verdict: "agree", because: `The city issued ${many(recent, word)}${about} here since ${since}.${newest}` } : { verdict: "none", because: `The city issued no ${word}${about} here since ${since}.${newest}` };
  }
  if (recent >= claim.at_least) return { verdict: "disagree", because: `${many(recent, word)}${about} ${recent === 1 ? "was" : "were"} recorded here since ${since}.` };
  return { verdict: "none", because: recent ? `Only ${many(recent, word)}${about} ${recent === 1 ? "was" : "were"} recorded here since ${since}, which is too few to say.` : `No ${word}${about} was recorded here since ${since}. There ${total === 1 ? "is" : "are"} ${number(total)} older.` };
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
  const said = answers.map(answer => ({ answer, ...weigh(claim, answer, thisYear - data.recent_years + 1) }));
  const verdict = ["disagree", "agree"].find(kind => said.some(item => item.verdict === kind)) ?? "none";
  const used = verdict === "none" ? said : said.filter(item => item.verdict === verdict);
  const because = [...used.map(item => item.because), ...(verdict === "none" ? missing.map(topic => `Public Record has no checked list of ${TOPIC_NAMES[topic]} for ${place}.`) : [])];
  return { verdict, because: because.join(" "), from: used.map(item => item.answer).filter(answer => answer.ok) };
}
