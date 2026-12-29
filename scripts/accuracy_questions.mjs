// The questions for scripts/accuracy_test.mjs. The answers were found by hand on Dec 28, 2026, before
// the first run: from the portals and the public catalog, not from this site's code or registry.
//
// Do not swap out a question because it fails. Report the miss and fix its cause.
// One correction since: the hand count for 121 N LaSalle missed five records in lower case.

// where: a filter written by hand for this address. The test sends it to the portal itself and
// compares the counts, because live records change every day. Large or public buildings only, never one home.
export const ADDRESS_QUESTIONS = [
  { ask: "How many open building violations are there at 20 North Wacker Drive in Chicago?", place: "Chicago", topic: "violations", address: "20 North Wacker Drive", portal: "data.cityofchicago.org", id: "22u3-xenr", status: "violation_status", where: "address like '20 N% WACKER%'" },
  { ask: "Any building permits for 600 E Grand Ave, Chicago, IL 60611?", place: "Chicago", topic: "permits", address: "600 E Grand Ave, Chicago, IL 60611", portal: "data.cityofchicago.org", id: "ydr8-5enu", status: "permit_status", where: "street_number = '600' and street_direction = 'E' and street_name like 'GRAND%'" },
  { ask: "did 1060 w addison st chicago pass its last food inspection", place: "chicago", topic: "food_inspections", address: "1060 w addison st", portal: "data.cityofchicago.org", id: "4ijn-s7e5", status: "results", where: "address like '1060 W% ADDISON%'" },
  { ask: "What has been reported to 311 at 121 N LaSalle Street, Chicago?", place: "Chicago", topic: "service_requests", address: "121 N LaSalle Street", portal: "data.cityofchicago.org", id: "v6vf-nfxy", status: "status", where: "upper(street_address) like '121 N LASALLE%' or upper(street_address) like '121 N LA SALLE%'" },
  { ask: "I'm looking at an apartment at 1520 Sedgwick Avenue in the Bronx. Does the building have housing violations?", place: "the Bronx", topic: "violations", address: "1520 Sedgwick Avenue", area: "Bronx", portal: "data.cityofnewyork.us", id: "wvxf-dwi5", status: "violationstatus", where: "housenumber = '1520' and streetname like 'SEDGWICK%' and boro = 'BRONX'" },
  { ask: "What construction permits does 620 Atlantic Ave in Brooklyn have?", place: "Brooklyn", topic: "permits", address: "620 Atlantic Ave", area: "Brooklyn", portal: "data.cityofnewyork.us", id: "rbx6-tga4", status: "permit_status", where: "house_no = '620' and upper(street_name) like 'ATLANTIC%' and upper(borough) = 'BROOKLYN'" },
  { ask: "Has the restaurant at 205 E Houston St in Manhattan had any health violations?", place: "Manhattan", topic: "food_inspections", address: "205 E Houston St", area: "Manhattan", portal: "data.cityofnewyork.us", id: "43nn-pn8j", status: "grade", where: "building = '205' and street like 'E% HOUSTON%' and boro = 'Manhattan'" },
  { ask: "What do people complain about at 200 Eastern Parkway, Brooklyn?", place: "New York", topic: "service_requests", address: "200 Eastern Parkway, Brooklyn", area: "Brooklyn", portal: "data.cityofnewyork.us", id: "erm2-nwe9", status: "status", where: "incident_address like '200 EASTERN P%' and borough = 'BROOKLYN'" },
  { ask: "Does 6801 Hollywood Blvd in Los Angeles have an open code enforcement case?", place: "Los Angeles", topic: "violations", address: "6801 Hollywood Blvd", portal: "data.lacity.org", id: "u82d-eh7z", status: "stat", where: "stno = '6801' and stname like 'HOLLYWOOD%'" },
  { ask: "Show me building permits at 1111 S Figueroa St, LA", place: "LA", topic: "permits", address: "1111 S Figueroa St", portal: "data.lacity.org", id: "pi9x-tg5x", status: "status_desc", where: "primary_address like '1111 S% FIGUEROA%'" },
  { ask: "What permits were issued for the Space Needle at 400 Broad St, Seattle?", place: "Seattle", topic: "permits", address: "400 Broad St", portal: "cos-data.seattle.gov", id: "76t5-zqzr", status: "statuscurrent", where: "upper(originaladdress1) like '400 BROAD ST%'" },
  { ask: "Which 311 requests are open at 1515 Young St in Dallas?", place: "Dallas", topic: "service_requests", address: "1515 Young St", portal: "www.dallasopendata.com", id: "d7e7-envw", status: "status", where: "upper(address) like '1515 YOUNG ST%'" },
  { ask: "building permits at 500 East Cesar Chavez Street Austin Texas", place: "Austin Texas", topic: "permits", address: "500 East Cesar Chavez Street", portal: "datahub.austintexas.gov", id: "3syk-w9eu", status: "status_current", where: "upper(original_address1) like '500 E% CESAR CHAVEZ%'" },
  { ask: "How did the restaurants at 3600 Presidential Blvd in Austin do on their inspections?", place: "Austin", topic: "food_inspections", address: "3600 Presidential Blvd", portal: "datahub.austintexas.gov", id: "ecmv-9xxi", status: "inspectionscorecategory", where: "upper(address) like '3600 PRESIDENTIAL%'" },
  { ask: "What did people report to 311 at 30 W Pershing Rd, Kansas City, Missouri?", place: "Kansas City, Missouri", topic: "service_requests", address: "30 W Pershing Rd", portal: "data.kcmo.org", id: "d4px-6rwg", status: "current_status", where: "upper(incident_address) like '30 W% PERSHING%'" },
  { ask: "Is there a code enforcement case at 441 Vine Street, Cincinnati?", place: "Cincinnati", topic: "violations", address: "441 Vine Street", portal: "data.cincinnati-oh.gov", id: "cncm-znd6", status: "status_class", where: "upper(full_address) like '441 VINE ST%'" },
  { ask: "What work was permitted at 525 Vine St in Cincinnati, Ohio?", place: "Cincinnati, Ohio", topic: "permits", address: "525 Vine St", portal: "data.cincinnati-oh.gov", id: "uhjb-xac9", status: "statuscurrentmapped", where: "upper(originaladdress1) like '525 VINE ST%'" },
  { ask: "Permits for the convention center at 900 Convention Center Blvd, New Orleans", place: "New Orleans", topic: "permits", address: "900 Convention Center Blvd", portal: "data.nola.gov", id: "72f9-bi28", status: "statuscurrentmapped", where: "upper(originaladdress1) like '900 CONVENTION CENTER%'" },
  { ask: "Are there food safety problems at 275 S River Rd in Baton Rouge?", place: "Baton Rouge", topic: "food_inspections", address: "275 S River Rd", portal: "data.brla.gov", id: "ux2t-b9wr", status: null, where: "upper(address_full_core) like '275 S% RIVER%'" },
  { ask: "What 311 requests came from 7711 Goodwood Blvd, Baton Rouge?", place: "Baton Rouge", topic: "service_requests", address: "7711 Goodwood Blvd", portal: "data.brla.gov", id: "7ixm-mnvx", status: "statusdesc", where: "upper(streetaddress) like '7711 GOODWOOD%'" },
];

