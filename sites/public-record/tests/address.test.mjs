// Run: node --test sites/public-record/tests/
import assert from "node:assert/strict";
import test from "node:test";
import { addressFilter, matchedFilter, parseAddress, pickMatches, typedArea } from "../js/address.js";

const single = { address_mode: "single", address: "address" };
const parts = (text, cities) => { const a = parseAddress(text, cities); return a && [a.house, a.direction, a.name, a.type].join("|"); };

test("reads typed addresses", () => {
  assert.equal(parts("4725 S Michigan Ave, Chicago, IL 60653"), "4725|S|MICHIGAN|AVE");
  assert.equal(parts("4725 south michigan avenue apt 2"), "4725|S|MICHIGAN|AVE");
  assert.equal(parts("350 Fifth Avenue"), "350||5|AVE");
  assert.equal(parts("350 5th Ave."), "350||5|AVE");
  assert.equal(parts("100 Broadway #4"), "100||BROADWAY|");
  assert.equal(parts("30-30 Thomson Ave"), "30-30||THOMSON|AVE");
});

test("keeps street names that look like a type or a direction", () => {
  assert.equal(parts("222 St Louis St"), "222||ST LOUIS|ST");
  assert.equal(parts("100 South St"), "100||SOUTH|ST");
  assert.equal(parts("12 Court St"), "12||CT|ST");
  assert.match(addressFilter(single, parseAddress("12 Court St")), /like '%COURT%'/);
  assert.equal(parts("701 5th Ave N"), "701|N|5|AVE");
});

test("reads the forms datasets use", () => {
  assert.equal(parts("777 L'AUBERGE AVE \nBATON ROUGE , LA 70820"), "777||LAUBERGE|AVE");
  assert.equal(parts("414 E 12th St FL 1 Kansas City 64106"), "414|E|12|ST");
  assert.equal(parts("4800 N Broadway Kansas City 64118", ["Kansas City"]), "4800|N|BROADWAY|");
  assert.equal(parts("3400 Comsouth Dr Unit 118 Austin, TX 78744-1324"), "3400||COMSOUTH|DR");
  assert.equal(parts("100 Austin St", ["Austin"]), "100||AUSTIN|ST");
});

test("refuses text without a house number and street", () => {
  for (const text of ["", null, "Stage 1 check", "Michigan Ave", "4725"]) assert.equal(parseAddress(text), null);
});

