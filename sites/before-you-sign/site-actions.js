// The page's own action, for the assistant on this page. The assistant says which claims a listing
// makes. This page asks the visitor, reads the records and decides each verdict.
import { PLACES, checkFromAssistant } from "./js/app.js";
import { CLAIMS } from "./js/claims.js";

export function registerActions(actions) {
  actions.register({
    name: "check_listing",
    description: `Check what a rental listing claims against the city's records at its address. The page first asks the visitor to agree. Returns a verdict for each claim, with the reason and the sources. Claims it can check: ${CLAIMS.map(({ id, label }) => `${id} (${label})`).join(", ")}.`,
    effect: "read",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["place", "address", "claims"],
      properties: {
        place: { type: "string", enum: PLACES, description: "The listing's city." },
        address: { type: "string", minLength: 3, maxLength: 160, description: "House number and street, such as 4725 S Michigan Ave." },
        claims: {
          type: "array", minItems: 1, maxItems: CLAIMS.length, description: "The claims the listing makes, each once.",
          items: { type: "object", additionalProperties: false, required: ["claim"], properties: { claim: { type: "string", enum: CLAIMS.map(({ id }) => id) }, quote: { type: "string", maxLength: 120, description: "The listing's exact words for this claim." } } },
        },
      },
    },
    execute: args => checkFromAssistant(args),
  });
}