// keywords: the visitor's own words, not the dataset's title. right: every dataset that answers it.
export const DISCOVERY_QUESTIONS = [
  { ask: "Which buildings in Austin have code violations?", place: "Austin", topic: "violations", portal: "datahub.austintexas.gov", right: ["6wtj-zbtb"] },
  { ask: "Where are the code violations in New Orleans?", place: "New Orleans", topic: "violations", portal: "data.nola.gov", right: ["3ehi-je3s"] },
  { ask: "What code violations has Seattle recorded?", place: "Seattle", topic: "violations", portal: "cos-data.seattle.gov", right: ["ez4a-iug7"] },
  { ask: "What do people ask 311 for in Somerville, Massachusetts?", place: "Somerville, Massachusetts", topic: "service_requests", portal: "data.somervillema.gov", right: ["4pyi-uqq6"] },
  { ask: "Which 311 requests did Oakland get?", place: "Oakland", topic: "service_requests", portal: "data.oaklandca.gov", right: ["quth-gb8e"] },
  { ask: "How do restaurants in Cambridge, Massachusetts do on health inspections?", place: "Cambridge, Massachusetts", topic: "food_inspections", portal: "data.cambridgema.gov", right: ["ryb9-qzmw"] },
  { ask: "What crimes were reported in Chicago?", place: "Chicago", topic: "other", keywords: "crimes", portal: "data.cityofchicago.org", right: ["ijzp-q8t2", "x2n5-8w5q"] },
  { ask: "What crimes were reported to the police in Dallas?", place: "Dallas", topic: "other", keywords: "police crimes", portal: "www.dallasopendata.com", right: ["qv6i-rri7"] },
  { ask: "Where did New York City inspectors find rats?", place: "New York City", topic: "other", keywords: "rat inspections", portal: "data.cityofnewyork.us", right: ["p937-wjvj"] },
  { ask: "How many car crashes were there in New York City?", place: "New York City", topic: "other", keywords: "car crashes", portal: "data.cityofnewyork.us", right: ["h9gi-nx95"] },
  { ask: "How many parking tickets does Los Angeles write?", place: "Los Angeles", topic: "other", keywords: "parking tickets", portal: "data.lacity.org", right: ["4f5p-udkv"] },
  { ask: "How many dogs are in the Dallas animal shelter?", place: "Dallas", topic: "other", keywords: "animal shelter", portal: "www.dallasopendata.com", right: ["uyte-zi7f"] },
  { ask: "How many electric cars are there in Washington State?", place: "Washington State", topic: "other", keywords: "electric cars", portal: "data.wa.gov", right: ["f6w7-q2d2"] },
  { ask: "Where are the farmers markets in New York State?", place: "New York State", topic: "other", keywords: "farmers markets", portal: "data.ny.gov", right: ["qq4h-8p86"] },
  { ask: "What did homes sell for in Connecticut?", place: "Connecticut", topic: "other", keywords: "home sales", portal: "data.ct.gov", right: ["5mzw-sjtu"] },
];