test("a filter cannot be broken by quotes or wildcards", () => {
  const filter = addressFilter(single, parseAddress("1 O'Hare%_') OR 1=1 --"));
  assert.equal(filter.replace(/'[^']*'/g, "?"), "starts_with(address, ?) AND upper(address) like ?");
  assert.ok(filter.match(/'[^']*'/g).every(literal => !literal.includes("_")));
});

test("a spelled-out number finds both forms", () => {
  assert.match(addressFilter(single, parseAddress("350 5th Ave")), /like '%5%' OR upper\(address\) like '%FIFTH%'/);
});

test("an apostrophe in a street name still finds the street", () => {
  const typed = parseAddress("777 L'Auberge Ave");
  assert.match(addressFilter(single, typed), /like '%L%AUBERGE%'/);
  assert.equal(pickMatches(single, typed, [{ address: "777 L'AUBERGE AVE \nBATON ROUGE , LA 70820" }]).kind, "exact");
});

test("Saint and St are one street name", () => {
  const typed = parseAddress("222 St Louis St");
  assert.match(addressFilter(single, typed), /like '%LOUIS%'/);
  const rows = ["222 ST LOUIS ST", "222 SAINT LOUIS ST", "222 ST. LOUIS STREET", "222 LOUIS ST"].map(address => ({ address }));
  assert.equal(pickMatches(single, typed, rows).rows.length, 3);
});

test("LaSalle and La Salle are one street name", () => {
  const rows = ["121 N LASALLE ST", "121 N LA SALLE ST", "121 N La Salle ST", "121 N SALLE ST", "121 S LA SALLE ST"].map(address => ({ address }));
  for (const text of ["121 N LaSalle Street", "121 N La Salle St"]) {
    const typed = parseAddress(text);
    assert.match(addressFilter(single, typed), /like '%LA%SALLE%'/, text);
    assert.deepEqual(pickMatches(single, typed, rows).rows, rows.slice(0, 3), text);
  }
  // Digits stay apart: Highway 1 0 is not Highway 10.
  assert.equal(pickMatches(single, parseAddress("5 1 0 Main Rd"), [{ address: "5 10 MAIN RD" }]).kind, "none");
});

test("Parkhill and Park Hill are one street name", () => {
  const rows = ["140 PARK HILL AVENUE", "140 PARKHILL AVENUE", "140 PARK AVENUE", "140 HILL AVENUE"].map(address => ({ address }));
  for (const text of ["140 Parkhill Avenue", "140 Park Hill Ave"]) {
    const typed = parseAddress(text);
    assert.match(addressFilter(single, typed), /like '%PARK%HILL%'/, text);
    assert.deepEqual(pickMatches(single, typed, rows).rows, rows.slice(0, 2), text);
  }
  assert.match(addressFilter(single, parseAddress("100 Lakeview Ave")), /like '%LA%KE%VIEW%'/);
  assert.match(addressFilter(single, parseAddress("100 McElwood Ave")), /like '%MC%EL%WOOD%'/);
  assert.match(addressFilter(single, parseAddress("100 Hill St")), /like '%HILL%'/);
});

test("drops neighbors and other streets", () => {
  const rows = ["701 5TH AVE", "701 5th AVE", "701 5TH AVE N", "701 N 145TH ST", "701 15TH AVE"].map(address => ({ address }));
  const found = pickMatches(single, parseAddress("701 5th Ave"), rows);
  assert.equal(found.kind, "exact");
  assert.deepEqual(found.rows.map(row => row.address), ["701 5TH AVE", "701 5th AVE"]);
});

test("a missing direction or type is a close match, a different one is no match", () => {
  const rows = [{ address: "4725 S MICHIGAN AVE" }];
  assert.equal(pickMatches(single, parseAddress("4725 Michigan"), rows).kind, "close");
  assert.equal(pickMatches(single, parseAddress("4725 N Michigan Ave"), rows).kind, "none");
});

test("the final filter names each matched string, with its area", () => {
  const split = { address_mode: "split", house_number: "h", street_name: "s", area: "boro" };
  assert.equal(matchedFilter(split, [{ h: "1", s: "O'NEIL ST", boro: "QUEENS" }, { h: "1", s: "O'NEIL ST" }]),
    "(h = '1' AND s = 'O''NEIL ST' AND boro = 'QUEENS') OR (h = '1' AND s = 'O''NEIL ST' AND boro IS NULL)");
});

test("a numbered road keeps its number, and a unit does not join the name", () => {
  assert.equal(parts("8000 US Highway 290"), "8000||US 290|HWY");
  assert.equal(parts("100 County Road 12"), "100||COUNTY 12|RD");
  assert.equal(parts("200 N Spring St 395"), "200|N|SPRING|ST");
  const rows = [{ address: "8000 US HIGHWAY 183" }, { address: "8000 US HWY 290" }];
  assert.deepEqual(pickMatches(single, parseAddress("8000 US Highway 290"), rows).rows, [rows[1]]);
});

test("a street named by its type matches both spellings", () => {
  const rows = [{ address: "10 AVENUE B" }, { address: "10 AVE B" }, { address: "10 AVENUE C" }];
  assert.equal(pickMatches(single, parseAddress("10 Ave B"), rows).rows.length, 2);
  assert.match(addressFilter(single, parseAddress("10 Ave B")), /like '%AV%B%'/);
});

test("a close match never adds different streets together", () => {
  const rows = ["100 N STATE ST", "100 S STATE ST", "100 STATE"].map(address => ({ address }));
  const found = pickMatches(single, parseAddress("100 State St"), rows);
  assert.equal(found.kind, "several");
  assert.deepEqual(found.rows, []);
  assert.deepEqual(found.choices, ["100 N STATE ST", "100 S STATE ST", "100 STATE"]);
  assert.equal(pickMatches(single, parseAddress("100 State St"), rows.slice(1)).kind, "close");
});

test("choices are the dataset's own words, so typing one back finds it", () => {
  const rows = ["777 N O'NEIL ST", "777 S O'NEIL ST APT 4", "777 S O'NEIL ST"].map(address => ({ address }));
  const { choices } = pickMatches(single, parseAddress("777 O'Neil St"), rows);
  assert.deepEqual(choices, ["777 N O'NEIL ST", "777 S O'NEIL ST"]);
  for (const choice of choices) assert.equal(pickMatches(single, parseAddress(choice), rows).kind, "exact");
});

test("different roads with nearly the same words stay apart", () => {
  const kind = (typed, held) => pickMatches(single, parseAddress(typed), [{ address: held }]).kind;
  assert.equal(kind("100 Park Place Dr", "100 PARK PL"), "none");
  assert.equal(kind("100 Park Place Dr", "100 PARK PL DR"), "exact");
  assert.equal(kind("8000 US Highway 290 E", "8000 US HIGHWAY 290 W"), "none");
  assert.equal(kind("8000 US Highway 290 E", "8000 E US HWY 290"), "exact");
  assert.equal(kind("100 Farm to Market Road 1826", "100 FARM TO MARKET ROAD 969"), "none");
});

test("many spellings make one short list", () => {
  assert.equal(matchedFilter(single, [{ address: "1 A ST" }, { address: "1 O'NEIL" }]), "address in ('1 A ST', '1 O''NEIL')");
});

test("reads the borough at the end of an address", () => {
  const known = ["Manhattan", "Brooklyn", "Queens"];
  for (const text of ["100 Broadway, Queens", "100 Broadway Queens NY 11249", "100 Broadway,Queens, NY", "100 Broadway, Queens, New York", "100 Broadway, Queens, New York 11249", "100 Broadway, Queens, NY, USA"]) assert.equal(typedArea(text, known), "QUEENS", text);
  for (const text of ["100 Broadway", "10 Manhattan Ave", "100 Broadway, New York, NY 10005"]) assert.equal(typedArea(text, known), "", text);
});

test("a match that adds a direction says so", () => {
  const roles = { address_mode: "single", address: "a" };
  const pick = (typed, listed) => pickMatches(roles, parseAddress(typed), [{ a: listed }]);
  assert.deepEqual([pick("120 Broadway", "120 WEST BROADWAY").kind, pick("120 Broadway", "120 WEST BROADWAY").added], ["close", true]);
  assert.deepEqual([pick("120 W Broadway", "120 BROADWAY").kind, pick("120 W Broadway", "120 BROADWAY").added], ["close", false]);
  assert.equal(pick("120 Broadway", "120 BROADWAY").kind, "exact");
});
