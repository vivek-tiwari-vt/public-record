// Run: node --test scripts/
import assert from "node:assert/strict";
import test from "node:test";
import { repeatProblem, staticProblems } from "./verify_registry.mjs";

const NOW = Date.parse("2026-12-28T00:00:00Z");
const entry = { place: "X", aliases: [], state: "IL", portal: "p", topic: "permits", dataset_id: "a", name: "n", publisher: "p", row_is: "permit", roles: { address_mode: "single", address: "addr", date: "issued", record_id: "id" }, open_status_values: [], test_address: {} };
const view = { provenance: "official", rowsUpdatedAt: NOW / 1000 - 86400, columns: [["addr", "text"], ["issued", "calendar_date"], ["id", "text"], ["owner_name", "text"], ["issued_text", "text"]].map(([fieldName, dataTypeName]) => ({ fieldName, dataTypeName })) };
const problems = (roles, more = {}) => staticProblems({ ...entry, roles: { ...entry.roles, ...roles } }, { ...view, ...more }, NOW).join("; ");

test("a good entry has no problems", () => assert.equal(problems({}), ""));
test("finds a missing column, a person's name and a text date", () => {
  assert.match(problems({ status: "gone" }), /column gone \(status\) does not exist/);
  assert.match(problems({ description: "owner_name" }), /may name a person/);
  assert.match(problems({ date: "issued_text" }), /holds text, not dates/);
});
test("finds old and unofficial data", () => {
  assert.match(problems({}, { rowsUpdatedAt: NOW / 1000 - 401 * 86400 }), /last updated 401 days ago/);
  assert.match(problems({}, { rowsUpdatedAt: undefined }), /last updated NaN/);
  assert.match(problems({}, { provenance: "community" }), /not official/);
});
test("repeated record numbers fail unless the entry explains them", () => {
  const rows = [{ id: "1" }, { id: "1" }, { id: "2" }];
  assert.match(repeatProblem(entry, rows), /1 of 3/);
  assert.equal(repeatProblem({ ...entry, record_repeats: "Renewals." }, rows), null);
  assert.equal(repeatProblem(entry, [{}, {}]), null);
});