// No current dataset exists for these. why: what the hand check found.
export const ABSTAIN_QUESTIONS = [
  { ask: "Which buildings in Dallas have code violations?", place: "Dallas", topic: "violations", why: "the newest list of code violations stopped on 2021-07-08" },
  { ask: "What 311 requests did Montgomery County, Maryland get?", place: "Montgomery County, Maryland", topic: "service_requests", why: "the portal has no 311 dataset; a search returns housing violations" },
  { ask: "What building permits did San Francisco issue?", place: "San Francisco", topic: "permits", why: "the catalog holds four San Francisco datasets, none about permits" },
  { ask: "Which restaurants in Boston failed a food inspection?", place: "Boston", topic: "food_inspections", why: "Boston is not in the catalog" },
  { ask: "Which buildings in Detroit have code violations?", place: "Detroit", topic: "violations", why: "Detroit has no approved list of violations, and its portal is not in the catalog" },
  { ask: "How many parking tickets does San Diego write?", place: "San Diego", topic: "other", keywords: "parking tickets", why: "San Diego is not in the catalog" },
];

// Written after the questions above had led to fixes, and before their own first run. They then led to
// a fix too, so no question here is unseen any more. The first runs are the honest measure of a new
// question: 10 of 15 above and 8 of 12 here.
export const NEW_DISCOVERY_QUESTIONS = [
  { ask: "Which buildings in Orlando have code violations?", place: "Orlando", topic: "violations", portal: "data.cityoforlando.net", right: ["k6e8-nw6w"] },
  { ask: "Where are the code violations in Mesa, Arizona?", place: "Mesa, Arizona", topic: "violations", portal: "citydata.mesaaz.gov", right: ["hgf6-yenu"] },
  { ask: "What building permits did Norfolk issue?", place: "Norfolk", topic: "permits", portal: "data.norfolk.gov", right: ["fahm-yuh4", "bnrb-u445"] },
  { ask: "What building permits did Mesa issue?", place: "Mesa", topic: "permits", portal: "citydata.mesaaz.gov", right: ["dzpk-hxfb"] },
  { ask: "How do restaurants in King County do on inspections?", place: "King County", topic: "food_inspections", portal: "data.kingcounty.gov", right: ["r878-4sxa"] },
  { ask: "Which restaurants in Delaware failed an inspection?", place: "Delaware", topic: "food_inspections", portal: "data.delaware.gov", right: ["384s-wygj"] },
  { ask: "What do people report to 311 in Honolulu?", place: "Honolulu", topic: "service_requests", portal: "data.honolulu.gov", right: ["jdy7-ftwe"] },
  { ask: "What 311 requests did Prince George's County get?", place: "Prince George's County", topic: "service_requests", portal: "data.princegeorgescountymd.gov", right: ["2ywx-ipcd", "8nyi-qgn7"] },
  { ask: "What crimes were reported in Gainesville?", place: "Gainesville", topic: "other", keywords: "crimes", portal: "data.cityofgainesville.org", right: ["gvua-xt9q"] },
  { ask: "What crimes were reported in Kansas City?", place: "Kansas City", topic: "other", keywords: "crimes", portal: "data.kcmo.org", right: ["f7wj-ckmw"] },
  { ask: "How many people ride bikes in Somerville?", place: "Somerville", topic: "other", keywords: "bike counts", portal: "data.somervillema.gov", right: ["qu9x-4xq5"] },
  { ask: "Was my car towed in Chicago?", place: "Chicago", topic: "other", keywords: "towed cars", portal: "data.cityofchicago.org", right: ["ygr5-vcbg"] },
];

export const NEW_ABSTAIN_QUESTIONS = [
  { ask: "What 311 requests did Gainesville get?", place: "Gainesville", topic: "service_requests", why: "its 311 list stopped on 2023-07-12" },
  { ask: "Which buildings in Gainesville have code violations?", place: "Gainesville", topic: "violations", why: "its list of code violations stopped on 2023-07-18" },
  { ask: "What building permits did Oakland issue?", place: "Oakland", topic: "permits", why: "the portal has no permit list" },
  { ask: "Which buildings in Buffalo have code violations?", place: "Buffalo", topic: "violations", why: "a search of the portal finds nothing" },
];
