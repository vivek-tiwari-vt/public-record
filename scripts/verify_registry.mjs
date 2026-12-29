// Checks every registry entry against its live portal. Run it before each commit and deploy.
//   node scripts/verify_registry.mjs             check, and unverify entries that fail
//   node scripts/verify_registry.mjs --review    also write registry/REVIEW.md with sample rows
//
// A real failure (missing dataset or column, old data, too few rows) sets verified to false and
// writes the reason. A portal that does not answer proves nothing, so the entry stays as it is;
// if that entry is verified, the script exits with an error.
import { realpathSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { lookupAddress, namesPerson, shownColumns } from "../sites/public-record/js/lookup.js";
import { PortalError, getJson, portalOf } from "../sites/public-record/js/portals.js";

const MAX_AGE_DAYS = 400;
const RETRY_TIMEOUT_MS = 30000;
const REQUIRED = ["place", "aliases", "state", "portal", "topic", "dataset_id", "name", "publisher", "row_is", "roles", "open_status_values", "test_address"];

/** Find the problems that need no lookup: shape, columns, provenance and age. */
export function staticProblems(entry, view, now = Date.now()) {
  const problems = REQUIRED.filter(key => entry[key] === undefined).map(key => `missing field ${key}`);
  if (problems.length) return problems;
  const known = new Set(view.columns.map(column => column.fieldName));
  const used = Object.entries(entry.roles).filter(([role, column]) => role !== "address_mode" && column);
  for (const [role, column] of used) {
    if (!known.has(column)) problems.push(`column ${column} (${role}) does not exist`);
    if (namesPerson(column)) problems.push(`column ${column} (${role}) may name a person`);
  }
  if (entry.service && !known.has(entry.object_id)) problems.push(`column ${entry.object_id} (object_id) does not exist`);
  const dateType = view.columns.find(column => column.fieldName === entry.roles.date)?.dataTypeName;
  // A list that writes its dates as text must say so. Then check() reads the dates themselves.
  if (dateType && !/date/.test(dateType) && !(entry.dates_are_text && dateType === "text")) problems.push(`date column ${entry.roles.date} holds ${dateType}, not dates`);
  if (view.provenance !== "official") problems.push(`the portal marks it ${view.provenance}, not official`);
  const knownAt = view.rowsUpdatedAt ? view.rowsUpdatedAt * 1000 : Date.parse(view.newestRecord);
  const age = Math.floor((now - knownAt) / 86400000);
  if (!(age <= MAX_AGE_DAYS)) problems.push(`${view.newestRecord ? "newest record is from" : "last updated"} ${age} days ago`);
  return problems;
}

/** Whether an ArcGIS list is the government's own: published by the account the owner approved for the place, at this address. */
export function provenance(entry, item, portal) {
  const layer = entry.service.replace(/(FeatureServer)\/\d+$/, "$1");
  return portal?.org && item.orgId === portal.org && item.url === layer && item.access === "public" ? "official" : `as another account's (${item.orgId ?? "unknown"}, ${item.url ?? "no address"})`;
}

/** Every date must read as a date, and none as a day that has not come. */
export function dateProblem(entry, rows, now = Date.now()) {
  const dates = rows.map(row => row[entry.roles.date]).filter(Boolean);
  if (dates.some(date => !/^\d{4}-\d{2}-\d{2}T/.test(date) || Number.isNaN(Date.parse(date)))) return `column ${entry.roles.date} holds something that is not a date`;
  return entry.service && dates.some(date => Date.parse(date) > now + 86400000) ? `column ${entry.roles.date} holds dates in the future` : null;
}

/** Counts are rows, so a record that fills several rows makes them wrong unless the entry says why. */
export function repeatProblem(entry, rows) {
  const ids = rows.map(row => row[entry.roles.record_id]).filter(Boolean);
  const extra = ids.length - new Set(ids).size;
  return extra && !entry.record_repeats ? `${extra} of ${ids.length} sample rows repeat a record number, so counts would be too high` : null;
}

// Portals now and then take 20 seconds for a query that takes 0.2 the next time. The site gives up
// after 10; this check is about the data, so its second try waits longer and the line says SLOW.
async function twice(work) {
  try {
    return await work();
  } catch (error) {
    if (error instanceof PortalError && error.status && error.status < 500 && error.status !== 429) throw error;
    return work(RETRY_TIMEOUT_MS);
  }
}

async function check(entry, portals) {
  const started = Date.now();
  const done = result => ({ entry, seconds: (Date.now() - started) / 1000, ...result });
  try {
    const view = await twice(timeout => portalOf(entry).view(entry, timeout));
    const portal = portals.find(item => item.domain === entry.portal && item.place === entry.place);
    if (entry.service) view.provenance = provenance(entry, await twice(timeout => getJson(`https://www.arcgis.com/sharing/rest/content/items/${entry.dataset_id}?f=json`, timeout)), portal);
    const problems = staticProblems(entry, view);
    if (!portal) problems.push(`portals.json does not map ${entry.portal} to ${entry.place}`);
    const updated = view.rowsUpdatedAt ? new Date(view.rowsUpdatedAt * 1000).toISOString().slice(0, 10) : `on a date the city does not give; its newest record is from ${view.newestRecord}`;
    if (problems.length) return done({ problems, updated });
    const { address, expected_min_rows: minimum } = entry.test_address;
    const lookup = await twice(timeout => lookupAddress(entry, address, { limit: 20, timeout }));
    if (!lookup.ok) problems.push(lookup.reason);
    else if (lookup.total < minimum) problems.push(`test lookup found ${lookup.total} rows, expected at least ${minimum}`);
    else if (!lookup.rows.length) problems.push("the counts found rows but the row query returned none");
    else problems.push(...[repeatProblem(entry, lookup.rows), dateProblem(entry, lookup.rows)].filter(Boolean));
    return done({ problems, updated, lookup });
  } catch (error) {
    const gone = error.status === 404 || error.status === 400;
    return done(gone ? { problems: [error.message] } : { problems: [], unreachable: error.message });
  }
}

const cell = value => String(value ?? "").replace(/\s+/g, " ").replaceAll("|", "\\|").slice(0, 70);

function review(results) {
  const lines = ["# Registry review", "", `Made by \`node scripts/verify_registry.mjs --review\` on ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC. Rows show only the columns in the entry's roles.`, ""];
  for (const { entry, problems, unreachable, lookup, updated } of results) {
    const { address_mode: mode, ...roles } = entry.roles;
    lines.push(`## ${entry.place}: ${entry.topic}`, "", `[${entry.name}](${portalOf(entry).page(entry)}), ${entry.publisher}. Updated ${updated ?? "unknown"}. ${entry.verified ? "Verified." : "Not verified."}`, "");
    lines.push(`- Roles (${mode}): ${Object.entries(roles).map(([role, column]) => `${role} = ${column ? `\`${column}\`` : "none"}`).join(", ")}`);
    lines.push(`- One row is one ${entry.row_is}.${entry.record_repeats ? ` ${entry.record_repeats}` : ""}`);
    lines.push(`- Means open: ${entry.open_status_values.join(", ") || "not counted"}`);
    if (entry.note) lines.push(`- Note: ${entry.note}`);
    if (entry.caution) lines.push(`- Visitors are told: ${entry.caution}`);
    lines.push(`- Test "${entry.test_address.address}": ${unreachable ? `could not check (${unreachable})` : problems.length ? `FAIL, ${problems.join("; ")}` : "pass"}${lookup?.ok ? `. ${lookup.match} match, ${lookup.total} rows, open ${lookup.open ?? "not counted"}. Matched: ${lookup.matched.slice(0, 4).map(m => `${cell(m.address)} (${m.records})`).join("; ")}${lookup.matched.length > 4 ? `; and ${lookup.matched.length - 4} more spellings` : ""}` : ""}`, "");
    if (lookup?.rows?.length) {
      const columns = shownColumns(entry.roles);
      lines.push(`| ${columns.join(" | ")} |`, `|${columns.map(() => "---").join("|")}|`, ...lookup.rows.slice(0, 3).map(row => `| ${columns.map(column => cell(row[column])).join(" | ")} |`), "");
    }
  }
  return lines.join("\n");
}

async function main() {
  const root = path.resolve(import.meta.dirname, "..");
  const file = path.join(root, "registry/registry.json");
  const registry = JSON.parse(await readFile(file, "utf8"));
  const { portals } = JSON.parse(await readFile(path.join(root, "registry/portals.json"), "utf8"));
  // All at once: the slowest portal sets the time, and no portal gets more than its few entries.
  const results = await Promise.all(registry.entries.map(entry => check(entry, portals)));

  let flipped = 0;
  for (const { entry, problems, unreachable, lookup, seconds } of results) {
    const state = unreachable ? "UNKNOWN" : problems.length ? "FAIL" : seconds > 10 ? "SLOW" : "PASS";
    console.log(`${state.padEnd(8)}${`${entry.place}: ${entry.topic}`.padEnd(38)}${entry.dataset_id}  ${seconds.toFixed(1).padStart(5)}s  ${unreachable ?? (problems.length ? problems.join("; ") : `${lookup.total} rows, ${lookup.open ?? "-"} open, ${lookup.matched.length} spellings, ${lookup.match}`)}`);
    if (problems.length && entry.verified) {
      entry.verified = false;
      entry.unverified_reason = `${new Date().toISOString().slice(0, 10)}: ${problems.join("; ")}`;
      flipped += 1;
    }
  }
  const text = `${JSON.stringify(registry, null, 2)}\n`;
  if (flipped) await writeFile(file, text);
  // Each site reads its own copy, so a dataset that is switched off here is off there too.
  for (const site of ["public-record", "before-you-sign"]) await writeFile(path.join(root, `sites/${site}/data/registry.json`), text);
  if (process.argv.includes("--review")) await writeFile(path.join(root, "registry/REVIEW.md"), review(results));

  const count = test => results.filter(test).length;
  const verified = registry.entries.filter(entry => entry.verified);
  const unreachable = count(result => result.unreachable);
  const blocking = count(result => result.unreachable && result.entry.verified);
  console.log(`\n${count(r => !r.unreachable && !r.problems.length)} of ${results.length} entries pass, ${count(r => r.problems.length)} fail, ${unreachable} could not be checked.`);
  console.log(`Verified (approved by the owner): ${verified.length} entries across ${new Set(verified.map(entry => entry.place)).size} governments. ${flipped} switched to unverified in this run.`);
  if (!verified.length) console.log("NOT A PASS: no entry is approved yet.");
  if (flipped || blocking || !verified.length) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) await main();
