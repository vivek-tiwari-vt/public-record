// The page's own actions, for the assistant on this page.
import { actionDefinitions } from "./js/action-definitions.js";
import { offerFromAssistant, wasChosen } from "./js/app.js";

export function registerActions(actions) {
  for (const action of actionDefinitions({ isChosen: wasChosen, onFound: offerFromAssistant })) actions.register(action);
}
