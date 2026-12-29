import assert from "node:assert/strict";
import test from "node:test";
import registry from "../data/registry.json" with { type: "json" };
import { STATES, askHouse, sameHouse, whereFor } from "../js/house.js";

const cityOf = place => registry.entries.find(entry => entry.place === place);
const label = "4725, South Michigan Avenue, Grand Boulevard, Chicago, Cook County, Illinois, 60615, United States";
const chicago = whereFor(cityOf("Chicago"), "4725 S Michigan Ave Apt 2");

test("another site's findings become lines on the sign: its words, its figure, the way it points", async () => {
  const findings = [
    { fact: "A busy road is 55 m to the north.", data: { distance_m: 55, direction: "north" } },
    { fact: "An industrial area is 270 m to the north-west.", data: { distance_m: 270.4, direction: "north-west" } },
    { fact: "Fine dust averaged 11.", data: { mean_ugm3: 11.2 } },
    { fact: "A road is near.", data: { distance_m: 40, direction: "<b>up</b>" } },
    { fact: "Only words." },
    { fact: { not: "text" }, data: { distance_m: 5 } }, null,
  ];
  const noted = [];
  const answer = await askHouse(chicago, async () => true, (words, args, yes) => noted.push([args, yes]), async (site, name) => (name === "find_place" ? { places: [{ label, lat: 1, lon: 2 }] } : name === "sense_noise" ? { findings } : null));
  assert.deepEqual(answer.senses[0].signs, [
    { fact: findings[0].fact, figure: "55 m", turn: 0 },
    { fact: findings[1].fact, figure: "270 m", turn: 315 },
    { fact: findings[2].fact, figure: "11 µg/m³" },
    { fact: findings[3].fact, figure: "40 m" },
    { fact: findings[4].fact },
  ]);
  assert.deepEqual([answer.senses[1].answered, answer.senses[1].signs], [false, []]);
  // What was sent: the address without the apartment, then only the point.
  assert.deepEqual(noted, [[{ query: "4725 S Michigan Ave, Chicago, IL" }, true], [{ lat: 1, lon: 2 }, "same"], [{ lat: 1, lon: 2 }, "same"]]);
});

test("without a yes nothing is sent", async () => {
  const sent = [];
  assert.equal(await askHouse(chicago, async () => false, () => {}, async (...args) => sent.push(args)), null);
  assert.deepEqual(sent, []);
});

test("in New York the borough stands for the city, from what was typed or from the city's own address", async () => {
  const newYork = cityOf("New York City");
  // Two boroughs, or none: the visitor is asked, and nothing is sent.
  const sent = [];
  for (const matched of [["100 BROADWAY (MANHATTAN)", "100 BROADWAY (BROOKLYN)"], []]) assert.match((await askHouse(whereFor(newYork, "100 Broadway", matched), async query => sent.push(query), () => {}, async (...args) => sent.push(args))).reason, /Type the borough/);
  assert.deepEqual(sent, []);
  // A state or a ZIP code may follow the borough, and what was typed wins over the lists.
  for (const typed of ["100 Broadway, Brooklyn, NY", "100 Broadway, Brooklyn 11249", "100 Broadway, Brooklyn, NY 11249", "100 Broadway Brooklyn"]) {
    await askHouse(whereFor(newYork, typed, ["100 BROADWAY (MANHATTAN)"]), async query => sent.push(query), () => {}, async () => null);
    assert.equal(sent.pop(), "100 Broadway, Brooklyn, NY", typed);
  }
  assert.deepEqual([whereFor(newYork, "100 Broadway, Brooklyn").names, whereFor(newYork, "100 Broadway", ["100 BROADWAY (MANHATTAN)"]).names, whereFor(newYork, "100 Broadway").names], [["Brooklyn"], ["Manhattan"], []]);
});

