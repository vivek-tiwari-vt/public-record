// The four actions, described once for the page's assistant and for other sites.
import { TOPICS, coveredPlaces, describeDataset, findDatasets, lookUp, queryDataset } from "./records.js";

const place = { type: "string", minLength: 2, maxLength: 80, description: "The city, county or state the visitor named, such as Chicago or Brooklyn." };
const topic = (names, description) => ({ type: "string", enum: names, description });
const portal = { type: "string", minLength: 4, maxLength: 100, description: "The portal from find_datasets." };
const datasetId = { type: "string", minLength: 9, maxLength: 32, description: "The dataset_id from find_datasets." };
const object = (required, properties) => ({ type: "object", additionalProperties: false, required, properties });

/**
 * Describe the four reads.
 *
 * :param isChosen: Tells whether the visitor chose an unchecked dataset in this session.
 * :param onFound: Receives the candidates a search found, so the page can offer them.
 */
export function actionDefinitions({ isChosen = () => false, onFound = () => {} } = {}) {
  return [
    {
      name: "lookup_address",
      description: "Count and list the public records at one street address: building violations, building permits, food inspections or 311 service requests. Call it for any question about an address. Code picks the checked dataset. Returns the matched address, total, open, by_status, by_year, the newest rows, the dataset, the query links, asked_at, and recheck_url: a link that asks the city again and shows what changed. With choices or areas, ask the visitor which one they mean.",
      effect: "read",
      inputSchema: object(["place", "topic", "address"], {
        place,
        topic: topic(Object.keys(TOPICS), "violations, permits, food_inspections (restaurants) or service_requests (311 complaints)."),
        address: { type: "string", minLength: 3, maxLength: 160, description: "House number and street, such as 4725 S Michigan Ave." },
        year: { type: "integer", minimum: 1950, maximum: 2100, description: "Only when the question names one year." },
        mentions: { type: "array", minItems: 1, maxItems: 8, items: { type: "string", minLength: 3, maxLength: 40 }, description: "Only when the question is about one kind of record: words the record must say, any of them, such as rodent, mice." },
      }),
      execute: args => lookUp(args),
    },
    {
      name: "find_datasets",
      description: `Find which dataset holds the records for a place and topic. Call it for a question that is not about one address, before describe_dataset. Returns the checked dataset, or up to 5 unchecked ones that the visitor must choose from on this page before any is used. Searches ${coveredPlaces().length} places.`,
      effect: "read",
      inputSchema: object(["place", "topic"], {
        place,
        topic: topic([...Object.keys(TOPICS), "other"], "The closest topic, or other."),
        keywords: { type: "string", maxLength: 80, description: "For topic other: two or three words to search for, as a city would write them, such as solid waste for trash." },
      }),
      async execute(args) {
        const result = await findDatasets(args);
        if (result.ok && !result.verified) onFound(result);
        return result;
      },
    },
    {
      name: "describe_dataset",
      description: "List a dataset's columns and types, and their common values once it is checked or chosen. Call it after find_datasets and before query_dataset, so filters use real columns and values.",
      effect: "read",
      inputSchema: object(["portal", "dataset_id"], { portal, dataset_id: datasetId }),
      execute: args => describeDataset(args, isChosen),
    },
    {
      name: "query_dataset",
      description: "Count and list the records of one dataset that match filters. Call it after describe_dataset, with its column names and values. Refuses a dataset that is neither checked nor chosen by the visitor. Returns total, up to 20 rows, the dataset and the query links.",
      effect: "read",
      inputSchema: object(["portal", "dataset_id", "filters"], {
        portal,
        dataset_id: datasetId,
        filters: {
          type: "array", minItems: 1, maxItems: 6, description: "Every filter must match.",
          items: object(["column", "op", "value"], {
            column: { type: "string", minLength: 1, maxLength: 100, description: "A column from describe_dataset." },
            op: { type: "string", enum: ["eq", "contains", "starts_with", "gt", "gte", "lt", "lte"], description: "contains and starts_with are for text only." },
            value: { type: "string", minLength: 1, maxLength: 120, description: "Dates as 2026-12-28." },
          }),
        },
        order_by: { type: "string", minLength: 1, maxLength: 100, description: "A column to sort by, highest or newest first." },
        limit: { type: "integer", minimum: 1, maximum: 20, description: "How many rows to list. Default 10." },
        count_only: { type: "boolean", description: "True to count without listing rows." },
      }),
      execute: args => queryDataset(args, isChosen),
    },
  ];
}
