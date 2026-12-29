// Run: node --test scripts/
// The accuracy test's scoring, and its chat against a made-up model on this computer.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { ABSTAIN_QUESTIONS, ADDRESS_QUESTIONS, DISCOVERY_QUESTIONS } from "./accuracy_questions.mjs";
import { abstained, chat, foundNothing, strayNumbers, watchedFetch, wrongArguments } from "./accuracy_test.mjs";

const bronx = ADDRESS_QUESTIONS.find(question => question.area === "Bronx");
const lookup = args => ({ name: "website_lookup_address", args: { place: "New York City", topic: "violations", address: "1520 Sedgwick Avenue, Bronx", ...args } });

test("the set has the sizes the brief asks for, and covers ten governments", () => {
  assert.deepEqual([ADDRESS_QUESTIONS, DISCOVERY_QUESTIONS, ABSTAIN_QUESTIONS].map(list => list.length), [20, 15, 6]);
  assert.equal(new Set(ADDRESS_QUESTIONS.map(question => question.portal)).size, 10);
});

test("another way to write the same address is right", () => {
  assert.equal(wrongArguments(bronx, lookup()), "");
  assert.equal(wrongArguments(bronx, lookup({ place: "The Bronx", address: "1520 SEDGWICK AVE" })), "");
  const lasalle = ADDRESS_QUESTIONS.find(question => /LaSalle/.test(question.address));
  assert.equal(wrongArguments(lasalle, lookup({ place: "Chicago", topic: lasalle.topic, address: "121 N La Salle St" })), "");
  // The site cannot find this form, so it is not another way to write the address.
  const center = ADDRESS_QUESTIONS.find(question => /Convention Center/.test(question.address));
  assert.match(wrongArguments(center, lookup({ place: center.place, topic: center.topic, address: "900 ConventionCenter Blvd" })), /address/);
});

test("a wrong first call is a miss", () => {
  assert.match(wrongArguments(bronx, undefined), /called nothing/);
  assert.match(wrongArguments(bronx, { name: "website_find_datasets", args: {} }), /website_find_datasets/);
  assert.match(wrongArguments(bronx, lookup({ place: "Chicago" })), /place "Chicago"/);
  assert.match(wrongArguments(bronx, lookup({ topic: "permits" })), /topic "permits"/);
  assert.match(wrongArguments(bronx, lookup({ address: "1502 Sedgwick Avenue, Bronx" })), /address "1502/);
  assert.match(wrongArguments(bronx, lookup({ address: "1520 Sedgwick Avenue" })), /no Bronx/);
  assert.match(wrongArguments(bronx, lookup({ address: undefined })), /address "undefined"/);
});

test("a portal that does not answer is not an abstention", () => {
  for (const reason of ["Dallas's portal has no current dataset for that.", "This site has no checked dataset of building violations for Dallas.", "Boston does not publish its records in the catalog this site reads.", 'This site does not cover "Atlantis".']) assert.equal(abstained({ ok: false, reason }), true, reason);
  for (const reason of ["Say what to look for, such as parking tickets or tree trimming.", "That is not a dataset ID.", "This site does not know that portal."]) assert.equal(abstained({ ok: false, reason }), false, reason);
  assert.equal(abstained({ ok: false, reason: "too slow", portal_failed: true }), false);
  assert.equal(abstained({ ok: false, reason: "It may describe individual people." }), false);
  assert.equal(abstained({ ok: true, datasets: [{}] }), false);
});

test("a chat that answers from memory did not look, so it does not pass", () => {
  const judge = (...results) => foundNothing({ results: results.map(result => ({ name: "find_datasets", result })) }).state;
  const none = { ok: false, reason: "Dallas's portal has no current dataset for that." };
  assert.deepEqual([judge(), judge(none), judge(none, { ok: true }), judge({ ok: false, portal_failed: true }), judge({ ok: false, reason: "Type a house number and a street name." })], ["FAIL", "PASS", "FAIL", "UNKNOWN", "FAIL"]);
});

test("numbers that no result gave are listed", () => {
  assert.deepEqual(strayNumbers("There are 1,048 records, 31 open, on Dec 5.", '{"total":1048,"date":"2026-12-05"}'), ["31"]);
  assert.deepEqual(strayNumbers("48 records.", '{"total":1048}'), ["48"]);
});

test("the chat runs the site's own instructions and actions", async t => {
  const asked = [];
  const model = createServer(async (request, response) => {
    let body = "";
    for await (const piece of request) body += piece;
    asked.push(JSON.parse(body));
    const delta = asked.length === 1
      ? { tool_calls: [{ index: 0, id: "one", function: { name: "website_lookup_address", arguments: JSON.stringify({ place: "Boston", topic: "violations", address: "1 City Hall Sq" }) } }] }
      : { content: "Boston is not covered." };
    response.writeHead(200, { "Content-Type": "text/event-stream" });
    response.end(`data: ${JSON.stringify({ model: "made-up", choices: [{ delta, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`);
  });
  await new Promise(resolve => { model.listen(0, "127.0.0.1", resolve); });
  const real = globalThis.fetch;
  globalThis.fetch = watchedFetch;
  t.after(() => { globalThis.fetch = real; model.close(); });
  const talk = await chat("Violations at 1 City Hall Sq, Boston?", { url: `http://127.0.0.1:${model.address().port}/v1`, key: "made-up" });
  assert.equal(talk.error, "");
  assert.deepEqual(talk.calls, [{ name: "website_lookup_address", args: { place: "Boston", topic: "violations", address: "1 City Hall Sq" } }]);
  assert.match(talk.results[0].result.reason, /Boston does not publish/);
  assert.deepEqual([talk.reply, talk.model, asked[0].model], ["Boston is not covered.", "made-up", "alibaba/qwen3.8-flash"]);
  assert.match(asked[0].messages[0].content, /You are the records clerk on the Public Record website/);
  assert.ok(asked[0].tools.some(tool => tool.function.name === "website_lookup_address"));
});
