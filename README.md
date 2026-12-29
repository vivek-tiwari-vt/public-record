<p align="center">
  <img src="docs/banner.png" width="720" alt="A street sign that says Public Record. Below it, a smaller sign: What the city has on file for an address.">
</p>

<p align="center">
  <a href="https://public-record-lookup.vercel.app/#lookup"><img src="docs/sign-lookup.png" width="49%" alt="Look up an address. See what the city has on file."></a>
  <a href="https://public-record-lookup.vercel.app/#listing"><img src="docs/sign-listing.png" width="49%" alt="Check a rental listing. Before you sign, ask the records."></a>
</p>

<p align="center">
  <b>Live at <a href="https://public-record-lookup.vercel.app">public-record-lookup.vercel.app</a></b><br>
  Both signs are links. No account and no key needed.<br>
  An entry in the <a href="https://cognizant-agenticweb.devpost.com/">Open Agentic Web Challenge</a>. Not a government site.
</p>

Imagine a rental listing that says "up to code", for a building where the city's own records show 168 violations still open. Those records are public, but they sit in lists that are hard to find and hard to read.

Public Record asks those lists for you. It shows what the city says, where it says so, and when it does not know.

**In this page:** [The two parts](#the-two-parts) · [Two websites, one address](#two-websites-one-address) · [How it works](#how-it-works) · [The judging questions](#the-judging-questions) · [Measured results](#measured-results) · [Use it on your site](#use-it-on-your-site) · [Run it yourself](#run-it-yourself) · [What it cannot do](#what-it-cannot-do)

## The two parts

### 🟩 Look up an address

**For anyone with a question about a building.** [Open the lookup](https://public-record-lookup.vercel.app/#lookup)

Type an address to see its violations, permits, food inspections and what people reported to the city, year by year. The page shows how the city spells the address, so you notice if a neighbor's record came up.

<a href="https://public-record-lookup.vercel.app/#lookup"><img src="docs/lookup.png" alt="Chicago has 237 building violations at 4725 S Michigan Ave, 168 of them still open, with a chart per year and the newest records."></a>

### 🟨 Check a rental listing

**For renters, before they sign.** [Open the listing check](https://public-record-lookup.vercel.app/#listing)

Paste a listing. The page finds up to five kinds of claim in it: up to code, well maintained, recently renovated, pest free and quiet building. Each one gets one of three verdicts: "Records agree", "Records disagree" or "No record either way".

<a href="https://public-record-lookup.vercel.app/#listing"><img src="docs/listing.png" alt="A listing with a verdict after each claim. The city's records disagree with 3 of its 5 claims."></a>

The listing in this picture is an example we wrote. The city records are real.

### 💬 Or ask in your own words

The chat uses the same records and the same rules. It needs an AI provider, which you choose and connect yourself. Everything above works without it.

<p align="center"><img src="docs/chat.png" width="720" alt="Someone asks the chat if a listing is true. It answers with a verdict and a reason for each claim, from the city's records."></p>

## Two websites, one address

City records say little about the street outside. So Public Record can ask [Ask the House](https://ask-the-house.vercel.app), a website that another team built, about noise and air. It first shows you exactly what it would send, and to whom. Nothing goes out until you press "Allow".

<p align="center"><img src="docs/card.png" width="480" alt="A card that asks: Ask the House about noise and air here? It lists what will be sent, with the buttons Allow and Don't send anything."></p>

Then both answers stand on one post: the city's records on the green sign, the other site's words on the blue one.

<img src="docs/together.png" alt="A signpost for 4725 S Michigan Ave, Chicago. A green sign shows the city's records. A blue sign shows what Ask the House says about noise and air.">

## How it works

```mermaid
flowchart LR
    you([You]) --> page
    chat["Chat<br>an AI reads your question"] --> page
    other["Other websites<br>four read-only actions"] --> page
    page["Fixed rules in your browser<br>pick the list, match the address,<br>decide the verdict"] --> city[("The city's own<br>data portal")]
    page -. "only after you press Allow" .-> house["Ask the House<br>noise and air"]

    classDef green fill:#0b5d45,stroke:#07422f,color:#ffffff
    classDef yellow fill:#ffc83d,stroke:#16241f,color:#16241f
    classDef blue fill:#0a4a8f,stroke:#07305e,color:#ffffff
    class page green
    class city yellow
    class house blue
```

- **The AI never decides.** The lookup and the listing check use none. In the chat, an AI reads your question and words the answer, but code or you pick the list, and code builds the request and decides every verdict. The city's own system does the counting.
- **A person approved every list the address lookup reads:** 40 lists from 18 cities and counties. For anything else, the page shows what a place publishes, and reads nothing until you choose.
- **There is no server of ours.** These are plain web files. Your browser asks the city directly.

## The judging questions

### Is it well built, and does it use the open agentic web specification?

- It passes the challenge's own [conformance check](https://github.com/cognizant-ai-labs/agentic-web/tree/main/conformance), and its runtime is an unchanged copy.
- **It can be called.** Any website built the same way can use its four read-only actions. Each answer says whether a person approved the list behind it. [Watch an example website do it](https://vivek-tiwari-vt.github.io/public-record/example/).
- **It can call.** It asks another team's website, with your permission, through that site's own public actions.
- Every list is tested against the live city portal by [a script](scripts/verify_registry.mjs), and an [accuracy test](scripts/accuracy_test.mjs) puts real questions to the chat.

### Is it a complete product, not only a demo?

- It is useful the moment it opens. The lookup and the listing check need no key, no sign-up and no AI.
- The street signs mean something: green for the city's records, yellow for the renter's warning, blue for what is nearby.
- It is built for the hard moments too: a slow portal, a street that exists twice, a list that has gone stale, a building in the next town. Each has its own plain message.
- It works on a phone and with a keyboard, and every chart has a table with the same numbers.

### Does it solve a real problem for real people?

- **Who:** someone about to rent a home, with a listing in one hand and no easy way to check it.
- **What changes:** in a few seconds they know what the city has on file, and can ask about it before they sign.
- **For the community:** [four actions](#use-it-on-your-site) that any site can call, a [checked map](registry/registry.json) of which city list answers which question, and the script that tests it. All are open source.

### Is the idea new, and do we understand the problem?

- A listing is treated as a set of claims, and each claim is held against the public record. Nobody has to trust the listing, the AI or us.
- "No record either way" is a real answer here. No complaints on file does not prove that a building has no pests, so the page never says so.
- An answer can be challenged. Each one carries its source, its exact requests and its time, and a link lets anyone ask the city again.

<table>
  <tr>
    <td width="50%" valign="top"><b>It says when it does not know</b><br><br><img src="docs/unknown.png" alt="The page says that it has no list of 311 service requests to read in Gainesville, and links to the city's portal."></td>
    <td width="50%" valign="top"><b>Anyone can check an answer again</b><br><br><img src="docs/again.png" alt="A link from December 28 is opened again. The page asks the city and says that the counts are still the same."></td>
  </tr>
</table>

### Where each required part is

| The challenge asks for | Here |
|---|---|
| A public file that describes the agent network | [`public_record.network.json`](https://public-record-lookup.vercel.app/public_record.network.json) |
| A runtime that runs it in the browser | [`sites/public-record/runtime`](sites/public-record/runtime) |
| A way for people to use it | [The website](https://public-record-lookup.vercel.app) |
| A way for other sites to use it | [`agent-manifest.json`](https://public-record-lookup.vercel.app/agent-manifest.json) and [a guide](https://public-record-lookup.vercel.app/connect.html) |
| Settings for your own AI model and key (optional) | "AI model settings", below the chat |

## Measured results

We asked the chat 57 questions on December 29, 2026, with the model `qwen3.8-flash`. All 57 together cost about 6 cents.

| What we tested | Right |
|---|---|
| Understood the city, the topic and the address | 19 of 20 |
| Offered the right list among those a city publishes | 13 of 15, and 11 of 12 in a second set |
| Said that it has no list for this, instead of guessing | 6 of 6, and 4 of 4 in a second set |

Expect less on a new question, because we had already fixed what earlier runs of these questions showed. On their first runs, the search offered the right list for 10 of 15 and 8 of 12.

Finding the right list is the weak spot. That is why the page never reads such a list until you have seen its name and chosen it. The questions are in [`accuracy_questions.mjs`](scripts/accuracy_questions.mjs).

## Use it on your site

Link to one part. Each has its own address and works without the other:

| Part | Link |
|---|---|
| Look up an address | https://public-record-lookup.vercel.app/#lookup |
| Check a rental listing | https://public-record-lookup.vercel.app/#listing |

Or let your site's assistant call the lookup. It has four actions, which only read:

| Action | What it does |
|---|---|
| `lookup_address` | Counts and lists the records at an address |
| `find_datasets` | Searches what a place publishes |
| `describe_dataset` | Says what a list holds and when it was last updated |
| `query_dataset` | Reads records from a list |

[The guide](https://public-record-lookup.vercel.app/connect.html) shows what to add. Your visitor's own browser and AI provider do the work, so it costs you nothing.

## Run it yourself

You need [Node.js](https://nodejs.org) 22 or later. The challenge's own repository has the small server and the checks.

```bash
git clone https://github.com/vivek-tiwari-vt/public-record
cd public-record
git clone https://github.com/cognizant-ai-labs/agentic-web vendor/agentic-web
node vendor/agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/public-record --port 8090 --open-as 127.0.0.1
```

Then open http://127.0.0.1:8090.

<details>
<summary>Run the checks, or change the assistant</summary>

```bash
# The unit tests
node --test "scripts/*.test.mjs" "sites/public-record/tests/*.test.mjs"

# Ask every city list if it still works
node scripts/verify_registry.mjs

# The challenge's own check. It needs Chrome, and the server above still running
node vendor/agentic-web/conformance/check_site.mjs http://127.0.0.1:8090/ --local-site

# After a change to public_record.hocon, build the network file again
node vendor/agentic-web/skills/agentify-website/scripts/build_network.mjs sites/public-record/public_record.hocon --manifest sites/public-record/agent-manifest.json
```

| Folder | What it holds |
|---|---|
| `sites/public-record` | The website |
| `registry` | The approved lists, and which place and topic each one answers |
| `scripts` | The checks on those lists, and the accuracy test |
| `example` | A small second website that asks Public Record |
| `docs` | The pictures on this page |

</details>

## What it cannot do

- Address lookups work in Austin, Baltimore, Baton Rouge, Chicago, Cincinnati, Cleveland, Dallas, Detroit, Kansas City, Los Angeles, Louisville, Miami-Dade County, Minneapolis, Nashville, New Orleans, New York City, Raleigh and Seattle. Not every city has all four kinds of record here.
- Records are about a whole building, not one apartment. A permit shows that work was allowed, not that it was done. A complaint is a report, not proof.
- Columns labeled as owners, tenants, applicants or contact details are never shown. Text written by an inspector or a clerk can still mention someone.
- City portals are sometimes slow. The page then says that it got no answer.
- When you use the form, the listing's text never leaves your browser. In the chat, your messages go to the AI provider you chose.
- The published site counts its visits with Vercel Web Analytics. What people look up or paste is never part of that.
- It does not give legal advice, and it does not say that a listing is true, false or a scam.

## License

[Apache-2.0](LICENSE). The records belong to the governments that publish them.
