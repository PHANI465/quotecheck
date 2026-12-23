# QuoteCheck

Checks whether the prices, payments and other numbers in an AI car-shopping answer came from the
retailer's own tools.

**Live demo:** https://quotecheck-tau.vercel.app

An AI agent can call the right tool and still tell the customer the wrong thing: another car's
price, a payment without its loan terms, or a 7-day guarantee nobody offered. QuoteCheck reads the final
answer, compares each claim with the tool results, and says which claim is wrong and why.

All cars, prices and quotes are made up. This is an independent project. It is not affiliated
with any retailer and is not based on any retailer's systems.

## Run it

You need Node 22.12 or newer.

```
npm install
npm run dev        # http://localhost:3000
```

Pick a sample answer and click a highlighted claim. You can also edit an answer and see it
checked again as you type.

| Command | What it does |
|---|---|
| `npm test` | Runs the tests |
| `npm run eval` | Measures misses and false alarms. Exits with an error if there are any |
| `npm run typecheck` | Checks the types |
| `npm run mcp` | Starts the MCP server over stdio, for a desktop assistant |
| `npm run record` | Records answers from a real model. Costs money, see below |

In production, set `QUOTE_SECRET` to a long random value and `PUBLIC_URL` to the site's address.
The site refuses to sign quotes without the secret.

## How it works

```
                     +-> MCP server  (/api/mcp)     -> AI agent -> answer
inventory functions -+                                               |
                     +-> GraphQL API (/api/graphql) -> apps          v
        |                                                   grounding checker
        +--------------- tool results ----------------------------> |
                                                                     v
                                                    each claim: backed, wrong, or not checked
```

- **One set of functions** ([src/domain/store.ts](src/domain/store.ts)) answers the agent, the apps
  and the page, so they can't disagree.
- **The checker** ([src/grounding/check.ts](src/grounding/check.ts)) finds each claim in the answer,
  works out which car and what kind of number it is, and looks for a tool result that matches both.
  It uses fixed rules and no AI, and it runs in the browser as well as in CI.
- **Signed quotes** ([src/quotes/token.ts](src/quotes/token.ts)) cover agents the retailer doesn't
  control. Each quote has an ID, a three-day expiry and a link. The customer opens the link and sees
  the official numbers.

### What fails an answer

| Problem | Example |
|---|---|
| No tool returned it | A price, discount, fee or delivery time from nowhere |
| Wrong car | The CR-V's price next to the RAV4 |
| Customer's number used as ours | "Yes, it's still $8,000," because the customer said so |
| Unknown car or quote | An ID or a quote link that no tool returned |
| Terms don't match | The 72-month payment described as 48 months |
| Terms missing | A monthly payment without its APR, term or down payment |
| Rate not labeled | An APR the agent chose, without saying it is an assumption |
| Wrong comparison | "Cheaper" about the more expensive car |
| Invented policy | A 100-day warranty or a 7-day return window, which no tool covers |

## Results

| Test | Faulty answers caught | False alarms |
|---|---|---|
| Hand-written cases used to build the rules | 24 of 24 | 0 of 15 |
| Held-out cases, first run | 22 of 22 | **4 of 18** |
| Held-out cases, after fixing those four | 22 of 22 | 0 of 18 |
| Random cars in five layouts | 12,741 of 12,741 | 0 of 750 |

**Read these with care.** The same author wrote the rules, the cases and the layouts, so they show
that the rules do what they are meant to. They don't show how often the checker is right on answers
from real models. That needs recorded transcripts, and none have been recorded yet. The held-out
first run is the closest thing to an honest estimate. Details are in
[docs/results.md](docs/results.md).

## What it can't check

- Claims without a number, such as colors, features, opinions, "includes a warranty" and "the
  cheapest one we have."
- Phrasing its rules don't cover. If it sees a number and can't classify it, it reports it as not
  checked. If it misreads a number, it can be wrong in either direction.
- Whether the tool results themselves are right.
- Whether an answer meets advertising or lending law.

## Connect an agent

Over HTTP: `https://quotecheck-tau.vercel.app/api/mcp`, or `http://localhost:3000/api/mcp` when you run it
yourself. Over stdio:

```json
{
  "mcpServers": {
    "quotecheck": {
      "command": "node",
      "args": ["/path/to/this/folder/node_modules/tsx/dist/cli.mjs", "/path/to/this/folder/src/mcp/stdio.ts"]
    }
  }
}
```

All six tools are read-only: search, look up, compare, estimate a payment, estimate delivery, and
verify a quote.

## Record real answers

`npm run record` sends 36 customer questions to a model that can use these tools, and saves what the
tools returned and what the model said. It sends nothing until you add `--yes`, because it bills your
Anthropic account.

```
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
npm run record -- --limit 2 --yes
npm run record -- --model claude-haiku-5-5 --yes
npm run eval
```

The default model is `claude-opus-5-6`, which requires 30-day data retention. A cut-off, refused or
empty answer goes to an errors file and is not scored. `npm run eval` then lists every flagged answer.
A person has to decide which flags are right and read a sample of the answers that passed.
