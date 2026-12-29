import assert from "node:assert/strict";
import test from "node:test";
import registry from "../data/registry.json" with { type: "json" };
import { askHouse, whereFor } from "../js/house.js";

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