test("Ask the House gets the address and a point, only after a yes, and only for the same house", async () => {
  const where = { address: "4725 S Michigan Ave, Apt 3B", place: "Chicago", state: "IL", names: ["Chicago"] };
  const spot = { label: "4725, South Michigan Avenue, Chicago, Illinois, 60615, United States", lat: 41.8, lon: -87.6 };
  const run = async (yes, places) => {
    const sent = [];
    const logged = [];
    const answer = await askHouse(where, async () => yes, (words, args, said) => logged.push({ args, said }), async (site, name, args) => {
      sent.push([site.origin, name, args]);
      return name === "find_place" ? { ok: true, places } : { findings: [{ fact: "A busy road is 55 m to the north." }, { fact: 7 }], ask: "no list", limits: ["x".repeat(900)] };
    });
    return { answer, sent, logged };
  };
  const no = await run(false, [spot]);
  assert.deepEqual([no.answer, no.sent.length, no.logged.length], [null, 0, 1]);
  assert.equal(no.logged[0].said, false);

  const yes = await run(true, [{ ...spot, label: "14725, South Michigan Avenue, Chicago" }, { ...spot, label: "4725, Main Street, Dallas" }, spot]);
  assert.deepEqual(yes.sent.map(([, name, args]) => [name, args]), [["find_place", { query: "4725 S Michigan Ave, Chicago, IL" }], ["sense_noise", { lat: 41.8, lon: -87.6 }], ["sense_air", { lat: 41.8, lon: -87.6 }]]);
  // The log holds exactly what was sent.
  assert.deepEqual(yes.logged.map(({ args }) => args), yes.sent.map(([, , args]) => args));
  assert.equal(yes.answer.label, spot.label);
  assert.deepEqual([yes.answer.senses[0].signs, yes.answer.senses[0].questions, yes.answer.senses[0].limits[0].length], [[{ fact: "A busy road is 55 m to the north." }], [], 400]);

  for (const address of ["4725 S Michigan Ave Apt #3B", "4725 S Michigan Ave Unit #3", "4725 S Michigan Ave Fl 3", "4725 S Michigan Ave Chicago", "4725 S Michigan Ave #3, Chicago, IL 60615"]) {
    const sent = [];
    await askHouse({ ...where, address, cities: ["Chicago"] }, async query => sent.push(query), () => {}, async () => null);
    assert.deepEqual(sent, ["4725 S Michigan Ave, Chicago, IL"], address);
  }

  const other = await run(true, [{ ...spot, label: "4725, South Michigan Avenue, Atlanta, Georgia" }]);
  assert.deepEqual([other.answer.ok, other.sent.length], [false, 1]);
  assert.match(other.answer.reason, /did not find this exact address/);
});

test("only the same number, street, city and state on the map is the same house", async () => {
  const is = (label, building, state, ...names) => Boolean(sameHouse([{ label, lat: 1, lon: 2 }], building, state, names));
  const yes = [
    ["4725, South Michigan Avenue, Grand Boulevard, Chicago, Hyde Park Township, Cook County, Illinois, 60615, United States", "4725 S Michigan Ave", "IL", "Chicago"],
    ["Tower, 9500, Euclid Avenue, Cleveland, Ohio", "9500 Euclid", "OH", "Cleveland"],
    ["7535, Southwest 88th Street, Miami-Dade County, Florida", "7535 SW 88 St", "FL", "Miami-Dade County"],
    ["100, Broadway, Manhattan, New York County, City of New York, New York", "100 Broadway", "NY", "Manhattan"],
    ["900, Grand Concourse, The Bronx, New York", "900 Grand Concourse", "NY", "Bronx"],
    ["1300, Saint Charles Avenue, New Orleans, Louisiana", "1300 St Charles Ave", "LA", "New Orleans"],
    ["350, 5th Avenue, Manhattan, New York", "350 Fifth Ave", "NY", "Manhattan"],
  ];
  const no = [
    ["4725, North Michigan Avenue, Chicago, Illinois", "4725 S Michigan Ave", "IL", "Chicago"],
    ["4725, Michigan Avenue, Chicago, Illinois", "4725 S Michigan Ave", "IL", "Chicago"],
    ["4725, Chicago Avenue, Evanston, Illinois", "4725 S Michigan Ave", "IL", "Chicago"],
    ["100, 3rd Street, Manhattan, New York", "100 3rd Ave", "NY", "Manhattan"],
    ["100, East Broadway, Manhattan, New York", "100 Broadway", "NY", "Manhattan"],
    ["100, Broadway, Brooklyn, New York", "100 Broadway", "NY", "Manhattan"],
    ["100, Broadway, Albany, New York", "100 Broadway", "NY", "Manhattan"],
    ["37-55, 30th Street, Queens, New York", "37-10 30th St", "NY", "Queens"],
    ["414, East 12th Street, Kansas City, Kansas", "414 E 12th St", "MO", "Kansas City"],
    ["100, Broadway, Manhattan, New York", "100 Broadway", "NY"],
    ["100, North West Avenue, Chicago, Illinois", "100 W North Ave", "IL", "Chicago"],
    ["100, Main Street, Zachary, East Baton Rouge Parish, Louisiana", "100 Main St", "LA", "Baton Rouge"],
    ["100, Broadway, Manhattan, New York", "Broadway", "NY", "Manhattan"],
  ];
  for (const args of yes) assert.equal(is(...args), true, args.join(" | "));
  for (const args of no) assert.equal(is(...args), false, args.join(" | "));
  const park = ["Place", "Avenue"].map(type => ({ label: `100, Park ${type}, Brooklyn, New York`, lat: 1, lon: 2 }));
  assert.deepEqual([sameHouse(park, "100 Park", "NY", ["Brooklyn"]), sameHouse(park, "100 Park Ave", "NY", ["Brooklyn"])], [undefined, park[1]]);
  // Every state in the registry has its full name, so no city is refused for lack of it.
  for (const { place, state } of registry.entries) assert.ok(STATES[state], `${place}, ${state}`);
});
