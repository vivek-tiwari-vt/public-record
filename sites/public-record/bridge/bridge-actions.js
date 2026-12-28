// The same four reads, shared with every other site. They return public records only.
// A caller has no page here, so nobody can choose an unchecked dataset, and query_dataset
// refuses one. find_datasets and describe_dataset still work on them.
import { actionDefinitions } from "../js/action-definitions.js";

export function registerActions(actions) {
  for (const action of actionDefinitions()) actions.register({ ...action, availability: "bridge", callerOrigins: ["*"] });
}
