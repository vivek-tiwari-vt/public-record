// Asks a city's data portal. Cities publish on two kinds: Socrata and ArcGIS. Each kind has the
// same operations here, so the lookup is written once and matches addresses one way.
import { quote } from "./address.js";

const TIMEOUT_MS = 10000;
const GROUP_LIMIT = 1000;
const OUT_OF_TIME = /^(Timeout|Abort)Error$/;
const refused = (status, code) => Object.assign(new PortalError(status === 429
  ? "The city's data portal has had too many requests in the last minute. Wait a minute, then try again."
  : `The city's data portal answered with error ${status}.`), { status, code });
const tooLate = () => Object.assign(new PortalError("The city's data portal did not answer in time."), { late: true });

export class PortalError extends Error {}

export async function getJson(url, timeout = TIMEOUT_MS) {
  let response;
  try {
    // An answer says when it was read, so it never comes from the browser's cache.
    response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(timeout) });
  } catch (error) {
    throw OUT_OF_TIME.test(error.name) ? tooLate() : new PortalError("The city's data portal could not be reached.");
  }
  const body = await response.json().catch(error => {
    if (OUT_OF_TIME.test(error.name)) throw tooLate();
    return null;
  });
  if (!response.ok) throw refused(response.status, body?.errorCode);
  if (body === null) throw new PortalError("The city's data portal sent an answer this site cannot read.");
  return body;
}

export const queryUrl = (entry, params) => `https://${entry.portal}/resource/${entry.dataset_id}.json?${new URLSearchParams(params)}`;

/** Read a list of rows from a Socrata portal. */
export async function getRows(url, timeout) {
  const rows = await getJson(url, timeout);
  if (!Array.isArray(rows)) throw new PortalError("The city's data portal sent an answer this site cannot read.");
  return rows;
}

const socrata = {
  maxUrl: Infinity,
  startsWith: (column, text) => `starts_with(${column}, ${quote(text)})`,
  page: ({ portal, dataset_id: id }) => `https://${portal}/d/${id}`,
  async view({ portal, dataset_id: id }, timeout) {
    const view = await getJson(`https://${portal}/api/views/${id}.json`, timeout);
    if (!Array.isArray(view.columns)) throw new PortalError("The city's data portal did not describe this dataset.");
    return view;
  },
  /** A URL that counts the records that match, for each value of the columns and, on request, each year. */
  counts(entry, columns, where, { year = false } = {}) {
    const group = [...(year ? ["year"] : []), ...columns].join(", ");
    return queryUrl(entry, { $select: [...(year ? [`date_extract_y(${entry.roles.date}) as year`] : []), ...columns, "count(*) as n"].join(", "), $where: where, ...(group ? { $group: group } : {}), $order: "n desc", $limit: GROUP_LIMIT });
  },
  /** A URL that lists the newest records. */
  newest: (entry, columns, where, limit) => queryUrl(entry, { $select: columns.join(", "), $where: where, ...(entry.roles.date ? { $order: `${entry.roles.date} DESC NULL LAST` } : {}), $limit: limit }),
  byId: async () => null,
  inYear: ({ roles: { date } }, year) => [`${date} >= '${year}-01-01T00:00:00'`, `${date} < '${year + 1}-01-01T00:00:00'`],
  read: (entry, url, timeout) => getRows(url, timeout),
};

const ARCGIS_TYPES = { esriFieldTypeDate: "date", esriFieldTypeDateOnly: "date", esriFieldTypeInteger: "number", esriFieldTypeSmallInteger: "number", esriFieldTypeBigInteger: "number", esriFieldTypeDouble: "number", esriFieldTypeSingle: "number", esriFieldTypeOID: "number" };

// How far a time zone's winter is behind UTC. New Year's Eve is always in winter time.
const hoursBehind = zone => (24 - Number(new Date("2026-01-01T00:00:00Z").toLocaleString("en-GB", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }))) % 24;
// Swedish writes a date and time as 2026-12-28 09:30:00.
const localTime = (time, zone = "UTC") => new Date(time).toLocaleString("sv-SE", { timeZone: zone }).replace(" ", "T");

