// Fills the "use this on your site" page from the real address and the real action list.
import { actionDefinitions } from "./action-definitions.js";

const base = new URL("../", import.meta.url);
const network = new URL("public_record", base).href;
const set = (id, text) => { document.querySelector(id).textContent = text; };
set("#lookup-url", new URL("#lookup", base).href);
set("#listing-url", new URL("#listing", base).href);
set("#network-url", `"tools": ["${network}"]`);
set("#label", `"link_labels": {\n    "${network}": "Public Record"\n}`);
set("#peers", `"allowed_peers": ["${base.origin}"]`);
document.querySelector("#actions").replaceChildren(...actionDefinitions().flatMap(({ name, description, inputSchema }) => {
  const heading = Object.assign(document.createElement("h3"), { textContent: name });
  const about = Object.assign(document.createElement("p"), { textContent: description });
  const details = document.createElement("details");
  details.append(Object.assign(document.createElement("summary"), { textContent: "Show its input" }), Object.assign(document.createElement("pre"), { textContent: JSON.stringify(inputSchema, null, 2) }));
  return [heading, about, details];
}));
