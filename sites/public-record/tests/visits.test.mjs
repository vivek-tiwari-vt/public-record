import assert from "node:assert/strict";
import { test } from "node:test";
import { pageOnly } from "../js/visits.js";

test("the visit counter never gets an address that someone looked up", () => {
  const url = "https://public-record-lookup.vercel.app/connect.html";
  for (const rest of ["", "#check?place=Chicago&address=4725+S+Michigan+Ave", "?address=4725#lookup"]) {
    assert.deepEqual(pageOnly({ type: "pageview", url: url + rest }), { type: "pageview", url });
  }
});