// An entry's time_zone means that the list keeps UTC, so its times are put back to the city's own.
// queries_in_local_time is for a server that already does so when it filters and groups.
// dates_are_text is for a list that writes its dates as 2026-12-28 00:00:00.
const arcgis = {
  // These servers answer 404 to a longer address, and a visitor must be able to open each one.
  maxUrl: 1950,
  startsWith: (column, text) => `${column} LIKE ${quote(`${text}%`)}`,
  page: ({ portal, dataset_id: id }) => `https://${portal}/datasets/${id}`,
  async view(entry, timeout) {
    const layer = await getJson(`${entry.service}?f=json`, timeout);
    if (!Array.isArray(layer.fields)) throw Object.assign(new PortalError("The city's data portal did not describe this dataset."), { status: layer.error?.code });
    const edited = layer.editingInfo?.dataLastEditDate;
    // Some servers do not say when a list changed. Then the date of its newest record is what is known.
    const [newest] = edited || !entry.roles.date ? [] : await arcgis.read(entry, arcgis.newest(entry, [entry.roles.date], arcgis.inYear(entry, new Date().getUTCFullYear() - 2)[0], 1), timeout);
    return {
      name: layer.name,
      columns: layer.fields.map(({ name, alias, type }) => ({ fieldName: name, name: alias ?? name, dataTypeName: ARCGIS_TYPES[type] ?? "text" })),
      rowsUpdatedAt: edited ? Math.floor(edited / 1000) : null,
      newestRecord: newest?.[entry.roles.date].slice(0, 10) ?? null,
    };
  },
  counts(entry, columns, where, { year = false } = {}) {
    const { roles: { date }, time_zone: zone, object_id: id } = entry;
    const behind = zone && !entry.queries_in_local_time ? hoursBehind(zone) : 0;
    const itsYear = entry.dates_are_text ? `SUBSTRING(${date}, 1, 4)` : `EXTRACT(YEAR FROM ${behind ? `(${date} - INTERVAL '${behind}' HOUR)` : date})`;
    return arcgis.url(entry, { where, groupByFieldsForStatistics: [...(year ? [itsYear] : []), ...columns].join(","), outStatistics: JSON.stringify([{ statisticType: "count", onStatisticField: id, outStatisticFieldName: "records" }]), orderByFields: "records DESC", resultRecordCount: GROUP_LIMIT });
  },
  // These servers list a missing date first, so the newest records are the ones with a date.
  newest: (entry, columns, where, limit) => arcgis.url(entry, { where: `${where} AND ${entry.roles.date} IS NOT NULL`, outFields: columns.join(","), orderByFields: `${entry.roles.date} DESC`, resultRecordCount: limit }),
  inYear(entry, year) {
    const { roles: { date }, time_zone: zone } = entry;
    if (entry.dates_are_text) return [`${date} >= '${year}'`, `${date} < '${year + 1}'`];
    const hour = String(zone && !entry.queries_in_local_time ? hoursBehind(zone) : 0).padStart(2, "0");
    return [`${date} >= TIMESTAMP '${year}-01-01 ${hour}:00:00'`, `${date} < TIMESTAMP '${year + 1}-01-01 ${hour}:00:00'`];
  },
  /**
   * {url, where}: the same records as where, named by their IDs, and the request that found them. A
   * server may search the text of the whole list for a word otherwise, which takes Cleveland's up to 10 seconds.
   */
  async byId(entry, where, timeout) {
    const url = arcgis.url(entry, { where, returnIdsOnly: "true" });
    const { objectIds, error } = await getJson(url, timeout);
    if (error) throw refused(error.code);
    return { url, where: objectIds?.length ? `${entry.object_id} IN (${objectIds.map(Number).join(",")})` : null };
  },
  url: (entry, params) => `${entry.service}/query?${new URLSearchParams({ ...params, returnGeometry: "false", f: "json" })}`,
  /** Read the answer as Socrata would write it: a count is n, a year is year, and a date is 2026-12-28T09:30:00. */
  async read(entry, url, timeout) {
    const { features, error, exceededTransferLimit } = await getJson(url, timeout);
    if (error) throw refused(error.code);
    if (!Array.isArray(features)) throw new PortalError("The city's data portal sent an answer this site cannot read.");
    const { address, date } = entry.roles;
    const rows = features.map(({ attributes }) => Object.fromEntries(Object.entries(attributes).map(([column, value]) => {
      if (column === "records") return ["n", value];
      // Each server has its own name for a computed column: EXPR_1 or Expr1.
      if (/^expr_?\d*$/i.test(column)) return ["year", value];
      if (column === date && value !== null) return [column, typeof value === "number" ? localTime(value, entry.time_zone) : String(value).replace(" ", "T")];
      // Some lists fill text up with spaces. An address keeps them, because the next query must match it.
      return [column, typeof value === "string" && column !== address ? value.trim() : value];
    })));
    return Object.assign(rows, { cut: Boolean(exceededTransferLimit) });
  },
};

/** The portal's operations for a list: ArcGIS when its registry entry names a service. */
export const portalOf = entry => (entry.service ? arcgis : socrata);

/** Whether a portal cut a list of counts short, so that they may be too low. */
export const wasCut = rows => Boolean(rows.cut) || rows.length >= GROUP_LIMIT;
