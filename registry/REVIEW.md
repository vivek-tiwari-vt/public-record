# Registry review

Made by `node scripts/verify_registry.mjs --review` on 2026-12-29 05:15 UTC. Rows show only the columns in the entry's roles.

## New York City: violations

[Housing Maintenance Code Violations](https://data.cityofnewyork.us/d/wvxf-dwi5), Department of Housing Preservation and Development (HPD). Updated 2026-12-28. Verified.

- Roles (split): house_number = `housenumber`, street_name = `streetname`, area = `boro`, date = `inspectiondate`, status = `violationstatus`, record_id = `violationid`, description = `novdescription`
- One row is one violation.
- Means open: Open
- Test "100 Broadway, Brooklyn": pass. exact match, 51 rows, open 1. Matched: 100 BROADWAY (BROOKLYN) (51)

| inspectiondate | violationstatus | violationid | novdescription | housenumber | streetname | boro |
|---|---|---|---|---|---|---|
| 2026-10-20T00:00:00.000 | Open | 19313427 | § 27-2045(B)(1)(A) HMC, § 12-01, § 12-03 RCNY REPAIR, REPLACE OR PROVI | 100 | BROADWAY | BROOKLYN |
| 2025-10-08T00:00:00.000 | Close | 18282102 | § 27-2005, 27-2007, 27-2041.1 HMC, §238, § 309; § 107 (2) ( C) MDL AND | 100 | BROADWAY | BROOKLYN |
| 2025-09-27T00:00:00.000 | Close | 18257018 | § 27-2005 ADM CODE PROPERLY SECURE THE LOOSE KNOB AT DOOR IN THE ENTRA | 100 | BROADWAY | BROOKLYN |

## New York City: permits

[DOB NOW: Build – Approved Permits](https://data.cityofnewyork.us/d/rbx6-tga4), Department of Buildings (DOB). Updated 2026-12-28. Verified.

- Roles (split): house_number = `house_no`, street_name = `street_name`, area = `borough`, date = `issued_date`, status = `permit_status`, record_id = `work_permit`, description = `work_type`
- One row is one permit or renewal. A renewal repeats the permit number.
- Means open: Permit Issued
- Note: Replaces the seed's ipu4-2q9a, whose issue date is text that cannot be sorted. Older permits are only in ipu4-2q9a.
- Visitors are told: The city keeps older permits in a different list, so they are missing here.
- Test "350 5 Avenue, Manhattan": pass. exact match, 645 rows, open 104. Matched: 350 FIFTH AVENUE (Manhattan) (622); 350 5 AVENUE (Manhattan) (23)

| issued_date | permit_status | work_permit | work_type | house_no | street_name | borough |
|---|---|---|---|---|---|---|
| 2026-12-24T00:00:00.000 | Permit Issued | M01487868-I1-GC | General Construction | 350 | FIFTH AVENUE | Manhattan |
| 2026-12-24T00:00:00.000 | Permit Issued | M01486184-I1-GC | General Construction | 350 | FIFTH AVENUE | Manhattan |
| 2026-12-24T00:00:00.000 | Permit Issued | M01487872-I1-MS | Mechanical Systems | 350 | FIFTH AVENUE | Manhattan |

## New York City: food_inspections

[DOHMH New York City Restaurant Inspection Results](https://data.cityofnewyork.us/d/43nn-pn8j), Department of Health and Mental Hygiene (DOHMH). Updated 2026-12-28. Verified.

- Roles (split): house_number = `building`, street_name = `street`, area = `boro`, business = `dba`, date = `inspection_date`, status = `grade`, record_id = none, description = `violation_description`
- One row is one violation found at an inspection.
- Means open: not counted
- Note: The date 1900-01-01 means not inspected yet. The dataset has no inspection number.
- Visitors are told: A date of 1900-01-01 means the place has not been inspected yet.
- Test "200 Broadway, Manhattan": pass. exact match, 66 rows, open not counted. Matched: 200 BROADWAY (Manhattan) (66)

| inspection_date | grade | violation_description | dba | building | street | boro |
|---|---|---|---|---|---|---|
| 2026-11-27T00:00:00.000 | N | Sanitized equipment or utensil, including in-use food dispensing utens | KRISPY KREME DOUGHNUTS | 200 | BROADWAY | Manhattan |
| 2026-11-27T00:00:00.000 | N | Cold TCS food item held above 41 °F; smoked or processed fish held abo | KRISPY KREME DOUGHNUTS | 200 | BROADWAY | Manhattan |
| 2026-11-27T00:00:00.000 | N | Pesticide not properly labeled or used by unlicensed individual. Pesti | KRISPY KREME DOUGHNUTS | 200 | BROADWAY | Manhattan |

## New York City: service_requests

[311 Service Requests from 2020 to Present](https://data.cityofnewyork.us/d/erm2-nwe9), 311. Updated 2026-12-29. Verified.

- Roles (single): address = `incident_address`, area = `borough`, date = `created_date`, status = `status`, record_id = `unique_key`, description = `complaint_type`
- One row is one service request.
- Means open: Open, In Progress, Assigned, Pending, Started
- Test "100 Broadway, Manhattan": pass. exact match, 136 rows, open 0. Matched: 100 BROADWAY (MANHATTAN) (136)

| created_date | status | unique_key | complaint_type | incident_address | borough |
|---|---|---|---|---|---|
| 2026-12-27T12:54:31.000 | Closed | 71617833 | Vendor Enforcement | 100 BROADWAY | MANHATTAN |
| 2026-12-07T12:56:25.000 | Closed | 71393391 | Vendor Enforcement | 100 BROADWAY | MANHATTAN |
| 2026-10-25T11:29:15.000 | Closed | 70893852 | Vendor Enforcement | 100 BROADWAY | MANHATTAN |

## Chicago: violations

[Building Violations](https://data.cityofchicago.org/d/22u3-xenr), City of Chicago. Updated 2026-12-25. Verified.

- Roles (single): address = `address`, date = `violation_date`, status = `violation_status`, record_id = `id`, description = `violation_description`
- One row is one violation.
- Means open: OPEN
- Test "4725 S Michigan Ave": pass. exact match, 237 rows, open 168. Matched: 4725 S MICHIGAN AVE (237)

| violation_date | violation_status | id | violation_description | address |
|---|---|---|---|---|
| 2026-09-10T00:00:00.000 | OPEN | 7542530 | RESTORE EXIT AND EM | 4725 S MICHIGAN AVE |
| 2026-09-10T00:00:00.000 | OPEN | 7542536 | DEFECTIVE FIXTURES | 4725 S MICHIGAN AVE |
| 2026-09-10T00:00:00.000 | OPEN | 7542441 | SOIL/WASTE,VENT PIPE MATRL | 4725 S MICHIGAN AVE |

## Chicago: permits

[Building Permits](https://data.cityofchicago.org/d/ydr8-5enu), City of Chicago. Updated 2026-12-28. Verified.

- Roles (split): house_number = `street_number`, street_name = `street_name`, direction = `street_direction`, date = `issue_date`, status = `permit_status`, record_id = `permit_`, description = `permit_type`
- One row is one permit.
- Means open: ACTIVE, PHASED PERMITTING
- Note: Uses the permit type, because the free-text description can name tenants.
- Test "4725 S Michigan Ave": pass. exact match, 7 rows, open 2. Matched: 4725 S MICHIGAN AVE (7)

| issue_date | permit_status | permit_ | permit_type | street_number | street_direction | street_name |
|---|---|---|---|---|---|---|
| 2026-12-16T00:00:00.000 | ACTIVE | B200520559 | PERMIT – EXPRESS PERMIT PROGRAM | 4725 | S | MICHIGAN AVE |
| 2026-12-02T00:00:00.000 | ACTIVE | B200519835 | PERMIT – EXPRESS PERMIT PROGRAM | 4725 | S | MICHIGAN AVE |
| 2026-10-28T00:00:00.000 |  | 101090187 | PERMIT - ELEVATOR EQUIPMENT | 4725 | S | MICHIGAN AVE |

## Chicago: food_inspections

[Food Inspections](https://data.cityofchicago.org/d/4ijn-s7e5), City of Chicago. Updated 2026-12-25. Verified.

- Roles (single): address = `address`, business = `dba_name`, date = `inspection_date`, status = `results`, record_id = `inspection_id`, description = `violations`
- One row is one inspection.
- Means open: not counted
- Note: The test address is O'Hare airport.
- Test "11601 W Touhy Ave": pass. exact match, 4054 rows, open not counted. Matched: 11601 W TOUHY AVE (4045); 11601 W touhy AVE (7); 11601 W TOUHY AVE BLDG (1); 11601 W TOUHY AVE BLDG M10 (1)

| inspection_date | results | inspection_id | violations | dba_name | address |
|---|---|---|---|---|---|
| 2026-12-23T00:00:00.000 | Pass | 2648574 | 49. NON-FOOD/FOOD CONTACT SURFACES CLEAN - Comments: OBSERVED MINERAL  | STARBUCKS | 11601 W TOUHY AVE |
| 2026-12-23T00:00:00.000 | Pass | 2648561 | 49. NON-FOOD/FOOD CONTACT SURFACES CLEAN - Comments: OBSERVED CALCIUM  | HOST INTERNATIONAL INC | 11601 W TOUHY AVE |
| 2026-12-15T00:00:00.000 | Fail | 2648145 | 10. ADEQUATE HANDWASHING SINKS PROPERLY SUPPLIED AND ACCESSIBLE - Comm | CHICAGO NEIGHBORHOOD MARKET & GOODS | 11601 W TOUHY AVE |

## Chicago: service_requests

[311 Service Requests](https://data.cityofchicago.org/d/v6vf-nfxy), City of Chicago. Updated 2026-12-29. Verified.

- Roles (single): address = `street_address`, date = `created_date`, status = `status`, record_id = `sr_number`, description = `sr_type`
- One row is one service request.
- Means open: Open
- Test "4725 S Michigan Ave": pass. exact match, 94 rows, open 1. Matched: 4725 S MICHIGAN AVE (94)

| created_date | status | sr_number | sr_type | street_address |
|---|---|---|---|---|
| 2026-08-27T18:07:14.000 | Completed | SR26-01745310 | Buildings - Plumbing Violation | 4725 S MICHIGAN AVE |
| 2026-08-17T11:37:40.000 | Completed | SR26-01657297 | Building Violation | 4725 S MICHIGAN AVE |
| 2026-08-13T19:34:14.000 | Completed | SR26-01631817 | Buildings - Plumbing Violation | 4725 S MICHIGAN AVE |

## Los Angeles: violations

[Building and Safety - Code Enforcement Case - Open (N)](https://data.lacity.org/d/u82d-eh7z), TSB. Updated 2026-12-28. Verified.

- Roles (split): house_number = `stno`, street_name = `stname`, direction = `predir`, street_type = `suffix`, date = `adddttm`, status = `stat`, record_id = `apno`, description = `aptype`
- One row is one open case.
- Means open: O
- Note: Holds open cases only. Closed cases are in rken-a55j, so zero rows here does not mean a clean history.
- Visitors are told: This list holds open cases only, so closed cases are missing from it.
- Test "1600 N Vine St": pass. exact match, 6 rows, open 6. Matched: 1600 N VINE ST (6)

| adddttm | stat | apno | aptype | stno | predir | stname | suffix |
|---|---|---|---|---|---|---|---|
| 2016-08-18T00:00:00.000 | O | 733186 | BILLBOARDS | 1600 | N | VINE | ST |
| 2016-08-18T00:00:00.000 | O | 733187 | BILLBOARDS | 1600 | N | VINE | ST |
| 2016-08-18T00:00:00.000 | O | 733184 | BILLBOARDS | 1600 | N | VINE | ST |

## Los Angeles: permits

[Building and Safety - Building Permits Issued from 2020 to Present (N)](https://data.lacity.org/d/pi9x-tg5x), TSB. Updated 2026-12-28. Verified.

- Roles (single): address = `primary_address`, date = `issue_date`, status = `status_desc`, record_id = `permit_nbr`, description = `permit_type`
- One row is one permit.
- Means open: Issued, CofO in Progress, Not Ready for Inspection
- Note: Uses the permit type, because the free-text description (work_desc) can name people.
- Test "3800 S Vermont Ave": pass. exact match, 145 rows, open 13. Matched: 3800 S VERMONT AVE (145)

| issue_date | status_desc | permit_nbr | permit_type | primary_address |
|---|---|---|---|---|
| 2026-08-25T00:00:00.000 | Issued | 17010-20116-01465 | Nonbldg-New | 3800 S VERMONT AVE |
| 2026-08-04T00:00:00.000 | Issued | 17010-20118-01465 | Bldg-Alter/Repair | 3800 S VERMONT AVE |
| 2026-08-04T00:00:00.000 | Permit Finaled | 25016-20009-04130 | Bldg-Alter/Repair | 3800 S VERMONT AVE |

## Seattle: permits

[Building Permits](https://cos-data.seattle.gov/d/76t5-zqzr), City of Seattle. Updated 2026-12-29. Verified.

- Roles (single): address = `originaladdress1`, date = `issueddate`, status = `statuscurrent`, record_id = `permitnum`, description = `permittypedesc`
- One row is one permit.
- Means open: Issued, Phase Issued, Inspections Completed
- Note: Uses the permit type, because the free-text description can name tenants.
- Test "701 5th Ave": pass. exact match, 450 rows, open 5. Matched: 701 5TH AVE (443); 701 5th AVE (7)

| issueddate | statuscurrent | permitnum | permittypedesc | originaladdress1 |
|---|---|---|---|---|
| 2026-10-20T00:00:00.000 | Issued | 7164181-BK | Tenant Improvment | 701 5TH AVE |
| 2026-06-03T00:00:00.000 | Issued | 7145753-CN | Addition/Alteration | 701 5TH AVE |
| 2026-03-17T00:00:00.000 | Completed | 7130812-BK | Tenant Improvment | 701 5TH AVE |

## Dallas: permits

[Building Permits](https://www.dallasopendata.com/d/e7gq-4sah), City of Dallas. Updated 2026-12-28. Not verified.

- Roles (single): address = `street_address`, date = none, status = none, record_id = `permit_number`, description = `permit_type`
- One row is one permit.
- Means open: not counted
- Note: The issue date is text (MM/DD/YY) that cannot be sorted, and there is no status. Recommended: leave unverified.
- Test "1500 Marilla St": pass. exact match, 231 rows, open not counted. Matched: 1500 MARILLA ST (201); 1500 MARILLA ST, Dallas, TX (20); 1500 MARILLA ST, #7TH, Dallas, TX (6); 1500 MARILLA ST, #5EN, Dallas, TX (2); and 1 more spellings

| permit_number | permit_type | street_address |
|---|---|---|
| 1804261042 | Paving (Sidewalk, Drive Approaches) (PV) Commercial Alteration | 1500 MARILLA ST |
| 1810081070 | Building (BU) Commercial Renovation | 1500 MARILLA ST |
| 1810121075 | Security System (SE) Commercial Alteration | 1500 MARILLA ST |

## Dallas: service_requests

[311 Service Requests October 1, 2020 to Present](https://www.dallasopendata.com/d/d7e7-envw), 311 Customer Service. Updated 2026-12-28. Verified.

- Roles (single): address = `address`, date = `created_date`, status = `status`, record_id = `service_request_number`, description = `service_request_type`
- One row is one service request.
- Means open: New, In Progress
- Test "1500 Marilla St": pass. exact match, 1894 rows, open 19. Matched: 1500 MARILLA ST, DALLAS, TX, 75201 (1894)

| created_date | status | service_request_number | service_request_type | address |
|---|---|---|---|---|
| 2026-12-26T15:28:29.000 | New | 26-00551709 | Complaint/Compliment - 311 | 1500 MARILLA ST, DALLAS, TX, 75201 |
| 2026-12-24T10:07:02.000 | New | 26-00550319 | Complaint/Compliment - 311 | 1500 MARILLA ST, DALLAS, TX, 75201 |
| 2026-12-19T13:21:17.000 | In Progress | 26-00544519 | Complaint/Compliment - 311 | 1500 MARILLA ST, DALLAS, TX, 75201 |

## Austin: permits

[Issued Construction Permits](https://datahub.austintexas.gov/d/3syk-w9eu), City of Austin, Texas - data.austintexas.gov. Updated 2026-12-28. Verified.

- Roles (single): address = `original_address1`, date = `issue_date`, status = `status_current`, record_id = `permit_number`, description = `permit_type_desc`
- One row is one permit.
- Means open: Active, On Hold, Pending, Pending Permit, Inactive Pending Revision
- Test "11400 Burnet Rd": pass. exact match, 13418 rows, open 0. Matched: 11400 BURNET RD (13236); 11400 BURNET RD BLDG 45 (55); 11400 BURNET RD UNIT 1 (15); 11400 BURNET RD BLDG 4 UNIT 4010 (13); and 25 more spellings

| issue_date | status_current | permit_number | permit_type_desc | original_address1 |
|---|---|---|---|---|
| 2021-06-28T00:00:00.000 | Expired | 2021-097947 PP | Plumbing Permit | 11400 BURNET RD |
| 2020-02-26T00:00:00.000 | Final | 2020-034005 EP | Electrical Permit | 11400 BURNET RD BLDG 45 |
| 2020-02-26T00:00:00.000 | Final | 2020-033992 EP | Electrical Permit | 11400 BURNET RD BLDG 45 |

## Austin: food_inspections

[Food Establishment Inspection Scores](https://datahub.austintexas.gov/d/ecmv-9xxi), City of Austin, Texas - data.austintexas.gov. Updated 2026-12-15. Verified.

- Roles (single): address = `address`, business = `restaurant_name`, date = `inspection_date`, status = `inspectionscorecategory`, record_id = `inspectionid`, description = `process_description`
- One row is one inspection.
- Means open: not counted
- Test "3400 Comsouth Dr": pass. exact match, 91 rows, open not counted. Matched: 3400 Comsouth Dr Austin, TX 78744-1322 (56); 3400 Comsouth Dr Austin, TX 78744 (7); 3400 Comsouth Dr Unit 118 Austin, TX 78744-1324 (5); 3400 Comsouth Dr Unit 114 Austin, TX 78744-1324 (5); and 7 more spellings

| inspection_date | inspectionscorecategory | inspectionid | process_description | restaurant_name | address |
|---|---|---|---|---|---|
| 2026-11-06T00:00:00.000 | 90+ (Green) | 1532441 | Routine Inspection | Matsuba Ramen | 3400 Comsouth Dr Unit 120 Austin, TX 78744-1324 |
| 2026-11-06T00:00:00.000 | 90+ (Green) | 1532442 | Routine Inspection | Hawaiian Bros 0084 LLC | 3400 Comsouth Dr Austin, TX 78744-1322 |
| 2026-11-06T00:00:00.000 | 90+ (Green) | 1532439 | Routine Inspection | Hawaiian Bros 0084 LLC | 3400 Comsouth Dr Unit 118 Austin, TX 78744-1324 |

## Montgomery County: violations

[Housing Code Violations](https://data.montgomerycountymd.gov/d/k9nj-z35d), Montgomery County, MD. Updated 2026-12-27. Not verified.

- Roles (single): address = `street_address`, date = `date_filed`, status = `service_request_status`, record_id = `violation_id`, description = `condition`
- One row is one violation.
- Means open: not counted
- Note: The county joins each violation to every 311 request at the building, so one violation has about 50 rows and no count is right. Recommended: leave unverified.
- Test "14120 Weeping Willow Dr": FAIL, 4 of 20 sample rows repeat a record number, so counts would be too high. exact match, 251267 rows, open not counted. Matched: 14120 WEEPING WILLOW DR (251267)

| date_filed | service_request_status | violation_id | condition | street_address |
|---|---|---|---|---|
| 2026-11-25T00:00:00.000 |  | 777321 | General Condition | 14120 WEEPING WILLOW DR |
| 2024-08-30T00:00:00.000 | Closed | 687280 | Rat/Mouse | 14120 WEEPING WILLOW DR |
| 2024-08-30T00:00:00.000 |  | 687281 | Roach | 14120 WEEPING WILLOW DR |

## Montgomery County: food_inspections

[HHS - Food Inspection Data from July 2024 and onward](https://data.montgomerycountymd.gov/d/dkrp-gr48), Montgomery County, MD. Updated 2026-12-28. Not verified.

- Roles (single): address = `address`, business = `business_name`, date = `inspection_start_date`, status = `status`, record_id = `inspection_number`, description = `inspection_type`
- One row is one row.
- Means open: not counted
- Note: One inspection number has hundreds of rows (10,726 rows for 41 inspections at the test address), so no count is right. Recommended: leave unverified.
- Test "11160 Veirs Mill Rd": FAIL, 18 of 20 sample rows repeat a record number, so counts would be too high. exact match, 34197 rows, open not counted. Matched: 11160 VEIRS MILL RD (10726); 11160 VEIRS MILL RD, SPACE P208 (1719); 11160 VEIRS MILL RD FC09 (1648); 11160 VEIRS MILL RD SPACE P208C (1540); and 27 more spellings

| inspection_start_date | status | inspection_number | inspection_type | business_name | address |
|---|---|---|---|---|---|
| 2026-12-08T00:00:00.000 | Pass | 26-11457 | Monitoring | TARGET T-1415 | 11160 VEIRS MILL RD |
| 2026-12-08T00:00:00.000 | Pass | 26-11456 | Monitoring | CHIPOTLE MEXICAN GRILL #2055 | 11160 VEIRS MILL RD SPACE P208C |
| 2026-12-08T00:00:00.000 | Pass | 26-11457 | Monitoring | TARGET T-1415 | 11160 VEIRS MILL RD |

## Kansas City: service_requests

[311 Call Center Reported Issues](https://data.kcmo.org/d/d4px-6rwg), 311 Call Center. Updated 2026-12-28. Verified.

- Roles (single): address = `incident_address`, date = `open_date_time`, status = `current_status`, record_id = `reported_issue`, description = `issue_type`
- One row is one service request.
- Means open: New, Received, Assigned, Referred
- Test "414 E 12th St": pass. exact match, 1077 rows, open 320. Matched: 414 E 12th St FL 1 Kansas City 64106 (404); 414 E 12th St Kansas City 64106 (233); 414 E 12th St B-175 Kansas City 64106 (109); 414 E 12th St ROOF Kansas City 64106 (91); and 32 more spellings

| open_date_time | current_status | reported_issue | issue_type | incident_address |
|---|---|---|---|---|
| 2026-12-21T16:35:00.000 | new | 3554942 | Administration or Questions | 414 E 12th St FL 1 Kansas City 64106 |
| 2026-12-17T14:37:00.000 | new | 3550560 | Administration or Questions | 414 E 12th St FL 12 Kansas City 64106 |
| 2026-12-16T21:04:00.000 | received | 3549651 | A Pothole | 414 E 12th St FL 1 Kansas City 64106 |

## Cincinnati: violations

[Code Enforcement](https://data.cincinnati-oh.gov/d/cncm-znd6), City of Cincinnati. Updated 2026-12-28. Verified.

- Roles (single): address = `full_address`, date = `entered_date`, status = `status_class`, record_id = `number_key`, description = `comp_type_desc`
- One row is one case.
- Means open: OPEN
- Test "2525 Victory Pkwy": pass. exact match, 439 rows, open 5. Matched: 2525 VICTORY PKWY (439)

| entered_date | status_class | number_key | comp_type_desc | full_address |
|---|---|---|---|---|
| 2026-06-12T00:00:00.000 | CLOS | B202604070 | Code Enforcement - Buildings with Residences | 2525 VICTORY PKWY |
| 2026-06-05T00:00:00.000 | CLOS | B202603860 | Code Enforcement - Buildings with Residences | 2525 VICTORY PKWY |
| 2026-03-19T00:00:00.000 | CLOS | B202602133 | Code Enforcement - Buildings with Residences | 2525 VICTORY PKWY |

## Cincinnati: permits

[Cincinnati Building Permits](https://data.cincinnati-oh.gov/d/uhjb-xac9), City of Cincinnati. Updated 2026-12-28. Verified.

- Roles (single): address = `originaladdress1`, date = `issueddate`, status = `statuscurrentmapped`, record_id = `permitnum`, description = `description`
- One row is one permit record. A permit with several parts has one row for each.
- Means open: Permit Issued
- Test "3333 Burnet Ave": pass. exact match, 1093 rows, open 55. Matched: 3333 BURNET AV (1093)

| issueddate | statuscurrentmapped | permitnum | description | originaladdress1 |
|---|---|---|---|---|
| 2026-12-01T00:00:00.000 | Permit Issued | 2026P10007 | HVAC | 3333 BURNET AV |
| 2026-11-20T00:00:00.000 | Permit Issued | 2026P10364 | Alteration | 3333 BURNET AV |
| 2026-11-18T00:00:00.000 | Permit Issued | 2026P09437 | Fire Protection Systems | 3333 BURNET AV |

## Cincinnati: food_inspections

[Cincinnati Food Safety Program](https://data.cincinnati-oh.gov/d/rg6p-b3h3), City of Cincinnati. Updated 2026-12-29. Verified.

- Roles (single): address = `address`, business = `business_name`, date = `action_date`, status = `action_status`, record_id = `recordnum_insp`, description = `violation_description`
- One row is one inspection finding. An inspection has one row for each finding and follow-up.
- Means open: not counted
- Test "1801 Race St": pass. exact match, 3055 rows, open not counted. Matched: 1801 RACE ST (3055)

| action_date | action_status | recordnum_insp | violation_description | business_name | address |
|---|---|---|---|---|---|
| 2026-11-18T00:00:00.000 | Approved - Minor Violations | CIN-HEFD-003254-26IN2 | 4.4(B) - Cutting surfaces. | The Country Meat Co | 1801 RACE ST |
| 2026-11-18T00:00:00.000 | Approved - Violations Abated | CIN-HEFD-002922-26IN2 |  | Yee Mama | 1801 RACE ST |
| 2026-11-18T00:00:00.000 | Approved - Violations Abated | CIN-HEFD-003111-26IN2 |  | Waldeck's Deli | 1801 RACE ST |

## Cincinnati: service_requests

[Cincinnati 311 (Non-Emergency) Service Requests](https://data.cincinnati-oh.gov/d/gcej-gmiw), City of Cincinnati. Updated 2026-12-28. Verified.

- Roles (single): address = `address`, date = `date_created`, status = `sr_status_flag`, record_id = `sr_number`, description = `sr_type_desc`
- One row is one service request.
- Means open: OPEN
- Test "801 Plum St": pass. exact match, 2082 rows, open 193. Matched: 801 PLUM ST (2082)

| date_created | sr_status_flag | sr_number | sr_type_desc | address |
|---|---|---|---|---|
| 2026-12-22T00:00:00.000 | CLOSED | SR26164590 | RECYCLING, COLLECT GREEN CART | 801 PLUM ST |
| 2026-12-16T00:00:00.000 | CLOSED | SR26162770 | ADA COMPLIANT, CITY OF CINTI | 801 PLUM ST |
| 2026-12-02T00:00:00.000 | CLOSED | SR26158318 | DEFAULT, PUBLIC SERVICES | 801 PLUM ST |

## New Orleans: permits

[Permits - BLDS](https://data.nola.gov/d/72f9-bi28), City of New Orleans. Updated 2026-12-24. Verified.

- Roles (single): address = `originaladdress1`, date = `issuedate`, status = `statuscurrentmapped`, record_id = `permitnum`, description = `permittypedesc`
- One row is one permit.
- Means open: Permit Issued, Inspection Phase
- Note: Replaces the seed's rcm3-fn58, which the portal marks as community data, not official.
- Test "1300 Perdido St": pass. exact match, 202 rows, open 111. Matched: 1300 Perdido St (176); 1300 Perdido St [City Hall] (5); 1300 Perdido St Elevator (2); 1300 Perdido St ELEVATOR (2); and 17 more spellings

| issuedate | statuscurrentmapped | permitnum | permittypedesc | originaladdress1 |
|---|---|---|---|---|
| 2026-06-03T13:19:00.000 | Permit Issued | 26-16612-VCPNT | VCC Paint | 1300 Perdido St |
| 2025-03-21T13:55:06.000 | Permit Issued | 25-07536-BTR | Brake Tag Two-Year Replacement | 1300 Perdido St |
| 2025-03-11T13:46:38.000 | Permit Issued | 25-07525-RCZD | Dumpster/Construction Zone | 1300 Perdido St |

## New Orleans: service_requests

[311 OPCD Calls (2012-Present)](https://data.nola.gov/d/2jgv-pqrq), Orleans Parish Communications District. Updated 2026-12-28. Verified.

- Roles (single): address = `final_address`, date = `date_created`, status = `request_status`, record_id = `service_request`, description = `request_reason`
- One row is one service request.
- Means open: Pending
- Test "1300 Perdido St": pass. exact match, 641 rows, open 22. Matched: 1300 Perdido St (459); 1300 PERDIDO ST NEW ORLEANS LOUISIANA 70112 (78); 1300 Perdido St NEW ORLEANS LOUISIANA 70112 (41); 1300 Perdido St, New Orleans, LA 70112 (31); and 4 more spellings

| date_created | request_status | service_request | request_reason | final_address |
|---|---|---|---|---|
| 2026-11-26T16:48:08.000 | Closed | 2026-1339819 | General Service Request | 1300 Perdido St, New Orleans, LA 70112 |
| 2026-10-19T11:18:43.000 | Closed | 2026-1329574 | Non-Rodent Complaint (Possums & Snakes) | 1300 Perdido St |
| 2026-10-16T09:20:32.000 | Closed | 2026-1328999 | General Service Request | 1300 Perdido St, New Orleans, LA 70112 |

## Baton Rouge: permits

[EBR Building Permits](https://data.brla.gov/d/7fq7-8j7r), Permits and Inspections. Updated 2026-12-28. Verified.

- Roles (single): address = `streetaddress`, date = `issueddate`, status = none, record_id = `permitnumber`, description = `permittype`
- One row is one permit record. A permit with several contractors has one row for each.
- Means open: not counted
- Note: The dataset has no status column, so open permits cannot be counted.
- Test "6401 Bluebonnet Blvd": pass. exact match, 254 rows, open not counted. Matched: 6401 BLUEBONNET BLVD (194); 6401 Bluebonnet Blvd (5); 6401 Bluebonnet Blvd, Suite 1118 (2); 6401 Bluebonnet Blvd. (2); and 50 more spellings

| issueddate | permitnumber | permittype | streetaddress |
|---|---|---|---|
| 2026-12-02T00:00:00.000 | 188492 | Occupancy Permit (C) | 6401 BLUEBONNET BLVD |
| 2026-10-12T00:00:00.000 | 186279 | Existing Bldg - Remodel Only (C) | 6401 BLUEBONNET BLVD |
| 2026-10-08T00:00:00.000 | 186680 | Sign Permit (C) | 6401 BLUEBONNET BLVD |

## Baton Rouge: food_inspections

[Retail Food Inspections](https://data.brla.gov/d/ux2t-b9wr), Louisiana Department of Health, Office of Public Health. Updated 2026-12-24. Verified.

- Roles (single): address = `address_full_core`, business = `permitname`, date = `inspectiondate`, status = none, record_id = none, description = `shortdesc`
- One row is one inspection or violation found.
- Means open: not counted
- Note: The dataset has no status and no inspection number.
- Test "777 L'Auberge Ave": pass. exact match, 509 rows, open not counted. Matched: 777 L'AUBERGE AVE BATON ROUGE , LA 70820 (509)

| inspectiondate | shortdesc | permitname | address_full_core |
|---|---|---|---|
| 2026-09-15T00:00:00.000 |  | EMERIL’S CHOP HOUSE (bar) | 777 L'AUBERGE AVE BATON ROUGE , LA 70820 |
| 2026-09-15T00:00:00.000 |  | EMERIL’S CHOP HOUSE (kitchen) | 777 L'AUBERGE AVE BATON ROUGE , LA 70820 |
| 2026-06-05T00:00:00.000 |  | L'AUBERGE CASINO HOTEL - BON TEMPS MARKET | 777 L'AUBERGE AVE BATON ROUGE , LA 70820 |

## Baton Rouge: service_requests

[311 Citizen Requests for Service](https://data.brla.gov/d/7ixm-mnvx), Public Works Business Office. Updated 2026-12-28. Verified.

- Roles (single): address = `streetaddress`, date = `createdate`, status = `statusdesc`, record_id = `id`, description = `typename`
- One row is one service request.
- Means open: OPEN, IN PROGRESS
- Test "222 St Louis St": pass. exact match, 63 rows, open 3. Matched: 222 ST LOUIS ST (38); 222 SAINT LOUIS ST (24); 222 ST. LOUIS STREET (1)

| createdate | statusdesc | id | typename | streetaddress |
|---|---|---|---|---|
| 2026-10-16T09:43:00.000 | CLOSED | 1245852 | OUTSIDE OVERFLOW | 222 ST. LOUIS STREET |
| 2026-04-23T11:12:00.000 | CLOSED | 1202810 | POTHOLE | 222 ST LOUIS ST |
| 2026-02-26T09:41:00.000 | CLOSED | 1191219 | POTHOLE | 222 SAINT LOUIS ST |

## Cleveland: violations

[Issued Building Violations](https://data.clevelandohio.gov/datasets/3fbae9a4d11f4af0be19912109c0cbff), Department of Building and Housing. Updated 2026-12-27. Not verified.

- Roles (single): address = `ADDRESS`, date = `FILE_DATE`, status = `RECORD_STATUS`, record_id = `V_PERMIT_ID`, description = `VIOLATION_CITATIONS`
- One row is one violation notice.
- Means open: Post&Photo (NC), VN Created & Mailed, Open, Chief Approved, Court Stat, Awaiting Reinspection, Placard Post/Photo, Post&Photo (C), Paralegal to Law, VN Mailed by Clerk, Summons Approved, BBS/BOZA Appeal, Packet to Paralegal from Chief, Filed w/Clerk of Courts, Prosecution Packet to Chief, Demo Packet to Legal, Post&Photo (P), Demo File to Chief, Packet Sent to Legal, Packet to Chief for Revision, Court Date Set, Lockbox Processed, To Inspector for Revision, Prosecution Pkt Created, BBS Appeal, Court Judgment, Demolition Approved, Pending, Packet to Chief for Inspector, BOZA Dismissed, BOZA Denied, Affidavit Requested, Approved for Demo, BBS Appeal Resolved, Demolition Not Approved, Inspections Complete, S/W Packet Sent to Legal, Structure Razed
- Note: The words that mean open are the ones the city itself marks ACTIVE_VIOLATION = Yes, counted on Dec 28, 2026.
- Visitors are told: This list starts in 2015.
- Test "9500 Euclid Ave": pass. exact match, 355 rows, open 4. Matched: 9500 EUCLID AVE, CLEVELAND, OH, 44195-0001 (355)

| FILE_DATE | RECORD_STATUS | V_PERMIT_ID | VIOLATION_CITATIONS | ADDRESS |
|---|---|---|---|---|
| 2025-12-11T00:00:00 | Closed | V25040242 | 69[A17.1 8.6.4.7]: PITS SHALL BE KEPT DRY AND CLEAN | 9500 EUCLID AVE, CLEVELAND, OH, 44195-0001 |
| 2025-12-11T00:00:00 | Closed | V25040240 | 159[C.C.O. 3141.05] RESPONSIBILITY OF OWNER: THE OWNER OF A BUILDING O | 9500 EUCLID AVE, CLEVELAND, OH, 44195-0001 |
| 2025-12-11T00:00:00 | Closed | V25040239 | 159[C.C.O. 3141.05] RESPONSIBILITY OF OWNER: THE OWNER OF A BUILDING O | 9500 EUCLID AVE, CLEVELAND, OH, 44195-0001 |

## Cleveland: permits

[Issued Building Permits](https://data.clevelandohio.gov/datasets/c08ddeaf2d1e41679a03103ff4e9fe17), Department of Building and Housing. Updated 2026-12-28. Not verified.

- Roles (single): address = `PRIMARY_ADDRESS`, date = `ISSUE_DATE`, status = `CURRENT_TASK_STATUS`, record_id = `PERMIT_ID`, description = `JOB_DESCRIPTION`
- One row is one permit.
- Means open: not counted
- Note: The status names the last step of the city's process, so none is counted as active. WORK_DESCRIPTION is not used, because it sometimes holds a person's name and phone number.
- Visitors are told: This list starts in 2015.
- Test "9500 Euclid Ave": pass. exact match, 522 rows, open not counted. Matched: 9500 EUCLID AVE, CLEVELAND, OH, 44106 (269); 9500 EUCLID AVE, CLEVELAND, OH, 44195 (178); 9500 EUCLID AVE, CLEVELAND, OH, 44114 (20); 9500 EUCLID AVE, CLEVELAND, OH (14); and 14 more spellings

| ISSUE_DATE | CURRENT_TASK_STATUS | PERMIT_ID | JOB_DESCRIPTION | PRIMARY_ADDRESS |
|---|---|---|---|---|
| 2026-12-09T00:00:00 | Inspection Pending | LEL26-052524 |  | 9500 EUCLID AVE, CLEVELAND, OH, 44106 |
| 2026-12-09T00:00:00 | Inspection Pending | LEL26-052518 |  | 9500 EUCLID AVE, CLEVELAND, OH, 44106 |
| 2026-11-10T00:00:00 | Inspection Pending | BCH26-047572 |  | 9500 EUCLID AVE, CLEVELAND, OH, 44195 |

## Cleveland: service_requests

[311 Service Requests](https://data.clevelandohio.gov/datasets/7ed7b5f316fc40e99b10dbcffde4ebbe), City of Cleveland. Updated 2026-12-28. Not verified.

- Roles (single): address = `address`, date = `requested_datetime`, status = `status_description`, record_id = `service_request_id`, description = `service_name`
- One row is one service request.
- Means open: Open
- Visitors are told: This list starts on February 29, 2024. Older requests are in an archive.
- Test "10900 Euclid Ave": pass. exact match, 27 rows, open 1. Matched: 10900 Euclid Ave, Cleveland 44106 (25); 10900 Euclid Ave, Cleveland, OH 44106, US (2)

| requested_datetime | status_description | service_request_id | service_name | address |
|---|---|---|---|---|
| 2026-10-01T16:28:54 | Open | 202000410046 | Debris in Street | 10900 Euclid Ave, Cleveland, OH 44106, US |
| 2026-08-18T16:18:14 | Closed | 101000391800 | Traffic Signal Repair | 10900 Euclid Ave, Cleveland 44106 |
| 2026-07-27T06:51:58 | Closed | 101000374165 | Dead Animal Pickup | 10900 Euclid Ave, Cleveland 44106 |

## Nashville: violations

[Property Standards Requests](https://data.nashville.gov/datasets/038de0cf3d35435c8c563b731265c036), Metro Codes Administration. Updated 2026-12-28. Not verified.

- Roles (single): address = `Property_Address`, date = `Date_Received`, status = `Status`, record_id = `Request_Nbr`, description = `Violations_Noted`
- One row is one property standards request.
- Means open: OPEN
- Visitors are told: These are requests to look into a problem, and not each one was found to be a violation. The list covers the last three years.
- Test "860 Murfreesboro Pike": pass. exact match, 21 rows, open 1. Matched: 860 MURFREESBORO PIKE (21)

| Date_Received | Status | Request_Nbr | Violations_Noted | Property_Address |
|---|---|---|---|---|
| 2026-07-23T00:00:00 | OPEN | 26-1485264 | Exterior of Bldgs Insect Screens Nonres,PLUMBING SYSTEMS – GENERAL REQ | 860 MURFREESBORO PIKE |
| 2026-03-05T00:00:00 | DONE | 26-1467355 | INTERIOR REPAIR | 860 MURFREESBORO PIKE |
| 2026-02-24T00:00:00 | DONE | 26-1465848 | INTERIOR OF BUILDINGS - SURFACES,INTERIOR REPAIR | 860 MURFREESBORO PIKE |

## Nashville: permits

[Building Permits Issued](https://data.nashville.gov/datasets/2576bfb2d74f418b8ba8c4538e4f729f), Metro Codes Administration. Updated 2026-12-28. Not verified.

- Roles (single): address = `Address`, date = `Date_Issued`, record_id = `Permit__`, description = `Permit_Type_Description`
- One row is one permit.
- Means open: not counted
- Visitors are told: The list covers the last three years.
- Test "2800 Opryland Dr": pass. exact match, 17 rows, open not counted. Matched: 2800 OPRYLAND DR (17)

| Date_Issued | Permit__ | Permit_Type_Description | Address |
|---|---|---|---|
| 2026-12-09T00:00:00 | 2026055027 | Building Commercial - Rehab | 2800 OPRYLAND DR |
| 2026-10-07T00:00:00 | 2026056089 | Building Commercial - Rehab | 2800 OPRYLAND DR |
| 2026-09-08T00:00:00 | 2026048775 | Building Commercial - Rehab | 2800 OPRYLAND DR |

## Nashville: service_requests

[hubNashville (311) Service Requests](https://data.nashville.gov/datasets/9fe11d5a413240ed968f5c8d71877944), Metro Nashville. Updated 2026-12-28. Not verified.

- Roles (single): address = `Address`, date = `Date_Time_Opened`, status = `Status`, record_id = `Request__`, description = `Subrequest_Type`
- One row is one service request.
- Means open: New, Assigned, In Progress, Pending, Active, Engineering Review, Pending WO Completion
- Test "1900 West End Ave": pass. exact match, 1541 rows, open 0. Matched: 1900 West End Ave, Nashville, TN 37203, United States (781); 1900 West End Ave, Nashville, TN 37203, USA (754); 1900 WEST END AVE (3); 1900 West End Ave, Nashville, TN 37203, USA,1900 West End Ave, Nashvil (2); and 1 more spellings

| Date_Time_Opened | Status | Request__ | Subrequest_Type | Address |
|---|---|---|---|---|
| 2026-12-26T20:56:02 | Closed | 2367831 | Control Number Request for Towing | 1900 West End Ave, Nashville, TN 37203, USA |
| 2026-12-12T23:53:27 | Closed | 2359882 | Control Number Request for Towing | 1900 West End Ave, Nashville, TN 37203, USA |
| 2026-12-05T21:10:30 | Closed | 2354509 | Control Number Request for Towing | 1900 West End Ave, Nashville, TN 37203, USA |

## Baltimore: violations

[Environmental Citations](https://data.baltimorecity.gov/datasets/87f2524498a64caca3cc7e37a3a355f7), Baltimore City Environmental Control Board. Updated 2026-12-25. Not verified.

- Roles (single): address = `ViolationLocation`, date = `ViolationDate`, record_id = `CitationNo`, description = `Description`
- One row is one citation.
- Means open: not counted
- Note: The city marks each citation O, P, V or A and does not say what the letters mean, so the status is not used. The test address is Mondawmin Mall.
- Visitors are told: These are fines for things such as trash, weeds and unsafe buildings. The city's building code notices are not in this list, and some fines have no house number.
- Test "2401 Liberty Heights Ave": pass. exact match, 7 rows, open not counted. Matched: 2401 LIBERTY HEIGHTS AVE (7)

| ViolationDate | CitationNo | Description | ViolationLocation |
|---|---|---|---|
| 2026-02-25T00:00:00 | 04739116 | COMPLIANCE WITH HEALTH LAWS REQUIRED | 2401 LIBERTY HEIGHTS AVE |
| 2025-11-18T00:00:00 | 04901260 | COMPLIANCE WITH HEALTH LAWS REQUIRED | 2401 LIBERTY HEIGHTS AVE |
| 2025-01-31T00:00:00 | 04738183 | COMPLIANCE WITH HEALTH LAWS REQUIRED | 2401 LIBERTY HEIGHTS AVE |

## Miami-Dade County: violations

[Code Compliance Violation](https://gis-mdc.opendata.arcgis.com/datasets/da0e434c7a914bb983222393dab2b897), Miami-Dade County. Updated 2026-12-23. Not verified.

- Roles (single): address = `ADDRESS`, date = `CASE_DATE`, status = `STAT_DESC`, record_id = `CASE_NUM`, description = `PROBLEM_DESC`
- One row is one case.
- Means open: Open
- Note: The test address is Dadeland Mall.
- Visitors are told: This list covers only the parts of the county outside its cities, so the City of Miami is not in it.
- Test "7535 SW 88 St": pass. exact match, 21 rows, open 1. Matched: 7535 SW 88 ST (21)

| CASE_DATE | STAT_DESC | CASE_NUM | PROBLEM_DESC | ADDRESS |
|---|---|---|---|---|
| 2026-12-07T00:00:00 | Open | 202606004255 | Failure to Obtain a Certificate of Use | 7535 SW 88 ST  |
| 2026-07-17T00:00:00 | Closed | 202606002603 | Failure to Obtain a Certificate of Use | 7535 SW 88 ST  |
| 2026-04-27T00:00:00 | Closed | 202606001537 | Signs on the ROW | 7535 SW 88 ST  |

## Charlotte: violations

[Code Enforcement Cases All](https://data.charlottenc.gov/datasets/f1c8670d7b6346ecbe17197a7316fff4), City of Charlotte. Updated on a date the city does not give; its newest record is from 2026-12-28. Not verified.

- Roles (single): address = `FullAddress`, date = `DateCreated`, status = `CaseStatus`, record_id = `CaseNumber`, description = `CaseType`
- One row is one case.
- Means open: Open, New
- Note: The city's server gives no date of the last update, so the date of the newest record stands in for it.
- Test "5200 Albemarle Rd": pass. exact match, 106 rows, open 0. Matched: 5200 ALBEMARLE RD CHARLOTTE, NC 28212 (106)

| DateCreated | CaseStatus | CaseNumber | CaseType | FullAddress |
|---|---|---|---|---|
| 2026-05-11T15:03:03 | Closed | 20260022412 | Nuisance | 5200 ALBEMARLE RD CHARLOTTE, NC 28212 |
| 2025-09-12T11:01:07 | Closed | 20250050976 | Nuisance | 5200 ALBEMARLE RD CHARLOTTE, NC 28212 |
| 2025-08-21T09:51:17 | Closed | 20250046410 | Nuisance | 5200 ALBEMARLE RD CHARLOTTE, NC 28212 |

## Detroit: service_requests

[Improve Detroit Issues](https://data.detroitmi.gov/datasets/9f6987d3fd1b4b7a9d1689ab86ef29e8), City of Detroit. Updated 2026-12-28. Not verified.

- Roles (single): address = `address`, date = `created_at`, status = `status`, record_id = `issue_id`, description = `request_type`
- One row is one request.
- Means open: Open, Acknowledged
- Test "1001 Woodward Ave": pass. exact match, 17 rows, open 1. Matched: 1001 Woodward Ave (17)

| created_at | status | issue_id | request_type | address |
|---|---|---|---|---|
| 2025-02-10T09:07:52 | Closed | 18351152 | Investigate Fire Hydrant Related Issues | 1001 Woodward Ave |
| 2024-04-08T11:48:56 | Archived | 16359662 | Traffic Sign Issue | 1001 Woodward Ave |
| 2023-11-26T09:54:42 | Archived | 15660073 | Curbside Solid Waste Issue | 1001 Woodward Ave |

## Louisville: food_inspections

[Restaurant Inspection Scores](https://data.louisvilleky.gov/datasets/469afd1263934cfb878c43bf9bd95d5e), Louisville Metro Public Health and Wellness. Updated 2026-12-28. Not verified.

- Roles (single): address = `Address`, date = `InspectionDate`, status = `Grade`, record_id = `InspectionID`, description = `TypeDescription`, business = `EstablishmentName`
- One row is one inspection.
- Means open: not counted
- Visitors are told: The list covers about the last year.
- Test "700 Central Ave": pass. exact match, 64 rows, open not counted. Matched: 700 CENTRAL AVE (64)

| InspectionDate | Grade | InspectionID | TypeDescription | EstablishmentName | Address |
|---|---|---|---|---|---|
| 2026-11-19T00:00:00 | A | 2082444 | FOOD SERVICE | STARTING GATE COURTYARD PREMIUM | 700 CENTRAL AVE |
| 2026-11-19T00:00:00 | A | 2082442 | FOOD SERVICE | STARTING GATE COURTYARD CONCESSIONS | 700 CENTRAL AVE |
| 2026-11-06T00:00:00 | A | 2078855 | FOOD SERVICE | FOOD COURT | 700 CENTRAL AVE |

## Louisville: permits

[Active Construction Permits](https://data.louisvilleky.gov/datasets/0251a88cefdc4ab3a0d85943074e6d7b), Department of Codes and Regulations. Updated 2026-12-28. Not verified.

- Roles (single): address = `ADDRESS`, date = `ISSUE_DATE`, status = `PERMIT_STATUS`, record_id = `PERMIT_NUMBER`, description = `PERMIT_TYPE`
- One row is one permit.
- Means open: Issued
- Visitors are told: This list holds active permits only, so finished work is missing from it.
- Test "700 Central Ave": pass. exact match, 28 rows, open 28. Matched: 700 CENTRAL AVE (28)

| ISSUE_DATE | PERMIT_STATUS | PERMIT_NUMBER | PERMIT_TYPE | ADDRESS |
|---|---|---|---|---|
| 2026-12-21T00:00:00 | Issued | COM-ELC-26-02373 | Electrical Commercial | 700 CENTRAL AVE |
| 2026-12-04T00:00:00 | Issued | COM-ELC-26-02309 | Electrical Commercial | 700 CENTRAL AVE |
| 2026-11-06T00:00:00 | Issued | COM-HVAC-26-01231 | HVAC Commercial | 700 CENTRAL AVE |

## Louisville: service_requests

[Metro 311 Service Requests 2026](https://data.louisvilleky.gov/datasets/8b181a19081441cea3403c7f19816751), Louisville Metro 311. Updated 2026-12-28. Not verified.

- Roles (single): address = `address`, date = `requested_datetime`, status = `status_description`, record_id = `service_request_id`, description = `service_name`
- One row is one service request.
- Means open: OPEN
- Visitors are told: This list covers 2026 only.
- Test "1200 Story Ave": pass. exact match, 71 rows, open 54. Matched: 1200 STORY AVE (71)

| requested_datetime | status_description | service_request_id | service_name | address |
|---|---|---|---|---|
| 2026-12-22T00:00:00 | OPEN | SR-NOEM-26-185230 | Odor | 1200 STORY AVE |
| 2026-11-20T00:00:00 | OPEN | SR-NOEM-26-172713 | Odor | 1200 STORY AVE |
| 2026-11-20T00:00:00 | OPEN | SR-NOEM-26-173052 | Odor | 1200 STORY AVE |

## Minneapolis: violations

[Case Violations](https://opendata.minneapolismn.gov/datasets/96f3ea4697a64e0abaa2f33853048e0b), City of Minneapolis. Updated 2026-12-28. Not verified.

- Roles (single): address = `Display`, date = `Processed_Date`, status = `Status_Violation_Case`, record_id = `Violation_Case_Number`, description = `Violation_Code_Description`
- One row is one violation. A case with several violations has one row for each.
- Means open: not counted
- Note: The status is the case's. The city does not say what Enforce and Assessed mean, so none is counted as open.
- Test "110 Grant St W": pass. exact match, 132 rows, open not counted. Matched: 110 GRANT ST W (118); 110 GRANT ST W #RAMP (14)

| Processed_Date | Status_Violation_Case | Violation_Case_Number | Violation_Code_Description | Display |
|---|---|---|---|---|
| 2026-12-17T13:28:11 | Enforce | CE1412759 | Interior | 110 GRANT ST W |
| 2026-12-11T13:25:12 | Enforce | CE1412563 | Unit Doors Self-Close And Latch | 110 GRANT ST W |
| 2026-12-11T13:25:12 | Enforce | CE1412563 | Security Doors | 110 GRANT ST W |

## Minneapolis: permits

[CCS Permits](https://opendata.minneapolismn.gov/datasets/df4bfccbe60b42a6a93fb7bc1fd84cc0), City of Minneapolis. Updated 2026-12-28. Not verified.

- Roles (single): address = `Display`, date = `issueDate`, status = `status`, record_id = `permitNumber`, description = `workType`
- One row is one permit.
- Means open: Issued, Open, In Process
- Test "1000 Nicollet Mall": pass. exact match, 217 rows, open 6. Matched: 1000 NICOLLET MALL (214); 1000 NICOLLET MALL #2ND FL (3)

| issueDate | status | permitNumber | workType | Display |
|---|---|---|---|---|
| 2026-11-09T10:59:41 | Issued | BLDG1202567 | Remodel | 1000 NICOLLET MALL |
| 2026-11-04T12:37:34 | Issued | BLDG1203347 | RoofWind | 1000 NICOLLET MALL |
| 2026-11-03T09:25:44 | Issued | BLDG1207721 | ComMFDNR | 1000 NICOLLET MALL |

## Minneapolis: food_inspections

[Food Inspections](https://opendata.minneapolismn.gov/datasets/4eea8bf452e34f8c9d9ac07c54c0b4ab), City of Minneapolis. Updated 2026-12-25. Not verified.

- Roles (single): address = `FullAddress`, date = `DateOfInspection`, status = `ViolationStatus`, record_id = `InspectionIDNumber`, description = `FoodCodeText`, business = `BusinessName`
- One row is one inspection finding. An inspection has one row for each finding.
- Means open: not counted
- Test "920 Lake St E": pass. exact match, 738 rows, open not counted. Matched: 920 LAKE ST E #151 (136); 920 LAKE ST E #150 (98); 920 LAKE ST E #152 (78); 920 LAKE ST E #160 S (74); and 12 more spellings

| DateOfInspection | ViolationStatus | InspectionIDNumber | FoodCodeText | BusinessName | FullAddress |
|---|---|---|---|---|---|
| 2026-11-24T12:00:00 |  | 4095377 |  | THE KITCHEN BY BAKED BRAND | 920 LAKE ST E #151 |
| 2026-11-24T12:00:00 |  | 4095377 |  | THE KITCHEN BY BAKED BRAND | 920 LAKE ST E #151 |
| 2026-11-24T12:00:00 | Observed | 4095377 | Post a sign at all handwashing sinks used by employees to remind them  | THE KITCHEN BY BAKED BRAND | 920 LAKE ST E #151 |

## Raleigh: permits

[Building Permits](https://data.raleighnc.gov/datasets/bdfad82b15344d37beb28d7f90b6c4be), City of Raleigh. Updated 2026-12-27. Not verified.

- Roles (single): address = `originaladdress1`, date = `applieddate`, status = `statuscurrentmapped`, record_id = `permitnum`, description = `workclass`
- One row is one permit.
- Means open: Permit Issued
- Visitors are told: The date is the day of the application. Plumbing, electrical and mechanical permits are not in this list.
- Test "3000 New Bern Ave": pass. exact match, 350 rows, open 10. Matched: 3000 NEW BERN AVE (333); 3000 New Bern Ave (11); 3000 New Bern Ave UNIT 1 (3); 3000 NEW BERN AVE G100 (1); and 2 more spellings

| applieddate | statuscurrentmapped | permitnum | workclass | originaladdress1 |
|---|---|---|---|---|
| 2026-12-01T08:21:37 | n/a | BLDNR-057355-2026 | Alteration/Repairs | 3000 New Bern Ave SRGRY |
| 2026-07-13T07:54:29 | Permit Finaled | BLDNR-033755-2026 | Alteration/Repairs | 3000 New Bern Ave |
| 2025-11-25T14:21:12 | Permit Issued | BLDNR-053682-2025 | Alteration/Repairs | 3000 New Bern Ave |
