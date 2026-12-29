// A link that asks the city the same question again and compares the two answers. The question and the
// first answer's counts come after the "#", which a browser never sends to a server.
import { TOPICS } from "./records.js";

const MARK = "#check?";

/** Read such a link. Anyone can edit one, so only a well-formed question is accepted. */
export function readRecheck(hash) {
  if (!hash.startsWith(MARK)) return null;
  const given = new URLSearchParams(hash.slice(MARK.length));
  const whole = name => (/^\d{1,9}$/.test(given.get(name) ?? "") ? Number(given.get(name)) : null);
  const [place, topic, address, at] = ["place", "topic", "address", "at"].map(name => (given.get(name) ?? "").trim());
  const total = whole("total");
  if (!place || place.length > 80 || !Object.hasOwn(TOPICS, topic) || !address || address.length > 160 || total === null || Number.isNaN(Date.parse(at))) return null;
  // Without this, a link with a year that cannot be read would compare one year with all of them.
  if (given.has("year") && !whole("year")) return null;
  const mentions = given.getAll("mentions");
  return {
    asked: { place, topic, address, ...(whole("year") ? { year: whole("year") } : {}), ...(mentions.length ? { mentions } : {}) },
    before: { total, open: whole("open"), asked_at: at },
  };
}

export const moment = at => new Date(at).toLocaleString("en-US", { dateStyle: "long", timeStyle: "short" });

/**
 * Say whether the counts are still the same.
 *
 * :param openWord: What a record with an open status is called, such as "still open".
 * :param fromLink: The first counts and their date come from a link, which anyone can edit.
 */
export function whatChanged(before, now, openWord = "open", fromLink = false) {
  const both = before.open !== null && now.open !== null;
  const say = ({ total, open }) => `${total.toLocaleString("en-US")} ${total === 1 ? "record" : "records"}${both ? `, ${open.toLocaleString("en-US")} ${openWord}` : ""}`;
  const same = before.total === now.total && (!both || before.open === now.open);
  if (fromLink) return `This link says that the city gave ${say(before)} on ${moment(before.asked_at)}. ${same ? "The city gives the same counts now. Anyone can edit a link, so go by what the city says now." : `Now it gives ${say(now)}. The city may have changed its records, or someone may have edited the link.`}`;
  if (same) return `The city gives the same counts as on ${moment(before.asked_at)}: ${say(now)}.`;
  return `The counts are different from ${moment(before.asked_at)}. Then: ${say(before)}. Now: ${say(now)}. The city changed its records in between.`;
}
