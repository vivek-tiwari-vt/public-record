# Public Record

Cities know a lot about a building: its violations, its permits, what people reported there. They publish it, but in lists that are hard to find and to read. Public Record asks those lists for you, and always says where an answer comes from.

It is one website with two parts. Both work with no account and no key.

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🟩 <a href="https://public-record-lookup.vercel.app/#lookup">Look up an address</a></h3>
      <a href="https://public-record-lookup.vercel.app/#lookup"><img src="docs/lookup.jpg" alt="Chicago has 237 building violations at 4725 S Michigan Ave, 168 of them still open, with a chart per year and the newest records."></a>
      <p><b>For anyone with a question about a building.</b> Type an address and see its violations, permits, food inspections and what people reported to the city, year by year.</p>
    </td>
    <td width="50%" valign="top">
      <h3>🟨 <a href="https://public-record-lookup.vercel.app/#listing">Check a rental listing</a></h3>
      <a href="https://public-record-lookup.vercel.app/#listing"><img src="docs/listing.jpg" alt="A listing with a verdict after each claim. The city's records disagree with 3 of its 5 claims."></a>
      <p><b>For renters, before they sign.</b> Paste a listing that says “up to code” or “pest free”, and see if the city's records agree.</p>
    </td>
  </tr>
</table>

Public Record is an entry in the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/). It is not a government site.

## Try it in a minute

1. [Open the lookup](https://public-record-lookup.vercel.app/#lookup) and press "Everything on file at 4725 S Michigan Ave, Chicago".
2. [Open the listing check](https://public-record-lookup.vercel.app/#listing), press "Use an example", then "Check these claims".
3. On the blue sign, press "Ask about noise and air". A card first shows what would be sent, and to whom. After your yes, a website by another team answers next to the city's records.

## What each part does

### Look up an address

- Finds the city's own spelling of the address, and shows it, so you notice if a neighbor's record came up.
- Counts the records, shows them per year in a chart, and lists the newest ones.
- Gives the exact requests it made, and a link that asks the city again and says what changed.

### Check a rental listing

- Finds five kinds of claim in a listing: up to code, well maintained, recently renovated, pest free, and quiet building.
- Gives each one of three verdicts: "Records agree", "Records disagree" or "No record either way".
- Finding nothing never counts as good news. A building without records gets "No record either way".
- The listing's text never leaves the page when you use the form.

You can also ask in your own words. The chat uses the same records. It needs an AI provider, which you connect yourself. The chat then sends your messages to that provider.

## Why you can trust an answer

- **It says when it does not know.** If a city has no current list for a question, the page says so and does not guess.
- **Fixed rules decide, not an AI.** Written rules pick the list, match the address and decide each verdict. The city's own system does the counting.
- **You see which list answered.** A person approved every list that the address lookup reads: 40 lists from 18 cities and counties. For anything else, nothing is read until you choose the list.
- **It hides names.** Columns labeled as owners, tenants, applicants or contact details are never shown. Text written by an inspector or a clerk can still mention someone.

## Let your own site use it

Other websites and their assistants can call four actions. All four only read.

| Action | What it does |
|---|---|
| `lookup_address` | Counts and lists the records at an address |
| `find_datasets` | Searches what a place publishes |
| `describe_dataset` | Says what a list holds and when it was last updated |
| `query_dataset` | Reads records from a list |

[Use Public Record on your site](https://public-record-lookup.vercel.app/connect.html) shows how to add it.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or later. The challenge's own repository has the small server and the checks.

```bash
git clone https://github.com/vivek-tiwari-vt/Ask-City-Hall
cd Ask-City-Hall
git clone https://github.com/cognizant-ai-labs/agentic-web vendor/agentic-web
node vendor/agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/public-record --port 8090 --open-as 127.0.0.1
```

Then open http://127.0.0.1:8090.

```bash
# The unit tests
node --test "scripts/*.test.mjs" "sites/public-record/tests/*.test.mjs"
# Ask every city list if it still works
node scripts/verify_registry.mjs
# The challenge's own check. It needs Chrome, and the server above still running
node vendor/agentic-web/conformance/check_site.mjs http://127.0.0.1:8090/ --local-site
```

## How it is made

Plain web pages, with no server of its own. Your browser asks the city's data portal directly.

| Folder | What it holds |
|---|---|
| `sites/public-record` | The website |
| `registry` | The approved lists, and which place and topic each one answers |
| `scripts` | The checks on those lists, and the accuracy test |
| `specs` | The plans |
| `sites/before-you-sign` | Forwards an old address of the listing check |

The part that runs the assistant, `sites/public-record/runtime`, is an unchanged copy of the challenge's runtime.

## What it cannot do

- Address lookups work in Austin, Baltimore, Baton Rouge, Chicago, Cincinnati, Cleveland, Dallas, Detroit, Kansas City, Los Angeles, Louisville, Miami-Dade County, Minneapolis, Nashville, New Orleans, New York City, Raleigh and Seattle. Not every city has all four kinds of record here.
- Records are about a whole building, not one apartment. A permit shows that work was allowed, not that it was done. A complaint is a report, not proof.
- City portals are sometimes slow. The page then says that it got no answer.
- It does not give legal advice, and it does not say that a listing is true, false or a scam.

## License

[Apache-2.0](LICENSE). The records belong to the governments that publish them.
