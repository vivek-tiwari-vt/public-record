// The page's own actions, for the assistant on this page: the four shared reads, and the check of a
// rental listing. That one fills in this page, so it is not shared with other sites.
import { actionDefinitions } from "./js/action-definitions.js";
import { offerFromAssistant, wasChosen } from "./js/app.js";
import { CLAIMS } from "./js/claims.js";
import { PLACES, checkFromAssistant } from "./js/listing.js";

const listingCheck = {
  name: "check_listing",
  description: `Check what a rental listing claims against the city's records at its address. Call it once when the visitor pastes a listing, or asks whether a claim about a building is true. Give each claim that the listing makes in any words, and leave out what it does not claim. If the city or the street address is missing, ask for it. Returns a verdict for each claim, with its reason and sources. Repeat each verdict exactly, and pass on the note. Claims it can check: ${CLAIMS.map(({ id, label }) => `${id} (${label})`).join(", ")}.`,
  effect: "read",
  inputSchema: {
    type: "object", additionalProperties: false, required: ["place", "address", "claims"],
    properties: {
      place: { type: "string", enum: PLACES, description: "The listing's city." },
      address: { type: "string", minLength: 3, maxLength: 160, description: "House number and street, such as 4725 S Michigan Ave." },
      claims: {
        type: "array", minItems: 1, maxItems: CLAIMS.length, description: "The claims the listing makes, each once.",
        items: { type: "string", enum: CLAIMS.map(({ id }) => id) },
      },
    },
  },
  execute: args => checkFromAssistant(args),
};

export function registerActions(actions) {
  for (const action of [...actionDefinitions({ isChosen: wasChosen, onFound: offerFromAssistant }), listingCheck]) actions.register(action);
}
